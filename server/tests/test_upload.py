"""rest/upload/upload_service.py: TSV record import."""
import io
import json

import pytest
from werkzeug.datastructures import FileStorage
from werkzeug.exceptions import BadRequest, NotFound

from db.models import AuditLog, ResearchItem
from rest.upload import upload_service as up


def tsv(text):
    return FileStorage(stream=io.BytesIO(text.encode()), filename="up.tsv")


def payload(mapping, ref_fields=None, behaviour=None):
    d = {"map": json.dumps(mapping)}
    if ref_fields is not None:
        d["referenceFields"] = json.dumps(ref_fields)
    if behaviour:
        d["behaviour"] = behaviour
    return d


@pytest.fixture
def ctx(project, make_user, as_user, make_model):
    user = as_user(make_user("uploader"))
    model = make_model("sample", fields=[
        {"key": "sid", "type": "text", "required": True},
        {"key": "when", "type": "date"},
        {"key": "n", "type": "number"},
        {"key": "kind", "type": "select", "choices": ["a", "b"]},
    ])
    return user, model


def run(text, mapping=None, behaviour=None, project_id="p_1", model="sample"):
    mapping = mapping or {"sid": "SID", "when": "WHEN", "n": "N", "kind": "KIND"}
    return up.upload_tsv(project_id, model, tsv(text), payload(mapping, [], behaviour))


HEADER = "SID\tWHEN\tN\tKIND\n"


class TestUploadTsvPreconditions:
    def test_file_mandatory(self, ctx):
        with pytest.raises(BadRequest, match="file field is mandatory"):
            up.upload_tsv("p_1", "sample", None, payload({"sid": "SID"}, []))

    def test_unknown_project(self, ctx):
        with pytest.raises(NotFound, match="Project: nope"):
            run(HEADER, project_id="nope")

    def test_unknown_model(self, ctx):
        with pytest.raises(NotFound, match="ghost not found"):
            run(HEADER, model="ghost")

    def test_map_mandatory(self, ctx):
        with pytest.raises(BadRequest, match="map field is mandatory"):
            up.upload_tsv("p_1", "sample", tsv(HEADER), {})

    def test_reference_fields_mandatory_for_child_model(self, ctx, make_model):
        make_model("child", reference_model="sample")
        with pytest.raises(BadRequest, match="referenceFields field is mandatory"):
            up.upload_tsv("p_1", "child", tsv(HEADER), payload({"sid": "SID"}))

    def test_missing_id_field_in_map(self, ctx):
        with pytest.raises(BadRequest, match="ID fields are missing: sid"):
            run(HEADER, {"n": "N"})

    def test_missing_required_field_in_map(self, ctx, make_model):
        make_model("m2", fields=[{"key": "a", "required": True}, {"key": "b", "required": True}], id_format=["a"])
        with pytest.raises(BadRequest, match="required fields are missing: b"):
            up.upload_tsv("p_1", "m2", tsv("A\n1\n"), payload({"a": "A"}, []))

    def test_blank_map_targets_are_ignored(self, ctx):
        with pytest.raises(BadRequest, match="ID fields are missing"):
            run(HEADER, {"sid": ""})

    def test_map_keys_and_values_are_stripped(self, ctx):
        assert run("SID\nx\n", {" sid ": " SID "}) == "Created: 1, Skipped: 0, Updated: 0"

    def test_reference_fields_optional_for_root_model(self, ctx):
        up.upload_tsv("p_1", "sample", tsv("SID\nx\n"), {"map": json.dumps({"sid": "SID"})})

    def test_malformed_map_json_is_bad_request(self, ctx):
        with pytest.raises(BadRequest):
            up.upload_tsv("p_1", "sample", tsv("SID\nx\n"), {"map": "{nope", "referenceFields": "[]"})

    def test_non_utf8_file_is_bad_request(self, ctx):
        f = FileStorage(stream=io.BytesIO("SID\ncaf\xe9\n".encode("latin-1")), filename="x.tsv")
        with pytest.raises(BadRequest):
            up.upload_tsv("p_1", "sample", f, payload({"sid": "SID"}, []))


