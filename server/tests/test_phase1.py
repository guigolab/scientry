"""Phase 1 hardening: archived read-only, user scoping, names, filters, exports, new endpoints, migration tool."""
import io
import json

import pytest
from werkzeug.datastructures import FileStorage
from werkzeug.exceptions import BadRequest, Conflict, Forbidden

from db.enums import Roles
from db.models import AuditLog, File, FileLink, ResearchItem, ResearchModel, ResearchProject, User
from rest.links import link_service
from rest.record import records_service as rs
from rest.upload import upload_service
from rest.user import users_service as us
from tools import migrate_db


@pytest.fixture
def world(project, make_model, make_user):
    make_model("sample", fields=[{"key": "sid", "type": "text", "required": True}, {"key": "note", "type": "text"},
                                 {"key": "n", "type": "number"},
                                 {"key": "tags", "type": "select", "multi": True, "choices": ["a", "b"]}],
               id_format=["sid"])
    return dict(admin=make_user("root", Roles.ADMIN), pm=make_user("pm", Roles.PROJECTS_MANAGER, projects=["p_1"]),
                dm=make_user("dm", Roles.DATA_MANAGER, projects=["p_1"]))


def record(client, sid="r1", **extra):
    return client.post("/api/projects/p_1/models/sample/records", json={"sid": sid, **extra})


class TestArchivedIsReadOnly:
    def test_every_role_is_refused_writes_but_reads_work(self, world, client, login):
        ResearchProject.objects(project_id="p_1").update(archived=True)
        for who in ("dm", "pm", "admin"):
            login(world[who])
            r = record(client)
            assert r.status_code == 403 and b"archived" in r.data, who
            assert client.put("/api/projects/p_1/models/sample", json={"description": "x"}).status_code == 403
            assert client.delete("/api/projects/p_1/models/sample/records").status_code == 403
            assert client.get("/api/projects/p_1/models/sample/records").status_code == 200
        assert ResearchItem.objects.count() == 0

    def test_unarchive_still_works_and_then_writes_do(self, world, client, login):
        ResearchProject.objects(project_id="p_1").update(archived=True)
        login(world["pm"])
        assert client.patch("/api/projects/p_1/unarchive").status_code == 200
        assert record(client).status_code == 201
        assert client.patch("/api/projects/p_1/archive").status_code == 200
        assert client.patch("/api/projects/p_1/archive").status_code == 200   # idempotent, not blocked


class TestUserScoping:
    def test_admin_race_restores_the_last_admin(self, world, monkeypatch):
        root = world["admin"]
        monkeypatch.setattr(us, "_is_last_admin", lambda user: False)   # both racers passed the pre-check
        with pytest.raises(Conflict):
            us.delete_user("root", actor=world["pm"])
        assert User.objects(name="root", role=Roles.ADMIN).count() == 1
        with pytest.raises(Conflict):
            us.update_user("root", {"role": "researcher"}, actor=root)
        assert User.objects.get(name="root").role == Roles.ADMIN

    def test_deleting_one_of_two_admins_is_fine(self, world, make_user):
        make_user("root2", Roles.ADMIN)
        us.delete_user("root2", actor=world["admin"])
        assert User.objects(role=Roles.ADMIN).count() == 1


class TestPasswordChange:
    def test_change_and_login_with_the_new_one(self, world, client, login):
        login(world["dm"])
        r = client.put("/api/users/dm/password", json={"current_password": "pw", "new_password": "a-new-password"})
        assert r.status_code == 200
        assert client.post("/api/auth/login", json={"name": "dm", "password": "pw"}).status_code == 400
        assert client.post("/api/auth/login", json={"name": "dm", "password": "a-new-password"}).status_code == 200

    @pytest.mark.parametrize("body,status", [
        ({"current_password": "wrong", "new_password": "a-new-password"}, 400),
        ({"current_password": "pw", "new_password": "short"}, 400),
        ({"current_password": "pw"}, 400),
        ({"current_password": {"$ne": ""}, "new_password": "a-new-password"}, 400),
    ])
    def test_refused(self, world, client, login, body, status):
        login(world["dm"])
        assert client.put("/api/users/dm/password", json=body).status_code == status

    def test_only_your_own(self, world, client, login):
        login(world["pm"])
        assert client.put("/api/users/dm/password", json={"current_password": "pw", "new_password": "a-new-password"}).status_code == 403


