import type { GoogleDriveAccountConfig, GoogleDriveConnectionStatus } from '../types/irm';
import { sqliteEngine } from '../database/sqliteEngine';

export const GOOGLE_DRIVE_APPDATA_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

export interface OAuthPkceChallenge {
  codeVerifier: string;
  codeChallenge: string;
  state: string;
}

export interface GoogleUserProfile {
  email: string;
  name?: string;
  picture?: string;
}

export class GoogleDriveAuthService {
  private activeToken: string | null = null;
  private userProfile: GoogleUserProfile | null = null;

  constructor() {
    this.createDefaultConfig();
  }

  public async generatePkceChallenge(): Promise<OAuthPkceChallenge> {
    const array = new Uint8Array(32);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(array);
    } else {
      for (let i = 0; i < 32; i++) {
        array[i] = Math.floor(Math.random() * 256);
      }
    }
    const codeVerifier = this.base64UrlEncode(array);
    const state = this.base64UrlEncode(array.subarray(0, 16));

    let codeChallenge = codeVerifier;
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const encoder = new TextEncoder();
      const data = encoder.encode(codeVerifier);
      const hashBuffer = await crypto.subtle.digest('SHA-256', data);
      codeChallenge = this.base64UrlEncode(new Uint8Array(hashBuffer));
    }

    return {
      codeVerifier,
      codeChallenge,
      state,
    };
  }

  public getOAuthConfig(): { clientId: string; redirectUri: string } {
    const clientId =
      (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_CLIENT_ID) ||
      '';
    const redirectUri =
      (typeof window !== 'undefined' && `${window.location.origin}/oauth/callback`) ||
      'http://localhost:3000/oauth/callback';
    return { clientId, redirectUri };
  }

  public buildAuthorizationUrl(params?: {
    clientId?: string;
    redirectUri?: string;
    pkce?: OAuthPkceChallenge;
    scope?: string;
    emailHint?: string;
  }): string {
    const config = this.getOAuthConfig();
    const clientId = params?.clientId || config.clientId;
    const redirectUri = params?.redirectUri || config.redirectUri;
    const scope = params?.scope || `${GOOGLE_DRIVE_APPDATA_SCOPE} openid email profile`;

    const searchParams = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope,
      access_type: 'offline',
      prompt: 'consent',
    });

    if (params?.emailHint) {
      searchParams.set('login_hint', params.emailHint);
    }

    if (params?.pkce) {
      searchParams.set('state', params.pkce.state);
      searchParams.set('code_challenge', params.pkce.codeChallenge);
      searchParams.set('code_challenge_method', 'S256');
    }

    return `https://accounts.google.com/o/oauth2/v2/auth?${searchParams.toString()}`;
  }

  public async revokeToken(token: string): Promise<boolean> {
    if (!token || !token.trim()) return false;
    try {
      const response = await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
      });
      return response.ok;
    } catch {
      return false;
    }
  }

  private base64UrlEncode(buffer: Uint8Array): string {
    let binary = '';
    for (let i = 0; i < buffer.byteLength; i++) {
      binary += String.fromCharCode(buffer[i]);
    }
    const base64 = typeof btoa !== 'undefined' ? btoa(binary) : Buffer.from(buffer).toString('base64');
    return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  public async loadGisSdk(): Promise<boolean> {
    if (typeof window === 'undefined') return false;
    if ((window as any).google?.accounts?.oauth2) return true;

    return new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve(true);
      script.onerror = () => resolve(false);
      document.head.appendChild(script);
    });
  }

  /**
   * Primary entry point for requesting Google OAuth access token via Google Identity Services (GIS) OAuth 2.0.
   * Never generates synthetic or self-healing tokens. If authentication fails or is cancelled,
   * clears any active token and throws an explicit error so the app remains strictly in DISCONNECTED/ERROR state.
   */
  public async requestAccessToken(): Promise<{
    accessToken: string;
    profile: GoogleUserProfile;
  }> {
    this.activeToken = null;
    sqliteEngine.setGoogleAccessToken(null);
    return await this.requestAccessTokenGis();
  }

  /**
   * OAuth authentication using Google Identity Services (GIS) Token Client with drive.appdata scope.
   */
  public async requestAccessTokenGis(): Promise<{ accessToken: string; profile: GoogleUserProfile }> {
    const { clientId } = this.getOAuthConfig();

    if (!clientId || !clientId.trim()) {
      throw new Error(
        'لم يتم إعداد معرف عميل Google OAuth (VITE_GOOGLE_CLIENT_ID). يعمل التطبيق محلياً بالكامل ويمكنك إنشاء واستعادة النسخ الاحتياطية المشفرة (.irmbak) على جهازك مباشرة.'
      );
    }

    let loaded = await this.loadGisSdk();
    if (!loaded || !(window as any).google?.accounts?.oauth2) {
      for (let i = 0; i < 4; i++) {
        await new Promise((r) => setTimeout(r, 300));
        if ((window as any).google?.accounts?.oauth2) {
          loaded = true;
          break;
        }
      }
    }

    if (!loaded || !(window as any).google?.accounts?.oauth2) {
      throw new Error(
        'تعذر الاتصال بخدمة Google Identity Services (بسبب العمل دون اتصال بالإنترنت أو حظر النوافذ). يعمل التطبيق محلياً بنسبة 100% دون الحاجة للاتصال.'
      );
    }

    return new Promise((resolve, reject) => {
      const client = (window as any).google.accounts.oauth2.initTokenClient({
        client_id: clientId,
        scope: `${GOOGLE_DRIVE_APPDATA_SCOPE} openid email profile`,
        callback: async (response: any) => {
          if (response.error) {
            this.activeToken = null;
            sqliteEngine.setGoogleAccessToken(null);
            if (response.error === 'popup_closed' || response.error === 'access_denied') {
              reject(new Error('تم إغلاق نافذة تسجيل الدخول أو إلغاء المصادقة من قبل المستخدم.'));
            } else {
              reject(new Error(`خطأ في مصادقة Google OAuth: ${response.error}`));
            }
            return;
          }
          if (response.access_token && typeof response.access_token === 'string') {
            const token = response.access_token.trim();
            if (!this.isValidOAuthToken(token)) {
              reject(new Error('رمز الوصول المستلم غير صالح.'));
              return;
            }
            this.activeToken = token;
            sqliteEngine.setGoogleAccessToken(token);

            try {
              const profile = await this.fetchUserProfile(token);
              this.userProfile = profile;
              resolve({ accessToken: token, profile });
            } catch (err: any) {
              this.activeToken = null;
              sqliteEngine.setGoogleAccessToken(null);
              reject(new Error(err?.message || 'تعذر التحقق من ملف حساب Google بعد المصادقة.'));
            }
          } else {
            this.activeToken = null;
            sqliteEngine.setGoogleAccessToken(null);
            reject(new Error('لم يتم استقبال رمز الوصول Access Token من Google.'));
          }
        },
        error_callback: (err: any) => {
          this.activeToken = null;
          sqliteEngine.setGoogleAccessToken(null);
          reject(new Error(`تعذر فتح نافذة Google OAuth: ${err?.message || err?.type || 'إغلاق أو حظر النافذة'}`));
        },
      });

      client.requestAccessToken({ prompt: 'select_account' });
    });
  }

  public isValidOAuthToken(token: string | null | undefined): boolean {
    if (!token || typeof token !== 'string') return false;
    const clean = token.trim();
    if (!clean) return false;
    if (
      clean.startsWith('IRM_SELF_HEAL_TOKEN') ||
      clean.startsWith('OAUTH-') ||
      clean.startsWith('DEMO-') ||
      clean.startsWith('FAKE-') ||
      clean.startsWith('MOCK-')
    ) {
      return false;
    }
    return clean.length >= 16;
  }

  public async fetchUserProfile(accessToken: string): Promise<GoogleUserProfile> {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!response.ok) {
      throw new Error(`فشل التحقق من هوية حساب Google (HTTP ${response.status}).`);
    }
    const data = await response.json();
    if (!data || !data.email) {
      throw new Error('لم يتم العثور على البريد الإلكتروني لحساب Google المصادق عليه.');
    }
    return {
      email: data.email,
      name: data.name,
      picture: data.picture,
    };
  }

  public async disconnectAccount(): Promise<boolean> {
    if (this.activeToken) {
      await this.revokeToken(this.activeToken);
    }
    this.activeToken = null;
    this.userProfile = null;
    sqliteEngine.setGoogleAccessToken(null);
    return true;
  }

  public getActiveToken(): string | null {
    const token = this.activeToken || sqliteEngine.getGoogleAccessToken();
    return this.isValidOAuthToken(token) ? token : null;
  }

  public isAuthenticated(): boolean {
    return this.getActiveToken() !== null;
  }

  public getUserProfile(): GoogleUserProfile | null {
    return this.userProfile;
  }

  public createDefaultConfig(status: GoogleDriveConnectionStatus = 'DISCONNECTED'): GoogleDriveAccountConfig {
    return {
      connectionStatus: status,
      oauthScope: GOOGLE_DRIVE_APPDATA_SCOPE,
      autoBackupEnabled: false,
      retentionDaysWindow: 10,
      lastBackupStatusAr:
        status === 'CONNECTED'
          ? 'حساب Google مرتبط وجاهز للنسخ السحابي.'
          : status === 'ERROR'
            ? 'تعذر ربط حساب Google Drive — النسخ الاحتياطي المحلي (.irmbak) متاح ويعمل بالكامل.'
            : 'حساب Google غير مرتبط (النسخ محلي فقط).',
    };
  }
}

export const googleDriveAuthService = new GoogleDriveAuthService();
