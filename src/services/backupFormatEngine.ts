import { deflateSync, inflateSync } from 'fflate';
import { CryptoUtils } from '../utils/cryptoUtils';
import { sqliteEngine } from '../database/sqliteEngine';
import type { BackupManifest, BackupUploadStatus, BackupVerificationStatus, BackupRetentionStatus } from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { doTaxPeriodCurrencyScopesOverlap } from './taxAndFeeEngine';
import {
  normalizeSnapshotForDualRolePartners,
  validateDualRolePartnersSnapshotIntegrityPure,
} from './dualRolePartnerEngine';

export interface FixedPrimaryHeader {
  magicBytes: string;
  headerLength: number;
  formatVersion: number;
  isCompressed: boolean;
  isEncrypted: boolean;
}

export interface IrmbakEncryptionMetadata {
  isEncrypted: boolean;
  algorithm: 'AES-256-GCM';
  kdf: 'PBKDF2WithHmacSHA256';
  iterations: number;
  saltHex: string;
  ivHex: string;
  authTagHex: string;
}

export interface IrmbakManifest {
  backupId: string;
  appName: string;
  appVersion: string;
  createdAt: string;
  sourcePlatform: 'web' | 'android' | 'ios';
  tablesCount: number;
  recordsCount: number;
  canonicalDataHash: string;
  attachmentsCount: number;
  totalSizeBytes: number;
  databaseFileName?: string;
  sha256Checksum?: string;
  sizeBytes?: number;
  walModeVerified?: boolean;
  vacuumIntoVerified?: boolean;
  destination?: 'LOCAL_FILE' | 'GOOGLE_DRIVE_APPDATA' | 'GOOGLE_DRIVE_FILE';
  uploadStatus?: BackupUploadStatus;
  verificationStatus?: BackupVerificationStatus;
  retentionStatus?: BackupRetentionStatus;
  isLatest?: boolean;
  googleDriveFileId?: string;
  googleDriveManifestFileId?: string;
}

export interface CommissionCollectionsSummary {
  partnersCount: number;
  rulesCount: number;
  recordsCount: number;
  payoutsCount: number;
  clawbackOffsetsCount: number;
  clawbackCollectionsCount: number;
  commissionCashMovementsCount: number;
  commissionAuditLogsCount: number;
}

export interface IrmbakMetadataHeader {
  formatVersion: number;
  appVersion: string;
  schemaVersion: number;
  manifest: IrmbakManifest;
  encryptionMetadata: IrmbakEncryptionMetadata;
  attachmentHashes: Record<string, string>;
  /** COMMAND 34: SHA-256 hashes of raw binary attachment blobs keyed by storageRef */
  attachmentBlobHashes?: Record<string, string>;
  /** COMMAND 36.3: Explicit commission collections & financial linkage manifest summary */
  commissionCollectionsSummary?: CommissionCollectionsSummary;
  /** Full SHA-256 integrity hash over the final payload bytes (guards unencrypted archives against trailing/non-canonical byte corruption) */
  payloadSha256?: string;
}

export interface ExportBackupParams {
  snapshot: IrmDatabaseSnapshot;
  /** Optional map of storageRef -> raw binary bytes from local attachment_blobs storage */
  attachmentBlobs?: Record<string, Uint8Array>;
  passphrase?: string;
  platform?: 'web' | 'android' | 'ios';
}

export interface ArchiveVerificationProof {
  version: 'IRM_ARCHIVE_ATTESTATION_V1';
  backupId: string;
  archiveSha256: string;
  canonicalDataHash: string;
  payloadSha256: string;
  saltHex: string;
  ivHex: string;
  authTagHex: string;
  iterations: number;
  verifiedAt: string;
  hmacSignatureHex: string;
}

export interface ParsedIrmbakFile {
  header: FixedPrimaryHeader;
  metadata: IrmbakMetadataHeader;
  snapshot: IrmDatabaseSnapshot;
  /** COMMAND 34: Verified raw binary attachment blobs keyed by storageRef */
  attachmentBlobs: Record<string, Uint8Array>;
  canonicalHash: string;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(b64, 'base64');
    const copy = new Uint8Array(buf.byteLength);
    copy.set(buf);
    return copy;
  }
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

/**
 * COMMAND 22 FROZEN SPECIFICATION — RESOURCE SAFETY LIMITS
 */
export const BACKUP_LIMITS = {
  MAX_FILE_SIZE_BYTES: 100 * 1024 * 1024, // 100 MB
  MAX_DECOMPRESSED_SIZE_BYTES: 250 * 1024 * 1024, // 250 MB
  MAX_ATTACHMENT_SIZE_BYTES: 25 * 1024 * 1024, // 25 MB
  MAX_ATTACHMENTS_COUNT: 500,
  MAX_TOTAL_RECORDS: 100000,
  MAX_COMPRESSION_RATIO: 10, // Zip Bomb limit 10:1
};

export const CURRENT_BACKUP_SCHEMA_VERSION = 2;

const COMMISSION_CASH_MOVEMENT_TYPES = new Set([
  'COMMISSION_PAYOUT',
  'COMMISSION_REVERSAL_IN',
  'COMMISSION_CLAWBACK_IN',
]);

const TAX_GOVERNANCE_CASH_MOVEMENT_TYPES = new Set([
  'TAX_REMITTANCE_OUT',
  'TAX_REMITTANCE_REVERSAL_IN',
  'WITHHOLDING_TAX_REMITTANCE_OUT',
  'WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN',
]);

const INFLOW_MOVEMENT_TYPES = new Set([
  'PAYMENT_IN',
  'DEPOSIT',
  'TRANSFER_IN',
  'EXPENSE_REVERSAL_IN',
  'ACCOUNT_ADJUSTMENT_IN',
  'COMMISSION_REVERSAL_IN',
  'COMMISSION_CLAWBACK_IN',
  'TAX_REMITTANCE_REVERSAL_IN',
  'WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN',
]);

function round2(value: number): number {
  return Math.round((value || 0) * 100) / 100;
}

/**
 * COMMAND 36.3 — Safe non-destructive upgrade for legacy V1/V2 snapshots
 * that predate the Commission Management collections.
 * Preserves 100% of existing legacy data while initializing missing commission arrays to [].
 */
export function normalizeSnapshotForCommissionLifecycle(
  snapshot: IrmDatabaseSnapshot
): IrmDatabaseSnapshot {
  if (!Array.isArray(snapshot.commissionPartners)) {
    snapshot.commissionPartners = [];
  }
  if (!Array.isArray(snapshot.commissionRules)) {
    snapshot.commissionRules = [];
  }
  if (!Array.isArray(snapshot.commissionRecords)) {
    snapshot.commissionRecords = [];
  }
  if (!Array.isArray(snapshot.commissionPayouts)) {
    snapshot.commissionPayouts = [];
  }
  if (!Array.isArray(snapshot.commissionClawbackOffsets)) {
    snapshot.commissionClawbackOffsets = [];
  }
  if (!Array.isArray(snapshot.commissionClawbackCollections)) {
    snapshot.commissionClawbackCollections = [];
  }
  return snapshot;
}

/**
 * COMMAND 37.2 & 37.3 — Safe non-destructive upgrade for legacy V1/V2 snapshots
 * that predate taxAdjustments and tax governance collections. Preserves 100% of existing legacy data.
 */
export function normalizeSnapshotForTaxLifecycle(
  snapshot: IrmDatabaseSnapshot
): IrmDatabaseSnapshot {
  if (!Array.isArray(snapshot.taxAdjustments)) {
    snapshot.taxAdjustments = [];
  }
  if (!Array.isArray(snapshot.taxAndFeeRules)) {
    snapshot.taxAndFeeRules = [];
  }
  if (!Array.isArray(snapshot.taxLiabilityEntries)) {
    snapshot.taxLiabilityEntries = [];
  }
  if (!Array.isArray(snapshot.taxRemittances)) {
    snapshot.taxRemittances = [];
  }
  if (!Array.isArray(snapshot.commercialAdjustments)) {
    snapshot.commercialAdjustments = [];
  }
  if (!Array.isArray(snapshot.partyCommercialRelationships)) {
    snapshot.partyCommercialRelationships = [];
  }
  if (!Array.isArray(snapshot.clientSupplierOffsets)) {
    snapshot.clientSupplierOffsets = [];
  }
  if (!Array.isArray(snapshot.withholdingTaxConfigs)) {
    snapshot.withholdingTaxConfigs = [];
  }
  if (!Array.isArray(snapshot.withholdingTaxRecords)) {
    snapshot.withholdingTaxRecords = [];
  }
  if (!Array.isArray(snapshot.taxPeriods)) {
    snapshot.taxPeriods = [];
  }
  return snapshot;
}

export function buildCommissionCollectionsSummary(
  snapshot: IrmDatabaseSnapshot
): CommissionCollectionsSummary {
  return {
    partnersCount: (snapshot.commissionPartners || []).length,
    rulesCount: (snapshot.commissionRules || []).length,
    recordsCount: (snapshot.commissionRecords || []).length,
    payoutsCount: (snapshot.commissionPayouts || []).length,
    clawbackOffsetsCount: (snapshot.commissionClawbackOffsets || []).length,
    clawbackCollectionsCount: (snapshot.commissionClawbackCollections || []).length,
    commissionCashMovementsCount: (snapshot.cashMovements || []).filter((m) =>
      COMMISSION_CASH_MOVEMENT_TYPES.has(m.movementType)
    ).length,
    commissionAuditLogsCount: (snapshot.auditLogs || []).filter(
      (a) => a.actionType === 'COMMISSION'
    ).length,
  };
}

function assertUniqueIds(items: Array<{ id?: string }> | undefined, labelAr: string): Set<string> {
  const seen = new Set<string>();
  for (const item of items || []) {
    if (!item || typeof item.id !== 'string' || item.id.trim() === '') {
      throw new Error(`خلل سلامة البيانات: يوجد سجل بدون معرّف صالح داخل (${labelAr}).`);
    }
    if (seen.has(item.id)) {
      throw new Error(
        `خلل سلامة البيانات: يوجد تعارض/تكرار في المعرّف (${item.id}) داخل (${labelAr}).`
      );
    }
    seen.add(item.id);
  }
  return seen;
}

/**
 * COMMAND 36.3 — Pure deterministic validator for all 6 Commission collections,
 * their CashMovement/FinancialAccount/Reservation/Beneficiary references,
 * payout & clawback allocations, non-cash offsets, and financial account balance reconciliation.
 * Throws a clear Arabic error on ANY broken reference, duplicate ID, or financial mismatch.
 */
