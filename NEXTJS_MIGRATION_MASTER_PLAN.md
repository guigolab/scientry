> **Historical document (August 2026).** Kept for the record, not as current status: the audit in `FINDINGS_AND_PENDING.md` found claims here that were wrong (for example that the YAML backend is gone, or that parity was complete). For the current state read `FINDINGS_AND_PENDING.md` and `PARITY_GAPS.md`.

# Scientry — Vue → Next.js Migration Master Plan

**Status:** Audit complete, implementation pending
**Legacy app:** `client/` (Vue 3 + Pinia + PrimeVue + Vite)
**Target app:** `front/scientry/` (Next.js 16 App Router + React 19 + Tailwind v4 + shadcn/ui)
**Backend (unchanged, source of truth):** `server/` (Flask + Flask-RESTful + MongoEngine + JWT cookies)

---

## 0. How to use this document

This is a **reference and decomposition document**, not an implementation plan itself. It is
organised so that each numbered section can be lifted out and turned into a standalone
implementation plan.

| Part | Contents | Use it to... |
|---|---|---|
| **I** | Data-logic alignment audit | Know exactly which API calls, query semantics, and types diverge |
| **II** | Feature parity matrix, page by page | Know what is missing, partial, or complete |
| **III** | 12-phase implementation programme | Spawn one plan per phase, in dependency order |
| **IV** | UI/UX redesign proposals, page by page | Feed design work per screen |
| **V** | Cross-cutting UX systems | Build the shared primitives once |
| **VI** | Risk register + open decisions | Resolve before Phase 2 |

**Conventions used throughout:**

- 🟢 **Aligned** — behaviour matches Vue and the backend contract
- 🟡 **Partial** — exists but incomplete, or diverges in a way that will bite
- 🔴 **Missing** — not implemented at all
- ⚫ **Intentionally dropped** — decide explicitly whether to carry forward

All backend paths are relative to the `/api` prefix. The Next.js app reaches them through the
`next.config.ts` rewrite (`/api/:path*` → `${API_PROXY_TARGET}/api/:path*`, default
`http://localhost:5010`), so client code uses relative `/api/...` URLs.

---

## 1. System context

Three layers, only the middle one is changing:

```
Browser
  └── front/scientry/         Next.js App Router (target)
        │  middleware.ts      server-side auth gate, calls GET /api/auth/login
        │  lib/api.ts         single fetch-based data layer
        │  contexts/          auth context (client)
        │  stores/            model-form + sidebar UI state (client)
        ↓  /api/* rewrite
server/  Flask REST API  ──  MongoDB
        JWT in HTTP-only cookie + X-CSRF-TOKEN double-submit
```

The legacy `client/` (Vue) app remains the behavioural specification until cutover. It is
feature-complete against the backend; the Next.js app is roughly **45% of the way there** on
data logic and **35%** on feature surface.

### 1.1 Headline finding

The Next.js app's **existing** data calls are largely correct — path shapes, pagination
(`offset`/`limit`), sort (`sort_column`/`sort_order`), and the MongoEngine
`field__operator` filter convention all match. The problem is not *wrongness*, it is
**absence plus three systemic gaps**:

1. **The API client covers 19 of ~45 backend operations.** Everything relating to models,
   files/links, TSV, archive, related records, and per-model stats is missing, which is why
   six call sites are `console.log` stubs.
2. **There is no user-feedback layer.** Vue routed every mutation and every failure through
   PrimeVue toasts via `catchError`. Next.js swallows errors into `console.error`. `sonner` is
   installed but never mounted.
3. **Permissions are not wired into the UI.** `middleware.ts` gates routes correctly, but
   inside pages `canManage` is a hardcoded `true` and `isArchived` is a hardcoded `false`, so
   read-only users see write affordances and archived projects look editable.

---

# Part I — Data logic alignment audit

## 2. API coverage matrix

Backend operation → Vue service method → Next.js `lib/api.ts` function.

### 2.1 Auth

| Backend | Vue | Next.js | Status |
|---|---|---|---|
| `POST /auth/login` | `AuthService.login` | inline `fetch` in `app/login/page.tsx` | 🟡 not in `lib/api.ts` |
| `GET /auth/login` (session check) | `AuthService.check` | `lib/auth.ts checkUser`, `middleware.ts` | 🟢 |
| `GET /auth/logout` | `AuthService.logout` | inline in `contexts/auth-context.tsx` | 🟡 no CSRF header, not in `lib/api.ts` |

### 2.2 Projects

| Backend | Vue | Next.js | Status |
|---|---|---|---|
| `GET /projects` | `ProjectService.getProjects` | `fetchProjects` (admin branch) | 🟢 |
| `GET /users/{name}/projects` | `ProjectService.getUserProjects` | `fetchProjects` (non-admin branch) | 🟢 |
| `GET /projects/{id}` | `ProjectService.getProject` | `getProject` | 🟢 |
| `GET /projects/{id}/schema` | `ProjectService.getProjectSchema` | `getProjectSchema` | 🟢 |
| `GET /projects/{id}/lookup` | `ProjectService.lookupProject` | `lookupProject` | 🟢 |
| `POST /projects` | `AuthService.createResearchProject` | `createProject` | 🟢 |
| `PATCH /projects/{id}/archive` | `AuthService.archiveProject` | — | 🔴 |
| `PATCH /projects/{id}/unarchive` | `AuthService.unarchiveProject` | — | 🔴 |
| `GET /projects/{id}/models` | `ProjectService.getProjectModels` | — (schema used instead) | ⚫ acceptable |

### 2.3 Models

| Backend | Vue | Next.js | Status |
|---|---|---|---|
| `GET /models` | — | `fetchModels` | 🟡 exists, never called |
| `POST /projects/{id}/models` | `AuthService.createModel` | — | 🔴 blocks "New Model" |
| `PUT /projects/{id}/models/{name}` | `AuthService.updateModel` (incl. `override` flag) | — | 🔴 blocks model edit |
| `DELETE /projects/{id}/models/{name}` | `AuthService.deleteModel` | — | 🔴 blocks model delete |
| `GET .../models/{name}/lookup` | `StatsService.getModelStats` | `getModelStats` | 🟡 drops `records` and `analysis` from the response type |
| `GET .../models/{name}/related_models_count` | `ModelService.getRelatedModelsRecordCount` | — | 🔴 blocks override warnings + delete dependency UI |
| `PUT .../fields/{key}/description` | — | — | ⚫ unused by both (backend logic is inverted, see §14) |

### 2.4 Records

| Backend | Vue | Next.js | Status |
|---|---|---|---|
| `GET .../records` | `RecordService.getItems` | `getRecords` | 🟢 |
| `GET .../records/{id}` | `RecordService.getItem` | `getRecord` | 🟢 |
| `POST .../records` | `AuthService.createRecord` | `createRecord` | 🟢 |
| `PUT .../records/{id}` | `AuthService.updateRecord` | `updateRecord` | 🟢 |
| `DELETE .../records/{id}` | `AuthService.deleteRecord` | `deleteRecord` | 🟡 exists; only wired inside `records-edit-modal` |
| `DELETE .../records` (bulk) | `AuthService.deleteRecords` | — | 🔴 |
| `GET .../records/{id}/related_records` | `RecordService.getRelatedRecords` | — | 🔴 blocks "deleting this will orphan N records" |
| `GET .../records?format=tsv&fields=` | `RecordService.getTsv` | — | 🔴 blocks export |
| `POST .../records/upload` | `AuthService.uploadTSV` | — | 🔴 blocks import |

### 2.5 Files / links

| Backend | Vue | Next.js | Status |
|---|---|---|---|
| `GET .../models/{name}/links` | `LinkService.getProjectModelLinks` | — | 🔴 |
| `POST .../models/{name}/links` | `LinkService.uploadLinks` | — | 🔴 |
| `DELETE .../links/{type}/{name}` | `LinkService.deleteLink` | — | 🔴 |
| `GET /files/{hash}/download` | `LinkService.downloadLinks` | — | 🔴 |
| `GET .../files/{type}/download` (zip) | `LinkService.downloadFiles` | — | 🔴 |

Consequence: the model layout renders **Protocols** and **Images** nav tabs that link to routes
which do not exist. Both currently 404.

### 2.6 Stats

| Backend | Vue | Next.js | Status |
|---|---|---|---|
| `GET /lookup` | `StatsService.lookupData` | — | 🔴 dashboard recomputes by looping `lookupProject` |
| `GET /records/stats/{field}` | `StatsService.getRecordStats` | `getRecordStats` | 🟡 only accepts `project_id` + `model_name`; cannot pass arbitrary filters |
| `GET .../models/{name}/stats/{field}` | `StatsService.getStats` | — | 🔴 blocks field distribution charts, select-value pickers, reference-id autocomplete |
| `GET /links/stats/{field}` | `StatsService.getLinkStats` | — | 🔴 |

### 2.7 Users & audit

