from db.enums import Roles
from .common import gate

def project_access_required(allow_archived=False):
    """Any member of the project (any role), or an admin. `allow_archived`: a POST that only reads (export)."""
    return gate(project_scoped=True, allow_archived=allow_archived)

def project_edit_access_required(allow_archived=False):
    """Project manager of the project, or an admin. Writes to an archived project are refused unless `allow_archived`."""
    return gate(roles=[Roles.PROJECTS_MANAGER], project_scoped=True, allow_archived=allow_archived)

def project_data_edit_access_required():
    """Data manager or project manager of the project, or an admin."""
    return gate(roles=[Roles.DATA_MANAGER, Roles.PROJECTS_MANAGER], project_scoped=True)
