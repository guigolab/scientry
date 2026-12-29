from db.models import User,ResearchProject
from db.enums import Roles, Actions, DocumentTypes
from mongoengine.queryset.visitor import Q
from mongoengine.errors import NotUniqueError, ValidationError
from werkzeug.exceptions import BadRequest, NotFound, Conflict, Forbidden
from werkzeug.security import generate_password_hash, check_password_hash
from helpers import auth, data as data_helper, schema
from ..audit.audit_service import create_audit_log
from ..project.projects_service import get_projects
import hmac
import logging

log = logging.getLogger(__name__)

FIELDS_TO_EXCLUDE=['password','id','created']
# the only keys a client may write on a user (everything else, incl. mongoengine operators, is rejected)
WRITABLE_FIELDS={'name','password','role','projects','avatar'}
HASH_PREFIXES=('pbkdf2:','scrypt:')
MIN_PASSWORD_LENGTH=8

def _hash_new_password(password):
    """For a password somebody chooses now: shorter ones from before keep working."""
    if len(password) < MIN_PASSWORD_LENGTH:
        raise BadRequest(description=f"The password must have at least {MIN_PASSWORD_LENGTH} characters")
    return generate_password_hash(password)

def verify_password(stored, given):
    """Check `given` against `stored`; legacy rows still hold the clear-text password."""
    if not isinstance(stored, str) or not isinstance(given, str):
        return False
    if stored.startswith(HASH_PREFIXES):
        return check_password_hash(stored, given)
    return hmac.compare_digest(stored.encode(), given.encode())

def create_first_admin(name, password):
    """At every start, in all workers at the same moment: the unique name lets only one of them create the admin."""
    try:
        if not User.objects(role=Roles.ADMIN).first():
            User(name=name, password=generate_password_hash(password), role=Roles.ADMIN).save()
    except NotUniqueError:
        if not User.objects(role=Roles.ADMIN).first():
            log.error("There is no admin, and none was created: %s is already the name of another user", name)
    except Exception:
        log.exception("The first admin could not be created")

def get_users(offset=0,limit=20,
                filter=None, project=None, actor=None, **_ignored):
    """`actor`: a non-admin only sees users that share a project with them, users with no project yet (the pool
    they add to their projects) and themselves. Unknown query-string keys are ignored."""
    users = User.objects().exclude(*FIELDS_TO_EXCLUDE)
    if actor is not None and not _is_admin(actor):
        users = users.filter(Q(projects__in=list(actor.projects)) | Q(projects__size=0) | Q(projects__exists=False)
                             | Q(name=actor.name))
    if project:
        users = users.filter(projects__in=visible_projects(None, [project], actor))
    if filter:
        users = users.filter(Q(name__icontains=filter))
    limit, offset = data_helper.get_pagination(dict(limit=limit, offset=offset))
    return users.count(), users.order_by('-id')[offset:offset+limit]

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

def visible_projects(name, projects, actor):
    """The part of user `name`'s projects that `actor` may know about: a non-admin only sees shared ones."""
    if actor is None or _is_admin(actor) or actor.name == name:
        return projects
    return sorted(set(projects) & set(actor.projects))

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

def _keep_an_admin(before, message):
    """Run after the write: two admins removing each other at the same moment both pass the pre-check, so
    if no admin is left, store the user as `before`. shortcut: if both racers undo, both changes revert (nothing lost)."""
    if User.objects(role=Roles.ADMIN).count() == 0:
        User._get_collection().replace_one({'_id': before['_id']}, before, upsert=True)
        raise Conflict(description=message)

def _write(change, name):
    """Run a database write: a taken name is a 409, a wrong value a 400, and anything unexpected also goes to the log."""
    try:
        return change()
    except NotUniqueError:
        raise Conflict(description=f"{name} already exists")
    except ValidationError as e:  # e.g. an unknown role
        raise BadRequest(description=f"Error: {e}")
    except Exception as e:
        log.exception("User %s could not be written", name)
        raise BadRequest(description=f"Error: {e}")

