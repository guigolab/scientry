"""Model definition rules (B2), TSV/record value shapes (B6), audit ISO filters, scoped /lookup."""
import io
import json
import os
from datetime import datetime

import pytest
from werkzeug.datastructures import FileStorage
from werkzeug.exceptions import BadRequest

from db.enums import LinkType, Roles
from db.models import AuditLog, FileLink, ResearchItem, ResearchModel, ResearchProject
from helpers import filter as flt
from helpers import schema
from rest.audit import audit_service
from rest.project import projects_service as ps
from rest.record import records_service as rs
from rest.research_models import model_service as ms
from rest.stats import stats_service
from rest.upload import upload_service as up
from tools import check_models

REAL_SPEC = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
                         "project-spec.json")


def model(fields, id_format=("a",), **kw):
    return {"name": "m", "fields": fields, "id_format": list(id_format), **kw}


def f(key="a", **kw):
    return {"key": key, "type": "text", "required": True, **kw}


# ------------------------------------------------------------------ validate_model
class TestValidateModel:
    def test_valid_model_has_no_errors(self):
        m = model([f(), f("c", type="select", choices=["x", "y"], multi=True), f("n", type="number", regex=r"\d+")])
        assert schema.validate_model(m) == []

    def test_duplicate_keys(self):
        errs = schema.validate_model(model([f(), f(" a ")]))
        assert errs == ["a is defined more than once"]

    @pytest.mark.parametrize("key", ["item_id", "id", "ID", "project_id", "model_name", "created_by", "created",
                                     "pk", "_id", "_cls", "reference_id", "save", "update", "to_mongo",
                                     "to_json", "self", "slice"])
    def test_reserved_keys(self, key):
        errs = schema.validate_model(model([f(key)], id_format=[key]))
        assert any("reserved key" in e for e in errs)

    @pytest.mark.parametrize("key", ["Created", "Update", "Delete", "Clean", "Reference_id", "Item_id", "ITEM_ID", "Save"])
    def test_reserved_names_match_exact_case_only(self, key):
        assert schema.validate_model(model([f(key)], id_format=[key])) == []

    @pytest.mark.parametrize("key", ["ID", "Id"])
    def test_id_stays_case_insensitive(self, key):
        assert any("reserved key" in e for e in schema.validate_model(model([f(key)], id_format=[key])))

    def test_legacy_keys_are_not_reflagged_but_duplicates_and_other_rules_are(self):
        fields = [f("update"), f("a.b"), f("regexy", regex="(")]
        errs = schema.validate_model(model(fields, id_format=["update"]), legacy_keys={"update", "a.b", "regexy"})
        assert len(errs) == 1 and "invalid regex" in errs[0]
        errs = schema.validate_model(model([f("update"), f("update")], id_format=["update"]), legacy_keys={"update"})
        assert errs == ["update is defined more than once"]
        assert any("reserved key" in e for e in schema.validate_model(model([f("update")])))  # new key: flagged

    # the value of _x would be lost when a record is saved, that of "weight, kg" in an export; 24 could not be filtered
    @pytest.mark.parametrize("key", ["$x", "_x", "a.b", "a__b", "weight, kg", "24"])
    def test_forbidden_characters(self, key):
        assert schema.validate_model(model([f(key)], id_format=[key])) == \
            [f"{key} is not a valid key: it cannot start with $ or _, contain a dot, a comma or __, or be only digits"]
        assert schema.validate_model(model([f(key)], id_format=[key]), legacy_keys={key}) == []   # already stored: accepted

    def test_unknown_type(self):
        errs = schema.validate_model(model([f(type="boolean")]))
        assert any("unknown type" in e for e in errs)

    def test_missing_type_is_allowed(self):
        assert schema.validate_model(model([{"key": "a"}])) == []

    def test_comma_in_choice(self):
        errs = schema.validate_model(model([f(type="select", choices=["ok", "a,b"])]))
        assert errs == ["a: a choice cannot contain a comma"]

    def test_choices_must_be_list_of_texts(self):
        assert schema.validate_model(model([f(type="select", choices="abc")])) == ["a: choices must be a list of texts"]

    def test_invalid_regex(self):
        errs = schema.validate_model(model([f(regex="(")]))
        assert len(errs) == 1 and errs[0].startswith("a: invalid regex")

    @pytest.mark.parametrize("regex", [r"^([ACGT]+-?)+$", r"(a+)+", r"(\w+\s?)*", r"^(\d+|,)+$", r"(a?b?)+$", r"^(([a-z]+)-?)+$",
                                       r"(\w+ ?){1,10}$", r"^(\d+(,|))+$", r"^(\s*\w+\s*)*$", r"(?i)x(y(z+)?)*$|^(a+)+$"])
    def test_a_regex_that_can_run_forever(self, regex):
        errs = schema.validate_model(model([f(regex=regex)]))
        assert len(errs) == 1 and errs[0].startswith(f"a: the regex {regex!r} can run forever")

    @pytest.mark.parametrize("regex", [r"^\d+(,\d+)*$", r"^[A-Z]{2}-\d+$", r"^(AB|CD)+$", r"^([A-Z]{3}-?)+$", r"^(\d+(,|$))+$",
                                       r"^(\w+\b\s?)+$", r"^[A-Z](\d{2})?$", r"^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$", "a*b*c*"])
    def test_ordinary_repeats_are_fine(self, regex):
        assert schema.validate_model(model([f(regex=regex)])) == []

    def test_id_format_must_exist(self):
        assert schema.validate_model(model([f()], id_format=["ghost"])) == ["ghost not found"]

    def test_several_values_cannot_be_part_of_the_id(self):   # the form sends a list, a file a text: two ids
        tags = f("tags", type="select", choices=["x", "y"], multi=True)
        assert schema.validate_model(model([f(), tags])) == []
        assert schema.validate_model(model([f(), tags], id_format=["a", "tags"])) == \
            ["tags holds several values and cannot be part of the id"]
        assert schema.validate_model(model([f(), {**tags, "multi": False}], id_format=["a", "tags"])) == []

    def test_non_list_fields(self):
        assert schema.validate_model({"fields": "x", "id_format": []}) == ["fields and id_format must be lists"]


