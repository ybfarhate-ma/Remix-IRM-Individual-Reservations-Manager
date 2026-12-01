import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import { IrmRepository } from '../repositories/irmRepository';
import { BackupFormatEngine } from './backupFormatEngine';
import { RestoreService } from './restoreService';
import {
  assertDateNotInLockedTaxPeriodPure,
  buildTaxGovernanceCurrencySummaryPure,
  buildTaxLiabilityCandidatesFromCustomerInvoicePure,
  buildTaxLiabilityCandidatesFromSupplierInvoicePure,
  calculateWithholdingTaxPure,
  doTaxPeriodCurrencyScopesOverlap,
  isPassThroughLiabilityCategory,
  isRemittableTaxLiabilityCategory,
  validateCommercialAdjustmentTaxImpactPure,
} from './taxAndFeeEngine';
import {
  applyInvoiceCreditNoteOrAdjustmentTransactional,
  buildFinancialReconciliationReportPure,
  createCustomerInvoiceTransactional,
  createCustomerReservationTransactional,
  createSupplierInvoiceTransactional,
  issueCustomerInvoiceTransactional,
  issueSupplierInvoiceTransactional,
  recordPaymentAndAllocateToInvoicesTransactional,
} from './irmEngine';
import {
  approveOrRejectClientSupplierOffsetTransactional,
  approveOrRejectCommercialAdjustmentTransactional,
  createTaxPeriodTransactional,
  lockTaxPeriodTransactional,
  recordTaxLiabilityEntriesFromSourceTransactional,
  recordTaxRemittanceTransactional,
  recordWithholdingTaxTransactional,
  reopenTaxPeriodTransactional,
  requestClientSupplierOffsetTransactional,
  requestCommercialAdjustmentOrWriteOffTransactional,
  reverseClientSupplierOffsetTransactional,
  reverseTaxLiabilityEntryTransactional,
  reverseTaxRemittanceTransactional,
  reverseWithholdingTaxTransactional,
  upsertPartyCommercialRelationshipTransactional,
  upsertWithholdingTaxConfigTransactional,
} from './taxGovernanceEngine';
import type { TaxAndFeeRule } from '../types/irm';

function makeTaxRule(overrides: Partial<TaxAndFeeRule> = {}): TaxAndFeeRule {
  return {
    id: 'TR-373-VAT',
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

function makeMunicipalityPassThroughRule(currency: 'SAR' | 'MAD' = 'SAR'): TaxAndFeeRule {
  return makeTaxRule({
    id: `TR-MUN-${currency}`,
    code: `MUN_PASS_${currency}`,
    nameAr: 'رسوم بلدية عابرة',
    kind: 'FEE',
    calculationMethod: 'FIXED',
    beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
    ratePercent: null,
    fixedAmount: 40,
    currency,
    applyOrder: 20,
    outputTaxLiability: false,
    allowDiscountReduction: false,
  });
}

function setupSarTaxInvoices(baseState: IrmDatabaseSnapshot) {
  let state = structuredClone(baseState);
  const vatRule = makeTaxRule({ id: 'TR-373-OUT', code: 'OUT_VAT_15' });
  const munRule = makeMunicipalityPassThroughRule('SAR');

  // Create reservation (2 nights * 500 = 1000 net + 150 VAT + 40 mun fee = 1190 total sell; buy 2 * 350 = 700)
  const resTx = createCustomerReservationTransactional({
    state,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-01T10:00:00Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-08-10',
      checkOut: '2026-08-12',
      leadGuestName: 'ضيف تجربة الضرائب',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      taxAndFeeRules: [vatRule, munRule],
      supplierConfirmationNumber: 'SUP-CONF-373',
      notes: 'حجز اختبار منظومة الالتزامات الضريبية',
      tentativeExpiresAt: null,
      rooms: [
        {
          roomTypeId: 'RM-STD',
          roomTypeNameAr: 'غرفة قياسية',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          mealPlan: 'BB',
          buyRatePerNight: 350,
          sellRatePerNight: 500,
        },
      ],
    },
  });
  assert.equal(resTx.result.success, true, resTx.result.messageAr);
  state = { ...state, ...resTx.committedState } as IrmDatabaseSnapshot;
  const reservationId = resTx.result.data!.id;

  // Create & issue customer invoice from reservation
  const custInvCreate = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    issueDate: '2026-08-02',
    paymentTermCode: 'NET_30',
    customDueDate: '2026-08-20',
    currency: 'SAR',
    linkedReservationIds: [reservationId],
    issueImmediately: true,
    idempotencyKey: 'IDEMP-373-CI-1',
    nowIso: '2026-08-02T09:00:00Z',
  });
  assert.equal(custInvCreate.result.success, true, custInvCreate.result.messageAr);
  state = { ...state, ...custInvCreate.committedState } as IrmDatabaseSnapshot;
  const customerInvoice = custInvCreate.result.data!;

  // Create & issue supplier invoice (1000 net + 150 input VAT -> PARTIAL 60% recoverable = 90, 40% non-recoverable = 60, total = 1150)
  const supInvCreate = createSupplierInvoiceTransactional({
    state,
    supplierId: 'SUP-01',
    supplierReferenceNumber: 'SUP-REF-373-1',
    issueDate: '2026-08-03',
    paymentTermCode: 'NET_30',
    customDueDate: '2026-08-25',
    currency: 'SAR',
    lineItems: [
      {
        description: 'توريد إقامة فندقية خاضعة للضريبة',
        quantity: 1,
        unitPrice: 1000,
        taxAmount: 150,
        inputTaxAmount: 150,
        reservationId,
      },
    ],
    inputTaxAmount: 150,
    inputTaxIncludedInLineTotals: true,
    inputTaxRecoverability: 'PARTIAL',
    recoverableInputTaxAmount: 90,
    nonRecoverableInputTaxAmount: 60,
    issueImmediately: true,
    idempotencyKey: 'IDEMP-373-SI-1',
    nowIso: '2026-08-03T09:00:00Z',
  });
  assert.equal(supInvCreate.result.success, true, supInvCreate.result.messageAr);
  state = { ...state, ...supInvCreate.committedState } as IrmDatabaseSnapshot;
  const supplierInvoice = supInvCreate.result.data!;

  return { state, reservationId, customerInvoice, supplierInvoice };
}

