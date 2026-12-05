import pytest
from fastapi.testclient import TestClient

from app import db
from app.main import app

CREDENTIALS = {"username": "user", "password": "password"}


@pytest.fixture(autouse=True)
def db_path(tmp_path, monkeypatch):
    """Every test gets its own database file, in a folder that does not exist yet."""
    path = tmp_path / "data" / "app.db"
    monkeypatch.setattr(db, "DB_PATH", path)
    return path


@pytest.fixture
def client():
    with TestClient(app) as client:
        client.post("/api/login", json=CREDENTIALS)
        yield client
