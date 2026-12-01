# COMMAND 34 — P2-C: Document & Attachment Management System — Completion Report

**Project:** IRM Pro — Individual Reservations & Hotel Brokerage Manager  
**Phase:** COMMAND 34 (P2-C — إدارة الوثائق والمرفقات)  
**Architecture Policy:** Strictly Offline-First (Local Storage + User-Owned `.irmbak` Backup)  
**Date:** 27/11/2026

---

## 1. Status Classification Matrix (Evidence-Based)

| Component / Capability | Status | Evidence Basis |
|---|---|---|
| Unified Attachment Metadata Model (`Attachment`, multi-entity `links[]`) | **VERIFIED** | Implemented in `src/types/irm.ts`, validated in `documentAttachmentEngine.test.ts` (C34-01 to C34-22) & live Chromium DOM |
| Local Binary Storage — Web (`IndexedDB v3: irm_sqlite_local_db / attachment_blobs`) | **VERIFIED** | Live Chromium E2E confirmed `version: 3`, store `attachment_blobs`, `blobCount: 1` post-upload + download/preview SHA-256 readback |
| Local Binary Storage — Headless Node test harness (`memoryAttachmentBlobs`) | **VERIFIED** | 17/17 tests in `src/services/documentAttachmentEngine.test.ts` |
| Local Binary Storage — Native Android/iOS SQLite (`irm_attachment_blobs` via `@capacitor-community/sqlite` + `PRAGMA journal_mode=WAL`) | **STATICALLY CONFIRMED** (Runtime: **NOT TESTED**) | Implemented in `src/database/sqliteEngine.ts`, compiled by `tsc --noEmit` & `vite build`; Native Capacitor Android/iOS runtime cannot execute inside the Linux Web/Node container |
| Strict File Validation (Allowlist, Magic Bytes, MIME Cross-Check, Executable/SVG/HTML Rejection, Path Traversal, Size Limits) | **VERIFIED** | Pure engine `src/services/documentAttachmentEngine.ts` + tests C34-01..C34-06, C34-16 + live Chromium disguised PE/MZ `.pdf` rejection |
| SHA-256 Hashing, Integrity Check on Download/Preview & Deduplication (Single Physical Blob) | **VERIFIED** | Tests C34-07, C34-08, C34-11, C34-12 + live Chromium preview modal verified SHA-256 badge |
| Atomic Import & Failure Rollback (Zero Orphaned Blobs / Metadata) | **VERIFIED** | Test C34-17 (`FAIL_AFTER_BLOB_WRITE` & `FAIL_ON_COMMIT` simulated failure hooks) |
| RBAC (`ATTACHMENTS_*` + Related Entity RBAC), Audit Trail & Controlled Admin Physical Delete | **VERIFIED** | Tests C34-13, C34-14, C34-15 + `src/repositories/irmRepository.ts` & `src/repositories/seedData.ts` |
| Reservation Amendment Link Preservation | **VERIFIED** | Test C34-18 (`amendCustomerReservation` preserves links + verified SHA-256 download) |
| `.irmbak` Backup & Restore Integration (V2 Envelope + Embedded Blobs + Post-Restore SHA-256 + Payload Integrity + Legacy V1 Compatibility) | **VERIFIED** | Tests C34-19..C34-22 + Regression Test 35 in `src/services/irmEngine.test.ts` |
| UI Integration across All 10 Business Entities + Central Document Center (`EntityAttachmentsPanel`) | **VERIFIED** (Document Center & Reservations runtime; remaining 8 entities **STATICALLY CONFIRMED** via TypeScript + Vite build) | Mounted across all 10 entities + Document Center; Desktop (`1440x900`) & Mobile (`390x844`) live Chromium checks (`0px` overflow, `0` app console errors) |
| External Cloud Storage (Firebase Storage / Supabase / S3 / External Server) | **NOT CONFIGURED** (Intentionally Forbidden by RULE 1.1) | Strictly Offline-First; zero external storage endpoints |

---

## 2. Files Created & Modified