| Backend | Vue | Next.js | Status |
|---|---|---|---|
| `GET /users` | `AuthService.getUsers` | `getUsers` | 🟢 |
| `GET /users/{name}` | `AuthService.getUser` | — | 🟡 low priority |
| `POST /users` | `AuthService.createUser` | `createUser` | 🟢 |
| `PUT /users/{name}` | `AuthService.updateUser` | `updateUser` | 🟢 |
| `DELETE /users/{name}` | `AuthService.deleteUser` | `deleteUser` | 🟢 |
| `GET /audit-logs` | `AuditService.getAuditLogs` | `getAuditLogs` | 🟢 |
| `GET /projects/{id}/audit-logs` | `AuditService.getProjectAuditLogs` | — | 🔴 project page falls back to global endpoint (admin-only) |
| `GET /audit-logs/{type}/{id}` | `AuditService.getDocumentAuditLogs` | — | ⚫ unused in Vue too |

### 2.8 Coverage summary

| Resource | Backend ops | Next.js implemented | Coverage |
|---|---|---|---|
| Auth | 3 | 3 (2 inline) | 100% |
| Projects | 9 | 6 | 67% |
| Models | 7 | 2 | 29% |
| Records | 9 | 5 | 56% |
| Links / files | 5 | 0 | 0% |
| Stats | 4 | 1 (partial) | 25% |
| Users | 6 | 5 | 83% |
| Audit | 3 | 1 | 33% |
| **Total** | **46** | **23** | **~50%** |

---

## 3. Semantic divergences

These are the subtle ones — code that looks right but behaves differently. Each is a distinct
work item.

### 3.1 Filter serialization — 🟢 aligned, with one gap

Both apps build MongoEngine-style `field__operator=value` query params. Vue does it in
`record-store.buildQuery()` from a nested `searchForm`; Next.js does it inline in the records
page `fetchRecords`. Operators used for text are identical (`contains`, `startswith`,
`endswith`, `exact`).

**Gap:** Vue's `stringQueryOperators` type also declares the case-insensitive variants
(`icontains`, `istartswith`, …) and the backend supports them, but neither UI exposes them.
Users searching `blood` will not match `Blood`. This is a shared defect worth fixing in the new
app rather than porting (see §22.4).

**Gap:** Vue supports list operators `in` / `nin` / `all` for multi-select fields; Next.js only
emits `in`.

### 3.2 Global keyword search — 🟡 diverges, and is a performance bug

Vue debounces global search by **500ms** before rewriting `searchForm[field].contains` for every
text field. Next.js applies it on every keystroke:

- `onChange` → `setGlobalSearch` → `globalSearch` is in the `fetchRecords` dependency array →
  `useEffect` refires → one HTTP request **per character typed**.

The same class of problem exists on the projects page search (it does debounce) versus the
records page (it does not). Fix with a shared `useDebouncedValue` hook.

### 3.3 Pagination model — 🟡 diverges

| | Vue | Next.js |
|---|---|---|
| Records page size | 10, virtual-scroll lazy windows | fixed 50 |
| Records navigation | virtual scroller with range tracking + 150ms debounce | Previous / Next buttons only |
| Page size control | implicit via viewport | none |
| Links page | infinite scroll via IntersectionObserver | n/a (page missing) |
| Audit logs | 10/page paginator | infinite scroll |

The Vue records table is the more capable implementation (it can walk a 100k-row model). Next.js
cannot jump to a page, change page size, or scroll continuously. Decide the target interaction
model in Phase 4 (recommendation in §21.6).

### 3.4 Sort semantics — 🟢 aligned

Both implement 3-state cycling (asc → desc → cleared) and send `sort_column` + `sort_order`,
omitting both when cleared. Both reset to the first page on sort change. No action needed.

### 3.5 Role model — 🔴 three-way disagreement

| Layer | Roles declared |
|---|---|
| Backend `server/db/enums.py` | `researcher`, `data_manager`, `project_manager`, `admin` |
| Vue `data/types.ts` `UserRole` | `admin`, `project_manager` (type is wrong; pages check `data_manager` at runtime) |
| Next.js `lib/api.ts` `User.role` | `admin`, `project_manager`, `researcher` (**`data_manager` missing**) |

Effects:
- A `data_manager` cannot be created or edited through the Next.js user form — the role is not
  offered.
- Any `data_manager` who logs in falls through client-side role checks.

Fix: derive one `UserRole` union from the backend enum and use it everywhere.

### 3.6 Permission enforcement — 🔴 route-level only

`middleware.ts` correctly mirrors Vue's nav guards (admin-only audit logs, edit-access admin
pages, project membership for `/projects/[projectId]/*`). But **in-page** capability checks are
absent:

- `records/page.tsx` line 124: `const [canManage, setCanManage] = useState(true) // Mock permission`
- `records/page.tsx` line 125: `isArchived` initialised `false` and never loaded

Vue computes `canManage = role in (admin, project_manager, data_manager)` and disables every
write control when `projectStore.isArchived`. Both signals need to come from context, not local
state.

### 3.7 Archived-project read-only mode — 🔴 not implemented

In Vue, `projectStore.isArchived` disables: New Model, Add Record, Edit Mode, Import, Upload,
Delete, on every relevant screen. In Next.js nothing reads archived state except the project
detail badge. An archived project is fully writable through the new UI.

### 3.8 Error handling and user feedback — 🔴 systemic

| | Vue | Next.js |
|---|---|---|
| Transport errors | `catchError` → toast with `response.data.message` | `console.error` |
| 401 handling | axios interceptor → clear auth → redirect `/login` | none client-side; middleware only catches navigations, not in-page fetches |
| Success confirmation | `showSuccess` toast on every mutation | none |
| Upload progress | `onUploadProgress` on the 1-hour-timeout upload client | n/a |
| Retry affordance | — | — |

The backend returns errors as `{"message": ...}` **or** `{"description": ...}` depending on the
service. `lib/api.ts` already handles both on mutations, but GET failures throw a bare
`statusText`, losing the server message.

### 3.9 CSRF and credentials — 🟢 aligned, one hole

`getAuthHeaders()` reads the `csrf_access_token` cookie and sets `X-CSRF-TOKEN`; every request
uses `credentials: "include"`. This matches the Vue `submission` client. **Hole:** the logout
call in `contexts/auth-context.tsx` bypasses `getAuthHeaders()`.

### 3.10 Type system — 🟡 fragmented

There is no `types/` module. Types live in three places with two `User` definitions and a
mock-data `Project` shape that the projects page manually maps API responses into (inventing
`records: 0`, empty `lead`, empty `members`). `ProjectSchema` (real) and `Project` (mock)
coexist. `lib/mock-data.ts` should not survive the migration.

### 3.11 Client state architecture — 🟡 by design, but incomplete

Vue centralised server data in Pinia stores (`record-store`, `project-store`, …) which doubled
as caches — e.g. `project-store.getProjectSchema` skips the request if
`schema.project_id === projectId`.

Next.js deliberately dropped stores for server data and fetches per page with
`useEffect` + `useCallback`. That is a reasonable modernisation, but right now it means:

- `getProjectSchema` is re-fetched on the project page, the model layout, the model detail page,
  and the records page — up to 4 identical requests per navigation.
- No request deduplication, no stale-while-revalidate, no cache invalidation after mutation.

There is no data-fetching library installed. Decide in Phase 0 (recommendation in §17.1).

### 3.12 Dashboard aggregate stats — 🟡 diverges

Vue admin dashboard calls `GET /lookup` once for global counts. Next.js loops `lookupProject`
over every project and sums client-side — N+1 requests, and it silently disagrees with the Vue
numbers because `/lookup` counts protocols and images too.

---

## 4. Data-logic work items extracted from Part I

A flat, plannable list. IDs are referenced by the phases in Part III.

| ID | Item | Phase |
|---|---|---|
| D-01 | Single `types/` module derived from backend schema; delete `lib/mock-data.ts` | 0 |
| D-02 | `UserRole` union incl. `data_manager`; propagate to user form + guards | 0 |
| D-03 | Toast provider (`sonner`) + `handleApiError` helper preserving server `message`/`description` | 0 |
| D-04 | 401 interceptor in the fetch wrapper → clear auth, redirect `/login?redirect=` | 0 |
| D-05 | Shared `apiFetch` wrapper: base URL, CSRF, credentials, error normalisation, typed response | 0 |
| D-06 | `useDebouncedValue` hook; apply to records global search + all filter inputs | 0 |
| D-07 | Data-fetching strategy: adopt SWR or TanStack Query; kill duplicate `getProjectSchema` calls | 0 |
| D-08 | `login` / `logout` into `lib/api.ts`; logout sends CSRF | 0 |
| D-09 | Capability context: `canManage`, `canEdit`, `isAdmin`, `isArchived` from auth + project | 1 |
| D-10 | `archiveProject` / `unarchiveProject` | 2 |
| D-11 | `createModel` / `updateModel` (with `override`) / `deleteModel` | 3 |
| D-12 | `getRelatedModelsRecordCount` | 3 |
| D-13 | `getRelatedRecords` | 4 |
| D-14 | `deleteRecords` (bulk) | 4 |
| D-15 | `getModelFieldStats` (`.../models/{name}/stats/{field}`) | 4 |
| D-16 | `getRecordStats` accepts arbitrary filter params | 4 |
| D-17 | `downloadRecordsTsv` (blob, `format=tsv`, `fields=`) | 5 |
| D-18 | `uploadRecordsTsv` (multipart, `map`, `referenceFields`, `behaviour`, progress) | 5 |
| D-19 | Links: list / upload / delete / download file / download zip | 6 |
| D-20 | `globalLookup` (`GET /lookup`) replacing the dashboard N+1 | 7 |
| D-21 | `getProjectAuditLogs` for the project activity feed | 8 |
| D-22 | Case-insensitive filter operators exposed in the filter UI | 10 |
| D-23 | List operators `nin` / `all` for multi-select fields | 10 |
---

