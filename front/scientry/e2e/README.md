# Playwright E2E (Phase 11)

Nine happy-path flows from the migration plan (login → user admin), plus a researcher write-gating check.

## Prerequisites

1. **Node.js ≥ 20.9** (Next.js 16). This sandbox often has 18.x — upgrade before running.
2. Flask API reachable (e.g. `docker-compose -f docker-compose-DEV.yml up lims_db lims_server`).
3. Next app: `API_PROXY_TARGET=http://localhost:5010 npm run dev` from `front/scientry`.
4. Seeded users for each role you want to exercise.

## Environment

| Variable | Purpose |
|---|---|
| `E2E_BASE_URL` | Required to *run* tests (e.g. `http://127.0.0.1:3000`). If unset, every flow is skipped. |
| `E2E_ADMIN_USER` / `E2E_ADMIN_PASSWORD` | Admin login |
| `E2E_PM_USER` / `E2E_PM_PASSWORD` | Project manager (optional) |
| `E2E_DM_USER` / `E2E_DM_PASSWORD` | Data manager (optional) |
| `E2E_RESEARCHER_USER` / `E2E_RESEARCHER_PASSWORD` | Researcher (role-matrix test) |
| `E2E_PROJECT_ID` | Existing `name_version` project |
| `E2E_MODEL_NAME` | Model inside that project |

## Commands

```bash
cd front/scientry
npm install
npx playwright install chromium
export E2E_BASE_URL=http://127.0.0.1:3000
export E2E_ADMIN_USER=... E2E_ADMIN_PASSWORD=...
export E2E_PROJECT_ID=... E2E_MODEL_NAME=...
npm run test:e2e
```

Without `E2E_BASE_URL`, `npm run test:e2e` still exits 0 with all tests skipped.

## Role matrix (manual + automated)

| Role | Expected write surface |
|---|---|
| `admin` | All QuickActions; user admin; archive; model CRUD |
| `project_manager` | Create project/model; edit data for membership; manage users (not delete) |
| `data_manager` | Record/TSV/file writes for membership; no model/project structure |
| `researcher` | Read-only — no QuickActions, no Gated write buttons |

Unit coverage of the same matrix lives in `lib/permissions.test.ts` (always runs via `npm test`).

## Legacy URL smoke (optional)

With the app up, confirm redirects:

- `/users` → `/admin/users`
- `/audit-logs` → `/admin/audit-logs`
- `/projects/{id}/{model}/records` → `/projects/{id}/models/{model}/records`
