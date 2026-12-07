import json
import uuid
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app import ai, db
from app.auth import CurrentUser
from app.models import Board

router = APIRouter(prefix="/api")

SYSTEM_PROMPT = """You are the assistant inside a Kanban board app. You help the user with their board: answer questions about it and create, edit, move or delete cards.

The current board is below as JSON. Each column lists its cards in order, top to bottom, with their ids.

To change the board, return a list of `actions`, applied in order:
- create: add a new card to column `column_id` with `title` (required) and `details`. `card_id` must be null.
- update: change the `title` and/or `details` of card `card_id`. Use null for a field that stays the same.
- move: move card `card_id` to column `column_id`.
- delete: remove card `card_id`.
`position` is the 0-based index in the target column for create and move; use null to put the card at the bottom.
Set fields an action does not use to null. Columns cannot be added, removed or renamed.
If no change is needed, return an empty `actions` list.

Always reply in `message` with a short, friendly answer in plain text: no Markdown (no asterisks, headings or code formatting), since the chat shows text as-is. When you list several items, start each one on a new line. Refer to columns and cards by their titles; ids are internal, so never mention them. If you changed the board, say what you changed."""

INVALID_UPDATE_NOTE = "\n\n(The board changes were not valid, so they were not applied.)"


class CardAction(BaseModel):
    action: Literal["create", "update", "move", "delete"]
    card_id: str | None
    column_id: str | None
    title: str | None
    details: str | None
    position: int | None


class AIReply(BaseModel):
    message: str
    actions: list[CardAction]


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str


class ChatRequest(BaseModel):
    message: str = Field(min_length=1)
    history: list[ChatMessage] = []


class ChatResponse(BaseModel):
    message: str
    board: Board | None


def board_for_ai(board: Board) -> dict:
    """Nested view of the board (cards listed inside their columns), easier for the model to read."""
    return {
        "columns": [
            {
                "id": column.id,
                "title": column.title,
                "cards": [board.cards[card_id].model_dump() for card_id in column.cardIds],
            }
            for column in board.columns
        ]
    }


def apply_actions(board: Board, actions: list[CardAction]) -> Board:
    """Apply the AI's actions to a copy of the board. Raises ValueError if any action is invalid."""
    columns = {column.id: list(column.cardIds) for column in board.columns}
    cards = {card_id: card.model_dump() for card_id, card in board.cards.items()}

    def target_column(action: CardAction) -> list[str]:
        if action.column_id not in columns:
            raise ValueError(f"Unknown column: {action.column_id}")
        return columns[action.column_id]

    def insert(card_ids: list[str], card_id: str, position: int | None) -> None:
        card_ids.insert(len(card_ids) if position is None else position, card_id)

    def remove(card_id: str) -> None:
        for card_ids in columns.values():
            if card_id in card_ids:
                card_ids.remove(card_id)

    for action in actions:
        if action.action == "create":
            card_id = f"card-{uuid.uuid4().hex[:12]}"
            insert(target_column(action), card_id, action.position)
            cards[card_id] = {"id": card_id, "title": action.title or "", "details": action.details or ""}
            continue
        if action.card_id not in cards:
            raise ValueError(f"Unknown card: {action.card_id}")
        if action.action == "update":
            if action.title is not None:
                cards[action.card_id]["title"] = action.title
            if action.details is not None:
                cards[action.card_id]["details"] = action.details
        elif action.action == "move":
            destination = target_column(action)
            remove(action.card_id)
            insert(destination, action.card_id, action.position)
        elif action.action == "delete":
            remove(action.card_id)
            del cards[action.card_id]

    return Board.model_validate(
        {
            "columns": [
                {"id": column.id, "title": column.title, "cardIds": columns[column.id]}
                for column in board.columns
            ],
            "cards": cards,
        }
    )


@router.post("/chat")
def chat(request: ChatRequest, username: CurrentUser) -> ChatResponse:
    board = db.get_board(username)
    messages = [
        {"role": "system", "content": f"{SYSTEM_PROMPT}\n\nCurrent board:\n{json.dumps(board_for_ai(board))}"},
        *(message.model_dump() for message in request.history),
        {"role": "user", "content": request.message},
    ]
    reply = ai.structured(messages, AIReply)

    if not reply.actions:
        return ChatResponse(message=reply.message, board=None)
    try:
        new_board = apply_actions(board, reply.actions)
    except ValueError:  # includes pydantic ValidationError
        return ChatResponse(message=reply.message + INVALID_UPDATE_NOTE, board=None)
    db.save_board(username, new_board)
    return ChatResponse(message=reply.message, board=new_board)
