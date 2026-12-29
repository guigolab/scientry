"""projects_service / model_service / lookup + db model definitions."""
import io
import os
from datetime import datetime

import pymongo
import pytest
from bson import ObjectId
from mongoengine.errors import NotUniqueError, ValidationError
from werkzeug.datastructures import FileStorage
from werkzeug.exceptions import BadRequest, Conflict, NotFound

from db import models
from db.enums import LinkType, Roles
from db.models import (AuditLog, File, FileLink, ResearchItem, ResearchModel, ResearchProject, User)
from helpers import schema
from rest.links import link_service
from rest.lookup import lookup_service
from rest.project import projects_service as ps
from rest.record import records_service
from rest.research_models import model_service as ms


@pytest.fixture(autouse=True)
def permissive_spec(tmp_path, monkeypatch):
    p = tmp_path / "spec.json"
    p.write_text("{}")
    monkeypatch.setattr(schema, "JSON_SCHEMA_PATH", str(p))


@pytest.fixture
def pm(make_user, as_user):
    return as_user(make_user("pm", Roles.PROJECTS_MANAGER))


def spec(**kw):
    d = {"name": "proj", "version": "1", "description": "d", "models": [
        {"name": "sample", "fields": [{"key": "sid", "type": "text"}, {"key": "x"}], "id_format": ["sid"]},
        {"name": "exp", "reference_model": "sample", "fields": [{"key": "eid"}], "id_format": ["eid"]},
    ]}
    d.update(kw)
    return d


# ------------------------------------------------------------------ projects
class TestCreateProject:
    def test_creates_project_models_audit_and_membership(self, pm):
        assert ps.create_project(spec(), "json") == "Project proj_1 correctly saved"
        proj = ResearchProject.objects.get(project_id="proj_1")
        assert (proj.name, proj.version, proj.created_by) == ("proj", "1", "pm")
        assert sorted(ResearchModel.objects(project_id="proj_1").scalar("name")) == ["exp", "sample"]
        assert "proj_1" in User.objects.get(name="pm").projects
        assert AuditLog.objects(document_type="project").count() == 1
        assert AuditLog.objects(document_type="model").count() == 2

    def test_id_fields_become_required(self, pm):
        ps.create_project(spec(), "json")
        fields = {f["key"]: f.get("required") for f in ResearchModel.objects.get(name="sample").fields}
        assert fields == {"sid": True, "x": None}

    @pytest.mark.parametrize("data", [{}, {"name": "a"}, {"version": "1"}, {"name": "", "version": "1"}])
    def test_name_and_version_required(self, pm, data):
        with pytest.raises(BadRequest, match="name and version are required"):
            ps.create_project(data, "json")

    def test_conflict(self, pm):
        ps.create_project(spec(), "json")
        with pytest.raises(Conflict, match="proj_1 already exists"):
            ps.create_project(spec(), "json")
        assert ResearchModel.objects.count() == 2

    def test_schema_errors_block_creation(self, pm):
        bad = spec(models=[{"name": "m", "fields": [{"key": "id"}], "id_format": ["id"]}])
        with pytest.raises(BadRequest, match="reserved key"):
            ps.create_project(bad, "json")
        assert ResearchProject.objects.count() == 0 and ResearchModel.objects.count() == 0

    def test_dangling_reference(self, pm):
        bad = spec(models=[{"name": "m", "reference_model": "zzz", "fields": [], "id_format": []}])
        with pytest.raises(BadRequest, match="zzz"):
            ps.create_project(bad, "json")

    def test_project_without_models(self, pm):
        ps.create_project(spec(models=[]), "json")
        assert ResearchProject.objects.count() == 1

    def test_failed_create_leaves_no_orphan_models(self, pm):
        dup = {"name": "m", "fields": [], "id_format": []}
        with pytest.raises(BadRequest):
            ps.create_project(spec(models=[dup, dict(dup)]), "json")
        assert ResearchModel.objects.count() == 0

    def test_a_database_error_is_logged(self, pm, monkeypatch, caplog):
        def fails(self):
            raise RuntimeError("disk full")
        monkeypatch.setattr(ResearchProject, "save", fails)
        with pytest.raises(BadRequest, match="disk full"):
            ps.create_project(spec(), "json")
        assert "Could not save the project proj_1" in caplog.text and "RuntimeError" in caplog.text

    def test_yaml_post_endpoint(self, client, login, make_user):
        login(make_user("pm2", Roles.PROJECTS_MANAGER))
        body = "name: ypro\nversion: '1'\nmodels: []\n"
        r = client.post("/api/projects", data=body, headers={"Content-Type": "application/x-yaml"})
        assert r.status_code == 201

    def test_json_post_endpoint_roles(self, client, login, make_user):
        login(make_user("dm", Roles.DATA_MANAGER))
        assert client.post("/api/projects", json=spec()).status_code == 403
        login(make_user("pm3", Roles.PROJECTS_MANAGER))
        assert client.post("/api/projects", json=spec()).status_code == 201


