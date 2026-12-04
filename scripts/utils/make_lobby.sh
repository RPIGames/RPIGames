#!/bin/bash
# Creates a lobby. Takes a user secret string as a parameter. returns a lobby id

set -eou pipefail

if ! command -v jq &> /dev/null;
  then echo "jq not found. Please install jq."
  exit 1
fi

curl -X 'POST' \
  'http://127.0.0.1:8000/api/latest/lobby/new' \
  -H 'accept: */*' \
  -H "Authorization: Bearer $1" \
  -H 'Content-Type: application/json' \
  -s \
  -d '{
  "game_type_id": "sample_game",
  "game_capacity": 8,
  "game_config": {
    "welcome_message": "welcome bro",
    "time_to_hide": 1,
    "points_for_hiding": 1,
    "points_for_seeking": 1
  }
}' | jq -r ".id"

# for now.. leave the lobby immediately
# curl -X 'POST' \
#   'http://127.0.0.1:8000/api/latest/lobby/leave' \
#   -H 'accept: */*' \
#   -H "Authorization: Bearer $1" \
#   -s \
#   -d '' > /dev/null
