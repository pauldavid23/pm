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
- Frontend E2E (app must be running; resets the board): `cd frontend && npm run test:e2e`

Plan and design notes are in `docs/`.