# ------------------------------------------------------------------ every path that writes a model
@pytest.fixture
def pm(make_user, as_user, project):
    return as_user(make_user("pm", Roles.PROJECTS_MANAGER, projects=["p_1"]))


BAD_FIELDS = {
    "duplicate": [f(), f()],
    "reserved": [f("item_id")],
    "type": [f(type="blob")],
    "comma": [f(type="select", choices=["a,b"])],
    "regex": [f(regex="[")],
}


class TestModelEndpoints:
    @pytest.mark.parametrize("case", BAD_FIELDS)
    def test_create_model_rejects(self, pm, case):
        with pytest.raises(BadRequest):
            ms.create_model("p_1", model(BAD_FIELDS[case]))
        assert ResearchModel.objects.count() == 0

    @pytest.mark.parametrize("case", BAD_FIELDS)
    def test_update_model_rejects(self, pm, make_model, case):
        make_model("m", fields=[f()], id_format=["a"])
        with pytest.raises(BadRequest):
            ms.update_model("p_1", "m", {"fields": BAD_FIELDS[case]})
        assert ResearchModel.objects.get(name="m").fields == [f()]

    @pytest.mark.parametrize("case", BAD_FIELDS)
    @pytest.mark.parametrize("fmt", ["json", "yaml"])
    def test_create_project_rejects(self, pm, monkeypatch, tmp_path, case, fmt):
        p = tmp_path / "spec.json"
        p.write_text("{}")
        monkeypatch.setattr(schema, "JSON_SCHEMA_PATH", str(p))
        project = {"name": "x", "version": "1", "models": [model(BAD_FIELDS[case])]}
        body = json.dumps(project) if fmt == "yaml" else project  # JSON is valid YAML
        with pytest.raises(BadRequest):
            ps.create_project(body, fmt)
        assert not ResearchProject.objects(project_id="x_1")

    def test_update_keeps_a_legacy_reserved_key_but_not_a_new_one(self, pm, make_model):
        make_model("m", fields=[f(), f("update", required=False)], id_format=["a"])
        ms.update_model("p_1", "m", {"fields": [f(), f("update", required=False), f("extra", required=False)]})
        with pytest.raises(BadRequest, match="save cannot be used"):
            ms.update_model("p_1", "m", {"fields": [f(), f("update", required=False), f("save")]})

    def test_several_values_stay_in_the_id_of_an_old_model_but_cannot_be_added(self, pm, make_model):
        def tags(multi):
            return f("tags", type="select", choices=["x", "y"], multi=multi)
        make_model("old", fields=[f(), tags(True)], id_format=["a", "tags"])
        ms.update_model("p_1", "old", {"fields": [f(), tags(True), f("extra", required=False)]})
        assert len(ResearchModel.objects.get(name="old").fields) == 3
        make_model("m", fields=[f(), tags(True)], id_format=["a"])
        with pytest.raises(BadRequest, match="tags holds several values"):
            ms.update_model("p_1", "m", {"id_format": ["a", "tags"]})
        make_model("single", fields=[f(), tags(False)], id_format=["a", "tags"])
        with pytest.raises(BadRequest, match="tags holds several values"):
            ms.update_model("p_1", "single", {"fields": [f(), tags(True)]})

    def test_update_self_reference(self, pm, make_model):
        make_model("m", fields=[f()], id_format=["a"])
        with pytest.raises(BadRequest, match="own parent"):
            ms.update_model("p_1", "m", {"reference_model": "m"})

    def test_update_cycle(self, pm, make_model):
        make_model("a", fields=[f()], id_format=["a"])
        make_model("b", fields=[f()], id_format=["a"], reference_model="a")
        make_model("c", fields=[f()], id_format=["a"], reference_model="b")
        with pytest.raises(BadRequest, match="own parent or descendant"):
            ms.update_model("p_1", "a", {"reference_model": "c"})
        assert ResearchModel.objects.get(name="a").reference_model is None

    def test_update_to_a_valid_parent_and_remove_it(self, pm, make_model):
        make_model("a", fields=[f()], id_format=["a"])
        make_model("b", fields=[f()], id_format=["a"])
        ms.update_model("p_1", "b", {"reference_model": "a"})
        assert ResearchModel.objects.get(name="b").reference_model == "a"
        ms.update_model("p_1", "b", {"reference_model": None})
        assert ResearchModel.objects.get(name="b").reference_model is None

    def test_update_id_format_to_missing_attribute(self, pm, make_model):
        make_model("m", fields=[f()], id_format=["a"])
        with pytest.raises(BadRequest, match="ghost not found"):
            ms.update_model("p_1", "m", {"id_format": ["ghost"]})

    def test_real_project_spec_still_validates(self, pm, monkeypatch):
        monkeypatch.setattr(schema, "JSON_SCHEMA_PATH", REAL_SPEC)
        ok = {"name": "real", "version": "1", "description": "d", "models": [
            {"name": "sample", "fields": [f("sid"), f("kind", type="select", choices=["a", "b"], multi=True),
                                          f("n", type="number", required=False, regex=r"\d+"),
                                          f("d", type="date", required=False)], "id_format": ["sid"]},
            {"name": "exp", "reference_model": "sample", "inherit_reference_id": True,
             "fields": [f("eid")], "id_format": ["eid"]}]}
        assert ps.create_project(json.loads(json.dumps(ok)), "json") == "Project real_1 correctly saved"
        assert sorted(ResearchModel.objects(project_id="real_1").scalar("name")) == ["exp", "sample"]
        # the same through YAML, and the real spec's own checks (enum of types) still apply
        assert "real_2" in ps.create_project(json.dumps({**ok, "version": "2"}), "yaml")
        bad = json.loads(json.dumps(ok))
        bad["version"] = "3"
        bad["models"][0]["fields"][0]["type"] = "blob"
        with pytest.raises(BadRequest):
            ps.create_project(bad, "json")


