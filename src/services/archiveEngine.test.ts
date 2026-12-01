import test from 'node:test';
import assert from 'node:assert/strict';
import { irmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import {
  evaluateArchiveEligibilityPure,
  evaluateArchivePermissionPure,
  filterArchiveRecordsPure,
  previewBulkArchivePure,
} from './archiveEngine';
import { buildPartyStatementByCurrency } from './irmEngine';
import { BackupFormatEngine } from './backupFormatEngine';
import { restoreService } from './restoreService';

async function resetAsAdmin(): Promise<IrmDatabaseSnapshot> {
  await irmRepository.init();
  await (irmRepository as any).commitState(createInitialSeedSnapshot());
  await irmRepository.verifyPinAndLogin('1234', 'USR-01');
  return irmRepository.getSnapshot();
}

/**
 * Helper: Creates a clean isolated snapshot mutated via repository commit-safe seed copy
 * or builds real eligible/ineligible test entities using the repository itself.
 */
async function setupRichArchiveScenario() {
  await resetAsAdmin();
  const snap = createInitialSeedSnapshot();

  // Inspect existing seed records so we always ground tests in real snapshot state
  const activeRes = snap.reservations.find(
    (r) => r.status === 'CONFIRMED' || r.status === 'TENTATIVE'
  );
  assert.ok(activeRes, 'Seed must contain at least one active reservation');

  // Create a clean COMPLETED & 100% settled reservation by transitioning or seeding a clean record via restoreService
  // Better yet: clone snapshot and inject explicit, deterministic test fixtures for every entity state,
  // then commit via restoreService (the official validated staging path) so irmRepository holds real records!
  const staged = structuredClone(snap);

  // 1) Completed + 100% financially & operationally settled reservation (ELIGIBLE)
  const completedSettledRes = structuredClone(activeRes);
  completedSettledRes.id = 'RES-C35-ELIGIBLE-01';
  completedSettledRes.reservationNumber = 'IRM-2026-C35-01';
  completedSettledRes.status = 'COMPLETED';
  completedSettledRes.operationalStatus = 'CHECKED_OUT';
  completedSettledRes.paymentStatus = 'PAID';
  completedSettledRes.totalSellAmount = 2000;
  completedSettledRes.paidAmount = 2000;
  completedSettledRes.remainingBalance = 0;
  completedSettledRes.totalSupplyCost = 1500;
  completedSettledRes.supplierPaidAmount = 1500;
  completedSettledRes.contractId = null;
  completedSettledRes.version = 1;
  staged.reservations.push(completedSettledRes);

  // 2) Completed reservation with UNRESOLVED financial balance (INELIGIBLE)
  const completedUnpaidRes = structuredClone(activeRes);
  completedUnpaidRes.id = 'RES-C35-UNPAID-02';
  completedUnpaidRes.reservationNumber = 'IRM-2026-C35-02';
  completedUnpaidRes.status = 'COMPLETED';
  completedUnpaidRes.operationalStatus = 'CHECKED_OUT';
  completedUnpaidRes.paymentStatus = 'PARTIALLY_PAID';
  completedUnpaidRes.totalSellAmount = 3000;
  completedUnpaidRes.paidAmount = 1000;
  completedUnpaidRes.remainingBalance = 2000;
  completedUnpaidRes.totalSupplyCost = 2000;
  completedUnpaidRes.supplierPaidAmount = 2000;
  completedUnpaidRes.contractId = null;
  completedUnpaidRes.version = 1;
  staged.reservations.push(completedUnpaidRes);

  // 3) Eligible EXPIRED contract with ZERO active reservations
  const baseContract = staged.contracts[0];
  assert.ok(baseContract, 'Seed must contain a contract');
  const expiredContract = structuredClone(baseContract);
  expiredContract.id = 'CNT-C35-EXPIRED-01';
  expiredContract.contractNumber = 'CNT-2025-EXP-C35';
  expiredContract.status = 'EXPIRED';
  expiredContract.startDate = '2025-01-01';
  expiredContract.endDate = '2025-12-31';
  expiredContract.version = 1;
  staged.contracts.push(expiredContract);

  // 4) Contract with active commitment (baseContract has active seed reservation linked!)
  const activeContract = staged.contracts.find((c) =>
    staged.reservations.some(
      (r) =>
        r.contractId === c.id &&
        (r.status === 'CONFIRMED' || r.status === 'TENTATIVE' || r.status === 'REQUEST')
    )
  );
  assert.ok(activeContract, 'Need contract with active reservation commitment');

  // 5) Eligible REJECTED quotation + Ineligible ISSUED quotation (awaiting acceptance)
  const baseQuo = (staged.salesQuotations || [])[0];
  const cust0 = staged.customers[0];
  const hotel0 = staged.hotels[0];
  const sup0 = staged.suppliers[0];

  const makeQuo = (id: string, num: string, status: 'REJECTED' | 'ISSUED' | 'EXPIRED') => ({
    ...(baseQuo
      ? structuredClone(baseQuo)
      : {
          versionNumber: 1,
          parentQuotationId: null,
          customerId: cust0.id,
          customerName: cust0.fullName,
          hotelId: hotel0.id,
          hotelNameAr: hotel0.nameAr,
          supplierId: sup0.id,
          supplierName: sup0.tradeName,
          contractId: null,
          contractNumber: null,
          supplyType: 'ON_REQUEST' as const,
          currency: 'SAR' as const,
          issueDate: '2026-10-01',
          expiryDate: '2026-10-15',
          checkIn: '2026-12-01',
          checkOut: '2026-12-04',
          nightsCount: 3,
          lineItems: [],
          subtotalAmount: 1500,
          discountAmount: 0,
          taxesAndFeesAmount: 0,
          totalAmount: 1500,
          estimatedSupplyCost: 1200,
          estimatedGrossProfit: 300,
          estimatedNetProfit: 300,
          marginPercent: 20,
          termsAndConditions: 'شروط قياسية',
          notes: '',
          convertedReservationId: null,
          convertedReservationNumber: null,
          convertedAt: null,
          createdBy: 'المدير العام',
          createdByUserId: 'USR-01',
          createdAt: '2026-10-01T10:00:00Z',
          updatedAt: '2026-10-01T10:00:00Z',
          version: 1,
          auditHistory: [],
        }),
    id,
    quotationNumber: num,
    status,
    convertedReservationId: null,
    convertedReservationNumber: null,
    convertedAt: null,
    archivedAt: null,
    version: 1,
  });

  if (!staged.salesQuotations) staged.salesQuotations = [];
  const eligibleQuo = makeQuo('QUO-C35-REJECTED-01', 'QUO-2026-C35-REJ', 'REJECTED');
  const awaitingQuo = makeQuo('QUO-C35-ISSUED-02', 'QUO-2026-C35-ISS', 'ISSUED');
  const eligibleExpiredQuo = makeQuo('QUO-C35-EXPIRED-03', 'QUO-2026-C35-EXP', 'EXPIRED');
  staged.salesQuotations.push(eligibleQuo, awaitingQuo, eligibleExpiredQuo);

  // 6) Eligible PAID Customer Invoice + Ineligible OPEN Customer Invoice
  if (!staged.customerInvoices) staged.customerInvoices = [];
  const paidInv = {
    id: 'CINV-C35-PAID-01',
    invoiceNumber: 'INV-C-2026-C35-PAID',
    customerId: cust0.id,
    customerName: cust0.fullName,
    issueDate: '2026-10-01',
    dueDate: '2026-10-15',
    paymentTermCode: 'NET_15' as const,
    currency: 'SAR' as const,
    linkedReservationIds: [completedSettledRes.id],
    linkedReservationNumbers: [completedSettledRes.reservationNumber],
    partyType: 'CUSTOMER' as const,
    lineItems: [],
    subtotalAmount: 2000,
    discountAmount: 0,
    creditNotesAndAdjustmentsAmount: 0,
    totalAmount: 2000,
    paidAmount: 2000,
    outstandingBalance: 0,
    status: 'PAID' as const,
    notes: 'فاتورة مسددة بالكامل',
    createdBy: 'المدير العام',
    issuedBy: 'المدير العام',
    issuedAt: '2026-10-01T10:00:00Z',
    createdAt: '2026-10-01T10:00:00Z',
    updatedAt: '2026-10-02T10:00:00Z',
    version: 1,
    linkedTransactionIds: [],
    adjustments: [],
    auditHistory: [],
  };

  const openInv = {
    ...structuredClone(paidInv),
    id: 'CINV-C35-OPEN-02',
    invoiceNumber: 'INV-C-2026-C35-OPEN',
    linkedReservationIds: [completedUnpaidRes.id],
    linkedReservationNumbers: [completedUnpaidRes.reservationNumber],
    totalAmount: 3000,
    paidAmount: 1000,
    outstandingBalance: 2000,
    status: 'PARTIALLY_PAID' as const,
    notes: 'فاتورة ذات رصيد متبقٍ مفتوح',
  };
  staged.customerInvoices.push(paidInv, openInv);

  // Commit staged snapshot via official applyRestoredSnapshot so repository state is valid & persisted
  await irmRepository.applyRestoredSnapshot(staged);
  await irmRepository.switchActiveUser('USR-01', '1234');

  return {
    snapshot: irmRepository.getSnapshot(),
    activeResId: activeRes.id,
    completedSettledResId: completedSettledRes.id,
    completedUnpaidResId: completedUnpaidRes.id,
    expiredContractId: expiredContract.id,
    activeContractId: activeContract.id,
    eligibleQuoId: eligibleQuo.id,
    awaitingQuoId: awaitingQuo.id,
    eligibleExpiredQuoId: eligibleExpiredQuo.id,
    paidInvId: paidInv.id,
    openInvId: openInv.id,
  };
}

// ============================================================================
// TESTS 1, 2, 3: Reservation Archiving Rules
// ============================================================================
test('C35-01, C35-02 & C35-03: Archive eligible completed reservation; reject active reservation & unresolved financial balance', async () => {
  const ctx = await setupRichArchiveScenario();

  // Test 2: Reject active reservation
  const activeEval = irmRepository.previewArchiveEligibility('RESERVATION', ctx.activeResId);
  assert.equal(activeEval.eligible, false);
  assert.equal(activeEval.blockingCode, 'ACTIVE_STATUS');
  assert.ok(activeEval.requiredActionAr && activeEval.requiredActionAr.length > 5);

  const rejectActive = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.activeResId,
    reason: 'محاولة أرشفة حجز نشط غير مكتمل',
  });
  assert.equal(rejectActive.success, false);
  assert.equal(rejectActive.errorCode, 'ACTIVE_STATUS');

  // Test 3: Reject completed reservation with unresolved financial balance
  const unpaidResOutcome = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedUnpaidResId,
    reason: 'محاولة أرشفة حجز برصيد غير مسوى',
  });
  assert.equal(unpaidResOutcome.success, false);
  assert.equal(unpaidResOutcome.errorCode, 'UNRESOLVED_FINANCIAL_BALANCE');
  assert.ok(unpaidResOutcome.requiredActionAr);

  // Test 1: Archive eligible completed & settled reservation
  const okOutcome = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedSettledResId,
    reason: 'إغلاق مالي وتشغيلي كامل بعد مغادرة النزيل',
    retentionPolicyRef: 'FISCAL_7Y_READONLY',
    expectedEntityVersion: 1,
    idempotencyKey: 'C35-IDEM-RES-01',
  });
  assert.equal(okOutcome.success, true, okOutcome.messageAr);
  assert.ok(okOutcome.archiveRecord);
  assert.equal(okOutcome.archiveRecord!.archiveStatus, 'ARCHIVED');
  assert.equal(okOutcome.archiveRecord!.originalReference, 'IRM-2026-C35-01');
  assert.equal(okOutcome.archiveRecord!.previousStatus, 'COMPLETED');
  assert.equal(okOutcome.archiveRecord!.retentionPolicyRef, 'FISCAL_7Y_READONLY');

  const resAfter = irmRepository
    .getSnapshot()
    .reservations.find((r) => r.id === ctx.completedSettledResId)!;
  assert.ok(resAfter.archivedAt, 'Reservation must carry archivedAt marker');
  assert.equal(resAfter.status, 'COMPLETED', 'Original business status must NOT be overwritten');
});

