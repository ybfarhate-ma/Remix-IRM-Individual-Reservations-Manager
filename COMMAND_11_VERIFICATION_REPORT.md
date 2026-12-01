# COMMAND 11 — ENGINEERING REVIEW OF VITE PATCH, SERVICE WORKER, AND GOOGLE OAUTH IMPLEMENTATION READINESS

**Project:** IRM — Individual Reservations Manager (مدير الحجوزات الفردية)  
**Directive:** COMMAND 11 — Review of the Latest Vite Patch and Google OAuth Implementation Readiness  
**Date:** November 7, 2026  
**Inspection Mode:** Strict Read-Only Codebase & Runtime Audit (Zero Application Code Modifications)

---

## 1. EXECUTIVE SUMMARY & STATUS OVERVIEW

| Audit Area | Verification Status | Summary of Evidence |
| :--- | :--- | :--- |
| **Part 1: `index.html` Exception Handler Patch** | **FAILED (UNSAFE WORKAROUND)** | Inline `<script>` in `index.html` (L6–20) ships to production (`dist/index.html`), suppresses any error/rejection matching `"reading 'send'"` or `"WebSocket"`, and does not stop Vite's internal `console.error` logger. |
| **Part 1B: Root Cause of `@vite/client` `send` Error** | **VERIFIED** | Traced to Vite 8.3.0 auto-enabling `server.forwardConsole` (`node.js` L24714) while `wsTransport.connect()` (`client.mjs` L963–972) swallows WebSocket failure and marks `isConnected = true` with `ws === undefined`. |
| **Part 2: Dev Runtime & Navigation Behavior** | **VERIFIED (RUNTIME TESTED)** | Tested via headless Chromium (`playwright-cli`): startup, PIN login (`1234`), dashboard, and Settings navigation work with `0` console errors locally. |
| **Part 2B: Production Service Worker Registration** | **FAILED** | Setting `injectRegister: false` in `vite.config.ts` (L13) without manual `navigator.serviceWorker.register('/sw.js')` in `src/main.tsx` results in `dist/sw.js` being generated but **never registered** in production (`swController: false`). |
| **Part 3: Google OAuth Implementation & Fallbacks** | **MOCKED ONLY / FAILED** | `OperationsReportsAndSettingsView.tsx` (L938) fabricates ``const fakeToken = `OAUTH-DRIVE-TOKEN-${Date.now()}` `` and marks the account `CONNECTED` without any Google OAuth flow. |
| **Part 3B: Google Drive Upload, Cleanup & Restore** | **PARTIALLY VERIFIED / MOCKED** | UI button at `OperationsReportsAndSettingsView.tsx` (L911) hardcodes `runSqliteVacuumBackup(false)`. Remote Drive file deletion (`DELETE`) and remote download (`GET ?alt=media`) are not implemented; `restoreSelectedBackup` (`irmRepository.ts` L2091) restores `this.state` onto itself. |
| **Part 4: OAuth Scope vs. Endpoint Compatibility** | **FAILED (SCOPE CONFLICT)** | `sqliteEngine.ts` (L233, L265) uploads to `parents: ['appDataFolder']` (which requires `drive.appdata`), while `irmRepository.ts` (L1966) declares `drive.file` (which Google Drive API rejects with `403 Forbidden` on `appDataFolder`). |
| **Part 5: Core Offline-First Business Operations** | **VERIFIED** | Core database, inventory, contracting, reservation, and accounting operations execute 100% locally without network dependencies. |

---

## 2. PART 1 — INSPECTION OF THE LATEST `index.html` & `vite.config.ts` MODIFICATIONS

### 2.1 Exact Changed Files and Line Numbers

1. **`/index.html` (Lines 6–20):**
   ```html
   <script>
     // Suppress Vite HMR WebSocket error when HMR is disabled in dev preview
     window.addEventListener('error', function (event) {
       if (event && event.message && (event.message.includes("reading 'send'") || event.message.includes('WebSocket'))) {
         event.stopImmediatePropagation();
         event.preventDefault();
       }
     }, true);
     window.addEventListener('unhandledrejection', function (event) {
       if (event && event.reason && event.reason.message && (event.reason.message.includes("reading 'send'") || event.reason.message.includes('WebSocket'))) {
         event.stopImmediatePropagation();
         event.preventDefault();
       }
     }, true);
   </script>
   ```
