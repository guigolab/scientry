"""rest/record/records_service.py: record CRUD, listing and filtering."""
import json

import pytest
from werkzeug.datastructures import ImmutableMultiDict
from werkzeug.exceptions import BadRequest, Conflict, NotFound

from db.models import AuditLog, ResearchItem
from rest.record import records_service as rs


@pytest.fixture
def ctx(project, make_user, as_user, make_model):
    user = as_user(make_user("rec"))
    make_model("sample", fields=[
        {"key": "sid", "type": "text", "required": True},
        {"key": "when", "type": "date"},
        {"key": "n", "type": "number"},
        {"key": "kind", "type": "select", "choices": ["a", "b"]},
        {"key": "must", "type": "text", "required": True},
    ], id_format=["sid"])
    return user


def mk(item_id, model="sample", project="p_1", **kw):
    return ResearchItem(item_id=item_id, model_name=model, project_id=project, **kw).save()


def create(**data):
    data.setdefault("sid", "s1")
    data.setdefault("must", "m")
    return rs.create_item("p_1", "sample", data)


class TestCreateItem:
    def test_happy_path(self, ctx):
        assert create(n="5") == "sample s1 of p_1 correctly saved!"
        it = ResearchItem.objects.get(item_id="s1")
        assert (it.project_id, it.model_name, it.created_by, it.n) == ("p_1", "sample", "rec", "5")
        log = AuditLog.objects.get()
        assert log.action.value == "create" and log.document_type.value == "record" and log.document_id == "s1"
        assert log.new_object["n"] == "5"

    def test_accepts_form_data(self, ctx):
        rs.create_item("p_1", "sample", ImmutableMultiDict({"sid": "f1", "must": "x"}))
        assert ResearchItem.objects.get(item_id="f1")

    def test_unknown_model(self, ctx):
        with pytest.raises(NotFound, match="Model ghost not found"):
            rs.create_item("p_1", "ghost", {})

    def test_duplicate_is_conflict(self, ctx):
        create()
        with pytest.raises(Conflict, match="s1 already exists"):
            create()

    def test_same_id_in_other_model_ok(self, ctx, make_model):
        make_model("other", fields=[{"key": "sid"}], id_format=["sid"])
        create()
        rs.create_item("p_1", "other", {"sid": "s1"})
        assert ResearchItem.objects(item_id="s1").count() == 2

    def test_required_fields(self, ctx):
        with pytest.raises(BadRequest, match="must is/are mandatory"):
            rs.create_item("p_1", "sample", {"sid": "s1"})
        with pytest.raises(BadRequest, match="sid"):
            rs.create_item("p_1", "sample", {"sid": "", "must": "x"})
        assert ResearchItem.objects.count() == 0

    @pytest.mark.parametrize("extra,fragment", [({"when": "2024-02-31"}, "valid date"), ({"n": "x"}, "valid number"),
                                                ({"kind": "zzz"}, "is not in a,b")])
    def test_value_validation(self, ctx, extra, fragment):
        with pytest.raises(BadRequest, match=fragment):
            create(**extra)

    def test_dynamic_extra_fields_are_stored(self, ctx):
        create(whatever="yes")
        assert ResearchItem.objects.get(item_id="s1").whatever == "yes"

    def test_child_model_requires_existing_parent_and_can_inherit_id(self, ctx, make_model):
        make_model("child", fields=[{"key": "cid", "required": True}], id_format=["cid"],
                   reference_model="sample", inherit_reference_id=True)
        create()
        rs.create_item("p_1", "child", {"cid": "1", "reference_id": "s1"})
        assert ResearchItem.objects.get(model_name="child").item_id == "s1_1"
        assert ResearchItem.objects.get(model_name="child").reference_id == "s1"

    def test_child_without_reference_id_is_bad_request(self, ctx, make_model):
        make_model("child", fields=[{"key": "cid"}], id_format=["cid"], reference_model="sample")
        with pytest.raises(BadRequest):
            rs.create_item("p_1", "child", {"cid": "1"})

    def test_child_with_unknown_parent_is_not_found(self, ctx, make_model):
        make_model("child", fields=[{"key": "cid"}], id_format=["cid"], reference_model="sample")
        with pytest.raises(NotFound):
            rs.create_item("p_1", "child", {"cid": "1", "reference_id": "ghost"})

    def test_body_cannot_override_server_fields(self, ctx):
        create(project_id="other", created_by="victim")
        it = ResearchItem.objects.get(item_id="s1")
        assert (it.project_id, it.created_by) == ("p_1", "rec")


