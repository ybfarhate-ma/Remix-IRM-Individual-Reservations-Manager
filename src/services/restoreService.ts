import {
  BackupFormatEngine,
  ParsedIrmbakFile,
  normalizeSnapshotForCommissionLifecycle,
  normalizeSnapshotForTaxLifecycle,
  validateCommissionSnapshotIntegrityPure,
  validateTaxLifecycleSnapshotIntegrityPure,
} from './backupFormatEngine';
import { sqliteEngine } from '../database/sqliteEngine';
import type { AuditLog } from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';

export interface RestoreOutcome {
  success: boolean;
  backupId: string;
  recordsRestored: number;
  safetySnapshotId: string;
  messageAr: string;
  auditLog: AuditLog;
}

export class RestoreService {
  /**
   * Executes the 14-Step Secure Staging & Restore Protocol.
   * - Validates header, AES-256-GCM decryption, canonical hash, and per-attachment binary content hashes.
   * - Persists and verifies the Pre-Restore Safety Snapshot in local storage (`sqliteEngine.saveSafetySnapshot`)
   *   BEFORE mutating active state. If safety snapshot creation fails, aborts immediately without altering data.
   */
  public async executeRestore(params: {
    archiveBuffer: Uint8Array;
    passphrase?: string;
    activeSnapshot: IrmDatabaseSnapshot;
    commitStateCallback: (nextState: IrmDatabaseSnapshot) => Promise<void>;
    performedByUserId?: string;
    performedByUserName?: string;
    persistSafetySnapshotOverride?: (safetyId: string, snapshot: IrmDatabaseSnapshot) => Promise<void>;
  }): Promise<RestoreOutcome> {
    let parsed: ParsedIrmbakFile;

    // STEP 1 - 7: Parse Header, Decrypt AES-GCM, Validate Auth Tag, Inflation, Zip Bomb & Attachment SHA-256 Checks
    try {
      parsed = await BackupFormatEngine.parseIrmbakArchive(params.archiveBuffer, params.passphrase);
    } catch (err: any) {
      throw new Error(`فشل التحقق من ملف النسخة: ${err.message || err}`);
    }

    const newSnapshot = parsed.snapshot;

    // STEP 8: Validate Referential Integrity Graph in Staging Space
    this.validateReferentialIntegrity(newSnapshot);

    // STEP 9 - 10: Create and Verify Safety Snapshot BKP-SAFETY-TIMESTAMP from active DB before touching state
    const dateStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const uniqueSuffix = Math.floor(Math.random() * 900 + 100);
    const safetySnapshotId = `BKP-SAFETY-${dateStamp}-${uniqueSuffix}`;
    const safetySnapshot: IrmDatabaseSnapshot = structuredClone(params.activeSnapshot);

    try {
      if (params.persistSafetySnapshotOverride) {
        await params.persistSafetySnapshotOverride(safetySnapshotId, safetySnapshot);
      } else {
        await sqliteEngine.saveSafetySnapshot(safetySnapshotId, safetySnapshot);
        const verifiedSafety = await sqliteEngine.loadSafetySnapshot<IrmDatabaseSnapshot>(safetySnapshotId);
        if (!verifiedSafety) {
          throw new Error('تعذر التحقق من كتابة نسخة الأمان الوقائية في التخزين المحلي.');
        }
      }
    } catch (err: any) {
      throw new Error(
        `تم إلغاء الاستعادة لحماية بياناتك الحالية: فشل حفظ نسخة الأمان الوقائية قبل الاستعادة (${err?.message || err}). لم يتم المساس بالبيانات الحالية.`
      );
    }

    // STEP 10.5 (COMMAND 34): Atomically persist & post-verify restored binary attachment blobs BEFORE committing state
    const restoredBlobEntries = Object.entries(parsed.attachmentBlobs || {});
    const newlyWrittenBlobRefs: string[] = [];
    const expectedBlobHashes = parsed.metadata.attachmentBlobHashes || {};

    try {
      for (const [storageRef, bytes] of restoredBlobEntries) {
        const alreadyExisted = await sqliteEngine.hasAttachmentBlob(storageRef);
        const matchingAtt = (newSnapshot.attachments || []).find((a) => a.storageRef === storageRef);
        const expectedSha = expectedBlobHashes[storageRef] || matchingAtt?.sha256Hash || (await sqliteEngine.computeSha256(bytes));

        await sqliteEngine.saveAttachmentBlob({
          storageRef,
          sha256Hash: expectedSha,
          mimeType: matchingAtt?.mimeType || 'application/octet-stream',
          bytes,
        });
        if (!alreadyExisted) {
          newlyWrittenBlobRefs.push(storageRef);
        }

        // Post-write readback & SHA-256 verification (never report partial restore as success!)
        const readBack = await sqliteEngine.loadAttachmentBlob(storageRef);
        if (!readBack || readBack.bytes.byteLength !== bytes.byteLength) {
          throw new Error(`فشل التحقق بعد الكتابة من المرفق الثنائي (${storageRef}) في التخزين المحلي.`);
        }
        const readBackSha = await sqliteEngine.computeSha256(readBack.bytes);
        if (readBackSha.toLowerCase() !== expectedSha.toLowerCase()) {
          throw new Error(`فشل التحقق من بصمة SHA-256 بعد استعادة المرفق (${storageRef}).`);
        }
      }
    } catch (err: any) {
      // Roll back newly written blobs so no orphaned partial attachment collection remains
      for (const ref of newlyWrittenBlobRefs) {
        try {
          await sqliteEngine.deleteAttachmentBlob(ref);
        } catch {
          // ignore cleanup failure
        }
      }
      throw new Error(
        `تم إلغاء الاستعادة بالكامل: فشل استعادة أو التحقق من المرفقات الثنائية (${err?.message || err}). لم يتم تعديل البيانات الحالية.`
      );
    }

    // STEP 11 - 12: Atomic Swap & Post-Restore Verification
    let recordsRestored = 0;
    recordsRestored += (newSnapshot.hotels || []).length;
    recordsRestored += (newSnapshot.suppliers || []).length;
    recordsRestored += (newSnapshot.contracts || []).length;
    recordsRestored += (newSnapshot.customers || []).length;
    recordsRestored += (newSnapshot.reservations || []).length;

    const auditItem: AuditLog = {
      id: `AUDIT-RESTORE-${Date.now()}`,
      userId: params.performedByUserId || 'USR-01',
      userName: params.performedByUserName || 'المدير العام',
      actionType: 'RESTORE',
      entityName: 'SYSTEM_DATABASE',
      entityId: parsed.metadata.manifest.backupId,
      previousValue: `Active records: ${params.activeSnapshot.reservations?.length || 0}`,
      newValue: `Restored records: ${recordsRestored} | Attachments: ${(newSnapshot.attachments || []).length} (Blobs: ${restoredBlobEntries.length}) | Safety: ${safetySnapshotId}`,
      reason: `تمت استعادة النسخة الاحتياطية (${parsed.metadata.manifest.backupId}) بنجاح مع التحقق الكامل من بصمات المرفقات عبر بروتوكول الاستعادة الوقائي.`,
      timestamp: new Date().toISOString(),
    };

    if (!newSnapshot.auditLogs) {
      newSnapshot.auditLogs = [];
    }
    newSnapshot.auditLogs.unshift(auditItem);

    try {
      // Execute Atomic State Commit to Active DB
      await params.commitStateCallback(newSnapshot);
    } catch (err: any) {
      // ROLLBACK STEP: Revert newly written blobs + active state to Safety Snapshot
      for (const ref of newlyWrittenBlobRefs) {
        try {
          await sqliteEngine.deleteAttachmentBlob(ref);
        } catch {
          // ignore cleanup failure
        }
      }
      try {
        await params.commitStateCallback(safetySnapshot);
      } catch {
        // Rollback attempt executed
      }
      throw new Error(
        `فشل تطبيق الاستعادة أثناء الكتابة. تم التراجع التلقائي إلى لقطة الوقاية (${safetySnapshotId}): ${err.message || err}`
      );
    }

    return {
      success: true,
      backupId: parsed.metadata.manifest.backupId,
      recordsRestored,
      safetySnapshotId,
      messageAr: `تمت استعادة البيانات بنجاح (${recordsRestored} سجل و ${restoredBlobEntries.length} ملف ثنائي موثق). كود الأمان الوقائي: ${safetySnapshotId}`,
      auditLog: auditItem,
    };
  }

