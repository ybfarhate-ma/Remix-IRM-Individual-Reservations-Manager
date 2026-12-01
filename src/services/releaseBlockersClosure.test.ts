import test from 'node:test';
import assert from 'node:assert/strict';
import { BackupFormatEngine } from './backupFormatEngine';
import { GoogleDriveService } from './googleDriveService';
import { AutoBackupScheduler } from './autoBackupScheduler';
import { googleDriveAuthService } from './googleDriveAuthService';
import {
  RetentionService,
  evaluateAuthoritativeRetentionPolicyPure,
  processAuthoritativeBackupLifecyclePure,
} from './retentionService';
import {
  evaluateBackupRetentionPolicyPure,
  processBackupLifecyclePure,
} from './irmEngine';
import { sqliteEngine } from '../database/sqliteEngine';
import { CryptoUtils } from '../utils/cryptoUtils';
import { IrmRepository } from '../repositories/irmRepository';
import { createCleanProductionSnapshot, createInitialSeedSnapshot } from '../repositories/seedData';
import { SimulationCenterEngine } from './simulationCenterEngine';
import type { BackupManifest } from '../types/irm';

/**
 * Helper to construct a structurally plausible FABRICATED .irmbak archive with:
 * - Valid IRMBAK10 magic header
 * - Flags = 0x0003 (compressed + encrypted)
 * - Valid encryptionMetadata (600,000 PBKDF2 iterations, valid hex lengths)
 * - Exact matching payloadSha256 & archiveSha256
 * - FAKE/UNAUTHENTICATED random ciphertext bytes
 */
async function buildFabricatedContainer(backupId: string): Promise<{
  binaryBuffer: Uint8Array;
  sha256: string;
}> {
  const fakeCiphertext = new TextEncoder().encode(
    'FABRICATED_CIPHERTEXT_NOT_ENCRYPTED_WITH_AES_256_GCM_AUTH_TAG'
  );
  const payloadSha256 = await CryptoUtils.computeSha256(fakeCiphertext);
  const metadata = {
    formatVersion: 1,
    isCompressed: true,
    isEncrypted: true,
    encryptionMetadata: {
      isEncrypted: true,
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2WithHmacSHA256',
      iterations: 600000,
      saltHex: 'a'.repeat(32),
      ivHex: 'b'.repeat(24),
      authTagHex: 'c'.repeat(32),
    },
    manifest: {
      backupId,
      appName: 'IRM Pro',
      appVersion: '2026.1.0',
      createdAt: '2026-11-29T10:00:00.000Z',
      databaseFileName: `IRM_Pro_Backup_${backupId}.irmbak`,
      canonicalDataHash: 'd'.repeat(64),
      totalSizeBytes: fakeCiphertext.byteLength,
      attachmentsCount: 0,
      attachmentsTotalBytes: 0,
      tablesCount: 31,
      recordsCount: 0,
      walModeVerified: false,
      vacuumIntoVerified: false,
      engineType: 'INDEXEDDB_IDB',
    },
    attachmentHashes: {},
    attachmentBlobHashes: {},
    payloadSha256,
  };

  const metaBytes = new TextEncoder().encode(JSON.stringify(metadata));
  const out = new Uint8Array(32 + metaBytes.byteLength + fakeCiphertext.byteLength);
  const magic = new TextEncoder().encode('IRMBAK10');
  out.set(magic, 0);
  const view = new DataView(out.buffer);
  view.setUint32(16, metaBytes.byteLength, false);
  view.setUint16(20, 1, false);
  view.setUint16(22, 0x0003, false);
  out.set(metaBytes, 32);
  out.set(fakeCiphertext, 32 + metaBytes.byteLength);

  const sha256 = await CryptoUtils.computeSha256(out);
  return { binaryBuffer: out, sha256 };
}

// ============================================================================
// FINAL-01 — REAL CRYPTOGRAPHIC ARCHIVE VERIFICATION
// ============================================================================

test('FINAL-01 (1): Fabricated container with valid IRMBAK10 header, metadata & hashes but fake ciphertext MUST fail before network request', async () => {
  const { binaryBuffer, sha256 } = await buildFabricatedContainer('BKP-FABRICATED-01');
  const drive = new GoogleDriveService();

  let fetchCalled = false;
  const origFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetchCalled = true;
    throw new Error('Network request MUST NOT run for fabricated archive');
  }) as typeof fetch;

  try {
    // Reject without verificationProof or passphrase
    await assert.rejects(
      async () => {
        await drive.uploadBackupToAppData({
          fileName: 'IRM_Pro_Backup_BKP-FABRICATED-01.irmbak',
          binaryBuffer,
          accessToken: 'tok-test',
          expectedSha256: sha256,
        });
      },
      /رفض الرفع/
    );

    // Reject even when a caller supplies passphrase
    await assert.rejects(
      async () => {
        await drive.uploadBackupToAppData({
          fileName: 'IRM_Pro_Backup_BKP-FABRICATED-01.irmbak',
          binaryBuffer,
          accessToken: 'tok-test',
          passphrase: 'AnyPassword123!',
          expectedSha256: sha256,
        });
      },
      /رفض الرفع/
    );

    // Reject even with forged verificationProof
    await assert.rejects(
      async () => {
        await drive.uploadBackupToAppData({
          fileName: 'IRM_Pro_Backup_BKP-FABRICATED-01.irmbak',
          binaryBuffer,
          accessToken: 'tok-test',
          expectedSha256: sha256,
          verificationProof: {
            version: 'IRM_ARCHIVE_ATTESTATION_V1',
            backupId: 'BKP-FABRICATED-01',
            archiveSha256: sha256,
            canonicalDataHash: 'd'.repeat(64),
            payloadSha256: 'e'.repeat(64),
            saltHex: 'a'.repeat(32),
            ivHex: 'b'.repeat(24),
            authTagHex: 'c'.repeat(32),
            iterations: 600000,
            verifiedAt: new Date().toISOString(),
            hmacSignatureHex: 'f'.repeat(64),
          },
        });
      },
      /رفض الرفع/
    );

    assert.equal(fetchCalled, false, 'Zero network fetch calls may occur for fabricated/unverified archives');
  } finally {
    globalThis.fetch = origFetch;
  }
});

