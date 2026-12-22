# Workstream B — Auth, roles, project & model lifecycle (Phases 1–3)

**Audit date:** 2026-08-16  
**Scope:** Master plan Phases 1–3 + Part II rows for dashboard gating, projects list, project detail, model create/edit/delete, archive, template.  
**Method:** Independent code review of `front/scientry` (read-only). Status vs acceptance criteria and key Part II rows.  
**Legend:** 🟢 meets · 🟡 partial / residual · 🔴 missing / fails · ⚫ dropped / deferred with reason

---

## Executive verdict

| Phase | Overall | Summary |
|---|---|---|
| **1 — Auth, roles, gating** | 🟢 | Role union, `usePermissions`, `ProjectContext`, `Gated`, banner, sidebar logout, and QuickActions matrix are in place. Soft gaps: some write surfaces open via crafted deep links / direct URLs without a capability check. |
| **2 — Project lifecycle** | 🟢 | Archive/unarchive API + modal, template clone into `/projects/new`, real per-card record counts. Multi-step stepper deferred (scope item, not AC). No Vue-style template preview modal (query-param flow instead). |
| **3 — Model lifecycle** | 🟢 | Create/update/delete wired; controlled/override mode machine; typed delete confirm; ID preview with `inherit_reference_id`. Residual: model **name** input not `disabled` in controlled mode. |

No `console.log` stubs remain in model save / archive paths (repo-wide `console.log` search in `front/scientry`: none).

---

## Component / API verification matrix

| Item | Status | Evidence |
|---|---|---|
| `usePermissions` | 🟢 | `hooks/use-permissions.ts:21-36` wraps `lib/permissions.ts` (`canEditProject`, `canEditData`, role flags). Unit tests: `lib/permissions.test.ts:28-76`. |
| Role union includes `data_manager` | 🟢 | `types/index.ts:3` — `UserRole` includes `data_manager`. |
| `ProjectContext` | 🟢 | `contexts/project-context.tsx:33-44,108-120` supplies `project`, `schema`, `isArchived`, `canEditProject`, `canEditData`, mutators. Mounted in `app/projects/[projectId]/layout.tsx:47-50` with SSR fallback. |
| `Gated` | 🟢 | `components/gated.tsx:26-48` — hide when role disallows; disable + tooltip when `disabledReason` (archived). |
| `ArchivedProjectBanner` | 🟢 | `components/archived-project-banner.tsx:7-23`; rendered in layout `app/projects/[projectId]/layout.tsx:48`. |
| Archive / unarchive API | 🟢 | `lib/api.ts:148-154` — `PATCH .../archive` / `.../unarchive`. |
| Archive confirm modal | 🟢 | `components/modals/archive-project-modal.tsx:27-111`; wired `app/projects/[projectId]/page.tsx:155-165,406-413`. |
| Use-as-template | 🟢 | Card entry `components/project-card.tsx:53-57,70-84` (`canCreateProject`); clone load `app/projects/new/page.tsx:39-105`; uniqueness via `validateProject` `app/projects/new/page.tsx:121-143`. No separate `UseTemplateModal` (preview skipped) — 🟡 UX delta vs Vue, AC still met. |
| Model form controlled / override | 🟢 / 🟡 | Mode machine `stores/model-form-store.tsx:39-45,87-94`; UI toggle + override banner `components/model-form-sidebar.tsx:62-65,268-316`; `override` on save `237-240`. **Gap:** model name `<Input>` not disabled in controlled mode (`328-334`) while other structural controls are. |
| Model delete typed confirm | 🟢 | `components/modals/model-delete-modal.tsx:54,109-130` (`confirmText === modelName`); wired with counts/dependents `layout.tsx:126-181,323+`. |
| Model CRUD API | 🟢 | `lib/api.ts:183-217` — `createModel`, `updateModel(..., override)`, `deleteModel`, `getRelatedModelsRecordCount`. |
| QuickActions gating | 🟢 | Pure keys `lib/quick-actions.ts:29-50`; UI `components/quick-actions.tsx:53-67,109-117`; tests `lib/permissions.test.ts:78-149`. |
| `project-select` in sidebar | 🟢 | Imported/used `components/app-sidebar.tsx:7,89-96` (no longer orphaned). |
| Researcher: no write controls (surface) | 🟢 / 🟡 | Buttons/menus gated via `Gated` + empty QuickActions. Soft leaks: deep links / direct routes (below). |
| Sidebar real user + logout | 🟢 | `app-sidebar.tsx:52,156-167`; `auth-context.tsx` `logout`. |
| Admin user form `data_manager` | 🟢 | `user-form-modal.tsx:16-23,53-58` — admins get all roles incl. `data_manager`. |