2. **`/vite.config.ts` (Lines 12–14, 49–52, 63–68):**
   ```ts
   VitePWA({
     injectRegister: false,
     registerType: 'autoUpdate',
     ...
     devOptions: {
       enabled: false,
       suppressWarnings: true,
     },
   })
   ...
   server: {
     hmr: false,
     host: true,
     port: 3000,
     watch: null,
   }
   ```

### 2.2 Detailed Engineering Answers (Questions 1–7)

1. **Which exception handlers were added?**
   - Two global capturing event listeners (`useCapture = true`) on `window`: one for `'error'` (`ErrorEvent`) and one for `'unhandledrejection'` (`PromiseRejectionEvent`) in `/index.html` (L6–20).

2. **Do they intercept only a specific, known Vite HMR/WebSocket exception?**
   - **NO (`FAILED`).** They do not check stack trace origins (`@vite/client`) or development mode. They match any error or rejection whose `.message` contains the broad substring `"reading 'send'"` or `"WebSocket"`.

3. **Do they suppress unrelated JavaScript errors?**
   - **YES (`FAILED`).** Any runtime `TypeError` in application or library code attempting to access `.send` on an `undefined` or `null` reference (e.g., `XMLHttpRequest.send`, `MessagePort.send`, `BroadcastChannel`, or custom services) or any error message containing `"WebSocket"` is intercepted and silenced via `event.stopImmediatePropagation()` and `event.preventDefault()`.

4. **Do they interfere with browser error reporting or debugging?**
   - **YES (`FAILED`).** Because the handlers are registered in the capture phase (`true`) at the top of `<head>` and call `event.stopImmediatePropagation()`, any downstream `window` error listeners, telemetry hooks, or test harnesses are prevented from observing matching errors.

5. **Do they hide genuine application failures?**
   - **YES (`FAILED`).** Any genuine bug producing `Cannot read properties of undefined (reading 'send')` or mentioning `WebSocket` is hidden from `window` error handlers.

6. **Are they restricted to the development/preview environment?**
   - **NO (`FAILED`).** Inspection of `/dist/index.html` (L6–20) after running `npm run build` confirms that the `<script>` block is copied verbatim into the production build artifact.

