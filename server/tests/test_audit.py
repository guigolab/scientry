"""The history of user accounts, who can read it, the order of its pages, and errors that must reach the log."""
import json
from datetime import datetime

import pytest
from bson import ObjectId
from werkzeug.exceptions import BadRequest, Conflict

from db.enums import Roles
from db.models import AuditLog, User
from helpers import data
from rest.audit import audit_service
from rest.stats import stats_service
from rest.user import users_service as us


@pytest.fixture
def root(make_user):
    return make_user("root", Roles.ADMIN)


class TestUserHistory:
    def test_every_change_is_written_and_no_password(self, root, project):
        us.create_user({"name": "bob", "password": "secret-one", "role": "researcher"}, actor=root)
        us.update_user("bob", {"name": "bob", "role": "data_manager", "projects": ["p_1"]}, actor=root)
        us.update_user("bob", {"password": "secret-two"}, actor=root)
        us.change_password("bob", {"current_password": "secret-two", "new_password": "secret-three"}, User.objects.get(name="bob"))
        us.update_user("bob", {"role": "data_manager", "projects": ["p_1"]}, actor=root)       # nothing new: no entry
        us.update_user("bob", {"name": "rob", "avatar": "bird"}, actor=root)
        us.update_user("rob", {"avatar": None}, actor=root)
        us.delete_user("rob", actor=root)

        entries = list(AuditLog.objects.order_by("id"))
        assert [(e.user, e.action.value, e.document_id, e.changes) for e in entries] == [
            ("root", "create", "bob", {}),
            ("root", "update", "bob", {"role": "data_manager", "projects": ["p_1"]}),
            ("root", "update", "bob", {"password": "changed"}),
            ("bob", "update", "bob", {"password": "changed"}),
            ("root", "update", "rob", {"name": "rob", "avatar": "bird"}),
            ("root", "update", "rob", {"avatar": None}),
            ("root", "delete", "rob", {}),
        ]
        assert entries[0].new_object == {"name": "bob", "role": "researcher", "projects": []}
        assert (entries[1].previous_object, entries[1].new_object) == (
            {"name": "bob", "role": "researcher", "projects": []}, {"name": "bob", "role": "data_manager", "projects": ["p_1"]})
        assert entries[-1].previous_object == {"name": "rob", "role": "data_manager", "projects": ["p_1"]}
        assert all(e.document_type.value == "user" and e.project_id is None for e in entries)
        stored = str([e.to_mongo().to_dict() for e in entries])
        assert "secret" not in stored and not any(prefix in stored for prefix in us.HASH_PREFIXES)

    def test_a_change_that_is_undone_leaves_the_user_as_before_and_no_entry(self, root, monkeypatch):
        monkeypatch.setattr(us, "_is_last_admin", lambda user: False)          # two admins remove each other at once
        before = User._get_collection().find_one()
        for change in (lambda: us.update_user("root", {"role": "researcher", "password": "another-one"}, actor=root),
                       lambda: us.delete_user("root")):
            with pytest.raises(Conflict):
                change()
            assert User._get_collection().find_one() == before
        assert AuditLog.objects.count() == 0

    @pytest.mark.parametrize("role", [Roles.RESEARCHER, Roles.DATA_MANAGER, Roles.PROJECTS_MANAGER])
    def test_only_admins_can_read_it(self, role, root, project, client, login, make_user):
        us.create_user({"name": "bob", "password": "secret-one", "role": "researcher", "projects": ["p_1"]}, actor=root)
        login(make_user("member", role, projects=["p_1"]))
        for path in ("/api/audit-logs", "/api/audit-logs?document_type=user", "/api/audit-logs/user/bob"):
            assert client.get(path).status_code == 403
        for query in ("", "document_type=user", "document_id=bob", "project_id=", "project_id__exists=false",
                      "project_id__in=None", "project_id__ne=p_1"):
            r = client.get(f"/api/projects/p_1/audit-logs?{query}")
            assert r.status_code == 200 and json.loads(r.data)["total"] == 0, query
        login(root)
        assert json.loads(client.get("/api/audit-logs?document_type=user").data)["total"] == 1


@pytest.mark.parametrize("args,newest_first", [({"sort_column": "timestamp", "sort_order": "desc"}, True),
                                               ({"sort_column": "timestamp", "sort_order": "asc"}, False), ({}, False)])
def test_rows_with_the_same_time_are_each_on_one_page(args, newest_first):
    ids = [ObjectId() for _ in range(5)]
    for i in (3, 0, 4, 1, 2):
        AuditLog(id=ids[i], user="u", action="create", document_type="record", document_id=str(i), project_id="p_1",
                 timestamp=datetime(2026, 1, 1)).save()
    pages = [json.loads(audit_service.get_audit_logs({**args, "limit": "1", "offset": str(i)})[0])["data"] for i in range(5)]
    assert [row["document_id"] for page in pages for row in page] == sorted("01234", reverse=newest_first)


def test_unexpected_errors_reach_the_log_and_mistakes_in_a_request_do_not(monkeypatch, caplog):
    def broken(*args, **kwargs):
        raise RuntimeError("the database is gone")
    monkeypatch.setattr(User, "save", broken)
    monkeypatch.setattr(data, "dump_json", broken)
    for call in (lambda: us.create_user({"name": "bob", "password": "secret-one", "role": "researcher"}),
                 lambda: audit_service.get_audit_logs({}), lambda: stats_service.get_records_stats("kind", {})):
        with pytest.raises(BadRequest):
            call()
    assert [(r.name, str(r.exc_info[1])) for r in caplog.records] == [
        (name, "the database is gone") for name in
        ("rest.user.users_service", "rest.audit.audit_service", "rest.stats.stats_service")]

    monkeypatch.undo()
    caplog.clear()
    for call in (lambda: us.create_user({"name": "bob", "password": "secret-one", "role": "boss"}),
                 lambda: audit_service.get_audit_logs({"colour": "red"}), lambda: audit_service.get_audit_logs({"limit": "x"})):
        with pytest.raises(BadRequest):
            call()
    assert not caplog.records
