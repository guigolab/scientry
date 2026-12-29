# Scientry: open points and results

The list "What is still open" is the only list of open points: every point was compared with the code on 2026-12-29. The results below are the
history, newest first. Older sections (audit of 2026-12-22): `git show 7484d2c:FINDINGS_AND_PENDING.md`.

## What is still open

### Before it is live

1. **Rebuild the development containers** (`docker compose -f docker-compose-DEV.yml up -d --build`). The website on port 3000 is the old build;
   the server already runs the new code.
2. **Push.** `dev` was never pushed: its commits exist on one computer only. A push of `dev` only runs the tests; `master` is also built and
   deployed. GitLab reads these rules from the pushed commit: a push of a branch without them still deploys production. The new GitLab jobs have
   never run there; their commands pass on a fresh copy of the branch.
3. **Before the first push to `master`,** on the production server: keep the folder and both images of the version that runs now. The commands are in
   `docs/deployment.md`, "Go back to the version from before December 2026". After the push it is too late, and without them there is no way back.
4. **On the production server**, in this order (details: `docs/deployment.md`):
   backup of the database and of `/data/lims-files`; `FLASK_ENV=production` and `THREADS=16` in the GitLab variable `ENV_FILE`; Traefik with
   `readTimeout=3600s` and not version 3.6.4 to 3.6.6; after the start `tools/migrate_db.py` with `indexes`, `values` and `passwords`, each with
   `--apply`, and `tools/check_models.py`.

### To decide

- A project manager cannot change the role, name or password of somebody who also works in projects of others, and cannot add such a person back
  after removing them. An admin can. Keep it like this?

### Known limits

- Numbers typed like `2.50` or `007` stay text, so that nothing is lost. "Greater than", "Less than" and sorting by size skip them.
- A date in a record id stays as it was typed: `2024-1-5` and `2024-01-05` are two records. The date filter and sorting do not read `2024-1-5`.
- "Edit in grid" has no small calendar any more: dates are typed there (`2024-01-15`). The record form still has one.
- Phones (under 768 px): records table, model editor and TSV import say that they need a larger screen. The other pages fit.
- A login is valid for 24 hours (`JWT_HOURS`) and cannot be ended early: changing a password does not sign out other devices. Role and projects are
  read again on every request.
- A TSV file is read as a whole (at most 100 MB, `TSV_MAX_MB`), an upload can have 1 GB (`MAX_UPLOAD_MB`).
- Name and version of a project cannot be changed.
- Analysis files exist only in the API, the website does not show them.

### Later

- Remove the old Vue app (`client/`) when the new website has run in production for a while.
- Python 3.7 of the server image gets no security updates any more. The tests also pass on 3.13.
- Run the browser tests in GitLab. Today: `front/scientry/e2e/run.sh`.
- Split `records/page.tsx` (1,700 lines). Print styles, a link to report a problem, a choice of columns, arrow keys in the grid, Ctrl+K.
- `.github/workflows/docs.yml` also starts its publishing step for pull requests. It should only do that for `master`.
- Next.js wants `middleware.ts` to be called `proxy.ts` in a later version.
- While the server is away, the sign-in page says "Internal Server Error". "Could not reach the server" would be clearer.

### Not tested here

The real GitLab jobs, the production server, its Traefik and its data, going back from one new version to another (the images come from GitLab), many
users at once for a longer time, Safari, a real phone, a real screen reader, Excel. Firefox 157: only the main flows, once (sign in, records, filters,
grid, import, export, chart picture, upload, delete).

## 2026-12-29: second review (the six commits on `dev`)

Twelve findings, all fixed. 1 to 6, 10 and 11 have a test that fails without its fix.
Tests: server 903 passed on Python 3.7 and 3.13; website 97 unit tests; all 79 browser tests on a copy of the development app and on a copy of the
production setup. There, two tests failed once each, in the second in which containers of another project started (Chromium drops its requests then),
and passed in the other run. `run.sh` ran with 5 of the 16 files. The way back was tried on a copy (old version, backup, new version, back again), with
the code of the old server and a simple page in place of the old website.

