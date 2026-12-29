"""users_service, helpers.user / helpers.auth, JWT role wrappers and the auth/users HTTP endpoints."""
import json
from datetime import datetime, timedelta, timezone

import pytest
from bson import ObjectId
from flask import jsonify
from flask_jwt_extended import create_access_token, jwt_required
from werkzeug.exceptions import BadRequest, Conflict, NotFound, Unauthorized

from db.enums import Roles
from db.models import ResearchProject, User
from helpers import user as user_helper
from rest.user import users_service as us
from wrappers import admin, project_access, project_manager


# ---------------------------------------------------------------- service layer
class TestCreateUser:
    def test_ok(self, project):
        msg, status = us.create_user({"name": "bob", "password": "long-enough", "role": "researcher", "projects": ["p_1"]})
        assert status == 201 and msg == "bob correctly created"
        u = User.objects.get(name="bob")
        assert u.role == Roles.RESEARCHER and u.projects == ["p_1"]

    @pytest.mark.parametrize("data,missing", [({}, "name password"), ({"name": "a"}, "password"),
                                              ({"password": "a"}, "name"), ({"name": "", "password": ""}, "name password")])
    def test_mandatory(self, data, missing):
        with pytest.raises(BadRequest, match=missing):
            us.create_user(data)

    def test_unknown_project(self):
        with pytest.raises(BadRequest, match="ghost not found"):
            us.create_user({"name": "a", "password": "b", "role": "admin", "projects": ["ghost"]})

    def test_duplicate_name_is_conflict(self, make_user):
        make_user("bob")
        with pytest.raises(Conflict, match="bob already exists"):
            us.create_user({"name": "bob", "password": "long-enough", "role": "admin"})

    @pytest.mark.parametrize("role", ["superuser", None, ""])
    def test_invalid_or_missing_role(self, role):
        data = {"name": "a", "password": "long-enough"}
        if role is not None:
            data["role"] = role
        with pytest.raises(BadRequest):
            us.create_user(data)
        assert User.objects.count() == 0

    def test_password_is_not_stored_in_clear(self):
        us.create_user({"name": "bob", "password": "s3cret-word", "role": "researcher"})
        assert User.objects.get(name="bob").password != "s3cret-word"


class TestUpdateDeleteGet:
    def test_update(self, make_user, project):
        make_user("bob", Roles.RESEARCHER)
        assert us.update_user("bob", {"role": "data_manager", "projects": ["p_1"]}) == ("bob correctly updated", 201)
        u = User.objects.get(name="bob")
        assert u.role == Roles.DATA_MANAGER and u.projects == ["p_1"]

    def test_update_unknown_user_and_project(self, make_user):
        with pytest.raises(NotFound):
            us.update_user("ghost", {})
        make_user("bob")
        with pytest.raises(BadRequest, match="nope not found"):
            us.update_user("bob", {"projects": ["nope"]})

    def test_update_empty_payload_is_bad_request(self, make_user):
        make_user("bob")
        with pytest.raises(BadRequest, match="No update parameters"):
            us.update_user("bob", {})

    def test_delete(self, make_user):
        make_user("bob")
        make_user("root")  # bob is an admin: he may go because another admin remains
        assert us.delete_user("bob") == ("bob correctly deleted", 201)
        with pytest.raises(NotFound):
            us.delete_user("bob")

    def test_get_user(self, make_user):
        make_user("bob")
        assert us.get_user("bob").name == "bob"
        with pytest.raises(NotFound):
            us.get_user("ghost")

    def test_get_users_filter_project_and_pagination(self, make_user, project):
        make_user("alice", projects=["p_1"])
        make_user("bob")
        make_user("alina")
        total, rows = us.get_users(filter="ALI")
        assert total == 2 and sorted(u.name for u in rows) == ["alice", "alina"]
        assert us.get_users(project="p_1")[0] == 1
        total, rows = us.get_users(offset="1", limit="1")
        assert total == 3 and len(list(rows)) == 1

    def test_get_users_excludes_password(self, make_user):
        make_user("bob")
        _, rows = us.get_users()
        assert all(u.password is None for u in rows)

    def test_get_users_the_newest_first(self):
        ids = [ObjectId() for _ in range(3)]
        for i in (2, 0, 1):
            User(id=ids[i], name=f"u{i}", password="x", role=Roles.RESEARCHER).save()
        assert [us.get_users(offset=i, limit=1)[1][0].name for i in range(3)] == ["u2", "u1", "u0"]
        assert [u.name for u in us.get_users(offset="-1", limit="0")[1]] == ["u2"]      # clamped as in every other list

    def test_rename_to_a_name_that_is_taken_is_a_conflict(self, make_user):
        make_user("bob")
        make_user("amy")
        with pytest.raises(Conflict, match="amy already exists"):
            us.update_user("bob", {"name": "amy"})

    def test_update_rejects_unknown_keys(self, make_user):
        make_user("bob")
        with pytest.raises(BadRequest):
            us.update_user("bob", {"set__password": "hacked"})


