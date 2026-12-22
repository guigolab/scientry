# Workstream A — Data layer, API coverage, quirks, open decisions

**Audit date:** 2026-08-16  
**Scope:** Re-verify Part I D-01–D-23, §2 API surface, Part VI §23–§24, §26 metrics against live `front/scientry` + `server/` code.  
**Method:** Read-only code inspection. Prior audit / `PHASE11_PARITY_CHECKLIST.md` was **not** trusted; claims below cite `file:line`.  
**Legend:** 🟢 done / aligned · 🟡 partial / residual · 🔴 missing or unsafe · ⚫ N/A / deliberately unused

---

## Executive summary

**Done:** The Next.js data layer has largely closed the gaps that `NEXTJS_MIGRATION_MASTER_PLAN.md` Part I still marks as 🔴. `lib/api.ts` now exports auth, project archive, model CRUD, related-count, related-records, bulk delete, field stats, TSV import/export, links CRUD/download, `globalLookup`, and `getProjectAuditLogs`. Shared `apiFetch` handles CSRF, credentials, `message`/`description` errors, and 401 redirects. Types live in `types/index.ts` with a four-role `UserRole`. SWR caches schema/project/stats. Permissions + archived gating flow through `ProjectProvider` / `usePermissions` / `Gated`. Filter operators include case-insensitive text ops and list `nin`/`all`, matching `server/helpers/data.py`. Stub sweep found **no** `console.log` handlers, **no** `window.confirm`/`alert`, **no** `mock-data`, **no** “coming soon” / “to be implemented”, **no** fake users like “Dr. Alex Chen”.

**Gaps / residuals (adversarial):**

1. **Backend quirks 6–9 remain real security debt** — UI gating cannot fix link DELETE auth, public schema/stats, or plaintext passwords.
2. **Contract tests under-cover links + XHR uploads** — `api.contract.test.ts` stops at path smoke for most JSON APIs; TSV/link XHR paths are barely asserted.
3. **`GET /links/stats/{field}` has no Next wrapper** — unused by Vue protocols/images UI too; record as ⚫ unless charts need it.
4. **Presentation leftovers** — `ProjectCard` still invents empty `lead` / `members`; empty `app/admin/settings/` directory remains.
5. **§24 decision #11 (backend fixes in programme?) is still open.**

**Verdict for Workstream A:** Data-layer migration items D-01–D-23 are **🟢** at the client API / types / fetch / filter layer. Residual risk is mostly **backend quirk + test coverage**, not missing `lib/api.ts` functions.

---

## Stub / mock sweep (`front/scientry/`)

| Pattern | Result |
|---|---|
| `console.log` as handlers | **None** (`rg console\.log` over `*.{ts,tsx}` → 0). Remaining `console.error` only in catch/error boundaries (`middleware.ts:134`, `error-fallback.tsx:33`, etc.) — not stub handlers. |
| `window.confirm` / `window.alert` | **None** in code. Comment only at `records-edit-modal.tsx:306`. |
| `mock-data` / `lib/mock-data.ts` | **Absent** (glob 0). |
| “to be implemented” / “coming soon” | **None**. |
| Fake users (“Dr. Alex Chen”, etc.) | **None**. |
| `Mock permission` / hardcoded `canManage = true` | **Gone** — records page uses `useProject()` (`records/page.tsx:142–143`, `705`). |

---

## D-01 – D-23 status

