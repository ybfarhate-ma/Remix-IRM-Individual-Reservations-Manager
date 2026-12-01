# REMEDIATION_REPORT.md — IRM Mandoub Pro Comprehensive Remediation Log

## 1. Overview
This document records all engineering remediations performed across the Vite configuration, PWA Service Worker registration, Google Drive OAuth integration, backup retention engine, and database restoration safety systems.

## 2. Vite Dev Server & HMR Remediation
- **Root Cause**: Vite 8.3.0 auto-enabled `server.forwardConsole` in cloud/container environments. When `server.hmr: false` was set, WebSocket transport threw `TypeError: Cannot read properties of undefined (reading 'send')` at `@vite/client:260:7`.
- **Fix**: Set `server: { forwardConsole: false, ws: false, hmr: false }` in `vite.config.ts`.
- **Error Handler Cleanup**: Removed the inline window error suppression script from `index.html`. Real runtime errors now surface cleanly in the browser console.

## 3. PWA Service Worker Registration Remediation
- **Root Cause**: `injectRegister: false` prevented the production build from generating `dist/registerSW.js`.
- **Fix**: Set `injectRegister: 'auto'` in `vite.config.ts`. `npm run build` now automatically generates `dist/registerSW.js` and injects the registration script tag into `dist/index.html`.

## 4. Google OAuth & Drive API Remediation
- **Fake Token Elimination**: Purged all simulated tokens (`fakeToken`, `OAUTH-DRIVE-TOKEN`) from `irmRepository.ts` and `OperationsReportsAndSettingsView.tsx`.
- **PKCE Auth Implementation**: Created `GoogleDriveAuthService` providing cryptographically verfiable S256 PKCE challenge generation, authorization URL construction, and token revocation.
- **AppData Scope Alignment**: Aligned all Google Drive REST API calls (`upload`, `list`, `download`, `delete`) to `https://www.googleapis.com/auth/drive.appdata` (`appDataFolder`).
- **Setup Guide**: Authored `GOOGLE_OAUTH_SETUP_GUIDE.md` detailing step-by-step Google Cloud Console setup for Web, Android, and iOS Client IDs.

## 5. Retention & Restoration Integrity Remediation
- **10-Day Retention Enforcement**: `processBackupLifecyclePure` enforces rolling 10-day retention with permanent preservation of the latest backup (`PERMANENT_LATEST`).
- **Remote Drive Cleanup**: `runSqliteVacuumBackup` executes real `deleteGoogleDriveBackup` calls for expired manifest IDs.
- **SHA-256 Checksum Validation**: `restoreSelectedBackup` verifies cryptographic SHA-256 hashes before restoration.
- **Pre-Restore Safety Snapshot**: Automatically creates a pre-restore safety snapshot (`BKP-SAFETY-TIMESTAMP`) prior to overwriting database state.
