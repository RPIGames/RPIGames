"""
Every game adds them selves here so everthing can import the games
"""

from __future__ import annotations

from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from games_api.game import Game

GAMES: dict[str, type[Game]] = {}