1. **The mouse wheel or an arrow key changed a stored number** in "Edit in grid" and in the record form, and an arrow key a date.
2. **Text that is no number (`7 ml`) or half a date erased the stored value,** marked "Saved", and `1,5` became 15. It is refused with a message now.
3. **"Edit in grid" said "Saved" for changes that were not stored:** a letter typed while the save before was still on its way, and a refused value after
   another cell or a new row was saved. The mark and the question before closing are right now, and the changes of a table are saved one after the other.
4. **A login that ran out took the typed text with it.** The form stays open and asks to sign in in another tab, then the same form can be saved.
5. **The old login of a deleted user opened a new account with the same name,** with its rights.
6. Import: a corrected file can be chosen again. Before, the browser did not send it, and choosing it a second time changed nothing.
7. `front/scientry/e2e/run.sh` works again (`localhost` instead of `127.0.0.1`), and it stops its website at the end.
8. `docs/deployment.md` has a way back to the version that runs in production today. It needs the old folder, both old images and a backup.
9. The generated code map `graphify-out/` is not in git any more (the folder stays on the computer).
10. Dates without zeros (`2024-1-5` in a record id) are in the month chart.
11. The address of a model with other capital letters says "Model not found". Before it showed an empty list.
12. `front/scientry/scripts/run-e2e.cjs` is gone: on an old Node.js it reported success without running a test.

## 2026-12-29: review of all changes

Seven findings, all fixed. Each of the first five has a test that fails without its fix.
Tests: server 902 passed on Python 3.7 and 3.13; website 95 unit tests; all 75 browser tests on a copy of the development app and on
a copy of the production setup. There, a file of 700 MB also comes back unchanged, one over 1 GB is refused with a message, and the backup and restore
commands of `docs/deployment.md` work.

1. **Export and import made a second copy of a record** when a date in its id had no zeros (`2024-1-5`): the date got its zeros, the id did not.
   A date in the id now stays as it was typed, also in `tools/migrate_db.py values`.
2. **Typing an attribute name moved the tick of the identifier.** `sample_type` took over the tick of `sample`, because it is called `sample` for a
   moment.
3. The export changed the texts `+`, `-` and `+/-` to `'+`, `'-` and `'+/-`. Now it only protects texts that could be a formula.
4. Attribute names that did not work are refused: with a comma, only digits, `self`, `slice`, `to_json`. Stored ones can still be edited.
5. An attribute with several values cannot be part of the identifier any more: the form and a file gave the same record two ids. A stored model that
   has one can still be edited.
6. `docs/deployment.md` names `tools/check_models.py`: it lists the stored models that points 4 and 5 are about.
7. Code that could never run is gone (three permission helpers, two screens, a repeated check in the user form).

## 2026-12-29: all flows of the website

Question: were all flows tested in a browser? No. The 51 browser tests ran 69 % of the functions of the website. New file
`e2e/16-remaining-flows.spec.ts` with 22 tests: 73 tests, 92 %. The rest was clicked once by a script (keys, cancel buttons, dropped files, lost
connection, a server that stops and comes back), except messages for rare errors. Accessibility rules (axe) on 23 pages and dialogs, light and dark:
nothing serious is left. All pages fit 390 px, except the three that need a larger screen.

Found and fixed:
- **One failed session check** (for example a restart of the server) made the browser jump between login and page without end.
- **One failed refresh in the background** replaced the whole page by an error and lost what was typed. "Try again" did not help.
- **On a slow connection** the record form and the grid emptied themselves when the project was loaded a second time in the background.
- **The question before a delete** did not warn about the records below when counting them failed. Now nothing can be deleted until the number is known.
- A new user could get the wrong role: a line in the form disappeared, and the click hit another place.
- On a phone the menu stayed open over the page after a tap on one of its links.
- The number filter "Equals" found nothing. The date filter needed both dates. A number typed as `1_000` was accepted.
- Lists that could not be loaded looked empty ("No projects yet"). They say so now and offer "Try again". The history asked again without end.
- A slow answer for an old filter replaced the newer one in the activity of a project.
- A link from the history to a record opened the whole list. The details page of a model said "Start adding records" although it had some.
- A file that cannot be saved is a server error (500) with a short message. Before, the text could show a folder of the server.
- Charts had no numbers on their scale, so a saved picture did not show any value.
- Buttons, lists and fields without a name for screen readers have one, and the label "Active" has enough contrast.
- The user guide described things that never existed (saved filters, OR filters, chart zoom, cloning a model). It now says what the website does.