export function validateCommissionSnapshotIntegrityPure(snapshot: IrmDatabaseSnapshot): void {
  const EPS = 0.01;
  const partners = snapshot.commissionPartners || [];
  const rules = snapshot.commissionRules || [];
  const records = snapshot.commissionRecords || [];
  const payouts = snapshot.commissionPayouts || [];
  const offsets = snapshot.commissionClawbackOffsets || [];
  const collections = snapshot.commissionClawbackCollections || [];
  const cashMovements = snapshot.cashMovements || [];
  const commissionCashMovements = cashMovements.filter((m) =>
    COMMISSION_CASH_MOVEMENT_TYPES.has(m.movementType)
  );
  const commissionArchiveRecords = (snapshot.archiveRecords || []).filter(
    (a) =>
      a.entityType === 'COMMISSION_RECORD' ||
      a.entityType === 'COMMISSION_PARTNER' ||
      a.entityType === 'COMMISSION_RULE'
  );

  // Fast exit for legacy/empty snapshots that contain zero commission data
  if (
    partners.length === 0 &&
    rules.length === 0 &&
    records.length === 0 &&
    payouts.length === 0 &&
    offsets.length === 0 &&
    collections.length === 0 &&
    commissionCashMovements.length === 0 &&
    commissionArchiveRecords.length === 0
  ) {
    return;
  }

  // 1. Unique ID integrity across all 6 commission collections + cashMovements + accounts
  const partnerIds = assertUniqueIds(partners, 'شركاء العمولات');
  const ruleIds = assertUniqueIds(rules, 'قواعد العمولات');
  const recordIds = assertUniqueIds(records, 'سجلات العمولات');
  const payoutIds = assertUniqueIds(payouts, 'سندات صرف العمولات');
  assertUniqueIds(offsets, 'تخصيصات مقاصة استرداد العمولات');
  assertUniqueIds(collections, 'سجلات تحصيل استرداد العمولات');
  assertUniqueIds(cashMovements, 'حركات الصندوق والبنوك');
  assertUniqueIds(snapshot.financialAccounts || [], 'الحسابات المالية');

  const reservationMap = new Map((snapshot.reservations || []).map((r) => [r.id, r]));
  const customerIds = new Set((snapshot.customers || []).map((c) => c.id));
  const userIds = new Set((snapshot.users || []).map((u) => u.id));
  const accountMap = new Map((snapshot.financialAccounts || []).map((a) => [a.id, a]));
  const cashMovementMap = new Map(cashMovements.map((m) => [m.id, m]));
  const recordMap = new Map(records.map((r) => [r.id, r]));
  const payoutMap = new Map(payouts.map((p) => [p.id, p]));
  const collectionByMovementId = new Map(collections.map((c) => [c.cashMovementId, c]));

  // 2. Validate CommissionRecord references, snapshots, amounts, and active dedupeKey uniqueness
  const activeDedupeKeys = new Map<string, string>();
  for (const rec of records) {
    if (!reservationMap.has(rec.reservationId)) {
      throw new Error(
        `خلل في علاقات العمولات: سجل العمولة (${rec.commissionNumber}) يشير إلى حجز غير موجود (${rec.reservationId}).`
      );
    }
    if (rec.beneficiaryType === 'EXTERNAL_PARTNER' && !partnerIds.has(rec.beneficiaryId)) {
      throw new Error(
        `خلل في علاقات العمولات: سجل العمولة (${rec.commissionNumber}) يشير إلى شريك غير موجود (${rec.beneficiaryId}).`
      );
    }
    if (rec.beneficiaryType === 'TRAVEL_AGENCY' && !customerIds.has(rec.beneficiaryId)) {
      throw new Error(
        `خلل في علاقات العمولات: سجل العمولة (${rec.commissionNumber}) يشير إلى وكالة سفر غير موجودة (${rec.beneficiaryId}).`
      );
    }
    if (rec.beneficiaryType === 'EMPLOYEE' && !userIds.has(rec.beneficiaryId)) {
      throw new Error(
        `خلل في علاقات العمولات: سجل العمولة (${rec.commissionNumber}) يشير إلى موظف غير موجود (${rec.beneficiaryId}).`
      );
    }
    if (!rec.calculationSnapshot || typeof rec.calculationSnapshot.capturedAt !== 'string') {
      throw new Error(
        `خلل في سلامة العمولة: سجل العمولة (${rec.commissionNumber}) يفتقد لقطة الاحتساب التاريخية (Calculation Snapshot).`
      );
    }
    if (rec.calculationSnapshot.currency !== rec.currency) {
      throw new Error(
        `خلل في عملة العمولة: عملة لقطة الاحتساب (${rec.calculationSnapshot.currency}) لا تطابق عملة سجل العمولة (${rec.commissionNumber} — ${rec.currency}).`
      );
    }
    if (
      rec.currentApprovedAmount < -EPS ||
      rec.paidAmount < -EPS ||
      rec.remainingPayableAmount < -EPS ||
      rec.clawbackDueAmount < -EPS
    ) {
      throw new Error(
        `خلل في مبالغ العمولة: سجل العمولة (${rec.commissionNumber}) يحتوي على قيمة سالبة غير صالحة.`
      );
    }
    if (rec.status !== 'CANCELLED' && rec.status !== 'REVERSED' && !rec.archivedAt) {
      const existingId = activeDedupeKeys.get(rec.dedupeKey);
      if (existingId) {
        throw new Error(
          `تعارض/ازدواج في سجلات العمولات: المفتاح (${rec.dedupeKey}) مكرر بين (${existingId}) و(${rec.id}).`
        );
      }
      activeDedupeKeys.set(rec.dedupeKey, rec.id);
    }
  }

  // 3. Validate CommissionPayouts, their allocations, and linked CashMovements
  const allocatedPaidByRecord = new Map<string, number>();
  const touchedAccountIds = new Set<string>();

  for (const payout of payouts) {
    const account = accountMap.get(payout.financialAccountId);
    if (!account) {
      throw new Error(
        `خلل في علاقات صرف العمولات: سند الصرف (${payout.payoutNumber}) يشير إلى حساب مالي غير موجود (${payout.financialAccountId}).`
      );
    }
    if (account.currency !== payout.currency) {
      throw new Error(
        `خلل عملة في صرف العمولات: عملة سند الصرف (${payout.payoutNumber} — ${payout.currency}) لا تطابق عملة الحساب (${account.currency}).`
      );
    }
    touchedAccountIds.add(account.id);

    const cashMov = cashMovementMap.get(payout.cashMovementId);
    if (!cashMov || cashMov.movementType !== 'COMMISSION_PAYOUT') {
      throw new Error(
        `خلل في ربط الخزينة: سند صرف العمولة (${payout.payoutNumber}) يشير إلى حركة خزينة غير موجودة أو غير مطابقة (${payout.cashMovementId}).`
      );
    }
    if (
      cashMov.accountId !== payout.financialAccountId ||
      cashMov.currency !== payout.currency ||
      Math.abs(cashMov.amount - payout.totalAmount) > EPS
    ) {
      throw new Error(
        `خلل تطابق الخزينة: حركة الصرف (${cashMov.id}) لا تطابق حساب أو عملة أو مبلغ سند الصرف (${payout.payoutNumber}).`
      );
    }
    if (cashMov.linkedCommissionPayoutId && cashMov.linkedCommissionPayoutId !== payout.id) {
      throw new Error(
        `خلل مرجعي في الخزينة: حركة الصرف (${cashMov.id}) مرتبطة بسند صرف آخر (${cashMov.linkedCommissionPayoutId}).`
      );
    }

    if (!Array.isArray(payout.allocations) || payout.allocations.length === 0) {
      throw new Error(
        `خلل في تخصيصات الصرف: سند الصرف (${payout.payoutNumber}) لا يحتوي على أي تخصيصات عمولة.`
      );
    }

    let allocSum = 0;
    for (const alloc of payout.allocations) {
      const targetRec = recordMap.get(alloc.commissionRecordId);
      if (!targetRec) {
        throw new Error(
          `خلل في تخصيصات الصرف: سند الصرف (${payout.payoutNumber}) يشير إلى سجل عمولة غير موجود (${alloc.commissionRecordId}).`
        );
      }
      if (targetRec.currency !== payout.currency) {
        throw new Error(
          `خلل عملة في تخصيص الصرف: السجل (${targetRec.commissionNumber}) بعملة (${targetRec.currency}) ضمن سند صرف بعملة (${payout.currency}).`
        );
      }
      if (
        targetRec.beneficiaryType !== payout.beneficiaryType ||
        targetRec.beneficiaryId !== payout.beneficiaryId
      ) {
        throw new Error(
          `خلل مستفيد في تخصيص الصرف: السجل (${targetRec.commissionNumber}) يعود لمستفيد مختلف عن سند الصرف (${payout.payoutNumber}).`
        );
      }
      if (!(alloc.allocatedAmount > 0)) {
        throw new Error(
          `خلل مبلغ تخصيص: مبلغ التخصيص في سند الصرف (${payout.payoutNumber}) يجب أن يكون أكبر من صفر.`
        );
      }
      allocSum = round2(allocSum + alloc.allocatedAmount);
      if (payout.status === 'PAID') {
        allocatedPaidByRecord.set(
          alloc.commissionRecordId,
          round2((allocatedPaidByRecord.get(alloc.commissionRecordId) || 0) + alloc.allocatedAmount)
        );
      }
    }

    if (Math.abs(allocSum - payout.totalAmount) > EPS) {
      throw new Error(
        `خلل إجمالي الصرف: مجموع تخصيصات سند الصرف (${payout.payoutNumber}: ${allocSum.toFixed(2)}) لا يطابق الإجمالي (${payout.totalAmount.toFixed(2)}).`
      );
    }

    if (payout.status === 'REVERSED') {
      if (!payout.reversalCashMovementId) {
        throw new Error(
          `خلل في عكس الصرف: سند الصرف المعكوس (${payout.payoutNumber}) يفتقد معرّف حركة العكس المالية.`
        );
      }
      const revMov = cashMovementMap.get(payout.reversalCashMovementId);
      if (!revMov || revMov.movementType !== 'COMMISSION_REVERSAL_IN') {
        throw new Error(
          `خلل في عكس الصرف: حركة العكس (${payout.reversalCashMovementId}) غير موجودة أو نوعها غير مطابق لـ COMMISSION_REVERSAL_IN.`
        );
      }
      if (
        revMov.accountId !== payout.financialAccountId ||
        revMov.currency !== payout.currency ||
        Math.abs(revMov.amount - payout.totalAmount) > EPS ||
        revMov.linkedReversalOfMovementId !== payout.cashMovementId
      ) {
        throw new Error(
          `خلل تطابق عكس الصرف: حركة العكس (${revMov.id}) لا تطابق الحركة الأصلية (${payout.cashMovementId}) أو مبلغ سند الصرف (${payout.payoutNumber}).`
        );
      }
    }
  }

  // 4. Validate CommissionClawbackCollectionRecords & CashMovements
  const collectedByRecord = new Map<string, number>();
  for (const col of collections) {
    const rec = recordMap.get(col.commissionRecordId);
    if (!rec) {
      throw new Error(
        `خلل في تحصيل الاسترداد: سند التحصيل (${col.collectionNumber}) يشير إلى سجل عمولة غير موجود (${col.commissionRecordId}).`
      );
    }
    const account = accountMap.get(col.financialAccountId);
    if (!account || account.currency !== col.currency || rec.currency !== col.currency) {
      throw new Error(
        `خلل في حساب أو عملة تحصيل الاسترداد (${col.collectionNumber}).`
      );
    }
    touchedAccountIds.add(account.id);

    const colMov = cashMovementMap.get(col.cashMovementId);
    if (!colMov || colMov.movementType !== 'COMMISSION_CLAWBACK_IN') {
      throw new Error(
        `خلل في حركة تحصيل الاسترداد: سند التحصيل (${col.collectionNumber}) يشير إلى حركة خزينة غير موجودة أو غير مطابقة (${col.cashMovementId}).`
      );
    }
    if (
      colMov.accountId !== col.financialAccountId ||
      colMov.currency !== col.currency ||
      Math.abs(colMov.amount - col.amount) > EPS
    ) {
      throw new Error(
        `خلل تطابق حركة تحصيل الاسترداد (${colMov.id}) مع سند التحصيل (${col.collectionNumber}).`
      );
    }
    if (colMov.linkedReversalOfMovementId) {
      throw new Error(
        `خلل محاسبي: حركة تحصيل الاسترداد (${colMov.id}) لا يجوز ربطها كعكس صرف عبر linkedReversalOfMovementId.`
      );
    }
    collectedByRecord.set(
      col.commissionRecordId,
      round2((collectedByRecord.get(col.commissionRecordId) || 0) + col.amount)
    );
  }

  // 5. Validate Non-Cash Clawback Offset Allocations
  const offsetSettledBySource = new Map<string, number>();
  const offsetAppliedByTarget = new Map<string, number>();
  for (const off of offsets) {
    if (off.createsCashMovement !== false || off.flowKind !== 'COMMISSION_CLAWBACK_OFFSET_NON_CASH') {
      throw new Error(
        `خلل في مقاصة الاسترداد (${off.id}): المقاصة يجب أن تكون غير نقدية بالكامل (createsCashMovement = false).`
      );
    }
    if (!(off.offsetAmount > 0)) {
      throw new Error(`خلل في مقاصة الاسترداد (${off.id}): مبلغ المقاصة يجب أن يكون موجباً.`);
    }
    if (off.sourceClawbackRecordId === off.targetCommissionRecordId) {
      throw new Error(`خلل في مقاصة الاسترداد (${off.id}): لا يمكن مقاصة سجل عمولة مع نفسه.`);
    }
    const sourceRec = recordMap.get(off.sourceClawbackRecordId);
    const targetRec = recordMap.get(off.targetCommissionRecordId);
    if (!sourceRec || !targetRec) {
      throw new Error(
        `خلل مرجعي في مقاصة الاسترداد (${off.id}): السجل المصدر (${off.sourceClawbackRecordId}) أو الهدف (${off.targetCommissionRecordId}) غير موجود.`
      );
    }
    if (
      sourceRec.currency !== off.currency ||
      targetRec.currency !== off.currency ||
      sourceRec.beneficiaryType !== off.beneficiaryType ||
      sourceRec.beneficiaryId !== off.beneficiaryId ||
      targetRec.beneficiaryType !== off.beneficiaryType ||
      targetRec.beneficiaryId !== off.beneficiaryId
    ) {
      throw new Error(
        `خلل تطابق في مقاصة الاسترداد (${off.id}): تعارض في العملة أو المستفيد بين السجل المصدر والهدف.`
      );
    }
    offsetSettledBySource.set(
      off.sourceClawbackRecordId,
      round2((offsetSettledBySource.get(off.sourceClawbackRecordId) || 0) + off.offsetAmount)
    );
    offsetAppliedByTarget.set(
      off.targetCommissionRecordId,
      round2((offsetAppliedByTarget.get(off.targetCommissionRecordId) || 0) + off.offsetAmount)
    );
  }

  // 6. Reverse check: Reject any orphan commission CashMovements
  for (const mov of commissionCashMovements) {
    touchedAccountIds.add(mov.accountId);
    if (!accountMap.has(mov.accountId)) {
      throw new Error(
        `خلل مرجعي في الخزينة: حركة العمولة (${mov.id}) تشير إلى حساب مالي غير موجود (${mov.accountId}).`
      );
    }
    if (mov.movementType === 'COMMISSION_PAYOUT') {
      const linkedPayout = mov.linkedCommissionPayoutId
        ? payoutMap.get(mov.linkedCommissionPayoutId)
        : payouts.find((p) => p.cashMovementId === mov.id);
      if (!linkedPayout || linkedPayout.cashMovementId !== mov.id) {
        throw new Error(
          `خلل في سلامة الخزينة: حركة صرف العمولة (${mov.id}) يتيمة ولا ترتبط بسند صرف عمولة صالح.`
        );
      }
    } else if (mov.movementType === 'COMMISSION_REVERSAL_IN') {
      const linkedPayout = mov.linkedCommissionPayoutId
        ? payoutMap.get(mov.linkedCommissionPayoutId)
        : payouts.find((p) => p.reversalCashMovementId === mov.id);
      if (
        !linkedPayout ||
        linkedPayout.status !== 'REVERSED' ||
        linkedPayout.reversalCashMovementId !== mov.id
      ) {
        throw new Error(
          `خلل في سلامة الخزينة: حركة عكس صرف العمولة (${mov.id}) لا ترتبط بسند صرف معكوس صالح.`
        );
      }
      if (!mov.linkedReversalOfMovementId || !cashMovementMap.has(mov.linkedReversalOfMovementId)) {
        throw new Error(
          `خلل في سلامة الخزينة: حركة عكس صرف العمولة (${mov.id}) تفتقد رابط الحركة الأصلية.`
        );
      }
    } else if (mov.movementType === 'COMMISSION_CLAWBACK_IN') {
      const linkedCol = collectionByMovementId.get(mov.id);
      if (!linkedCol) {
        throw new Error(
          `خلل في سلامة الخزينة: حركة تحصيل استرداد العمولة (${mov.id}) يتيمة ولا ترتبط بسند تحصيل استرداد صالح.`
        );
      }
      if (mov.linkedCommissionRecordId && !recordIds.has(mov.linkedCommissionRecordId)) {
        throw new Error(
          `خلل مرجعي: حركة تحصيل الاسترداد (${mov.id}) تشير إلى سجل عمولة غير موجود (${mov.linkedCommissionRecordId}).`
        );
      }
    }
  }

  // 7. Reconcile per-record paidAmount, clawbackCollectedAmount, and offset totals
  for (const rec of records) {
    const expectedPaid = allocatedPaidByRecord.get(rec.id) || 0;
    if (Math.abs(expectedPaid - (rec.paidAmount || 0)) > EPS) {
      throw new Error(
        `خلل مطابقة الصرف: سجل العمولة (${rec.commissionNumber}) يسجل paidAmount=${rec.paidAmount.toFixed(2)} بينما مجموع مخصصات الصرف الفعلي=${expectedPaid.toFixed(2)}.`
      );
    }
    const expectedCollected = collectedByRecord.get(rec.id) || 0;
    if (Math.abs(expectedCollected - (rec.clawbackCollectedAmount || 0)) > EPS) {
      throw new Error(
        `خلل مطابقة تحصيل الاسترداد: سجل العمولة (${rec.commissionNumber}) يسجل clawbackCollectedAmount=${(rec.clawbackCollectedAmount || 0).toFixed(2)} بينما مجموع التحصيلات الفعلي=${expectedCollected.toFixed(2)}.`
      );
    }
    const expectedOffsetSettled = offsetSettledBySource.get(rec.id) || 0;
    if (Math.abs(expectedOffsetSettled - (rec.clawbackOffsetSettledAmount || 0)) > EPS) {
      throw new Error(
        `خلل مطابقة مقاصة الاسترداد (المصدر): سجل العمولة (${rec.commissionNumber}) يسجل clawbackOffsetSettledAmount=${(rec.clawbackOffsetSettledAmount || 0).toFixed(2)} بينما مجموع المقاصة الفعلي=${expectedOffsetSettled.toFixed(2)}.`
      );
    }
    const expectedOffsetApplied = offsetAppliedByTarget.get(rec.id) || 0;
    if (Math.abs(expectedOffsetApplied - (rec.clawbackOffsetAppliedAmount || 0)) > EPS) {
      throw new Error(
        `خلل مطابقة مقاصة الاسترداد (الهدف): سجل العمولة (${rec.commissionNumber}) يسجل clawbackOffsetAppliedAmount=${(rec.clawbackOffsetAppliedAmount || 0).toFixed(2)} بينما مجموع المقاصة المطبّق الفعلي=${expectedOffsetApplied.toFixed(2)}.`
      );
    }
  }

  // 8. Validate ArchiveRecord references for Commission entities
  for (const arc of commissionArchiveRecords) {
    if (arc.entityType === 'COMMISSION_RECORD' && !recordIds.has(arc.entityId)) {
      throw new Error(
        `خلل في سجل الأرشيف: سجل الأرشفة (${arc.id}) يشير إلى سجل عمولة غير موجود (${arc.entityId}).`
      );
    }
    if (arc.entityType === 'COMMISSION_PARTNER' && !partnerIds.has(arc.entityId)) {
      throw new Error(
        `خلل في سجل الأرشيف: سجل الأرشفة (${arc.id}) يشير إلى شريك عمولة غير موجود (${arc.entityId}).`
      );
    }
    if (arc.entityType === 'COMMISSION_RULE' && !ruleIds.has(arc.entityId)) {
      throw new Error(
        `خلل في سجل الأرشيف: سجل الأرشفة (${arc.id}) يشير إلى قاعدة عمولة غير موجودة (${arc.entityId}).`
      );
    }
  }

  // 9. Reconcile FinancialAccount balances for all accounts touched by commission cash movements
  for (const accId of touchedAccountIds) {
    const acc = accountMap.get(accId);
    if (!acc) continue;
    let computed = round2(acc.openingBalance || 0);
    for (const m of cashMovements) {
      if (m.accountId !== acc.id || m.currency !== acc.currency) continue;
      if (INFLOW_MOVEMENT_TYPES.has(m.movementType)) {
        computed = round2(computed + (m.amount || 0));
      } else {
        computed = round2(computed - (m.amount || 0));
      }
    }
    if (Math.abs(computed - round2(acc.currentBalance || 0)) > EPS) {
      throw new Error(
        `خلل مطابقة رصيد الصندوق/البنك (${acc.nameAr}): الرصيد المحسوب من الحركات (${computed.toFixed(2)} ${acc.currency}) لا يطابق الرصيد المسجل (${round2(acc.currentBalance).toFixed(2)} ${acc.currency}).`
      );
    }
  }
}

