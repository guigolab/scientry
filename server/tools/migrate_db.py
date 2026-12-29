"""One-off database migrations for the hardened server. They do NOTHING unless --apply is given (dry run).
Run from the server directory with the app's environment variables (DB_NAME, DB_HOST, DB_PORT, DB_USER, DB_PASS):

    python tools/migrate_db.py values    [--apply] [--backup FILE]   # legacy record values -> the shape new saves use
    python tools/migrate_db.py indexes   [--apply]                   # create the new indexes, drop redundant AuditLog ones
    python tools/migrate_db.py passwords [--apply]                   # hash the passwords that are still stored as clear text

`values`: old imports stored a multi-select as the text "a,b", a number as text and a date as it was typed. Records are
rewritten like a form save does (multi-select -> list; number text -> number only when it round-trips, so "007" stays
text; "2024-1-5" -> "2024-01-05", dates are compared as text, but a date of the record id stays like in the id).
Only those keys are $set; no audit rows are written (no meaning change). With --apply the previous values are
first written to --backup (JSON lines; default migrate-backup-<time>.jsonl inside $FILES_FOLDER, the one folder
production mounts from the host, so the backup survives the container) so the change can be undone.
`indexes`: dropped indexes are `project_id_1`, `document_type_1` and `timestamp_1` of AuditLog (prefixes of the compound ones).
`passwords`: a clear-text password is hashed at its owner's next login anyway; this does it for those who do not log in.
Users keep their password. It cannot be undone, and a server version from before the hashing cannot check a hash.
Back up the database before --apply. Exit code 0 on success.
"""
import argparse
import os
import sys
from datetime import datetime

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from bson.json_util import dumps  # noqa: E402
from pymongo import UpdateOne  # noqa: E402
from werkzeug.security import generate_password_hash  # noqa: E402
from db.models import AuditLog, ResearchItem, ResearchModel, User  # noqa: E402
from helpers import filter as value_filter  # noqa: E402
from rest.user.users_service import HASH_PREFIXES  # noqa: E402

CHUNK = 500
REDUNDANT_AUDIT_INDEXES = ('project_id_1', 'document_type_1', 'timestamp_1')


def value_changes(models):
    """Yield (record _id, {key: new value}, {key: old value}) for every record whose stored values are legacy."""
    for model in models:
        keys = {f.get('key') for f in model.fields
                if (f.get('type') == 'select' and f.get('multi')) or f.get('type') in ('number', 'date')}
        if not keys:
            continue
        records = ResearchItem._get_collection().find(
            {'project_id': model.project_id, 'model_name': model.name, '$or': [{k: {'$type': 'string'}} for k in keys]})
        for record in records:
            candidate = {k: record[k] for k in keys if isinstance(record.get(k), str)}
            new = value_filter.normalize_values(model.fields, dict(candidate), model.id_format)
            changed = {k: v for k, v in new.items() if v != candidate[k]}
            if changed:
                yield record['_id'], changed, {k: candidate[k] for k in changed}


def migrate_values(apply=False, backup=None):
    models = list(ResearchModel.objects)
    total = 0
    batch = []
    out = open(backup, 'w') if apply else None

    def flush():
        out.flush()  # the backup lines must be on disk before their updates
        if batch:
            ResearchItem._get_collection().bulk_write(batch)
            batch.clear()

    try:
        for record_id, changed, previous in value_changes(models):
            total += 1
            if apply:
                out.write(dumps({'_id': record_id, 'previous': previous}) + "\n")
                batch.append(UpdateOne({'_id': record_id}, {'$set': changed}))
                if len(batch) >= CHUNK:
                    flush()
        if apply:
            flush()
    finally:
        if out:
            out.close()
    print(f"{total} record(s) {'updated' if apply else 'would be updated'}" + (f"; backup in {os.path.abspath(backup)}" if apply else ""))
    return total


def migrate_indexes(apply=False):
    existing = AuditLog._get_collection().index_information()
    drop = [name for name in REDUNDANT_AUDIT_INDEXES if name in existing]
    for name in drop:
        print(f"{'dropping' if apply else 'would drop'} AuditLog index {name}")
        if apply:
            AuditLog._get_collection().drop_index(name)
    print(f"{'creating' if apply else 'would create'} the ResearchItem and AuditLog indexes declared in db/models.py")
    if apply:
        ResearchItem.ensure_indexes()
        AuditLog.ensure_indexes()
    return len(drop)


def migrate_passwords(apply=False):
    total = 0
    for user in User.objects.only('password'):
        if not isinstance(user.password, str) or user.password.startswith(HASH_PREFIXES):
            continue
        total += 1
        if apply:  # and only if it is still the same: the server is running, its owner may log in or change it right now
            User.objects(id=user.id, password=user.password).update(password=generate_password_hash(user.password))
    print(f"{total} password(s) {'hashed' if apply else 'would be hashed'}")
    return total


def main(argv=None, connect=True):
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument('command', choices=['values', 'indexes', 'passwords'])
    parser.add_argument('--apply', action='store_true', help='write the changes (default: dry run)')
    parser.add_argument('--backup', default=None, help='values: file for the previous values')
    args = parser.parse_args(argv)
    if connect:
        import mongoengine
        from config import BaseConfig
        mongoengine.connect(**BaseConfig.MONGODB)
    if args.command == 'values':
        migrate_values(args.apply, args.backup or os.path.join(
            os.getenv('FILES_FOLDER', '.'), f"migrate-backup-{datetime.now():%Y%m%d-%H%M%S}.jsonl"))
    elif args.command == 'passwords':
        migrate_passwords(args.apply)
    else:
        migrate_indexes(args.apply)
    return 0


if __name__ == '__main__':
    sys.exit(main())
