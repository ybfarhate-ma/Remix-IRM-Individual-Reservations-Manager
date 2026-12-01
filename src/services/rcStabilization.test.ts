import test from 'node:test';
import assert from 'node:assert/strict';
import { createCleanProductionSnapshot, createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import { IrmRepository } from '../repositories/irmRepository';
import { sqliteEngine } from '../database/sqliteEngine';
import { BackupFormatEngine } from './backupFormatEngine';
import { RestoreService } from './restoreService';
import { PersonalizedWorkspaceService } from './personalizedWorkspaceService';
import { densityBus } from '../utils/irmUiHelpers';
import {
  buildFinancialReconciliationReportPure,
  buildInvoiceLineItemsFromReservationsPure,
  calculateInvoicePreviewTotalsPure,
  createCustomerInvoiceTransactional,
  createCustomerReservationTransactional,
  createSupplierInvoiceTransactional,
  executeReservationCancellationOrNoShowTransactional,
  issueCustomerInvoiceTransactional,
  issueSupplierInvoiceTransactional,
} from './irmEngine';
import {
  recordTaxLiabilityEntriesFromSourceTransactional,
  recordTaxRemittanceTransactional,
} from './taxGovernanceEngine';
import {
  buildTaxAnalyticsReportPure,
  buildTaxGovernanceCurrencySummaryPure,
} from './taxAndFeeEngine';
import type { TaxAndFeeRule } from '../types/irm';

function makeLocalStorageMock(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

function withMockLocalStorage(fn: () => void): void {
  const g = globalThis as unknown as { localStorage?: Storage };
  const prev = g.localStorage;
  g.localStorage = makeLocalStorageMock();
  try {
    fn();
  } finally {
    if (prev === undefined) {
      delete g.localStorage;
    } else {
      g.localStorage = prev;
    }
  }
}

function makeVatRule(inclusive = false): TaxAndFeeRule {
  return {
    id: inclusive ? 'TR-RC-VAT-INC' : 'TR-RC-VAT-EXC',
    code: inclusive ? 'VAT_15_INC' : 'VAT_15_EXC',
    nameAr: 'ضريبة القيمة المضافة 15%',
    kind: 'TAX',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    calculationBase: 'NET_BASE',
    inclusive,
    ratePercent: 15,
    fixedAmount: null,
    currency: 'SAR',
    applyOrder: 10,
    applyOnPreviousRules: false,
    isActive: true,
    outputTaxLiability: true,
    allowDiscountReduction: true,
    version: 1,
  };
}

function makePassThroughFeeRule(): TaxAndFeeRule {
  return {
    id: 'TR-RC-MUN',
    code: 'MUN_40_SAR',
    nameAr: 'رسوم بلدية عابرة',
    kind: 'FEE',
    calculationMethod: 'FIXED',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    calculationBase: 'NET_BASE',
    inclusive: false,
    ratePercent: null,
    fixedAmount: 40,
    currency: 'SAR',
    applyOrder: 20,
    applyOnPreviousRules: false,
    isActive: true,
    outputTaxLiability: false,
    allowDiscountReduction: false,
    version: 1,
  };
}

// ============================================================================
// RC-02: Per-User UI Density Isolation
// ============================================================================
test('RC-02: densityBus & PersonalizedWorkspaceService isolate UI density per user and ignore legacy global key', () => {
  withMockLocalStorage(() => {
    // Seed a legacy global key that must NOT leak into users
    globalThis.localStorage.setItem('irm_ui_density_mode', 'COMPACT');

    // Unauthenticated state defaults strictly to STANDARD
    PersonalizedWorkspaceService.setActiveUserContext(null);
    densityBus.syncForUser(null);
    assert.equal(densityBus.getMode(), 'STANDARD');

    // User A sets COMPACT
    PersonalizedWorkspaceService.setActiveUserContext('USR-ADMIN-A');
    densityBus.syncForUser('USR-ADMIN-A');
    assert.equal(densityBus.getMode(), 'STANDARD');
    densityBus.setMode('COMPACT');
    assert.equal(PersonalizedWorkspaceService.getUserDensityPreference('USR-ADMIN-A'), 'COMPACT');

    // Switching to User B resets to B's own preference (STANDARD default), then B sets COMFORTABLE
    PersonalizedWorkspaceService.setActiveUserContext('USR-STAFF-B');
    densityBus.syncForUser('USR-STAFF-B');
    assert.equal(densityBus.getMode(), 'STANDARD');
    densityBus.setMode('COMFORTABLE');
    assert.equal(PersonalizedWorkspaceService.getUserDensityPreference('USR-STAFF-B'), 'COMFORTABLE');

    // Logging out reverts to STANDARD without overwriting either user's stored preference
    PersonalizedWorkspaceService.setActiveUserContext(null);
    densityBus.syncForUser(null);
    assert.equal(densityBus.getMode(), 'STANDARD');

    // Re-authenticating as User A and User B restores each user's isolated density preference
    PersonalizedWorkspaceService.setActiveUserContext('USR-ADMIN-A');
    densityBus.syncForUser('USR-ADMIN-A');
    assert.equal(densityBus.getMode(), 'COMPACT');

    PersonalizedWorkspaceService.setActiveUserContext('USR-STAFF-B');
    densityBus.syncForUser('USR-STAFF-B');
    assert.equal(densityBus.getMode(), 'COMFORTABLE');
  });
});

// ============================================================================
// RC-04: Invoice Preview Totals Precision (4,100.00 SAR & Tax-Inclusive/Exclusive)
// ============================================================================
test('RC-04: calculateInvoicePreviewTotalsPure matches createCustomerInvoiceTransactional down to the cent on 4,100.00 SAR & non-divisible nights', () => {
  // 1. Exact 4,100.00 SAR 4-night rounding case (4 * 869.57 = 3478.28 vs explicitSubtotalAmount 3478.26)
  const preview4100 = calculateInvoicePreviewTotalsPure([
    {
      description: 'إقامة 4 ليالٍ شاملة الضريبة',
      quantity: 4,
      unitPrice: 869.57,
      explicitSubtotalAmount: 3478.26,
      taxAmount: 621.74,
      discountAmount: 0,
    },
  ]);
  assert.equal(preview4100.subtotalAmount, 3478.26);
  assert.equal(preview4100.taxAmount, 621.74);
  assert.equal(preview4100.totalAmount, 4100);

  // 2. Non-divisible 3-night reservation + tax-inclusive vs tax-exclusive roundtrip parity
  let state = createInitialSeedSnapshot();
  const incResTx = createCustomerReservationTransactional({
    state,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T10:00:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-11-12',
      checkOut: '2026-11-16',
      leadGuestName: 'ضيف تقريب 4100',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      taxAndFeeRules: [makeVatRule(true)],
      supplierConfirmationNumber: 'SUP-4100-INC',
      notes: '',
      tentativeExpiresAt: null,
      idempotencyKey: 'IDEMP-RC04-RES-INC',
      rooms: [
        {
          roomTypeId: 'RM-STD',
          roomTypeNameAr: 'غرفة قياسية',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          buyRatePerNight: 800,
          sellRatePerNight: 1025, // 4 * 1025 = 4,100.00 SAR gross inclusive!
          mealPlan: 'RO',
        },
      ],
    },
  });
  assert.equal(incResTx.result.success, true, incResTx.result.messageAr);
  state = incResTx.committedState;
  const resInc = incResTx.result.data!;
  assert.equal(resInc.totalSellAmount, 4100);

  const excResTx = createCustomerReservationTransactional({
    state,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T10:05:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-11-12',
      checkOut: '2026-11-15',
      leadGuestName: 'ضيف غير قابل للقسمة 3 ليالٍ',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      taxAndFeeRules: [makeVatRule(false)],
      supplierConfirmationNumber: 'SUP-3N-EXC',
      notes: '',
      tentativeExpiresAt: null,
      idempotencyKey: 'IDEMP-RC04-RES-EXC',
      rooms: [
        {
          roomTypeId: 'RM-STD',
          roomTypeNameAr: 'غرفة قياسية',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          buyRatePerNight: 250,
          sellRatePerNight: 333.33, // 3 * 333.33 = 999.99 + 150 = 1149.99
          mealPlan: 'RO',
        },
      ],
    },
  });
  assert.equal(excResTx.result.success, true, excResTx.result.messageAr);
  state = excResTx.committedState;
  const resExc = excResTx.result.data!;

  const builtIncItems = buildInvoiceLineItemsFromReservationsPure({
    partyType: 'CUSTOMER',
    reservations: [resInc],
    hotels: state.hotels,
  });
  const previewInc = calculateInvoicePreviewTotalsPure(builtIncItems);
  assert.equal(previewInc.totalAmount, 4100);

  const invIncTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-11-10',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [resInc.id],
    lineItems: builtIncItems,
    issueImmediately: true,
    referenceDateIso: '2026-11-10',
    idempotencyKey: 'IDEMP-RC04-INC-4100',
    nowIso: '2026-11-10T10:10:00Z',
  });
  assert.equal(invIncTx.result.success, true, invIncTx.result.messageAr);
  assert.equal(invIncTx.result.data!.totalAmount, previewInc.totalAmount);
  assert.equal(invIncTx.result.data!.subtotalAmount, previewInc.subtotalAmount);
  assert.equal(invIncTx.result.data!.taxAmount, previewInc.taxAmount);

  const builtExcItems = buildInvoiceLineItemsFromReservationsPure({
    partyType: 'CUSTOMER',
    reservations: [resExc],
    hotels: state.hotels,
  });
  const previewExc = calculateInvoicePreviewTotalsPure(builtExcItems);
  const invExcTx = createCustomerInvoiceTransactional({
    state: invIncTx.committedState,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-11-10',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [resExc.id],
    lineItems: builtExcItems,
    issueImmediately: true,
    referenceDateIso: '2026-11-10',
    idempotencyKey: 'IDEMP-RC04-EXC-3N',
    nowIso: '2026-11-10T10:12:00Z',
  });
  assert.equal(invExcTx.result.success, true, invExcTx.result.messageAr);
  assert.equal(invExcTx.result.data!.totalAmount, previewExc.totalAmount);
});