class TestArchive:
    def test_archive(self, pm, project):
        ps.archive_project("p_1")
        assert ResearchProject.objects.get(project_id="p_1").archived is True
        assert AuditLog.objects(action="archive").count() == 1

    def test_unarchive(self, pm, project):
        ResearchProject.objects(project_id="p_1").update(archived=True)
        ps.unarchive_project("p_1")
        assert AuditLog.objects(action="unarchive").count() == 1


    def test_unknown_project(self, pm):
        with pytest.raises(NotFound):
            ps.archive_project("ghost")
        with pytest.raises(NotFound):
            ps.unarchive_project("ghost")


class TestGetProjects:
    @pytest.fixture(autouse=True)
    def seed(self):
        for i, (n, a) in enumerate([("alpha", False), ("beta", False), ("gamma", True), ("Alphabet", False)]):
            ResearchProject(project_id=f"p{i}", name=n, version="1", archived=a).save()

    def test_default_excludes_archived(self):
        total, rows = ps.get_projects()
        assert total == 3 and "gamma" not in [r["name"] for r in rows] and all("_id" not in r for r in rows)

    def test_archived_filter_sort_page(self):
        assert [r["name"] for r in ps.get_projects(archived="true")[1]] == ["gamma"]
        assert sorted(r["name"] for r in ps.get_projects(filter="alpha")[1]) == ["Alphabet", "alpha"]
        assert [r["name"] for r in ps.get_projects(sort_order="desc")[1]] == ["beta", "alpha", "Alphabet"]
        assert [r["name"] for r in ps.get_projects(sort_order="asc", offset=1, limit=1)[1]] == ["alpha"]

    @pytest.mark.parametrize("sort_order", [None, "asc", "desc"])
    def test_pages_have_a_fixed_order(self, sort_order):
        for i in (3, 1, 2):
            ResearchProject(id=ObjectId(f"{i:024x}"), project_id=f"same{i}", name="same", version=str(i)).save()
        pages = [ps.get_projects(filter="same", sort_order=sort_order, offset=i, limit=1)[1] for i in range(3)]
        newest_first = ["same3", "same2", "same1"]
        assert [p["project_id"] for page in pages for p in page] == (newest_first[::-1] if sort_order else newest_first)

    def test_pymongo_rejects_string_skip_and_limit(self):
        """Offline proof (no server needed) that the driver refuses the str values Flask passes from request.args."""
        c = pymongo.MongoClient(connect=False)
        with pytest.raises(TypeError):
            c.db.c.find().skip("1")
        with pytest.raises(TypeError):
            c.db.c.find().limit("1")

    @pytest.fixture
    def strict_driver(self, monkeypatch):
        """mongomock accepts str skip/limit; make the cursor as strict as pymongo so the test reflects production."""
        from mongoengine.queryset import base
        orig_skip, orig_limit = base.BaseQuerySet.skip, base.BaseQuerySet.limit

        def skip(self, n):
            if not isinstance(n, int):
                raise TypeError("skip must be an integer")
            return orig_skip(self, n)

        def limit(self, n):
            if not isinstance(n, int):
                raise TypeError("limit must be an integer")
            return orig_limit(self, n)
        monkeypatch.setattr(base.BaseQuerySet, "skip", skip)
        monkeypatch.setattr(base.BaseQuerySet, "limit", limit)

    def test_string_offset_limit_from_query_string(self, strict_driver):
        assert len(ps.get_projects(offset="0", limit="2")[1]) == 2

    def test_projects_endpoint_with_pagination_params(self, client, login, make_user, strict_driver):
        login(make_user("u", Roles.RESEARCHER))
        r = client.get("/api/projects?limit=2&offset=0")
        assert r.status_code == 200

    def test_project_schema(self, pm, make_model):
        make_model("m1", project_id="p0")
        out = ps.get_project_schema("p0")
        assert out["name"] == "alpha" and [m["name"] for m in out["models"]] == ["m1"]
        assert "_id" not in out["models"][0] and "created_by" not in out["models"][0]
        with pytest.raises(NotFound):
            ps.get_project_schema("ghost")


