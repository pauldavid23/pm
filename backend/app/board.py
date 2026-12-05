from fastapi import APIRouter, HTTPException

from app import db
from app.auth import CurrentUser
from app.models import Board

router = APIRouter(prefix="/api")


@router.get("/board")
def read_board(username: CurrentUser) -> Board:
    return db.get_board(username)


@router.put("/board")
def update_board(board: Board, username: CurrentUser) -> Board:
    try:
        db.save_board(username, board)
    except db.FixedColumnsError as error:
        raise HTTPException(status_code=422, detail=str(error))
    return board
