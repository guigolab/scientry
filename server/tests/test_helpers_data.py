"""helpers/data.py (query building, pagination, TSV export) and helpers/tsv.py (TSV import reader)."""
import csv
import io
import json
from datetime import datetime

import pytest
from bson import ObjectId
from mongoengine.queryset.visitor import Q
from werkzeug.exceptions import BadRequest

from db.models import ResearchItem, ResearchModel
from helpers import data as d
from helpers import tsv as tsvh


def item(item_id, model="sample", project="p_1", **kw):
    return ResearchItem(item_id=item_id, model_name=model, project_id=project, **kw).save()


def rows(text):
    return list(csv.reader(io.StringIO(text), delimiter="\t"))


class TestSmallHelpers:
    def test_project_model_query(self):
        assert d.project_model_query("p", "m") == {"project_id": "p", "model_name": "m"}

    def test_get_pagination_defaults_and_pops(self):
        args = {"limit": "5", "offset": "10", "x": "1"}
        assert d.get_pagination(args) == (5, 10)
        assert args == {"x": "1"}
        assert d.get_pagination({}) == (10, 0)

    def test_get_pagination_garbage(self):
        with pytest.raises(BadRequest, match="whole numbers"):
            d.get_pagination({"limit": "abc"})

    def test_get_sort(self):
        args = {"sort_column": "a", "sort_order": "desc", "z": 1}
        assert d.get_sort(args) == ("a", "desc") and args == {"z": 1}
        assert d.get_sort({}) == (None, None)

    def test_validate_number(self):
        assert d.validate_number("3") and d.validate_number("3.5") and not d.validate_number("x")

    def test_dump_json_iso_dates_sorted_keys(self):
        out = json.loads(d.dump_json({"b": 1, "a": datetime(2024, 1, 2, 3, 4, 5)}))
        assert out["a"] == {"$date": "2024-01-02T03:04:05Z"} and out["b"] == 1
        assert d.dump_json({"b": 1, "a": 2}).index('"a"') < d.dump_json({"b": 1, "a": 2}).index('"b"')


class TestCreateQuery:
    def test_plain_and_empty_values(self):
        q, qq = d.create_query({"a": "x", "b": "", "c": None}, None)
        assert q == {"a": "x"} and qq is None

    def test_booleans(self):
        q, _ = d.create_query({"archived": "false", "ok": "true"}, None, boolean_fields=("archived", "ok"))
        assert q == {"archived": False, "ok": True}

    def test_text_true_false_stay_text_unless_the_field_is_boolean(self):
        q, _ = d.create_query({"flag": "true", "other": "false"}, None, boolean_fields=("other",))
        assert q == {"flag": "true", "other": False}

    def test_no_entry_becomes_none(self):
        assert d.create_query({"a": "No Entry"}, None)[0] == {"a": None}

    def test_exists_flag_is_a_real_boolean(self):
        assert d.create_query({"a__exists": "false"}, None)[0] == {"a__exists": False}
        assert d.create_query({"a__exists": "true"}, None)[0] == {"a__exists": True}

    @pytest.mark.parametrize("op", ["__in", "__nin", "__all"])
    def test_list_operators_split_on_comma(self, op):
        q, _ = d.create_query({f"tag{op}": "a, b ,c"}, None)
        assert q == {f"tag{op}": ["a", "b", "c"]}

    def test_list_operator_with_no_entry(self):
        assert d.create_query({"tag__in": "a,No Entry"}, None)[0] == {"tag__in": ["a", None]}
        assert d.create_query({"tag__in": "No Entry"}, None)[0] == {"tag__in": [None]}

    def test_list_operator_with_list_value(self):
        assert d.create_query({"tag__in": ["a", "b"]}, None)[0] == {"tag__in": ["a", "b"]}

    @pytest.mark.parametrize("op", ["__gte", "__lte", "__gt", "__lt", "__size"])
    def test_range_ops_go_to_q_not_dict(self, op):
        q, qq = d.create_query({f"n{op}": "5"}, None)
        assert q == {} and isinstance(qq, Q)
        assert qq.query == {f"n{op}": 5}

    def test_range_conversion_and_combination(self):
        base = Q(x=1)
        _, qq = d.create_query({"n__gte": "2.5"}, base)
        assert {"n__gte": 2.5} in [c.query for c in qq.children] and {"x": 1} in [c.query for c in qq.children]

    def test_range_non_numeric_kept_as_string(self):
        _, qq = d.create_query({"d__gte": "2024-01-01"}, None)
        assert qq.query == {"d__gte": "2024-01-01"}

    def test_range_comma_decimal_is_not_converted(self):
        _, qq = d.create_query({"n__gt": "1,5"}, None)
        assert qq.query == {"n__gt": "1,5"}

    def test_operator_matched_as_suffix_only(self):
        q, _ = d.create_query({"foo__in": "a,b"}, None)
        assert q == {"foo__in": ["a", "b"]}

    @pytest.mark.parametrize("key", ["foo__inner", "foo__where", "$where", "a.b", "foo__regex", "__in", "a__b__in"])
    def test_unknown_operators_and_odd_keys_are_rejected(self, key):
        from werkzeug.exceptions import BadRequest
        with pytest.raises(BadRequest):
            d.create_query({key: "x"}, None)

    @pytest.mark.parametrize("key", ["nope", "nope__in", "2024"])
    def test_unknown_filter_on_fixed_fields_is_named_before_the_query_runs(self, key):
        with pytest.raises(BadRequest, match=f"Invalid filter.*{key.partition('__')[0]}"):
            d.query_documents(ResearchModel, {key: "x"})

    def test_range_in_another_number_notation(self):
        assert d.create_query({"n__gt": "1e3"}, None)[1].query == {"n__gt": 1000.0}


