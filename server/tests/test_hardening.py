"""Behaviour added while fixing the audit findings (reserved keys, operator keys, bulk audit, field names)."""
import pytest
from werkzeug.exceptions import BadRequest

from db.enums import Roles
from db.models import AuditLog, ResearchItem
from rest.audit import audit_service
from rest.record import records_service as rs
from rest.stats import stats_service


@pytest.fixture
def ctx(project, make_user, as_user, make_model):
    user = as_user(make_user("rec"))
    make_model("sample", fields=[{"key": "sid", "type": "text", "required": True}], id_format=["sid"])
    return user


class TestRecordPayloads:
    @pytest.mark.parametrize("key", ["set__sid", "$where", "a.b", "unset__x"])
    def test_operator_looking_keys_are_rejected(self, ctx, key):
        with pytest.raises(BadRequest, match="Invalid field name"):
            rs.create_item("p_1", "sample", {"sid": "s1", key: 1})
        assert ResearchItem.objects.count() == 0

    def test_operator_keys_are_rejected_on_update_too(self, ctx):
        rs.create_item("p_1", "sample", {"sid": "s1"})
        with pytest.raises(BadRequest):
            rs.update_item("p_1", "sample", "s1", {"set__sid": "x"})

    def test_payload_must_be_an_object(self, ctx):
        with pytest.raises(BadRequest):
            rs.create_item("p_1", "sample", ["sid"])

    def test_root_model_ignores_reference_id_from_the_body(self, ctx):
        rs.create_item("p_1", "sample", {"sid": "s1", "reference_id": "whatever"})
        assert ResearchItem.objects.get(item_id="s1").reference_id is None

    def test_update_cannot_change_the_parent(self, ctx, make_model):
        make_model("child", reference_model="sample", fields=[{"key": "c"}], id_format=["c"])
        rs.create_item("p_1", "sample", {"sid": "s1"})
        rs.create_item("p_1", "child", {"c": "c1", "reference_id": "s1"})
        with pytest.raises(BadRequest):  # nothing updatable is left once reference_id is dropped
            rs.update_item("p_1", "child", "c1", {"reference_id": "other"})
        assert ResearchItem.objects.get(item_id="c1").reference_id == "s1"


class TestBulkAudit:
    def test_create_audit_logs_writes_one_row_per_entry_in_chunks(self):
        entries = [dict(user="u", action="create", document_type="record", document_id=str(i), project_id="p")
                   for i in range(5)]
        audit_service.create_audit_logs(entries, chunk_size=2)
        assert AuditLog.objects.count() == 5
        assert sorted(a.document_id for a in AuditLog.objects) == ["0", "1", "2", "3", "4"]
        assert all(a.timestamp for a in AuditLog.objects)

    def test_empty_iterable_is_a_noop(self):
        audit_service.create_audit_logs([])
        assert AuditLog.objects.count() == 0


class TestStatsFieldName:
    def test_dollar_prefixed_field_is_rejected(self, ctx):
        with pytest.raises(BadRequest):
            stats_service.get_records_stats("$$ROOT", {})


class TestZipDownload:
    def test_zip_contains_the_files_and_leaves_no_temp_file(self, client, login, make_user, project, make_model):
        import io, os, tempfile, zipfile
        from werkzeug.datastructures import FileStorage
        from rest.links import link_service
        make_model("sample")
        user = make_user("pm", Roles.PROJECTS_MANAGER, projects=["p_1"])
        for n, content in (("one", b"1"), ("two", b"22")):
            link_service.upload_link("p_1", "sample", FileStorage(stream=io.BytesIO(content), filename=f"{n}.txt"),
                                     n, "protocols", "pm")
        login(user)
        before = set(os.listdir(tempfile.gettempdir()))
        r = client.get("/api/projects/p_1/models/sample/files/protocols/download")
        assert r.status_code == 200 and r.mimetype == "application/zip"
        z = zipfile.ZipFile(io.BytesIO(r.data))
        assert sorted(z.namelist()) == ["one.txt", "two.txt"] and z.read("two.txt") == b"22"
        assert not [f for f in set(os.listdir(tempfile.gettempdir())) - before if f.endswith(".zip")]

    def test_bad_type_is_a_400(self, client, login, make_user, project):
        login(make_user("pm", Roles.PROJECTS_MANAGER, projects=["p_1"]))
        assert client.get("/api/projects/p_1/models/sample/files/bogus/download").status_code == 400