7. **Is the actual root cause already resolved by the Vite configuration, or is the new handler merely hiding the symptom?**
   - **Forensic Root-Cause Finding (`VERIFIED`):**
     The error `TypeError: Cannot read properties of undefined (reading 'send')` had **two distinct triggers** in `@vite/client` (`node_modules/vite/dist/client/client.mjs`), and **neither** was properly fixed:
     - **Underlying Bug in Vite 8.3.0 `@vite/client` (`client.mjs` L162–262 & L945–985):**
       Even when `server.hmr: false` is set in `vite.config.ts`, Vite injects `<script type="module" src="/@vite/client"></script>` into the dev HTML (`node_modules/vite/dist/node/chunks/node.js` L18224) to support CSS injection (`updateStyle`). When `/@vite/client` loads in the browser:
       1. `wsTransport.connect()` attempts to open a WebSocket to the dev server (L947 / L957).
       2. Because `server.hmr: false` disables the server WebSocket listener, the WebSocket closes immediately (`"WebSocket closed without opened."`).
       3. In `client.mjs` L963–972, the `catch (e)` block catches `"WebSocket closed without opened."`, logs `console.error("[vite] failed to connect to websocket...")`, and **returns `undefined` normally without re-throwing**:
          ```js
          } catch (e) {
            if (e instanceof Error && e.message.includes("WebSocket closed without opened.")) {
              ...
              console.error(`[vite] failed to connect to websocket...`);
            }
          }
          return; // Resolves connect() promise normally!
          ```
       4. Because `invokeableTransport.connect()` resolves without throwing, `normalizeModuleRunnerTransport` (`client.mjs` L185) sets `isConnected = true`, even though `ws` inside `createWebSocketModuleRunnerTransport` (`client.mjs` L218, assigned only at L250 after `socket` opens) **is still `undefined`**!
       5. Consequently, any subsequent call to `transport.send(data)` bypasses the `!isConnected` guard (L195) and executes `ws.send(JSON.stringify(data))` at `client.mjs` L260, throwing:
          ```
          TypeError: Cannot read properties of undefined (reading 'send')
              at Object.send (@vite/client:260:7)
              at Object.send (@vite/client:982:16)
              at Object.send (@vite/client:119:21)
              at Object.send (@vite/client:199:30)
          ```
     - **Trigger A (`@vite-plugin-pwa/pwa-entry-point-loaded`):**
       When ` registerDevSW()` executed `import.meta.hot.send('vite-pwa-plugin:dev-ready')` (`node_modules/vite-plugin-pwa/dist/index.cjs` L298), it called `HMRContext.send` (L549) $\rightarrow$ `HMRClient.send` (L588) $\rightarrow$ `transport.send` (L199) $\rightarrow$ `ws.send` (L260).
     - **Trigger B (Vite 8.3.0 `server.forwardConsole` auto-activation — why the 4-frame error persisted after `injectRegister: false`):**
       In `node_modules/vite/dist/node/chunks/node.js` (L24713–24732), `resolveForwardConsoleOptions(undefined)` auto-enables `server.forwardConsole` (`enabled: true, unhandledErrors: true, logLevels: ["error", "warn"]`) when running inside a container environment!
       At `client.mjs` L1027, `setupForwardConsoleHandler(transport, forwardConsole)` wraps `console.error` and `console.warn` (`client.mjs` L360–367). The moment `console.error("[vite] failed to connect to websocket...")` or any `console.warn`/`console.error` executes in the browser, `sendLog()` calls `await transport.send({ type: "custom", event: "vite:forward-console", ... })` (L340), which hits `ws.send()` (L260) on `ws === undefined`!
       Worse still, `sendLog()` (`client.mjs` L351–356) and `HMRClient.send()` (`client.mjs` L588–590) **catch the rejected promise internally** and pass the error directly to `console.error`, meaning **`window.addEventListener('error')` and `window.addEventListener('unhandledrejection')` in `index.html` never even fire for those internal catches!**
     - **Proper Root-Cause Fix in `vite.config.ts`:**
       Setting `forwardConsole: false` inside `server` in `vite.config.ts` disables `setupForwardConsoleHandler` (`if (!options.enabled) return;` at `client.mjs` L323), eliminating Trigger B cleanly at its source without any `index.html` error-suppression hack.

---

## 3. PART 2 — ACTUAL RUNTIME & PRODUCTION BUILD VERIFICATION

| Test Case | Verification Method | Observed Result | Status |
| :--- | :--- | :--- | :--- |
| **Development Startup (`http://localhost:3000`)** | `playwright-cli open --browser=chromium http://localhost:3000` | Page loads `مدير الحجوزات الفردية IRM \| Individual Reservations Manager`, renders PIN lock screen (`بوابة الدخول الملكية — IRM`). | **VERIFIED (RUNTIME)** |
| **Page Reload** | `playwright-cli reload` | Reloads cleanly in headless Chromium with `0` console errors and `0` warnings. | **VERIFIED (RUNTIME)** |
| **HMR Behavior** | Static + Runtime (`server.hmr: false`) | HMR is intentionally disabled by environment constraints (`server.hmr: false` in `vite.config.ts` L64). | **VERIFIED (DISABLED BY DESIGN)** |
| **Browser Console Errors (Local Chromium)** | `playwright-cli console` | `Total messages: 3 (Errors: 0, Warnings: 0)` (only React DevTools info banner). *Note: In remote Cloud Run HTTPS preview, WebSocket fallback triggers `console.error` unless `server.forwardConsole: false` is set.* | **PARTIALLY VERIFIED** |
| **Application Navigation & Interactions** | `playwright-cli click` (`تعبئة 1234` $\rightarrow$ `دخول إلى النظام التجاري` $\rightarrow$ `الإعدادات والهوية المهنية`) | Logs in with PIN `1234`, renders Dashboard KPIs and 6-month SAR/MAD charts, navigates to Settings & Backup view. | **VERIFIED (RUNTIME)** |
| **Production Build (`npm run build`)** | `compile_applet` & `ls -la dist/` | Produces `dist/index.html`, `dist/manifest.webmanifest`, `dist/sw.js`, `dist/workbox-2fbc6a65.js`, and `dist/assets/*`. | **VERIFIED (RUNTIME)** |
| **PWA Manifest Availability** | Inspect `dist/manifest.webmanifest` & DOM `<link rel="manifest">` | `manifestLink: "/manifest.webmanifest"` present. *Defect:* `dist/index.html` (L32 & L40) contains **duplicate** `<link rel="manifest" href="/manifest.webmanifest">` tags because one is hardcoded in `index.html` (L17) and a second is injected by `VitePWA` (`node_modules/vite-plugin-pwa/dist/index.cjs` L217). | **PARTIALLY VERIFIED** |
| **Production Service Worker Registration** | Inspect `dist/index.html`, `src/main.tsx`, and `navigator.serviceWorker.controller` | **DEFECT FOUND:** Setting `injectRegister: false` in `vite.config.ts` (L13) stopped `vite-plugin-pwa` from injecting `<script src="/registerSW.js">` into `dist/index.html` (`index.cjs` L235–243). Because `src/main.tsx` has no manual `navigator.serviceWorker.register('/sw.js')`, **`dist/sw.js` is never registered in production!** | **FAILED** |

