import test from 'node:test';
import assert from 'node:assert/strict';
import type {
  CommissionRecord,
  CommissionRule,
  CustomerInvoice,
  CustomerReservation,
  Role,
  User,
} from '../types/irm';
import {
  COMMISSION_CALCULATION_BASES,
  DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
  DEFAULT_COMMISSION_SELL_BASE_MODE,
  DEFAULT_COMMISSION_SETTLEMENT_MODE,
  calculateCommissionAmountPure,
  calculateCommissionClawbackOffsetPure,
  calculateProfitabilityAfterCommissionsPure,
  classifyCommissionFinancialFlowPure,
  createProjectedCommissionRecordPure,
  evaluateCommissionApprovalGovernancePure,
  evaluateCommissionEligibilityPure,
  fromCommissionCents,
  previewCommissionAmendmentRecalculationPure,
  previewCommissionCancellationOrNoShowImpactPure,
  roundPercentageOfCents,
  selectApplicableCommissionRulePure,
  toCommissionCents,
  validateCommissionBeneficiaryUniquenessPure,
  validateCommissionStatusTransitionPure,
} from './commissionEngine';

// ============================================================================
// PURE TEST FIXTURE BUILDERS (ZERO REPOSITORY OR LEDGER SIDE EFFECTS)
// ============================================================================

function makeReservation(overrides: Partial<CustomerReservation> = {}): CustomerReservation {
  return {
    id: 'RES-C36-01',
    reservationNumber: 'IRM-2026-3601',
    createdAt: '2026-11-10',
    customerId: 'CUST-01',
    customerType: 'TRAVEL_AGENCY',
    hotelId: 'HTL-01',
    city: 'مكة المكرمة',
    supplyType: 'CONTRACT',
    contractId: 'CNT-01',
    supplierId: 'SUP-01',
    checkIn: '2026-11-15',
    checkOut: '2026-11-19',
    nightsCount: 4,
    rooms: [
      {
        id: 'RL-1',
        reservationId: 'RES-C36-01',
        roomTypeId: 'RT-1',
        roomTypeNameAr: 'غرفة ثنائية ديلوكس',
        roomsCount: 2,
        adultsCount: 4,
        childrenCount: 0,
        guestNames: ['نزيل 1'],
        mealPlan: 'BB',
        buyRatePerNight: 1000,
        sellRatePerNight: 1300,
        nightsCount: 4,
        totalBuyCost: 8000,
        totalSellAmount: 10400,
      },
    ],
    totalRoomsCount: 2,
    totalGuestsCount: 4,
    leadGuestName: 'أحمد العتيبي',
    currency: 'SAR',
    exchangeRateToSAR: 1,
    subtotalSellAmount: 10400,
    extraServicesAmount: 600,
    taxesAndFeesAmount: 1500,
    discountAmount: 1000,
    // Total Sell = 10400 + 600 + 1500 - 1000 = 11500
    // Net Sell Ex Tax = 11500 - 1500 = 10000
    totalSellAmount: 11500,
    totalSupplyCost: 8000,
    // Gross Profit = 11500 - 8000 = 3500; Net Profit before commissions = 3500 - 500 = 3000
    otherExpensesAmount: 500,
    expectedGrossProfit: 3500,
    expectedNetProfit: 3000,
    paidAmount: 11500,
    remainingBalance: 0,
    status: 'COMPLETED',
    paymentStatus: 'PAID',
    operationalStatus: 'CHECKED_OUT',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'HCN-3601',
    notes: '',
    version: 1,
    ...overrides,
  };
}

