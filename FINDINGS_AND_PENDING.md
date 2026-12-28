# Scientry: audit findings and pending items

Branch `dev` (6+ commits on top of `master` `f0b114d`, nothing pushed). Written 2026-12-22 after a multi-agent
audit of the whole repo: ponytail audit, front-end audit, back-end audit, UI critique, test writing, a Vue-to-Next.js
parity audit, and a ponytail review of the result.

**How much to trust this.** Nothing was run in a browser. Back-end behaviour was tested only on mongomock and
Python 3.12 (production image is Python 3.7, never run against the new code). The new Playwright specs have never
been executed. Front-end claims come from reading code; some line numbers drift as files change.

Related file: `PARITY_GAPS.md` (Vue vs Next.js feature gaps, with a status section).
The detailed agent reports (A1..A5, V1..V3, P1..P3, FX/BX) are in `audit-reports/` (gitignored, local only; index in
`audit-reports/README.md`). Where this file says "scratchpad", look there.

---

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

## 0b. Phase 1 result (back-end hardening, 2026-12-22)

Tests: 667 passed on Python 3.12 and on the production 3.7 (was 615). Real Mongo 6 + production image: all 35 e2e specs still pass, the new
endpoints, both migration commands and the last-admin race were exercised (concurrent delete rounds on a real Mongo: see the race result below), 20k-row import ~9.5 s
with or without the new indexes.

**Done**
- Archived projects are read-only on the server for every role (403) except archive/unarchive/delete (`gate(allow_archived=...)`).
- Project managers: user list, user read, edit and password reset limited to users who share one of their projects **or have no project yet**
  (the pool they add to their projects); they can no longer create/promote project managers.
- Last-admin race: after the write, if no admin is left the change is undone (409). JWT lifetime 24 h (`JWT_HOURS`, was 10 days).
- Names: users/projects (url-unsafe characters, control chars, edge spaces, length) and models (also `. , $`), only for new or changed names.
- Filters: `field` / `field__op` with an allowlist of operators (else 400); `true`/`false` only convert for real boolean fields, so text
  "true"/"false" match as text; `__exists` is a real boolean.
- Exports: cells starting with `= + - @` get a leading `'` (numbers untouched). Uploads: whole request capped (`MAX_UPLOAD_MB`, 1024), TSV capped (`TSV_MAX_MB`, 100).
- New API: `PUT /users/<name>/password` (self, current password, min 8), `PUT /projects/<id>` (description only), `DELETE /projects/<id>`
  (admins only, archived projects only; deletes models, records, links, files, memberships; keeps audit rows plus one delete row), `?archived=all`,
  `model_count`/`record_count` on each listed project when asked with `?counts=true`, `GET /projects/<id>/lookup?detail=true` (records + images/protocols/analysis for every
  model in 3 aggregations), `?q=` keyword search over id and every text/select/date attribute (records list and stats),
  `DELETE .../records` with body `{"item_ids": [...]}` (cascades like a single delete; a request with NO body at all still deletes everything, any body without a valid `item_ids` is a 400),
  selected export = `POST .../records/export` with `{item_ids, fields, format}` (a GET with `item_id__in` also works; uwsgi `buffer-size` is now 32 KB).
- Data: model delete cascades to every descendant model; TSV export resolves parents level by level (no query per parent);
  `ResearchItem` gets `(project_id, model_name)` and `(project_id, model_name, reference_id)` indexes; `AuditLog` loses the redundant `project_id`
  and `document_type` single indexes (declared; the existing ones are dropped by the tool below).
- `server/tools/migrate_db.py` (dry run unless `--apply`): `values` rewrites legacy multi-select strings and number strings (writes a backup file
  first), `indexes` creates the new indexes and drops the two redundant audit ones. Back up first and run `indexes` BEFORE starting the new server (otherwise the first request of each worker waits for the index build).
- Housekeeping: Flask 2.2.5 / Werkzeug 2.2.3 pins (what the tests used), `py-autoreload` moved out of `app.ini` into `docker-compose-DEV.yml`,
  e2e stack waits for Mongo's init (healthcheck) and the seed retries its first login.

