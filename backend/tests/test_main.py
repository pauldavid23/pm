import re

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health():
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_index_served():
    response = client.get("/")
    assert response.status_code == 200
    assert "Kanban Studio" in response.text


def test_frontend_assets_served():
    html = client.get("/").text
    asset = re.search(r'src="(/_next/static/[^"]+\.js)"', html).group(1)
    response = client.get(asset)
    assert response.status_code == 200
    assert "javascript" in response.headers["content-type"]
