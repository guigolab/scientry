from db.models import User
from werkzeug.exceptions import Unauthorized,NotFound
from flask import g
from flask_jwt_extended import get_jwt

def find_current_user():
    """DB user behind the verified JWT (None if deleted). Cached on flask.g for the request.

    Authorization decisions (role, projects) must come from here, never from the token
    claims: the token lives for days and would keep demoted/removed users' privileges.
    """
    try:
        claims = get_jwt()
        username = claims.get('username') or (claims.get('sub') or {}).get('name')
    except Exception:
        raise Unauthorized(description="Authenticate first")
    cached = g.get('_current_user')
    if cached is not None and cached.name == username:
        return cached
    user = User.objects(name=username).first() if isinstance(username, str) else None
    g._current_user = user
    return user

def get_current_user():
    user = find_current_user()
    if not user:
        raise NotFound(description="User not found")
    return user
