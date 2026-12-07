# Kanban Studio

A single-board Kanban app with an AI assistant that can create, edit, move and delete cards.

Next.js frontend (static export) served by a FastAPI backend, SQLite storage, AI via OpenRouter, all in one Docker container.

## Run

Needs Docker and an `OPENROUTER_API_KEY` in `.env` at the project root.

- Start: `scripts/start.sh` (Mac/Linux) or `scripts\start.ps1` (PC)
- Stop: `scripts/stop.sh` or `scripts\stop.ps1`

Open http://localhost:8000 and sign in with `user` / `password`.

## Test

- Backend: `docker compose exec app uv run --no-sync pytest` (add `-m "not integration"` to skip real AI calls)
- Frontend unit: `cd frontend && npm test`
- Frontend E2E: `scripts/test-e2e.sh` or `scripts	est-e2e.ps1`. Runs against a separate test copy of the app on port 8001 with its own database, then removes it, so your board is not touched.

## Deploy to Azure

Live demo: https://kanban-ai.pauldavidgelario.com (container app `kanban-ai` in resource group `rg-mywebsite`).

To release a new version (bump the tag each time):

```bash
az acr build -r pauldavidgelario -t kanban-ai:v2 -t kanban-ai:latest --platform linux/amd64 --no-logs .
az containerapp update -n kanban-ai -g rg-mywebsite --image pauldavidgelario.azurecr.io/kanban-ai:v2
```

- The OpenRouter key is the container app secret `openrouter-key`.
- The database is on the Azure Files share `kanban-ai-data` (storage account `pauldavidgelariokanban`), mounted at `/app/data` with `nobrl`, which SQLite needs on this kind of share.
- `RESET_DAILY=true` is set there, so the shared demo board goes back to the default cards once a day (from 00:00 UTC, 8:00 AM in Manila). It is off locally.
- Keep max replicas at 1: sessions are in memory and SQLite has a single writer. It scales to zero when idle, so the first visit takes 30 seconds or more.

Plan and design notes are in `docs/`.
