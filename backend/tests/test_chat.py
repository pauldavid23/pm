import json

import pytest
from fastapi.testclient import TestClient

from app import ai, db
from app.chat import AIReply, CardAction, apply_actions, board_for_ai
from app.main import app


@pytest.fixture
def fake_ai(monkeypatch):
    """Replace the AI call; set `fake_ai.reply` and inspect `fake_ai.messages`."""

    class FakeAI:
        reply: AIReply
        messages: list[dict]

    fake = FakeAI()

    def structured(messages, response_format):
        assert response_format is AIReply
        fake.messages = messages
        return fake.reply

    monkeypatch.setattr(ai, "structured", structured)
    return fake


def act(action, card_id=None, column_id=None, title=None, details=None, position=None) -> CardAction:
    return CardAction(
        action=action, card_id=card_id, column_id=column_id, title=title, details=details, position=position
    )


def column_ids(board, column_id):
    return next(column.cardIds for column in board.columns if column.id == column_id)


# apply_actions


def test_no_actions_leaves_board_unchanged():
    assert apply_actions(db.DEFAULT_BOARD, []) == db.DEFAULT_BOARD


def test_create_card_at_end_and_at_position():
    board = apply_actions(
        db.DEFAULT_BOARD,
        [
            act("create", column_id="col-review", title="At end", details="d"),
            act("create", column_id="col-review", title="At top", position=0),
        ],
    )
    top, original, end = column_ids(board, "col-review")
    assert original == "card-6"
    assert board.cards[end].title == "At end" and board.cards[end].details == "d"
    assert board.cards[top].title == "At top" and board.cards[top].details == ""
    assert top != end and top.startswith("card-")


def test_update_card_fields():
    board = apply_actions(
        db.DEFAULT_BOARD,
        [act("update", card_id="card-1", title="New title"), act("update", card_id="card-2", details="New details")],
    )
    assert board.cards["card-1"].title == "New title"
    assert board.cards["card-1"].details == db.DEFAULT_BOARD.cards["card-1"].details
    assert board.cards["card-2"].title == db.DEFAULT_BOARD.cards["card-2"].title
    assert board.cards["card-2"].details == "New details"


def test_move_card_between_and_within_columns():
    board = apply_actions(
        db.DEFAULT_BOARD,
        [
            act("move", card_id="card-1", column_id="col-done", position=0),
            act("move", card_id="card-5", column_id="col-progress", position=0),
        ],
    )
    assert column_ids(board, "col-backlog") == ["card-2"]
    assert column_ids(board, "col-done") == ["card-1", "card-7", "card-8"]
    assert column_ids(board, "col-progress") == ["card-5", "card-4"]


def test_delete_card():
    board = apply_actions(db.DEFAULT_BOARD, [act("delete", card_id="card-3")])
    assert column_ids(board, "col-discovery") == []
    assert "card-3" not in board.cards


def test_actions_do_not_modify_the_original_board():
    before = db.DEFAULT_BOARD.model_copy(deep=True)
    apply_actions(
        db.DEFAULT_BOARD,
        [act("move", card_id="card-1", column_id="col-done"), act("delete", card_id="card-2")],
    )
    assert db.DEFAULT_BOARD == before


INVALID_ACTIONS = {
    "update unknown card": [act("update", card_id="card-missing", title="x")],
    "move unknown card": [act("move", card_id="card-missing", column_id="col-done")],
    "delete unknown card": [act("delete", card_id="card-missing")],
    "move to unknown column": [act("move", card_id="card-1", column_id="col-missing")],
    "create in unknown column": [act("create", column_id="col-missing", title="x")],
    "create with no column": [act("create", title="x")],
    "create with empty title": [act("create", column_id="col-done", title="")],
    "update to empty title": [act("update", card_id="card-1", title="")],
    "valid action then invalid one": [act("delete", card_id="card-1"), act("delete", card_id="card-1")],
}


@pytest.mark.parametrize("actions", INVALID_ACTIONS.values(), ids=INVALID_ACTIONS.keys())
def test_invalid_actions_raise(actions):
    with pytest.raises(ValueError):
        apply_actions(db.DEFAULT_BOARD, actions)


# /api/chat with a fake AI


def test_chat_requires_sign_in():
    with TestClient(app) as anonymous:
        assert anonymous.post("/api/chat", json={"message": "hi"}).status_code == 401


def test_empty_message_rejected(client):
    assert client.post("/api/chat", json={"message": ""}).status_code == 422