// ============================================================================
// TESTS 4 & 5: Sales Quotation Archiving Rules
// ============================================================================
test('C35-04 & C35-05: Archive eligible rejected quotation & reject quotation awaiting acceptance', async () => {
  const ctx = await setupRichArchiveScenario();

  // Test 5: Reject quotation awaiting acceptance (ISSUED)
  const rejectIssued = await irmRepository.archiveSingleRecord({
    entityType: 'SALES_QUOTATION',
    entityId: ctx.awaitingQuoId,
    reason: 'محاولة أرشفة عرض سعر قيد الانتظار',
  });
  assert.equal(rejectIssued.success, false);
  assert.equal(rejectIssued.errorCode, 'AWAITING_ACCEPTANCE_OR_CONVERSION');
  assert.ok(rejectIssued.requiredActionAr);

  // Test 4: Archive eligible REJECTED quotation
  const okQuo = await irmRepository.archiveSingleRecord({
    entityType: 'SALES_QUOTATION',
    entityId: ctx.eligibleQuoId,
    reason: 'العميل رفض عرض السعر رسمياً — حفظ في الأرشيف',
    idempotencyKey: 'C35-IDEM-QUO-01',
  });
  assert.equal(okQuo.success, true, okQuo.messageAr);
  assert.equal(okQuo.archiveRecord!.originalReference, 'QUO-2026-C35-REJ');
  assert.equal(okQuo.archiveRecord!.previousStatus, 'REJECTED');
});

