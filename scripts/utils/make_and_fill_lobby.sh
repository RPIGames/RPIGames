#!/bin/bash
# Makes an lobby with X/8 players, where X is given by the first parameter

LOBBY_ID=$(./utils/make_lobby.sh "$(./utils/make_user.sh)")
./utils/fill_lobby.sh "$LOBBY_ID" "$1"

echo "$LOBBY_ID"
