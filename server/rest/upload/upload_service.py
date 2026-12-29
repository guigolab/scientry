from db.models import ResearchItem
from werkzeug.exceptions import BadRequest
from pymongo import UpdateOne
from pymongo.errors import BulkWriteError
from helpers import filter, user as user_helper, schema as schema_helper
from helpers.data import from_spreadsheet
from helpers.tsv import generate_tsv_dict_reader
from ..record.records_service import RESERVED_KEYS, get_model
from ..project.projects_service import get_project
from ..audit.audit_service import create_audit_logs
from itertools import islice
from db.enums import Actions, DocumentTypes
import csv
import json
import logging
import os

log = logging.getLogger(__name__)

# a TSV is read into memory (decoded, then parsed in chunks): refuse files that would exhaust it
TSV_MAX_BYTES = int(os.getenv('TSV_MAX_MB', 100)) * 1024 * 1024

def upload_tsv(project_id,model_name, tsv, data):
    user = user_helper.get_current_user()
    
    if not tsv:
        raise BadRequest(description='file field is mandatory')
    
    get_project(project_id)

    stream = getattr(tsv, 'stream', tsv)
    stream.seek(0, os.SEEK_END)
    size = stream.tell()
    stream.seek(0)
    if size > TSV_MAX_BYTES:
        raise BadRequest(description=f"The file is {size // 1024 // 1024} MB; the limit is {TSV_MAX_BYTES // 1024 // 1024} MB. Split it and import the parts")

    model = get_model(project_id, model_name)

    serialized_map = data.get('map')
    if not serialized_map:
        raise BadRequest(description=f"map field is mandatory")

    try:
        parsed_map = json.loads(serialized_map)
    except ValueError:
        raise BadRequest(description="map must be a JSON object of record field -> TSV column")
    if not isinstance(parsed_map, dict):
        raise BadRequest(description="map must be a JSON object of record field -> TSV column")
    mapper = {k.strip():v.strip() for k,v in parsed_map.items() if v and isinstance(v, str)}
    # server-owned fields (project, model, id, author...) and operator-looking names cannot be mapped
    forbidden = [k for k in mapper if k in RESERVED_KEYS or k == 'reference_id' or not schema_helper.is_storable_key(k)]
    if forbidden:
        raise BadRequest(description=f"These fields cannot be set from a TSV: {', '.join(forbidden)}")

    serialized_reference_fields = data.get('referenceFields')

    if model.reference_model and not serialized_reference_fields:
        raise BadRequest(description=f"referenceFields field is mandatory for this model")
    
    try:
        parsed_reference_fields = json.loads(serialized_reference_fields) if serialized_reference_fields else []
    except ValueError:
        parsed_reference_fields = None
    if not isinstance(parsed_reference_fields, list) or not all(isinstance(f, str) for f in parsed_reference_fields):
        raise BadRequest(description="referenceFields must be a JSON list of column names")
    reference_fields = [f.strip() for f in parsed_reference_fields] if model.reference_model else []

    behaviour = data.get('behaviour', 'SKIP')

    validate_fields(mapper.keys(), model)

    try:
        return process_records(tsv, mapper, model, reference_fields, project_id, behaviour, user.name)
    except csv.Error as e:
        raise BadRequest(description=f'The file cannot be read as TSV: {e}. Look for a cell that starts with " and does not end with it')

CHUNK_SIZE = 500

