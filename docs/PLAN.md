# Project Plan

Checklists are ticked by the agent as work completes. Each part ends with its tests and success criteria.

## Key decisions (proposed)

- Single Docker image, multi-stage: Node stage runs `next build` with `output: "export"`; Python stage (uv) runs FastAPI with uvicorn and serves the exported site from `/` and the API under `/api`.
- `compose.yaml` runs the container on `http://localhost:8000`, loads `.env`, and mounts a named volume for the SQLite file (`/app/data/app.db`).
- Scripts: `scripts/start.sh` / `scripts/stop.sh` (Mac, Linux) and `scripts/start.ps1` / `scripts/stop.ps1` (PC), thin wrappers over `docker compose up -d --build` / `docker compose down`.
- Python: FastAPI, stdlib `sqlite3` (no ORM), `openai` SDK pointed at OpenRouter, pytest. Backend tests run inside Docker (no local Python needed).
- Auth: `POST /api/login` checks hardcoded `user`/`password` and sets an HTTP-only session cookie; sessions held in memory (a restart logs users out; fine for MVP). `POST /api/logout`, `GET /api/me`.
- Board API: `GET /api/board` returns the existing `BoardData` shape; `PUT /api/board` replaces the whole board in one transaction. The same full-board replacement is used for AI updates. This keeps frontend and AI logic simple.
- AI: Structured Outputs response `{ message, actions }`, where actions are card create/update/move/delete. The backend applies them and returns `{ message, board | null }` to the frontend. (Changed in Part 9 from a full-board response: the model sometimes copied a card instead of moving it, 7 of 20 runs; with actions, 20 of 20 were correct.)

## Part 1: Plan

- [x] Enrich this document with substeps, tests and success criteria
- [x] Create `frontend/AGENTS.md` describing the existing code
- [x] User reviews and approves the plan

Success: user approval.

## Part 2: Scaffolding

- [x] `backend/` uv project (`pyproject.toml`, `uv.lock`), `app/main.py` with FastAPI
- [x] `GET /api/health` returns `{"status": "ok"}`
- [x] Serve a placeholder `static/index.html` at `/` that calls `/api/health` and shows the result
- [x] `Dockerfile` (uv-based) and `compose.yaml` (port 8000, `.env`, data volume)
- [x] Start/stop scripts for Mac, Linux, PC in `scripts/`
- [x] Update `backend/AGENTS.md` and `scripts/AGENTS.md`

Tests:
- pytest: health endpoint returns 200 and expected JSON (FastAPI TestClient)
- Manual/automated: `scripts/start` then `curl localhost:8000/` returns the HTML and `curl localhost:8000/api/health` returns ok; `scripts/stop` stops the container

Success: one command starts the container; hello-world page and API call both work in a browser.

## Part 3: Add in Frontend

