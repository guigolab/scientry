from db.models import User,ResearchProject
from db.enums import Roles
from mongoengine.queryset.visitor import Q
from mongoengine.errors import NotUniqueError
from werkzeug.exceptions import BadRequest, NotFound, Conflict, Forbidden
from werkzeug.security import generate_password_hash, check_password_hash
from helpers import auth, schema
from ..project.projects_service import archived_filter, page_projects
import hmac

FIELDS_TO_EXCLUDE=['password','id','created']
# the only keys a client may write on a user (everything else, incl. mongoengine operators, is rejected)
WRITABLE_FIELDS={'name','password','role','projects','avatar'}
HASH_PREFIXES=('pbkdf2:','scrypt:')
MIN_PASSWORD_LENGTH=8

def hash_password(password):
    return generate_password_hash(password)

def verify_password(stored, given):
    """Check `given` against `stored`; legacy rows still hold the clear-text password."""
    if not isinstance(stored, str) or not isinstance(given, str):
        return False
    if stored.startswith(HASH_PREFIXES):
        return check_password_hash(stored, given)
    return hmac.compare_digest(stored.encode(), given.encode())

def get_users(offset=0,limit=20,
                filter=None, project=None, actor=None):
    """`actor`: a non-admin only sees users that share a project with them, users with no project yet (the pool
    they add to their projects) and themselves."""
    users = User.objects().exclude(*FIELDS_TO_EXCLUDE)
    if actor is not None and not _is_admin(actor):
        users = users.filter(Q(projects__in=list(actor.projects)) | Q(projects__size=0) | Q(projects__exists=False)
                             | Q(name=actor.name))
    if project:
        users = users.filter(projects=project)
    if filter:
        users = users.filter(Q(name__icontains=filter))
    return users.count(), users[int(offset):int(offset)+int(limit)]

def _clean_payload(data, require=()):
    """Allow-list and type-check a user payload coming from the client."""
    payload = {k: data[k] for k in data}
    unknown = sorted(set(payload) - WRITABLE_FIELDS)
    if unknown:
        raise BadRequest(description=f"Unknown field(s): {', '.join(unknown)}")
    missing = [k for k in require if not payload.get(k)]
    if missing:
        raise BadRequest(description=f"{' '.join(missing)} is/are mandatory")
    for key in ('name', 'password', 'role'):
        if key in payload and not isinstance(payload[key], str):
            raise BadRequest(description=f"{key} must be a string")
    if 'projects' in payload and not (isinstance(payload['projects'], list) and all(isinstance(p, str) for p in payload['projects'])):
        raise BadRequest(description="projects must be a list of project ids")
    return payload

def _ensure_projects_exist(projects):
    existing_projects = set(ResearchProject.objects(project_id__in=projects).scalar('project_id'))
    for project in projects:
        if project not in existing_projects:
            raise BadRequest(description=f"{project} not found")

def _is_admin(user):
    return bool(user) and user.role == Roles.ADMIN

def _check_manages(actor, user):
    """A non-admin may only touch themselves, users who share a project with them, or users with no project yet."""
    if actor is not None and not _is_admin(actor) and user.name != actor.name \
            and user.projects and not set(user.projects) & set(actor.projects):
        raise Forbidden(description="You can only manage users who belong to one of your projects")

def _check_new_memberships(actor, new_projects):
    """A non-admin can only hand out projects they are a member of themselves."""
    if actor is not None and not _is_admin(actor):
        foreign = sorted(set(new_projects) - set(actor.projects))
        if foreign:
            raise Forbidden(description=f"You cannot add users to projects you are not a member of: {', '.join(foreign)}")

def _is_last_admin(user):
    return _is_admin(user) and User.objects(role=Roles.ADMIN).count() <= 1

def _keep_an_admin(restore, message):
    """Run after the write: two admins removing each other at the same moment both pass the pre-check, so
    if no admin is left, undo this change. shortcut: if both racers undo, both changes revert (nothing lost)."""
    if User.objects(role=Roles.ADMIN).count() == 0:
        restore()
        raise Conflict(description=message)

def create_user(data, actor=None):
    """`actor`: the authenticated user performing the call (None for internal use)."""
    payload = _clean_payload(data, require=('name', 'password'))
    name = payload['name']
    problem = schema.name_error("User name", name)
    if problem:
        raise BadRequest(description=problem)
    if actor is not None and not _is_admin(actor) and payload.get('role') in (Roles.ADMIN.value, Roles.PROJECTS_MANAGER.value):
        raise Forbidden(description="Only admins can create admin or project manager users")

    _ensure_projects_exist(payload.get('projects', []))
    _check_new_memberships(actor, payload.get('projects', []))
    payload['password'] = hash_password(payload['password'])

    try:
        User(**payload).save()

    except NotUniqueError:
        raise Conflict(description=f"{name} already exists")

    except Exception as e:
        raise BadRequest(description=f"Error: {e}")

    return f'{name} correctly created', 201

