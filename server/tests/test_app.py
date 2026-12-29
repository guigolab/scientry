"""app.py itself, as uWSGI loads it: cookie settings, no CORS, the size of requests, the first admin."""
import runpy
from pathlib import Path

import mongoengine
import pytest

from db.enums import Roles
from db.models import User
from rest.user import users_service as us

APP = str(Path(__file__).parent.parent / "app.py")
SETTINGS = dict(DB_NAME="x", DB_HOST="x", DB_PORT="1", DB_USER="first", DB_PASS="pw", JWT_SECRET_KEY="test-secret")


def start(monkeypatch, mode="production"):
    for key, value in {**SETTINGS, "FLASK_ENV": mode}.items():
        monkeypatch.setenv(key, value)
    monkeypatch.setattr(mongoengine, "connect", lambda **settings: None)      # stay connected to the test database
    return runpy.run_path(APP)["app"].test_client()


@pytest.mark.parametrize("mode,secure", [("production", True), ("development", False)])
def test_start(monkeypatch, mode, secure):
    client = start(monkeypatch, mode)
    assert User.objects.get().role == Roles.ADMIN
    # the first admin's password comes from the settings and may be short
    r = client.post("/api/auth/login", json={"name": "first", "password": "pw"}, headers={"Origin": "http://localhost:3000"})
    assert r.status_code == 200
    cookie = r.headers["Set-Cookie"]
    assert "HttpOnly" in cookie and "SameSite=Lax" in cookie and ("Secure" in cookie) == secure
    assert not [name for name in r.headers.keys() if name.startswith("Access-Control")]


def test_only_file_uploads_may_be_large(monkeypatch):
    client = start(monkeypatch)
    json, form = "application/json", "multipart/form-data; boundary=x"
    KB, MB = 2**10, 2**20
    for path, kind, size, status in [                                        # 401: not refused for its size
        ("/api/auth/login", json, 16 * KB + 1, 413),
        ("/api/auth/login", form, 16 * KB + 1, 413),
        ("/api/projects", json, 16 * MB, 401),
        ("/api/projects", json, 16 * MB + 1, 413),
        ("/api/projects", form, 16 * MB + 1, 413),
        ("/api/projects/p/models/m/links", form, 16 * MB + 1, 401),
        ("/api/projects/p/models/m/records/upload", form, 16 * MB + 1, 401),
        ("/api/projects/p/models/m/records/upload", json, 16 * MB + 1, 413),
    ]:
        r = client.post(path, data=b"x" * size, content_type=kind)
        assert r.status_code == status, (path, kind, size)


def test_an_unexpected_error_is_answered_and_logged(monkeypatch, caplog):
    client = start(monkeypatch)
    monkeypatch.setattr(us, "login_user", lambda data: 1 / 0)
    r = client.post("/api/auth/login", json={"name": "x", "password": "y"})
    assert r.status_code == 500 and r.get_json()["message"] == "Something went wrong on the server"
    assert "ZeroDivisionError" in caplog.text
    assert client.get("/api/projects").status_code == 401 and client.get("/api/nowhere").status_code == 404


class TestFirstAdmin:
    def test_only_when_there_is_no_admin(self):
        us.create_first_admin("root", "pw")
        us.create_first_admin("other", "pw")                                 # a restart with another name in the settings
        admin = User.objects.get()
        assert admin.name == "root" and admin.role == Roles.ADMIN and us.verify_password(admin.password, "pw")
        assert admin.password.startswith(us.HASH_PREFIXES)

    def test_another_worker_was_faster(self, monkeypatch, caplog):
        save = User.save

        def late(user):
            save(User(name=user.name, password="x", role=Roles.ADMIN))
            save(user)
        monkeypatch.setattr(User, "save", late)
        us.create_first_admin("root", "pw")
        assert User.objects.get().password == "x" and not caplog.records

    def test_a_name_that_is_taken_by_somebody_else_is_logged(self, make_user, caplog):
        make_user("root", Roles.RESEARCHER)
        us.create_first_admin("root", "pw")
        assert "There is no admin" in caplog.text and User.objects.get().role == Roles.RESEARCHER

    def test_any_other_error_is_logged_and_the_server_starts(self, monkeypatch, caplog):
        def broken(user):
            raise RuntimeError("the database is gone")
        monkeypatch.setattr(User, "save", broken)
        us.create_first_admin("root", "pw")
        assert "could not be created" in caplog.text and "the database is gone" in caplog.text


@pytest.mark.parametrize("method,path,body,status", [
    ("get", "/models/sample/records?offset=99999999999999999999", None, 200),
    ("get", "/models/sample/records?sort_column=$x&sort_order=asc", None, 400),
    ("get", "/models/sample/records?sid__size=two", None, 400),
    ("get", "/models/sample/records?q=a%00b", None, 400),
    ("put", "/models/sample/fields/sid/description", ["x"], 400),
    ("put", "/models/sample/fields/sid/description", {"description": ["x"]}, 400),
    ("post", "", {"name": "n", "version": "1", "models": ["x"]}, 400),
])
def test_odd_requests_are_refused_without_a_crash(monkeypatch, project, make_model, method, path, body, status):
    make_model()
    client = start(monkeypatch, "development")
    r = client.post("/api/auth/login", json={"name": "first", "password": "pw"})
    csrf = next(c.split("csrf_access_token=")[1].split(";")[0] for c in r.headers.getlist("Set-Cookie") if "csrf_access" in c)
    url = "/api/projects" + (f"/{project.project_id}{path}" if path else "")
    r = client.open(url, method=method.upper(), json=body, headers={"X-CSRF-TOKEN": csrf})
    assert r.status_code == status, r.data
