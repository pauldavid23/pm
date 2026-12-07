import os
import sqlite3
from contextlib import closing
from datetime import UTC, date, datetime
from pathlib import Path

from app.auth import USERNAME
from app.models import Board

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "app.db"

# Only set on the public demo: put the default board back on the first load of each day (UTC)
RESET_DAILY = os.environ.get("RESET_DAILY") == "true"

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS boards (
    id INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS board_columns (
    board_id INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    id TEXT NOT NULL,
    title TEXT NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (board_id, id)
);
CREATE TABLE IF NOT EXISTS cards (
    board_id INTEGER NOT NULL,
    id TEXT NOT NULL,
    column_id TEXT NOT NULL,
    title TEXT NOT NULL,
    details TEXT NOT NULL,
    position INTEGER NOT NULL,
    PRIMARY KEY (board_id, id),
    FOREIGN KEY (board_id, column_id) REFERENCES board_columns(board_id, id) ON DELETE CASCADE
);
"""

DEFAULT_BOARD = Board.model_validate(
    {
        "columns": [
            {"id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"]},
            {"id": "col-discovery", "title": "Discovery", "cardIds": ["card-3"]},
            {"id": "col-progress", "title": "In Progress", "cardIds": ["card-4", "card-5"]},
            {"id": "col-review", "title": "Review", "cardIds": ["card-6"]},
            {"id": "col-done", "title": "Done", "cardIds": ["card-7", "card-8"]},
        ],
        "cards": {
            "card-1": {"id": "card-1", "title": "Align roadmap themes", "details": "Draft quarterly themes with impact statements and metrics."},
            "card-2": {"id": "card-2", "title": "Gather customer signals", "details": "Review support tags, sales notes, and churn feedback."},
            "card-3": {"id": "card-3", "title": "Prototype analytics view", "details": "Sketch initial dashboard layout and key drill-downs."},
            "card-4": {"id": "card-4", "title": "Refine status language", "details": "Standardize column labels and tone across the board."},
            "card-5": {"id": "card-5", "title": "Design card layout", "details": "Add hierarchy and spacing for scanning dense lists."},
            "card-6": {"id": "card-6", "title": "QA micro-interactions", "details": "Verify hover, focus, and loading states."},
            "card-7": {"id": "card-7", "title": "Ship marketing page", "details": "Final copy approved and asset pack delivered."},
            "card-8": {"id": "card-8", "title": "Close onboarding sprint", "details": "Document release notes and share internally."},
        },
    }
)


class FixedColumnsError(ValueError):
    pass


def connect() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def init_db() -> None:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    with closing(connect()) as conn, conn:
        conn.executescript(SCHEMA)
        conn.execute("INSERT OR IGNORE INTO users (username) VALUES (?)", (USERNAME,))


def _write_board(conn: sqlite3.Connection, board_id: int, board: Board) -> None:
    conn.execute("DELETE FROM cards WHERE board_id = ?", (board_id,))
    conn.execute("DELETE FROM board_columns WHERE board_id = ?", (board_id,))
    conn.executemany(
        "INSERT INTO board_columns (board_id, id, title, position) VALUES (?, ?, ?, ?)",
        [(board_id, column.id, column.title, i) for i, column in enumerate(board.columns)],
    )
    conn.executemany(
        "INSERT INTO cards (board_id, id, column_id, title, details, position) VALUES (?, ?, ?, ?, ?, ?)",
        [
            (board_id, card_id, column.id, board.cards[card_id].title, board.cards[card_id].details, i)
            for column in board.columns
            for i, card_id in enumerate(column.cardIds)
        ],
    )


def _board_id(conn: sqlite3.Connection, username: str) -> int:
    """Return the user's board id, creating the default board on first use."""
    row = conn.execute(
        "SELECT boards.id FROM boards JOIN users ON users.id = boards.user_id WHERE users.username = ?",
        (username,),
    ).fetchone()
    if row:
        return row["id"]
    user_id = conn.execute("SELECT id FROM users WHERE username = ?", (username,)).fetchone()["id"]
    board_id = conn.execute("INSERT INTO boards (user_id) VALUES (?)", (user_id,)).lastrowid
    _write_board(conn, board_id, DEFAULT_BOARD)
    return board_id


def today() -> date:
    return datetime.now(UTC).date()


def _reset_if_new_day(conn: sqlite3.Connection) -> None:
    """The day of the last reset is kept in the database file as SQLite's user_version."""
    day = today().toordinal()
    if conn.execute("PRAGMA user_version").fetchone()[0] == day:
        return
    for row in conn.execute("SELECT id FROM boards").fetchall():
        _write_board(conn, row["id"], DEFAULT_BOARD)
    conn.execute(f"PRAGMA user_version = {day}")


def get_board(username: str) -> Board:
    with closing(connect()) as conn, conn:
        board_id = _board_id(conn, username)
        if RESET_DAILY:
            _reset_if_new_day(conn)
        columns = conn.execute(
            "SELECT id, title FROM board_columns WHERE board_id = ? ORDER BY position", (board_id,)
        ).fetchall()
        cards = conn.execute(
            "SELECT id, column_id, title, details FROM cards WHERE board_id = ? ORDER BY position",
            (board_id,),
        ).fetchall()
    return Board(
        columns=[
            {
                "id": column["id"],
                "title": column["title"],
                "cardIds": [card["id"] for card in cards if card["column_id"] == column["id"]],
            }
            for column in columns
        ],
        cards={card["id"]: {"id": card["id"], "title": card["title"], "details": card["details"]} for card in cards},
    )


def save_board(username: str, board: Board) -> None:
    with closing(connect()) as conn, conn:
        board_id = _board_id(conn, username)
        existing = [
            row["id"]
            for row in conn.execute(
                "SELECT id FROM board_columns WHERE board_id = ? ORDER BY position", (board_id,)
            )
        ]
        if [column.id for column in board.columns] != existing:
            raise FixedColumnsError("Columns are fixed: they can be renamed but not added, removed or reordered")
        _write_board(conn, board_id, board)
