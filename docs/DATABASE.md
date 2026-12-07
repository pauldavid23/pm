# Database

SQLite via Python's stdlib `sqlite3`, no ORM. Schema: `docs/schema.json`.

## Storage

- File: `/app/data/app.db` inside the container, on the `data` Docker volume, so it survives restarts and rebuilds. Set by `DB_PATH` in `app/db.py`; tests point it at a temp file.
- On startup the app opens the file (SQLite creates it if missing), enables `PRAGMA foreign_keys = ON`, and runs `CREATE TABLE IF NOT EXISTS` for every table.
- Daily reset (public demo only): with `RESET_DAILY=true`, the first board load of each UTC day puts the default board back. The day of the last reset is stored in the file's `PRAGMA user_version`. Off by default, so a local board is never reset.
- Resetting all data: `docker compose down -v` (removes the volume).

## Tables

- `users` - one row per user. The hardcoded `user` is inserted on startup (`INSERT OR IGNORE`).
- `boards` - one per user (`UNIQUE user_id`).
- `board_columns` - the 5 columns of a board, ordered by `position`.
- `cards` - cards on a board, each in one column, ordered by `position` within that column.

Column and card ids are the string ids the frontend already uses (`col-backlog`, `card-1`, `card-x1y2z3`). They are unique per board, so the primary keys are `(board_id, id)`. This lets every new user start with the same default ids.

## Mapping to the API

The API uses the frontend's `BoardData` shape:

```json
{
  "columns": [{ "id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"] }],
  "cards": { "card-1": { "id": "card-1", "title": "...", "details": "..." } }
}
```

- `columns` array order maps to `board_columns.position`; `cardIds` order maps to `cards.position`.
- `GET /api/board`: if the user has no board yet, create one from the default board (same content as the current demo), then read columns and cards ordered by position and build `BoardData`.
- `PUT /api/board`: in a single transaction, delete the board's cards and columns and insert the new ones. The whole board is replaced each time, which also covers AI updates.

## Validation on save

- Column ids must match the board's existing column ids (columns are fixed; only titles can change).
- Every id in a column's `cardIds` must exist in `cards`, and every card must appear in exactly one column.
- Card titles must be non-empty.

Invalid boards are rejected with 422 and nothing is saved. This also protects the board from a bad AI response.
