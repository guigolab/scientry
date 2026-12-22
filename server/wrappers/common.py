from flask import Response
import json
from flask_jwt_extended import verify_jwt_in_request
from functools import wraps
from helpers.user import find_current_user
from db.enums import Roles

def deny(message):
    return Response(json.dumps(dict(message=message)), mimetype="application/json", status=403)

def gate(roles=None, project_scoped=False, role_message=None, project_message="You don't have access to this project"):
    """Decorator factory shared by every role/project check.

    Role and project membership are read from the DB (not from the JWT claims, which can be
    days stale). Admins pass every gate. `roles`: roles allowed besides admin (None = any role).
    `project_scoped`: the user must also list the `project_id` URL argument in `user.projects`.
    """
    role_message = role_message or project_message
    allowed = {r.value for r in roles} if roles is not None else None

    def wrapper(fn):
        @wraps(fn)
        def decorator(*args, **kwargs):
            verify_jwt_in_request()
            user = find_current_user()
            if not user:
                return deny("User not found")
            role = user.role.value if user.role else None
            if role == Roles.ADMIN.value:
                return fn(*args, **kwargs)
            if allowed is not None and role not in allowed:
                return deny(role_message)
            if project_scoped and kwargs.get('project_id') not in user.projects:
                return deny(project_message)
            return fn(*args, **kwargs)
        return decorator
    return wrapper