# Part II — Feature parity matrix

## 5. Route parity

| Vue route | Next.js route | Status |
|---|---|---|
| `/login` | `/login` | 🟢 |
| `/unauthorized` | `/unauthorized` | 🟢 |
| `/` (Home dashboard) | `/` | 🟡 stats via N+1 |
| `/projects` | `/projects` | 🟡 record counts faked as 0 |
| `/project-form` | `/projects/new` | 🟢 better URL |
| `/projects/:projectId` | `/projects/[projectId]` | 🟡 archive + new model stubbed |
| `/projects/:projectId/:modelName` | `/projects/[projectId]/models/[modelName]` | 🟡 chart placeholder |
| `.../records` | `.../records` | 🟡 form/import/export/chart/delete stubbed |
| `.../records/edit` | *(modal instead of route)* | 🟡 deliberate change, no deep link |
| `.../protocols` | — | 🔴 nav tab 404s |
| `.../images` | — | 🔴 nav tab 404s |
| `.../upload/:type` | — | 🔴 |
| `/users` | `/admin/users` | 🟢 |
| `/audit-logs` | `/admin/audit-logs` | 🟢 |
| `/docs` | — | 🔴 |
| — | `/admin/settings` | 🟡 new, entirely static and non-functional |

Note the deliberate URL restructure: `/projects/:id/:model` → `/projects/:id/models/:model`, and
admin pages under `/admin/*`. Both are improvements; keep them. Add redirects from the old paths
if any external links or bookmarks exist.

## 6. Page-by-page parity detail

### 6.1 Dashboard `/`

| Feature | Vue | Next.js |
|---|---|---|
| Role-aware greeting + role chip | ✔ | ✔ |
| Stat cards (projects / models / records / users) | ✔ via `GET /lookup` | 🟡 via N+1 `lookupProject` |
| My Projects grid | ✔ | ✔ |
| Recent audit logs (admin) | ✔ | ✔ |
| Users preview (admin/PM) | ✔ | ✔ |
| Researcher recent activity across projects | ✔ merged + sorted | 🟡 naive merge |
| Create Project CTA gated to admin/PM | ✔ | ✔ |
| Loading state | full-page spinner | spinner |
| Error state | toast | 🔴 none |

### 6.2 Projects list `/projects`

| Feature | Vue | Next.js |
|---|---|---|
| Debounced name/description search | ✔ | ✔ |
| Active / Archived toggle | ✔ | ✔ |
| Pagination | ✔ | ✔ |
| Record counts per project | ✔ | 🔴 hardcoded 0 |
| "Use as template" (clone schema) | ✔ `UseTemplateModal` | 🔴 |
| Quick-create modal (name/version/desc only) | ✔ `ProjectFormModal` | ⚫ replaced by full `/projects/new` |
| Row → project navigation | ✔ | ✔ card click |
| Archived visual treatment | chip | badge |

### 6.3 New project `/projects/new`

| Feature | Vue | Next.js |
|---|---|---|
| Name / version / description with live uniqueness check | ✔ debounced `validateProject` | ✔ |
| Add multiple models before submit | ✔ | ✔ |
| Per-model valid/invalid indicator | ✔ | ✔ |
| Edit / delete a staged model | ✔ | ✔ |
| Model form sidebar reuse | ✔ | ✔ |
| Submit whole project incl. models | ✔ | ✔ |
| Import project from YAML/JSON | 🟡 Vue service exists but backend `draft_projects` routes were removed | ⚫ do not port |
| Multi-step wizard progress | ✔ `formStep` | 🔴 single long page |

This is the **most complete flow** in the new app.

### 6.4 Project detail `/projects/[projectId]`

| Feature | Vue | Next.js |
|---|---|---|
| Header: name, version, archived chip, description | ✔ | ✔ |
| Stat cards: models / records / protocols / images | ✔ | ✔ |
| Model list → navigate | ✔ | ✔ model cards |
| Relationship visualisation | ✔ Sankey + node click | ✔ D3 diagram + node click |
| Recent activity feed | ✔ `GET /projects/{id}/audit-logs` | 🔴 |
| Archive / Unarchive | ✔ with confirm modal | 🔴 `console.log("Archive clicked")` |
| New Model | ✔ persists via API | 🔴 opens sidebar, `console.log("Save model")` |
| Write actions disabled when archived | ✔ | 🔴 |

### 6.5 Model layout + detail

| Feature | Vue | Next.js |
|---|---|---|
| Model header with attribute count + reference chip | ✔ | ✔ |
| Tabs: Details / Records / Protocols / Images with counts | ✔ | 🟡 Protocols + Images 404 |
| Edit model (controlled vs override modes) | ✔ | 🔴 `console.log("Save model")` |
| Delete model with dependency warnings | ✔ counts records/protocols/images + dependent models | 🔴 `console.log("Delete model")` |
| Attribute list with detail popover | ✔ | ✔ |
| Reference model + child model links | ✔ | ✔ |
| Field distribution chart (date → line, select → doughnut) | ✔ | 🔴 "Chart visualization coming soon"; `fieldStats` fetched but unused |
| Download chart as PNG | ✔ | 🔴 empty handler |

### 6.6 Records `.../records`

| Feature | Vue | Next.js |
|---|---|---|
| Server-side sort (3-state) | ✔ | ✔ |
| Typed filter builder (text/select/number/date/reference) | ✔ overlay panel | ✔ popover |
| Active filter chips, removable | ✔ | ✔ |
| Clear all filters | ✔ | ✔ |
| Global keyword search | ✔ 500ms debounce | 🟡 no debounce → request per keystroke |
| Reference-ID filter with autocomplete | ✔ paginated search | 🟡 plain text input |
| Frozen ID + reference columns | ✔ | 🔴 |
| Virtual scrolling / lazy windows | ✔ | 🔴 fixed 50/page, prev-next only |
| ID-field badge in header | ✔ | ✔ |
| Row → details | ✔ sidebar | ✔ sheet |
| Add record | ✔ sidebar form with validation | 🔴 "Record form component to be implemented" |
| Inline edit mode | ✔ dedicated route, per-cell autosave | 🟡 modal, per-cell autosave — functional |
| Delete record + related-record count warning | ✔ | 🔴 button opens nothing |
| Bulk delete all records | ✔ | 🔴 |
| TSV import | ✔ column mapping, ref columns, SKIP/UPDATE, progress | 🔴 "TSV import component to be implemented" |
| TSV export | ✔ multi-model field picker, reference chain, apply-filters | 🔴 |
| Ad-hoc chart builder | ✔ | 🔴 |
| Archived / permission gating | ✔ | 🔴 hardcoded |

Records is the **largest single gap**: 8 of 20 features are missing entirely.

### 6.7 Protocols / Images / Upload

Entirely absent (🔴). Vue provides: type-scoped grid with debounced search, infinite scroll,
per-file preview via `vue-files-preview`, single download, bulk zip download, delete with
confirm, and a multi-file upload page with per-file editable name (unique, required) and
description.

### 6.8 Admin users `/admin/users`

| Feature | Vue | Next.js |
|---|---|---|
| Search by name | ✔ | ✔ |
| Table: name, role chip, project chips with +N overflow | ✔ | ✔ |
| Create / edit user | ✔ | ✔ |
| Role radio + project multi-select | ✔ | ✔ |
| PM cannot edit admins; delete is admin-only | ✔ | 🟡 partially |
| `data_manager` role option | ✔ at runtime | 🔴 absent from type + form |
| Username uniqueness check | ✔ | 🟡 `nameExists` state never validated |
| Delete confirm | ✔ | ✔ |

### 6.9 Admin audit logs `/admin/audit-logs`

| Feature | Vue | Next.js |
|---|---|---|
| Filters: document type, document id, project, user | ✔ | ✔ |
| Table / list of entries with action chips | ✔ table | ✔ cards |
| Diff viewer (previous vs new) | ✔ `AuditDiff` | ✔ `audit-diff` in sheet |
| Pagination | ✔ paginator | ✔ infinite scroll |

The closest-to-parity screen after `/projects/new`.

### 6.10 Admin settings `/admin/settings`

New in Next.js, not in Vue. Four static cards (general, security, notifications, data
management) with Save/Reset buttons that have no handlers and no backing endpoints. **Decision
required:** delete it, or hide it behind a flag until a settings API exists. Shipping a fake
settings page is worse than shipping none.

### 6.11 Documentation `/docs`

Vue has a static accordion covering project creation, models, TSV import, visualisation, and data
management. Not ported. Low effort, meaningful onboarding value.

## 7. Component parity

### 7.1 Ported and working

`app-sidebar`, `breadcrumbs`, `audit-diff`, `model-card`, `project-card`, `debounce-input`,
`model-form-sidebar`, `records-edit-modal`, `charts/model-sankey-diagram`,
`modals/user-form-modal`, `create-project-dialog`, plus 22 shadcn/ui primitives.

### 7.2 Orphaned scaffold — delete or finish

