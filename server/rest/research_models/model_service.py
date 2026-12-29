from db.models import ResearchModel,ResearchItem,FileLink
from mongoengine.errors import LookUpError, NotUniqueError
from mongoengine.queryset.visitor import Q
from werkzeug.exceptions import NotFound,Conflict,BadRequest
from collections.abc import Mapping
from ..links import link_service
from helpers import schema, data as data_helper, user as user_helper
from ..audit.audit_service import create_audit_log, create_audit_logs
from ..project.projects_service import get_project
from ..record import records_service
from ..record.records_service import get_model as get_project_model
from ..lookup import lookup_service
from db.enums import Actions, DocumentTypes
import logging

log = logging.getLogger(__name__)

def get_models(args):
    query = {**args}
    limit, offset = data_helper.get_pagination(query)
    sort_column, sort_order = data_helper.get_sort(query)
    format = query.pop('format', 'json')
    selected_fields = query.pop('fields', None)
    items, _ = data_helper.query_documents(ResearchModel, query, None, sort_column, sort_order)

    if selected_fields:
        selected_fields = selected_fields.split(',')
        try:
            items = items.only(*selected_fields)
        except LookUpError as e:
            raise BadRequest(description=f"Invalid fields: {e}")

    fields = selected_fields if selected_fields else ['project_id', 'model_name', 'item_id', 'reference_id']
    return data_helper.generate_response(format, fields, items, limit, offset)

def get_records_count_of_related_models(project_id, model_name):
    get_project_model(project_id, model_name)
    related_models = list(ResearchModel.objects(project_id=project_id, reference_model=model_name).scalar('name'))
    counts = lookup_service.count_by(
        ResearchItem.objects(project_id=project_id, model_name__in=related_models), "model_name")
    return {related_model: counts.get(related_model, 0) for related_model in related_models}

def update_field_description(project_id, model_name, field_key, payload):
    if not hasattr(payload, 'get') or not isinstance(payload.get('description') or '', str):
        raise BadRequest(description="description must be a text")
    user = user_helper.get_current_user()
    model = get_project_model(project_id, model_name)

    field = next((f for f in model.fields if f.get('key') == field_key), None)
    if not field:
        raise NotFound(description=f"{field_key} is not present in {model_name}")
    previous_state = model.to_mongo().to_dict()
    field['description'] = payload.get('description')
    model.save()
    model.reload()
    create_audit_log(
        user=user.name,
        action=Actions.UPDATE,
        document_type=DocumentTypes.MODEL,
        document_id=model_name,
        project_id=project_id,
        previous_object=previous_state,
        new_object=model.to_mongo().to_dict(),
        changes={'description': payload.get('description')}
    )
    return f"{field_key} description successfully updated"


def get_project_models(project_id, filter=None,  limit=20, offset=0, **_ignored):
    """Unknown query-string keys are ignored."""
    limit, offset = data_helper.get_pagination({'limit': limit, 'offset': offset})
    models = ResearchModel.objects(project_id=project_id).exclude('id')
    if filter:
        models= models.filter(Q(name__icontains=filter))
    return models.count(), list(data_helper.fixed_order(models).skip(offset).limit(limit).as_pymongo())

def clean_model_payload(project_id, data):
    """Plain dict with only the client-writable model keys; a foreign `project_id` is refused."""
    if not isinstance(data, Mapping):
        raise BadRequest(description="A JSON object with the model definition is required")
    if data.get('project_id') not in (None, project_id):
        raise BadRequest(description="project_id cannot be set in the request body")
    return {k: data[k] for k in data if k in schema.MODEL_FIELDS}

def name_is_taken(project_id, name):
    return Conflict(description=f"A model with name {name} already exists for project {project_id}")

def check_reference_model(project_id, name):
    if not isinstance(name, str) or not ResearchModel.objects(project_id=project_id, name=name).first():
        raise BadRequest(description=f"The reference model {name} does not exist in {project_id}")

