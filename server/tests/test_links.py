"""rest/links/link_service.py: protocol / image / analysis file links."""
import io
import json
import os
from urllib.parse import quote

import pytest
from werkzeug.datastructures import FileStorage
from werkzeug.exceptions import BadRequest, Conflict, InternalServerError, NotFound

from db.models import AuditLog, File, FileLink
from rest.links import link_service as ls


def upload(content=b"data", filename="a.txt"):
    return FileStorage(stream=io.BytesIO(content), filename=filename, content_type="text/plain")


@pytest.fixture
def user(make_user, as_user):
    return as_user(make_user("linker"))


def on_disk(files_dir):
    return sorted(name for _, _, names in os.walk(files_dir) for name in names)


def add(name="prot", type="protocols", content=b"data", filename="a.txt", model="sample", project_id="p_1", **kw):
    return ls.upload_link(project_id, model, upload(content, filename), name, type, "linker", **kw)


class TestUploadLink:
    def test_creates_file_link_audit(self, user, make_model, files_dir):
        make_model("sample")
        ls.upload_links("p_1", "sample", [upload()], {"metadata[0][name]": ["prot"], "metadata[0][type]": ["protocols"],
                                                      "metadata[0][description]": ["d"]})
        link = FileLink.objects.get(name="prot")
        assert (link.project_id, link.model_name, link.created_by, link.extension, link.description) == \
               ("p_1", "sample", "linker", "txt", "d")
        assert link.type.value == "protocols"
        f = File.objects.get(hash=link.hash)
        assert f.path == os.path.join(files_dir, link.hash[:2], f"{link.hash}.txt") and os.path.isfile(f.path)
        assert open(f.path, "rb").read() == b"data"
        log = AuditLog.objects.get(document_type="file_link")
        assert log.action.value == "create" and log.user == "linker" and log.document_id == link.hash

    def test_duplicate_name_type_in_same_model_conflicts(self, user):
        add()
        with pytest.raises(Conflict, match="already exists"):
            add(content=b"other")
        assert FileLink.objects.count() == 1 and File.objects.count() == 1

    def test_the_same_name_at_the_same_moment_is_a_conflict(self, user, monkeypatch, files_dir):
        save = ls.save_link

        def somebody_is_faster(*args):
            monkeypatch.setattr(ls, "save_link", save)
            add(content=b"theirs")
            return save(*args)
        monkeypatch.setattr(ls, "save_link", somebody_is_faster)
        with pytest.raises(Conflict, match="already exists"):
            add(content=b"mine")
        assert on_disk(files_dir) == [f"{FileLink.objects.get().hash}.txt"] and File.objects.count() == 1

    def test_a_file_that_cannot_be_registered_does_not_stay_on_disk(self, user, monkeypatch, files_dir):
        def fails(self):
            raise RuntimeError("disk full")
        monkeypatch.setattr(File, "save", fails)
        with pytest.raises(RuntimeError):
            add()
        assert on_disk(files_dir) == []

    def test_same_name_allowed_for_other_type_model_or_project(self, user):
        add()
        add(type="images")
        add(model="experiment")
        add(project_id="p_2")
        assert FileLink.objects.count() == 4

    def test_identical_content_is_stored_once(self, user):
        add("one")
        add("two")
        assert File.objects.count() == 1 and FileLink.objects.count() == 2
        h = FileLink.objects.first().hash
        assert len(os.listdir(os.path.join(os.path.dirname(File.objects.first().path)))) == 1

    def test_extension_is_lowercased_and_filename_sanitised(self, user):
        add(filename="../../evil/Report.PDF")
        link = FileLink.objects.first()
        assert link.extension == "pdf"
        assert ".." not in File.objects.first().original_filename and "/" not in File.objects.first().original_filename

    def test_file_without_extension(self, user):
        add(filename="README")
        assert FileLink.objects.first().extension == ""

    def test_empty_file(self, user):
        add(content=b"")
        assert open(File.objects.first().path, "rb").read() == b""

    def test_invalid_type_leaves_nothing_behind(self, user):
        with pytest.raises(Exception):
            add(type="bogus")
        assert File.objects.count() == 0