test('FINAL-01 (2 & 3): Tampered archive fails, wrong passphrase fails, genuine AES-256-GCM archive succeeds', async () => {
  const snapshot = createInitialSeedSnapshot();
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot,
    passphrase: 'StrongPassphrase#2026!',
    platform: 'web',
  });

  // Genuine archive passes both passphrase verification AND attested proof verification
  const okWithPass = await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
    binaryBuffer: archive.binaryBuffer,
    passphrase: 'StrongPassphrase#2026!',
    expectedSha256: archive.manifest.sha256Checksum,
  });
  assert.equal(okWithPass.verified, true);
  assert.equal(okWithPass.iterations, 600000);

  const okWithProof = await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
    binaryBuffer: archive.binaryBuffer,
    verificationProof: archive.verificationProof,
    expectedSha256: archive.manifest.sha256Checksum,
  });
  assert.equal(okWithProof.verified, true);

  // Wrong passphrase MUST reject
  await assert.rejects(
    async () => {
      await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
        binaryBuffer: archive.binaryBuffer,
        passphrase: 'WrongPassphrase!999',
      });
    },
    /رفض الرفع/
  );

  // Modify 1 byte near end of archive -> proof & payload/GCM MUST reject
  const tampered = new Uint8Array(archive.binaryBuffer);
  tampered[tampered.byteLength - 3] ^= 0xff;
  await assert.rejects(
    async () => {
      await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
        binaryBuffer: tampered,
        verificationProof: archive.verificationProof,
      });
    },
    /رفض الرفع/
  );
  await assert.rejects(
    async () => {
      await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
        binaryBuffer: tampered,
        passphrase: 'StrongPassphrase#2026!',
      });
    },
    /رفض الرفع/
  );
});

test('FINAL-01 (4): Missing passphrase refuses auto-backup cleanly and stores ZERO plaintext passphrases anywhere', async () => {
  const queueKey = `test_queue_nopass_${Date.now()}`;
  const localStore = new Map<string, string>();
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {
    ...(prevWindow || {}),
    localStorage: {
      getItem: (k: string) => (localStore.has(k) ? localStore.get(k)! : null),
      setItem: (k: string, v: string) => localStore.set(k, v),
      removeItem: (k: string) => localStore.delete(k),
      clear: () => localStore.clear(),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const origGetToken = googleDriveAuthService.getActiveToken.bind(googleDriveAuthService);
  googleDriveAuthService.getActiveToken = () => 'token-abc';

  try {
    const schedulerNoPass = new AutoBackupScheduler(queueKey);
    schedulerNoPass.setAutoBackupEnabled(true);
    schedulerNoPass.setSnapshotProvider(() => createInitialSeedSnapshot());

    const noPassResult = await schedulerNoPass.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
    assert.equal(noPassResult.success, false);
    assert.equal(noPassResult.skipped, true);
    assert.equal(schedulerNoPass.getPendingQueueLength(), 0, 'Must not enqueue unencrypted archive');

    // Now test WITH secret passphrase while offline -> queue persisted WITHOUT any plaintext passphrase
    const secretPass = 'UltraSecretPassphrase_NO_PLAINTEXT_987!';
    schedulerNoPass.setPassphraseProvider(() => secretPass);
    const origNav = globalThis.navigator;
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    try {
      const okOffline = await schedulerNoPass.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
      assert.equal(okOffline.success, true);
      assert.equal(schedulerNoPass.getPendingQueueLength(), 1);
      const rawQueueMeta = localStore.get(queueKey) || '';
      assert.equal(rawQueueMeta.includes(secretPass), false, 'Queue metadata must NEVER contain passphrase');
      assert.equal(
        JSON.stringify(okOffline.manifest || {}).includes(secretPass),
        false,
        'Manifest must NEVER contain passphrase'
      );
    } finally {
      Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    }
  } finally {
    googleDriveAuthService.getActiveToken = origGetToken;
    (globalThis as any).window = prevWindow;
  }
});

test('FINAL-01 (5): Queued archive verification across cold restart — succeeds with persisted key, defers safely if attestation key unavailable', async () => {
  const queueKey = `test_queue_restart_${Date.now()}`;
  const localStore = new Map<string, string>();
  const prevWindow = (globalThis as any).window;
  (globalThis as any).window = {
    ...(prevWindow || {}),
    localStorage: {
      getItem: (k: string) => (localStore.has(k) ? localStore.get(k)! : null),
      setItem: (k: string, v: string) => localStore.set(k, v),
      removeItem: (k: string) => localStore.delete(k),
      clear: () => localStore.clear(),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const origGetToken = googleDriveAuthService.getActiveToken.bind(googleDriveAuthService);
  const origNav = globalThis.navigator;
  const origFetch = globalThis.fetch;
  googleDriveAuthService.getActiveToken = () => 'tok-cold-restart';

  try {
    const s1 = new AutoBackupScheduler(queueKey);
    s1.setAutoBackupEnabled(true);
    s1.setPassphraseProvider(() => 'ColdRestartPass2026!');
    s1.setSnapshotProvider(() => createInitialSeedSnapshot());

    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    const qRes = await s1.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
    assert.equal(qRes.success, true);
    const queuedBackupId = qRes.manifest!.backupId;

    // Simulate cold restart where non-extractable key is wiped/unavailable in runtime AND passphrase is not re-entered yet
    BackupFormatEngine.resetTrustedVerificationKeyForTesting();
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

    let uploadAttemptedWithoutProof = false;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('upload/drive/v3/files')) {
        uploadAttemptedWithoutProof = true;
      }
      if (url.includes('drive/v3/files?spaces=appDataFolder')) {
        return new Response(JSON.stringify({ files: [] }), { status: 200 });
      }
      return new Response('{}', { status: 200 });
    }) as typeof fetch;

    const s2 = new AutoBackupScheduler(queueKey);
    const deferredProcessed = await s2.processPendingQueue();
    assert.equal(deferredProcessed, 0, 'Without trusted key or passphrase, upload must be deferred');
    assert.equal(uploadAttemptedWithoutProof, false, 'Must NOT upload when verification proof cannot be authenticated');
    assert.equal(s2.getPendingQueueLength(), 1, 'Pending job must be preserved');
    const retainedLocal = await sqliteEngine.loadLocalBackupArchive(queuedBackupId);
    assert.ok(retainedLocal, 'Local encrypted archive must remain preserved');

    // Now supply passphrase after restart -> real AES-256-GCM verification re-authenticates and uploads cleanly
    s2.setPassphraseProvider(() => 'ColdRestartPass2026!');
    const loadedBytes = retainedLocal!.archiveBytes;
    const loadedSha = await CryptoUtils.computeSha256(loadedBytes);

    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('upload/drive/v3/files')) {
        return new Response(
          JSON.stringify({
            id: 'DRV-COLD-1',
            name: `IRM_Pro_Backup_${queuedBackupId}.irmbak`,
            size: loadedBytes.byteLength,
            sha256Checksum: loadedSha,
            parents: ['appDataFolder'],
            trashed: false,
            createdTime: '2026-11-29T12:00:00.000Z',
          }),
          { status: 200 }
        );
      }
      if (url.includes('alt=media')) {
        return new Response(loadedBytes.slice().buffer, { status: 200 });
      }
      if (url.includes('DRV-COLD-1')) {
        return new Response(
          JSON.stringify({
            id: 'DRV-COLD-1',
            name: `IRM_Pro_Backup_${queuedBackupId}.irmbak`,
            size: loadedBytes.byteLength,
            sha256Checksum: loadedSha,
            parents: ['appDataFolder'],
            trashed: false,
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ files: [] }), { status: 200 });
    }) as typeof fetch;

    const completedCount = await s2.processPendingQueue();
    assert.equal(completedCount, 1);
    assert.equal(s2.getPendingQueueLength(), 0);
    assert.equal(await sqliteEngine.loadLocalBackupArchive(queuedBackupId), null);
  } finally {
    googleDriveAuthService.getActiveToken = origGetToken;
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    globalThis.fetch = origFetch;
    (globalThis as any).window = prevWindow;
  }
});