// ============================================================================
// TESTS 6 & 7: Contract Archiving Rules
// ============================================================================
test('C35-06 & C35-07: Archive eligible expired contract & reject contract with active commitments', async () => {
  const ctx = await setupRichArchiveScenario();

  // Test 7: Reject contract with active commitments
  const rejectActiveContract = await irmRepository.archiveSingleRecord({
    entityType: 'CONTRACT',
    entityId: ctx.activeContractId,
    reason: 'محاولة أرشفة عقد نشط مرتبط بحجوزات',
  });
  assert.equal(rejectActiveContract.success, false);
  assert.ok(
    rejectActiveContract.errorCode === 'ACTIVE_STATUS' ||
      rejectActiveContract.errorCode === 'ACTIVE_RESERVATIONS_LINKED'
  );

  // Also test an EXPIRED contract that STILL has an active reservation -> MUST reject with ACTIVE_RESERVATIONS_LINKED!
  const snapNow = structuredClone(irmRepository.getSnapshot());
  const contractUnderTest = snapNow.contracts.find((c) => c.id === ctx.activeContractId)!;
  contractUnderTest.status = 'EXPIRED';
  const expiredWithActiveEval = evaluateArchiveEligibilityPure(snapNow, 'CONTRACT', ctx.activeContractId);
  assert.equal(expiredWithActiveEval.eligible, false);
  assert.equal(expiredWithActiveEval.blockingCode, 'ACTIVE_RESERVATIONS_LINKED');

  // Test 6: Archive eligible completed/expired contract with zero active reservations
  const okContract = await irmRepository.archiveSingleRecord({
    entityType: 'CONTRACT',
    entityId: ctx.expiredContractId,
    reason: 'انتهاء مدة عقد موسم 2025 وخلوه من أي التزامات نشطة',
    idempotencyKey: 'C35-IDEM-CNT-01',
  });
  assert.equal(okContract.success, true, okContract.messageAr);
  assert.equal(okContract.archiveRecord!.originalReference, 'CNT-2025-EXP-C35');
});

