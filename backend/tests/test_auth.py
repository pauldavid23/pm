from fastapi.testclient import TestClient

from app.main import app

VALID = {"username": "user", "password": "password"}


def make_client():
    return TestClient(app)


def test_me_requires_session():
    assert make_client().get("/api/me").status_code == 401


def test_login_sets_cookie_and_me_works():
    client = make_client()
    response = client.post("/api/login", json=VALID)
    assert response.status_code == 200
    assert response.json() == {"username": "user"}
    set_cookie = response.headers["set-cookie"]
    assert set_cookie.startswith("session=")
    assert "HttpOnly" in set_cookie

    me = client.get("/api/me")
    assert me.status_code == 200
    assert me.json() == {"username": "user"}


def test_bad_password_rejected():
    client = make_client()
    response = client.post("/api/login", json={"username": "user", "password": "wrong"})
    assert response.status_code == 401
    assert "set-cookie" not in response.headers
    assert client.get("/api/me").status_code == 401


def test_bad_username_rejected():
    response = make_client().post("/api/login", json={"username": "admin", "password": "password"})
    assert response.status_code == 401


def test_missing_fields_rejected():
    assert make_client().post("/api/login", json={"username": "user"}).status_code == 422


def test_forged_cookie_rejected():
    client = make_client()
    client.cookies.set("session", "not-a-real-token")
    assert client.get("/api/me").status_code == 401


def test_logout_ends_session():
    client = make_client()
    client.post("/api/login", json=VALID)
    token = client.cookies["session"]

    assert client.post("/api/logout").status_code == 200
    assert client.get("/api/me").status_code == 401

    # the old token is invalid server-side, not just cleared in the browser
    client.cookies.set("session", token)
    assert client.get("/api/me").status_code == 401