/**
 * COMMAND 37.2 — Deterministic integrity validator for P0 tax snapshots,
 * customer/supplier invoice tax decomposition, recoverability split, payment component allocations,
 * and tax adjustment records. Safe no-op for legacy snapshots without structured tax fields.
 */
export function validateTaxLifecycleSnapshotIntegrityPure(snapshot: IrmDatabaseSnapshot): void {
  const EPS = 0.02;
  const taxAdjustments = snapshot.taxAdjustments || [];
  const taxAndFeeRules = snapshot.taxAndFeeRules || [];
  const taxLiabilityEntries = snapshot.taxLiabilityEntries || [];
  const taxRemittances = snapshot.taxRemittances || [];
  const commercialAdjustments = snapshot.commercialAdjustments || [];
  const partyCommercialRelationships = snapshot.partyCommercialRelationships || [];
  const clientSupplierOffsets = snapshot.clientSupplierOffsets || [];
  const withholdingTaxConfigs = snapshot.withholdingTaxConfigs || [];
  const withholdingTaxRecords = snapshot.withholdingTaxRecords || [];
  const taxPeriods = snapshot.taxPeriods || [];
  const cashMovements = snapshot.cashMovements || [];
  const taxCashMovements = cashMovements.filter((m) =>
    TAX_GOVERNANCE_CASH_MOVEMENT_TYPES.has(m.movementType)
  );
  const customerInvoices = snapshot.customerInvoices || [];
  const supplierInvoices = snapshot.supplierInvoices || [];
  const allocations = snapshot.invoicePaymentAllocations || [];

  const hasStructuredTaxData =
    taxAdjustments.length > 0 ||
    taxAndFeeRules.length > 0 ||
    taxLiabilityEntries.length > 0 ||
    taxRemittances.length > 0 ||
    commercialAdjustments.length > 0 ||
    partyCommercialRelationships.length > 0 ||
    clientSupplierOffsets.length > 0 ||
    withholdingTaxConfigs.length > 0 ||
    withholdingTaxRecords.length > 0 ||
    taxPeriods.length > 0 ||
    taxCashMovements.length > 0 ||
    customerInvoices.some(
      (i) =>
        i.netTaxableRevenueAmount !== undefined ||
        i.taxSummarySnapshot !== undefined ||
        i.nonCashSettledAmount !== undefined
    ) ||
    supplierInvoices.some(
      (i) =>
        i.netSupplyCostExcludingTax !== undefined ||
        i.taxSummarySnapshot !== undefined ||
        i.nonCashSettledAmount !== undefined
    );

  if (!hasStructuredTaxData) {
    return;
  }

  assertUniqueIds(taxAdjustments, 'سجلات التسويات الضريبية');
  assertUniqueIds(taxAndFeeRules, 'قواعد الضرائب والرسوم');
  const liabilityIds = assertUniqueIds(taxLiabilityEntries, 'دفتر الالتزامات الضريبية');
  const remittanceIds = assertUniqueIds(taxRemittances, 'سندات التوريد الضريبي');
  assertUniqueIds(commercialAdjustments, 'سجلات التسويات التجارية وشطب الديون');
  const relationshipIds = assertUniqueIds(partyCommercialRelationships, 'علاقات العميل/المورد المتبادلة');
  assertUniqueIds(clientSupplierOffsets, 'سجلات المقاصة التجارية');
  const whtConfigIds = assertUniqueIds(withholdingTaxConfigs, 'إعدادات ضريبة الاستقطاع من المنبع');
  assertUniqueIds(withholdingTaxRecords, 'سجلات ضريبة الاستقطاع من المنبع');
  assertUniqueIds(taxPeriods, 'الفترات الضريبية');
  assertUniqueIds(cashMovements, 'حركات الصندوق والبنوك');
  assertUniqueIds(snapshot.financialAccounts || [], 'الحسابات المالية');

  const reservationMap = new Map((snapshot.reservations || []).map((r) => [r.id, r]));
  const customerIds = new Set((snapshot.customers || []).map((c) => c.id));
  const supplierIds = new Set((snapshot.suppliers || []).map((s) => s.id));
  const customerInvoiceMap = new Map(customerInvoices.map((i) => [i.id, i]));
  const supplierInvoiceMap = new Map(supplierInvoices.map((i) => [i.id, i]));
  const accountMap = new Map((snapshot.financialAccounts || []).map((a) => [a.id, a]));
  const cashMovementMap = new Map(cashMovements.map((m) => [m.id, m]));
  const liabilityMap = new Map(taxLiabilityEntries.map((e) => [e.id, e]));
  const remittanceMap = new Map(taxRemittances.map((r) => [r.id, r]));
  const whtConfigMap = new Map(withholdingTaxConfigs.map((c) => [c.id, c]));

  for (const adj of taxAdjustments) {
    if (adj.currency !== 'SAR' && adj.currency !== 'MAD') {
      throw new Error(`خلل بيانات الضرائب: سجل التسوية الضريبية (${adj.referenceNumber}) يحمل عملة غير صالحة (${adj.currency}).`);
    }
    if (adj.reservationId) {
      const res = reservationMap.get(adj.reservationId);
      if (!res) {
        throw new Error(`خلل مرجعي في التسوية الضريبية: السجل (${adj.referenceNumber}) يشير إلى حجز غير موجود (${adj.reservationId}).`);
      }
      if (res.currency !== adj.currency) {
        throw new Error(`خلل عملة في التسوية الضريبية (${adj.referenceNumber}): تعارض مع عملة الحجز (${res.currency}).`);
      }
    }
    if (adj.invoiceId) {
      const linkedInv =
        adj.partyType === 'CUSTOMER'
          ? customerInvoiceMap.get(adj.invoiceId)
          : supplierInvoiceMap.get(adj.invoiceId);
      if (!linkedInv) {
        throw new Error(`خلل مرجعي في التسوية الضريبية: السجل (${adj.referenceNumber}) يشير إلى فاتورة غير موجودة (${adj.invoiceId}).`);
      }
      if (linkedInv.currency !== adj.currency) {
        throw new Error(`خلل عملة في التسوية الضريبية (${adj.referenceNumber}): تعارض مع عملة الفاتورة (${linkedInv.currency}).`);
      }
    }
  }

  for (const inv of customerInvoices) {
    const nonCash = round2(inv.nonCashSettledAmount ?? 0);
    const total = round2(inv.totalAmount ?? 0);
    if (nonCash < -EPS || round2((inv.paidAmount ?? 0) + nonCash) > total + EPS) {
      throw new Error(
        `خلل في تسويات فاتورة العميل (${inv.invoiceNumber}): مجموع المدفوع النقدي والتسويات غير النقدية يتجاوز إجمالي الفاتورة.`
      );
    }

    const hasStructured =
      inv.netTaxableRevenueAmount !== undefined || inv.taxSummarySnapshot !== undefined;
    if (!hasStructured) continue;

    const net = round2(inv.netTaxableRevenueAmount ?? 0);
    const fee = round2(inv.brokerFeeRevenueAmount ?? 0);
    const pass = round2(inv.passThroughTaxesAndFeesAmount ?? 0);
    const output = round2(inv.outputTaxAmount ?? 0);

    if (Math.abs(round2(net + fee + pass + output) - total) > EPS) {
      throw new Error(
        `خلل تكامل ضريبي في فاتورة العميل (${inv.invoiceNumber}): مجموع المكونات (${round2(net + fee + pass + output).toFixed(2)}) لا يطابق الإجمالي (${total.toFixed(2)}).`
      );
    }
    if (inv.taxSummarySnapshot) {
      if (inv.taxSummarySnapshot.currency !== inv.currency) {
        throw new Error(`خلل عملة لقطة الضريبة في فاتورة العميل (${inv.invoiceNumber}).`);
      }
      if (Math.abs(round2(inv.taxSummarySnapshot.totalInvoiceAmount) - total) > EPS) {
        throw new Error(
          `خلل تطابق لقطة الضريبة في فاتورة العميل (${inv.invoiceNumber}): إجمالي اللقطة لا يطابق إجمالي الفاتورة.`
        );
      }
    }
    if (inv.paidNetCommercialAmount !== undefined) {
      const pNet = round2(inv.paidNetCommercialAmount ?? 0);
      const pFee = round2(inv.paidBrokerFeeAmount ?? 0);
      const pPass = round2(inv.paidPassThroughTaxAmount ?? 0);
      const pOut = round2(inv.paidOutputTaxAmount ?? 0);
      if (
        pNet < -EPS ||
        pFee < -EPS ||
        pPass < -EPS ||
        pOut < -EPS ||
        pNet > net + EPS ||
        pFee > fee + EPS ||
        pPass > pass + EPS ||
        pOut > output + EPS ||
        Math.abs(round2(pNet + pFee + pPass + pOut) - round2(inv.paidAmount ?? 0)) > EPS
      ) {
        throw new Error(
          `خلل تطابق المدفوعات الضريبية في فاتورة العميل (${inv.invoiceNumber}): مكونات التحصيل غير متوازنة مع paidAmount.`
        );
      }
    }
  }

  for (const inv of supplierInvoices) {
    const nonCash = round2(inv.nonCashSettledAmount ?? 0);
    const total = round2(inv.totalAmount ?? 0);
    if (nonCash < -EPS || round2((inv.paidAmount ?? 0) + nonCash) > total + EPS) {
      throw new Error(
        `خلل في تسويات فاتورة المورد (${inv.invoiceNumber}): مجموع المدفوع النقدي والتسويات غير النقدية يتجاوز إجمالي الفاتورة.`
      );
    }

    const hasStructured =
      inv.netSupplyCostExcludingTax !== undefined || inv.taxSummarySnapshot !== undefined;
    if (!hasStructured) continue;

    const net = round2(inv.netSupplyCostExcludingTax ?? 0);
    const inputTax = round2(inv.inputTaxAmount ?? 0);
    const recoverable = round2(inv.recoverableInputTaxAmount ?? 0);
    const nonRecoverable = round2(inv.nonRecoverableInputTaxAmount ?? 0);

    if (Math.abs(round2(net + inputTax) - total) > EPS) {
      throw new Error(
        `خلل تكامل ضريبي في فاتورة المورد (${inv.invoiceNumber}): صافي التوريد + ضريبة المدخلات لا يطابقان الإجمالي (${total.toFixed(2)}).`
      );
    }
    if (Math.abs(round2(recoverable + nonRecoverable) - inputTax) > EPS) {
      throw new Error(
        `خلل استرداد ضريبة المدخلات في فاتورة المورد (${inv.invoiceNumber}): المسترد + غير المسترد لا يطابقان إجمالي ضريبة المدخلات.`
      );
    }
    if (inv.paidNetSupplyAmount !== undefined) {
      const pNet = round2(inv.paidNetSupplyAmount ?? 0);
      const pIn = round2(inv.paidInputTaxAmount ?? 0);
      if (
        pNet < -EPS ||
        pIn < -EPS ||
        pNet > net + EPS ||
        pIn > inputTax + EPS ||
        Math.abs(round2(pNet + pIn) - round2(inv.paidAmount ?? 0)) > EPS
      ) {
        throw new Error(
          `خلل تطابق المدفوعات الضريبية في فاتورة المورد (${inv.invoiceNumber}): مكونات السداد غير متوازنة مع paidAmount.`
        );
      }
    }
  }

  for (const alloc of allocations) {
    if (alloc.componentBreakdown) {
      const b = alloc.componentBreakdown;
      const sum = round2(
        (b.netCommercialAmount ?? 0) +
          (b.brokerFeeRevenueAmount ?? 0) +
          (b.passThroughTaxAmount ?? 0) +
          (b.outputTaxAmount ?? 0) +
          (b.inputTaxAmount ?? 0)
      );
      if (Math.abs(sum - round2(alloc.allocatedAmount ?? 0)) > EPS) {
        throw new Error(
          `خلل تخصيص مكونات الدفعة (${alloc.allocationReference || alloc.id}): مجموع المكونات (${sum.toFixed(2)}) لا يطابق مبلغ التخصيص (${round2(alloc.allocatedAmount).toFixed(2)}).`
        );
      }
    }
  }

  // COMMAND 37.3 (P0-09): TaxLiabilityEntry integrity & dedupeKey uniqueness
  const activeLiabilityDedupeKeys = new Map<string, string>();
  for (const entry of taxLiabilityEntries) {
    if (entry.currency !== 'SAR' && entry.currency !== 'MAD') {
      throw new Error(`خلل بيانات دفتر الضرائب: القيد (${entry.entryNumber}) يحمل عملة غير صالحة (${entry.currency}).`);
    }
    if (entry.parentLiabilityId && !liabilityIds.has(entry.parentLiabilityId)) {
      throw new Error(
        `خلل مرجعي في دفتر الضرائب: القيد (${entry.entryNumber}) يشير إلى قيد أصل غير موجود (${entry.parentLiabilityId}).`
      );
    }
    if (entry.reservationId && !reservationMap.has(entry.reservationId)) {
      throw new Error(
        `خلل مرجعي في دفتر الضرائب: القيد (${entry.entryNumber}) يشير إلى حجز غير موجود (${entry.reservationId}).`
      );
    }
    if (
      entry.settledAmount < -EPS ||
      entry.reversedAmount < -EPS ||
      entry.remainingAmount < -EPS ||
      round2(entry.settledAmount + entry.reversedAmount) > round2(entry.originalAmount) + EPS
    ) {
      throw new Error(
        `خلل أرصدة في دفتر الالتزامات الضريبية (${entry.entryNumber}): قيم المسدّد/المعكوس/المتبقي غير متوازنة.`
      );
    }
    if (entry.entryKind === 'ORIGINAL' && entry.status !== 'REVERSED') {
      const prevId = activeLiabilityDedupeKeys.get(entry.dedupeKey);
      if (prevId) {
        throw new Error(
          `تعارض/ازدواج في دفتر الالتزامات الضريبية: المفتاح (${entry.dedupeKey}) مكرر بين (${prevId}) و(${entry.id}).`
        );
      }
      activeLiabilityDedupeKeys.set(entry.dedupeKey, entry.id);
    }
  }

  // COMMAND 37.3 (P0-10): TaxRemittanceRecord integrity & linked CashMovement reconciliation
  const remittedByLiability = new Map<string, number>();
  const touchedTaxAccountIds = new Set<string>();
  for (const rem of taxRemittances) {
    if (rem.currency !== 'SAR' && rem.currency !== 'MAD') {
      throw new Error(`خلل بيانات التوريد الضريبي: السند (${rem.remittanceNumber}) يحمل عملة غير صالحة.`);
    }
    const acc = accountMap.get(rem.financialAccountId);
    if (!acc || acc.currency !== rem.currency) {
      throw new Error(
        `خلل ربط حساب التوريد الضريبي (${rem.remittanceNumber}): الحساب المالي مفقود أو لا يطابق العملة (${rem.currency}).`
      );
    }
    touchedTaxAccountIds.add(acc.id);

    const mov = cashMovementMap.get(rem.cashMovementId);
    if (
      !mov ||
      (mov.movementType !== 'TAX_REMITTANCE_OUT' && mov.movementType !== 'WITHHOLDING_TAX_REMITTANCE_OUT') ||
      mov.accountId !== rem.financialAccountId ||
      mov.currency !== rem.currency ||
      Math.abs(mov.amount - rem.totalAmount) > EPS
    ) {
      throw new Error(
        `خلل مطابقة الخزينة للتوريد الضريبي (${rem.remittanceNumber}): حركة الصرف غير موجودة أو غير متطابقة.`
      );
    }

    let allocSum = 0;
    for (const alloc of rem.allocations || []) {
      const liab = liabilityMap.get(alloc.liabilityId);
      if (!liab || liab.currency !== rem.currency) {
        throw new Error(
          `خلل تخصيص التوريد الضريبي (${rem.remittanceNumber}): الالتزام (${alloc.liabilityId}) غير موجود أو بعملة مخالفة.`
        );
      }
      if (!(alloc.allocatedAmount > 0)) {
        throw new Error(`خلل مبلغ تخصيص في التوريد الضريبي (${rem.remittanceNumber}).`);
      }
      allocSum = round2(allocSum + alloc.allocatedAmount);
      if (rem.status === 'POSTED') {
        remittedByLiability.set(
          alloc.liabilityId,
          round2((remittedByLiability.get(alloc.liabilityId) || 0) + alloc.allocatedAmount)
        );
      }
    }

    if (Math.abs(round2(allocSum + (rem.excessAmount ?? 0)) - round2(rem.totalAmount)) > EPS) {
      throw new Error(
        `خلل إجمالي التوريد الضريبي (${rem.remittanceNumber}): المخصص (${allocSum.toFixed(2)}) + الفائض لا يطابق الإجمالي (${rem.totalAmount.toFixed(2)}).`
      );
    }

    if (rem.status === 'REVERSED') {
      if (!rem.reversalCashMovementId) {
        throw new Error(`خلل عكس التوريد الضريبي (${rem.remittanceNumber}): يفتقد معرّف حركة العكس.`);
      }
      const revMov = cashMovementMap.get(rem.reversalCashMovementId);
      if (
        !revMov ||
        (revMov.movementType !== 'TAX_REMITTANCE_REVERSAL_IN' &&
          revMov.movementType !== 'WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN') ||
        revMov.accountId !== rem.financialAccountId ||
        revMov.currency !== rem.currency ||
        Math.abs(revMov.amount - rem.totalAmount) > EPS ||
        revMov.linkedReversalOfMovementId !== rem.cashMovementId
      ) {
        throw new Error(
          `خلل مطابقة حركة عكس التوريد الضريبي (${rem.remittanceNumber}).`
        );
      }
    }
  }

  for (const entry of taxLiabilityEntries) {
    const expectedSettled = remittedByLiability.get(entry.id) || 0;
    if (Math.abs(expectedSettled - round2(entry.settledAmount)) > EPS) {
      throw new Error(
        `خلل مطابقة تسوية الالتزام الضريبي (${entry.entryNumber}): المسدّد المسجل (${entry.settledAmount.toFixed(2)}) لا يطابق مجموع سندات التوريد النشطة (${expectedSettled.toFixed(2)}).`
      );
    }
  }

  for (const mov of taxCashMovements) {
    touchedTaxAccountIds.add(mov.accountId);
    if (!accountMap.has(mov.accountId)) {
      throw new Error(`خلل مرجعي في الخزينة: حركة الضريبة (${mov.id}) تشير إلى حساب مالي غير موجود (${mov.accountId}).`);
    }
    const linkedRem = mov.linkedTaxRemittanceId
      ? remittanceMap.get(mov.linkedTaxRemittanceId)
      : taxRemittances.find((r) => r.cashMovementId === mov.id || r.reversalCashMovementId === mov.id);
    if (!linkedRem) {
      throw new Error(`خلل سلامة الخزينة: حركة التوريد الضريبي (${mov.id}) يتيمة ولا ترتبط بسند توريد صالح.`);
    }
  }

  for (const accId of touchedTaxAccountIds) {
    const acc = accountMap.get(accId);
    if (!acc) continue;
    let computed = round2(acc.openingBalance || 0);
    for (const m of cashMovements) {
      if (m.accountId !== acc.id || m.currency !== acc.currency) continue;
      computed = INFLOW_MOVEMENT_TYPES.has(m.movementType)
        ? round2(computed + (m.amount || 0))
        : round2(computed - (m.amount || 0));
    }
    if (Math.abs(computed - round2(acc.currentBalance || 0)) > EPS) {
      throw new Error(
        `خلل مطابقة رصيد الصندوق/البنك (${acc.nameAr}): الرصيد المحسوب من الحركات (${computed.toFixed(2)} ${acc.currency}) لا يطابق الرصيد المسجل (${round2(acc.currentBalance).toFixed(2)} ${acc.currency}).`
      );
    }
  }

  // COMMAND 37.3 (P0-11): CommercialAdjustmentRecord integrity
  for (const cadj of commercialAdjustments) {
    if (cadj.currency !== 'SAR' && cadj.currency !== 'MAD') {
      throw new Error(`خلل بيانات التسوية التجارية (${cadj.referenceNumber}): عملة غير صالحة.`);
    }
    if (cadj.partyType === 'CUSTOMER' && !customerIds.has(cadj.partyId)) {
      throw new Error(`خلل مرجعي في التسوية التجارية (${cadj.referenceNumber}): العميل (${cadj.partyId}) غير موجود.`);
    }
    if (cadj.partyType === 'SUPPLIER' && !supplierIds.has(cadj.partyId)) {
      throw new Error(`خلل مرجعي في التسوية التجارية (${cadj.referenceNumber}): المورد (${cadj.partyId}) غير موجود.`);
    }
    if (cadj.invoiceId) {
      const inv =
        cadj.partyType === 'CUSTOMER'
          ? customerInvoiceMap.get(cadj.invoiceId)
          : supplierInvoiceMap.get(cadj.invoiceId);
      if (!inv || inv.currency !== cadj.currency) {
        throw new Error(`خلل مرجعي في التسوية التجارية (${cadj.referenceNumber}): الفاتورة المرتبطة مفقودة أو مخالفة للعملة.`);
      }
    }
    if (!cadj.hasExplicitTaxBasis && Math.abs(cadj.taxDelta || 0) > EPS) {
      throw new Error(
        `خلل حوكمة ضريبية في (${cadj.referenceNumber}): تم تسجيل أثر ضريبي دون أساس ضريبي صريح (hasExplicitTaxBasis=false).`
      );
    }
  }

  // COMMAND 37.3 (P0-12): PartyCommercialRelationship & ClientSupplierOffsetRecord integrity
  for (const rel of partyCommercialRelationships) {
    if (!customerIds.has(rel.customerId) || !supplierIds.has(rel.supplierId)) {
      throw new Error(`خلل مرجعي في العلاقة التجارية (${rel.agreementReference}): العميل أو المورد غير موجود.`);
    }
  }
  for (const off of clientSupplierOffsets) {
    if (off.currency !== 'SAR' && off.currency !== 'MAD') {
      throw new Error(`خلل بيانات المقاصة (${off.offsetNumber}): عملة غير صالحة.`);
    }
    if (!relationshipIds.has(off.relationshipId) || !customerIds.has(off.customerId) || !supplierIds.has(off.supplierId)) {
      throw new Error(`خلل مرجعي في سجل المقاصة (${off.offsetNumber}).`);
    }
    if (!(off.amount > 0)) {
      throw new Error(`خلل مبلغ المقاصة (${off.offsetNumber}): يجب أن يكون أكبر من صفر.`);
    }
    for (const item of off.customerInvoiceAllocations || []) {
      const inv = customerInvoiceMap.get(item.invoiceId);
      if (!inv || inv.customerId !== off.customerId || inv.currency !== off.currency) {
        throw new Error(`خلل تخصيص فاتورة عميل في المقاصة (${off.offsetNumber}).`);
      }
    }
    for (const item of off.supplierInvoiceAllocations || []) {
      const sinv = supplierInvoiceMap.get(item.invoiceId);
      if (!sinv || sinv.supplierId !== off.supplierId || sinv.currency !== off.currency) {
        throw new Error(`خلل تخصيص فاتورة مورد في المقاصة (${off.offsetNumber}).`);
      }
    }
  }

  // COMMAND 37.3 (P0-13): WithholdingTaxConfig & WithholdingTaxRecord integrity
  for (const cfg of withholdingTaxConfigs) {
    if (cfg.currency !== 'SAR' && cfg.currency !== 'MAD') {
      throw new Error(`خلل بيانات الاستقطاع من المنبع (${cfg.code}): عملة غير صالحة.`);
    }
    if (cfg.ratePercent < 0 || cfg.fixedAmount < 0) {
      throw new Error(`خلل قيم إعداد الاستقطاع (${cfg.code}).`);
    }
  }
  const activeWhtSources = new Map<string, string>();
  for (const wht of withholdingTaxRecords) {
    if (wht.currency !== 'SAR' && wht.currency !== 'MAD') {
      throw new Error(`خلل بيانات الاستقطاع (${wht.referenceNumber}): عملة غير صالحة.`);
    }
    if (!whtConfigIds.has(wht.configId)) {
      throw new Error(`خلل مرجعي في الاستقطاع (${wht.referenceNumber}): القاعدة (${wht.configId}) غير موجودة.`);
    }
    const cfg = whtConfigMap.get(wht.configId);
    if (cfg && cfg.currency !== wht.currency) {
      throw new Error(`خلل عملة الاستقطاع (${wht.referenceNumber}) مقابل إعداد (${cfg.code}).`);
    }
    if (wht.linkedTaxLiabilityId && !liabilityIds.has(wht.linkedTaxLiabilityId)) {
      throw new Error(`خلل مرجعي في الاستقطاع (${wht.referenceNumber}): الالتزام الضريبي غير موجود.`);
    }
    if (wht.linkedTaxRemittanceId && !remittanceIds.has(wht.linkedTaxRemittanceId)) {
      throw new Error(`خلل مرجعي في الاستقطاع (${wht.referenceNumber}): سند التوريد غير موجود.`);
    }
    if (wht.withheldAmount < -EPS || wht.netPayableAmount < -EPS) {
      throw new Error(`خلل أرصدة الاستقطاع (${wht.referenceNumber}): قيم سالبة غير مسموحة.`);
    }
    if (wht.status !== 'REVERSED') {
      const srcKey = `${wht.sourceType}::${wht.sourceId}`;
      const existingWht = activeWhtSources.get(srcKey);
      if (existingWht) {
        throw new Error(`تعارض استقطاع نشط على نفس المستند (${srcKey}).`);
      }
      activeWhtSources.set(srcKey, wht.id);
    }
  }

  // COMMAND 37.3 (P0-14): TaxPeriodRecord bounds & non-overlapping currency scopes
  for (let i = 0; i < taxPeriods.length; i += 1) {
    const p = taxPeriods[i];
    if (!p.startDate || !p.endDate || p.startDate > p.endDate) {
      throw new Error(`خلل تواريخ الفترة الضريبية (${p.periodCode}).`);
    }
    for (let j = i + 1; j < taxPeriods.length; j += 1) {
      const other = taxPeriods[j];
      const datesOverlap = !(p.endDate < other.startDate || p.startDate > other.endDate);
      if (datesOverlap && doTaxPeriodCurrencyScopesOverlap(p.currencyScope, other.currencyScope)) {
        throw new Error(
          `تعارض/تداخل بين الفترتين الضريبيتين (${p.periodCode}) و(${other.periodCode}) لنفس نطاق العملة.`
        );
      }
    }
  }
}

