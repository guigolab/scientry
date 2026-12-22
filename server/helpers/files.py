import hashlib

def compute_file_hash(file) -> str:
    hasher = hashlib.sha256()
    for chunk in iter(lambda: file.read(1024 * 1024), b""):
        hasher.update(chunk)
    file.seek(0)
    return hasher.hexdigest()
