#!/usr/bin/env bash
# Deploy all Velvet Edge Functions from backend/functions.
# Usage: SUPABASE_PROJECT_REF=xxxx ./scripts/deploy-functions.sh
set -euo pipefail
: "${SUPABASE_PROJECT_REF:?Set SUPABASE_PROJECT_REF}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/supabase"
cp -R "$ROOT/backend/functions" "$TMP/supabase/functions"
cd "$TMP"
for fn in wingman purge-session r2-sign-upload r2-sign-read delete-account; do
  supabase functions deploy "$fn" --project-ref "$SUPABASE_PROJECT_REF"
done
# Called by pg_cron with a shared secret, not a user JWT
supabase functions deploy vanish-sweep --project-ref "$SUPABASE_PROJECT_REF" --no-verify-jwt
echo "✓ Functions deployed"
