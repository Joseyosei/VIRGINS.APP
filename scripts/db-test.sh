#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${VIRGINS_MIGRATION_PASSWORD:?missing migration password}"
: "${VIRGINS_PROBE_PASSWORD:?missing probe password}"
[[ "${PGDATABASE:-}" == virgins_test ]] || { echo "Integration tests require virgins_test" >&2; exit 1; }
export PGUSER=virgins_migrator PGPASSWORD="$VIRGINS_MIGRATION_PASSWORD"
bash scripts/db-migrate.sh
bash scripts/db-migrate.sh
psql -X -v ON_ERROR_STOP=1 -f database/tests/invariants.sql
export PGUSER=virgins_probe PGPASSWORD="$VIRGINS_PROBE_PASSWORD"
[[ "$(psql -X -At -v ON_ERROR_STOP=1 -c 'SELECT status FROM ops.health')" == ok ]]
# Ensure actual login cannot read or write protected data, create tables, or assume owner role.
for query in 'SELECT * FROM identity.accounts' 'SELECT * FROM private.eligibility' 'SELECT * FROM dating.messages' 'SELECT * FROM ops.reports' 'INSERT INTO identity.accounts(email) VALUES ($$x@example.invalid$$)' 'CREATE SCHEMA probe_escape' 'SET ROLE virgins_migrator'; do
  output=$(psql -X -v ON_ERROR_STOP=1 -v VERBOSITY=verbose -c "$query" 2>&1) && { echo "Unexpectedly permitted: $query" >&2; exit 1; }
  [[ "$output" == *42501* ]] || { echo "Expected permission denial, got: $output" >&2; exit 1; }
done
echo "PostgreSQL integration tests passed (migration idempotence, constraints, RLS metadata, actual role isolation)."