# ------------------------------------------------------------------ models
class TestCreateModel:
    def data(self, **kw):
        d = {"name": " mod ", "fields": [{"key": " a "}, {"key": "b"}], "id_format": [" a "]}
        d.update(kw)
        return d

    def test_create_strips_and_marks_id_fields_required(self, pm, project):
        ms.create_model("p_1", self.data())
        m = ResearchModel.objects.get(project_id="p_1")
        assert m.id_format == ["a"]
        assert [(f["key"], f.get("required")) for f in m.fields] == [("a", True), ("b", None)]
        assert AuditLog.objects(document_type="model").count() == 1

    def test_unknown_project(self, pm):
        with pytest.raises(NotFound):
            ms.create_model("ghost", self.data())

    def test_name_mandatory_and_unique(self, pm, project):
        with pytest.raises(BadRequest, match="Name is mandatory"):
            ms.create_model("p_1", self.data(name=""))
        ms.create_model("p_1", self.data(name="mod"))
        with pytest.raises(Conflict):
            ms.create_model("p_1", self.data(name="mod"))

    def test_name_is_stored_stripped(self, pm, project):
        ms.create_model("p_1", self.data())
        assert ResearchModel.objects.get(project_id="p_1").name == "mod"

    def test_the_same_name_at_the_same_moment_is_a_conflict(self, pm, project, make_model, monkeypatch):
        validate = schema.validate_model
        monkeypatch.setattr(schema, "validate_model", lambda *a, **kw: make_model("mod") and validate(*a, **kw))
        with pytest.raises(Conflict, match="mod already exists"):
            ms.create_model("p_1", self.data())
        assert ResearchModel.objects.count() == 1 and AuditLog.objects.count() == 0

    def test_a_database_error_is_logged(self, pm, project, monkeypatch, caplog):
        def fails(self):
            raise RuntimeError("disk full")
        monkeypatch.setattr(ResearchModel, "save", fails)
        with pytest.raises(BadRequest, match="disk full"):
            ms.create_model("p_1", self.data())
        assert "Could not save the model mod" in caplog.text and "RuntimeError" in caplog.text

    @pytest.mark.parametrize("name", ["nope", {"$ne": "x"}])
    def test_reference_model_must_exist(self, pm, project, make_model, name):
        make_model("other")
        with pytest.raises(BadRequest, match="reference model .*(nope|ne)"):
            ms.create_model("p_1", self.data(reference_model=name))

    def test_schema_validation(self, pm, project):
        with pytest.raises(BadRequest, match="ghost not found"):
            ms.create_model("p_1", self.data(id_format=["ghost"]))

    def test_missing_fields_is_bad_request(self, pm, project):
        with pytest.raises(BadRequest):
            ms.create_model("p_1", {"name": "x"})

    def test_body_cannot_override_project_id(self, pm, project):
        with pytest.raises(BadRequest):
            ms.create_model("p_1", self.data(project_id="other"))


