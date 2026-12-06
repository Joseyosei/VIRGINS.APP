# Stage 7 — VIRGINS PLUS (synthetic billing preview)

## Product and pricing
Proposed UK price: GBP 9.99 per calendar month (999 pence). Not a live offer or approved pricing. Free discovery, mutual matching, messaging, reporting, blocking and privacy protections remain unchanged. Plus provides an optional profile-theme preference (classic, lavender, forest, midnight); rendering in a real member UI remains pending. No paid visibility boosts or match reveals.

## Implemented
Restricted virgins_plus database role, migration 006, price catalogue, checkout intent with explicit versioned terms acceptance and server-authoritative price, signed synthetic payment event adapter, idempotent event ledger, paid/failed/cancelled checkout history, entitlement expiry, cancellation, and gated theme preference. Pending checkout expires in 30 minutes; one pending checkout per account, max ten created per day. Cancellation cancels pending checkout and records cancellation of the current paid term without removing remaining access. The preview never auto-renews, charges, refunds or stores cards. A new synthetic checkout after expiry is required. Billing history is a test ledger, not a real invoice. No real provider, no real member data. No production injection or public signup.

## API
Authenticated synthetic member routes:
GET /api/v1/plus/catalog, /status, /history
POST /api/v1/plus/checkout {plan:plus_monthly,termsVersion:preview-v1,accepted:true,clientId:UUID}
POST /api/v1/plus/cancel {}
POST /api/v1/plus/theme {theme:forest}
Trusted isolated synthetic provider route POST /api/v1/plus/test-event requires raw body HMAC-SHA256 of timestamp + "." + exact body, hex signature in X-Virgins-Test-Signature and epoch seconds in X-Virgins-Test-Timestamp (five-minute tolerance). Payload eventId, checkoutId, outcome paid/failed, amountMinor, currency GBP, testOnly true. This protocol is NOT Stripe's signature protocol. Random test secret supplied by harness, never by client. Only signed events matching server checkout price, currency, state and expiry can grant entitlement. Duplicate exact events are idempotent; conflicting replay or second event for checkout denied. No raw card details or provider secrets stored. Restricted role cannot access tables directly, but its trusted facade includes event ingestion; separate provider and member service credentials and real provider reconciliation are required before production. The synthetic adapter and subprocess database driver are not production-ready.

## Live payment launch gates
Select provider (Stripe Checkout/Billing proposed for web, subject to approval; native store billing subject to platform rules). Implement provider-hosted payment UI, authenticated provider-native webhook signature verification, event reconciliation, separate restricted credentials, real subscription renewal/cancellation and refund/dispute workflows, tax and invoice handling, account deletion and financial retention policy, clear total price and recurring billing terms, cancellation UX, no card storage, test-mode end-to-end verification and independent review. Never claim successful payment solely from a client redirect. Do not provision or enable live payment credentials without explicit authorization. No legal compliance claim. Real recurring billing terms, consumer rights and store policies require current review before release. Existing free endpoints do not consult billing state.
