"""Who may hand out projects / change roles / delete admins (users_service)."""
import json

import pytest
from werkzeug.exceptions import BadRequest, Conflict, Forbidden

from db.enums import Roles
from db.models import ResearchModel, ResearchProject, User
from helpers import schema
from rest.project import projects_service as ps
from rest.user import users_service as us


@pytest.fixture(autouse=True)
def projects():
    for pid in ("p_1", "p_2", "p_3"):
        ResearchProject(project_id=pid, name=pid, version="1").save()


@pytest.fixture
def pm(make_user):
    return make_user("pm", Roles.PROJECTS_MANAGER, projects=["p_1"])


class TestMembershipEscalation:
    def test_pm_cannot_grant_a_foreign_project_to_self(self, pm):
        with pytest.raises(Forbidden, match="p_2"):
            us.update_user("pm", {"projects": ["p_1", "p_2"]}, actor=pm)
        assert User.objects.get(name="pm").projects == ["p_1"]

    def test_pm_cannot_grant_a_foreign_project_to_others(self, pm, make_user):
        make_user("bob", Roles.RESEARCHER)
        with pytest.raises(Forbidden):
            us.update_user("bob", {"projects": ["p_3"]}, actor=pm)

    def test_pm_can_grant_own_projects_keep_and_remove(self, pm, make_user):
        make_user("amy", Roles.RESEARCHER)                                # no project yet: the PM can claim her
        us.update_user("amy", {"projects": ["p_1"]}, actor=pm)
        assert User.objects.get(name="amy").projects == ["p_1"]
        make_user("cat", Roles.RESEARCHER, projects=["p_1", "p_2"])  # p_2 is hidden from the PM
        us.update_user("cat", {"projects": ["p_2", "p_1"]}, actor=pm)          # keeping the hidden one is fine
        us.update_user("cat", {"projects": ["p_2"]}, actor=pm)                 # removing the PM's own project is allowed
        assert User.objects.get(name="cat").projects == ["p_2"]

    def test_pm_cannot_strip_memberships_of_projects_they_do_not_hold(self, pm, make_user):
        make_user("bob", Roles.RESEARCHER, projects=["p_1", "p_2"])
        us.update_user("bob", {"projects": ["p_1"]}, actor=pm)         # tries to drop p_2
        assert sorted(User.objects.get(name="bob").projects) == ["p_1", "p_2"]
        us.update_user("bob", {"projects": []}, actor=pm)              # dropping their own p_1 works
        assert User.objects.get(name="bob").projects == ["p_2"]

    def test_pm_cannot_see_or_edit_users_of_other_teams(self, pm, make_user):
        make_user("bob", Roles.RESEARCHER, projects=["p_2"])
        make_user("amy", Roles.RESEARCHER, projects=["p_1"])
        make_user("new", Roles.RESEARCHER)
        total, found = us.get_users(actor=pm)
        assert sorted(u.name for u in found) == ["amy", "new", "pm"]
        for call in (lambda: us.update_user("bob", {"projects": ["p_1"]}, actor=pm),
                     lambda: us.update_user("bob", {"password": "x"}, actor=pm),
                     lambda: us.get_user("bob", actor=pm)):
            with pytest.raises(Forbidden):
                call()

    def test_create_checks_every_project(self, pm):
        with pytest.raises(Forbidden):
            us.create_user({"name": "n", "password": "x", "role": "researcher", "projects": ["p_1", "p_2"]}, actor=pm)
        us.create_user({"name": "n", "password": "x", "role": "researcher", "projects": ["p_1"]}, actor=pm)
        assert User.objects.get(name="n").projects == ["p_1"]

    def test_admin_can_grant_any_project(self, make_user):
        root = make_user("root", Roles.ADMIN)
        make_user("bob", Roles.RESEARCHER)
        us.update_user("bob", {"projects": ["p_2", "p_3"]}, actor=root)
        us.create_user({"name": "n", "password": "x", "role": "researcher", "projects": ["p_3"]}, actor=root)

    def test_over_http(self, client, login, pm, make_user):
        make_user("bob", Roles.RESEARCHER)
        login(pm)
        assert client.put("/api/users/pm", json={"projects": ["p_1", "p_2"]}).status_code == 403
        assert client.put("/api/users/bob", json={"projects": ["p_1"]}).status_code == 201