// ============================================================================
// Group 1 (P0-09): Tax Liability Ledger, Policy Recognition, Isolation & Reversal
// ============================================================================
test('C37.3-P0-09: Tax Liability Ledger categories, pass-through isolation, policy enforcement, dedupeKey, & append-only reversal', () => {
  assert.equal(isPassThroughLiabilityCategory('PASS_THROUGH_GOVERNMENT'), true);
  assert.equal(isPassThroughLiabilityCategory('PASS_THROUGH_SUPPLIER'), true);
  assert.equal(isPassThroughLiabilityCategory('OUTPUT_TAX'), false);
  assert.equal(isRemittableTaxLiabilityCategory('OUTPUT_TAX'), true);
  assert.equal(isRemittableTaxLiabilityCategory('WITHHOLDING_TAX_PAYABLE'), true);
  assert.equal(isRemittableTaxLiabilityCategory('PASS_THROUGH_GOVERNMENT'), true);
  assert.equal(isRemittableTaxLiabilityCategory('RECOVERABLE_INPUT_TAX'), false);
  assert.equal(isRemittableTaxLiabilityCategory('NON_RECOVERABLE_INPUT_TAX'), false);

  const setup = setupSarTaxInvoices(createInitialSeedSnapshot());
  let state = setup.state;
  const custInv = setup.customerInvoice;
  const supInv = setup.supplierInvoice;

  // Verify DRAFT & VOID invoices are strictly rejected from liability recognition
  const draftCustRes = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    issueDate: '2026-08-04',
    paymentTermCode: 'NET_30',
    customDueDate: '2026-08-25',
    currency: 'SAR',
    lineItems: [{ description: 'بند مسودة', quantity: 1, unitPrice: 100, taxAmount: 15, outputTaxAmount: 15 }],
    issueImmediately: false,
    idempotencyKey: 'IDEMP-373-DRAFT-INV',
  });
  assert.equal(draftCustRes.result.success, true);
  state = { ...state, ...draftCustRes.committedState } as IrmDatabaseSnapshot;
  const draftLiabAttempt = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: draftCustRes.result.data!.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    idempotencyKey: 'IDEMP-373-DRAFT-LIAB',
  });
  assert.equal(draftLiabAttempt.result.success, false);
  assert.match(draftLiabAttempt.result.messageAr, /DRAFT|إصدار/);

  // Verify ON_COLLECTION_OR_PAYMENT blocks uncollected invoice until collected
  const blockedOnCollection = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: custInv.id,
    recognitionPolicy: 'ON_COLLECTION_OR_PAYMENT',
    idempotencyKey: 'IDEMP-373-COL-BLOCK',
  });
  assert.equal(blockedOnCollection.result.success, false);
  assert.match(blockedOnCollection.result.messageAr, /محصلة|التحصيل/);

  // Verify UNSPECIFIED recoverability on supplier invoice blocks automatic input tax recognition
  const unspecCands = buildTaxLiabilityCandidatesFromSupplierInvoicePure({
    invoice: {
      ...supInv,
      inputTaxRecoverability: 'UNSPECIFIED',
      recoverableInputTaxAmount: 0,
      nonRecoverableInputTaxAmount: 0,
    },
    recognitionPolicy: 'ON_INVOICE_ISSUED',
  });
  assert.equal(unspecCands.valid, false);

  // Record Customer Invoice tax liabilities under ON_INVOICE_ISSUED (150 OUTPUT_TAX + 40 PASS_THROUGH_GOVERNMENT)
  const custLiabCands = buildTaxLiabilityCandidatesFromCustomerInvoicePure({
    invoice: custInv,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
  });
  assert.equal(custLiabCands.valid, true);
  assert.equal(custLiabCands.candidates.length, 2);

  const custLiabTx = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: custInv.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-02',
    idempotencyKey: 'IDEMP-373-CUST-LIAB-1',
    nowIso: '2026-08-02T11:00:00Z',
  });
  assert.equal(custLiabTx.result.success, true, custLiabTx.result.messageAr);
  state = custLiabTx.committedState;
  assert.equal(custLiabTx.result.data!.length, 2);

  const outputEntry = custLiabTx.result.data!.find((e) => e.category === 'OUTPUT_TAX')!;
  const passThroughEntry = custLiabTx.result.data!.find((e) => e.category === 'PASS_THROUGH_GOVERNMENT')!;
  assert.equal(outputEntry.originalAmount, 150);
  assert.equal(outputEntry.isPassThrough, false);
  assert.equal(outputEntry.isRemittableObligation, true);
  assert.equal(passThroughEntry.originalAmount, 40);
  assert.equal(passThroughEntry.isPassThrough, true);
  assert.equal(passThroughEntry.isRemittableObligation, true);

  // Duplicate dedupeKey prevention under a fresh idempotencyKey
  const dupCustLiabTx = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: custInv.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    idempotencyKey: 'IDEMP-373-CUST-LIAB-DUP',
  });
  assert.equal(dupCustLiabTx.result.success, false);
  assert.equal(dupCustLiabTx.result.outcomeStatus, 'CONFLICT');

  // Record Supplier Invoice tax liabilities (90 RECOVERABLE_INPUT_TAX + 60 NON_RECOVERABLE_INPUT_TAX)
  const supLiabTx = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'SUPPLIER_INVOICE',
    sourceId: supInv.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-03',
    idempotencyKey: 'IDEMP-373-SUP-LIAB-1',
    nowIso: '2026-08-03T11:00:00Z',
  });
  assert.equal(supLiabTx.result.success, true, supLiabTx.result.messageAr);
  state = supLiabTx.committedState;

  const recInput = supLiabTx.result.data!.find((e) => e.category === 'RECOVERABLE_INPUT_TAX')!;
  const nonRecInput = supLiabTx.result.data!.find((e) => e.category === 'NON_RECOVERABLE_INPUT_TAX')!;
  assert.equal(recInput.originalAmount, 90);
  assert.equal(recInput.isRecoverableInputCredit, true);
  assert.equal(recInput.isRemittableObligation, false);
  assert.equal(nonRecInput.originalAmount, 60);
  assert.equal(nonRecInput.status, 'INFORMATIONAL');
  assert.equal(nonRecInput.isRemittableObligation, false);

  // Summary calculation: Net Broker VAT position = 150 - 90 = 60 (Pass-through 40 isolated, non-recoverable 60 excluded)
  const summarySAR = buildTaxGovernanceCurrencySummaryPure({
    taxLiabilityEntries: state.taxLiabilityEntries!,
  }).SAR;
  assert.equal(summarySAR.outputTaxLiabilityRecorded, 150);
  assert.equal(summarySAR.recoverableInputTaxRecorded, 90);
  assert.equal(summarySAR.nonRecoverableInputTaxRecorded, 60);
  assert.equal(summarySAR.netBrokerTaxPayablePosition, 60);
  assert.equal(summarySAR.passThroughLiabilityRecorded, 40);

  // Append-only reversal preserves original entry and appends REVERSAL entry
  const countBeforeRev = state.taxLiabilityEntries!.length;
  const revTx = reverseTaxLiabilityEntryTransactional({
    state,
    liabilityId: passThroughEntry.id,
    reason: 'إعادة تصنيف رسم بلدي غير مفروض على هذا العقد',
    reversalDate: '2026-08-04',
    expectedVersion: passThroughEntry.version,
    idempotencyKey: 'IDEMP-373-LIAB-REV-1',
  });
  assert.equal(revTx.result.success, true, revTx.result.messageAr);
  state = revTx.committedState;
  assert.equal(state.taxLiabilityEntries!.length, countBeforeRev + 1);
  assert.equal(revTx.result.data!.originalEntry.status, 'REVERSED');
  assert.equal(revTx.result.data!.originalEntry.remainingAmount, 0);
  assert.equal(revTx.result.data!.reversalEntry.entryKind, 'REVERSAL');
  assert.equal(revTx.result.data!.reversalEntry.signedImpactAmount, -40);
  assert.equal(revTx.result.data!.reversalEntry.parentLiabilityId, passThroughEntry.id);

  // Strict dedupe check: because OUTPUT_TAX is still active (and normal policy preserves reversed historical keys), re-posting returns CONFLICT
  const dupAfterPartialRev = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: custInv.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    idempotencyKey: 'IDEMP-373-CUST-LIAB-DUP-2',
  });
  assert.equal(dupAfterPartialRev.result.success, false);
  assert.equal(dupAfterPartialRev.result.outcomeStatus, 'CONFLICT');

  // Also reverse OUTPUT_TAX, then verify EXPLICIT_POLICY_OVERRIDE allows re-recognition cleanly
  const revOutTx = reverseTaxLiabilityEntryTransactional({
    state,
    liabilityId: outputEntry.id,
    reason: 'عكس لإعادة الترحيل بسياسة استحقاق صريحة',
    reversalDate: '2026-08-04',
    expectedVersion: outputEntry.version,
    idempotencyKey: 'IDEMP-373-LIAB-REV-2',
  });
  assert.equal(revOutTx.result.success, true);
  state = revOutTx.committedState;

  const overrideReRecord = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: custInv.id,
    recognitionPolicy: 'EXPLICIT_POLICY_OVERRIDE',
    explicitPolicyOverrideReason: 'إعادة إثبات الالتزام الضريبي بعد تصحيح التبويب المالي',
    recognitionDate: '2026-08-05',
    idempotencyKey: 'IDEMP-373-CUST-LIAB-OVR',
  });
  assert.equal(overrideReRecord.result.success, true, overrideReRecord.result.messageAr);
  assert.equal(overrideReRecord.result.data!.length, 2);
});