export class BackupFormatEngine {
  public static readonly MAGIC_STRING = 'IRMBAK_HYBRID_V1';
  private static readonly ATTESTATION_KEY_ID = 'irm_archive_verification_hmac_v1';
  private static attestationKeyPromise: Promise<CryptoKey> | null = null;

  private static async getOrCreateAttestationKey(): Promise<CryptoKey> {
    if (typeof crypto === 'undefined' || !crypto.subtle) {
      throw new Error('Web Crypto API غير متوفرة لتوثيق الأرشيف المشفر.');
    }
    if (!this.attestationKeyPromise) {
      this.attestationKeyPromise = (async () => {
        const existing = await sqliteEngine.loadTrustedCryptoKey(this.ATTESTATION_KEY_ID);
        if (existing) return existing;
        const generated = await crypto.subtle.generateKey(
          { name: 'HMAC', hash: 'SHA-256' },
          false,
          ['sign', 'verify']
        );
        try {
          await sqliteEngine.saveTrustedCryptoKey(this.ATTESTATION_KEY_ID, generated);
        } catch {
          // Keep in-memory non-extractable key if IndexedDB unavailable
        }
        return generated;
      })();
    }
    return await this.attestationKeyPromise;
  }

  /**
   * Simulates cold restart / unavailable local attestation key in tests without weakening production verification.
   */
  public static async resetTrustedVerificationKeyForTesting(): Promise<void> {
    this.attestationKeyPromise = null;
    await sqliteEngine.clearTrustedCryptoKey(this.ATTESTATION_KEY_ID);
  }

