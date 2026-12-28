from db.models import ResearchItem,ResearchModel
from collections.abc import Mapping
from werkzeug.exceptions import BadRequest, NotFound, Conflict
from mongoengine.queryset.visitor import Q
from helpers import data,filter,schema, user as user_helper
from ..audit.audit_service import create_audit_log, create_audit_logs
from db.enums import Actions, DocumentTypes

DEFAULT_FIELDS = ['project_id', 'model_name', 'item_id', 'reference_id']

def get_model(project_id, model_name):
    model = ResearchModel.objects(project_id=project_id, name= model_name).first()
    if not model:
        raise NotFound(description=f"Model {model_name} not found for project {project_id}")
    return model

# keys owned by the server: a client can never set them on a record
RESERVED_KEYS = schema.RESERVED_KEYS

def clean_record_data(data):
    """Plain dict of the client's field values, without server-owned keys.

    Operator-looking keys (set__x, $x, a.b) are rejected: they would be read as mongoengine/Mongo operators.
    """
    if not isinstance(data, Mapping):
        raise BadRequest(description="A JSON object (or form) with the record fields is required")
    cleaned = {k: data[k] for k in data if k not in RESERVED_KEYS}
    bad = [k for k in cleaned if not isinstance(k, str) or '__' in k or k.startswith('$') or '.' in k]
    if bad:
        raise BadRequest(description=f"Invalid field name(s): {', '.join(map(str, bad))}")
    return cleaned

KEYWORD_FIELD_TYPES = ('text', 'select', 'date')

def keyword_query(model, keyword):
    """Q matching `keyword` (case-insensitive substring) in the record id or any text/select/date attribute of
    the model. A multi-select matches when one of its values does. Numbers are not searched (stored as numbers)."""
    query = Q(item_id__icontains=keyword)
    for field in model.fields:
        key = field.get('key')
        if key and field.get('type', 'text') in KEYWORD_FIELD_TYPES and '__' not in key and not key.startswith('$') \
                and '.' not in key:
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

def delete_items(project_id, model_name):
    """Delete every record of the model and, with them, every record of the models below it (nothing is left orphaned)."""
    user = user_helper.get_current_user()
    count = delete_records_with_audit(ResearchItem.objects(project_id=project_id, model_name=model_name), user, project_id)
    below, queue = 0, [model_name]
    while queue:
        for child in ResearchModel.objects(project_id=project_id, reference_model=queue.pop()).scalar('name'):
            below += delete_records_with_audit(ResearchItem.objects(project_id=project_id, model_name=child), user, project_id)
            queue.append(child)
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

        q_query = None
        
        if filter:
            q_query =Q(item_id__icontains=filter)
        if keyword:
            keyword_q = keyword_query(get_model(args.get('project_id'), args.get('model_name')), keyword)
            q_query = keyword_q if q_query is None else q_query & keyword_q

        limit, offset = data.get_pagination(args)     
        
        sort_column, sort_order = data.get_sort(args)
        
        format = args.pop('format', 'json')
        
        selected_fields = args.pop('fields', None)

        items, query = data.query_documents(ResearchItem, args, q_query, sort_column, sort_order)

        # Extract project_id and model_name from query or args for TSV generation
        project_id = query.get('project_id') or args.get('project_id')
        model_name = query.get('model_name') or args.get('model_name')
        
        # Ensure reference_id is fetched if we have nested fields
        if selected_fields and '.' in selected_fields:
            # We have nested reference fields, need to ensure reference_id is fetched
            # Parse selected fields to only fetch what's needed from current model
            field_list = [f.strip() for f in selected_fields.split(',')]
            current_model_fields = [f for f in field_list if '.' not in f]
            # Always include reference_id if there are nested fields
            if 'reference_id' not in current_model_fields:
                items = items.only(*(current_model_fields + ['reference_id', 'project_id', 'model_name', 'item_id']))
            else:
                items = items.only(*(current_model_fields + ['project_id', 'model_name', 'item_id']))
        elif selected_fields:
            # Simple fields, no nesting
            items = items.only(*selected_fields.split(','))
        
        fields_to_pass = selected_fields if selected_fields else DEFAULT_FIELDS

        return data.generate_response(format, fields_to_pass, items, limit, offset, 
                                     project_id=project_id, 
                                     model_name=model_name)

    except Exception as e:
        print(e)
        raise BadRequest(description=f"{e}")