def _history_state(user):
    """What the history keeps of a user, named one by one: a password or its hash must never get in."""
    stored = user.to_mongo()
    state = {k: stored[k] for k in ('name', 'role', 'avatar') if k in stored}
    state['projects'] = sorted(user.projects)  # their order means nothing
    return state

def _add_to_history(actor, action, name, **states):
    create_audit_log(user=actor.name if actor else 'system', action=action, document_type=DocumentTypes.USER,
                     document_id=name, **states)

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
    payload['password'] = _hash_new_password(payload['password'])

    user = _write(User(**payload).save, name)
    _add_to_history(actor, Actions.CREATE, name, new_object=_history_state(user))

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
    before = _history_state(ex_user)
    if actor is not None and not _is_admin(actor):
        if _is_admin(ex_user):
            raise Forbidden(description="Only admins can modify admin users")
        is_self = ex_user.name == actor.name
        new_role = 'role' in payload and payload['role'] != before.get('role')  # the forms always send the role along
        if new_role and payload['role'] in (Roles.ADMIN.value, Roles.PROJECTS_MANAGER.value):
            raise Forbidden(description="Only admins can grant the admin or project manager role")
        if new_role and is_self:
            raise Forbidden(description="Only admins can change your role")
        # these three count in every project of the user, not only in the ones shared with the actor
        if not is_self and (new_role or 'password' in payload or payload.get('name', name) != name):
            if ex_user.role == Roles.PROJECTS_MANAGER:
                raise Forbidden(description="Only admins can change the name, role or password of another project manager")
            if not set(ex_user.projects) <= set(actor.projects):
                raise Forbidden(description="Only admins can change the name, role or password of a user who also works in other projects")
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
        payload['password'] = _hash_new_password(payload['password'])
    stored = ex_user.to_mongo().to_dict()
    _write(lambda: ex_user.modify(**payload), payload.get('name', name))
    if demoting:
        _keep_an_admin(stored, "Cannot demote the last admin")

    after = _history_state(ex_user)
    changes = {k: after.get(k) for k in {**before, **after} if after.get(k) != before.get(k)}
    if 'password' in payload:
        changes['password'] = 'changed'
    if changes:
        _add_to_history(actor, Actions.UPDATE, ex_user.name, previous_object=before, new_object=after, changes=changes)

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
    actor.update(password=_hash_new_password(new))
    _add_to_history(actor, Actions.UPDATE, name, changes={'password': 'changed'})
    return 'Password changed', 200

def delete_user(name, actor=None):
    ex_user = User.objects(name=name).first()
    if not ex_user:
        raise NotFound(description=f"{name} not found")
    if actor is not None and actor.name == name:
        raise BadRequest(description="You cannot delete your own account")
    if _is_last_admin(ex_user):
        raise Conflict(description="Cannot delete the last admin")
    _write(ex_user.delete, name)
    if _is_admin(ex_user):
        _keep_an_admin(ex_user.to_mongo().to_dict(), "Cannot delete the last admin")
    _add_to_history(actor, Actions.DELETE, name, previous_object=_history_state(ex_user))

    return f'{name} correctly deleted', 201

def get_user(name, actor=None):
    user = User.objects(name=name).exclude('password').first()
    if not user:
        raise NotFound(description=f"{name} not found")
    _check_manages(actor, user)
    user.projects = visible_projects(name, user.projects, actor)  # only in this answer, never saved
    return user

def login_user(data):
    req_fields = ['name','password']
    missing_fields = [k for k in req_fields if not isinstance(data, dict) or not data.get(k)]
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
        user.update(password=generate_password_hash(pwd))
    user_to_dict = user.to_mongo().to_dict()
    user_to_dict.pop('_id', None)
    user_to_dict.pop('password', None)
    response = auth.set_token(user_to_dict)
    
    return response

def get_related_projects(name, actor=None, **args):
    """One page of the projects of user `name` (those that `actor` may see); `args` as in get_projects."""
    return get_projects(**{**args, 'project_ids': list(get_user(name, actor).projects)})