  private static buildAttestationMessage(fields: {
    backupId: string;
    archiveSha256: string;
    canonicalDataHash: string;
    payloadSha256: string;
    saltHex: string;
    ivHex: string;
    authTagHex: string;
    iterations: number;
    verifiedAt: string;
  }): Uint8Array {
    const canonical = [
      'IRM_ARCHIVE_ATTESTATION_V1',
      fields.backupId,
      fields.archiveSha256.toLowerCase(),
      fields.canonicalDataHash.toLowerCase(),
      fields.payloadSha256.toLowerCase(),
      fields.saltHex.toLowerCase(),
      fields.ivHex.toLowerCase(),
      fields.authTagHex.toLowerCase(),
      String(fields.iterations),
      fields.verifiedAt,
    ].join('|');
    return new TextEncoder().encode(canonical);
  }

  private static async issueVerificationProof(fields: {
    backupId: string;
    archiveSha256: string;
    canonicalDataHash: string;
    payloadSha256: string;
    saltHex: string;
    ivHex: string;
    authTagHex: string;
    iterations: number;
  }): Promise<ArchiveVerificationProof> {
    const key = await this.getOrCreateAttestationKey();
    const verifiedAt = new Date().toISOString();
    const msgBytes = this.buildAttestationMessage({ ...fields, verifiedAt });
    const sigBuffer = await crypto.subtle.sign('HMAC', key, msgBytes as unknown as BufferSource);
    return {
      version: 'IRM_ARCHIVE_ATTESTATION_V1',
      backupId: fields.backupId,
      archiveSha256: fields.archiveSha256.toLowerCase(),
      canonicalDataHash: fields.canonicalDataHash.toLowerCase(),
      payloadSha256: fields.payloadSha256.toLowerCase(),
      saltHex: fields.saltHex.toLowerCase(),
      ivHex: fields.ivHex.toLowerCase(),
      authTagHex: fields.authTagHex.toLowerCase(),
      iterations: fields.iterations,
      verifiedAt,
      hmacSignatureHex: CryptoUtils.bytesToHex(new Uint8Array(sigBuffer)),
    };
  }

  private static async verifyAttestationProof(
    proof: ArchiveVerificationProof,
    expected: {
      backupId: string;
      archiveSha256: string;
      canonicalDataHash: string;
      payloadSha256: string;
      saltHex: string;
      ivHex: string;
      authTagHex: string;
      iterations: number;
    }
  ): Promise<boolean> {
    if (!proof || proof.version !== 'IRM_ARCHIVE_ATTESTATION_V1') return false;
    if (
      proof.backupId !== expected.backupId ||
      proof.archiveSha256.toLowerCase() !== expected.archiveSha256.toLowerCase() ||
      proof.canonicalDataHash.toLowerCase() !== expected.canonicalDataHash.toLowerCase() ||
      proof.payloadSha256.toLowerCase() !== expected.payloadSha256.toLowerCase() ||
      proof.saltHex.toLowerCase() !== expected.saltHex.toLowerCase() ||
      proof.ivHex.toLowerCase() !== expected.ivHex.toLowerCase() ||
      proof.authTagHex.toLowerCase() !== expected.authTagHex.toLowerCase() ||
      proof.iterations !== expected.iterations ||
      !proof.hmacSignatureHex ||
      proof.hmacSignatureHex.length !== 64
    ) {
      return false;
    }
    try {
      const key = await this.getOrCreateAttestationKey();
      const msgBytes = this.buildAttestationMessage({
        backupId: proof.backupId,
        archiveSha256: proof.archiveSha256,
        canonicalDataHash: proof.canonicalDataHash,
        payloadSha256: proof.payloadSha256,
        saltHex: proof.saltHex,
        ivHex: proof.ivHex,
        authTagHex: proof.authTagHex,
        iterations: proof.iterations,
        verifiedAt: proof.verifiedAt,
      });
      const sigBytes = CryptoUtils.hexToBytes(proof.hmacSignatureHex);
      return await crypto.subtle.verify(
        'HMAC',
        key,
        sigBytes as unknown as BufferSource,
        msgBytes as unknown as BufferSource
      );
    } catch {
      return false;
    }
  }

  /**
   * Computes SHA-256 hash of an attachment's actual binary/content payload (`fileDataUrl` or `contentPreview`),
   * never relying solely on file name or size.
   */
  public static async computeAttachmentContentHash(att: {
    id: string;
    fileName?: string;
    mimeType?: string;
    sizeBytes?: number;
    sha256Hash?: string;
    storageRef?: string;
    fileDataUrl?: string;
    contentPreview?: string;
  }): Promise<string> {
    const binaryOrContentSource =
      att.sha256Hash && att.sha256Hash.length > 0
        ? `SHA256:${att.sha256Hash}::REF:${att.storageRef || ''}`
        : att.fileDataUrl && att.fileDataUrl.length > 0
          ? att.fileDataUrl
          : att.contentPreview || '';
    const canonicalAttachmentPayload = `${att.id}::${att.fileName || ''}::${att.mimeType || ''}::${att.sizeBytes ?? 0}::${binaryOrContentSource}`;
    return await CryptoUtils.computeSha256(canonicalAttachmentPayload);
  }

