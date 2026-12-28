> **Historical document (August 2026).** Kept for the record, not as current status: the audit in `FINDINGS_AND_PENDING.md` found claims here that were wrong (for example that the YAML backend is gone, or that parity was complete). For the current state read `FINDINGS_AND_PENDING.md` and `PARITY_GAPS.md`.

# Scientry — Next.js Migration Final Audit

**Audit date:** 2026-08-16  
**Scope:** Consolidate five parallel final-migration workstreams into one authoritative “is the migration done?” verdict.  
**Sources (authoritative for this pass):**

| Workstream | File |
|---|---|
| A — Data layer, API, quirks, decisions | [`front/scientry/.audit/A-data-layer.md`](front/scientry/.audit/A-data-layer.md) |
| B — Auth, roles, project & model lifecycle (P1–3) | [`front/scientry/.audit/B-auth-lifecycle.md`](front/scientry/.audit/B-auth-lifecycle.md) |
| C — Records + TSV (P4–5) + records filter/a11y | [`front/scientry/.audit/C-records-tsv.md`](front/scientry/.audit/C-records-tsv.md) |
| D — Files, analytics, admin (P6–8) | [`front/scientry/.audit/D-files-analytics-admin.md`](front/scientry/.audit/D-files-analytics-admin.md) |
| E — Perf (P9), UX (P10), cutover (P11), §26 | [`front/scientry/.audit/E-perf-ux-cutover.md`](front/scientry/.audit/E-perf-ux-cutover.md) |

Supporting context (format only; not re-audited as ground truth): [`NEXTJS_MIGRATION_AUDIT_REPORT.md`](NEXTJS_MIGRATION_AUDIT_REPORT.md), master plan §26 metrics.  
**Method:** Deduplicate overlapping findings across A–E. No product-code changes in this pass.

**Legend:** 🟢 done / meets · 🟡 residual / partial / unverified · 🔴 missing or unsafe · ⚫ deliberately dropped / out of scope / operator-pending

---

## Executive verdict

**The Vue→Next migration is functionally done and cutover-prepared, but not production-cutover-complete.**

1. **(a) Functional frontend parity (Phases 0–10 code)** — **Yes.** UI-needed API surface, roles/gating, project/model/records/TSV/files/charts/admin/docs, stubs/mocks gone, and Phase 10 polish with documented deferrals are in `front/scientry`. Zero frontend feature 🔴 remain after dedupe.
2. **(b) Cutover-prep complete (Phase 11 scaffolding)** — **Yes.** Parity checklist, contract/permission unit tests, Playwright scaffolds, `BASE_PATH`/proxy/legacy redirects, soft `client/` decommission, and CI/compose pointing at Next are in repo.
3. **(c) Production cutover complete** — **No.** Live E2E on Node ≥20.9, four-role runtime matrix, Lighthouse/50k proof, hard-delete of `client/`, and verified deploy have not been executed. Label: `MIGRATION_FUNCTIONAL_DONE / CUTOVER_PREP_DONE / PROD_CUTOVER_PENDING`.

**Deduped residual counts (migration-facing):**

| Severity | Count | Notes |
|---|---:|---|
| 🔴 Frontend feature defects | **0** | No Part II feature reds reintroduced |
| 🔴 Backend security debt (out of FE programme) | **3** | Quirks 6, 8, 9; decision #11 still open |
| 🟡 Actionable / deferred residuals | **14** | See residual list below (deduped across A–E) |
| ⚫ Documented drops / operator-only | **10** | Intentional scope exits + prod cutover steps |

---

## Phase-by-phase summary (0–11)

| Phase | Overall | One-line status |
|---|---|---|
| **0** Foundation / data primitives | 🟢 | Types, `apiFetch`, SWR, notify, D-01–D-23 client layer aligned (A) |
| **1** Auth, roles, gating | 🟢 | Permissions / `Gated` / banner / logout met; soft deep-link residuals (B) |
| **2** Project lifecycle | 🟢 | Archive, template→`/projects/new`, real card counts (B) |
| **3** Model lifecycle | 🟢 | CRUD, controlled/override, typed delete (B) |
| **4** Records core | 🟢 | Form, delete/related, paging + TanStack Virtual, toasts (C) |
| **5** TSV import/export | 🟢 | Wizard, UPDATE, ref gate, filtered export (C) |
| **6** Files / links | 🟢 | Protocols/images + upload/download/zip/delete; `analysis` ⚫ (D) |
| **7** Analytics / charts | 🟢 | Trend/distribution, PNG, `globalLookup`, filter-aware builder, graph/tree (D) |
| **8** Admin / platform | 🟢 | Activity feed, users/`data_manager`, audit filters, `/docs`; settings ⚫ (D) |
| **9** Performance / rendering | 🟡 / 🟢 | Nav UX, boundaries, virtualization, dynamics **🟢**; broad RSC shells only **partial** (E) — see reconciliation below |
| **10** UX polish | 🟢 | Empty states, filters D-22/D-23, shortcuts (sans Cmd+K), phone guards; WCAG full pass deferred (C+E) |
| **11** Parity & cutover | 🟢 prep / ⚫ prod | In-repo cutover prep **🟢**; live prod cutover **not done** (E) |