class TestUpdateModel:
    @pytest.fixture(autouse=True)
    def seed(self, pm, project, make_model):
        make_model("sample", fields=[{"key": "sid", "required": True}, {"key": "x"}], id_format=["sid"])
        make_model("child", reference_model="sample")
        ResearchItem(item_id="i1", model_name="sample", project_id="p_1").save()
        ResearchItem(item_id="i1", model_name="sample", project_id="p_2").save()

    def test_rename_cascades_to_items_and_child_models(self):
        ms.update_model("p_1", "sample", {"name": "renamed"})
        assert ResearchModel.objects.get(project_id="p_1", name="renamed")
        assert ResearchModel.objects.get(name="child").reference_model == "renamed"
        assert ResearchItem.objects.get(project_id="p_1").model_name == "renamed"

    @pytest.mark.parametrize("name", ["sample", "renamed"])
    def test_values_follow_a_renamed_attribute(self, name):
        ResearchItem.objects.update(__raw__={"$set": {"x": 5}})
        ms.update_model("p_1", "sample", {"name": name, "fields": [{"key": "sid"}, {"key": "y"}], "renamed_fields": {"x": "y"}})
        moved, other = (ResearchItem.objects.get(project_id=p).to_mongo().to_dict() for p in ("p_1", "p_2"))
        assert (moved["model_name"], moved.get("y"), moved.get("x")) == (name, 5, None)
        assert (other["model_name"], other.get("y"), other.get("x")) == ("sample", None, 5)
        assert AuditLog.objects.get(action="update").changes["renamed_fields"] == {"x": "y"}

    def test_values_stay_under_the_old_name_when_nobody_says_it_was_renamed(self):
        ResearchItem.objects.update(__raw__={"$set": {"x": 5}})
        ms.update_model("p_1", "sample", {"fields": [{"key": "sid"}, {"key": "y"}]})
        assert ResearchItem.objects.get(project_id="p_1").x == 5
        assert "renamed_fields" not in AuditLog.objects.get(action="update").changes

    @pytest.mark.parametrize("renamed_fields,keys,reason", [
        (["x"], ["sid", "y"], "must be an object"),
        ("x", ["sid", "y"], "must be an object"),
        ({"x": 1}, ["sid", "y"], "must be an object"),
        ({"ghost": "y"}, ["sid", "y"], "no such attribute"),
        ({"x": "y"}, ["sid", "x", "y"], "x is still one of the attributes"),
        ({"x": "z"}, ["sid", "y"], "z is not one of the new attributes"),
        ({"x": "sid"}, ["sid"], "sid already has its own values"),
        ({"x": "new", "sid": "new"}, ["new"], "Only one attribute can be renamed to new"),
    ])
    def test_a_rename_that_would_lose_or_mix_values_is_refused(self, renamed_fields, keys, reason):
        ResearchItem.objects.update(__raw__={"$set": {"x": 5}})
        with pytest.raises(BadRequest, match=reason):
            ms.update_model("p_1", "sample", {"name": "renamed", "fields": [{"key": k} for k in keys], "id_format": keys[:1],
                                              "renamed_fields": renamed_fields})
        assert ResearchModel.objects.get(name="sample").fields[1]["key"] == "x"
        assert ResearchItem.objects.get(project_id="p_1", model_name="sample").x == 5

    def test_the_own_values_of_a_record_never_move(self, make_model):
        make_model("old", fields=[{"key": "sid"}, {"key": "created"}], id_format=["sid"])   # from before the reserved names
        created = ResearchItem(item_id="o", model_name="old", project_id="p_1").save().created
        ms.update_model("p_1", "old", {"fields": [{"key": "sid"}, {"key": "made"}], "renamed_fields": {"created": "made"}})
        record = ResearchItem.objects.get(item_id="o").to_mongo()
        assert abs(record["created"] - created).total_seconds() < 1 and "made" not in record

    def test_a_name_taken_at_the_same_moment_is_a_conflict(self, make_model, monkeypatch):
        validate = schema.validate_model
        monkeypatch.setattr(schema, "validate_model", lambda *a, **kw: make_model("new") and validate(*a, **kw))
        with pytest.raises(Conflict, match="new already exists"):
            ms.update_model("p_1", "sample", {"name": "new", "fields": [{"key": "sid"}]})
        assert ResearchItem.objects.get(project_id="p_1").model_name == "sample"

    def test_id_attributes_stay_required_when_only_the_attributes_are_sent(self):
        ms.update_model("p_1", "sample", {"fields": [{"key": "sid", "required": False}, {"key": "x"}]})
        assert ResearchModel.objects.get(name="sample").fields[0]["required"] is True

    def test_rename_conflict_and_missing(self):
        with pytest.raises(Conflict):
            ms.update_model("p_1", "sample", {"name": "child"})
        with pytest.raises(NotFound):
            ms.update_model("p_1", "ghost", {})

    def test_update_validation(self):
        with pytest.raises(BadRequest, match="nope does not exist"):
            ms.update_model("p_1", "sample", {"reference_model": "nope"})
        with pytest.raises(BadRequest, match="ghost not found"):
            ms.update_model("p_1", "sample", {"fields": [{"key": "a"}], "id_format": ["ghost"]})

    def test_update_fields_strips_and_marks_required(self):
        ms.update_model("p_1", "sample", {"name": "sample", "fields": [{"key": " k "}], "id_format": [" k "]})
        m = ResearchModel.objects.get(project_id="p_1", name="sample")
        assert m.fields == [{"key": "k", "required": True}] and m.id_format == ["k"]

    def test_update_writes_audit_log(self):
        ms.update_model("p_1", "sample", {"description": "new", "name": "sample"})
        log = AuditLog.objects.get(action="update")
        assert log.changes == {"description": "new", "name": "sample"} and log.document_id == "sample"

    def test_update_without_name_keeps_records_attached(self):
        ms.update_model("p_1", "sample", {"description": "only this"})
        assert ResearchItem.objects(project_id="p_1", model_name="sample").count() == 1

    def test_rename_moves_file_links(self):
        FileLink(hash="h", model_name="sample", project_id="p_1", name="n", type=LinkType.PROTOCOLS).save()
        ms.update_model("p_1", "sample", {"name": "renamed"})
        assert FileLink.objects.get(name="n").model_name == "renamed"

    def test_cannot_move_model_to_other_project(self):
        try:
            ms.update_model("p_1", "sample", {"project_id": "p_2"})
        except Exception:
            pass
        assert ResearchModel.objects(name="sample", project_id="p_1").count() == 1

    def test_update_with_blank_name_rejected(self):
        try:
            ms.update_model("p_1", "sample", {"name": "   "})
        except BadRequest:
            return
        assert ResearchModel.objects(project_id="p_1", name="sample").count() == 1


