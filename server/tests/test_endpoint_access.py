"""HTTP access-control matrix: which endpoints demand a login / project membership.

xfail = the endpoint is reachable but should not be. They flip to XPASS when the gate is added.
"""
import io

import pytest
from werkzeug.datastructures import FileStorage

from db.enums import Roles
from db.models import File, ResearchItem
from rest.links import link_service


@pytest.fixture(autouse=True)
def world(project, make_model, make_user, as_user):
    make_model("sample", fields=[{"key": "sid", "required": True}, {"key": "kind"}], id_format=["sid"])
    ResearchItem(item_id="s1", model_name="sample", project_id="p_1", kind="a").save()
    u = make_user("owner", Roles.DATA_MANAGER, projects=["p_1"])
    as_user(u)
    link_service.upload_link("p_1", "sample", FileStorage(stream=io.BytesIO(b"x"), filename="a.txt"),
                             "prot", "protocols", "owner")


NO_LOGIN_ENDPOINTS = [
    "/api/lookup",
    "/api/projects/p_1/lookup",
    "/api/projects/p_1/models/sample/lookup",
    "/api/projects/p_1/schema",
    "/api/projects/p_1/models/sample/related_models_count",
    "/api/projects/p_1/models/sample/stats/kind",
    "/api/records/stats/kind",
    "/api/links/stats/kind",
]


class TestAnonymousAccess:
    @pytest.mark.parametrize("path", NO_LOGIN_ENDPOINTS)
    def test_requires_login(self, client, path):
        assert client.get(path).status_code == 401

    @pytest.mark.parametrize("path", [
        "/api/projects", "/api/models", "/api/links", "/api/audit-logs", "/api/users",
        "/api/projects/p_1", "/api/projects/p_1/models", "/api/projects/p_1/models/sample",
        "/api/projects/p_1/models/sample/records", "/api/projects/p_1/models/sample/records/s1",
        "/api/projects/p_1/models/sample/links", "/api/projects/p_1/audit-logs",
        "/api/projects/p_1/models/sample/files/protocols/download", "/api/users/owner/projects",
    ])
    def test_these_do_require_login(self, client, path):
        assert client.get(path).status_code == 401

    @pytest.mark.parametrize("method,path", [
        ("post", "/api/projects"), ("post", "/api/projects/p_1/models"), ("put", "/api/projects/p_1/models/sample"),
        ("delete", "/api/projects/p_1/models/sample"), ("post", "/api/projects/p_1/models/sample/records"),
        ("put", "/api/projects/p_1/models/sample/records/s1"), ("delete", "/api/projects/p_1/models/sample/records/s1"),
        ("delete", "/api/projects/p_1/models/sample/records"), ("post", "/api/projects/p_1/models/sample/records/upload"),
        ("post", "/api/projects/p_1/models/sample/links"), ("patch", "/api/projects/p_1/archive"),
        ("patch", "/api/projects/p_1/unarchive"), ("post", "/api/users"), ("put", "/api/users/owner"),
        ("delete", "/api/users/owner"),
    ])
    def test_every_write_requires_login(self, client, method, path):
        assert getattr(client, method)(path, json={}).status_code == 401


class TestWriteRoleMatrix:
    """A researcher / data manager of ANOTHER project must be refused on every write endpoint."""

    WRITES = [
        ("post", "/api/projects/p_1/models/sample/records", {"sid": "n1"}),
        ("put", "/api/projects/p_1/models/sample/records/s1", {"kind": "z"}),
        ("delete", "/api/projects/p_1/models/sample/records/s1", None),
        ("delete", "/api/projects/p_1/models/sample/records", None),
        ("post", "/api/projects/p_1/models", {"name": "m2", "fields": [], "id_format": []}),
        ("put", "/api/projects/p_1/models/sample", {"name": "sample"}),
        ("delete", "/api/projects/p_1/models/sample", None),
        ("patch", "/api/projects/p_1/archive", None),
        ("patch", "/api/projects/p_1/unarchive", None),
    ]

    @pytest.mark.parametrize("role", [Roles.RESEARCHER, Roles.DATA_MANAGER, Roles.PROJECTS_MANAGER])
    @pytest.mark.parametrize("method,path,body", WRITES)
    def test_non_member_forbidden(self, client, login, make_user, role, method, path, body):
        login(make_user("outsider", role, projects=["other"]))
        assert getattr(client, method)(path, json=body).status_code == 403
        assert ResearchItem.objects(project_id="p_1").count() == 1

    @pytest.mark.parametrize("method,path,body", [w for w in WRITES if "/models" in w[1] and "records" not in w[1]
                                                  or "archive" in w[1]])
    def test_data_manager_member_cannot_change_schema_or_archive(self, client, login, make_user, method, path, body):
        login(make_user("dm", Roles.DATA_MANAGER, projects=["p_1"]))
        assert getattr(client, method)(path, json=body).status_code == 403

    def test_researcher_member_cannot_write_records(self, client, login, make_user):
        login(make_user("res", Roles.RESEARCHER, projects=["p_1"]))
        assert client.post("/api/projects/p_1/models/sample/records", json={"sid": "n"}).status_code == 403
        assert client.delete("/api/projects/p_1/models/sample/records/s1").status_code == 403