function makeRule(overrides: Partial<CommissionRule> = {}): CommissionRule {
  return {
    id: 'RULE-01',
    code: 'CMR-2026-001',
    nameAr: 'قاعدة عمولة مبيعات قياسية',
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
    ratePercent: 5,
    fixedAmount: null,
    minCapAmount: null,
    maxCapAmount: null,
    eligibilityTrigger: DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
    allowOnCancellationPenalty: false,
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

const TEST_ROLES: Role[] = [
  {
    id: 'ROLE-ADMIN',
    nameAr: 'المدير العام',
    nameEn: 'Admin',
    permissions: ['ALL_MODULES', 'COMMISSION_APPROVE', 'COMMISSION_RULES_MANAGE'],
  },
  {
    id: 'ROLE-FINANCE-APPROVER',
    nameAr: 'مدير مالي معتمد',
    nameEn: 'Finance Approver',
    permissions: ['COMMISSION_VIEW', 'COMMISSION_APPROVE', 'COMMISSION_PAYOUT'],
  },
  {
    id: 'ROLE-BOOKING',
    nameAr: 'مسؤول حجوزات',
    nameEn: 'Booking Specialist',
    permissions: ['COMMISSION_VIEW', 'COMMISSION_RECORD_CREATE'],
  },
];

function makeUser(overrides: Partial<User>): User {
  return {
    id: 'USR-01',
    fullName: 'يوسف بن فرحات — المدير العام',
    username: 'admin',
    roleId: 'ROLE-ADMIN',
    pinHash: 'h',
    pinSalt: 's',
    isActive: true,
    failedAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: '2026-01-01T00:00:00Z',
    ...overrides,
  };
}

// ============================================================================
// TEST 1: All 7 Unified Calculation Models + Net vs Gross Sell + Cent Precision
// ============================================================================
test('C36.1-01: All 7 calculation models, Net vs Gross sell base, cent rounding precision & currency guard', () => {
  assert.equal(COMMISSION_CALCULATION_BASES.length, 7);
  const res = makeReservation(); // totalSell=11500, tax=1500 => netSellExTax=10000, cost=8000 => grossMargin=3500, rooms=2, nights=4, roomNights=8

  // 1a. PERCENT_OF_SELL (Default NET_SELL_EXCLUDING_TAX = 10000 * 5% = 500)
  const rSellNet = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({ calculationBasis: 'PERCENT_OF_SELL', ratePercent: 5 }),
  });
  assert.equal(rSellNet.valid, true);
  assert.equal(rSellNet.amount, 500);
  assert.equal(rSellNet.snapshot?.sellBaseMode, 'NET_SELL_EXCLUDING_TAX');
  assert.equal(rSellNet.snapshot?.computedBaseAmount, 10000);

  // 1b. PERCENT_OF_SELL (Explicit GROSS_TOTAL_SELL = 11500 * 5% = 575)
  const rSellGross = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({
      calculationBasis: 'PERCENT_OF_SELL',
      sellBaseMode: 'GROSS_TOTAL_SELL',
      ratePercent: 5,
    }),
  });
  assert.equal(rSellGross.valid, true);
  assert.equal(rSellGross.amount, 575);
  assert.equal(rSellGross.snapshot?.computedBaseAmount, 11500);

  // 2. FIXED_PER_BOOKING (350 SAR)
  const rFixedBooking = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({ calculationBasis: 'FIXED_PER_BOOKING', ratePercent: null, fixedAmount: 350 }),
  });
  assert.equal(rFixedBooking.valid, true);
  assert.equal(rFixedBooking.amount, 350);

  // 3. FIXED_PER_ROOM (120 SAR * 2 rooms = 240)
  const rFixedRoom = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({ calculationBasis: 'FIXED_PER_ROOM', ratePercent: null, fixedAmount: 120 }),
  });
  assert.equal(rFixedRoom.valid, true);
  assert.equal(rFixedRoom.amount, 240);

  // 4. FIXED_PER_ROOM_NIGHT (45 SAR * 8 room-nights = 360)
  const rFixedRoomNight = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({ calculationBasis: 'FIXED_PER_ROOM_NIGHT', ratePercent: null, fixedAmount: 45 }),
  });
  assert.equal(rFixedRoomNight.valid, true);
  assert.equal(rFixedRoomNight.amount, 360);

  // 5. PERCENT_OF_GROSS_MARGIN (COMMAND 37.1: gross margin ex pass-through tax = (11500 - 1500) - 8000 = 2000 => 2000 * 20% = 400)
  const rMargin = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({ calculationBasis: 'PERCENT_OF_GROSS_MARGIN', ratePercent: 20 }),
  });
  assert.equal(rMargin.valid, true);
  assert.equal(rMargin.amount, 400);
  assert.equal(rMargin.snapshot?.reservationGrossMargin, 2000);
  assert.equal(rMargin.snapshot?.reservationPassThroughTaxesAndFees, 1500);
  assert.equal(rMargin.deferredUntilSupplyCostFinalized, false);

  // 6. CONTRACT_AGREEMENT_RATE (contract CNT-01 matched, FIXED_PER_ROOM_NIGHT = 60 * 8 = 480)
  const rContract = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({
      calculationBasis: 'CONTRACT_AGREEMENT_RATE',
      scopeContractId: 'CNT-01',
      contractFormulaType: 'FIXED_PER_ROOM_NIGHT',
      fixedAmount: 60,
      ratePercent: null,
    }),
  });
  assert.equal(rContract.valid, true);
  assert.equal(rContract.amount, 480);

  // Contract mismatch must be rejected
  const rContractMismatch = calculateCommissionAmountPure({
    reservation: res,
    rule: makeRule({
      calculationBasis: 'CONTRACT_AGREEMENT_RATE',
      scopeContractId: 'CNT-OTHER',
      contractFormulaType: 'FIXED_PER_BOOKING',
      fixedAmount: 500,
    }),
  });
  assert.equal(rContractMismatch.valid, false);
  assert.equal(rContractMismatch.errorCode, 'CONTRACT_MISMATCH');

  // 7. CUSTOM_MANUAL (with mandatory justification reason)
  const rManualMissingReason = calculateCommissionAmountPure({
    reservation: res,
    manualOverride: { currency: 'SAR', manualAmount: 425.5, reason: '   ' },
  });
  assert.equal(rManualMissingReason.valid, false);
  assert.equal(rManualMissingReason.errorCode, 'MISSING_MANUAL_REASON');

  const rManualOk = calculateCommissionAmountPure({
    reservation: res,
    manualOverride: {
      currency: 'SAR',
      manualAmount: 425.5,
      reason: 'اتفاق خاص لوفد VIP بموسم الذروة',
    },
  });
  assert.equal(rManualOk.valid, true);
  assert.equal(rManualOk.amount, 425.5);

  // Cent rounding precision & zero floating-point drift
  assert.equal(fromCommissionCents(toCommissionCents(0.1) + toCommissionCents(0.2)), 0.3);
  assert.equal(fromCommissionCents(roundPercentageOfCents(toCommissionCents(333.33), 7.5)), 25);
  assert.equal(fromCommissionCents(roundPercentageOfCents(toCommissionCents(1000.01), 3.33)), 33.3);
  assert.equal(fromCommissionCents(roundPercentageOfCents(toCommissionCents(199.99), 12.5)), 25);

  // Strict SAR vs MAD currency guard (no implicit conversion)
  const rCurrencyMismatch = calculateCommissionAmountPure({
    reservation: res, // SAR
    rule: makeRule({ currency: 'MAD', ratePercent: 5 }),
  });
  assert.equal(rCurrencyMismatch.valid, false);
  assert.equal(rCurrencyMismatch.errorCode, 'CURRENCY_MISMATCH');
});