  /**
   * Generates a deterministic Canonical JSON representation of state records for SHA-256 deduplication
   * and integrity checking, including actual attachment binary content hashes.
   */
  public static async computeCanonicalHash(snapshot: IrmDatabaseSnapshot): Promise<string> {
    const attachmentDigests: Array<{
      id: string;
      fileName: string;
      sizeBytes: number;
      contentSha256: string;
      linksCount?: number;
      status?: string;
    }> = [];
    for (const a of snapshot.attachments || []) {
      attachmentDigests.push({
        id: a.id,
        fileName: a.fileName,
        sizeBytes: a.sizeBytes,
        contentSha256: await this.computeAttachmentContentHash(a),
        ...(a.links ? { linksCount: a.links.length } : {}),
        ...(a.status ? { status: a.status } : {}),
      });
    }

    const cleanObj = {
      businessProfile: snapshot.businessProfile || {},
      users: snapshot.users || [],
      roles: snapshot.roles || [],
      hotels: snapshot.hotels || [],
      suppliers: snapshot.suppliers || [],
      contracts: snapshot.contracts || [],
      inventoryLedger: snapshot.inventoryLedger || [],
      customers: snapshot.customers || [],
      reservations: snapshot.reservations || [],
      supplierRequests: snapshot.supplierRequests || [],
      statusHistory: snapshot.statusHistory || [],
      payments: snapshot.payments || [],
      issuedReceipts: snapshot.issuedReceipts || [],
      refunds: snapshot.refunds || [],
      customerTransactions: snapshot.customerTransactions || [],
      supplierTransactions: snapshot.supplierTransactions || [],
      financialAccounts: snapshot.financialAccounts || [],
      cashMovements: snapshot.cashMovements || [],
      ...(snapshot.expenses && snapshot.expenses.length > 0 ? { expenses: snapshot.expenses } : {}),
      ...(snapshot.creditOverrideApprovals && snapshot.creditOverrideApprovals.length > 0
        ? { creditOverrideApprovals: snapshot.creditOverrideApprovals }
        : {}),
      ...(snapshot.penaltyOverrideApprovals && snapshot.penaltyOverrideApprovals.length > 0
        ? { penaltyOverrideApprovals: snapshot.penaltyOverrideApprovals }
        : {}),
      ...(snapshot.customerInvoices && snapshot.customerInvoices.length > 0
        ? { customerInvoices: snapshot.customerInvoices }
        : {}),
      ...(snapshot.supplierInvoices && snapshot.supplierInvoices.length > 0
        ? { supplierInvoices: snapshot.supplierInvoices }
        : {}),
      ...(snapshot.invoicePaymentAllocations && snapshot.invoicePaymentAllocations.length > 0
        ? { invoicePaymentAllocations: snapshot.invoicePaymentAllocations }
        : {}),
      ...(snapshot.salesQuotations && snapshot.salesQuotations.length > 0
        ? { salesQuotations: snapshot.salesQuotations }
        : {}),
      ...(snapshot.inventoryAdjustments && snapshot.inventoryAdjustments.length > 0
        ? { inventoryAdjustments: snapshot.inventoryAdjustments }
        : {}),
      ...(snapshot.archiveRecords && snapshot.archiveRecords.length > 0
        ? { archiveRecords: snapshot.archiveRecords }
        : {}),
      ...(snapshot.commissionPartners && snapshot.commissionPartners.length > 0
        ? { commissionPartners: snapshot.commissionPartners }
        : {}),
      ...(snapshot.commissionRules && snapshot.commissionRules.length > 0
        ? { commissionRules: snapshot.commissionRules }
        : {}),
      ...(snapshot.commissionRecords && snapshot.commissionRecords.length > 0
        ? { commissionRecords: snapshot.commissionRecords }
        : {}),
      ...(snapshot.commissionPayouts && snapshot.commissionPayouts.length > 0
        ? { commissionPayouts: snapshot.commissionPayouts }
        : {}),
      ...(snapshot.commissionClawbackOffsets && snapshot.commissionClawbackOffsets.length > 0
        ? { commissionClawbackOffsets: snapshot.commissionClawbackOffsets }
        : {}),
      ...(snapshot.commissionClawbackCollections && snapshot.commissionClawbackCollections.length > 0
        ? { commissionClawbackCollections: snapshot.commissionClawbackCollections }
        : {}),
      ...(snapshot.taxAdjustments && snapshot.taxAdjustments.length > 0
        ? { taxAdjustments: snapshot.taxAdjustments }
        : {}),
      ...(snapshot.taxAndFeeRules && snapshot.taxAndFeeRules.length > 0
        ? { taxAndFeeRules: snapshot.taxAndFeeRules }
        : {}),
      ...(snapshot.taxLiabilityEntries && snapshot.taxLiabilityEntries.length > 0
        ? { taxLiabilityEntries: snapshot.taxLiabilityEntries }
        : {}),
      ...(snapshot.taxRemittances && snapshot.taxRemittances.length > 0
        ? { taxRemittances: snapshot.taxRemittances }
        : {}),
      ...(snapshot.commercialAdjustments && snapshot.commercialAdjustments.length > 0
        ? { commercialAdjustments: snapshot.commercialAdjustments }
        : {}),
      ...(snapshot.partyCommercialRelationships && snapshot.partyCommercialRelationships.length > 0
        ? { partyCommercialRelationships: snapshot.partyCommercialRelationships }
        : {}),
      ...(snapshot.partnerRelationships && snapshot.partnerRelationships.length > 0
        ? { partnerRelationships: snapshot.partnerRelationships }
        : {}),
      ...(snapshot.clientSupplierOffsets && snapshot.clientSupplierOffsets.length > 0
        ? { clientSupplierOffsets: snapshot.clientSupplierOffsets }
        : {}),
      ...(snapshot.withholdingTaxConfigs && snapshot.withholdingTaxConfigs.length > 0
        ? { withholdingTaxConfigs: snapshot.withholdingTaxConfigs }
        : {}),
      ...(snapshot.withholdingTaxRecords && snapshot.withholdingTaxRecords.length > 0
        ? { withholdingTaxRecords: snapshot.withholdingTaxRecords }
        : {}),
      ...(snapshot.taxPeriods && snapshot.taxPeriods.length > 0
        ? { taxPeriods: snapshot.taxPeriods }
        : {}),
      exchangeRates: snapshot.exchangeRates || [],
      attachments: attachmentDigests,
      auditLogs: snapshot.auditLogs || [],
      idempotencyRegistry: snapshot.idempotencyRegistry || [],
    };
    const canonicalJson = JSON.stringify(cleanObj, Object.keys(cleanObj).sort());
    return await CryptoUtils.computeSha256(canonicalJson);
  }

  /**
   * Packs IrmDatabaseSnapshot into standardized .irmbak binary buffer according to COMMAND 22 spec.
   */
  public static async createIrmbakArchive(params: ExportBackupParams): Promise<{
    binaryBuffer: Uint8Array;
    manifest: IrmbakManifest;
    canonicalHash: string;
    verificationProof?: ArchiveVerificationProof;
  }> {
    const snapshot = normalizeSnapshotForDualRolePartners(
      normalizeSnapshotForTaxLifecycle(
        normalizeSnapshotForCommissionLifecycle(structuredClone(params.snapshot))
      )
    );
    // COMMAND 36.3, 37.2 & 43: Block creating any backup containing broken commission/tax/dual-role references, duplicate IDs, or financial mismatches
    validateCommissionSnapshotIntegrityPure(snapshot);
    validateTaxLifecycleSnapshotIntegrityPure(snapshot);
    validateDualRolePartnersSnapshotIntegrityPure(snapshot);

    const canonicalHash = await this.computeCanonicalHash(snapshot);

    const attachments = snapshot.attachments || [];
    if (attachments.length > BACKUP_LIMITS.MAX_ATTACHMENTS_COUNT) {
      throw new Error(`عدد المرفقات (${attachments.length}) يتجاوز الحد الأقصى المسموح به (500 مرفق).`);
    }

    let recordsCount = 0;
    recordsCount += (snapshot.hotels || []).length;
    recordsCount += (snapshot.suppliers || []).length;
    recordsCount += (snapshot.contracts || []).length;
    recordsCount += (snapshot.customers || []).length;
    recordsCount += (snapshot.reservations || []).length;
    recordsCount += (snapshot.payments || []).length;
    recordsCount += (snapshot.financialAccounts || []).length;
    recordsCount += (snapshot.expenses || []).length;
    recordsCount += (snapshot.creditOverrideApprovals || []).length;
    recordsCount += (snapshot.penaltyOverrideApprovals || []).length;
    recordsCount += (snapshot.customerInvoices || []).length;
    recordsCount += (snapshot.supplierInvoices || []).length;
    recordsCount += (snapshot.invoicePaymentAllocations || []).length;
    recordsCount += (snapshot.salesQuotations || []).length;
    recordsCount += (snapshot.inventoryAdjustments || []).length;
    recordsCount += (snapshot.archiveRecords || []).length;
    recordsCount += (snapshot.commissionPartners || []).length;
    recordsCount += (snapshot.commissionRules || []).length;
    recordsCount += (snapshot.commissionRecords || []).length;
    recordsCount += (snapshot.commissionPayouts || []).length;
    recordsCount += (snapshot.commissionClawbackOffsets || []).length;
    recordsCount += (snapshot.commissionClawbackCollections || []).length;
    recordsCount += (snapshot.taxAdjustments || []).length;
    recordsCount += (snapshot.taxAndFeeRules || []).length;
    recordsCount += (snapshot.taxLiabilityEntries || []).length;
    recordsCount += (snapshot.taxRemittances || []).length;
    recordsCount += (snapshot.commercialAdjustments || []).length;
    recordsCount += (snapshot.partyCommercialRelationships || []).length;
    recordsCount += (snapshot.partnerRelationships || []).length;
    recordsCount += (snapshot.clientSupplierOffsets || []).length;
    recordsCount += (snapshot.withholdingTaxConfigs || []).length;
    recordsCount += (snapshot.withholdingTaxRecords || []).length;
    recordsCount += (snapshot.taxPeriods || []).length;

    if (recordsCount > BACKUP_LIMITS.MAX_TOTAL_RECORDS) {
      throw new Error(`عدد السجلات الكلي (${recordsCount}) يتجاوز الحد الأقصى الأمني المسموح به.`);
    }

    const now = new Date();
    const dateStamp = now.toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const uniqueSuffix = Math.floor(Math.random() * 900 + 100);
    const backupId = `BKP-${dateStamp}-${uniqueSuffix}`;

    const attachmentHashes: Record<string, string> = {};
    const attachmentBlobHashes: Record<string, string> = {};
    const attachmentBlobsBase64: Record<string, string> = {};
    const suppliedBlobs = params.attachmentBlobs || {};

    for (const att of attachments) {
      if (att.sizeBytes > BACKUP_LIMITS.MAX_ATTACHMENT_SIZE_BYTES) {
        throw new Error(`حجم المرفق (${att.fileName}) يتجاوز الحد الأقصى (25MB).`);
      }
      attachmentHashes[att.id] = await this.computeAttachmentContentHash(att);

      if (att.hasBinaryContent && att.storageRef && att.status !== 'DELETED') {
        const blobBytes = suppliedBlobs[att.storageRef];
        if (!blobBytes || blobBytes.byteLength === 0) {
          throw new Error(
            `فشل النسخ الاحتياطي للمرفقات: البيانات الثنائية للمرفق (${att.fileName || att.id}) غير موجودة في التخزين المحلي (${att.storageRef}).`
          );
        }
        if (blobBytes.byteLength > BACKUP_LIMITS.MAX_ATTACHMENT_SIZE_BYTES) {
          throw new Error(`حجم المحتوى الثنائي للمرفق (${att.fileName}) يتجاوز الحد الأقصى (25MB).`);
        }
        const computedRawSha = await CryptoUtils.computeSha256(blobBytes);
        if (att.sha256Hash && computedRawSha.toLowerCase() !== att.sha256Hash.toLowerCase()) {
          throw new Error(
            `فشل النسخ الاحتياطي للمرفقات: عدم تطابق بصمة SHA-256 للملف الثنائي (${att.fileName || att.id}) — يرجى فحص سلامة التخزين المحلي.`
          );
        }
        if (!attachmentBlobHashes[att.storageRef]) {
          attachmentBlobHashes[att.storageRef] = computedRawSha;
          attachmentBlobsBase64[att.storageRef] = encodeBytesToBase64(blobBytes);
        }
      }
    }

    // Also include any explicitly supplied blobs referenced in attachmentBlobs
    for (const [ref, blobBytes] of Object.entries(suppliedBlobs)) {
      if (!attachmentBlobHashes[ref] && blobBytes && blobBytes.byteLength > 0) {
        if (blobBytes.byteLength > BACKUP_LIMITS.MAX_ATTACHMENT_SIZE_BYTES) {
          throw new Error(`حجم ملف مرفق (${ref}) يتجاوز الحد الأقصى (25MB).`);
        }
        attachmentBlobHashes[ref] = await CryptoUtils.computeSha256(blobBytes);
        attachmentBlobsBase64[ref] = encodeBytesToBase64(blobBytes);
      }
    }

    const hasEmbeddedBlobs = Object.keys(attachmentBlobsBase64).length > 0;
    const payloadToSerialize = hasEmbeddedBlobs
      ? {
          __irmbakPayloadEnvelopeV2: true,
          snapshot,
          attachmentBlobsBase64,
        }
      : snapshot;

    const dataJson = JSON.stringify(payloadToSerialize);
    const rawDataBytes = new TextEncoder().encode(dataJson);

    const compressedDataBytes = deflateSync(rawDataBytes);

    let finalPayloadBytes: Uint8Array = compressedDataBytes;
    let encryptionMeta: IrmbakEncryptionMetadata = {
      isEncrypted: false,
      algorithm: 'AES-256-GCM',
      kdf: 'PBKDF2WithHmacSHA256',
      iterations: 600000,
      saltHex: '',
      ivHex: '',
      authTagHex: '',
    };

    if (params.passphrase && params.passphrase.trim() !== '') {
      const aadString = `formatVersion=1;backupId=${backupId};canonicalHash=${canonicalHash}`;
      const encrypted = await CryptoUtils.encryptAesGcm(compressedDataBytes, params.passphrase, aadString);
      finalPayloadBytes = encrypted.ciphertext;

      encryptionMeta = {
        isEncrypted: true,
        algorithm: 'AES-256-GCM',
        kdf: 'PBKDF2WithHmacSHA256',
        iterations: encrypted.iterations,
        saltHex: encrypted.saltHex,
        ivHex: encrypted.ivHex,
        authTagHex: encrypted.authTagHex,
      };
    }

    // Honest manifest metadata: .irmbak packs a compressed & AES-256-GCM encrypted canonical JSON snapshot,
    // NOT a raw SQLite VACUUM INTO database file. Do not claim vacuumIntoVerified = true when VACUUM INTO was not executed.
    const resolvedPlatform = params.platform || 'web';
    const hasTaxGovernanceCollections =
      (snapshot.taxLiabilityEntries || []).length > 0 ||
      (snapshot.taxRemittances || []).length > 0 ||
      (snapshot.commercialAdjustments || []).length > 0 ||
      (snapshot.partyCommercialRelationships || []).length > 0 ||
      (snapshot.clientSupplierOffsets || []).length > 0 ||
      (snapshot.withholdingTaxConfigs || []).length > 0 ||
      (snapshot.withholdingTaxRecords || []).length > 0 ||
      (snapshot.taxPeriods || []).length > 0;
    const manifest: IrmbakManifest = {
      backupId,
      appName: 'IRM Pro',
      appVersion: '2026.1.0',
      createdAt: now.toISOString(),
      sourcePlatform: resolvedPlatform,
      tablesCount: hasTaxGovernanceCollections ? 39 : 31,
      recordsCount,
      canonicalDataHash: canonicalHash,
      attachmentsCount: attachments.length,
      totalSizeBytes: 0,
      databaseFileName: `IRM_Pro_Backup_${backupId}.irmbak`,
      sha256Checksum: canonicalHash,
      sizeBytes: 0,
      walModeVerified: resolvedPlatform === 'android' || resolvedPlatform === 'ios',
      vacuumIntoVerified: false,
      destination: 'LOCAL_FILE',
      uploadStatus: 'SUCCESS',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'RETAINED',
      isLatest: true,
    };

    const payloadSha256 = await CryptoUtils.computeSha256(finalPayloadBytes);
    const commissionCollectionsSummary = buildCommissionCollectionsSummary(snapshot);

    const metadataHeader: IrmbakMetadataHeader = {
      formatVersion: 1,
      appVersion: '2026.1.0',
      schemaVersion: CURRENT_BACKUP_SCHEMA_VERSION,
      manifest,
      encryptionMetadata: encryptionMeta,
      attachmentHashes,
      ...(hasEmbeddedBlobs ? { attachmentBlobHashes } : {}),
      commissionCollectionsSummary,
      payloadSha256,
    };

    const textEncoder = new TextEncoder();
    let metadataJsonBytes = textEncoder.encode(JSON.stringify(metadataHeader));
    let totalLength = 32 + metadataJsonBytes.length + finalPayloadBytes.length;

    // Converge exact serialized byte length into manifest.sizeBytes & totalSizeBytes without circular hash dependencies
    for (let pass = 0; pass < 4; pass++) {
      manifest.totalSizeBytes = totalLength;
      manifest.sizeBytes = totalLength;
      const nextJsonBytes = textEncoder.encode(JSON.stringify(metadataHeader));
      const nextTotalLength = 32 + nextJsonBytes.length + finalPayloadBytes.length;
      metadataJsonBytes = nextJsonBytes;
      if (nextTotalLength === totalLength) {
        break;
      }
      totalLength = nextTotalLength;
    }

    const primaryHeader = new Uint8Array(32);
    const magicBytes = textEncoder.encode(this.MAGIC_STRING);
    primaryHeader.set(magicBytes, 0);

    const view = new DataView(primaryHeader.buffer);
    view.setUint32(16, metadataJsonBytes.length, false);
    view.setUint16(20, 1, false);
    const flagsBits = (1 /* isCompressed */) | (params.passphrase && params.passphrase.trim() !== '' ? 2 /* isEncrypted */ : 0);
    view.setUint16(22, flagsBits, false);

    if (totalLength > BACKUP_LIMITS.MAX_FILE_SIZE_BYTES) {
      throw new Error(`حجم ملف النسخة (${(totalLength / 1024 / 1024).toFixed(1)}MB) يتجاوز الحد الأقصى (100MB).`);
    }

    const buf = new ArrayBuffer(totalLength);
    const archiveBuffer = new Uint8Array(buf);
    archiveBuffer.set(primaryHeader, 0);
    archiveBuffer.set(metadataJsonBytes, 32);
    archiveBuffer.set(finalPayloadBytes, 32 + metadataJsonBytes.length);

    const binaryArchiveSha256 = await CryptoUtils.computeSha256(archiveBuffer);
    manifest.totalSizeBytes = totalLength;
    manifest.sizeBytes = totalLength;
    manifest.sha256Checksum = binaryArchiveSha256;

    let verificationProof: ArchiveVerificationProof | undefined;
    if (params.passphrase && params.passphrase.trim() !== '') {
      // Authenticate the produced encrypted archive via real AES-256-GCM decryption & tag check before issuing proof
      await this.parseIrmbakArchive(archiveBuffer, params.passphrase);
      verificationProof = await this.issueVerificationProof({
        backupId,
        archiveSha256: binaryArchiveSha256,
        canonicalDataHash: canonicalHash,
        payloadSha256,
        saltHex: encryptionMeta.saltHex,
        ivHex: encryptionMeta.ivHex,
        authTagHex: encryptionMeta.authTagHex,
        iterations: encryptionMeta.iterations,
      });
    }

    return {
      binaryBuffer: archiveBuffer,
      manifest,
      canonicalHash,
      verificationProof,
    };
  }

