import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  Contract,
  CustomerInvoice,
  TaxAndFeeRule,
} from '../types/irm';
import { createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import { IrmRepository } from '../repositories/irmRepository';
import { BackupFormatEngine } from './backupFormatEngine';
import { RestoreService } from './restoreService';
import {
  allocateDiscountProportionallyCentsPure,
  computeCancellationAndNoShowTaxAdjustmentPure,
  distributeIntegerCentsProportionallyPure,
  resolveContractStayRateTaxSnapshotPure,
  summarizeTaxClassificationsByCurrencyPure,
} from './taxAndFeeEngine';
import {
  amendCustomerReservationTransactional,
  applyInvoiceCreditNoteOrAdjustmentTransactional,
  approvePenaltyOverrideApprovalTransactional,
  buildFinancialReconciliationReportPure,
  createCustomerInvoiceTransactional,
  createCustomerReservationTransactional,
  createSupplierInvoiceTransactional,
  executeReservationCancellationOrNoShowTransactional,
  issueCustomerInvoiceTransactional,
  normalizeAndValidateInvoiceLineItemsPure,
  previewReservationCancellationOrNoShowPure,
  recordPaymentAndAllocateToInvoicesTransactional,
  refundPaymentTransactional,
  requestPenaltyOverrideApprovalTransactional,
  reverseInvoicePaymentAllocationTransactional,
  updateDraftInvoiceTransactional,
  waiveOrReduceCancellationPenaltyTransactional,
} from './irmEngine';

function makeTaxRule(overrides: Partial<TaxAndFeeRule> = {}): TaxAndFeeRule {
  return {
    id: 'TR-372-VAT',
    code: 'VAT_15_SAR',
    nameAr: 'ضريبة القيمة المضافة 15%',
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
    isActive: true,
    outputTaxLiability: true,
    allowDiscountReduction: true,
    version: 1,
    ...overrides,
  };
}

// ============================================================================
// Group 1 (P0-04): Customer & Supplier Invoice Tax Decomposition, Recoverability,
// Double-Taxation Guard, Amendment Sync, Credit Notes & Debit Notes
// ============================================================================
test('C37.2-P0-04: Customer invoice 3-night precision, component decomposition, Credit/Debit Notes, Supplier recoverability & double-tax guard', () => {
  let state = createInitialSeedSnapshot();

  const vatOutputRule = makeTaxRule({
    id: 'TR-C372-OUT',
    code: 'OUT_VAT_15',
    nameAr: 'ضريبة مخرجات 15%',
    kind: 'TAX',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    ratePercent: 15,
    currency: 'SAR',
    applyOrder: 10,
    outputTaxLiability: true,
    allowDiscountReduction: true,
  });
  const municipalityFee = makeTaxRule({
    id: 'TR-C372-MUN',
    code: 'MUN_FEE_FIXED',
    nameAr: 'رسوم بلدية ثابتة',
    kind: 'FEE',
    calculationMethod: 'PER_NIGHT',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    ratePercent: null,
    fixedAmount: 20,
    currency: 'SAR',
    applyOrder: 20,
    outputTaxLiability: false,
    allowDiscountReduction: false,
  });
  const brokerFeeRule = makeTaxRule({
    id: 'TR-C372-FEE',
    code: 'BROKER_SVC_5',
    nameAr: 'رسوم خدمة الوسيط 5%',
    kind: 'FEE',
    calculationMethod: 'PERCENTAGE',
    beneficiaryClassification: 'BROKER_REVENUE',
    ratePercent: 5,
    currency: 'SAR',
    applyOrder: 30,
    outputTaxLiability: false,
    allowDiscountReduction: true,
  });

  // Create ON_REQUEST reservation with 3 nights so explicitSubtotalAmount avoids 3-night unitPrice division drift
  const createRes = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد المنصور',
    performedByUserId: 'USR-01',
    nowIso: '2026-09-01T10:00:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-10-10',
      checkOut: '2026-10-13', // 3 nights
      leadGuestName: 'سلمان العتيبي',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 0,
      additionalFeesAmount: 0,
      taxAndFeeRules: [vatOutputRule, municipalityFee, brokerFeeRule],
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C372-1',
      notes: '',
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomTypeNameAr: 'غرفة مزدوجة',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          guestNames: ['سلمان العتيبي'],
          mealPlan: 'إفطار',
          buyRatePerNight: 700,
          sellRatePerNight: 1000.01, // 3 * 1000.01 = 3000.03
        },
      ],
    },
  });
  assert.equal(createRes.result.success, true, createRes.result.messageAr);
  state = { ...state, ...createRes.committedState };
  const res = createRes.result.data!;
  assert.equal(res.nightsCount, 3);
  assert.equal(res.netCommercialSellAmount, 3000.03);

  // Create customer invoice from reservation and inspect decomposition
  const custInvTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-09-02',
    paymentTermCode: 'NET_30',
    linkedReservationIds: [res.id],
    issueImmediately: true,
    performedBy: 'أحمد المنصور',
    performedByUserId: 'USR-01',
    nowIso: '2026-09-02T10:00:00Z',
    idempotencyKey: 'IDEM-C372-CUST-INV-1',
  });
  assert.equal(custInvTx.result.success, true, custInvTx.result.messageAr);
  state = { ...state, ...custInvTx.committedState };
  const cInv = custInvTx.result.data!;

  // VAT 15% of 3000.03 = 450.00; Municipality 3 * 20 = 60.00; Broker fee 5% of 3000.03 = 150.00
  assert.equal(cInv.netTaxableRevenueAmount, 3000.03);
  assert.equal(cInv.outputTaxAmount, 450);
  assert.equal(cInv.passThroughTaxesAndFeesAmount, 60);
  assert.equal(cInv.brokerFeeRevenueAmount, 150);
  assert.equal(cInv.totalAmount, 3660.03);
  assert.ok(cInv.taxSummarySnapshot);
  assert.equal(cInv.taxSummarySnapshot!.totalInvoiceAmount, 3660.03);
  assert.equal(cInv.taxSummarySnapshot!.outputTaxAmount, 450);

  // Apply proportional Credit Note (10% of 3660.03 = 366.00)
  const cnTx = applyInvoiceCreditNoteOrAdjustmentTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: cInv.id,
    noteKind: 'CREDIT_NOTE',
    amount: 366,
    reason: 'تسوية تجارية 10% على الفاتورة مع تفكيك ضريبي نسبي',
    referenceDateIso: '2026-09-03',
    expectedVersion: cInv.version,
    performedBy: 'أحمد المنصور',
    performedByUserId: 'USR-01',
    nowIso: '2026-09-03T10:00:00Z',
    idempotencyKey: 'IDEM-C372-CN-1',
  });
  assert.equal(cnTx.result.success, true, cnTx.result.messageAr);
  state = { ...state, ...cnTx.committedState };
  const cInvAfterCn = cnTx.result.data! as CustomerInvoice;
  assert.equal(cInvAfterCn.totalAmount, 3294.03);
  const sumAfterCn = Number(
    (
      (cInvAfterCn.netTaxableRevenueAmount ?? 0) +
      (cInvAfterCn.brokerFeeRevenueAmount ?? 0) +
      (cInvAfterCn.passThroughTaxesAndFeesAmount ?? 0) +
      (cInvAfterCn.outputTaxAmount ?? 0)
    ).toFixed(2)
  );
  assert.equal(sumAfterCn, 3294.03);
  assert.equal(cInvAfterCn.adjustments[0].noteKind, 'CREDIT_NOTE');
  assert.equal((state.taxAdjustments || []).length, 1);
  assert.equal(state.taxAdjustments![0].status, 'ACTIVE');
  assert.equal(state.taxAdjustments![0].invoiceId, cInv.id);

  // Reject over-reduction Credit Note
  const overCnTx = applyInvoiceCreditNoteOrAdjustmentTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: cInv.id,
    noteKind: 'CREDIT_NOTE',
    amount: 5000,
    reason: 'محاولة تخفيض أكبر من قيمة الفاتورة',
    expectedVersion: cInvAfterCn.version,
    idempotencyKey: 'IDEM-C372-CN-OVER',
  });
  assert.equal(overCnTx.result.success, false);
  assert.equal(overCnTx.result.outcomeStatus, 'CONFLICT');

  // Reject explicit breakdown mismatch on Debit Note
  const badDnTx = applyInvoiceCreditNoteOrAdjustmentTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: cInv.id,
    noteKind: 'DEBIT_NOTE',
    amount: 115,
    explicitNetAmount: 100,
    explicitOutputTaxAmount: 10, // 100 + 10 = 110 != 115
    requireExplicitTaxBreakdown: true,
    reason: 'إشعار مدين غير متطابق',
    expectedVersion: cInvAfterCn.version,
    idempotencyKey: 'IDEM-C372-DN-BAD',
  });
  assert.equal(badDnTx.result.success, false);

  // Valid explicit Debit Note (+115: 100 net + 15 outputTax)
  const goodDnTx = applyInvoiceCreditNoteOrAdjustmentTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: cInv.id,
    noteKind: 'DEBIT_NOTE',
    amount: 115,
    explicitNetAmount: 100,
    explicitOutputTaxAmount: 15,
    requireExplicitTaxBreakdown: true,
    reason: 'تعديل رسوم ليلة إضافية مع ضريبة المخرجات',
    referenceDateIso: '2026-09-04',
    expectedVersion: cInvAfterCn.version,
    nowIso: '2026-09-04T10:00:00Z',
    idempotencyKey: 'IDEM-C372-DN-GOOD',
  });
  assert.equal(goodDnTx.result.success, true, goodDnTx.result.messageAr);
  state = { ...state, ...goodDnTx.committedState };
  const cInvAfterDn = goodDnTx.result.data! as CustomerInvoice;
  assert.equal(cInvAfterDn.totalAmount, 3409.03);
  assert.equal(cInvAfterDn.adjustments[0].noteKind, 'DEBIT_NOTE');
  assert.equal(cInvAfterDn.adjustments[0].direction, 'INCREASE_TOTAL');

  // Supplier Invoice Input Tax Recoverability & PARTIAL validation
  const badPartialSupTx = createSupplierInvoiceTransactional({
    state,
    supplierId: 'SUP-01',
    supplierReferenceNumber: 'SUP-BAD-PART',
    currency: 'SAR',
    issueDate: '2026-09-02',
    paymentTermCode: 'NET_30',
    lineItems: [
      {
        description: 'توريد إقامة',
        quantity: 1,
        unitPrice: 2000,
        taxAmount: 300,
        inputTaxAmount: 300,
      },
    ],
    inputTaxAmount: 300,
    inputTaxIncludedInLineTotals: true,
    inputTaxRecoverability: 'PARTIAL',
    recoverableInputTaxAmount: 200,
    nonRecoverableInputTaxAmount: 50, // 200 + 50 != 300
    idempotencyKey: 'IDEM-C372-SUP-BADPART',
  });
  assert.equal(badPartialSupTx.result.success, false);

  const partialSupTx = createSupplierInvoiceTransactional({
    state,
    supplierId: 'SUP-01',
    supplierReferenceNumber: 'SUP-OK-PART',
    currency: 'SAR',
    issueDate: '2026-09-02',
    paymentTermCode: 'NET_30',
    linkedReservationIds: [res.id],
    inputTaxAmount: 315, // 2100 + 315 = 2415
    inputTaxRecoverability: 'PARTIAL',
    recoverableInputTaxAmount: 215,
    nonRecoverableInputTaxAmount: 100,
    issueImmediately: true,
    nowIso: '2026-09-02T11:00:00Z',
    idempotencyKey: 'IDEM-C372-SUP-OKPART',
  });
  assert.equal(partialSupTx.result.success, true, partialSupTx.result.messageAr);
  const sInv = partialSupTx.result.data!;
  assert.equal(sInv.netSupplyCostExcludingTax, 2100);
  assert.equal(sInv.inputTaxAmount, 315);
  assert.equal(sInv.recoverableInputTaxAmount, 215);
  assert.equal(sInv.nonRecoverableInputTaxAmount, 100);
  assert.equal(sInv.totalAmount, 2415);

  // Double-taxation guard on CONTRACT reservation where contract.taxIncluded === true & taxPercent > 0
  const seedContract = state.contracts.find((c) => c.id === 'CON-2026-01')!;
  assert.equal(seedContract.taxIncluded, true);
  assert.ok(seedContract.taxPercent > 0);
  const contractResCreate = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد المنصور',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:00:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: seedContract.hotelId,
      supplyType: 'CONTRACT',
      contractId: seedContract.id,
      supplierId: seedContract.supplierId,
      checkIn: '2026-11-20',
      checkOut: '2026-11-22',
      leadGuestName: 'طارق العقدي',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-CON-372',
      notes: '',
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomTypeNameAr: 'غرفة مزدوجة',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          guestNames: ['طارق العقدي'],
          mealPlan: 'إفطار',
          buyRatePerNight: 650,
          sellRatePerNight: 850,
        },
      ],
    },
  });
  assert.equal(contractResCreate.result.success, true, contractResCreate.result.messageAr);
  const contractState = { ...state, ...contractResCreate.committedState };
  const contractRes = contractResCreate.result.data!;

  const dupTaxAttempt = createSupplierInvoiceTransactional({
    state: contractState,
    supplierId: contractRes.supplierId,
    supplierReferenceNumber: 'SUP-DUP-TAX',
    currency: 'SAR',
    issueDate: '2026-11-02',
    paymentTermCode: 'NET_30',
    linkedReservationIds: [contractRes.id],
    inputTaxAmount: 100,
    inputTaxRecoverability: 'RECOVERABLE',
    idempotencyKey: 'IDEM-C372-DUP-TAX',
  });
  assert.equal(dupTaxAttempt.result.success, false, 'Must block double taxation on tax-inclusive contract supply');
  assert.equal(dupTaxAttempt.result.outcomeStatus, 'CONFLICT');

  // Explicitly declaring supplyAmountsExcludeContractTax allows input tax
  const explicitExclOk = createSupplierInvoiceTransactional({
    state: contractState,
    supplierId: contractRes.supplierId,
    supplierReferenceNumber: 'SUP-EXCL-OK',
    currency: 'SAR',
    issueDate: '2026-11-02',
    paymentTermCode: 'NET_30',
    linkedReservationIds: [contractRes.id],
    inputTaxAmount: 100,
    inputTaxRecoverability: 'RECOVERABLE',
    supplyAmountsExcludeContractTax: true,
    idempotencyKey: 'IDEM-C372-DUP-TAX-BYPASS',
  });
  assert.equal(explicitExclOk.result.success, true, explicitExclOk.result.messageAr);

  // Amending reservation automatically re-syncs linked non-void customer invoice tax breakdown
  const amendRes = amendCustomerReservationTransactional({
    state,
    performedBy: 'أحمد المنصور',
    performedByUserId: 'USR-01',
    nowIso: '2026-09-05T10:00:00Z',
    input: {
      reservationId: res.id,
      checkIn: res.checkIn,
      checkOut: res.checkOut,
      leadGuestName: res.leadGuestName,
      rooms: res.rooms.map((rm) => ({
        roomTypeId: rm.roomTypeId,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        guestNames: rm.guestNames,
        sellRatePerNight: rm.sellRatePerNight,
        buyRatePerNight: rm.buyRatePerNight,
        mealPlan: rm.mealPlan,
      })),
      extraServicesAmount: 200, // +200 commercial net -> VAT 15% on 3200.03 = 480.00, Broker 5% = 160.00, Mun = 60 -> Total = 3900.03
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 0,
      additionalFeesAmount: 0,
      taxAndFeeRules: [vatOutputRule, municipalityFee, brokerFeeRule],
      notes: '',
      reason: 'إضافة خدمة ضيافة وتعديل الضريبة المرتبطة',
      expectedReservationVersion: res.version,
    },
  });
  assert.equal(amendRes.result.success, true, amendRes.result.messageAr);
  const syncedInv = amendRes.committedState.customerInvoices!.find((i) => i.id === cInv.id)!;
  assert.equal(syncedInv.totalAmount, 3900.03);
  assert.equal(syncedInv.netTaxableRevenueAmount, 3200.03);
  assert.equal(syncedInv.outputTaxAmount, 480);
  assert.equal(syncedInv.brokerFeeRevenueAmount, 160);
  assert.equal(syncedInv.passThroughTaxesAndFeesAmount, 60);
});