# ------------------------------------------------------------------ a stored invalid regex is a 400, not a 500
class TestStoredInvalidRegex:
    @pytest.fixture(autouse=True)
    def world(self, project, make_model, make_user, as_user):
        as_user(make_user("dm", Roles.DATA_MANAGER, projects=["p_1"]))
        # bypasses validation on purpose: data saved before the rule existed
        make_model("m", fields=[{"key": "a", "type": "text", "required": True},
                                {"key": "b", "type": "text", "regex": "("}], id_format=["a"])

    def test_create(self):
        with pytest.raises(BadRequest, match="regex .* of b is invalid"):
            rs.create_item("p_1", "m", {"a": "x", "b": "v"})

    def test_update(self):
        ResearchItem(item_id="x", model_name="m", project_id="p_1", a="x").save()
        with pytest.raises(BadRequest, match="is invalid"):
            rs.update_item("p_1", "m", "x", {"b": "v"})

    def test_import(self):
        payload = {"map": json.dumps({"a": "A", "b": "B"})}
        with pytest.raises(BadRequest, match="Row 1: .*is invalid"):
            up.upload_tsv("p_1", "m", FileStorage(stream=io.BytesIO(b"A\tB\nx\tv\n"), filename="t.tsv"), payload)


def test_a_stored_regex_that_can_run_forever_stays_readable_and_is_reported(project, make_model):
    make_model("m", fields=[f(regex=r"^([ACGT]+-?)+$")], id_format=["a"])
    assert ms.get_project_model("p_1", "m").fields[0]["regex"] == r"^([ACGT]+-?)+$"
    (project_id, name, errors), = check_models.check_models()
    assert (project_id, name) == ("p_1", "m") and "can run forever" in errors[0]


