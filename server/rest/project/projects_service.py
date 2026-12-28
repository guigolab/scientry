from db.models import ResearchProject,ResearchModel,ResearchItem,FileLink,User,AuditLog
from mongoengine.queryset.visitor import Q
from mongoengine.errors import NotUniqueError
from werkzeug.exceptions import NotFound,Conflict,BadRequest
from helpers import schema, user as user_helper
from ..audit.audit_service import create_audit_log, create_audit_logs
from db.enums import Actions, DocumentTypes
from ..lookup import lookup_service
from ..links import link_service

def get_project(project_id):
    project = ResearchProject.objects(project_id=project_id).first()
    if not project:
        raise NotFound(description=f"Project: {project_id} not found!")
    return project

def archive_project(project_id):
    project = get_project(project_id)
    user = user_helper.get_current_user()
    
    # Store previous state for audit log
    previous_state = project.to_mongo().to_dict()
    
    project.modify(archived=True)
    
    # Create audit log
    create_audit_log(
        user=user.name,
        action=Actions.ARCHIVE,
        document_type=DocumentTypes.PROJECT,
        document_id=project_id,
        project_id=project_id,
        previous_object=previous_state,
        new_object=project.to_mongo().to_dict()
    )
    
    return {'message': f'Project {project_id} archived'}

def unarchive_project(project_id):
    project = get_project(project_id)
    user = user_helper.get_current_user()
    
    # Store previous state for audit log
    previous_state = project.to_mongo().to_dict()
    
    project.modify(archived=False)
    
    # Create audit log
    create_audit_log(
        user=user.name,
        action=Actions.UNARCHIVE,
        document_type=DocumentTypes.PROJECT,
        document_id=project_id,
        project_id=project_id,
        previous_object=previous_state,
        new_object=project.to_mongo().to_dict()
    )
    
    return {'message': f'Project {project_id} activated'}

def archived_filter(archived):
    """Query for the `archived` query-string value: 'true' = archived only, 'all' = both, anything else = active only."""
    return {} if archived == 'all' else {'archived': archived == 'true'}

def get_projects(offset=0,limit=20,
                filter=None,sort_order=None, archived=None, project_ids=None, counts=None, **_ignored):
    """`project_ids`: restrict to these projects (None = all). Unknown query-string keys are ignored.
    With `counts='true'` each returned project carries `model_count` and `record_count` (two aggregations over the
    page's records, so only ask for them where they are shown: dropdowns load this list on every page)."""
    projects = ResearchProject.objects(**archived_filter(archived)).exclude('id')
    if project_ids is not None:
        projects = projects.filter(project_id__in=project_ids)
    if filter:
        projects= projects.filter(Q(name__icontains=filter))
    if sort_order:
        sort_column = "name"
        sort = '-'+sort_column if sort_order == 'desc' else sort_column
        projects = projects.order_by(sort)
    return page_projects(projects, offset, limit, counts)

def page_projects(projects, offset, limit, counts=None):
    """(total, one page of a project queryset); `counts='true'` adds model_count/record_count to the page's projects."""
    page = list(projects.skip(int(offset)).limit(int(limit)).as_pymongo())
    if counts == 'true':
        ids = [p['project_id'] for p in page]
        model_counts = lookup_service.count_by(ResearchModel.objects(project_id__in=ids), 'project_id')
        record_counts = lookup_service.count_by(ResearchItem.objects(project_id__in=ids), 'project_id')
        for project in page:
            project['model_count'] = model_counts.get(project['project_id'], 0)
            project['record_count'] = record_counts.get(project['project_id'], 0)
    return projects.count(), page

# shortcut: name and version are immutable (project_id = name_version is referenced by every model, record, link
# and membership); only the description can change. Renaming would need a cascade like the model rename.
EDITABLE_PROJECT_FIELDS = ('description',)

def update_project(project_id, data):
    user = user_helper.get_current_user()
    project = get_project(project_id)
    if not hasattr(data, 'get') or not data:
        raise BadRequest(description="A JSON object with the fields to change is required")
    unknown = sorted(set(data) - set(EDITABLE_PROJECT_FIELDS))
    if unknown:
        raise BadRequest(description=f"Cannot change: {', '.join(unknown)} (only {', '.join(EDITABLE_PROJECT_FIELDS)} can be edited)")
    if not isinstance(data.get('description', ''), str):
        raise BadRequest(description="description must be a text")
    previous_state = project.to_mongo().to_dict()
    changes = {k: data[k] for k in EDITABLE_PROJECT_FIELDS if k in data}
    project.modify(**changes)
    create_audit_log(user=user.name, action=Actions.UPDATE, document_type=DocumentTypes.PROJECT, document_id=project_id,
                     project_id=project_id, previous_object=previous_state, new_object=project.to_mongo().to_dict(),
                     changes=changes)
    return {'message': f'Project {project_id} updated'}