class TestUploadLinks:
    @pytest.fixture(autouse=True)
    def model(self, make_model):
        make_model("sample")

    def md(self, **kw):
        base = {"metadata[0][name]": ["n0"], "metadata[0][type]": ["images"], "metadata[0][description]": ["d"],
                "metadata[1][name]": ["n1"], "metadata[1][type]": ["protocols"]}
        base.update(kw)
        return base

    def test_multiple_files(self, user):
        out = ls.upload_links("p_1", "sample", [upload(b"1", "a.png"), upload(b"2", "b.pdf")], self.md())
        assert out == {"message": "Files uploaded"}
        assert sorted(FileLink.objects.scalar("name")) == ["n0", "n1"]

    def test_missing_name_or_type_is_bad_request_naming_file(self, user):
        md = self.md()
        del md["metadata[0][name]"]
        with pytest.raises(BadRequest, match="a.png"):
            ls.upload_links("p_1", "sample", [upload(b"1", "a.png")], md)
        assert FileLink.objects.count() == 0

    def test_a_name_that_is_taken_is_a_conflict_naming_the_file(self, user):
        add("n0", "images")
        with pytest.raises(Conflict) as error:
            ls.upload_links("p_1", "sample", [upload(b"1", "a.png")], self.md())
        assert error.value.description == "Error processing file a.png: A images with name n0 already exists in sample of p_1"

    def test_files_sent_together_are_all_saved_or_none(self, user, files_dir):
        add("older", content=b"1")   # has the same content as the first file: it must keep it
        kept = on_disk(files_dir)
        md = self.md(**{"metadata[2][name]": ["n2"]})   # the third one has no type
        with pytest.raises(BadRequest, match="c.txt"):
            ls.upload_links("p_1", "sample", [upload(b"1"), upload(b"2", "b.pdf"), upload(b"3", "c.txt")], md)
        assert FileLink.objects.get().name == "older" and File.objects.count() == 1 and on_disk(files_dir) == kept
        assert AuditLog.objects.count() == 0

    def test_nothing_stays_when_the_history_cannot_be_written(self, user, monkeypatch, caplog, files_dir):
        def fails(entries):
            raise RuntimeError("disk full")
        monkeypatch.setattr(ls, "create_audit_logs", fails)
        with pytest.raises(InternalServerError, match="b.pdf could not be saved"):
            ls.upload_links("p_1", "sample", [upload(b"1", "a.png"), upload(b"2", "b.pdf")], self.md())
        assert FileLink.objects.count() == File.objects.count() == 0 and on_disk(files_dir) == []
        assert "RuntimeError: disk full" in caplog.text

    def test_unknown_model_is_not_found(self, user, files_dir):
        with pytest.raises(NotFound, match="ghost"):
            ls.upload_links("p_1", "ghost", [upload()], self.md())
        assert on_disk(files_dir) == []

    def test_an_upload_without_a_file_is_refused(self, user):
        with pytest.raises(BadRequest, match="No file"):
            ls.upload_links("p_1", "sample", [], {})