def test_sends_board_history_and_message_to_ai(client, fake_ai):
    fake_ai.reply = AIReply(message="Hello", actions=[])
    history = [
        {"role": "user", "content": "Earlier question"},
        {"role": "assistant", "content": "Earlier answer"},
    ]
    client.post("/api/chat", json={"message": "What is on my board?", "history": history})

    system, *rest = fake_ai.messages
    assert system["role"] == "system"
    board_json = system["content"].split("Current board:\n", 1)[1]
    assert json.loads(board_json) == board_for_ai(db.DEFAULT_BOARD)
    assert rest == [*history, {"role": "user", "content": "What is on my board?"}]


def test_message_only_reply_leaves_board_unchanged(client, fake_ai):
    fake_ai.reply = AIReply(message="You have 8 cards.", actions=[])
    response = client.post("/api/chat", json={"message": "How many cards?"})
    assert response.status_code == 200
    assert response.json() == {"message": "You have 8 cards.", "board": None}
    assert client.get("/api/board").json() == db.DEFAULT_BOARD.model_dump()


def test_actions_are_saved_and_board_returned(client, fake_ai):
    fake_ai.reply = AIReply(
        message="Done.",
        actions=[
            act("move", card_id="card-1", column_id="col-done", position=0),
            act("update", card_id="card-4", title="Renamed by AI"),
            act("create", column_id="col-review", title="New from AI", details="Created"),
            act("delete", card_id="card-3"),
        ],
    )
    response = client.post("/api/chat", json={"message": "Make some changes"})
    assert response.status_code == 200
    body = response.json()
    saved = client.get("/api/board").json()
    assert body["message"] == "Done."
    assert body["board"] == saved

    columns = {column["id"]: column for column in saved["columns"]}
    assert columns["col-done"]["cardIds"] == ["card-1", "card-7", "card-8"]
    assert columns["col-discovery"]["cardIds"] == []
    assert saved["cards"]["card-4"]["title"] == "Renamed by AI"
    new_id = columns["col-review"]["cardIds"][-1]
    assert saved["cards"][new_id] == {"id": new_id, "title": "New from AI", "details": "Created"}


def test_invalid_actions_not_saved(client, fake_ai):
    fake_ai.reply = AIReply(
        message="Updated!",
        actions=[act("delete", card_id="card-1"), act("move", card_id="card-missing", column_id="col-done")],
    )
    body = client.post("/api/chat", json={"message": "Break it"}).json()
    assert body["board"] is None
    assert body["message"].startswith("Updated!")
    assert "not applied" in body["message"]
    assert client.get("/api/board").json() == db.DEFAULT_BOARD.model_dump()


# Real AI calls below (temp database, so the live board is untouched)


def find_card(board: dict, title: str) -> tuple[str, dict] | None:
    for column in board["columns"]:
        for card_id in column["cardIds"]:
            if board["cards"][card_id]["title"].lower() == title.lower():
                return column["id"], board["cards"][card_id]
    return None


@pytest.mark.integration
def test_ai_creates_then_moves_a_card(client):
    first = client.post(
        "/api/chat",
        json={"message": "Add a card titled 'Integration test card' to the Backlog column."},
    ).json()
    board = client.get("/api/board").json()
    assert first["board"] == board
    assert find_card(board, "Integration test card")[0] == "col-backlog"
    assert len(board["cards"]) == 9

    history = [
        {"role": "user", "content": "Add a card titled 'Integration test card' to the Backlog column."},
        {"role": "assistant", "content": first["message"]},
    ]
    client.post("/api/chat", json={"message": "Now move that card to Done.", "history": history})
    board = client.get("/api/board").json()
    assert find_card(board, "Integration test card")[0] == "col-done"
    assert len(board["cards"]) == 9


@pytest.mark.integration
def test_ai_changes_several_cards_in_one_request(client):
    client.post(
        "/api/chat",
        json={
            "message": "Create three cards in Discovery called Alpha, Beta and Gamma, "
            "move 'Ship marketing page' to Backlog, and rename the card 'QA micro-interactions' to 'QA polish'."
        },
    )
    board = client.get("/api/board").json()
    for title in ["Alpha", "Beta", "Gamma"]:
        assert find_card(board, title)[0] == "col-discovery"
    assert find_card(board, "Ship marketing page")[0] == "col-backlog"
    assert find_card(board, "QA polish")[0] == "col-review"
    assert find_card(board, "QA micro-interactions") is None
    assert len(board["cards"]) == 11


@pytest.mark.integration
def test_ai_answers_questions_without_changing_board(client):
    response = client.post(
        "/api/chat",
        json={"message": "How many cards are in the Done column? Answer with just the number."},
    ).json()
    assert "2" in response["message"]
    assert client.get("/api/board").json() == db.DEFAULT_BOARD.model_dump()