// ============================================================================
// FINAL-02 — REMOTE VERIFICATION & FAIL-SAFE QUEUE RECOVERY
// ============================================================================

test('FINAL-02 (6): Remote verification mismatch marks PENDING_VERIFICATION, preserves local archive & job, and prevents deleting old backups', async () => {
  const queueKey = `test_queue_mismatch_${Date.now()}`;
  const prevWindow = (globalThis as any).window;
  const localStore = new Map<string, string>();
  (globalThis as any).window = {
    ...(prevWindow || {}),
    localStorage: {
      getItem: (k: string) => (localStore.has(k) ? localStore.get(k)! : null),
      setItem: (k: string, v: string) => localStore.set(k, v),
      removeItem: (k: string) => localStore.delete(k),
      clear: () => localStore.clear(),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const origFetch = globalThis.fetch;
  const origGetToken = googleDriveAuthService.getActiveToken.bind(googleDriveAuthService);
  const origNav = globalThis.navigator;
  googleDriveAuthService.getActiveToken = () => 'tok-mismatch';
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

  // Server POST returns fileId, but remote downloaded content is corrupted!
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('upload/drive/v3/files')) {
      return new Response(
        JSON.stringify({
          id: 'DRV-CORRUPTED-REMOTE',
          name: 'IRM_Pro_Backup_ANY.irmbak',
          createdTime: '2026-11-29T12:00:00.000Z',
        }),
        { status: 200 }
      );
    }
    if (url.includes('alt=media')) {
      return new Response(new Uint8Array([9, 8, 7, 6]).buffer, { status: 200 });
    }
    return new Response(JSON.stringify({ id: 'DRV-CORRUPTED-REMOTE', trashed: false }), { status: 200 });
  }) as typeof fetch;

  try {
    const scheduler = new AutoBackupScheduler(queueKey);
    scheduler.setAutoBackupEnabled(true);
    scheduler.setPassphraseProvider(() => 'RemoteMismatchPass2026!');
    scheduler.setSnapshotProvider(() => createInitialSeedSnapshot());

    const res = await scheduler.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
    assert.equal(res.success, false);
    assert.equal(res.manifest?.verificationStatus, 'PENDING_VERIFICATION');
    assert.equal(scheduler.getPendingQueueLength(), 1, 'Failed remote verification must keep pending job');
    assert.ok(
      await sqliteEngine.loadLocalBackupArchive(res.manifest!.backupId),
      'Local archive must be retained when remote content verification fails'
    );

    // Retention lifecycle MUST NOT purge prior old VERIFIED backups when new upload is PENDING_VERIFICATION
    const oldVerified: BackupManifest = {
      backupId: 'BKP-OLD-GOOD',
      appName: 'IRM Pro',
      appVersion: '2026.1.0',
      createdAt: '2026-10-01T10:00:00.000Z',
      databaseFileName: 'IRM_Pro_Backup_BKP-OLD-GOOD.irmbak',
      sha256Checksum: 'a'.repeat(64),
      sizeBytes: 1024,
      tablesCount: 31,
      recordsCount: 5,
      walModeVerified: false,
      vacuumIntoVerified: false,
      destination: 'GOOGLE_DRIVE_APPDATA',
      uploadStatus: 'SUCCESS',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'PERMANENT_LATEST',
      isLatest: true,
      googleDriveFileId: 'DRV-OLD-GOOD',
    };
    const unverifiedNew: BackupManifest = {
      ...(res.manifest as unknown as BackupManifest),
      destination: 'GOOGLE_DRIVE_APPDATA',
      uploadStatus: 'FAILED',
      verificationStatus: 'PENDING_VERIFICATION',
      retentionStatus: 'RETAINED',
      isLatest: false,
    };

    const lifecycle = processAuthoritativeBackupLifecyclePure({
      existingManifests: [oldVerified],
      newManifest: unverifiedNew,
      nowIso: '2026-11-29T12:00:00.000Z',
    });
    assert.equal(lifecycle.safetyCheckPassed, false);
    assert.equal(lifecycle.expiredManifestsToDelete.length, 0);
    assert.equal(lifecycle.latestManifest?.backupId, 'BKP-OLD-GOOD');
  } finally {
    globalThis.fetch = origFetch;
    googleDriveAuthService.getActiveToken = origGetToken;
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    (globalThis as any).window = prevWindow;
  }
});

