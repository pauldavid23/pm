import copy
import sqlite3

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app
from app.models import Board
from tests.conftest import CREDENTIALS

COLUMN_IDS = ["col-backlog", "col-discovery", "col-progress", "col-review", "col-done"]


def test_database_created_when_missing(db_path):
    assert not db_path.exists()
    with TestClient(app):
        pass
    assert db_path.exists()
    tables = {
        row[0]
        for row in sqlite3.connect(db_path).execute("SELECT name FROM sqlite_master WHERE type = 'table'")
    }
    assert {"users", "boards", "board_columns", "cards"} <= tables


def test_board_requires_sign_in():
    with TestClient(app) as anonymous:
        assert anonymous.get("/api/board").status_code == 401
        assert anonymous.put("/api/board", json=db.DEFAULT_BOARD.model_dump()).status_code == 401


def test_new_user_gets_default_board(client):
    response = client.get("/api/board")
    assert response.status_code == 200
    board = response.json()
    assert [column["id"] for column in board["columns"]] == COLUMN_IDS
    assert board["columns"][0] == {"id": "col-backlog", "title": "Backlog", "cardIds": ["card-1", "card-2"]}
    assert len(board["cards"]) == 8
    assert board == db.DEFAULT_BOARD.model_dump()


def test_default_board_created_once(client, db_path):
    client.get("/api/board")
    client.get("/api/board")
    assert sqlite3.connect(db_path).execute("SELECT COUNT(*) FROM boards").fetchone()[0] == 1


def edited_board(board: dict) -> dict:
    board = copy.deepcopy(board)
    columns = {column["id"]: column for column in board["columns"]}
    columns["col-backlog"]["title"] = "Ideas"
    # move card-1 to the top of Done
    columns["col-backlog"]["cardIds"].remove("card-1")
    columns["col-done"]["cardIds"].insert(0, "card-1")
    # reorder within a column
    columns["col-progress"]["cardIds"].reverse()
    # edit a card
    board["cards"]["card-3"]["title"] = "Edited title"
    board["cards"]["card-3"]["details"] = "Edited details"
    # delete a card
    columns["col-done"]["cardIds"].remove("card-8")
    del board["cards"]["card-8"]
    # add a card to an empty-able column
    columns["col-review"]["cardIds"].append("card-new")
    board["cards"]["card-new"] = {"id": "card-new", "title": "New card", "details": ""}
    # empty a column entirely
    moved = columns["col-discovery"]["cardIds"]
    columns["col-discovery"]["cardIds"] = []
    columns["col-review"]["cardIds"].extend(moved)
    return board


def test_save_and_read_round_trip(client):
    board = edited_board(client.get("/api/board").json())
    response = client.put("/api/board", json=board)
    assert response.status_code == 200
    assert response.json() == board
    assert client.get("/api/board").json() == board


def test_board_persists_across_restarts(client):
    board = edited_board(client.get("/api/board").json())
    client.put("/api/board", json=board)

    with TestClient(app) as restarted:
        restarted.post("/api/login", json=CREDENTIALS)
        assert restarted.get("/api/board").json() == board


def invalid(change):
    board = db.DEFAULT_BOARD.model_dump()
    change(board)
    return board


INVALID_BOARDS = {
    "missing cards": lambda b: b.pop("cards"),
    "unknown card in column": lambda b: b["columns"][0]["cardIds"].append("card-missing"),
    "card in no column": lambda b: b["columns"][0]["cardIds"].remove("card-1"),
    "card in two columns": lambda b: b["columns"][1]["cardIds"].append("card-1"),
    "card twice in one column": lambda b: b["columns"][0]["cardIds"].append("card-1"),
    "empty card title": lambda b: b["cards"]["card-1"].update(title=""),
    "card key does not match id": lambda b: b["cards"]["card-1"].update(id="card-x"),
    "column removed": lambda b: (
        b["columns"][1]["cardIds"].extend(b["columns"][0]["cardIds"]),
        b["columns"].pop(0),
    ),
    "column added": lambda b: b["columns"].append({"id": "col-extra", "title": "Extra", "cardIds": []}),
    "columns reordered": lambda b: b["columns"].reverse(),
    "duplicate column id": lambda b: b["columns"].append({"id": "col-done", "title": "Again", "cardIds": []}),
}


@pytest.mark.parametrize("change", INVALID_BOARDS.values(), ids=INVALID_BOARDS.keys())
def test_invalid_board_rejected_and_not_saved(client, change):
    before = client.get("/api/board").json()
    response = client.put("/api/board", json=invalid(change))
    assert response.status_code == 422
    assert client.get("/api/board").json() == before


def test_users_have_separate_boards():
    with TestClient(app):
        pass
    with sqlite3.connect(db.DB_PATH) as conn:
        conn.execute("INSERT INTO users (username) VALUES ('alice')")

    alice_board = edited_board(db.get_board("alice").model_dump())
    db.save_board("alice", Board.model_validate(alice_board))

    assert db.get_board("alice").model_dump() == alice_board
    assert db.get_board("user") == db.DEFAULT_BOARD