// ============================================================================
// Group 2 (P0-05): Proportional Multi-Line Discount (Hamilton Cents),
// Payment Component Breakdown & Clean Payment Reversal / Refund
// ============================================================================
test('C37.2-P0-05: Proportional Hamilton discount allocation, fixed gov pass-through protection, payment component breakdown & reversal', () => {
  // 1. Pure integer-cent Hamilton allocation across 3 identical lines (100 cents / 3 -> 34, 33, 33)
  const split3 = distributeIntegerCentsProportionallyPure({
    totalTargetCents: 100,
    weightsCents: [10000, 10000, 10000],
  });
  assert.deepEqual(split3, [34, 33, 33]);
  assert.equal(split3.reduce((a, b) => a + b, 0), 100);

  const pureDisc = allocateDiscountProportionallyCentsPure({
    totalDiscountCents: 100,
    lines: [
      { id: 'L1', commercialSubtotalCents: 10000 },
      { id: 'L2', commercialSubtotalCents: 10000 },
      { id: 'L3', commercialSubtotalCents: 10000 },
    ],
  });
  assert.equal(pureDisc.valid, true);
  assert.deepEqual(
    pureDisc.lines.map((l) => l.allocatedDiscountCents),
    [34, 33, 33]
  );

  // 2. Invoice multi-line proportional discount + non-reducible fixed gov tax
  let state = createInitialSeedSnapshot();
  const invRes = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-09-10',
    paymentTermCode: 'NET_30',
    applyProportionalDiscountAmount: 100, // 100 SAR across 3 lines (300, 300, 400 -> discounts 30, 30, 40)
    lineItems: [
      {
        description: 'إقامة غرفة 1 (ضريبة قابلة للتخفيض 15%)',
        quantity: 1,
        unitPrice: 300,
        taxAmount: 45,
        percentageTaxRate: 15,
        outputTaxAmount: 45,
        taxLines: [
          {
            id: 'TL-1',
            ruleId: 'R1',
            code: 'VAT_15',
            nameAr: 'ضريبة مضافة 15%',
            kind: 'TAX',
            calculationMethod: 'PERCENTAGE',
            beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
            calculationBase: 'NET_BASE',
            inclusive: false,
            ratePercent: 15,
            fixedAmount: null,
            quantityBasis: 1,
            baseAmount: 300,
            computedAmount: 45,
            currency: 'SAR',
            applyOrder: 10,
            ruleSnapshot: {
              ruleId: 'R1',
              code: 'VAT_15',
              nameAr: 'ضريبة مضافة 15%',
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
              ruleVersion: 1,
              capturedAt: '2026-09-10T00:00:00Z',
            },
          },
        ],
      },
      {
        description: 'إقامة غرفة 2 (رسم بلدي ثابت غير قابل للتخفيض 20)',
        quantity: 1,
        unitPrice: 300,
        taxAmount: 20,
        passThroughTaxesAndFeesAmount: 20,
        taxLines: [
          {
            id: 'TL-2',
            ruleId: 'R2',
            code: 'MUN_FIXED',
            nameAr: 'رسم بلدي ثابت',
            kind: 'FEE',
            calculationMethod: 'PER_NIGHT',
            beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
            calculationBase: 'NET_BASE',
            inclusive: false,
            ratePercent: null,
            fixedAmount: 20,
            quantityBasis: 1,
            baseAmount: 300,
            computedAmount: 20,
            currency: 'SAR',
            applyOrder: 20,
            ruleSnapshot: {
              ruleId: 'R2',
              code: 'MUN_FIXED',
              nameAr: 'رسم بلدي ثابت',
              kind: 'FEE',
              calculationMethod: 'PER_NIGHT',
              beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
              calculationBase: 'NET_BASE',
              inclusive: false,
              ratePercent: null,
              fixedAmount: 20,
              currency: 'SAR',
              applyOrder: 20,
              applyOnPreviousRules: false,
              outputTaxLiability: false,
              allowDiscountReduction: false,
              ruleVersion: 1,
              capturedAt: '2026-09-10T00:00:00Z',
            },
          },
        ],
      },
      {
        description: 'خدمة نقل مع رسوم وسيط 10%',
        quantity: 1,
        unitPrice: 400,
        taxAmount: 40,
        percentageTaxRate: 10,
        brokerFeeRevenueAmount: 40,
        taxLines: [
          {
            id: 'TL-3',
            ruleId: 'R3',
            code: 'BROKER_10',
            nameAr: 'رسوم وسيط 10%',
            kind: 'FEE',
            calculationMethod: 'PERCENTAGE',
            beneficiaryClassification: 'BROKER_REVENUE',
            calculationBase: 'NET_BASE',
            inclusive: false,
            ratePercent: 10,
            fixedAmount: null,
            quantityBasis: 1,
            baseAmount: 400,
            computedAmount: 40,
            currency: 'SAR',
            applyOrder: 30,
            ruleSnapshot: {
              ruleId: 'R3',
              code: 'BROKER_10',
              nameAr: 'رسوم وسيط 10%',
              kind: 'FEE',
              calculationMethod: 'PERCENTAGE',
              beneficiaryClassification: 'BROKER_REVENUE',
              calculationBase: 'NET_BASE',
              inclusive: false,
              ratePercent: 10,
              fixedAmount: null,
              currency: 'SAR',
              applyOrder: 30,
              applyOnPreviousRules: false,
              outputTaxLiability: false,
              allowDiscountReduction: true,
              ruleVersion: 1,
              capturedAt: '2026-09-10T00:00:00Z',
            },
          },
        ],
      },
    ],
    issueImmediately: true,
    nowIso: '2026-09-10T10:00:00Z',
    idempotencyKey: 'IDEM-C372-DISC-INV-1',
  });
  assert.equal(invRes.result.success, true, invRes.result.messageAr);
  state = { ...state, ...invRes.committedState };
  const inv = invRes.result.data!;
  assert.equal(inv.subtotalAmount, 1000);
  assert.equal(inv.discountAmount, 100);
  assert.equal(inv.netTaxableRevenueAmount, 900);
  // Line 1 net 270 * 15% = 40.50 outputTax
  // Line 2 net 270 -> fixed municipality fee stays 20.00 (protected!)
  // Line 3 net 360 * 10% = 36.00 brokerFee
  assert.equal(inv.outputTaxAmount, 40.5);
  assert.equal(inv.passThroughTaxesAndFeesAmount, 20);
  assert.equal(inv.brokerFeeRevenueAmount, 36);
  assert.equal(inv.totalAmount, 996.5);

  // Reject over-base proportional discount
  const badDisc = normalizeAndValidateInvoiceLineItemsPure({
    lineItems: [{ description: 'بند', quantity: 1, unitPrice: 100, taxAmount: 15 }],
    applyProportionalDiscountAmount: 150,
  });
  assert.equal(badDisc.valid, false);

  // Record 2 partial payments (300 SAR, then 696.50 SAR) and check component breakdown
  const pay1 = recordPaymentAndAllocateToInvoicesTransactional({
    state,
    partyType: 'CUSTOMER',
    partyId: 'CUST-AG-01',
    paymentAmount: 300,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    allocations: [{ invoiceId: inv.id, allocatedAmount: 300 }],
    referenceDateIso: '2026-09-11',
    nowIso: '2026-09-11T10:00:00Z',
    idempotencyKey: 'IDEM-C372-PAY-1',
  });
  assert.equal(pay1.result.success, true, pay1.result.messageAr);
  state = { ...state, ...pay1.committedState };
  const alloc1 = pay1.result.data!.createdAllocations[0];
  assert.ok(alloc1.componentBreakdown);
  const sumA1 = Number(
    (
      alloc1.componentBreakdown!.netCommercialAmount +
      alloc1.componentBreakdown!.brokerFeeRevenueAmount +
      alloc1.componentBreakdown!.passThroughTaxAmount +
      alloc1.componentBreakdown!.outputTaxAmount
    ).toFixed(2)
  );
  assert.equal(sumA1, 300);

  const pay2 = recordPaymentAndAllocateToInvoicesTransactional({
    state,
    partyType: 'CUSTOMER',
    partyId: 'CUST-AG-01',
    paymentAmount: 696.5,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    allocations: [{ invoiceId: inv.id, allocatedAmount: 696.5 }],
    referenceDateIso: '2026-09-12',
    nowIso: '2026-09-12T10:00:00Z',
    idempotencyKey: 'IDEM-C372-PAY-2',
  });
  assert.equal(pay2.result.success, true, pay2.result.messageAr);
  state = { ...state, ...pay2.committedState };
  const invPaid = state.customerInvoices!.find((i) => i.id === inv.id)!;
  assert.equal(invPaid.paidAmount, 996.5);
  assert.equal(invPaid.paidNetCommercialAmount, 900);
  assert.equal(invPaid.paidBrokerFeeAmount, 36);
  assert.equal(invPaid.paidPassThroughTaxAmount, 20);
  assert.equal(invPaid.paidOutputTaxAmount, 40.5);

  // Reverse allocation #1 and confirm exact component rollback
  const rev1 = reverseInvoicePaymentAllocationTransactional({
    state,
    allocationId: alloc1.id,
    reason: 'فك تخصيص الدفعة الأولى لاختبار عكس المكونات الضريبية',
    referenceDateIso: '2026-09-13',
    nowIso: '2026-09-13T10:00:00Z',
    idempotencyKey: 'IDEM-C372-REV-1',
  });
  assert.equal(rev1.result.success, true, rev1.result.messageAr);
  state = { ...state, ...rev1.committedState };
  const invAfterRev1 = state.customerInvoices!.find((i) => i.id === inv.id)!;
  const revAllocRecord = state.invoicePaymentAllocations!.find((a) => a.id === alloc1.id)!;
  assert.equal(revAllocRecord.status, 'REVERSED');
  assert.ok(revAllocRecord.reversedComponentBreakdown);
  assert.equal(invAfterRev1.paidAmount, 696.5);
  const paidSumAfterRev1 = Number(
    (
      (invAfterRev1.paidNetCommercialAmount ?? 0) +
      (invAfterRev1.paidBrokerFeeAmount ?? 0) +
      (invAfterRev1.paidPassThroughTaxAmount ?? 0) +
      (invAfterRev1.paidOutputTaxAmount ?? 0)
    ).toFixed(2)
  );
  assert.equal(paidSumAfterRev1, 696.5);

  // Full refund of payment #2 cleanly drops paidAmount and all paid tax components to 0
  const refundPay2 = refundPaymentTransactional({
    state,
    paymentId: pay2.result.data!.payment.id,
    refundAmount: 696.5,
    reason: 'استرداد كامل الدفعة الثانية',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-09-14T10:00:00Z',
    idempotencyKey: 'IDEM-C372-REFUND-2',
  });
  assert.equal(refundPay2.result.success, true, refundPay2.result.messageAr);
  state = { ...state, ...refundPay2.committedState };
  const invAfterRefund = state.customerInvoices!.find((i) => i.id === inv.id)!;
  assert.equal(invAfterRefund.paidAmount, 0);
  assert.equal(invAfterRefund.paidNetCommercialAmount, 0);
  assert.equal(invAfterRefund.paidBrokerFeeAmount, 0);
  assert.equal(invAfterRefund.paidPassThroughTaxAmount, 0);
  assert.equal(invAfterRefund.paidOutputTaxAmount, 0);
});

