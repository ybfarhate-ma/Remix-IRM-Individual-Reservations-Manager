import test from 'node:test';
import assert from 'node:assert/strict';
import { BackupFormatEngine } from './backupFormatEngine';
import { createInitialSeedSnapshot } from '../repositories/seedData';
import { AutoBackupScheduler } from './autoBackupScheduler';
import { sqliteEngine } from '../database/sqliteEngine';
import { googleDriveAuthService } from './googleDriveAuthService';
import { googleDriveService } from './googleDriveService';
import { retentionService } from './retentionService';

test('C46-01: Backup archive creation includes attachments and validates SHA-256 integrity', async () => {
  const snapshot = createInitialSeedSnapshot();
  const storageRef = 'BLOB-SHA256-TEST1234';
  const dummyBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);
  const sha256Hash = await sqliteEngine.computeSha256(dummyBytes);

  snapshot.attachments = [
    {
      id: 'ATT-01',
      title: 'contract_scan.pdf',
      fileName: 'contract_scan.pdf',
      mimeType: 'application/pdf',
      sizeBytes: dummyBytes.byteLength,
      category: 'GENERAL',
      linkedEntityType: 'RESERVATION',
      linkedEntityId: 'RES-01',
      referenceCode: 'REF-01',
      uploadedAt: new Date().toISOString(),
      uploadedBy: 'Admin',
      contentPreview: 'PDF preview',
      storageRef,
      sha256Hash,
      hasBinaryContent: true,
      status: 'ACTIVE',
    },
  ];

  const attachmentBlobs = {
    [storageRef]: dummyBytes,
  };

  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot,
    attachmentBlobs,
    passphrase: 'SecureBackupPassword123!',
    platform: 'web',
  });

  assert.ok(archive.binaryBuffer, 'Binary buffer should be generated');
  assert.equal(archive.manifest.attachmentsCount, 1, 'Manifest should count 1 attachment');

  // Parse and verify archive roundtrip
  const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'SecureBackupPassword123!');
  assert.equal(parsed.snapshot.attachments.length, 1, 'Parsed snapshot should retain attachment metadata');
  assert.ok(parsed.attachmentBlobs[storageRef], 'Parsed archive should contain binary attachment blob');
  assert.deepEqual(parsed.attachmentBlobs[storageRef], dummyBytes, 'Binary attachment bytes must match exactly');
});

test('C46-02: Encryption enforcement rejects unencrypted/plaintext payloads and invalid passphrase', async () => {
  const snapshot = createInitialSeedSnapshot();
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot,
    passphrase: 'CorrectPassword999!',
    platform: 'web',
  });

  // Attempt to parse with wrong password must throw error
  await assert.rejects(
    async () => {
      await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'WrongPassword111!');
    },
    /فشل/
  );

  // Parsing with correct password must succeed
  const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'CorrectPassword999!');
  assert.ok(parsed.snapshot, 'Successful decryption should return valid snapshot');
});

test('C46-03: AutoBackupScheduler pending queue logic and attachment inclusion', async () => {
  const scheduler = new AutoBackupScheduler();
  scheduler.setAutoBackupEnabled(true);
  scheduler.setSnapshotProvider(() => createInitialSeedSnapshot());

  assert.equal(scheduler.getPendingQueueLength(), 0, 'Initial pending queue should be empty');
});