// ============================================================================
// TEST 2: Specificity Rule Selection, Anti-Stacking & Multi-Beneficiary Support
// ============================================================================
test('C36.1-02: Select most specific rule without stacking; prevent duplicate beneficiary; allow distinct beneficiaries', () => {
  const res = makeReservation();

  const generalRule = makeRule({
    id: 'R-GEN',
    code: 'CMR-GEN',
    priority: 100, // Even with higher priority, less specific than contract/beneficiary rules!
    ratePercent: 3,
  });
  const hotelRule = makeRule({
    id: 'R-HTL',
    code: 'CMR-HTL',
    scopeHotelId: 'HTL-01',
    priority: 50,
    ratePercent: 4,
  });
  const employeeSpecificRule = makeRule({
    id: 'R-EMP',
    code: 'CMR-EMP',
    specificBeneficiaryId: 'USR-02',
    priority: 20,
    ratePercent: 6,
  });
  const contractAgreementRule = makeRule({
    id: 'R-CNT',
    code: 'CMR-CNT',
    calculationBasis: 'CONTRACT_AGREEMENT_RATE',
    scopeContractId: 'CNT-01',
    contractFormulaType: 'PERCENT_OF_SELL',
    priority: 1,
    ratePercent: 7,
  });

  // All 4 match -> ONLY CONTRACT_AGREEMENT_RATE wins; the other 3 are suppressed (NEVER summed!)
  const pick = selectApplicableCommissionRulePure({
    rules: [generalRule, hotelRule, employeeSpecificRule, contractAgreementRule],
    reservation: res,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
  });
  assert.equal(pick.matched, true);
  assert.equal(pick.selectedRule?.id, 'R-CNT');
  assert.equal(pick.candidateRulesCount, 4);
  assert.equal(pick.suppressedConflictingRuleIds.length, 3);
  assert.ok(!pick.suppressedConflictingRuleIds.includes('R-CNT'));

  // Without contract rule -> specificBeneficiaryId beats hotel & general
  const pick2 = selectApplicableCommissionRulePure({
    rules: [generalRule, hotelRule, employeeSpecificRule],
    reservation: res,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
  });
  assert.equal(pick2.selectedRule?.id, 'R-EMP');
  assert.equal(pick2.suppressedConflictingRuleIds.length, 2);

  // Create commission for Employee USR-02
  const createdEmp = createProjectedCommissionRecordPure({
    id: 'COM-1',
    commissionNumber: 'COM-2026-0001',
    reservation: res,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة المنصوري',
    rule: pick.selectedRule!,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
    existingRecords: [],
  });
  assert.equal(createdEmp.success, true);
  assert.equal(createdEmp.record?.currentApprovedAmount, 700); // 7% of 10000 net sell

  // Attempting to add a SECOND rule/commission for SAME employee on SAME reservation MUST be rejected
  const dupAttempt = createProjectedCommissionRecordPure({
    id: 'COM-DUP',
    commissionNumber: 'COM-2026-0002',
    reservation: res,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة المنصوري',
    rule: generalRule,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
    existingRecords: [createdEmp.record!],
  });
  assert.equal(dupAttempt.success, false);
  assert.equal(dupAttempt.errorCode, 'DUPLICATE_BENEFICIARY_COMMISSION');

  const uniqCheck = validateCommissionBeneficiaryUniquenessPure({
    existingRecords: [createdEmp.record!],
    reservationId: res.id,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
  });
  assert.equal(uniqCheck.allowed, false);

  // Distinct beneficiary (EXTERNAL_PARTNER) on SAME reservation IS allowed
  const partnerRule = makeRule({
    id: 'R-PRT',
    code: 'CMR-PRT',
    beneficiaryType: 'EXTERNAL_PARTNER',
    calculationBasis: 'FIXED_PER_BOOKING',
    fixedAmount: 300,
    ratePercent: null,
  });
  const createdPartner = createProjectedCommissionRecordPure({
    id: 'COM-2',
    commissionNumber: 'COM-2026-0002',
    reservation: res,
    beneficiaryType: 'EXTERNAL_PARTNER',
    beneficiaryId: 'PRT-01',
    beneficiaryName: 'مكتب الوساطة الخليجية',
    rule: partnerRule,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
    existingRecords: [createdEmp.record!],
  });
  assert.equal(createdPartner.success, true);
  assert.equal(createdPartner.record?.currentApprovedAmount, 300);

  // Travel agency commission defaults strictly to INDEPENDENT_PAYOUT (Approved Decision #4)
  const agencyRule = makeRule({
    id: 'R-AGY',
    code: 'CMR-AGY',
    beneficiaryType: 'TRAVEL_AGENCY',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 2,
  });
  const createdAgency = createProjectedCommissionRecordPure({
    id: 'COM-3',
    commissionNumber: 'COM-2026-0003',
    reservation: res,
    beneficiaryType: 'TRAVEL_AGENCY',
    beneficiaryId: 'CUST-01',
    beneficiaryName: 'وكالة أطلس للأسفار',
    rule: agencyRule,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
    existingRecords: [createdEmp.record!, createdPartner.record!],
  });
  assert.equal(createdAgency.success, true);
  assert.equal(createdAgency.record?.settlementMode, 'INDEPENDENT_PAYOUT');
});

