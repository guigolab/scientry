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
RESERVED_KEYS = {'project_id', 'model_name', 'item_id', 'created_by', 'created', 'id', 'pk', '_id', '_cls'}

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
    user = user_helper.get_current_user()
    items = ResearchItem.objects(project_id=project_id, model_name=model_name)
    count = delete_records_with_audit(items, user, project_id)
    return f"A total of {count} records deleted!"

def get_items(args):
    try:
        
        filter = args.pop('filter', None)

        q_query = None
        
        if filter:
            q_query =Q(item_id__icontains=filter)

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
        # Helper function to handle shared logic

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