// ============================================================================
// Group 3 (P0-06): Cancellation & No-Show Tax Separation + Waiver Superseding
// ============================================================================
test('C37.2-P0-06: Cancellation & No-Show tax separation (no invented penalty VAT + configured taxableOnPenalty + waiver SUPERSEDED)', () => {
  const seed = createInitialSeedSnapshot();
  const baseRes = seed.reservations.find((r) => r.id === 'RES-2026-101')!;
  const resWithTax = {
    ...baseRes,
    subtotalSellAmount: 2000,
    taxesAndFeesAmount: 300,
    totalSellAmount: 2300,
    netCommercialSellAmount: 2000,
    passThroughTaxesAndFeesAmount: 300,
    brokerFeeRevenueAmount: 0,
    taxBreakdown: {
      taxIncludedInContract: false,
      contractTaxPercent: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 15,
      computedSellTaxAmount: 300,
      additionalFeesAmount: 0,
      currency: 'SAR' as const,
      totalTaxesAndFeesAmount: 300,
      totalPassThroughTaxesAndFeesAmount: 300,
      governmentPassThroughAmount: 300,
      supplierPassThroughAmount: 0,
      otherPassThroughAmount: 0,
      brokerFeeRevenueAmount: 0,
      lines: [
        {
          id: 'TL-P06-1',
          ruleId: 'TR-1',
          code: 'VAT_15',
          nameAr: 'ضريبة 15%',
          kind: 'TAX' as const,
          calculationMethod: 'PERCENTAGE' as const,
          beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH' as const,
          calculationBase: 'NET_BASE' as const,
          inclusive: false,
          ratePercent: 15,
          fixedAmount: null,
          quantityBasis: 1,
          baseAmount: 2000,
          computedAmount: 300,
          currency: 'SAR' as const,
          applyOrder: 10,
          ruleSnapshot: {
            ruleId: 'TR-1',
            code: 'VAT_15',
            nameAr: 'ضريبة 15%',
            kind: 'TAX' as const,
            calculationMethod: 'PERCENTAGE' as const,
            beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH' as const,
            calculationBase: 'NET_BASE' as const,
            inclusive: false,
            ratePercent: 15,
            fixedAmount: null,
            currency: 'SAR' as const,
            applyOrder: 10,
            applyOnPreviousRules: false,
            ruleVersion: 1,
            capturedAt: '2026-09-01T00:00:00Z',
          },
        },
      ],
    },
  };

  // Pure engine check: penalty = 500 without taxableOnPenalty rule -> retainedPenaltyTaxCents === 0
  const pureUnconfigured = computeCancellationAndNoShowTaxAdjustmentPure({
    reservation: resWithTax,
    eventType: 'CANCELLATION',
    finalCustomerPenaltyCents: 50000,
    refundableToCustomerCents: 180000,
  });
  assert.equal(pureUnconfigured.cancelledGrossCents, 180000);
  assert.equal(pureUnconfigured.retainedPenaltyNetCents, 50000);
  assert.equal(pureUnconfigured.retainedPenaltyTaxCents, 0);
  assert.equal(pureUnconfigured.taxDeltaCents, -30000);

  // Pure engine check: configured taxableOnPenalty rule (inclusive 15% on penalty 575 => 500 net + 75 tax)
  const resTaxablePenalty = {
    ...resWithTax,
    taxBreakdown: {
      ...resWithTax.taxBreakdown,
      lines: [
        {
          ...resWithTax.taxBreakdown.lines[0],
          ruleSnapshot: {
            ...resWithTax.taxBreakdown.lines[0].ruleSnapshot,
            taxableOnPenalty: true,
          },
        },
      ],
    },
  };
  const pureTaxable = computeCancellationAndNoShowTaxAdjustmentPure({
    reservation: resTaxablePenalty,
    eventType: 'NO_SHOW',
    finalCustomerPenaltyCents: 57500,
    refundableToCustomerCents: 172500,
  });
  assert.equal(pureTaxable.retainedPenaltyNetCents, 50000);
  assert.equal(pureTaxable.retainedPenaltyTaxCents, 7500);
  assert.equal(pureTaxable.taxDeltaCents, -22500);

  // Full transactional cancellation + linked invoice + waiver superseding prior TaxAdjustmentRecord
  let state = createInitialSeedSnapshot();
  const preview101 = previewReservationCancellationOrNoShowPure({
    state,
    reservationId: 'RES-2026-101',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-11-05T10:00:00.000Z',
  });
  assert.ok(preview101.taxPolicyNoteAr && preview101.taxPolicyNoteAr.length > 5);
  assert.equal(preview101.retainedPenaltyTaxAmount, 0);

  const cancelTx = executeReservationCancellationOrNoShowTransactional({
    state,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-05T10:00:00.000Z',
    input: {
      reservationId: 'RES-2026-101',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-05T10:00:00.000Z',
      reason: 'إلغاء الحجز والتحقق من عكس الضرائب وتسجيل TaxAdjustmentRecord',
      idempotencyKey: 'IDEM-C372-CANCEL-101',
    },
  });
  assert.equal(cancelTx.result.success, true, cancelTx.result.messageAr);
  state = { ...state, ...cancelTx.committedState };
  const cancelledRes = cancelTx.result.data!;
  assert.ok(cancelledRes.cancellationOutcome?.taxAdjustmentId);
  const firstTaxAdj = (state.taxAdjustments || []).find(
    (t) => t.id === cancelledRes.cancellationOutcome!.taxAdjustmentId
  )!;
  assert.ok(firstTaxAdj);
  assert.equal(firstTaxAdj.status, 'ACTIVE');

  // Request & approve waiver (Creator !== Approver) -> old TaxAdjustmentRecord marked SUPERSEDED
  const reqOverride = requestPenaltyOverrideApprovalTransactional({
    state,
    reservationId: 'RES-2026-101',
    eventType: 'CANCELLATION',
    operationType: 'WAIVE_CUSTOMER_PENALTY',
    proposedCustomerPenalty: 0,
    proposedSupplierPenalty: 0,
    reason: 'إعفاء الغرامة لعميل استراتيجي',
    requestedByUserId: 'USR-02',
    requestedByUserName: 'سارة القحطاني',
    nowIso: '2026-11-06T09:00:00.000Z',
    idempotencyKey: 'IDEM-C372-REQ-WAIVE',
  });
  assert.equal(reqOverride.result.success, true, reqOverride.result.messageAr);
  state = { ...state, ...reqOverride.committedState };

  const appOverride = approvePenaltyOverrideApprovalTransactional({
    state,
    approvalId: reqOverride.result.data!.id,
    decisionNotes: 'موافقة الإدارة المالية على الإعفاء',
    reviewerUserId: 'USR-01',
    reviewerUserName: 'أحمد المنصور',
    expectedVersion: reqOverride.result.data!.version,
    nowIso: '2026-11-06T10:00:00.000Z',
    idempotencyKey: 'IDEM-C372-APP-WAIVE',
  });
  assert.equal(appOverride.result.success, true, appOverride.result.messageAr);
  state = { ...state, ...appOverride.committedState };

  const waiveTx = waiveOrReduceCancellationPenaltyTransactional({
    state,
    reservationId: 'RES-2026-101',
    newCustomerPenaltyAmount: 0,
    newSupplierPenaltyAmount: 0,
    penaltyOverrideApprovalId: reqOverride.result.data!.id,
    reason: 'تنفيذ إعفاء الغرامة وتحديث سجل التسوية الضريبية',
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    expectedReservationVersion: cancelledRes.version,
    nowIso: '2026-11-06T11:00:00.000Z',
    idempotencyKey: 'IDEM-C372-EXEC-WAIVE',
  });
  assert.equal(waiveTx.result.success, true, waiveTx.result.messageAr);
  state = { ...state, ...waiveTx.committedState };

  const oldAdjAfterWaive = state.taxAdjustments!.find((t) => t.id === firstTaxAdj.id)!;
  assert.equal(oldAdjAfterWaive.status, 'SUPERSEDED');
  const latestWaiveAdj = state.taxAdjustments!.find((t) => t.sourceType === 'PENALTY_WAIVER');
  assert.ok(latestWaiveAdj);
  assert.equal(latestWaiveAdj!.status, 'ACTIVE');
});

