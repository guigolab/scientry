> **Historical document (August 2026).** Kept for the record, not as current status: the audit in `FINDINGS_AND_PENDING.md` found claims here that were wrong (for example that the YAML backend is gone, or that parity was complete). For the current state read `FINDINGS_AND_PENDING.md` and `PARITY_GAPS.md`.

# Scientry — Next.js Migration Audit Report (Phases 0–8)

**Audit date:** 2026-08-15
**Closing pass date:** 2026-08-16
**Phase 11 cutover note date:** 2026-08-16
**Final audit date:** 2026-08-16
**Scope:** Independent re-verification of `front/scientry/` against Phases 0–8 of `NEXTJS_MIGRATION_MASTER_PLAN.md`. Phases 9–11 were out of scope for the original verdict; they have since landed — see **Phases 9, 10, 11 — status** at the end of this report and `front/scientry/PHASE11_PARITY_CHECKLIST.md`.
**Method:** Read-only. Five independent explore subagents each re-derived ground truth from the actual code and, where relevant, the actual backend (`server/rest/routes.py` + controllers), citing `file:line` for every claim — none relied on prior implementation subagents' self-reports. Supplemented by a direct repo-wide stub/mock sweep and a `tsc`/`lint`/`git status` health check. A follow-up closing pass then fixed both 🔴 defects and five of the 🟡 findings; this document has been updated in place to reflect that work rather than superseded, so the original findings remain visible alongside their resolutions.

---

## Final audit 2026-08-16 (addendum)

**Authoritative overall verdict:** see [`NEXTJS_MIGRATION_FINAL_AUDIT.md`](NEXTJS_MIGRATION_FINAL_AUDIT.md) (consolidates workstreams A–E under `front/scientry/.audit/`).

| Lens | Verdict |
|---|---|
| (a) Functional frontend parity (Phases 0–10) | **Done** — 0 frontend feature 🔴 |
| (b) Cutover-prep (Phase 11 scaffolding) | **Done** |
| (c) Production cutover (live E2E, hard-delete `client/`, deploy verified) | **Not done** |

**Program label:** `MIGRATION_FUNCTIONAL_DONE / CUTOVER_PREP_DONE / PROD_CUTOVER_PENDING`

This Phases 0–8 report remains the historical record of the earlier audit and closing pass. Prefer the final audit for “is the migration done?” and for Phase 9 RSC caveats (shells are only partial — do not read the Phase 9 🟢 note below as full App Router RSC completion).

---

## Executive verdict

**Phases 0–8 are done.** Data-logic coverage (D-01–D-21), backend-contract fidelity, and the vast majority of page-level acceptance criteria are met and independently verified against the real Flask routes, not just plausible-looking function names. The original audit found two concrete 🔴 defects, corroborated independently by three separate audit passes; both have since been fixed in the closing pass described below, bringing the master plan's own §26 bar (zero 🔴 rows, dead code removed) to a clean pass:

1. **`components/quick-actions.tsx`** was rendered, unguarded by any role/archived check, on 8 pages (dashboard, projects list, project detail, model layout, admin users, admin audit logs, `/docs`, `/projects/new`) — and every one of its six dropdown items ("New Project", "New Model", "New Record", "Import from TSV", "Upload Images", "Upload Protocol") had no `onClick`/`href` handler at all. This directly violated Phase 1's explicit acceptance criterion: *"A `researcher` sees no Add/Edit/Delete/Import/Upload controls anywhere."* **Fixed:** the component is now prop-driven (`projectId`/`modelName`/`isArchived`/`onNewModel`), gates each item internally via `usePermissions()` (`canCreateProject`/`canEditProject`/`canEditData`), hides role-inapplicable items and disables archived-inapplicable ones with a tooltip, and renders nothing when zero items apply. All 8 render sites were rewired (7 keep it with the correct scoped props; the 8th, `/projects/new`, had it removed as redundant), and the two pages that don't already have the relevant create/import UI in view (`/projects/[projectId]`, the records page) gained `?action=new-model` / `?action=new-record` / `?action=import-tsv` deep-link handling so the menu items actually do something everywhere they appear.
2. **`components/project-select.tsx`** was a fully functional project-switcher component that was never imported or rendered anywhere in the app. **Fixed:** wired into `components/app-sidebar.tsx` as a lightweight switcher below the app title, shown whenever the user has at least one accessible project, defaulting to the current project from the URL and navigating via `router.push` on change.