// ============================================================================
// Group 2 (P0-10): Tax Remittances (Partial, Full, Multi-Item, Reversal, Guardrails)
// ============================================================================
test('C37.3-P0-10: Tax Remittance partial/full/multi-liability allocation, over-settlement & input-tax blocking, zero Expense duplication, & reversal', () => {
  const setup = setupSarTaxInvoices(createInitialSeedSnapshot());
  let state = setup.state;

  const custLiab = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: setup.customerInvoice.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-02',
    idempotencyKey: 'IDEMP-373-REM-LIAB-C',
  });
  assert.equal(custLiab.result.success, true);
  state = custLiab.committedState;

  const supLiab = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'SUPPLIER_INVOICE',
    sourceId: setup.supplierInvoice.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-03',
    idempotencyKey: 'IDEMP-373-REM-LIAB-S',
  });
  assert.equal(supLiab.result.success, true);
  state = supLiab.committedState;

  const outputEntry = state.taxLiabilityEntries!.find((e) => e.category === 'OUTPUT_TAX')!;
  const passEntry = state.taxLiabilityEntries!.find((e) => e.category === 'PASS_THROUGH_GOVERNMENT')!;
  const recInputEntry = state.taxLiabilityEntries!.find((e) => e.category === 'RECOVERABLE_INPUT_TAX')!;
  const sarAccount = state.financialAccounts.find((a) => a.currency === 'SAR' && a.isActive)!;
  const initialAccBalance = sarAccount.currentBalance;
  const initialExpensesCount = (state.expenses || []).length;

  // Reject remitting RECOVERABLE_INPUT_TAX
  const inputRemAttempt = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-08-15',
    totalAmount: 50,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    authorityOrRecipientName: 'هيئة الزكاة والضريبة والجمارك',
    allocations: [{ liabilityId: recInputEntry.id, amount: 50 }],
    idempotencyKey: 'IDEMP-373-REM-INPUT-BLK',
  });
  assert.equal(inputRemAttempt.result.success, false);
  assert.match(inputRemAttempt.result.messageAr, /غير قابل للتوريد/);

  // Reject unapproved excess remittance (total 200 allocated 100 without EXPLICIT_UNALLOCATED_ADVANCE)
  const unapprovedExcessAttempt = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-08-15',
    totalAmount: 200,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    authorityOrRecipientName: 'هيئة الزكاة والضريبة والجمارك',
    allocations: [{ liabilityId: outputEntry.id, amount: 100 }],
    idempotencyKey: 'IDEMP-373-REM-EXCESS-BLK',
  });
  assert.equal(unapprovedExcessAttempt.result.success, false);
  assert.match(unapprovedExcessAttempt.result.messageAr, /فائض|إجمالي/);

  // Reject over-settlement of a liability (output remaining 150, try 160)
  const overSettleAttempt = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-08-15',
    totalAmount: 160,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    authorityOrRecipientName: 'هيئة الزكاة والضريبة والجمارك',
    allocations: [{ liabilityId: outputEntry.id, amount: 160 }],
    idempotencyKey: 'IDEMP-373-REM-OVER-BLK',
  });
  assert.equal(overSettleAttempt.result.success, false);

  // Partial remittance of 100 SAR against OUTPUT_TAX (150 -> 50 remaining)
  const partialRem = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-08-15',
    totalAmount: 100,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    authorityOrRecipientName: 'هيئة الزكاة والضريبة والجمارك',
    allocations: [{ liabilityId: outputEntry.id, amount: 100 }],
    idempotencyKey: 'IDEMP-373-REM-PARTIAL',
  });
  assert.equal(partialRem.result.success, true, partialRem.result.messageAr);
  state = partialRem.committedState;

  const updatedOutAfterPartial = state.taxLiabilityEntries!.find((e) => e.id === outputEntry.id)!;
  assert.equal(updatedOutAfterPartial.settledAmount, 100);
  assert.equal(updatedOutAfterPartial.remainingAmount, 50);
  assert.equal(updatedOutAfterPartial.status, 'PARTIALLY_SETTLED');
  assert.equal(
    state.financialAccounts.find((a) => a.id === sarAccount.id)!.currentBalance,
    Math.round((initialAccBalance - 100) * 100) / 100
  );
  // Zero duplicate expense created & profitability untouched!
  assert.equal((state.expenses || []).length, initialExpensesCount);

  // Multi-liability full remittance: remaining 50 OUTPUT_TAX + 40 PASS_THROUGH_GOVERNMENT = 90 SAR
  const fullMultiRem = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-08-16',
    totalAmount: 90,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    authorityOrRecipientName: 'هيئة الزكاة والبلدية',
    allocations: [
      { liabilityId: outputEntry.id, amount: 50 },
      { liabilityId: passEntry.id, amount: 40 },
    ],
    idempotencyKey: 'IDEMP-373-REM-MULTI',
  });
  assert.equal(fullMultiRem.result.success, true, fullMultiRem.result.messageAr);
  state = fullMultiRem.committedState;

  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === outputEntry.id)!.status, 'SETTLED');
  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === outputEntry.id)!.remainingAmount, 0);
  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === passEntry.id)!.status, 'SETTLED');
  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === passEntry.id)!.remainingAmount, 0);
  assert.equal(
    state.financialAccounts.find((a) => a.id === sarAccount.id)!.currentBalance,
    Math.round((initialAccBalance - 190) * 100) / 100
  );

  // Reversal of partial remittance restores cash + liability open balance
  const revRem = reverseTaxRemittanceTransactional({
    state,
    remittanceId: partialRem.result.data!.id,
    reason: 'تم رفض الحوالة البنكية من البنك المراسل',
    reversalDate: '2026-08-17',
    expectedVersion: partialRem.result.data!.version,
    idempotencyKey: 'IDEMP-373-REM-REV',
  });
  assert.equal(revRem.result.success, true, revRem.result.messageAr);
  state = revRem.committedState;
  assert.equal(revRem.result.data!.status, 'REVERSED');
  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === outputEntry.id)!.settledAmount, 50);
  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === outputEntry.id)!.remainingAmount, 100);
  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === outputEntry.id)!.status, 'PARTIALLY_SETTLED');
  assert.equal(
    state.financialAccounts.find((a) => a.id === sarAccount.id)!.currentBalance,
    Math.round((initialAccBalance - 90) * 100) / 100
  );
  assert.ok(
    state.cashMovements.some(
      (m) =>
        m.id === revRem.result.data!.reversalCashMovementId &&
        m.movementType === 'TAX_REMITTANCE_REVERSAL_IN' &&
        m.amount === 100
    )
  );
});