// ============================================================================
// TESTS 8 & 9: Invoice Archiving Rules
// ============================================================================
test('C35-08 & C35-09: Reject invoice with outstanding balance & archive eligible paid invoice', async () => {
  const ctx = await setupRichArchiveScenario();

  // Test 8: Reject invoice with outstanding balance
  const rejectOpenInv = await irmRepository.archiveSingleRecord({
    entityType: 'CUSTOMER_INVOICE',
    entityId: ctx.openInvId,
    reason: 'محاولة أرشفة فاتورة لم تُسدد بالكامل',
  });
  assert.equal(rejectOpenInv.success, false);
  assert.equal(rejectOpenInv.errorCode, 'OUTSTANDING_INVOICE_BALANCE');

  // Test 9: Archive eligible PAID invoice
  const okPaidInv = await irmRepository.archiveSingleRecord({
    entityType: 'CUSTOMER_INVOICE',
    entityId: ctx.paidInvId,
    reason: 'الفاتورة مسددة بالكامل 100% — أرشفة تنظيمية',
    idempotencyKey: 'C35-IDEM-INV-01',
  });
  assert.equal(okPaidInv.success, true, okPaidInv.messageAr);
  assert.equal(okPaidInv.archiveRecord!.originalReference, 'INV-C-2026-C35-PAID');
});

