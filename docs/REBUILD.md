# Rebuild delivery plan

## Architecture decision
Start with a dependency-free Node 22 modular web/API foundation and static preview, avoiding the old Vite, Expo, Blink and MongoDB dependency graphs. This is a deliberate bootstrap, not an assertion that a dependency-free implementation is appropriate for all future features. Review and adopt maintained framework, database, authentication and age assurance components when required, with separate audited manifests for mobile. Use a private, server-owned relational database for identity, consent, profiles, blocks, likes, matches and messages; PostgreSQL is the proposed production database, not provisioned yet.

## Stages
1. Clean foundation: public preview, locked dependencies, build, API status, tests, CI. No private data.
2. Platform infrastructure: reviewed PostgreSQL schema/migrations, least privilege, isolated dev/staging/prod, TLS, backups, recovery, secrets, monitoring and threat model.
3. Identity and onboarding: account registration, verified 18+ assurance, self-attested eligibility, consent, recovery, sessions, withdrawal, deletion, admin authorization.
4. Real discovery and matching: mutual personal preferences, active eligible accounts, blocking, idempotent mutual likes, no fake profiles, privacy-safe responses.
5. Messaging: free mutual-match conversations, authorization, block/unmatch revocation, moderation, rate limits.
6. Safety and admin: reporting, escalation, review queues, audit trails, anti-scam controls and UK legal/privacy review.
7. Optional premium convenience features: transparent billing, cancellation, restore purchases. No paywall for basic matching or messages.
8. Closed pilot and production readiness: accessibility, security tests, independent review, operations, incident response and user research.
9. Native mobile apps: supported SDKs, separately locked and audited dependencies, store compliance and device tests.

## Non-negotiable launch gates
- Adults only; identity/age assurance distinct from self-declared virginity or celibacy. Never claim to verify sexual history, never require intimate evidence.
- Personal partner preferences and reciprocal compatibility, respectful language, legal review of eligibility rules.
- Minimise sensitive data; documented lawful basis and special-category condition, DPIA, access controls, retention/deletion and encryption before collecting member data.
- Free discovery, mutual matching, messaging and safety tools; no simulated engagement.
- No production release with failing high/critical audit, unresolved security review or untested operational controls.
- Do not merge this branch until CI passes and owner reviews the replacement tree. Preserve existing branches and legacy PRs until owner chooses how to archive them.

## Stage 2 implementation
See [PostgreSQL core](DATABASE.md) for migration tooling, restricted roles, local Compose and database integration checks. Production resources and identity/service authorization remain pending.

## Stage 3 implementation
See [VIRGINS ID](IDENTITY.md) for the isolated account lifecycle and remaining production gates.

## Stage 4 implementation
See [matching preview](MATCHING.md). No public membership or production release.

## Stage 5 implementation
See [messaging preview](CONNECT.md). Public membership remains closed.

## Stage 6 implementation
See [security preview](SECURE.md). Native capture controls are reference code pending client integration; public membership remains closed.

## Stage 7 implementation
See [billing preview](PLUS.md). Real payment provider and live subscriptions remain disabled.

## Stage 8 implementation
See [web preview](WEB.md). Integrated synthetic development environment; production readiness and real pilot not approved.

## Stage 9 implementation
See [mobile development previews](MOBILE.md). Native debug clients only; physical iPhone distribution, shared staging, production services and store release remain pending.

## Stage 10 testing phase
See [local and device QA](TEST.md). Physical-device and production readiness acceptance remain pending; no launch approval.

## Stage 11 cloud foundation
See [private staging](CLOUD.md). No external hosting, VPN or production services provisioned. Actual network and restore validation pending.

## Stage 12 provider foundation
See [sandbox provider integration](LIVE-SERVICES.md). Real providers, signed reconciliation, monitoring and production secret management remain pending.

## Stage 13 audit
See [audit findings and launch blockers](AUDIT.md). Public release is NO-GO pending evidence and review.

## Stage 14 release preparation
See [launch controls](LAUNCH.md) and release/readiness.json. Public launch remains NO-GO. No merge, deployment, signing or real member enrollment.