class TestNames:
    @pytest.mark.parametrize("name", ["a/b", "a?b", "a#b", "a%20b", "a\\b", " lead", "trail ", "x" * 200])
    def test_bad_user_and_project_names(self, world, name, monkeypatch):
        with pytest.raises(BadRequest):
            us.create_user({"name": name, "password": "pw"}, actor=world["admin"])

    def test_user_names_with_dots_and_at_are_fine(self, world):
        us.create_user({"name": "emilio.righi@crg.eu", "password": "pw", "role": "researcher"}, actor=world["admin"])

    def test_models_cannot_have_dots_commas_or_dollar(self, world, client, login):
        login(world["pm"])
        for name in ("a.b", "a,b", "$a", "a/b"):
            r = client.post("/api/projects/p_1/models", json={"name": name, "fields": [{"key": "k", "required": True}],
                                                              "id_format": ["k"]})
            assert r.status_code == 400, name
        r = client.post("/api/projects/p_1/models", json={"name": "ok name", "fields": [{"key": "k", "required": True}],
                                                          "id_format": ["k"]})
        assert r.status_code == 201
        assert client.put("/api/projects/p_1/models/ok name", json={"name": "bad.name"}).status_code == 400

    def test_project_name_and_version(self, world, client, login):
        login(world["admin"])
        base = {"name": "proj", "version": "1.0", "description": "d", "models": []}
        for patch in ({"name": "a/b"}, {"version": "1/0"}, {"name": "a?b"}):
            assert client.post("/api/projects", json={**base, **patch}).status_code == 400, patch


class TestFiltersAndExport:
    def test_filter_operators_are_allowlisted(self, world, client, login):
        login(world["dm"])
        for key in ("sid__where", "sid__regex", "$where", "a.b"):
            assert client.get(f"/api/projects/p_1/models/sample/records?{key}=x").status_code == 400, key
        assert client.get("/api/projects/p_1/models/sample/records?sid__icontains=x").status_code == 200

    def test_text_true_false_and_no_entry(self, world, client, login):
        ResearchItem(item_id="t", model_name="sample", project_id="p_1", note="true").save()
        ResearchItem(item_id="f", model_name="sample", project_id="p_1", note="false").save()
        ResearchItem(item_id="n", model_name="sample", project_id="p_1").save()
        login(world["dm"])
        ids = lambda q: sorted(d["item_id"] for d in client.get(f"/api/projects/p_1/models/sample/records?{q}").get_json(force=True)["data"])
        assert ids("note=true") == ["t"] and ids("note=false") == ["f"] and ids("note=No Entry") == ["n"]

    def test_export_neutralises_spreadsheet_formulas(self, world, client, login):
        for sid, note in (("a", "=1+1"), ("b", "@SUM(A1)"), ("c", "-5"), ("d", "+cmd|x"), ("e", "plain"),
                          ("f", "-80C"), ("g", "+4 °C"), ("h", "-2+3+cmd|' /C calc'!A0"), ("i", "-1.5mm")):
            ResearchItem(item_id=sid, model_name="sample", project_id="p_1", note=note).save()
        login(world["dm"])
        out = client.get("/api/projects/p_1/models/sample/records?format=tsv&fields=item_id,note&sort_column=item_id&sort_order=asc").data.decode()
        rows = [line.split("\t") for line in out.strip().splitlines()[1:]]
        assert rows == [["a", "'=1+1"], ["b", "'@SUM(A1)"], ["c", "-5"], ["d", "'+cmd|x"], ["e", "plain"],
                        ["f", "-80C"], ["g", "+4 °C"], ["h", "'-2+3+cmd|' /C calc'!A0"], ["i", "-1.5mm"]]

    def test_selected_rows_can_be_exported_with_item_id_in(self, world, client, login):
        for sid in ("a", "b", "c"):
            ResearchItem(item_id=sid, model_name="sample", project_id="p_1", note=sid).save()
        login(world["dm"])
        out = client.get("/api/projects/p_1/models/sample/records?format=tsv&fields=item_id&item_id__in=a,c").data.decode()
        assert out.split() == ["item_id", "a", "c"]