# ------------------------------------------------------------------ value shapes (B6, numbers)
@pytest.fixture
def shape(project, make_model, make_user, as_user):
    as_user(make_user("dm", Roles.DATA_MANAGER, projects=["p_1"]))
    make_model("m", fields=[
        {"key": "a", "type": "text", "required": True},
        {"key": "tags", "type": "select", "choices": ["x", "y", "z"], "multi": True},
        {"key": "one", "type": "select", "choices": ["x", "y"]},
        {"key": "n", "type": "number"}], id_format=["a"])


def tsv_import(text, mapping=None, behaviour="SKIP"):
    mapping = mapping or {"a": "A", "tags": "TAGS", "one": "ONE", "n": "N"}
    payload = {"map": json.dumps(mapping), "behaviour": behaviour}
    return up.upload_tsv("p_1", "m", FileStorage(stream=io.BytesIO(text.encode()), filename="t.tsv"), payload)


def stored(item_id):
    return ResearchItem.objects.get(item_id=item_id).to_mongo().to_dict()


@pytest.mark.usefixtures("shape")
class TestValueShapes:
    def test_import_splits_multi_select_and_keeps_single_as_text(self):
        tsv_import("A\tTAGS\tONE\tN\nr1\tx, y ,,z\ty\t12\n")
        r = stored("r1")
        assert r["tags"] == ["x", "y", "z"] and r["one"] == "y" and r["n"] == 12

    def test_import_still_checks_choices(self):
        with pytest.raises(BadRequest, match="q is not in x,y,z"):
            tsv_import("A\tTAGS\tONE\tN\nr1\tx,q\ty\t1\n")

    def test_import_update_splits_too(self):
        tsv_import("A\tTAGS\tONE\tN\nr1\tx\ty\t1\n")
        tsv_import("A\tTAGS\tONE\tN\nr1\ty,z\t\t2.5\n", behaviour="UPDATE")
        r = stored("r1")
        assert r["tags"] == ["y", "z"] and r["n"] == 2.5

    def test_form_and_import_store_the_same_shape(self):
        rs.create_item("p_1", "m", {"a": "form", "tags": ["x", "y"], "n": 3})
        tsv_import("A\tTAGS\tONE\tN\ntsv\tx,y\t\t3\n")
        form, imported = stored("form"), stored("tsv")
        assert (form["tags"], form["n"]) == (imported["tags"], imported["n"]) == (["x", "y"], 3)

    def test_a_form_is_read_like_the_cells_of_an_import(self, make_model):
        make_model("all", fields=[f(), f("d", type="date"), f("k", type="select", choices=["1", "2"]), f("n", type="number"),
                                  f("t", type="select", choices=["1", "2"], multi=True), f("u", required=False)], id_format=["a"])
        typed = {"a": " 7 ", "d": " 2024-1-5", "k": " 1", "n": " 3 ", "t": "1, 2", "u": "  "}

        def saved():
            record = ResearchItem.objects.get(model_name="all").to_mongo().to_dict()
            ResearchItem.objects.delete()
            return {k: v for k, v in record.items() if k not in ("_id", "created")}
        text = "\t".join(typed) + "\n" + "\t".join(typed.values())
        up.upload_tsv("p_1", "all", FileStorage(stream=io.BytesIO(text.encode()), filename="t.tsv"),
                      {"map": json.dumps({k: k for k in typed})})
        imported = saved()
        rs.create_item("p_1", "all", typed)
        assert saved() == imported
        rs.create_item("p_1", "all", {"a": 7, "d": "2024-01-05", "k": 1, "n": 3, "t": [1, "2"], "u": None})   # JSON types
        assert saved() == imported == {"item_id": "7", "model_name": "all", "project_id": "p_1", "created_by": "dm",
                                       "a": "7", "d": "2024-01-05", "k": "1", "n": 3, "t": ["1", "2"]}

    def test_api_comma_string_for_multi_select_is_stored_as_list(self):
        rs.create_item("p_1", "m", {"a": "r", "tags": "x,y", "n": "7"})
        assert stored("r")["tags"] == ["x", "y"] and stored("r")["n"] == 7
        rs.update_item("p_1", "m", "r", {"tags": "z", "n": "1.5"})
        assert stored("r")["tags"] == ["z"] and stored("r")["n"] == 1.5

    def test_number_text_that_would_lose_digits_stays_text(self):
        for text in ("007", "2.50", "1e3", "+5", "12345678901234567890"):   # the last is above what MongoDB can store
            rs.create_item("p_1", "m", {"a": f"r{text}", "n": text})
            assert stored(f"r{text}")["n"] == text

    def test_normalize_leaves_other_values_alone(self):
        fields = [{"key": "t", "type": "text"}, {"key": "n", "type": "number"}]
        data = {"t": "12", "n": 4, "other": "1"}
        assert flt.normalize_values(fields, data) == {"t": "12", "n": 4, "other": "1"}

    def test_legacy_string_numbers_and_comma_strings_still_validate(self):
        # data saved by the old import keeps being readable/updatable
        ResearchItem(item_id="old", model_name="m", project_id="p_1", a="old", n="5", tags="x,y").save()
        rs.update_item("p_1", "m", "old", {"one": "x"})
        assert stored("old")["n"] == "5" and stored("old")["tags"] == "x,y"

    def test_whole_value_is_a_valid_choice_even_with_a_comma(self):
        assert flt.evaluate_choices(["a,b", "c"], "a,b") == []
        assert flt.evaluate_choices(["a", "b"], "a,b") == []