class TestRelatedProjects:
    @pytest.fixture(autouse=True)
    def seed(self, make_user):
        for i, (n, arch) in enumerate([("alpha", False), ("beta", False), ("gamma", True), ("delta", False)]):
            ResearchProject(project_id=f"p{i}", name=n, version="1", archived=arch).save()
        make_user("u", projects=["p0", "p1", "p2"])

    def test_default_hides_archived_and_foreign_projects(self):
        total, rows = us.get_related_projects("u")
        assert total == 2 and sorted(r["name"] for r in rows) == ["alpha", "beta"]

    def test_archived_flag_filter_sort_page(self):
        assert [r["name"] for r in us.get_related_projects("u", archived="true")[1]] == ["gamma"]
        assert [r["name"] for r in us.get_related_projects("u", filter="BET")[1]] == ["beta"]
        assert [r["name"] for r in us.get_related_projects("u", sort_order="desc")[1]] == ["beta", "alpha"]
        assert [r["name"] for r in us.get_related_projects("u", sort_order="asc", offset=1, limit=1)[1]] == ["beta"]

    def test_unknown_user(self):
        with pytest.raises(NotFound):
            us.get_related_projects("ghost")

    def test_string_offset_and_limit(self):
        total, rows = us.get_related_projects("u", offset="0", limit="1")
        assert len(rows) == 1


class TestLoginService:
    def test_missing_fields(self):
        with pytest.raises(BadRequest, match="name password"):
            us.login_user({})
        with pytest.raises(BadRequest, match="password"):
            us.login_user({"name": "a"})

    def test_wrong_credentials(self, make_user):
        make_user("bob", password="right")
        for pwd in ("wrong", "RIGHT"):
            with pytest.raises(BadRequest, match="Wrong name or password"):
                us.login_user({"name": "bob", "password": pwd})
        with pytest.raises(BadRequest, match="Wrong name or password"):
            us.login_user({"name": "ghost", "password": "right"})

    def test_success_sets_cookie_and_hides_password(self, app, make_user):
        make_user("bob", Roles.PROJECTS_MANAGER, password="right")
        with app.test_request_context():
            resp = us.login_user({"name": "bob", "password": "right"})
        body = json.loads(resp.get_data())
        assert body["name"] == "bob" and body["role"] == "project_manager" and "password" not in body
        assert "access_token_cookie=" in resp.headers["Set-Cookie"] and "HttpOnly" in resp.headers["Set-Cookie"]

    def test_operator_injection_in_password_is_rejected(self, app, make_user):
        make_user("admin", password="right")
        with app.test_request_context():
            with pytest.raises(BadRequest):
                us.login_user({"name": "admin", "password": {"$ne": ""}})

    def test_operator_injection_in_name_is_rejected(self, app, make_user):
        make_user("admin", password="right")
        with app.test_request_context():
            with pytest.raises(BadRequest):
                us.login_user({"name": {"$ne": ""}, "password": "right"})


