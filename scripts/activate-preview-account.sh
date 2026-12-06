#!/usr/bin/env bash
# Synthetic fixture operator only. Not an age assurance provider or real activation process.
set -euo pipefail
[[ "${PGDATABASE:-}" == virgins_dev && "${PGHOST:-}" == 127.0.0.1 && "${PGUSER:-}" == virgins_migrator && "${VIRGINS_SYNTHETIC_PREVIEW:-}" == yes ]] || { echo "Disposable local development database required" >&2; exit 1; }
email="${1:-}"
[[ "$email" =~ ^[a-z0-9][a-z0-9._+-]{0,100}@example\.invalid$ ]] || { echo "Only synthetic email allowed" >&2; exit 1; }
psql -X -v ON_ERROR_STOP=1 -v email="$email" <<'SQL'
BEGIN;
SELECT id FROM identity.accounts WHERE email=:'email' AND email_verified_at IS NOT NULL AND state IN ('pending','active') FOR UPDATE
\gset
INSERT INTO private.age_assurance(account_id,adult_confirmed,provider_reference,expires_at)
VALUES(:'id',true,'synthetic-preview-'||:'id',now()+interval '1 day')
ON CONFLICT(account_id) DO UPDATE SET confirmed_at=now(),expires_at=now()+interval '1 day';
UPDATE identity.accounts SET state='active' WHERE id=:'id';
COMMIT;
SQL
echo "Synthetic account activated for development only."