// ============================================================================
// TEST 3: Unconfirmed Supply Cost Suspends Margin Commission + Historical Snapshot Immutability
// ============================================================================
test('C36.1-03: Suspend margin commission when ON_REQUEST supply cost unconfirmed & protect historical snapshot from rule edits', () => {
  const onReqUnconfirmed = makeReservation({
    supplyType: 'ON_REQUEST',
    contractId: null,
    selectedSupplierRequestId: null,
    selectedSupplierQuotedTotal: undefined,
    actualSupplyCost: undefined,
    totalSupplyCost: 0,
  });

  const marginRule = makeRule({
    id: 'R-MARGIN',
    code: 'CMR-MARG',
    calculationBasis: 'PERCENT_OF_GROSS_MARGIN',
    ratePercent: 15,
  });

  const deferredCalc = calculateCommissionAmountPure({
    reservation: onReqUnconfirmed,
    rule: marginRule,
  });
  assert.equal(deferredCalc.valid, true);
  assert.equal(deferredCalc.isSupplyCostFinalized, false);
  assert.equal(deferredCalc.deferredUntilSupplyCostFinalized, true);
  assert.equal(deferredCalc.amount, 0);

  const created = createProjectedCommissionRecordPure({
    id: 'COM-MARG-1',
    commissionNumber: 'COM-2026-0010',
    reservation: onReqUnconfirmed,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة المنصوري',
    rule: marginRule,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
  });
  assert.equal(created.success, true);

  // Eligibility MUST be blocked while supply cost is unconfirmed
  const eligBlocked = evaluateCommissionEligibilityPure({
    record: created.record!,
    reservation: onReqUnconfirmed,
  });
  assert.equal(eligBlocked.eligible, false);
  assert.equal(eligBlocked.blockingCode, 'SUPPLY_COST_UNCONFIRMED');

  // Once supply cost is confirmed (ON_REQUEST selected supplier quote = 8000 => ex-tax grossMargin = (11500-1500)-8000 = 2000 => 15% = 300)
  const onReqConfirmed = makeReservation({
    supplyType: 'ON_REQUEST',
    contractId: null,
    selectedSupplierRequestId: 'SREQ-01',
    selectedSupplierQuotedTotal: 8000,
    totalSupplyCost: 8000,
  });
  const recalcAfterConfirm = previewCommissionAmendmentRecalculationPure({
    record: created.record!,
    amendedReservation: onReqConfirmed,
    reasonType: 'SUPPLY_COST_AMENDMENT',
  });
  assert.equal(recalcAfterConfirm.valid, true);
  assert.equal(recalcAfterConfirm.recalculatedAmount, 300);

  // Historical snapshot immutability: mutating the original rule object MUST NOT alter created record
  const sellRule = makeRule({ ratePercent: 5 });
  const histCreated = createProjectedCommissionRecordPure({
    id: 'COM-HIST-1',
    commissionNumber: 'COM-2026-0011',
    reservation: makeReservation(),
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة المنصوري',
    rule: sellRule,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
  });
  assert.equal(histCreated.record?.originalCalculatedAmount, 500);
  // Mutate rule rate from 5% to 25% later
  sellRule.ratePercent = 25;
  sellRule.version = 2;
  assert.equal(histCreated.record?.calculationSnapshot.appliedRatePercent, 5);
  assert.equal(histCreated.record?.calculationSnapshot.ruleVersion, 1);
  assert.equal(histCreated.record?.currentApprovedAmount, 500);
});

// ============================================================================
// TEST 4: Default & Custom Eligibility Triggers + State Machine Transitions
// ============================================================================
test('C36.1-04: Default & custom eligibility triggers and state machine transition enforcement', () => {
  const ruleDefault = makeRule(); // Default: ON_CHECK_OUT_COMPLETED_AND_PAID

  // Confirmed & Paid, but NOT checked out yet -> blocked under default trigger
  const confirmedNotCheckedOut = makeReservation({
    status: 'CONFIRMED',
    operationalStatus: 'IN_HOUSE',
    paymentStatus: 'PAID',
    remainingBalance: 0,
  });
  const rec = createProjectedCommissionRecordPure({
    id: 'COM-ELIG-1',
    commissionNumber: 'COM-2026-0020',
    reservation: confirmedNotCheckedOut,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة المنصوري',
    rule: ruleDefault,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
  }).record!;

  const e1 = evaluateCommissionEligibilityPure({ record: rec, reservation: confirmedNotCheckedOut });
  assert.equal(e1.eligible, false);
  assert.equal(e1.blockingCode, 'CHECKOUT_NOT_COMPLETED');

  // Checked out, but NOT fully paid -> blocked under default trigger
  const checkedOutUnpaid = makeReservation({
    status: 'COMPLETED',
    operationalStatus: 'CHECKED_OUT',
    paymentStatus: 'PARTIALLY_PAID',
    paidAmount: 6000,
    remainingBalance: 5500,
  });
  const e2 = evaluateCommissionEligibilityPure({ record: rec, reservation: checkedOutUnpaid });
  assert.equal(e2.eligible, false);
  assert.equal(e2.blockingCode, 'CUSTOMER_NOT_FULLY_PAID');

  // Both Checked out AND Fully Paid -> ELIGIBLE!
  const completedAndPaid = makeReservation({
    status: 'COMPLETED',
    operationalStatus: 'CHECKED_OUT',
    paymentStatus: 'PAID',
    remainingBalance: 0,
  });
  const e3 = evaluateCommissionEligibilityPure({ record: rec, reservation: completedAndPaid });
  assert.equal(e3.eligible, true);

  // Custom triggers: ON_BOOKING_CONFIRMED, ON_CHECK_IN, ON_INVOICE_PAID
  const recOnConfirmed: CommissionRecord = { ...rec, eligibilityTrigger: 'ON_BOOKING_CONFIRMED' };
  assert.equal(
    evaluateCommissionEligibilityPure({ record: recOnConfirmed, reservation: confirmedNotCheckedOut }).eligible,
    true
  );

  const recOnCheckIn: CommissionRecord = { ...rec, eligibilityTrigger: 'ON_CHECK_IN' };
  assert.equal(
    evaluateCommissionEligibilityPure({ record: recOnCheckIn, reservation: confirmedNotCheckedOut }).eligible,
    true
  );
  assert.equal(
    evaluateCommissionEligibilityPure({
      record: recOnCheckIn,
      reservation: makeReservation({ status: 'CONFIRMED', operationalStatus: 'EXPECTED_ARRIVAL' }),
    }).blockingCode,
    'GUEST_NOT_CHECKED_IN'
  );

  const recOnInvoicePaid: CommissionRecord = { ...rec, eligibilityTrigger: 'ON_INVOICE_PAID' };
  const unpaidInv: CustomerInvoice = {
    id: 'CINV-1',
    invoiceNumber: 'INV-1',
    customerId: 'CUST-01',
    customerName: 'وكالة أطلس',
    issueDate: '2026-11-10',
    dueDate: '2026-11-20',
    paymentTermCode: 'NET_15',
    currency: 'SAR',
    linkedReservationIds: [completedAndPaid.id],
    linkedReservationNumbers: [completedAndPaid.reservationNumber],
    partyType: 'CUSTOMER',
    lineItems: [],
    subtotalAmount: 11500,
    discountAmount: 0,
    creditNotesAndAdjustmentsAmount: 0,
    totalAmount: 11500,
    paidAmount: 5000,
    outstandingBalance: 6500,
    status: 'PARTIALLY_PAID',
    notes: '',
    createdBy: 'المدير العام',
    issuedBy: 'المدير العام',
    issuedAt: '2026-11-10T00:00:00Z',
    createdAt: '2026-11-10T00:00:00Z',
    updatedAt: '2026-11-10T00:00:00Z',
    version: 1,
    linkedTransactionIds: [],
    adjustments: [],
    auditHistory: [],
  };
  assert.equal(
    evaluateCommissionEligibilityPure({
      record: recOnInvoicePaid,
      reservation: completedAndPaid,
      linkedCustomerInvoices: [unpaidInv],
    }).blockingCode,
    'INVOICE_NOT_PAID'
  );
  assert.equal(
    evaluateCommissionEligibilityPure({
      record: recOnInvoicePaid,
      reservation: completedAndPaid,
      linkedCustomerInvoices: [{ ...unpaidInv, status: 'PAID', paidAmount: 11500, outstandingBalance: 0 }],
    }).eligible,
    true
  );

  // State machine valid transitions
  assert.equal(validateCommissionStatusTransitionPure('PROJECTED', 'ELIGIBLE').allowed, true);
  assert.equal(validateCommissionStatusTransitionPure('ELIGIBLE', 'APPROVED').allowed, true);
  assert.equal(validateCommissionStatusTransitionPure('APPROVED', 'PARTIALLY_PAID').allowed, true);
  assert.equal(validateCommissionStatusTransitionPure('PARTIALLY_PAID', 'PAID').allowed, true);
  assert.equal(validateCommissionStatusTransitionPure('PAID', 'CLAWBACK_DUE').allowed, true);
  assert.equal(validateCommissionStatusTransitionPure('CLAWBACK_DUE', 'PAID').allowed, true);

  // State machine illegal transitions MUST be rejected
  assert.equal(validateCommissionStatusTransitionPure('PROJECTED', 'PAID').allowed, false);
  assert.equal(validateCommissionStatusTransitionPure('PROJECTED', 'APPROVED').allowed, false);
  assert.equal(validateCommissionStatusTransitionPure('ELIGIBLE', 'PAID').allowed, false);
  assert.equal(validateCommissionStatusTransitionPure('CANCELLED', 'APPROVED').allowed, false);
  assert.equal(validateCommissionStatusTransitionPure('REVERSED', 'APPROVED').allowed, false);
  assert.equal(validateCommissionStatusTransitionPure('APPROVED', 'APPROVED').allowed, false);
});