**Review follow-up (all fixed):** wrong-key/list bodies on record delete are a 400 (never delete-all); a project manager can no longer strip memberships of
projects they do not hold; 20-digit numbers stay text; project delete is admin-only; a deleted project's id cannot be re-created (its audit rows hold the
old records); a failed create can no longer roll back a simultaneous winner's project; `migrate_db values` writes its backup to `$FILES_FOLDER`; `check_models.py` also reports model names the new rule refuses; export keeps `-80C`/`+4 °C` unprefixed; uwsgi `buffer-size` raised; POST export added.
**Race result (real Mongo, production image):** 12 rounds of two admins deleting each other at the same moment: 0 rounds ended with no admin; in 6 rounds
both requests were refused and rolled back, in the others exactly one delete went through. Server suite: 683 passed on 3.12 and on 3.7.

**Left on purpose / still open**
- `DELETE .../records` without a body still does not cascade to child records (decision pending: make it consistent with single/selected delete?).
- Project name/version cannot be edited (project_id is derived and referenced everywhere); only the description.
- JWT revocation, `FLASK_ENV` fail-open cookie default, Python 3.7 base image, TSV streaming (capped instead), schema `lru_cache`: not done.
- Front-end work this unlocks (Phase 2/3): name rules in the model/project forms, password change page, project edit/delete, selected-row delete,
  keyword box using `q`, project cards using the counts, PM user list now scoped.

## 1. State of the branch

| Area | State |
|---|---|
| Back-end tests | 607 passed, 7 xfailed (6 = `created` default tests, 1 = empty `server/project-spec.json`), mongomock only |
| Front-end checks | `tsc` clean, `eslint` 0 errors / 4 old warnings, `vitest` 47 passed / 1 skipped |
| e2e | 13 specs; 10-13 are new and never executed; all are skipped without `E2E_BASE_URL` (set `E2E_REQUIRED=1` to make that fail) |
| `server/db/` | identical to `master` (production data exists; do not touch) |
| Not committed | `.cursor/`, `archive/`, `graphify-out/`, and this file |

Commits: server hardening + tests, front (Next.js app, `front/scientry`), Vue refactor in `client/`, CI/compose/TODO,
migration docs, parity gap list, blocker fixes (server `15c3b4e`, front `904291d`), review fixes (server `554cd3c`,
front `883e648`).

---

## 2. Fixed so far (for reference)

**Security (server):** login operator injection; passwords hashed (legacy plaintext upgraded in place at next login);
allowlisted writable fields on users/projects/models/records/TSV; login required on previously open endpoints; project
membership checked on reads; role and projects re-read from the DB on every request (not from the JWT); researchers can
no longer delete links; a project manager can only hand out projects they hold; project managers cannot change their own
role or other project managers' role/password; last admin cannot be deleted or demoted; `/lookup` scoped for non-admins.

**Bugs (server):** archive/unarchive/field-description crashes; string `offset`/`limit`; model rename leaving records and
file links on the old name; model delete orphaning files; many 500s now 400s; stats routes' query-string override;
audit From/To filter with ISO `T...Z` timestamps.

**Model validation (server + browser):** duplicate/reserved/malformed attribute keys, unknown types, commas in choices,
invalid regex, missing `id_format` keys, cyclic parents rejected with 400 (client mirrors the rules). Keys already stored
on a model are grandfathered when editing. Rules are in `BX-validation-rules.md` (scratchpad) and `server/helpers/schema.py`.

**Performance/cleanup (server):** chunked bulk TSV import with bulk audit rows, aggregation-based counts, shared
`query_documents` and `gate` helpers, ~16 dead helpers/routes removed, 13 unused requirements lines removed.

**Front-end:** shared app frame/header/sidebar, keyboard-reachable cards, tabbed model pages, reworked records grid editor,
new login page, open redirect fixed, uploads/downloads work under the `/lims` base path, middleware redirects keep base path and
query, `/api` proxy timeout 1 h, parent removal on model edit, model form validation, project managers can create data
managers, user edits keep hidden memberships, TSV import no longer crashes on blank/duplicate headers (persistent result
panel), multi-select comma strings split in the record form, dashboard time-ago fixed, role guard on `/projects/new`,
`?action=` deep links gated, legacy `records/edit` URL redirects, user refreshed after project create/own-account edit,
SWR cache cleared on login/logout.

---

## 3. Before deploying to production (checklist)

1. **Back up the `User` collection.** Password hashing is one-way: if you roll back to the old version (plaintext
   compare), every user who has logged in since cannot log in.
