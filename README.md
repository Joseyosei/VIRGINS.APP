# VIRGINS.APP — clean rebuild

Love worth waiting for.

This is a fresh, dependency-free Node.js 22 web and API preview. It deliberately replaces the previous application tree **on the rebuild branch only**. Prior work, commits and pull requests remain available in Git history. No previous member data, keys, SDKs or application code is imported.

## Run locally
```sh
npm ci --ignore-scripts
npm run build
npm test
npm audit --audit-level=high
npm start
```
Open http://127.0.0.1:3000. The server binds to loopback only. No credentials or database required for the public preview. For the isolated PostgreSQL development environment, see [database setup](docs/DATABASE.md). `npm run dev` enables watch mode. Static output is in dist/; the preview server serves the public/ source. Do not host for public use before review.

## What works
- Responsive public preview and brand identity; no fake profiles or signup claims.
- Explicit allowlisted static routes, status and health API, basic defensive HTTP headers and limits.
- Pure eligibility and reciprocal matching rules with synthetic test fixtures. These do not perform age or identity verification and are not exposed to users.
- Committed package lockfile, build, regression tests and mandatory audit in CI.

## What does not work yet
No signup, login, real profiles, persistence, identity verification, real matching, messaging, moderation, subscriptions, or native clients. Stage 2 includes SQL migrations and local database infrastructure; no production database is provisioned. Current readiness endpoint covers the preview only.

See [rebuild plan](docs/REBUILD.md) and [security](SECURITY.md). The repository remains public. Old commits may contain exposed credentials; rotate and review history independently. No old production accounts or database records were changed.

## Stage 3 identity preview
See [VIRGINS ID](docs/IDENTITY.md) for the synthetic-only account lifecycle, consent and onboarding integration. Public signup remains closed.

## Stage 4 matching preview
See [VIRGINS MATCH](docs/MATCHING.md) for synthetic-only discovery, reciprocal likes, matching and blocking.

## Stage 5 messaging preview
See [VIRGINS CONNECT](docs/CONNECT.md) for synthetic-only private text messaging and unread state.

## Stage 6 security preview
See [VIRGINS SECURE](docs/SECURE.md). Open /privacy-preview locally to inspect the synthetic web privacy shield; it is not an OS screenshot blocker.

## Stage 7 billing preview
See [VIRGINS PLUS](docs/PLUS.md). Synthetic payments only; no real funds or card collection.

## Stage 8 integrated web preview
See [VIRGINS WEB](docs/WEB.md) for local synthetic-only UI setup. Public signup and production payments remain closed.

## Stage 9 native mobile previews
See [VIRGINS MOBILE](docs/MOBILE.md) for Android emulator and iOS simulator setup, capture limitations and test distribution gates.

## Stage 10 local testing
See [VIRGINS TEST](docs/TEST.md). From WSL/Linux with Docker, Node 22 and PostgreSQL client installed, run `bash scripts/preview-local.sh start` for the synthetic-only web preview.

## Stage 11 private staging foundation
See [VIRGINS CLOUD](docs/CLOUD.md) for opt-in private HTTPS gateway, encrypted backup and provisioning/verification runbook. No hosted resources provisioned.

## Stage 12 sandbox provider foundation
See [VIRGINS LIVE SERVICES](docs/LIVE-SERVICES.md). Standalone test-mode adapters and mocked contract tests only; live providers disabled.

## Stage 13 internal audit
See [VIRGINS AUDIT](docs/AUDIT.md). Production launch remains blocked; CI success does not certify security or compliance.

## Stage 14 release preparation
See [VIRGINS LAUNCH](docs/LAUNCH.md). Public launch is blocked; CI can package only the static landing preview and existing mobile debug/simulator artifacts.
