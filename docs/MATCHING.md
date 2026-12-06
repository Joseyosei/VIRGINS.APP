# Stage 4 — VIRGINS MATCH

The isolated matching engine discovers only active, verified-email accounts with a current adult assurance assertion, voluntary eligibility, current consent for eligibility and discovery, profile, personal reciprocal partner preferences, relationship intention and explicit visibility. No fake profiles, paid match reveal, incoming-like counts or public member data. Account activation remains owner-controlled in synthetic integration fixtures; no real membership activation endpoint is provided.

## API (synthetic harness only)
- POST /api/v1/match/preferences: intention (long_term, marriage, getting_to_know) and up to eight interests from reading, music, fitness, travel, cooking, nature, art, volunteering, learning, family.
- POST /api/v1/match/visibility: enabled boolean, must satisfy all eligibility conditions to enable.
- GET /api/v1/match/discover: up to ten eligible candidates, only allowlisted profile fields.
- POST /api/v1/match/like: targetId, idempotent, only creates match if reciprocal.
- GET /api/v1/match/matches: up to 100 current visible compatible matches.
- POST /api/v1/match/block, unblock, unmatch: targetId; GET /api/v1/match/blocks: own blocked IDs.
All require an unexpired bearer session, actor identity derived server-side. No direct table access. Dedicated virgins_match login executes the reviewed matching facade only. Do not give credentials to clients. The matching facade uses owner-backed SECURITY DEFINER with fixed search_path and explicit projections.

## Compatibility score
40 points for passing mutual preference and eligibility gates, 30 shared relationship intention, 10 same voluntarily supplied city, up to 20 for interests shared as a fraction of the viewing member's selected interests. Score is a directional heuristic, not a scientific prediction of relationship success; do not represent it as a probability. No sensitive sexual history or inferred religion used in ranking. No exact location. Deterministic sorting, no boosting or paid placement. User filters, pagination beyond preview limits and scale optimisations deferred.

## Integrity and privacy
Reciprocal likes are transactional with canonical pair uniqueness; duplicate likes are idempotent. The preview serialises matching operations via transaction advisory lock and locks involved accounts in UUID order, rechecks session and eligibility. Blocking ends existing matches and cancels outstanding unmatched likes; unblocking does not revive ended matches. Ended pairs cannot rematch in this preview. Hiding a profile or withdrawing consent excludes current matches and discovery at query time; visibility can be restored only after eligibility checks. Future messaging must independently revalidate current eligibility, blocks, match status and consent at send/read time. No message endpoints in this stage. Review privacy retention, enumeration and abuse protections before launch.

## Tests and launch gates
CI real PostgreSQL tests cover mutually compatible discovery, rejection of pending/expired/incompatible accounts, no self-like, reciprocal/idempotent match, hidden profiles, blocks, no resurrection, withdrawn consent, and direct privilege denial. Uses synthetic fixture accounts and no external providers. Local preview server does not inject matching routes by default and production injection is blocked. Production driver, external age assurance, real activation workflow, secure browser UI, distributed abuse prevention, independent review and infrastructure are outstanding. The owner-backed SQL facade and global lock are preview architecture, not a claim of production scalability.
