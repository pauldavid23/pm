# Backend

FastAPI app (Python 3.14, managed with uv) that serves the API under `/api` and static files at `/`.

- `app/main.py` - FastAPI app; `GET /api/health`; includes routers; mounts `static/` at `/`.
- `app/auth.py` - hardcoded `user`/`password` sign in. `POST /api/login` sets an HTTP-only `session` cookie, `POST /api/logout`, `GET /api/me`. Sessions live in memory. Use the `CurrentUser` dependency to protect routes.
- `static/` - the built frontend, copied in by the Docker build (not in git).
- `tests/` - pytest tests using FastAPI `TestClient`.

The container is built from the root `Dockerfile` and run with `compose.yaml` (port 8000, `.env` loaded, `data` volume at `/app/data`).

No local Python is required. Run tests inside the running container:

    docker compose exec app uv run --no-sync pytest

To change dependencies, edit `pyproject.toml` and relock (from the project root):

    docker run --rm -v "<abs path>/backend:/app" -w /app ghcr.io/astral-sh/uv:python3.14-trixie-slim uv lock
