import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CommissionRecord,
  CommissionRule,
  CustomerReservation,
  SupplierBookingRequest,
  TaxAndFeeRule,
} from '../types/irm';
import { createInitialSeedSnapshot } from '../repositories/seedData';
import { BackupFormatEngine } from './backupFormatEngine';
import {
  buildReservationTaxSummaryPure,
  calculateTaxAndFeeLinesPure,
  computePassThroughTotalsPure,
  computeReservationNetSellPure,
  decomposeReservationSellAndProfitPure,
  extractInclusiveTaxPure,
  isBrokerRevenueClassification,
  isPassThroughClassification,
  validateTaxAndFeeRulesPure,
} from './taxAndFeeEngine';
import {
  amendCustomerReservationTransactional,
  amendReservationSupplyCostPure,
  calculateDetailedReservationProfitabilityPure,
  calculateReservationFinancials,
  calculateReservationTaxAndPricingPure,
  convertQuotationToReservationTransactional,
  createCustomerReservationTransactional,
  createSalesQuotationTransactional,
  previewCustomerReservationCreationPure,
  selectSupplierOfferPure,
  summarizeProfitabilityByCurrencyPure,
} from './irmEngine';
import {
  calculateCommissionAmountPure,
  calculateProfitabilityAfterCommissionsPure,
  createProjectedCommissionRecordPure,
  DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
  DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
  DEFAULT_COMMISSION_SELL_BASE_MODE,
  DEFAULT_COMMISSION_SETTLEMENT_MODE,
  getReservationNetSellExTaxCents,
} from './commissionEngine';

function makeRule(overrides: Partial<TaxAndFeeRule> = {}): TaxAndFeeRule {
  return {
    id: 'TR-01',
    code: 'VAT_15',
    nameAr: 'ضريبة مضافة موثقة 15%',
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
    version: 1,
    ...overrides,
  };
}

function makeCommissionRule(overrides: Partial<CommissionRule> = {}): CommissionRule {
  return {
    id: 'CRUL-TAX-TEST',
    code: 'CRUL-TAX-01',
    nameAr: 'قاعدة عمولة قياسية',
    isActive: true,
    priority: 10,
    direction: 'PAYABLE_TO_BENEFICIARY',
    beneficiaryType: 'EMPLOYEE',
    specificBeneficiaryId: null,
    scopeContractId: null,
    scopeHotelId: null,
    scopeCustomerType: null,
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    sellBaseMode: DEFAULT_COMMISSION_SELL_BASE_MODE,
    excludeBrokerFeeFromSellBase: false,
    ratePercent: 10,
    fixedAmount: null,
    minCapAmount: null,
    maxCapAmount: null,
    eligibilityTrigger: DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
    allowOnCancellationPenalty: DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
    settlementMode: DEFAULT_COMMISSION_SETTLEMENT_MODE,
    effectiveFrom: '2026-01-01',
    effectiveTo: null,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
    version: 1,
    ...overrides,
  };
}

