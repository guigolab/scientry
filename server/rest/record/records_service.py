from db.models import ResearchItem,ResearchModel
from collections.abc import Mapping
from werkzeug.exceptions import BadRequest, NotFound, Conflict, HTTPException
from mongoengine.errors import NotUniqueError
from mongoengine.queryset.visitor import Q
from helpers import data,filter,schema, user as user_helper
from ..audit.audit_service import create_audit_log, create_audit_logs
from db.enums import Actions, DocumentTypes
import logging

log = logging.getLogger(__name__)

DEFAULT_FIELDS = ['project_id', 'model_name', 'item_id', 'reference_id']

def get_model(project_id, model_name):
    model = ResearchModel.objects(project_id=project_id, name= model_name).first()
    if not model:
        raise NotFound(description=f"Model {model_name} not found for project {project_id}")
    return model

# keys owned by the server: a client can never set them on a record
RESERVED_KEYS = schema.RESERVED_KEYS

def clean_record_data(data):
    """Plain dict of the client's field values, without server-owned keys. Values are read like the cells of an import:
    without the spaces around a text, and a blank is no value (None).

    Operator-looking keys (set__x, $x, a.b) are rejected: they would be read as mongoengine/Mongo operators.
    """
    if not isinstance(data, Mapping):
        raise BadRequest(description="A JSON object (or form) with the record fields is required")
    cleaned = {k: data[k].strip() if isinstance(data[k], str) else data[k] for k in data if k not in RESERVED_KEYS}
    cleaned = {k: None if v in filter.EMPTY_VALUES else v for k, v in cleaned.items()}
    bad = [k for k, v in cleaned.items() if v is not None and not schema.is_storable_key(k)]
    if bad:
        raise BadRequest(description=f"Invalid field name(s): {', '.join(bad)}")
    objects = [k for k, v in cleaned.items() if any(isinstance(part, dict) for part in (v if isinstance(v, list) else [v]))]
    if objects:  # the history refuses some of them, then nobody could change or delete the record
        raise BadRequest(description=f"{', '.join(objects)} must be a text, a number or a list of them, not an object")
    # a form sends every attribute, also the blank one that an old model has under a name that is refused now
    return {k: v for k, v in cleaned.items() if schema.is_storable_key(k)}

KEYWORD_FIELD_TYPES = ('text', 'select', 'date')

def keyword_query(model, keyword):
    """Q matching `keyword` (case-insensitive substring) in the record id or any text/select/date attribute of
    the model. A multi-select matches when one of its values does. Numbers are not searched (stored as numbers)."""
    query = Q(item_id__icontains=keyword)
    for field in model.fields:
        key = field.get('key')
        if key and field.get('type', 'text') in KEYWORD_FIELD_TYPES and schema.is_storable_key(key):
            query |= Q(**{f"{key}__icontains": keyword})
    return query

def delete_records_with_audit(items, user, project_id):
    """Write one DELETE audit row per record (bulk insert), then delete the queryset. Returns the count."""
    docs = list(items)
    create_audit_logs(
        dict(user=user.name, action=Actions.DELETE, document_type=DocumentTypes.RECORD, document_id=doc.item_id,
             project_id=project_id, previous_object=doc.to_mongo().to_dict())
        for doc in docs
    )
    items.delete()
    return len(docs)

def delete_descendant_records(project_id, model_name, item_ids, user):
    """Delete (with audit) the records of every model that, transitively, references `item_ids` of `model_name`."""
    queue = [(model_name, list(item_ids))]
    while queue:
        parent_model, ids = queue.pop()
        for child_model in ResearchModel.objects(project_id=project_id, reference_model=parent_model).scalar('name'):
            children = ResearchItem.objects(project_id=project_id, model_name=child_model, reference_id__in=ids)
            child_ids = list(children.scalar('item_id'))
            if child_ids:
                delete_records_with_audit(children, user, project_id)
                queue.append((child_model, child_ids))

def models_below(project_id, model_name):
    """The models that, transitively, have `model_name` as parent: each once, also when old models form a loop."""
    names = [model_name]
    for parent in names:  # the list grows while it is read
        names += [name for name in ResearchModel.objects(project_id=project_id, reference_model=parent).scalar('name')
                  if name not in names]
    return names[1:]

