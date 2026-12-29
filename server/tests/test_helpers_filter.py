"""helpers/filter.py: validators used on every record write."""
import pytest

from helpers import filter as f
from helpers import links as l


class TestIsValidDate:
    @pytest.mark.parametrize("v", ["2024-02-29", "1999-12-31", "2024-2-3"])
    def test_valid(self, v):
        assert f.is_valid_date(v) is True

    @pytest.mark.parametrize("v", ["2023-02-29", "2024-13-01", "2024-02-30", "31-01-2024",
                                   "2024/01/01", "", "not a date", "2024-01-01T00:00:00"])
    def test_invalid(self, v):
        assert f.is_valid_date(v) is False

    def test_non_string_is_invalid_not_crash(self):
        assert f.is_valid_date(20240101) is False


class TestValidateNumber:
    @pytest.mark.parametrize("v", ["1", "-3.5", "1e3", " 7 ", 4, 2.5])
    def test_valid(self, v):
        assert f.validate_number(v) is True

    @pytest.mark.parametrize("v", ["abc", "", "1,5", "1.2.3", "--1", "1_000"])
    def test_invalid(self, v):
        assert f.validate_number(v) is False

    @pytest.mark.parametrize("v", ["nan", "-inf", "1e999", float("nan"), float("inf"), 10 ** 400])
    def test_only_what_json_and_a_float_can_hold(self, v):
        assert f.validate_number(v) is False

    def test_none(self):
        assert f.validate_number(None) is False


class TestRegex:
    def test_string_uses_search(self):
        assert f.test_regex(r"\d+", "abc123")
        assert not f.test_regex(r"^\d+$", "abc123")

    def test_numeric_value_uses_fullmatch(self):
        # a numeric-looking string must match the WHOLE pattern, not a part of it
        assert f.test_regex(r"\d{3}", "123")
        assert not f.test_regex(r"\d{3}", "1234")
        assert not f.test_regex(r"\d{3}", "12")

    def test_invalid_pattern_raises(self):
        import re
        with pytest.raises(re.error):
            f.test_regex("(", "x")


class TestEvaluateChoices:
    def test_valid_list(self):
        assert f.evaluate_choices(["a", "b"], ["a", " b "]) == []

    def test_invalid_list_item(self):
        errs = f.evaluate_choices(["a", "b"], ["a", "z"])
        assert len(errs) == 1 and "z" in errs[0]

    def test_comma_separated_string(self):
        assert f.evaluate_choices(["a", "b"], "a, b") == []
        assert len(f.evaluate_choices(["a", "b"], "a,z")) == 1

    def test_message_names_only_offending_value(self):
        (msg,) = f.evaluate_choices(["a", "b"], "a,z")
        assert msg.startswith("z ")


class TestEvaluateModelFields:
    FIELDS = [
        {"key": "d", "type": "date"},
        {"key": "n", "type": "number"},
        {"key": "s", "type": "select", "choices": ["x", "y"]},
        {"key": "r", "type": "text", "regex": r"^[A-Z]{2}\d$"},
    ]

    def test_all_valid(self):
        assert f.evaluate_model_fields(self.FIELDS, {"d": "2024-01-02", "n": "3", "s": "x", "r": "AB1"}) == []

    def test_each_rule_reports_its_field(self):
        errs = f.evaluate_model_fields(self.FIELDS, {"d": "2024-02-30", "n": "abc", "s": "q", "r": "zz"})
        joined = " | ".join(errs)
        assert len(errs) == 4
        assert "d is not a valid date" in joined
        assert "n is not a valid number" in joined
        assert "is not in x,y" in joined
        assert "does not match" in joined

    def test_empty_and_missing_values_are_skipped(self):
        # requiredness is checked elsewhere
        assert f.evaluate_model_fields(self.FIELDS, {"d": "", "n": None, "r": ""}) == []
        assert f.evaluate_model_fields(self.FIELDS, {}) == []

    def test_zero_is_checked_like_any_number(self):
        assert len(f.evaluate_model_fields([{"key": "n", "type": "number", "regex": "^9$"}], {"n": 0})) == 1

    @pytest.mark.parametrize("value", [True, {"x": 1}, [1], [None], ["x", {"x": 1}]])
    @pytest.mark.parametrize("field", [*FIELDS, {"key": "m", "type": "select", "choices": ["x"], "multi": True}],
                             ids=lambda field: field["key"])
    def test_wrong_shape_is_an_error_for_every_type(self, field, value):
        assert len(f.evaluate_model_fields([field], {field["key"]: value})) == 1

    def test_only_a_multiple_choice_takes_several_values(self):
        field = {"key": "s", "type": "select", "choices": ["x", "y"]}
        assert f.evaluate_model_fields([field], {"s": "x, y"}) == ["x, y is not in x,y (one value only)"]
        assert f.evaluate_model_fields([{**field, "multi": True}], {"s": "x, y"}) == []

    def test_regex_on_select_is_ignored(self):
        assert f.evaluate_model_fields([{"key": "s", "type": "select", "choices": ["x"], "regex": "^nope$"}],
                                       {"s": "x"}) == []

    def test_fields_without_type_or_regex_never_fail(self):
        assert f.evaluate_model_fields([{"key": "free"}], {"free": "anything"}) == []

    def test_json_number_in_date_field_gives_error_list(self):
        assert len(f.evaluate_model_fields([{"key": "d", "type": "date"}], {"d": 20240101})) == 1


class TestNormalizeValues:
    @pytest.mark.parametrize("typed,stored", [("2024-1-5", "2024-01-05"), ("0999-1-5", "0999-01-05")])
    def test_dates_get_their_zeros(self, typed, stored):   # they are sorted and compared as text
        assert f.normalize_values([{"key": "d", "type": "date"}], {"d": typed}) == {"d": stored}

    def test_a_number_given_for_a_text_becomes_its_text(self):
        fields = [{"key": "t", "type": "text"}, {"key": "s", "type": "select"}, {"key": "m", "type": "select", "multi": True}]
        assert f.normalize_values(fields, {"t": 0, "s": 5, "m": [5, "6 "]}) == {"t": "0", "s": "5", "m": ["5", "6"]}


class TestLinkHelpers:
    def test_create_link_query(self):
        assert l.create_link_query("p", "m", "n", "images") == dict(project_id="p", model_name="m", name="n", type="images")

    def test_process_payload(self):
        md = {"metadata[0][name]": ["n0"], "metadata[0][description]": ["d0"], "metadata[0][type]": ["images"],
              "metadata[1][name]": ["n1"]}
        assert l.process_payload(md, 0) == ("n0", "d0", "images")
        assert l.process_payload(md, 1) == ("n1", "", "")
        assert l.process_payload(md, 2) == (None, "", "")
