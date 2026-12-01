# IRM — GOOGLE DRIVE BACKUP & RETENTION POLICY SPECIFICATION

## 1. Architectural Scope & Classification

Google Drive integration in IRM is classified as an **Approved Optional Feature**.
Its sole purpose is the transmission and storage of user-initiated SQLite database backup snapshots (`backup.db`) and their associated integrity manifests (`manifest.json`).

### Key Governance Principles:
1. **Zero External Dependency**: The core application logic, database operations, inventory allocations, contracts, and financial ledgers operate 100% locally on `@capacitor-community/sqlite` (WAL Mode).
2. **Offline-First Resilience**: If network connectivity is unavailable, Google OAuth token expires, or Google APIs fail, all IRM business functions remain 100% operational locally without degradation.
3. **User-Owned Storage**: All backup uploads target the user's personal Google Drive account (`appDataFolder` / restricted scope). No developer servers or multi-tenant database clusters host or access customer records.

---

## 2. 10-Day Rolling Backup Retention Policy Engine

IRM enforces an automated 10-day retention window on Google Drive backup history to prevent storage clutter while preserving complete data disaster recovery capabilities.

### Rules of Retention:
1. **10-Day Retention Window**: All backup files created within the last 10 days (`createdAt >= NOW - 10 Days`) are marked as `RETAINED` and preserved.
2. **Permanent Preservation of Latest Backup (`PERMANENT_LATEST`)**: The single most recent valid backup file is assigned `isLatest = true` and `retentionStatus = 'PERMANENT_LATEST'`. It is **NEVER** deleted under any circumstances, even if its creation date exceeds 10 days.
3. **Expired Backup Identification**: Backups created more than 10 days ago that are **NOT** the latest backup are classified as `EXPIRED`.

---

## 3. Safe Cleanup Lifecycle Order (8-Step Execution Sequence)

To prevent data loss during backup cleanup, IRM executes an atomic, deterministic lifecycle sequence:

```
[Step 1] Local Vacuum Snapshot (create clean SQLite backup file)
   │
[Step 2] Local Checksum Generation (SHA-256 calculation & manifest tagging)
   │
[Step 3] Remote Upload Execution (binary upload of backup.db + manifest.json)
   │
[Step 4] Remote Upload Verification (verify file byte size & SHA-256 integrity on Drive)
   │
[Step 5] Mark as Latest (assign isLatest=true & update local/remote manifest references)
   │
[Step 6] Expired Backup Identification (evaluate 10-day window on historical files)
   │
[Step 7] Expired File Deletion (delete only confirmed EXPIRED backups from Drive)
   │
[Step 8] Verification Guard (assert that at least 1 valid backup remains intact on Drive)
```

If any step (Upload, Checksum Verification, or Status Update) fails or encounters a network disruption, **NO EXPIRED FILES ARE DELETED**. The system aborts the deletion sequence and preserves all historical backups.

---

## 4. Backup Manifest Specification (`manifest.json`)

Every backup file uploaded to Google Drive is accompanied by a metadata manifest containing deterministic integrity fields:

| Field Name | Type | Description |
| :--- | :--- | :--- |
| `backupId` | `string` | Unique identifier (e.g. `BKP-20261107-193000-A1B2`) |
| `createdAt` | `string` | ISO 8601 creation timestamp |
| `appVersion` | `string` | Version of IRM application |
| `sizeBytes` | `number` | Byte size of `backup.db` |
| `sha256Checksum` | `string` | SHA-256 hash of the SQLite file |
| `uploadStatus` | `'PENDING' \| 'SUCCESS' \| 'FAILED'` | Upload state |
| `verificationStatus` | `'UNVERIFIED' \| 'VERIFIED' \| 'CORRUPTED'` | Verification state |
| `retentionStatus` | `'RETAINED' \| 'EXPIRED' \| 'PERMANENT_LATEST'` | Retention classification |
| `isLatest` | `boolean` | Flags whether this is the current active snapshot |
| `googleDriveFileId` | `string` | Associated Google Drive file ID |
| `googleDriveEmail` | `string` | Associated Google user account email |

---

## 5. Mandatory Arabic Policy Disclosure Notice

The following mandatory disclosure text is presented prominently in `Settings → Backup → Google Drive Account`:

> **"يتم الاحتفاظ بالنسخ الاحتياطية التاريخية لمدة 10 أيام. بعد انتهاء هذه المدة، يتم حذف النسخ القديمة عند نجاح إنشاء ورفع نسخة احتياطية جديدة والتحقق منها. نحتفظ دائماً بأحدث نسخة احتياطية ناجحة حتى تتوفر نسخة أحدث."**

---

## 6. Safe Restore Engine Protocol

Restoring a backup from Google Drive or local storage follows a non-destructive protocol:
1. **Safety Snapshot Generation**: Before overwriting active database state, IRM automatically generates a pre-restore safety snapshot tagged with `BKP-SAFETY-TIMESTAMP`.
2. **Checksum Verification**: The target backup file's SHA-256 checksum is computed and validated against its manifest.
3. **Atomic State Swap**: The validated backup is loaded into local state, and an audit trail log entry (`SYSTEM_RESTORE`) is generated.
