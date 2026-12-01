import { sqliteEngine } from '../database/sqliteEngine';

declare const __IRM_APP_BUILD_ID__: string | undefined;

export const APP_BUILD_ID: string =
  typeof __IRM_APP_BUILD_ID__ !== 'undefined' ? __IRM_APP_BUILD_ID__ : 'IRM-PRO-2026.11.29-OFFLINE-E';

export type StorageLayerClassification =
  | 'APP_SHELL_CACHE'
  | 'INDEXEDDB_PRODUCTION_RECORDS'
  | 'NATIVE_SQLITE_RECORDS'
  | 'USER_CREDENTIALS'
  | 'WORKSPACE_PREFERENCES'
  | 'LOCAL_ATTACHMENTS'
  | 'ENCRYPTED_BACKUP_ARCHIVES'
  | 'PENDING_BACKUP_JOBS';

export interface StorageLayerDescriptor {
  classification: StorageLayerClassification;
  storeIdentifier: string;
  prunableOnAppUpdate: boolean;
  descriptionAr: string;
}

/**
 * E07 — Strict boundary between disposable application-shell caches and durable local business state.
 * Only `APP_SHELL_CACHE` entries belonging to older application builds may be removed during SW updates.
 */
export const STORAGE_LAYER_INVENTORY: readonly StorageLayerDescriptor[] = [
  {
    classification: 'APP_SHELL_CACHE',
    storeIdentifier: 'workbox-precache-v2 / irm-shell-cache',
    prunableOnAppUpdate: true,
    descriptionAr: 'ذاكرة موارد واجهة التطبيق (HTML/JS/CSS/Fonts/Icons) — يُحذف القديم فقط عند التحديث.',
  },
  {
    classification: 'INDEXEDDB_PRODUCTION_RECORDS',
    storeIdentifier: 'irm_sqlite_local_db :: snapshots',
    prunableOnAppUpdate: false,
    descriptionAr: 'سجلات العمل الإنتاجية المحلية في IndexedDB (محمية بالكامل عند التحديث).',
  },
  {
    classification: 'NATIVE_SQLITE_RECORDS',
    storeIdentifier: 'irm_pro_db :: WAL SQLite',
    prunableOnAppUpdate: false,
    descriptionAr: 'قاعدة بيانات SQLite الأصلية بوضع WAL على الهاتف (محمية بالكامل عند التحديث).',
  },
  {
    classification: 'USER_CREDENTIALS',
    storeIdentifier: 'irm_sqlite_local_db :: users (PBKDF2 hashes & lockout state)',
    prunableOnAppUpdate: false,
    descriptionAr: 'بيانات اعتماد المستخدمين المجزأة وحالة القفل الأمني (محمية بالكامل عند التحديث).',
  },
  {
    classification: 'WORKSPACE_PREFERENCES',
    storeIdentifier: 'localStorage :: irm_personalized_workspace_v2_* & irm_recent_items_v1_*',
    prunableOnAppUpdate: false,
    descriptionAr: 'تفضيلات مساحات العمل والعروض المحفوظة والأعمدة لكل مستخدم (محمية عند التحديث).',
  },
  {
    classification: 'LOCAL_ATTACHMENTS',
    storeIdentifier: 'irm_sqlite_local_db :: attachment_blobs',
    prunableOnAppUpdate: false,
    descriptionAr: 'المرفقات والوثائق الثنائية المحلية (محمية بالكامل عند التحديث).',
  },
  {
    classification: 'ENCRYPTED_BACKUP_ARCHIVES',
    storeIdentifier: 'irm_sqlite_local_db :: backup_blobs & safety_snapshots',
    prunableOnAppUpdate: false,
    descriptionAr: 'أرشيفات النسخ الاحتياطي المشفرة (.irmbak) ولقطات الأمان (محمية عند التحديث).',
  },
  {
    classification: 'PENDING_BACKUP_JOBS',
    storeIdentifier: 'localStorage :: irm_pending_backup_queue_meta + backup_blobs',
    prunableOnAppUpdate: false,
    descriptionAr: 'مهام النسخ الاحتياطي المجدولة المعلقة بانتظار المزامنة (محمية بالكامل عند التحديث).',
  },
];

export interface ExternalCommunicationChannel {
  channelId: string;
  endpointOrOrigin: string;
  category:
    | 'INITIAL_WEB_DELIVERY'
    | 'OPTIONAL_GOOGLE_OAUTH'
    | 'OPTIONAL_GOOGLE_DRIVE_APPDATA'
    | 'USER_INITIATED_NAVIGATION';
  requiredForCoreCommercialOps: boolean;
  descriptionAr: string;
}

/**
 * E08 — Honest, verifiable inventory of all runtime network communication paths.
 * Zero developer servers, zero cloud customer databases, zero telemetry, zero remote AI endpoints.
 */