class TestExportSelected:
    @pytest.fixture(autouse=True)
    def rows(self, world):
        for sid in ("a", "b,c", "d"):
            ResearchItem(item_id=sid, model_name="sample", project_id="p_1", note=sid.upper()).save()

    def post(self, client, **body):
        return client.post("/api/projects/p_1/models/sample/records/export", json=body)

    def test_exports_only_the_chosen_records_even_with_a_comma_in_an_id(self, world, client, login):
        login(world["dm"])
        out = self.post(client, item_ids=["a", "b,c", "ghost"], fields="item_id,note").data.decode()
        assert sorted(line.split("\t") for line in out.strip().splitlines()[1:]) == [["a", "A"], ["b,c", "B,C"]]

    def test_json_format_and_a_long_list_that_would_not_fit_in_a_url(self, world, client, login):
        login(world["dm"])
        ids = [f"id_{i:08d}" for i in range(2000)] + ["d"]            # ~ 22 KB as a query string
        r = self.post(client, item_ids=ids, format="json")
        assert [d["item_id"] for d in json.loads(r.data)["data"]] == ["d"]

    def test_works_on_an_archived_project_because_it_only_reads(self, world, client, login):
        ResearchProject.objects(project_id="p_1").update(archived=True)
        login(world["dm"])
        assert self.post(client, item_ids=["a"]).status_code == 200

    @pytest.mark.parametrize("body", [{}, {"item_ids": []}, {"item_ids": "a"}, {"item_ids": [1]}])
    def test_needs_a_real_selection(self, world, client, login, body):
        login(world["dm"])
        assert self.post(client, **body).status_code == 400

    def test_not_a_member_is_refused(self, world, client, login, make_user):
        login(make_user("stranger", Roles.RESEARCHER, projects=["other"]))
        assert self.post(client, item_ids=["a"]).status_code == 403


class TestKeywordSearchAndSelectedDelete:
    @pytest.fixture(autouse=True)
    def rows(self, world):
        ResearchItem(item_id="r1", model_name="sample", project_id="p_1", note="Brown trout", tags=["a"], n=5).save()
        ResearchItem(item_id="r2", model_name="sample", project_id="p_1", note="grayling", tags=["b"]).save()
        ResearchItem(item_id="zz", model_name="sample", project_id="p_1", note="x").save()

    def ids(self, client, q):
        r = client.get(f"/api/projects/p_1/models/sample/records?q={q}&sort_column=item_id&sort_order=asc")
        return [d["item_id"] for d in r.get_json(force=True)["data"]]

    def test_q_matches_id_or_any_text_field(self, world, client, login):
        login(world["dm"])
        assert self.ids(client, "TROUT") == ["r1"]          # text attribute, case-insensitive
        assert self.ids(client, "r2") == ["r2"]             # record id
        assert self.ids(client, "b") == ["r1", "r2"]        # r1: "Brown" in a text field, r2: multi-select value b
        assert self.ids(client, "nothing") == []
        stats = client.get("/api/projects/p_1/models/sample/stats/note?q=trout")
        assert json.loads(stats.data) == {"Brown trout": 1}

    def test_delete_selected_cascades_and_is_audited(self, world, client, login, make_model):
        make_model("child", fields=[{"key": "cid", "required": True}], id_format=["cid"], reference_model="sample")
        ResearchItem(item_id="c1", model_name="child", project_id="p_1", reference_id="r1").save()
        ResearchItem(item_id="c2", model_name="child", project_id="p_1", reference_id="r2").save()
        login(world["dm"])
        r = client.delete("/api/projects/p_1/models/sample/records", json={"item_ids": ["r1", "ghost"]})
        assert r.status_code == 201 and "1 records" in r.get_json(force=True)
        assert sorted(ResearchItem.objects.scalar("item_id")) == ["c2", "r2", "zz"]
        assert AuditLog.objects(action="delete").count() == 2          # the record and its child

    @pytest.mark.parametrize("ids", [[], "r1", [1], ["x"] * 10001])
    def test_delete_selected_validates(self, world, client, login, ids):
        login(world["dm"])
        assert client.delete("/api/projects/p_1/models/sample/records", json={"item_ids": ids}).status_code in (400, 404)
        assert ResearchItem.objects.count() == 3

    @pytest.mark.parametrize("body", [{"ids": ["r1"]}, {"itemIds": ["r1"]}, ["r1"], {"item_ids": None}, {}])
    def test_a_delete_with_a_body_but_no_valid_selection_never_deletes_everything(self, world, client, login, body):
        login(world["dm"])
        assert client.delete("/api/projects/p_1/models/sample/records", json=body).status_code == 400
        assert ResearchItem.objects.count() == 3

    def test_delete_all_still_works_without_a_body(self, world, client, login):
        login(world["dm"])
        assert client.delete("/api/projects/p_1/models/sample/records").status_code == 201
        assert ResearchItem.objects.count() == 0

    def test_delete_all_also_removes_the_records_of_the_models_below(self, world, client, login, make_model):
        make_model("child", reference_model="sample", fields=[{"key": "cid", "type": "text", "required": True}], id_format=["cid"])
        make_model("grandchild", reference_model="child", fields=[{"key": "gid", "type": "text", "required": True}], id_format=["gid"])
        ResearchItem(item_id="c1", model_name="child", project_id="p_1", reference_id="r1").save()
        ResearchItem(item_id="g1", model_name="grandchild", project_id="p_1", reference_id="c1").save()
        login(world["dm"])
        r = client.delete("/api/projects/p_1/models/sample/records")
        assert b"2 records of the models below" in r.data
        assert ResearchItem.objects.count() == 0
        assert AuditLog.objects(action="delete", document_id__in=["c1", "g1"]).count() == 2