class TestCrossProjectReads:
    """A logged-in user who is NOT a member of p_1 can currently read it."""

    @pytest.fixture
    def outsider(self, client, login, make_user, as_user):
        return login(make_user("outsider", Roles.RESEARCHER, projects=["p_2"]))

    @pytest.mark.parametrize("path", [
        "/api/projects/p_1",
        "/api/projects/p_1/models",
        "/api/projects/p_1/models/sample",
        "/api/projects/p_1/models/sample/records",
        "/api/projects/p_1/models/sample/records/s1",
        "/api/projects/p_1/models/sample/links",
        "/api/projects/p_1/models/sample/files/protocols/download",
        "/api/links?project_id=p_1",
        "/api/models?project_id=p_1",
        "/api/records/stats/kind?project_id=p_1",
        "/api/links/stats/kind?project_id=p_1",
    ])
    def test_read_requires_membership(self, outsider, client, path):
        r = client.get(path)
        assert r.status_code == 403

    @pytest.mark.parametrize("path", ["/api/links", "/api/models", "/api/records/stats/kind", "/api/links/stats/kind"])
    def test_global_lists_are_scoped_to_member_projects(self, outsider, client, path):
        # no project_id: 200 but never anything from p_1 (the outsider only belongs to p_2)
        r = client.get(path)
        assert r.status_code == 200
        assert "p_1" not in r.get_data(as_text=True)

    def test_project_id_operator_cannot_widen_the_scope(self, outsider, client):
        r = client.get("/api/models?project_id__in=p_1&project_id__ne=zzz")
        assert r.status_code == 200 and "p_1" not in r.get_data(as_text=True)

    def test_membership_is_enforced_for_audit_logs(self, outsider, client):
        assert client.get("/api/projects/p_1/audit-logs").status_code == 403

    def test_global_audit_log_is_admin_only(self, outsider, client):
        assert client.get("/api/audit-logs").status_code == 403

    def test_download_by_hash_requires_membership(self, outsider, client):
        h = File.objects.first().hash
        assert client.get(f"/api/files/{h}/download").status_code == 403

    def test_member_can_read(self, client, login, make_user):
        login(make_user("member", Roles.RESEARCHER, projects=["p_1"]))
        r = client.get("/api/projects/p_1/models/sample/records")
        assert r.status_code == 200 and r.get_json()["total"] == 1

    def test_member_can_download_file(self, client, login, make_user):
        login(make_user("member", Roles.RESEARCHER, projects=["p_1"]))
        h = File.objects.first().hash
        r = client.get(f"/api/files/{h}/download")
        assert r.status_code == 200 and r.data == b"x"
        z = client.get("/api/projects/p_1/models/sample/files/protocols/download")
        assert z.status_code == 200 and z.mimetype == "application/zip"

    def test_unknown_download(self, client, login, make_user):
        login(make_user("member", Roles.RESEARCHER, projects=["p_1"]))
        assert client.get("/api/files/nope/download").status_code == 404
        assert client.get("/api/projects/p_1/models/sample/files/images/download").status_code == 404

    def test_user_projects_of_someone_else(self, outsider, client):
        assert client.get("/api/users/owner/projects").status_code == 403


class TestListEndpointQuirks:

    def test_scope_parameters_in_query_string(self, client, login, make_user):
        login(make_user("adm", Roles.ADMIN))
        assert client.get("/api/projects/p_1/models/sample/records?project_id=p_2").status_code in (200, 400)

    def test_records_listing_roundtrip(self, client, login, make_user):
        login(make_user("adm", Roles.ADMIN))
        r = client.get("/api/projects/p_1/models/sample/records?limit=5&offset=0&sort_column=item_id&sort_order=asc")
        assert r.status_code == 200 and r.get_json()["data"][0]["item_id"] == "s1"
        tsv = client.get("/api/projects/p_1/models/sample/records?format=tsv&fields=item_id,kind")
        assert tsv.status_code == 200 and tsv.data.decode().splitlines() == ["item_id\tkind", "s1\ta"]

    def test_record_not_found_is_404_and_bad_pagination_is_400(self, client, login, make_user):
        login(make_user("adm", Roles.ADMIN))
        assert client.get("/api/projects/p_1/models/sample/records/ghost").status_code == 404
        assert client.get("/api/projects/p_1/models/sample/records?limit=abc").status_code == 400

    def test_full_record_crud_over_http(self, client, login, make_user):
        login(make_user("adm", Roles.ADMIN))
        base = "/api/projects/p_1/models/sample/records"
        assert client.post(base, json={"sid": "n1", "kind": "x"}).status_code == 201
        assert client.put(f"{base}/n1", json={"kind": "y"}).status_code == 201
        assert client.get(f"{base}/n1").get_json()["kind"] == "y"
        assert client.put(f"{base}/n1", json={"sid": "renamed"}).status_code == 400
        assert client.delete(f"{base}/n1").status_code == 201
        assert client.get(f"{base}/n1").status_code == 404
