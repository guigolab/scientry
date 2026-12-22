# Workstream D — Files/links, analytics, admin/platform (Phases 6–8)

**Audit date:** 2026-08-16  
**Scope:** Final migration parity check against `NEXTJS_MIGRATION_MASTER_PLAN.md` Phases 6–8 and Part II §§5–6.7–6.11, 6.1 (dashboard lookup), 6.4–6.5 (activity / charts / viz).  
**Method:** Static code review only (no live browser / multi-role session). Runtime upload/download/zip and dark-mode contrast were not re-exercised.  
**Legend:** 🟢 meets criterion · 🟡 partial / caveat · 🔴 missing or broken · ⚫ intentionally out of scope (with reason)

---

## Executive summary

Phases 6–8 are **substantially complete** against their acceptance criteria. Protocols/images routes and upload exist with permission + archived gating; link grid covers search, download, zip, delete-with-confirm, and nav-count refresh; charts (trend/distribution/PNG + filter-aware builder) and dashboard `GET /lookup` are wired; relationship graph/tree + activity feed + `/docs` + theme toggle + user-form/`data_manager`/`nameExists` + audit filters are present. `/admin/settings` has no page (empty dir remnant only) — correctly dropped pending a settings API.

Residual yellows are mostly **verification depth** (live sessions / contrast) or **best-effort deep links** on audit entries — not missing surfaces.

---

## Phase 6 — Files: protocols, images, analysis

### Acceptance criteria (master plan §Phase 6)