# ---------------------------------------------------------------- helpers.user.get_current_user
class TestGetCurrentUser:
    @pytest.fixture
    def whoami(self, app):
        @app.route("/_whoami")
        @jwt_required()
        def whoami():
            return jsonify(user_helper.get_current_user().name)
        return "/_whoami"

    def test_returns_db_user(self, client, login, make_user, whoami):
        login(make_user("bob"))
        assert client.get(whoami).get_json() == "bob"

    def test_deleted_user_with_valid_token_is_not_found(self, client, login, make_user, whoami):
        u = make_user("bob")
        login(u)
        u.delete()
        assert client.get(whoami).status_code == 404

    def test_old_login_does_not_open_a_new_account_of_the_same_name(self, client, login, make_user, whoami):
        old = make_user("bob", Roles.RESEARCHER)
        login(old)
        old.delete()
        created = datetime.now(timezone.utc) + timedelta(seconds=2)
        User(id=ObjectId.from_datetime(created), name="bob", password="pw", role=Roles.ADMIN).save()
        assert client.get(whoami).status_code == 404

    def test_no_token_is_401(self, client, whoami):
        assert client.get(whoami).status_code == 401

    def test_outside_jwt_context_is_unauthorized(self, app):
        with app.test_request_context():
            with pytest.raises(Unauthorized, match="Authenticate first"):
                user_helper.get_current_user()


# ---------------------------------------------------------------- HTTP: auth endpoints
class TestAuthEndpoints:
    def test_login_roundtrip_me_logout(self, client, make_user):
        make_user("bob", Roles.RESEARCHER)
        r = client.post("/api/auth/login", json={"name": "bob", "password": "pw"})
        assert r.status_code == 200 and r.get_json()["name"] == "bob" and "password" not in r.get_json()
        me = client.get("/api/auth/login")
        assert me.status_code == 200 and me.get_json()["name"] == "bob" and me.get_json()["role"] == "researcher"
        out = client.get("/api/auth/logout")
        assert out.status_code == 200
        assert "access_token_cookie=;" in out.headers["Set-Cookie"]

    def test_cookie_does_not_grow_with_the_projects(self, client, make_user):
        make_user("bob", projects=[f"a_long_project_name_{i}_1.0" for i in range(110)])
        r = client.post("/api/auth/login", json={"name": "bob", "password": "pw"})
        assert max(len(c) for c in r.headers.getlist("Set-Cookie")) < 4096      # browsers drop a bigger one: no login
        assert len(client.get("/api/auth/login").get_json()["projects"]) == 110

    def test_cookie_of_the_version_before_still_works(self, app, client, make_user):
        make_user("bob", Roles.RESEARCHER, projects=["p_1"])
        with app.app_context():
            token = create_access_token(identity={"name": "bob", "role": "researcher", "projects": ["p_1"]},
                                        additional_claims={"role": "researcher", "username": "bob"})
        client.set_cookie("localhost", "access_token_cookie", token)
        assert client.get("/api/auth/login").get_json() == {"name": "bob", "role": "researcher", "projects": ["p_1"], "avatar": None}

    def test_login_wrong_password(self, client, make_user):
        make_user("bob")
        r = client.post("/api/auth/login", json={"name": "bob", "password": "nope"})
        assert r.status_code == 400 and "Wrong name or password" in r.get_json()["message"]
        assert "Set-Cookie" not in r.headers

    @pytest.mark.parametrize("body", [[], None, "bob", {}])
    def test_login_without_name_and_password(self, client, body):
        assert client.post("/api/auth/login", json=body).status_code == 400

    def test_login_form_encoded(self, client, make_user):
        make_user("bob")
        assert client.post("/api/auth/login", data={"name": "bob", "password": "pw"}).status_code == 200

    def test_me_without_cookie(self, client):
        assert client.get("/api/auth/login").status_code == 401

    def test_garbage_cookie(self, client):
        client.set_cookie("localhost", "access_token_cookie", "not.a.jwt")
        assert client.get("/api/auth/login").status_code in (401, 422)

    def test_http_login_operator_injection(self, client, make_user):
        make_user("admin", Roles.ADMIN, password="secret")
        r = client.post("/api/auth/login", json={"name": "admin", "password": {"$ne": ""}})
        assert r.status_code != 200