// ============================================================================
// RC-08: Exact Binary Archive Size Consistency inside Header Manifest
// ============================================================================
test('RC-08: Serialized metadataHeader inside .irmbak archive records exact manifest.sizeBytes and manifest.totalSizeBytes equal to archive buffer byteLength', async () => {
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: createInitialSeedSnapshot(),
    passphrase: 'StrongArchiveVerify#2026',
    platform: 'web',
  });

  const exactLen = archive.binaryBuffer.byteLength;
  assert.equal(archive.manifest.sizeBytes, exactLen);
  assert.equal(archive.manifest.totalSizeBytes, exactLen);

  // Read serialized JSON header directly from binaryBuffer bytes (beyond 32-byte primary header)
  const primaryView = new DataView(
    archive.binaryBuffer.buffer,
    archive.binaryBuffer.byteOffset,
    32
  );
  const metaLen = primaryView.getUint32(16, false);
  const headerJsonText = new TextDecoder().decode(
    archive.binaryBuffer.subarray(32, 32 + metaLen)
  );
  const parsedHeader = JSON.parse(headerJsonText);

  assert.equal(parsedHeader.manifest.sizeBytes, exactLen);
  assert.equal(parsedHeader.manifest.totalSizeBytes, exactLen);
});

// ============================================================================
// FOCUSED VERIFICATION 1: Tax Adjustment After Cancellation & Ledger Reconciliation
// ============================================================================
test('FOCUSED-VERIFICATION-1: Cancellation tax adjustment reconciles open tax liabilities, prevents orphaned balances, and blocks duplicate posting/over-remittance', () => {
  let state = createInitialSeedSnapshot();
  const vatRule = makeVatRule(false);
  const munRule = makePassThroughFeeRule();

  const ctrFv1 = state.contracts.find((c) => c.id === 'CON-2026-01')!;
  ctrFv1.startDate = '2026-09-01';
  ctrFv1.endDate = '2026-12-31';
  ctrFv1.structuredCancellationPolicy = {
    id: 'POL-FV1-FREE',
    titleAr: 'إلغاء مجاني قبل 2 يوم من الوصول',
    freeCancellationDaysBeforeArrival: 2,
    cutoffTimeLocal: '14:00',
    afterDeadlineCustomerPenalty: {
      ruleType: 'PERCENTAGE',
      value: 50,
      descriptionAr: '50% بعد المهلة',
    },
    afterDeadlineSupplierPenalty: {
      ruleType: 'PERCENTAGE',
      value: 50,
      descriptionAr: '50% للمورد بعد المهلة',
    },
    noShowCustomerPenalty: {
      ruleType: 'NON_REFUNDABLE',
      value: 100,
      descriptionAr: '100% عدم حضور',
    },
    noShowSupplierPenalty: {
      ruleType: 'NON_REFUNDABLE',
      value: 100,
      descriptionAr: '100% للمورد عند عدم الحضور',
    },
    releaseInventoryOnPreArrivalCancel: true,
  };

  const alloc0 = ctrFv1.allocations[0];

  // 1. Create reservation (2 * 500 = 1000 net + 150 VAT + 40 mun fee = 1190 gross) with documented free cancellation policy
  const resTx = createCustomerReservationTransactional({
    state,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-09-01T10:00:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: ctrFv1.hotelId,
      supplyType: 'CONTRACT',
      contractId: 'CON-2026-01',
      supplierId: ctrFv1.supplierId,
      checkIn: '2026-09-20',
      checkOut: '2026-09-22',
      leadGuestName: 'ضيف فحص التسوية الضريبية',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      taxAndFeeRules: [vatRule, munRule],
      supplierConfirmationNumber: 'SUP-FV1-01',
      notes: '',
      tentativeExpiresAt: null,
      idempotencyKey: 'IDEMP-FV1-RES-1',
      rooms: [
        {
          roomTypeId: alloc0.roomTypeId,
          roomTypeNameAr: alloc0.roomTypeNameAr,
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          buyRatePerNight: 350,
          sellRatePerNight: 500,
          mealPlan: 'RO',
        },
      ],
    },
  });
  assert.equal(resTx.result.success, true, resTx.result.messageAr);
  state = resTx.committedState;
  const reservation = resTx.result.data!;

  // 2. Issue Customer Invoice & post Tax Liability Entries (OUTPUT_TAX = 150, PASS_THROUGH_GOVERNMENT = 40)
  const items = buildInvoiceLineItemsFromReservationsPure({
    partyType: 'CUSTOMER',
    reservations: [reservation],
    hotels: state.hotels,
  });
  const invTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-09-02',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [reservation.id],
    lineItems: items,
    issueImmediately: false,
    referenceDateIso: '2026-09-02',
    idempotencyKey: 'IDEMP-FV1-INV-CREATE',
    nowIso: '2026-09-02T10:00:00Z',
  });
  assert.equal(invTx.result.success, true, invTx.result.messageAr);
  state = invTx.committedState;

  const issueTx = issueCustomerInvoiceTransactional({
    state,
    invoiceId: invTx.result.data!.id,
    expectedVersion: invTx.result.data!.version,
    referenceDateIso: '2026-09-02',
    idempotencyKey: 'IDEMP-FV1-INV-ISSUE',
    nowIso: '2026-09-02T10:05:00Z',
  });
  assert.equal(issueTx.result.success, true, issueTx.result.messageAr);
  state = issueTx.committedState;
  const custInv = issueTx.result.data!;

  const origLiabTx = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: custInv.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-09-02',
    idempotencyKey: 'IDEMP-FV1-LIAB-ORIG',
    nowIso: '2026-09-02T10:10:00Z',
  });
  assert.equal(origLiabTx.result.success, true, origLiabTx.result.messageAr);
  state = origLiabTx.committedState;

  const beforeCancelSummary = buildTaxGovernanceCurrencySummaryPure({
    taxLiabilityEntries: state.taxLiabilityEntries,
  }).SAR;
  assert.equal(beforeCancelSummary.outputTaxLiabilityRecorded, 150);
  assert.equal(beforeCancelSummary.outputTaxLiabilityOpen, 150);
  assert.equal(beforeCancelSummary.passThroughLiabilityRecorded, 40);
  assert.equal(beforeCancelSummary.passThroughLiabilityOpen, 40);

  // 3. Cancel reservation within free window -> TaxAdjustmentRecord (-150 OUTPUT_TAX, -40 PASS_THROUGH)
  const latestRes = state.reservations.find((r) => r.id === reservation.id)!;
  const cancelTx = executeReservationCancellationOrNoShowTransactional({
    state,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-09-05T10:00:00Z',
    input: {
      reservationId: latestRes.id,
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-09-05T10:00:00Z',
      reason: 'إلغاء مبكر مجاني ضمن المهلة لاختبار التسوية الضريبية',
      expectedReservationVersion: latestRes.version,
      idempotencyKey: 'IDEMP-FV1-CANCEL',
    },
  });
  assert.equal(cancelTx.result.success, true, cancelTx.result.messageAr);
  state = cancelTx.committedState;

  const taxAdj = state.taxAdjustments!.find((a) => a.reservationId === reservation.id)!;
  assert.ok(taxAdj, 'Cancellation TaxAdjustmentRecord should exist');
  assert.equal(taxAdj.outputTaxDeltaAmount, -150);
  assert.equal(taxAdj.passThroughTaxDeltaAmount, -40);

  // 4. Post TAX_ADJUSTMENT into Tax Liability Ledger -> must reconcile open liabilities to 0 cleanly
  const adjLiabTx = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'TAX_ADJUSTMENT',
    sourceId: taxAdj.id,
    recognitionPolicy: 'EXPLICIT_POLICY_OVERRIDE',
    explicitPolicyOverrideReason: 'عكس التزام ضريبة المخرجات والرسوم العابرة بعد الإلغاء المجاني',
    recognitionDate: '2026-09-05',
    idempotencyKey: 'IDEMP-FV1-LIAB-ADJ',
    nowIso: '2026-09-05T10:10:00Z',
  });
  assert.equal(adjLiabTx.result.success, true, adjLiabTx.result.messageAr);
  state = adjLiabTx.committedState;

  const afterCancelSummary = buildTaxGovernanceCurrencySummaryPure({
    taxLiabilityEntries: state.taxLiabilityEntries,
  }).SAR;
  assert.equal(afterCancelSummary.outputTaxLiabilityRecorded, 0);
  assert.equal(afterCancelSummary.outputTaxLiabilityOpen, 0, 'No orphaned open OUTPUT_TAX balance allowed');
  assert.equal(afterCancelSummary.passThroughLiabilityRecorded, 0);
  assert.equal(afterCancelSummary.passThroughLiabilityOpen, 0, 'No orphaned open PASS_THROUGH balance allowed');
  assert.equal(afterCancelSummary.netBrokerTaxPayablePosition, 0);

  const compReport = buildTaxAnalyticsReportPure({
    customerInvoices: state.customerInvoices,
    supplierInvoices: state.supplierInvoices,
    taxAdjustments: state.taxAdjustments,
    taxLiabilityEntries: state.taxLiabilityEntries,
    taxRemittances: state.taxRemittances,
  }).byCurrency.SAR;
  assert.equal(compReport.liabilitiesOutstandingOpenTotal, 0);
  assert.equal(compReport.periodReconciliationSummary.openOutputAndPassThroughBalance, 0);
  assert.equal(compReport.periodReconciliationSummary.ledgerOutputNet, 0);

  const recon = buildFinancialReconciliationReportPure({ state });
  assert.equal(recon.taxFinanceIntegrityCheck?.status, 'PASS');

  // 5. Duplicate TAX_ADJUSTMENT posting MUST be rejected
  const dupAdjTx = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'TAX_ADJUSTMENT',
    sourceId: taxAdj.id,
    recognitionPolicy: 'EXPLICIT_POLICY_OVERRIDE',
    explicitPolicyOverrideReason: 'محاولة ترحيل مكرر',
    recognitionDate: '2026-09-05',
    idempotencyKey: 'IDEMP-FV1-LIAB-ADJ-DUP',
    nowIso: '2026-09-05T10:12:00Z',
  });
  assert.equal(dupAdjTx.result.success, false);
  assert.equal(dupAdjTx.result.outcomeStatus, 'CONFLICT');

  // 6. Attempt to remit cash against cancelled/reconciled liability MUST be rejected
  const origOutEntry = state.taxLiabilityEntries!.find(
    (e) => e.invoiceId === custInv.id && e.category === 'OUTPUT_TAX' && e.entryKind === 'ORIGINAL'
  )!;
  assert.equal(origOutEntry.remainingAmount, 0);
  assert.equal(origOutEntry.status, 'REVERSED');
  const sarAccount = state.financialAccounts.find((a) => a.currency === 'SAR' && a.isActive)!;
  const remitAttempt = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-09-10',
    totalAmount: 150,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    allocations: [{ liabilityId: origOutEntry.id, amount: 150 }],
    authorityOrRecipientName: 'هيئة الزكاة والضريبة والجمارك',
    notes: 'محاولة توريد التزام ملغى',
    idempotencyKey: 'IDEMP-FV1-REMIT-BLOCK',
    nowIso: '2026-09-10T10:00:00Z',
  });
  assert.equal(remitAttempt.result.success, false);
  assert.equal(remitAttempt.result.outcomeStatus, 'CONFLICT');
});

