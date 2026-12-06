#!/usr/bin/env bash
# Disposable local development only. Never point this script at real data.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
project=virgins-stage10
command="${1:-start}"
case "$command" in start|activate|status|stop) ;; *) echo "Usage: bash scripts/preview-local.sh {start|activate EMAIL|status|stop}" >&2; exit 2;; esac
command -v docker >/dev/null || { echo "Install Docker and enable WSL integration." >&2; exit 1; }
docker compose version >/dev/null
if [[ "$command" == stop ]]; then docker compose -p "$project" stop; exit; fi
if [[ "$command" == status ]]; then
 docker compose -p "$project" ps
 curl --fail --silent http://127.0.0.1:3000/api/v1/status || true
 printf '\n'
 exit
fi
for executable in node npm psql openssl; do command -v "$executable" >/dev/null || { echo "Missing $executable; see docs/TEST.md." >&2; exit 1; }; done
node -e 'if(Number(process.versions.node.split(".")[0])<22)process.exit(1)' || { echo "Node 22 or newer required." >&2; exit 1; }
mkdir -p .secrets
if [[ ! -s .secrets/postgres_admin_password ]]; then
 if docker volume inspect "${project}_postgres_data" >/dev/null 2>&1; then echo "Existing database volume but administrator secret missing; restore your original secret." >&2; exit 1; fi
 openssl rand -hex 32 > .secrets/postgres_admin_password
fi
export PGHOST=127.0.0.1 PGPORT=5433 PGDATABASE=virgins_dev PGSSLMODE=disable VIRGINS_SYNTHETIC_PREVIEW=yes
unset PGUSER PGPASSWORD
for role in MIGRATION PROBE IDENTITY MATCH CONNECT SECURE PLUS; do
 file=".secrets/stage10_${role,,}_password"
 if [[ ! -s "$file" ]]; then
  if [[ "$command" == activate ]]; then echo "Run start first." >&2; exit 1; fi
  openssl rand -hex 32 > "$file"
 fi
 value=$(cat "$file")
 [[ "$value" =~ ^[a-f0-9]{64}$ ]] || { echo "Invalid generated role secret file: $file" >&2; exit 1; }
 export "VIRGINS_${role}_PASSWORD=$value"
done
unset value
if [[ "$command" == activate ]]; then
 PGUSER=virgins_migrator PGPASSWORD="$VIRGINS_MIGRATION_PASSWORD" bash scripts/activate-preview-account.sh "${2:-}"
 exit
fi
docker compose -p "$project" up -d --wait
PGUSER=virgins_admin PGPASSWORD="$(cat .secrets/postgres_admin_password)" bash scripts/db-bootstrap.sh
PGUSER=virgins_migrator PGPASSWORD="$VIRGINS_MIGRATION_PASSWORD" bash scripts/db-migrate.sh
PGUSER=virgins_probe PGPASSWORD="$VIRGINS_PROBE_PASSWORD" psql -X -v ON_ERROR_STOP=1 -c 'SELECT status FROM ops.health'
unset VIRGINS_MIGRATION_PASSWORD VIRGINS_PROBE_PASSWORD PGUSER PGPASSWORD
export PORT=3000
echo "Open http://127.0.0.1:3000/app. Synthetic accounts only."
exec npm run preview:web