class TestDeleteModel:
    @pytest.fixture(autouse=True)
    def seed(self, pm, project, make_model):
        make_model("sample")
        make_model("child", reference_model="sample")
        ResearchItem(item_id="a", model_name="sample", project_id="p_1").save()
        ResearchItem(item_id="b", model_name="child", project_id="p_1").save()
        ResearchItem(item_id="a", model_name="sample", project_id="p_2").save()

    def attach(self, model="sample", name="prot", content=b"data"):
        f = FileStorage(stream=io.BytesIO(content), filename="a.txt")
        link_service.upload_link("p_1", model, f, name, "protocols", "pm")

    def test_cascade_removes_items_child_models_and_audits(self):
        out = ms.delete_model("p_1", "sample")
        assert "sample deleted" in out["message"] and "child" in out["message"]
        assert ResearchModel.objects(project_id="p_1").count() == 0
        assert [(i.project_id, i.item_id) for i in ResearchItem.objects] == [("p_2", "a")]
        assert AuditLog.objects(document_type="model", action="delete").count() == 2
        assert AuditLog.objects(document_type="record", action="delete").count() == 2

    def test_old_models_that_form_a_loop(self):
        ResearchModel.objects(name="sample").update(set__reference_model="child")
        assert records_service.models_below("p_1", "sample") == ["child"]
        assert "1 records deleted! (1 records of the models below" in records_service.delete_items("p_1", "sample")
        ms.delete_model("p_1", "sample")
        assert AuditLog.objects(document_type="model", action="delete").count() == 2

    def test_unknown_model(self):
        with pytest.raises(NotFound):
            ms.delete_model("p_1", "ghost")

    def test_links_are_removed_with_the_model(self):
        self.attach()
        ms.delete_model("p_1", "sample")
        assert FileLink.objects.count() == 0

    def test_files_are_removed_with_the_model(self):
        self.attach()
        path = File.objects.first().path
        ms.delete_model("p_1", "sample")
        assert File.objects.count() == 0 and not os.path.exists(path)

    def test_related_models_count(self):
        assert ms.get_records_count_of_related_models("p_1", "sample") == {"child": 1}
        with pytest.raises(NotFound):
            ms.get_records_count_of_related_models("p_1", "ghost")


