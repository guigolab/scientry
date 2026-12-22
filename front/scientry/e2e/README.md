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
| `E2E_BASE_URL` | Required to *run* tests (e.g. `http://127.0.0.1:3000`). If unset, every flow is skipped locally. |
| `E2E_REQUIRED=1` | **Set this in CI.** Missing `E2E_BASE_URL`, credentials, fixtures or Node < 20 then FAIL the run instead of skipping. |
| `E2E_ADMIN_USER` / `E2E_ADMIN_PASSWORD` | Admin login |
| `E2E_PM_USER` / `E2E_PM_PASSWORD` | Project manager, member of `E2E_PROJECT_ID` only (NOT of `E2E_OTHER_PROJECT_ID`) |
| `E2E_DM_USER` / `E2E_DM_PASSWORD` | Data manager, member of `E2E_PROJECT_ID` |
| `E2E_RESEARCHER_USER` / `E2E_RESEARCHER_PASSWORD` | Researcher, member of `E2E_PROJECT_ID` |
| `E2E_PROJECT_ID` | Existing, non-archived `name_version` project |
| `E2E_MODEL_NAME` | Model inside that project (any model; flows 4-8, 10) |
| `E2E_OTHER_PROJECT_ID` | Second existing project the PM is not a member of |
| `E2E_TARGET_USER` | Researcher that is a member of BOTH `E2E_PROJECT_ID` and `E2E_OTHER_PROJECT_ID` (flow 11 edits it as PM) |
| `E2E_MULTI_MODEL_NAME` | Model in `E2E_PROJECT_ID`, no parent, with attributes `sample_id` (text, the only identifier part) and `tags` (select, **multi**, choices `alpha`, `beta`, `gamma`) |

## Required seed data

The suite never seeds a database. Create these once, by hand or with your own provisioning:

- Users: admin, one project manager, one data manager, one researcher, plus `E2E_TARGET_USER` (researcher), with the memberships listed above.
- Projects: `E2E_PROJECT_ID` and `E2E_OTHER_PROJECT_ID`, both active (not archived).
- Models in `E2E_PROJECT_ID`: `E2E_MODEL_NAME` and `E2E_MULTI_MODEL_NAME` as described.
- Flow 5 (record edit) additionally needs at least one record in `E2E_MODEL_NAME`.

Specs create data prefixed `e2e_` and clean up what they can: model-builder flows delete their models, but
flows 2 (project), 11 (data-manager user) and 13 (records) leave `e2e_*` rows behind; an admin can delete them
periodically. Flow 11 temporarily rewrites `E2E_TARGET_USER`'s roles/projects only by re-saving the same values.

## Spec map

| Spec | Covers |
|---|---|
| 01-09 | Original smoke flows (admin) |
| 10-role-gating | Login/logout + landing per role; `/projects/new` access; add-record / import / new-model controls and `?action=` deep links per role; legacy `/records/edit` redirect |
| 11-user-management | PM creates a data manager; PM edit keeps hidden memberships; PM sees DM role checked; DM/researcher blocked |
| 12-model-builder | Remove parent clears it; reserved/duplicate keys blocked inline; Enter in options, spaces in name |
| 13-records-and-tsv | Blank/duplicate TSV headers; persistent failure panel; imported multi-select survives edit |

> Status: all 35 tests passed on 2026-12-22 against a fresh Mongo 6 + the production server image (Python 3.7).
> One-command run: `e2e/run.sh` (compose stack from `docker-compose-E2E.yml`, `e2e/seed.mjs` fixtures, Next dev server, Playwright).
> Set `E2E_CHROMIUM_PATH` to reuse an installed Chromium instead of downloading the build Playwright wants.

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

Without `E2E_BASE_URL` (and without `E2E_REQUIRED=1`), `npm run test:e2e` still exits 0 with all tests skipped. With `E2E_REQUIRED=1` it exits non-zero.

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
