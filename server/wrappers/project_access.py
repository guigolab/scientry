from db.enums import Roles
from .common import gate

def project_access_required():
    """Any member of the project (any role), or an admin."""
    return gate(project_scoped=True)

def project_edit_access_required():
    """Project manager of the project, or an admin."""
    return gate(roles=[Roles.PROJECTS_MANAGER], project_scoped=True)

def project_data_edit_access_required():
    """Data manager or project manager of the project, or an admin."""
    return gate(roles=[Roles.DATA_MANAGER, Roles.PROJECTS_MANAGER], project_scoped=True)