class TestProcessRecords:
    def test_happy_path_creates_items_and_audit_logs(self, ctx):
        msg = run(HEADER + "s1\t2024-01-02\t3\ta\ns2\t\t\tb\n")
        assert msg == "Created: 2, Skipped: 0, Updated: 0"
        s1 = ResearchItem.objects.get(item_id="s1")
        assert (s1.project_id, s1.model_name, s1.created_by) == ("p_1", "sample", "uploader")
        assert s1.when == "2024-01-02" and s1.n == "3" and s1.reference_id is None
        assert getattr(ResearchItem.objects.get(item_id="s2"), "when", None) is None
        logs = AuditLog.objects(action="create").order_by("document_id")
        assert [l.document_id for l in logs] == ["s1", "s2"]
        assert logs[0].metadata == {"source": "tsv_upload", "row_index": 1}

    def test_unmapped_tsv_columns_are_ignored(self, ctx):
        run("SID\tJUNK\nx\tyyy\n", {"sid": "SID"})
        assert getattr(ResearchItem.objects.get(item_id="x"), "JUNK", None) is None

    def test_empty_rows_are_skipped_but_counted_in_row_index(self, ctx):
        run("SID\tN\n\t\nx\t1\n", {"sid": "SID", "n": "N"})
        assert AuditLog.objects.get(document_id="x").metadata["row_index"] == 2

    def test_header_only_creates_nothing(self, ctx):
        assert run(HEADER) == "Created: 0, Skipped: 0, Updated: 0"

    def test_empty_file_creates_nothing(self, ctx):
        assert run("") == "Created: 0, Skipped: 0, Updated: 0"

    def test_duplicate_rows_in_file_are_silently_collapsed(self, ctx):
        # characterisation: the repeat is neither counted as created nor skipped
        assert run(HEADER + "s1\t\t1\t\ns1\t\t2\t\n") == "Created: 1, Skipped: 0, Updated: 0"
        assert ResearchItem.objects.get(item_id="s1").n == "1"

    def test_existing_items_skipped_by_default(self, ctx):
        run(HEADER + "s1\t\t1\t\n")
        assert run(HEADER + "s1\t\t9\t\ns2\t\t\t\n") == "Created: 1, Skipped: 1, Updated: 0"
        assert ResearchItem.objects.get(item_id="s1").n == "1"

    def test_update_behaviour_overwrites_only_non_empty_cells(self, ctx):
        run(HEADER + "s1\t2024-01-01\t1\ta\n")
        assert run(HEADER + "s1\t\t9\t\n", behaviour="UPDATE") == "Created: 0, Skipped: 0, Updated: 1"
        s1 = ResearchItem.objects.get(item_id="s1")
        assert s1.n == "9" and s1.when == "2024-01-01" and s1.kind == "a"  # empty cells never clear values
        upd = AuditLog.objects.get(action="update")
        assert upd.previous_object["n"] == "1" and upd.new_object["n"] == "9" and upd.changes == {"sid": "s1", "n": "9"}

    def test_update_counts_each_item_once(self, ctx):
        run(HEADER + "s1\t\t1\t\n")
        assert run(HEADER + "s1\t\t2\t\ns1\t\t3\t\n", behaviour="UPDATE") == "Created: 0, Skipped: 0, Updated: 1"
        assert ResearchItem.objects.get(item_id="s1").n == "2"  # first occurrence wins

    def test_unknown_behaviour_acts_like_skip(self, ctx):
        run(HEADER + "s1\t\t1\t\n")
        assert run(HEADER + "s1\t\t2\t\n", behaviour="BOGUS") == "Created: 0, Skipped: 1, Updated: 0"

    def test_same_id_in_other_project_is_not_a_duplicate(self, ctx, make_model):
        from db.models import ResearchProject
        ResearchProject(project_id="p_2", name="p", version="2").save()
        make_model("sample", project_id="p_2")
        run("SID\nx\n", {"sid": "SID"})
        assert up.upload_tsv("p_2", "sample", tsv("SID\nx\n"), payload({"sid": "SID"}, [])) == "Created: 1, Skipped: 0, Updated: 0"
        assert ResearchItem.objects(item_id="x").count() == 2

    def test_blank_id_cell(self, ctx):
        with pytest.raises(BadRequest, match=r"Row 1: .*(Unable to generate ID|mandatory)"):
            run(HEADER + "\t2024-01-01\t1\ta\n")

    def test_required_non_id_field_blank(self, ctx, make_model):
        make_model("m2", fields=[{"key": "a", "required": True}, {"key": "b", "required": True}], id_format=["a"])
        with pytest.raises(BadRequest, match=r"Row 2: b is/are mandatory"):
            up.upload_tsv("p_1", "m2", tsv("A\tB\n1\t2\n2\t\n"), payload({"a": "A", "b": "B"}, []))

    @pytest.mark.parametrize("row,fragment", [
        ("s1\t2024-02-30\t\t\n", "not a valid date"),
        ("s1\t\tabc\t\n", "not a valid number"),
        ("s1\t\t\tzzz\n", "is not in a,b"),
    ])
    def test_invalid_values_rejected_with_row_number(self, ctx, row, fragment):
        with pytest.raises(BadRequest, match=rf"Row 1: .*{fragment}"):
            run(HEADER + row)
        assert ResearchItem.objects.count() == 0

    def test_failure_midway_keeps_earlier_rows(self, ctx):
        # characterisation: no transaction; rows before the failing one stay saved
        with pytest.raises(BadRequest, match="Row 2.*"):
            run(HEADER + "s1\t\t1\t\ns2\t\tx\t\n")
        assert [i.item_id for i in ResearchItem.objects] == ["s1"]

    def test_regex_rule_enforced(self, ctx, make_model):
        make_model("m2", fields=[{"key": "a", "required": True, "regex": r"^[A-Z]\d$"}], id_format=["a"])
        with pytest.raises(BadRequest, match="does not match"):
            up.upload_tsv("p_1", "m2", tsv("A\nzz\n"), payload({"a": "A"}, []))

    def test_composite_id(self, ctx, make_model):
        make_model("m2", fields=[{"key": "a"}, {"key": "b"}], id_format=["a", "b"])
        up.upload_tsv("p_1", "m2", tsv("A\tB\n1\t2\n"), payload({"a": "A", "b": "B"}, []))
        assert ResearchItem.objects.get(model_name="m2").item_id == "1_2"

    def test_cannot_override_project_via_mapping(self, ctx):
        try:
            up.upload_tsv("p_1", "sample", tsv("SID\tP\nx\tother_project\n"),
                          payload({"sid": "SID", "project_id": "P"}, []))
        except BadRequest:
            pass
        assert ResearchItem.objects(project_id="other_project").count() == 0

    def test_cannot_forge_created_by_via_mapping(self, ctx):
        try:
            up.upload_tsv("p_1", "sample", tsv("SID\tU\nx\tvictim\n"), payload({"sid": "SID", "created_by": "U"}, []))
        except BadRequest:
            pass
        assert all(i.created_by == "uploader" for i in ResearchItem.objects)

    def test_update_cannot_move_record_between_projects(self, ctx):
        run("SID\nx\n", {"sid": "SID"})
        try:
            up.upload_tsv("p_1", "sample", tsv("SID\tP\nx\tother\n"),
                          payload({"sid": "SID", "project_id": "P"}, [], "UPDATE"))
        except BadRequest:
            pass
        assert ResearchItem.objects.get(item_id="x").project_id == "p_1"