---

## Reconciliation notes (explicit)

### Workstream B — deep links, `/projects/new`, archived upload pick/drag

**Not true blockers for calling the migration “functionally done.”**

| Residual | Why non-blocking | Why still track |
|---|---|---|
| `?action=*` / deep links open write UIs without a capability check; `/projects/new` not role-gated in middleware | Visible chrome is gated elsewhere; researchers still cannot successfully mutate if the API enforces roles (B). Soft leak of *affordance*, not of *capability*. | Harden so URL entry matches button gating |
| Archived upload page still allows file pick/drag; only Upload submit is `Gated` | Submit blocked + permission empty-state when `!canEditData` (B, D). Read-only intent is mostly met | Disable drop zone / chooser when `isArchived` for full read-only UX |

Treat these as **acceptable residuals / hardening follow-ups**, not as reopeners of Phase 1–6 acceptance.

*(Related B polish, also non-blocking: controlled-mode model **name** still editable — prior Phase 0–8 audit treated rename-with-redirect as Vue-parity intentional; B flags it as a soft gap. Do not block “done” on this.)*

### Workstream E — Phase 9 RSC shells vs “Phase 9 done”

**Reconcile as: Phase 9 is done for shipping cutover-prep UX, not as “App Router fully exploited.”**

- **Delivered 🟢:** real `loading.tsx` skeletons, route `error.tsx` / `not-found.tsx`, dashboard widget Suspense, SWR keys + mutation invalidation, records virtualization, `next/dynamic` for heavy charts/graph/TSV, RSC prefetch on **project layout** (schema+project fallback) and **admin users/audit** pages.
- **Not delivered (🟡 architectural):** dashboard, projects list, project page, model page, and records page remain `"use client"` SPA shells. Master-plan P9 objective (“server-render read-heavy shells… not Vue SPA transplanted”) is only **partially** met.
- Earlier “Phase 9 🟢 Done” wording in the historical audit report **overstates** the RSC architecture claim. Correct label: **🟢 navigation/streaming/virtualization / 🟡 RSC breadth**.

This does **not** block (a) or (b) above. It **must not** be papered over when claiming architectural migration completeness. Closing it is an optional post-cutover hardening item (E operator list).

---

## Deduplicated residual gap list

Only actionable or deliberately deferred items. Tagged for “migration done” ((a)/(b) vs (c)).

### Blocking for production-cutover “done” ((c)) — operator

| ID | Item | Severity | Blocking? |
|---|---|---|---|
| O1 | Run Playwright nine flows + four-role matrix on Node ≥20.9 / Docker `node:20` against seeded staging | 🟡 | **Yes for (c)** |
| O2 | Verify Traefik `/lims` → port 3000 + image `BASE_PATH=/lims`; smoke legacy redirects | 🟡 | **Yes for (c)** |
| O3 | Hard-delete `client/` after successful prod window + retention | ⚫ | **Yes for (c)** (correctly not done yet) |
| O4 | Optional Lighthouse LCP &lt; 2.5s + 50k-record responsiveness proof | 🟡 | Soft for (c); hard for §26 performance bar |

### Non-blocking for (a)/(b) — residuals

| ID | Item | Sources | Blocking for “functional done”? |
|---|---|---|---|
| R1 | P9 RSC shells incomplete (most read pages still client SPA) | E | **No** — document as architectural 🟡 |
| R2 | Deep-link / `/projects/new` capability soft gaps | B | **No** — see reconciliation |
| R3 | Archived upload pick/drag still enabled | B | **No** — see reconciliation |
| R4 | Contract tests under-cover links + TSV/XHR paths | A, E | **No** — deepen when convenient |
| R5 | Full WCAG / dark-mode contrast audit deferred | D, E, P10 | **No** — documented deferral |
| R6 | Audit entry → records **list**, not specific record | D, E | **No** — best-effort accepted |
| R7 | Model page independent schema fetch (SWR-deduped) | E, prior audit | **No** |
| R8 | URL filter sync not bidirectional on browser back/forward | C | **No** — share/reload OK |
| R9 | TSV “progress” = upload bytes, not server row processing | C | **No** — AC still met |
| R10 | Unused TSV utils (`getColumnValues`, etc.) / model-form select-from-column not ported | C, A | **No** — polish / Vue sub-feature |
| R11 | Session death mid-edit loses unsaved modal state (401 hard redirect) | A | **No** — URL resume only |
| R12 | Empty `app/admin/settings/` directory remnant | A, D | **No** — cosmetic |
| R13 | `ProjectCard` empty `lead` / `members` presentation fields | A | **No** |
| R14 | Cmd/Ctrl+K palette + cell arrow/Tab edit nav deferred | E, P10 | **No** — ⚫/deferred |