## 0c. Fixes after the second audit (2026-12-28)

The audit had 20 larger and 17 small findings. All of them are fixed.
An end-to-end test on the running development app then found 14 more points, most of them older than these changes. They are fixed too
(last list), except the two under "Left on purpose".

Tests: server 878 passed on Python 3.7 and 3.13; website 93 unit tests; 51 browser tests, on the running development app and on a copy of the
production setup (Traefik 3.6 with TLS, the labels of `docker-compose.yml`, website under `/lims`).

**For users**
- Files over 10 MB upload in production: Traefik sends `/lims/api` straight to the server (the website stops a request at 10 MB).
- Project, model, record and file names with spaces, accents, `&` or `/` work on every page. An attribute with the value 0 can be part of a record id.
- Lists have a fixed order: no row is missing or shown twice between two pages.
- Saving a record sends only the attributes that were edited; `007` and `2.50` stay as they were typed.
- TSV import reads quotes, spaces around a cell, several values in a cell and dates without zeros, counts repeated ids, and names the row of an error.
  Several imports at the same time work. 20,000 rows: 7 s to create (was 23 s), 6 s to update (was 76 s).
- Renaming an attribute or a model keeps the stored values. Patterns that can freeze the server are refused.
- Changes to users are in the history. New passwords need 8 characters. Project managers: see 0b.

**For operators** (steps: `docs/deployment.md`)
- GitLab: images also get the commit id as a tag, only `master` is deployed. GitLab reads these rules from the pushed commit:
  **a push of any branch without this change still deploys production.**
- Next.js 16.0.7 -> 16.5.2 (CVE-2025-55184). Removed packages: 7 of the website, 9 of the server.
- No CORS any more; the login cookie is always `SameSite=Lax`. 30 logins a minute from one address (Traefik).
- The server closes each connection after its answer (`Connection: close`): with kept connections about 4 of 10 requests from Next.js 16.5 failed.
- The development database is in the named volume `scientry_mongodb-data`; its port is only open for this computer.

**Before the first deployment, on the production server**
1. Backup of the database and of `/data/lims-files`.
2. In the GitLab variable `ENV_FILE`: `FLASK_ENV=production`, `THREADS=16`.
3. Traefik: `readTimeout=3600s`, and not version 3.6.4 to 3.6.6.
4. After the start: `tools/migrate_db.py` with `indexes`, `values`, `passwords`, and `tools/check_models.py`: it lists stored models with a refused
   pattern or attribute name.

**Found by the end-to-end test on the development app**
- **Data loss:** a record with the id `.` could be created. Its delete button deleted all records of the model, because a browser takes the dot out of
  the address (`..` deleted the model). The server refuses such ids now, and the website never sends such an address. To delete an existing one: tick
  its row, then "Delete".
- An exported text that starts with `= + - @` keeps its value when the file is imported again (the `'` in front stayed before).
- An admin or project manager can set a new password for a user ("Edit user"). The guide said so, but the website had no field for it.
- An unexpected error on the server is logged and answered with a message. Before, the connection was just closed (for example for a number with 400
  digits). `NaN` and `Infinity` are not accepted as numbers.
- New projects and users are first in their lists. An old value that no longer fits the model does not block a change of another field.
- Page "not found" names the right thing (project or model). A failed delete of a user leaves the question open. No keyboard shortcuts behind an open
  dialog, and the focus goes back to the button that opened it.