2. **Run the model dry-run against production (read-only):** `cd server && python tools/check_models.py`. It lists stored
   models the new validation would reject (exit code 1 if any). Tested on mongomock only.
3. **Smoke-test against a real MongoDB** (bulk `insert`, `$group` aggregations, chunk fallbacks, TSV import of a large file).
4. **Test on the production Python (3.7)**: new code parses under 3.7 grammar but never ran there; the audit date parsing
   assumes a UTC container (no TZ is set in compose/Dockerfile, so probably fine).
5. Production compose mounts the root `project-spec.json`; `server/project-spec.json` and `project-spec-v2.json` are 0-byte
   files in git (checkout artifacts). Do not rely on them.
6. Set `FLASK_ENV` explicitly: cookie security fails open when it is unset (a missing value counts as dev). This is in
   your uncommitted-then-committed `app.py` edits; review it together with the production CORS setting.
7. Disable `py-autoreload` in the production `app.ini` (it was on) and plan a Python 3.7 (EOL) base-image upgrade.
8. Run the new e2e specs (see `front/scientry/e2e/README.md` for the exact users/projects to seed) and fix first-run
   selector/timing problems.

---

## 4. Decisions needed from you

- **Product name:** "ResearchHub" still appears in `app/layout.tsx`, `components/app-sidebar.tsx`, `app/docs/page.tsx`
  (and `app/page.tsx`); "Scientry" elsewhere. Pick one.
- **Frozen `created` timestamps:** all 7 models use `default=datetime.now()` (evaluated once at import), so every new
  document gets the server start time. The fix is a one-line change in `server/db/models.py` (`default=datetime.now`), which
  changes no stored data. It was reverted because you said not to touch the db models. Say if you want it.
- **Project manager can promote** a researcher/data manager to project manager (they can only hand out projects they hold).
  Block it?
- **Number coercion is lossy:** number text is now stored as a number, so `007` becomes `7` and `2.50` becomes `2.5`.
  Keep, or only coerce when the text round-trips exactly?
- **Legacy rows:** old multi-selects are stored as `"a,b"` strings and old numbers as strings. They still read and update,
  but exact/gt/lt filters on those fields see mixed types until a one-off migration. A migration was recommended and not written.
- **Database indexes:** `ResearchItem` has no index matching its main query (project_id + model_name); `AuditLog` carries 9
  indexes written on every audit insert. Not changed (needs a migration decision).
- **Push `dev`** to `origin` and/or `gitlab`?

---

## 5. Pending: back-end