# ------------------------------------------------------------------ audit ISO filters
class TestAuditTimestampFilter:
    @pytest.fixture(autouse=True)
    def logs(self):
        for day in (20, 21, 22):
            AuditLog(user="u", action="create", document_type="record", document_id=f"d{day}", project_id="p",
                     timestamp=datetime(2026, 12, day, 12, 0, 0)).save()

    def ids(self, **args):
        body, _ = audit_service.get_audit_logs({"sort_column": "timestamp", "sort_order": "asc", **args})
        return [d["document_id"] for d in json.loads(body)["data"]]

    @pytest.mark.parametrize("value", ["2026-12-21T00:00:00.000Z", "2026-12-21", "2026-12-21 00:00:00",
                                       "2026-12-21T01:00:00+01:00", "2026-12-21T00:00:00"])
    def test_from(self, value):
        assert self.ids(timestamp__gte=value) == ["d21", "d22"]

    def test_to_and_range(self):
        assert self.ids(timestamp__lte="2026-12-21T23:59:59.999Z") == ["d20", "d21"]
        assert self.ids(timestamp__gte="2026-12-21T00:00:00.000Z", timestamp__lte="2026-12-21T23:59:59.999Z") == ["d21"]

    def test_empty_value_is_ignored_and_garbage_is_a_400(self):
        assert len(self.ids(timestamp__gte="")) == 3
        with pytest.raises(BadRequest, match="not a valid ISO 8601 date"):
            self.ids(timestamp__gte="yesterday")

    @pytest.mark.parametrize("text", ["2026-12-21T10:00:00Z", "2026-12-21T10:00:00.123Z", "2026-12-21T12:00:00+02:00"])
    def test_parse_timestamp_is_naive_utc(self, text):
        assert audit_service.parse_timestamp(text).replace(microsecond=0) == datetime(2026, 12, 21, 10, 0, 0)


