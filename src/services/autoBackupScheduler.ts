import {
  BackupFormatEngine,
  IrmbakManifest,
  type ArchiveVerificationProof,
} from './backupFormatEngine';
import { googleDriveService } from './googleDriveService';
import { googleDriveAuthService } from './googleDriveAuthService';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { sqliteEngine } from '../database/sqliteEngine';

const QUEUE_META_STORAGE_KEY = 'irm_pending_backup_queue_meta';

export interface PendingBackupQueueItem {
  id: string;
  createdAt: string;
  fileName: string;
  binaryBuffer?: Uint8Array;
  manifest: IrmbakManifest;
  verificationProof?: ArchiveVerificationProof;
  attempts: number;
  lastErrorAr?: string;
}

interface PersistedPendingBackupQueueRecord {
  id: string;
  createdAt: string;
  fileName: string;
  manifest: IrmbakManifest;
  verificationProof?: ArchiveVerificationProof;
  attempts: number;
  lastErrorAr?: string;
}

export class AutoBackupScheduler {
  private isDirty = false;
  private mutationVersion = 0;
  private lastUploadedCanonicalHash = '';
  private idleTimer: any = null;
  private pendingQueue: PendingBackupQueueItem[] = [];
  private isRunning = false;
  private operationChain: Promise<void> = Promise.resolve();
  private hydrationPromise: Promise<void> | null = null;
  private autoBackupEnabled = false;
  private passphraseProvider: (() => string | undefined) | null = null;
  private snapshotProvider: (() => IrmDatabaseSnapshot | null) | null = null;
  private queueStorageKey: string;