class TestDelete:
    def test_delete_removes_link_file_and_dir(self, user, files_dir):
        add()
        h = FileLink.objects.first().hash
        path = File.objects.first().path
        assert ls.delete_link("p_1", "sample", "prot", "protocols") == "Protocol prot successfully deleted"
        assert FileLink.objects.count() == 0 and File.objects.count() == 0
        assert not os.path.exists(path) and not os.path.exists(os.path.dirname(path))

    def test_the_files_folder_itself_stays_when_the_last_file_goes(self, user, files_dir):
        add()
        ls.delete_link("p_1", "sample", "prot", "protocols")
        assert os.listdir(files_dir) == []   # empty, but still there: migrate_db.py writes its backup into it

    def test_shared_file_survives_until_last_link_is_gone(self, user):
        add("one")
        add("two")
        path = File.objects.first().path
        ls.delete_link("p_1", "sample", "one", "protocols")
        assert os.path.exists(path) and File.objects.count() == 1
        ls.delete_link("p_1", "sample", "two", "protocols")
        assert not os.path.exists(path) and File.objects.count() == 0

    def test_delete_unknown_link(self, user):
        with pytest.raises(NotFound, match="not found"):
            ls.delete_link("p_1", "sample", "ghost", "protocols")

    def test_delete_is_scoped_to_project_and_model(self, user):
        add(project_id="p_2")
        with pytest.raises(NotFound):
            ls.delete_link("p_1", "sample", "prot", "protocols")
        assert FileLink.objects.count() == 1

    def test_type_is_honoured(self, user):
        add("same", "images", b"img")
        add("same", "protocols", b"prot")
        ls.delete_link("p_1", "sample", "same", "protocols")
        assert [l.type.value for l in FileLink.objects] == ["images"]

    def test_delete_unbound_file_when_file_row_missing(self, user):
        ls.delete_unbound_file("deadbeef")

    def test_delete_unbound_file_keeps_linked_files(self, user):
        add()
        h = FileLink.objects.first().hash
        ls.delete_unbound_file(h)
        assert File.objects.count() == 1 and os.path.exists(File.objects.first().path)

    def test_a_file_that_cannot_be_deleted_is_logged(self, user, monkeypatch, caplog):
        add()

        def fails(path):
            raise PermissionError("not yours")
        monkeypatch.setattr(os, "remove", fails)
        ls.delete_link("p_1", "sample", "prot", "protocols")
        assert "PermissionError: not yours" in caplog.text and File.objects.count() == 1

    @pytest.mark.parametrize("name", ["a/b", "/a", "a//b", "50% c"])
    def test_a_name_that_needs_quoting(self, user, client, login, name):
        login(user)
        add("a")
        add(name)
        assert client.delete("/api/projects/p_1/models/sample/links/protocols/" + quote(name, safe="")).status_code == 201
        assert list(FileLink.objects.scalar("name")) == ["a"]

    def test_delete_is_audited(self, user):
        add()
        before = AuditLog.objects.count()
        ls.delete_link("p_1", "sample", "prot", "protocols")
        assert AuditLog.objects.count() == before + 1


class TestQueries:
    @pytest.fixture(autouse=True)
    def seed(self, user):
        add("alpha", "protocols", b"1", description="first one")
        add("beta", "images", b"2", filename="b.png")
        add("gamma", "protocols", b"3", model="experiment", project_id="p_2")

    def names(self, resp):
        return [d["name"] for d in json.loads(resp[0])["data"]]

    def test_project_model_scope(self):
        resp = ls.get_project_model_links("p_1", "sample", {})
        assert sorted(self.names(resp)) == ["alpha", "beta"] and json.loads(resp[0])["total"] == 2

    def test_filter_by_type_and_text_and_sort(self):
        assert self.names(ls.get_links({"type": "images"})) == ["beta"]
        assert self.names(ls.get_links({"filter": "FIRST"})) == ["alpha"]  # description, case-insensitive
        assert self.names(ls.get_links({"sort_column": "name", "sort_order": "desc"})) == ["gamma", "beta", "alpha"]

    def test_pagination(self):
        resp = ls.get_links({"limit": "1", "offset": "1", "sort_column": "name", "sort_order": "asc"})
        assert self.names(resp) == ["beta"] and json.loads(resp[0])["total"] == 3

    def test_tsv_format(self):
        body, mime = ls.get_links({"format": "tsv"})
        assert mime == "text/tab-separated-values"
        assert body.decode().splitlines()[0] == "name\tdescription\tproject_id\tmodel_name\tpath"

    def test_url_scope_cannot_be_overridden_by_query_string(self):
        resp = ls.get_project_model_links("p_1", "sample", {"project_id": "p_2", "model_name": "experiment"})
        assert "gamma" not in self.names(resp)