class TestReferenceModels:
    @pytest.fixture
    def tree(self, ctx, make_model):
        make_model("child", fields=[{"key": "cid", "required": True}], id_format=["cid"],
                   reference_model="sample", inherit_reference_id=True)
        run("SID\nparentA\nparentB\n", {"sid": "SID"})

    def go(self, text, ref=("P",)):
        return up.upload_tsv("p_1", "child", tsv(text), payload({"cid": "C"}, list(ref)))

    def test_reference_id_and_inherited_item_id(self, tree):
        assert self.go("P\tC\nparentA\t1\nparentB\t1\n") == "Created: 2, Skipped: 0, Updated: 0"
        assert sorted(i.item_id for i in ResearchItem.objects(model_name="child")) == ["parentA_1", "parentB_1"]
        assert ResearchItem.objects.get(item_id="parentA_1").reference_id == "parentA"

    def test_multiple_reference_columns_are_joined(self, tree):
        ResearchItem(item_id="a_b", model_name="sample", project_id="p_1").save()
        up.upload_tsv("p_1", "child", tsv("X\tY\tC\na\tb\t1\n"), payload({"cid": "C"}, ["X", "Y"]))
        assert ResearchItem.objects.get(model_name="child").reference_id == "a_b"

    def test_missing_parent_aborts_with_message(self, tree):
        with pytest.raises(BadRequest, match="Row 2: reference item ghost not found"):
            self.go("P\tC\nparentA\t1\nghost\t1\n")
        assert ResearchItem.objects(model_name="child").count() == 1  # earlier row kept

    def test_blank_reference_cell(self, tree):
        with pytest.raises(BadRequest, match="Row 1: reference item id in P not found"):
            self.go("P\tC\n\t1\n")

    def test_parent_in_other_project_is_not_visible(self, tree):
        from db.models import ResearchProject
        ResearchProject(project_id="p_2", name="p", version="2").save()
        ResearchItem(item_id="elsewhere", model_name="sample", project_id="p_2").save()
        with pytest.raises(BadRequest, match="elsewhere not found"):
            self.go("P\tC\nelsewhere\t1\n")

    def test_unknown_reference_column_is_bad_request(self, tree):
        with pytest.raises(BadRequest):
            self.go("X\tC\nparentA\t1\n")