class TestCreateTsv:
    def test_header_and_values_from_list_fields(self):
        out = d.create_tsv([{"a": "1", "b": ["x", 2]}, {"a": "2"}], ["a", "b"])
        assert rows(out) == [["a", "b"], ["1", "x, 2"], ["2", ""]]

    def test_string_fields_are_split_and_stripped(self):
        out = d.create_tsv([{"a": "1", "b": "2"}], " a , b ,, ")
        assert rows(out) == [["a", "b"], ["1", "2"]]

    def test_bad_fields_type_gives_empty_header(self):
        assert d.create_tsv([{"a": 1}], None).strip() == ""

    def test_none_values_become_empty(self):
        assert rows(d.create_tsv([{"a": None}], ["a"])) == [["a"], [""]]

    def test_tab_and_newline_values_are_quoted(self):
        out = d.create_tsv([{"a": "x\ty\nz"}], ["a"])
        assert rows(out) == [["a"], ["x\ty\nz"]]

    def test_no_items(self):
        assert rows(d.create_tsv([], ["a"])) == [["a"]]

    def test_current_model_prefix_is_skipped(self):
        out = d.create_tsv([{"sid": "s1"}], ["sample.sid"], "p_1", "sample")
        assert rows(out) == [["sample.sid"], ["s1"]]

    def test_reference_lookup_one_and_two_levels(self):
        item("lake1", model="lake", region="north")
        item("site1", model="site", reference_id="lake1", name="S")
        item("s1", model="sample", reference_id="site1")
        samples = list(ResearchItem.objects(model_name="sample").as_pymongo())
        out = d.create_tsv(samples, ["item_id", "site.name", "site.lake.region"], "p_1", "sample")
        assert rows(out) == [["item_id", "site.name", "site.lake.region"], ["s1", "S", "north"]]

    def test_reference_missing_gives_empty_cell(self):
        item("s1", model="sample", reference_id="ghost")
        samples = list(ResearchItem.objects.as_pymongo())
        assert rows(d.create_tsv(samples, ["site.name"], "p_1", "sample")) == [["site.name"], [""]]

    def test_no_reference_id_gives_empty_cell(self):
        assert rows(d.create_tsv([{"item_id": "x"}], ["site.name"], "p_1", "sample")) == [["site.name"], [""]]

    def test_reference_is_scoped_to_project(self):
        item("site1", model="site", project="other", name="LEAK")
        item("s1", model="sample", reference_id="site1")
        samples = list(ResearchItem.objects(model_name="sample").as_pymongo())
        assert rows(d.create_tsv(samples, ["site.name"], "p_1", "sample")) == [["site.name"], [""]]


class TestGenerateResponse:
    @pytest.fixture(autouse=True)
    def data(self):
        for i in range(5):
            item(f"i{i}", n=i)

    def test_json_total_ignores_pagination(self):
        body, mime = d.generate_response("json", None, ResearchItem.objects.order_by("item_id"), 2, 1)
        parsed = json.loads(body)
        assert mime == "application/json" and parsed["total"] == 5
        assert [x["item_id"] for x in parsed["data"]] == ["i1", "i2"]

    def test_unknown_format_falls_back_to_json(self):
        _, mime = d.generate_response("xml", None, ResearchItem.objects, 10, 0)
        assert mime == "application/json"

    def test_tsv_ignores_pagination_and_returns_bytes(self):
        body, mime = d.generate_response("tsv", ["item_id"], ResearchItem.objects.order_by("item_id"), 1, 0)
        assert mime == "text/tab-separated-values" and isinstance(body, bytes)
        assert len(rows(body.decode())) == 6

    def test_jsonl_mime_and_record_count(self):
        gen, mime = d.generate_response("jsonl", None, ResearchItem.objects, 1, 0)
        assert mime == "application/jsonlines"
        chunks = list(gen)
        assert len(chunks) == 5 and all(c.endswith("\n") for c in chunks)  # one chunk per record, pagination ignored
        assert json.loads(chunks[0])["item_id"]

    def test_jsonl_is_one_json_per_line(self):
        gen, _ = d.generate_response("jsonl", None, ResearchItem.objects, 1, 0)
        lines = "".join(gen).strip().split("\n")
        assert len(lines) == 5
        assert all(json.loads(line) for line in lines)

    def test_apply_sorting(self):
        asc = [i.item_id for i in d.apply_sorting(ResearchItem.objects, "n", "asc")]
        desc = [i.item_id for i in d.apply_sorting(ResearchItem.objects, "n", "desc")]
        assert asc == ["i0", "i1", "i2", "i3", "i4"] and desc == asc[::-1]


