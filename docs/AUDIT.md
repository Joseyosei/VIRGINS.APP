# Stage 13 — VIRGINS AUDIT
Internal engineering review, not independent penetration test, legal opinion or launch approval. Baseline f555ee5: six CI workflows verified successful (push and PR clean foundation, PostgreSQL+Chromium, mobile). Scope: inspect critical identity, matching, billing, moderation, provider, gateway, migration, web runtime and local scripts; verify existing tests; address reproducible/static findings. Full repository history, native runtime, external provider, network, load, real backup restore and independent legal/security review are not verified.

## Corrections
- Identity status incorrectly returned discoverable=false even when visible. Migration 007 reports effective visibility using eligibility and profile setting; public member services flag remains false. Existing migrations unchanged. Also rechecks credential hash after account lock and restricts database registration to synthetic addresses.
- PostgreSQL subprocess response decoding concatenated individual buffers as strings; split UTF-8 could corrupt Unicode. Accumulate bounded bytes, decode once. Add Unicode message roundtrip and effective visibility assertions.
- Migration ledger previously checked checksums but allowed a missing applied migration or insertion out of order. Reject both under advisory lock; CI tests missing file and checksum drift against the disposable DB.
- Strengthen invariants: all runtime roles denied direct table privileges across protected schemas, RLS and role flags verified.
- Web profile status now exposes effective visibility; select field avoids clearing its default when no initial value; age fixture rejects nonstring email.

## Release blockers (OPEN — public launch NO-GO)
1. Real identity/age assurance and provider email absent; verified real-user activation, production session/MFA, credential handling, abuse and account recovery need reviewed production implementations. Synthetic accounts, psql adapter and local token delivery must not be exposed.
2. No actual cloud infrastructure, TLS gateway end-to-end test, isolated secrets, service supervision, encrypted disk/backup restore test, monitoring/alerting or load test. Tailscale gateway trusts local proxy identity; dedicated host required. Shared test backend not deployed.
3. Payment provider contract/mock only; no reconciliation, recurring billing, refunds, tax, dispute flows, provider approval or legal financial retention. Member/provider database privileges still share a trusted facade in preview.
4. No real moderation staffing, evidence handling, appeals, permanent ban workflow, incident response, child safety or fake-account detection; reporting and suspension limited to synthetic backend. Scam warning helper not wired into message processing.
5. Real media storage, image scanning, push delivery, retention/DSAR, privacy incident processes absent. No end-to-end message encryption. Approve storage and transport security design.
6. Native compilation is not device QA. Android and iOS user journeys, capture protection, accessibility, signing, TestFlight, Play testing, dependency verification and store review pending. Universal screenshot prevention is impossible. Web browser QA only Chromium, no comprehensive visual/accessibility review.
7. Independent security review, source/history secret scan and rotation, full software supply chain audit (Gradle/SDK and CI tools), threat model and security testing, production readiness owner sign-off required. Zero npm audit findings does not mean zero vulnerabilities.

## UK legal and privacy review (not legal approval)
The platform's voluntary eligibility information and partner preferences may reveal sex life or orientation; ICO guidance identifies these as special category data. Determine Article 6 lawful basis and separate Article 9 condition before collection. DPIA is required for likely high-risk processing; eligibility-based access requires particular scrutiny. Explicit consent must be meaningful and withdrawable; do not assume eligibility declarations alone establish valid legal basis. Document controller/processor roles, retention and erasure, rights requests, security, international transfers, supplier agreements and breach response. ICO: https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/lawful-basis/a-guide-to-lawful-basis/special-category-data .
Ofcom specifically addresses dating and social discovery user-to-user services, including fraud, harassment, intimate image abuse and grooming. Assess applicability and statutory duties, illegal-content risk, children's access assessment and applicable child safety duties, reporting, complaints, governance and records before public launch. Adult-only labelling is not sufficient by itself. https://www.ofcom.org.uk/online-safety/illegal-and-harmful-content/dating-and-social-discovery-know-the-online-safety-risks-rules-and-how-to-comply .
Obtain specialist UK legal advice; no compliance certification or real member processing approved.

## Decision
Keep PR #4 open. Continue synthetic testing only. No production deployment, public signup or live payment. Stage 14 may prepare release infrastructure/checklist, not authorize a launch. All blockers must have documented evidence, responsible owner and independent sign-off where applicable.

## Stage 14 follow-up
Initial 007 migration failed in both PostgreSQL workflows at 61fa98c due to a malformed regex insertion and duplicated SQL. Corrected the unapplied migration from immutable 002 source; earlier migrations are unchanged. Verify all new integration checks before accepting the fix.