class TestUpdateItem:
    @pytest.fixture(autouse=True)
    def seed(self, ctx):
        create(n="1", kind="a")

    def test_update_fields_and_audit(self, ctx):
        rs.update_item("p_1", "sample", "s1", {"n": "2", "extra": "z"})
        it = ResearchItem.objects.get(item_id="s1")
        assert it.n == "2" and it.extra == "z" and it.kind == "a"
        log = AuditLog.objects.get(action="update")
        assert log.previous_object["n"] == "1" and log.new_object["n"] == "2" and log.changes == {"n": "2", "extra": "z"}

    def test_unknown_project_model_item(self, ctx):
        with pytest.raises(NotFound):
            rs.update_item("nope", "sample", "s1", {})
        with pytest.raises(NotFound):
            rs.update_item("p_1", "ghost", "s1", {})
        with pytest.raises(NotFound, match="ghost"):
            rs.update_item("p_1", "sample", "ghost", {})

    def test_id_fields_are_immutable(self, ctx):
        with pytest.raises(BadRequest, match="cannot be changed"):
            rs.update_item("p_1", "sample", "s1", {"sid": "other"})

    def test_values_are_validated(self, ctx):
        with pytest.raises(BadRequest, match="valid number"):
            rs.update_item("p_1", "sample", "s1", {"n": "abc"})
        assert ResearchItem.objects.get(item_id="s1").n == "1"

    def test_message_names_the_model(self, ctx):
        assert rs.update_item("p_1", "sample", "s1", {"n": "3"}).startswith("sample:")

    def test_required_field_cannot_be_blanked(self, ctx):
        with pytest.raises(BadRequest):
            rs.update_item("p_1", "sample", "s1", {"must": ""})

    def test_cannot_move_record_to_other_project(self, ctx):
        try:
            rs.update_item("p_1", "sample", "s1", {"project_id": "other"})
        except BadRequest:
            pass
        assert ResearchItem.objects.get(item_id="s1").project_id == "p_1"


class TestDelete:
    def test_delete_item_audits_and_removes(self, ctx):
        create()
        assert rs.delete_item("p_1", "sample", "s1") == "sample: s1 successfully deleted"
        assert ResearchItem.objects.count() == 0
        log = AuditLog.objects.get(action="delete")
        assert log.previous_object["item_id"] == "s1"

    def test_delete_missing(self, ctx):
        with pytest.raises(NotFound):
            rs.delete_item("p_1", "sample", "ghost")

    def test_delete_cascades_to_direct_children_only_in_project(self, ctx, make_model):
        make_model("child", reference_model="sample")
        mk("s1")
        mk("c1", model="child", reference_id="s1")
        mk("c1", model="child", project="p_2", reference_id="s1")
        rs.delete_item("p_1", "sample", "s1")
        assert [(i.item_id, i.project_id) for i in ResearchItem.objects] == [("c1", "p_2")]

    def test_delete_cascades_to_grandchildren(self, ctx, make_model):
        make_model("child", reference_model="sample")
        make_model("grand", reference_model="child")
        mk("s1")
        mk("c1", model="child", reference_id="s1")
        mk("g1", model="grand", reference_id="c1")
        rs.delete_item("p_1", "sample", "s1")
        assert ResearchItem.objects.count() == 0
        # every cascaded record is audited too (s1 + c1 + g1)
        assert AuditLog.objects(action="delete").count() == 3

    def test_cascade_is_limited_to_child_models(self, ctx, make_model):
        make_model("child", reference_model="sample")
        mk("s1")
        mk("x1", model="unrelated", reference_id="s1")
        rs.delete_item("p_1", "sample", "s1")
        assert ResearchItem.objects(model_name="unrelated").count() == 1

    def test_delete_items_scopes_to_model_and_audits_each(self, ctx):
        for i in range(3):
            mk(f"s{i}")
        mk("o1", model="other")
        mk("s0", project="p_2")
        assert rs.delete_items("p_1", "sample") == "A total of 3 records deleted!"
        assert sorted((i.project_id, i.item_id) for i in ResearchItem.objects) == [("p_1", "o1"), ("p_2", "s0")]
        assert AuditLog.objects(action="delete").count() == 3

    def test_delete_items_empty(self, ctx):
        assert rs.delete_items("p_1", "sample") == "A total of 0 records deleted!"


