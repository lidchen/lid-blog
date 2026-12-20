#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."

if [ -f ".env.local" ]; then
  set -a
  # shellcheck disable=SC1091
  source ".env.local"
  set +a
fi

BRANCH="${UPDATE_BRANCH:-main}"
git fetch origin "$BRANCH" --quiet

LOCAL="$(git rev-parse HEAD)"
REMOTE="$(git rev-parse "origin/$BRANCH")"

if [ "$LOCAL" = "$REMOTE" ]; then
  echo "[lid-blog] Already up to date ($LOCAL)."
  exit 0
fi

CHANGED="$(git diff --name-only "$LOCAL" "$REMOTE")"
git pull --ff-only origin "$BRANCH"
echo "[lid-blog] Updated $LOCAL -> $(git rev-parse --short HEAD)."

if echo "$CHANGED" | grep -qE '^(server\.mjs|package\.json)$'; then
  if [ -n "${RESTART_CMD:-}" ]; then
    echo "[lid-blog] Restarting server..."
    eval "$RESTART_CMD"
  else
    echo "[lid-blog] server.mjs or package.json changed. Restart your Node process to apply."
  fi
fi