class TestModelQueries:
    @pytest.fixture(autouse=True)
    def seed(self, project, make_model):
        make_model("alpha")
        make_model("beta")
        make_model("alpine", project_id="p_2")

    def test_get_project_models(self):
        total, rows = ms.get_project_models("p_1")
        assert total == 2 and all("_id" not in r for r in rows)
        assert [r["name"] for r in ms.get_project_models("p_1", filter="ALP")[1]] == ["alpha"]
        assert len(ms.get_project_models("p_1", limit="1", offset="1")[1]) == 1  # ints via int(); only this one is safe

    def test_unknown_parameters_are_ignored_where_the_filters_are_fixed(self, client, login, make_user):
        login(make_user("root"))
        for url in ("/api/projects/p_1/models", "/api/projects"):
            assert client.get(url + "?nope=1&project_id=p_2").status_code == 200
            assert client.get(url + "?limit=many").status_code == 400
        assert client.get("/api/projects/p_1/models?project_id=p_2").json["total"] == 2

    def test_an_unknown_filter_or_column_is_named_where_every_field_is_a_filter(self, client, login, make_user):
        login(make_user("root"))
        for query in ("nope=1", "fields=name,nope"):
            r = client.get("/api/models?" + query)
            assert r.status_code == 400 and "nope" in r.json["message"]

    def test_pages_have_a_fixed_order(self, make_model):
        for i in (3, 1, 2):
            make_model(f"m{i}", project_id="p_3", id=ObjectId(f"{i:024x}"))
        assert [ms.get_project_models("p_3", limit=1, offset=i)[1][0]["name"] for i in range(3)] == ["m1", "m2", "m3"]

    def test_get_project_model(self):
        assert ms.get_project_model("p_1", "alpha").name == "alpha"
        with pytest.raises(NotFound):
            ms.get_project_model("p_2", "alpha")

    def test_get_models_all_projects_with_filters(self):
        import json
        body, _ = ms.get_models({"name__icontains": "alp"})
        assert sorted(d["name"] for d in json.loads(body)["data"]) == ["alpha", "alpine"]

    def test_update_field_description(self, pm, make_model):
        make_model("withf", fields=[{"key": "a"}], id_format=["a"])
        ms.update_field_description("p_1", "withf", "a", {"description": "hello"})
        assert ResearchModel.objects.get(name="withf").fields[0]["description"] == "hello"

    def test_update_field_description_unknown_key(self, pm, make_model):
        make_model("withf", fields=[{"key": "a"}], id_format=["a"])
        with pytest.raises(NotFound):
            ms.update_field_description("p_1", "withf", "zzz", {"description": "x"})