---

## 4. PART 3 — GOOGLE OAUTH AMBIGUITY & FALLBACK PATHS AUDIT

### 4.1 Audit of Simulated / Fake Token Paths

1. **Discrepancy Between Prior Report Text and Source Code:**
   - The prior narrative mentioned `DEMO_OAUTH_TOKEN_GDRIVE_2026`. Static grep across `src/` confirms that string does not exist in code; instead, `src/components/OperationsReportsAndSettingsView.tsx` (L938–939) contains an equivalent hardcoded fake token generator:
     ```ts
     const handleConnectDrive = async (e: React.FormEvent) => {
       e.preventDefault();
       if (!driveEmailInput.trim()) return;
       setOauthBusy(true);
       try {
         const fakeToken = `OAUTH-DRIVE-TOKEN-${Date.now()}`;
         const res = await irmRepository.connectGoogleDriveAccount(driveEmailInput.trim(), fakeToken);
         setSettingsMsg(res.messageAr);
       } finally {
         setOauthBusy(false);
       }
     };
     ```
2. **Unconditional Fake Account-Linking State (`src/repositories/irmRepository.ts` L1955–1987):**
   - `connectGoogleDriveAccount(email, accessToken)` accepts any arbitrary email string and `OAUTH-DRIVE-TOKEN-...` string without contacting Google or validating token format/expiry, sets `draft.googleDriveConfig.connectionStatus = 'CONNECTED'`, writes an audit log claiming successful linking, and stores the fake token via `sqliteEngine.setGoogleAccessToken(accessToken)`.
   - **Status:** **FAILED (FAKE SUCCESSFUL ACCOUNT-LINKING STATE)**.

3. **UI Backup Action Never Triggers Google Drive Upload (`src/components/OperationsReportsAndSettingsView.tsx` L908–921):**
   - `handleRunRawBackup` calls `await irmRepository.runSqliteVacuumBackup(false);` (`uploadToDrive = false`).
   - There is **no button or handler anywhere in `src/components/`** that calls `runSqliteVacuumBackup(true)`.
   - Furthermore, if `runSqliteVacuumBackup(true)` were called after linking an account in the UI, `sqliteEngine.uploadBinaryToGoogleDriveAppData` (`src/database/sqliteEngine.ts` L247–260) would send `Authorization: Bearer OAUTH-DRIVE-TOKEN-...` to `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart`, which Google's servers reject with `HTTP 401 Unauthorized`.
   - **Status:** **MOCKED ONLY / FAILED**.