// ============================================================================
// FOCUSED VERIFICATION 2: Comprehensive Encrypted Backup/Restore + Workspace Scope
// ============================================================================
test('FOCUSED-VERIFICATION-2: Full encrypted .irmbak export & restore preserves all business/tax/commission/auth/attachment collections while workspace preferences stay device-local', async () => {
  sqliteEngine.setAllowMemoryFallback(true);

  let state = createInitialSeedSnapshot();
  // Create a tax-bearing reservation + invoice + supplier invoice + cancelled reservation
  const resTx = createCustomerReservationTransactional({
    state,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-10-01T10:00:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-10-15',
      checkOut: '2026-10-17',
      leadGuestName: 'ضيف النسخ الشامل',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      taxAndFeeRules: [makeVatRule(false)],
      supplierConfirmationNumber: 'SUP-FV2-01',
      notes: '',
      tentativeExpiresAt: null,
      rooms: [
        {
          roomTypeId: 'RM-STD',
          roomTypeNameAr: 'غرفة قياسية',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          buyRatePerNight: 400,
          sellRatePerNight: 600,
          mealPlan: 'RO',
        },
      ],
    },
  });
  assert.equal(resTx.result.success, true, resTx.result.messageAr);
  state = resTx.committedState;
  const r = resTx.result.data!;

  const custItems = buildInvoiceLineItemsFromReservationsPure({
    partyType: 'CUSTOMER',
    reservations: [r],
    hotels: state.hotels,
  });
  const custInvTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-10-02',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [r.id],
    lineItems: custItems,
    issueImmediately: true,
    referenceDateIso: '2026-10-02',
    idempotencyKey: 'IDEMP-FV2-CINV',
    nowIso: '2026-10-02T10:00:00Z',
  });
  assert.equal(custInvTx.result.success, true, custInvTx.result.messageAr);
  state = custInvTx.committedState;

  const supItems = buildInvoiceLineItemsFromReservationsPure({
    partyType: 'SUPPLIER',
    reservations: [r],
    hotels: state.hotels,
  });
  const supInvTx = createSupplierInvoiceTransactional({
    state,
    supplierId: 'SUP-01',
    supplierReferenceNumber: 'EXT-FV2-99',
    currency: 'SAR',
    issueDate: '2026-10-02',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [r.id],
    lineItems: supItems,
    referenceDateIso: '2026-10-02',
    idempotencyKey: 'IDEMP-FV2-SINV',
    nowIso: '2026-10-02T10:05:00Z',
  });
  assert.equal(supInvTx.result.success, true, supInvTx.result.messageAr);
  state = supInvTx.committedState;
  const supIssTx = issueSupplierInvoiceTransactional({
    state,
    invoiceId: supInvTx.result.data!.id,
    expectedVersion: supInvTx.result.data!.version,
    referenceDateIso: '2026-10-02',
    idempotencyKey: 'IDEMP-FV2-SINV-ISS',
    nowIso: '2026-10-02T10:06:00Z',
  });
  assert.equal(supIssTx.result.success, true, supIssTx.result.messageAr);
  state = supIssTx.committedState;

  // Hydrate source repo, log in, import binary PDF attachment, and export encrypted .irmbak
  await sqliteEngine.savePrimarySnapshot('irm_pro_db_v1', state);
  const srcRepo = new IrmRepository(state);
  await srcRepo.init();
  const loginRes = await srcRepo.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(loginRes.success, true);

  const pdfBytes = new TextEncoder().encode(
    '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n% IRM-FV2-BIN\n%%EOF\n'
  );
  const attSha = await sqliteEngine.computeSha256(pdfBytes);
  const attOutcome = await srcRepo.importAttachment({
    originalFileName: 'FV2_Voucher.pdf',
    displayFileName: 'قسيمة اختبار النسخ الاحتياطي',
    declaredMimeType: 'application/pdf',
    bytes: pdfBytes,
    linkedEntityType: 'RESERVATION',
    linkedEntityId: r.id,
    referenceCode: r.reservationNumber,
    category: 'BOOKING_CONFIRMATION',
  });
  assert.equal(attOutcome.success, true, attOutcome.messageAr);
  assert.ok(attOutcome.attachment);
  assert.equal(attOutcome.attachment.sha256Hash, attSha);

  const sourceSnap = srcRepo.getSnapshot();
  const sourceAttachmentBlobs = await (srcRepo as any).collectActiveAttachmentBlobsForBackup(sourceSnap);
  const passphrase = 'FV2-Comprehensive-Backup#2026!';
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: sourceSnap,
    attachmentBlobs: sourceAttachmentBlobs,
    passphrase,
    platform: 'web',
  });

  // Restore into an isolated clean repository target
  const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, passphrase);
  assert.equal(parsed.metadata.manifest.sizeBytes, archive.binaryBuffer.byteLength);
  assert.ok(parsed.attachmentBlobs && parsed.attachmentBlobs[attOutcome.attachment.storageRef!]);

  let restoredSnapshot: IrmDatabaseSnapshot | null = null;
  const restoreService = new RestoreService();
  const restoreOutcome = await restoreService.executeRestore({
    archiveBuffer: archive.binaryBuffer,
    passphrase,
    activeSnapshot: createCleanProductionSnapshot(),
    persistSafetySnapshotOverride: async () => {},
    commitStateCallback: async (next) => {
      restoredSnapshot = next;
    },
    performedByUserId: 'USR-01',
    performedByUserName: 'المدير العام',
  });
  assert.equal(restoreOutcome.success, true, restoreOutcome.messageAr);
  assert.ok(restoredSnapshot);
  const restored = restoredSnapshot as IrmDatabaseSnapshot;

  // Verify ALL critical collections preserved with exact cardinality
  assert.equal(restored.hotels.length, sourceSnap.hotels.length);
  assert.equal(restored.customers.length, sourceSnap.customers.length);
  assert.equal(restored.suppliers.length, sourceSnap.suppliers.length);
  assert.equal(restored.contracts.length, sourceSnap.contracts.length);
  assert.equal(restored.reservations.length, sourceSnap.reservations.length);
  assert.equal(restored.customerInvoices?.length, sourceSnap.customerInvoices?.length);
  assert.equal(restored.supplierInvoices?.length, sourceSnap.supplierInvoices?.length);
  assert.equal(restored.payments.length, sourceSnap.payments.length);
  assert.equal(restored.expenses?.length ?? 0, sourceSnap.expenses?.length ?? 0);
  assert.equal(restored.financialAccounts.length, sourceSnap.financialAccounts.length);
  assert.equal(restored.users.length, sourceSnap.users.length);
  assert.equal(restored.roles.length, sourceSnap.roles.length);
  assert.equal(restored.attachments?.length ?? 0, sourceSnap.attachments?.length ?? 0);
  assert.equal(restored.taxAndFeeRules?.length, sourceSnap.taxAndFeeRules?.length);

  // Verify binary attachment bytes restored identically
  const loadedBlob = await sqliteEngine.loadAttachmentBlob(attOutcome.attachment.storageRef!);
  assert.ok(loadedBlob, 'Restored attachment blob must exist in local storage');
  assert.deepEqual(loadedBlob.bytes, pdfBytes);

  // Verify UI workspace preferences remain browser-local (not part of .irmbak snapshot payload)
  assert.equal((restored as unknown as Record<string, unknown>).personalizedWorkspaces, undefined);
  assert.equal((restored as unknown as Record<string, unknown>).savedViews, undefined);
  withMockLocalStorage(() => {
    PersonalizedWorkspaceService.setUserDensityPreference('COMPACT', 'USR-01');
    assert.equal(PersonalizedWorkspaceService.getUserDensityPreference('USR-01'), 'COMPACT');
  });
});
