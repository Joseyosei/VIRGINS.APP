# Stage 3 — VIRGINS ID (isolated identity preview)

Implemented: PostgreSQL migration 002, restricted identity function role, scrypt with per-password salt, verified-email challenge, opaque hashed session tokens (8-hour lifetime, at most five sessions), sign-out, password recovery and reset with session revocation, voluntary eligibility and consent after a trusted adult assertion, hidden profile and partner preference onboarding, discovery consent, withdrawal and password-confirmed account deletion. Registration is 18+ self-declaration only; assurance is separate. No endpoint can grant age assurance or activate membership. The integration test inserts an explicitly synthetic adult assertion using the migration role.

## Scope
The public preview remains closed: npm start does not inject identity routes. The HTTP integration harness explicitly injects the identity service into a loopback server, using an isolated PostgreSQL database and in-memory delivery collector. Only @example.invalid synthetic email addresses are accepted. The psql adapter is local-only, bounded and uses a fixed SQL entry with encoded input; it is not a production database driver. Tokens are sent in test HTTP response bodies and used as Bearer tokens, not persisted in browser storage. No email or age provider, no production auth UI, no real-user signup, no payment or dating access. Provider integration and a production-quality browser session/cookie and CSRF design remain launch blockers. The API has an in-memory local IP request/concurrency limiter, not a distributed abuse-control solution. A compromised service credential is privileged for the narrow identity facade; never give it to clients. Table-level privileges are denied; owner-backed SECURITY DEFINER function is intentionally trusted and needs independent review.

## Endpoints (synthetic integration only)
POST /api/v1/id/register (email, password, adultDeclaration)
POST /api/v1/id/resend-verification (email)
POST /api/v1/id/verify-email (token)
POST /api/v1/id/login (email, password)
POST /api/v1/id/recover (email)
POST /api/v1/id/reset-password (token, password)
GET /api/v1/id/me (Bearer)
POST /api/v1/id/logout (Bearer)
POST /api/v1/id/attest (Bearer, attestation:true, explicitConsent:true, policyVersion:preview-v1)
POST /api/v1/id/onboarding (Bearer, displayName, gender, preferredPartners, bio, city)
POST /api/v1/id/discovery-consent (Bearer, granted, policyVersion:preview-v1)
POST /api/v1/id/withdraw (Bearer)
POST /api/v1/id/delete (Bearer, password)

Passwords at least 15 characters, max 512 UTF-8 bytes. No raw password, session token or email challenge stored in database. Recovery/register responses do not indicate account existence; actual email delivery failure/timing requires production review. Expired challenges/sessions are rejected; scheduled cleanup of expired rows is pending. Email challenge expires in 30 minutes and rotates on resend. Reset revokes sessions. Withdrawal removes eligibility and private preferences, hides profile and records consent withdrawal. Deletion cascades account-related records; safety records retain anonymised references where appropriate. Backup retention/deletion process not implemented.

## Local verification
Run Stage 2 disposable database setup with a third distinct random VIRGINS_IDENTITY_PASSWORD exported before db-bootstrap.sh. CI uses virgins_test only. The database integration workflow invokes node --test database/tests/identity.integration.mjs after migrations and prior constraints. Never run this integration harness against real data. No external services provisioned. Before pilot: select and contract age-assurance/email providers, independently validate adult assertions and consent wording/lawful basis, implement production transport, MFA/admin controls, secure sessions, secret management, abuse controls, email-change/recovery monitoring, expiry cleanup, profile UI and consent review, independent penetration testing and privacy review.