// ============================================================================
// TEST 5: Free Cancellation, Penalty Cancellation, No-Show & Amendments + Clawback + Non-Cash Offset
// ============================================================================
test('C36.1-05: Free cancellation, penalty cancellation, No-Show, amendments (up/down), Clawback & non-cash offset', () => {
  const baseRes = makeReservation(); // Net Sell Ex Tax = 10000
  const created = createProjectedCommissionRecordPure({
    id: 'COM-LIFE-1',
    commissionNumber: 'COM-2026-0030',
    reservation: baseRes,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة المنصوري',
    rule: makeRule({ ratePercent: 5, allowOnCancellationPenalty: false }),
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
  }).record!;
  assert.equal(created.currentApprovedAmount, 500);

  // 1. Reservation upward amendment after APPROVED -> requires re-approval!
  const approvedRec: CommissionRecord = {
    ...created,
    status: 'APPROVED',
    remainingPayableAmount: 500,
  };
  const amendedUpRes = makeReservation({
    subtotalSellAmount: 13400,
    extraServicesAmount: 600,
    taxesAndFeesAmount: 1500,
    discountAmount: 1000,
    totalSellAmount: 14500, // Net Sell Ex Tax = 13000 -> 5% = 650 (+150)
  });
  const upPreview = previewCommissionAmendmentRecalculationPure({
    record: approvedRec,
    amendedReservation: amendedUpRes,
  });
  assert.equal(upPreview.valid, true);
  assert.equal(upPreview.recalculatedAmount, 650);
  assert.equal(upPreview.deltaAmount, 150);
  assert.equal(upPreview.requiresReapproval, true);
  assert.equal(upPreview.recommendedStatus, 'ELIGIBLE');

  // 2. Reservation downward amendment after PAID -> generates CLAWBACK_DUE without touching paidAmount!
  const paidRec: CommissionRecord = {
    ...created,
    status: 'PAID',
    paidAmount: 500,
    remainingPayableAmount: 0,
  };
  const amendedDownRes = makeReservation({
    subtotalSellAmount: 7400,
    extraServicesAmount: 600,
    taxesAndFeesAmount: 1500,
    discountAmount: 1000,
    totalSellAmount: 8500, // Net Sell Ex Tax = 7000 -> 5% = 350 (-150)
  });
  const downAfterPaid = previewCommissionAmendmentRecalculationPure({
    record: paidRec,
    amendedReservation: amendedDownRes,
  });
  assert.equal(downAfterPaid.valid, true);
  assert.equal(downAfterPaid.recalculatedAmount, 350);
  assert.equal(downAfterPaid.recommendedStatus, 'CLAWBACK_DUE');
  assert.equal(downAfterPaid.newClawbackDueAmount, 150);
  assert.equal(downAfterPaid.newRemainingPayableAmount, 0);

  // 3. Free Cancellation (penalty = 0) before payout -> CANCELLED (0)
  const freeCancelledRes = makeReservation({
    status: 'CANCELLED',
    cancellationOutcome: {
      eventType: 'CANCELLATION',
      settlementStatus: 'SETTLED',
      eventTimestampIso: '2026-11-12T10:00:00Z',
      executedAtIso: '2026-11-12T10:00:00Z',
      reason: 'إلغاء مجاني',
      currency: 'SAR',
      isWithinFreeCancellationWindow: true,
      policySnapshotUsed: {} as any,
      originalSellAmount: 11500,
      originalSupplyCost: 8000,
      customerPenaltyAmount: 0,
      waivedCustomerPenaltyAmount: 0,
      finalCustomerPenaltyAmount: 0,
      supplierPenaltyAmount: 0,
      finalSupplierPenaltyAmount: 0,
      paidBeforeEvent: 0,
      retainedAmount: 0,
      retainedFromCustomerAmount: 0,
      refundableAmount: 0,
      refundableToCustomerAmount: 0,
      refundedAmount: 0,
      refundedToCustomerAmount: 0,
      customerStillOwesPenaltyAmount: 0,
      netBrokerImpact: 0,
      netCancellationBrokerImpact: 0,
      inventoryReleased: true,
      inventoryReleaseMode: 'FULL',
      releasedNightDates: [],
      releasedNights: [],
      protectedNightDates: [],
      performedBy: 'المدير العام',
      recordedByUserName: 'المدير العام',
    },
  });
  const freeCancelImpact = previewCommissionCancellationOrNoShowImpactPure({
    record: approvedRec,
    reservation: freeCancelledRes,
  });
  assert.equal(freeCancelImpact.recalculatedAmount, 0);
  assert.equal(freeCancelImpact.recommendedStatus, 'CANCELLED');

  // 4. Penalty Cancellation / No-Show:
  // 4a. Default rule (allowOnCancellationPenalty = false) -> 0 even when penalty collected!
  const noShowWithPenaltyRes = makeReservation({
    status: 'NO_SHOW',
    cancellationOutcome: {
      ...freeCancelledRes.cancellationOutcome!,
      eventType: 'NO_SHOW',
      isWithinFreeCancellationWindow: false,
      customerPenaltyAmount: 3000,
      finalCustomerPenaltyAmount: 3000,
      retainedAmount: 2000, // Only 2000 actually collected!
      retainedFromCustomerAmount: 2000,
      supplierPenaltyAmount: 1000,
      finalSupplierPenaltyAmount: 1000,
      netBrokerImpact: 2000,
      netCancellationBrokerImpact: 2000,
    },
  });
  const noShowDefault = previewCommissionCancellationOrNoShowImpactPure({
    record: approvedRec, // allowOnCancellationPenalty = false
    reservation: noShowWithPenaltyRes,
    eventType: 'NO_SHOW',
  });
  assert.equal(noShowDefault.recalculatedAmount, 0);
  assert.equal(noShowDefault.recommendedStatus, 'CANCELLED');

  // 4b. Custom rule (allowOnCancellationPenalty = true) -> computed ONLY on collected penalty (2000 * 5% = 100), NEVER on original 11500!
  const recAllowPenalty: CommissionRecord = {
    ...approvedRec,
    allowOnCancellationPenalty: true,
  };
  const noShowAllowed = previewCommissionCancellationOrNoShowImpactPure({
    record: recAllowPenalty,
    reservation: noShowWithPenaltyRes,
    eventType: 'NO_SHOW',
  });
  assert.equal(noShowAllowed.recalculatedAmount, 100);
  assert.equal(noShowAllowed.updatedSnapshot?.computedBaseAmount, 2000);
  assert.equal(noShowAllowed.recommendedStatus, 'APPROVED');

  // 4c. Cancellation AFTER commission was already PAID -> CLAWBACK_DUE (500 paid - 0 entitled = 500 clawback)
  const cancelAfterPaid = previewCommissionCancellationOrNoShowImpactPure({
    record: paidRec,
    reservation: freeCancelledRes,
  });
  assert.equal(cancelAfterPaid.recommendedStatus, 'CLAWBACK_DUE');
  assert.equal(cancelAfterPaid.newClawbackDueAmount, 500);

  // 5. Semantic distinction: COMMISSION_REVERSAL_IN vs COMMISSION_CLAWBACK_IN vs NON-CASH OFFSET
  const reversalFlow = classifyCommissionFinancialFlowPure('COMMISSION_REVERSAL_IN');
  const clawbackFlow = classifyCommissionFinancialFlowPure('COMMISSION_CLAWBACK_IN');
  const offsetFlow = classifyCommissionFinancialFlowPure('COMMISSION_CLAWBACK_OFFSET_NON_CASH');
  assert.equal(reversalFlow.isHistoricalPayoutReversal, true);
  assert.equal(clawbackFlow.isHistoricalPayoutReversal, false);
  assert.equal(clawbackFlow.createsCashMovement, true);
  assert.equal(offsetFlow.createsCashMovement, false);

  // 6. Non-cash Clawback Offset against subsequent approved commission (same beneficiary, same currency)
  const clawbackSourceRec: CommissionRecord = {
    ...paidRec,
    id: 'COM-CLAW-1',
    commissionNumber: 'COM-2026-0031',
    status: 'CLAWBACK_DUE',
    currentApprovedAmount: 350,
    paidAmount: 500,
    clawbackDueAmount: 150,
    remainingPayableAmount: 0,
  };
  const nextApprovedRec: CommissionRecord = {
    ...approvedRec,
    id: 'COM-NEXT-1',
    commissionNumber: 'COM-2026-0032',
    currentApprovedAmount: 400,
    remainingPayableAmount: 400,
  };
  const offsetRes = calculateCommissionClawbackOffsetPure({
    sourceClawbackRecords: [clawbackSourceRec],
    targetCommissionRecord: nextApprovedRec,
  });
  assert.equal(offsetRes.valid, true);
  assert.equal(offsetRes.createsCashMovement, false);
  assert.equal(offsetRes.flowKind, 'COMMISSION_CLAWBACK_OFFSET_NON_CASH');
  assert.equal(offsetRes.totalOffsetAmount, 150);
  assert.equal(offsetRes.targetNetPayableAfterOffset, 250);
  assert.equal(offsetRes.allocations.length, 1);
  assert.equal(offsetRes.allocations[0].sourceClawbackAfter, 0);
  assert.equal(offsetRes.allocations[0].targetPayableAfter, 250);

  // Reject cross-currency clawback offset (SAR vs MAD)
  const badCurrencyOffset = calculateCommissionClawbackOffsetPure({
    sourceClawbackRecords: [{ ...clawbackSourceRec, currency: 'MAD' }],
    targetCommissionRecord: nextApprovedRec, // SAR
  });
  assert.equal(badCurrencyOffset.valid, false);
  assert.equal(badCurrencyOffset.errorCode, 'CURRENCY_MISMATCH');

  // Reject cross-beneficiary clawback offset
  const badBeneficiaryOffset = calculateCommissionClawbackOffsetPure({
    sourceClawbackRecords: [{ ...clawbackSourceRec, beneficiaryId: 'USR-99' }],
    targetCommissionRecord: nextApprovedRec, // USR-02
  });
  assert.equal(badBeneficiaryOffset.valid, false);
  assert.equal(badBeneficiaryOffset.errorCode, 'BENEFICIARY_MISMATCH');
});

