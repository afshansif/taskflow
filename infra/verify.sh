#!/usr/bin/env bash
# Wait until the application at a URL is healthy and running the expected commit.
# Usage: verify.sh <base-url> <commit> [attempts]
set -euo pipefail

url="${1:?usage: verify.sh <base-url> <commit> [attempts]}"
commit="${2:?usage: verify.sh <base-url> <commit> [attempts]}"
attempts="${3:-40}"

for ((i = 1; i <= attempts; i++)); do
  body="$(curl --silent --fail --max-time 15 "${url}/health" || true)"
  if [[ "$body" == *"\"status\":\"ok\""* && "$body" == *"\"commit\":\"${commit}\""* ]]; then
    echo "Verified: ${url} is running ${commit}"
    echo "$body"
    exit 0
  fi
  echo "Attempt ${i}/${attempts}: not ready (${body:-no response})"
  if ((i < attempts)); then sleep 10; fi
done

echo "Verification failed: ${url} is not running ${commit}" >&2
exit 1
