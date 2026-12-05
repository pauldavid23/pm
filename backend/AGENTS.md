# Backend

FastAPI app (Python 3.14, managed with uv) that serves the API under `/api` and static files at `/`.

- `app/main.py` - FastAPI app; `GET /api/health`; includes routers; mounts `static/` at `/`.
- `app/auth.py` - hardcoded `user`/`password` sign in. `POST /api/login` sets an HTTP-only `session` cookie, `POST /api/logout`, `GET /api/me`. Sessions live in memory. Use the `CurrentUser` dependency to protect routes.
- `app/models.py` - Pydantic `Board` / `Column` / `Card` matching the frontend `BoardData` shape; validates that every card is in exactly one column.
- `app/db.py` - SQLite (stdlib `sqlite3`): schema, `init_db` (run at startup), `get_board` (creates the default board on first use), `save_board` (full replace in one transaction; columns are fixed). See `docs/DATABASE.md`.
- `app/ai.py` - OpenAI SDK client pointed at OpenRouter (`OPENROUTER_API_KEY` from `.env`), model `openai/gpt-oss-120b`; `ask(prompt)` and `structured(messages, response_format)` (Structured Outputs via `chat.completions.parse`, routed only to OpenRouter providers that support it).
- `app/chat.py` - `POST /api/chat` `{message, history}`. Sends the system prompt, the board (nested: cards listed inside columns), history and message to the AI. The AI replies `{message, actions}`; `apply_actions` applies card create/update/move/delete all-or-nothing and the board is saved. Returns `{message, board | null}`.
- `app/board.py` - `GET /api/board`, `PUT /api/board` (signed-in only; invalid boards return 422).
- `static/` - the built frontend, copied in by the Docker build (not in git).
- `tests/` - pytest tests using FastAPI `TestClient`. `conftest.py` gives every test its own temp database and a signed-in `client` fixture.

The container is built from the root `Dockerfile` and run with `compose.yaml` (port 8000, `.env` loaded, `data` volume at `/app/data`).

No local Python is required. Run tests inside the running container:

    docker compose exec app uv run --no-sync pytest

Tests marked `integration` call the real OpenRouter API; skip them with `-m "not integration"`.

To change dependencies, edit `pyproject.toml` and relock (from the project root):

    docker run --rm -v "<abs path>/backend:/app" -w /app ghcr.io/astral-sh/uv:python3.14-trixie-slim uv lock