**Left on purpose**
- A project manager cannot add back a removed user who still works in other projects (rule from Phase 1): an admin can. It is in the guide.
- Spaces are removed from a new project name, as in the Vue app. The page says so now.
- Who signs out and in again within 1.5 seconds can see "Couldn't load stats" once on the start page.

## Phase 2 result (front-end gaps)

**Done** (checks: tsc, eslint 0 errors, vitest 54, server 690 on Python 3.12 and 3.7, real-stack e2e 39/39 with the new `14-phase2.spec.ts`):
- API layer: every id in a URL path is encoded (`lib/api.ts`); middleware decodes the project id before comparing with `user.projects`; new calls for project edit/delete, password change, selected delete/export, `counts`, `lookup?detail=true`.
- Projects: list uses `counts=true` (no more one lookup per card), project page uses one `lookup?detail=true` (no more one per model); description edit (managers) and delete with type-the-id confirmation (admins, archived only).
- Users: "Change password" in the user menu; new users default to the least-privilege role (researcher).
- Records: keyword search is the server's `q` (id or any text attribute; before, every text field was ANDed); row checkboxes with export/delete of the selection; delete-all and selected delete warn about the child models and now really delete them (the server used to leave orphans: fixed + tested); reference link opens the parent record; comma-string multi-selects display as lists (table, detail sheet, grid).
- Model builder: name rules mirror the server (stored legacy names stay editable); type help text; "Fill from a TSV column" for select options; discard confirmation; wizard keeps parents consistent on rename/delete.
- Files: PDF preview works (server sends a file inline only if it really starts with `%PDF-`, nosniff; anything else stays an attachment); archived upload page is fully disabled with a notice.
- Copy: real favicon (`app/icon.svg`, the layout pointed at three missing files), docs page covers the new features, stale `NEXTJS_MIGRATION_*` and `PHASE11_PARITY_CHECKLIST` docs carry a "historical" banner.
- Cutover: compose and CI already build the Next app (`front/scientry`).

**Left on purpose:** `client/` (Vue) is still in the repo because `client/DEPRECATED.md` documents it as the rollback path; delete it in Phase 5 after the Next build has run in production for a while (git history keeps it anyway). Print styles, report-issue link, phone layouts and the 1,600-line `records/page.tsx` split are Phase 3. Dashboard stat-card copy was not re-read. Password change does not log other sessions out (no JWT revocation yet).

## 0b. Phase 1 result (back-end hardening, 2026-12-22)

Tests: 667 passed on Python 3.12 and on the production 3.7 (was 615). Real Mongo 6 + production image: all 35 e2e specs still pass, the new
endpoints, both migration commands and the last-admin race were exercised (concurrent delete rounds on a real Mongo: see the race result below), 20k-row import ~9.5 s
with or without the new indexes.

**Done**
- Archived projects are read-only on the server for every role (403) except archive/unarchive/delete (`gate(allow_archived=...)`).
- Project managers: user list, user read, edit and password reset limited to users who share one of their projects **or have no project yet**
  (the pool they add to their projects); they can no longer create/promote project managers. Since 2026-12-28 also: name, role and
  password only if all of the user's projects are also theirs; other projects are hidden from them.
- Last-admin race: after the write, if no admin is left the change is undone (409). JWT lifetime 24 h (`JWT_HOURS`, was 10 days).
- Names: users/projects (url-unsafe characters, control chars, edge spaces, length) and models (also `. , $`), only for new or changed names.
- Filters: `field` / `field__op` with an allowlist of operators (else 400); `true`/`false` only convert for real boolean fields, so text
  "true"/"false" match as text; `__exists` is a real boolean.