// ============================================================================
// Group 4 (P0-07 & P0-08): Currency-Isolated Tax Classification Summary,
// Financial Reconciliation Integrity Check (checks.length === 8 preserved!),
// and Seasonal ContractRate.taxPercent Snapshots
// ============================================================================
test('C37.2-P0-07-08: SAR vs MAD Tax Classification Summary, Reconciliation Integrity Check, and Seasonal ContractRate.taxPercent', async () => {
  // P0-08: Contract seasonal rate tax snapshot spanning 2 seasons (15% and 5%)
  const contract: Contract = {
    id: 'CONT-SEAS-TAX',
    contractNumber: 'CNT-SEAS-01',
    hotelId: 'HTL-MAKKAH-01',
    supplierId: 'SUP-01',
    createdAt: '2026-01-01T00:00:00Z',
    startDate: '2026-01-01',
    endDate: '2026-12-31',
    currency: 'SAR',
    status: 'ACTIVE',
    paymentTerms: 'NET_30',
    cancellationPolicy: 'مرن',
    contractTerms: '',
    taxIncluded: false,
    taxPercent: 15,
    notes: '',
    allocations: [],
    seasonalRates: [
      {
        id: 'CR-S1',
        contractId: 'CONT-SEAS-TAX',
        roomTypeId: 'RM-MKH-DBL',
        seasonName: 'موسم الذروة 15%',
        startDate: '2026-10-01',
        endDate: '2026-10-02',
        weekdayRate: 800,
        weekendRate: 850,
        mealPlan: 'إفطار',
        taxPercent: 15,
      },
      {
        id: 'CR-S2',
        contractId: 'CONT-SEAS-TAX',
        roomTypeId: 'RM-MKH-DBL',
        seasonName: 'موسم مخفض 5%',
        startDate: '2026-10-03',
        endDate: '2026-10-04',
        weekdayRate: 600,
        weekendRate: 650,
        mealPlan: 'إفطار',
        taxPercent: 5,
      },
    ],
    dateRules: [],
    blackoutDates: [],
  };

  const snapExcl = resolveContractStayRateTaxSnapshotPure({
    contract,
    roomTypeId: 'RM-MKH-DBL',
    nightDates: ['2026-10-01', '2026-10-02', '2026-10-03', '2026-10-04'],
  });
  assert.equal(snapExcl.snapshots.length, 4);
  assert.equal(snapExcl.hasExplicitSeasonalTax, true);
  assert.equal(snapExcl.weightedContractTaxPercent, 10); // (15 + 15 + 5 + 5) / 4 = 10%
  assert.equal(snapExcl.snapshots[0].appliedTaxPercent, 15);
  assert.equal(snapExcl.snapshots[2].appliedTaxPercent, 5);

  // When contract.taxIncluded === true, appliedTaxPercent stays 0 (never double-taxed)
  const snapIncl = resolveContractStayRateTaxSnapshotPure({
    contract: { ...contract, taxIncluded: true },
    roomTypeId: 'RM-MKH-DBL',
    nightDates: ['2026-10-01', '2026-10-03'],
  });
  assert.equal(snapIncl.allNightsTaxIncluded, true);
  assert.equal(snapIncl.snapshots[0].appliedTaxPercent, 0);
  assert.equal(snapIncl.snapshots[1].appliedTaxPercent, 0);

  // P0-07: Summary & Reconciliation Check (invariant checks.length === 8 + zero double counting)
  const state = createInitialSeedSnapshot();
  const repoAgent = new IrmRepository({ ...state });
  await repoAgent.verifyPinAndLogin('1234', 'USR-02');
  assert.equal(repoAgent.getTaxClassificationSummary().allowed, false, 'Booking Agent cannot view tax summary');

  const repoAcct = new IrmRepository({ ...state });
  await repoAcct.verifyPinAndLogin('1234', 'USR-03');
  const summaryRes = repoAcct.getTaxClassificationSummary();
  assert.equal(summaryRes.allowed, true);
  assert.ok(summaryRes.summary!.SAR);
  assert.ok(summaryRes.summary!.MAD);

  // Pure summary explicitly separates SAR and MAD and avoids double-counting invoiced vs un-invoiced reservations
  const pureTaxSummary = summarizeTaxClassificationsByCurrencyPure({
    reservations: state.reservations,
    customerInvoices: state.customerInvoices || [],
    supplierInvoices: state.supplierInvoices || [],
    taxAdjustments: state.taxAdjustments || [],
  });
  assert.equal(pureTaxSummary.SAR.currency, 'SAR');
  assert.equal(pureTaxSummary.MAD.currency, 'MAD');

  const recon = buildFinancialReconciliationReportPure({ state });
  assert.equal(recon.checks.length, 8, 'Order 05 invariant: checks.length MUST remain 8');
  assert.ok(recon.taxFinanceIntegrityCheck);
  assert.equal(recon.taxFinanceIntegrityCheck!.checkId, 'CHECK-09-TAX-FINANCE-INTEGRITY');
  assert.equal(recon.taxFinanceIntegrityCheck!.status, 'PASS');
  assert.ok(recon.taxClassificationSummaryByCurrency?.SAR);
  assert.ok(recon.taxClassificationSummaryByCurrency?.MAD);
});

