# Workstream E — Performance (P9), UX polish (P10), Cutover (P11), §26 metrics

**Date:** 2026-08-16  
**Auditor posture:** adversarial, code-first (not checklist self-report).  
**Sources:** `NEXTJS_MIGRATION_MASTER_PLAN.md` Phases 9–11, §22, §26; tree under `front/scientry/`; CI/compose; host gate `tsc` / `lint` / `vitest`.  
**Host:** Node **v18.19.1** (Next 16 requires ≥20.9 for `next build` / live Playwright against Next).

---

## Executive verdict

| Question | Answer |
|---|---|
| Phases 9–11 *in-repo deliverables* mostly landed? | **Yes**, with one material P9 architectural gap (RSC shells). |
| Remaining 🔴 (feature defects)? | **0** |
| Remaining 🟡 (honest residuals)? | **6** checklist/adversarial (see § Counts) |
| Can migration be called **“done”**? | **Functional + cutover-prep: yes.** **Production-cutover-complete: no.** |

---

## Phase 9 — Performance and rendering

| Plan item | Status | Evidence / adversarial note |
|---|---|---|
| Server-render read-heavy shells | 🟡 **Partial** | **Done:** `app/projects/[projectId]/layout.tsx` RSC-fetches project+schema into SWR fallback; `app/admin/users/page.tsx` and `app/admin/audit-logs/page.tsx` RSC-prefetch. **Not done:** dashboard (`app/page.tsx`), project page, model page, records page, projects list are still `"use client"` SPA shells. P9’s stated objective (“exploit App Router… not Vue SPA transplanted”) is only partially met. Checklist 🟢 overstates this. |
| Streaming / Suspense / real `loading.tsx` | 🟢 | 9 `loading.tsx` files with real skeletons (none `return null`). Dashboard uses per-widget `<Suspense>` + `WidgetErrorBoundary` + SWR `suspense: true`. |
| SWR keys + mutation invalidation | 🟢 | `lib/swr-config.ts` keys (`projectSchemaKey`, `modelStatsKey`, dashboard keys, etc.); `mutate(...)` after link/record mutations. |
| Table virtualisation | 🟢 | `@tanstack/react-virtual` in `records/page.tsx` when `records.length > 30`. **Not** proven at 50k in this audit (no Lighthouse / load test). |
| Bundle hygiene / `next/dynamic` | 🟢 | Dynamic imports for relationship graph, tree, trend/distribution charts, TSV sheet, chart modal. D3/recharts live inside those chunks. |
| `error.tsx` | 🟢 | App, projects, project, model levels (`app/error.tsx`, `projects/error.tsx`, `[projectId]/error.tsx`, `[modelName]/error.tsx`). |
| `not-found.tsx` | 🟢 | App + project + model. |
| Lighthouse LCP &lt; 2.5s | ⚫ / unverified | Explicitly deferred in `plans/P11-cutover.md` operator list. Host cannot run meaningful Next build on Node 18. |
| `plans/P9-performance.md` | ⚫ missing | Suggested plan doc never written; status inferred from code + audit report. |

**P9 phase call:** **🟡 Done for navigation UX / virtualization / boundaries; not fully done for RSC architecture.** Acceptable to ship cutover-prep, but do not claim “App Router exploited” without caveats.

---

## Phase 10 — UX polish (§22)