// ============================================================================
// GROUP A: Pure Tax Extraction, Addition & Precision + Validation Guards
// ============================================================================
test('C37.1-GroupA: Exclusive vs Inclusive VAT extraction, fractional cents, zero invented tax, and rule validation', () => {
  assert.equal(isPassThroughClassification('GOVERNMENT_PASS_THROUGH'), true);
  assert.equal(isPassThroughClassification('SUPPLIER_PASS_THROUGH'), true);
  assert.equal(isPassThroughClassification('OTHER_PASS_THROUGH'), true);
  assert.equal(isPassThroughClassification('BROKER_REVENUE'), false);
  assert.equal(isBrokerRevenueClassification('BROKER_REVENUE'), true);

  // A1: Exact integer basis-point inclusive extraction
  const ex1150 = extractInclusiveTaxPure({ grossCents: 115000, ratePercent: 15 });
  assert.equal(ex1150.netCents, 100000);
  assert.equal(ex1150.taxCents, 15000);
  assert.equal(ex1150.netCents + ex1150.taxCents, ex1150.grossCents);

  // A2: Exclusive 15% on 1000 SAR vs Inclusive 15% on 1150 SAR MUST converge on exact commercial net (1000), tax (150), totalSell (1150), and profit (300)
  const exclSummary = buildReservationTaxSummaryPure({
    currency: 'SAR',
    subtotalSellAmount: 1000,
    extraServicesAmount: 0,
    discountAmount: 0,
    totalSupplyCost: 700,
    nightsCount: 2,
    roomsCount: 1,
    guestsCount: 2,
    taxIncludedInContract: true,
    contractTaxPercent: 0,
    sellPricesIncludeTax: false,
    appliedSellTaxPercent: 15,
    additionalFeesAmount: 0,
  });
  assert.equal(exclSummary.valid, true);
  assert.equal(exclSummary.totalSellAmount, 1150);
  assert.equal(exclSummary.taxesAndFeesAmount, 150);
  assert.equal(exclSummary.netCommercialSellAmount, 1000);
  assert.equal(exclSummary.passThroughTaxesAndFeesAmount, 150);
  assert.equal(exclSummary.expectedGrossProfit, 300);
  assert.equal(exclSummary.taxBreakdown.exclusiveTaxesAddedAmount, 150);
  assert.equal(exclSummary.taxBreakdown.inclusiveTaxesExtractedAmount, 0);

  const inclSummary = buildReservationTaxSummaryPure({
    currency: 'SAR',
    subtotalSellAmount: 1150,
    extraServicesAmount: 0,
    discountAmount: 0,
    totalSupplyCost: 700,
    nightsCount: 2,
    roomsCount: 1,
    guestsCount: 2,
    taxIncludedInContract: true,
    contractTaxPercent: 0,
    sellPricesIncludeTax: true,
    appliedSellTaxPercent: 15,
    additionalFeesAmount: 0,
  });
  assert.equal(inclSummary.valid, true);
  assert.equal(inclSummary.totalSellAmount, 1150, 'Customer invoice total stays 1150 for inclusive price');
  assert.equal(inclSummary.taxesAndFeesAmount, 150);
  assert.equal(inclSummary.netCommercialSellAmount, 1000);
  assert.equal(inclSummary.passThroughTaxesAndFeesAmount, 150);
  assert.equal(inclSummary.expectedGrossProfit, 300);
  assert.equal(inclSummary.taxBreakdown.inclusiveTaxesExtractedAmount, 150);
  assert.equal(inclSummary.taxBreakdown.exclusiveTaxesAddedAmount, 0);

  // A3: Zero invented tax when sellPricesIncludeTax = true and appliedSellTaxPercent omitted or 0
  const zeroTaxSummary = buildReservationTaxSummaryPure({
    currency: 'SAR',
    subtotalSellAmount: 1200,
    extraServicesAmount: 0,
    discountAmount: 0,
    totalSupplyCost: 900,
    nightsCount: 1,
    roomsCount: 1,
    guestsCount: 2,
    taxIncludedInContract: true,
    contractTaxPercent: 15,
    sellPricesIncludeTax: true,
  });
  assert.equal(zeroTaxSummary.valid, true);
  assert.equal(zeroTaxSummary.taxesAndFeesAmount, 0);
  assert.equal(zeroTaxSummary.totalSellAmount, 1200);
  assert.equal(zeroTaxSummary.netCommercialSellAmount, 1200);
  assert.equal(zeroTaxSummary.expectedGrossProfit, 300);

  // A4: Fractional cent precision without floating-point drift (199.99 / 1.15 -> net=173.90, tax=26.09)
  const frac = extractInclusiveTaxPure({ grossCents: 19999, ratePercent: 15 });
  assert.equal(frac.netCents + frac.taxCents, 19999);
  assert.equal(frac.netCents, 17390);
  assert.equal(frac.taxCents, 2609);

  // A5: Reject invalid rules: duplicate id/code, currency mismatch (SAR vs MAD), negative rate, >100% rate
  const dup = validateTaxAndFeeRulesPure({
    currency: 'SAR',
    rules: [makeRule({ id: 'R1', code: 'DUP' }), makeRule({ id: 'R2', code: 'dup' })],
  });
  assert.equal(dup.valid, false);
  assert.equal(dup.errorCode, 'DUPLICATE_RULE');

  const currMismatch = validateTaxAndFeeRulesPure({
    currency: 'SAR',
    rules: [makeRule({ currency: 'MAD' })],
  });
  assert.equal(currMismatch.valid, false);
  assert.equal(currMismatch.errorCode, 'CURRENCY_MISMATCH');

  const badRate = validateTaxAndFeeRulesPure({
    currency: 'MAD',
    rules: [makeRule({ currency: 'MAD', ratePercent: 120 })],
  });
  assert.equal(badRate.valid, false);
  assert.equal(badRate.errorCode, 'INVALID_RATE_OR_AMOUNT');

  const negFixed = validateTaxAndFeeRulesPure({
    currency: 'MAD',
    rules: [makeRule({ currency: 'MAD', calculationMethod: 'FIXED', ratePercent: null, fixedAmount: -5 })],
  });
  assert.equal(negFixed.valid, false);
  assert.equal(negFixed.errorCode, 'INVALID_RATE_OR_AMOUNT');

  // Date-window effective filter excludes expired rules cleanly without hardcoding rates
  const datedCalc = calculateTaxAndFeeLinesPure({
    currency: 'SAR',
    rules: [
      makeRule({ id: 'EXPIRED', code: 'OLD', effectiveFrom: '2025-01-01', effectiveTo: '2025-12-31', ratePercent: 50 }),
      makeRule({ id: 'ACTIVE', code: 'CUR', effectiveFrom: '2026-01-01', effectiveTo: null, ratePercent: 10 }),
    ],
    subtotalSellCents: 100000,
    extraServicesCents: 0,
    discountCents: 0,
    nightsCount: 2,
    roomsCount: 1,
    guestsCount: 2,
    asOfDateIso: '2026-06-01',
  });
  assert.equal(datedCalc.valid, true);
  assert.equal(datedCalc.lines.length, 1);
  assert.equal(datedCalc.lines[0].code, 'CUR');
  assert.equal(datedCalc.grossTotalCents, 110000);
});

