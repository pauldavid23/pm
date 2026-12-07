from datetime import date

import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app
from tests.conftest import CREDENTIALS

DEFAULT = db.DEFAULT_BOARD.model_dump()


@pytest.fixture
def set_day(monkeypatch):
    def set_day(day: int):
        monkeypatch.setattr(db, "today", lambda: date(2026, 1, day))

    set_day(1)
    return set_day


@pytest.fixture
def reset_daily(monkeypatch):
    monkeypatch.setattr(db, "RESET_DAILY", True)


def rename_first_column(client) -> dict:
    board = client.get("/api/board").json()
    board["columns"][0]["title"] = "Changed"
    assert client.put("/api/board", json=board).status_code == 200
    return board


def test_board_is_kept_by_default(client, set_day):
    changed = rename_first_column(client)
    set_day(2)
    assert client.get("/api/board").json() == changed


def test_board_resets_once_on_a_new_day(client, set_day, reset_daily):
    changed = rename_first_column(client)
    assert client.get("/api/board").json() == changed  # same day: kept

    set_day(2)
    assert client.get("/api/board").json() == DEFAULT

    changed = rename_first_column(client)
    assert client.get("/api/board").json() == changed  # already reset today


def test_restart_on_the_same_day_does_not_reset(client, set_day, reset_daily):
    changed = rename_first_column(client)
    with TestClient(app) as restarted:
        restarted.post("/api/login", json=CREDENTIALS)
        assert restarted.get("/api/board").json() == changed


def test_existing_board_resets_when_first_enabled(client, set_day, monkeypatch):
    rename_first_column(client)
    monkeypatch.setattr(db, "RESET_DAILY", True)
    assert client.get("/api/board").json() == DEFAULT
