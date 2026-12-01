# SECURITY_SPEC.md — IRM Mandoub Pro Security Specification

## 1. Data Isolation & Local Ownership
- **Zero Cloud Hosting**: Customer data, contracts, reservations, financial transactions, and audit logs are stored 100% locally on the device in SQLite.
- **No Telemetry / No Phoning Home**: The app operates with zero tracking scripts, remote analytics, external backend endpoints, or cloud database sync engines.

## 2. Authentication & Credential Hygiene
- **Zero Hardcoded Secrets**: Secrets and client IDs are managed via environment variables (`VITE_GOOGLE_CLIENT_ID`).
- **No Fake Tokens**: The app strictly prohibits hardcoded or simulated tokens (`OAUTH-`, `fakeToken`). When OAuth credentials are missing, the UI displays `NOT CONFIGURED`.
- **OAuth 2.0 PKCE Flow**: Real Google authorization requires RFC 7636 PKCE challenges (`S256` code challenge and cryptographically random code verifiers).
- **Token Storage**: OAuth access tokens are stored in secure memory / native secure storage and are NEVER saved in unencrypted `localStorage`.

## 3. Financial & Data Integrity Controls
- **Integer Cents Arithmetic**: Financial calculations are executed in integer cents (`toCents`, `fromCents`) to prevent IEEE 754 floating-point rounding errors.
- **Optimistic Concurrency Control (OCC)**: Version tracking (`version` property) on financial accounts and reservations prevents race conditions and concurrent write conflicts.
- **Idempotency Enforcement**: Multi-invoice payments, refunds, and fund transfers use deterministic idempotency keys (`IDEM-`) to block duplicate transaction processing.
- **SHA-256 Hash Integrity**: Backup payloads are validated against cryptographic SHA-256 checksums before database restoration.
