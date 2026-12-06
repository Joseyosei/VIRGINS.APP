# VIRGINS CORE: audit and architecture

Status: hardening branch; NOT approved for production. Based on main 0b1986907b4f0896e27b3c3dbb64891f6a7d4806. Stage 1 is a separate draft PR.

## Findings and fixes
- Vite substituted Gemini credentials into browser code. Removed define substitutions; removed remote auto-engineer script. Rotate any previously deployed/committed keys; cannot revoke from GitHub. Review history and bundle artifacts.
- Public tracked .env.local removed from branch; ignored future local secrets. Blink publishable key is public config, not proof of private-key leakage. Review Blink database access rules and history separately.
- Default JWT signing secrets removed. Access/refresh claims separated and expiry verified; refresh stored as digest with atomic rotation and logout unsets it. Existing sessions must sign in again. Account verification, session revocation, cookies and rate-limit distribution remain incomplete.
- Database URI explicit, database readiness before listen, TLS required for production, health endpoints. No remote database provisioning or migration performed. Require dedicated least-privilege database account, IP/network restrictions, encryption at rest, backup/restore test, retention and UK GDPR DPIA before real users.
- Legacy registration spread arbitrary client fields and logged email tokens; document and reference flows simulated verification. Routes disabled rather than imply functioning assurance. Matching, premium and messaging API temporarily disabled; previous socket room authorization/read mutation vulnerable, socket connections denied until Stage 5. Legacy code remains for review; do not re-enable routes without security tests.
- Discovery automatically seeded stock-photo personas and read Blink users directly. Replaced component with explicit unavailable state. Existing seed rows need owner-authorized cleanup; other Blink components still access Blink. No live data modified.
- Missing direct react-dom, React DOM types, Vite React plugin and API runner added. Lockfile needs regeneration using npm install --package-lock-only --ignore-scripts; commit resulting lock before merge and use npm ci. Full build may reveal further dependency or source errors. Broken lint script removed pending proper ESLint configuration.
- Added Node regression tests and GitHub Actions workflow for unit tests, dependency installation, typecheck/build and dependency audit. Unit tests do not establish full application security.
- Existing web uses Blink identity and direct data access while Express uses JWT/MongoDB. Native Swift and Expo sources/dependencies also present. Do not deploy mixed identity or allow production signup until Stage 3 chooses and implements single server-owned identity and audits all browser access. No migration without backup and consent review.

## Target architecture
Web (React/Vite) and mobile (separate native decision) -> HTTPS API gateway -> Express authorization/service layer -> private MongoDB and private object storage. All member discovery, preferences, likes, verification, messages, moderation and billing server-authorised. Separate sensitive consent/eligibility records from public profile; no AI processing of intimate data. No real members or payments until gates pass. Edge rate limit, WAF, monitoring without intimate data, secret manager, private storage, encrypted backups and restore drills. CI checks on protected main.

## Local commands
Node 22; copy .env.example to .env, set independent randomly generated signing secrets and development-only database URI. Set frontend public config for an isolated test project only. npm install --package-lock-only --ignore-scripts; npm ci; npm test; npm run build; npm run dev:api; npm run dev (separate terminals). /health/live and /health/ready check API/database. No live signup, matching or verification supported at this stage.

## Release blockers
Regenerate and review lockfile, pass build and CI, perform full dependency and git-history secret scan, remove any remaining direct browser database writes, choose unified auth and verified 18+ onboarding, review legal/privacy, moderation and abuse prevention, complete infrastructure provisioning and integration tests. Current in-memory rate limit is local only. Do not deploy this branch to public traffic.