def get_item(project_id, model_name, item_id):
    item = ResearchItem.objects(project_id=project_id, model_name=model_name, item_id=item_id).first()
    if not item:
        raise NotFound(description=f"{item_id} not found")
    return item

def create_item(project_id, model_name, data):
    user = user_helper.get_current_user()
    model = get_model(project_id, model_name)
    reference_id_in_body = data.get('reference_id') if isinstance(data, Mapping) else None
    data = clean_record_data(data)
    data.pop('reference_id', None)  # only the validated parent id below may set it
    reference_id = None
    inherit_from_ref_model = model.inherit_reference_id
    id_fields = model.id_format

    if model.reference_model:
        ## check reference id field and related record exist
        reference_id = reference_id_in_body
        if not reference_id:
            raise BadRequest(description=f"reference_id field is mandatory and must point to an item_id of {model.reference_model}")
        ref_item = ResearchItem.objects(project_id=project_id, model_name=model.reference_model, item_id=reference_id).first()
        if not ref_item:
            raise NotFound(description=f"{reference_id} not found in {model.reference_model}")


    item_id = schema.create_item_id(id_fields, data, reference_id, inherit_from_ref_model)
    ## check if item already exists in the project and model context
    existing_item =  ResearchItem.objects(project_id=project_id, model_name=model_name, item_id=item_id).first()
    if existing_item:
        raise Conflict(description=f"An Item with id: {item_id} already exists in {model_name} of project {project_id}")

    missing_fields = schema.validate_required_fields(model, data)
    if missing_fields:
        raise BadRequest(description=f"{', '.join(missing_fields)} is/are mandatory")


    # Evaluate the fields and raise an error if there are any issues
    evaluation_errors = filter.evaluate_model_fields(model.fields, data)
    if evaluation_errors:
        raise BadRequest(description=f"{'; '.join(evaluation_errors)}")

    filter.normalize_values(model.fields, data)
    # server-owned values go last so the request body can never override them
    item_to_save={
        **data,
        "item_id":item_id,
        "model_name":model_name,
        "created_by":user.name,
        "project_id":project_id,
    }
    if reference_id:
        item_to_save["reference_id"] = reference_id

    try: 
        item = ResearchItem(**item_to_save)
        item.save()
        
        # Create audit log
        create_audit_log(
            user=user.name,
            action=Actions.CREATE,
            document_type=DocumentTypes.RECORD,
            document_id=item_id,
            project_id=project_id,
            new_object=item.to_mongo().to_dict()
        )

    except Exception as e:
        raise BadRequest(description=e)
    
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

    if any([key for key in data if key in model.id_format]):
        raise BadRequest(description=f"This fields {','.join(model.id_format)} cannot be changed")

    # a required field may not be blanked (evaluate_model_fields skips empty values)
    blanked = [f.get('key') for f in model.fields if f.get('required') and f.get('key') in data
               and data[f.get('key')] in [None, '', [], {}]]
    if blanked:
        raise BadRequest(description=f"{', '.join(blanked)} is/are mandatory")

    evaluation_errors = filter.evaluate_model_fields(model.fields, data)
    if evaluation_errors:
        raise BadRequest(description=f"{'; '.join(evaluation_errors)}")
    
    filter.normalize_values(model.fields, data)

    # Store previous state for audit log
    previous_state = item.to_mongo().to_dict()
    
    item.update(**data)
    item.reload()
    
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
    item_to_delete = ResearchItem.objects(project_id=project_id, model_name=model_name, item_id=item_id).first()
    if not item_to_delete:
        raise NotFound(description=f"Item {item_id} in {model_name} of {project_id}, not found")
    
    # Store item data for audit log
    item_data = item_to_delete.to_mongo().to_dict()
    
    ##delete the records of every model that references this one (children, grandchildren...), audited
    delete_descendant_records(project_id, model_name, [item_id], user)

    item_to_delete.delete()
    
    # Create audit log
    create_audit_log(
        user=user.name,
        action=Actions.DELETE,
        document_type=DocumentTypes.RECORD,
        document_id=item_id,
        project_id=project_id,
        previous_object=item_data
    )

    return f"{model_name}: {item_id} successfully deleted"
