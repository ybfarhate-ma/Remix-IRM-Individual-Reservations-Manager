# BACKUP_POLICY.md — IRM Mandoub Pro Backup & Retention Specification

## 1. Executive Policy Statement
UH Mandoub Pro — MAROC operates on a strictly local-first, device-owned architecture using an embedded SQLite database. Google Drive backup integration is an **APPROVED OPTIONAL FEATURE** provided exclusively for user-controlled cloud database disaster recovery.

## 2. Core Backup Architecture
- **Local Engine**: Direct SQLite operations using `@capacitor-community/sqlite` with `PRAGMA journal_mode=WAL;`.
- **Atomic Snapshot**: Before any upload or export, the system executes `VACUUM INTO 'backup.db'` to generate a clean, unfragmented binary snapshot.
- **Checksum Verification**: Every backup includes a SHA-256 cryptographic checksum computed directly over the raw SQLite database binary payload.
- **Manifest Document**: A structured `manifest.json` accompanies each backup file containing metadata (`backupId`, `createdAt`, `sha256Checksum`, `sizeBytes`, `tablesCount`, `recordsCount`, `walModeVerified`, `destination`, `retentionStatus`).

## 3. Google Drive Scope & Storage Isolation
- **Scope Restriction**: Backups use exclusively the private `https://www.googleapis.com/auth/drive.appdata` scope (`appDataFolder`).
- **Privacy Assurance**: The application cannot access, view, modify, or delete any personal user files in Google Drive. All backup operations are isolated to the hidden application folder.

## 4. 10-Day Retention Policy & Lifecycle Rules
- **Rolling Window**: Historical backups are preserved for **10 days**.
- **Safe Cleanup Order**: Expired backups (older than 10 days) are deleted ONLY after a new backup is created, uploaded, and verified successfully.
- **Permanent Latest Rule**: The single latest successful backup is **PERMANENTLY PRESERVED** and never auto-deleted, even if it exceeds the 10-day window, ensuring the user is never left without a restore point.
- **Offline Safety**: Cloud backup failures or network interruptions NEVER delete local backups or corrupt existing database state.

## 5. Restoration & Pre-Restore Safety Protocol
- **Checksum Integrity Validation**: Before applying any backup payload, the engine validates the SHA-256 checksum against the manifest. Mismatched or corrupted payloads are rejected immediately.
- **Pre-Restore Safety Snapshot**: Prior to overwriting the database state, the engine automatically creates a local safety snapshot (`BKP-SAFETY-TIMESTAMP`) allowing immediate rollback if restoration is aborted.
