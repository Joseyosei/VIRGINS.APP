#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
: "${PGHOST:?set PostgreSQL host}"
: "${PGDATABASE:?set database}"
[[ "${PGUSER:-}" == virgins_migrator ]] || { echo "Use the migration role" >&2; exit 1; }
umask 077
plan=$(mktemp)
trap 'rm -f "$plan"' EXIT
cat > "$plan" <<'SQL'
SELECT pg_advisory_xact_lock(741503821);
CREATE SCHEMA IF NOT EXISTS migrations AUTHORIZATION virgins_migrator;
REVOKE ALL ON SCHEMA migrations FROM PUBLIC;
CREATE TABLE IF NOT EXISTS migrations.applied (
  version text PRIMARY KEY,
  checksum text NOT NULL CHECK (length(checksum)=64),
  applied_at timestamptz NOT NULL DEFAULT now()
);
SQL
shopt -s nullglob
files=(database/migrations/*.sql)
(("${#files[@]}" > 0)) || { echo "No migrations" >&2; exit 1; }
names=()
for file in "${files[@]}"; do
  name=$(basename "$file")
  [[ "$name" =~ ^[0-9]{3}_[a-z0-9_]+\.sql$ ]] || { echo "Invalid migration filename" >&2; exit 1; }
  names+=("'$name'")
done
list=$(IFS=,; echo "${names[*]}")
cat >> "$plan" <<SQL
SELECT EXISTS(SELECT 1 FROM migrations.applied WHERE version NOT IN ($list)) AS missing_file,
       EXISTS(SELECT 1 FROM unnest(ARRAY[$list]::text[]) AS expected(version) WHERE NOT EXISTS(SELECT 1 FROM migrations.applied a WHERE a.version=expected.version) AND EXISTS(SELECT 1 FROM migrations.applied a WHERE a.version>expected.version)) AS out_of_order
\\gset
\\if :missing_file
  \\echo Applied migration missing from repository
  SELECT 1/0;
\\endif
\\if :out_of_order
  \\echo Out-of-order migration rejected
  SELECT 1/0;
\\endif
SQL
for file in "${files[@]}"; do
  name=$(basename "$file")
  [[ "$name" =~ ^[0-9]{3}_[a-z0-9_]+\.sql$ ]] || { echo "Invalid migration filename" >&2; exit 1; }
  sum=$(sha256sum "$file" | cut -d' ' -f1)
  cat >> "$plan" <<SQL
SELECT EXISTS(SELECT 1 FROM migrations.applied WHERE version='$name') AS applied,
       EXISTS(SELECT 1 FROM migrations.applied WHERE version='$name' AND checksum<>'$sum') AS drift
\\gset
\\if :drift
  \\echo Migration checksum mismatch: $name
  SELECT 1/0;
\\endif
\\if :applied
  \\echo Already applied: $name
\\else
  \\i $file
  INSERT INTO migrations.applied(version,checksum) VALUES ('$name','$sum');
\\endif
SQL
done
psql -X -v ON_ERROR_STOP=1 --single-transaction -f "$plan"