  /**
   * Parses and validates .irmbak binary buffer according to COMMAND 22 spec,
   * including canonical data hash verification and per-attachment SHA-256 content verification.
   */
  public static async parseIrmbakArchive(
    buffer: Uint8Array,
    passphrase?: string
  ): Promise<ParsedIrmbakFile> {
    if (buffer.length > BACKUP_LIMITS.MAX_FILE_SIZE_BYTES) {
      throw new Error(`الملف تالف أو يتجاوز الحد الأقصى لحجم التخزين (100MB).`);
    }

    if (buffer.length < 32) {
      throw new Error('الملف تالف: حجم الملف أقل من الترويسة الأوّلية 32 بايت.');
    }

    const primaryView = new DataView(buffer.buffer, buffer.byteOffset, 32);
    const magicText = new TextDecoder('ascii').decode(buffer.subarray(0, 16)).replace(/\0/g, '');

    if (!magicText.startsWith(this.MAGIC_STRING)) {
      throw new Error('صيغة الملف غير مدعومة (Invalid Magic Header — يتطلب صيغة .irmbak المعتمدة).');
    }

    const headerLength = primaryView.getUint32(16, false);
    const formatVersion = primaryView.getUint16(20, false);
    const flagsBits = primaryView.getUint16(22, false);

    const isCompressed = (flagsBits & 0x0001) !== 0;
    const isEncrypted = (flagsBits & 0x0002) !== 0;

    const parsedHeader: FixedPrimaryHeader = {
      magicBytes: magicText,
      headerLength,
      formatVersion,
      isCompressed,
      isEncrypted,
    };

    if (32 + headerLength > buffer.length) {
      throw new Error('الملف تالف: طول الترويسة الوصفية يتجاوز حجم الملف التخزيني.');
    }

    const metadataBytes = buffer.subarray(32, 32 + headerLength);
    const metadataJson = new TextDecoder('utf-8').decode(metadataBytes);

    let metadata: IrmbakMetadataHeader;
    try {
      metadata = JSON.parse(metadataJson);
    } catch {
      throw new Error('تلف في هيكلية البيانات الوصفية (Metadata JSON corrupted).');
    }

    const payloadBytes = buffer.subarray(32 + headerLength);

    let compressedPayload = payloadBytes;

    if (isEncrypted) {
      if (!passphrase || passphrase.trim() === '') {
        throw new Error('ENCRYPTION_PASSPHRASE_REQUIRED');
      }

      const encMeta = metadata.encryptionMetadata;
      if (!encMeta || !encMeta.saltHex || !encMeta.ivHex || !encMeta.authTagHex) {
        throw new Error('بيانات التشفير الوصفية ناقصة في الترويسة.');
      }

      const aadString = `formatVersion=${formatVersion};backupId=${metadata.manifest.backupId};canonicalHash=${metadata.manifest.canonicalDataHash}`;

      compressedPayload = await CryptoUtils.decryptAesGcm(
        payloadBytes,
        passphrase,
        encMeta.saltHex,
        encMeta.ivHex,
        encMeta.authTagHex,
        encMeta.iterations || 210000,
        aadString
      );
    }

    let rawDataBytes = compressedPayload;
    if (isCompressed) {
      try {
        rawDataBytes = inflateSync(compressedPayload);
      } catch {
        throw new Error('فشل فك ضغط البيانات الاحتياطية (تلف في الحمولة المضغوطة).');
      }
    }

    if (rawDataBytes.length > BACKUP_LIMITS.MAX_DECOMPRESSED_SIZE_BYTES) {
      throw new Error(`حجم البيانات الفعلي بعد فك الضغط (${(rawDataBytes.length / 1024 / 1024).toFixed(1)}MB) يتجاوز الحد الأقصى الوقائي (250MB).`);
    }

    if (compressedPayload.length > 0 && rawDataBytes.length / compressedPayload.length > BACKUP_LIMITS.MAX_COMPRESSION_RATIO) {
      throw new Error('تم رفض الملف: نسبة الضغط غير طبيعية (Zip Bomb Protection Triggered).');
    }

    const rawJson = new TextDecoder('utf-8').decode(rawDataBytes);
    let parsedRawObj: any;
    try {
      parsedRawObj = JSON.parse(rawJson);
    } catch {
      throw new Error('تلف في سجلات الأرشيف، تعذر تحليل كائن البيانات الرسمية.');
    }

    // Backward-compatible envelope detection:
    // - V2 envelope: { __irmbakPayloadEnvelopeV2: true, snapshot, attachmentBlobsBase64 }
    // - Legacy V1 payload: IrmDatabaseSnapshot directly
    let snapshot: IrmDatabaseSnapshot;
    const restoredAttachmentBlobs: Record<string, Uint8Array> = {};

    if (parsedRawObj && parsedRawObj.__irmbakPayloadEnvelopeV2 === true && parsedRawObj.snapshot) {
      snapshot = parsedRawObj.snapshot as IrmDatabaseSnapshot;
      const rawBlobsMap = parsedRawObj.attachmentBlobsBase64 || {};
      for (const [ref, b64] of Object.entries(rawBlobsMap)) {
        if (typeof b64 !== 'string' || b64.length === 0) {
          throw new Error(`تلف في بيانات المرفق الثنائي (${ref}) داخل الأرشيف الاحتياطي.`);
        }
        try {
          restoredAttachmentBlobs[ref] = decodeBase64ToBytes(b64);
        } catch {
          throw new Error(`فشل فك ترميز البيانات الثنائية للمرفق (${ref}) — الملف تالف.`);
        }
      }
    } else {
      snapshot = parsedRawObj as IrmDatabaseSnapshot;
    }

    // Verify per-attachment metadata hashes against metadata.attachmentHashes
    const expectedAttachmentHashes = metadata.attachmentHashes || {};
    const restoredAttachments = snapshot.attachments || [];

    if (Object.keys(expectedAttachmentHashes).length !== restoredAttachments.length) {
      throw new Error(
        `فشل التحقق من سلامة المرفقات: عدد المرفقات في الأرشيف (${restoredAttachments.length}) لا يطابق السجل الموثق (${Object.keys(expectedAttachmentHashes).length}).`
      );
    }

    for (const att of restoredAttachments) {
      const expectedAttHash = expectedAttachmentHashes[att.id];
      if (!expectedAttHash) {
        throw new Error(`فشل التحقق من سلامة المرفقات: المرفق (${att.id}) غير مسجل في جدول البصمات.`);
      }
      const computedAttHash = await this.computeAttachmentContentHash(att);
      if (computedAttHash.toLowerCase() !== expectedAttHash.toLowerCase()) {
        throw new Error(`فشل التحقق من سلامة المرفقات: محتوى المرفق (${att.fileName || att.id}) تالف أو تم التلاعب به.`);
      }
    }

    // COMMAND 34: Verify every binary attachment blob hash & reference integrity
    const expectedBlobHashes = metadata.attachmentBlobHashes || {};
    for (const [storageRef, expectedSha] of Object.entries(expectedBlobHashes)) {
      const bytes = restoredAttachmentBlobs[storageRef];
      if (!bytes || bytes.byteLength === 0) {
        throw new Error(
          `فشل التحقق من سلامة المرفقات الثنائية: الملف المرجعي (${storageRef}) مفقود من الأرشيف الاحتياطي.`
        );
      }
      const computedSha = await CryptoUtils.computeSha256(bytes);
      if (computedSha.toLowerCase() !== expectedSha.toLowerCase()) {
        throw new Error(
          `فشل التحقق من بصمة SHA-256 للملف الثنائي (${storageRef}) — محتوى المرفق تالف أو تم التلاعب به.`
        );
      }
    }

    for (const att of restoredAttachments) {
      if (att.hasBinaryContent && att.storageRef && att.status !== 'DELETED') {
        const bytes = restoredAttachmentBlobs[att.storageRef];
        if (!bytes || bytes.byteLength === 0) {
          throw new Error(
            `فشل استعادة المرفقات: البيانات الثنائية للمرفق (${att.fileName || att.id}) مفقودة في الأرشيف.`
          );
        }
        const computedSha = await CryptoUtils.computeSha256(bytes);
        if (att.sha256Hash && computedSha.toLowerCase() !== att.sha256Hash.toLowerCase()) {
          throw new Error(
            `فشل التحقق من بصمة SHA-256 للمرفق (${att.fileName || att.id}) بعد فك الأرشيف — الملف تالف.`
          );
        }
      }
    }

    const canonicalHash = await this.computeCanonicalHash(snapshot);
    if (
      metadata.manifest?.canonicalDataHash &&
      canonicalHash.toLowerCase() !== metadata.manifest.canonicalDataHash.toLowerCase()
    ) {
      throw new Error('فشل التحقق من البصمة الكانونية للأرشيف (Canonical SHA-256 Mismatch — بيانات محرفة أو تالفة).');
    }

    if (metadata.payloadSha256) {
      const actualPayloadSha256 = await CryptoUtils.computeSha256(payloadBytes);
      if (actualPayloadSha256.toLowerCase() !== metadata.payloadSha256.toLowerCase()) {
        throw new Error('فشل التحقق من سلامة حمولة النسخة الاحتياطية (Payload SHA-256 Mismatch — الملف تالف أو تم التلاعب به).');
      }
    }

    // COMMAND 36.3, 37.2 & 43: Safe non-destructive upgrade for legacy backups missing commission, tax, or dual-role collections
    normalizeSnapshotForCommissionLifecycle(snapshot);
    normalizeSnapshotForTaxLifecycle(snapshot);
    normalizeSnapshotForDualRolePartners(snapshot);

    // COMMAND 36.3: If header includes commissionCollectionsSummary (schemaVersion >= 2), verify exact payload counts
    if (metadata.commissionCollectionsSummary) {
      const actualSummary = buildCommissionCollectionsSummary(snapshot);
      const exp = metadata.commissionCollectionsSummary;
      if (
        actualSummary.partnersCount !== exp.partnersCount ||
        actualSummary.rulesCount !== exp.rulesCount ||
        actualSummary.recordsCount !== exp.recordsCount ||
        actualSummary.payoutsCount !== exp.payoutsCount ||
        actualSummary.clawbackOffsetsCount !== exp.clawbackOffsetsCount ||
        actualSummary.clawbackCollectionsCount !== exp.clawbackCollectionsCount ||
        actualSummary.commissionCashMovementsCount !== exp.commissionCashMovementsCount
      ) {
        throw new Error(
          'فشل التحقق من محتوى مجموعات العمولات في النسخة الاحتياطية: عدد السجلات الفعلي لا يطابق الملخص الموثق في الترويسة.'
        );
      }
    }

    // COMMAND 36.3, 37.2 & 43: Validate full commission, tax & dual-role referential/financial integrity before returning parsed snapshot
    validateCommissionSnapshotIntegrityPure(snapshot);
    validateTaxLifecycleSnapshotIntegrityPure(snapshot);
    validateDualRolePartnersSnapshotIntegrityPure(snapshot);

    return {
      header: parsedHeader,
      metadata,
      snapshot,
      attachmentBlobs: restoredAttachmentBlobs,
      canonicalHash,
    };
  }