| §22 / plan item | Status | Notes |
|---|---|---|
| 22.1 Empty states | 🟢 | `components/empty-state.tsx` variants `no-data` / `no-results` / `no-permission`; wired on records, projects, links, dashboard, users, TSV phone block. |
| 22.2 Skeletons | 🟢 | Shared loading skeletons + dashboard widget skeletons. |
| 22.3 Destructive dialogs | 🟢 enough | Level-3 type-name bulk delete (`bulk-delete-records-modal.tsx`); model delete / archive use confirm patterns; `window.confirm` gone from records edit. Not a single shared “levels 1–3” component — pattern exists ad hoc. |
| 22.4 Filter system | 🟢 core | D-22/D-23 in `lib/filter-operators.ts` + records URL sync; backend list-split `__nin`/`__all` in `server/helpers/data.py`. Full shared filter builder across audit/users/projects is **not** one reusable system — records-centric. |
| 22.5 Toast/errors | 🟢 | `lib/notify.ts` humanises network messages. |
| 22.6 Gated controls | 🟢 | `components/gated.tsx` + permissions + QuickActions gating; unit-tested. |
| 22.7 Keyboard shortcuts | 🟡 | `/`, `n`, `e`, `?` via `keyboard-shortcuts-provider.tsx`. **Cmd/Ctrl+K deferred** (documented ⚫ in parity checklist + `plans/P10-ux-polish.md`). Cell arrow/tab edit nav deferred. |
| 22.8 Responsive / phone | 🟢 | `hooks/use-breakpoints.ts` (`isPhone`); phone blocks on records, model form, TSV. |
| 22.9 Labels | 🟢 | `lib/humanize.ts` + `field-label.tsx` on records + record form. |
| Accessibility pass | 🟡 | `aria-sort` on records headers present. Full WCAG contrast audit **deferred** (honest). Icon-only / focus-trap not exhaustively verified in this pass. |
| Loading/disabled affordances | 🟢 plausible | Gated tooltips + mutation pending patterns exist; not every button audited. |

**Honest deferred list (P10):**

1. Cmd/Ctrl+K command palette  
2. Full WCAG contrast audit (both themes)  
3. Cell-level arrow/Tab edit navigation  
4. Unified cross-page filter builder (audit/users still page-local)  
5. Multi-step `/projects/new` stepper (⚫ in checklist as polish)

**P10 phase call:** **🟢 Done with documented deferrals** — matches `plans/P10-ux-polish.md`.

---

## Phase 11 — Parity & cutover

| Plan item | Status | Evidence |
|---|---|---|
| Parity matrix | 🟢 artifact | `PHASE11_PARITY_CHECKLIST.md` — former 🔴/🟡 → 🟢 or ⚫ with reasons |
| Contract tests | 🟢 mocked | `lib/api.contract.test.ts` (12 mocked + 1 live skipUnless `SCIENTRY_API_URL`) |
| Role matrix unit | 🟢 | `lib/permissions.test.ts` (10) + QuickActions resolution |
| Playwright nine flows | 🟡 scaffolded, not executed here | `e2e/01`–`09` + `playwright.config.ts`; skip without `E2E_BASE_URL`; needs Node ≥20.9 |
| Role E2E for four roles | 🟡 | Unit yes; live E2E residual per checklist |
| `API_PROXY_TARGET` / cookies | 🟢 documented | `next.config.ts` rewrites; `P11-cutover.md` SameSite notes |
| `BASE_PATH` | 🟢 | Env-driven `basePath` in `next.config.ts`; CI `BASE_PATH: /lims`; Dockerfile `ARG BASE_PATH`; compose Traefik port **3000** |
| Legacy redirects | 🟢 | `next.config.ts`: `/users`, `/audit-logs`, `/project-form`; `middleware.ts` `legacyVueRedirect` for `/projects/:id/:model` |
| Soft decommission `client/` | 🟢 | `client/DEPRECATED.md`; `.gitlab-ci.yml` builds `./front/scientry`; compose DEV context `./front/scientry` |
| Hard delete `client/` | ⚫ not done | Correct — operator residual after prod window |
| Planning docs archive | 🟢 | `archive/vue-planning/` (+ root stubs) |

**P11 phase call:** **🟢 Cutover-prep done; production cutover not complete.**

---

## Gate commands (this host)

```text
Node: v18.19.1
cd front/scientry && npx tsc --noEmit     → exit 0
npm run lint                             → exit 0 (6 warnings, 0 errors)
npm test (vitest)                        → 22 passed, 1 skipped (live smoke)
```

**Lint warnings (non-blocking):** unused eslint-disable on login; React Compiler skip on `useVirtualizer`; unused `link` + missing deps in relationship graph; missing deps in records-edit-modal; unused `defaultOpen` in sidebar.

**Not run:** `next build`, Playwright against a live stack (Node 18 / Next 16 constraint). Docker image builds on `node:20-alpine` — that path is the intended production gate.

---

## Orphan / scaffold scan