### Created Files
1. `src/services/documentAttachmentEngine.ts` — Pure deterministic file validation, magic-byte inspection, path-traversal sanitizer, RBAC + related-entity RBAC evaluator, multi-entity link normalization, and Arabic category/entity labels.
2. `src/components/EntityAttachmentsPanel.tsx` — Reusable, responsive Arabic RTL attachment management component supporting scoped entity mode and Global Document Center mode (Import, Link Existing, Safe In-App Preview for PDF/Images/TXT/Office, Edit Metadata, Safe Unlink, Controlled Admin Physical Delete — all via in-app `UnifiedModal`, zero browser popups).
3. `src/services/documentAttachmentEngine.test.ts` — Comprehensive automated test suite covering all 22 required COMMAND 34 scenarios (`17` test blocks).
4. `COMMAND_34_P2C_DOCUMENT_ATTACHMENT_MANAGEMENT_REPORT.md` — This completion & verification report.

### Modified Files
1. `src/types/irm.ts` — Unified `Attachment` model, `AttachmentEntityType`, `AttachmentCategory`, `AttachmentEntityLink`, `AttachmentStatus`, `'DOCUMENT'` AuditLog action type, and COMMAND 34 input/output interfaces.
2. `src/database/sqliteEngine.ts` — Upgraded IndexedDB to v3 (`attachment_blobs`), added Native SQLite table `irm_attachment_blobs`, headless Node `memoryAttachmentBlobs`, and binary blob CRUD helpers (`saveAttachmentBlob`, `loadAttachmentBlob`, `hasAttachmentBlob`, `deleteAttachmentBlob`, `listAttachmentBlobRefs`).
3. `src/services/backupFormatEngine.ts` — Added V2 `.irmbak` payload envelope (`__irmbakPayloadEnvelopeV2`) embedding verified binary blobs + `attachmentBlobHashes`, full backward compatibility with legacy V1 archives, and optional `payloadSha256` integrity check guaranteeing detection of any byte corruption in unencrypted payloads.
4. `src/services/restoreService.ts` — Added STEP 10.5 persisting restored binary attachment blobs to `sqliteEngine` with post-write readback & SHA-256 verification and automatic rollback on failure before committing active state.
5. `src/repositories/seedData.ts` — Added `ATTACHMENTS_VIEW`, `ATTACHMENTS_IMPORT`, `ATTACHMENTS_DOWNLOAD`, `ATTACHMENTS_EDIT_METADATA`, `ATTACHMENTS_UNLINK`, and `ATTACHMENTS_DELETE` permissions to role definitions.
6. `src/repositories/irmRepository.ts` — Added `collectActiveAttachmentBlobsForBackup` (wired into `createLocalBackup`) and atomic repository methods: `importAttachment`, `downloadAttachment`, `updateAttachmentMetadata`, `linkAttachmentToEntity`, `unlinkAttachmentFromEntity`, `physicallyDeleteAttachment`, `getAttachmentsForEntity`, `getAllAccessibleAttachments`, `canCurrentUserPerformAttachmentAction`.
7. `src/components/HotelsSuppliersCustomersView.tsx` — Integrated `<EntityAttachmentsPanel compact />` (`ATTACHMENTS` tab) in **Hotel**, **Supplier**, and **Customer** contextual drawers.
8. `src/components/ContractsAndInventoryView.tsx` — Integrated `<EntityAttachmentsPanel compact entityType="CONTRACT" />` in Contract details (`4. الوثائق والمرفقات` tab & `'ALL'` tab).
9. `src/components/ReservationsAndSupplierRequestsView.tsx` — Integrated `<EntityAttachmentsPanel compact entityType="RESERVATION" />` in Reservation details and contextual drawer.
10. `src/components/InvoicesAndAgingPanel.tsx` — Integrated `<EntityAttachmentsPanel compact entityType={CUSTOMER_INVOICE | SUPPLIER_INVOICE} />` in Invoice details modal.
11. `src/components/FinanceStatementsAndCashView.tsx` — Added per-payment `المرفقات` trigger + `UnifiedModal` hosting `<EntityAttachmentsPanel compact entityType="PAYMENT" />`.
12. `src/components/CashBankAndExpensesPanel.tsx` — Added per-expense `مرفقات` trigger + `UnifiedModal` hosting `<EntityAttachmentsPanel compact entityType="EXPENSE" />`.
13. `src/components/SalesQuotationsPanel.tsx` & `src/App.tsx` — Passed `snapshot` prop and integrated `<EntityAttachmentsPanel compact entityType="SALES_QUOTATION" />` inside Quotation details modal.
14. `src/components/OperationsReportsAndSettingsView.tsx` — Upgraded `DOCUMENTS` module (`data-testid="documents-module"`) into the unified **Document Center** hosting `<EntityAttachmentsPanel />` alongside Quick Print Templates.

