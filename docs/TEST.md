# Stage 10 — VIRGINS TEST
This phase is local synthetic QA, not a real member pilot. Stage 9 mobile build must pass before device acceptance. Web and database CI, browser QA, native compile/lint and real device QA are separate gates. No deployment, signing or public signup.

## Windows (WSL 2) quick start
Install Git, Docker Desktop with WSL integration and Ubuntu WSL. Inside Ubuntu install Node 22+ from a trusted distribution, PostgreSQL client, OpenSSL and curl (Ubuntu: sudo apt update && sudo apt install -y git postgresql-client openssl curl). Check node --version, docker compose version and psql --version. Clone in the WSL home directory, not a Windows directory with mixed line endings:
```bash
git clone -b rebuild/clean-foundation https://github.com/Joseyosei/VIRGINS.APP.git
cd VIRGINS.APP
bash scripts/preview-local.sh start
```
If already cloned, check git status and switch to the branch and pull only if your working tree is clean. The start command creates locally ignored secrets, uses a dedicated Compose project virgins-stage10, applies migrations and starts the loopback app. It reuses saved role passwords; no volume deletion. Do not run concurrently with the older database on port 5433 or another app on port 3000. If port collision occurs, stop the previous local service deliberately; never delete data to resolve it. If Docker or WSL loopback access fails, diagnose connectivity before exposing any port. The script has not yet been run on the user's machine.
Open http://127.0.0.1:3000/app in the Windows browser. Use only fictional email addresses ending @example.invalid. Register and verify using the token printed in the first WSL terminal, then open a second WSL terminal in the repo and run:
```bash
bash scripts/preview-local.sh activate demo-a@example.invalid
```
Repeat registration and activation for demo-b@example.invalid. Choose compatible preferences, complete declarations and discovery consent, then enable visibility. Use different browser profiles or devices for simultaneous accounts; switching tabs may conceal private content intentionally. Never use genuine sensitive information.
Stop the Node server with Ctrl+C; stop the test database with bash scripts/preview-local.sh stop. Status: bash scripts/preview-local.sh status. The database persists and secrets must remain private.

## Android emulator
See MOBILE.md. Start the backend first, launch a single emulator in Android Studio, and use adb reverse tcp:3000 tcp:3000 (on Windows where adb is installed). If CI passes, download virgins-android-debug artifact from Mobile Preview CI, unzip and use adb install -r app-debug.apk. If the WSL server is unreachable through the Windows adb host, check Windows loopback forwarding and curl before retrying; do not expose the backend to a public interface. Sign in with the synthetic accounts. On PC use the other account, create a mutual match, exchange messages and manually refresh on mobile.
## iPhone
iOS simulator requires Xcode on macOS and a local test backend on that Mac. The unsigned simulator artifact is not an iPhone install file. Physical iPhone tests require Stage 11 secure HTTPS staging and Apple signing for native TestFlight. Do not open firewall ports or create public tunnels to the local preview. Safari on the iPhone can use the approved staging web app once available.
## Acceptance checklist
| Test | Acceptance | Evidence |
|---|---|---|
| Register, verify, sign in | Synthetic only; correct credentials work | Browser CI + manual |
| Adult assurance, consent | Pending/expired accounts cannot discover; withdrawal conceals | PostgreSQL CI + manual |
| Reciprocal matching | One like is not a match; no fake suggestions | PostgreSQL CI + manual |
| Messaging | Both eligible matched accounts exchange messages; blocked users denied | PostgreSQL CI + device test |
| Safety | Report is recorded; unauthorized admin denied | PostgreSQL CI + manual |
| Billing | No real charge, cancellation works, core remains free | PostgreSQL CI + manual |
| Web privacy | Hide/blur/print; explicit resume; reload signs out | Chromium CI subset + manual |
| Android privacy | Secure window; background concealment; screenshot/recording tests | Real device manual |
| iOS privacy | Capture/background redaction; post-screenshot warning | Real device manual |
| Layout | PC and phone-size viewport; no inaccessible controls | Chromium CI subset + manual accessibility |
| Cross-device sync | Same staging/local test backend, actual exchange | Manual; not yet executed |
Record OS/version, device, build SHA, steps, expected/actual, severity and pass/fail. Use synthetic data; avoid capturing private screen content. Do not treat screenshots blocked on one device as universal prevention.

## Automated browser QA
The database workflow installs an exact Playwright test-tool version into runner temp, outside the app dependency tree, and runs headless Chromium against the actual integrated preview and ephemeral PostgreSQL. This is a test-only tool installation, not a production dependency or complete locked dependency audit. Tests use synthetic fixtures, verify login, mobile-width layout, privacy concealment/resume and sign-out, and clean up database rows. They do not substitute for multi-browser or native-device testing.