| Component | Problem |
|---|---|
| `records-table.tsx` | renders `mockRecords`; never imported |
| `create-model-dialog.tsx` | `console.log("[v0] Model creation submitted")`; superseded by `model-form-sidebar` |
| `create-record-dialog.tsx` | hardcoded mock project/model IDs; `console.log` submit |
| `project-select.tsx` | functional, never imported |
| `quick-actions.tsx` | rendered, but every dropdown item lacks an `onClick` |

### 7.3 Missing components

| Needed | Vue equivalent |
|---|---|
| Record create/edit form | `RecordFormSidebar` + `forms/RecordForm` |
| Record input cell with typed validation | `cells/RecordInputCell` |
| Reference record picker (autocomplete) | `inputs/ReferenceSelect` |
| TSV import wizard | `TSVImport` / `TSVImportModal` |
| TSV export field picker | `TSVExportModal` |
| Chart builder | `ChartCreationModal` |
| Chart renderer set (line/bar/pie/doughnut/bubble/hbar) | `charts/*` |
| Link/file card with preview | `cards/LinkDetailsCard` |
| Multi-file upload form | `pages/LinkUpload` |
| Model delete dialog with dependency counts | `ModalDeleteModal` |
| Record delete dialog with related count | `RecordDeleteModal` |
| Archive confirm dialog | `ArchiveProjectModal` |
| Use-as-template dialog | `UseTemplateModal` |
| ID format preview | `cards/IdFormatPreviewCard` |
| Controlled/override edit banner | `cards/EditOverrideCard` |
| Stat card / statistics grid | `layout/StatCard`, `StatisticsGrid` |
| Empty-state primitive | ad hoc in Vue |

### 7.4 Known component-level defects

- `app-sidebar.tsx`: footer shows hardcoded **"Dr. Alex Chen / Principal Investigator"**; the
  Profile / Preferences / Sign out dropdown items have no handlers, so **there is no way to log
  out of the new app from the UI**.
- `records-edit-modal.tsx`: uses `window.confirm` for deletes instead of an `AlertDialog`.
- `app/layout.tsx`: Geist fonts are loaded into `_geist` / `_geistMono` variables that are never
  applied to `<body>` — the font never takes effect.
- `next-themes` is installed but not mounted; `globals.css` defines a complete `.dark` token set
  that nothing can activate. Vue had a working light/dark toggle in the navbar.
- `loading.tsx` files for projects, users, audit logs, and settings all `return null`, so
  Suspense boundaries render nothing instead of skeletons.
- `eslint.config.mjs` imports `@eslint/eslintrc`, which is not in `package.json` — `npm run lint`
  will fail until it is added.
- ~13 installed dependencies are unused (`recharts`, `react-hook-form`, `zod`, `sonner`,
  `date-fns`, `vaul`, `embla-carousel-react`, `input-otp`, `react-day-picker`,
  `react-resizable-panels`, `cmdk`, `d3-sankey`, `next-themes`). Several *should* be used
  (`sonner`, `zod`, `react-hook-form`, `recharts`, `next-themes`) — the rest should be removed.
---

# Part III — Phased implementation programme

Twelve phases. Each is scoped to be independently plannable and shippable. The dependency chain
is mostly linear through Phase 4; Phases 5–8 can run in parallel once Phase 3 lands.

```
P0 Foundation ──► P1 Auth & capability ──► P2 Projects ──► P3 Models ──► P4 Records core
                                                                              │
                              ┌───────────────┬───────────────┬───────────────┤
                              ▼               ▼               ▼               ▼
                          P5 TSV         P6 Files       P7 Analytics    P8 Admin/platform
                              └───────────────┴───────────────┴───────────────┘
                                                  ▼
                                    P9 Performance ──► P10 UX polish ──► P11 Cutover
```

Effort is given in relative sizes (S ≈ under a day, M ≈ 1–3 days, L ≈ 3–5 days, XL ≈ over a week)
for a single developer familiar with the codebase.

---

## Phase 0 — Foundation and correctness primitives

**Objective:** Put the shared plumbing in place so no later phase re-invents it. Nothing
user-visible ships, but every subsequent phase depends on this.

**Effort:** M–L · **Depends on:** nothing · **Work items:** D-01 → D-08

### Scope

1. **Single type module.** Create `types/index.ts` holding `UserRole`, `User`, `ProjectSchema`,
   `ResearchModel`, `ResearchFilter`, `ResearchRecord`, `FileModelLink`, `AuditLog`, plus the
   `Action` and `DocumentType` unions mirroring `server/db/enums.py`. Move types out of
   `lib/api.ts` and `lib/auth.ts`, delete the duplicate `User`, and delete `lib/mock-data.ts`
   together with `records-table.tsx` and `create-record-dialog.tsx`.
2. **`apiFetch` wrapper** in `lib/api-client.ts`: attaches `credentials: "include"` and
   `X-CSRF-TOKEN`, normalises errors into an `ApiError` carrying `status` and the server's
   `message` or `description` (for GETs too, not just mutations), and handles `401` by clearing
   auth and redirecting to `/login?redirect=<current>`. Refactor all 19 existing functions in
   `lib/api.ts` onto it.
3. **Toast layer.** Mount `sonner`'s `<Toaster />` in `app/layout.tsx`. Add `notify.success`,
   `notify.error(err)` helpers that mirror Vue's `catchError` semantics, including the
   "session expired" message on 401.
4. **Debounce hook.** `hooks/use-debounced-value.ts`; apply immediately to the records global
   search (the per-keystroke request bug, §3.2).
