"""tools/check_models.py: read-only dry run of the model validation on stored models."""
from db.models import AuditLog, ResearchModel
from tools import check_models


def test_reports_only_invalid_models_and_exits_1(make_model, capsys):
    make_model("good", project_id="p_1")
    make_model("bad", project_id="p_2", fields=[{"key": "save", "required": True}, {"key": "x", "regex": "("}],
               id_format=["save"])
    assert check_models.check_models() == [("p_2", "bad", [
        "save cannot be used as it is a reserved key", "x: invalid regex '(': missing ), unterminated subpattern at position 0"])]
    assert check_models.main(connect=False) == 1
    out = capsys.readouterr().out
    assert "p_2 / bad" in out and "reserved key" in out and "p_1 / good" not in out
    assert "1 model(s) with errors out of 2" in out


def test_a_model_name_the_new_rule_refuses_is_reported(make_model):
    make_model("Sample 1.5", project_id="p_1")
    assert check_models.check_models() == [("p_1", "Sample 1.5", [
        "Model name cannot contain / \\ ? # % . , $ or control characters"])]


def test_clean_database_exits_0_and_nothing_is_written(make_model, capsys):
    make_model("good")
    before = [m.to_mongo().to_dict() for m in ResearchModel.objects]
    assert check_models.main(connect=False) == 0
    assert "0 model(s) with errors out of 1" in capsys.readouterr().out
    assert [m.to_mongo().to_dict() for m in ResearchModel.objects] == before and AuditLog.objects.count() == 0