  constructor(queueStorageKey: string = QUEUE_META_STORAGE_KEY) {
    this.queueStorageKey = queueStorageKey;
    this.loadPendingQueueSync();
    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        void this.processPendingQueue();
      });
      window.addEventListener('beforeunload', () => this.handleSessionEnd());
    }
  }

  private async runSerialized<T>(fn: () => Promise<T>): Promise<T> {
    let release!: () => void;
    const prev = this.operationChain;
    this.operationChain = new Promise<void>((resolve) => {
      release = resolve;
    });
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  }

  private toPersistedRecords(items: PendingBackupQueueItem[]): PersistedPendingBackupQueueRecord[] {
    return items.map((item) => ({
      id: item.id,
      createdAt: item.createdAt,
      fileName: item.fileName || item.manifest?.databaseFileName || `IRM_Pro_Backup_${item.id}.irmbak`,
      manifest: structuredClone(item.manifest),
      verificationProof: item.verificationProof ? structuredClone(item.verificationProof) : undefined,
      attempts: item.attempts || 0,
      lastErrorAr: item.lastErrorAr,
    }));
  }

  private loadPendingQueueSync(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const raw = window.localStorage.getItem(this.queueStorageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          this.pendingQueue = parsed.map((item: any) => ({
            id: String(item.id),
            createdAt: String(item.createdAt || new Date().toISOString()),
            fileName: String(
              item.fileName ||
                item.manifest?.databaseFileName ||
                `IRM_Pro_Backup_${item.id}.irmbak`
            ),
            manifest: item.manifest,
            verificationProof: item.verificationProof,
            attempts: Number(item.attempts || 0),
            lastErrorAr: item.lastErrorAr,
          }));
        }
      }
    } catch {
      // Malformed queue metadata will be reconciled on async hydration from durable sqliteEngine
    }
  }

  private async ensureHydrated(): Promise<void> {
    if (!this.hydrationPromise) {
      this.hydrationPromise = (async () => {
        try {
          const durableRecords =
            await sqliteEngine.loadPendingBackupQueueState<PersistedPendingBackupQueueRecord>(
              this.queueStorageKey
            );
          if (durableRecords.length > 0 && this.pendingQueue.length === 0) {
            this.pendingQueue = durableRecords.map((rec) => ({
              id: rec.id,
              createdAt: rec.createdAt,
              fileName: rec.fileName || rec.manifest?.databaseFileName || `IRM_Pro_Backup_${rec.id}.irmbak`,
              manifest: rec.manifest,
              verificationProof: rec.verificationProof,
              attempts: rec.attempts || 0,
              lastErrorAr: rec.lastErrorAr,
            }));
          } else if (this.pendingQueue.length > 0 && durableRecords.length === 0) {
            // Migrate legacy localStorage-only metadata into durable IndexedDB/SQLite storage
            await sqliteEngine.savePendingBackupQueueState(
              this.queueStorageKey,
              this.toPersistedRecords(this.pendingQueue)
            );
          }
        } catch {
          // Propagate errors during explicit write operations; initial best-effort read preserves sync items
        }
      })();
    }
    await this.hydrationPromise;
  }

  public async ensureQueueHydrated(): Promise<PendingBackupQueueItem[]> {
    await this.ensureHydrated();
    return structuredClone(this.pendingQueue);
  }

  private async savePendingQueueDurable(): Promise<void> {
    const records = this.toPersistedRecords(this.pendingQueue);
    await sqliteEngine.savePendingBackupQueueState(this.queueStorageKey, records);

    if (typeof window !== 'undefined' && window.localStorage) {
      try {
        window.localStorage.setItem(this.queueStorageKey, JSON.stringify(records));
      } catch (err: any) {
        throw new Error(
          `فشل حفظ حالة طابور النسخ الاحتياطي المعلق (امتلاء سعة التخزين المحلي): ${err?.message || err}`
        );
      }
    }
  }

  public setAutoBackupEnabled(enabled: boolean): void {
    this.autoBackupEnabled = enabled;
  }

  public setPassphraseProvider(provider: () => string | undefined): void {
    this.passphraseProvider = provider;
  }

  public setSnapshotProvider(provider: () => IrmDatabaseSnapshot | null): void {
    this.snapshotProvider = provider;
  }

  /**
   * Called by IrmRepository whenever local state mutates.
   */
  public notifyDataMutation(): void {
    this.isDirty = true;
    this.mutationVersion++;

    if (!this.autoBackupEnabled) return;

    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
    }

    this.idleTimer = setTimeout(() => {
      void this.triggerBackgroundAutoBackup('DEBOUNCE_IDLE');
    }, 5 * 60 * 1000); // 5 minutes idle
  }

  /**
   * Session-End Handler for beforeunload or tab close.
   */
  public handleSessionEnd(): void {
    if (this.isDirty && this.autoBackupEnabled) {
      void this.triggerBackgroundAutoBackup('SESSION_END');
    }
  }

  /**
   * Triggers a background auto-backup if dirty state exists and Google Drive is connected.
   * FINAL-01: Strictly refuses to generate an automatic plaintext backup when passphrase is missing.
   */
  public async triggerBackgroundAutoBackup(
    triggerReason: 'DEBOUNCE_IDLE' | 'SESSION_END' | 'MANUAL_TRIGGER',
    snapshotFetcher?: () => IrmDatabaseSnapshot
  ): Promise<{ success: boolean; skipped: boolean; manifest?: IrmbakManifest; errorAr?: string }> {
    if (this.isRunning) {
      return { success: false, skipped: true, errorAr: 'عملية نسخ أخرى قيد التنفيذ حالياً.' };
    }

    if (!this.isDirty && triggerReason !== 'MANUAL_TRIGGER') {
      return { success: true, skipped: true };
    }

    const accessToken = googleDriveAuthService.getActiveToken();
    if (!accessToken) {
      return { success: false, skipped: true, errorAr: 'حساب Google Drive غير مرتبط.' };
    }

    const passphrase = this.passphraseProvider ? this.passphraseProvider()?.trim() : undefined;
    if (!passphrase) {
      return {
        success: false,
        skipped: true,
        errorAr: 'تم تعليق النسخ التلقائي: يجب توفر كلمة مرور التشفير ولا يُسمح بإنشاء نسخة تلقائية غير مشفرة.',
      };
    }

    return await this.runSerialized(async () => {
      if (this.isRunning) {
        return { success: false, skipped: true, errorAr: 'عملية نسخ أخرى قيد التنفيذ حالياً.' };
      }
      this.isRunning = true;

      try {
        await this.ensureHydrated();

        const activeSnapshot = snapshotFetcher
          ? snapshotFetcher()
          : this.snapshotProvider
            ? this.snapshotProvider()
            : null;
        if (!activeSnapshot) {
          throw new Error('تعذر جلب لقطة قاعدة البيانات الحالية (تتطلب جلسة مستخدم مصادق عليها).');
        }

        const snapshotCopy: IrmDatabaseSnapshot = JSON.parse(JSON.stringify(activeSnapshot));

        const attachmentBlobs: Record<string, Uint8Array> = {};
        for (const att of snapshotCopy.attachments || []) {
          if (att.hasBinaryContent && att.storageRef && att.status !== 'DELETED') {
            const stored = await sqliteEngine.loadAttachmentBlob(att.storageRef);
            if (stored && stored.bytes.byteLength > 0) {
              attachmentBlobs[att.storageRef] = stored.bytes;
            }
          }
        }

        // STEP 1: Create and cryptographically verify the encrypted archive (AES-256-GCM + SHA-256 + proof)
        const archive = await BackupFormatEngine.createIrmbakArchive({
          snapshot: snapshotCopy,
          attachmentBlobs,
          passphrase,
          platform: sqliteEngine.isNativePlatformActive() ? 'android' : 'web',
        });

        const localVerification = await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
          binaryBuffer: archive.binaryBuffer,
          passphrase,
          verificationProof: archive.verificationProof,
          expectedSha256: archive.manifest.sha256Checksum,
          manifestJson: JSON.stringify(archive.manifest),
        });
        archive.manifest.sha256Checksum = localVerification.actualSha256;
        archive.verificationProof = localVerification.verificationProof;

        if (archive.canonicalHash === this.lastUploadedCanonicalHash && triggerReason !== 'MANUAL_TRIGGER') {
          this.isDirty = false;
          return { success: true, skipped: true };
        }

        const fileName =
          archive.manifest.databaseFileName || `IRM_Pro_Backup_${archive.manifest.backupId}.irmbak`;
        archive.manifest.databaseFileName = fileName;

        // STEP 2: Persist the actual encrypted archive locally BEFORE any network request
        await sqliteEngine.saveLocalBackupArchive({
          backupId: archive.manifest.backupId,
          archiveBytes: archive.binaryBuffer,
          sha256Checksum: localVerification.actualSha256,
          createdAt: archive.manifest.createdAt,
        });

        // STEP 3: Persist the pending job durably BEFORE any network request
        archive.manifest.destination = 'GOOGLE_DRIVE_APPDATA';
        archive.manifest.uploadStatus = 'PENDING';
        archive.manifest.verificationStatus = 'VERIFIED';
        archive.manifest.retentionStatus = 'RETAINED';

        const pendingItem: PendingBackupQueueItem = {
          id: archive.manifest.backupId,
          createdAt: archive.manifest.createdAt,
          fileName,
          manifest: structuredClone(archive.manifest),
          verificationProof: localVerification.verificationProof,
          attempts: 0,
        };
        this.pendingQueue.push(pendingItem);
        try {
          await this.savePendingQueueDurable();
        } catch (queuePersistErr) {
          this.pendingQueue = this.pendingQueue.filter((i) => i.id !== pendingItem.id);
          throw queuePersistErr;
        }

        const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
        if (!isOnline) {
          this.isDirty = false;
          return {
            success: true,
            skipped: false,
            manifest: archive.manifest,
            errorAr: 'تم حفظ النسخة المشفرة محلياً وسيتم رفعها تلقائياً عند استعادة الاتصال بالإنترنت.',
          };
        }

        // STEP 4: Attempt network upload ONLY AFTER local archive & pending job are durably persisted
        let uploadRes: Awaited<ReturnType<typeof googleDriveService.uploadBackupToAppData>>;
        try {
          uploadRes = await googleDriveService.uploadBackupToAppData({
            fileName,
            binaryBuffer: archive.binaryBuffer,
            accessToken,
            passphrase,
            verificationProof: localVerification.verificationProof,
            manifestJson: JSON.stringify(archive.manifest, null, 2),
            expectedSha256: localVerification.actualSha256,
          });
        } catch (uploadErr: any) {
          const reason = uploadErr?.message || String(uploadErr);
          pendingItem.attempts++;
          pendingItem.manifest.uploadStatus = 'FAILED';
          pendingItem.manifest.verificationStatus = 'PENDING_VERIFICATION';
          pendingItem.manifest.retentionStatus = 'RETAINED';
          pendingItem.lastErrorAr = reason;

          archive.manifest.uploadStatus = 'FAILED';
          archive.manifest.verificationStatus = 'PENDING_VERIFICATION';
          archive.manifest.retentionStatus = 'RETAINED';

          try {
            await this.savePendingQueueDurable();
          } catch {
            // Keep pending job in memory and encrypted archive in sqliteEngine
          }

          return {
            success: false,
            skipped: false,
            manifest: archive.manifest,
            errorAr: `تعذر الرفع السحابي (${reason})؛ تم الاحتفاظ بالأرشيف المشفر محلياً وإبقاء المهمة معلقة للمحاولة لاحقاً.`,
          };
        }

        archive.manifest.googleDriveFileId = uploadRes.fileId;
        archive.manifest.googleDriveManifestFileId = uploadRes.manifestFileId;
        archive.manifest.destination = 'GOOGLE_DRIVE_APPDATA';
        pendingItem.manifest.googleDriveFileId = uploadRes.fileId;
        pendingItem.manifest.googleDriveManifestFileId = uploadRes.manifestFileId;

        // STEP 5: Verify remote content integrity strictly before marking completion or cleaning up local archive
        const isRemoteContentVerified = Boolean(
          uploadRes.fileId &&
            uploadRes.remoteVerified &&
            uploadRes.verificationStatus === 'VERIFIED' &&
            uploadRes.verifiedSha256.toLowerCase() === localVerification.actualSha256.toLowerCase()
        );

        if (!isRemoteContentVerified) {
          const reason =
            uploadRes.failureReasonAr || 'تعذر تأكيد تطابق الملف السحابي مع الأرشيف المحلي.';
          pendingItem.attempts++;
          pendingItem.manifest.uploadStatus = 'FAILED';
          pendingItem.manifest.verificationStatus = 'PENDING_VERIFICATION';
          pendingItem.manifest.retentionStatus = 'RETAINED';
          pendingItem.lastErrorAr = reason;

          archive.manifest.uploadStatus = 'FAILED';
          archive.manifest.verificationStatus = 'PENDING_VERIFICATION';
          archive.manifest.retentionStatus = 'RETAINED';

          try {
            await this.savePendingQueueDurable();
          } catch {
            // Preserve local archive and pending job
          }

          return {
            success: false,
            skipped: false,
            manifest: archive.manifest,
            errorAr:
              uploadRes.failureReasonAr ||
              'تم رفع الملف ولكن تعذر التحقق السحابي من سلامته؛ تم الاحتفاظ بالنسخة المحلية وإبقاء المهمة معلقة.',
          };
        }

        // STEP 6: Persist successful completion durably BEFORE cleaning up temporary local archive
        archive.manifest.uploadStatus = 'SUCCESS';
        archive.manifest.verificationStatus = 'VERIFIED';
        archive.manifest.retentionStatus = 'PERMANENT_LATEST';

        const prevQueue = this.pendingQueue;
        this.pendingQueue = this.pendingQueue.filter((i) => i.id !== pendingItem.id);
        try {
          await this.savePendingQueueDurable();
        } catch (completeErr) {
          this.pendingQueue = prevQueue;
          throw completeErr;
        }

        // STEP 7: Only NOW permit temporary queued archive cleanup
        await sqliteEngine.deleteLocalBackupArchive(archive.manifest.backupId);

        this.lastUploadedCanonicalHash = archive.canonicalHash;
        this.isDirty = false;

        return {
          success: true,
          skipped: false,
          manifest: archive.manifest,
        };
      } catch (err: any) {
        return {
          success: false,
          skipped: false,
          errorAr: `فشل النسخ التلقائي: ${err.message || err}`,
        };
      } finally {
        this.isRunning = false;
      }
    });
  }

  /**
   * Processes offline queue items when network connection is restored.
   * Uses serialized coordination lock, cryptographic verification, real remote verification,
   * and durable queue completion BEFORE removing local archive blobs.
   */
  public async processPendingQueue(): Promise<number> {
    return await this.runSerialized(async () => {
      await this.ensureHydrated();
      if (this.pendingQueue.length === 0) return 0;

      const accessToken = googleDriveAuthService.getActiveToken();
      if (!accessToken) return 0;

      const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;
      if (!isOnline) return 0;

      let remoteFiles: Awaited<ReturnType<typeof googleDriveService.listAppDataBackups>> = [];
      try {
        remoteFiles = await googleDriveService.listAppDataBackups(accessToken);
      } catch {
        // Defer queue processing safely when remote listing fails
        return 0;
      }

      let processedCount = 0;
      const itemsToProcess = [...this.pendingQueue];
      const livePassphrase = this.passphraseProvider ? this.passphraseProvider()?.trim() : undefined;

      for (const item of itemsToProcess) {
        try {
          const loaded = await sqliteEngine.loadLocalBackupArchive(item.id);
          const buf = loaded?.archiveBytes && loaded.archiveBytes.byteLength > 0 ? loaded.archiveBytes : item.binaryBuffer;

          const fileName =
            item.fileName || item.manifest?.databaseFileName || `IRM_Pro_Backup_${item.id}.irmbak`;

          if (!buf || buf.byteLength === 0) {
            throw new Error('تعذر العثور على أرشيف النسخة الاحتياطية في التخزين المحلي.');
          }

          const localVerification = await BackupFormatEngine.validateEncryptedArchiveForCloudUpload({
            binaryBuffer: buf,
            passphrase: livePassphrase,
            verificationProof: item.verificationProof,
            expectedSha256: item.manifest.sha256Checksum,
            manifestJson: JSON.stringify(item.manifest),
          });
          item.verificationProof = localVerification.verificationProof;

          const existingRemote = remoteFiles.find((f) => f.name === fileName);
          if (existingRemote) {
            const remoteCheck = await googleDriveService.verifyRemoteBackupIntegrity({
              fileId: existingRemote.id,
              expectedFileName: fileName,
              expectedSha256: localVerification.actualSha256,
              expectedSizeBytes: buf.byteLength,
              accessToken,
              initialMetadata: existingRemote,
            });

            if (!remoteCheck.verified) {
              item.attempts++;
              item.manifest.verificationStatus = 'PENDING_VERIFICATION';
              item.lastErrorAr = remoteCheck.reasonAr;
              await this.savePendingQueueDurable();
              continue;
            }

            // Persist durable queue completion BEFORE removing local archive
            const prevQueue = this.pendingQueue;
            this.pendingQueue = this.pendingQueue.filter((i) => i.id !== item.id);
            try {
              await this.savePendingQueueDurable();
            } catch (completeErr) {
              this.pendingQueue = prevQueue;
              throw completeErr;
            }
            await sqliteEngine.deleteLocalBackupArchive(item.id);
            processedCount++;
            continue;
          }

          const uploadRes = await googleDriveService.uploadBackupToAppData({
            fileName,
            binaryBuffer: buf,
            accessToken,
            passphrase: livePassphrase,
            verificationProof: localVerification.verificationProof,
            manifestJson: JSON.stringify(item.manifest, null, 2),
            expectedSha256: localVerification.actualSha256,
          });

          if (
            !uploadRes.fileId ||
            !uploadRes.remoteVerified ||
            uploadRes.verificationStatus !== 'VERIFIED' ||
            uploadRes.verifiedSha256.toLowerCase() !== localVerification.actualSha256.toLowerCase()
          ) {
            item.attempts++;
            item.manifest.verificationStatus = 'PENDING_VERIFICATION';
            item.manifest.googleDriveFileId = uploadRes.fileId;
            item.lastErrorAr = uploadRes.failureReasonAr;
            await this.savePendingQueueDurable();
            continue;
          }

          // Persist durable completion state BEFORE removing temporary local queued archive
          const prevQueue = this.pendingQueue;
          this.pendingQueue = this.pendingQueue.filter((i) => i.id !== item.id);
          try {
            await this.savePendingQueueDurable();
          } catch (completeErr) {
            this.pendingQueue = prevQueue;
            throw completeErr;
          }
          await sqliteEngine.deleteLocalBackupArchive(item.id);
          processedCount++;
        } catch (err: any) {
          item.attempts++;
          item.manifest.verificationStatus = 'PENDING_VERIFICATION';
          item.lastErrorAr = err?.message || String(err);
          try {
            await this.savePendingQueueDurable();
          } catch {
            // Preserve in-memory queue state and local archive if durable write fails
          }
        }
      }

      return processedCount;
    });
  }

  public getPendingQueueLength(): number {
    return this.pendingQueue.length;
  }

  public getPendingQueueItems(): PendingBackupQueueItem[] {
    return structuredClone(this.pendingQueue);
  }

  public getPendingVerificationCount(): number {
    return this.pendingQueue.filter(
      (i) => (i.manifest as any)?.verificationStatus === 'PENDING_VERIFICATION'
    ).length;
  }
}

export const autoBackupScheduler = new AutoBackupScheduler();