// ============================================================================
// TEST 6: Maker-Checker Governance & Single-Owner Exception Rules
// ============================================================================
test('C36.1-06: Enforce Maker-Checker, allow documented Single-Owner exception for other beneficiary, ALWAYS forbid self-beneficiary', () => {
  const admin = makeUser({ id: 'USR-01', roleId: 'ROLE-ADMIN', fullName: 'المدير العام' });
  const bookingEmp = makeUser({ id: 'USR-02', roleId: 'ROLE-BOOKING', fullName: 'سارة المنصوري' });
  const secondApprover = makeUser({
    id: 'USR-03',
    roleId: 'ROLE-FINANCE-APPROVER',
    fullName: 'خالد المالي',
  });

  const baseRecord = createProjectedCommissionRecordPure({
    id: 'COM-GOV-1',
    commissionNumber: 'COM-2026-0040',
    reservation: makeReservation(),
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة المنصوري',
    rule: makeRule(),
    createdByUserId: 'USR-02',
    createdBy: 'سارة المنصوري',
  }).record!;

  // 1. Standard Dual Control: Created by USR-02 (for USR-02), approved by USR-01 -> ALLOWED
  const standardOk = evaluateCommissionApprovalGovernancePure({
    record: baseRecord,
    approverUserId: 'USR-01',
    users: [admin, bookingEmp, secondApprover],
    roles: TEST_ROLES,
  });
  assert.equal(standardOk.allowed, true);
  assert.equal(standardOk.governanceMode, 'STANDARD_DUAL_CONTROL');
  assert.equal(standardOk.requiresAuditWarning, false);

  // 2. Self-beneficiary approval by a Finance Approver who is ALSO the beneficiary -> DENIED
  const financeOwnCommission: CommissionRecord = {
    ...baseRecord,
    beneficiaryId: 'USR-03',
    beneficiaryUserId: 'USR-03',
    beneficiaryName: 'خالد المالي',
    createdByUserId: 'USR-02',
  };
  const selfBenefDenied = evaluateCommissionApprovalGovernancePure({
    record: financeOwnCommission,
    approverUserId: 'USR-03',
    users: [admin, bookingEmp, secondApprover],
    roles: TEST_ROLES,
  });
  assert.equal(selfBenefDenied.allowed, false);
  assert.equal(selfBenefDenied.denialCode, 'SELF_BENEFICIARY_FORBIDDEN');

  // 3. Single-Owner Exception: Admin created commission for USR-02, NO other approver exists -> ALLOWED with reason & audit warning
  const adminCreatedForOther: CommissionRecord = {
    ...baseRecord,
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
  };
  const singleOwnerUsers = [admin, bookingEmp]; // USR-02 has NO COMMISSION_APPROVE

  // 3a. Missing reason -> DENIED
  const singleOwnerNoReason = evaluateCommissionApprovalGovernancePure({
    record: adminCreatedForOther,
    approverUserId: 'USR-01',
    users: singleOwnerUsers,
    roles: TEST_ROLES,
    singleOwnerExceptionReason: 'قصير',
  });
  assert.equal(singleOwnerNoReason.allowed, false);
  assert.equal(singleOwnerNoReason.denialCode, 'SINGLE_OWNER_REASON_REQUIRED');

  // 3b. Valid reason + true single-owner -> ALLOWED with audit warning
  const singleOwnerOk = evaluateCommissionApprovalGovernancePure({
    record: adminCreatedForOther,
    approverUserId: 'USR-01',
    users: singleOwnerUsers,
    roles: TEST_ROLES,
    singleOwnerExceptionReason: 'اعتماد وحيد لعدم وجود مدير مالي ثانٍ نشط في المكتب',
  });
  assert.equal(singleOwnerOk.allowed, true);
  assert.equal(singleOwnerOk.governanceMode, 'SINGLE_OWNER_EXCEPTION');
  assert.equal(singleOwnerOk.requiresAuditWarning, true);
  assert.ok(singleOwnerOk.auditWarningAr && singleOwnerOk.auditWarningAr.includes('استثناء المستخدم الوحيد'));

  // 4. Single-Owner Exception MUST BE REJECTED when another active approver exists!
  const otherApproverExists = evaluateCommissionApprovalGovernancePure({
    record: adminCreatedForOther,
    approverUserId: 'USR-01',
    users: [admin, bookingEmp, secondApprover],
    roles: TEST_ROLES,
    singleOwnerExceptionReason: 'محاولة تجاوز بوجود معتمد ثانٍ نشط',
  });
  assert.equal(otherApproverExists.allowed, false);
  assert.equal(otherApproverExists.denialCode, 'OTHER_APPROVER_AVAILABLE');

  // 5. HARD RULE: Single-Owner Exception MUST BE REJECTED if beneficiary is the ROLE-ADMIN himself!
  const adminOwnCommission: CommissionRecord = {
    ...adminCreatedForOther,
    beneficiaryId: 'USR-01',
    beneficiaryUserId: 'USR-01',
    beneficiaryName: 'المدير العام',
  };
  const adminSelfBenefDenied = evaluateCommissionApprovalGovernancePure({
    record: adminOwnCommission,
    approverUserId: 'USR-01',
    users: singleOwnerUsers, // Even in true single-owner mode!
    roles: TEST_ROLES,
    singleOwnerExceptionReason: 'محاولة اعتماد عمولتي الشخصية كمدير عام',
  });
  assert.equal(adminSelfBenefDenied.allowed, false);
  assert.equal(adminSelfBenefDenied.denialCode, 'SELF_BENEFICIARY_FORBIDDEN');
});

