# Runs the E2E tests against a separate test copy of the app (port 8001, own database),
# then removes it. The app on port 8000 and its board are not touched.
# Extra arguments are passed to Playwright, e.g. scripts\test-e2e.ps1 -g "renames"
$compose = Join-Path $PSScriptRoot "../compose.yaml"
$env:PORT = "8001"
try {
    docker compose -f $compose -p pm-test up -d --build --wait
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $env:BASE_URL = "http://localhost:8001"
    Push-Location (Join-Path $PSScriptRoot "../frontend")
    npx playwright test @args
    $status = $LASTEXITCODE
    Pop-Location
}
finally {
    docker compose -f $compose -p pm-test down -v
    Remove-Item Env:PORT, Env:BASE_URL -ErrorAction SilentlyContinue
}
exit $status
