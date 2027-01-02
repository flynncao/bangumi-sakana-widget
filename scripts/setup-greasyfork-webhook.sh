#!/usr/bin/env bash
set -euo pipefail

REPO="${1:-flynncao/bangumi-sakana-widget}"
GREASYFORK_USER_SLUG="${GREASYFORK_USER_SLUG:-950471-flynncao}"
WEBHOOK_URL="${GREASYFORK_WEBHOOK_URL:-https://greasyfork.org/users/${GREASYFORK_USER_SLUG}/webhook}"

if ! command -v gh >/dev/null 2>&1; then
  echo "Error: GitHub CLI (gh) is required. Install from https://cli.github.com/" >&2
  exit 1
fi

gh auth status >/dev/null

SECRET="${GREASYFORK_WEBHOOK_SECRET:-}"
if [ -z "$SECRET" ]; then
  if [ -t 0 ]; then
    printf "Enter GreasyFork webhook secret for %s: " "$REPO" >&2
    IFS= read -r -s SECRET
    printf "\n" >&2
  fi
fi

if [ -z "$SECRET" ]; then
  echo "Error: GREASYFORK_WEBHOOK_SECRET is required (set env var or enter interactively)." >&2
  exit 1
fi

EXISTING_HOOK_ID="$(
  gh api "repos/${REPO}/hooks" --paginate \
    --jq ".[] | select(.config.url == \"${WEBHOOK_URL}\") | .id" \
    | head -n 1 || true
)"

PAYLOAD="$(
  WEBHOOK_URL="$WEBHOOK_URL" SECRET="$SECRET" node -e '
    const payload = {
      name: "web",
      active: true,
      events: ["push", "release"],
      config: {
        url: process.env.WEBHOOK_URL,
        content_type: "json",
        secret: process.env.SECRET,
        insecure_ssl: "0",
      },
    }
    process.stdout.write(JSON.stringify(payload))
  '
)"

if [ -n "$EXISTING_HOOK_ID" ]; then
  echo "Updating existing GreasyFork webhook (id=${EXISTING_HOOK_ID}) on ${REPO}..."
  HOOK_ID="$(
    printf '%s' "$PAYLOAD" \
      | gh api --method PATCH "repos/${REPO}/hooks/${EXISTING_HOOK_ID}" --input - --jq '.id'
  )"
else
  echo "Creating GreasyFork webhook on ${REPO} -> ${WEBHOOK_URL}..."
  HOOK_ID="$(
    printf '%s' "$PAYLOAD" \
      | gh api --method POST "repos/${REPO}/hooks" --input - --jq '.id'
  )"
fi

echo "Configured webhook id=${HOOK_ID} (events: push, release). Sending ping test..."
PING_RESPONSE="$(gh api --method POST "repos/${REPO}/hooks/${HOOK_ID}/pings" --include 2>&1)"
HTTP_STATUS="$(printf '%s\n' "$PING_RESPONSE" | head -n 1)"
echo "Ping response: ${HTTP_STATUS}"