- Exports: cells starting with `= + - @` get a leading `'` (numbers untouched). Uploads: whole request capped (`MAX_UPLOAD_MB`, 1024), TSV capped (`TSV_MAX_MB`, 100); since 2026-12-28 every other request 16 MB, a login 16 KB.
- New API: `PUT /users/<name>/password` (self, current password, min 8), `PUT /projects/<id>` (description only), `DELETE /projects/<id>`
  (admins only, archived projects only; deletes models, records, links, files, memberships; keeps audit rows plus one delete row), `?archived=all`,
  `model_count`/`record_count` on each listed project when asked with `?counts=true`, `GET /projects/<id>/lookup?detail=true` (records + images/protocols/analysis for every
  model in 3 aggregations), `?q=` keyword search over id and every text/select/date attribute (records list and stats),
  `DELETE .../records` with body `{"item_ids": [...]}` (cascades like a single delete; a request with NO body at all still deletes everything, any body without a valid `item_ids` is a 400),
  selected export = `POST .../records/export` with `{item_ids, fields, format}` (a GET with `item_id__in` also works; uwsgi `buffer-size` is now 32 KB).
- Data: model delete cascades to every descendant model; TSV export resolves parents level by level (no query per parent);
  `ResearchItem` gets `(project_id, model_name)` and `(project_id, model_name, reference_id)` indexes; `AuditLog` loses the redundant `project_id`
  and `document_type` single indexes (declared; the existing ones are dropped by the tool below).
- `server/tools/migrate_db.py` (dry run unless `--apply`): `values` rewrites legacy multi-select strings, number strings and dates without zeros (writes a
  backup file first), `indexes` creates the new indexes and drops the three redundant audit ones, `passwords` hashes the clear-text passwords that are
  left. Back up first. If the server starts before `indexes` ran, the first request that needs a new index waits until it is built.
- Housekeeping: Flask 2.2.5 / Werkzeug 2.2.3 pins (what the tests used), `py-autoreload` moved out of `app.ini` into `docker-compose-DEV.yml`,
  e2e stack waits for Mongo's init (healthcheck) and the seed retries its first login.

**Review follow-up (all fixed):** wrong-key/list bodies on record delete are a 400 (never delete-all); a project manager can no longer strip memberships of
projects they do not hold; 20-digit numbers stay text; project delete is admin-only; a deleted project's id cannot be re-created (its audit rows hold the
old records); a failed create can no longer roll back a simultaneous winner's project; `migrate_db values` writes its backup to `$FILES_FOLDER`; `check_models.py` also reports model names the new rule refuses; export keeps `-80C`/`+4 °C` unprefixed; uwsgi `buffer-size` raised; POST export added.
**Race result (real Mongo, production image):** 12 rounds of two admins deleting each other at the same moment: 0 rounds ended with no admin; in 6 rounds
both requests were refused and rolled back, in the others exactly one delete went through. Server suite: 683 passed on 3.12 and on 3.7.

**Left on purpose / still open**
- Project name/version cannot be edited (project_id is derived and referenced everywhere); only the description.
- JWT revocation, `FLASK_ENV` fail-open cookie default, Python 3.7 base image, TSV streaming (capped instead), schema `lru_cache`: not done.

## 0. Phase 0 result (2026-12-22)

- Defaults applied: product name **Scientry**; `created` defaults fixed (`default=datetime.now`, no stored data changes; verified on a real Mongo:
  new records get the request time); project managers can no longer create/promote project managers; number text is coerced only when it
  round-trips (`007`, `2.50`, `1e3` stay text). Migration script and indexes stay in Phase 1.
- Server tests: 615 passed on Python 3.12 **and on the production Python 3.7** (`server/tools/docker-test.sh`).
- Real Mongo 6 + production image: stack boots, `check_models.py` runs (0 of 8 seeded models rejected), a 20,000-row TSV imports in ~9 s,
  re-upload skips all duplicates, TSV export / stats / lookup / audit work, no tracebacks.
- e2e: 35 of 35 passed after fixing 5 stale specs (labels, strict-mode selectors, a load race); no product bug found. Run with `front/scientry/e2e/run.sh`.
- CI: `test` stage added (server pytest on 3.7, front tsc + eslint + vitest); `build_containers` needs it. e2e is not a CI job yet.
- UX notes for Phase 3: a record row click does nothing (only the Edit/View buttons open it); creating a project requires adding a model first.
- Not done: the real production data was never touched (the stack used a fresh database); GitLab CI itself never ran.