# ------------------------------------------------------------------ lookup
class TestLookup:
    def test_counts(self, project, make_model):
        make_model("sample")
        make_model("exp")
        ResearchItem(item_id="a", model_name="sample", project_id="p_1").save()
        FileLink(hash="h", model_name="sample", project_id="p_1", name="n", type=LinkType.IMAGES).save()
        assert lookup_service.lookup_project_related_data("p_1") == {"sample": 1, "exp": 0}
        assert lookup_service.lookup_model_related_data("p_1", "sample") == \
               {"records": 1, "images": 1, "protocols": 0, "analysis": 0}


# ------------------------------------------------------------------ db models
class TestDbModels:
    def test_user_unique_name_and_role_enum(self):
        User(name="a", password="p", role=Roles.ADMIN).save()
        with pytest.raises(NotUniqueError):
            User(name="a", password="p", role=Roles.ADMIN).save()
        with pytest.raises(ValidationError):
            User(name="b", password="p", role="superuser").save()
        with pytest.raises(ValidationError):
            User(name="c", role=Roles.ADMIN).save()  # password required

    def test_user_role_accepts_value_string(self):
        assert User(name="a", password="p", role="data_manager").save().role == Roles.DATA_MANAGER

    def test_item_unique_per_project_model_item_id(self):
        ResearchItem(item_id="x", model_name="m", project_id="p").save()
        with pytest.raises(NotUniqueError):
            ResearchItem(item_id="x", model_name="m", project_id="p").save()
        ResearchItem(item_id="x", model_name="m2", project_id="p").save()
        ResearchItem(item_id="x", model_name="m", project_id="p2").save()

    def test_item_required_fields(self):
        for kw in ({"model_name": "m", "project_id": "p"}, {"item_id": "x", "project_id": "p"},
                   {"item_id": "x", "model_name": "m"}):
            with pytest.raises(ValidationError):
                ResearchItem(**kw).save()

    def test_item_is_dynamic(self):
        ResearchItem(item_id="x", model_name="m", project_id="p", anything=[1, 2]).save()
        assert ResearchItem.objects.get(item_id="x").anything == [1, 2]

    def test_project_and_model_uniqueness(self):
        ResearchProject(project_id="p", name="n", version="1").save()
        with pytest.raises(NotUniqueError):
            ResearchProject(project_id="p", name="other", version="1").save()
        ResearchModel(project_id="p", name="m").save()
        with pytest.raises(NotUniqueError):
            ResearchModel(project_id="p", name="m").save()
        ResearchModel(project_id="q", name="m").save()

    def test_filelink_unique_key_and_type_enum(self):
        kw = dict(hash="h", model_name="m", project_id="p", name="n")
        FileLink(type=LinkType.IMAGES, **kw).save()
        with pytest.raises(NotUniqueError):
            FileLink(type="images", **kw).save()
        FileLink(type="protocols", **kw).save()
        with pytest.raises(ValidationError):
            FileLink(type="bogus", **kw).save()

    def test_file_hash_unique(self):
        kw = dict(original_filename="a", extension="txt", path="/p")
        File(hash="h", **kw).save()
        with pytest.raises(NotUniqueError):
            File(hash="h", **kw).save()

    def test_audit_log_requires_fields_and_enums(self):
        with pytest.raises(ValidationError):
            AuditLog(user="u").save()
        with pytest.raises(ValidationError):
            AuditLog(user="u", action="explode", document_type="record", document_id="1", project_id="p").save()
        log = AuditLog(user="u", action="create", document_type="record", document_id="1", project_id="p").save()
        assert isinstance(log.timestamp, datetime)

    def test_audit_log_timestamp_is_evaluated_per_document(self):
        import time
        a = AuditLog(user="u", action="create", document_type="record", document_id="1", project_id="p").save()
        time.sleep(0.01)
        b = AuditLog(user="u", action="create", document_type="record", document_id="2", project_id="p").save()
        assert b.timestamp > a.timestamp

    @pytest.mark.parametrize("cls", [models.ResearchProject, models.ResearchModel, models.ResearchItem, models.File,
                                     models.FileLink, models.User])
    def test_created_default_is_callable(self, cls):
        assert callable(cls._fields["created"].default)