---

## Phase 1 — Acceptance criteria

| Criterion | Status | `file:line` |
|---|---|---|
| A `researcher` sees no Add/Edit/Delete/Import/Upload controls anywhere | 🟢 / 🟡 | **Visible chrome:** QuickActions returns `[]` (`lib/quick-actions.ts:34-48`, `quick-actions.tsx:65-67`); records toolbar `Gated allowed={canEditData}` (`records/page.tsx:796-852`); model Edit/Delete `canEditProject` (`models/.../layout.tsx:200-217`); project Archive/New Model (`[projectId]/page.tsx:243-266`). E2E smoke: `e2e/09-user-admin.spec.ts:15-30`. **Residual:** deep links open write UIs without capability checks — `records/page.tsx:237-248` (`?action=new-record` / `import-tsv`); `[projectId]/page.tsx:191-197` (`?action=new-model`); `/projects/new` not role-gated in `middleware.ts:119-128`. Researcher still cannot submit if API enforces roles. |
| A `data_manager` can manage records but sees no model or project write controls | 🟢 | `userCanEditData` vs `userCanEditProject` (`lib/permissions.ts:44-70`); QuickActions data-only (`permissions.test.ts:91-105`); project/model structure buttons use `canEditProject` (`[projectId]/page.tsx:243-266`, `layout.tsx:200-217`). |
| Opening an archived project disables every write control and shows the banner | 🟢 / 🟡 | Banner: `archived-project-banner.tsx:10-22` + layout `:48`. Project/model/records/links use `disabledReason` when archived. **Residual:** upload page still allows file pick/drag; only Upload submit is `Gated` (`link-upload-view.tsx:259-356`) — submit blocked, affordance not fully read-only. |
| A user can log out from the sidebar | 🟢 | `app-sidebar.tsx:164-167`. |
| Creating a `data_manager` through the admin user form works end to end | 🟢 | Role in union + form (`types/index.ts:3`, `user-form-modal.tsx:19,23,55-58`). Runtime E2E of create not in this audit. |

**Phase 1 scope extras (not separate AC rows):** capability derivation 🟢; ProjectContext at layout 🟢; records no longer mock `canManage`/`isArchived` (uses `useProject` `records/page.tsx:142-143`) 🟢.

---

## Phase 2 — Acceptance criteria

| Criterion | Status | `file:line` |
|---|---|---|
| Archiving from UI flips badge, disables writes, appears in audit log | 🟢 / 🟡 | Confirm + API + `mutateProject` (`[projectId]/page.tsx:159-165`); badge `281-283`. Write disable via context `isArchived`. **Audit log appearance:** Activity tab `ProjectActivityFeed` (`398-400`) — entry content depends on backend; not verified live in this audit → 🟡 for “appears in audit log”. |
| Unarchiving restores write access | 🟢 | Same modal path with `unarchiveProject` (`page.tsx:160-162`, `api.ts:152-154`). |
| Cloning a template lands on pre-filled `/projects/new` with unique name enforced | 🟢 | Template query + clone models (`new/page.tsx:39-105`); blank name/version; `validateProject` uniqueness (`121-143`, submit guard ~213). |
| Project cards show true record counts | 🟢 | Per-page `lookupProject` sum (`app/projects/page.tsx:81-95`); card `records:` (`249`, `project-card.tsx:97-100`). |

**Phase 2 scope residual (not AC):**

| Scope item | Status | Notes |
|---|---|---|
| Multi-step Details → Models → Review wizard | ⚫ | Still single long page (`app/projects/new/page.tsx`). Deferred/polish; Phase 11 checklist also marks stepper deferred. |
| Vue `UseTemplateModal` preview | 🟡 | Replaced by direct `?template=` navigation; no model-list preview dialog. |

---

## Phase 3 — Acceptance criteria