class TestPages:
    """Pages of a list never repeat or miss a row, whatever the order the database finds the rows in."""

    @pytest.mark.parametrize("sort", [(), ("same", "asc"), ("same", "desc")])
    def test_rows_without_an_order_of_their_own_are_ordered_by_id(self, sort):
        for i in (3, 0, 5, 1, 4, 2):
            item(f"i{i}", id=ObjectId(f"{i:024x}"), same="x")
        found = []
        for offset in (0, 2, 4):
            items, _ = d.query_documents(ResearchItem, {}, None, *sort)
            found += json.loads(d.generate_response("json", None, items, 2, offset)[0])["data"]
        assert [row["item_id"] for row in found] == ["i0", "i1", "i2", "i3", "i4", "i5"]


@pytest.mark.parametrize("text", ["=1+1", "+4_fridge", "-5 degrees", "@x", "'=1", "''-a", "'-5", "-5", "-80C", "'quoted'", "it's",
                                  "+", "'+", "+/-", "=\n1+1"])
def test_an_exported_text_comes_back_from_an_import_unchanged(text):
    assert d.from_spreadsheet(d.spreadsheet_safe(text)) == text


@pytest.mark.parametrize("text", ["+", "-", "+/-", "-/-", "="])
def test_signs_without_a_letter_or_a_digit_are_exported_as_they_are(text):   # strands and genotypes
    assert d.spreadsheet_safe(text) == text


@pytest.mark.parametrize("text", ["=A1", "-control", "+(1)", "=\n1+1"])
def test_what_could_be_a_formula_gets_a_quote_in_front(text):
    assert d.spreadsheet_safe(text) == "'" + text


class TestTsvReaders:
    def test_dict_reader_basic_strips_header_keys(self):
        r = tsvh.generate_tsv_dict_reader(io.BytesIO(b" a \t b\n1\t2\n"))
        assert list(r) == [{"a": "1", "b": "2"}]

    def test_dict_reader_crlf(self):
        r = tsvh.generate_tsv_dict_reader(io.BytesIO(b"a\tb\r\n1\t2\r\n"))
        assert list(r) == [{"a": "1", "b": "2"}]

    def test_dict_reader_short_and_long_rows(self):
        r = list(tsvh.generate_tsv_dict_reader(io.BytesIO(b"a\tb\n1\n1\t2\t3\n")))
        assert r[0] == {"a": "1", "b": None}
        assert r[1]["a"] == "1" and r[1][None] == ["3"]  # extra cells land under the None key

    def test_dict_reader_blank_line_is_skipped(self):
        assert list(tsvh.generate_tsv_dict_reader(io.BytesIO(b"a\tb\n\n1\t2\n"))) == [{"a": "1", "b": "2"}]

    def test_dict_reader_empty_file(self):
        assert list(tsvh.generate_tsv_dict_reader(io.BytesIO(b""))) == []

    def test_dict_reader_header_only(self):
        r = tsvh.generate_tsv_dict_reader(io.BytesIO(b"a\tb\n"))
        assert r.fieldnames == ["a", "b"] and list(r) == []

    def test_dict_reader_duplicate_headers_last_wins(self):
        assert list(tsvh.generate_tsv_dict_reader(io.BytesIO(b"a\ta\n1\t2\n"))) == [{"a": "2"}]

    def test_dict_reader_quoted_cells(self):
        r = list(tsvh.generate_tsv_dict_reader(io.BytesIO(b'a\tb\n"x\ty"\t"l1\nl2"\n')))
        assert r == [{"a": "x\ty", "b": "l1\nl2"}]

    def test_dict_reader_strips_bom(self):
        r = tsvh.generate_tsv_dict_reader(io.BytesIO(b"\xef\xbb\xbfa\tb\n1\t2\n"))
        assert r.fieldnames[0] == "a"

    def test_dict_reader_non_utf8_is_a_clear_bad_request(self):
        with pytest.raises(BadRequest, match="UTF-8"):
            tsvh.generate_tsv_dict_reader(io.BytesIO("a\té\n".encode("latin-1")))