// ============================================================================
// TESTS 10 & 11: Bulk Archive (Eligible Batch & Mixed Batch with Honest Skipping)
// ============================================================================
test('C35-10 & C35-11: Bulk archive eligible records & honestly report skipped ineligible records in a mixed batch', async () => {
  const ctx = await setupRichArchiveScenario();

  // Test 11: Mixed batch (2 eligible + 2 ineligible) MUST report PARTIAL, NEVER COMPLETED!
  const mixedTargets = [
    { entityType: 'RESERVATION' as const, entityId: ctx.completedSettledResId },
    { entityType: 'RESERVATION' as const, entityId: ctx.activeResId }, // Ineligible
    { entityType: 'SALES_QUOTATION' as const, entityId: ctx.eligibleQuoId },
    { entityType: 'CUSTOMER_INVOICE' as const, entityId: ctx.openInvId }, // Ineligible
  ];

  // Preview first (pure, zero mutation)
  const preview = irmRepository.previewBulkArchive(mixedTargets);
  assert.equal(preview.totalRequested, 4);
  assert.equal(preview.eligibleCount, 2);
  assert.equal(preview.ineligibleCount, 2);

  const mixedResult = await irmRepository.bulkArchiveRecords({
    targets: mixedTargets,
    reason: 'أرشفة جماعية لدفعة مراجعة الربع المغلق',
    idempotencyKey: 'C35-IDEM-BULK-MIXED',
  });
  assert.equal(mixedResult.batchStatus, 'PARTIAL', 'Mixed batch MUST NOT report COMPLETED');
  assert.equal(mixedResult.success, false, 'Mixed batch with skipped items MUST NOT falsely claim full success');
  assert.equal(mixedResult.archivedCount, 2);
  assert.equal(mixedResult.skippedCount, 2);
  const skippedItems = mixedResult.results.filter((r) => r.status === 'SKIPPED');
  assert.equal(skippedItems.length, 2);
  assert.ok(skippedItems.every((s) => s.reasonAr.length > 5 && Boolean(s.requiredActionAr)));

  // Test 10: Pure eligible batch -> COMPLETED
  const pureEligibleResult = await irmRepository.bulkArchiveRecords({
    targets: [
      { entityType: 'CONTRACT', entityId: ctx.expiredContractId },
      { entityType: 'CUSTOMER_INVOICE', entityId: ctx.paidInvId },
      { entityType: 'SALES_QUOTATION', entityId: ctx.eligibleExpiredQuoId },
    ],
    reason: 'أرشفة جماعية للسجلات المكتملة المؤهلة فقط',
    idempotencyKey: 'C35-IDEM-BULK-ALL-OK',
  });
  assert.equal(pureEligibleResult.batchStatus, 'COMPLETED');
  assert.equal(pureEligibleResult.success, true);
  assert.equal(pureEligibleResult.archivedCount, 3);
  assert.equal(pureEligibleResult.skippedCount, 0);
});

// ============================================================================
// TESTS 12 & 13: Safe Restore + Duplicate Archive Prevention (Idempotency & Already-Archived)
// ============================================================================
test('C35-12 & C35-13: Restore archived record safely without duplicating entries & prevent duplicate archive operations', async () => {
  const ctx = await setupRichArchiveScenario();

  // Archive once with idempotency key
  const first = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedSettledResId,
    reason: 'أرشفة أولية لاختبار الاستعادة ومنع التكرار',
    idempotencyKey: 'C35-DUP-GUARD-01',
  });
  assert.equal(first.success, true);
  const arcId = first.archiveRecord!.id;

  // Test 13A: Exact idempotency replay returns alreadyProcessed without creating a 2nd archive record
  const replay = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedSettledResId,
    reason: 'أرشفة أولية لاختبار الاستعادة ومنع التكرار',
    idempotencyKey: 'C35-DUP-GUARD-01',
  });
  assert.equal(replay.success, true);
  assert.equal(replay.alreadyProcessed, true);
  assert.equal(
    (irmRepository.getSnapshot().archiveRecords || []).filter(
      (r) => r.entityId === ctx.completedSettledResId
    ).length,
    1
  );

  // Test 13B: New attempt with different key against ALREADY archived record is rejected!
  const dupNewKey = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedSettledResId,
    reason: 'محاولة أرشفة مكررة لسجل مؤرشف أصلاً',
    idempotencyKey: 'C35-DUP-GUARD-02',
  });
  assert.equal(dupNewKey.success, false);
  assert.equal(dupNewKey.errorCode, 'ALREADY_ARCHIVED');

  // Test 12: Restore archived record
  const countsBeforeRestore = {
    custTx: irmRepository.getSnapshot().customerTransactions.length,
    supTx: irmRepository.getSnapshot().supplierTransactions.length,
    payments: irmRepository.getSnapshot().payments.length,
    cash: irmRepository.getSnapshot().cashMovements.length,
    invLedger: irmRepository.getSnapshot().inventoryLedger.length,
  };

  const restoreRes = await irmRepository.restoreArchivedRecord({
    archiveRecordId: arcId,
    reason: 'استعادة السجل لمراجعة إدارية مطلوبة من العميل',
    expectedArchiveVersion: 1,
    idempotencyKey: 'C35-RESTORE-IDEM-01',
  });
  assert.equal(restoreRes.success, true, restoreRes.messageAr);
  assert.equal(restoreRes.archiveRecord!.archiveStatus, 'RESTORED');
  assert.ok(restoreRes.archiveRecord!.restoredAt);
  assert.equal(restoreRes.archiveRecord!.restoredByUserId, 'USR-01');

  const snapAfter = irmRepository.getSnapshot();
  const restoredRes = snapAfter.reservations.find((r) => r.id === ctx.completedSettledResId)!;
  assert.equal(restoredRes.archivedAt, null, 'archivedAt must be cleared after restoration');

  // Verify ZERO duplication of financial or inventory records upon restoration!
  assert.equal(snapAfter.customerTransactions.length, countsBeforeRestore.custTx);
  assert.equal(snapAfter.supplierTransactions.length, countsBeforeRestore.supTx);
  assert.equal(snapAfter.payments.length, countsBeforeRestore.payments);
  assert.equal(snapAfter.cashMovements.length, countsBeforeRestore.cash);
  assert.equal(snapAfter.inventoryLedger.length, countsBeforeRestore.invLedger);

  // Second restore attempt on already restored record must be rejected
  const dupRestore = await irmRepository.restoreArchivedRecord({
    archiveRecordId: arcId,
    reason: 'محاولة استعادة مكررة',
  });
  assert.equal(dupRestore.success, false);
});