**Security / authorization**
- Archived projects are read-only only in the UI; the server accepts every write (a data manager can add a record to an archived project).
- A project manager can list all users and reset the password of any non-PM user (by design today; consider scoping to their own projects).
- Last-admin check has a race when two admins delete each other at the same moment.
- JWT lives 10 days, no revocation (role/projects are now re-read from the DB, but a deleted/locked account's token still authenticates until the DB check rejects it).
- CSV/TSV formula injection in exports.
- User names are not validated (`/ ? #` break the edit/delete URLs); project ids and model names likewise (a `/` makes a project unreachable, and there is no project delete).
- Filters have no operator allowlist; text/select filter values `true`, `false`, `No Entry` become boolean/null and match nothing.
- Number filters see mixed string/number data until legacy rows are migrated.
- `download_protocol` returned a file path in its "not found" message before `errors.py` was removed: verify no path leaks in error text now that descriptive messages are shown.
- No password change/reset endpoint for self-service (server accepts `password` on PUT for admin/PM only).

**Performance / structure**
- TSV related-model columns still query once per distinct parent (N+1, P-03).
- TSV import loads the whole file; no streaming and no upload size cap.
- Schema `lru_cache` skipped (spec files empty in checkout).
- Model delete does not cascade transitively (grandchildren orphaned); bulk record delete (`delete_items`) deliberately non-cascading, while single record delete now cascades to descendants.
- Missing indexes, see decisions above.
- Unused Python packages already removed; `requirements.txt` pins old versions (Flask 2.2.2, Werkzeug 2.2.2, mongoengine 0.26) while the tests ran on compatible newer ones in a venv outside the repo (see `server/requirements-dev.txt`).

**New API work the UI wants (features, not fixes)**
- An "all" mode for `archived` on project lists (currently active-or-archived only).
- Model/record counts on the project list, and one aggregate for per-model stats (project page does N+1 calls today).
- Keyword search across any field (currently every text field is ANDed, so it almost never matches).
- Selected-row delete and export.
- Project edit and project delete (neither exists in Vue or the server UI paths).
- Fresh role/projects in the session endpoint is done; stale-JWT problem remains for anything that reads the token directly (Next middleware calls the backend on every navigation).

---

## Phase 2 result (front-end gaps; uncommitted)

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

---

## 6. Pending: front-end (`front/scientry`)

**Functional gaps vs Vue (should-have)**
- "Import select options from a TSV column" and attribute-type help text (regressions from Vue).
- Wizard model delete/rename leaves dangling parents (Vue cascaded; submit then 400s).
- Delete-all records and model delete do not warn about cascading; record list reference link opens the unfiltered parent list instead of the parent record.
- PDF preview iframe is blank (server sends PDFs as attachments).
- Comma-string multi-select values still display as `a,b` in the records list and detail views.
- Archived upload page only disables the submit button (rest of the form stays interactive).
- Names in some URL paths in `lib/api.ts` are still unencoded (usernames, project ids); middleware compares a percent-encoded project id to `user.projects`.
- No password reset / self-service password change UI.
- Admin-created users default to the `project_manager` role (risky default).
- Model form can be discarded without a confirmation.
- Dashboard stat cards, empty-state and `/unauthorized` copy may be stale (mentions non-existent roles; check the sign-out wording).
- Print styles and report-issue link missing; head icon files missing from `public/`.

**Responsive:** records table, model editor and TSV import are blocked below 768 px (no phone layout).

**Records page polish (not done):** column visibility, density toggle, sticky pagination footer, arrow-key navigation in the grid; `records/page.tsx` is ~1,600 lines and should be split. Cmd/Ctrl+K command palette (needs `cmdk`, not installed), sidebar record counts, keyboard reachability of gated tooltips.

**Never reviewed in detail:** `user-form-modal.tsx` visuals, `tsv-import-sheet.tsx` and `record-form-sheet.tsx` visuals, charts, `components/ui/chart.tsx`, `sidebar.tsx`, `select.tsx`, `dropdown-menu.tsx` internals, `project-card`, `model-card`, `page-header`, error/loading/not-found pages, `.audit/*`. Runtime behaviour of the relationship-graph render loop, PNG export in dark mode and the error-boundary retry is unverified.

**Dependencies/hygiene:** the two known `next build` runs were in temp copies; the repo `.next` was never touched. Stale `NEXTJS_MIGRATION_*` docs and `PHASE11_PARITY_CHECKLIST.md` contain claims that were wrong (for example "YAML backend gone"; the server's YAML `POST /projects` works).

---

## 7. Pending: tests and CI

- e2e specs 10-13 (roles, user management, model builder, records/TSV) are written but unexecuted; expect first-run tweaks.
- Existing specs 01-09 are shallow smoke checks; not covered at all: logout/middleware gating (now partly in spec 10), archive and clone, model delete, record filters/sort/save/delete, grid edit, real TSV import/export, link list/download/delete, audit logs, docs, shortcuts, responsive behaviour, data-manager and researcher flows beyond the new specs.
- No unit tests for `filter-url`, `tsv-utils`, `chart-utils`.
- The GitLab CI has no test stage (green CI with zero tests run). Add `pytest` (server) and `vitest` (front) jobs, and run e2e with `E2E_REQUIRED=1` once a stack is available.
- Back-end: all tests use mongomock; nothing covers real Mongo behaviour, concurrency, the `app.py` bootstrap, or the Python 3.7 image.

---

## 8. Vue app (`client/`) status

Deprecated (see `client/DEPRECATED.md`). 22 files are unreachable from `main.ts`. Several features are broken in the source
and not worth porting: link upload page (undefined handlers), "Use as template" modal (never gets a project), the quick
create-project modal (never opened), its project-id uniqueness check (403 for project managers on the hardened server), and
the date-range filter (ISO vs stored `YYYY-MM-DD`, off by one). Vue also calls routes the server does not have
(`/draft_projects/*`, `map_header`). Delete `client/` after cutover.

---

## 9. What was not checked

- Any live rendering, contrast value, or Playwright run.
- A real MongoDB (bulk writes, aggregations, the model dry-run tool's real connection path).
- Python 3.7 behaviour of the new back-end code.
- Concurrency and load.
- The front-end diff and the bulk TSV import code were not read line by line in the final review.
