# Soft-decommissioned Vue SPA (Phase 11).
#
# The live frontend is now `front/scientry/` (Next.js). This directory is kept
# on disk for rollback reference only — do not build or deploy it from CI/compose.
#
# Rollback: revert `.gitlab-ci.yml` + `docker-compose*.yml` to build `./client`,
# redeploy the previous `lims_client` image tag, and remove Next redirects if needed.
# See `front/scientry/plans/P11-cutover.md`.
#
# Original Vue app README content (if any) lived in package scripts / Vite config.