def delete_project(project_id):
    """Permanently delete an ARCHIVED project with its models, records, links and files (stored files only when no
    other project links them). Audit rows are kept, plus one DELETE row with the counts."""
    user = user_helper.get_current_user()
    project = get_project(project_id)
    if not project.archived:
        raise Conflict(description="Archive the project before deleting it")
    previous_state = project.to_mongo().to_dict()
    links = FileLink.objects(project_id=project_id)
    hashes = set(links.scalar('hash'))
    counts = dict(models=ResearchModel.objects(project_id=project_id).count(),
                  records=ResearchItem.objects(project_id=project_id).count(), links=links.count())
    ResearchItem.objects(project_id=project_id).delete()
    links.delete()
    for file_hash in hashes:
        link_service.delete_unbound_file(file_hash)
    ResearchModel.objects(project_id=project_id).delete()
    User.objects(projects=project_id).update(pull__projects=project_id)
    project.delete()
    create_audit_log(user=user.name, action=Actions.DELETE, document_type=DocumentTypes.PROJECT, document_id=project_id,
                     project_id=project_id, previous_object=previous_state, metadata=counts)
    return {'message': f'Project {project_id} deleted', **counts}

def get_project_schema(project_id):
    project = ResearchProject.objects(project_id=project_id).exclude('id','created').first()
    if not project:
        raise NotFound(description=f"Project: {project_id} not found!")
    models = ResearchModel.objects(project_id=project_id).exclude('id','created','created_by').as_pymongo()
    return dict(
        name=project.name,
        version=project.version,
        description=project.description,
        models=list(models)
    )


PROJECT_FIELDS = ('name', 'version', 'description')

def create_project(data, format):
    user = user_helper.get_current_user()
    content = data
    if format == 'yaml':
        content, error = schema.validate_yaml(data)
        if error:
            raise BadRequest(description=f"{error['error']}: {error['details']}")
    if not hasattr(content, 'get'):
        raise BadRequest(description="The project definition must be an object")
    name = content.get('name')
    version = content.get('version')
    if not all([name,version]):
        raise BadRequest(description=f"name and version are required")
    for label, value in (("Project name", name), ("Project version", version)):
        problem = schema.name_error(label, value if isinstance(value, str) else str(value))
        if problem:
            raise BadRequest(description=problem)
    project_id = f"{name}_{version}"

    errors = schema.validate_research_project_schema(content)
    if errors:
        raise BadRequest(description=f"{'; '.join(errors)}")
    ##CHANGE ID FIELDS TO REQUIRED
    convert_id_fields_to_required(content) 

    #pop out models
    schema_models = content.pop('models', None) or []

    existing_project = ResearchProject.objects(project_id=project_id).first()
    if existing_project:
        raise Conflict(description=f"Project: {project_id} already exists")
    if AuditLog.objects(project_id=project_id).first():
        # its audit rows (kept after a delete) hold copies of the old records: a new project must not inherit them
        raise Conflict(description=f"Project id {project_id} was used by a deleted project; choose another name or version")

    # only the documented project keys come from the client; project_id/created_by/archived are server-owned
    project_to_save = ResearchProject(**{k: content[k] for k in PROJECT_FIELDS if k in content})
    project_to_save.project_id = project_id
    project_to_save.created_by = user.name
    models = [ResearchModel(project_id=project_id, created_by=user.name,
                            **{k: v for k, v in model.items() if k in schema.MODEL_FIELDS})
              for model in schema_models]
    try:
        project_to_save.save()
    except NotUniqueError:
        # a simultaneous request created it first: it owns the project and its models, so nothing is rolled back here
        raise Conflict(description=f"Project: {project_id} already exists")
    except Exception as error:
        raise BadRequest(description=f"Error saving the research project: {error}")
    try:
        if models:
            ResearchModel.objects.insert(models)
    except Exception as error:
        # the project above is ours: undo it with its models
        ResearchModel.objects(project_id=project_id).delete()
        ResearchProject.objects(project_id=project_id).delete()
        raise BadRequest(description=f"Error saving the research project: {error}")
    
    # Create audit log for project creation
    create_audit_log(
        user=user.name,
        action=Actions.CREATE,
        document_type=DocumentTypes.PROJECT,
        document_id=project_id,
        project_id=project_id,
        new_object=project_to_save.to_mongo().to_dict(),
        metadata={'created_models': [model.get('name') for model in schema_models]}
    )
    
    # Create audit logs for each model creation
    create_audit_logs(
        dict(user=user.name, action=Actions.CREATE, document_type=DocumentTypes.MODEL,
             document_id=model.name, project_id=project_id, new_object=model.to_mongo().to_dict())
        for model in models
    )

    user.modify(push__projects=project_id)
    return f"Project {project_to_save.project_id} correctly saved"

def convert_id_fields_to_required(data):
    for model in data.get('models', []):
        for id_field in model.get('id_format'):
            for attr in model.get('fields'):
                if attr['key'] == id_field:
                    attr['required'] = True

