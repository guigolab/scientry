# Vue → Next.js parity: combined gap list

Sources (read-only audits, Dec 2026): V1 Vue inventory (139 features), V2 role matrix, V3 Next inventory/audit
(128 features, 55 findings), P1/P2/P3 parity checks (156 Vue features compared: ~65 SAME, ~38 BETTER-IN-NEXT,
28 PARTIAL, 10 MISSING, rest by-design or Vue-broken). Detailed reports live in the session scratchpad.
Nothing was run in a browser; front-end claims come from reading code, server claims from probes on mongomock.

## Blockers for cutover

| # | Gap | Where | Fix |
|---|-----|-------|-----|
| B1 | Removing a model's parent on edit does nothing (key omitted, server keeps old parent) | `model-form-sidebar.tsx:363-370`, `lib/api.ts updateModel` | send `reference_model: null` on update only (create rejects null) |
| B2 | No model validation: duplicate keys, `item_id`, unknown type, comma in choices, bad regex, self/cyclic parent all saved; a bad regex makes every record write 500 | client form + `server validate_model`, `filter.py`, `update_model` | validate on both sides |
| B3 | Project manager can only create researchers (Vue + server allow data_manager) | `user-form-modal.tsx:55-58` | offer data_manager |
| B4 | Project manager editing a user wipes that user's other project memberships | `user-form-modal.tsx:172-177` | merge hidden memberships before PUT |
| B5 | TSV import sheet crashes on blank/duplicate header cell (`SelectItem value=""`) | `tsv-import-sheet.tsx` | filter/dedupe headers, show error |
| B6 | Editing a record wipes TSV-imported multi-select values (server stores `"a,b"`, form reads non-array as empty) | `record-form-sheet.tsx` + upload split | split string in UI; split on import in backend |
| B7 | `/api` goes through Next rewrite with default 30 s proxy timeout (Vue nginx: 3600 s); long TSV import/zip download fails | `next.config.ts` | `experimental.proxyTimeout` or route `/api` straight to Flask |
| B8 | Dashboard "time ago" reads ~20000d (`parseInt` on ISO date) | `components/dashboard/sidebar-widgets.tsx:26` | `new Date(iso)` |

## Should-have

Front-end
- Client identity never refreshed after a PM creates a project (New Model/Archive hidden until reload): call `checkAuth()` in `app/projects/new/page.tsx`; same for `project-select.tsx`.
- No role guard on `/projects/new` (`middleware.ts` editAccessRoutes) and `?action=` deep links bypass role/archive gating (`records/page.tsx:252-273`, `projects/[projectId]/page.tsx:192-199`).
- Model builder: name trimmed per keystroke (no spaces), options textarea swallows Enter, renaming a ticked identifier attribute leaves old key in `id_format` (400), edit mode chosen from counts that read 0 while loading.
- Project id / model name / username charset (`/ ? # %` break URLs; no project delete so permanent): one rule client+server and one URL-encode helper in `lib/api.ts`.
- Wizard model delete/rename leaves dangling parents (Vue cascaded).
- TSV import failure is a 4 s toast, table not refreshed although earlier rows were committed.
- Delete-all records and model delete do not cascade to descendants; modal does not warn.
- SWR cache not cleared on logout (next user may see previous user's data).
- Phones (<768px): records table, model editor, TSV import are blocked.
- Missing vs Vue: "import select options from a TSV column", attribute-type help, legacy `/records/edit` URLs 404.
- Reference link in record list opens unfiltered parent list; PDF preview iframe broken (server sends attachment).
- No password reset / self-service password change anywhere (server accepts `password` on PUT).
- Stale copy: `/unauthorized`, docs, empty states mention non-existent roles; ResearchHub vs Scientry naming; missing head icons.
- Archived upload page only disables the submit button.

Server
- `GET /lookup` unscoped (non-admins see system-wide counts, archived counted) — Vue scoped them.
- Audit From/To filter returns 0 rows for ISO `T…Z` (server parses only `YYYY-MM-DD[ HH:MM:SS]`; recheck on the Python 3.7 image).
- Number filters: `exact` only matches string-stored, `gt/lt` only number-stored (TSV import stores strings, forms store numbers) — coerce on write.
- Any PM (even with no projects) can `PUT /users/<self> {projects:[any]}`; PM can reset any password and strip memberships; no last-admin/self-demotion guard; user names unvalidated.
- Archived projects are read-only only in the UI; server accepts all writes.
- Filters have no operator allowlist; `true/false/No Entry` text values match nothing.

## Never in Vue (new features, not regressions)
Project edit, project delete, YAML import/export UI (server YAML `POST /projects` works), field-description UI,
model clone, related-records view, per-record audit history, delete-many (missing in both).

## Not worth porting (broken in Vue)
Link upload page (undefined handlers), "Use as template" modal, quick create-project modal, Vue project-id check
(403 for PMs), date-range filter (ISO vs stored dates, off by one). 22 Vue files are unreachable.

## Corrections to earlier reports
- Empty `server/project-spec*.json` is a checkout artifact: compose mounts the root `project-spec.json`; create/clone/YAML import return 201.
- V3 N-054 (text filter operators) and F-13 (grid edit error state) were wrong; V2's "dashboard counts same as Vue" is true only for admin.

## Test coverage
Next.js: 9 shallow e2e smoke specs, skipped without `E2E_BASE_URL`, admin only. 23 unit tests. No coverage of user CRUD,
archive/clone, model edit/delete, record filters/grid edit, real TSV import/export, link delete, audit, PM/DM roles.
Backend: 503 pytest tests (mongomock only).

## Status (updated after fix rounds on `dev`)

- B1-B8 fixed (server `15c3b4e`, front `904291d`). Not run in a browser; back-end tested on mongomock only.
- Also fixed: `/projects/new` role guard, `?action=` deep-link gating, legacy `records/edit` redirect, identity refresh after
  creating a project or editing your own account, SWR cache cleared on login/logout, PM privilege escalation on `projects`,
  last-admin protection, `/lookup` scoping, audit ISO dates, model-key rules aligned client/server with legacy keys grandfathered.
- Production data: `server/db/` is identical to `master`. Known consequence: `created` defaults stay frozen at server start.
- Before deploying: back up the `User` collection (password hashing is one-way), and run `python server/tools/check_models.py`
  against production (read-only) to see which stored models the new validation would reject.
- Still open: phone layout, legacy comma-string/number rows (needs a migration decision), PDF preview, delete-cascade warnings,
  password reset UI, server-side archived read-only, new e2e specs 10-13 (written, never executed), `ResearchHub`/`Scientry` naming.