4. **Premature `uploadStatus: 'SUCCESS'` Assignment (`src/database/sqliteEngine.ts` L186–200):**
   - Inside `createCleanSqliteBackup`, `manifest` is initialized at L187–188 with:
     ```ts
     uploadStatus: 'SUCCESS',
     verificationStatus: 'VERIFIED',
     ```
     *before* `uploadBinaryToGoogleDriveAppData` is called at L198, and even when `uploadToDrive` is `false` (`destination: 'LOCAL_FILE'`). Moreover, `manifestBlob` is serialized at L195 *before* upload, so the uploaded `manifest.json` never contains the returned `googleDriveFileId`.
   - **Status:** **PARTIALLY VERIFIED (LOCAL ONLY) / FAILED FOR REMOTE DRIVE**.

5. **Retention Deletion Does Not Delete Files from Google Drive (`src/repositories/irmRepository.ts` L2046–2055):**
   - `processBackupLifecyclePure` returns `expiredManifestsToDelete`, and `irmRepository.ts` L2054 sets `draft.backupManifests = lifecycleResult.updatedManifests`.
   - However, **zero HTTP `DELETE` requests** (`DELETE https://www.googleapis.com/drive/v3/files/{fileId}`) are ever executed against Google Drive in `sqliteEngine.ts` or `irmRepository.ts`. Expired backups are only dropped from the local `backupManifests` array.
   - **Status:** **MOCKED ONLY (IN-MEMORY ARRAY PRUNING ONLY)**.

6. **Database Restore Does Not Read Backup Payload (`src/repositories/irmRepository.ts` L2075–2101):**
   - In `restoreSelectedBackup(backupId)` (`src/repositories/irmRepository.ts` L2088–2094):
     ```ts
     const restoreResult = restoreBackupSafelyPure({
       targetBackup,
       currentSnapshot: this.state,
       backupStatePayload: this.state, // <-- Restores current state onto itself!
       nowIso,
       performedBy: this.state.users[0]?.fullName ?? 'المدير العام',
     });
     ```
   - It passes `this.state` (the current mutated state) as `backupStatePayload`, does not call `sqliteEngine.validateBackupBeforeRestore`, and does not download or parse any backup file from Google Drive or local disk.
   - **Status:** **FAILED (NO-OP DATA RESTORATION IN REPOSITORY)**.

---

## 5. PART 4 — REAL GOOGLE OAUTH & DRIVE API INTEGRATION REQUIREMENTS

### 5.1 Critical Scope vs. Endpoint Conflict (`drive.file` vs. `appDataFolder`)

| Component | Current Implementation | Google Drive v3 API Requirement | Conflict Analysis |
| :--- | :--- | :--- | :--- |
| **Declared OAuth Scope** | `https://www.googleapis.com/auth/drive.file` (`irmRepository.ts` L1966, `seedData.ts` L1800) | Grants access *only* to user-visible files/folders created or opened by this app. **Does NOT grant access to `appDataFolder`.** | Calling `files.create` with `parents: ['appDataFolder']` using a `drive.file` token returns `HTTP 403 Forbidden (insufficientPermissions)`. |
| **Upload Target Parent** | `parents: ['appDataFolder']` (`sqliteEngine.ts` L233, L265) | Requires scope `https://www.googleapis.com/auth/drive.appdata` and `spaces=appDataFolder` on list queries. | Incompatible with `drive.file` scope. |