// ============================================================================
// TESTS 14, 15, 16 & 17: Historical Financial, Statement, Inventory & Attachment Integrity
// ============================================================================
test('C35-14, C35-15, C35-16 & C35-17: Preserve customer/supplier statements, ledger balances, inventory history & attachment access', async () => {
  const ctx = await setupRichArchiveScenario();

  // Attach a real binary PDF to the eligible completed reservation BEFORE archiving
  const pdfBytes = new TextEncoder().encode('%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n');
  const imp = await irmRepository.importAttachment({
    originalFileName: 'archived_res_voucher.pdf',
    declaredMimeType: 'application/pdf',
    bytes: pdfBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: ctx.completedSettledResId,
    referenceCode: 'IRM-2026-C35-01',
  });
  assert.equal(imp.success, true, imp.messageAr);
  const attId = imp.attachment!.id;

  const beforeSnap = irmRepository.getSnapshot();
  const resTarget = beforeSnap.reservations.find((r) => r.id === ctx.completedSettledResId)!;

  // Capture exact baseline statements, ledgers, and inventory history
  const custStmtBefore = buildPartyStatementByCurrency(
    beforeSnap.customerTransactions.filter((t) => t.customerId === resTarget.customerId),
    resTarget.currency
  );
  const supStmtBefore = buildPartyStatementByCurrency(
    beforeSnap.supplierTransactions.filter((t) => t.supplierId === resTarget.supplierId),
    resTarget.currency
  );
  const custTxSnapshotBefore = JSON.stringify(beforeSnap.customerTransactions);
  const supTxSnapshotBefore = JSON.stringify(beforeSnap.supplierTransactions);
  const paymentsBefore = JSON.stringify(beforeSnap.payments);
  const cashBefore = JSON.stringify(beforeSnap.cashMovements);
  const invLedgerBefore = JSON.stringify(beforeSnap.inventoryLedger);

  // Archive reservation AND expired contract AND paid invoice
  const arcRes = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedSettledResId,
    reason: 'اختبار سلامة الكشوف والمخزون والمرفقات بعد الأرشفة',
  });
  assert.equal(arcRes.success, true);

  const arcCnt = await irmRepository.archiveSingleRecord({
    entityType: 'CONTRACT',
    entityId: ctx.expiredContractId,
    reason: 'أرشفة عقد منتهٍ مع حفظ سجل المخزون التاريخي',
  });
  assert.equal(arcCnt.success, true);

  const afterSnap = irmRepository.getSnapshot();

  // Test 14: Customer & Supplier statements 100% preserved
  const custStmtAfter = buildPartyStatementByCurrency(
    afterSnap.customerTransactions.filter((t) => t.customerId === resTarget.customerId),
    resTarget.currency
  );
  const supStmtAfter = buildPartyStatementByCurrency(
    afterSnap.supplierTransactions.filter((t) => t.supplierId === resTarget.supplierId),
    resTarget.currency
  );
  assert.deepEqual(custStmtAfter, custStmtBefore, 'Customer statement MUST remain identical');
  assert.deepEqual(supStmtAfter, supStmtBefore, 'Supplier statement MUST remain identical');

  // Test 15: Financial ledger balances & records byte-for-byte preserved
  assert.equal(JSON.stringify(afterSnap.customerTransactions), custTxSnapshotBefore);
  assert.equal(JSON.stringify(afterSnap.supplierTransactions), supTxSnapshotBefore);
  assert.equal(JSON.stringify(afterSnap.payments), paymentsBefore);
  assert.equal(JSON.stringify(afterSnap.cashMovements), cashBefore);

  // Test 16: Inventory ledger history byte-for-byte preserved
  assert.equal(JSON.stringify(afterSnap.inventoryLedger), invLedgerBefore);

  // Test 17: Attachment remains linked, accessible, and downloadable with verified SHA-256!
  const linkedAtts = irmRepository.getAttachmentsForEntity('RESERVATION', ctx.completedSettledResId);
  assert.ok(linkedAtts.some((a) => a.id === attId), 'Attachment link MUST survive archiving');
  const dl = await irmRepository.downloadAttachment(attId);
  assert.equal(dl.success, true, dl.messageAr);
  assert.equal(dl.sha256Verified, true);
  assert.deepEqual(dl.bytes, pdfBytes);
});