// ============================================================================
// Group 3 (P0-11): Commercial Adjustments & Debt Write-offs (Dual Control, No Auto Tax Relief)
// ============================================================================
test('C37.3-P0-11: Commercial Adjustments & Debt Write-offs preserve original tax snapshot, enforce Dual Control & RBAC, and allow explicit tax basis', async () => {
  const setup = setupSarTaxInvoices(createInitialSeedSnapshot());
  const repo = new IrmRepository(setup.state);
  const custInv = setup.customerInvoice;
  const origTotal = custInv.totalAmount;
  const origTaxSnapshot = structuredClone(custInv.taxSummarySnapshot);

  // Switch to USR-03 (Accountant — can request, cannot approve write-off)
  const swAcc = await repo.switchActiveUser('USR-03', '1234');
  assert.equal(swAcc.success, true);

  // Validate pure check rejects tax delta when hasExplicitTaxBasis=false
  const illegalTaxBasis = validateCommercialAdjustmentTaxImpactPure({
    amount: 50,
    direction: 'REDUCE_PARTY_BALANCE',
    hasExplicitTaxBasis: false,
    taxBasisNoteAr: '',
    outputTaxDelta: 10,
  });
  assert.equal(illegalTaxBasis.valid, false);

  // Request BAD_DEBT_WRITE_OFF for 100 SAR with ZERO automatic tax relief
  const reqWriteOff = await repo.requestCommercialAdjustmentOrWriteOff({
    adjustmentCategory: 'BAD_DEBT_WRITE_OFF',
    partyType: 'CUSTOMER',
    partyId: 'CUST-AG-01',
    invoiceId: custInv.id,
    reservationId: setup.reservationId,
    currency: 'SAR',
    effectiveDate: '2026-08-20',
    amount: 100,
    hasExplicitTaxBasis: false,
    reason: 'إعدام جزء متعثر من ذمة العميل بدون استرداد ضريبي',
    idempotencyKey: 'IDEMP-373-WRITEOFF-REQ-1',
  });
  assert.equal(reqWriteOff.success, true, reqWriteOff.messageAr);
  assert.equal(reqWriteOff.data!.approvalStatus, 'PENDING_APPROVAL');
  assert.equal(reqWriteOff.data!.taxDelta, 0);

  // Accountant (USR-03) CANNOT approve write-off (RBAC denial logged)
  const accApproveAttempt = await repo.approveOrRejectCommercialAdjustment({
    adjustmentId: reqWriteOff.data!.id,
    decision: 'APPROVE',
    idempotencyKey: 'IDEMP-373-WRITEOFF-DENY-1',
  });
  assert.equal(accApproveAttempt.success, false);
  assert.match(accApproveAttempt.messageAr, /صلاحية|RBAC/);

  // Switch to USR-01 (Admin — second user & authorized) and approve write-off
  const swAdmin = await repo.switchActiveUser('USR-01', '1234');
  assert.equal(swAdmin.success, true);

  const approveRes = await repo.approveOrRejectCommercialAdjustment({
    adjustmentId: reqWriteOff.data!.id,
    decision: 'APPROVE',
    expectedVersion: reqWriteOff.data!.version,
    reason: 'موافقة الإدارة المالية على شطب الجزء المتعثر',
    idempotencyKey: 'IDEMP-373-WRITEOFF-APP-1',
  });
  assert.equal(approveRes.success, true, approveRes.messageAr);
  assert.equal(approveRes.data!.approvalStatus, 'POSTED');

  // Verify invoice totalAmount & taxSummarySnapshot are UNTOUCHED while nonCashSettledAmount reduces outstandingBalance
  const afterState = repo.getSnapshot();
  const invAfter = afterState.customerInvoices!.find((i) => i.id === custInv.id)!;
  assert.equal(invAfter.totalAmount, origTotal);
  assert.deepEqual(invAfter.taxSummarySnapshot, origTaxSnapshot);
  assert.equal(invAfter.paidAmount, 0);
  assert.equal(invAfter.nonCashSettledAmount, 100);
  assert.equal(invAfter.outstandingBalance, Math.round((origTotal - 100) * 100) / 100);
  assert.equal(invAfter.status, 'PARTIALLY_PAID');
  assert.equal((afterState.taxAdjustments || []).length, 0);

  // Verify self-approval is BLOCKED even by Admin when USR-01 is requester (and other authorized/active context checks)
  const adminSelfReq = await repo.requestCommercialAdjustmentOrWriteOff({
    adjustmentCategory: 'BAD_DEBT_WRITE_OFF',
    partyType: 'CUSTOMER',
    partyId: 'CUST-AG-01',
    invoiceId: custInv.id,
    currency: 'SAR',
    effectiveDate: '2026-08-21',
    amount: 50,
    postImmediately: false,
    reason: 'طلب إعدام ثاني لاختبار منع الاعتماد الذاتي',
    idempotencyKey: 'IDEMP-373-WRITEOFF-SELF-REQ',
  });
  assert.equal(adminSelfReq.success, true);
  const selfApproveDeny = await repo.approveOrRejectCommercialAdjustment({
    adjustmentId: adminSelfReq.data!.id,
    decision: 'APPROVE',
    allowSingleOwnerException: false,
    idempotencyKey: 'IDEMP-373-WRITEOFF-SELF-DENY',
  });
  assert.equal(selfApproveDeny.success, false);
  assert.match(selfApproveDeny.messageAr, /Creator !== Approver|لمنشئ الطلب/);

  // Explicit Tax Basis commercial adjustment creates TaxAdjustmentRecord + negative OUTPUT_TAX adjustment liability cleanly
  const explicitTaxReq = requestCommercialAdjustmentOrWriteOffTransactional({
    state: repo.getSnapshot(),
    adjustmentCategory: 'SUPPLIER_VOLUME_REBATE',
    partyType: 'SUPPLIER',
    partyId: 'SUP-01',
    invoiceId: setup.supplierInvoice.id,
    currency: 'SAR',
    effectiveDate: '2026-08-22',
    amount: 115,
    hasExplicitTaxBasis: true,
    taxBasisNoteAr: 'خصم حجم سنوي بموجب إشعار ضريبي رسمي من المورد',
    netCommercialDelta: 100,
    recoverableInputTaxDelta: 9,
    nonRecoverableInputTaxDelta: 6,
    reason: 'خصم حجم سنوي معتمد من المورد بمستند ضريبي',
    requiresDualControl: false,
    postImmediately: true,
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    idempotencyKey: 'IDEMP-373-EXPLICIT-TAX-CADJ',
  });
  assert.equal(explicitTaxReq.result.success, true, explicitTaxReq.result.messageAr);
  assert.equal(explicitTaxReq.result.data!.taxDelta, 15);
  assert.ok(explicitTaxReq.result.data!.linkedTaxAdjustmentId);
  assert.ok(explicitTaxReq.result.data!.linkedTaxLiabilityEntryId);
});