def update_user(name, data, actor=None):
    ex_user = User.objects(name=name).first()
    if not ex_user:
        raise NotFound(description=f"{name} not found")

    payload = _clean_payload(data)
    if not payload:
        raise BadRequest(description="No update parameters, must provide at least one")
    if 'name' in payload and payload['name'] != ex_user.name:
        problem = schema.name_error("User name", payload['name'])
        if problem:
            raise BadRequest(description=problem)
    _check_manages(actor, ex_user)
    if actor is not None and not _is_admin(actor):
        if _is_admin(ex_user):
            raise Forbidden(description="Only admins can modify admin users")
        if payload.get('role') in (Roles.ADMIN.value, Roles.PROJECTS_MANAGER.value) and payload['role'] != ex_user.role.value:
            raise Forbidden(description="Only admins can grant the admin or project manager role")
        is_self = ex_user.name == actor.name
        if 'role' in payload and payload['role'] != ex_user.role.value and (is_self or ex_user.role == Roles.PROJECTS_MANAGER):
            raise Forbidden(description="Only admins can change the role of a project manager (or your own)")
        if 'password' in payload and ex_user.role == Roles.PROJECTS_MANAGER and not is_self:
            raise Forbidden(description="Only admins can reset the password of another project manager")
    demoting = 'role' in payload and payload['role'] != Roles.ADMIN.value and _is_admin(ex_user)
    if demoting and _is_last_admin(ex_user):
        raise Conflict(description="Cannot demote the last admin")

    if 'projects' in payload:
        _ensure_projects_exist(payload['projects'])
        # only memberships that are new for this user are checked
        _check_new_memberships(actor, set(payload['projects']) - set(ex_user.projects))
        if actor is not None and not _is_admin(actor):
            # a non-admin can remove their own projects from the user, never the ones they do not hold
            payload['projects'] = sorted(set(payload['projects']) | (set(ex_user.projects) - set(actor.projects)))
    if 'password' in payload:
        if not payload['password']:
            raise BadRequest(description="password cannot be empty")
        payload['password'] = hash_password(payload['password'])
    try:
        ex_user.update(**payload)
    except Exception as e:
        raise BadRequest(description=f"Error: {e}")
    if demoting:
        _keep_an_admin(lambda: ex_user.update(role=Roles.ADMIN), "Cannot demote the last admin")

    return f'{name} correctly updated', 201

def change_password(name, data, actor):
    """Self-service: only the account owner, who must give the current password."""
    if actor.name != name:
        raise Forbidden(description="You can only change your own password")
    current, new = data.get('current_password'), data.get('new_password')
    if not isinstance(current, str) or not isinstance(new, str):
        raise BadRequest(description="current_password and new_password are mandatory")
    if not verify_password(actor.password, current):
        raise BadRequest(description="The current password is wrong")
    if len(new) < MIN_PASSWORD_LENGTH:
        raise BadRequest(description=f"The new password must have at least {MIN_PASSWORD_LENGTH} characters")
    actor.update(password=hash_password(new))
    return 'Password changed', 200

def delete_user(name, actor=None):
    ex_user = User.objects(name=name).first()
    if not ex_user:
        raise NotFound(description=f"{name} not found")
    if actor is not None and actor.name == name:
        raise BadRequest(description="You cannot delete your own account")
    if _is_last_admin(ex_user):
        raise Conflict(description="Cannot delete the last admin")
    snapshot = ex_user.to_mongo().to_dict()
    try:
        ex_user.delete()
    except Exception as e:
        raise BadRequest(description=f"Error: {e}")
    if _is_admin(ex_user):
        _keep_an_admin(lambda: User._get_collection().replace_one({'_id': snapshot['_id']}, snapshot, upsert=True),
                       "Cannot delete the last admin")
    
    return f'{name} correctly deleted', 201

def get_user(name, actor=None):
    user = User.objects(name=name).exclude('password').first()
    if not user:
        raise NotFound(description=f"{name} not found")
    _check_manages(actor, user)
    return user
    
def login_user(data):
    req_fields = ['name','password']
    missing_fields = [k for k in req_fields if not data.get(k)]
    if missing_fields:
        raise BadRequest(description=f"{' '.join(missing_fields)} is/are mandatory")
    
    name = data.get('name')
    pwd = data.get('password')
    # reject mongo operators smuggled in as JSON objects ({"$ne": ""}) before they reach a query
    if not isinstance(name, str) or not isinstance(pwd, str):
        raise BadRequest(description="Wrong name or password")

    user = User.objects(name=name).first()
    if not user or not verify_password(user.password, pwd):
        raise BadRequest(description="Wrong name or password")
    if not user.password.startswith(HASH_PREFIXES):
        # legacy clear-text password: upgrade it in place now that it has been verified
        user.update(password=hash_password(pwd))
    user_to_dict = user.to_mongo().to_dict()
    user_to_dict.pop('_id', None)
    user_to_dict.pop('password', None)
    response = auth.set_token(user_to_dict)
    
    return response

def get_related_projects(name, filter=None, offset=0,limit=20,sort_order=None, archived=None, counts=None):
    user = get_user(name)
    query = Q(project_id__in=user.projects, **archived_filter(archived))
    if filter:
        query &= Q(name__icontains=filter)

    projects = ResearchProject.objects(query).exclude('id', 'created')
    
    if sort_order:
        sort_column = "name"
        sort = '-'+sort_column if sort_order == 'desc' else sort_column
        projects = projects.order_by(sort)
        
    return page_projects(projects, offset, limit, counts)