# ---------------------------------------------------------------- HTTP: role gates
class TestUsersEndpointsRoles:
    def test_list_requires_project_manager_or_admin(self, client, login, make_user):
        make_user("res", Roles.RESEARCHER)
        make_user("dm", Roles.DATA_MANAGER)
        make_user("pm", Roles.PROJECTS_MANAGER)
        make_user("adm", Roles.ADMIN)
        got = {}
        for n in ("res", "dm", "pm", "adm"):
            login(User.objects.get(name=n))
            got[n] = client.get("/api/users").status_code
        assert got == {"res": 403, "dm": 403, "pm": 200, "adm": 200}

    def test_anonymous_gets_401(self, client):
        assert client.get("/api/users").status_code == 401
        assert client.post("/api/users", json={}).status_code == 401

    @pytest.mark.parametrize("path", ["/api/users", "/api/users/adm/projects"])
    def test_unknown_parameters_are_ignored(self, client, login, make_user, path):
        login(make_user("adm", Roles.ADMIN))
        assert client.get(f"{path}?_=1&colour=red&name=x&actor=x&project_ids=x").status_code == 200

    def test_list_payload_has_no_passwords(self, client, login, make_user):
        login(make_user("adm", Roles.ADMIN))
        body = client.get("/api/users").get_json()
        assert body["total"] == 1 and "password" not in body["data"][0]

    def test_delete_is_admin_only(self, client, login, make_user):
        make_user("victim", Roles.RESEARCHER)
        login(make_user("pm", Roles.PROJECTS_MANAGER))
        assert client.delete("/api/users/victim").status_code == 403
        login(make_user("adm", Roles.ADMIN))
        assert client.delete("/api/users/victim").status_code == 201
        assert User.objects(name="victim").count() == 0

    def test_pm_can_create_regular_user(self, client, login, make_user):
        login(make_user("pm", Roles.PROJECTS_MANAGER))
        r = client.post("/api/users", json={"name": "new", "password": "long-enough", "role": "researcher"})
        assert r.status_code == 201 and User.objects.get(name="new").role == Roles.RESEARCHER

    def test_get_single_user(self, client, login, make_user):
        make_user("bob")
        login(make_user("pm", Roles.PROJECTS_MANAGER))
        assert client.get("/api/users/bob").status_code == 200
        assert client.get("/api/users/ghost").status_code == 404

    def test_pm_cannot_create_admin(self, client, login, make_user):
        login(make_user("pm", Roles.PROJECTS_MANAGER))
        client.post("/api/users", json={"name": "evil", "password": "long-enough", "role": "admin"})
        assert User.objects(name="evil", role=Roles.ADMIN).count() == 0

    def test_pm_cannot_modify_admin_or_self_promote(self, client, login, make_user):
        make_user("root", Roles.ADMIN, password="orig")
        login(make_user("pm", Roles.PROJECTS_MANAGER))
        client.put("/api/users/root", json={"password": "pwned-by-pm"})
        client.put("/api/users/pm", json={"role": "admin"})
        assert User.objects.get(name="root").password == "orig"
        assert User.objects.get(name="pm").role == Roles.PROJECTS_MANAGER

    def test_single_user_endpoint_hides_password(self, client, login, make_user):
        make_user("bob", password="topsecret")
        login(make_user("pm", Roles.PROJECTS_MANAGER))
        assert "topsecret" not in client.get("/api/users/bob").get_data(as_text=True)

    def test_user_projects_only_for_self_or_manager(self, client, login, make_user, project):
        make_user("bob", Roles.RESEARCHER, projects=["p_1"])
        login(make_user("eve", Roles.RESEARCHER))
        assert client.get("/api/users/bob/projects").status_code == 403


