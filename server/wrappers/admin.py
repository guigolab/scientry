from .common import gate

def admin_required():
    return gate(roles=[], role_message="Admins only!")