def delete_items(project_id, model_name):
    """Delete every record of the model and, with them, every record of the models below it (nothing is left orphaned)."""
    user = user_helper.get_current_user()
    count = delete_records_with_audit(ResearchItem.objects(project_id=project_id, model_name=model_name), user, project_id)
    below = sum(delete_records_with_audit(ResearchItem.objects(project_id=project_id, model_name=name), user, project_id)
                for name in models_below(project_id, model_name))
    return f"A total of {count} records deleted!" + (f" ({below} records of the models below were deleted with them.)" if below else "")

MAX_SELECTED = 10000

def export_selected(project_id, model_name, body):
    """Export the chosen records: body {"item_ids": [...], "fields": "a,b", "format": "tsv"|"json"|"jsonl"}."""
    if not isinstance(body, Mapping):
        raise BadRequest(description="A JSON object with item_ids is required")
    item_ids = body.get('item_ids')
    if not isinstance(item_ids, list) or not item_ids or not all(isinstance(i, str) for i in item_ids) \
            or len(item_ids) > MAX_SELECTED:
        raise BadRequest(description=f"item_ids must be a list of 1 to {MAX_SELECTED} record ids")
    args = {'project_id': project_id, 'model_name': model_name, 'item_id__in': item_ids,
            'format': body.get('format', 'tsv'), 'limit': MAX_SELECTED}
    if body.get('fields'):
        args['fields'] = body['fields']
    return get_items(args)

def delete_selected(project_id, model_name, item_ids):
    """Delete the chosen records (with the records that reference them, like a single delete), audited."""
    if not isinstance(item_ids, list) or not item_ids or not all(isinstance(i, str) for i in item_ids):
        raise BadRequest(description="item_ids must be a non-empty list of record ids")
    if len(item_ids) > MAX_SELECTED:
        raise BadRequest(description=f"At most {MAX_SELECTED} records can be deleted at once")
    user = user_helper.get_current_user()
    get_model(project_id, model_name)
    items = ResearchItem.objects(project_id=project_id, model_name=model_name, item_id__in=item_ids)
    found = list(items.scalar('item_id'))
    if not found:
        raise NotFound(description="None of the selected records exist")
    delete_descendant_records(project_id, model_name, found, user)
    delete_records_with_audit(items, user, project_id)
    return f"A total of {len(found)} records deleted!"

def get_items(args):
    try:
        filter = args.pop('filter', None)
        keyword = args.pop('q', None)
        q_query = Q(item_id__icontains=filter) if filter else None
        if keyword:
            keyword_q = keyword_query(get_model(args.get('project_id'), args.get('model_name')), keyword)
            q_query = keyword_q if q_query is None else q_query & keyword_q

        limit, offset = data.get_pagination(args)
        sort_column, sort_order = data.get_sort(args)
        format = args.pop('format', 'json')
        selected_fields = args.pop('fields', None)

        items, _ = data.query_documents(ResearchItem, args, q_query, sort_column, sort_order)
        if selected_fields:
            own_fields = [f.strip() for f in selected_fields.split(',') if f.strip() and '.' not in f]
            # a path like parent.attribute is followed from the reference_id of the record
            items = items.only(*own_fields, *(DEFAULT_FIELDS if '.' in selected_fields else ()))

        return data.generate_response(format, selected_fields or DEFAULT_FIELDS, items, limit, offset,
                                      project_id=args.get('project_id'), model_name=args.get('model_name'))
    except HTTPException:
        raise
    except Exception as e:
        log.exception("Could not list the records")
        raise BadRequest(description=f"{e}")

def get_item(project_id, model_name, item_id):
    item = ResearchItem.objects(project_id=project_id, model_name=model_name, item_id=item_id).first()
    if not item:
        raise NotFound(description=f"{item_id} not found")
    return item

