"""helpers/files.py: content hashing."""
import hashlib
import io
import json
import os

import pytest

from helpers import files as fh


class TestComputeFileHash:
    def test_sha256_and_rewind(self):
        buf = io.BytesIO(b"hello")
        assert fh.compute_file_hash(buf) == hashlib.sha256(b"hello").hexdigest()
        assert buf.read() == b"hello"  # stream is rewound for the subsequent save

    def test_empty_file(self):
        assert fh.compute_file_hash(io.BytesIO(b"")) == hashlib.sha256(b"").hexdigest()

    def test_larger_than_chunk(self):
        data = os.urandom(4096 * 3 + 17)
        assert fh.compute_file_hash(io.BytesIO(data)) == hashlib.sha256(data).hexdigest()

    def test_same_content_same_hash(self):
        assert fh.compute_file_hash(io.BytesIO(b"a")) == fh.compute_file_hash(io.BytesIO(b"a"))

