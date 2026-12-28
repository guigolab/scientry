> **Historical document (August 2026).** Kept for the record, not as current status: the audit in `FINDINGS_AND_PENDING.md` found claims here that were wrong (for example that the YAML backend is gone, or that parity was complete). For the current state read `FINDINGS_AND_PENDING.md` and `PARITY_GAPS.md`.

# Phase 11 — Parity checklist

**Date:** 2026-08-16  
**Source of truth:** `NEXTJS_MIGRATION_AUDIT_REPORT.md` Part I–II + Phases 9–10 landings + this cutover.  
**Legend:** 🟢 parity met · 🟡 acceptable residual / stretch · ⚫ dropped with reason

Every former 🔴/🟡 Part II row is resolved to 🟢 or ⚫ below (or kept 🟡 only where the master plan itself called the gap a stretch / non-blocking polish).

---

## Part I — Data-logic (D-01 → D-23)

| ID | Status | Notes |
|---|---|---|
| D-01–D-05, D-07–D-08, D-13–D-15, D-17–D-21 | 🟢 | See audit Part I |
| D-06 debounce | 🟢 | Global search + reference select + links search debounced; filter panel still Apply-to-commit (intentional UX, not a defect) |
| D-16 `getRecordStats` | ⚫ | Implemented in `lib/api.ts`; charts use `getModelFieldStats`. Kept as API surface, no UI caller required |
| D-22 icontains / case-insensitive ops | 🟢 | Phase 10 — `lib/filter-operators.ts` + records URL sync |
| D-23 `nin` / `all` | 🟢 | Phase 10 — frontend ops + `server/helpers/data.py` list-split |

---

## Part II — Feature parity by phase

### Phase 1 — Auth & gating

| Criterion | Status | Notes |
|---|---|---|
| Researcher sees no write controls | 🟢 | `Gated` + `resolveQuickActionKeys` / `quick-actions.tsx`; unit-tested |
| `data_manager` data vs project split | 🟢 | `lib/permissions.ts` |
| Archived disables writes + banner | 🟢 | |
| Logout from sidebar | 🟢 | |
| Create `data_manager` user | 🟢 | |

### Phase 2 — Projects

| Criterion | Status | Notes |
|---|---|---|
| Archive/unarchive | 🟢 | |
| Use-as-template | 🟢 | |
| Real record counts on cards | 🟢 | Per-card lookup (N+1 accepted by Phase 2 scope) |
| Quick-create modal only | ⚫ | Replaced by full `/projects/new` (plan decision #9) |
| YAML/JSON draft import | ⚫ | Backend `draft_projects` removed; do not port |

### Phase 3 — Models

| Criterion | Status | Notes |
|---|---|---|
| Create / controlled / override / delete | 🟢 | |
| Independent schema fetch on model page | 🟡 | Same SWR key → deduped; architectural leftover only |
| Multi-step wizard on `/projects/new` | ⚫ | Single-page wizard kept (working); stepper deferred as polish |

### Phase 4 — Records

| Criterion | Status | Notes |
|---|---|---|
| Create / validate / delete / toasts | 🟢 | |
| Table at scale | 🟢 | Pagination + `@tanstack/react-virtual` (Phase 9) |
| Deep-link `/records/edit` route | ⚫ | Modal interaction (plan decision #2) |

### Phase 5 — TSV

| Criterion | Status | Notes |
|---|---|---|
| Import progress / UPDATE / refs / export filters | 🟢 | |
| Unused TSV util exports | ⚫ | Dead helpers retained harmlessly; not acceptance criteria |

### Phase 6 — Files

| Criterion | Status | Notes |
|---|---|---|
| Protocols / images / upload / zip / delete | 🟢 | |
| `analysis` nav tab | ⚫ | Out of nav, parity with Vue (decision #6) |

### Phase 7 — Analytics

| Criterion | Status | Notes |
|---|---|---|
| Trends / distribution / PNG / filters / lookup | 🟢 | |
| Sankey rename / tree view | 🟢 | |

### Phase 8 — Admin

| Criterion | Status | Notes |
|---|---|---|
| Activity feed / docs / user form | 🟢 | |
| `/admin/settings` | ⚫ | Deleted — no backend endpoint (decision #5) |
| Theme toggle mechanism | 🟢 | `next-themes` mounted |
| Full WCAG contrast audit | 🟡 | Deferred (P10 notes) — not a feature gap |
| Audit entry → exact record | 🟡 | Links to records list (best-effort) |

### Phase 9 — Performance

| Criterion | Status | Notes |
|---|---|---|
| Suspense / error / not-found / skeletons | 🟢 | Dashboard streaming widgets + route boundaries |
| Virtualized records table | 🟢 | |

### Phase 10 — UX polish

| Criterion | Status | Notes |
|---|---|---|
| Empty states / shortcuts / phone guards / labels | 🟢 | |
| D-22 / D-23 + URL sync | 🟢 | |
| Cmd+K palette | ⚫ | Explicitly deferred in P10 notes |

---

## Route redirects (Vue → Next)

| Vue | Next | Mechanism |
|---|---|---|
| `/users` | `/admin/users` | `next.config.ts` redirects |
| `/audit-logs` | `/admin/audit-logs` | `next.config.ts` redirects |
| `/project-form` | `/projects/new` | `next.config.ts` redirects |
| `/projects/:id/:model/...` | `/projects/:id/models/:model/...` | `middleware.ts` `legacyVueRedirect` |

---

## Role matrix verification

| Role | Automated | Manual residual |
|---|---|---|
| admin | `permissions.test.ts` + E2E flow 1/9 | Full create flows when Node 20 + stack up |
| project_manager | unit matrix | E2E with `E2E_PM_*` |
| data_manager | unit matrix (data actions only) | E2E with `E2E_DM_*` |
| researcher | unit + QuickActions `[]` + E2E skippable gating test | Spot-check Gated buttons in UI |

---

## Explicit drops (⚫) summary

1. Quick-create project modal — full wizard only.  
2. YAML/JSON draft project import — backend gone.  
3. `/records/edit` route — modal.  
4. `/admin/settings` — no API.  
5. `analysis` nav tab — Vue parity.  
6. Cmd+K command palette — deferred polish.  
7. Unused TSV helper exports — non-criteria.  
8. `getRecordStats` UI — unused surface.  
9. Multi-step `/projects/new` stepper — deferred polish.
