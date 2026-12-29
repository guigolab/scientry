# API Reference

Everything the website does goes through this API, so a script can do the same. The [Developer Guide](/developer-guide/) has a complete example in Python, the [Schema Reference](/developer-guide/schema) describes the data.

All paths on this page come after the base URL:

- Development: `http://localhost:5010/api`
- Production: `https://<your host>/lims/api`

## Logging in

`POST /auth/login` with `name` and `password` sets two cookies: the login itself and `csrf_access_token`. Send both back with every request. Requests that change something (`POST`, `PUT`, `PATCH`, `DELETE`) also need the value of `csrf_access_token` in the header `X-CSRF-TOKEN`. A login lasts 24 hours.

## Who may do what

| Role | May |
|---|---|
| Researcher | Read and export in their projects |
| Data manager | Also create, change and delete records and files in their projects |
| Project manager | Also create projects, change the projects and models they belong to, and manage data managers and researchers |
| Admin | Everything, in all projects |

The column "Who" below names the lowest role that may use an address. "Member" is anybody who belongs to the project. An archived project can only be read, by admins too.

## Answers

Answers are JSON. When something goes wrong, `message` says what:

| Status | Meaning |
|---|---|
| 400 | The request is wrong, for example a value that does not fit its attribute |
| 401 | Not logged in, or the `X-CSRF-TOKEN` header is missing |
| 403 | Your role or your projects do not allow it, or the project is archived |
| 404 | It does not exist |
| 409 | It exists already |
| 413 | The request is too large |
| 429 | Too many logins from your address: wait a minute. This answer is plain text |

## Lists

Lists answer with `{"total": 123, "data": [...]}` and take these parameters:

| Parameter | Meaning |
|---|---|
| `limit`, `offset` | How many to return (10 by default, 20 for projects, users and the models of a project) and how many to skip |
| `filter` | Part of the name (projects, users, models of a project, files) or of the record id |
| `sort_column`, `sort_order` | Attribute to sort by, and `asc` or `desc`. For projects only `sort_order`. Without them projects and users come newest first, everything else oldest first |

Lists of records, files and `/models` also take `format` (`json`, `tsv` or `jsonl`; the last two return everything that matches, without `limit`) and `fields` (names joined with commas).

### Filters

Records, files and `/models` can be filtered by any of their attributes: `?location=Lab A`. Two underscores and an operator after the name compare in another way: `?volume__gte=2&location__in=Lab A,Lab B`.

| Operator | Finds |
|---|---|
| `gte`, `lte`, `gt`, `lt` | Numbers and dates from, up to, above, below |
| `ne` | Everything else |
| `in`, `nin`, `all` | One of, none of, all of the values (joined with commas) |
| `contains`, `startswith`, `endswith`, `exact` | Text. With an `i` in front (`icontains`) capital letters do not matter |
| `exists` | `true`: has this attribute, `false`: does not |
| `size` | A list with this many values |

The value `No Entry` finds records without a value. For records, `q` searches in the id and in all text, select and date attributes.

## Users

| Address | Who | What it does |
|---|---|---|
| `POST /auth/login` | Everybody | Log in |
| `GET /auth/login` | Logged in | Your `name`, `role`, `projects` and `avatar` |
| `GET /auth/logout` | Logged in | Log out |
| `GET /users` | Project manager | List of users. `project` shows only the members of that project |
| `POST /users` | Project manager | Create a user: `name`, `password` (at least 8 characters), `role`, `projects` |
| `GET /users/{name}` | Project manager | One user |
| `PUT /users/{name}` | Project manager | Change `role`, `projects`, `password` or `avatar` |
| `DELETE /users/{name}` | Admin | Delete a user |
| `GET /users/{name}/projects` | The user, project manager | Projects of a user |
| `PUT /users/{name}/password` | The user | Change your own password: `current_password`, `new_password` |

Roles are `admin`, `project_manager`, `data_manager` and `researcher`. Project managers can only manage data managers and researchers, and only in their own projects.

## Projects

| Address | Who | What it does |
|---|---|---|
| `GET /projects` | Logged in | Your projects (admins: all). `archived` is `true`, `all` or empty for the active ones. `counts=true` adds the number of models and records |
| `POST /projects` | Project manager | Create a project: `name`, `version`, `description`, `models`. Its id is `{name}_{version}`, and you become a member. JSON, or YAML with the content type `application/x-yaml` |
| `GET /projects/{project}` | Member | One project |
| `PUT /projects/{project}` | Project manager | Change the `description`. Name and version are fixed |
| `PATCH /projects/{project}/archive` | Project manager | Make it read-only. `/unarchive` makes it active again |
| `DELETE /projects/{project}` | Admin | Delete an archived project with its models, records and files |
| `GET /projects/{project}/schema` | Member | The project with all its models, in the form that `POST /projects` takes |
| `GET /projects/{project}/lookup` | Member | Number of records per model. `detail=true` adds the number of files |
| `GET /lookup` | Logged in | Number of projects, models, records and files you can see |