# ------------------------------------------------------------------ GET /lookup scoping
class TestLookupScoping:
    @pytest.fixture(autouse=True)
    def world(self):
        for pid, archived in (("p_1", False), ("p_2", False), ("p_3", True), ("p_4", False)):
            ResearchProject(project_id=pid, name=pid, version="1", archived=archived).save()
            ResearchModel(project_id=pid, name="m", fields=[], id_format=[]).save()
            ResearchItem(item_id="i", model_name="m", project_id=pid).save()
            FileLink(hash="h" + pid, model_name="m", project_id=pid, name="n", type=LinkType.IMAGES).save()
            FileLink(hash="g" + pid, model_name="m", project_id=pid, name="p", type=LinkType.PROTOCOLS).save()

    def test_admin_is_global_including_archived(self, make_user):
        assert stats_service.lookup_data(make_user("root", Roles.ADMIN)) == \
            {"projects": 4, "models": 4, "records": 4, "images": 4, "protocols": 4}

    def test_no_user_is_global(self):
        assert stats_service.lookup_data()["projects"] == 4

    def test_member_sees_only_own_active_projects(self, make_user):
        u = make_user("r", Roles.RESEARCHER, projects=["p_1", "p_3"])  # p_3 archived, p_2/p_4 not theirs
        assert stats_service.lookup_data(u) == {"projects": 1, "models": 1, "records": 1, "images": 1, "protocols": 1}

    def test_user_without_projects_gets_zeros(self, make_user):
        u = make_user("none", Roles.PROJECTS_MANAGER)
        assert stats_service.lookup_data(u) == {"projects": 0, "models": 0, "records": 0, "images": 0, "protocols": 0}

    def test_endpoint_is_scoped_per_role(self, client, login, make_user):
        login(make_user("r2", Roles.RESEARCHER, projects=["p_2"]))
        body = json.loads(client.get("/api/lookup").data)
        assert body == {"projects": 1, "models": 1, "records": 1, "images": 1, "protocols": 1}
        login(make_user("root", Roles.ADMIN))
        assert json.loads(client.get("/api/lookup").data)["projects"] == 4