# ---------------------------------------------------------------- wrappers (unit, on throw-away routes)
@pytest.fixture
def gated(app):
    @app.route("/_admin")
    @jwt_required()
    @admin.admin_required()
    def a():
        return "ok"

    @app.route("/_pm")
    @jwt_required()
    @project_manager.project_manager_required()
    def pm():
        return "ok"

    @app.route("/_read/<project_id>")
    @jwt_required()
    @project_access.project_access_required()
    def read(project_id):
        return "ok"

    @app.route("/_edit/<project_id>")
    @jwt_required()
    @project_access.project_edit_access_required()
    def edit(project_id):
        return "ok"

    @app.route("/_data/<project_id>")
    @jwt_required()
    @project_access.project_data_edit_access_required()
    def data(project_id):
        return "ok"


def codes(client, login, make_user, path, **kw):
    out = {}
    for role in Roles:
        login(make_user(f"u_{role.value}", role, **kw))
        out[role.value] = client.get(path).status_code
    return out


class TestWrappers:
    def test_admin_only(self, gated, client, login, make_user):
        assert codes(client, login, make_user, "/_admin") == \
               {"researcher": 403, "data_manager": 403, "project_manager": 403, "admin": 200}

    def test_project_manager_or_admin(self, gated, client, login, make_user):
        assert codes(client, login, make_user, "/_pm") == \
               {"researcher": 403, "data_manager": 403, "project_manager": 200, "admin": 200}

    def test_read_access_needs_membership_except_admin(self, gated, client, login, make_user, project):
        assert codes(client, login, make_user, "/_read/p_1", projects=[]) == \
               {"researcher": 403, "data_manager": 403, "project_manager": 403, "admin": 200}
        for u in User.objects:
            u.update(projects=["p_1"])
        for role in Roles:
            login(User.objects.get(name=f"u_{role.value}"))
            assert client.get("/_read/p_1").status_code == 200
        assert client.get("/_read/other").status_code in (200, 403)  # last user logged in is admin

    def test_read_access_member_of_other_project_only(self, gated, client, login, make_user):
        login(make_user("r", Roles.RESEARCHER, projects=["p_2"]))
        assert client.get("/_read/p_1").status_code == 403
        assert client.get("/_read/p_2").status_code == 200

    def test_edit_access_is_project_manager_of_project_or_admin(self, gated, client, login, make_user):
        assert codes(client, login, make_user, "/_edit/p_1", projects=["p_1"]) == \
               {"researcher": 403, "data_manager": 403, "project_manager": 200, "admin": 200}
        login(make_user("pm2", Roles.PROJECTS_MANAGER, projects=["p_9"]))
        assert client.get("/_edit/p_1").status_code == 403

    def test_data_edit_access_is_data_or_project_manager_of_project_or_admin(self, gated, client, login, make_user):
        assert codes(client, login, make_user, "/_data/p_1", projects=["p_1"]) == \
               {"researcher": 403, "data_manager": 200, "project_manager": 200, "admin": 200}
        login(make_user("dm2", Roles.DATA_MANAGER, projects=["p_9"]))
        assert client.get("/_data/p_1").status_code == 403

    def test_anonymous_is_401_everywhere(self, gated, client):
        for path in ("/_admin", "/_pm", "/_read/p", "/_edit/p", "/_data/p"):
            assert client.get(path).status_code == 401

    def test_read_access_deleted_user_is_denied(self, gated, client, login, make_user):
        u = make_user("gone", Roles.RESEARCHER, projects=["p_1"])
        login(u)
        u.delete()
        r = client.get("/_read/p_1")
        assert r.status_code == 403 and "not found" in r.get_json()["message"]

    @pytest.mark.parametrize("path", ["/_edit/p_1", "/_data/p_1"])
    def test_deleted_user_gets_clean_denial_on_write_gates(self, gated, client, login, make_user, path):
        u = make_user("gone", Roles.PROJECTS_MANAGER, projects=["p_1"])
        login(u)
        u.delete()
        assert client.get(path).status_code in (401, 403)

    def test_demoted_admin_loses_admin_rights(self, gated, client, login, make_user):
        u = make_user("boss", Roles.ADMIN)
        login(u)
        u.update(role=Roles.RESEARCHER)
        assert client.get("/_admin").status_code == 403

    def test_me_endpoint_reflects_current_projects(self, client, login, make_user, project):
        u = make_user("bob", Roles.RESEARCHER)
        login(u)
        u.update(push__projects="p_1")
        assert client.get("/api/auth/login").get_json()["projects"] == ["p_1"]