def create_model(project_id, data):
    ## create new model
    user = user_helper.get_current_user()
    get_project(project_id)
    data = clean_model_payload(project_id, data)
    name = data.get('name')
    if not name or not isinstance(name, str) or not name.strip():
        raise BadRequest(description=f"Name is mandatory")
    
    name = name.strip()
    problem = schema.name_error("Model name", name, schema.MODEL_NAME_FORBIDDEN)
    if problem:
        raise BadRequest(description=problem)
    data['name'] = name
    #check model doesnt exist
    if ResearchModel.objects(project_id=project_id, name=name).first():
        raise name_is_taken(project_id, name)

    if data.get('reference_model'):
        check_reference_model(project_id, data['reference_model'])
    errors = schema.validate_model(data)
    if errors:
        raise BadRequest(description=f"{'; '.join(errors)}")
    schema.prepare_model(data)

    model_to_save = ResearchModel(project_id=project_id,created_by=user.name, **data)
    try:
        model_to_save.save()
        # Create audit log
        create_audit_log(
            user=user.name,
            action=Actions.CREATE,
            document_type=DocumentTypes.MODEL,
            document_id=name,
            project_id=project_id,
            new_object=model_to_save.to_mongo().to_dict()
        )
    except NotUniqueError:
        raise name_is_taken(project_id, name)  # somebody else created it since we looked
    except Exception as error:
        log.exception("Could not save the model %s of %s", name, project_id)
        raise BadRequest(description=f"Error saving the research model: {error}")

def delete_model(project_id, model_name):
    model = get_project_model(project_id, model_name)
    user = user_helper.get_current_user()
    
    # Store model data for audit log
    model_data = model.to_mongo().to_dict()
    
    ##delete ref_models and related data
    delete_model_related_data(project_id, model_name, user)
    
    # every descendant model (children, grandchildren...) goes with it
    ref_models_names = records_service.models_below(project_id, model_name)
    for ref_model in ResearchModel.objects(project_id=project_id, name__in=ref_models_names):
        delete_model_related_data(project_id, ref_model.name, user)
        create_audit_log(
            user=user.name,
            action=Actions.DELETE,
            document_type=DocumentTypes.MODEL,
            previous_object=ref_model.to_mongo().to_dict(),
            document_id=ref_model.name,
            project_id=project_id,
        )
        ref_model.delete()
    model.delete()
    
    # Create audit log
    create_audit_log(
        user=user.name,
        action=Actions.DELETE,
        document_type=DocumentTypes.MODEL,
        document_id=model_name,
        project_id=project_id,
        previous_object=model_data,
        metadata={'deleted_reference_models': ref_models_names}
    )
    
    return dict(message=f"{model_name} deleted, related models {' ,'.join(ref_models_names)}")

def delete_model_related_data(project_id, model_name, user=None):
    user = user or user_helper.get_current_user()
    query=data_helper.project_model_query(project_id, model_name)
    links = FileLink.objects(**query)
    # evaluate before links.delete(): scalar() is lazy and would come back empty afterwards
    link_docs = list(links)
    hashes = {link.hash for link in link_docs}
    create_audit_logs(
        dict(user=user.name, action=Actions.DELETE, document_type=DocumentTypes.FILE_LINK, document_id=link.hash,
             project_id=project_id, previous_object=link.to_mongo().to_dict())
        for link in link_docs
    )
    links.delete()
    for file_hash in hashes:
        link_service.delete_unbound_file(file_hash)

    records_service.delete_records_with_audit(ResearchItem.objects(**query), user, project_id)

