from db.models import ResearchProject,ResearchModel,ResearchItem
from mongoengine.queryset.visitor import Q
from werkzeug.exceptions import NotFound,Conflict,BadRequest
from helpers import schema, user as user_helper
from ..audit.audit_service import create_audit_log, create_audit_logs
from db.enums import Actions, DocumentTypes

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

def get_projects(offset=0,limit=20,
                filter=None,sort_order=None, archived=None, project_ids=None, **_ignored):
    """`project_ids`: restrict to these projects (None = all). Unknown query-string keys are ignored."""
    archived = True if archived and archived == 'true' else False    
    projects = ResearchProject.objects(archived=archived).exclude('id')
    if project_ids is not None:
        projects = projects.filter(project_id__in=project_ids)
    if filter:
        projects= projects.filter(Q(name__icontains=filter))
    if sort_order:
        sort_column = "name"
        sort = '-'+sort_column if sort_order == 'desc' else sort_column
        projects = projects.order_by(sort)
    return projects.count(), list(projects.skip(int(offset)).limit(int(limit)).as_pymongo())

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

    # only the documented project keys come from the client; project_id/created_by/archived are server-owned
    project_to_save = ResearchProject(**{k: content[k] for k in PROJECT_FIELDS if k in content})
    project_to_save.project_id = project_id
    project_to_save.created_by = user.name
    models = [ResearchModel(project_id=project_id, created_by=user.name,
                            **{k: v for k, v in model.items() if k in schema.MODEL_FIELDS})
              for model in schema_models]
    try:
        # project first (unique project_id), models second; undo both if anything fails
        project_to_save.save()
        if models:
            ResearchModel.objects.insert(models)
    except Exception as error:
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