| ID | Item | Status | Evidence |
|---|---|---|---|
| D-01 | Single `types/` module; delete `mock-data` | 🟢 | `types/index.ts:1–149` (domain types). No `mock-data`. Re-exports from `lib/api.ts:22–38`. **Residual 🟡 nuance:** `ProjectCardData` still allows empty presentation fields; projects page maps `lead: ""`, `members: []` (`app/projects/page.tsx:246–247`). |
| D-02 | `UserRole` incl. `data_manager` | 🟢 | `types/index.ts:3`. User form roles `ADMIN_ROLES` + hint (`user-form-modal.tsx:16–23`). Permissions helpers (`permissions.ts:13–15`, `57–70`). |
| D-03 | Toast (`sonner`) + error helper preserving server messages | 🟢 | `Toaster` in `app-providers.tsx:3,13`. `notify.error` maps `ApiError` (`notify.ts:26–39`). Message/`description`/`msg` in `api-client.ts:53–60`. Name is `notify.error`, not `handleApiError` — behaviour matches. |
| D-04 | 401 → clear path / redirect `/login?redirect=` | 🟢 | `apiFetch` → `handleUnauthorized` (`api-client.ts:63–69`, `99–112`). XHR uploads mirror it (`api.ts:560–563`, `741–744`). Full `window.location` navigation resets client state. |
| D-05 | Shared `apiFetch` (base URL, CSRF, credentials, errors, typed) | 🟢 | `api-client.ts:26–50`, `82–140`. Server absolute URL via `API_PROXY_TARGET` (`api-client.ts:9–14`). |
| D-06 | `useDebouncedValue` on records search + filters | 🟢 | Hook `hooks/use-debounced-value.ts:8`. Records global search `records/page.tsx:190` (400ms) + `icontains` params `:298–301`. Also links search (`links-view.tsx:122`), reference select (`reference-record-select.tsx:39`). Filter panel is Apply-to-commit (`records/page.tsx:426`) — avoids per-keystroke fetch without needing live debounce on every field. |
| D-07 | SWR / Query; dedupe `getProjectSchema` | 🟢 | `SWRConfig` (`app-providers.tsx:4,10`). Keys/fetchers `swr-config.ts:17–27`. `ProjectProvider` SWR for schema+project (`project-context.tsx:74–87`). |
| D-08 | `login` / `logout` in `lib/api.ts` with CSRF | 🟢 | `api.ts:44–53` via `apiFetch` (CSRF headers). Login page uses `login()` (`app/login/page.tsx:12,53`). Auth context uses `apiLogout` (`auth-context.tsx:7,47`). |
| D-09 | Capability context: manage/edit/admin/archived | 🟢 | `ProjectContextValue` exposes `isArchived`, `canEditProject`, `canEditData` (`project-context.tsx:37–39`, `105–115`). `usePermissions` exposes `isAdmin` + scoped helpers (`use-permissions.ts:24–35`). `Gated` + archived banner used on records/project/model/links. Naming is `canEditData` not `canManage` — same backend decorator semantics. |
| D-10 | `archiveProject` / `unarchiveProject` | 🟢 | `api.ts:148–154`. Wired on project page (`page.tsx:160–163`). Routes in `server/rest/routes.py:41` (+ unarchive nearby). |
| D-11 | `createModel` / `updateModel(override)` / `deleteModel` | 🟢 | `api.ts:183–208`. Contract tests `api.contract.test.ts:135+`. |
| D-12 | `getRelatedModelsRecordCount` | 🟢 | `api.ts:210–217`. Backend route `routes.py:52`. |
| D-13 | `getRelatedRecords` | 🟢 | `api.ts:471–485` (GET only; documents quirk #5). |
| D-14 | `deleteRecords` (bulk) | 🟢 | `api.ts:487–494`. UI: `bulk-delete-records-modal.tsx` (typed confirm). |
| D-15 | `getModelFieldStats` | 🟢 | `api.ts:239–256` — path `.../models/{name}/stats/{field}`; comments forbid legacy path. |
| D-16 | `getRecordStats` arbitrary filters | 🟢 | `api.ts:219–231` spreads `[key: string]: unknown` into query. Charts primarily use `getModelFieldStats`; this remains a valid API surface. |
| D-17 | `downloadRecordsTsv` | 🟢 | `api.ts:588–635` (`format=tsv`, `fields=`, filter forward, blob download). |
| D-18 | `uploadRecordsTsv` | 🟢 | `api.ts:517–578` — FormData `map` / `referenceFields` / `behaviour`, XHR progress, 1h timeout. |
| D-19 | Links list / upload / delete / file / zip | 🟢 | `getModelLinks` `api.ts:659–682`; `uploadLinks` `:698–760`; `deleteLink` `:762–773`; `downloadFile` `:811–813`; `downloadLinksZip` `:820–829`. Pages: `protocols/page.tsx`, `images/page.tsx`, `links-view.tsx`, `link-upload-view.tsx`. |
| D-20 | `globalLookup` | 🟢 | `api.ts:173–181`. Dashboard `stat-cards.tsx` via `globalLookupKey` (`swr-config.ts:79–82`). |
| D-21 | `getProjectAuditLogs` | 🟢 | `api.ts:313–321`. Used by `project-activity-feed.tsx`. |
| D-22 | Case-insensitive filter ops in UI | 🟢 | Defaults `icontains` (`filter-operators.ts:20–32`). UI select `records/page.tsx:943+`. Global search uses `__icontains` (`:301`). |
| D-23 | List ops `nin` / `all` | 🟢 | Frontend `filter-operators.ts:44–50`; URL/API serialize `records-filter-url.ts:70–74`, `118–124`; UI `records/page.tsx:968+`. Backend split `server/helpers/data.py:79–92`. |

---

## §2 API coverage (re-verified vs master plan matrix)

Master plan §2.8 claimed ~50% coverage. **That figure is stale.** Current `lib/api.ts` implements the UI-needed surface.

| Resource | Plan status (stale) | Re-verified | Notes |
|---|---|---|---|
| Auth | 🟡 inline | 🟢 in `lib/api.ts` | `login`/`logout` `:44–53` |
| Projects archive | 🔴 | 🟢 | `:148–154` |
| Models CRUD + related count | 🔴 | 🟢 | `:183–217` |
| Records bulk / related / TSV | 🔴 | 🟢 | `:471–635` |
| Links / files | 🔴 0% | 🟢 | `:659–829` |
| `GET /lookup` | 🔴 | 🟢 | `:173–181` |
| Model field stats | 🔴 | 🟢 | `:239–256` |
| Project audit logs | 🔴 | 🟢 | `:313–321` |
| `GET /users/{name}` | 🟡 | 🟢 as `checkUserExists` | `:349–357` (boolean only) |
| `GET /links/stats/{field}` | 🔴 | ⚫ | Backend `routes.py:71` / `stats_controller.py:22–25`; **no** Next client. Not required for protocols/images parity. |
| `GET /models` (`fetchModels`) | 🟡 never called | ⚫ | Exported `api.ts:102–125`; no call sites found — acceptable unused helper. |
| Field description PUT | ⚫ both | ⚫ | Still inverted backend (`model_service.py:51–53`); do not build UI. |

**Contract-test caveat (🟡 for §26 “API coverage” metric):** `lib/api.contract.test.ts` covers login/logout, projects, models, records CRUD/related/bulk, stats paths, users, audit, and only `typeof downloadRecordsTsv === "function"` (`:216–220`). **Missing path assertions:** `getModelLinks`, `uploadLinks`, `deleteLink`, `downloadFile`, `downloadLinksZip`, `uploadRecordsTsv`, `getRelatedModelsRecordCount`, `getModelStats`.

---

## §23 Backend quirks

| # | Quirk | Status | Frontend accommodation / verification |
|---|---|---|---|
| 1 | `POST .../models` → 201 null body | 🟢 | `create_model` returns `None` (`model_service.py:85–131`); controller still 201 (`model_controller.py:26–27`). `apiFetch` tolerates empty/null (`api-client.ts:129–133`). `createModel` discards body (`api.ts:183–188`); callers refetch schema via SWR mutate. |
| 2 | `related_models_count` returns 201 | 🟢 | `model_controller.py:58–60`. Client uses `response.ok` / `apiFetch`, not `status === 200`. |
| 3 | Legacy `.../{model}/stats/{field}` uses `project=` | 🟢 | Legacy still broken (`records_service.py:254` `project=`). Client uses ModelStats path only (`api.ts:233–237`, `:252–255`). |
| 4 | Field description PUT inverted | ⚫ | Still broken: 404 when field **exists** (`model_service.py:51–53`). No Next UI. |
| 5 | `POST .../related_records` duplicates create | 🟢 | Client uses GET (`api.ts:464–485`). Backend POST still present (`records_controller.py:43–48`) — do not call. |
| 6 | Link DELETE uses `project_access_required` | 🔴 | Still true (`link_controller.py:29–31`). UI gates with `canEditData` (`links-view.tsx:270+`) but a researcher with membership can still hit the API. **Backend fix required.** |
| 7 | `GET /projects` returns all projects | 🟡 | Still JWT-only, not admin-gated (`projects_controller.py:9–11`). UI non-admins use `/users/{name}/projects` (`api.ts:77–80`). Risk if anything calls admin endpoint with a non-admin token. |
| 8 | Unauthenticated schema / lookup / stats | 🔴 | Confirmed: `ResearchProjectSchema.get` no jwt (`projects_controller.py:44–45`); `LookupApi` / stats classes no jwt (`stats_controller.py:7–25`); lookup controllers unauthenticated. Frontend depends on these for dashboard/schema. |
| 9 | Plaintext passwords | 🔴 | `User.objects(name=name, password=pwd)` (`users_service.py:89`). Out of migration scope but still live. |
| 10 | No refresh; 10-day JWT | 🟢 / 🟡 | Expiry `helpers/auth.py:7`. 401 handling present. **Yellow:** mid-edit forms are not specially snapshotted across hard redirect — unsaved modal state is lost on session death (redirect preserves URL only, `api-client.ts:65–68`). |
| 11 | `message` vs `description` | 🟢 | Normalised in `resolveErrorMessage` (`api-client.ts:53–60`) + `extractMessage` (`:143–150`). |
| 12 | Outdated OpenAPI | 🟡 | `lims-schema.yaml` still at repo root (`openapi: 3.0.0`, `version: "0.0.1"`). Not used as contract source by Next client; still misleading if someone regenerates from it. |

---

## §24 Open decisions

| # | Decision | Status | Resolution in code |
|---|---|---|---|
| 1 | Data-fetching library | 🟢 resolved | **SWR** (`app-providers.tsx:4,10`, `swr-config.ts`). |
| 2 | Records edit interaction | 🟢 resolved | **Modal** (`RecordsEditModal` on `records/page.tsx:1541`), not unified in-table toggle / dedicated route. Opposite of plan’s “recommended” option but explicit. |
| 3 | Records pagination | 🟢 resolved | **Classic paging + page-size + jump** (`records/page.tsx:1399–1444`) with **in-page virtualization** for large page sizes (`:7`, `:125–126`, `:683+`). Not Vue infinite virtual windows. |
| 4 | Chart library | 🟢 resolved | **recharts** (`distribution-chart.tsx:3`, `trend-chart.tsx:3`, `ui/chart.tsx`). |
| 5 | `/admin/settings` | 🟡 | No `page.tsx`; empty dir `app/admin/settings/`. Not in `middleware` edit routes beyond users/audit. Effectively deleted; leftover empty folder. |
| 6 | Expose `analysis` link type | 🟢 resolved (no) | Type exists (`types/index.ts:17`); nav only protocols/images (`layout.tsx:122–123`). Matches Vue parity / Phase 11 ⚫. |
| 7 | Form library | 🟢 resolved (partial adoption) | **RHF + zod** on record form (`record-form-sheet.tsx:4–6`, `:129`, `:186`). Other forms remain hand-rolled (user modal, model sidebar, project new). |
| 8 | Subpath / `basePath` | 🟢 resolved | `next.config.ts:12–25` reads `BASE_PATH`. |
| 9 | Project quick-create | 🟢 resolved | `CreateProjectDialog` is a button → `/projects/new` (`create-project-dialog.tsx:7–15`). No modal wizard. |
| 10 | Legacy URL redirects | 🟢 resolved | `next.config.ts:28–49` redirects `/users`, `/audit-logs`, etc. |
| 11 | Backend fixes in programme? | 🔴 open | Quirks 6–8 (and 9) **not** fixed in `server/`. No tracked resolution in this tree beyond comments. |
| 12 | Bulk record delete | 🟢 resolved | **Delete-all** via `DELETE .../records` + typed Level-3 confirm (`api.ts:487–494`, bulk-delete modal). Not N selected-id deletes. |

---

## §26 Metrics for “done” (data-layer slice)

| Dimension | Assessment | Notes |
|---|---|---|
| API coverage | 🟡 | UI-needed ops present in `lib/api.ts`. Contract tests incomplete for links/XHR; live mode is a single smoke (`api.contract.test.ts:223–229`). |
| Mock data | 🟢 | Zero references; file deleted. |
| Stub handlers | 🟢 | Sweep clean (see above). |
| Role correctness | 🟢 (unit) | Four roles in types + `permissions.test.ts`; runtime E2E not re-run in this audit. |
| Error handling | 🟢 / 🟡 | Mutations generally `notify.success` / `notify.error`. Some load paths still `console.error` without toast (`project-select.tsx:58`, user-form project load). |
| Dead API surface | 🟡 | `fetchModels` unused; `getLinkStats` absent; empty settings dir. |

---

## Residual risks (ordered)

1. **Link DELETE auth mismatch (quirk 6)** — UI hides delete for researchers; API allows any project member (`link_controller.py:29–31`).
2. **Public read of schema / lookup / stats (quirk 8)** — intentional-or-not hole; Next dashboard/schema depend on it.
3. **Plaintext password compare (quirk 9)** — credential theft = full account.
4. **Contract-test blind spots** — regressions in link/TSV XHR clients would not fail CI path tests.
5. **Blob download helpers bypass `apiFetch`** — `downloadRecordsTsv` / `downloadBlob` reimplement 401/error parsing (`api.ts:605–623`, `776–793`); drift risk vs wrapper.
6. **`GET /projects` enumeration (quirk 7)** — mitigated by client routing, not by server.
7. **Session death mid-edit** — hard redirect to login loses unsaved modal rows (URL-only resume).
8. **Stale master plan Part I** — anyone using §2 as a checklist will re-open closed work; treat this audit (or regenerate the matrix) as truth.

---

## Files consulted (primary)

- `NEXTJS_MIGRATION_MASTER_PLAN.md` §§2, 4 (D-01–D-23), 23, 24, 26  
- `front/scientry/lib/api.ts`, `lib/api-client.ts`, `lib/swr-config.ts`, `lib/notify.ts`, `lib/permissions.ts`, `lib/filter-operators.ts`, `lib/records-filter-url.ts`, `lib/api.contract.test.ts`  
- `front/scientry/types/index.ts`  
- `front/scientry/contexts/{auth,project}-context.tsx`, `hooks/use-permissions.ts`, `hooks/use-debounced-value.ts`  
- `server/rest/routes.py`, `server/helpers/data.py`, `server/rest/{links,stats,research_models,record,project,user}/*`  
- Stub sweep across `front/scientry/**/*.{ts,tsx}`