#### Least-Privilege Resolution Options:
- **Option A — Hidden Application Data Folder (`appDataFolder` — Aligns with Rule 5.1):**
  - **Required Scope:** `https://www.googleapis.com/auth/drive.appdata` (plus `openid email` to read the authenticated user's email address).
  - **Advantages:** Backups are stored in the user's hidden application data folder on Google Drive; the app cannot see any user files, and users cannot accidentally corrupt backup files in their main Drive UI.
  - **Supported Operations:** Upload (`POST /upload/drive/v3/files?uploadType=multipart` with `parents: ['appDataFolder']`), List (`GET /drive/v3/files?spaces=appDataFolder&fields=files(id,name,size,sha256Checksum,createdTime,appProperties)`), Download (`GET /drive/v3/files/{fileId}?alt=media`), Delete (`DELETE /drive/v3/files/{fileId}`).
- **Option B — Per-App Created Files (`drive.file` — Aligns with Command 09-B Section 4):**
  - **Required Scope:** `https://www.googleapis.com/auth/drive.file` (plus `openid email`).
  - **Required Code Change in `sqliteEngine.ts`:** Remove `parents: ['appDataFolder']` from `sqliteEngine.ts` L233 and L265 (or create an app-owned folder `IRM_Backups` via `files.create` and use its folder ID as `parents: [folderId]`).
  - **Supported Operations:** Full upload, list (all files created by the app's `client_id`), metadata/hash verification (`fields=id,name,size,sha256Checksum`), download (`?alt=media`), and deletion (`DELETE /drive/v3/files/{fileId}`) of app-created backup files.

### 5.2 Platform-by-Platform OAuth Architecture Requirements

| Requirement | Web / PWA Browser | Android (Capacitor) | iOS (Capacitor) | Current Status |
| :--- | :--- | :--- | :--- | :--- |
| **OAuth Flow** | OAuth 2.0 Authorization Code Flow with PKCE (or Google Identity Services `initCodeClient` / `initTokenClient`) | Native OAuth 2.0 Authorization Code with PKCE via Custom Tabs / ASWebAuthenticationSession | Native OAuth 2.0 Authorization Code with PKCE via ASWebAuthenticationSession | **NOT IMPLEMENTED** |
| **State & CSRF Validation** | Cryptographic random `state` (32 bytes via `crypto.getRandomValues`) + `code_verifier` / `code_challenge` (S256) verified on callback | Handled by native AppAuth / Capacitor OAuth plugin with PKCE `S256` | Handled by native AppAuth / Capacitor OAuth plugin with PKCE `S256` | **NOT IMPLEMENTED** |
| **Redirect URI** | Registered HTTPS origin redirect URI (e.g., `<ORIGIN>/oauth/callback` or popup postMessage origin) | Custom URI scheme / Android App Links (`com.googleusercontent.apps.<CLIENT_ID>:/oauth2redirect` + SHA-1 fingerprint) | Reversed client ID URL scheme (`com.googleusercontent.apps.<IOS_CLIENT_ID>:/oauth2redirect`) | **MISSING PREREQUISITES** |
| **Secure Token Storage** | In-memory (`volatileAccessToken`) or Web Crypto AES-GCM encrypted IndexedDB key (never plaintext `localStorage`) | Android Keystore via encrypted native storage plugin (`capacitor-secure-storage-plugin`) | iOS Keychain (`kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly`) | **PARTIALLY VERIFIED (VOLATILE MEMORY ONLY)** |
| **Token Refresh & Expiry** | Track `expires_in` timestamp; re-prompt or exchange refresh token before upload; transition to `EXPIRED` on `HTTP 401` | Exchange refresh token stored in Android Keystore for fresh `access_token` | Exchange refresh token stored in iOS Keychain for fresh `access_token` | **NOT IMPLEMENTED** |
| **Revocation & Unlinking** | Call `POST https://oauth2.googleapis.com/revoke?token={token}` + clear local token & config | Revoke token via Google endpoint + purge Android Keystore entry | Revoke token via Google endpoint + purge iOS Keychain entry | **PARTIALLY VERIFIED (LOCAL CLEAR ONLY)** |

### 5.3 Exact Missing External Prerequisites (Cannot Be Invented)
Before live Google OAuth and Google Drive backup can operate in production, the user/deployer must provide:
1. **Google Cloud Project with Google Drive API Enabled** (`drive.googleapis.com`).
2. **Configured OAuth Consent Screen** (External or Internal) with scopes `openid`, `email`, and `https://www.googleapis.com/auth/drive.file` (or `drive.appdata`).
3. **Platform OAuth 2.0 Client IDs:**
   - **Web Client ID** (`VITE_GOOGLE_WEB_CLIENT_ID`) with Authorized JavaScript Origins and Redirect URIs matching the deployment URL.
   - **Android Client ID** configured with the Android package name and signing keystore SHA-1 certificate fingerprint.
   - **iOS Client ID** configured with the iOS Bundle ID.

---

## 6. PART 5 — COMPREHENSIVE NETWORK SECURITY VERIFICATION

All network mechanisms (`fetch`, `XMLHttpRequest`, `WebSocket`, HTML asset tags, third-party packages, Capacitor plugins, and Service Worker caching rules) were inspected across the entire repository.

| Mechanism / Source | File & Line Number | External Destination | Trigger & Purpose | Core Business Impact if Offline | Status |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **`fetch()` (Backup DB)** | `src/database/sqliteEngine.ts` (L247–256) | `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart` | Manual Google Drive backup upload (`backup.db`) when `uploadToDrive=true` and token exists | **NONE** (Core operations do not call this) | **VERIFIED** |
| **`fetch()` (Backup Manifest)** | `src/database/sqliteEngine.ts` (L273–279) | `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart` | Manual Google Drive manifest upload (`manifest.json`) | **NONE** | **VERIFIED** |
| **HTML `<link>` Fonts** | `index.html` (L20–22) | `https://fonts.googleapis.com` & `https://fonts.gstatic.com` | Loads `Cairo`, `IBM Plex Mono`, and `Plus Jakarta Sans` web fonts on initial page load (observed in Playwright requests #3, #34, #35) | **NONE** (Browser falls back to system sans-serif/monospace fonts if offline) | **VERIFIED (RUNTIME OBSERVED)** |
| **Workbox Default Cache Preset** | `node_modules/vite-plugin-pwa/dist/index.cjs` (L2046) | `https://fonts.googleapis.com` & `https://fonts.gstatic.com` | `CacheFirst` runtime caching rule for Google Fonts when SW is active | **NONE** | **VERIFIED** |
| **`XMLHttpRequest`** | Entire `src/` directory | None (`0` occurrences) | N/A | **NONE** | **VERIFIED** |
| **Application `WebSocket`** | Entire `src/` directory | None (`0` occurrences; only `@vite/client` in dev mode) | N/A | **NONE** | **VERIFIED** |
| **`@google/genai` Package** | `package.json` (L16) | None (`0` imports in `src/`) | Unused dependency in `package.json` | **NONE** | **VERIFIED (UNUSED)** |
| **`@capacitor-community/sqlite`** | `src/database/sqliteEngine.ts` (L2) | Local device storage only | Local SQLite database engine | **100% LOCAL** | **VERIFIED** |

**Confirmation:** Core business operations (PIN login, hotel/supplier/customer management, contracts, nightly room inventory allocation, multi-supplier offer comparison, customer reservations, financial accounts, multi-currency SAR/MAD ledgers, receipts, refunds, audit logs, and reports) operate **100% locally without internet access**.

---

## 7. CRITICAL DEFECTS & RECOMMENDED NEXT ACTIONS

### 7.1 Summary of Defects Identified

| ID | Severity | Location | Defect Description |
| :--- | :--- | :--- | :--- |
| **DEF-01** | **HIGH** | `index.html` (L6–20) | Unsafe global `error` and `unhandledrejection` capture listeners ship to production (`dist/index.html`) and suppress any error containing `"reading 'send'"` or `"WebSocket"`, while failing to prevent `@vite/client`'s internal `console.error`. |
| **DEF-02** | **HIGH** | `vite.config.ts` (L13) & `src/main.tsx` | Setting `injectRegister: false` without registering `/sw.js` in `src/main.tsx` completely disables Service Worker registration in production builds (`dist/index.html` has no SW registration script). |
| **DEF-03** | **HIGH** | `src/components/OperationsReportsAndSettingsView.tsx` (L938–939) & `src/repositories/irmRepository.ts` (L1955–1987) | Fake token `OAUTH-DRIVE-TOKEN-${Date.now()}` is generated and accepted as a valid `CONNECTED` Google Drive session without real OAuth authentication. |
| **DEF-04** | **HIGH** | `src/repositories/irmRepository.ts` (L2088–2094) | `restoreSelectedBackup` passes `backupStatePayload: this.state` (current state) instead of reading/validating the selected backup's actual snapshot payload. |
| **DEF-05** | **MEDIUM** | `src/database/sqliteEngine.ts` (L233, L265) vs. `src/repositories/irmRepository.ts` (L1966) | Scope mismatch: `sqliteEngine.ts` targets `parents: ['appDataFolder']` (requires `drive.appdata`), whereas `irmRepository.ts` declares `drive.file`. |
| **DEF-06** | **MEDIUM** | `src/database/sqliteEngine.ts` (L225–280) & `src/repositories/irmRepository.ts` (L2046–2055) | Remote Google Drive operations are incomplete: uploaded file ID/hash is not verified from Drive response, expired backups are not deleted via `DELETE /drive/v3/files/{fileId}`, and no UI button calls `runSqliteVacuumBackup(true)`. |
| **DEF-07** | **LOW** | `index.html` (L17) & `dist/index.html` (L32, L40) | Duplicate `<link rel="manifest" href="/manifest.webmanifest">` tags in production build output. |

---

## 8. FINAL DECISION

### 1. Is the current Vite patch (`index.html` + `vite.config.ts`) safe to retain?
**NO.**
- The inline `<script>` in `index.html` (L6–20) is **unsafe to retain**: it is bundled into production (`dist/index.html`), masks genuine runtime errors matching `"reading 'send'"` or `"WebSocket"`, and does not even stop `@vite/client`'s internal `sendLog` `try/catch` from logging to `console.error`.
- Furthermore, `injectRegister: false` in `vite.config.ts` (L13) **broke production Service Worker registration** because no manual `navigator.serviceWorker.register('/sw.js')` exists in `src/main.tsx`.
- **Correct Engineering Fix:**
  1. Remove the inline error-suppression `<script>` from `index.html` (L6–20) and remove the duplicate `<link rel="manifest">` from `index.html` (L17, since `VitePWA` injects it automatically).
  2. In `vite.config.ts`, set `server: { hmr: false, ws: false, forwardConsole: false, host: true, port: 3000, watch: null }` to disable Vite 8.3.0's auto-enabled console forwarding over the disabled WebSocket.
  3. Keep `devOptions: { enabled: false }` in `VitePWA` (so no dev Service Worker runs in development), and either restore `injectRegister: 'auto'` (which only injects `<script src="/registerSW.js">` during `vite build` when `devOptions.enabled` is `false`, as verified in `node_modules/vite-plugin-pwa/dist/index.cjs` L212 & L1344) or register `/sw.js` explicitly in `src/main.tsx` under `if (import.meta.env.PROD && 'serviceWorker' in navigator)`.

### 2. What exactly is still required before Google Drive backup can be considered operational?
1. **Remove Fake Token Fallback:** Remove `const fakeToken = OAUTH-DRIVE-TOKEN-${Date.now()}` in `OperationsReportsAndSettingsView.tsx` (L938). Reject any connection attempt when `VITE_GOOGLE_CLIENT_ID` or a real OAuth token is absent, displaying a clear configuration/authentication error while keeping local SQLite backups 100% functional.
2. **Provide Real OAuth Credentials & Flow:** Configure a real Google Cloud OAuth 2.0 Client ID (`VITE_GOOGLE_CLIENT_ID`) and implement real OAuth 2.0 Authorization Code with PKCE (plus `POST https://oauth2.googleapis.com/revoke` on disconnect).
3. **Align Scope and Target Folder:** Either use `https://www.googleapis.com/auth/drive.appdata` for `appDataFolder` or remove `parents: ['appDataFolder']` in `sqliteEngine.ts` (L233, L265) to match `https://www.googleapis.com/auth/drive.file`.
4. **Complete Real Google Drive REST Operations & Local Snapshot Storage:**
   - Parse the `id`, `size`, and checksum from the Google Drive upload response (`?uploadType=multipart&fields=id,name,size,sha256Checksum`) and store `googleDriveFileId` in `BackupManifest` only after HTTP 200 verification.
   - Add a dedicated UI trigger for uploading backups to Google Drive (`runSqliteVacuumBackup(true)`) when an authenticated session is active.
   - Issue real `DELETE https://www.googleapis.com/drive/v3/files/{googleDriveFileId}` calls for `expiredManifestsToDelete` after the new upload is verified.
   - Store and read actual serialized snapshot payloads (locally and via `GET https://www.googleapis.com/drive/v3/files/{fileId}?alt=media`) in `restoreSelectedBackup`, verifying the SHA-256 checksum via `sqliteEngine.validateBackupBeforeRestore` before restoring state.