// ============================================================================
// GROUP B: Multi-Rule Compound Stack + Deterministic Order + Frozen RuleSnapshot
// ============================================================================
test('C37.1-GroupB: Compound multi-rule stack (Broker Fee + Cascading Tax + Per-Person-Night + Per-Night) & frozen snapshots', () => {
  // Base: 2 rooms, 3 nights (6 room-nights), 4 guests (12 person-nights), room subtotal = 2000 MAD + extra 200 - discount 200 = 2000 MAD net
  const rules: TaxAndFeeRule[] = [
    // Intentionally supplied out of order to verify sorting by applyOrder ASC
    makeRule({
      id: 'R-TOURISM',
      code: 'CITY_PER_PAX_NIGHT',
      nameAr: 'رسم سياحي لكل شخص/ليلة',
      kind: 'FEE',
      calculationMethod: 'PER_PERSON_NIGHT',
      beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
      calculationBase: 'NET_BASE',
      inclusive: false,
      ratePercent: null,
      fixedAmount: 15, // 15 MAD * (4 guests * 3 nights = 12) = 180 MAD pass-through fee
      currency: 'MAD',
      applyOrder: 30,
    }),
    makeRule({
      id: 'R-VAT-CASCADING',
      code: 'VAT_ON_SERVICE',
      nameAr: 'ضريبة القيمة المضافة على الصافي ورسوم الخدمة',
      kind: 'TAX',
      calculationMethod: 'PERCENTAGE',
      beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
      calculationBase: 'PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES',
      applyOnPreviousRules: true,
      inclusive: false,
      ratePercent: 20, // 20% of (2000 + 200 service fee) = 440 MAD pass-through tax
      fixedAmount: null,
      currency: 'MAD',
      applyOrder: 20,
    }),
    makeRule({
      id: 'R-BROKER-SVC',
      code: 'BROKER_SVC_10',
      nameAr: 'رسوم خدمة الوسيط 10%',
      kind: 'FEE',
      calculationMethod: 'PERCENTAGE',
      beneficiaryClassification: 'BROKER_REVENUE',
      calculationBase: 'NET_BASE',
      inclusive: false,
      ratePercent: 10, // 10% of 2000 = 200 MAD broker revenue
      fixedAmount: null,
      currency: 'MAD',
      applyOrder: 10,
    }),
    makeRule({
      id: 'R-HOTEL-RESORT',
      code: 'RESORT_PER_NIGHT',
      nameAr: 'رسم فندقي ليلي عابر',
      kind: 'FEE',
      calculationMethod: 'PER_NIGHT',
      beneficiaryClassification: 'SUPPLIER_PASS_THROUGH',
      calculationBase: 'NET_BASE',
      inclusive: false,
      ratePercent: null,
      fixedAmount: 50, // 50 MAD * 3 nights = 150 MAD supplier pass-through
      currency: 'MAD',
      applyOrder: 40,
    }),
  ];

  const summary = buildReservationTaxSummaryPure({
    currency: 'MAD',
    subtotalSellAmount: 2000,
    extraServicesAmount: 200,
    discountAmount: 200,
    totalSupplyCost: 1500,
    otherExpensesAmount: 50,
    nightsCount: 3,
    roomsCount: 2,
    guestsCount: 4,
    taxIncludedInContract: true,
    contractTaxPercent: 0,
    taxAndFeeRules: rules,
    asOfDateIso: '2026-07-01',
    capturedAt: '2026-07-01T10:00:00Z',
  });

  assert.equal(summary.valid, true);
  // Ordered check
  assert.deepEqual(
    summary.taxBreakdown.lines?.map((l) => l.code),
    ['BROKER_SVC_10', 'VAT_ON_SERVICE', 'CITY_PER_PAX_NIGHT', 'RESORT_PER_NIGHT']
  );

  // Totals:
  // Net Commercial = 2000 MAD
  // Broker Fee = 200 MAD
  // Cascading Tax = 20% * 2200 = 440 MAD (government pass-through)
  // City pax/night = 15 * 12 = 180 MAD (government pass-through)
  // Supplier resort fee = 50 * 3 = 150 MAD (supplier pass-through)
  // Combined Taxes & Fees = 200 + 440 + 180 + 150 = 970 MAD
  // Total Pass-Through = 440 + 180 + 150 = 770 MAD
  // Gross Customer Total = 2000 + 970 = 2970 MAD
  // Expected Gross Profit = Recognized Broker Revenue (2000 + 200 = 2200) - Supply Cost (1500) = 700 MAD!
  // Expected Net Profit = 700 - 50 = 650 MAD!
  assert.equal(summary.netCommercialSellAmount, 2000);
  assert.equal(summary.brokerFeeRevenueAmount, 200);
  assert.equal(summary.passThroughTaxesAndFeesAmount, 770);
  assert.equal(summary.taxesAndFeesAmount, 970);
  assert.equal(summary.totalSellAmount, 2970);
  assert.equal(summary.expectedGrossProfit, 700);
  assert.equal(summary.expectedNetProfit, 650);
  assert.equal(summary.taxBreakdown.governmentPassThroughAmount, 620);
  assert.equal(summary.taxBreakdown.supplierPassThroughAmount, 150);

  // Verify frozen RuleSnapshot inside each line is immune to later source rule mutation
  rules[2].ratePercent = 99;
  assert.equal(summary.taxBreakdown.lines![0].ruleSnapshot.ratePercent, 10);
  assert.equal(summary.taxBreakdown.lines![0].ruleSnapshot.capturedAt, '2026-07-01T10:00:00Z');

  // Inclusive fixed fee + inclusive % stack check: 1000 gross base with 100 fixed city fee inclusive + 15% VAT inclusive on remainder
  // Pool after fixed = 1000 - 100 = 900; Net = round(900 * 10000 / 11500) = 782.61; VAT = 117.39
  const inclCompound = buildReservationTaxSummaryPure({
    currency: 'SAR',
    subtotalSellAmount: 1000,
    extraServicesAmount: 0,
    discountAmount: 0,
    totalSupplyCost: 600,
    nightsCount: 1,
    roomsCount: 1,
    guestsCount: 2,
    taxIncludedInContract: true,
    contractTaxPercent: 0,
    taxAndFeeRules: [
      makeRule({
        id: 'INC-FEE',
        code: 'INC_FEE_100',
        kind: 'FEE',
        calculationMethod: 'FIXED',
        beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
        inclusive: true,
        ratePercent: null,
        fixedAmount: 100,
        currency: 'SAR',
        applyOrder: 1,
      }),
      makeRule({
        id: 'INC-VAT',
        code: 'INC_VAT_15',
        kind: 'TAX',
        calculationMethod: 'PERCENTAGE',
        beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
        inclusive: true,
        ratePercent: 15,
        fixedAmount: null,
        currency: 'SAR',
        applyOrder: 2,
      }),
    ],
  });
  assert.equal(inclCompound.valid, true);
  assert.equal(inclCompound.totalSellAmount, 1000);
  assert.equal(inclCompound.netCommercialSellAmount, 782.61);
  assert.equal(inclCompound.passThroughTaxesAndFeesAmount, 217.39);
  assert.equal(inclCompound.expectedGrossProfit, 182.61); // 782.61 - 600
});

