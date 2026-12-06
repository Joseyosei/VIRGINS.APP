# Security status

Development preview only. The current tree includes an isolated PostgreSQL schema and migration tooling but no provisioned production database, real credentials, third-party client SDK, payment integration or data collection endpoint. See docs/DATABASE.md for role isolation and remaining launch gates. Tests cover limited invariants, not a comprehensive penetration test. Do not accept real member information.

Use private repository access where appropriate; never commit private keys. Previous history is preserved and has not been scrubbed. Review historical secrets, rotate any exposed credentials and revoke obsolete services. Configure HTTPS, secure storage, shared abuse controls, account/session authorization and independent security review before launch.

Report potential vulnerabilities privately to the repository owner; do not post secrets or member information in public issues.
