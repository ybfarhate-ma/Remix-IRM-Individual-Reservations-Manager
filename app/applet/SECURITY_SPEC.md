# IRM — SECURITY AND AUTHENTICATION SPECIFICATION

## 1. Authentication Dual-Domain Separation

IRM enforces strict boundary separation between internal application access and optional external backup storage authentication:

```
┌─────────────────────────────────────────────────────────────────────────┐
│                           IRM APPLICATION                               │
├───────────────────────────────────┬─────────────────────────────────────┤
│      DOMAIN A: LOCAL AUTH         │      DOMAIN B: GOOGLE OAUTH         │
├───────────────────────────────────┼─────────────────────────────────────┤
│ • Authentication: Local App PIN   │ • Authentication: OAuth 2.0 (PKCE)  │
│ • Target: Application DB Access   │ • Target: Google Drive AppData Scope │
│ • Network: 100% Offline           │ • Network: Direct Google REST API   │
│ • Storage: Local Encrypted Store  │ • Storage: Encrypted Keyring Store  │
│ • Developer Backend: NONE         │ • Developer Backend: NONE           │
└───────────────────────────────────┴─────────────────────────────────────┘
```

### Domain A: Local Application Security (Local PIN Domain)
- **Role**: Standard application login controlling access to hotels, contracts, reservations, suppliers, ledgers, and financial reports.
- **Implementation**: Hashed PIN comparison evaluated purely in local JavaScript/TypeScript against local SQLite storage.
- **Network Footprint**: Zero external requests or validation calls. Operates offline without network connectivity.

### Domain B: Google Drive Backup Authorization (Google OAuth Domain)
- **Role**: Optional user consent granted strictly for uploading database backups to the user's personal Google Drive.
- **Implementation**: Direct OAuth 2.0 authorization code flow with PKCE (Proof Key for Code Exchange) connecting directly to Google's OAuth endpoints (`accounts.google.com`).
- **Scope Restriction**: Restricted strictly to `https://www.googleapis.com/auth/drive.file` / `appDataFolder`. IRM cannot view, access, or alter any existing personal files or folders in the user's Google Drive.

---

## 2. Token Protection & Security Hardening

1. **No Intermediate Developer Server**: OAuth tokens are exchanged directly between the client app and `oauth2.googleapis.com`. No developer server, proxy, or relay service receives or touches client tokens.
2. **Storage Isolation**: Google Drive access tokens and connection metadata are saved locally within encrypted client storage. Tokens are **NEVER** stored in unencrypted `localStorage` or transmitted in plain text.
3. **Transport Layer Security**: All API communications with Google Drive use TLS 1.3/HTTPS with standard certificate validation.
4. **Disconnection & Revocation Integrity**: Clicking "Disconnect Google Account" inside `Settings → Backup` immediately purges local token state, clears connection configuration, and revokes active sessions while keeping 100% of local application data intact.

---

## 3. Threat Model & Risk Analysis

| Threat Scenario | Prevention Mechanism | Impact |
| :--- | :--- | :--- |
| Network Outage / Cloud Unavailable | Local SQLite engine handles all business logic. App functions 100% normally. | LOW (Backup paused until connectivity restored) |
| Stolen OAuth Access Token | Scope is limited solely to `drive.file`/`appDataFolder`. No access to user emails, contacts, or main Drive. | LOW |
| Rogue Cloud Database Hijack | Impossible: IRM contains NO cloud database, Firestore, Supabase, or remote database client libraries. | ZERO RISK |
| Backup File Corruption on Upload | SHA-256 checksum is computed locally and verified against manifest post-upload before updating latest tag. | ZERO (Corrupted upload discarded) |