class TestProjectEditDeleteCounts:
    def test_edit_description_only(self, world, client, login):
        login(world["pm"])
        assert client.put("/api/projects/p_1", json={"description": "new text"}).status_code == 200
        assert ResearchProject.objects.get(project_id="p_1").description == "new text"
        assert client.put("/api/projects/p_1", json={"name": "other"}).status_code == 400
        assert client.put("/api/projects/p_1", json={}).status_code == 400
        assert AuditLog.objects(document_type="project", action="update").count() == 1

    def test_edit_needs_membership(self, world, client, login, make_user):
        make_user("pm2", Roles.PROJECTS_MANAGER, projects=["other"])
        login(User.objects.get(name="pm2"))
        assert client.put("/api/projects/p_1", json={"description": "x"}).status_code == 403
        assert client.delete("/api/projects/p_1").status_code == 403

    def test_delete_requires_archived_then_removes_everything(self, world, client, login, files_dir):
        ResearchItem(item_id="r1", model_name="sample", project_id="p_1").save()
        link_service.upload_link("p_1", "sample", FileStorage(stream=io.BytesIO(b"x"), filename="a.txt"), "prot",
                                 "protocols", "pm")
        login(world["admin"])
        assert client.delete("/api/projects/p_1").status_code == 409
        client.patch("/api/projects/p_1/archive")
        login(world["pm"])
        assert client.delete("/api/projects/p_1").status_code == 403      # irreversible: admins only
        login(world["admin"])
        r = client.delete("/api/projects/p_1")
        assert r.status_code == 200 and r.get_json(force=True)["records"] == 1
        assert (ResearchProject.objects.count(), ResearchModel.objects.count(), ResearchItem.objects.count(),
                FileLink.objects.count(), File.objects.count()) == (0, 0, 0, 0, 0)
        assert User.objects.get(name="dm").projects == []
        assert AuditLog.objects(document_type="project", action="delete").count() == 1   # history kept

    def test_a_deleted_projects_id_cannot_be_reused(self, world, client, login):
        ResearchItem(item_id="secret", model_name="sample", project_id="p_1").save()
        login(world["admin"])
        client.patch("/api/projects/p_1/archive")
        client.delete("/api/projects/p_1")
        r = client.post("/api/projects", json={"name": "p", "version": "1", "description": "again", "models": []})
        assert r.status_code == 409 and b"deleted project" in r.data      # the audit rows still hold "secret"
        assert client.post("/api/projects", json={"name": "p", "version": "2", "description": "d", "models": []}).status_code == 201

    def test_list_counts_and_archived_all(self, world, client, login, project):
        ResearchProject(project_id="p_2", name="p2", version="1", archived=True).save()
        ResearchItem(item_id="r1", model_name="sample", project_id="p_1").save()
        ResearchItem(item_id="r2", model_name="sample", project_id="p_1").save()
        login(world["admin"])
        get = lambda q="": {p["project_id"]: p for p in client.get(f"/api/projects{q}").get_json(force=True)["data"]}
        assert sorted(get()) == ["p_1"] and sorted(get("?archived=true")) == ["p_2"]
        assert "model_count" not in get()["p_1"]                      # counts only when asked for
        both = get("?archived=all&counts=true")
        assert sorted(both) == ["p_1", "p_2"]
        assert (both["p_1"]["model_count"], both["p_1"]["record_count"], both["p_2"]["record_count"]) == (1, 2, 0)

    def test_a_simultaneous_create_does_not_roll_back_the_winners_project(self, world, as_user, monkeypatch):
        from rest.project import projects_service as ps

        class Racer:                      # runs right after the "already exists" check, like a request that got there first
            @staticmethod
            def objects(**_):
                ResearchProject(project_id="race_1", name="race", version="1").save()
                ResearchModel(project_id="race_1", name="winner_model", fields=[], id_format=[]).save()
                return type("Q", (), {"first": staticmethod(lambda: None)})
        monkeypatch.setattr(ps, "AuditLog", Racer)
        as_user(world["pm"])
        with pytest.raises(Conflict):
            ps.create_project({"name": "race", "version": "1", "description": "d", "models": []}, "json")
        assert ResearchProject.objects(project_id="race_1").count() == 1
        assert ResearchModel.objects(project_id="race_1", name="winner_model").count() == 1

    def test_members_get_their_project_list_with_counts_too(self, world, client, login):
        ResearchItem(item_id="r1", model_name="sample", project_id="p_1").save()
        login(world["dm"])
        data = client.get("/api/users/dm/projects?archived=all&counts=true").get_json(force=True)["data"]
        assert [(p["project_id"], p["model_count"], p["record_count"]) for p in data] == [("p_1", 1, 1)]

    def test_project_lookup_detail(self, world, client, login):
        ResearchItem(item_id="r1", model_name="sample", project_id="p_1").save()
        link_service.upload_link("p_1", "sample", FileStorage(stream=io.BytesIO(b"x"), filename="a.png"), "pic", "images", "pm")
        login(world["dm"])
        assert client.get("/api/projects/p_1/lookup").get_json(force=True) == {"sample": 1}
        assert client.get("/api/projects/p_1/lookup?detail=true").get_json(force=True) == {
            "sample": {"records": 1, "images": 1, "protocols": 0, "analysis": 0}}