// ============================================================================
// Group 4 (P0-12): Client / Supplier Commercial Offset (Atomic Dual Ledger, Currency Isolation, Rollback, Reversal)
// ============================================================================
test('C37.3-P0-12: Client/Supplier Offset requires APPROVED relationship, blocks cross-currency & over-balance, updates AR+AP+invoices atomically, rolls back on failure, & reverses cleanly', () => {
  const setup = setupSarTaxInvoices(createInitialSeedSnapshot());
  let state = setup.state;
  const custInv = setup.customerInvoice; // Open 1190 SAR (AR on CUST-AG-01)
  const supInv = setup.supplierInvoice; // Open 1150 SAR (AP on SUP-01)

  // 1. Blocked without APPROVED PartyCommercialRelationship
  const noRelAttempt = requestClientSupplierOffsetTransactional({
    state,
    customerId: 'CUST-AG-01',
    supplierId: 'SUP-01',
    currency: 'SAR',
    offsetDate: '2026-08-25',
    amount: 500,
    reason: 'مقاصة بدون علاقة معتمدة',
    performedByUserId: 'USR-03',
    performedBy: 'المحاسب المالي',
    idempotencyKey: 'IDEMP-373-OFF-NOREL',
  });
  assert.equal(noRelAttempt.result.success, false);
  assert.match(noRelAttempt.result.messageAr, /علاقة تجارية/);

  // 2. Approve relationship between CUST-AG-01 & SUP-01
  const relTx = upsertPartyCommercialRelationshipTransactional({
    state,
    customerId: 'CUST-AG-01',
    supplierId: 'SUP-01',
    relationshipStatus: 'APPROVED',
    agreementReference: 'MUA-COMP-2026-01',
    notes: 'اتفاقية مقاصة ثلاثية معتمدة',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    idempotencyKey: 'IDEMP-373-REL-APP',
  });
  assert.equal(relTx.result.success, true, relTx.result.messageAr);
  state = relTx.committedState;

  // 3. Cross-currency blocked: request MAD offset when no MAD invoices/open balance match (or over open balance)
  const crossCurrAttempt = requestClientSupplierOffsetTransactional({
    state,
    customerId: 'CUST-AG-01',
    supplierId: 'SUP-01',
    currency: 'MAD',
    offsetDate: '2026-08-25',
    amount: 500,
    reason: 'اختبار منع المقاصة العابرة للعملات',
    performedByUserId: 'USR-03',
    performedBy: 'المحاسب المالي',
    idempotencyKey: 'IDEMP-373-OFF-MAD-BLK',
  });
  assert.equal(crossCurrAttempt.result.success, false);

  // 4. Request valid 400 SAR offset with explicit customer & supplier invoice allocations
  const reqOff = requestClientSupplierOffsetTransactional({
    state,
    customerId: 'CUST-AG-01',
    supplierId: 'SUP-01',
    currency: 'SAR',
    offsetDate: '2026-08-25',
    amount: 400,
    reason: 'مقاصة معتمدة بين مستحقات الوكالة ومستحقات المورد',
    customerInvoiceAllocations: [{ invoiceId: custInv.id, amount: 400 }],
    supplierInvoiceAllocations: [{ invoiceId: supInv.id, amount: 400 }],
    performedByUserId: 'USR-03',
    performedBy: 'المحاسب المالي',
    idempotencyKey: 'IDEMP-373-OFF-REQ-1',
  });
  assert.equal(reqOff.result.success, true, reqOff.result.messageAr);
  state = reqOff.committedState;
  const offsetDraft = reqOff.result.data!;

  // 5. Self-approval blocked
  const selfApp = approveOrRejectClientSupplierOffsetTransactional({
    state,
    offsetId: offsetDraft.id,
    decision: 'APPROVE',
    performedByUserId: 'USR-03',
    performedBy: 'المحاسب المالي',
    idempotencyKey: 'IDEMP-373-OFF-SELF-BLK',
  });
  assert.equal(selfApp.result.success, false);

  // 6. Simulated mid-transaction failure rolls back BOTH ledgers & cash movements 100%
  const cashCountBefore = state.cashMovements.length;
  const ctxCountBefore = state.customerTransactions.length;
  const stxCountBefore = state.supplierTransactions.length;
  const simFail = approveOrRejectClientSupplierOffsetTransactional({
    state,
    offsetId: offsetDraft.id,
    decision: 'APPROVE',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    simulatedFailure: 'LEDGER_WRITE_FAILURE',
    idempotencyKey: 'IDEMP-373-OFF-SIMFAIL',
  });
  assert.equal(simFail.result.success, false);
  assert.equal(simFail.result.rolledBack, true);
  assert.equal(simFail.committedState.customerTransactions.length, ctxCountBefore);
  assert.equal(simFail.committedState.supplierTransactions.length, stxCountBefore);
  assert.equal(simFail.committedState.customerInvoices!.find((i) => i.id === custInv.id)!.outstandingBalance, 1190);
  assert.equal(simFail.committedState.supplierInvoices!.find((i) => i.id === supInv.id)!.outstandingBalance, 1150);

  // 7. Approve Offset as USR-01 -> updates Customer AR (-400), Supplier AP (-400), BOTH invoices (+400 nonCashSettled), ZERO CashMovement!
  const appOff = approveOrRejectClientSupplierOffsetTransactional({
    state,
    offsetId: offsetDraft.id,
    decision: 'APPROVE',
    expectedVersion: offsetDraft.version,
    reason: 'اعتماد المقاصة بين العميل والمورد',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    idempotencyKey: 'IDEMP-373-OFF-APP-1',
  });
  assert.equal(appOff.result.success, true, appOff.result.messageAr);
  state = appOff.committedState;

  assert.equal(state.cashMovements.length, cashCountBefore);
  assert.equal(state.customerTransactions.length, ctxCountBefore + 1);
  assert.equal(state.supplierTransactions.length, stxCountBefore + 1);
  assert.equal(state.customerInvoices!.find((i) => i.id === custInv.id)!.nonCashSettledAmount, 400);
  assert.equal(state.customerInvoices!.find((i) => i.id === custInv.id)!.outstandingBalance, 790);
  assert.equal(state.supplierInvoices!.find((i) => i.id === supInv.id)!.nonCashSettledAmount, 400);
  assert.equal(state.supplierInvoices!.find((i) => i.id === supInv.id)!.outstandingBalance, 750);

  // 8. Reversal restores BOTH ledgers & BOTH invoices completely
  const revOff = reverseClientSupplierOffsetTransactional({
    state,
    offsetId: appOff.result.data!.id,
    reason: 'خطأ في إسناد الفاتورة الموردة للمقاصة',
    reversalDate: '2026-08-26',
    expectedVersion: appOff.result.data!.version,
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    idempotencyKey: 'IDEMP-373-OFF-REV-1',
  });
  assert.equal(revOff.result.success, true, revOff.result.messageAr);
  state = revOff.committedState;
  assert.equal(revOff.result.data!.status, 'REVERSED');
  assert.equal(state.customerInvoices!.find((i) => i.id === custInv.id)!.nonCashSettledAmount, 0);
  assert.equal(state.customerInvoices!.find((i) => i.id === custInv.id)!.outstandingBalance, 1190);
  assert.equal(state.supplierInvoices!.find((i) => i.id === supInv.id)!.nonCashSettledAmount, 0);
  assert.equal(state.supplierInvoices!.find((i) => i.id === supInv.id)!.outstandingBalance, 1150);
  assert.equal(state.cashMovements.length, cashCountBefore);
});