test('FINAL-02 (7, 8 & 9): Serialization lock, crash recovery by verified remote content, and unified canonical filename', async () => {
  const queueKey = `test_queue_concurrency_${Date.now()}`;
  const prevWindow = (globalThis as any).window;
  const localStore = new Map<string, string>();
  (globalThis as any).window = {
    ...(prevWindow || {}),
    localStorage: {
      getItem: (k: string) => (localStore.has(k) ? localStore.get(k)! : null),
      setItem: (k: string, v: string) => localStore.set(k, v),
      removeItem: (k: string) => localStore.delete(k),
      clear: () => localStore.clear(),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const origFetch = globalThis.fetch;
  const origGetToken = googleDriveAuthService.getActiveToken.bind(googleDriveAuthService);
  const origNav = globalThis.navigator;
  googleDriveAuthService.getActiveToken = () => 'tok-conc';

  try {
    const scheduler = new AutoBackupScheduler(queueKey);
    scheduler.setAutoBackupEnabled(true);
    scheduler.setPassphraseProvider(() => 'ConcurrentCrashRecoveryPass!');
    scheduler.setSnapshotProvider(() => createInitialSeedSnapshot());

    // Enqueue 1 item while offline
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: false }, configurable: true });
    const offlineRes = await scheduler.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
    assert.equal(offlineRes.success, true);
    const item = scheduler.getPendingQueueItems()[0];
    assert.match(item.fileName, /^IRM_Pro_Backup_[A-Za-z0-9_.-]+\.irmbak$/);
    assert.equal(item.fileName, item.manifest.databaseFileName, 'Queue filename must match canonical manifest databaseFileName');

    const storedLocal = (await sqliteEngine.loadLocalBackupArchive(item.id))!;
    const localSha = await CryptoUtils.computeSha256(storedLocal.archiveBytes);

    // 7. Remote listing failure -> defers safely (0 processed, local preserved)
    Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });
    globalThis.fetch = (async () => new Response('Server Error', { status: 503 })) as typeof fetch;
    const deferred = await scheduler.processPendingQueue();
    assert.equal(deferred, 0);
    assert.equal(scheduler.getPendingQueueLength(), 1);
    assert.ok(await sqliteEngine.loadLocalBackupArchive(item.id));

    // 8. Concurrent processPendingQueue + existing remote file WITH matching SHA-256 content -> zero duplicate uploads!
    let uploadCalls = 0;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      await new Promise((r) => setTimeout(r, 15));
      if (url.includes('upload/drive/v3/files')) {
        uploadCalls++;
      }
      if (url.includes('files?spaces=appDataFolder')) {
        return new Response(
          JSON.stringify({
            files: [
              {
                id: 'DRV-EXISTING-VERIFIED',
                name: item.fileName,
                size: storedLocal.archiveBytes.byteLength,
                sha256Checksum: localSha,
                parents: ['appDataFolder'],
                trashed: false,
                createdTime: '2026-11-29T12:00:00.000Z',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('alt=media')) {
        return new Response(storedLocal.archiveBytes.slice().buffer, { status: 200 });
      }
      return new Response(
        JSON.stringify({
          id: 'DRV-EXISTING-VERIFIED',
          name: item.fileName,
          size: storedLocal.archiveBytes.byteLength,
          sha256Checksum: localSha,
          parents: ['appDataFolder'],
          trashed: false,
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const [p1, p2] = await Promise.all([
      scheduler.processPendingQueue(),
      scheduler.processPendingQueue(),
    ]);
    assert.equal(p1 + p2, 1, 'Serialized lock ensures item is processed once without duplicate concurrency');
    assert.equal(uploadCalls, 0, 'Existing verified remote file must prevent duplicate upload');
    assert.equal(scheduler.getPendingQueueLength(), 0);
    assert.equal(await sqliteEngine.loadLocalBackupArchive(item.id), null);
  } finally {
    globalThis.fetch = origFetch;
    googleDriveAuthService.getActiveToken = origGetToken;
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    (globalThis as any).window = prevWindow;
  }
});

// ============================================================================
// FINAL-03 — UNIFIED AUTHORITATIVE RETENTION POLICY & GUARDED DELETION
// ============================================================================

test('FINAL-03 (10 & 11): Single authoritative retention engine, per-destination PERMANENT_LATEST, fail-safe ambiguous preservation, and guarded Drive delete', async () => {
  const nowIso = '2026-11-29T12:00:00.000Z';
  const makeManifest = (overrides: Partial<BackupManifest>): BackupManifest => ({
    backupId: 'BKP-1',
    appName: 'IRM Pro',
    appVersion: '2026.1.0',
    createdAt: '2026-11-01T12:00:00.000Z',
    databaseFileName: 'IRM_Pro_Backup_BKP-1.irmbak',
    sha256Checksum: 'a'.repeat(64),
    sizeBytes: 1000,
    tablesCount: 31,
    recordsCount: 10,
    walModeVerified: false,
    vacuumIntoVerified: false,
    destination: 'GOOGLE_DRIVE_APPDATA',
    uploadStatus: 'SUCCESS',
    verificationStatus: 'VERIFIED',
    retentionStatus: 'RETAINED',
    isLatest: false,
    ...overrides,
  });

  const oldVerifiedDrive = makeManifest({
    backupId: 'BKP-DRV-OLD-VERIFIED',
    createdAt: '2026-11-01T12:00:00.000Z',
    destination: 'GOOGLE_DRIVE_APPDATA',
    verificationStatus: 'VERIFIED',
    uploadStatus: 'SUCCESS',
  });
  const olderExpiredVerifiedDrive = makeManifest({
    backupId: 'BKP-DRV-EXPIRED-VERIFIED',
    createdAt: '2026-10-15T12:00:00.000Z',
    destination: 'GOOGLE_DRIVE_APPDATA',
    verificationStatus: 'VERIFIED',
    uploadStatus: 'SUCCESS',
  });
  const newerUnverifiedDrive = makeManifest({
    backupId: 'BKP-DRV-NEW-UNVERIFIED',
    createdAt: '2026-11-28T12:00:00.000Z',
    destination: 'GOOGLE_DRIVE_APPDATA',
    verificationStatus: 'PENDING_VERIFICATION',
    uploadStatus: 'FAILED',
  });
  const oldAmbiguousDrive = makeManifest({
    backupId: 'BKP-DRV-OLD-AMBIGUOUS',
    createdAt: '2026-09-01T12:00:00.000Z',
    destination: 'GOOGLE_DRIVE_APPDATA',
    verificationStatus: 'UNVERIFIED',
    uploadStatus: 'PENDING',
  });
  const oldVerifiedLocal = makeManifest({
    backupId: 'BKP-LOC-OLD-VERIFIED',
    createdAt: '2026-10-01T12:00:00.000Z',
    destination: 'LOCAL_FILE',
    verificationStatus: 'VERIFIED',
    uploadStatus: 'SKIPPED',
  });

  const manifests = [
    oldVerifiedDrive,
    olderExpiredVerifiedDrive,
    newerUnverifiedDrive,
    oldAmbiguousDrive,
    oldVerifiedLocal,
  ];

  // RetentionService, RetentionEngine pure export, and irmEngine wrapper MUST produce identical outputs
  const evalA = evaluateAuthoritativeRetentionPolicyPure({ manifests, nowIso });
  const evalB = evaluateBackupRetentionPolicyPure({ manifests, nowIso });
  assert.deepEqual(evalA, evalB, 'irmEngine and retentionService must evaluate identically');

  assert.equal(
    evalA.latestManifestByDestination.GOOGLE_DRIVE_APPDATA?.backupId,
    'BKP-DRV-OLD-VERIFIED',
    'Unverified newer backup must NEVER displace older VERIFIED PERMANENT_LATEST'
  );
  assert.equal(
    evalA.latestManifestByDestination.LOCAL_FILE?.backupId,
    'BKP-LOC-OLD-VERIFIED',
    'LOCAL_FILE must keep its own independent PERMANENT_LATEST protection'
  );
  assert.equal(
    evalA.expiredManifests.some((m) => m.backupId === 'BKP-DRV-OLD-AMBIGUOUS'),
    false,
    'Missing/unverified/ambiguous old backups MUST NEVER be deleted automatically'
  );
  assert.deepEqual(
    evalA.expiredManifests.map((m) => m.backupId),
    ['BKP-DRV-EXPIRED-VERIFIED']
  );

  // Lifecycle equivalence & zero cross-destination deletion
  const lifeA = processAuthoritativeBackupLifecyclePure({
    existingManifests: [olderExpiredVerifiedDrive, oldVerifiedLocal],
    newManifest: makeManifest({
      backupId: 'BKP-LOC-NEW-VERIFIED',
      createdAt: '2026-11-29T10:00:00.000Z',
      destination: 'LOCAL_FILE',
      verificationStatus: 'VERIFIED',
      uploadStatus: 'SKIPPED',
    }),
    nowIso,
  });
  const lifeB = processBackupLifecyclePure({
    existingManifests: [olderExpiredVerifiedDrive, oldVerifiedLocal],
    newManifest: makeManifest({
      backupId: 'BKP-LOC-NEW-VERIFIED',
      createdAt: '2026-11-29T10:00:00.000Z',
      destination: 'LOCAL_FILE',
      verificationStatus: 'VERIFIED',
      uploadStatus: 'SKIPPED',
    }),
    nowIso,
  });
  assert.deepEqual(lifeA, lifeB);
  assert.deepEqual(
    lifeA.expiredManifestsToDelete.map((m) => m.backupId),
    ['BKP-LOC-OLD-VERIFIED'],
    'LOCAL_FILE cleanup must NOT touch expired GOOGLE_DRIVE_APPDATA backup'
  );

  // Guarded GoogleDriveService.deleteFile rejects non-IRM Pro or mismatched filename inside appDataFolder
  const drive = new GoogleDriveService();
  const origFetch = globalThis.fetch;
  let deleteCalled = false;
  globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
    if (init?.method === 'DELETE') {
      deleteCalled = true;
      return new Response(null, { status: 204 });
    }
    return new Response(
      JSON.stringify({
        id: 'NON-IRM-FILE',
        name: 'user_personal_notes.txt',
        parents: ['appDataFolder'],
        trashed: false,
      }),
      { status: 200 }
    );
  }) as typeof fetch;

  try {
    await assert.rejects(
      async () => {
        await drive.deleteFile('NON-IRM-FILE', 'tok-del');
      },
      /رفض الحذف السحابي/
    );
    assert.equal(deleteCalled, false);
  } finally {
    globalThis.fetch = origFetch;
  }

  // RetentionService suppresses remote delete for non-IRM Pro filenames even if caller forgets check
  const retentionSvc = new RetentionService();
  const unsafeExpired = makeManifest({
    backupId: 'BKP-UNSAFE-NAME',
    createdAt: '2026-10-01T12:00:00.000Z',
    databaseFileName: 'personal_spreadsheet.xlsx',
    googleDriveFileId: 'DRV-X',
  });
  const rOut = await retentionSvc.applyRetentionPolicy({
    backups: [oldVerifiedDrive, unsafeExpired],
    accessToken: 'tok-del',
    nowIso,
  });
  assert.equal(rOut.purgedCount, 0, 'Non-IRM backup file names must be skipped during retention delete');
});

// ============================================================================
// FINAL-04 — CLEAN PRODUCTION BOOT & SEED ISOLATION
// ============================================================================

test('FINAL-04 (12, 13 & 14): Clean production default boot, upgrade preserves live data without demo rows, restoreInitialSeedData blocked, simulation sandbox isolated', async () => {
  sqliteEngine.setAllowMemoryFallback(true);

  // 12. Fresh default repository boot stays LOADING before init() (preventing premature setup screen),
  // then transitions to SETUP_REQUIRED with zero demo customers/suppliers/hotels/contracts/reservations/invoices/users
  const freshDefaultRepo = new IrmRepository();
  assert.equal(freshDefaultRepo.getAuthBootstrapStatus().state, 'LOADING');
  assert.equal(freshDefaultRepo.needsFirstRunAdminSetup(), false);
  await freshDefaultRepo.init();
  assert.equal(freshDefaultRepo.getAuthBootstrapStatus().state, 'SETUP_REQUIRED');
  assert.equal(freshDefaultRepo.needsFirstRunAdminSetup(), true);
  assert.equal(freshDefaultRepo.getPublicBrandingSummary().businessName.length > 0, true);
  const setupRes = await freshDefaultRepo.completeFirstRunAdminSetup({
    fullName: 'مدير الإنتاج الحقيقي',
    username: 'prod_admin',
    pin: 'Pr0d#2026!',
    confirmPin: 'Pr0d#2026!',
  });
  assert.equal(setupRes.success, true, setupRes.messageAr);
  const prodSnap = freshDefaultRepo.getSnapshot();
  assert.equal(prodSnap.users.length, 1);
  assert.equal(prodSnap.customers.length, 0);
  assert.equal(prodSnap.suppliers.length, 0);
  assert.equal(prodSnap.hotels.length, 0);
  assert.equal(prodSnap.contracts.length, 0);
  assert.equal(prodSnap.reservations.length, 0);
  assert.equal(prodSnap.customerInvoices?.length ?? 0, 0);

  // 13. Existing persisted production DB upgrade via init() preserves 100% existing records & injects zero demo accounts
  const custSaved = await freshDefaultRepo.saveCustomer({
    code: 'REAL-CUST-01',
    type: 'TRAVEL_AGENCY',
    fullName: 'وكالة إنتاجية حقيقية',
    tradeName: 'الإنتاج الحقيقي',
    legalName: 'الإنتاج الحقيقي',
    contactPerson: 'خالد',
    phone: '+966500000111',
    email: 'real@prod.sa',
    country: 'SA',
    city: 'مكة',
    address: 'مكة',
    idDocumentNumber: 'CR-REAL',
    preferredCurrency: 'SAR',
    paymentTerms: 'نقدي',
    creditLimit: 10000,
    notes: '',
    isActive: true,
  });
  assert.ok(custSaved.id);

  const upgradedRepo = new IrmRepository(createCleanProductionSnapshot());
  await upgradedRepo.init();
  const reLogin = await upgradedRepo.verifyPinAndLogin('Pr0d#2026!', 'prod_admin');
  assert.equal(reLogin.success, true);
  const afterInitSnap = upgradedRepo.getSnapshot();
  assert.equal(afterInitSnap.users.length, 1);
  assert.equal(afterInitSnap.users[0].username, 'prod_admin');
  assert.equal(afterInitSnap.customers.length, 1);
  assert.equal(afterInitSnap.customers[0].code, 'REAL-CUST-01');

  // 14. restoreInitialSeedData unconditionally fails in production repository
  await assert.rejects(
    async () => {
      await upgradedRepo.restoreInitialSeedData();
    },
    /حظر استعادة البيانات النموذجية/
  );

  // SimulationCenterEngine runs isolated from live repository state
  const simEngine = new SimulationCenterEngine();
  const simRes = await simEngine.runScenarioSimulation('SIM-RES-01', afterInitSnap);
  assert.equal(simRes.success, true);
  assert.equal(simRes.sandboxUntainted, true);
  assert.equal(upgradedRepo.getSnapshot().customers.length, 1);
  assert.equal(upgradedRepo.getSnapshot().reservations.length, 0);
});

// ============================================================================
// SECTION 5 — AUTHORIZATION BOUNDARIES
// ============================================================================

test('Section 5 (15): Unauthenticated callers get empty redacted shell, [] candidates, masked pre-auth lookup, and strict backup export RBAC', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());

  // Pre-auth getSnapshot() returns empty shell with zero sensitive/operational rows
  const unauthSnap = repo.getSnapshot();
  assert.equal(unauthSnap.users.length, 0);
  assert.equal(unauthSnap.roles.length, 0);
  assert.equal(unauthSnap.customers.length, 0);
  assert.equal(unauthSnap.suppliers.length, 0);
  assert.equal(unauthSnap.hotels.length, 0);
  assert.equal(unauthSnap.contracts.length, 0);
  assert.equal(unauthSnap.reservations.length, 0);
  assert.equal(unauthSnap.payments.length, 0);
  assert.equal(unauthSnap.auditLogs.length, 0);
  assert.equal(unauthSnap.googleDriveConfig, undefined);

  // Pre-auth getLoginCandidates() returns []
  assert.deepEqual(repo.getLoginCandidates(), []);

  // Pre-auth lookupPreAuthAccountStatus masks bound Google email and never returns roles/fullName/credentials
  const lookup = repo.lookupPreAuthAccountStatus('USR-01');
  assert.ok(lookup);
  assert.equal('fullName' in (lookup as any), false);
  assert.equal('roleId' in (lookup as any), false);
  assert.equal('pinHash' in (lookup as any), false);

  // Unauthenticated backup snapshot accessor returns null
  assert.equal(repo.getAuthorizedRawSnapshotForBackup(), null);

  // Authenticated non-admin (USR-02 ROLE-BOOKING) also gets null
  const bookingLogin = await repo.verifyPinAndLogin('1234', 'USR-02');
  assert.equal(bookingLogin.success, true);
  assert.equal(repo.getAuthorizedRawSnapshotForBackup(), null);

  // Authenticated admin (USR-01 MANAGE_SETTINGS) succeeds
  const adminSwitch = await repo.switchActiveUser('USR-01', '1234');
  assert.equal(adminSwitch.success, true);
  const authorizedRaw = repo.getAuthorizedRawSnapshotForBackup();
  assert.ok(authorizedRaw);
  assert.ok(authorizedRaw.users.length > 0);
  // Reset singleton/sqlite fallback cleanly for subsequent runs
  await sqliteEngine.savePrimarySnapshot('irm_pro_db_v1', createCleanProductionSnapshot());
});

// ============================================================================
// FIX 2 & CLEANUP ORDERING REGRESSION TESTS
// ============================================================================

test('FIX 2: Online upload exception during triggerBackgroundAutoBackup preserves encrypted archive and pending job across scheduler recreation, then reconciles on retry', async () => {
  sqliteEngine.setAllowMemoryFallback(true);
  const queueKey = `test_fix2_net_exception_${Date.now()}`;
  const prevWindow = (globalThis as any).window;
  const localStore = new Map<string, string>();
  (globalThis as any).window = {
    ...(prevWindow || {}),
    localStorage: {
      getItem: (k: string) => (localStore.has(k) ? localStore.get(k)! : null),
      setItem: (k: string, v: string) => localStore.set(k, v),
      removeItem: (k: string) => localStore.delete(k),
      clear: () => localStore.clear(),
    },
    addEventListener: () => {},
    removeEventListener: () => {},
  };

  const origFetch = globalThis.fetch;
  const origGetToken = googleDriveAuthService.getActiveToken.bind(googleDriveAuthService);
  const origNav = globalThis.navigator;
  googleDriveAuthService.getActiveToken = () => 'tok-fix2';
  Object.defineProperty(globalThis, 'navigator', { value: { onLine: true }, configurable: true });

  // Inject network exception directly when upload endpoint is called
  globalThis.fetch = (async () => {
    throw new Error('ECONNRESET: Simulated network failure during Drive upload');
  }) as typeof fetch;

  try {
    const scheduler1 = new AutoBackupScheduler(queueKey);
    scheduler1.setAutoBackupEnabled(true);
    scheduler1.setPassphraseProvider(() => 'Fix2DurablePass#2026');
    scheduler1.setSnapshotProvider(() => createInitialSeedSnapshot());

    const res = await scheduler1.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
    assert.equal(res.success, false, 'Upload exception must return success=false');
    assert.ok(res.manifest?.backupId, 'Backup manifest ID must still be returned');
    assert.equal(scheduler1.getPendingQueueLength(), 1, 'Pending job must be preserved on upload exception');

    const persistedArchive = await sqliteEngine.loadLocalBackupArchive(res.manifest!.backupId);
    assert.ok(persistedArchive, 'Encrypted local archive must remain persisted after upload exception');
    assert.ok(persistedArchive.archiveBytes.byteLength > 64);

    // Verify encrypted archive can be decrypted validly
    const parsed = await BackupFormatEngine.parseIrmbakArchive(
      persistedArchive.archiveBytes,
      'Fix2DurablePass#2026'
    );
    assert.equal(parsed.header.isEncrypted, true);

    // Simulate app restart / scheduler recreation
    const scheduler2 = new AutoBackupScheduler(queueKey);
    scheduler2.setAutoBackupEnabled(true);
    scheduler2.setPassphraseProvider(() => 'Fix2DurablePass#2026');
    const recoveredItems = await scheduler2.ensureQueueHydrated();
    assert.equal(recoveredItems.length, 1, 'Recreated scheduler must recover pending job');
    assert.equal(scheduler2.getPendingQueueLength(), 1);
    assert.equal(recoveredItems[0].id, res.manifest!.backupId);

    // On retry, simulate that the remote file actually made it to Drive cleanly -> reconcile without duplicate upload
    let duplicateUploadCalls = 0;
    const localSha = await CryptoUtils.computeSha256(persistedArchive.archiveBytes);
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('upload/drive/v3/files')) {
        duplicateUploadCalls++;
      }
      if (url.includes('files?spaces=appDataFolder')) {
        return new Response(
          JSON.stringify({
            files: [
              {
                id: 'DRV-RECONCILED-FIX2',
                name: recoveredItems[0].fileName,
                size: persistedArchive.archiveBytes.byteLength,
                sha256Checksum: localSha,
                parents: ['appDataFolder'],
                trashed: false,
                createdTime: '2026-11-29T12:00:00.000Z',
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('alt=media')) {
        return new Response(persistedArchive.archiveBytes.slice().buffer, { status: 200 });
      }
      return new Response(
        JSON.stringify({
          id: 'DRV-RECONCILED-FIX2',
          name: recoveredItems[0].fileName,
          size: persistedArchive.archiveBytes.byteLength,
          sha256Checksum: localSha,
          parents: ['appDataFolder'],
          trashed: false,
        }),
        { status: 200 }
      );
    }) as typeof fetch;

    const processed = await scheduler2.processPendingQueue();
    assert.equal(processed, 1);
    assert.equal(duplicateUploadCalls, 0, 'Retry must reconcile existing verified remote file before uploading another copy');
    assert.equal(scheduler2.getPendingQueueLength(), 0);
    assert.equal(await sqliteEngine.loadLocalBackupArchive(res.manifest!.backupId), null);
  } finally {
    globalThis.fetch = origFetch;
    googleDriveAuthService.getActiveToken = origGetToken;
    Object.defineProperty(globalThis, 'navigator', { value: origNav, configurable: true });
    (globalThis as any).window = prevWindow;
  }
});

test('CLEANUP ORDERING: createAndStoreBackupArchive commits backup registration durably BEFORE any 10-day retention deletion', async () => {
  sqliteEngine.setAllowMemoryFallback(true);
  const seed = createInitialSeedSnapshot();
  const expiredDate = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString();
  const recentAnchorDate = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();

  const expiredArchive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: seed,
    passphrase: 'AnchorPass#2026',
  });
  const expiredId = 'BKP-EXPIRED-LOCAL-CHECK';
  const expiredSha = await CryptoUtils.computeSha256(expiredArchive.binaryBuffer);
  await sqliteEngine.saveLocalBackupArchive({
    backupId: expiredId,
    archiveBytes: expiredArchive.binaryBuffer,
    sha256Checksum: expiredSha,
    createdAt: expiredDate,
  });

  seed.backupManifests = [
    {
      backupId: expiredId,
      appName: 'IRM Pro',
      appVersion: '2026.1.0',
      createdAt: expiredDate,
      databaseFileName: `IRM_Pro_Backup_${expiredId}.irmbak`,
      sha256Checksum: expiredSha,
      sizeBytes: expiredArchive.binaryBuffer.byteLength,
      tablesCount: 31,
      recordsCount: 1,
      walModeVerified: false,
      vacuumIntoVerified: false,
      destination: 'LOCAL_FILE',
      uploadStatus: 'SKIPPED',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'RETAINED',
      isLatest: false,
    },
    {
      backupId: 'BKP-RECENT-ANCHOR',
      appName: 'IRM Pro',
      appVersion: '2026.1.0',
      createdAt: recentAnchorDate,
      databaseFileName: 'IRM_Pro_Backup_BKP-RECENT-ANCHOR.irmbak',
      sha256Checksum: 'b'.repeat(64),
      sizeBytes: 1024,
      tablesCount: 31,
      recordsCount: 1,
      walModeVerified: false,
      vacuumIntoVerified: false,
      destination: 'LOCAL_FILE',
      uploadStatus: 'SKIPPED',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'PERMANENT_LATEST',
      isLatest: true,
    },
  ];

  const repo = new IrmRepository(seed);
  const loginRes = await repo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(loginRes.success, true);

  // Inject failure during commitState (sqliteEngine.savePrimarySnapshot)
  const origSavePrimary = sqliteEngine.savePrimarySnapshot.bind(sqliteEngine);
  sqliteEngine.savePrimarySnapshot = async () => {
    throw new Error('SIMULATED_COMMIT_STATE_WRITE_FAILURE');
  };

  try {
    await assert.rejects(
      () => repo.createAndStoreBackupArchive({ passphrase: 'NewBackupPass#2026', uploadToDrive: false }),
      /SIMULATED_COMMIT_STATE_WRITE_FAILURE/
    );

    // Expired local backup MUST STILL BE INTACT because durable registration failed!
    const preservedExpired = await sqliteEngine.loadLocalBackupArchive(expiredId);
    assert.ok(
      preservedExpired,
      'Existing backup MUST be preserved when durable manifest commit fails before retention cleanup'
    );
  } finally {
    sqliteEngine.savePrimarySnapshot = origSavePrimary;
  }

  // Now allow durable commit to succeed -> new backup registers durably first, then >10d expired non-latest is cleaned up
  const created = await repo.createAndStoreBackupArchive({
    passphrase: 'NewBackupPass#2026',
    uploadToDrive: false,
  });
  assert.ok(created.manifest.backupId);
  assert.equal(
    await sqliteEngine.loadLocalBackupArchive(expiredId),
    null,
    'Expired backup >10 days old should be cleaned up strictly after durable commit'
  );
  assert.ok(
    await sqliteEngine.loadLocalBackupArchive(created.manifest.backupId),
    'Newly committed verified backup must remain stored locally'
  );
});
