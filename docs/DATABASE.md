# Stage 2 — PostgreSQL core

## Architecture and boundaries
PostgreSQL 16, isolated per environment; local Docker Compose only. Web/API preview remains loopback-only and accepts no member data. No database client is loaded by the public preview. Database readiness and member-service readiness are separate. The probe is a separate login that can read only ops.health. Migration login owns application schemas and bypasses their RLS by ownership; never give its credentials to the web process. Administrator is bootstrap-only. Stage 3 must introduce separately scoped service roles, server-owned authorization and tested RLS policies before enabling data access. No public database, no client-side credentials.

Schemas: identity (accounts), private (age assurance assertion, voluntary eligibility, consent history, partner preferences), dating (profiles, blocks, likes, canonical matches, messages), ops (reports and minimal audit events), migrations (checksum ledger). Profile discovery is off by default. Mutual-like foreign keys and unique canonical pairs prevent unilateral/duplicate matches; message sender must belong to the pair. These are structural invariants, not authorization. Active eligibility, reciprocal preferences, consent withdrawals, blocked users, ended matches, concurrency, revocation and retention must be enforced transactionally in future service code. Do not grant runtime write access before this is implemented. No sensitive sexual-history details, identity images, precise coordinates or credentials are included in the schema.

## Local setup (Linux/WSL with Docker Compose, psql and sha256sum)
Run from repo root. Generate distinct random passwords and keep them out of Git, logs and command-line arguments. These commands are for a disposable local database; do not use real data.

```bash
umask 077
mkdir -p .secrets
openssl rand -hex 32 > .secrets/postgres_admin_password
docker compose up -d --wait
export PGHOST=127.0.0.1 PGPORT=5433 PGDATABASE=virgins_dev PGSSLMODE=disable
export PGUSER=virgins_admin PGPASSWORD="$(cat .secrets/postgres_admin_password)"
export VIRGINS_MIGRATION_PASSWORD="$(openssl rand -hex 32)"
export VIRGINS_PROBE_PASSWORD="$(openssl rand -hex 32)"
export VIRGINS_IDENTITY_PASSWORD="$(openssl rand -hex 32)"
export VIRGINS_MATCH_PASSWORD="$(openssl rand -hex 32)"
export VIRGINS_CONNECT_PASSWORD="$(openssl rand -hex 32)"
export VIRGINS_SECURE_PASSWORD="$(openssl rand -hex 32)"
export VIRGINS_PLUS_PASSWORD="$(openssl rand -hex 32)"
bash scripts/db-bootstrap.sh
export PGUSER=virgins_migrator PGPASSWORD="$VIRGINS_MIGRATION_PASSWORD"
bash scripts/db-migrate.sh
export PGUSER=virgins_probe PGPASSWORD="$VIRGINS_PROBE_PASSWORD"
psql -X -c 'SELECT status FROM ops.health'
unset PGPASSWORD VIRGINS_MIGRATION_PASSWORD VIRGINS_PROBE_PASSWORD VIRGINS_IDENTITY_PASSWORD VIRGINS_MATCH_PASSWORD VIRGINS_CONNECT_PASSWORD VIRGINS_SECURE_PASSWORD VIRGINS_PLUS_PASSWORD
```

Save role credentials in your local secret manager if needed; bootstrap rotates them when rerun. Do not overwrite the administrator password file after volume initialization; the database does not automatically rotate that password. Docker volume persists data; never use destructive volume deletion on real data.

## Migrations and CI
Run reviewed migrations as virgins_migrator using scripts/db-migrate.sh. Each batch is transactional and serialized with a transaction-scoped advisory lock. The ledger records SHA-256 checksums, refuses changed applied migrations, and skips already applied versions. Add numbered files; do not edit applied files. Test against a fresh database and a staging clone, back up before migration; failed transactions roll back. CI starts a real ephemeral PostgreSQL 16 service, bootstraps two restricted logins, runs migrations twice, executes synthetic constraint tests in a rolled-back transaction, and tests permission denials using the actual probe login. The web build/tests/npm audit remain independent.

## Production provisioning checklist — not executed
- Dedicated UK/appropriate-region database per environment; private network/subnet, firewall allowlist from trusted service and migration hosts; no Internet-facing database. Enforce TLS with certificate and hostname verification (PGSSLMODE=verify-full, PGSSLROOTCERT from trusted CA). Do not use the local Compose file or CI credentials in production.
- Managed secret store and separate scoped identities; rotate credentials; dedicated bootstrap and migration access with review, no migration credentials in runtime. Validate provider-specific role support and existing grants; bootstrap only on new isolated DB.
- Encrypted storage, encrypted backups, PITR and restore drills; propose RPO 15 minutes and RTO 4 hours subject to provider and owner validation. Test actual restore before launch; document retention and deletion obligations, including backups.
- Monitor connections, capacity, replication lag, backup failures and anomalous access; do not log SQL parameters containing personal data. Enable appropriate alerting and secure audit retention.
- DPIA and legal review before real member data; define legal basis and special-category condition, purpose-specific consent, retention, access requests and deletion. Database architecture alone is not compliance.
- Pin and scan database image and OS packages, review updates and run independent security review. npm audit only covers npm, not PostgreSQL or the operating system.
- Production deployment remains blocked: no provider account, database instance, network, TLS certificate, backup or monitoring has been provisioned. Stage 3 isolated identity preview is implemented; production identity and authorization remain unapproved. 

See [identity preview](IDENTITY.md) for migration 002 and the restricted identity service role.

Stage 4 adds migration 003 and a separate matching service role. See [matching preview](MATCHING.md).

Stage 5 adds migration 004 and a separate messaging service role. See [CONNECT](CONNECT.md).

Stage 6 adds migration 005 and a restricted moderation service. See [SECURE](SECURE.md).

Stage 7 adds migration 006 and a restricted billing role. See [PLUS](PLUS.md).
