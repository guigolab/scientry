#!/usr/bin/env bash
# Runs the server test suite in a throwaway container with the PRODUCTION Python (3.7) on a copy of the repo,
# so nothing is written into the checkout. Usage: server/tools/docker-test.sh [python-image] [pytest args]
# Tests need the real project spec at /server/project-spec.json (the committed server/ copy is a 0-byte artifact).
set -euo pipefail
REPO="$(cd "$(dirname "$0")/../.." && pwd)"
IMAGE="${1:-python:3.7-slim}"; shift || true
docker run --rm -v "$REPO":/repo:ro -w /repo/server "$IMAGE" bash -c '
  cp -r /repo /work && ln -s /work/server /server && cp /repo/project-spec.json /server/project-spec.json
  cd /server && pip install -q -r requirements-dev.txt 2>&1 | grep -E "^ERROR" || true
  PYTHONDONTWRITEBYTECODE=1 python -m pytest -q "$@"' _ "$@"