### Backend debt (not FE migration blockers; still real)

| ID | Item | Severity |
|---|---|---|
| B1 | Quirk 6 — link DELETE uses `project_access_required` | 🔴 backend |
| B2 | Quirk 8 — unauthenticated schema / lookup / stats | 🔴 backend |
| B3 | Quirk 9 — plaintext passwords | 🔴 backend |
| B4 | §24 decision #11 — backend fixes in programme? still **open** | 🔴 open |
| B5 | Quirk 7 — `GET /projects` enumeration (UI mitigated) | 🟡 backend |
| B6 | Stale `lims-schema.yaml` OpenAPI | 🟡 docs |

---

## Documented ⚫ drops (reasoned)

| Item | Reason |
|---|---|
| Multi-step `/projects/new` Details→Models→Review stepper | Deferred polish; single-page wizard ships |
| Vue `UseTemplateModal` preview | Replaced by `?template=` → `/projects/new` |
| `/admin/settings` page | No settings API; route removed (empty dir leftover only) |
| `analysis` link type as nav tab | Vue parity / §24 #6 |
| Cmd/Ctrl+K command palette | Explicit P10 deferral |
| Dedicated `/records/edit` route | Modal edit chosen (§24 #2) |
| YAML draft import / quick-create modal | Scope exits |
| `GET /links/stats/{field}` Next wrapper | Unused by protocols/images UI |
| `getRecordStats` as chart driver | Charts use `getModelFieldStats` |
| Hard-delete `client/` | Operator residual after prod cutover |

---

## §26 metrics (consolidated)

| Dimension | Target | Final status |
|---|---|---|
| API coverage | UI endpoints + contract tests | 🟢 UI surface · 🟡 contract depth (links/XHR) |
| Feature parity | zero 🔴; every ⚫ reasoned | 🟢 |
| Mock data | zero; file deleted | 🟢 |
| Stub handlers | no log-only / “coming soon” | 🟢 |
| Role correctness | four roles vs matrix | 🟢 unit · 🟡 live E2E pending |
| Error handling | mutation success/failure visible | 🟢 (spot-check) |
| Accessibility | keyboard, `aria-sort`, named icons | 🟡 partial; full WCAG deferred |
| Performance | 50k responsive; LCP &lt; 2.5s | 🟡 virtualization present; metrics unverified |
| Dead code | scaffolds + unused deps removed | 🟢 named scaffolds gone |

---

## Operator residuals for production cutover

From Workstream E (`plans/P11-cutover.md`) and consolidated gaps:

1. Use **Node ≥ 20.9** (or Docker `node:20-alpine`) for `next build` and Playwright — host Node 18 cannot prove the Next 16 production build outside Docker.
2. Seed four roles; set `E2E_*`; run `npm run test:e2e` once on staging.
3. Confirm Traefik `/lims` → container **port 3000** + image built with `BASE_PATH=/lims`.
4. Smoke legacy bookmarks (`/users`, `/audit-logs`, `/projects/:id/:model`).
5. Optional Lighthouse on dashboard + project detail; optional 50k-record smoke.
6. **Hard-delete `client/`** only after successful prod cutover + retention window.
7. Optional: deepen RSC on dashboard/project/model/records (close P9 architectural 🟡); deepen contract tests for links/TSV XHR; harden deep-link + archived upload affordances.

Host gates already green on audit host (E): `tsc --noEmit` exit 0; lint 0 errors; vitest 22 passed / 1 skipped (live smoke).

---

## Recommended program status label

```text
MIGRATION_FUNCTIONAL_DONE / CUTOVER_PREP_DONE / PROD_CUTOVER_PENDING
```

| Question | Answer |
|---|---|
| Can we retire Vue as the product frontend *in code*? | **Yes** — Next owns the surface; `client/` soft-deprecated |
| Can we flip production traffic? | **After** operator residuals O1–O3 (and preferably O4) |
| Is the programme “closed”? | **Close implementation;** keep a short cutover/ops checklist open |

---

## Source map

Claims in this document are consolidated exclusively from:

- [`front/scientry/.audit/A-data-layer.md`](front/scientry/.audit/A-data-layer.md)
- [`front/scientry/.audit/B-auth-lifecycle.md`](front/scientry/.audit/B-auth-lifecycle.md)
- [`front/scientry/.audit/C-records-tsv.md`](front/scientry/.audit/C-records-tsv.md)
- [`front/scientry/.audit/D-files-analytics-admin.md`](front/scientry/.audit/D-files-analytics-admin.md)
- [`front/scientry/.audit/E-perf-ux-cutover.md`](front/scientry/.audit/E-perf-ux-cutover.md)