// ============================================================================
// Group 5 (P0-13): Withholding Tax (Disabled by Default, Explicit Config, Liability + Remittance + Reversal)
// ============================================================================
test('C37.3-P0-13: Withholding Tax is disabled by default with zero hardcoded rates, works cleanly when configured, links remittance, & reverses cleanly', () => {
  let state = createInitialSeedSnapshot();
  assert.equal(state.withholdingTaxConfigs!.length, 0);
  assert.equal(state.withholdingTaxRecords!.length, 0);

  // Disabled / missing config MUST reject calculation cleanly
  const disabledCalc = calculateWithholdingTaxPure({
    config: null,
    sourceType: 'SUPPLIER_INVOICE',
    currency: 'SAR',
    originalGrossAmount: 1150,
    netExcludingTaxAmount: 1000,
  });
  assert.equal(disabledCalc.valid, false);
  assert.equal(disabledCalc.errorCode, 'WITHHOLDING_CONFIG_NOT_FOUND');

  // Create disabled config first, verify disabled config still blocks recording
  const cfgDisabledTx = upsertWithholdingTaxConfigTransactional({
    state,
    code: 'WHT-5-SVC',
    nameAr: 'استقطاع خدمات فندقية 5%',
    enabled: false,
    currency: 'SAR',
    calculationMode: 'PERCENTAGE',
    ratePercent: 5,
    fixedAmount: 0,
    calculationBase: 'NET_EXCLUDING_TAX',
    applicableSourceTypes: ['SUPPLIER_INVOICE'],
    bearerParty: 'SUPPLIER',
    authorityOrRecipientName: 'هيئة الضرائب — استقطاع المنبع',
    idempotencyKey: 'IDEMP-373-WHTC-DIS',
  });
  assert.equal(cfgDisabledTx.result.success, true);
  state = cfgDisabledTx.committedState;

  const recWhileDisabled = recordWithholdingTaxTransactional({
    state,
    configId: cfgDisabledTx.result.data!.id,
    sourceType: 'SUPPLIER_INVOICE',
    sourceId: 'SINV-TEST-1',
    sourceReferenceNumber: 'SINV-2026-901',
    currency: 'SAR',
    effectiveDate: '2026-08-18',
    originalGrossAmount: 1150,
    netExcludingTaxAmount: 1000,
    beneficiaryName: 'شركة ضيافة اختبارية',
    reason: 'محاولة تطبيق استقطاع أثناء التعطيل',
    idempotencyKey: 'IDEMP-373-WHT-DIS-BLK',
  });
  assert.equal(recWhileDisabled.result.success, false);
  assert.equal(recWhileDisabled.result.outcomeStatus, 'CONFLICT');

  // Enable config explicitly and record WHT (5% of 1000 net = 50 SAR, netPayable = 1100)
  const cfgEnabledTx = upsertWithholdingTaxConfigTransactional({
    state,
    id: cfgDisabledTx.result.data!.id,
    code: 'WHT-5-SVC',
    nameAr: 'استقطاع خدمات فندقية 5%',
    enabled: true,
    currency: 'SAR',
    calculationMode: 'PERCENTAGE',
    ratePercent: 5,
    fixedAmount: 0,
    calculationBase: 'NET_EXCLUDING_TAX',
    applicableSourceTypes: ['SUPPLIER_INVOICE'],
    bearerParty: 'SUPPLIER',
    authorityOrRecipientName: 'هيئة الضرائب — استقطاع المنبع',
    autoCreateTaxLiabilityEntry: true,
    idempotencyKey: 'IDEMP-373-WHTC-EN',
  });
  assert.equal(cfgEnabledTx.result.success, true);
  state = cfgEnabledTx.committedState;

  const recWhtTx = recordWithholdingTaxTransactional({
    state,
    configId: cfgEnabledTx.result.data!.id,
    sourceType: 'SUPPLIER_INVOICE',
    sourceId: 'SINV-TEST-1',
    sourceReferenceNumber: 'SINV-2026-901',
    currency: 'SAR',
    effectiveDate: '2026-08-18',
    originalGrossAmount: 1150,
    netExcludingTaxAmount: 1000,
    beneficiaryPartyType: 'SUPPLIER',
    beneficiaryPartyId: 'SUP-01',
    beneficiaryName: 'مورد الضيافة',
    reason: 'تطبيق استقطاع 5% على صافي الفاتورة حسب الإقرار المعتمد',
    idempotencyKey: 'IDEMP-373-WHT-REC-1',
  });
  assert.equal(recWhtTx.result.success, true, recWhtTx.result.messageAr);
  state = recWhtTx.committedState;

  const whtRec = recWhtTx.result.data!.withholdingRecord;
  const whtLiab = recWhtTx.result.data!.createdTaxLiabilityEntry!;
  assert.equal(whtRec.withheldAmount, 50);
  assert.equal(whtRec.netPayableAmount, 1100);
  assert.equal(whtRec.status, 'RECORDED');
  assert.equal(whtLiab.category, 'WITHHOLDING_TAX_PAYABLE');
  assert.equal(whtLiab.originalAmount, 50);

  // Remit the WHT liability -> uses WITHHOLDING_TAX_REMITTANCE_OUT and marks WHT SETTLED
  const sarAccount = state.financialAccounts.find((a) => a.currency === 'SAR' && a.isActive)!;
  const remitWht = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-08-19',
    totalAmount: 50,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    authorityOrRecipientName: 'هيئة الضرائب — استقطاع المنبع',
    allocations: [{ liabilityId: whtLiab.id, amount: 50 }],
    idempotencyKey: 'IDEMP-373-WHT-REM-1',
  });
  assert.equal(remitWht.result.success, true, remitWht.result.messageAr);
  state = remitWht.committedState;
  assert.equal(
    state.cashMovements.find((m) => m.id === remitWht.result.data!.cashMovementId)!.movementType,
    'WITHHOLDING_TAX_REMITTANCE_OUT'
  );
  assert.equal(state.withholdingTaxRecords!.find((w) => w.id === whtRec.id)!.status, 'SETTLED');

  // Cannot reverse WHT while SETTLED; must reverse remittance first -> then reverse WHT cleanly
  const revWhtBlocked = reverseWithholdingTaxTransactional({
    state,
    withholdingId: whtRec.id,
    reason: 'محاولة عكس قبل عكس التوريد',
    idempotencyKey: 'IDEMP-373-WHT-REV-BLK',
  });
  assert.equal(revWhtBlocked.result.success, false);

  const revRem = reverseTaxRemittanceTransactional({
    state,
    remittanceId: remitWht.result.data!.id,
    reason: 'عكس توريد استقطاع المنبع لتعديله',
    reversalDate: '2026-08-20',
    idempotencyKey: 'IDEMP-373-WHT-REM-REV',
  });
  assert.equal(revRem.result.success, true);
  state = revRem.committedState;
  assert.equal(state.withholdingTaxRecords!.find((w) => w.id === whtRec.id)!.status, 'RECORDED');

  const revWht = reverseWithholdingTaxTransactional({
    state,
    withholdingId: whtRec.id,
    reason: 'إلغاء الاستقطاع بعد تصحيح مستند المورد',
    reversalDate: '2026-08-20',
    idempotencyKey: 'IDEMP-373-WHT-REV-OK',
  });
  assert.equal(revWht.result.success, true, revWht.result.messageAr);
  state = revWht.committedState;
  assert.equal(revWht.result.data!.status, 'REVERSED');
  assert.equal(state.taxLiabilityEntries!.find((e) => e.id === whtLiab.id)!.status, 'REVERSED');
});