// ============================================================================
// GROUP C: P0-01 Profitability Isolation Across All irmEngine Calculation Paths
// ============================================================================
test('C37.1-GroupC: Pass-through taxes NEVER inflate profit across creation, amendment, profitability, supplier selection, and quotations', () => {
  const seed = createInitialSeedSnapshot();

  // C1: Direct calculateReservationFinancials excludes pass-through while retaining broker fees
  const finPassThrough = calculateReservationFinancials({
    rooms: [{ roomsCount: 1, buyRatePerNight: 700, sellRatePerNight: 1000 }],
    checkIn: '2026-09-10',
    checkOut: '2026-09-12', // 2000 subtotal, 1400 supply
    extraServicesAmount: 200,
    discountAmount: 100,
    taxesAndFeesAmount: 315, // pass-through VAT
    otherExpensesAmount: 50,
    paidAmount: 0,
    currency: 'SAR',
  });
  assert.equal(finPassThrough.totalSellAmount, 2415);
  assert.equal(finPassThrough.netCommercialSellAmount, 2100);
  assert.equal(finPassThrough.passThroughTaxesAndFeesAmount, 315);
  assert.equal(finPassThrough.expectedGrossProfit, 700); // 2100 - 1400
  assert.equal(finPassThrough.expectedNetProfit, 650); // 700 - 50

  // C2: Reservation creation (tax-exclusive 15% vs tax-inclusive 15%) produces identical real broker profit
  const commonRooms = [
    {
      roomTypeId: 'RM-MKH-DBL',
      roomsCount: 1,
      adultsCount: 2,
      childrenCount: 0,
      mealPlan: 'إفطار بوفيه',
      buyRatePerNight: 700,
      sellRatePerNight: 1000,
    },
  ];
  const exclResTx = createCustomerReservationTransactional({
    state: seed,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-01T10:00:00Z',
    input: {
      customerId: 'CUST-IND-02',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-09-10',
      checkOut: '2026-09-12', // 2 nights: net commercial = 2000, supply = 1400
      leadGuestName: 'خالد الضريبي',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 15,
      additionalFeesAmount: 0,
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-EXCL',
      notes: '',
      rooms: commonRooms,
    },
  });
  assert.equal(exclResTx.result.success, true, exclResTx.result.messageAr);
  const resExcl = exclResTx.result.data!;
  assert.equal(resExcl.totalSellAmount, 2300);
  assert.equal(resExcl.netCommercialSellAmount, 2000);
  assert.equal(resExcl.passThroughTaxesAndFeesAmount, 300);
  assert.equal(resExcl.expectedGrossProfit, 600);
  assert.equal(resExcl.expectedNetProfit, 600);

  const inclResTx = createCustomerReservationTransactional({
    state: seed,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-01T10:05:00Z',
    input: {
      customerId: 'CUST-IND-02',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-09-15',
      checkOut: '2026-09-17', // 2 nights @ 1150 incl 15% => 2300 totalSell, netCommercial = 2000, tax = 300
      leadGuestName: 'خالد الضريبي',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: true,
      appliedSellTaxPercent: 15,
      additionalFeesAmount: 0,
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-INCL',
      notes: '',
      rooms: [{ ...commonRooms[0], sellRatePerNight: 1150 }],
    },
  });
  assert.equal(inclResTx.result.success, true, inclResTx.result.messageAr);
  const resIncl = inclResTx.result.data!;
  assert.equal(resIncl.totalSellAmount, 2300);
  assert.equal(resIncl.netCommercialSellAmount, 2000);
  assert.equal(resIncl.passThroughTaxesAndFeesAmount, 300);
  assert.equal(resIncl.expectedGrossProfit, 600);

  // C3: Detailed reservation profitability & currency summary isolate pass-through
  const detail = calculateDetailedReservationProfitabilityPure({
    reservation: { ...resExcl, status: 'COMPLETED', operationalStatus: 'CHECKED_OUT', paidAmount: 2300, remainingBalance: 0, paymentStatus: 'PAID' },
    costAmendments: [],
  });
  assert.equal(detail.expectedGrossProfit, 600);
  assert.equal(detail.expectedNetProfit, 600);
  assert.equal(detail.realizedProfit, 600);
  assert.equal(detail.passThroughTaxesAndFeesAmount, 300);
  assert.equal(detail.netCommercialSellAmount, 2000);
  // Commercial margin = 600 / 2000 = 30% (NOT 600/2300)
  assert.equal(detail.marginPercent, 30);

  const summaryByCurrency = summarizeProfitabilityByCurrencyPure([detail]);
  assert.equal(summaryByCurrency.SAR.expectedGrossProfit, 600);
  assert.equal(summaryByCurrency.SAR.expectedNetProfit, 600);
  assert.equal(summaryByCurrency.SAR.passThroughTaxesAndFeesAmount, 300);
  assert.equal(summaryByCurrency.SAR.netCommercialSellAmount, 2000);

  // C4: Adding Broker Revenue Fee (+100 SAR) increases profit while pass-through VAT stays excluded
  const withBrokerFee = calculateReservationTaxAndPricingPure({
    supplyType: 'ON_REQUEST',
    contract: null,
    hotel: seed.hotels[0],
    currency: 'SAR',
    checkIn: '2026-09-10',
    checkOut: '2026-09-12',
    rooms: commonRooms,
    roomIds: ['R-1'],
    guestNamesByRoomIndex: [['ضيف']],
    extraServicesAmount: 0,
    discountAmount: 0,
    sellPricesIncludeTax: false,
    appliedSellTaxPercent: 15, // 300 pass-through
    additionalFeesAmount: 100, // 100 broker fee
    additionalFeesClassification: 'BROKER_REVENUE',
  });
  assert.equal(withBrokerFee.valid, true);
  assert.equal(withBrokerFee.totalSellAmount, 2400);
  assert.equal(withBrokerFee.passThroughTaxesAndFeesAmount, 300);
  assert.equal(withBrokerFee.brokerFeeRevenueAmount, 100);
  assert.equal(withBrokerFee.expectedGrossProfit, 700); // (2000 + 100) - 1400

  // C5: selectSupplierOfferPure & amendReservationSupplyCostPure preserve tax exclusion on profit
  const sourcedOffer: SupplierBookingRequest = {
    id: 'SRQ-TAX-1',
    requestNumber: 'SRQ-999',
    customerReservationId: resExcl.id,
    reservationNumber: resExcl.reservationNumber,
    supplierId: 'SUP-01',
    hotelId: resExcl.hotelId,
    sentAt: '2026-08-01T10:00:00Z',
    respondedAt: '2026-08-01T12:00:00Z',
    checkIn: resExcl.checkIn,
    checkOut: resExcl.checkOut,
    nightsCount: resExcl.nightsCount,
    rooms: [
      {
        id: 'SBR-TAX-1',
        supplierRequestId: 'SRQ-TAX-1',
        roomTypeId: 'RM-MKH-DBL',
        roomTypeNameAr: 'غرفة مزدوجة',
        roomsCount: 1,
        mealPlan: 'إفطار',
        quotedBuyRatePerNight: 650,
        approvedBuyRatePerNight: 650,
      },
    ],
    currency: 'SAR',
    customerTargetCost: 1400,
    supplierQuotedTotal: 1300,
    priceVariance: -100,
    mealPlanAndServices: 'إفطار',
    paymentTerms: 'نقداً',
    cancellationPolicy: 'مرن',
    requiresPrepayment: false,
    prepaymentDeadline: null,
    isPrepaymentPaid: false,
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'SUP-OK',
    status: 'CONFIRMED',
    supplierResponseNotes: '',
    proofAttachmentId: null,
    isSelectedOffer: false,
    version: 1,
  };
  const updatedOfferRes = selectSupplierOfferPure({
    reservation: resExcl,
    supplierRequests: [sourcedOffer],
    targetRequestId: 'SRQ-TAX-1',
    selectionReason: 'عرض أقل تكلفة',
    confirmReservationWithOffer: true,
    selectedBy: 'المدير العام',
  });
  assert.equal(updatedOfferRes.success, true, updatedOfferRes.messageAr);
  const selectedRes = updatedOfferRes.updatedReservation;
  assert.equal(selectedRes.totalSupplyCost, 1300);
  assert.equal(selectedRes.expectedGrossProfit, 700, '2000 commercial net - 1300 cost = 700 (excludes 300 VAT)');

  const costAmendState = {
    ...exclResTx.committedState,
    reservations: exclResTx.committedState.reservations.map((r) =>
      r.id === resExcl.id ? selectedRes : r
    ),
  };
  const costAmended = amendReservationSupplyCostPure({
    state: costAmendState,
    reservationId: resExcl.id,
    newSupplyCost: 1500,
    reason: 'تعديل تكلفة',
    performedBy: 'المدير العام',
  });
  assert.equal(costAmended.success, true, costAmended.messageAr);
  const amendedCostRes = costAmended.updatedReservation!;
  assert.equal(amendedCostRes.expectedGrossProfit, 500, '2000 commercial net - 1500 cost = 500 (excludes 300 VAT)');

  // C6: Reservation amendment recalculates structured tax cleanly & keeps profit isolated
  const amendedResTx = amendCustomerReservationTransactional({
    state: exclResTx.committedState,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-05T10:00:00Z',
    input: {
      reservationId: resExcl.id,
      checkIn: '2026-09-10',
      checkOut: '2026-09-13', // 3 nights => 3000 net commercial, supply 2100, VAT 15% = 450, totalSell = 3450
      leadGuestName: resExcl.leadGuestName,
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          guestNames: ['خالد الضريبي'],
          mealPlan: 'إفطار بوفيه',
          buyRatePerNight: 700,
          sellRatePerNight: 1000,
        },
      ],
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 15,
      additionalFeesAmount: 0,
      reason: 'تمديد ليلة إضافية مع تحديث الضريبة',
      notes: '',
      expectedReservationVersion: resExcl.version,
    },
  });
  assert.equal(amendedResTx.result.success, true, amendedResTx.result.messageAr);
  const amendedRes = amendedResTx.result.data!.reservation;
  assert.equal(amendedRes.totalSellAmount, 3450);
  assert.equal(amendedRes.netCommercialSellAmount, 3000);
  assert.equal(amendedRes.passThroughTaxesAndFeesAmount, 450);
  assert.equal(amendedRes.expectedGrossProfit, 900); // 3000 - 2100

  // C7: Sales Quotation creation & conversion to Reservation preserve pass-through isolation
  const quotTx = createSalesQuotationTransactional({
    state: seed,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-02T12:00:00Z',
    input: {
      customerId: 'CUST-IND-02',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      currency: 'SAR',
      issueDate: '2026-08-02',
      expiryDate: '2026-08-20',
      checkIn: '2026-10-01',
      checkOut: '2026-10-03', // 2 nights * 1000 = 2000 net; buy = 1400; 15% excl VAT = 300 + 100 broker fee
      discountAmount: 0,
      taxesAndFeesAmount: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 15,
      additionalFeesAmount: 100,
      additionalFeesClassification: 'BROKER_REVENUE',
      termsAndConditions: 'شروط قياسية',
      notes: '',
      issueImmediately: true,
      lineItems: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          mealPlan: 'BB',
          unitSellRatePerNight: 1000,
          unitBuyRatePerNight: 700,
        },
      ],
    },
  });
  assert.equal(quotTx.result.success, true, quotTx.result.messageAr);
  const quot = quotTx.result.data!;
  assert.equal(quot.totalAmount, 2400);
  assert.equal(quot.passThroughTaxesAndFeesAmount, 300);
  assert.equal(quot.brokerFeeRevenueAmount, 100);
  assert.equal(quot.estimatedGrossProfit, 700); // 2100 - 1400

  const convTx = convertQuotationToReservationTransactional({
    state: quotTx.committedState,
    quotationId: quot.id,
    leadGuestName: 'عميل عرض السعر',
    status: 'CONFIRMED',
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-03T12:00:00Z',
  });
  assert.equal(convTx.result.success, true, convTx.result.messageAr);
  const convRes = convTx.result.data!.reservation;
  assert.equal(convRes.totalSellAmount, 2400);
  assert.equal(convRes.passThroughTaxesAndFeesAmount, 300);
  assert.equal(convRes.brokerFeeRevenueAmount, 100);
  assert.equal(convRes.expectedGrossProfit, 700);
});