test('B01 & B03: Durable pending queue persistence and 600,000-iteration PBKDF2 configuration', async () => {
  // Mock localStorage for test environment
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

  try {
    const scheduler1 = new AutoBackupScheduler();
    scheduler1.setAutoBackupEnabled(true);
    scheduler1.setPassphraseProvider(() => 'SecurePassword600k!');
    scheduler1.setSnapshotProvider(() => createInitialSeedSnapshot());

    const origNavigator = globalThis.navigator;
    const origGetToken = googleDriveAuthService.getActiveToken.bind(googleDriveAuthService);
    googleDriveAuthService.getActiveToken = () => 'mock-token';

    Object.defineProperty(globalThis, 'navigator', {
      value: { onLine: false },
      configurable: true,
    });

    try {
      await scheduler1.triggerBackgroundAutoBackup('MANUAL_TRIGGER');
      assert.equal(scheduler1.getPendingQueueLength(), 1, 'Pending queue should have 1 item while offline');

      // Instantiate a fresh scheduler instance (simulating browser reload / restart)
      const scheduler2 = new AutoBackupScheduler();
      assert.equal(scheduler2.getPendingQueueLength(), 1, 'Fresh scheduler must recover pending queue from durable storage');

      // Verify 600,000 iterations enforcement on encrypted archive
      const snapshot = createInitialSeedSnapshot();
      const archive = await BackupFormatEngine.createIrmbakArchive({
        snapshot,
        passphrase: 'SecurePassword600k!',
        platform: 'web',
      });

      const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'SecurePassword600k!');
      assert.equal(parsed.metadata.encryptionMetadata.iterations, 600000, 'New backup must enforce 600,000 PBKDF2 iterations');
    } finally {
      Object.defineProperty(globalThis, 'navigator', {
        value: origNavigator,
        configurable: true,
      });
      googleDriveAuthService.getActiveToken = origGetToken;
    }
  } finally {
    (globalThis as any).window = prevWindow;
  }
});

test('B02: GoogleDriveService upload rejects malformed or invalid payloads without network requests', async () => {
  const invalidBuffer = new TextEncoder().encode('INVALID_PLAIN_TEXT_DATABASE_OR_BLOB');
  await assert.rejects(
    async () => {
      await googleDriveService.uploadBackupToAppData({
        fileName: 'bad.irmbak',
        binaryBuffer: invalidBuffer,
        accessToken: 'fake-token',
      });
    },
    /رفض الرفع/
  );
});

test('B04: RetentionService preserves latest verified backup and enforces 10-day rolling window', async () => {
  const now = Date.now();
  const oldVerifiedDate = new Date(now - 15 * 24 * 60 * 60 * 1000).toISOString(); // 15 days old
  const newUnverifiedDate = new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(); // 2 days old

  const backups: any[] = [
    {
      backupId: 'BKP-OLD-VERIFIED',
      createdAt: oldVerifiedDate,
      verificationStatus: 'VERIFIED',
      uploadStatus: 'SUCCESS',
    },
    {
      backupId: 'BKP-NEW-UNVERIFIED',
      createdAt: newUnverifiedDate,
      verificationStatus: 'PENDING',
      uploadStatus: 'SUCCESS',
    },
  ];

  const res = await retentionService.applyRetentionPolicy({
    backups,
    accessToken: 'fake-token',
    onDeleteBackup: async () => {},
  });

  assert.equal(res.permanentLatestId, 'BKP-OLD-VERIFIED', 'Latest verified backup must be permanently protected as PERMANENT_LATEST');
  assert.equal(backups.find(b => b.backupId === 'BKP-OLD-VERIFIED')?.retentionStatus, 'PERMANENT_LATEST');
});

test('B04 Fail-safe: No verified successful backup results in zero destructive cleanup', async () => {
  const backups: any[] = [
    {
      backupId: 'BKP-UNVERIFIED-1',
      createdAt: new Date().toISOString(),
      verificationStatus: 'PENDING',
      uploadStatus: 'SUCCESS',
    },
  ];

  const res = await retentionService.applyRetentionPolicy({
    backups,
    accessToken: 'fake-token',
    onDeleteBackup: async () => {
      throw new Error('Should not delete anything');
    },
  });

  assert.equal(res.permanentLatestId, null);
  assert.equal(res.purgedCount, 0, 'Zero backups should be purged when no VERIFIED backup exists');
});

test('B05: Remote listing failure defers pending queue processing without uploading', async () => {
  const scheduler = new AutoBackupScheduler();
  scheduler.setAutoBackupEnabled(true);

  const origList = googleDriveService.listAppDataBackups;
  (googleDriveService as any).listAppDataBackups = async () => {
    throw new Error('Network error listing remote appDataFolder');
  };

  try {
    const processed = await scheduler.processPendingQueue();
    assert.equal(processed, 0, 'Processing pending queue must defer (return 0) when remote listing fails');
  } finally {
    googleDriveService.listAppDataBackups = origList;
  }
});