def create_item(project_id, model_name, data):
    user = user_helper.get_current_user()
    model = get_model(project_id, model_name)
    data = {k: v for k, v in clean_record_data(data).items() if v is not None}
    reference_id = data.pop('reference_id', None)  # only stored as the validated parent id below

    if not model.reference_model:
        reference_id = None
    elif not isinstance(reference_id, str):
        raise BadRequest(description=f"reference_id field is mandatory and must point to an item_id of {model.reference_model}")
    elif not ResearchItem.objects(project_id=project_id, model_name=model.reference_model, item_id=reference_id).first():
        raise NotFound(description=f"{reference_id} not found in {model.reference_model}")

    item_id = schema.create_item_id(model.id_format, data, reference_id, model.inherit_reference_id)
    ## check if item already exists in the project and model context
    already_exists = Conflict(description=f"An Item with id: {item_id} already exists in {model_name} of project {project_id}")
    if ResearchItem.objects(project_id=project_id, model_name=model_name, item_id=item_id).first():
        raise already_exists

    missing_fields = schema.validate_required_fields(model, data)
    if missing_fields:
        raise BadRequest(description=f"{', '.join(missing_fields)} is/are mandatory")
    if item_id in schema.UNUSABLE_IDS:  # nobody could open, change or delete that record
        raise BadRequest(description=f"Unable to generate ID: '{item_id}' cannot be one")

    # Evaluate the fields and raise an error if there are any issues
    evaluation_errors = filter.evaluate_model_fields(model.fields, data)
    if evaluation_errors:
        raise BadRequest(description=f"{'; '.join(evaluation_errors)}")

    filter.normalize_values(model.fields, data, model.id_format)
    try:
        # server-owned values go last so the request body can never override them
        item = ResearchItem(**{
            **data,
            "item_id":item_id,
            "model_name":model_name,
            "created_by":user.name,
            "project_id":project_id,
            "reference_id":reference_id,
        }).save()
    except NotUniqueError:
        raise already_exists  # somebody else created it since we looked
    except Exception as e:
        log.exception("Could not save the record %s of %s in %s", item_id, model_name, project_id)
        raise BadRequest(description=f"{e}")

    create_audit_log(
        user=user.name,
        action=Actions.CREATE,
        document_type=DocumentTypes.RECORD,
        document_id=item_id,
        project_id=project_id,
        new_object=item.to_mongo().to_dict()
    )
    return f"{model_name} {item_id} of {project_id} correctly saved!"


def update_item(project_id, model_name, item_id, data):
    user = user_helper.get_current_user()
    model = get_model(project_id, model_name)  # also proves the project/model pair exists

    item = ResearchItem.objects(project_id=project_id, model_name=model_name, item_id=item_id).first()
    if not item:
        raise NotFound(description=f"{model_name}: {item_id} not found")

    data = clean_record_data(data)
    data.pop('reference_id', None)  # the parent of a record cannot be changed
    
    if not data:
        raise BadRequest(description="No updatable fields in the request")

    if any(key in model.id_format for key in data):
        raise BadRequest(description=f"This fields {','.join(model.id_format)} cannot be changed")

    # a required field may not be blanked (evaluate_model_fields skips empty values)
    blanked = [key for key in schema.validate_required_fields(model, data) if key in data]
    if blanked:
        raise BadRequest(description=f"{', '.join(blanked)} is/are mandatory")

    evaluation_errors = filter.evaluate_model_fields(model.fields, data)
    if evaluation_errors:
        raise BadRequest(description=f"{'; '.join(evaluation_errors)}")
    
    filter.normalize_values(model.fields, data)

    # Store previous state for audit log
    previous_state = item.to_mongo().to_dict()
    try:
        # raw: mongoengine would read an attribute named like one of its operators (max, set...) as that operator
        item = ResearchItem.objects(id=item.id).modify(new=True, __raw__={'$set': data})
    except Exception as e:
        log.exception("Could not update the record %s of %s in %s", item_id, model_name, project_id)
        raise BadRequest(description=f"{e}")
    if not item:
        raise NotFound(description=f"{model_name}: {item_id} not found")  # deleted since we looked

    # Create audit log
    create_audit_log(
        user=user.name,
        action=Actions.UPDATE,
        document_type=DocumentTypes.RECORD,
        document_id=item_id,
        project_id=project_id,
        previous_object=previous_state,
        new_object=item.to_mongo().to_dict(),
        changes=data
    )
    
    return f"{model_name}: {item_id} successfully updated"



def delete_item(project_id, model_name, item_id):
    user = user_helper.get_current_user()
    item = ResearchItem.objects(project_id=project_id, model_name=model_name, item_id=item_id)
    if not item.first():
        raise NotFound(description=f"Item {item_id} in {model_name} of {project_id}, not found")
    ##delete the records of every model that references this one (children, grandchildren...), audited
    delete_descendant_records(project_id, model_name, [item_id], user)
    delete_records_with_audit(item, user, project_id)
    return f"{model_name}: {item_id} successfully deleted"