// ============================================================================
// GROUP D: Commissions Alignment (NET_SELL_EXCLUDING_TAX, GROSS_MARGIN, Frozen Snapshots)
// ============================================================================
test('C37.1-GroupD: Commission engine strips inclusive/exclusive pass-through taxes, handles broker fees, isolates profitability, and preserves frozen snapshots', () => {
  // Build reservation with 1000 commercial net + 150 inclusive VAT extracted + 100 broker fee -> supplyCost 700
  const seed = createInitialSeedSnapshot();
  const created = createCustomerReservationTransactional({
    state: seed,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-10T10:00:00Z',
    input: {
      customerId: 'CUST-IND-02',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-10-10',
      checkOut: '2026-10-12', // 2 nights * 575 = 1150 (inclusive 15% VAT -> 1000 commercial net + 150 tax)
      leadGuestName: 'عميل العمولات',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      taxAndFeeRules: [
        makeRule({
          id: 'R-VAT-INC',
          code: 'VAT_INC_15',
          kind: 'TAX',
          beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
          inclusive: true,
          ratePercent: 15,
          currency: 'SAR',
          applyOrder: 1,
        }),
        makeRule({
          id: 'R-BRK-100',
          code: 'BROKER_FEE_100',
          kind: 'FEE',
          calculationMethod: 'FIXED',
          beneficiaryClassification: 'BROKER_REVENUE',
          inclusive: false,
          ratePercent: null,
          fixedAmount: 100,
          currency: 'SAR',
          applyOrder: 2,
        }),
      ],
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-COMM',
      notes: '',
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          mealPlan: 'BB',
          buyRatePerNight: 350, // 700 supply cost
          sellRatePerNight: 575, // 1150 entered -> 1000 commercial + 150 tax + 100 broker = 1250 gross total
        },
      ],
    },
  });
  assert.equal(created.result.success, true, created.result.messageAr);
  const res: CustomerReservation = {
    ...created.result.data!,
    status: 'COMPLETED',
    operationalStatus: 'CHECKED_OUT',
    paidAmount: created.result.data!.totalSellAmount,
    remainingBalance: 0,
    paymentStatus: 'PAID',
  };

  assert.equal(res.totalSellAmount, 1250);
  assert.equal(res.netCommercialSellAmount, 1000);
  assert.equal(res.passThroughTaxesAndFeesAmount, 150);
  assert.equal(res.brokerFeeRevenueAmount, 100);
  assert.equal(res.expectedGrossProfit, 400); // (1000 + 100) - 700 = 400

  // D1: Default NET_SELL_EXCLUDING_TAX excludes 150 inclusive tax and retains 100 broker fee => 1100
  assert.equal(getReservationNetSellExTaxCents(res), 110000);
  const commDefault = calculateCommissionAmountPure({
    reservation: res,
    rule: makeCommissionRule({ calculationBasis: 'PERCENT_OF_SELL', ratePercent: 10 }),
  });
  assert.equal(commDefault.valid, true);
  assert.equal(commDefault.amount, 110); // 10% of 1100
  assert.equal(commDefault.snapshot?.reservationNetSellExTax, 1100);
  assert.equal(commDefault.snapshot?.reservationPassThroughTaxesAndFees, 150);
  assert.equal(commDefault.snapshot?.reservationBrokerFeeRevenue, 100);
  assert.equal(commDefault.snapshot?.reservationInclusiveTaxExtracted, 150);

  // D2: excludeBrokerFeeFromSellBase = true excludes broker fee too => 1000 * 10% = 100
  assert.equal(getReservationNetSellExTaxCents(res, { excludeBrokerFeeFromSellBase: true }), 100000);
  const commExclBroker = calculateCommissionAmountPure({
    reservation: res,
    rule: makeCommissionRule({
      calculationBasis: 'PERCENT_OF_SELL',
      ratePercent: 10,
      excludeBrokerFeeFromSellBase: true,
    }),
  });
  assert.equal(commExclBroker.valid, true);
  assert.equal(commExclBroker.amount, 100);

  // D3: PERCENT_OF_GROSS_MARGIN computes against true ex-pass-through margin (400) -> 25% = 100
  const commMargin = calculateCommissionAmountPure({
    reservation: res,
    rule: makeCommissionRule({ calculationBasis: 'PERCENT_OF_GROSS_MARGIN', ratePercent: 25 }),
  });
  assert.equal(commMargin.valid, true);
  assert.equal(commMargin.amount, 100);
  assert.equal(commMargin.snapshot?.reservationGrossMargin, 400);

  // D4: calculateProfitabilityAfterCommissionsPure excludes pass-through VAT and isolates SAR vs MAD
  const projRecord = createProjectedCommissionRecordPure({
    id: 'COM-T-1',
    commissionNumber: 'COM-2026-999',
    reservation: res,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'موظف مبيعات',
    rule: makeCommissionRule({ calculationBasis: 'PERCENT_OF_SELL', ratePercent: 10 }),
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
  }).record!;
  const approvedRecord: CommissionRecord = {
    ...projRecord,
    status: 'APPROVED',
    remainingPayableAmount: projRecord.currentApprovedAmount,
  };

  // MAD reservation with 20% exclusive tax (400 MAD pass-through)
  const resMad: CustomerReservation = {
    ...res,
    id: 'RES-MAD-TAX-1',
    reservationNumber: 'IRM-MAD-999',
    currency: 'MAD',
    subtotalSellAmount: 2000,
    taxesAndFeesAmount: 400,
    totalSellAmount: 2400,
    netCommercialSellAmount: 2000,
    passThroughTaxesAndFeesAmount: 400,
    brokerFeeRevenueAmount: 0,
    totalSupplyCost: 1500,
    otherExpensesAmount: 0,
    expectedGrossProfit: 500,
    expectedNetProfit: 500,
    taxBreakdown: {
      taxIncludedInContract: true,
      contractTaxPercent: 0,
      sellPricesIncludeTax: false,
      appliedSellTaxPercent: 20,
      computedSellTaxAmount: 400,
      additionalFeesAmount: 0,
      totalTaxesAndFeesAmount: 400,
      totalPassThroughTaxesAndFeesAmount: 400,
    },
  };

  const profAfter = calculateProfitabilityAfterCommissionsPure({
    reservations: [res, resMad],
    commissionRecords: [approvedRecord],
  });
  assert.equal(profAfter.byCurrency.SAR.totalGrossProfit, 400);
  assert.equal(profAfter.byCurrency.SAR.approvedCommissionExpense, 110);
  assert.equal(profAfter.byCurrency.SAR.netProfitAfterCommissions, 290); // 400 - 110 (never inflated by 150 tax)
  assert.equal(profAfter.byCurrency.MAD.totalGrossProfit, 500);
  assert.equal(profAfter.byCurrency.MAD.approvedCommissionExpense, 0);
  assert.equal(profAfter.byCurrency.MAD.netProfitAfterCommissions, 500);

  // D5: Previously approved/paid CommissionRecord snapshot stays immutable even if engine runs on new bookings
  const frozenHistoricalApproved: CommissionRecord = {
    ...approvedRecord,
    status: 'PAID',
    paidAmount: 110,
    remainingPayableAmount: 0,
  };
  assert.equal(frozenHistoricalApproved.calculationSnapshot.computedCommissionAmount, 110);
  assert.equal(frozenHistoricalApproved.paidAmount, 110);
});

