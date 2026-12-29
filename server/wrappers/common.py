from flask import Response, request
import json
from flask_jwt_extended import verify_jwt_in_request
from functools import wraps
from helpers.user import find_current_user
from db.enums import Roles
from db.models import ResearchProject

def deny(message):
    return Response(json.dumps(dict(message=message)), mimetype="application/json", status=403)

SAFE_METHODS = ('GET', 'HEAD', 'OPTIONS')

def archived_write(project_id, allow_archived):
    """True when this request would write to an archived project (admins included)."""
    if allow_archived or request.method in SAFE_METHODS or not project_id:
        return False
    return bool(ResearchProject.objects(project_id=project_id, archived=True).only('id').first())

NO_ACCESS = "You don't have access to this project"

def gate(roles=None, project_scoped=False, role_message=NO_ACCESS, allow_archived=False):
    """Decorator factory shared by every role/project check.

    Role and project membership are read from the DB (not from the JWT claims, which can be
    days stale). Admins pass every gate. `roles`: roles allowed besides admin (None = any role).
    `project_scoped`: the user must also list the `project_id` URL argument in `user.projects`; writes (non-GET)
    to an archived project are refused for everyone unless `allow_archived` (archive/unarchive/delete routes).
    """
    def wrapper(fn):
        @wraps(fn)
        def decorator(*args, **kwargs):
            verify_jwt_in_request()
            user = find_current_user()
            if not user:
                return deny("User not found")
            if user.role != Roles.ADMIN:
                if roles is not None and user.role not in roles:
                    return deny(role_message)
                if project_scoped and kwargs.get('project_id') not in user.projects:
                    return deny(NO_ACCESS)
            if project_scoped and archived_write(kwargs.get('project_id'), allow_archived):
                return deny("This project is archived and read-only; unarchive it to make changes")
            return fn(*args, **kwargs)
        return decorator
    return wrapper