class TestGetItem:
    def test_found_and_not_found(self, ctx):
        mk("s1")
        assert rs.get_item("p_1", "sample", "s1").item_id == "s1"
        with pytest.raises(NotFound):
            rs.get_item("p_1", "sample", "ghost")
        with pytest.raises(NotFound):
            rs.get_item("p_2", "sample", "s1")


class TestGetItems:
    @pytest.fixture(autouse=True)
    def seed(self, ctx):
        for i, (n, kind) in enumerate([(1, "a"), (5, "b"), (10, "a"), (20, None)]):
            kw = {"n": n}
            if kind:
                kw["kind"] = kind
            mk(f"item{i}", **kw)
        mk("zzz", project="p_2")

    def ids(self, resp):
        return [d["item_id"] for d in json.loads(resp[0])["data"]]

    def q(self, **kw):
        return rs.get_items({"project_id": "p_1", "model_name": "sample", **kw})

    def test_scope_total_and_default_page_size(self):
        resp = self.q()
        assert json.loads(resp[0])["total"] == 4 and resp[1] == "application/json"

    def test_pagination_and_sort(self):
        assert self.ids(self.q(limit="2", offset="1", sort_column="item_id", sort_order="asc")) == ["item1", "item2"]
        assert self.ids(self.q(sort_column="n", sort_order="desc"))[0] == "item3"

    def test_filter_on_item_id(self):
        assert sorted(self.ids(self.q(filter="EM1"))) == ["item1"]

    def test_equality_and_list_filters(self):
        assert sorted(self.ids(self.q(kind="a"))) == ["item0", "item2"]
        assert sorted(self.ids(self.q(kind__in="a,b"))) == ["item0", "item1", "item2"]
        assert sorted(self.ids(self.q(kind__nin="a"))) == ["item1", "item3"]

    def test_no_entry_filter_matches_missing_values(self):
        assert self.ids(self.q(kind="No Entry")) == ["item3"]
        assert sorted(self.ids(self.q(kind__in="b,No Entry"))) == ["item1", "item3"]

    def test_range_filters_are_numeric(self):
        # stored values are numbers here; query strings are coerced to numbers
        ResearchItem.objects(item_id="item1").update(set__n=5)
        assert sorted(self.ids(self.q(n__gte="5", n__lt="20"))) == ["item1", "item2"]

    def test_range_filter_combined_with_text_filter(self):
        assert self.ids(self.q(n__gte="5", filter="item1")) == ["item1"]

    def test_tsv_export_selected_fields(self):
        body, mime = self.q(format="tsv", fields="item_id,kind", sort_column="item_id", sort_order="asc")
        lines = body.decode().splitlines()
        assert mime == "text/tab-separated-values"
        assert lines[0] == "item_id\tkind" and lines[1] == "item0\ta" and lines[4] == "item3\t"

    def test_tsv_export_default_fields(self):
        body, _ = self.q(format="tsv")
        assert body.decode().splitlines()[0] == "project_id\tmodel_name\titem_id\treference_id"

    def test_tsv_export_follows_references(self):
        mk("parent", model="par", name="PN")
        mk("kid", model="kid", reference_id="parent")
        body, _ = rs.get_items({"project_id": "p_1", "model_name": "kid", "format": "tsv", "fields": "item_id,par.name"})
        assert body.decode().splitlines() == ["item_id\tpar.name", "kid\tPN"]

    def test_jsonl_format(self):
        gen, mime = self.q(format="jsonl")
        assert mime == "application/jsonlines" and len(list(gen)) == 4

    def test_bad_pagination_is_bad_request(self):
        with pytest.raises(BadRequest):
            self.q(limit="abc")

    def test_immutable_args_cannot_be_used(self):
        # GET /records passes request.args (immutable): get_items pops from it
        with pytest.raises(BadRequest):
            rs.get_items(ImmutableMultiDict({"project_id": "p_1"}))  # characterisation of ItemsApi.get

    def test_limit_is_capped(self, monkeypatch):
        from helpers import data as data_helper
        monkeypatch.setattr(data_helper, "MAX_LIMIT", 5)
        ResearchItem.objects.insert([ResearchItem(item_id=f"bulk{i}", model_name="sample", project_id="p_1")
                                     for i in range(8)])
        assert len(json.loads(self.q(limit="10000000")[0])["data"]) <= 5