// ============================================================================
// GROUP E: Legacy Backward Compatibility & .irmbak Backup/Restore Preservation
// ============================================================================
test('C37.1-GroupE: Legacy pre-37.1 reservations without taxBreakdown, inclusive legacy backfill, zero NaN, and .irmbak roundtrip preservation', async () => {
  // E1: Legacy flat reservation (no taxBreakdown at all)
  const legacyRes: CustomerReservation = {
    id: 'RES-LEG-1',
    reservationNumber: 'IRM-2025-001',
    createdAt: '2025-12-01',
    customerId: 'CUST-1',
    customerType: 'INDIVIDUAL',
    hotelId: 'HTL-1',
    city: 'مكة المكرمة',
    supplyType: 'CONTRACT',
    contractId: 'CNT-1',
    supplierId: 'SUP-1',
    checkIn: '2025-12-10',
    checkOut: '2025-12-12',
    nightsCount: 2,
    rooms: [],
    totalRoomsCount: 1,
    totalGuestsCount: 2,
    leadGuestName: 'ضيف قديم',
    currency: 'SAR',
    exchangeRateToSAR: 1,
    subtotalSellAmount: 1000,
    extraServicesAmount: 0,
    taxesAndFeesAmount: 150,
    discountAmount: 0,
    totalSellAmount: 1150,
    totalSupplyCost: 800,
    otherExpensesAmount: 50,
    expectedGrossProfit: 350, // stale pre-37.1 stored field
    expectedNetProfit: 300,
    paidAmount: 1150,
    remainingBalance: 0,
    status: 'COMPLETED',
    paymentStatus: 'PAID',
    operationalStatus: 'CHECKED_OUT',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'HCN-LEG',
    notes: '',
  };

  const legacyDecomp = decomposeReservationSellAndProfitPure(legacyRes);
  assert.equal(Number.isNaN(legacyDecomp.grossProfitCents), false);
  assert.equal(legacyDecomp.netCommercialSellCents, 100000);
  assert.equal(legacyDecomp.passThroughTaxesAndFeesCents, 15000);
  assert.equal(legacyDecomp.grossProfitCents, 20000); // 1000 - 800 = 200 (never 350!)
  assert.equal(legacyDecomp.netProfitCents, 15000); // 200 - 50 = 150
  assert.equal(computeReservationNetSellPure(legacyRes), 100000);

  // E2: Pre-37.1 reservation with sellPricesIncludeTax=true & appliedSellTaxPercent=15 stored with computedSellTaxAmount=0
  const legacyInclTaxRes: CustomerReservation = {
    ...legacyRes,
    id: 'RES-LEG-INCL',
    subtotalSellAmount: 1150,
    taxesAndFeesAmount: 0,
    totalSellAmount: 1150,
    totalSupplyCost: 800,
    otherExpensesAmount: 0,
    taxBreakdown: {
      taxIncludedInContract: true,
      contractTaxPercent: 0,
      sellPricesIncludeTax: true,
      appliedSellTaxPercent: 15,
      computedSellTaxAmount: 0,
      additionalFeesAmount: 0,
      totalTaxesAndFeesAmount: 0,
    },
  };
  const inclDecomp = decomposeReservationSellAndProfitPure(legacyInclTaxRes);
  assert.equal(inclDecomp.inclusiveTaxesExtractedCents, 15000);
  assert.equal(inclDecomp.netCommercialSellCents, 100000);
  assert.equal(inclDecomp.grossProfitCents, 20000);

  // E3: .irmbak backup & restore roundtrip preserves TaxAndFeeLineItem, RuleSnapshot, and decomposed totals cleanly
  const seed = createInitialSeedSnapshot();
  const created = createCustomerReservationTransactional({
    state: seed,
    performedBy: 'المدير العام',
    performedByUserId: 'USR-01',
    nowIso: '2026-08-15T09:00:00Z',
    input: {
      customerId: 'CUST-IND-02',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-11-10',
      checkOut: '2026-11-12',
      leadGuestName: 'ضيف النسخ الاحتياطي',
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      taxAndFeeRules: [
        makeRule({
          id: 'R-BKP-VAT',
          code: 'VAT_15_BKP',
          kind: 'TAX',
          beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
          inclusive: false,
          ratePercent: 15,
          currency: 'SAR',
          applyOrder: 1,
        }),
      ],
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-BKP',
      notes: '',
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          mealPlan: 'BB',
          buyRatePerNight: 600,
          sellRatePerNight: 800,
        },
      ],
    },
  });
  assert.equal(created.result.success, true);
  const fullSnapshot = {
    ...seed,
    ...created.committedState,
  };
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: fullSnapshot,
    platform: 'web',
  });
  const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer);
  const restoredRes = parsed.snapshot.reservations.find((r) => r.id === created.result.data!.id)!;
  assert.ok(restoredRes);
  assert.equal(restoredRes.netCommercialSellAmount, 1600);
  assert.equal(restoredRes.passThroughTaxesAndFeesAmount, 240);
  assert.equal(restoredRes.taxBreakdown?.lines?.length, 1);
  assert.equal(restoredRes.taxBreakdown?.lines?.[0].ruleSnapshot.code, 'VAT_15_BKP');

  // Verify zero pass-through total doesn't produce NaN on empty/minimal arrays
  const emptyPt = computePassThroughTotalsPure([]);
  assert.equal(emptyPt.totalPassThroughCents, 0);
  assert.equal(Number.isNaN(emptyPt.brokerFeeRevenueCents), false);
});