5. **Data-fetching strategy.** Adopt SWR (smaller, fits this app's read patterns) with a keyed
   cache so `getProjectSchema(projectId)` resolves once per navigation instead of up to four
   times. Establish the mutation → `mutate(key)` invalidation convention.
6. **Auth calls into the data layer.** Move login and logout out of the page/context into
   `lib/api.ts`; make logout send CSRF.
7. **Housekeeping.** Add `@eslint/eslintrc`, remove the unused dependencies, apply the Geist font
   variables to `<body>`, replace the four `return null` `loading.tsx` files with real skeletons.

### Acceptance criteria

- `npm run lint` and `tsc --noEmit` pass clean.
- No file imports from `lib/mock-data.ts`; the file is gone.
- A forced 500 from any endpoint surfaces the server's message in a toast.
- An expired session on an in-page fetch redirects to `/login` with a `redirect` param.
- Navigating project → model → records issues exactly one `GET /projects/{id}/schema`.
- Typing 10 characters in the records search issues one request, not ten.

### Risks

Refactoring all call sites onto SWR at once is the largest churn in the programme. Mitigate by
introducing `apiFetch` first and landing SWR page-by-page in the same phase, starting with the
schema fetch that has the clearest duplication.

**Suggested plan doc:** `plans/P0-foundation.md`

---

## Phase 1 — Auth, roles, and capability gating

**Objective:** Make the UI tell the truth about what the current user is allowed to do.

**Effort:** M · **Depends on:** P0 · **Work items:** D-02, D-09

### Scope

1. **Fix the role union** to include `data_manager`, and surface it in the user form's role
   selector.
2. **Capability derivation.** A `usePermissions()` hook returning `isAdmin`, `isProjectManager`,
   `canEditProject(projectId)`, `canEditData(projectId)`, `canDeleteUsers`, mirroring the
   backend decorators (`project_edit_access_required` = admin or PM-with-membership;
   `project_data_edit_access_required` = admin or (PM|data_manager)-with-membership).
3. **Project context.** A `ProjectContext` provider at `app/projects/[projectId]/layout.tsx`
   supplying `project`, `schema`, `isArchived`, and the derived capabilities to all descendant
   pages. This also removes the duplicated schema fetching in the model layout and records page.
4. **Replace the hardcoded values.** Delete `canManage` and `isArchived` local state in the
   records page; consume the context. Apply the same gating to the project page and model layout.
5. **Wire the sidebar user menu.** Real name and role from `useAuth()`; Sign out calls
   `logout()`. Remove "Dr. Alex Chen".
6. **Read-only mode.** A consistent treatment for archived projects: disable write controls, show
   a persistent banner explaining why, and add tooltips on disabled buttons.

### Acceptance criteria

- A `researcher` sees no Add/Edit/Delete/Import/Upload controls anywhere.
- A `data_manager` can manage records but sees no model or project write controls.
- Opening an archived project disables every write control and shows the banner.
- A user can log out from the sidebar.
- Creating a `data_manager` through the admin user form works end to end.

**Suggested plan doc:** `plans/P1-auth-capabilities.md`

---

## Phase 2 — Project lifecycle parity

**Objective:** Close the project-level gaps: archive, unarchive, template cloning, real counts.

**Effort:** M · **Depends on:** P1 · **Work items:** D-10

### Scope

1. `archiveProject(projectId)` / `unarchiveProject(projectId)` in the API layer
   (`PATCH /projects/{id}/archive|unarchive`).
2. **Archive confirmation dialog** (port of `ArchiveProjectModal`) explaining the consequence —
   the project becomes read-only, data is retained — with an explicit confirm. Invalidate the
   project and projects-list caches on success.
3. **Replace `console.log("Archive clicked")`** on the project page.
4. **Use-as-template flow.** Port `UseTemplateModal`: fetch the source project's schema, show its
   models in a preview, then hand off to `/projects/new` pre-populated with the cloned models and
   a blank name/version. Add the entry point to project cards on `/projects`.
5. **Real record counts on the projects list.** Either call `lookupProject` per visible card
   (bounded by page size, acceptable) or add the count to the list response. Stop rendering `0`.
6. **Multi-step wizard for `/projects/new`.** Split the single long page into
   Details → Models → Review, restoring Vue's `formStep` progression with a stepper (see §21.3).

### Acceptance criteria

- Archiving a project from the UI flips the badge, disables writes, and appears in the audit log.
- Unarchiving restores write access.
- Cloning a template lands on a pre-filled `/projects/new` with a unique name enforced.
- Project cards show true record counts.

**Suggested plan doc:** `plans/P2-project-lifecycle.md`

---

## Phase 3 — Model lifecycle parity

**Objective:** Make models creatable, editable, and deletable on existing projects. This unblocks
the single most damaging stub set (`console.log("Save model")` in two places).

**Effort:** L · **Depends on:** P1 · **Work items:** D-11, D-12

### Scope

1. **API functions.** `createModel(projectId, model)`, `updateModel(projectId, modelName, model,
   override)`, `deleteModel(projectId, modelName)`, `getRelatedModelsRecordCount(projectId,
   modelName)`.
2. **Wire `model-form-sidebar` save callbacks** on the project detail page and the model layout to
   those functions, with toasts and cache invalidation. Delete the orphaned
   `create-model-dialog.tsx`.
3. **Controlled vs override editing.** Port Vue's `ModelFormMode` state machine:
   - `standalone-create` — full form
   - `standalone-edit-controlled` — safe edit: descriptions only, structure locked
   - `standalone-edit-override` — full structural edit, requires explicit opt-in
   The mode is chosen from whether the model has records or dependent models
   (`getRelatedModelsRecordCount`). Include the override warning banner (port of
   `EditOverrideCard`) listing record counts and dependent models, and pass `override: true` in
   the PUT body.
4. **Model delete dialog** (port of `ModelDeleteModal`) showing records / protocols / images
   counts and the dependent models that will cascade-delete, requiring the user to type the model
   name to confirm. The backend cascades to reference models, records, and links — the UI must say
   so unambiguously.
5. **ID format editing** with live preview (port of `IdFormatPreviewCard`), including the
   `inherit_reference_id` prefix behaviour.

### Acceptance criteria

- Creating a model on an existing project persists and appears in the model grid and nav tabs.
- Editing a model that has records defaults to controlled mode; structural fields are disabled
  until override is explicitly enabled.
- Override edit warns with accurate counts before saving.
- Deleting a model with dependents lists them and requires typed confirmation.
- No `console.log` remains in the model save paths.

### Risks

The backend `POST /projects/{id}/models` returns `201` with a `null` body (§14). Do not rely on
the response payload; refetch the schema after create.

**Suggested plan doc:** `plans/P3-model-lifecycle.md`

---

## Phase 4 — Records core parity

**Objective:** Complete the primary daily-use surface: create, delete, reference selection,
validation, and a records table that scales.

**Effort:** XL · **Depends on:** P3 · **Work items:** D-13 → D-16

### Scope

1. **Record form** (sheet) generated from `currentModel.fields`:
   - Type-appropriate inputs: text, number, date, single/multi select
   - `required` enforcement, `regex` validation with a readable message, ISO date coercion
   - ID-format fields highlighted, with a live preview of the resulting `item_id`
   - Reference selection when `reference_model` is set, via an autocomplete backed by
     `.../models/{ref}/stats/reference_id` or a paged record search (port of `ReferenceSelect`)
   - Adopt `react-hook-form` + `zod` (both already installed) with the schema derived from the
     model definition
2. **Record delete confirmation** using `getRelatedRecords` to warn "N child records in
   {model} will also be deleted" — the backend cascades deletes to records whose `reference_id`
   matches. Replace the dead delete button and the `window.confirm` in `records-edit-modal`.
3. **Bulk delete all records** for the model, behind a typed confirmation.
4. **Reference-ID filter autocomplete** replacing the plain text input.
5. **Records table scale-up.** Decide and implement the target interaction (recommendation:
   TanStack Virtual + windowed server fetches, matching Vue's capability; see §21.6). At minimum
   add page-size selection and direct page navigation.
6. **Frozen columns** for reference ID and ID-format fields on horizontal scroll.
7. **Field stats API** (`getModelFieldStats`) and filter-value pickers populated from real data
   rather than only the static `choices` array.

### Acceptance criteria

- A record can be created from the UI with all field types, validation, and reference selection.
- Attempting to violate a `regex` or omit a required field blocks submission with a clear message.
- Deleting a parent record states how many children will be removed.
- The table remains responsive on a model with 50k+ records.
- Every mutation shows a toast and refreshes the table.

### Risks

`item_id` is generated server-side from `id_format` values; the client preview must match
`helpers/schema.create_item_id` exactly (including the `reference_id` prefix when
`inherit_reference_id` is set) or users will be surprised. Treat the preview as advisory and
always display the server-returned ID after creation.

**Suggested plan doc:** `plans/P4-records-core.md`

---

## Phase 5 — TSV import and export

**Objective:** Restore bulk data movement — the feature that makes the product usable for real
lab workflows.

**Effort:** L · **Depends on:** P4 · **Work items:** D-17, D-18

### Scope

1. **Import wizard** (port of `TSVImport`), as a multi-step sheet:
   - Step 1: file drop, parse the header client-side
   - Step 2: auto-map columns to model fields (exact, then case-insensitive partial match, as Vue
     does), with manual override per field and required-field indicators
   - Step 3: reference columns — ordered multi-select composing the composite reference ID, when
     the model has a `reference_model`
   - Step 4: conflict behaviour — `SKIP` or `UPDATE`
   - Step 5: upload with a progress bar (`XMLHttpRequest` or `fetch` with a stream reader; the Vue
     client allowed a 1-hour timeout), then a result summary parsed from
     `"Created: N, Skipped: M, Updated: K"`
   - Pre-flight validation: warn on unmapped required fields and on rows that will fail `regex`
2. **`uploadRecordsTsv`** as multipart: `file`, `map` (JSON string), `referenceFields` (JSON
   string array), `behaviour`.
3. **Export modal** (port of `TSVExportModal`): a tab per model in the reference chain, checkbox
   field selection with Current Only / All Fields shortcuts, dot-notation paths for reference
   fields, and an "apply current filters" toggle that forwards the active record filters.
4. **`downloadRecordsTsv`** hitting `GET .../records?format=tsv&fields=...` as a blob, saved as
   `{modelName}_report.tsv`.
5. **TSV utilities** ported from `composables/tsvUtils.ts`: `readTsvHeader`, `getColumnValues`,
   `parseTSV`, `generateTSV`, `validateTSVHeaders`. `getColumnValues` is also needed by the model
   form's "import select options from a TSV column" feature.

### Acceptance criteria

- Importing a 10k-row TSV shows real progress and reports created/skipped/updated counts.
- `UPDATE` behaviour updates matching records rather than erroring.
- A model with a reference model refuses to import until reference columns are chosen.
- Export with filters applied produces exactly the filtered rows and the selected columns,
  including reference-chain fields.

**Suggested plan doc:** `plans/P5-tsv.md`

---

## Phase 6 — Files: protocols, images, analysis

**Objective:** Build the two 404ing routes and the upload flow. This is the largest wholly
missing area — zero of five endpoints are implemented.

**Effort:** L · **Depends on:** P1 · **Work items:** D-19

### Scope

1. **API functions:** `getModelLinks(projectId, modelName, { type, filter, offset, limit,
   sort_* })`, `uploadLinks(projectId, modelName, files, metadata)`,
   `deleteLink(projectId, modelName, type, name)`, `downloadFile(hash)`,
   `downloadLinksZip(projectId, modelName, type)`.
2. **Routes:** `app/projects/[projectId]/models/[modelName]/protocols/page.tsx` and
   `.../images/page.tsx`, sharing one `LinksView` component parameterised by type. This makes the
   existing nav tabs work.
3. **Upload route** `.../upload/[type]/page.tsx`: multi-file picker, per-file card with preview,
   editable name (required, unique within type), and description. Validate uniqueness client-side
   before submit since the backend enforces `(project_id, model_name, name, type)` uniqueness.
4. **Link grid:** debounced search, infinite scroll or paged, per-card download and delete
   (with confirm), and a bulk "Download all as zip" action.
5. **Preview.** Vue used `vue-files-preview`. For React, render images inline in a dialog and
   PDFs in an `<iframe>`; offer download for everything else. Do not block the phase on exotic
   formats.
6. **Analysis type.** The backend `LinkType` enum supports `analysis` in addition to `images` and
   `protocols`, and Vue never exposed it. **Decision:** expose it as a third tab now, or leave it
   out (see §24).

### Acceptance criteria

- Protocols and Images tabs load real data; neither 404s.
- Uploading three files with names and descriptions succeeds and the grid reflects them.
- Duplicate names are rejected before the request is sent.
- Single download and zip download both work.
- Delete requires confirmation and updates counts in the nav tabs.

**Suggested plan doc:** `plans/P6-files-links.md`

---

## Phase 7 — Analytics, charts, and visualisation

**Objective:** Restore the analytical layer — currently a "coming soon" placeholder.

**Effort:** M–L · **Depends on:** P4 · **Work items:** D-15, D-16, D-20

### Scope

1. **Chart library decision.** `recharts` is already installed and is the natural fit for
   React + shadcn (which ships a `chart` primitive wrapping it). Use it rather than porting
   Chart.js.
2. **Model field distribution** on the model detail page: field selector, line chart for `date`
   fields (monthly aggregation, port `useDateChart`), doughnut/bar for `select` fields. Consume
   the already-fetched-but-unused `fieldStats`, plus the new
   `.../models/{name}/stats/{field}` endpoint.
3. **Export chart as PNG** — replace the empty `onClick`.
4. **Ad-hoc chart builder** (port of `ChartCreationModal`) on the records page: choose field,
   chart type, and whether to respect active filters; render one or more chart cards.
5. **Dashboard stats via `GET /lookup`**, removing the N+1 loop and aligning the numbers with the
   Vue dashboard.
6. **Relationship visualisation.** `charts/model-sankey-diagram.tsx` is a force-directed diagram
   despite the name. Either rename it or implement a true Sankey with the installed `d3-sankey`.
   Vue also had `ModelTreeView` and `ModelRelationshipGraph` — consider a view toggle
   (graph / tree) on the project page.

### Acceptance criteria

- Selecting a date field renders a monthly trend; selecting a select field renders a distribution.
- The chart PNG downloads.
- Dashboard counts match `GET /lookup` exactly and issue one request.
- The chart builder respects active record filters when asked to.

**Suggested plan doc:** `plans/P7-analytics.md`

---

## Phase 8 — Admin and platform surfaces

**Objective:** Finish the peripheral screens and the global shell.

**Effort:** M · **Depends on:** P1 · **Work items:** D-21

### Scope

1. **Project activity feed** using `getProjectAuditLogs` (`GET /projects/{id}/audit-logs`), which
   is project-access-gated and therefore usable by non-admins — unlike the global endpoint the
   page would otherwise need. Note the Vue bug worth not porting: it passed `projectId` and
   `sortOrder` where the API expects `project_id` and `sort_order`, so project filtering was
   silently ineffective.
2. **Settings page decision.** Delete `/admin/settings`, or keep it behind a feature flag with an
   explicit "not yet functional" state. Do not ship non-functional Save buttons.
3. **Documentation page** `/docs`: port the Vue accordion content (project creation, models, TSV
   import, visualisation, data management). Consider MDX so it is maintainable.
4. **Theme toggle.** Mount `next-themes`, add a toggle to the sidebar or header, and verify the
   `.dark` token set in `globals.css` renders correctly across all screens.
5. **User form hardening:** implement the unimplemented `nameExists` check against
   `GET /users/{name}`; enforce "PM cannot edit or create admins" consistently.
6. **Audit log usability:** action-type filter (the backend accepts `action`), date-range filter,
   and a link from each entry to the referenced document.

### Acceptance criteria

- A non-admin project member sees a working activity feed on the project page.
- The theme toggle persists across reloads and no screen has unreadable contrast in dark mode.
- `/admin/settings` either works, is clearly marked unavailable, or is gone.
- `/docs` is reachable from the sidebar.

**Suggested plan doc:** `plans/P8-admin-platform.md`

---

## Phase 9 — Performance and rendering strategy

**Objective:** Exploit the App Router properly. Today every page is `"use client"` with
`useEffect` fetching, which is Vue's SPA model transplanted into Next.js — it gives up the main
architectural benefit of the migration.

**Effort:** L · **Depends on:** P4 (stable data layer)

### Scope

1. **Server-render the read-heavy shells.** Project detail, model detail, and the admin pages can
   fetch their initial data in server components (forwarding cookies) and hydrate only the
   interactive islands. Keep the records table client-side.
2. **Streaming and Suspense.** Real skeletons in every `loading.tsx`; stream the dashboard so
   stat cards and the project grid appear independently rather than behind one page-level spinner.
3. **Request deduplication and caching.** With SWR from P0, add explicit revalidation keys and
   mutation-driven invalidation. Cache `getProjectSchema` per project for the navigation session —
   it is the single most re-fetched call.
4. **Table virtualisation** if not already completed in P4.
5. **Bundle hygiene.** Remove the unused dependencies; lazy-load D3, recharts, the TSV wizard, and
   the chart builder via `next/dynamic`.
6. **Error boundaries.** `error.tsx` at the app, projects, and model levels with a retry action —
   there are none today.
7. **`not-found.tsx`** for unknown projects and models. The records page currently renders a bare
   "Model not found" paragraph.

### Acceptance criteria

- Lighthouse LCP under 2.5s on the dashboard and project detail against a realistic dataset.
- No page shows a blank white area during navigation.
- Throwing an error inside any page renders a recoverable boundary, not a crash.
- Initial JS for the dashboard drops measurably after dependency pruning.

**Suggested plan doc:** `plans/P9-performance.md`

---

## Phase 10 — UX polish, accessibility, and consistency

**Objective:** Apply Part IV and V proposals, and clear the accessibility debt that comes with
hand-rolled table controls.

**Effort:** L · **Depends on:** P4–P8 · **Work items:** D-22, D-23

### Scope

1. Implement the cross-cutting systems in §22: empty states, skeletons, confirm-dialog patterns,
   toast conventions, keyboard shortcuts, breadcrumb rules.
2. Case-insensitive filter operators (D-22) and list operators `nin` / `all` (D-23).
3. **Accessibility pass:** the records table headers are `<button>`s inside `<th>` without
   `aria-sort`; filter chips use bare `<button>` without labels; dialogs need focus trapping
   verification; all icon-only buttons need accessible names. Check contrast in both themes.
4. **Responsive pass.** Vue had a `useBreakpoints` composable driving layout decisions. Next.js
   has only `useIsMobile` (767px). The records table, model form sidebar, and TSV wizard all need
   deliberate small-screen behaviour.
5. **Copy pass.** Replace generic strings ("Failed to fetch records") with actionable ones.
   Field labels currently render raw `field.key` — show a humanised label with the key as
   secondary text.
6. **Loading/disabled affordances.** Every mutation button needs a pending state; every disabled
   control needs a tooltip explaining why.

**Suggested plan doc:** `plans/P10-ux-polish.md`

---

## Phase 11 — Parity verification and cutover

**Objective:** Prove equivalence, then retire `client/`.

**Effort:** M · **Depends on:** all

### Scope

1. **Parity test matrix** derived from Part II: for each of the ~120 feature rows, a manual or
   automated check against the same dataset in both apps.
2. **Contract tests** against a seeded backend for every function in `lib/api.ts` — this is the
   guard against silently drifting from the Flask contract.
3. **E2E happy paths** (Playwright) for the nine flows in §12: login, project create, model
   create, record create, record edit, TSV import, TSV export, file upload, user admin.
4. **Role matrix testing:** run the core flows as `admin`, `project_manager`, `data_manager`, and
   `researcher`; verify no write affordance leaks.
5. **Deployment.** Confirm `API_PROXY_TARGET` for each environment, cookie `SameSite`/`Secure`
   behaviour behind the proxy (the backend switches on `FLASK_ENV`), and base-path handling — the
   Vue app supported `VITE_BASE_PATH` subpath deployment via `subpath.template` and
   `root.template`; confirm whether Next.js must support the same subpath.
6. **Redirects** from legacy Vue URLs (`/projects/:id/:model`, `/users`, `/audit-logs`) to the new
   structure.
7. **Decommission.** Remove `client/` from the build, CI, and `docker-compose`, and archive the
   superseded planning docs (`REFACTOR_SUMMARY.md`, `USER_FLOW_*.md`, `UX_COMPARISON.md`).

### Acceptance criteria

- Every 🔴 and 🟡 row in Part II is either 🟢 or explicitly recorded as ⚫ dropped with a reason.
- All four roles verified against the flow matrix.
- `client/` no longer builds or deploys.

**Suggested plan doc:** `plans/P11-cutover.md`

---

## 8. Phase summary

| Phase | Title | Effort | Blocks | Primary risk |
|---|---|---|---|---|
| 0 | Foundation | M–L | everything | large refactor churn |
| 1 | Auth & capabilities | M | 2,3,6,8 | role semantics must match backend decorators |
| 2 | Project lifecycle | M | — | template clone UX |
| 3 | Model lifecycle | L | 4 | override/cascade semantics |
| 4 | Records core | XL | 5,7 | `item_id` preview fidelity; table scale |
| 5 | TSV | L | — | upload progress; mapping correctness |
| 6 | Files | L | — | preview formats |
| 7 | Analytics | M–L | — | chart library swap |
| 8 | Admin & platform | M | — | settings decision |
| 9 | Performance | L | — | server/client boundary rework |
| 10 | UX polish | L | — | scope creep |
| 11 | Cutover | M | — | subpath deployment parity |

**Critical path:** 0 → 1 → 3 → 4 → 5. Phases 6, 7, 8 are parallelisable after Phase 1/4.
---

# Part IV — UI/UX proposals, screen by screen

Each proposal is written so it can be picked up independently. Priority: **P1** = fixes a real
usability failure, **P2** = meaningful improvement, **P3** = polish.

## 20. Global shell

### 20.1 Sidebar (`components/app-sidebar.tsx`) — P1

**Problems:** hardcoded fake user; no logout; flat nav that ignores where the user is; no project
context once you are deep in a model.

**Proposals:**
- Real user identity and role badge; working Profile / Sign out.
- **Contextual project section:** when inside `/projects/[projectId]/*`, show a collapsible tree of
  that project's models with record counts, so moving between models does not require going back
  up to the project page. This is the single biggest navigation win available — Vue forced the same
  round trip.
- A project switcher at the top of that section (`project-select.tsx` already exists, unused).
- Collapse to icon-rail on narrow screens, persisting via the existing `sidebar_state` cookie.
- Group admin items under a visually distinct "Administration" heading, hidden entirely for
  non-privileged roles rather than shown-then-403'd.

### 20.2 Header and breadcrumbs — P2

- Breadcrumbs are currently only in the model layout. Put them in a global header for every page
  below the top level, with the project name (not the `project_id`) as the label.
- Add a **global command palette** (`cmdk` is installed, unused): jump to project, jump to model,
  search records by ID, run actions like "New record". For a data-entry-heavy tool this replaces a
  lot of clicking.
- Persist an "archived" indicator in the header while browsing an archived project, not just on the
  project page.

### 20.3 Theme — P2

Mount `next-themes` with a system/light/dark toggle. The token set already exists; this is
half a day of work for a visible quality signal, and it is a regression against Vue today.

### 20.4 Feedback conventions — P1

Establish once (Phase 0) and use everywhere:
- Success toast for every mutation, naming the object ("Model `plate` created").
- Error toast carrying the server message, with a retry action where retry is safe.
- Optimistic UI only for cell-level record edits (where Vue also did it); everywhere else, pending
  button state.
- Inline validation errors, never toasts, for form field problems.

---

## 21. Page-level proposals

### 21.1 Dashboard `/` — P2

**Problems:** the stat cards are decorative — they do not link anywhere; the layout is identical
for all roles apart from which widgets appear; nothing tells a returning user what changed since
last time.

**Proposals:**
- Make every stat card a link (Projects → `/projects`, Users → `/admin/users`).
- **Continue where you left off:** a row of the last 3–5 models the user touched, taken from their
  own audit-log entries, linking straight to the records table. For a lab tool, "get me back into
  the table I was typing in" is the dominant intent.
- Merge the three role-specific widgets into one **Activity** panel that changes scope by role
  (global for admin, project-scoped for others) rather than three different components.
- Replace the full-page spinner with per-card skeletons so the shell appears immediately.
- Empty state for a brand-new user: a short "create your first project" path rather than empty
  cards.

### 21.2 Projects list `/projects` — P2

**Problems:** cards show fabricated `0` record counts; no sort; archived/active is a binary toggle
that hides rather than de-emphasises; no way to act on a project without opening it.

**Proposals:**
- Real counts (Phase 2), and show models/records/protocols/images as small inline metrics on each
  card.
- **View toggle: cards ↔ table.** Cards are good for browsing 10 projects; a table is better for 100.
  Vue used a table; the new app uses cards. Offer both, remember the choice.
- Sort by name, created date, and record count.
- Per-card overflow menu: Open, Use as template, Archive — so common actions do not require
  navigation.
- Show archived projects inline with a muted treatment and a filter chip, rather than a separate
  mode, so users stop losing track of them.
- Search should also match `project_id` and version, and the placeholder should say so.

### 21.3 New project `/projects/new` — P2

**Problems:** one long scrolling page holding project details plus an unbounded model list; no
sense of progress; the model list gives no structural overview.

**Proposals:**
- **Three-step stepper:** Details → Models → Review, with validation gating each step (restores
  Vue's `formStep`).
- On the Models step, show a live **relationship preview** (the same diagram used on the project
  page) as models are added, so reference chains are visible before creation. This is where
  mistakes are cheap to fix and expensive later — models cannot be restructured freely once records
  exist.
- Duplicate-a-model action, since sibling models often share most fields.
- Review step: a full summary with per-model field counts, ID format previews, and the exact
  `project_id` that will be created.
- Inline the uniqueness check result next to the name field with a clear "`name_version` is
  available / taken" message rather than a separate alert block.
- Warn before navigating away with unsaved work.

### 21.4 Project detail `/projects/[projectId]` — P2

**Problems:** the relationship diagram and the model grid duplicate each other without connecting;
stat cards are not actionable; no activity feed.

**Proposals:**
- Make the diagram and the grid one linked view: hovering a node highlights the card, clicking
  either navigates. Add a **graph / tree / list** view toggle (Vue had all three components).
- Stat cards link to the relevant surfaces.
- Activity feed (Phase 8) with per-entry links to the affected document.
- **Per-model quick actions** on each card: Records, Add record, Import, Protocols — so the common
  path skips the model detail page entirely.
- Archived projects: a full-width banner with the unarchive action for those permitted, instead of
  a small chip.
- Empty state (no models yet) that explains what a model is and offers the create action.

### 21.5 Model detail — P1

**Problems:** the primary content is a "Chart visualization coming soon" placeholder; attributes
are a plain list with popovers, which hides the information users most need when composing filters
or imports; ID format is not shown at all.

**Proposals:**
- Replace the placeholder with the real distribution chart (Phase 7).
- **Attributes as a table**, not a list: key, type, required, ID-part, choices, regex, description.
  This is reference material — it should be scannable and copyable, not behind popovers.
- Show the **ID format** explicitly as a formula (`{plate}_{well}_{replicate}`) with an example
  value, and mark the constituent fields in the attributes table.
- Show the reference relationship as a small inline diagram (parent → this → children) with counts.
- A **"Copy TSV header"** action producing the exact tab-separated header for a valid import. This
  removes the most common import failure — guessing column names.
- Surface record/protocol/image counts with direct links.

### 21.6 Records `.../records` — P1, highest impact

This is where users spend their time, and it currently has the largest gap.

**Problems:**
- Search fires a request per keystroke (§3.2)
- Fixed 50 rows, Previous/Next only — no page size, no jump, no continuous scroll
- No frozen columns, so wide models lose their ID context on horizontal scroll
- Add record, import, export, chart, and delete are all non-functional
- Write controls are visible to users who cannot write, and on archived projects
- Reference-ID filtering is a blind text box
- No column visibility control — a 20-field model is unreadable

**Proposals (in priority order):**
1. Debounce search to 400ms and show a subtle in-input spinner while fetching.
2. **Virtualised infinite table** with windowed server fetches, sticky header, and frozen
   reference/ID columns — matching Vue's capability. Keep a visible total count and a
   "jump to row / page" affordance for orientation.
3. **Column visibility + reordering**, persisted per model in `localStorage`. Default to showing
   ID fields, reference, and the first few attributes.
4. **Density toggle** (comfortable / compact). Compact matters for data review.
5. **Unify view and edit.** Vue split them across a route (`/records/edit`) and the new app across a
   modal — both force a context switch. Better: keep one table and make editability a toggle on the
   same view, so filters, sort, scroll position, and column layout survive the switch. If the modal
   stays, at minimum inherit the current filters and sort into it.
6. **Filter UX:** move from "select a field, then configure, then Apply" to clicking a column header
   to filter that column directly, with the operator inline. Show active filters as chips that are
   clickable to edit, not only removable. Add case-insensitive as the default text behaviour.
7. **Row selection with a bulk action bar** (delete selected, export selected) — the backend only
   offers delete-all today, so selected-delete means N requests; scope deliberately.
8. **Keyboard navigation** in edit mode: arrow keys between cells, Enter to commit, Tab to advance,
   Escape to revert. This is table-stakes for bulk data entry and Vue did not have it either — a
   genuine improvement opportunity.
9. **Save-state clarity** for autosaved cells: pending / saved / failed per cell, with a retry
   affordance. Silent autosave failures are the worst outcome in a lab record system.
10. Empty states that distinguish "this model has no records yet" (offer Add / Import) from "no
    records match your filters" (offer Clear filters).

### 21.7 TSV import — P1 (once built)

- Multi-step sheet with a visible stepper, not one dense form.
- **Preview the first 5 rows mapped into model fields** before uploading, so mapping errors are
  caught before the request. Vue did not do this.
- Flag unmapped required fields and rows that will fail `regex` or `select` constraints up front,
  with a count ("12 of 4,300 rows will be skipped").
- Explain `SKIP` vs `UPDATE` in plain language at the point of choice, not as bare enum labels.
- Real progress bar with a cancel action, then a result summary with counts and, ideally, a
  downloadable list of skipped rows.
- Remember the last mapping per model, so repeat imports of the same instrument export are
  one click.

### 21.8 TSV export — P2 (once built)

- Show a **column preview** of the resulting file.
- Show the row count that will be exported, and make the "apply current filters" toggle state
  obvious with the active filter summary next to it.
- Preset field sets ("ID fields only", "everything", "last used").
- Reference-chain fields grouped under a labelled section with their dot-notation path visible.

### 21.9 Protocols / Images — P2 (once built)

- Gallery grid for images with lightbox navigation between them; list view for protocols with type
  icons, size, and uploader.
- Drag-and-drop upload directly onto the grid, not only via a separate upload route.
- Show which record or model a file relates to, and the uploader plus date, on every card.
- Bulk select for zip download of a subset, not only "all".
- Upload flow: per-file inline validation for the unique-name constraint, with the conflict named.

### 21.10 Admin users — P2

- Add the missing `data_manager` role, with a one-line description of each role's capabilities in
  the form. Roles are the most misunderstood part of this system; explain them at the point of
  choice.
- Show project assignment as a searchable multi-select with counts, and warn when creating a
  `project_manager` with no projects assigned (they will be able to do nothing).
- Live username-availability check.
- Never render a password field on edit without an explicit "change password" toggle.
- Sort by role and by project count.

### 21.11 Admin audit logs — P2

- Add action-type and date-range filters (both supported by the backend).
- Make each entry link to the affected document.
- Collapse repeated same-user same-action bursts into a single expandable group — bulk imports
  otherwise flood the feed.
- Keep the diff view, but default to showing only changed keys with an expander for the full object.

### 21.12 Login — P3

- Preserve and honour the `redirect` parameter (already partly present) so deep links survive
  authentication.
- Show a specific message for bad credentials versus server unreachable — currently both look the
  same.
- Caps-lock warning and a show/hide password toggle (Vue had the toggle).

### 21.13 Settings — decision required

Either implement against a real endpoint or remove. See §24.

### 21.14 Docs `/docs` — P3

Port the Vue content as MDX, add a search box, and link to it from the sidebar and from empty
states (e.g. "What is a model?" from the project empty state).

---

# Part V — Cross-cutting UX systems

Build these once, in Phase 0 or Phase 10, and use them everywhere. Half the inconsistency in both
apps comes from not having them.

## 22.1 Empty-state primitive

Props: icon, title, description, primary action, secondary action. Three variants that must be
visually distinct because they need different responses:
- **No data yet** → offer creation
- **No results for filters** → offer clearing
- **No permission** → explain who to ask

Currently the records page conflates the first two.

## 22.2 Skeleton system

One skeleton per layout archetype (stat grid, card grid, table, detail panel) so `loading.tsx` files
and Suspense boundaries are one-liners. Replaces the four `return null` files and the full-page
spinners.

## 22.3 Destructive-action dialog

One component with an escalating confirmation level:
- **Level 1** — simple confirm (delete a record with no children)
- **Level 2** — confirm with an itemised consequence list (delete a record with N children;
  archive a project)
- **Level 3** — type-the-name-to-confirm (delete a model with dependents; bulk delete all records)

This encodes the cascade semantics the backend actually implements (record delete cascades to
children; model delete cascades to reference models, records, and links) so users are never
surprised. Replaces `window.confirm` in `records-edit-modal`.

## 22.4 Filter system

A reusable, typed filter builder shared by records, links, audit logs, users, and projects:
- Type-driven operator sets (text / number / date / select / reference)
- Case-insensitive text matching by default, with an exact-match option
- Chips that are editable, not just removable
- URL-synchronised filter state so a filtered view is shareable and survives reload — neither app
  does this today, and it is a frequent real-world need ("here's the view I'm looking at")

## 22.5 Toast and error conventions

See §20.4. Centralise the mapping from `ApiError` to user-facing copy so backend quirks (some
services return `message`, some `description`) never leak.

## 22.6 Permission-aware controls

A `<Gated>` wrapper or `useCan()` hook so write controls are consistently either hidden (when the
role can never do this) or disabled-with-tooltip (when the reason is contextual, e.g. archived).
Mixing the two arbitrarily is what makes permission UIs feel broken.

## 22.7 Keyboard shortcuts

- `Cmd/Ctrl+K` command palette
- `/` focus search on any list page
- `n` new (context-appropriate)
- `e` toggle edit mode on the records table
- Arrow/Tab/Enter/Escape cell navigation in edit mode
- `?` shortcut help

Neither app has any shortcuts today. For a data-entry tool this is a disproportionate win.

## 22.8 Responsive strategy

Define three targets and check every screen against them: wide desktop (primary, lab workstation),
laptop, and tablet. Phones are not a realistic target for the records table — decide explicitly
whether to offer a reduced read-only view or block it with a message rather than shipping something
unusable.

## 22.9 Naming and labels

- Show model and field names as humanised labels with the raw key as secondary text, since the keys
  are what TSV imports and filters need.
- Never show `project_id` where a project name is available; show the ID as secondary metadata.
- Use consistent vocabulary throughout: the backend says "model", "record", "field", "link";
  Vue variously said "attribute" and "field". Pick one per concept and put it in a glossary
  (§25).

---

# Part VI — Risks, quirks, and open decisions

## 23. Backend quirks to design around

These are real behaviours found in `server/`. The frontend must accommodate them; some are worth
fixing in the backend instead — flagged where so.

| # | Quirk | Frontend impact | Recommendation |
|---|---|---|---|
| 1 | `POST /projects/{id}/models` returns `201` with a `null` body | Cannot read back the created model | Refetch the schema after create |
| 2 | `GET .../related_models_count` returns **201**, not 200 | `response.ok` still true, so harmless — but do not check `status === 200` | Accept 2xx; fix backend when convenient |
| 3 | `GET /projects/{id}/{model}/stats/{field}` queries `project=` instead of `project_id=` | Legacy stats path is likely broken | Use `.../models/{name}/stats/{field}`; do not port the legacy path |
| 4 | `PUT .../fields/{key}/description` logic is inverted (404s when the field exists) | Unusable | Fix backend before building any UI on it |
| 5 | `POST .../records/{id}/related_records` duplicates record-create and ignores the path ID | Confusing API | Do not use; create children via the normal record endpoint with `reference_id` |
| 6 | Link `DELETE` uses `project_access_required`, not the data-edit decorator | Any project member, including researchers, can delete files | **Backend fix** — the UI cannot safely gate what the API permits |
| 7 | `GET /projects` returns **all** projects to any authenticated user | A non-admin could enumerate projects | UI already routes non-admins to `/users/{name}/projects`; **backend fix** recommended |
| 8 | Nine endpoints are entirely unauthenticated, including `/lookup`, project schema, and all stats | Schema and counts are publicly readable | **Backend fix**; do not build features that depend on this being intentional |
| 9 | Passwords are stored and compared in plain text | — | **Backend fix**, out of migration scope but must be recorded |
| 10 | No token refresh; 10-day JWT expiry | Sessions die abruptly mid-work | Handle 401 gracefully everywhere (P0), preserve unsaved form state on redirect |
| 11 | Error bodies use `message` or `description` inconsistently | Error copy leaks or goes missing | Normalise in `apiFetch` |
| 12 | `lims-schema.yaml` (OpenAPI) is outdated — wrong field names, missing routes | Misleading as a contract source | Regenerate or delete; use the Flask source as truth |

## 24. Open decisions

Resolve these before the phase that depends on them.

| # | Decision | Options | Needed by |
|---|---|---|---|
| 1 | Data-fetching library | SWR (recommended, light) / TanStack Query (more features) / plain fetch + context | P0 |
| 2 | Records edit interaction | unified toggle on one table (recommended) / keep modal / restore a dedicated route | P4 |
| 3 | Records pagination model | virtualised infinite (recommended, matches Vue) / classic paging with page-size control | P4 |
| 4 | Chart library | recharts (recommended, installed, shadcn-native) / port Chart.js | P7 |
| 5 | `/admin/settings` | delete (recommended until an API exists) / flag it off / build a settings endpoint | P8 |
| 6 | Expose `analysis` link type | yes, third tab / no, keep parity with Vue | P6 |
| 7 | Form library | react-hook-form + zod (recommended, both installed) / hand-rolled | P4 |
| 8 | Subpath deployment | must Next.js support `basePath` like the Vue `subpath.template` build? | P11 |
| 9 | Project quick-create | keep only the full `/projects/new` wizard (recommended) / also port the Vue quick-create modal | P2 |
| 10 | Legacy URL redirects | needed, or is the Vue app's URL space disposable? | P11 |
| 11 | Backend fixes in scope | fix quirks 6, 7, 8 as part of this programme, or track separately? | P1 |
| 12 | Bulk record delete | expose the backend's delete-all only, or add selected-delete as N requests? | P4 |

## 25. Glossary — settle the vocabulary

| Backend term | Use in UI | Do not use |
|---|---|---|
| `ResearchProject` | Project | Study |
| `ResearchModel` | Model | Schema, entity, table |
| `fields[]` entry | Field | Attribute, column, filter |
| `ResearchItem` | Record | Item, row, entry |
| `id_format` | Identifier format | ID mapping, key format |
| `reference_model` | Parent model | Reference, ref |
| `reference_id` | Parent record | Ref ID |
| `FileLink` (`protocols`/`images`/`analysis`) | File | Link, attachment |
| `AuditLog` | Activity / Audit entry | Log, history |

Note the Vue app used "attribute" and "field" interchangeably for the same concept, and
"filter" as the *type name* for a field definition (`ResearchFilter`) while also meaning a query
filter. Do not carry that ambiguity forward.

## 26. Metrics for "done"

| Dimension | Target |
|---|---|
| API coverage | 100% of endpoints the UI needs, verified by contract tests |
| Feature parity | zero 🔴 rows in Part II; every ⚫ has a recorded reason |
| Mock data | zero references; `lib/mock-data.ts` deleted |
| Stub handlers | zero `console.log`-only handlers; zero "to be implemented" strings |
| Role correctness | all four roles verified against the flow matrix |
| Error handling | every mutation path has a success and failure user-visible outcome |
| Accessibility | keyboard-navigable tables and dialogs; `aria-sort` on sortable headers; no icon-only button without a name |
| Performance | responsive on a 50k-record model; LCP under 2.5s on the main screens |
| Dead code | orphaned scaffold components and unused dependencies removed |
