#!/bin/bash
# Makes a user. Returns a secret string.

set -eou pipefail

if ! command -v jq &> /dev/null;
  then echo "jq not found. Please install jq."
  exit 1
fi

curl -X 'POST' \
  'http://127.0.0.1:8000/api/latest/user/new' \
  -H 'accept: */*' \
  -s \
  -d '' | jq -r 'values | join("$")'