def process_records(tsv, map, model, reference_columns, project_id, behaviour, username):
    """Import the rows of a TSV into `model`, `CHUNK_SIZE` rows per database round trip.

    Rows are validated in file order and a bad row aborts the import with "Row N: ..." after every earlier row has been
    written. A row whose id came earlier in the file is ignored and counted as repeated; ids that already exist are
    skipped (SKIP) or updated (UPDATE).
    """
    tsvreader = generate_tsv_dict_reader(tsv)
    columns = tsvreader.fieldnames or []
    missing_columns = [c for c in reference_columns if c not in columns]
    if missing_columns:
        raise BadRequest(description=f"Reference column(s) not found in the file: {', '.join(missing_columns)}")
    missing_columns = [c for c in map.values() if c not in columns]
    if columns and missing_columns:
        raise BadRequest(description=f"Mapped column(s) not found in the file: {', '.join(missing_columns)}")

    ref_model_name = model.reference_model
    model_name = model.name
    # plain values: they are read again for every row
    id_fields, inherit_reference_id = list(model.id_format), model.inherit_reference_id
    model_fields = [dict(field) for field in model.fields]
    required_fields = [f.get('key') for f in model_fields if f.get('required')]
    counts = dict(created=0, skipped=0, updated=0, repeated=0)
    seen_ids = set()           # ids of earlier rows of this file
    known_references = set()   # parent ids already seen to exist (only filled for child models)
    pending_inserts = []       # (row number, item id, values from the file, new record)
    pending_updates = []       # (row number, item id, values from the file)

    def history(row_number, item_id, action, **states):
        return dict(user=username, action=action, document_type=DocumentTypes.RECORD, document_id=item_id,
                    project_id=project_id, metadata={'source': 'tsv_upload', 'row_index': row_number}, **states)

    def flush():
        """Write the buffered rows: one insert and one update, each with its history."""
        if pending_inserts:
            try:
                taken = insert_records([record for _, _, _, record in pending_inserts])
            except Exception as e:
                rows = f"Rows {pending_inserts[0][0]}-{pending_inserts[-1][0]}"
                log.exception("%s of an import into %s of %s could not be saved", rows, model_name, project_id)
                raise BadRequest(description=f"{rows}: {e}")
            create_audit_logs(history(row_number, item_id, Actions.CREATE, new_object=record)
                              for row_number, item_id, _, record in pending_inserts if item_id not in taken)
            counts['created'] += len(pending_inserts) - len(taken)
            if behaviour == 'UPDATE':
                pending_updates.extend(row[:3] for row in pending_inserts if row[1] in taken)
            else:
                counts['skipped'] += len(taken)
            pending_inserts.clear()
        if pending_updates:
            stored = {record['item_id']: record for record in ResearchItem.objects(
                project_id=project_id, model_name=model_name, item_id__in=[i for _, i, _ in pending_updates]).as_pymongo()}
            found = [(row_number, stored[i], changes) for row_number, i, changes in pending_updates if i in stored]
            if found:
                ResearchItem._get_collection().bulk_write(
                    [UpdateOne({'_id': record['_id']}, {'$set': changes}) for _, record, changes in found])
            create_audit_logs(history(row_number, record['item_id'], Actions.UPDATE, previous_object=record,
                                      new_object={**record, **changes}, changes=changes)
                              for row_number, record, changes in found)
            counts['updated'] += len(found)
            counts['skipped'] += len(pending_updates) - len(found)  # deleted by somebody else since we looked
            pending_updates.clear()

    def fail(message, with_counts=False):
        flush()  # rows before the bad one are kept
        if with_counts:
            message += f"; Saved Items {counts['created']}; Skipped Items {counts['skipped']}; Updated Items {counts['updated']}"
        raise BadRequest(description=message)

    rows = enumerate(tsvreader, 1)
    for chunk in iter(lambda: list(islice(rows, CHUNK_SIZE)), []):
        # pass 1: one query for the parents and one for the ids that already exist, instead of one per row
        planned = []
        for row_number, row in chunk:
            if not any(cell.strip() if isinstance(cell, str) else cell for cell in row.values()):   #skip empty rows
                continue
            cells = {k: from_spreadsheet(row[column]) for k, column in map.items()}
            item = {k: cell for k, cell in cells.items() if cell}
            reference_id = "_".join(from_spreadsheet(row[column]) for column in reference_columns) or None
            planned.append((row_number, item, reference_id,
                            schema_helper.create_item_id(id_fields, item, reference_id, inherit_reference_id)))
        if ref_model_name:
            wanted = {r for _, _, r, _ in planned if r} - known_references
            if wanted:
                known_references.update(ResearchItem.objects(
                    project_id=project_id, model_name=ref_model_name, item_id__in=list(wanted)).scalar('item_id'))
        existing_ids = set(ResearchItem.objects(
            project_id=project_id, model_name=model_name,
            item_id__in=[i for _, _, _, i in planned if i]).scalar('item_id'))

        # pass 2: the original row by row rules
        for row_number, item, reference_id, item_id in planned:
            if ref_model_name and not reference_id:
                fail(f"Row {row_number}: reference item id in {', '.join(reference_columns)} not found", True)
            if ref_model_name and reference_id not in known_references:
                fail(f"Row {row_number}: reference item {reference_id} not found, create it first", True)
            if item_id in schema_helper.UNUSABLE_IDS:
                fail(f"Row {row_number}: Unable to generate ID: '{item_id}' cannot be one", True)

            if item_id in seen_ids:
                counts['repeated'] += 1
                continue
            seen_ids.add(item_id)

            missing_fields = [key for key in required_fields if key not in item]
            if missing_fields:
                fail(f"Row {row_number}: {'; '.join(missing_fields)} is/are mandatory")
            evaluation_errors = filter.evaluate_model_fields(model_fields, item)
            if evaluation_errors:
                fail(f"Row {row_number}: {'; '.join(evaluation_errors)}")
            filter.normalize_values(model_fields, item, id_fields)  # same stored shape as a form save

            if item_id in existing_ids:
                if behaviour == 'UPDATE':
                    pending_updates.append((row_number, item_id, item))
                else:
                    counts['skipped'] += 1
                continue

            try:
                # server-owned values go last: nothing in the file can override them
                doc = ResearchItem(**{
                    **item,
                    "project_id":project_id,
                    "model_name":model_name,
                    "reference_id":reference_id,
                    "created_by":username,
                    "item_id":item_id,
                })
                doc.validate()
            except Exception as e:
                log.exception("Row %s of an import into %s of %s is not a valid record", row_number, model_name, project_id)
                fail(f"Row {row_number}: {e}")
            pending_inserts.append((row_number, item_id, item, doc.to_mongo().to_dict()))
        flush()

    result = f"Created: {counts['created']}, Skipped: {counts['skipped']}, Updated: {counts['updated']}"
    return result + (f", Repeated: {counts['repeated']}" if counts['repeated'] else "")

def insert_records(records):
    """Insert the records in one go. Returns the ids that somebody else created since we looked: only those are missing."""
    try:
        ResearchItem._get_collection().insert_many(records, ordered=False)
    except BulkWriteError as e:
        errors = e.details['writeErrors']
        if any(error['code'] != 11000 for error in errors):  # 11000: duplicate key
            raise
        return {records[error['index']]['item_id'] for error in errors}
    return set()

def validate_fields( incoming_fields, model):
    """Validates required and ID fields against incoming mapped values."""

    required_fields = [f.get('key') for f in model.fields if f.get('required')]
    id_fields = model.id_format

    missing_id_fields = [field for field in id_fields if field not in incoming_fields]
    if missing_id_fields:
        raise BadRequest(description=f"The following ID fields are missing: {', '.join(missing_id_fields)}")

    missing_required_fields = [field for field in required_fields if field not in incoming_fields]
    if missing_required_fields:
        raise BadRequest(description=f"The following required fields are missing: {', '.join(missing_required_fields)}")