// ============================================================================
// Group 6 (P0-14): Tax Period Locks, Overlap Rejection, Currency Scope, & Full Gate Enforcement + Override + Reopen
// ============================================================================
test('C37.3-P0-14: Tax Period Lock prevents retroactive mutation across existing & new financial paths, enforces SAR/MAD scopes, allows authorized override, & reopens with audit', async () => {
  const setup = setupSarTaxInvoices(createInitialSeedSnapshot());
  let state = setup.state;

  // Overlap validation pure check
  assert.equal(doTaxPeriodCurrencyScopesOverlap('SAR', 'MAD'), false);
  assert.equal(doTaxPeriodCurrencyScopesOverlap('BOTH', 'SAR'), true);

  // Create SAR Q3 tax period (2026-08-01 .. 2026-08-31)
  const createPeriodTx = createTaxPeriodTransactional({
    state,
    periodCode: 'TXP-2026-08-SAR',
    labelAr: 'فترة أغسطس 2026 — ريال سعودي',
    startDate: '2026-08-01',
    endDate: '2026-08-31',
    currencyScope: 'SAR',
    idempotencyKey: 'IDEMP-373-TXP-1',
  });
  assert.equal(createPeriodTx.result.success, true, createPeriodTx.result.messageAr);
  state = createPeriodTx.committedState;
  const periodSar = createPeriodTx.result.data!;

  // Overlapping SAR period rejected, non-overlapping MAD period allowed
  const overlapSarAttempt = createTaxPeriodTransactional({
    state,
    periodCode: 'TXP-2026-08-SAR-DUP',
    labelAr: 'فترة متداخلة',
    startDate: '2026-08-15',
    endDate: '2026-09-15',
    currencyScope: 'BOTH',
    idempotencyKey: 'IDEMP-373-TXP-OVL',
  });
  assert.equal(overlapSarAttempt.result.success, false);

  const madPeriodTx = createTaxPeriodTransactional({
    state,
    periodCode: 'TXP-2026-08-MAD',
    labelAr: 'فترة أغسطس 2026 — درهم مغربي',
    startDate: '2026-08-01',
    endDate: '2026-08-31',
    currencyScope: 'MAD',
    idempotencyKey: 'IDEMP-373-TXP-MAD',
  });
  assert.equal(madPeriodTx.result.success, true, madPeriodTx.result.messageAr);
  state = madPeriodTx.committedState;

  // Record supplier invoice tax liabilities BEFORE locking so frozenSummary verifies recognized ledger entries,
  // while keeping customer invoice liabilities unposted to test post-lock rejection + override path.
  const preLockSupLiab = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'SUPPLIER_INVOICE',
    sourceId: setup.supplierInvoice.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-03',
    idempotencyKey: 'IDEMP-373-TXP-PRELOCK-SLIAB',
  });
  assert.equal(preLockSupLiab.result.success, true);
  state = preLockSupLiab.committedState;

  // Lock SAR August period
  const lockSarTx = lockTaxPeriodTransactional({
    state,
    periodId: periodSar.id,
    reason: 'اعتماد وإقفال إقرار أغسطس 2026',
    expectedVersion: periodSar.version,
    idempotencyKey: 'IDEMP-373-TXP-LOCK',
  });
  assert.equal(lockSarTx.result.success, true, lockSarTx.result.messageAr);
  state = lockSarTx.committedState;
  assert.equal(lockSarTx.result.data!.period.status, 'LOCKED');
  assert.equal(lockSarTx.result.data!.frozenSummary.byCurrency.SAR.customerInvoicesCount, 1);
  assert.equal(lockSarTx.result.data!.frozenSummary.byCurrency.SAR.recoverableInputTaxRecognized, 90);

  // Pure lock check: SAR on 2026-08-15 blocked; MAD on 2026-08-15 allowed (MAD period is still OPEN)
  const sarBlockedPure = assertDateNotInLockedTaxPeriodPure({
    taxPeriods: state.taxPeriods!,
    effectiveDateIso: '2026-08-15',
    currency: 'SAR',
    operationLabelAr: 'اختبار ترحيل مقفل',
  });
  assert.equal(sarBlockedPure.allowed, false);
  const madAllowedPure = assertDateNotInLockedTaxPeriodPure({
    taxPeriods: state.taxPeriods!,
    effectiveDateIso: '2026-08-15',
    currency: 'MAD',
    operationLabelAr: 'اختبار درهم مفتوح',
  });
  assert.equal(madAllowedPure.allowed, true);

  // Existing financial paths MUST respect LOCKED period without override:
  // (a) issuing customer invoice in 2026-08 SAR blocked
  const blockedCustInv = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    issueDate: '2026-08-20',
    paymentTermCode: 'NET_30',
    customDueDate: '2026-08-30',
    currency: 'SAR',
    lineItems: [{ description: 'بند فترة مقفلة', quantity: 1, unitPrice: 200, taxAmount: 30, outputTaxAmount: 30 }],
    issueImmediately: true,
    idempotencyKey: 'IDEMP-373-LOCK-CI-BLK',
  });
  assert.equal(blockedCustInv.result.success, false);
  assert.match(blockedCustInv.result.messageAr, /مقفلة/);

  // (b) credit note on issued invoice in 2026-08 SAR blocked
  const blockedCreditNote = applyInvoiceCreditNoteOrAdjustmentTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: setup.customerInvoice.id,
    noteKind: 'CREDIT_NOTE',
    amount: 50,
    referenceDateIso: '2026-08-20',
    reason: 'إشعار دائن داخل فترة مقفلة',
    idempotencyKey: 'IDEMP-373-LOCK-CN-BLK',
  });
  assert.equal(blockedCreditNote.result.success, false);

  // (c) recording payment + allocation in 2026-08 SAR blocked
  const sarAccount = state.financialAccounts.find((a) => a.currency === 'SAR' && a.isActive)!;
  const blockedPay = recordPaymentAndAllocateToInvoicesTransactional({
    state,
    partyType: 'CUSTOMER',
    partyId: 'CUST-AG-01',
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    paymentAmount: 100,
    currency: 'SAR',
    referenceDateIso: '2026-08-20',
    allocations: [{ invoiceId: setup.customerInvoice.id, allocatedAmount: 100 }],
    idempotencyKey: 'IDEMP-373-LOCK-PAY-BLK',
  });
  assert.equal(blockedPay.result.success, false);

  // (d) recording tax liability in 2026-08 SAR blocked WITHOUT override permission
  const blockedLiabNoPerm = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: setup.customerInvoice.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-20',
    hasPeriodOverridePermission: false,
    periodOverrideReason: 'سبب لن يقبل بدون صلاحية',
    idempotencyKey: 'IDEMP-373-LOCK-LIAB-NOPERM',
  });
  assert.equal(blockedLiabNoPerm.result.success, false);
  assert.match(blockedLiabNoPerm.result.messageAr, /صلاحية|مقفلة/);

  // Repository RBAC check on override & reopen: USR-03 (Accountant) lacks TAX_PERIOD_OVERRIDE_POST & TAX_PERIOD_REOPEN
  const repo = new IrmRepository(state);
  await repo.switchActiveUser('USR-03', '1234');
  const accOverrideBlocked = await repo.recordTaxLiabilityEntriesFromSource({
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: setup.customerInvoice.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-20',
    periodOverrideReason: 'محاولة تجاوز بدون صلاحية',
    idempotencyKey: 'IDEMP-373-REPO-OVR-BLK',
  });
  assert.equal(accOverrideBlocked.success, false);

  const accReopenBlocked = await repo.reopenTaxPeriod({
    periodId: periodSar.id,
    reason: 'محاولة فتح فترة بدون صلاحية',
    idempotencyKey: 'IDEMP-373-REPO-REOPEN-BLK',
  });
  assert.equal(accReopenBlocked.success, false);

  // Switch to USR-01 (Admin -> has TAX_PERIOD_OVERRIDE_POST + TAX_PERIOD_REOPEN)
  await repo.switchActiveUser('USR-01', '1234');
  const adminOverrideOk = await repo.recordTaxLiabilityEntriesFromSource({
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: setup.customerInvoice.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-20',
    periodOverrideReason: 'تسوية إقرار معتمد بمذكرة المدير العام رقم 44',
    idempotencyKey: 'IDEMP-373-REPO-OVR-OK',
  });
  assert.equal(adminOverrideOk.success, true, adminOverrideOk.messageAr);
  assert.equal(
    adminOverrideOk.data![0].periodOverrideReason,
    'تسوية إقرار معتمد بمذكرة المدير العام رقم 44'
  );

  // Reopen locked SAR period cleanly with audit reason and verify historical invoice records remain unchanged
  const reopenOk = await repo.reopenTaxPeriod({
    periodId: periodSar.id,
    reason: 'إعادة فتح لمطابقة إشعار دائن متأخر من المورد',
    idempotencyKey: 'IDEMP-373-REPO-REOPEN-OK',
  });
  assert.equal(reopenOk.success, true, reopenOk.messageAr);
  assert.equal(reopenOk.data!.status, 'REOPENED');
  assert.equal(reopenOk.data!.lockHistory.length, 3);
  assert.equal(
    repo.getSnapshot().customerInvoices!.find((i) => i.id === setup.customerInvoice.id)!.totalAmount,
    setup.customerInvoice.totalAmount
  );
});

