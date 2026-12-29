"""tools/migrate_db.py: the `passwords` and `indexes` commands, and dates (more on `values` in test_phase1.py)."""
from werkzeug.security import generate_password_hash

from db.models import AuditLog, ResearchItem, User
from rest.user.users_service import HASH_PREFIXES
from tools import migrate_db


def stored(name):
    return User._get_collection().find_one({"name": name})["password"]


def test_passwords_are_hashed_only_with_apply_and_only_once(make_user, client, capsys):
    make_user("old", password="clear-text")
    hashed = generate_password_hash("hashed-before")
    make_user("new", password=hashed)

    assert migrate_db.main(["passwords"], connect=False) == 0
    assert "1 password(s) would be hashed" in capsys.readouterr().out and stored("old") == "clear-text"

    assert migrate_db.main(["passwords", "--apply"], connect=False) == 0
    assert "1 password(s) hashed" in capsys.readouterr().out
    assert stored("old").startswith(HASH_PREFIXES) and stored("new") == hashed
    for name, password in (("old", "clear-text"), ("new", "hashed-before")):
        assert client.post("/api/auth/login", json={"name": name, "password": password}).status_code == 200
    assert migrate_db.migrate_passwords(apply=True) == 0


def test_a_password_changed_at_that_moment_is_kept(make_user, monkeypatch):
    make_user("old", password="clear-text")

    def hash_slowly(password):
        User.objects(name="old").update(password="changed-meanwhile")
        return generate_password_hash(password)
    monkeypatch.setattr(migrate_db, "generate_password_hash", hash_slowly)
    migrate_db.migrate_passwords(apply=True)
    assert stored("old") == "changed-meanwhile"


def test_dates_get_their_zeros(make_model, tmp_path):
    make_model(fields=[{"key": "sid"}, {"key": "day", "type": "date"}])
    for sid, day in (("a", "2024-1-5"), ("b", "2024-01-05"), ("c", "last week")):
        ResearchItem(item_id=sid, model_name="sample", project_id="p_1", day=day).save()
    assert migrate_db.migrate_values(apply=True, backup=str(tmp_path / "b.jsonl")) == 1
    assert [r.day for r in ResearchItem.objects.order_by("item_id")] == ["2024-01-05", "2024-01-05", "last week"]


def test_a_date_of_the_record_id_stays_like_in_the_id(make_model, tmp_path):   # or an export would not find the record
    make_model(fields=[{"key": "sid"}, {"key": "day", "type": "date"}], id_format=["sid", "day"])
    ResearchItem(item_id="a_2024-1-5", model_name="sample", project_id="p_1", sid="a", day="2024-1-5").save()
    assert migrate_db.migrate_values(apply=True, backup=str(tmp_path / "b.jsonl")) == 0
    assert ResearchItem.objects.get().day == "2024-1-5"


def test_the_index_that_the_new_one_replaces_is_dropped():
    AuditLog._get_collection().create_index("timestamp")
    migrate_db.main(["indexes", "--apply"], connect=False)
    names = set(AuditLog._get_collection().index_information())
    assert "timestamp_1__id_1" in names and "timestamp_1" not in names