| Name | Result |
|---|---|
| `records-table` / `create-model-dialog` / `create-record-dialog` | **Absent** from `front/scientry` (no orphan files). Mentions only in master plan / graphify corpus. |
| `quick-actions` | **Wired** — `components/quick-actions.tsx` + `lib/quick-actions.ts`; used on dashboard, projects, project, model layout, docs, admin users/audit. |
| `project-select` | **Wired** — `app-sidebar.tsx`. |
| `create-project-dialog.tsx` | **Misnamed thin wrapper** (Button → `/projects/new`), not a dialog; used on dashboard. Not an orphan; rename optional. |
| `lib/mock-data.ts` | **Deleted** (confirmed absent). |
| `console.log` in app TS/TSX | **None** found. |

---

## §26 Metrics for “done”

| Dimension | Target | Status |
|---|---|---|
| API coverage | 100% UI endpoints + contract tests | 🟡 Mocked contracts cover main paths; live optional smoke only; not every `lib/api.ts` function has a live seeded assertion. |
| Feature parity | zero 🔴; every ⚫ reasoned | 🟢 Per checklist + this pass (no new 🔴). |
| Mock data | zero; file deleted | 🟢 |
| Stub handlers | zero log-only / “to be implemented” | 🟢 No `console.log`; no “to be implemented” strings found as stubs. |
| Role correctness | four roles vs flow matrix | 🟡 Unit matrix 🟢; live four-role E2E **not** executed on this host. |
| Error handling | mutation success/failure visible | 🟢 `notify` + boundaries (spot-check, not every path). |
| Accessibility | keyboard tables/dialogs; aria-sort; named icon buttons | 🟡 Partial (`aria-sort` yes; full pass deferred). |
| Performance | 50k-record responsive; LCP &lt; 2.5s | 🟡 Virtualization present; LCP/50k **unverified**. |
| Dead code | scaffolds + unused deps removed | 🟢 Named scaffolds gone; prior dep prune claimed in audit report (not re-diffed package-by-package here). |

---

## Counts — remaining 🔴 / 🟡

### 🔴 — **0**

No open feature defects found that reintroduce Part II reds.

### 🟡 — **6** (honest residual set)

| # | Item | Source |
|---|---|---|
| 1 | Model page independent schema fetch (architectural leftover; SWR-deduped) | Checklist |
| 2 | Full WCAG contrast audit deferred | Checklist / P10 |
| 3 | Audit entry → exact record (links to list only) | Checklist |
| 4 | **P9 RSC shells incomplete** (dashboard / project / model / records still client SPA) | Adversarial vs master plan P9 objective |
| 5 | §26 performance metrics unverified (LCP, 50k) | Adversarial |
| 6 | Live Playwright + four-role E2E not run on this environment | Adversarial / P11 operator |

**Plus documented ⚫ drops** (not defects): quick-create modal, YAML draft import, `/records/edit` route, `/admin/settings`, `analysis` tab, Cmd+K palette, unused TSV helpers, `getRecordStats` UI, multi-step wizard stepper.

---

## Operator residuals (production cutover)

From `plans/P11-cutover.md` + this audit:

1. Use **Node ≥ 20.9** (or Docker `node:20-alpine`) for `next build` / Playwright.  
2. Seed four roles; set `E2E_*`; run `npm run test:e2e` once on staging.  
3. Confirm Traefik `/lims` → container **port 3000** + image built with `BASE_PATH=/lims`.  
4. Smoke legacy bookmarks (`/users`, `/projects/:id/:model`).  
5. Optional Lighthouse on dashboard + project detail.  
6. **Hard-delete `client/`** only after successful prod cutover + retention window.  
7. Optional: deepen RSC on dashboard/project/model pages (close P9 architectural 🟡).

---

## Overall “migration done?” input

**Call it done as: functional feature migration + in-repo cutover preparation.**

- Vue behavioural surface is largely replaced in `front/scientry`.  
- CI/compose point at Next; soft decommission of `client/` is documented.  
- Parity checklist, redirects, BASE_PATH, Vitest contracts/permissions, Playwright scaffolding exist.  
- Typecheck/lint/unit gates are green on this host.

**Do not call it done as: production-cutover-complete.**

- `client/` still on disk and is the rollback path.  
- Live E2E / Lighthouse / four-role runtime matrix pending.  
- Host Node 18 cannot prove the Next 16 production build outside Docker.  
- P9’s RSC objective remains partially unmet (acceptable residual, must not be papered over as 🟢 architecture).

**Recommended label for program status:**  
`MIGRATION_FUNCTIONAL_DONE / CUTOVER_PREP_DONE / PROD_CUTOVER_PENDING`
