"""
This module contains possible response models.
"""

from typing import Literal
from uuid import UUID

from pydantic import BaseModel


class OkResponse(BaseModel):
    pass


class ErrorResponse(BaseModel):
    """Contains an error."""

    error: str


class AuthenticationErrorResponse(BaseModel):
    detail: str | None = None


class UserTokenResponse(BaseModel):
    id: UUID
    secret: UUID


class PublicUserInfo(BaseModel):
    id: UUID
    name: str
    leader: bool = False
    lobby_id: UUID | None = None


class PrivateUserInfo(PublicUserInfo):
    pass


class PublicUserInfoResponse(PublicUserInfo):
    pass


class PrivateUserInfoResponse(PrivateUserInfo):
    pass

class LobbyResponse(BaseModel):
    id: UUID
    name: str
    max_members: int
    curr_members: int
    needs_secret: bool
    players: list[PublicUserInfo]

class LobbyResponse(BaseModel):
    id: UUID
    name: str
    max_members: int
    curr_members: int
    needs_secret: bool
    players: list[PublicUserInfo]


class LobbyResponse(BaseModel):
    id: UUID
    name: str
    max_members: int
    curr_members: int
    needs_secret: bool
    players: list[PublicUserInfo]


ConfigType = Literal["string", "number", "boolean"]


class GameInfo(BaseModel):
    name: str
    game_id: str
    player_range: tuple[int, int]
    config: dict[str, tuple[str, ConfigType, str | int | float | bool | None]]
