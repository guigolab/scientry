from db.enums import Roles
from .common import gate

def project_manager_required():
    return gate(roles=[Roles.PROJECTS_MANAGER], role_message="Project managers only!")