class TestBulkWrites:
    """The import writes whole chunks, not one document (and one audit row) at a time."""

    def test_large_import_uses_chunked_inserts_and_no_per_row_saves(self, ctx, monkeypatch):
        monkeypatch.setattr(up, "CHUNK_SIZE", 100)
        from mongoengine.queryset.base import BaseQuerySet
        calls = {"insert": 0}
        real_insert = BaseQuerySet.insert

        def counting_insert(self, *a, **kw):
            calls["insert"] += 1
            return real_insert(self, *a, **kw)

        monkeypatch.setattr(BaseQuerySet, "insert", counting_insert)

        def no_save(self, *a, **kw):
            raise AssertionError("row by row save")

        monkeypatch.setattr(ResearchItem, "save", no_save)
        text = "SID\n" + "".join(f"r{i}\n" for i in range(250))
        assert run(text, {"sid": "SID"}) == "Created: 250, Skipped: 0, Updated: 0"
        assert ResearchItem.objects.count() == 250
        assert AuditLog.objects(action="create").count() == 250
        assert calls["insert"] <= 3 + 3  # 3 item chunks + 3 audit chunks

    def test_rows_before_a_bad_row_are_kept_and_numbered(self, ctx, monkeypatch):
        monkeypatch.setattr(up, "CHUNK_SIZE", 2)
        with pytest.raises(BadRequest, match="Row 4: .*valid number"):
            run("SID\tN\nr1\t1\nr2\t2\nr3\t3\nr4\tnope\nr5\t5\n", {"sid": "SID", "n": "N"})
        assert sorted(i.item_id for i in ResearchItem.objects) == ["r1", "r2", "r3"]
        assert AuditLog.objects(action="create").count() == 3

    def test_update_mode_across_chunks(self, ctx, monkeypatch):
        monkeypatch.setattr(up, "CHUNK_SIZE", 2)
        run("SID\tN\na\t1\nb\t2\nc\t3\n", {"sid": "SID", "n": "N"})
        out = run("SID\tN\na\t10\nb\t20\nz\t30\na\t99\n", {"sid": "SID", "n": "N"}, behaviour="UPDATE")
        assert out == "Created: 1, Skipped: 0, Updated: 2"
        assert {i.item_id: i.n for i in ResearchItem.objects} == {"a": "10", "b": "20", "c": "3", "z": "30"}
        assert AuditLog.objects(action="update").count() == 2
