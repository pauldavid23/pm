from typing import Self

from pydantic import BaseModel, Field, model_validator


class Card(BaseModel):
    id: str
    title: str = Field(min_length=1)
    details: str


class Column(BaseModel):
    id: str
    title: str
    cardIds: list[str]


class Board(BaseModel):
    columns: list[Column]
    cards: dict[str, Card]

    @model_validator(mode="after")
    def check_consistency(self) -> Self:
        placed = [card_id for column in self.columns for card_id in column.cardIds]
        if len(placed) != len(set(placed)):
            raise ValueError("A card appears more than once")
        if set(placed) != set(self.cards):
            raise ValueError("Every card must be in exactly one column")
        if any(key != card.id for key, card in self.cards.items()):
            raise ValueError("Card keys must match card ids")
        if len({column.id for column in self.columns}) != len(self.columns):
            raise ValueError("Column ids must be unique")
        return self