// ============================================================================
// TESTS 18 & 19: RBAC Enforcement & Complete Audit Trail
// ============================================================================
test('C35-18 & C35-19: Enforce granular Archive RBAC & record every archive, restore, and denied attempt in Audit Trail', async () => {
  const ctx = await setupRichArchiveScenario();

  // Switch to Booking Specialist (USR-02): has ARCHIVE_VIEW only (NO ARCHIVE_RECORD, NO ARCHIVE_BULK, NO ARCHIVE_RESTORE)
  await irmRepository.switchActiveUser('USR-02', '1234');
  const viewBooking = irmRepository.getArchiveRecords();
  assert.equal(viewBooking.allowed, true);

  const auditBeforeDenied = irmRepository.getSnapshot().auditLogs.length;
  const deniedSingle = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedSettledResId,
    reason: 'محاولة أرشفة من موظف غير مخوّل',
  });
  assert.equal(deniedSingle.success, false);
  assert.equal(deniedSingle.errorCode, 'UNAUTHORIZED');
  assert.equal(
    irmRepository.getSnapshot().auditLogs.length,
    auditBeforeDenied + 1,
    'Denied archive attempt MUST be audited'
  );
  assert.equal(irmRepository.getSnapshot().auditLogs[0].actionType, 'ARCHIVE');

  const deniedBulk = await irmRepository.bulkArchiveRecords({
    targets: [{ entityType: 'RESERVATION', entityId: ctx.completedSettledResId }],
    reason: 'محاولة أرشفة جماعية من موظف غير مخوّل',
  });
  assert.equal(deniedBulk.batchStatus, 'REJECTED');

  // Switch to Accountant (USR-03): has ARCHIVE_VIEW + ARCHIVE_RECORD, NO ARCHIVE_BULK, NO ARCHIVE_RESTORE
  await irmRepository.switchActiveUser('USR-03', '1234');
  const acctSingle = await irmRepository.archiveSingleRecord({
    entityType: 'CUSTOMER_INVOICE',
    entityId: ctx.paidInvId,
    reason: 'أرشفة فاتورة مسددة بواسطة المحاسب المخوّل',
  });
  assert.equal(acctSingle.success, true, acctSingle.messageAr);

  const acctDeniedRestore = await irmRepository.restoreArchivedRecord({
    archiveRecordId: acctSingle.archiveRecord!.id,
    reason: 'محاولة استعادة من محاسب غير مخول بالاستعادة',
  });
  assert.equal(acctDeniedRestore.success, false);
  assert.equal(acctDeniedRestore.errorCode, 'UNAUTHORIZED');

  // Pure RBAC check for inactive user
  const inactiveCheck = evaluateArchivePermissionPure({
    user: { ...irmRepository.getSnapshot().users[0], isActive: false },
    roles: irmRepository.getSnapshot().roles,
    action: 'VIEW',
  });
  assert.equal(inactiveCheck.allowed, false);

  // Switch back to Admin (USR-01): authorized to restore & search archive records
  await irmRepository.switchActiveUser('USR-01', '1234');
  const adminRestore = await irmRepository.restoreArchivedRecord({
    archiveRecordId: acctSingle.archiveRecord!.id,
    reason: 'استعادة معتمدة بواسطة المدير العام للمراجعة',
  });
  assert.equal(adminRestore.success, true);

  // Verify Audit Trail records archive, denial, and restore
  const logs = irmRepository.getSnapshot().auditLogs;
  assert.ok(logs.some((l) => l.actionType === 'ARCHIVE' && l.newValue === 'REJECTED_UNAUTHORIZED'));
  assert.ok(logs.some((l) => l.actionType === 'ARCHIVE' && l.entityId === ctx.paidInvId));
  assert.ok(logs.some((l) => l.actionType === 'RESTORE' && l.entityId === ctx.paidInvId));

  // Verify search & filtering pure helper
  const filtered = filterArchiveRecordsPure(irmRepository.getSnapshot().archiveRecords || [], {
    entityType: 'CUSTOMER_INVOICE',
    archiveStatus: 'RESTORED',
    searchQuery: 'INV-C-2026-C35-PAID',
  });
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, acctSingle.archiveRecord!.id);
});

