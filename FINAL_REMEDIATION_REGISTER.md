# IRM Pro — Master Final Remediation Register

This register tracks defect remediation across Packages A through E following the independent audit of IRM Pro source code.

## Package A — Authentication, Authorization & Production Security (Status: VERIFIED)

| Defect ID | Audit Finding | Affected File & Function | Current Status | Required Correction | Acceptance Criteria | Verification Method | Actual Result |
|---|---|---|---|---|---|---|---|
| **AUTH-01** | Separate PIN vs password modes or account dropdown enumeration | `PinLockScreen.tsx` | VERIFIED | Unified authentication interface with manual username entry and single password/PIN input | No pre-auth user list; manual username entry; unified input with show/hide toggle | Automated unit tests & browser inspection | Passed (0 pre-auth disclosure) |
| **AUTH-02** | Excessive lockout durations | `securityService.ts` (`calculateLockoutSeconds`) | VERIFIED | Progressive lockout (15s, 30s, 60s, max 120s) | 5th attempt = 15s, 10th = 30s, 15th = 60s, max 120s | Unit test C42-04 | Passed (Exact durations verified) |
| **AUTH-03** | Credential protection & work factor | `securityService.ts` | VERIFIED | RFC 2898 PBKDF2-HMAC-SHA256 at 600,000 iterations | 600k iterations, unique salts, backward compatibility | Unit test C42-01, C42-02 | Passed (Identical sync/async hashes) |
| **AUTH-04** | Unauthorized credential reset / bypass | `irmRepository.ts` / `securityService.ts` | VERIFIED | Authorized recovery only (Recovery key / Google Auth reauth) | No unauthenticated admin password reset or backdoor | Unit test C42-05, C42-06 | Passed (Rejects unauthenticated resets) |
| **AUTH-05** | Credential example disclosure | `PinLockScreen.tsx` | VERIFIED | Remove default/example credentials from placeholders | Placeholders show generic prompts without examples | Code review & UI test | Passed (No credentials shown) |

---

## Package B — Production Storage & Backup Reliability (Status: OPEN)

| Defect ID | Audit Finding | Affected File & Function | Current Status | Required Correction | Acceptance Criteria | Verification Method | Actual Result |
|---|---|---|---|---|---|---|---|
| **DATA-01** | Idempotency payload matching | `irmRepository.ts` | OPEN | Strict idempotency key and payload hash matching | Prevent duplicate commits on retry | Automated transaction tests | Pending Package B |
| **DATA-02** | Attachment consistency in SQLite / IndexedDB | `attachmentRepository.ts` | OPEN | Binary blob durability & SHA-256 verification | Attachments correctly stored and verified | Storage integrity tests | Pending Package B |
| **DATA-03** | Durable backup queue persistence | `backupService.ts` | OPEN | Queue pending uploads across reloads | Survives page restart | Backup retry tests | Pending Package B |
| **DATA-04** | Encrypted backup payloads | `backupService.ts` | OPEN | AES-256-GCM encryption before Google Drive upload | Unencrypted uploads rejected | Encryption unit tests | Pending Package B |

---

## Package C — Genuine Simulation & Diagnostics (Status: OPEN)

| Defect ID | Audit Finding | Affected File & Function | Current Status | Required Correction | Acceptance Criteria | Verification Method | Actual Result |
|---|---|---|---|---|---|---|---|
| **SIM-01** | Simulated PASS responses in Simulation Center | `simulationCenterEngine.ts` | OPEN | Execute actual synthetic domain fixtures | Real engine execution without mock passes | Simulation verification suite | Pending Package C |
| **SIM-02** | Maintenance controls on operational pages | `App.tsx` | OPEN | Restrict maintenance tools to admin diagnostic views | No database reset buttons in standard operational UI | UI inspection | Pending Package C |

---

## Package D — Original UI/UX Objective & Personalized Workspaces (Status: OPEN)

| Defect ID | Audit Finding | Affected File & Function | Current Status | Required Correction | Acceptance Criteria | Verification Method | Actual Result |
|---|---|---|---|---|---|---|---|
| **UX-01** | Unconnected personalized workspace service | `personalizedWorkspaceService.ts` | OPEN | Connect preference service to data tables | Column visibility, ordering, saved views active | Workspace interaction tests | Pending Package D |
| **UX-02** | Saved views persistence | `workspaceViewSelector.tsx` | OPEN | Persist user-specific saved views | CRUD on saved views per user | View management tests | Pending Package D |

---

## Package E — Offline-First Completion (Status: OPEN)

| Defect ID | Audit Finding | Affected File & Function | Current Status | Verification Method | Actual Result |
|---|---|---|---|---|---|
| **PWA-01** | Local font bundling & PWA offline cache | `index.html`, `sw.js` | OPEN | Offline page reload verification | Pending Package E |
| **PWA-02** | Manifest & icon completeness | `manifest.webmanifest` | OPEN | PWA audit check | Pending Package E |