---

## 3. Unified Document Metadata Model & Local Binary Storage

- **Metadata (`Attachment` in `src/types/irm.ts`)**: Stores unique `id`, `originalFileName` (preserved immutably), `displayFileName` (editable), `mimeType`, `extension`, `sizeBytes`, `sha256Hash`, `storageRef` (`BLOB-SHA256-<hash>`), `hasBinaryContent`, `category`, `entityType`/`entityId` (primary link) + `links: AttachmentEntityLink[]` (multi-entity linking), `description`, `tags[]`, `status` (`ACTIVE` | `ARCHIVED` | `DELETED`), `uploadedAt`, `uploadedByUserId`/`uploadedByName`, and `retentionLocked`.
- **Dedicated Local Binary Storage (`src/database/sqliteEngine.ts`)**:
  - **Web (VERIFIED)**: IndexedDB `irm_sqlite_local_db` v3 store `attachment_blobs` keyed by `storageRef`, storing raw `Uint8Array` bytes alongside `sha256Hash`, `mimeType`, `sizeBytes`, and `createdAt` — completely separated from the JSON metadata snapshot (`snapshots` store).
  - **Native Android/iOS (STATICALLY CONFIRMED, Runtime NOT TESTED)**: SQLite table `irm_attachment_blobs` managed inside `@capacitor-community/sqlite` with `PRAGMA journal_mode=WAL;`.
  - **Single Physical File Deduplication**: Identical content hashes (`SHA-256`) resolve to the exact same `storageRef`, preventing duplicate physical storage when linking a file to multiple business entities.

---

## 4. Supported File Formats & Security Validation

