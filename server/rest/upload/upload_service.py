from db.models import ResearchProject, ResearchModel,ResearchItem
from werkzeug.exceptions import BadRequest, NotFound
from mongoengine.errors import NotUniqueError
from helpers import filter, user as user_helper, schema as schema_helper
from helpers.tsv import generate_tsv_dict_reader
from ..record.records_service import RESERVED_KEYS
from ..audit.audit_service import create_audit_logs
from itertools import islice
from db.enums import Actions, DocumentTypes
import json
import os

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

    model = ResearchModel.objects(project_id=project_id, name=model_name).first()

    if not model:
        raise NotFound(description=f"{model_name} not found")
    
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
    forbidden = [k for k in mapper if k in RESERVED_KEYS or k == 'reference_id' or '__' in k or k.startswith('$') or '.' in k]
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
    reference_fields = [f.strip() for f in parsed_reference_fields]

    behaviour = data.get('behaviour', 'SKIP')

    validate_fields(mapper.keys(), model)

    return process_records(tsv, mapper, model, reference_fields, project_id, behaviour, user.name)


def get_project(project_id):
    """Retrieves the project by ID or raises a NotFound exception."""
    project = ResearchProject.objects(project_id=project_id).first()
    if not project:
        raise NotFound(description=f"Project: {project_id} not found!")
    return project


CHUNK_SIZE = 500

def process_records(tsv, map, model, reference_columns, project_id, behaviour, username):
    """Import the rows of a TSV into `model`, `CHUNK_SIZE` rows per database round trip.

    Row semantics are unchanged: rows are validated in file order, a bad row aborts the import with
    "Row N: ..." after every earlier row has been written, repeated ids in the file collapse into the
    first one, and ids that already exist are skipped (SKIP) or updated once (UPDATE).
    """
    saved_count = 0
    skipped_items = set()
    updated_items = set()
    id_fields = model.id_format
    model_fields = model.fields
    ref_model_name = model.reference_model
    inherit_reference_id = model.inherit_reference_id
    model_name = model.name
    id_set = set()
    known_references = set()   # parent ids already seen to exist (only filled for child models)
    tsvreader = generate_tsv_dict_reader(tsv)
    missing_columns = [c for c in reference_columns if c.strip() not in (tsvreader.fieldnames or [])]
    if missing_columns:
        raise BadRequest(description=f"Reference column(s) not found in the file: {', '.join(missing_columns)}")

    pending_inserts = []   # (row index, unsaved document)
    pending_updates = []   # (row index, item id, changes)

    def flush():
        """Write the buffered rows (one insert, one audit insert, one fetch for the updates)."""
        nonlocal saved_count
        if pending_inserts:
            docs = [doc for _, doc in pending_inserts]
            try:
                ids = ResearchItem.objects.insert(docs, load_bulk=False)
                for doc, doc_id in zip(docs, ids):
                    doc.id = doc_id
                inserted = pending_inserts
            except NotUniqueError:
                # somebody else created some of these ids since we looked: fall back to row by row
                inserted = []
                for idx, doc in pending_inserts:
                    try:
                        doc.save()
                        inserted.append((idx, doc))
                    except NotUniqueError:
                        skipped_items.add(doc.item_id)
            except Exception as e:
                raise BadRequest(description=f"Rows {pending_inserts[0][0]}-{pending_inserts[-1][0]}: {e}")
            saved_count += len(inserted)
            create_audit_logs(
                dict(user=username, action=Actions.CREATE, document_type=DocumentTypes.RECORD,
                     document_id=doc.item_id, project_id=project_id, new_object=doc.to_mongo().to_dict(),
                     metadata={'source': 'tsv_upload', 'row_index': idx})
                for idx, doc in inserted
            )
            pending_inserts.clear()
        if pending_updates:
            docs = {d.item_id: d for d in ResearchItem.objects(
                project_id=project_id, model_name=model_name, item_id__in=[i for _, i, _ in pending_updates])}
            audit_entries = []
            for idx, item_id, changes in pending_updates:
                doc = docs[item_id]
                previous_state = doc.to_mongo().to_dict()
                doc.update(**changes)
                doc.reload()
                audit_entries.append(dict(
                    user=username, action=Actions.UPDATE, document_type=DocumentTypes.RECORD,
                    document_id=item_id, project_id=project_id, previous_object=previous_state,
                    new_object=doc.to_mongo().to_dict(), changes=changes,
                    metadata={'source': 'tsv_upload', 'row_index': idx}))
            create_audit_logs(audit_entries)
            pending_updates.clear()

    def fail(message, with_counts=False):
        flush()  # rows before the bad one are kept
        if with_counts:
            message += f"; Saved Items {saved_count}; Skipped Items {len(skipped_items)}; Updated Items {len(updated_items)}"
        raise BadRequest(description=message)

    rows = enumerate(tsvreader)
    while True:
        chunk = list(islice(rows, CHUNK_SIZE))
        if not chunk:
            break

        # pass 1: one query for the parents and one for the ids that already exist, instead of one per row
        planned = []
        for idx, row in chunk:
            if not any(row.values()):   #skip empty rows
                continue
            item = {k: row[v] for k,v in map.items() if row.get(v)}
            reference_id = "_".join([row[ref_col.strip()] for ref_col in reference_columns]) if reference_columns else None
            planned.append((idx + 1, item, reference_id,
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
        for current_idx, item, reference_id, item_id in planned:
            if ref_model_name:
                if not reference_id:
                    fail(f"Row {current_idx}: reference item id in {', '.join(reference_columns)} not found", True)
                elif reference_id not in known_references:
                    fail(f"Row {current_idx}: reference item {reference_id} not found, create it first", True)

            if not item_id:
                fail(f"Row {current_idx}: Unable to generate ID", True)

            if item_id in id_set:
                continue  # Skip repeated objects

            try:
                validate_item(item, model_fields, current_idx)
            except BadRequest:
                flush()
                raise
            filter.normalize_values(model_fields, item)  # same stored shape as a form save

            if item_id in existing_ids:
                if behaviour == 'UPDATE':
                    if item_id not in updated_items:
                        pending_updates.append((current_idx, item_id, item))
                        updated_items.add(item_id)
                else:
                    skipped_items.add(item_id)
                continue

            # server-owned values go last: nothing in the file can override them
            doc = ResearchItem(**{
                **item,
                "project_id":project_id,
                "model_name":model_name,
                "reference_id":reference_id,
                "created_by":username,
                "item_id":item_id,
            })
            try:
                doc.validate()
            except Exception as e:
                fail(f"Row {current_idx}: {e}")
            pending_inserts.append((current_idx, doc))
            id_set.add(item_id)
        flush()

    return f'Created: {saved_count}, Skipped: {len(skipped_items)}, Updated: {len(updated_items)}'

def validate_item(obj, model_fields, row_index):
    """Validates that all required fields are present in the item."""
    required_fields = [f.get('key') for f in model_fields if f.get('required')]
    missing_fields = [field for field in required_fields if field not in obj or obj[field] in [None, '', [], {}]]
    if missing_fields:
        raise BadRequest(description=f"Row {row_index}: {'; '.join(missing_fields)} is/are mandatory")

    evaluation_errors = filter.evaluate_model_fields(model_fields, obj)
    if evaluation_errors:
        raise BadRequest(description=f"Row {row_index}: {'; '.join(evaluation_errors)}")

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