// ============================================================================
// Group 7: Backup (.irmbak V2) & Restore Roundtrip + Financial Reconciliation Integration
// ============================================================================
test('C37.3-BACKUP-RESTORE: .irmbak V2 export + restore preserves all 8 tax governance collections, reconciles balances, & detects tampering', async () => {
  const setup = setupSarTaxInvoices(createInitialSeedSnapshot());
  let state = setup.state;

  // Populate: Liabilities + Remittance + Write-off + Offset + Withholding + TaxPeriod
  const liabTx = recordTaxLiabilityEntriesFromSourceTransactional({
    state,
    sourceType: 'CUSTOMER_INVOICE',
    sourceId: setup.customerInvoice.id,
    recognitionPolicy: 'ON_INVOICE_ISSUED',
    recognitionDate: '2026-08-02',
    idempotencyKey: 'IDEMP-373-BKP-LIAB',
  });
  assert.equal(liabTx.result.success, true);
  state = liabTx.committedState;

  const outputEntry = state.taxLiabilityEntries!.find((e) => e.category === 'OUTPUT_TAX')!;
  const sarAccount = state.financialAccounts.find((a) => a.currency === 'SAR' && a.isActive)!;
  const remTx = recordTaxRemittanceTransactional({
    state,
    currency: 'SAR',
    remittanceDate: '2026-08-05',
    totalAmount: 100,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    authorityOrRecipientName: 'هيئة الزكاة والضريبة',
    allocations: [{ liabilityId: outputEntry.id, amount: 100 }],
    idempotencyKey: 'IDEMP-373-BKP-REM',
  });
  assert.equal(remTx.result.success, true);
  state = remTx.committedState;

  const relTx = upsertPartyCommercialRelationshipTransactional({
    state,
    customerId: 'CUST-AG-01',
    supplierId: 'SUP-01',
    relationshipStatus: 'APPROVED',
    agreementReference: 'MUA-BKP-01',
    idempotencyKey: 'IDEMP-373-BKP-REL',
  });
  assert.equal(relTx.result.success, true);
  state = relTx.committedState;

  const offReq = requestClientSupplierOffsetTransactional({
    state,
    customerId: 'CUST-AG-01',
    supplierId: 'SUP-01',
    currency: 'SAR',
    offsetDate: '2026-08-06',
    amount: 200,
    reason: 'مقاصة لاختبار النسخ الاحتياطي',
    customerInvoiceAllocations: [{ invoiceId: setup.customerInvoice.id, amount: 200 }],
    supplierInvoiceAllocations: [{ invoiceId: setup.supplierInvoice.id, amount: 200 }],
    performedByUserId: 'USR-03',
    performedBy: 'المحاسب المالي',
    idempotencyKey: 'IDEMP-373-BKP-OFF-REQ',
  });
  assert.equal(offReq.result.success, true);
  state = offReq.committedState;

  const offApp = approveOrRejectClientSupplierOffsetTransactional({
    state,
    offsetId: offReq.result.data!.id,
    decision: 'APPROVE',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    idempotencyKey: 'IDEMP-373-BKP-OFF-APP',
  });
  assert.equal(offApp.result.success, true);
  state = offApp.committedState;

  const whtCfg = upsertWithholdingTaxConfigTransactional({
    state,
    code: 'WHT-BKP-5',
    nameAr: 'استقطاع اختبار النسخ 5%',
    enabled: true,
    currency: 'SAR',
    calculationMode: 'PERCENTAGE',
    ratePercent: 5,
    fixedAmount: 0,
    calculationBase: 'NET_EXCLUDING_TAX',
    applicableSourceTypes: ['SUPPLIER_INVOICE'],
    bearerParty: 'SUPPLIER',
    authorityOrRecipientName: 'هيئة الاستقطاع',
    idempotencyKey: 'IDEMP-373-BKP-WHTC',
  });
  assert.equal(whtCfg.result.success, true);
  state = whtCfg.committedState;

  const whtRec = recordWithholdingTaxTransactional({
    state,
    configId: whtCfg.result.data!.id,
    sourceType: 'SUPPLIER_INVOICE',
    sourceId: setup.supplierInvoice.id,
    sourceReferenceNumber: setup.supplierInvoice.invoiceNumber,
    currency: 'SAR',
    effectiveDate: '2026-08-07',
    originalGrossAmount: setup.supplierInvoice.totalAmount,
    netExcludingTaxAmount: setup.supplierInvoice.netSupplyCostExcludingTax,
    beneficiaryName: 'مورد الاختبار',
    reason: 'تطبيق استقطاع لاختبار النسخ الاحتياطي',
    idempotencyKey: 'IDEMP-373-BKP-WHTR',
  });
  assert.equal(whtRec.result.success, true);
  state = whtRec.committedState;

  const periodTx = createTaxPeriodTransactional({
    state,
    periodCode: 'TXP-BKP-2026-08',
    labelAr: 'فترة أغسطس للنسخ الاحتياطي',
    startDate: '2026-08-01',
    endDate: '2026-08-31',
    currencyScope: 'SAR',
    idempotencyKey: 'IDEMP-373-BKP-TXP',
  });
  assert.equal(periodTx.result.success, true);
  state = periodTx.committedState;

  // Verify Reconciliation Summary includes taxGovernanceSummaryByCurrency & checks remain healthy
  const recon = buildFinancialReconciliationReportPure({ state });
  assert.equal(recon.checks.length, 8);
  assert.ok(recon.taxGovernanceSummaryByCurrency);
  assert.equal(recon.taxGovernanceSummaryByCurrency!.SAR.outputTaxLiabilityRecorded, 150);
  assert.equal(recon.taxGovernanceSummaryByCurrency!.SAR.outputTaxLiabilitySettled, 100);
  assert.equal(recon.taxGovernanceSummaryByCurrency!.SAR.outputTaxLiabilityOpen, 50);
  assert.equal(recon.taxGovernanceSummaryByCurrency!.SAR.withholdingTaxPayableRecorded, 50);
  assert.equal(recon.taxGovernanceSummaryByCurrency!.SAR.clientSupplierOffsetsPostedTotal, 200);

  // Export encrypted .irmbak archive & restore through RestoreService
  const exported = await BackupFormatEngine.createIrmbakArchive({
    snapshot: state,
    passphrase: 'StrongTestPassphrase!2026',
    platform: 'web',
  });
  assert.equal(exported.manifest.tablesCount, 39);

  let committedRestoredState: IrmDatabaseSnapshot | undefined;
  const restoreSvc = new RestoreService();
  const emptyActive = createInitialSeedSnapshot();
  const restoreOutcome = await restoreSvc.executeRestore({
    archiveBuffer: exported.binaryBuffer,
    passphrase: 'StrongTestPassphrase!2026',
    activeSnapshot: emptyActive,
    persistSafetySnapshotOverride: async () => {},
    commitStateCallback: async (nextState) => {
      committedRestoredState = nextState;
    },
  });
  assert.equal(restoreOutcome.success, true);
  const restored = committedRestoredState as IrmDatabaseSnapshot | undefined;
  assert.ok(restored);
  assert.equal(restored.taxLiabilityEntries!.length, state.taxLiabilityEntries!.length);
  assert.equal(restored.taxRemittances!.length, state.taxRemittances!.length);
  assert.equal(restored.partyCommercialRelationships!.length, 1);
  assert.equal(restored.clientSupplierOffsets!.length, 1);
  assert.equal(restored.withholdingTaxConfigs!.length, 1);
  assert.equal(restored.withholdingTaxRecords!.length, 1);
  assert.equal(restored.taxPeriods!.length, 1);
  assert.equal(
    restored.customerInvoices!.find((i) => i.id === setup.customerInvoice.id)!.nonCashSettledAmount,
    200
  );

  // Tampering test: corrupted TaxRemittance amount in snapshot MUST fail BackupFormatEngine.createIrmbakArchive
  const tampered = structuredClone(state);
  tampered.taxRemittances![0].totalAmount = 9999;
  await assert.rejects(
    async () => {
      await BackupFormatEngine.createIrmbakArchive({
        snapshot: tampered,
        platform: 'web',
      });
    },
    /خلل مطابقة الخزينة|خلل إجمالي التوريد الضريبي/
  );
});