Enforced deterministically in `src/services/documentAttachmentEngine.ts` before any storage write:
- **Strict Allowlist Only**: `pdf`, `jpg`/`jpeg`, `png`, `webp`, `docx`, `xlsx`, `txt`.
- **Magic-Byte Signature Inspection**: Verifies real file header bytes (`%PDF-`, JPEG `FF D8 FF`, PNG `89 50 4E 47`, WebP `RIFF....WEBP`, OOXML ZIP `PK\x03\x04` for DOCX/XLSX, valid UTF-8 non-binary/non-HTML/non-script content for TXT).
- **Executable & Dangerous Content Blocking**: Explicitly detects and rejects Windows PE/MZ (`4D 5A`), ELF (`7F 45 4C 46`), Mach-O, Shebang (`#!`), HTML/Script (`<script`, `<!DOCTYPE html`), SVG (`<svg`), `.exe`, `.bat`, `.sh`, `.js`, `.apk`, `.html`, `.svg`, and double executable extensions (e.g. `invoice.pdf.exe`).
- **MIME / Extension / Signature Cross-Check**: Rejects disguised files whose magic bytes disagree with their declared extension or MIME type.
- **Path Traversal & Filename Sanitization**: Rejects `..`, `/`, `\`, drive prefixes (`C:\`), null bytes (`\0`), and control characters.
- **File Size Limits**: Rejects empty (`0`-byte) files; enforces configurable limit (default `10 MB`, minimum `1024 B`, hard ceiling `25 MB`).

---

## 5. Multi-Entity Linking, Safe Unlink, Permissions & Audit Trail

- **Multi-Entity Linking**: One physical document can be linked to multiple business records (`RESERVATION`, `CUSTOMER_INVOICE`, `SUPPLIER_INVOICE`, `PAYMENT`, `EXPENSE`, `CONTRACT`, `CUSTOMER`, `SUPPLIER`, `HOTEL`, `SALES_QUOTATION`, `SUPPLIER_REQUEST`) without duplicating the binary file.
- **Safe Unlink vs Controlled Physical Delete**:
  - Unlinking from one entity removes only that specific `AttachmentEntityLink`; other linked entities retain full access and the physical binary remains intact.
  - Physical deletion requires `ATTACHMENTS_DELETE` (Admin role only), a mandatory written `reason`, zero remaining active entity links, and `retentionLocked !== true`. Even then, the physical binary blob is removed ONLY if no other non-deleted attachment references the same `storageRef`, while preserving an audit metadata tombstone (`status: 'DELETED'`).
- **RBAC + Related-Entity RBAC**: Every operation (`VIEW`, `IMPORT`, `DOWNLOAD`, `EDIT_METADATA`, `UNLINK`, `DELETE`) checks BOTH the user's `ATTACHMENTS_*` permission AND access permission for the related business entity (e.g., finance permissions for invoices/payments/expenses).
- **Audit Trail**: Every import, download, metadata edit, link, unlink, physical delete, and denied permission attempt is logged in `auditLogs` (`actionType: 'DOCUMENT'`).

---

## 6. `.irmbak` Backup & Restore Integration

- **Backup (`BackupFormatEngine.createIrmbakArchive` + `irmRepository.collectActiveAttachmentBlobsForBackup`)**:
  - Collects raw binary bytes for every active attachment (`hasBinaryContent && storageRef && status !== 'DELETED'`), verifies local SHA-256 before packaging, embeds blobs in V2 envelope (`__irmbakPayloadEnvelopeV2`), writes `attachmentBlobHashes` + `payloadSha256` into `metadataHeader`, compresses via `deflateSync`, and encrypts with AES-256-GCM + PBKDF2-SHA256 (`210,000` iterations) when a passphrase is provided.
- **Restore (`BackupFormatEngine.parseIrmbakArchive` + `RestoreService.executeRestore`)**:
  - Validates header, decryption auth tag, inflation, per-attachment metadata hashes, per-blob SHA-256 hashes, canonical hash, and `payloadSha256`.
  - Explicitly rejects archives with missing or corrupted binary blobs **without modifying active state**.
  - Persists restored blobs in STEP 10.5 with post-write readback SHA-256 verification and automatic blob rollback on any error before committing state.
  - **Legacy V1 Backward Compatibility**: Archives without `__irmbakPayloadEnvelopeV2`, `attachmentBlobHashes`, or `payloadSha256` continue to parse and restore cleanly.

---

## 7. Automated Test Results & Regression Verification

Executed command:
```bash
npx --yes tsx --test src/services/documentAttachmentEngine.test.ts src/services/irmEngine.test.ts
```

- **Total Executed:** `100` tests (`17` COMMAND 34 test suites covering all `22` required scenarios + `83` existing regression tests across COMMANDS 1–33).
- **Passed:** `100 / 100`
- **Failed:** `0`
- **Regression Catch & Fix During Verification**: Existing Test 35 (`REMEDIATION PHASE 2`) caught that flipping a single trailing byte in an unencrypted `.irmbak` raw-deflate payload could land in a non-canonical field without failing `inflateSync` or `canonicalDataHash`. Fixed cleanly in `src/services/backupFormatEngine.ts` by adding optional `payloadSha256` verification (100% backward-compatible with V1 backups), after which all `100/100` tests passed.
- **TypeScript (`tsc --noEmit`):** `0` errors.
- **Production Build (`vite build`):** Succeeded cleanly.

### Coverage Mapping of All 22 Required COMMAND 34 Scenarios
1. **C34-01**: Supported PDF import + magic-byte check + SHA-256 + binary blob storage — **PASS**
2. **C34-02**: Supported images (JPEG, PNG, WebP) import + signature validation — **PASS**
3. **C34-03**: Supported Office docs (DOCX, XLSX) & UTF-8 TXT import — **PASS**
4. **C34-04**: Strict rejection of unsupported & executable/script file types — **PASS**
5. **C34-05**: Rejection of MIME/signature mismatches & disguised executables/scripts — **PASS**
6. **C34-06**: Configurable file-size limits, hard 25 MB ceiling, and empty file rejection — **PASS**
7. **C34-07**: SHA-256 calculation on import, verification on download, and rejection of tampered local blob — **PASS**
8. **C34-08**: Duplicate detection by SHA-256 & single physical blob reuse — **PASS**
9. **C34-09**: Linking attachments to Reservations — **PASS**
10. **C34-10**: Linking attachments to Customer & Supplier Invoices — **PASS**
11. **C34-11**: Linking one document safely to multiple entities (single physical blob) — **PASS**
12. **C34-12**: Safe unlink from one entity without deleting shared physical file — **PASS**
13. **C34-13**: RBAC enforcement on import (unauthorized user rejected + audit log) — **PASS**
14. **C34-14**: RBAC + related-entity RBAC enforcement on download — **PASS**
15. **C34-15**: Admin-only physical deletion + retention/active-link guards — **PASS**
16. **C34-16**: Path traversal, drive letters, null bytes & double extension rejection — **PASS**
17. **C34-17**: Atomic rollback on failed imports (zero orphaned blobs or metadata) — **PASS**
18. **C34-18**: Attachment link & binary integrity preserved after reservation amendment — **PASS**
19. **C34-19**: Backup of document metadata & binary blobs in encrypted `.irmbak` — **PASS**
20. **C34-20**: Restore of binary blobs with post-restore SHA-256 verification — **PASS**
21. **C34-21**: Explicit rejection of missing or corrupted backup attachments without altering active state — **PASS**
22. **C34-22**: 100% backward compatibility with legacy V1 `.irmbak` backups — **PASS**

---

## 8. Real Browser Verification (Headless Chromium via `playwright-cli`)

- **Desktop (`1440×900`)**:
  - Unlocked session locally and navigated to **Document Center** (`المستندات والوثائق` / `data-testid="documents-module"`).
  - Verified disguised executable (`disguised_evil.pdf` with `MZ` header) blocked in-app with Arabic message: `«تم اكتشاف توقيع ملف تنفيذي Windows (PE/MZ) — غير مسموح باستيراد الملفات التنفيذية.»` (zero browser popups).
  - Imported real UTF-8 `.txt` (`notes_valid.txt`) and valid `.pdf` (`voucher_valid.pdf`) files; verified both appeared with verified SHA-256 badges and `DD/MM/YYYY` (`27/11/2026`) dates.
  - Verified live IndexedDB state (`irm_sqlite_local_db`, `version: 3`, stores `["attachment_blobs","backup_blobs","safety_snapshots","snapshots"]`, `blobCount: 1` in clean session).
  - Opened Safe In-App Preview modal (`attachment-text-preview`), confirmed Arabic/English UTF-8 text rendering + verified SHA-256 badge.
  - Edited metadata (display title & tags), confirmed display title updated while original filename (`notes_valid.txt`) remained immutable.
  - Navigated to **Reservations** (`حجوزات العملاء`) and confirmed `<EntityAttachmentsPanel />` rendered inside Reservation `IRM-2026-101` displaying both linked documents.
  - Measured horizontal overflow: **`0px`**.
- **Mobile (`390×844`)**:
  - Navigated via mobile drawer to Document Center; verified stacked cards, readable Arabic metadata, clean button wrapping, and measured horizontal overflow: **`0px`**.
- **Runtime Errors**: **`0` console errors** (excluding expected Vite HMR-disabled WebSocket message), **`0` uncaught page errors**.

---

## 9. Offline-First & Zero-External-Server Compliance Statement

- **Does the COMMAND 34 Document & Attachment Management code connect to any external server?** **NO.**
- All document validation, SHA-256 hashing, binary storage (`IndexedDB v3: attachment_blobs` on Web / `@capacitor-community/sqlite` `irm_attachment_blobs` on Native), safe in-app previews, metadata updates, linking, and `.irmbak` packaging/restoration run **100% locally offline** with zero Firebase, Supabase, Cloud SQL, S3, developer server, or AI API calls.
- The pre-existing optional user-owned Google Drive backup integration remains unchanged and strictly user-initiated; customer attachments never leave the user's device unless the user explicitly exports or backs up an encrypted `.irmbak` archive to their own storage.