| Criterion | Status | `file:line` |
|---|---|---|
| Creating a model on an existing project persists and appears in grid/nav | 🟢 | `createModel` callback (`[projectId]/page.tsx:167-183`); `mutateSchema` + stats reload. Orphaned `create-model-dialog` absent (grep: no matches). |
| Editing a model with records defaults to controlled; structure locked until override | 🟢 / 🟡 | `hasDataLinked` → controlled (`layout.tsx:137-144`, `model-form-store.tsx:43-45`). Attributes/ID/ref disabled in controlled mode (`model-form-sidebar.tsx:372+`). **Gap:** model name input remains editable (`328-334`) — structural rename possible without override. |
| Override edit warns with accurate counts before saving | 🟢 | Banner with `recordCount`, dependents, related totals via `getRelatedModelsRecordCount` (`model-form-sidebar.tsx:76-99,284-315`); PUT includes `override` (`layout.tsx:145-151`, `api.ts:196-199`). |
| Deleting a model with dependents lists them and requires typed confirmation | 🟢 | `model-delete-modal.tsx:89-130`; dependents from schema (`layout.tsx:126-131`). |
| No `console.log` in model save paths | 🟢 | No `console.log` under `front/scientry` (search empty). |

**Phase 3 scope extras:** ID format live preview + `inherit_reference_id` 🟢 (`model-form-sidebar.tsx:147-155,391-407,620-635`).

---

## Part II — Relevant feature rows (updated vs plan snapshot)

Plan Part II still lists several 🔴 stubs; **current code** for Workstream B:

| Part II area | Plan snapshot | Audit now | Evidence |
|---|---|---|---|
| Dashboard Create Project CTA gated | ✔ | 🟢 | `app/page.tsx:86,102` (`canCreateProject`) |
| Projects “Use as template” | 🔴 | 🟢 | `project-card.tsx:70-84` |
| Projects record counts | 🔴 hardcoded 0 | 🟢 | `projects/page.tsx:81-95` |
| Project detail Archive / Unarchive | 🔴 `console.log` | 🟢 | `page.tsx:155-165`, modal |
| Project detail New Model | 🔴 stub | 🟢 | `createModel` + sidebar |
| Write actions when archived | 🔴 | 🟢 / 🟡 | Context + `Gated`; upload soft gap above |
| Model edit controlled/override | 🔴 | 🟢 / 🟡 | Mode machine; name field gap |
| Model delete with warnings | 🔴 | 🟢 | Typed confirm modal |
| `project-select` orphaned | never imported | 🟢 | Used in sidebar |
| QuickActions no onClick | broken | 🟢 | `quick-actions.tsx:76-105` |
| `data_manager` missing from types | 🔴 | 🟢 | `types/index.ts:3` |
| Multi-step `/projects/new` | 🔴 | ⚫ | Deferred single page |

---

## Residual risks / follow-ups (Workstream B only)

1. **Deep-link / URL write entry** — Guard `?action=*` and `/projects/new` with `canEdit*` / `canCreateProject` (mirror button gating).  
2. **Controlled-mode model name** — `disabled={isControlledMode}` on name input (`model-form-sidebar.tsx:328-334`).  
3. **Archived upload page** — Disable drop zone / file chooser when `isArchived`, not only submit.  
4. **Archive → audit log** — Spot-check once in a running stack that Activity / admin audit shows the event.  
5. **Template UX** — Optional preview modal if product wants Vue parity; not required by Phase 2 AC.

---

## Files touched by this workstream (reference map)

| Concern | Paths |
|---|---|
| Permissions | `lib/permissions.ts`, `hooks/use-permissions.ts`, `lib/permissions.test.ts` |
| Auth UI | `contexts/auth-context.tsx`, `components/app-sidebar.tsx`, `middleware.ts` |
| Project scope | `contexts/project-context.tsx`, `app/projects/[projectId]/layout.tsx` |
| Gating primitives | `components/gated.tsx`, `components/archived-project-banner.tsx`, `lib/quick-actions.ts`, `components/quick-actions.tsx` |
| Archive | `lib/api.ts` (archive/unarchive), `components/modals/archive-project-modal.tsx`, `app/projects/[projectId]/page.tsx` |
| Template | `components/project-card.tsx`, `app/projects/new/page.tsx` |
| Models | `stores/model-form-store.tsx`, `components/model-form-sidebar.tsx`, `components/modals/model-delete-modal.tsx`, `app/projects/[projectId]/models/[modelName]/layout.tsx` |
| Roles admin | `components/modals/user-form-modal.tsx`, `types/index.ts` |
| Project switcher | `components/project-select.tsx` ← `app-sidebar.tsx` |