// ============================================================================
// Group 5: Atomicity, Idempotency, OCC, Backup/Restore Compatibility & Tamper Rejection
// + Full 8-Step End-to-End Flow
// ============================================================================
test('C37.2-E2E: Full 8-step tax lifecycle, Idempotency, OCC, Rollback, and .irmbak Backup/Restore integrity', async () => {
  let state = createInitialSeedSnapshot();

  const vatRule = makeTaxRule({
    id: 'TR-E2E-VAT',
    code: 'E2E_VAT15',
    ratePercent: 15,
    outputTaxLiability: true,
    allowDiscountReduction: true,
  });
  const feeRule = makeTaxRule({
    id: 'TR-E2E-FEE',
    code: 'E2E_FEE5',
    nameAr: 'عمولة خدمة وسيط 5%',
    kind: 'FEE',
    beneficiaryClassification: 'BROKER_REVENUE',
    ratePercent: 5,
    outputTaxLiability: false,
    allowDiscountReduction: true,
    applyOrder: 20,
  });

  // 1. Simulated failure atomic rollback check on Customer Invoice
  const failedCreate = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-10-01',
    paymentTermCode: 'NET_30',
    lineItems: [
      {
        description: 'إقامة ليلتين',
        quantity: 2,
        unitPrice: 1000,
        taxAmount: 300,
        percentageTaxRate: 15,
        outputTaxAmount: 300,
      },
    ],
    simulatedFailure: 'LEDGER_WRITE_FAILURE',
    idempotencyKey: 'IDEM-C372-E2E-FAIL',
  });
  assert.equal(failedCreate.result.success, false);
  assert.equal(
    failedCreate.committedState.customerInvoices?.length,
    state.customerInvoices?.length,
    'Simulated failure must roll back customerInvoices'
  );

  // 2. Create real Reservation with VAT 15% + Broker Fee 5%
  const resTx = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد المنصور',
    performedByUserId: 'USR-01',
    nowIso: '2026-10-01T10:00:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-11-10',
      checkOut: '2026-11-12',
      leadGuestName: 'فيصل الحربي',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 0,
      additionalFeesAmount: 0,
      taxAndFeeRules: [vatRule, feeRule],
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-E2E-372',
      notes: '',
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomTypeNameAr: 'غرفة مزدوجة',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          guestNames: ['فيصل الحربي'],
          mealPlan: 'إفطار',
          buyRatePerNight: 700,
          sellRatePerNight: 1000,
        },
      ],
    },
  });
  assert.equal(resTx.result.success, true, resTx.result.messageAr);
  state = { ...state, ...resTx.committedState };
  const res = resTx.result.data!; // 2000 net + 300 VAT + 100 fee = 2400 totalSell

  // 3. Create DRAFT Customer Invoice with proportional discount (200 SAR -> net 1800, VAT 270, fee 90 -> total 2160)
  const draftInvTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-10-02',
    paymentTermCode: 'NET_30',
    linkedReservationIds: [res.id],
    applyProportionalDiscountAmount: 200,
    issueImmediately: false,
    nowIso: '2026-10-02T10:00:00Z',
    idempotencyKey: 'IDEM-C372-E2E-DRAFT',
  });
  assert.equal(draftInvTx.result.success, true, draftInvTx.result.messageAr);
  // Idempotency replay returns same invoice cleanly
  const replayDraft = createCustomerInvoiceTransactional({
    state: { ...state, ...draftInvTx.committedState },
    customerId: 'CUST-AG-01',
    currency: 'SAR',
    issueDate: '2026-10-02',
    paymentTermCode: 'NET_30',
    linkedReservationIds: [res.id],
    applyProportionalDiscountAmount: 200,
    issueImmediately: false,
    nowIso: '2026-10-02T10:00:00Z',
    idempotencyKey: 'IDEM-C372-E2E-DRAFT',
  });
  assert.equal(replayDraft.result.outcomeStatus, 'ALREADY_PROCESSED');
  state = { ...state, ...draftInvTx.committedState };

  const draftInv = draftInvTx.result.data!;
  assert.equal(draftInv.netTaxableRevenueAmount, 1800);
  assert.equal(draftInv.outputTaxAmount, 270);
  assert.equal(draftInv.brokerFeeRevenueAmount, 90);
  assert.equal(draftInv.totalAmount, 2160);

  // Update DRAFT discount to 0 -> restores 2000 / 300 / 100 / 2400; stale OCC must fail
  const staleUpdate = updateDraftInvoiceTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: draftInv.id,
    applyProportionalDiscountAmount: 0,
    expectedVersion: 999,
    idempotencyKey: 'IDEM-C372-STALE',
  });
  assert.equal(staleUpdate.result.outcomeStatus, 'CONFLICT');

  const updateOk = updateDraftInvoiceTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: draftInv.id,
    applyProportionalDiscountAmount: 0,
    expectedVersion: draftInv.version,
    nowIso: '2026-10-02T11:00:00Z',
    idempotencyKey: 'IDEM-C372-UPDATE-DRAFT',
  });
  assert.equal(updateOk.result.success, true, updateOk.result.messageAr);
  state = { ...state, ...updateOk.committedState };
  assert.equal(updateOk.result.data!.totalAmount, 2400);

  // Issue invoice
  const issueTx = issueCustomerInvoiceTransactional({
    state,
    invoiceId: draftInv.id,
    expectedVersion: updateOk.result.data!.version,
    nowIso: '2026-10-02T12:00:00Z',
    idempotencyKey: 'IDEM-C372-ISSUE',
  });
  assert.equal(issueTx.result.success, true, issueTx.result.messageAr);
  state = { ...state, ...issueTx.committedState };

  // 4. Supplier invoice with 210 input tax (RECOVERABLE) -> 1400 + 210 = 1610
  const supTx = createSupplierInvoiceTransactional({
    state,
    supplierId: 'SUP-01',
    supplierReferenceNumber: 'SUP-E2E-210',
    currency: 'SAR',
    issueDate: '2026-10-02',
    paymentTermCode: 'NET_30',
    linkedReservationIds: [res.id],
    inputTaxAmount: 210,
    inputTaxRecoverability: 'RECOVERABLE',
    issueImmediately: true,
    nowIso: '2026-10-02T12:30:00Z',
    idempotencyKey: 'IDEM-C372-SUP-E2E',
  });
  assert.equal(supTx.result.success, true, supTx.result.messageAr);
  state = { ...state, ...supTx.committedState };

  // 5. Customer partial payment 1200 + Supplier partial payment 805 -> check component breakdown
  const payCust = recordPaymentAndAllocateToInvoicesTransactional({
    state,
    partyType: 'CUSTOMER',
    partyId: 'CUST-AG-01',
    paymentAmount: 1200,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    allocations: [{ invoiceId: draftInv.id, allocatedAmount: 1200 }],
    referenceDateIso: '2026-10-03',
    nowIso: '2026-10-03T10:00:00Z',
    idempotencyKey: 'IDEM-C372-PAY-CUST',
  });
  assert.equal(payCust.result.success, true, payCust.result.messageAr);
  state = { ...state, ...payCust.committedState };

  const paySup = recordPaymentAndAllocateToInvoicesTransactional({
    state,
    partyType: 'SUPPLIER',
    partyId: 'SUP-01',
    paymentAmount: 805,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    allocations: [{ invoiceId: supTx.result.data!.id, allocatedAmount: 805 }],
    referenceDateIso: '2026-10-03',
    nowIso: '2026-10-03T11:00:00Z',
    idempotencyKey: 'IDEM-C372-PAY-SUP',
  });
  assert.equal(paySup.result.success, true, paySup.result.messageAr);
  state = { ...state, ...paySup.committedState };
  const sInvPaidHalf = state.supplierInvoices!.find((s) => s.id === supTx.result.data!.id)!;
  assert.equal(sInvPaidHalf.paidNetSupplyAmount, 700);
  assert.equal(sInvPaidHalf.paidInputTaxAmount, 105);

  // 6. Credit Note 240 SAR on Customer Invoice + Partial Refund 400 SAR on Customer Payment
  const cInvCur = state.customerInvoices!.find((c) => c.id === draftInv.id)!;
  const cnE2E = applyInvoiceCreditNoteOrAdjustmentTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: cInvCur.id,
    noteKind: 'CREDIT_NOTE',
    amount: 240,
    reason: 'إشعار دائن 10% على الحجز',
    referenceDateIso: '2026-10-04',
    expectedVersion: cInvCur.version,
    nowIso: '2026-10-04T10:00:00Z',
    idempotencyKey: 'IDEM-C372-CN-E2E',
  });
  assert.equal(cnE2E.result.success, true, cnE2E.result.messageAr);
  state = { ...state, ...cnE2E.committedState };

  const refE2E = refundPaymentTransactional({
    state,
    paymentId: payCust.result.data!.payment.id,
    refundAmount: 400,
    reason: 'استرداد جزئي 400 ريال',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-10-05T10:00:00Z',
    idempotencyKey: 'IDEM-C372-REF-E2E',
  });
  assert.equal(refE2E.result.success, true, refE2E.result.messageAr);
  state = { ...state, ...refE2E.committedState };

  // 7. Final Reconciliation + Backup/Restore Roundtrip + Tampered Tax Snapshot Rejection
  const finalRecon = buildFinancialReconciliationReportPure({ state });
  assert.equal(finalRecon.checks.length, 8);
  assert.equal(finalRecon.taxFinanceIntegrityCheck?.status, 'PASS');

  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: state,
    passphrase: 'IRM-C372-TEST-BACKUP',
    platform: 'web',
  });
  const parsed = await BackupFormatEngine.parseIrmbakArchive(
    archive.binaryBuffer,
    'IRM-C372-TEST-BACKUP'
  );
  assert.equal(parsed.snapshot.taxAdjustments?.length, state.taxAdjustments?.length);

  // RestoreService full staging & commit verification with in-memory safety snapshot override
  const safetySnapshots = new Map<string, IrmDatabaseSnapshot>();
  const restoreHolder: { snapshot: IrmDatabaseSnapshot | null } = { snapshot: null };
  const restoreService = new RestoreService();
  const restoreOutcome = await restoreService.executeRestore({
    archiveBuffer: archive.binaryBuffer,
    passphrase: 'IRM-C372-TEST-BACKUP',
    activeSnapshot: createInitialSeedSnapshot(),
    commitStateCallback: async (next) => {
      restoreHolder.snapshot = next;
    },
    persistSafetySnapshotOverride: async (id, snap) => {
      safetySnapshots.set(id, snap);
    },
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
  });
  assert.equal(restoreOutcome.success, true, restoreOutcome.messageAr);
  assert.ok(restoreHolder.snapshot);
  assert.equal(restoreHolder.snapshot.taxAdjustments?.length, state.taxAdjustments?.length);

  // Tampered customer invoice component sum MUST be rejected by backup validator
  const corruptedState = structuredClone(state);
  const targetCorrupt = corruptedState.customerInvoices!.find((i) => i.id === draftInv.id)!;
  targetCorrupt.outputTaxAmount = (targetCorrupt.outputTaxAmount ?? 0) + 50; // breaks totalAmount sum invariant
  await assert.rejects(
    () =>
      BackupFormatEngine.createIrmbakArchive({
        snapshot: corruptedState,
        passphrase: 'IRM-C372-TEST-BACKUP',
        platform: 'web',
      }),
    /خلل تكامل ضريبي/
  );

  // 8. Verify repository getter parity after state hydration
  const repoAfter = new IrmRepository({ ...state });
  await repoAfter.verifyPinAndLogin('1234', 'USR-01');
  const taxRep = repoAfter.getTaxClassificationSummary();
  assert.equal(taxRep.allowed, true);
  assert.ok(taxRep.summary!.SAR.outputTaxTotal > 0);
  assert.ok(taxRep.summary!.SAR.recoverableInputTax >= 210);
});
