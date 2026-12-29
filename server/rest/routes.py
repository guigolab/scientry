from .stats import stats_controller
from .upload import upload_controller
from .lookup import lookup_controller
from .user import users_controller
from .record import records_controller
from .project import projects_controller
from .research_models import model_controller
from .file import file_controller
from .links import link_controller
from .audit import audit_controller
from werkzeug.routing import PathConverter

class TextConverter(PathConverter):
    """A name or id with any character in it. `path` refuses a slash at the start: the browser would then be sent on to
    the address without it, which is another record."""
    regex = '(?s:.+)'

def initialize_routes(api):
    api_prefix = '/api'
    api.app.url_map.converters['text'] = TextConverter

    ## AUTH
    auth_routes = [
        (users_controller.LoginApi, '/auth/login'),
        (users_controller.LogoutApi, '/auth/logout'),
    ]

    ## USERS
    user_routes = [
        (users_controller.UsersApi, '/users', '/users/<name>'),
        (users_controller.UserProjectsApi, '/users/<name>/projects'),
        (users_controller.UserPasswordApi, '/users/<name>/password'),
    ]

    ## GLOBAL STATS / LOOKUP
    global_routes = [
        (stats_controller.LookupApi, '/lookup'),
        (file_controller.FileAPI, '/files/<hash>/download'),
        (file_controller.ProjectFilesAPI, '/projects/<project_id>/models/<model_name>/files/<type>/download'),
        (audit_controller.AuditLogsAPI, '/audit-logs'),
        (audit_controller.ProjectAuditLogsAPI, '/projects/<project_id>/audit-logs'),
        (audit_controller.DocumentAuditLogsAPI, '/audit-logs/<document_type>/<text:document_id>')
    ]

    ## PROJECTS
    project_routes = [
        (projects_controller.ResearchProjectsApi, '/projects'),
        (projects_controller.ResearchProjectApi, '/projects/<project_id>'),
        (projects_controller.ArchiveResearchProjectApi, '/projects/<project_id>/archive'),
        (projects_controller.UnarchiveResearchProjectApi, '/projects/<project_id>/unarchive'),
        (projects_controller.ResearchProjectSchema, '/projects/<project_id>/schema'),
        (lookup_controller.LookupProjectDataApi, '/projects/<project_id>/lookup'),
    ]

    ## MODELS
    model_routes = [
        (model_controller.ModelsApi, '/models'),
        (model_controller.ProjectModelsApi, '/projects/<project_id>/models'),
        (model_controller.ProjectModelApi, '/projects/<project_id>/models/<model_name>'),
        (model_controller.RelatedModelRecordCount, '/projects/<project_id>/models/<model_name>/related_models_count'),

        (model_controller.EditModelFieldDescriptionApi, '/projects/<project_id>/models/<model_name>/fields/<text:field_key>/description'),
        (lookup_controller.LookupModelDataApi, '/projects/<project_id>/models/<model_name>/lookup'),
        (stats_controller.ModelStatsApi, '/projects/<project_id>/models/<model_name>/stats/<text:field>'),
    ]

    ## RECORDS
    record_routes = [
        (stats_controller.RecordStatsApi, '/records/stats/<text:field>'),
        (records_controller.ItemsByProjectModelApi, '/projects/<project_id>/models/<model_name>/records'),
        (upload_controller.TsvUploadApi, '/projects/<project_id>/models/<model_name>/records/upload'),
        (records_controller.ExportSelectedItemsApi, '/projects/<project_id>/models/<model_name>/records/export'),
        (records_controller.ItemByProjectModelApi, '/projects/<project_id>/models/<model_name>/records/<text:record_id>'),
        (records_controller.RelatedItemsByProjectModelApi, '/projects/<project_id>/models/<model_name>/records/<text:record_id>/related_records'),
    ]
    link_routes = [
        (link_controller.LinksAPI, '/links'),
        (stats_controller.LinkStatsApi, '/links/stats/<text:field>'),
        (link_controller.ProjectModelLinksAPI, '/projects/<project_id>/models/<model_name>/links'),
        (link_controller.ProjectModelLinkAPI, '/projects/<project_id>/models/<model_name>/links/<type>/<text:name>'),
    ]


    # Combine all route groups
    all_routes = (
        auth_routes + user_routes + global_routes +
        project_routes + model_routes + record_routes +
        link_routes
    )

    # Register all routes with prefix
    for resource, *paths in all_routes:
        api.add_resource(resource, *(api_prefix + path for path in paths))
