#!/usr/bin/env sh
# Runs the E2E tests against a separate test copy of the app (port 8001, own database),
# then removes it. The app on port 8000 and its board are not touched.
# Extra arguments are passed to Playwright, e.g. scripts/test-e2e.sh -g "renames"
cd "$(dirname "$0")/.."
trap 'PORT=8001 docker compose -p pm-test down -v' EXIT
PORT=8001 docker compose -p pm-test up -d --build --wait || exit 1
cd frontend && BASE_URL=http://localhost:8001 npx playwright test "$@"