// ============================================================================
// TEST 7: Profitability After Commissions (SAR vs MAD Isolation & Zero Double-Deduction)
// ============================================================================
test('C36.1-07: Profitability after commissions with strict SAR/MAD isolation and zero double-deduction', () => {
  // SAR Reservation: Sell 11500 (tax-free commercial baseline), Supply 8000, OtherExpenses 500 => Net Before Comm = 3000
  const resSar = makeReservation({
    id: 'RES-SAR-1',
    reservationNumber: 'IRM-SAR-01',
    currency: 'SAR',
    taxesAndFeesAmount: 0,
    totalSellAmount: 11500,
    totalSupplyCost: 8000,
    otherExpensesAmount: 500,
    expectedGrossProfit: 3500,
    expectedNetProfit: 3000,
  });

  // MAD Reservation: Sell 20000 (tax-free commercial baseline), Supply 15000, OtherExpenses 1000 => Net Before Comm = 4000
  const resMad = makeReservation({
    id: 'RES-MAD-1',
    reservationNumber: 'IRM-MAD-01',
    currency: 'MAD',
    taxesAndFeesAmount: 0,
    totalSellAmount: 20000,
    totalSupplyCost: 15000,
    otherExpensesAmount: 1000,
    expectedGrossProfit: 5000,
    expectedNetProfit: 4000,
  });

  const template = createProjectedCommissionRecordPure({
    id: 'TMP',
    commissionNumber: 'TMP',
    reservation: resSar,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-02',
    beneficiaryName: 'سارة',
    rule: makeRule(),
    createdByUserId: 'USR-01',
    createdBy: 'المدير العام',
  }).record!;

  const commissions: CommissionRecord[] = [
    // SAR #1: PARTIALLY_PAID — Approved = 500, Paid = 300, Remaining = 200
    // Must deduct 500 ONCE (NOT 500+300=800!)
    {
      ...template,
      id: 'C-SAR-1',
      reservationId: 'RES-SAR-1',
      currency: 'SAR',
      status: 'PARTIALLY_PAID',
      originalCalculatedAmount: 500,
      currentApprovedAmount: 500,
      paidAmount: 300,
      remainingPayableAmount: 200,
      clawbackDueAmount: 0,
    },
    // SAR #2: PROJECTED — 250 (NOT deducted from Net Profit After Commissions yet; displayed independently!)
    {
      ...template,
      id: 'C-SAR-2',
      reservationId: 'RES-SAR-1',
      beneficiaryId: 'PRT-01',
      beneficiaryType: 'EXTERNAL_PARTNER',
      currency: 'SAR',
      status: 'PROJECTED',
      originalCalculatedAmount: 250,
      currentApprovedAmount: 250,
      paidAmount: 0,
      remainingPayableAmount: 0,
      clawbackDueAmount: 0,
    },
    // SAR #3: CANCELLED — original 400 (NOT deducted from Net Profit!)
    {
      ...template,
      id: 'C-SAR-3',
      reservationId: 'RES-SAR-1',
      beneficiaryId: 'PRT-02',
      beneficiaryType: 'EXTERNAL_PARTNER',
      currency: 'SAR',
      status: 'CANCELLED',
      originalCalculatedAmount: 400,
      currentApprovedAmount: 0,
      paidAmount: 0,
      remainingPayableAmount: 0,
      clawbackDueAmount: 0,
    },
    // MAD #1: PAID — Approved = 800, Paid = 800, Remaining = 0
    {
      ...template,
      id: 'C-MAD-1',
      reservationId: 'RES-MAD-1',
      reservationNumber: 'IRM-MAD-01',
      currency: 'MAD',
      status: 'PAID',
      originalCalculatedAmount: 800,
      currentApprovedAmount: 800,
      paidAmount: 800,
      remainingPayableAmount: 0,
      clawbackDueAmount: 0,
    },
    // MAD #2: APPROVED (unpaid) — Approved = 200, Paid = 0, Remaining = 200
    {
      ...template,
      id: 'C-MAD-2',
      reservationId: 'RES-MAD-1',
      reservationNumber: 'IRM-MAD-01',
      beneficiaryId: 'PRT-MAD-1',
      beneficiaryType: 'EXTERNAL_PARTNER',
      currency: 'MAD',
      status: 'APPROVED',
      originalCalculatedAmount: 200,
      currentApprovedAmount: 200,
      paidAmount: 0,
      remainingPayableAmount: 200,
      clawbackDueAmount: 0,
    },
  ];

  const report = calculateProfitabilityAfterCommissionsPure({
    reservations: [resSar, resMad],
    commissionRecords: commissions,
  });

  // SAR checks (strictly isolated from MAD)
  const sar = report.byCurrency.SAR;
  assert.equal(sar.netProfitBeforeCommissions, 3000);
  assert.equal(sar.approvedCommissionExpense, 500);
  assert.equal(sar.netProfitAfterCommissions, 2500); // 3000 - 500 (deducted ONCE!)
  assert.equal(sar.projectedCommissions, 250); // Shown separately
  assert.equal(sar.paidCommissions, 300); // Cash flow shown separately
  assert.equal(sar.unpaidPayableCommissions, 200); // Payable shown separately
  assert.equal(sar.cancelledOrReversedTotal, 400);

  // MAD checks (strictly isolated from SAR)
  const mad = report.byCurrency.MAD;
  assert.equal(mad.netProfitBeforeCommissions, 4000);
  assert.equal(mad.approvedCommissionExpense, 1000); // 800 + 200 (deducted ONCE, never + paid 800!)
  assert.equal(mad.netProfitAfterCommissions, 3000); // 4000 - 1000
  assert.equal(mad.paidCommissions, 800);
  assert.equal(mad.unpaidPayableCommissions, 200);
  assert.equal(mad.projectedCommissions, 0);
});