class TestModelDeleteCascade:
    def test_grandchildren_go_too(self, world, client, login, make_model):
        make_model("child", fields=[{"key": "c", "required": True}], id_format=["c"], reference_model="sample")
        make_model("grandchild", fields=[{"key": "g", "required": True}], id_format=["g"], reference_model="child")
        ResearchItem(item_id="g1", model_name="grandchild", project_id="p_1", reference_id="c1").save()
        login(world["pm"])
        assert client.delete("/api/projects/p_1/models/sample").status_code == 201
        assert ResearchModel.objects.count() == 0 and ResearchItem.objects.count() == 0


class TestUploadCap:
    def test_a_tsv_over_the_limit_is_refused(self, world, as_user, monkeypatch):
        as_user(world["dm"])
        monkeypatch.setattr(upload_service, "TSV_MAX_BYTES", 10)
        tsv = FileStorage(stream=io.BytesIO(b"sid\n" + b"x\n" * 50), filename="a.tsv")
        with pytest.raises(BadRequest, match="limit"):
            upload_service.upload_tsv("p_1", "sample", tsv, {"map": json.dumps({"sid": "sid"})})
        ok = FileStorage(stream=io.BytesIO(b"sid\nx\n"), filename="a.tsv")
        monkeypatch.setattr(upload_service, "TSV_MAX_BYTES", 1000)
        assert upload_service.upload_tsv("p_1", "sample", ok, {"map": json.dumps({"sid": "sid"})}).startswith("Created: 1")


