#!/bin/bash
# Joins a lobby. Takes a user secret and a lobby id as parameters.

set -eou pipefail

curl -X 'POST' \
  'http://127.0.0.1:8000/api/latest/lobby/join' \
  -H 'accept: */*' \
  -H "Authorization: Bearer $1" \
  -H 'Content-Type: application/json' \
  -s \
  -d "{
  \"lobby_id\": \"$2\"
}" > /dev/null
