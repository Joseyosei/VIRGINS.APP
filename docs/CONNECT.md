# Stage 5 — VIRGINS CONNECT

Isolated preview: free text messages between currently eligible mutual matches only. No subscription condition, fake conversations, attachments, or third-party messaging dependencies. The public preview stays closed; default server does not expose routes. Production injection is blocked.

## API
All require a valid Bearer session.
- GET /api/v1/connect/inbox: current conversations (up to 100), display name, last activity, unread count; no message previews.
- GET /api/v1/connect/notifications: aggregate unread count for permitted conversations. Pull-based notifications, not push notifications.
- POST /api/v1/connect/send: targetId, clientId (UUID idempotency key), body (nonblank, max 4000 Unicode code points and 6000 UTF-8 bytes).
- POST /api/v1/connect/history: targetId, optional beforeId cursor scoped to the pair; up to 10 newest-first messages, nextBeforeId when page is full.
- POST /api/v1/connect/read: targetId, messageId; recipient only, timestamp idempotent.
Message and inbox delivery currently use request/response polling. Real-time transport (SSE/WebSocket), background notifications, typing, delivery acknowledgments, mobile push and client UI remain future work.

## Authorization and privacy
A separate virgins_connect role has no table grants and may only execute the fixed-search-path owner-backed connect_api.command facade. Session identifies sender, never request body. Every operation rechecks active adult assurance, consent, reciprocal preference, visibility, active mutual match and no block. Inbox and unread queries expose only permitted conversations. Shared transaction lock with matching and ordered account locks serialize send/read with blocking, unmatching and account changes for the pair; preview global serialization is not intended for scale. Ended or blocked conversations become inaccessible; unblocking cannot revive an ended match. Message history stays stored subject to future approved retention and moderation/legal handling; no promise of instant deletion except account cascade where applicable.
Messages stored in PostgreSQL as text; not end-to-end encrypted. Production requires TLS, encrypted storage/backups, reviewed authorization, moderation, retention, abuse controls and independent testing before release. No log of message bodies or tokens in application code. Role credentials and migration owner must never reach clients. No real members.
Idempotency key unique per sender: same body and pair returns prior ID, different payload rejected. Basic per-sender 20 messages/minute limit plus existing HTTP bounds; distributed abuse limits pending.

## Validation
Real PostgreSQL CI covers no-session/unmatched denial, reciprocal match prerequisite, send retry and payload conflict, unread counts, recipient-only read, history pagination, block/unmatch and consent revocation, direct table permission denial. All fixtures synthetic.