// ============================================================================
// TEST 20: .irmbak Backup & Restore Compatibility (Archive Metadata + Legacy Backups)
// ============================================================================
test('C35-20: Preserve archive metadata & restored history across .irmbak backup/restore AND remain 100% compatible with legacy backups', async () => {
  const ctx = await setupRichArchiveScenario();

  const arc1 = await irmRepository.archiveSingleRecord({
    entityType: 'RESERVATION',
    entityId: ctx.completedSettledResId,
    reason: 'أرشفة لاختبار النسخ الاحتياطي والاستعادة',
    retentionPolicyRef: 'FISCAL_7Y_READONLY',
  });
  assert.equal(arc1.success, true);

  const arc2 = await irmRepository.archiveSingleRecord({
    entityType: 'SALES_QUOTATION',
    entityId: ctx.eligibleQuoId,
    reason: 'أرشفة عرض مرفوض قبل إنشاء نسخة .irmbak',
  });
  assert.equal(arc2.success, true);

  const snapWithArchive = irmRepository.getSnapshot();
  const activeBlobs = await irmRepository.collectActiveAttachmentBlobsForBackup(snapWithArchive);

  // 1) Create encrypted .irmbak archive containing archiveRecords & archivedAt fields
  const { binaryBuffer } = await BackupFormatEngine.createIrmbakArchive({
    snapshot: snapWithArchive,
    attachmentBlobs: activeBlobs,
    passphrase: 'IRM-C35-BACKUP-KEY',
    platform: 'web',
  });

  // Reset active DB to clean state, then restore from .irmbak
  await resetAsAdmin();
  assert.equal((irmRepository.getSnapshot().archiveRecords || []).length, 0);

  let committedRestored: IrmDatabaseSnapshot | undefined;
  const restoreOut = await restoreService.executeRestore({
    archiveBuffer: binaryBuffer,
    passphrase: 'IRM-C35-BACKUP-KEY',
    activeSnapshot: irmRepository.getSnapshot(),
    commitStateCallback: async (nextState) => {
      committedRestored = nextState;
    },
  });
  assert.equal(restoreOut.success, true, restoreOut.messageAr);
  assert.ok(committedRestored);
  const restoredSnap: IrmDatabaseSnapshot = committedRestored;
  assert.equal((restoredSnap.archiveRecords || []).length, 2);
  const restoredArcRes = restoredSnap.reservations.find(
    (r) => r.id === ctx.completedSettledResId
  )!;
  assert.ok(restoredArcRes.archivedAt, 'archivedAt on original reservation MUST survive .irmbak restore');

  // 2) Legacy backup compatibility: snapshot created WITHOUT archiveRecords field at all
  const legacySnap = createInitialSeedSnapshot();
  delete (legacySnap as Partial<IrmDatabaseSnapshot>).archiveRecords;
  const { binaryBuffer: legacyBuf } = await BackupFormatEngine.createIrmbakArchive({
    snapshot: legacySnap,
    platform: 'web',
  });
  const parsedLegacy = await BackupFormatEngine.parseIrmbakArchive(legacyBuf);
  assert.ok(parsedLegacy.snapshot);
  assert.equal(parsedLegacy.snapshot.archiveRecords, undefined);
});
