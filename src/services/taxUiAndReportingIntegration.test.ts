import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import { IrmRepository } from '../repositories/irmRepository';
import { BackupFormatEngine } from './backupFormatEngine';
import { RestoreService } from './restoreService';
import {
  buildReservationTaxSummaryPure,
  buildTaxAnalyticsReportPure,
  getTaxGovernanceUserCapabilitiesPure,
} from './taxAndFeeEngine';
import type { TaxAndFeeRule } from '../types/irm';

const DEFAULT_PIN = '1234';
let seq = 0;

function nextIdemp(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}-${Date.now()}`;
}

function createTestRepo(): IrmRepository {
  const snap = createInitialSeedSnapshot();
  const c1 = snap.contracts.find((c) => c.id === 'CON-2026-01');
  if (c1) c1.endDate = '2029-12-31';
  const c2 = snap.contracts.find((c) => c.id === 'CON-2026-02');
  if (c2) c2.endDate = '2029-12-31';
  return new IrmRepository(snap);
}

test('C37.4-P0-15: Tax & Fee Rules CRUD, RBAC denial + audit trail, duplicate code block, snapshot immutability & .irmbak roundtrip', async () => {
  const repo = createTestRepo();

  // 1. Booking Officer (USR-02) is denied from managing tax rules + Audit Log recorded
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const deniedCaps = repo.getTaxGovernanceUserCapabilities();
  assert.equal(deniedCaps.canManageTaxRules, false);

  const deniedRes = await repo.upsertTaxAndFeeRule({
    code: 'VAT_DENIED',
    nameAr: 'ضريبة مرفوضة',
    kind: 'TAX',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    calculationBase: 'NET_BASE',
    inclusive: false,
    ratePercent: 15,
    currency: 'SAR',
    applyOrder: 10,
    isActive: true,
    idempotencyKey: nextIdemp('IDEMP-TR-DENY'),
  });
  assert.equal(deniedRes.success, false);
  const rbacLogs = repo
    .getSnapshot()
    .auditLogs.filter((l) => l.newValue?.startsWith('RBAC_DENIED') && l.entityId === 'VAT_DENIED');
  assert.equal(rbacLogs.length > 0, true);

  // 2. Admin (USR-01) creates inclusive VAT rule + fixed municipality pass-through rule
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const adminCaps = repo.getTaxGovernanceUserCapabilities();
  assert.equal(adminCaps.canManageTaxRules, true);

  const vatCreate = await repo.upsertTaxAndFeeRule({
    code: 'SAR_VAT_15',
    nameAr: 'ضريبة القيمة المضافة 15%',
    nameEn: 'Saudi VAT 15%',
    kind: 'TAX',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    calculationBase: 'NET_BASE',
    inclusive: false,
    ratePercent: 15,
    currency: 'SAR',
    applyOrder: 10,
    outputTaxLiability: true,
    allowDiscountReduction: true,
    isActive: true,
    idempotencyKey: nextIdemp('IDEMP-TR-VAT'),
  });
  assert.equal(vatCreate.success, true);
  assert.ok(vatCreate.data);
  const vatRule = vatCreate.data!;

  // Duplicate code check
  const dupCreate = await repo.upsertTaxAndFeeRule({
    code: 'SAR_VAT_15',
    nameAr: 'مكرر',
    kind: 'TAX',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    calculationBase: 'NET_BASE',
    inclusive: false,
    ratePercent: 10,
    currency: 'SAR',
    applyOrder: 20,
    isActive: true,
    idempotencyKey: nextIdemp('IDEMP-TR-DUP'),
  });
  assert.equal(dupCreate.success, false);

  // Create booking using the active rule
  const resCreate = await repo.createCustomerReservation({
    customerId: 'CUST-AG-01',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'ON_REQUEST',
    contractId: null,
    supplierId: 'SUP-01',
    checkIn: '2026-09-10',
    checkOut: '2026-09-12',
    leadGuestName: 'نزيل ثبات اللقطة',
    currency: 'SAR',
    status: 'CONFIRMED',
    extraServicesAmount: 0,
    discountAmount: 0,
    taxAndFeeRules: [vatRule],
    supplierConfirmationNumber: 'HCN-374-01',
    notes: 'اختبار ثبات اللقطة الضريبية',
    tentativeExpiresAt: null,
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomTypeNameAr: 'غرفة ثنائية مكة',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        mealPlan: 'BB',
        guestNames: ['نزيل 1'],
        sellRatePerNight: 500,
        buyRatePerNight: 350,
      },
    ],
    idempotencyKey: nextIdemp('IDEMP-RES-374'),
  });
  assert.equal(resCreate.success, true, resCreate.messageAr);
  const createdRes = resCreate.reservation!;
  assert.equal(createdRes.totalSellAmount, 1150);
  assert.equal(createdRes.taxesAndFeesAmount, 150);

  // Modify rule to 20% then toggle Inactive -> historical reservation snapshot MUST remain 15% / 150 / 1150
  const vatUpdate = await repo.upsertTaxAndFeeRule({
    id: vatRule.id,
    code: vatRule.code,
    nameAr: 'ضريبة محدثة 20%',
    kind: 'TAX',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    calculationBase: 'NET_BASE',
    inclusive: false,
    ratePercent: 20,
    currency: 'SAR',
    applyOrder: 10,
    outputTaxLiability: true,
    allowDiscountReduction: true,
    isActive: true,
    expectedVersion: vatRule.version,
    idempotencyKey: nextIdemp('IDEMP-TR-UPD'),
  });
  assert.equal(vatUpdate.success, true);

  const toggleOff = await repo.toggleTaxAndFeeRuleStatus({
    ruleId: vatRule.id,
    isActive: false,
    reason: 'إيقاف تجريبي للتحقق من عدم التأثير الرجعي',
    expectedVersion: vatUpdate.data!.version,
    idempotencyKey: nextIdemp('IDEMP-TR-TOG'),
  });
  assert.equal(toggleOff.success, true);
  assert.equal(toggleOff.data!.isActive, false);

  const preservedRes = repo.getSnapshot().reservations.find((r) => r.id === createdRes.id)!;
  assert.equal(preservedRes.taxesAndFeesAmount, 150);
  assert.equal(preservedRes.totalSellAmount, 1150);
  assert.equal(preservedRes.taxBreakdown?.lines?.[0]?.ratePercent, 15);

  // .irmbak V2 backup & restore roundtrip preserves taxAndFeeRules
  const exported = await BackupFormatEngine.createIrmbakArchive({
    snapshot: repo.getSnapshot(),
    passphrase: 'StrongTestPassphrase!2026',
    platform: 'web',
  });
  let restoredSnapshot: IrmDatabaseSnapshot | undefined;
  const restoreService = new RestoreService();
  const restoreResult = await restoreService.executeRestore({
    archiveBuffer: exported.binaryBuffer,
    passphrase: 'StrongTestPassphrase!2026',
    activeSnapshot: createInitialSeedSnapshot(),
    persistSafetySnapshotOverride: async () => {},
    commitStateCallback: async (nextState) => {
      restoredSnapshot = nextState;
    },
  });
  assert.equal(restoreResult.success, true, restoreResult.messageAr);
  assert.ok(restoredSnapshot);
  assert.equal(
    restoredSnapshot!.taxAndFeeRules?.some(
      (r) => r.id === vatRule.id && r.ratePercent === 20 && !r.isActive
    ),
    true
  );
});

test('C37.4-P0-16: Inclusive Reverse Tax Extraction, Compound Rules, Quotation Breakdown & Reservation Conversion Fidelity', async () => {
  const repo = createTestRepo();
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  // 1. Pure reverse tax extraction check (Inclusive 15% on 1150 sell total -> 1000 net + 150 tax)
  const reverseSummary = buildReservationTaxSummaryPure({
    subtotalSellAmount: 1150,
    extraServicesAmount: 0,
    discountAmount: 0,
    totalSupplyCost: 700,
    nightsCount: 2,
    roomsCount: 1,
    guestsCount: 2,
    taxIncludedInContract: false,
    contractTaxPercent: 0,
    currency: 'SAR',
    sellPricesIncludeTax: true,
    appliedSellTaxPercent: 15,
    additionalFeesAmount: 0,
  });
  assert.equal(reverseSummary.totalSellAmount, 1150);
  assert.equal(reverseSummary.netCommercialSellAmount, 1000);
  assert.equal(reverseSummary.taxesAndFeesAmount, 150);

  // 2. Compound rule stack + Broker Fee + Fixed Per-Night Pass-Through in Sales Quotation
  const rules: TaxAndFeeRule[] = [
    {
      id: 'TR-374-BF',
      code: 'BROKER_FEE_5',
      nameAr: 'رسوم خدمة الوسيط 5%',
      kind: 'FEE',
      calculationMethod: 'PERCENTAGE',
      beneficiaryClassification: 'BROKER_REVENUE',
      calculationBase: 'NET_BASE',
      inclusive: false,
      ratePercent: 5,
      fixedAmount: null,
      currency: 'SAR',
      applyOrder: 10,
      applyOnPreviousRules: false,
      applicableScope: 'BOTH',
      outputTaxLiability: false,
      allowDiscountReduction: true,
      isActive: true,
      version: 1,
    },
    {
      id: 'TR-374-VAT-CASC',
      code: 'VAT_15_CASCADE',
      nameAr: 'ضريبة مخرجات مركبة 15%',
      kind: 'TAX',
      calculationMethod: 'PERCENTAGE',
      beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
      calculationBase: 'PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES',
      inclusive: false,
      ratePercent: 15,
      fixedAmount: null,
      currency: 'SAR',
      applyOrder: 20,
      applyOnPreviousRules: true,
      applicableScope: 'SELL',
      outputTaxLiability: true,
      allowDiscountReduction: true,
      isActive: true,
      version: 1,
    },
    {
      id: 'TR-374-MUN-PN',
      code: 'MUN_PER_NIGHT_20',
      nameAr: 'رسوم بلدية عابرة لليلة',
      kind: 'FEE',
      calculationMethod: 'PER_NIGHT',
      beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
      calculationBase: 'NET_BASE',
      inclusive: false,
      ratePercent: null,
      fixedAmount: 20,
      currency: 'SAR',
      applyOrder: 30,
      applyOnPreviousRules: false,
      applicableScope: 'SELL',
      outputTaxLiability: false,
      allowDiscountReduction: false,
      isActive: true,
      version: 1,
    },
  ];

  const qCreate = await repo.createSalesQuotation({
    customerId: 'CUST-AG-01',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'ON_REQUEST',
    contractId: null,
    supplierId: 'SUP-01',
    currency: 'SAR',
    issueDate: '2026-09-01',
    expiryDate: '2026-09-30',
    checkIn: '2026-10-10',
    checkOut: '2026-10-12',
    discountAmount: 0,
    taxesAndFeesAmount: 0,
    taxAndFeeRules: rules,
    termsAndConditions: 'شروط الاختبار',
    notes: 'عرض سعر بهيكلة ضريبية مركبة',
    issueImmediately: true,
    lineItems: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        mealPlan: 'BB',
        unitSellRatePerNight: 500,
        unitBuyRatePerNight: 350,
      },
    ],
  });
  assert.equal(qCreate.success, true);
  const quotation = qCreate.data!;
  // Base 1000 -> Broker fee 5% = 50 -> VAT 15% on (1000+50)=157.5 -> Mun fee 20*2=40 => total taxes&fees = 247.5, gross = 1247.5
  assert.equal(quotation.taxesAndFeesAmount, 247.5);
  assert.equal(quotation.totalAmount, 1247.5);
  assert.equal(quotation.taxBreakdown?.lines?.length, 3);

  const acceptRes = await repo.acceptOrRejectSalesQuotation(quotation.id, 'ACCEPTED');
  assert.equal(acceptRes.success, true);

  const conv = await repo.convertQuotationToReservation({
    quotationId: quotation.id,
    leadGuestName: 'ضيف محول من عرض السعر',
    status: 'CONFIRMED',
  });
  assert.equal(conv.success, true);
  const convertedRes = conv.data!.reservation;
  assert.equal(convertedRes.taxesAndFeesAmount, 247.5);
  assert.equal(convertedRes.totalSellAmount, 1247.5);
  assert.equal(convertedRes.taxBreakdown?.lines?.length, 3);
  assert.equal(convertedRes.passThroughTaxesAndFeesAmount, 197.5);
});

test('C37.4-P0-17, P0-18 & P0-19: Invoice Decomposition, Credit/Debit Notes, RBAC, SAR/MAD Analytics & Reconciliation', async () => {
  const repo = createTestRepo();
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  // Confirm withholding is disabled / empty by default
  assert.equal((repo.getSnapshot().withholdingTaxConfigs ?? []).length, 0);
  assert.equal((repo.getSnapshot().withholdingTaxRecords ?? []).length, 0);

  const sarVatRule: TaxAndFeeRule = {
    id: 'TR-SAR-OUT-15',
    code: 'SAR_OUT_15',
    nameAr: 'ضريبة مخرجات 15%',
    kind: 'TAX',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    calculationBase: 'NET_BASE',
    inclusive: false,
    ratePercent: 15,
    fixedAmount: null,
    currency: 'SAR',
    applyOrder: 10,
    applyOnPreviousRules: false,
    outputTaxLiability: true,
    allowDiscountReduction: true,
    isActive: true,
    version: 1,
  };

  // SAR Reservation + Customer Invoice + Credit Note
  const sarRes = await repo.createCustomerReservation({
    customerId: 'CUST-AG-01',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'ON_REQUEST',
    contractId: null,
    supplierId: 'SUP-01',
    checkIn: '2026-10-01',
    checkOut: '2026-10-03',
    leadGuestName: 'ضيف تقرير SAR',
    currency: 'SAR',
    status: 'CONFIRMED',
    extraServicesAmount: 0,
    discountAmount: 0,
    taxAndFeeRules: [sarVatRule],
    supplierConfirmationNumber: 'HCN-SAR-19',
    notes: '',
    tentativeExpiresAt: null,
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomTypeNameAr: 'غرفة ثنائية مكة',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        mealPlan: 'BB',
        guestNames: ['ضيف 1'],
        sellRatePerNight: 500,
        buyRatePerNight: 300,
      },
    ],
    idempotencyKey: nextIdemp('IDEMP-SAR-RES'),
  });
  assert.equal(sarRes.success, true, sarRes.messageAr);

  const sarCInv = await repo.createCustomerInvoice({
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-10-01',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [sarRes.reservation!.id],
    issueImmediately: true,
    idempotencyKey: nextIdemp('IDEMP-SAR-CINV'),
  });
  assert.equal(sarCInv.success, true, sarCInv.messageAr);
  assert.equal(sarCInv.data!.outputTaxAmount, 150);
  assert.equal(sarCInv.data!.netTaxableRevenueAmount, 1000);
  assert.equal(sarCInv.data!.totalAmount, 1150);

  // Apply proportional Credit Note (115 total -> 100 net + 15 output tax) preserving original tax snapshot & original total = 1150
  const cnRes = await repo.applyInvoiceCreditNoteOrAdjustment({
    partyType: 'CUSTOMER',
    invoiceId: sarCInv.data!.id,
    adjustmentType: 'MANUAL_CREDIT_NOTE',
    noteKind: 'CREDIT_NOTE',
    amount: 115,
    direction: 'REDUCE_TOTAL',
    reason: 'خصم تسوية عميل بعد الإصدار',
    idempotencyKey: nextIdemp('IDEMP-SAR-CN'),
  });
  assert.equal(cnRes.success, true, cnRes.messageAr);
  assert.equal(cnRes.data!.creditNotesAndAdjustmentsAmount, 115);
  assert.equal(cnRes.data!.totalAmount, 1035);
  assert.equal(cnRes.data!.adjustments.length, 1);
  assert.equal(cnRes.data!.adjustments[0].originalTaxSnapshot?.outputTaxAmount, 150);

  // Supplier Invoice (Recoverable Input Tax)
  const sarSInv = await repo.createSupplierInvoice({
    supplierId: 'SUP-01',
    supplierReferenceNumber: 'SUP-REF-374-1',
    currency: 'SAR',
    issueDate: '2026-10-02',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [sarRes.reservation!.id],
    inputTaxRecoverability: 'RECOVERABLE',
    inputTaxAmount: 90,
    recoverableInputTaxAmount: 90,
    nonRecoverableInputTaxAmount: 0,
    issueImmediately: true,
    idempotencyKey: nextIdemp('IDEMP-SAR-SINV'),
  });
  assert.equal(sarSInv.success, true, sarSInv.messageAr);
  assert.equal(sarSInv.data!.recoverableInputTaxAmount, 90);

  // MAD Reservation + Customer Invoice (proving strict SAR vs MAD isolation)
  const madVatRule: TaxAndFeeRule = {
    ...sarVatRule,
    id: 'TR-MAD-OUT-10',
    code: 'MAD_OUT_10',
    nameAr: 'TVA 10%',
    ratePercent: 10,
    currency: 'MAD',
  };
  const madRes = await repo.createCustomerReservation({
    customerId: 'CUST-AG-03',
    hotelId: 'HTL-MARRAKECH-03',
    supplyType: 'ON_REQUEST',
    contractId: null,
    supplierId: 'SUP-02',
    checkIn: '2026-10-05',
    checkOut: '2026-10-07',
    leadGuestName: 'ضيف تقرير MAD',
    currency: 'MAD',
    status: 'CONFIRMED',
    extraServicesAmount: 0,
    discountAmount: 0,
    taxAndFeeRules: [madVatRule],
    supplierConfirmationNumber: 'HCN-MAD-19',
    notes: '',
    tentativeExpiresAt: null,
    rooms: [
      {
        roomTypeId: 'RM-RAK-DBL',
        roomTypeNameAr: 'غرفة مزدوجة مراكش',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        mealPlan: 'BB',
        guestNames: ['ضيف مغربي'],
        sellRatePerNight: 1000,
        buyRatePerNight: 700,
      },
    ],
    idempotencyKey: nextIdemp('IDEMP-MAD-RES'),
  });
  assert.equal(madRes.success, true, madRes.messageAr);

  const madCInv = await repo.createCustomerInvoice({
    customerId: 'CUST-AG-03',
    currency: 'MAD',
    issueDate: '2026-10-05',
    paymentTermCode: 'NET_15',
    linkedReservationIds: [madRes.reservation!.id],
    issueImmediately: true,
    idempotencyKey: nextIdemp('IDEMP-MAD-CINV'),
  });
  assert.equal(madCInv.success, true);
  assert.equal(madCInv.data!.outputTaxAmount, 200);

  // Recognize SAR customer invoice tax liability -> verify reconciliation shrinks unrecognized delta to 0 (after adjustment)
  const recLiab = await repo.recordTaxLiabilityEntriesFromSource({
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: sarCInv.data!.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-10-01',
    idempotencyKey: nextIdemp('IDEMP-LIAB-REC'),
  });
  assert.equal(recLiab.success, true);

  // Analytics report (ALL currencies) keeps SAR and MAD strictly separate
  const fullReport = repo.getTaxAnalyticsReport();
  assert.equal(fullReport.byCurrency.SAR.outputTaxOriginal, 150);
  assert.equal(fullReport.byCurrency.SAR.outputTaxAdjustmentsDelta, -15);
  assert.equal(fullReport.byCurrency.SAR.outputTaxNet, 135);
  assert.equal(fullReport.byCurrency.SAR.recoverableInputTaxNet, 90);
  assert.equal(fullReport.byCurrency.SAR.netVatPosition, 45);
  assert.equal(fullReport.byCurrency.SAR.liabilitiesRecognizedTotal, 135);
  assert.equal(fullReport.byCurrency.SAR.periodReconciliationSummary.unrecognizedInvoiceOutputTaxDelta, 0);
  assert.equal(fullReport.byCurrency.SAR.periodBreakdownRows.some((b) => b.periodKey === '2026-10'), true);
  assert.equal(fullReport.byCurrency.SAR.drilldownIds.customerInvoiceIds.includes(sarCInv.data!.id), true);

  assert.equal(fullReport.byCurrency.MAD.outputTaxNet, 200);
  assert.equal(fullReport.byCurrency.MAD.recoverableInputTaxNet, 0);
  assert.equal(fullReport.byCurrency.MAD.netVatPosition, 200);

  // Filtered report (currency = 'MAD') excludes SAR rows cleanly while preserving all MAD invoices
  const madOnly = repo.getTaxAnalyticsReport({ currency: 'MAD' });
  assert.equal(madOnly.byCurrency.SAR.customerInvoicesCount, 0);
  assert.equal(madOnly.byCurrency.MAD.customerInvoicesCount, fullReport.byCurrency.MAD.customerInvoicesCount);
  assert.equal(madOnly.byCurrency.MAD.customerInvoicesCount >= 1, true);

  // RBAC capability matrix check across USR-01, USR-02, USR-03
  const snap = repo.getSnapshot();
  const cAdmin = getTaxGovernanceUserCapabilitiesPure({ users: snap.users, roles: snap.roles, activeUserId: 'USR-01' });
  const cBooking = getTaxGovernanceUserCapabilitiesPure({ users: snap.users, roles: snap.roles, activeUserId: 'USR-02' });
  const cAcc = getTaxGovernanceUserCapabilitiesPure({ users: snap.users, roles: snap.roles, activeUserId: 'USR-03' });
  assert.equal(cAdmin.canManageTaxRules && cAdmin.canLockTaxPeriod && cAdmin.canReopenTaxPeriod, true);
  assert.equal(cBooking.canManageTaxRules, false);
  assert.equal(cBooking.canLockTaxPeriod, false);
  assert.equal(cBooking.canExportTaxReports, false);
  assert.equal(cAcc.canCreateTaxRemittance, true);
  assert.equal(cAcc.canReopenTaxPeriod, false);
});