# ---------------------------------------------------------------- HTTP: record/link write gates (membership)
class TestWriteEndpointGates:
    @pytest.fixture(autouse=True)
    def world(self, project, make_model):
        make_model("sample", fields=[{"key": "sid", "required": True}], id_format=["sid"])

    def post(self, client, sid="s1"):
        return client.post("/api/projects/p_1/models/sample/records", json={"sid": sid})

    def test_researcher_cannot_create(self, client, login, make_user):
        login(make_user("r", Roles.RESEARCHER, projects=["p_1"]))
        assert self.post(client).status_code == 403

    def test_data_manager_outside_project_cannot_create(self, client, login, make_user):
        login(make_user("d", Roles.DATA_MANAGER, projects=["other"]))
        assert self.post(client).status_code == 403

    def test_data_manager_in_project_can_create_and_conflict_is_409(self, client, login, make_user):
        login(make_user("d", Roles.DATA_MANAGER, projects=["p_1"]))
        assert self.post(client).status_code == 201
        assert self.post(client).status_code == 409

    def test_anonymous(self, client):
        assert self.post(client).status_code == 401

    def test_delete_all_records_gate(self, client, login, make_user):
        login(make_user("r", Roles.RESEARCHER, projects=["p_1"]))
        assert client.delete("/api/projects/p_1/models/sample/records").status_code == 403


    def test_link_delete_requires_write_role(self, client, login, make_user):
        login(make_user("r", Roles.RESEARCHER, projects=["p_1"]))
        assert client.delete("/api/projects/p_1/models/sample/links/protocols/x").status_code == 403

    def test_url_project_not_body_decides_the_gate(self, client, login, make_user, project):
        ResearchProject(project_id="p_2", name="p", version="2").save()
        login(make_user("d", Roles.DATA_MANAGER, projects=["p_1"]))
        assert client.post("/api/projects/p_2/models/sample/records", json={"sid": "x"}).status_code == 403


