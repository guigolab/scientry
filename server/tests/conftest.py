"""Shared fixtures. No real MongoDB: mongoengine is connected to mongomock.

Env vars must be set before importing anything from the server package because
helpers.files / rest.links.link_service read FILES_FOLDER at import time.
"""
import os
import shutil
import sys
import tempfile

_FILES_DIR = tempfile.mkdtemp(prefix="scientry-files-")
os.environ["FILES_FOLDER"] = _FILES_DIR
os.environ.setdefault("JWT_SECRET_KEY", "test-secret")

SERVER_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if SERVER_DIR not in sys.path:
    sys.path.insert(0, SERVER_DIR)

import mongoengine  # noqa: E402
import pytest  # noqa: E402
from flask import Flask  # noqa: E402
from flask_jwt_extended import JWTManager, create_access_token  # noqa: E402

mongoengine.disconnect_all()
mongoengine.connect("scientry_test", host="mongomock://localhost", uuidRepresentation="standard")

from db import models  # noqa: E402
from db.enums import Roles  # noqa: E402


@pytest.fixture(autouse=True)
def clean_db():
    """Empty every collection (and the files dir) between tests."""
    for cls in (models.ResearchProject, models.ResearchModel, models.ResearchItem,
                models.File, models.FileLink, models.User, models.AuditLog):
        cls.drop_collection()
    shutil.rmtree(_FILES_DIR, ignore_errors=True)
    os.makedirs(_FILES_DIR, exist_ok=True)
    yield


@pytest.fixture
def files_dir():
    return _FILES_DIR


@pytest.fixture
def make_user():
    def _make(name="alice", role=Roles.ADMIN, projects=None, password="pw"):
        return models.User(name=name, password=password, role=role, projects=projects or []).save()
    return _make


@pytest.fixture
def as_user(monkeypatch):
    """Make helpers.user.get_current_user() return the given user (service-layer tests)."""
    from helpers import user as user_helper

    def _as(user):
        monkeypatch.setattr(user_helper, "get_current_user", lambda: user)
        return user
    return _as


@pytest.fixture
def project():
    return models.ResearchProject(project_id="p_1", name="p", version="1").save()


@pytest.fixture
def make_model():
    def _make(name="sample", project_id="p_1", fields=None, id_format=None, **kw):
        fields = fields if fields is not None else [{"key": "sid", "type": "text", "required": True}]
        return models.ResearchModel(project_id=project_id, name=name, fields=fields,
                                    id_format=id_format if id_format is not None else ["sid"], **kw).save()
    return _make


@pytest.fixture
def app():
    app = Flask(__name__)
    app.config.update(JWT_SECRET_KEY="test-secret", JWT_TOKEN_LOCATION=["cookies"],
                      JWT_COOKIE_CSRF_PROTECT=False, JWT_COOKIE_SECURE=False,
                      PROPAGATE_EXCEPTIONS=True)  # same as config.BaseConfig
    JWTManager(app)
    from rest import initialize_api
    initialize_api(app)
    return app


@pytest.fixture
def client(app):
    return app.test_client()


@pytest.fixture
def login(client):
    """Log the test client in through the real /api/auth/login endpoint (user must have password 'pw')."""
    def _login(user):
        r = client.post("/api/auth/login", json={"name": user.name, "password": "pw"})
        assert r.status_code == 200, r.data
        return client
    return _login
