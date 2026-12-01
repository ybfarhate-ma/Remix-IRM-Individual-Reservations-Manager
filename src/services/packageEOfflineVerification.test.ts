import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  APP_BUILD_ID,
  EXTERNAL_COMMUNICATION_INVENTORY,
  STORAGE_LAYER_INVENTORY,
  isAppShellCacheBucket,
  pruneObsoleteAppShellCachesOnly,
} from './pwaOfflineService';
import { BackupFormatEngine } from './backupFormatEngine';
import { googleDriveService } from './googleDriveService';
import { googleDriveAuthService } from './googleDriveAuthService';
import { AutoBackupScheduler } from './autoBackupScheduler';
import { createInitialSeedSnapshot } from '../repositories/seedData';
import { resolveRelativeDateFilterPure } from './personalizedWorkspaceService';
import { enumerateStayNights, formatDate } from '../utils/formatDate';
import { sqliteEngine } from '../database/sqliteEngine';

function readPngDimensions(filePath: string): { width: number; height: number; isPng: boolean } {
  const buf = fs.readFileSync(filePath);
  const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const isPng = buf.subarray(0, 8).equals(pngSig);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  return { width, height, isPng };
}

describe('Package E — Offline-First, Local Assets, PWA Reliability & Fail-Safe Verification', () => {
  const ROOT = process.cwd();

  it('E01 & E02: Local WOFF2 fonts & licenses are bundled in source and index.html has zero Google Fonts CDN links', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    assert.equal(/fonts\.googleapis\.com|fonts\.gstatic\.com/i.test(html), false);

    const fontsCss = fs.readFileSync(path.join(ROOT, 'src/styles/localFonts.css'), 'utf8');
    assert.equal(/https?:\/\//i.test(fontsCss), false);
    assert.ok(fontsCss.includes("font-family: 'Cairo'"));
    assert.ok(fontsCss.includes("font-family: 'Plus Jakarta Sans'"));
    assert.ok(fontsCss.includes("font-family: 'IBM Plex Mono'"));

    const expectedFonts = [
      'cairo-arabic-400-normal.woff2',
      'cairo-arabic-600-normal.woff2',
      'cairo-arabic-700-normal.woff2',
      'cairo-latin-400-normal.woff2',
      'plus-jakarta-sans-latin-400-normal.woff2',
      'plus-jakarta-sans-latin-600-normal.woff2',
      'plus-jakarta-sans-latin-700-normal.woff2',
      'ibm-plex-mono-latin-400-normal.woff2',
      'ibm-plex-mono-latin-600-normal.woff2',
      'CAIRO-LICENSE.txt',
      'PLUS-JAKARTA-SANS-LICENSE.txt',
      'IBM-PLEX-MONO-LICENSE.txt',
    ];
    for (const file of expectedFonts) {
      const fullPath = path.join(ROOT, 'src/assets/fonts', file);
      assert.ok(fs.existsSync(fullPath), `Missing local font asset or license: ${file}`);
      assert.ok(fs.statSync(fullPath).size > 500, `Asset looks empty: ${file}`);
    }
  });

  it('E03: PWA PNG icons exist with valid PNG IHDR dimensions and compliant manifest.webmanifest', () => {
    const manifestRaw = fs.readFileSync(path.join(ROOT, 'public/manifest.webmanifest'), 'utf8');
    const manifest = JSON.parse(manifestRaw);

    assert.equal(manifest.id, '/');
    assert.equal(manifest.start_url, '/');
    assert.equal(manifest.scope, '/');
    assert.equal(manifest.display, 'standalone');
    assert.equal(manifest.theme_color, '#0F1D3A');
    assert.equal(manifest.background_color, '#FAF8F5');
    assert.ok(manifest.short_name.length <= 12);

    const pwa192 = readPngDimensions(path.join(ROOT, 'public/pwa-192x192.png'));
    const pwa512 = readPngDimensions(path.join(ROOT, 'public/pwa-512x512.png'));
    const pwaMaskable = readPngDimensions(path.join(ROOT, 'public/pwa-maskable-512x512.png'));
    const appleTouch = readPngDimensions(path.join(ROOT, 'public/apple-touch-icon.png'));

    assert.deepEqual(pwa192, { width: 192, height: 192, isPng: true });
    assert.deepEqual(pwa512, { width: 512, height: 512, isPng: true });
    assert.deepEqual(pwaMaskable, { width: 512, height: 512, isPng: true });
    assert.deepEqual(appleTouch, { width: 180, height: 180, isPng: true });

    const anyIcons = manifest.icons.filter((i: any) => i.purpose === 'any');
    const maskableIcons = manifest.icons.filter((i: any) => i.purpose === 'maskable');
    assert.equal(anyIcons.length, 2);
    assert.equal(maskableIcons.length, 1);
    assert.equal(maskableIcons[0].src, '/pwa-maskable-512x512.png');
  });

  it('E07: Safe app update prunes ONLY obsolete app-shell caches and preserves DB, credentials, preferences, and pending backup jobs', async () => {
    assert.ok(APP_BUILD_ID.length > 5);
    const appShellLayers = STORAGE_LAYER_INVENTORY.filter((l) => l.prunableOnAppUpdate);
    const protectedLayers = STORAGE_LAYER_INVENTORY.filter((l) => !l.prunableOnAppUpdate);
    assert.equal(appShellLayers.length, 1);
    assert.equal(protectedLayers.length, 7);

    const cacheMap = new Map<string, boolean>([
      ['workbox-precache-v2-old-build', true],
      ['workbox-precache-v2-http://localhost:3000/', true],
      ['irm-user-custom-non-shell', true],
    ]);

    const result = await pruneObsoleteAppShellCachesOnly({
      activeShellCacheNames: ['workbox-precache-v2-http://localhost:3000/'],
      cacheStorage: {
        keys: async () => Array.from(cacheMap.keys()),
        delete: async (k: string) => cacheMap.delete(k),
      },
    });

    assert.deepEqual(result.deletedCaches, ['workbox-precache-v2-old-build']);
    assert.ok(result.retainedCaches.includes('workbox-precache-v2-http://localhost:3000/'));
    assert.ok(result.retainedCaches.includes('irm-user-custom-non-shell'));
    assert.equal(isAppShellCacheBucket('irm-sqlite-records'), false);
    assert.equal(isAppShellCacheBucket('workbox-precache-v2-old-build'), true);
  });

  it('E06: Relative date views recalculate dynamically on device-local date change and check-out day is excluded from stay nights', () => {
    const novRange = resolveRelativeDateFilterPure('NEXT_7_DAYS', '2026-11-29');
    const decRange = resolveRelativeDateFilterPure('NEXT_7_DAYS', '2026-12-10');
    assert.equal(novRange.startDateIso, '2026-11-29');
    assert.equal(novRange.endDateIso, '2026-12-06');
    assert.equal(decRange.startDateIso, '2026-12-10');
    assert.equal(decRange.endDateIso, '2026-12-17');

    const stayNights = enumerateStayNights('2026-12-01', '2026-12-04');
    assert.deepEqual(stayNights, ['2026-12-01', '2026-12-02', '2026-12-03']);
    assert.equal(formatDate('2026-11-29'), '29/11/2026');
  });

  it('E08: External communication inventory stays strictly optional for core commercial ops', () => {
    assert.ok(EXTERNAL_COMMUNICATION_INVENTORY.length >= 4);
    for (const channel of EXTERNAL_COMMUNICATION_INVENTORY) {
      assert.equal(channel.requiredForCoreCommercialOps, false);
    }
  });

  it('Section 10 Fail-Safe: GoogleDriveService rejects tampered encrypted archives before fetch, and AutoBackupScheduler preserves local archive when remote filename matches without SHA-256 verification', async () => {
    const snap = createInitialSeedSnapshot();
    const archive = await BackupFormatEngine.createIrmbakArchive({
      snapshot: snap,
      passphrase: 'PackageEVerifyPassword123!',
      platform: 'web',
    });

    // Tamper 1 byte inside encrypted payload so SHA-256 mismatch is triggered
    const tampered = new Uint8Array(archive.binaryBuffer);
    tampered[tampered.length - 5] ^= 0xff;

    await assert.rejects(
      async () => {
        await googleDriveService.uploadBackupToAppData({
          fileName: 'tampered.irmbak',
          binaryBuffer: tampered,
          accessToken: 'test-token-123456789012345',
          expectedSha256: archive.manifest.sha256Checksum,
          manifestJson: JSON.stringify(archive.manifest),
        });
      },
      /رفض الرفع/
    );

    // Mock localStorage & online remote listing returning matching filename + size WITHOUT matching SHA-256 proof
    const store = new Map<string, string>();
    const prevWindow = (globalThis as any).window;
    (globalThis as any).window = {
      ...(prevWindow || {}),
      localStorage: {
        getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear(),
      },
      addEventListener: () => {},
      removeEventListener: () => {},
    };

    const origNavigator = globalThis.navigator;
    const origGetToken = googleDriveAuthService.getActiveToken.bind(googleDriveAuthService);
    const origList = googleDriveService.listAppDataBackups.bind(googleDriveService);

    try {
      const scheduler = new AutoBackupScheduler();
      scheduler.setAutoBackupEnabled(true);
      scheduler.setPassphraseProvider(() => 'PackageEVerifyPassword123!');
      scheduler.setSnapshotProvider(() => createInitialSeedSnapshot());
      googleDriveAuthService.getActiveToken = () => 'mock-valid-access-token-99999';

      Object.defineProperty(globalThis, 'navigator', {
        value: { onLine: false },
        configurable: true,
      });

      const offlineRes = await scheduler.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
      assert.equal(offlineRes.success, true);
      assert.equal(scheduler.getPendingQueueLength(), 1);
      const queuedId = offlineRes.manifest!.backupId;

      // Restore online and return remote file with matching name & size ONLY (no sha256 match)
      Object.defineProperty(globalThis, 'navigator', {
        value: { onLine: true },
        configurable: true,
      });
      (googleDriveService as any).listAppDataBackups = async () => [
        {
          id: 'REMOTE-FILE-UNVERIFIED',
          name: `IRM_Pro_Backup_${queuedId}.irmbak`,
          size: offlineRes.manifest!.totalSizeBytes,
          createdTime: new Date().toISOString(),
          description: 'unverified-upload-no-sha256',
        },
      ];

      const processed = await scheduler.processPendingQueue();
      assert.equal(processed, 0, 'Must NOT delete or mark complete without cryptographic remote SHA-256 verification');
      assert.equal(scheduler.getPendingQueueLength(), 1, 'Pending job must remain in durable queue');
      assert.equal(scheduler.getPendingVerificationCount(), 1, 'Status must surface PENDING_VERIFICATION');

      const retainedBlob = await sqliteEngine.loadLocalBackupArchive(queuedId);
      assert.ok(retainedBlob && retainedBlob.archiveBytes.byteLength > 0, 'Local encrypted archive must remain preserved');
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        value: origNavigator,
        configurable: true,
      });
      googleDriveAuthService.getActiveToken = origGetToken;
      googleDriveService.listAppDataBackups = origList;
      (globalThis as any).window = prevWindow;
    }
  });
});
