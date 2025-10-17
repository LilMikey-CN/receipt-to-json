#!/usr/bin/env bash

set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: $0 <image-url> [endpoint]" >&2
  exit 1
fi

IMAGE_URL=$1
ENDPOINT=${2:-http://localhost:3003/extract}

payload=$(printf '{"imageUrl":"%s"}' "$IMAGE_URL")

curl --fail --silent --show-error \
  -H "Content-Type: application/json" \
  -X POST \
  -d "$payload" \
  "$ENDPOINT"