def test_a_request_over_the_size_limit_is_413(world, app, client, login):
    app.config["MAX_CONTENT_LENGTH"] = 200
    login(world["dm"])
    r = client.post("/api/projects/p_1/models/sample/records/upload",
                    data={"file": (io.BytesIO(b"x" * 5000), "a.tsv"), "map": "{}"})
    assert r.status_code == 413


def test_download_errors_do_not_leak_server_paths(world, client, login, files_dir):
    link_service.upload_link("p_1", "sample", FileStorage(stream=io.BytesIO(b"x"), filename="a.txt"), "prot", "protocols", "pm")
    stored = File.objects.get()
    import os
    os.remove(stored.path)
    login(world["dm"])
    r = client.get(f"/api/files/{stored.hash}/download")
    assert r.status_code == 404 and files_dir.encode() not in r.data and b"/" not in r.get_json(force=True)["message"].encode()


class TestMigrationTool:
    @pytest.fixture(autouse=True)
    def legacy(self, world):
        ResearchItem(item_id="old", model_name="sample", project_id="p_1", tags="a,b", n="12").save()
        ResearchItem(item_id="keep", model_name="sample", project_id="p_1", tags=["a"], n="007").save()   # 007 stays text
        ResearchItem(item_id="new", model_name="sample", project_id="p_1", tags=["b"], n=3).save()

    def stored(self, item_id):
        return ResearchItem._get_collection().find_one({"item_id": item_id})

    def test_dry_run_changes_nothing(self, capsys):
        assert migrate_db.migrate_values(apply=False) == 1
        assert self.stored("old")["tags"] == "a,b" and "would be updated" in capsys.readouterr().out

    def test_apply_rewrites_only_legacy_values_and_keeps_a_backup(self, tmp_path):
        backup = tmp_path / "b.jsonl"
        assert migrate_db.migrate_values(apply=True, backup=str(backup)) == 1
        old = self.stored("old")
        assert old["tags"] == ["a", "b"] and old["n"] == 12
        assert self.stored("keep")["n"] == "007" and self.stored("new")["n"] == 3
        saved = json.loads(backup.read_text().strip())
        assert saved["previous"] == {"tags": "a,b", "n": "12"}
        assert migrate_db.migrate_values(apply=True, backup=str(tmp_path / "c.jsonl")) == 0   # idempotent

    def test_default_backup_goes_to_the_files_folder(self, files_dir, monkeypatch, capsys):
        import os
        monkeypatch.setenv("FILES_FOLDER", files_dir)
        assert migrate_db.main(["values", "--apply"], connect=False) == 0
        saved = [f for f in os.listdir(files_dir) if f.startswith("migrate-backup-")]
        assert len(saved) == 1 and files_dir in capsys.readouterr().out

    def test_main_dry_run_and_indexes(self, capsys):
        assert migrate_db.main(["values"], connect=False) == 0
        assert migrate_db.main(["indexes"], connect=False) == 0
        assert "would create" in capsys.readouterr().out


class TestPdfPreview:
    def link(self, content, name="doc"):
        from rest.links import link_service as ls
        from werkzeug.datastructures import FileStorage
        up = FileStorage(stream=io.BytesIO(content), filename=name + ".pdf", content_type="application/pdf")
        ls.upload_link("p_1", "sample", up, name, "protocols", "dm")
        return FileLink.objects.get(name=name).hash

    def test_a_real_pdf_is_shown_inline_only_when_asked(self, world, client, login, files_dir):
        h = self.link(b"%PDF-1.4 fake")
        login(world["dm"])
        inline = client.get(f"/api/files/{h}/download?inline=true")
        assert inline.mimetype == "application/pdf" and "attachment" not in inline.headers.get("Content-Disposition", "")
        assert inline.headers["X-Content-Type-Options"] == "nosniff"
        assert "attachment" in client.get(f"/api/files/{h}/download").headers["Content-Disposition"]

    def test_anything_that_is_not_a_pdf_stays_an_attachment_even_if_asked_inline(self, world, client, login, files_dir):
        h = self.link(b"<html><script>alert(1)</script></html>", name="evil")
        login(world["dm"])
        r = client.get(f"/api/files/{h}/download?inline=true")
        assert "attachment" in r.headers["Content-Disposition"]