  /**
   * FINAL-01 Fail-Safe Pre-Upload Cryptographic Verification:
   * - Validates full .irmbak container structure, metadata boundaries, AES-256-GCM parameters, and payloadSha256.
   * - Requires REAL cryptographic authentication:
   *   1) Full AES-256-GCM decryption & tag/AAD/integrity authentication (`parseIrmbakArchive`) when passphrase is provided, OR
   *   2) Non-forgeable HMAC-SHA256 `verificationProof` issued by BackupFormatEngine bound to the exact archive SHA-256.
   * - Rejects fabricated, truncated, plaintext, tampered, or unverified archives BEFORE any network request.
   */
  public static async validateEncryptedArchiveForCloudUpload(params: {
    binaryBuffer: Uint8Array;
    passphrase?: string;
    verificationProof?: ArchiveVerificationProof;
    expectedSha256?: string;
    manifestJson?: string;
  }): Promise<{
    verified: boolean;
    backupId: string;
    canonicalDataHash: string;
    actualSha256: string;
    iterations: number;
    verificationProof: ArchiveVerificationProof;
  }> {
    const buffer = params.binaryBuffer;
    if (!buffer || buffer.byteLength > BACKUP_LIMITS.MAX_FILE_SIZE_BYTES || buffer.byteLength < 64) {
      throw new Error('رفض الرفع: حجم أرشيف النسخة الاحتياطية غير صالح أو مبتور.');
    }

    const primaryView = new DataView(buffer.buffer, buffer.byteOffset, 32);
    const magicText = new TextDecoder('ascii').decode(buffer.subarray(0, 16)).replace(/\0/g, '');
    if (!magicText.startsWith(this.MAGIC_STRING)) {
      throw new Error('رفض الرفع: ترويسة الملف غير صالحة أو غير مدعومة (يجب أن يكون ملف .irmbak معتمد).');
    }

    const headerLength = primaryView.getUint32(16, false);
    const formatVersion = primaryView.getUint16(20, false);
    const flagsBits = primaryView.getUint16(22, false);
    const isCompressed = (flagsBits & 0x0001) !== 0;
    const isEncrypted = (flagsBits & 0x0002) !== 0;

    if (!isEncrypted) {
      throw new Error('رفض الرفع: يجب أن تكون النسخة الاحتياطية مشفرة بالكامل (AES-256-GCM). تم رفض الأرشيف غير المشفر.');
    }
    if (!isCompressed) {
      throw new Error('رفض الرفع: أعلام ضغط الحاوية غير متوافقة مع صيغة .irmbak المعتمدة.');
    }
    if (headerLength < 32 || 32 + headerLength >= buffer.byteLength) {
      throw new Error('رفض الرفع: هيكلية الترويسة أو حدود الحمولة تالفة أو مبتورة.');
    }

    const payloadBytes = buffer.subarray(32 + headerLength);
    if (payloadBytes.byteLength < 16) {
      throw new Error('رفض الرفع: الحمولة المشفرة ناقصة أو تالفة.');
    }

    let metadata: IrmbakMetadataHeader;
    try {
      const metadataJson = new TextDecoder('utf-8').decode(buffer.subarray(32, 32 + headerLength));
      metadata = JSON.parse(metadataJson);
    } catch (err: any) {
      throw new Error(`رفض الرفع: تلف في هيكلية بيانات الترويسة الوصفية (${err.message || err}).`);
    }

    const encMeta = metadata?.encryptionMetadata;
    const hexRegex = /^[a-f0-9]+$/i;
    if (
      !metadata?.manifest?.backupId ||
      !metadata?.manifest?.canonicalDataHash ||
      !encMeta ||
      encMeta.isEncrypted !== true ||
      encMeta.algorithm !== 'AES-256-GCM' ||
      encMeta.kdf !== 'PBKDF2WithHmacSHA256' ||
      !encMeta.saltHex ||
      !hexRegex.test(encMeta.saltHex) ||
      encMeta.saltHex.length !== 32 ||
      !encMeta.ivHex ||
      !hexRegex.test(encMeta.ivHex) ||
      encMeta.ivHex.length !== 24 ||
      !encMeta.authTagHex ||
      !hexRegex.test(encMeta.authTagHex) ||
      encMeta.authTagHex.length !== 32 ||
      typeof encMeta.iterations !== 'number' ||
      encMeta.iterations < 210000
    ) {
      throw new Error('رفض الرفع: بيانات التشفير الوصفية أو المعرفات الموثقة غير مكتملة.');
    }

    if (formatVersion < 1) {
      throw new Error('رفض الرفع: رقم إصدار حاوية النسخة الاحتياطية غير مدعوم.');
    }

    const actualPayloadSha256 = await CryptoUtils.computeSha256(payloadBytes);
    if (
      !metadata.payloadSha256 ||
      metadata.payloadSha256.toLowerCase() !== actualPayloadSha256.toLowerCase()
    ) {
      throw new Error('رفض الرفع: فشل التحقق من بصمة حمولة الأرشيف المشفرة (Payload SHA-256 Mismatch).');
    }

    const actualSha256 = await CryptoUtils.computeSha256(buffer);

    if (params.expectedSha256 && params.expectedSha256.trim()) {
      if (actualSha256.toLowerCase() !== params.expectedSha256.trim().toLowerCase()) {
        throw new Error('رفض الرفع: فشل مطابقة بصمة SHA-256 لبايتات الأرشيف الفعلية (احتمال تعديل أو تلف الملف).');
      }
    }

    if (params.manifestJson && params.manifestJson.trim()) {
      let parsedManifest: any;
      try {
        parsedManifest = JSON.parse(params.manifestJson);
      } catch {
        throw new Error('رفض الرفع: ملف Manifest المرفق غير صالح JSON.');
      }
      if (parsedManifest.backupId && parsedManifest.backupId !== metadata.manifest.backupId) {
        throw new Error('رفض الرفع: تعارض معرف النسخة بين الترويسة وملف Manifest.');
      }
      if (
        parsedManifest.canonicalDataHash &&
        parsedManifest.canonicalDataHash !== metadata.manifest.canonicalDataHash
      ) {
        throw new Error('رفض الرفع: تعارض البصمة القانونية للبيانات بين الترويسة وملف Manifest.');
      }
      if (
        parsedManifest.sha256Checksum &&
        parsedManifest.sha256Checksum.toLowerCase() !== actualSha256.toLowerCase()
      ) {
        throw new Error('رفض الرفع: عدم تطابق بصمة SHA-256 في Manifest مع محتوى الأرشيف الثنائي.');
      }
    }

    const expectedAttestationFields = {
      backupId: metadata.manifest.backupId,
      archiveSha256: actualSha256,
      canonicalDataHash: metadata.manifest.canonicalDataHash,
      payloadSha256: actualPayloadSha256,
      saltHex: encMeta.saltHex,
      ivHex: encMeta.ivHex,
      authTagHex: encMeta.authTagHex,
      iterations: encMeta.iterations,
    };

    if (params.passphrase && params.passphrase.trim() !== '') {
      // Real cryptographic AES-256-GCM authentication tag, AAD, decompression, and snapshot integrity verification
      try {
        await this.parseIrmbakArchive(buffer, params.passphrase);
      } catch (err: any) {
        throw new Error(`رفض الرفع: فشل التحقق التشفيري الفعلي من الأرشيف (${err.message || err}).`);
      }
      if (params.verificationProof) {
        // Reject only if proof targets a different archive/backup identity; rotated runtime HMAC key after cold restart is superseded by successful AES-GCM authentication
        if (
          params.verificationProof.backupId !== expectedAttestationFields.backupId ||
          params.verificationProof.archiveSha256.toLowerCase() !== expectedAttestationFields.archiveSha256.toLowerCase() ||
          params.verificationProof.payloadSha256.toLowerCase() !== expectedAttestationFields.payloadSha256.toLowerCase()
        ) {
          throw new Error('رفض الرفع: شهادة التوثيق المرفقة لا تطابق الأرشيف الحالي أو تم تعديل الأرشيف بعد توثيقه.');
        }
      }
      const issuedProof = await this.issueVerificationProof(expectedAttestationFields);
      return {
        verified: true,
        backupId: metadata.manifest.backupId,
        canonicalDataHash: metadata.manifest.canonicalDataHash,
        actualSha256,
        iterations: encMeta.iterations,
        verificationProof: issuedProof,
      };
    }

    if (!params.verificationProof) {
      throw new Error(
        'رفض الرفع: يتطلب الأرشيف المشفر توثيقاً تشفيرياً فعلياً (AES-256-GCM Authentication أو إعادة التحقق بكلمة المرور).'
      );
    }

    const proofValid = await this.verifyAttestationProof(
      params.verificationProof,
      expectedAttestationFields
    );
    if (!proofValid) {
      throw new Error(
        'رفض الرفع: تعذر التحقق التشفيري من شهادة توثيق الأرشيف (مفتاح التوثيق غير متاح بعد إعادة التشغيل أو تم تعديل الملف).'
      );
    }

    return {
      verified: true,
      backupId: metadata.manifest.backupId,
      canonicalDataHash: metadata.manifest.canonicalDataHash,
      actualSha256,
      iterations: encMeta.iterations,
      verificationProof: params.verificationProof,
    };
  }
}
