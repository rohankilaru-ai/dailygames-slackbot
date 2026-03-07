#!/usr/bin/env bash
# Push your local .env to Railway so you don't have to re-enter variables in the dashboard.
# Requires: Railway CLI (npm i -g @railway/cli), then run "railway link" in the project once.
# Usage: from repo root, run:  ./scripts/railway-push-env.sh

set -e
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$ROOT_DIR/.env"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "No .env file at $ENV_FILE"
  echo "Copy .env.example to .env, fill in your values, then run this script again."
  exit 1
fi

if ! command -v railway &>/dev/null; then
  echo "Railway CLI not found. Install: npm i -g @railway/cli"
  echo "Then run 'railway link' in the project to link this repo to your Railway service."
  exit 1
fi

cd "$ROOT_DIR"
count=0
while IFS= read -r line || [[ -n "$line" ]]; do
  line="${line%%#*}"
  line="${line#"${line%%[![:space:]]*}"}"
  line="${line%"${line##*[![:space:]]}"}"
  [[ -z "$line" ]] && continue
  if [[ "$line" == *=* ]]; then
    railway variable set "$line"
    ((count++)) || true
  fi
done < "$ENV_FILE"

echo "Set $count variable(s) on Railway. Redeploy may start automatically."