# ---------------------------------------------------------------- hardening added with the fixes
class TestPasswordsAndLegacyUpgrade:
    def test_created_user_can_log_in_and_stored_value_is_a_hash(self, client):
        us.create_user({"name": "bob", "password": "s3cret-word", "role": "researcher"})
        stored = User.objects.get(name="bob").password
        assert stored != "s3cret-word" and stored.startswith(("pbkdf2:", "scrypt:"))
        assert client.post("/api/auth/login", json={"name": "bob", "password": "s3cret-word"}).status_code == 200
        assert client.post("/api/auth/login", json={"name": "bob", "password": "S3CRET-WORD"}).status_code == 400

    def test_legacy_clear_text_password_is_verified_then_upgraded_in_place(self, client, make_user):
        make_user("old", Roles.RESEARCHER, password="legacy")  # stored in clear, as before the fix
        assert User.objects.get(name="old").password == "legacy"
        assert client.post("/api/auth/login", json={"name": "old", "password": "wrong"}).status_code == 400
        assert User.objects.get(name="old").password == "legacy"  # a failed login upgrades nothing
        r = client.post("/api/auth/login", json={"name": "old", "password": "legacy"})
        assert r.status_code == 200 and "password" not in r.get_json()
        upgraded = User.objects.get(name="old").password
        assert upgraded != "legacy" and upgraded.startswith(("pbkdf2:", "scrypt:"))
        assert client.post("/api/auth/login", json={"name": "old", "password": "legacy"}).status_code == 200

    def test_a_hash_cannot_be_used_as_the_password(self, client):
        us.create_user({"name": "bob", "password": "s3cret-word", "role": "researcher"})
        stored = User.objects.get(name="bob").password
        assert client.post("/api/auth/login", json={"name": "bob", "password": stored}).status_code == 400

    def test_update_hashes_new_password_and_rejects_non_strings(self, make_user):
        make_user("bob")
        us.update_user("bob", {"password": "long-enough"})
        assert User.objects.get(name="bob").password != "long-enough"
        for bad in ({"password": 123}, {"password": ""}, {"projects": "p_1"}, {"role": {"$ne": ""}}):
            with pytest.raises(BadRequest):
                us.update_user("bob", bad)

    def test_pm_cannot_edit_admin_service_level(self, make_user):
        from werkzeug.exceptions import Forbidden
        pm = make_user("pm", Roles.PROJECTS_MANAGER)
        make_user("root", Roles.ADMIN)
        with pytest.raises(Forbidden):
            us.update_user("root", {"projects": []}, actor=pm)
        with pytest.raises(Forbidden):
            us.create_user({"name": "x", "password": "y", "role": "admin"}, actor=pm)
        assert us.create_user({"name": "x", "password": "long-enough", "role": "researcher"}, actor=pm)[1] == 201

    def test_admin_can_create_admin(self, make_user):
        adm = make_user("root", Roles.ADMIN)
        assert us.create_user({"name": "x", "password": "long-enough", "role": "admin"}, actor=adm)[1] == 201


class TestPasswordLength:
    @pytest.mark.parametrize("password,created,changed", [("7-signs", 400, 400), ("8--signs", 201, 200)])
    def test_new_passwords_need_8_characters(self, client, login, make_user, password, created, changed):
        make_user("bob")
        login(make_user("root"))                                               # an older, shorter one still works
        for r, expected in ((client.post("/api/users", json={"name": "new", "password": password, "role": "researcher"}), created),
                            (client.put("/api/users/bob", json={"password": password}), created),
                            (client.put("/api/users/root/password", json={"current_password": "pw", "new_password": password}), changed)):
            assert r.status_code == expected
            assert expected != 400 or "at least 8 characters" in r.get_json()["message"]


class TestAuthorizationUsesTheDatabase:
    def test_removed_from_project_loses_access_immediately(self, client, login, make_user, project):
        u = make_user("m", Roles.RESEARCHER, projects=["p_1"])
        login(u)
        assert client.get("/api/projects/p_1").status_code == 200
        u.update(pull__projects="p_1")
        assert client.get("/api/projects/p_1").status_code == 403

    def test_added_to_project_gains_access_without_new_login(self, client, login, make_user, project):
        u = make_user("m", Roles.RESEARCHER)
        login(u)
        assert client.get("/api/projects/p_1").status_code == 403
        u.update(push__projects="p_1")
        assert client.get("/api/projects/p_1").status_code == 200

    def test_projects_list_only_shows_member_projects(self, client, login, make_user, project):
        ResearchProject(project_id="p_2", name="other", version="1").save()
        login(make_user("m", Roles.RESEARCHER, projects=["p_1"]))
        body = client.get("/api/projects?limit=10&offset=0").get_json()
        assert [p["project_id"] for p in body["data"]] == ["p_1"] and body["total"] == 1
        login(make_user("boss", Roles.ADMIN))
        assert client.get("/api/projects").get_json()["total"] == 2

    def test_unknown_query_keys_do_not_break_the_project_list(self, client, login, make_user, project):
        login(make_user("boss", Roles.ADMIN))
        assert client.get("/api/projects?whatever=1&project_ids=zzz").get_json()["total"] == 1