def update_model(project_id, model_name, data):
    """
    Update a research model and handle reference model name updates

    `renamed_fields` ({old name: new name}) in the body moves the values that the records hold under a renamed
    attribute; without it they stay under the old name.
    """
    user = user_helper.get_current_user()
    model = get_project_model(project_id, model_name)
    renamed_fields = data.get('renamed_fields') if isinstance(data, Mapping) else None
    data = clean_model_payload(project_id, data)
    
    # Store previous state for audit log
    previous_state = model.to_mongo().to_dict()

    new_name = None
    if 'name' in data:
        new_name = data['name'].strip() if isinstance(data['name'], str) else ''
        if not new_name:
            raise BadRequest(description="Name cannot be blank")
        data['name'] = new_name
    renamed = bool(new_name) and new_name != model_name

    # If name is being updated, check for conflicts
    if renamed:
        problem = schema.name_error("Model name", new_name, schema.MODEL_NAME_FORBIDDEN)
        if problem:
            raise BadRequest(description=problem)
        if ResearchModel.objects(project_id=project_id, name=new_name).first():
            raise name_is_taken(project_id, new_name)

    # Validate reference model if provided
    ref_model = data.get('reference_model')
    if ref_model:
        check_reference_model(project_id, ref_model)
        references = dict(ResearchModel.objects(project_id=project_id).scalar('name', 'reference_model'))
        references[model_name] = ref_model
        if schema.reference_cycle(model_name, references):
            raise BadRequest(description=f"{ref_model} cannot be the parent of {model_name}: a model cannot be its own parent or descendant")

    # Validate schema if fields are being updated (against the stored value of the key that is not sent)
    moves = {}  # old name -> new name of the values that the records hold
    if 'fields' in data or 'id_format' in data or renamed_fields is not None:
        stored_keys = {str(f.get('key')).strip() for f in model.fields}
        definition = {'fields': data.get('fields', model.fields), 'id_format': data.get('id_format', model.id_format)}
        legacy_id = [f.get('key') for f in model.fields if f.get('multi') and f.get('key') in model.id_format]
        errors = schema.validate_model(definition, legacy_keys=stored_keys, legacy_id=legacy_id)
        if not errors:
            schema.prepare_model(definition)
        if not errors and renamed_fields is not None:
            errors = schema.renamed_fields_errors(renamed_fields, stored_keys, {f['key'] for f in definition['fields']})
        if errors:
            raise BadRequest(description=f"{'; '.join(errors)}")
        # an old model can have an attribute named like a value of the server (created...) or like an operator:
        # the records hold no value of the user under such a name
        moves = {old: new for old, new in (renamed_fields or {}).items()
                 if old not in schema.RESERVED_KEYS | {'reference_id'} and not old.startswith('$') and '.' not in old}

    # Update the model with new data (only the whitelisted keys are in `data`)
    for key, value in data.items():
        setattr(model, key, value)
        
    try:
        model.save()
        # on a rename, everything that points at the model or at an attribute by name follows it
        # shortcut: an import that is still running writes the old names, refuse the rename if that ever happens
        if renamed or moves:
            changes = {'$set': {'model_name': model.name}}
            if moves:
                changes['$rename'] = moves
            ResearchItem.objects(project_id=project_id, model_name=model_name).update(__raw__=changes)
        if renamed:
            FileLink.objects(project_id=project_id, model_name=model_name).update(set__model_name=new_name)
            ResearchModel.objects(
                project_id=project_id,
                reference_model=model_name
            ).update(
                set__reference_model=new_name,
            )
        
        # Create audit log
        create_audit_log(
            user=user.name,
            action=Actions.UPDATE,
            document_type=DocumentTypes.MODEL,
            document_id=new_name or model_name,
            project_id=project_id,
            previous_object=previous_state,
            new_object=model.to_mongo().to_dict(),
            changes={**data, 'renamed_fields': moves} if moves else data
        )
        
        return {'message': f'{model_name} updated successfully'}
    except NotUniqueError:
        raise name_is_taken(project_id, new_name)  # somebody else took the name since we looked
    except Exception as error:
        log.exception("Could not update the model %s of %s", model_name, project_id)
        raise BadRequest(description=f"Error updating the research model: {error}")
