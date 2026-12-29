"""rest/stats/stats_service.py aggregation helpers."""
import json

import pytest
from werkzeug.exceptions import NotFound

from db.enums import LinkType
from db.models import FileLink, ResearchItem, ResearchProject
from rest.stats import stats_service as st


@pytest.fixture(autouse=True)
def seed(project, make_model):
    make_model("sample")
    for i, kw in enumerate([{"kind": "a"}, {"kind": "a"}, {"kind": "b"}, {}, {"tags": ["x", "y"]}, {"tags": ["x"]}]):
        ResearchItem(item_id=f"i{i}", model_name="sample", project_id="p_1", **kw).save()
    ResearchItem(item_id="other", model_name="sample", project_id="p_2", kind="zzz").save()


def parse(s):
    return json.loads(s)


def test_lookup_data_counts():
    FileLink(hash="h", model_name="m", project_id="p", name="n", type=LinkType.IMAGES).save()
    FileLink(hash="h2", model_name="m", project_id="p", name="n2", type=LinkType.ANALYSIS).save()
    out = st.lookup_data()
    assert out == {"projects": 1, "models": 1, "records": 7, "images": 1, "protocols": 0}


def test_get_stats_counts_values_with_no_entry_bucket():
    out = parse(st.get_stats("p_1", "sample", "kind", {}))
    assert out == {"a": 2, "b": 1, "No Entry": 3}


def test_get_stats_unwinds_lists():
    assert parse(st.get_stats("p_1", "sample", "tags", {}))["x"] == 2


def test_a_number_and_the_same_number_as_text_are_counted_together():
    for i, count in enumerate((5, "5", 5)):
        ResearchItem(item_id=f"n{i}", model_name="sample", project_id="p_1", count=count).save()
    assert parse(st.get_stats("p_1", "sample", "count", {}))["5"] == 3


def test_get_stats_is_scoped_to_project():
    assert "zzz" not in parse(st.get_stats("p_1", "sample", "kind", {}))


def test_get_stats_filter_params():
    assert parse(st.get_stats("p_1", "sample", "kind", {"filter": "i1"})) == {"a": 1}
    assert parse(st.get_stats("p_1", "sample", "kind", {"kind": "a"})) == {"a": 2}


def test_get_stats_unknown_project_or_model():
    with pytest.raises(NotFound):
        st.get_stats("ghost", "sample", "kind", {})
    with pytest.raises(NotFound):
        st.get_stats("p_1", "ghost", "kind", {})


def test_output_keys_sorted():
    assert list(parse(st.get_stats("p_1", "sample", "kind", {}))) == ["No Entry", "a", "b"]


def test_get_records_stats_uses_query_args():
    assert parse(st.get_records_stats("kind", {"project_id": "p_2"})) == {"zzz": 1}


def test_get_link_stats():
    FileLink(hash="h", model_name="m", project_id="p", name="n", type=LinkType.IMAGES).save()
    FileLink(hash="h2", model_name="m", project_id="p", name="n2", type=LinkType.IMAGES).save()
    assert parse(st.get_link_stats("type", {"project_id": "p"})) == {"images": 2}


def test_model_must_exist_in_the_given_project(make_model):
    ResearchProject(project_id="p_2", name="q", version="1").save()
    make_model("only_p2", project_id="p_2")
    with pytest.raises(NotFound):
        st.get_stats("p_1", "only_p2", "kind", {})
