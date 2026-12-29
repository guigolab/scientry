"""helpers/schema.py: project/model definition validation and record id building."""
import json
import os

import pytest

from helpers import schema


@pytest.fixture
def permissive_schema(tmp_path, monkeypatch):
    """schema.JSON_SCHEMA_PATH is the docker path /server/project-spec.json; point it at a tmp schema."""
    def _set(content):
        p = tmp_path / "spec.json"
        p.write_text(json.dumps(content))
        monkeypatch.setattr(schema, "JSON_SCHEMA_PATH", str(p))
    _set({})
    return _set


class TestValidateYaml:
    def test_ok(self):
        assert schema.validate_yaml("a: 1\nb: [x, y]") == ({"a": 1, "b": ["x", "y"]}, None)

    def test_malformed(self):
        data, err = schema.validate_yaml("a: [unclosed")
        assert data is None
        assert err["error"] == "Failed to parse YAML" and err["details"]

    def test_empty_document_is_none_without_error(self):
        # characterisation: empty YAML parses to None; callers then crash on None.get(...)
        assert schema.validate_yaml("") == (None, None)

    def test_yaml_is_safe_loaded(self):
        data, err = schema.validate_yaml("!!python/object/apply:os.system ['true']")
        assert data is None and err is not None


class TestValidateModel:
    def good(self, **kw):
        m = {"fields": [{"key": "sid"}, {"key": "x"}], "id_format": ["sid"]}
        m.update(kw)
        return m

    def test_valid(self):
        assert schema.validate_model(self.good()) == []

    @pytest.mark.parametrize("key", ["id", "ID", " Id "])
    def test_reserved_id_key_any_case(self, key):
        errs = schema.validate_model(self.good(fields=[{"key": key}], id_format=[key]))
        assert any("reserved key" in e for e in errs)

    def test_id_format_must_reference_fields(self):
        errs = schema.validate_model(self.good(id_format=["sid", "ghost"]))
        assert errs == ["ghost not found"]

    def test_id_format_is_not_stripped_before_check(self):
        # characterisation: create_model strips id_format AFTER validation, so " sid" is rejected
        assert schema.validate_model(self.good(id_format=[" sid"])) == [" sid not found"]

    def test_empty_id_format_is_accepted(self):
        assert schema.validate_model(self.good(id_format=[])) == []

    @pytest.mark.parametrize("missing", ["fields", "id_format"])
    def test_missing_keys_return_errors_not_crash(self, missing):
        m = self.good()
        del m[missing]
        assert schema.validate_model(m)

    @pytest.mark.parametrize("key", ["fields", "id_format"])
    def test_an_empty_text_is_not_a_list(self, key):
        assert "fields and id_format must be lists" in schema.validate_model(self.good(**{key: ""}))


class TestJsonschemaValidation:
    def test_collects_all_errors_with_path(self, permissive_schema):
        permissive_schema({"type": "object", "required": ["name"],
                           "properties": {"version": {"type": "string"}}})
        errs = schema.jsonschema_validation({"version": 3})
        assert len(errs) == 2
        assert any("'name' is a required property" in e for e in errs)
        assert any(e.endswith("at $.version") for e in errs)

    def test_valid_document(self, permissive_schema):
        permissive_schema({"type": "object"})
        assert schema.jsonschema_validation({"a": 1}) == []

    @pytest.mark.xfail(reason="server/project-spec.json is committed as a 0-byte file, so "
                              "jsonschema_validation (and therefore create_project) raises JSONDecodeError "
                              "with the repository's own schema")
    def test_repo_spec_file_is_valid_json(self):
        path = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "project-spec.json")
        with open(path) as fh:
            json.load(fh)


class TestValidateResearchProjectSchema:
    def test_valid(self, permissive_schema):
        content = {"models": [{"name": "a", "fields": [{"key": "k"}], "id_format": ["k"]},
                              {"name": "b", "reference_model": "a", "fields": [{"key": "k"}], "id_format": ["k"]}]}
        assert schema.validate_research_project_schema(content) == []

    def test_unnamed_model_and_dangling_reference(self, permissive_schema):
        content = {"models": [{"fields": [], "id_format": []},
                              {"name": "b", "reference_model": "zzz", "fields": [], "id_format": []}]}
        errs = schema.validate_research_project_schema(content)
        assert "Model is missing the name" in errs
        assert any("zzz" in e and "doesn't exists" in e for e in errs)

    def test_model_errors_are_aggregated(self, permissive_schema):
        content = {"models": [{"name": "a", "fields": [{"key": "id"}], "id_format": ["nope"]}]}
        errs = schema.validate_research_project_schema(content)
        assert any("reserved key" in e for e in errs) and "nope not found" in errs

    def test_no_models_key(self, permissive_schema):
        assert schema.validate_research_project_schema({}) == []

    def test_jsonschema_errors_included(self, permissive_schema):
        permissive_schema({"required": ["name"]})
        assert any("required property" in e for e in schema.validate_research_project_schema({"models": []}))

    def test_duplicate_model_names_rejected(self, permissive_schema):
        m = {"name": "a", "fields": [], "id_format": []}
        assert schema.validate_research_project_schema({"models": [m, dict(m)]})

    def test_reference_cycle_rejected(self, permissive_schema):
        a = {"name": "a", "reference_model": "b", "fields": [], "id_format": []}
        b = {"name": "b", "reference_model": "a", "fields": [], "id_format": []}
        assert schema.validate_research_project_schema({"models": [a, b]})


class TestCreateItemId:
    def test_joins_parts_in_id_format_order(self):
        assert schema.create_item_id(["b", "a"], {"a": "1", "b": "2"}) == "2_1"

    def test_skips_missing_and_empty(self):
        assert schema.create_item_id(["a", "b", "c"], {"a": "1", "b": "", "c": None}) == "1"

    def test_numbers_are_stringified_and_zero_counts(self):
        assert schema.create_item_id(["a"], {"a": 42}) == "42"
        assert schema.create_item_id(["a", "b"], {"a": 0, "b": "x"}) == "0_x"

    def test_inherit_reference_id_prefix(self):
        assert schema.create_item_id(["a"], {"a": "1"}, "REF", True) == "REF_1"

    def test_reference_ignored_when_not_inheriting_or_absent(self):
        assert schema.create_item_id(["a"], {"a": "1"}, "REF", False) == "1"
        assert schema.create_item_id(["a"], {"a": "1"}, None, True) == "1"

    def test_no_data_gives_empty_id(self):
        assert schema.create_item_id(["a"], {}) == ""
        assert schema.create_item_id([], {"a": 1}) == ""


class FakeModel:
    def __init__(self, fields):
        self.fields = fields


class TestValidateRequiredFields:
    M = FakeModel([{"key": "a", "required": True}, {"key": "b", "required": True}, {"key": "c"}])

    def test_all_present(self):
        assert schema.validate_required_fields(self.M, {"a": "1", "b": "2"}) == []

    def test_missing_and_blank_values(self):
        assert schema.validate_required_fields(self.M, {"a": "", "c": "x"}) == ["a", "b"]
        assert schema.validate_required_fields(self.M, {"a": None, "b": []}) == ["a", "b"]
        assert schema.validate_required_fields(self.M, {"a": {}, "b": "1"}) == ["a"]

    def test_zero_and_false_count_as_present(self):
        assert schema.validate_required_fields(self.M, {"a": 0, "b": False}) == []

    def test_optional_not_checked_and_no_fields(self):
        assert schema.validate_required_fields(self.M, {"a": "1", "b": "1"}) == []
        assert schema.validate_required_fields(FakeModel([]), {}) == []
