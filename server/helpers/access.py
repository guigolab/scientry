from db.enums import Roles
from werkzeug.exceptions import Forbidden

def scope_args_to_user(args, user):
    """Plain-dict copy of a query string restricted to the projects `user` may read.

    Admins are not restricted. Others: an explicit `project_id` must be one of their projects
    (403 otherwise); without it the query is limited to all of their projects. Any other
    `project_id__<op>` filter is dropped so it cannot widen the scope.
    """
    scoped = {k: args[k] for k in args}
    if user.role == Roles.ADMIN:
        return scoped
    for key in [k for k in scoped if k.startswith('project_id__')]:
        del scoped[key]
    project_id = scoped.get('project_id')
    if project_id:
        if project_id not in user.projects:
            raise Forbidden(description="You don't have access to this project")
    else:
        # [None] never matches (project_id is required) and, unlike [], is not skipped by create_query
        scoped['project_id__in'] = list(user.projects) or [None]
    return scoped