| Criterion | Status | Evidence |
|---|---|---|
| Protocols / Images tabs load real data; neither 404s | 🟢 | Routes: `app/.../protocols/page.tsx:5-6`, `app/.../images/page.tsx:5-6` → shared `LinksView`. Nav tabs with counts: `layout.tsx:119-124`, `286-288`. Fetch: `links-view.tsx:137-142` → `getModelLinks` `lib/api.ts:659-681`. |
| Upload multi-file with names/descriptions | 🟢 | Upload route `upload/[type]/page.tsx:10-18` → `LinkUploadView`. Submit builds metadata + files: `link-upload-view.tsx:169-178` → `uploadLinks` `lib/api.ts:698-759`. |
| Duplicate names rejected before request | 🟢 | Client checks required / batch / existing: `link-upload-view.tsx:141-150`, existing capped at 5000 with backend uniqueness noted: `74-77`. Submit blocked via `hasErrors`: `163-164`, `352`. |
| Single download + zip download | 🟢 | Per-card: `links-view.tsx:170-178` → `downloadFile` `api.ts:811-812`. Zip: `181-190` → `downloadLinksZip` `api.ts:820-828`. UI: `258-268`, `368-379`. |
| Delete requires confirmation; updates nav counts | 🟢 | Confirm dialog: `links-view.tsx:193-211`, `481-513`. After delete `refresh()` mutates `modelStatsKey`: `162-167` (layout subscribes at `layout.tsx:55-57`). |
| Upload gated (permission + archived) | 🟢 | No `canEditData` → permission empty state: `link-upload-view.tsx:190-213`. Upload button `Gated` on archived: `351-356`. Grid Upload/Delete gated: `links-view.tsx:270-275`, `381-393`. Shortcut only when editable: `104-109`. |
| Analysis type decision | ⚫ | **Deliberately not exposed as nav tab** (Vue parity / master plan decision #6). Comment: `upload/[type]/page.tsx:6-8` — only `protocols`/`images` uploadable. Type still in `types/index.ts` / API for future use. |

### Part II §6.7 (was “entirely absent”)

| Feature | Status | Notes |
|---|---|---|
| Type-scoped grid + debounced search | 🟢 | `links-view.tsx:122`, `248-255` |
| Pagination | 🟢 | Paged (not infinite): `400-441` |
| Preview (image / PDF iframe) | 🟢 | `447-478` |
| Download / zip / delete | 🟢 | As above |
| Multi-file upload + editable name/desc | 🟢 | As above |

### Phase 6 gaps / notes

- 🟡 Client uniqueness pre-check only covers first 5000 existing names of that type (`link-upload-view.tsx:74-77`); backend 409 remains authoritative — acceptable and documented.
- 🟡 Pagination is classic page-size, not Vue’s infinite scroll — functionally equivalent for parity.
- Empty `app/admin/settings/` directory is unrelated leftover (Phase 8); does not affect Phase 6.

**Phase 6 overall:** 🟢

---

## Phase 7 — Analytics, charts, and visualisation

### Acceptance criteria

| Criterion | Status | Evidence |
|---|---|---|
| Date field → monthly trend; select → distribution | 🟢 | Field filter `select`/`date`: `page.tsx` (model detail) `97-104`. Stats fetch `getModelFieldStats`: `122`. Bucketing `bucketStatsByMonth` / `toDistribution`: `165-172`. Render: `425-445` via `TrendChart` / `DistributionChart`. |
| Chart PNG downloads | 🟢 | `ChartCard` → `exportNodeAsPng`: `chart-card.tsx:22-32`, `lib/chart-utils.ts:86-98` (`html-to-image` `toPng`). Wired on model detail `427-445` and records ad-hoc charts. |
| Dashboard counts via single `GET /lookup` | 🟢 | `globalLookup` `lib/api.ts:173-180`. Stat cards: `stat-cards.tsx:43-44` (`globalLookupKey` / fetcher in `swr-config.ts:79-82`). |
| Chart builder respects active record filters | 🟢 | Modal passes `respectFilters ? filterParams : {}`: `chart-creation-modal.tsx:87-91`. Checkbox: `157-166`. Records page shares table `filterParams`: `records/page.tsx:292+`, `1581-1587`. |
| Relationship graph rename + tree toggle | 🟢 | Force graph: `model-relationship-graph.tsx` (comment ~36). Project Graph/Tree toggle: `page.tsx:320-346`. |

### Part II alignment

| Area | Status | Notes |
|---|---|---|
| Model field distribution (was placeholder) | 🟢 | Real charts, no “coming soon” |
| Dashboard N+1 lookup | 🟢 | Replaced by `globalLookup` |
| Ad-hoc chart builder on records | 🟢 | `ChartCreationModal` |
| Sankey naming | 🟢 | Renamed; tree is stretch goal delivered |

**Phase 7 overall:** 🟢

---

## Phase 8 — Admin and platform surfaces

### Acceptance criteria

| Criterion | Status | Evidence |
|---|---|---|
| Non-admin project member sees activity feed | 🟢 | `ProjectActivityFeed` uses `getProjectAuditLogs` (project-access-gated): `project-activity-feed.tsx:37-38`, `61-68`. API docs + snake_case: `lib/api.ts:305-320`. Mounted on project Activity tab: `projects/[projectId]/page.tsx:298-300`, `398-399`. 🟡 Live non-admin session not re-run in this audit. |
| Theme toggle persists; dark contrast OK | 🟡 | Mounted: `app/layout.tsx:52` `ThemeProvider`; toggle: `theme-toggle.tsx:14-38`, sidebar `app-sidebar.tsx:143-144`. `.dark` tokens: `globals.css:43+`. Persistence via `next-themes` localStorage is implemented; **full visual contrast pass not re-verified** (Phase 10 territory). |
| `/admin/settings` resolved | 🟢 / ⚫ | **No `page.tsx`** — route does not exist (`app/admin/settings/` is an empty directory remnant). Not linked in sidebar (`app-sidebar.tsx:33-64` admin items = Users + Audit Logs only). Justified: master plan decision #5 / Part II §6.10 — no backend settings API. Empty dir is cosmetic debt only. |
| `/docs` reachable from sidebar | 🟢 | Nav item `app-sidebar.tsx:44-48`. Content accordion: `app/docs/page.tsx:30+` (project creation, models, TSV, visualisation, data management). |

### Extra Phase 8 scope items

| Item | Status | Evidence |
|---|---|---|
| User form `data_manager` role | 🟢 | Role hint + `ADMIN_ROLES` includes `data_manager`: `user-form-modal.tsx:16-23`. Type: `types/index.ts:3`. |
| `nameExists` / `GET /users/{name}` | 🟢 | `checkUserExists` `lib/api.ts:349-356`; blur handler `user-form-modal.tsx:93-110`; submit blocks `147-148`. |
| PM cannot create/edit admins | 🟢 | Form roles restricted to `researcher` for PM: `55-58`; lock when editing admin: `51-52`; page `canEdit`/`canDelete`: `users-page-client.tsx:177-191`. |
| Audit action + date filters | 🟢 | State + API: `audit-logs-page-client.tsx:66-68`, `121-128`, UI ~262–344. Shared builders: `lib/api.ts:262-290`. Project feed also filters: `project-activity-feed.tsx:46-49`, `100-140`. |
| Link from audit entry → document | 🟡 | `getAuditLogHref` `lib/audit.ts:56-78`; rendered in `audit-log-list.tsx:47-54`. **Record** entries link to model records **list**, not a specific record id; **file_link** → model page — best-effort, documented in `audit.ts:50-54`. |

**Phase 8 overall:** 🟢 (theme contrast + deep-link precision remain 🟡)

---

## Part II route matrix (Phases 6–8 relevant rows)

| Vue / planned | Next.js | Status now |
|---|---|---|
| `.../protocols` | `.../models/[modelName]/protocols` | 🟢 |
| `.../images` | `.../models/[modelName]/images` | 🟢 |
| `.../upload/:type` | `.../upload/[type]` | 🟢 (protocols/images only) |
| `/docs` | `/docs` | 🟢 |
| `/admin/settings` | *(none)* | ⚫ deleted / justified |
| Dashboard stats N+1 | `GET /lookup` | 🟢 |
| Project activity feed | Activity tab | 🟢 |
| Model chart placeholder | Real charts + PNG | 🟢 |

---

## Cross-checks against prior audit report

Prior `NEXTJS_MIGRATION_AUDIT_REPORT.md` Phase 6–8 ratings largely still hold. This pass **reconfirms** with current `file:line` citations and notes:

1. Empty `app/admin/settings/` directory still present (no page) — harmless; optional cleanup.
2. Theme / audit deep-link yellows unchanged (mechanism vs live verification; list vs record deep link).

---

## Residual risks (not blocking Phase 6–8 acceptance)

| Risk | Severity | Mitigation / follow-up |
|---|---|---|
| Upload/download/zip not re-exercised live here | Low | Existing e2e `e2e/08-file-upload.spec.ts`; manual smoke in Phase 11 |
| Dark-mode contrast across all screens | Low–Med | Phase 10 a11y/contrast pass |
| Audit record → list not row | Low | Accept as best-effort or add query param deep link later |
| Empty settings directory | Cosmetic | `rmdir app/admin/settings` when convenient |

---

## Verdict

| Phase | Verdict |
|---|---|
| **6 Files/links** | 🟢 Complete (analysis tab ⚫ by decision) |
| **7 Analytics/charts** | 🟢 Complete |
| **8 Admin/platform** | 🟢 Complete with 🟡 theme contrast verification + 🟡 audit deep-link precision |

**Workstream D:** ready for Phase 11 parity cutover from a Phases 6–8 feature-surface perspective; remaining yellows are verification/polish, not missing routes or stub handlers.
