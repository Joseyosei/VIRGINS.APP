#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PGDATABASE:?set dedicated database name}"
: "${PGHOST:?set PostgreSQL host}"
: "${PGUSER:?set bootstrap admin user}"
: "${VIRGINS_MIGRATION_PASSWORD:?set migration role password}"
: "${VIRGINS_PROBE_PASSWORD:?set probe role password}"
: "${VIRGINS_IDENTITY_PASSWORD:?set identity role password}"
[[ "$PGDATABASE" == virgins || "$PGDATABASE" == virgins_* ]] || { echo "Use a dedicated virgins database" >&2; exit 1; }
[[ ${#VIRGINS_MIGRATION_PASSWORD} -ge 32 && ${#VIRGINS_PROBE_PASSWORD} -ge 32 && "$VIRGINS_MIGRATION_PASSWORD" != "$VIRGINS_PROBE_PASSWORD" ]] || { echo "Use distinct role passwords of at least 32 characters" >&2; exit 1; }
[[ ${#VIRGINS_IDENTITY_PASSWORD} -ge 32 && "$VIRGINS_IDENTITY_PASSWORD" != "$VIRGINS_MIGRATION_PASSWORD" && "$VIRGINS_IDENTITY_PASSWORD" != "$VIRGINS_PROBE_PASSWORD" ]] || { echo "Use a distinct identity role password of at least 32 characters" >&2; exit 1; }
: "${VIRGINS_MATCH_PASSWORD:?set matching role password}"
[[ ${#VIRGINS_MATCH_PASSWORD} -ge 32 && "$VIRGINS_MATCH_PASSWORD" != "$VIRGINS_IDENTITY_PASSWORD" && "$VIRGINS_MATCH_PASSWORD" != "$VIRGINS_MIGRATION_PASSWORD" && "$VIRGINS_MATCH_PASSWORD" != "$VIRGINS_PROBE_PASSWORD" ]] || { echo "Use a distinct matching role password of at least 32 characters" >&2; exit 1; }
: "${VIRGINS_CONNECT_PASSWORD:?set messaging role password}"
[[ ${#VIRGINS_CONNECT_PASSWORD} -ge 32 && "$VIRGINS_CONNECT_PASSWORD" != "$VIRGINS_MATCH_PASSWORD" && "$VIRGINS_CONNECT_PASSWORD" != "$VIRGINS_IDENTITY_PASSWORD" && "$VIRGINS_CONNECT_PASSWORD" != "$VIRGINS_MIGRATION_PASSWORD" && "$VIRGINS_CONNECT_PASSWORD" != "$VIRGINS_PROBE_PASSWORD" ]] || { echo "Use a distinct messaging role password of at least 32 characters" >&2; exit 1; }
: "${VIRGINS_SECURE_PASSWORD:?set moderation role password}"
[[ ${#VIRGINS_SECURE_PASSWORD} -ge 32 ]] || { echo "Use at least 32 characters" >&2; exit 1; }
for previous in "$VIRGINS_CONNECT_PASSWORD" "$VIRGINS_MATCH_PASSWORD" "$VIRGINS_IDENTITY_PASSWORD" "$VIRGINS_MIGRATION_PASSWORD" "$VIRGINS_PROBE_PASSWORD"; do
 [[ "$VIRGINS_SECURE_PASSWORD" != "$previous" ]] || { echo "Use distinct passwords" >&2; exit 1; }
done
: "${VIRGINS_PLUS_PASSWORD:?set billing role password}"
[[ ${#VIRGINS_PLUS_PASSWORD} -ge 32 ]] || { echo "Use at least 32 characters" >&2; exit 1; }
for previous in "$VIRGINS_SECURE_PASSWORD" "$VIRGINS_CONNECT_PASSWORD" "$VIRGINS_MATCH_PASSWORD" "$VIRGINS_IDENTITY_PASSWORD" "$VIRGINS_MIGRATION_PASSWORD" "$VIRGINS_PROBE_PASSWORD"; do
 [[ "$VIRGINS_PLUS_PASSWORD" != "$previous" ]] || { echo "Use distinct passwords" >&2; exit 1; }
done
psql -X -v ON_ERROR_STOP=1 -f database/bootstrap.sql