- [x] Set `output: "export"` in `next.config.ts`; confirm static build works (fonts, client components)
- [x] Dockerfile Node stage builds the frontend; Python stage copies `out/` and serves it at `/`
- [x] Remove the placeholder static page
- [x] Add card editing (title and details) to close the requirements gap
- [x] Point Playwright at the container (`baseURL` http://localhost:8000, override with `BASE_URL`); the `next dev` web server was dropped since later parts need the backend

Tests:
- Vitest: existing tests pass; new tests for card edit
- Playwright against the container: board loads with 5 columns, add card, edit card, move card, rename column
- pytest: `/` returns the built index.html

Success: `http://localhost:8000/` shows the working demo Kanban served by FastAPI.

## Part 4: Fake user sign in

- [x] Backend: `POST /api/login`, `POST /api/logout`, `GET /api/me`, in-memory sessions, HTTP-only cookie
- [x] Frontend: on load call `/api/me`; show a login form if not signed in, the board if signed in
- [x] Log out button in the board header
- [x] Error message on bad credentials

Tests:
- pytest: login success sets cookie; bad credentials return 401; `/api/me` 401 without cookie, 200 with; logout clears session
- Vitest: login form renders, submits, shows error on failure (fetch mocked)
- Playwright: unauthenticated visit shows login; wrong password shows error; correct login shows board; logout returns to login

Success: board is only visible after logging in with `user` / `password`; logout works.

## Part 5: Database modeling

- [x] Propose schema in `docs/schema.json` (tables, columns, types, keys)
- [x] Document approach in `docs/DATABASE.md`: SQLite file location, created on startup if missing, how the board is seeded for a new user, how `PUT /api/board` replaces rows in a transaction
- [x] User sign-off

Draft schema: `users(id, username UNIQUE)`, `boards(id, user_id UNIQUE FK)`, `columns(id, board_id FK, title, position)`, `cards(id, column_id FK, title, details, position)`. One board per user enforced by the unique `user_id`; supports multiple users.

Success: user approves the schema.

## Part 6: Backend

- [x] `app/db.py`: connect, create tables if not exist, seed user `user` and a default board (same content as current `initialData`)
- [x] `GET /api/board`: returns `BoardData` for the signed-in user
- [x] `PUT /api/board`: validates with Pydantic and replaces the user's columns and cards
- [x] Both routes require a session (401 otherwise)

Tests (pytest, temp DB per test):
- DB file and tables are created when missing
- Default board returned for a new user
- PUT then GET round-trips exactly (renames, moves, adds, deletes, ordering)
- Invalid payloads return 422; unauthenticated requests return 401
- Data persists across app restarts (new app instance, same DB file)

Success: all backend tests pass in Docker.

## Part 7: Frontend + Backend

- [x] `src/lib/api.ts`: `getBoard`, `saveBoard`
- [x] Board loads from `GET /api/board`; every change (move, rename, add, edit, delete) is saved with `PUT /api/board`
- [x] Remove reliance on `initialData` in the board component (kept only for tests if useful)
- [x] Simple loading state

Tests:
- Vitest: board renders data from mocked API; each action calls `saveBoard` with the expected board
- Playwright: make each kind of change, reload, change persists; restart container, change still persists

Success: the Kanban is persistent across reloads and container restarts.

## Part 8: AI connectivity

- [x] `app/ai.py`: OpenAI client with `base_url=https://openrouter.ai/api/v1`, key from `OPENROUTER_API_KEY`, model `openai/gpt-oss-120b`
- [x] Pytest-only check (no endpoint needed) that asks "What is 2+2?"

Tests:
- pytest (marked as integration, needs the key): response contains "4"

Success: a real round trip to OpenRouter succeeds from inside the container.

## Part 9: AI with board context and Structured Outputs

- [x] `POST /api/chat` with `{ message, history }`; the backend loads the user's board and sends system prompt + board JSON + history + message
- [x] Response schema (Pydantic, passed as `response_format`): `{ message: str, actions: CardAction[] }` (create/update/move/delete)
- [x] If there are actions, apply them all or none, save, and return `{ message, board }` to the frontend; invalid actions are not saved and a note is added to the message
- [x] Conversation history kept on the frontend and sent with each request (no DB storage for MVP)

Tests:
- pytest unit (AI client mocked): each action type; invalid actions rejected without saving; message-only response leaves board unchanged; board, history and message are sent to the AI
- pytest integration (real AI): add a card then move it with history; several changes in one request; a question leaves the board unchanged

Success: the AI reliably answers and can create, edit and move one or more cards.

## Part 10: AI chat sidebar

- [x] `ChatSidebar` component: message list, input, send button (purple), loading indicator, collapsible
- [x] Sends `{ message, history }` to `/api/chat`; appends replies
- [x] When the response includes a board, update board state immediately
- [x] Styling consistent with the color scheme

Tests:
- Vitest: sending a message renders user and AI messages; a response with a board updates the displayed board (fetch mocked)
- Playwright with route-mocked `/api/chat`: chat flow and board refresh
- Playwright manual check with real AI: ask it to add and move cards and see the board update

Success: the user can chat with the AI in a sidebar and see board changes appear without reloading.

Follow-up: the sidebar became a floating chat window (`ChatWidget`) that opens over the board instead of taking width from it.
