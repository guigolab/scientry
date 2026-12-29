# Developer Guide

This guide shows how to read and change SCIENTRY data from a script. The [API Reference](/developer-guide/api-reference) lists every address, the [Schema Reference](/developer-guide/schema) describes the data.

## Logging in

`requests.Session` keeps the cookies of the login. The value of one of them, `csrf_access_token`, also has to be in the header `X-CSRF-TOKEN` of every request that changes something.

```python
import json
import requests

API = "http://localhost:5010/api"  # in production: https://<your host>/lims/api

session = requests.Session()


def call(method, path, **options):
    """Send one request. Stop with the server's message if it is refused."""
    response = session.request(method, API + path, **options)
    if not response.ok:
        raise SystemExit(f"{method} {path}: {response.status_code} {response.text}")
    return response.json()


call("POST", "/auth/login", json={"name": "my-user", "password": "my-password"})
session.headers["X-CSRF-TOKEN"] = session.cookies["csrf_access_token"]
```

## Complete Example

This continues the script above. It needs a project manager or an admin.

```python
# 1. A project with one model. The project id is the name and the version
call("POST", "/projects", json={
    "name": "genetic_study",
    "version": "1.0",
    "models": [{
        "name": "sample",
        "id_format": ["sample_id"],
        "fields": [
            {"key": "sample_id", "type": "text", "required": True},
            {"key": "collection_date", "type": "date", "required": True},
            {"key": "location", "type": "select", "choices": ["Lab A", "Lab B"], "required": False},
            {"key": "volume", "type": "number", "required": False},
        ],
    }],
})
records = "/projects/genetic_study_1.0/models/sample/records"

# 2. One record
call("POST", records, json={"sample_id": "S001", "collection_date": "2024-01-15", "location": "Lab A", "volume": 2.5})

# 3. Many records from a TSV file with the columns "Sample", "Date" and "Place"
columns = {"sample_id": "Sample", "collection_date": "Date", "location": "Place"}
with open("samples.tsv", "rb") as file:
    print(call("POST", f"{records}/upload", files={"file": file},
               data={"map": json.dumps(columns), "behaviour": "UPDATE"}))

# 4. Change one value. The other ones stay as they are
call("PUT", f"{records}/S001", json={"volume": 3})

# 5. Read all samples of Lab A since 2024, 100 at a time
offset = 0
while True:
    page = call("GET", records, params={
        "location": "Lab A", "collection_date__gte": "2024-01-01",
        "sort_column": "item_id", "sort_order": "asc", "limit": 100, "offset": offset,
    })
    for record in page["data"]:
        print(record["item_id"], record["collection_date"], record.get("volume"))
    offset += len(page["data"])
    if offset >= page["total"]:
        break
```