## Models

| Address | Who | What it does |
|---|---|---|
| `GET /models` | Logged in | Models of all your projects |
| `GET /projects/{project}/models` | Member | Models of one project |
| `POST /projects/{project}/models` | Project manager | Create a model: `name`, `description`, `fields`, `id_format`, `reference_model`, `inherit_reference_id` |
| `GET /projects/{project}/models/{model}` | Member | One model |
| `PUT /projects/{project}/models/{model}` | Project manager | Change it: the same keys, and `renamed_fields` |
| `DELETE /projects/{project}/models/{model}` | Project manager | Delete it with its records and files, and all models below it |
| `PUT /projects/{project}/models/{model}/fields/{attribute}/description` | Project manager | Change only the `description` of an attribute |
| `GET /projects/{project}/models/{model}/lookup` | Member | Number of records and files |
| `GET /projects/{project}/models/{model}/related_models_count` | Member | Number of records in each model that refers to this one |
| `GET /projects/{project}/models/{model}/stats/{attribute}` | Member | How often each value occurs. Takes the filters of the record list |

To rename an attribute, send the new `fields` together with `"renamed_fields": {"old name": "new name"}`. The stored values then move to the new name. Without it they stay under the old name, where nobody sees them.

## Records

These addresses start with `/projects/{project}/models/{model}`:

| Address | Who | What it does |
|---|---|---|
| `GET /records` | Member | List of records |
| `POST /records` | Data manager | Create a record: its attributes and, if the model refers to another one, `reference_id`. The server makes the id |
| `GET /records/{id}` | Member | One record |
| `PUT /records/{id}` | Data manager | Change the attributes you send, the others keep their value. `null` clears one. Attributes that are part of the id and `reference_id` are fixed |
| `DELETE /records/{id}` | Data manager | Delete a record and the records that refer to it |
| `DELETE /records` | Data manager | With `{"item_ids": [...]}`: delete these. **Without a body: delete all records of the model** |
| `GET /records/{id}/related_records` | Member | Records that refer to `{id}`. `{model}` is the model of the related records |
| `POST /records/upload` | Data manager | Import a TSV file, see below |
| `POST /records/export` | Member | Export chosen records: `item_ids`, `fields` (names joined with commas), `format` (`tsv`, `json` or `jsonl`) |

`GET /records/stats/{attribute}` counts the values in all your projects.

A number is stored as a number if no digit gets lost. `007`, `2.50` and very long numbers stay text, and filters such as `gte` do not find them.

### Importing a TSV file

Send the file as a form (`multipart/form-data`) with these parts:

| Part | Meaning |
|---|---|
| `file` | The TSV file, with a header |
| `map` | JSON: which column fills which attribute, `{"sample_id": "Sample", "volume": "Vol (ml)"}` |
| `referenceFields` | JSON list of the columns that together make the id of the parent record. Only for a model that refers to another one |
| `behaviour` | What to do with ids that already exist: `SKIP` (default) or `UPDATE` |

The answer is `Created: 5, Skipped: 0, Updated: 2`. `, Repeated: 3` follows if the file has rows whose id came earlier in the same file; these are ignored.

The first wrong row stops the import with a message that names it (`Row 12: ...`, the header does not count). **The rows before it are saved.** Correct the file and import it again.

## Files

Files belong to a model. `{type}` is `protocols`, `images` or `analysis`.

| Address | Who | What it does |
|---|---|---|
| `GET /links` | Logged in | Files of all your projects |
| `GET /projects/{project}/models/{model}/links` | Member | Files of one model |
| `POST /projects/{project}/models/{model}/links` | Data manager | Add files, see below |
| `DELETE /projects/{project}/models/{model}/links/{type}/{name}` | Data manager | Delete a file |
| `GET /files/{hash}/download` | Member | Download a file. `inline=true` shows a PDF in the browser |
| `GET /projects/{project}/models/{model}/files/{type}/download` | Member | All files of this type as a zip |
| `GET /links/stats/{attribute}` | Logged in | How often each value occurs, for example of `type` |

Send new files as a form: one part `files` per file and, for the first one, `metadata[0][name]`, `metadata[0][type]` and `metadata[0][description]` (optional), for the second one `metadata[1][name]` and so on. Either all files are saved or none.

## History

| Address | Who | What it does |
|---|---|---|
| `GET /projects/{project}/audit-logs` | Member | Changes in one project |
| `GET /audit-logs` | Admin | All changes, also those to user accounts |
| `GET /audit-logs/{document_type}/{document_id}` | Admin | Changes of one thing |

An entry says who (`user`) did what (`action`: `create`, `update`, `delete`, `archive`, `unarchive`) to what (`document_type`: `project`, `model`, `record`, `file_link`, `user`, and `document_id`), when (`timestamp`), and holds the state before and after. Passwords are never part of it. Filter by any of these, and by time with `timestamp__gte` and `timestamp__lte`.

## Support

Questions: emilio.righi@crg.eu
