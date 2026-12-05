docker compose -f "$PSScriptRoot/../compose.yaml" up -d --build
Write-Output "Running at http://localhost:8000"
