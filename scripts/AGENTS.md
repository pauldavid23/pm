# Scripts

Start and stop the app container (wrappers around `docker compose` using the root `compose.yaml`).

- Mac/Linux: `scripts/start.sh`, `scripts/stop.sh`
- PC (PowerShell): `scripts\start.ps1`, `scripts\stop.ps1`

Start builds the image and runs it at http://localhost:8000.

- E2E tests: `scripts/test-e2e.sh` (Mac/Linux), `scripts	est-e2e.ps1` (PC). Starts a separate test copy (`docker compose -p pm-test`, port 8001 via `PORT`, own `pm-test_data` volume), waits for the health check, runs Playwright with `BASE_URL=http://localhost:8001`, and always removes the copy and its data afterwards. Extra arguments are passed to Playwright.
