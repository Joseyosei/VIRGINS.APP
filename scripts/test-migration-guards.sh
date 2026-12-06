#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "${PGDATABASE:-}" == virgins_test ]] || { echo "Test database required" >&2; exit 1; }
export PGUSER=virgins_migrator PGPASSWORD="$VIRGINS_MIGRATION_PASSWORD"
file=database/migrations/007_audit_hardening.sql
temp=$(mktemp)
cp "$file" "$temp"
trap 'cp "$temp" "$file"; rm -f "$temp"' EXIT
rm "$file"
if bash scripts/db-migrate.sh > "$temp.log" 2>&1; then cat "$temp.log"; rm -f "$temp.log"; echo "Missing migration accepted" >&2; exit 1; fi
grep -q 'Applied migration missing from repository' "$temp.log"
cp "$temp" "$file"
printf '\n-- CI drift fixture\n' >> "$file"
if bash scripts/db-migrate.sh > "$temp.log" 2>&1; then cat "$temp.log"; rm -f "$temp.log"; echo "Changed migration accepted" >&2; exit 1; fi
grep -q 'Migration checksum mismatch' "$temp.log"
rm -f "$temp.log"
cp "$temp" "$file"
bash scripts/db-migrate.sh
echo "Migration guards passed"
