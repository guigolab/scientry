# P11 — Parity verification and cutover

Working notes for Phase 11. Master plan § Phase 11 (lines 1028–1059) is read-only.

## Delivered in-repo

| Item | Location |
|---|---|
| Parity checklist (🟢/🟡/⚫) | `../PHASE11_PARITY_CHECKLIST.md` |
| API contract tests (mocked `apiFetch`) | `../lib/api.contract.test.ts` |
| Role matrix unit tests | `../lib/permissions.test.ts` + `../lib/quick-actions.ts` |
| Playwright nine flows | `../e2e/` (+ `../e2e/README.md`) |
| Legacy redirects | `../next.config.ts`, `../middleware.ts` |
| Soft-decommission Vue client | `../../client/DEPRECATED.md`, compose + `.gitlab-ci.yml` |
| Planning doc archive | `../../archive/vue-planning/` |
| Audit status flip | `../../NEXTJS_MIGRATION_AUDIT_REPORT.md` |

## Deployment

### Topology

- **Prod:** GitLab CI builds images → `docker-compose.yml` + Traefik on `genome.crg.es` with `PathPrefix(/lims)`.
- **Dev compose:** `docker-compose-DEV.yml` builds `front/scientry` and publishes `:3000`.
- **Local:** `API_PROXY_TARGET=http://localhost:5010 npm run dev` (default in `next.config.ts`).

### `API_PROXY_TARGET`

| Environment | Value |
|---|---|
| Local Next → Flask | `http://localhost:5010` (default) |
| Compose network | `http://lims_server:5000` (CI build-arg + container env) |

Client browser calls stay same-origin `/api/*` (Next rewrite). Middleware / RSC call `API_PROXY_TARGET` directly (`lib/api-client.ts`, `middleware.ts`).

### Cookies (`SameSite` / `Secure`)

From `server/app.py`:

- Dev (`FLASK_ENV=development` or unset): `JWT_COOKIE_SAMESITE=Lax`, `JWT_COOKIE_SECURE=False`.
- Prod: `SameSite=None`, `Secure=True` (HTTPS Traefik).

Because the UI proxies `/api` same-origin, Lax is sufficient in dev; prod HTTPS + Secure matches Traefik TLS.

Dev CORS also allows `localhost:3000` (Next) in addition to Vite `:5173`.

### `basePath` / `BASE_PATH`

Vue used `VITE_BASE_PATH` + nginx `subpath.template` for `/lims`.

**Decision:** Next supports the same subpath via optional `BASE_PATH` → `next.config.ts` `basePath`.  
- Local: leave unset (app at `/`).  
- CRG prod image: build with `--build-arg BASE_PATH=/lims` (GitLab `BASE_PATH: /lims`).

Not deferred — implemented as env-driven `basePath`. Traefik port label updated to **3000** (Node server), not nginx `:80`.

## Verification commands

```bash
cd front/scientry
npm install
npm run typecheck    # tsc --noEmit
npm run lint
npm test             # vitest (permissions + api contracts)
# Node ≥ 20.9 required below:
npm run dev
E2E_BASE_URL=http://127.0.0.1:3000 npm run test:e2e
```

**This sandbox:** Node 18.19.1 — `next build` / live Playwright against Next may fail; unit/contract + lint/tsc are the gate here.

Live API contracts: `SCIENTRY_API_URL=http://localhost:5010 npm test` enables the skipIf-live smoke.

## Operator checklist (residual)

1. Upgrade CI/runtime Node to **≥ 20.9** before relying on `next build` outside Docker (Docker image already uses `node:20-alpine`).
2. Seed E2E users for all four roles; set `E2E_*` env vars; run Playwright once on a staging stack.
3. Confirm Traefik still routes `/lims` to the new container port **3000** after first Next deploy.
4. Smoke legacy bookmarks (`/users`, `/projects/:id/:model`).
5. **Hard delete `client/`** only after a successful prod cutover + retention window — not done in this phase (soft decommission only).
6. Optional Lighthouse pass (needs Node 20 + running app) — deferred.
7. Rotate/remove unused Vue registry tags when confident.

## Rollback

1. Revert `.gitlab-ci.yml` + `docker-compose.yml` to build/serve `./client` (nginx:80).
2. Redeploy previous `lims_client` image digest.
3. Keep `front/scientry` on the branch; no data migration required (same Flask API).