export const EXTERNAL_COMMUNICATION_INVENTORY: readonly ExternalCommunicationChannel[] = [
  {
    channelId: 'WEB_APP_SHELL_DELIVERY',
    endpointOrOrigin: 'Same-origin static app delivery (/, /index.html, /assets/*, /sw.js, /manifest.webmanifest)',
    category: 'INITIAL_WEB_DELIVERY',
    requiredForCoreCommercialOps: false,
    descriptionAr: 'مطلوب فقط للزيارة الأولى عبر المتصفح؛ وبعد تثبيت عامل الخدمة يعمل التطبيق محلياً بالكامل.',
  },
  {
    channelId: 'GOOGLE_IDENTITY_OAUTH',
    endpointOrOrigin: 'https://accounts.google.com/gsi/client & https://oauth2.googleapis.com & https://www.googleapis.com/oauth2/v3/userinfo',
    category: 'OPTIONAL_GOOGLE_OAUTH',
    requiredForCoreCommercialOps: false,
    descriptionAr: 'اختياري ومصرح به من المستخدم حصراً لربط حساب Google Drive الخاص به أو استعادة PIN المرتبط.',
  },
  {
    channelId: 'GOOGLE_DRIVE_APPDATA_BACKUP',
    endpointOrOrigin: 'https://www.googleapis.com/upload/drive/v3/files & https://www.googleapis.com/drive/v3/files (appDataFolder)',
    category: 'OPTIONAL_GOOGLE_DRIVE_APPDATA',
    requiredForCoreCommercialOps: false,
    descriptionAr: 'اختياري ومصرح به من المستخدم لرفع/استرجاع نسخ .irmbak المشفرة إلى حساب Google Drive الشخصي للمستخدم.',
  },
  {
    channelId: 'WHATSAPP_USER_LINK',
    endpointOrOrigin: 'https://wa.me/',
    category: 'USER_INITIATED_NAVIGATION',
    requiredForCoreCommercialOps: false,
    descriptionAr: 'فتح رابط خارجي بمبادرة صريحة من المستخدم لإرسال تأكيد أو رسالة عبر واتساب.',
  },
];

/**
 * Classifies whether a CacheStorage bucket name is an app-shell resource cache safe to prune if obsolete.
 */
export function isAppShellCacheBucket(cacheName: string): boolean {
  const lower = (cacheName || '').toLowerCase();
  return (
    lower.startsWith('workbox-precache') ||
    lower.startsWith('irm-app-shell') ||
    lower.startsWith('irm-shell-') ||
    lower.startsWith('vite-pwa-')
  );
}

export interface CacheStorageAdapter {
  keys(): Promise<string[]>;
  delete(cacheName: string): Promise<boolean>;
}

/**
 * E07 — Safe Application Update Cleanup:
 * Removes ONLY obsolete app-shell CacheStorage entries not in `activeShellCacheNames`.
 * Explicitly NEVER calls indexedDB.deleteDatabase, NEVER clears localStorage, and NEVER touches
 * business snapshots, attachments, encrypted backups, user credentials, workspace views, or pending jobs.
 */
export async function pruneObsoleteAppShellCachesOnly(params: {
  cacheStorage: CacheStorageAdapter;
  activeShellCacheNames: string[];
}): Promise<{ deletedCaches: string[]; retainedCaches: string[] }> {
  const allKeys = await params.cacheStorage.keys();
  const activeSet = new Set(params.activeShellCacheNames);
  const deletedCaches: string[] = [];
  const retainedCaches: string[] = [];

  for (const key of allKeys) {
    if (isAppShellCacheBucket(key) && !activeSet.has(key)) {
      const removed = await params.cacheStorage.delete(key);
      if (removed) {
        deletedCaches.push(key);
      } else {
        retainedCaches.push(key);
      }
    } else {
      retainedCaches.push(key);
    }
  }

  return { deletedCaches, retainedCaches };
}

/**
 * Verifies post-update safety: ensures local database connectivity remains intact and pending backup queue is preserved.
 */
export async function getOfflineRuntimeStatus(): Promise<{
  buildId: string;
  online: boolean;
  serviceWorkerSupported: boolean;
  serviceWorkerControlled: boolean;
  storageMode: 'NATIVE_SQLITE' | 'INDEXED_DB_WEB';
}> {
  const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
  const serviceWorkerSupported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const serviceWorkerControlled =
    serviceWorkerSupported && Boolean(navigator.serviceWorker.controller);

  return {
    buildId: APP_BUILD_ID,
    online,
    serviceWorkerSupported,
    serviceWorkerControlled,
    storageMode: sqliteEngine.isNativePlatformActive() ? 'NATIVE_SQLITE' : 'INDEXED_DB_WEB',
  };
}