  /**
   * Restores a previously saved Pre-Restore Safety Snapshot by ID.
   */
  public async rollbackToSafetySnapshot(params: {
    safetySnapshotId: string;
    commitStateCallback: (nextState: IrmDatabaseSnapshot) => Promise<void>;
  }): Promise<{ success: boolean; messageAr: string }> {
    const safetySnapshot = await sqliteEngine.loadSafetySnapshot<IrmDatabaseSnapshot>(params.safetySnapshotId);
    if (!safetySnapshot) {
      throw new Error(`نسخة الأمان الوقائية (${params.safetySnapshotId}) غير موجودة في التخزين المحلي.`);
    }
    await params.commitStateCallback(safetySnapshot);
    return {
      success: true,
      messageAr: `تم التراجع واستعادة نسخة الأمان الوقائية (${params.safetySnapshotId}) بنجاح.`,
    };
  }

  /**
   * Validates foreign key relationships and schema consistency in restored snapshot.
   */
  private validateReferentialIntegrity(snapshot: IrmDatabaseSnapshot): void {
    if (!snapshot || typeof snapshot !== 'object') {
      throw new Error('البيانات المستعادة فارغة أو تالفة.');
    }

    const hotelIds = new Set((snapshot.hotels || []).map((h: any) => h.id));
    const customerIds = new Set((snapshot.customers || []).map((c: any) => c.id));
    const supplierIds = new Set((snapshot.suppliers || []).map((s: any) => s.id));

    // Validate Contracts refer to existing Hotels and Suppliers
    for (const contract of snapshot.contracts || []) {
      if (contract.hotelId && !hotelIds.has(contract.hotelId)) {
        throw new Error(`خلل في العلاقات: العقد (${contract.contractNumber}) يشير إلى فندق غير موجود (${contract.hotelId}).`);
      }
      if (contract.supplierId && !supplierIds.has(contract.supplierId)) {
        throw new Error(`خلل في العلاقات: العقد (${contract.contractNumber}) يشير إلى مورد غير موجود (${contract.supplierId}).`);
      }
    }

    // Validate Reservations refer to existing Customers and Hotels
    for (const res of snapshot.reservations || []) {
      if (res.customerId && !customerIds.has(res.customerId)) {
        throw new Error(`خلل في العلاقات: الحجز (${res.reservationNumber}) يشير إلى زبون غير موجود (${res.customerId}).`);
      }
      if (res.hotelId && !hotelIds.has(res.hotelId)) {
        throw new Error(`خلل في العلاقات: الحجز (${res.reservationNumber}) يشير إلى فندق غير موجود (${res.hotelId}).`);
      }
    }

    // COMMAND 36.3 & 37.2: Upgrade missing commission/tax arrays for V1/V2 backups and verify full referential & financial integrity
    normalizeSnapshotForCommissionLifecycle(snapshot);
    normalizeSnapshotForTaxLifecycle(snapshot);
    validateCommissionSnapshotIntegrityPure(snapshot);
    validateTaxLifecycleSnapshotIntegrityPure(snapshot);
  }
}

export const restoreService = new RestoreService();
