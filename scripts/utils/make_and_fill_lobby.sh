#!/bin/bash
# Makes an lobby with X/8 players, where X is given by the first parameter

LOBBY_ID=$(./scripts/utils/make_lobby.sh "$(./scripts/utils/make_user.sh)")
./scripts/utils/fill_lobby.sh "$LOBBY_ID" "$1"

echo "$LOBBY_ID"
