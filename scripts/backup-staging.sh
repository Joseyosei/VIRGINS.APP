#!/usr/bin/env bash
# Synthetic local staging only. Encrypt directly to age recipient; no plaintext file.
set -euo pipefail
umask 077
[[ "${VIRGINS_PRIVATE_STAGING:-}" == yes && "${PGDATABASE:-}" == virgins_dev && "${PGHOST:-}" == 127.0.0.1 && "${PGUSER:-}" == virgins_migrator ]] || { echo "Explicit synthetic staging and migration role required" >&2; exit 1; }
: "${PGPASSWORD:?supply migration password via private environment}"
: "${VIRGINS_BACKUP_RECIPIENT:?supply age public recipient}"
[[ "$VIRGINS_BACKUP_RECIPIENT" =~ ^age1[0-9a-z]{58}$ ]] || { echo "Expected native age public recipient" >&2; exit 1; }
dir="${VIRGINS_BACKUP_DIR:-.secrets/backups}"
mkdir -p "$dir"
tmp=$(mktemp "$dir/.backup.XXXXXXXX")
trap 'rm -f "$tmp"' EXIT
pg_dump --format=custom --no-password | age --encrypt --recipient "$VIRGINS_BACKUP_RECIPIENT" > "$tmp"
[[ -s "$tmp" ]]
dest="$dir/virgins-staging-$(date -u +%Y%m%dT%H%M%SZ)-${tmp##*.}.dump.age"
# Hard link fails instead of overwriting an existing backup.
ln "$tmp" "$dest"
echo "Encrypted backup created: $dest"