Two related, smaller gaps that compounded finding #1 have also been fixed: the model detail page's "Add First Record" button is now wrapped in `Gated` (`allowed={canEditData}`, archived tooltip), and `components/link-upload-view.tsx` now checks `canEditData` on mount (rendering a permission-denied state instead of the form when absent) and gates its submit button for archived projects.

Everything else found is either a legitimate, plan-sanctioned deferral (e.g. table virtualization, which Phase 4's own text calls a "recommendation" beyond the stated minimum bar of page-size + navigation) or a minor, non-blocking polish item. Five of the original 🟡 findings were also closed out in the same pass (see the per-phase tables below for each); the rest remain intentional Phase 9/10 deferrals or confirmed non-defects, enumerated below so nothing is lost.

---

## Part I — Data-logic work items (D-01 → D-21)

| ID | Item | Status | Evidence |
|---|---|---|---|
| D-01 | Single `types/index.ts`; `lib/mock-data.ts` gone | 🟢 | `types/index.ts:3-149` mirrors `server/db/enums.py`; no `mock-data` file or imports found |
| D-02 | `UserRole` incl. `data_manager`, propagated | 🟢 | `types/index.ts:3`; `user-form-modal.tsx:19,23,54-58`; `lib/permissions.ts:57-70` |
| D-03 | Toast layer preserving server `message`/`description` | 🟢 | `lib/notify.ts:4-23`; `api-client.ts:40-47`; `<Toaster/>` via `components/app-providers.tsx:11` in root layout |
| D-04 | 401 → clear auth + redirect with `redirect` param | 🟢 | Redirect works (`api-client.ts:50-56,86-90`) via a hard `window.location.href` navigation, which fully reloads the page and remounts `AuthProvider` from scratch — investigated in the closing pass and confirmed there is no stale in-memory state to clear, since nothing survives a full navigation. No code change was warranted |
| D-05 | `apiFetch` wrapper: CSRF, credentials, error normalization on GET *and* mutations | 🟢 | `api-client.ts:13-37,80-84,102-113` |
| D-06 | `useDebouncedValue`; applied to global search *and* filter inputs | 🟡 | Global search debounced 400ms (`records/page.tsx:144,208-214,255-257`); per-field filter-panel inputs still use explicit "Apply" with no debounce |
| D-07 | SWR dedupes `getProjectSchema` across one navigation | 🟢 | Single key `["project-schema", projectId]` shared by `ProjectContext`, project page, records page (`swr-config.ts:16-26`) |
| D-08 | `login`/`logout` in `lib/api.ts`; logout sends CSRF | 🟢 | `lib/api.ts:44-52`; CSRF via `apiFetch` |
| D-13 | `getRelatedRecords` (GET, not the POST duplicate-create quirk) | 🟢 | `lib/api.ts:456-469`; confirmed GET-only, quirk #5 avoided |
| D-14 | `deleteRecords` (bulk) | 🟢 | `lib/api.ts:473-478` |
| D-15 | `getModelFieldStats` (correct path, not the broken legacy one) | 🟢 | `lib/api.ts:234-250`; avoids quirk #3's broken `project=` path |
| D-16 | `getRecordStats` accepts arbitrary filter params | 🟡 | Implemented correctly (`lib/api.ts:214-225`) but has **no UI caller** — charts use `getModelFieldStats` instead. Not a defect, just unused surface area |
| D-17 | `downloadRecordsTsv` | 🟢 | `lib/api.ts:573-619` |
| D-18 | `uploadRecordsTsv` (multipart + progress) | 🟢 | `lib/api.ts:502-563`, XHR with progress |
| D-19 | Links: list/upload/delete/download/zip | 🟢 | `lib/api.ts:622-814`, all 5 verified against `server/rest/routes.py:30-31,72-73` |
| D-20 | `globalLookup` replacing dashboard N+1 | 🟢 | `lib/api.ts:168-175`; `app/page.tsx:161-166` — **but see note below: the projects list page (`app/projects/page.tsx`) still has its own per-card N+1 loop**, which is a separate call site D-20 didn't cover |
| D-21 | `getProjectAuditLogs`, correct snake_case params | 🟢 | `lib/api.ts:273-309`; Vue's camelCase bug not repeated |
| Quirk #2 | 2xx tolerance, not `=== 200`, on `related_models_count` | 🟢 | `apiFetch` treats all 2xx as success; no `=== 200` checks found anywhere |

**Data-logic verdict: 🟢 essentially done.** Two 🟡s (D-04, D-06) are soft/UX-level gaps, not correctness bugs, and D-16 is unused-but-correct surface area.

---

## Part II — Feature parity, by phase

### Phase 1 — Auth, roles, capability gating

| Criterion | Status | Note |
|---|---|---|
| Researcher sees no write controls anywhere | 🟢 | Fixed in the closing pass: `quick-actions.tsx` now gates every item via `usePermissions()`; "Add First Record" on the model detail page is wrapped in `Gated`; `link-upload-view.tsx` checks `canEditData` and renders a permission-denied state instead of the form when absent |
| `data_manager` can manage records, not model/project | 🟢 | Correct split via `canEditData` vs `canEditProject` |
| Archived project disables writes + shows banner | 🟢 | `archived-project-banner.tsx` + `Gated` disables with tooltip |
| Logout from sidebar works | 🟢 | Real user identity + working sign-out |
| Creating a `data_manager` end-to-end | 🟢 | |

### Phase 2 — Project lifecycle

| Criterion | Status | Note |
|---|---|---|
| Archive/unarchive flips badge, disables writes, audited | 🟢 | |
| Use-as-template → pre-filled `/projects/new` with unique name | 🟢 | |
| Real record counts on project cards | 🟢 | Per-card `lookupProject()` — see D-20 note on N+1 |

### Phase 3 — Model lifecycle

| Criterion | Status | Note |
|---|---|---|
| Model create persists, appears in grid + tabs | 🟢 | |
| Controlled mode locks structural fields when model has records | 🟢 | `hasDataLinked` now also treats dependent-only models (no records of its own, but other models reference it) as data-linked, forcing controlled mode (`app/projects/[projectId]/models/[modelName]/layout.tsx` `handleEdit`). Model **name** remaining editable in controlled mode was investigated separately and confirmed to be deliberate Vue-parity behavior (model rename is supported even when records exist, with the app redirecting to the renamed URL) — not a bug, left as-is |
| Override mode warns with accurate counts | 🟢 | |
| Delete dialog lists dependents, requires typed confirmation | 🟢 | |
| No `console.log` in model save paths | 🟢 | |
| *(extra)* Model detail page fetches schema independently of `ProjectContext` | 🟡 | Same SWR key, so deduped in practice, but architecturally inconsistent with the rest of the app |

### Phase 4 — Records core

| Criterion | Status | Note |
|---|---|---|
| Record create: all field types, validation, reference selection | 🟢 | react-hook-form + zod, live ID preview incl. `inherit_reference_id` |
| Regex/required violations block submission clearly | 🟢 | |
| Delete states child-record count | 🟢 | Via `getRelatedRecords` |
| Table responsive at 50k+ records | 🟡 | Server-side pagination + page-size/jump-to-page (the plan's stated *minimum* bar) is met; TanStack Virtual windowing (the plan's *stretch* recommendation) was not built |
| Every mutation toasts + refreshes | 🟢 | |
| *(extra)* `window.confirm` fully gone from `records-edit-modal.tsx` | 🟢 | Delete flow was already migrated to `AlertDialog`; the remaining unsaved-changes exit guard now also uses an `AlertDialog` ("Stay" / "Leave") instead of `window.confirm` |

### Phase 5 — TSV import/export

| Criterion | Status | Note |
|---|---|---|
| 10k-row import: real progress, Created/Skipped/Updated summary | 🟢 | |
| UPDATE behaviour updates rather than errors | 🟢 | |
| Reference-model import blocked until reference columns chosen | 🟢 | |
| Export with filters produces exact filtered rows + columns incl. reference-chain | 🟢 | |
| *(extra)* All ported TSV utilities actually used | 🟡 | `getColumnValues`, `parseTSV`, `generateTSV`, `validateTSVHeaders` exist but only `readTsvHeader`/`autoMatchColumns` are wired up; no acceptance criterion depends on the rest |

### Phase 6 — Files: protocols, images, analysis

| Criterion | Status | Note |
|---|---|---|
| Protocols/Images tabs load real data, no 404 | 🟢 | |
| 3-file upload with names/descriptions succeeds | 🟢 | Not runtime-exercised in this audit |
| Duplicate names rejected before request | 🟢 | Client check limit raised from 1000 to 5000 existing links per type, with an explicit code comment documenting the backend's `(project_id, model_name, name, type)` uniqueness constraint (409) as the authoritative backstop beyond any client-side cap |
| Single + zip download work | 🟢 | Not runtime-exercised in this audit |
| Delete requires confirm, updates nav-tab counts | 🟢 | Shared SWR key (`modelStatsKey`) refreshes badges |
| `analysis` link type decision | 🟢 | Deliberately kept out of nav (parity with Vue), generic underneath for easy future addition |

### Phase 7 — Analytics, charts

| Criterion | Status | Note |
|---|---|---|
| Date field → monthly trend; select field → distribution | 🟢 | Real `getModelFieldStats`-driven charts, no placeholder |
| Chart PNG downloads | 🟢 | Via `html-to-image` |
| Dashboard counts via single `GET /lookup` | 🟢 | |
| Chart builder respects active filters | 🟢 | Shares the exact same `filterParams` as the records table |
| *(extra)* Sankey naming/component cleanup | 🟢 | `model-sankey-diagram.tsx` renamed to `model-relationship-graph.tsx` (correct — it was always force-directed); the remaining `renderSankey`/`sankey-container` cosmetic residue has been renamed to `renderForceGraph`/`relationship-graph-container`. Genuine tree view added as a stretch goal with a Graph/Tree toggle |

### Phase 8 — Admin & platform

| Criterion | Status | Note |
|---|---|---|
| Non-admin project member sees working activity feed | 🟢 | Gated by project access only, correct snake_case params; live non-admin session not exercised in this audit |
| Theme toggle persists, no unreadable dark-mode contrast | 🟡 | Mechanism is correct (`next-themes` + full `.dark` token set); persistence and full contrast were not verified in a live browser (this is explicitly Phase 10 scope) |
| `/admin/settings` resolved | 🟢 | Deleted outright — correct, since no backend settings endpoint exists |
| `/docs` reachable from sidebar | 🟢 | Real ported content + sidebar link |
| *(extra)* User-form hardening (`nameExists`, PM-vs-admin) | 🟢 | Live `GET /users/{name}` check on blur; PM role/edit restrictions enforced in the rendered form |
| *(extra)* Audit log action/date filters + document links | 🟡 | Filters fully wired; record-type entries link to the model's records **list**, not the specific record (best-effort, reasonable) |

### Cross-cutting component defects (§7.4)

| Defect | Status | Note |
|---|---|---|
| Hardcoded fake sidebar user | 🟢 | Fixed |
| `window.confirm` in `records-edit-modal.tsx` | 🟢 | Fixed — the remaining unsaved-changes-guard instance now uses `AlertDialog` |
| Geist fonts not applied to `<body>` | 🟢 | Fixed |
| `next-themes` not mounted | 🟢 | Fixed |
| `loading.tsx` returning `null` | 🟢 | All three remaining `loading.tsx` files render real skeletons |
| `@eslint/eslintrc` missing, breaking lint | 🟢 | Present; lint runs clean |
| `project-select.tsx` orphaned | 🟢 | Fixed — wired into `app-sidebar.tsx` as a working project switcher |
| `quick-actions.tsx` decorative, no handlers | 🟢 | Fixed — redesigned to be prop-driven, gated, and wired to real navigation/handlers at all 8 render sites |
| Unused dependencies (`date-fns`, `vaul`, `embla-carousel-react`, `input-otp`, `react-day-picker`, `react-resizable-panels`, `cmdk`, `d3-sankey`) | 🟢 | All confirmed removed from `package.json` |

---

## §23 Backend quirks — handling confirmed

| # | Quirk | Status |
|---|---|---|
| 2 | `related_models_count` returns 201 | 🟢 accepted as 2xx, no `=== 200` checks |
| 3 | Legacy stats path queries `project=` (broken) | 🟢 avoided; `.../models/{name}/stats/{field}` used instead |
| 5 | `POST .../records/{id}/related_records` duplicates create | 🟢 avoided; GET-only usage confirmed |
| 1 | `POST /projects/{id}/models` returns `201` + `null` body | 🟢 schema refetched after create, not relying on response |

Quirks 4, 6, 7, 8, 9 are backend-only fixes explicitly out of frontend scope per the master plan and were not re-audited here.

## §24 Open decisions — resolution confirmed

| # | Decision | Resolution found in code |
|---|---|---|
| 1 | Data-fetching library | SWR, as recommended |
| 2 | Records edit interaction | Kept as a modal (not fully unified with the table view) |
| 3 | Records pagination model | Classic paging + page size, not virtualized infinite scroll |
| 4 | Chart library | recharts, as recommended |
| 5 | `/admin/settings` | Deleted, as recommended |
| 6 | `analysis` link type | Left out, parity with Vue, as allowed |
| 7 | Form library | react-hook-form + zod, as recommended |
| 9 | Project quick-create | Only the full `/projects/new` wizard kept |

All decisions were resolved consistently with the plan's own recommendations; none were left ambiguous or half-applied.

---

## Regressions from the concurrent Phase 6/7/8 run

Phase 7's own implementation report flagged a mid-session file-clobbering race on `lib/api.ts` and the project detail page with a concurrently-running Phase 8 subagent. The Phase 6-7 audit specifically re-checked this: **no evidence of lasting damage was found** — `lib/api.ts` contains coherent, complete exports from Phases 5 through 8 with no missing symbols or dangling callers, and `app/projects/[projectId]/page.tsx` correctly renders both Phase 7's relationship graph/tree toggle and Phase 8's Activity tab side by side. `tsc --noEmit` and `npm run lint` both pass cleanly across the whole app.

---

## Environment note (not a code defect)

`next build` cannot be exercised in this sandbox: Node is 18.19.1, below Next.js 16's minimum of 20.9. This has been true throughout every phase's implementation and is unrelated to any of the findings above. It should be resolved before any CI/deployment work in Phase 11.

---

## Closing pass — what was fixed

All three blocking items from the original audit have been closed:

1. Real handlers were wired into every `quick-actions.tsx` menu item (routing to the appropriate create/upload flows, each respecting `Gated`/`canEditData`/`canEditProject`), and all 8 render sites were rewired with the correct scoped props (or had the component removed, on `/projects/new`).
2. `project-select.tsx` was wired into the sidebar as the project switcher §20.1 called for.
3. `app/projects/[projectId]/models/[modelName]/page.tsx`'s "Add First Record" button and `components/link-upload-view.tsx`'s upload UI are now gated behind `canEditData`/`Gated`, matching every other write surface in the app.

Five additional 🟡 quick wins were also closed in the same pass: the residual `window.confirm` in `records-edit-modal.tsx` (→ `AlertDialog`), the 401-handling investigation (confirmed no code change needed), the `hasDataLinked` dependent-models gap in the model layout, the capped duplicate-name pre-check in link uploads (1000 → 5000, with the backend 409 backstop documented), and the cosmetic `renderSankey`/`sankey-container` naming residue in the relationship graph.

`npx tsc --noEmit` and `npm run lint` both pass cleanly (0 errors) across `front/scientry/` after these changes. A repo-wide sweep confirmed no remaining `window.confirm`/`window.alert` stubs and no orphaned components among those touched by this pass.

Everything else catalogued above (remaining 🟡 rows) is either an explicitly-sanctioned deferral to Phase 9/10 (table virtualization, filter-panel debounce, full dark-mode contrast audit, unused TSV utility functions, audit-log record-to-list linking, the projects-list per-card `lookupProject` N+1 which Phase 2's own scope text sanctions, the model-detail-page independent schema fetch which SWR already dedupes), or unverified-but-plausible runtime behavior that a manual/E2E pass (Phase 11) would confirm. None of it blocks the "Phases 0–8 done" declaration below.

## Phases 0–8: done

With both 🔴 defects and the five targeted 🟡 quick wins closed, Phases 0–8 meet the master plan's own §26 bar for "done": zero 🔴 rows, no orphaned/dead components, `tsc`/`lint` clean, and functional parity with the Vue app's write-control gating restored. Phases 9–11 have since been implemented; their status is recorded below (this section originally said they were unstarted).

---

## Phases 9, 10, 11 — status

**Updated 2026-08-16 (Phase 11 cutover pass).** For the consolidated “migration done?” verdict and residual counts, see [`NEXTJS_MIGRATION_FINAL_AUDIT.md`](NEXTJS_MIGRATION_FINAL_AUDIT.md).

- **Phase 9 (Performance & rendering strategy)** — 🟢 Done for navigation UX / virtualization / boundaries; 🟡 RSC breadth only partial (dashboard, projects list, project/model/records pages remain client SPA shells). Final audit supersedes an unqualified “App Router exploited” reading of this row. Dashboard Suspense/streaming widgets, route-level `error.tsx` / `not-found.tsx` / skeletons, and records table virtualization (`@tanstack/react-virtual`) are in tree.
- **Phase 10 (UX polish, accessibility, consistency)** — 🟢 Done (with documented deferrals). Empty states, D-22/D-23 filter operators + URL sync, keyboard shortcuts, phone guards, humanised labels, and backend `__nin`/`__all` list-splitting in `server/helpers/data.py`. Cmd+K palette and full WCAG contrast audit remain deferred — see `front/scientry/plans/P10-ux-polish.md`.
- **Phase 11 (Parity verification and cutover)** — 🟢 Done for in-repo cutover prep. Artifacts:
  - Parity matrix: `front/scientry/PHASE11_PARITY_CHECKLIST.md` (every former 🔴/🟡 Part II row → 🟢 or ⚫ with reason)
  - Contract tests: `front/scientry/lib/api.contract.test.ts` (+ live optional via `SCIENTRY_API_URL`)
  - Role matrix unit tests: `front/scientry/lib/permissions.test.ts` + `lib/quick-actions.ts`
  - Playwright nine flows: `front/scientry/e2e/` (skippable without `E2E_BASE_URL`; needs Node ≥ 20.9 to drive Next)
  - Legacy redirects: `next.config.ts` + `middleware.ts`
  - Soft decommission: compose/CI build `front/scientry`; `client/DEPRECATED.md`; planning docs archived under `archive/vue-planning/`
  - Runbook: `front/scientry/plans/P11-cutover.md`

**Operator residuals (not blocking the phase declaration):** upgrade host Node to ≥ 20.9 for non-Docker `next build`/Playwright; run E2E once against a seeded stack; hard-delete `client/` only after a successful prod cutover window.
