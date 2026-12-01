# GOOGLE CLOUD OAUTH & GOOGLE DRIVE API SETUP GUIDE
**Project:** IRM Pro — Individual Reservations Manager  
**Purpose:** Official setup instructions for connecting Google Drive Backup in production across Web, Android, and iOS platforms.

---

## 1. Google Cloud Console Prerequisites

Before Google Drive backup can operate with live user authentication:

1. **Google Cloud Project**:
   - Access [Google Cloud Console](https://console.cloud.google.com/).
   - Create a project named `IRM-Hospitality-Pro` (or select an existing project).

2. **Enable Google Drive API**:
   - Go to **APIs & Services $\rightarrow$ Library**.
   - Search for **Google Drive API** and click **Enable**.

3. **Configure OAuth Consent Screen**:
   - Go to **APIs & Services $\rightarrow$ OAuth consent screen**.
   - Select **External** (or Internal for Workspace organizations).
   - Fill in:
     - **App Name**: `IRM Pro - Hospitality Reservations Manager`
     - **User Support Email**: `ybfarhate@gmail.com`
     - **Developer Contact Info**: `ybfarhate@gmail.com`
   - Add the required OAuth Scope:
     - `https://www.googleapis.com/auth/drive.appdata` (*Hidden Application Data Folder Scope*)
     - `openid`
     - `email`

---

## 2. Platform Client Credentials Setup

### A. Web / PWA Deployment
1. Go to **APIs & Services $\rightarrow$ Credentials $\rightarrow$ Create Credentials $\rightarrow$ OAuth client ID**.
2. Select **Application type**: `Web application`.
3. Set **Authorized JavaScript origins**:
   - `https://localhost:3000` (Local Development)
   - `https://www.irm-hospitality.pro` (Production Web URL)
4. Set **Authorized redirect URIs**:
   - `https://localhost:3000/oauth/callback`
   - `https://www.irm-hospitality.pro/oauth/callback`
5. Copy the generated **Client ID** and set it in environment variables:
   ```env
   VITE_GOOGLE_CLIENT_ID="YOUR_WEB_CLIENT_ID.apps.googleusercontent.com"
   ```

### B. Android Deployment (Capacitor)
1. In Google Cloud Console, click **Create Credentials $\rightarrow$ OAuth client ID**.
2. Select **Application type**: `Android`.
3. Set **Package name**: `pro.irm.app` (matching `capacitor.config.ts`).
4. Generate the SHA-1 certificate fingerprint of your release/debug signing key:
   ```bash
   keytool -list -v -keystore ~/.android/debug.keystore -alias androiddebugkey
   ```
5. Enter the SHA-1 fingerprint in Google Cloud Console.

### C. iOS Deployment (Capacitor)
1. Click **Create Credentials $\rightarrow$ OAuth client ID**.
2. Select **Application type**: `iOS`.
3. Set **Bundle ID**: `pro.irm.app`.
4. Copy the **Reversed Client ID** and add it to `Info.plist` as a custom URL scheme:
   ```xml
   <key>CFBundleURLTypes</key>
   <array>
     <dict>
       <key>CFBundleURLSchemes</key>
       <array>
         <string>com.googleusercontent.apps.YOUR_IOS_CLIENT_ID</string>
       </array>
     </dict>
   </array>
   ```

---

## 3. Security & Scope Compliance Rules

- **Least-Privilege Scope**: Scope `https://www.googleapis.com/auth/drive.appdata` restricts IRM to its own hidden backup folder in Google Drive. IRM **cannot** view, modify, or delete any personal files or documents in the user's main Google Drive.
- **Client Secret Isolation**: Frontend Web and Native applications MUST NEVER embed a Google Client Secret. PKCE (Proof Key for Code Exchange) is used for secure client-side authorization code exchange.
- **Volatile Token Memory**: Access tokens are kept in volatile JavaScript memory or platform secure storage (`Android Keystore` / `iOS Keychain`) and are NEVER saved in plaintext `localStorage`.