class TestProjectManagerRules:
    def test_pm_cannot_change_own_role_but_may_resend_it(self, pm):
        with pytest.raises(Forbidden):
            us.update_user("pm", {"role": "admin"}, actor=pm)
        with pytest.raises(Forbidden):
            us.update_user("pm", {"role": "data_manager"}, actor=pm)
        us.update_user("pm", {"role": "project_manager", "projects": ["p_1"]}, actor=pm)

    def test_pm_cannot_promote_or_create_project_managers(self, pm, make_user):
        make_user("bob", Roles.RESEARCHER, projects=["p_1"])
        with pytest.raises(Forbidden):
            us.update_user("bob", {"role": "project_manager"}, actor=pm)
        with pytest.raises(Forbidden):
            us.create_user({"name": "new_pm", "password": "x", "role": "project_manager", "projects": ["p_1"]}, actor=pm)

    def test_pm_cannot_change_role_or_password_of_another_pm(self, pm, make_user):
        make_user("pm2", Roles.PROJECTS_MANAGER, projects=["p_1"])
        with pytest.raises(Forbidden):
            us.update_user("pm2", {"role": "researcher"}, actor=pm)
        with pytest.raises(Forbidden):
            us.update_user("pm2", {"password": "hacked"}, actor=pm)
        us.update_user("pm2", {"projects": []}, actor=pm)  # other fields stay allowed

    def test_pm_still_manages_data_managers_and_researchers_and_own_password(self, pm, make_user):
        make_user("dm", Roles.DATA_MANAGER)
        us.update_user("dm", {"role": "researcher", "password": "new"}, actor=pm)
        us.update_user("pm", {"password": "mine"}, actor=pm)
        assert User.objects.get(name="dm").role == Roles.RESEARCHER

    def test_admin_may_change_a_pm(self, make_user):
        root = make_user("root", Roles.ADMIN)
        make_user("pm2", Roles.PROJECTS_MANAGER)
        us.update_user("pm2", {"role": "researcher", "password": "x"}, actor=root)


class TestLastAdmin:
    def test_cannot_delete_self(self, make_user):
        root, _ = make_user("root", Roles.ADMIN), make_user("root2", Roles.ADMIN)
        with pytest.raises(BadRequest, match="own account"):
            us.delete_user("root", actor=root)

    def test_cannot_delete_last_admin(self, make_user):
        make_user("root", Roles.ADMIN)
        with pytest.raises(Conflict, match="last admin"):
            us.delete_user("root")
        assert User.objects(name="root").count() == 1

    def test_can_delete_an_admin_when_another_remains(self, make_user):
        root = make_user("root", Roles.ADMIN)
        make_user("root2", Roles.ADMIN)
        assert us.delete_user("root2", actor=root)[1] == 201

    def test_cannot_demote_last_admin(self, make_user):
        root = make_user("root", Roles.ADMIN)
        with pytest.raises(Conflict, match="last admin"):
            us.update_user("root", {"role": "researcher"}, actor=root)
        us.update_user("root", {"role": "admin", "password": "x"}, actor=root)

    def test_can_demote_when_another_admin_remains(self, make_user):
        root = make_user("root", Roles.ADMIN)
        make_user("root2", Roles.ADMIN)
        us.update_user("root", {"role": "researcher"}, actor=root)

    def test_delete_endpoint(self, client, login, make_user):
        login(make_user("root", Roles.ADMIN))
        assert client.delete("/api/users/root").status_code == 400
        make_user("root2", Roles.ADMIN)
        assert client.delete("/api/users/root2").status_code == 201
        assert client.delete("/api/users/root").status_code == 400


class TestCloneOfLegacyModel:
    def test_project_with_exact_case_legacy_names_can_be_cloned(self, make_user, as_user, monkeypatch, tmp_path):
        as_user(make_user("pm", Roles.PROJECTS_MANAGER))
        spec = tmp_path / "s.json"
        spec.write_text("{}")
        monkeypatch.setattr(schema, "JSON_SCHEMA_PATH", str(spec))
        fields = [{"key": k, "type": "text", "required": True} for k in ("Created", "Update", "Reference_id")]
        ps.create_project({"name": "copy", "version": "1", "models": [
            {"name": "m", "fields": fields, "id_format": ["Created"]}]}, "json")
        assert ResearchModel.objects.get(project_id="copy_1").id_format == ["Created"]
