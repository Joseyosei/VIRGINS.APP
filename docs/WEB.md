# Stage 8 — VIRGINS WEB

The integrated local-only preview connects the existing identity, matching, messaging, moderation and Plus APIs to a responsive web application. It is not a production release or closed pilot with real users. Default npm start still serves the public landing page only. The integrated launcher explicitly rejects production, non-loopback DB and non-disposable database names. No new npm dependency.

## Start (Linux/WSL)
Follow DATABASE.md to create the disposable virgins_dev database and apply migrations. Keep the five identity/match/connect/secure/plus role passwords exported (do not expose the administrator or migration owner credentials to the web process). Set PGHOST=127.0.0.1, PGPORT=5433, PGDATABASE=virgins_dev and VIRGINS_SYNTHETIC_PREVIEW=yes, then npm run preview:web. Open http://127.0.0.1:3000/app (not localhost). Use only fictional data and @example.invalid emails. Verification/recovery tokens are printed to the local terminal by this deliberately synthetic delivery adapter. No production emails. Real age verification and activation are not available. An operator may create synthetic adult assertions and active accounts via controlled migration-owner fixture scripts in an isolated DB, never via member endpoints. See existing integration tests for fixture examples. No payment provider event endpoint is enabled by the launcher, so checkout can remain pending or be cancelled. Existing integration tests independently verify signed synthetic payment events.

## UI and security
Registration, login, verification, recovery, onboarding, consent, matching preferences and visibility, discover, likes, matches, inbox, message history/send/read, reports, blocking, admin queue/resolution, billing status/history/checkout/cancel and theme selection use the actual APIs. No fake engagement. Bearer token in memory only; reload discards it. No persistent browser token storage. Browser origin is allowed only for exact numeric loopback host and port; cross-site requests denied. The web preview enforces exact Host and strict CSP. Data rendered using textContent and DOM elements, not HTML interpolation. Private DOM concealed on blur, tab background, print and page hide; explicit resume reloads view. Capture policy cannot prevent OS screenshots or guarantee screen-recording detection. No real photographs or member data. Local HTTP only, no production transport security.

## Outstanding production gates
Production driver and pooling, secure cookie/session design, TLS and reverse proxy, distributed abuse controls, verified identity/age providers and email delivery, real activation and consent review, staff MFA and separate staff identity, provider billing and reconciliation, retention/deletion and encrypted backup, independent security/privacy/accessibility testing, legal review, monitoring/incident handling and a controlled pilot. Browser/device manual testing still required. Native application integration remains Stage 9. Do not merge or deploy solely because CI passes.

For convenient local synthetic activation, after email verification use a separate migration-owner shell (never the web process):

```bash
PGUSER=virgins_migrator PGPASSWORD="$VIRGINS_MIGRATION_PASSWORD" bash scripts/activate-preview-account.sh demo@example.invalid
```
This script requires the same explicit synthetic preview opt-in and local disposable database. It creates a test-only adult assertion; it must never be used for real users. The web integration test exercises actual HTTP and PostgreSQL endpoints and security headers, not a real browser rendering engine. Manual browser/device QA remains required.
