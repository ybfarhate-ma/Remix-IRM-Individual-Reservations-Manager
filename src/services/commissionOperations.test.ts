import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import {
  buildFinancialReconciliationReportPure,
  calculateFinancialAccountLedgerBalancePure,
} from './irmEngine';

const DEFAULT_PIN = '1234';
let testResSeq = 0;

async function createFreshRepo(): Promise<IrmRepository> {
  const snap = createInitialSeedSnapshot();
  const c1 = snap.contracts.find((c) => c.id === 'CON-2026-01');
  if (c1) {
    c1.endDate = '2028-12-31';
  }
  const repo = new IrmRepository(snap);
  await repo.verifyPinAndLogin(DEFAULT_PIN, 'USR-01');
  return repo;
}

/**
 * Helper to create a clean CONTRACT reservation in SAR with known numbers:
 * - 1 room x 4 nights @ 1,000 SAR/night sell = 4,000 SAR net sell ex tax
 * - taxesAndFeesAmount = 600 SAR (totalSell = 4,600 SAR)
 * - buy cost from CTR-2026-01 (RM-DLX-KAABA)
 */
async function createStandardContractReservation(
  repo: IrmRepository,
  overrides?: {
    customerId?: string;
    checkIn?: string;
    checkOut?: string;
    sellRatePerNight?: number;
    taxesAndFeesAmount?: number;
    salesOwnerUserId?: string;
    salesOwnerName?: string;
    referringPartnerId?: string;
    referringPartnerType?: 'EXTERNAL_PARTNER';
    idempotencyKey?: string;
    status?: 'CONFIRMED' | 'TENTATIVE';
  }
) {
  const res = await repo.createCustomerReservation({
    customerId: overrides?.customerId ?? 'CUST-IND-02',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'CONTRACT',
    contractId: 'CON-2026-01',
    supplierId: 'SUP-01',
    checkIn: overrides?.checkIn ?? '2027-06-10',
    checkOut: overrides?.checkOut ?? '2027-06-12',
    leadGuestName: 'ضيف اختبار العمولات',
    currency: 'SAR',
    status: overrides?.status ?? 'CONFIRMED',
    extraServicesAmount: 0,
    taxesAndFeesAmount: overrides?.taxesAndFeesAmount ?? 200,
    discountAmount: 0,
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'CONF-COM-TEST',
    notes: 'حجز اختبار تشغيلي للعمولات',
    salesOwnerUserId: overrides?.salesOwnerUserId,
    salesOwnerName: overrides?.salesOwnerName,
    referringPartnerId: overrides?.referringPartnerId,
    referringPartnerType: overrides?.referringPartnerType,
    idempotencyKey:
      overrides?.idempotencyKey ?? `IDEMP-TEST-RES-${++testResSeq}-${Date.now()}`,
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        buyRatePerNight: 650,
        sellRatePerNight: overrides?.sellRatePerNight ?? 1000,
        mealPlan: 'إفطار بوفيه',
      },
    ],
  });
  assert.equal(res.success, true, res.messageAr);
  assert.ok(res.reservation, 'Expected reservation to be created');
  return res.reservation!;
}

test('Scenario 1: Creating reservation with active rule generates PROJECTED commission & idempotency replay does not duplicate', async () => {
  const repo = await createFreshRepo();
  const ruleRes = await repo.upsertCommissionRule({
    code: 'CRUL-EMP-10',
    nameAr: 'عمولة مبيعات موظف 10% على صافي البيع قبل الضريبة',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    sellBaseMode: 'NET_SELL_EXCLUDING_TAX',
    ratePercent: 10,
    eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
    allowOnCancellationPenalty: false,
    effectiveFrom: '2026-01-01',
  });
  assert.equal(ruleRes.success, true, ruleRes.messageAr);

  // Switch to Booking Specialist (USR-02) to create reservation
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const idemKey = 'IDEMP-RES-COM-01';
  const r1 = await createStandardContractReservation(repo, {
    checkIn: '2027-06-10',
    checkOut: '2027-06-12', // 2 nights * 1000 = 2000 net sell ex tax; +200 tax = 2200 totalSell
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 200,
    idempotencyKey: idemKey,
  });

  const recsAfter1 = repo.getCommissionRecords().filter((c) => c.reservationId === r1.id);
  assert.equal(recsAfter1.length, 1);
  assert.equal(recsAfter1[0].status, 'PROJECTED');
  // 10% of 2,000 SAR net sell ex tax = 200 SAR (NOT 220 SAR including tax)
  assert.equal(recsAfter1[0].currentApprovedAmount, 200);
  assert.equal(recsAfter1[0].remainingPayableAmount, 0);
  assert.equal(recsAfter1[0].beneficiaryId, 'USR-02');

  // Replay exact same reservation creation with same idempotencyKey
  const replay = await repo.createCustomerReservation({
    customerId: 'CUST-IND-02',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'CONTRACT',
    contractId: 'CON-2026-01',
    supplierId: 'SUP-01',
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    leadGuestName: 'ضيف اختبار العمولات',
    currency: 'SAR',
    status: 'CONFIRMED',
    extraServicesAmount: 0,
    taxesAndFeesAmount: 200,
    discountAmount: 0,
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'CONF-COM-TEST',
    notes: 'حجز اختبار تشغيلي للعمولات',
    idempotencyKey: idemKey,
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        buyRatePerNight: 650,
        sellRatePerNight: 1000,
        mealPlan: 'إفطار بوفيه',
      },
    ],
  });
  assert.equal(replay.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(repo.getCommissionRecords().filter((c) => c.reservationId === r1.id).length, 1);
});

test('Scenario 2: ON_REQUEST supplier confirmation updates margin commission ONLY after cost finalization & NEVER makes default trigger ELIGIBLE prematurely', async () => {
  const repo = await createFreshRepo();
  const ruleRes = await repo.upsertCommissionRule({
    code: 'CRUL-MARGIN-20',
    nameAr: 'عمولة 20% من هامش الربح الإجمالي',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_GROSS_MARGIN',
    ratePercent: 20,
    eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
    effectiveFrom: '2026-01-01',
  });
  assert.equal(ruleRes.success, true, ruleRes.messageAr);

  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const created = await repo.createCustomerReservation({
    customerId: 'CUST-IND-02',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'ON_REQUEST',
    contractId: null,
    supplierId: 'SUP-01',
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    leadGuestName: 'ضيف طلب مورد',
    currency: 'SAR',
    status: 'REQUEST',
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    tentativeExpiresAt: null,
    supplierConfirmationNumber: '',
    notes: 'اختبار ON_REQUEST',
    autoCreateSupplierRequest: false,
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        sellRatePerNight: 1500, // 3,000 totalSell
        buyRatePerNight: 1000,
        mealPlan: 'إفطار',
      },
    ],
  });
  assert.equal(created.success, true, created.messageAr);
  const resId = created.reservation!.id;

  // Before supplier offer selected: supply cost unconfirmed -> margin commission is 0 & PROJECTED
  let comm = repo.getCommissionRecords().find((c) => c.reservationId === resId)!;
  assert.ok(comm);
  assert.equal(comm.status, 'PROJECTED');
  assert.equal(comm.currentApprovedAmount, 0);
  assert.equal(comm.calculationSnapshot.isSupplyCostFinalized, false);

  // Create supplier offer (1,100/night * 2 = 2,200 SAR -> margin = 800 SAR -> 20% = 160 SAR)
  const offerRes = await repo.createSupplierSourcingAttempt({
    customerReservationId: resId,
    supplierId: 'SUP-01',
    quotedNightlyRate: 1100,
    currency: 'SAR',
    mealPlanAndServices: 'إفطار',
    paymentTerms: 'قبل الوصول',
    cancellationPolicy: 'مرن',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'SUP-CONF-88',
    initialStatus: 'CONFIRMED',
    supplierResponseNotes: 'عرض مؤكد',
  });
  assert.equal(offerRes.success, true, offerRes.messageAr);

  const selectRes = await repo.selectSupplierOffer({
    customerReservationId: resId,
    targetRequestId: offerRes.request!.id,
    selectionReason: 'أفضل سعر مورد مؤكد',
    confirmReservationWithOffer: true,
  });
  assert.equal(selectRes.success, true, selectRes.messageAr);

  comm = repo.getCommissionRecords().find((c) => c.reservationId === resId)!;
  assert.equal(comm.calculationSnapshot.isSupplyCostFinalized, true);
  assert.equal(comm.currentApprovedAmount, 160);
  // CRITICAL: Default trigger ON_CHECK_OUT_COMPLETED_AND_PAID MUST remain PROJECTED even after supplier confirmation!
  assert.equal(comm.status, 'PROJECTED');
});

test('Scenarios 3, 4 & 5: Default trigger requires BOTH Check-Out Completed AND Customer Fully Paid', async () => {
  const repo = await createFreshRepo();
  await repo.upsertCommissionRule({
    code: 'CRUL-DEF-5',
    nameAr: 'عمولة افتراضية 5%',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 5,
    eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
    effectiveFrom: '2026-01-01',
  });

  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  // Reservation A: Full payment FIRST, then Check-Out
  const resA = await createStandardContractReservation(repo, {
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
  });

  // Switch to Admin/Accountant to collect full payment BEFORE check-out
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const payA = await repo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: resA.id,
    amount: resA.totalSellAmount,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'سداد كامل قبل المغادرة',
  });
  assert.equal(payA.success, true, payA.messageAr);

  let commA = repo.getCommissionRecords().find((c) => c.reservationId === resA.id)!;
  assert.equal(commA.status, 'PROJECTED', 'Must stay PROJECTED when paid before checkout');

  // Now complete check-out -> becomes ELIGIBLE!
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  await repo.updateOperationalStatus(resA.id, 'CHECKED_OUT');
  commA = repo.getCommissionRecords().find((c) => c.reservationId === resA.id)!;
  assert.equal(commA.status, 'ELIGIBLE', 'Must become ELIGIBLE once BOTH paid and checked out');

  // Reservation B: Check-Out FIRST, then Full Payment
  const resB = await createStandardContractReservation(repo, {
    checkIn: '2027-06-13',
    checkOut: '2027-06-15',
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
  });
  await repo.updateOperationalStatus(resB.id, 'CHECKED_OUT');

  let commB = repo.getCommissionRecords().find((c) => c.reservationId === resB.id)!;
  assert.equal(commB.status, 'PROJECTED', 'Must stay PROJECTED when checked out before full payment');

  // Partial payment -> STILL PROJECTED
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const payB1 = await repo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: resB.id,
    amount: 1000,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'دفعة جزئية',
    idempotencyKey: 'IDEMP-TEST-PAY-RESB-1',
  });
  assert.equal(payB1.success, true, payB1.messageAr);
  commB = repo.getCommissionRecords().find((c) => c.reservationId === resB.id)!;
  assert.equal(commB.status, 'PROJECTED', 'Must stay PROJECTED on partial payment');

  // Remaining balance paid -> transitions to ELIGIBLE!
  const payB2 = await repo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: resB.id,
    amount: 1000,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'سداد المتبقي بالكامل',
    idempotencyKey: 'IDEMP-TEST-PAY-RESB-2',
  });
  assert.equal(payB2.success, true, payB2.messageAr);
  commB = repo.getCommissionRecords().find((c) => c.reservationId === resB.id)!;
  assert.equal(commB.status, 'ELIGIBLE', 'Must transition to ELIGIBLE on full payment completion');
});

test('Scenarios 6, 7 & 8: State machine guards, Maker-Checker, Self-Beneficiary hard block, and Single-Owner Exception with audit warning', async () => {
  const repo = await createFreshRepo();
  await repo.upsertCommissionRule({
    code: 'CRUL-GOV-10',
    nameAr: 'قاعدة حوكمة 10%',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 10,
    eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
    effectiveFrom: '2026-01-01',
  });

  // USR-01 (ROLE-ADMIN) creates reservation where USR-01 is beneficiary
  const adminOwnRes = await createStandardContractReservation(repo, {
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
    salesOwnerUserId: 'USR-01',
  });
  const ownComm = repo.getCommissionRecords().find((c) => c.reservationId === adminOwnRes.id)!;

  // Scenario 6a: Cannot approve PROJECTED
  const approveProj = await repo.approveCommissionRecord({ commissionRecordId: ownComm.id });
  assert.equal(approveProj.success, false);

  // Complete payment + check-out so ownComm becomes ELIGIBLE
  await repo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: adminOwnRes.id,
    amount: adminOwnRes.totalSellAmount,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'سداد كامل',
  });
  await repo.updateOperationalStatus(adminOwnRes.id, 'CHECKED_OUT');

  // Scenario 6b: Cannot pay ELIGIBLE (unapproved)
  const payUnapproved = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: ownComm.id, amount: 200 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
  });
  assert.equal(payUnapproved.success, false);

  // Scenario 7: Self-Beneficiary HARD BLOCK — even ROLE-ADMIN cannot approve their OWN commission!
  const selfBeneficiaryApprove = await repo.approveCommissionRecord({
    commissionRecordId: ownComm.id,
    singleOwnerExceptionReason: 'محاولة اعتماد عمولة شخصية للمدير العام',
  });
  assert.equal(selfBeneficiaryApprove.success, false);
  assert.match(selfBeneficiaryApprove.messageAr, /للمستفيد/);

  // Scenario 8: Single-Owner Exception — USR-01 (only active approver) creates & approves commission for DIFFERENT beneficiary (USR-02)
  const otherBeneficiaryRes = await createStandardContractReservation(repo, {
    checkIn: '2027-06-13',
    checkOut: '2027-06-15',
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
    salesOwnerUserId: 'USR-02',
    salesOwnerName: 'أحمد العتيبي — مسؤول الحجوزات',
  });
  const payOtherBen = await repo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: otherBeneficiaryRes.id,
    amount: otherBeneficiaryRes.totalSellAmount,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'سداد كامل',
    idempotencyKey: 'IDEMP-TEST-PAY-OTHER-BEN',
  });
  assert.equal(payOtherBen.success, true, payOtherBen.messageAr);
  await repo.updateOperationalStatus(otherBeneficiaryRes.id, 'CHECKED_OUT');
  const commForUsr02 = repo
    .getCommissionRecords()
    .find((c) => c.reservationId === otherBeneficiaryRes.id)!;
  assert.equal(commForUsr02.createdByUserId, 'USR-01');
  assert.equal(commForUsr02.beneficiaryUserId, 'USR-02');
  assert.equal(commForUsr02.status, 'ELIGIBLE');

  // Without exception reason -> blocked
  const noReason = await repo.approveCommissionRecord({
    commissionRecordId: commForUsr02.id,
  });
  assert.equal(noReason.success, false);

  // With documented reason -> allowed with explicit audit warning!
  const singleOwnerOk = await repo.approveCommissionRecord({
    commissionRecordId: commForUsr02.id,
    singleOwnerExceptionReason: 'تشغيل المكتب بوضع المالك الوحيد دون وجود معتمد ثانٍ نشط',
  });
  assert.equal(singleOwnerOk.success, true, singleOwnerOk.messageAr);
  assert.equal(singleOwnerOk.data!.approvedViaSingleOwnerException, true);
  assert.equal(singleOwnerOk.data!.status, 'APPROVED');

  const auditEntry = repo
    .getSnapshot()
    .auditLogs.find((a) => a.entityId === commForUsr02.id && a.actionType === 'COMMISSION');
  assert.ok(auditEntry);
  assert.match(auditEntry!.reason, /تحذير تدقيق — استثناء المستخدم الوحيد/);
});

test('Scenarios 9, 10, 11 & 12: Dual-Control approval, partial+full payout, batch payout, zero expenses[] pollution, no double deduction in profitability, currency & overdraft guards', async () => {
  const repo = await createFreshRepo();
  await repo.upsertCommissionRule({
    code: 'CRUL-STD-10',
    nameAr: 'عمولة مبيعات 10%',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 10,
    eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
    effectiveFrom: '2026-01-01',
  });

  // USR-02 creates 2 reservations -> USR-01 approves both (Standard Dual Control)
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const res1 = await createStandardContractReservation(repo, {
    checkIn: '2027-06-10',
    checkOut: '2027-06-12', // net sell 2000 -> comm 200 SAR
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
  });
  const res2 = await createStandardContractReservation(repo, {
    checkIn: '2027-06-13',
    checkOut: '2027-06-15', // net sell 3000 -> comm 300 SAR
    sellRatePerNight: 1500,
    taxesAndFeesAmount: 0,
  });

  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  for (const r of [res1, res2]) {
    await repo.recordPayment({
      direction: 'INBOUND_FROM_CUSTOMER',
      partyId: 'CUST-IND-02',
      reservationId: r.id,
      amount: r.totalSellAmount,
      currency: 'SAR',
      method: 'BANK_TRANSFER',
      financialAccountId: 'ACC-BANK-SAR',
      notes: 'سداد كامل',
    });
    await repo.updateOperationalStatus(r.id, 'CHECKED_OUT');
  }

  const c1 = repo.getCommissionRecords().find((c) => c.reservationId === res1.id)!;
  const c2 = repo.getCommissionRecords().find((c) => c.reservationId === res2.id)!;

  const app1 = await repo.approveCommissionRecord({ commissionRecordId: c1.id });
  const app2 = await repo.approveCommissionRecord({ commissionRecordId: c2.id });
  assert.equal(app1.success, true, app1.messageAr);
  assert.equal(app2.success, true, app2.messageAr);
  assert.equal(app1.data!.approvedViaSingleOwnerException, false);

  // Profitability check BEFORE payout
  const profBeforePay = repo.getProfitabilityAfterCommissionsReport();
  const row1Before = profBeforePay.rows.find((r) => r.reservationId === res1.id)!;
  assert.equal(row1Before.approvedCommissionExpense, 200);
  assert.equal(
    row1Before.netProfitAfterCommissions,
    row1Before.netProfitBeforeCommissions - 200
  );

  // Scenario 12a: Currency mismatch (SAR commission from MAD account) -> BLOCKED
  const badCurrPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: c1.id, amount: 100 }],
    financialAccountId: 'ACC-BANK-MAD',
    method: 'BANK_TRANSFER',
  });
  assert.equal(badCurrPay.success, false);
  assert.match(badCurrPay.messageAr, /عملة/);

  // Scenario 12b: Overpayment above remainingPayableAmount -> BLOCKED
  const overPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: c1.id, amount: 250 }],
    financialAccountId: 'ACC-BANK-SAR',
    method: 'BANK_TRANSFER',
  });
  assert.equal(overPay.success, false);

  // Scenario 12c: Overdraft protection on low-balance cash account
  const lowAccRes = await repo.createFinancialAccount({
    code: 'CASH-LOW',
    nameAr: 'عهدة محدودة SAR',
    accountType: 'CASH',
    currency: 'SAR',
    bankName: 'صندوق فرعي',
    ibanOrAccountNumber: 'CASH-LOW-01',
    openingBalance: 50,
    allowOverdraft: false,
  });
  assert.equal(lowAccRes.success, true);
  const overdraftPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: c1.id, amount: 100 }],
    financialAccountId: lowAccRes.data!.id,
    method: 'CASH',
  });
  assert.equal(overdraftPay.success, false);
  assert.match(overdraftPay.messageAr, /غير كافٍ/);

  // Scenario 10: Partial payout (80 SAR on c1) by Accountant (USR-03)
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const snapBeforePay = repo.getSnapshot();
  const bankBefore = snapBeforePay.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance;
  const expensesCountBefore = (snapBeforePay.expenses ?? []).length;

  const partialPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: c1.id, amount: 80 }],
    financialAccountId: 'ACC-BANK-SAR',
    method: 'BANK_TRANSFER',
    notes: 'دفعة جزئية أولى للعمولة',
  });
  assert.equal(partialPay.success, true, partialPay.messageAr);
  assert.equal(partialPay.data!.updatedRecords[0].status, 'PARTIALLY_PAID');
  assert.equal(partialPay.data!.updatedRecords[0].paidAmount, 80);
  assert.equal(partialPay.data!.updatedRecords[0].remainingPayableAmount, 120);
  assert.equal(partialPay.data!.cashMovement.movementType, 'COMMISSION_PAYOUT');

  // Scenario 11: Batch payout paying remaining 120 SAR on c1 + full 300 SAR on c2 = 420 SAR in ONE atomic payout!
  const batchPay = await repo.payCommissionRecords({
    allocations: [
      { commissionRecordId: c1.id, amount: 120 },
      { commissionRecordId: c2.id, amount: 300 },
    ],
    financialAccountId: 'ACC-BANK-SAR',
    method: 'BANK_TRANSFER',
    notes: 'دفعة مجمّعة لعمولات الموظف',
  });
  assert.equal(batchPay.success, true, batchPay.messageAr);
  assert.equal(batchPay.data!.payout.totalAmount, 420);
  assert.equal(batchPay.data!.payout.allocations.length, 2);

  const snapAfterPay = repo.getSnapshot();
  const bankAfter = snapAfterPay.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!;
  assert.equal(bankAfter.currentBalance, bankBefore - 500);

  // CRITICAL INVARIANT: ZERO entries added to expenses[], ZERO mutation to reservation.otherExpensesAmount
  assert.equal((snapAfterPay.expenses ?? []).length, expensesCountBefore);
  assert.equal(snapAfterPay.reservations.find((r) => r.id === res1.id)!.otherExpensesAmount, 0);
  assert.equal(snapAfterPay.reservations.find((r) => r.id === res2.id)!.otherExpensesAmount, 0);

  // Ledger reconciliation parity check!
  const ledgerSummary = calculateFinancialAccountLedgerBalancePure({
    account: bankAfter,
    cashMovements: snapAfterPay.cashMovements,
  });
  assert.equal(ledgerSummary.isReconciled, true);
  assert.equal(ledgerSummary.ledgerDerivedBalance, bankAfter.currentBalance);

  // CRITICAL INVARIANT: Net Profit After Commissions is IDENTICAL before and after cash payout (zero double deduction!)
  const profAfterPay = repo.getProfitabilityAfterCommissionsReport();
  const row1After = profAfterPay.rows.find((r) => r.reservationId === res1.id)!;
  assert.equal(row1After.netProfitAfterCommissions, row1Before.netProfitAfterCommissions);
  assert.equal(row1After.paidCommissions, 200);
  assert.equal(row1After.unpaidPayableCommissions, 0);
});

test('Scenario 13: Reversing a commission payout creates COMMISSION_REVERSAL_IN, preserves original movement, restores balances & blocks double reversal', async () => {
  const repo = await createFreshRepo();
  await repo.upsertCommissionRule({
    code: 'CRUL-REV-10',
    nameAr: 'عمولة 10%',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 10,
    eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
    effectiveFrom: '2026-01-01',
  });

  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const res = await createStandardContractReservation(repo, {
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
  });

  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  await repo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: res.id,
    amount: res.totalSellAmount,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'سداد',
  });
  await repo.updateOperationalStatus(res.id, 'CHECKED_OUT');
  const comm = repo.getCommissionRecords().find((c) => c.reservationId === res.id)!;
  await repo.approveCommissionRecord({ commissionRecordId: comm.id });

  const cashBefore = repo
    .getSnapshot()
    .financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance;

  const payRes = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: comm.id, amount: 200 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
  });
  assert.equal(payRes.success, true);
  const payoutId = payRes.data!.payout.id;
  const origMovementId = payRes.data!.cashMovement.id;

  const revRes = await repo.reverseCommissionPayout({
    payoutId,
    reason: 'خطأ إدخال في الحساب المصرفي أثناء الصرف',
  });
  assert.equal(revRes.success, true, revRes.messageAr);
  assert.equal(revRes.data!.payout.status, 'REVERSED');
  assert.equal(revRes.data!.reversalCashMovement.movementType, 'COMMISSION_REVERSAL_IN');
  assert.equal(revRes.data!.reversalCashMovement.linkedReversalOfMovementId, origMovementId);

  const snap = repo.getSnapshot();
  // Original movement MUST still exist untouched!
  assert.ok(snap.cashMovements.some((m) => m.id === origMovementId));
  const cashAcc = snap.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!;
  assert.equal(cashAcc.currentBalance, cashBefore);

  // Commission record restored cleanly to APPROVED with full 200 remainingPayableAmount
  const restoredComm = repo.getCommissionRecords().find((c) => c.id === comm.id)!;
  assert.equal(restoredComm.status, 'APPROVED');
  assert.equal(restoredComm.paidAmount, 0);
  assert.equal(restoredComm.remainingPayableAmount, 200);

  // Ledger balance parity check
  const ledger = calculateFinancialAccountLedgerBalancePure({
    account: cashAcc,
    cashMovements: snap.cashMovements,
  });
  assert.equal(ledger.isReconciled, true);

  // Double reversal MUST be blocked!
  const doubleRev = await repo.reverseCommissionPayout({
    payoutId,
    reason: 'محاولة عكس ثانية لنفس السند',
  });
  assert.equal(doubleRev.success, false);
  assert.equal(doubleRev.outcomeStatus, 'CONFLICT');
});

test('Scenarios 14 & 15: Upward amendment after APPROVED forces re-approval; downward amendment & supply cost amendment after PAID generate CLAWBACK_DUE', async () => {
  const repo = await createFreshRepo();
  // Rule A: 10% sell for upward amendment test
  await repo.upsertCommissionRule({
    code: 'CRUL-AMEND-10',
    nameAr: 'عمولة 10% بيع',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 10,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
  });

  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const resUp = await createStandardContractReservation(repo, {
    checkIn: '2027-06-10',
    checkOut: '2027-06-12', // 2 nights * 1000 = 2000 -> 200 SAR
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
  });

  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  let commUp = repo.getCommissionRecords().find((c) => c.reservationId === resUp.id)!;
  assert.equal(commUp.status, 'ELIGIBLE');
  await repo.approveCommissionRecord({ commissionRecordId: commUp.id });
  commUp = repo.getCommissionRecords().find((c) => c.id === commUp.id)!;
  assert.equal(commUp.status, 'APPROVED');
  assert.equal(commUp.remainingPayableAmount, 200);

  // Scenario 14: Amend reservation UPWARD to 3 nights (3,000 SAR -> 300 SAR)
  const amendUp = await repo.amendCustomerReservation({
    reservationId: resUp.id,
    checkIn: '2027-06-10',
    checkOut: '2027-06-13',
    leadGuestName: 'ضيف اختبار العمولات',
    notes: 'تعديل تمديد ليلة إضافية',
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        sellRatePerNight: 1000,
        mealPlan: 'إفطار بوفيه',
        guestNames: ['ضيف اختبار العمولات'],
      },
    ],
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    reason: 'تمديد الإقامة ليلة إضافية بطلب العميل',
  });
  assert.equal(amendUp.success, true, amendUp.messageAr);

  commUp = repo.getCommissionRecords().find((c) => c.id === commUp.id)!;
  assert.equal(commUp.currentApprovedAmount, 300);
  assert.equal(commUp.status, 'ELIGIBLE', 'Upward increase after APPROVED must require re-approval');
  assert.equal(commUp.requiresReapproval, true);
  assert.equal(commUp.remainingPayableAmount, 0);

  // Re-approve and pay full 300 SAR
  await repo.approveCommissionRecord({ commissionRecordId: commUp.id });
  const payFull = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: commUp.id, amount: 300 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
  });
  assert.equal(payFull.success, true);

  // Scenario 15a: Amend reservation DOWNWARD back to 2 nights (2,000 SAR -> 200 SAR) after PAID 300 -> CLAWBACK_DUE = 100 SAR!
  const amendDown = await repo.amendCustomerReservation({
    reservationId: resUp.id,
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    leadGuestName: 'ضيف اختبار العمولات',
    notes: 'تعديل تقليص ليلة واحدة',
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        sellRatePerNight: 1000,
        mealPlan: 'إفطار بوفيه',
        guestNames: ['ضيف اختبار العمولات'],
      },
    ],
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    reason: 'تقليص ليلة واحدة بعد تعديل العميل',
    idempotencyKey: 'IDEMP-TEST-AMEND-DOWN-1',
  });
  assert.equal(amendDown.success, true, amendDown.messageAr);
  commUp = repo.getCommissionRecords().find((c) => c.id === commUp.id)!;
  assert.equal(commUp.status, 'CLAWBACK_DUE');
  assert.equal(commUp.currentApprovedAmount, 200);
  assert.equal(commUp.paidAmount, 300, 'Historical paidAmount must never be overwritten');
  assert.equal(commUp.clawbackDueAmount, 100);

  // Scenario 15b: Supply cost amendment on a margin-based commission after PAID
  const costRepo = await createFreshRepo();
  await costRepo.upsertCommissionRule({
    code: 'CRUL-MRG-25',
    nameAr: 'عمولة 25% من الهامش',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_GROSS_MARGIN',
    ratePercent: 25,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
  });
  await costRepo.switchActiveUser('USR-02', DEFAULT_PIN);
  const resMrg = await createStandardContractReservation(costRepo, {
    sellRatePerNight: 1500, // 3,000 sell
    taxesAndFeesAmount: 0,
  });
  await costRepo.switchActiveUser('USR-01', DEFAULT_PIN);
  const initialMargin = resMrg.totalSellAmount - resMrg.totalSupplyCost;
  let commMrg = costRepo.getCommissionRecords().find((c) => c.reservationId === resMrg.id)!;
  assert.equal(commMrg.currentApprovedAmount, Math.round(initialMargin * 25) / 100);
  await costRepo.approveCommissionRecord({ commissionRecordId: commMrg.id });
  await costRepo.payCommissionRecords({
    allocations: [{ commissionRecordId: commMrg.id, amount: commMrg.currentApprovedAmount }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
  });

  // Increase supply cost by 400 SAR -> gross margin drops by 400 -> 25% commission drops by 100 SAR -> CLAWBACK_DUE = 100!
  const costAmend = await costRepo.amendReservationCost({
    reservationId: resMrg.id,
    newSupplyCost: resMrg.totalSupplyCost + 400,
    reason: 'تعديل تكلفة التوريد الفندقي بعد فاتورة المورد النهائية',
  });
  assert.equal(costAmend.success, true, costAmend.messageAr);
  commMrg = costRepo.getCommissionRecords().find((c) => c.id === commMrg.id)!;
  assert.equal(commMrg.status, 'CLAWBACK_DUE');
  assert.equal(commMrg.clawbackDueAmount, 100);
});

test('Scenarios 16, 17 & 18: Cancellation/No-Show default & penalty rules, Cash Clawback Collection (COMMISSION_CLAWBACK_IN), and Non-Cash Clawback Offset (ZERO cash movements)', async () => {
  const repo = await createFreshRepo();
  await repo.upsertCommissionRule({
    code: 'CRUL-CXL-DEF',
    nameAr: 'عمولة 10% تلغى مع الإلغاء',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 10,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    allowOnCancellationPenalty: false,
    effectiveFrom: '2026-01-01',
  });

  // 16a: Paid commission + reservation cancellation -> CLAWBACK_DUE = full paidAmount (200 SAR)
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const resPaidCancel = await createStandardContractReservation(repo, {
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
  });
  // Also create a second reservation for the SAME employee (USR-02) to test Non-Cash Clawback Offset later!
  const resSubsequent = await createStandardContractReservation(repo, {
    checkIn: '2027-06-15',
    checkOut: '2027-06-17',
    sellRatePerNight: 1500, // 3,000 sell -> 300 SAR commission
    taxesAndFeesAmount: 0,
  });

  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const commPaidCancel = repo
    .getCommissionRecords()
    .find((c) => c.reservationId === resPaidCancel.id)!;
  const commSubsequent = repo
    .getCommissionRecords()
    .find((c) => c.reservationId === resSubsequent.id)!;

  await repo.approveCommissionRecord({ commissionRecordId: commPaidCancel.id });
  await repo.approveCommissionRecord({ commissionRecordId: commSubsequent.id });

  const payRes = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: commPaidCancel.id, amount: 200 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
  });
  assert.equal(payRes.success, true);

  // Cancel reservation resPaidCancel -> commPaidCancel becomes CLAWBACK_DUE (200 SAR)
  const cancelTx = await repo.executeReservationCancellationOrNoShow({
    reservationId: resPaidCancel.id,
    eventType: 'CANCELLATION',
    eventTimestampIso: '2027-06-08T10:00:00Z',
    reason: 'إلغاء الحجز من قبل العميل',
  });
  assert.equal(cancelTx.success, true, cancelTx.messageAr);

  let clawRec = repo.getCommissionRecords().find((c) => c.id === commPaidCancel.id)!;
  assert.equal(clawRec.status, 'CLAWBACK_DUE');
  assert.equal(clawRec.currentApprovedAmount, 0);
  assert.equal(clawRec.paidAmount, 200);
  assert.equal(clawRec.clawbackDueAmount, 200);

  // Scenario 17: Partial cash clawback collection (80 SAR) -> COMMISSION_CLAWBACK_IN (NOT a payout reversal!)
  const cashBeforeClb = repo
    .getSnapshot()
    .financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance;

  // Over-collection (> 200) MUST fail
  const overClb = await repo.collectCommissionClawback({
    commissionRecordId: clawRec.id,
    amount: 250,
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
    reason: 'محاولة تحصيل أعلى من المستحق',
  });
  assert.equal(overClb.success, false);

  const clbCash = await repo.collectCommissionClawback({
    commissionRecordId: clawRec.id,
    amount: 80,
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
    reason: 'تحصيل جزء نقدي من استرداد العمولة',
  });
  assert.equal(clbCash.success, true, clbCash.messageAr);
  assert.equal(clbCash.data!.cashMovement.movementType, 'COMMISSION_CLAWBACK_IN');
  assert.equal(clbCash.data!.cashMovement.linkedReversalOfMovementId, null);
  assert.equal(clbCash.data!.cashMovement.linkedCommissionRecordId, clawRec.id);
  assert.equal(clbCash.data!.updatedRecord.clawbackCollectedAmount, 80);
  assert.equal(clbCash.data!.updatedRecord.clawbackDueAmount, 120);
  assert.equal(clbCash.data!.updatedRecord.status, 'CLAWBACK_DUE');
  assert.equal(
    repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance,
    cashBeforeClb + 80
  );

  // Scenario 18: Non-Cash Clawback Offset of remaining 120 SAR against commSubsequent (300 SAR APPROVED) -> ZERO CashMovements!
  const movCountBeforeOffset = repo.getSnapshot().cashMovements.length;
  const cashBeforeOffset = repo
    .getSnapshot()
    .financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance;

  const offsetRes = await repo.applyCommissionClawbackOffset({
    sourceClawbackRecordIds: [clawRec.id],
    targetCommissionRecordId: commSubsequent.id,
    reason: 'مقاصّة رصيد الاسترداد المتبقي من العمولة اللاحقة للموظف نفسه',
  });
  assert.equal(offsetRes.success, true, offsetRes.messageAr);
  assert.equal(offsetRes.data!.totalOffsetAmount, 120);
  assert.equal(repo.getSnapshot().cashMovements.length, movCountBeforeOffset, 'Offset MUST create ZERO CashMovement');
  assert.equal(
    repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance,
    cashBeforeOffset
  );

  clawRec = repo.getCommissionRecords().find((c) => c.id === clawRec.id)!;
  const targetRec = repo.getCommissionRecords().find((c) => c.id === commSubsequent.id)!;
  assert.equal(clawRec.clawbackCollectedAmount, 80);
  assert.equal(clawRec.clawbackOffsetSettledAmount, 120);
  assert.equal(clawRec.clawbackDueAmount, 0);
  assert.equal(clawRec.status, 'CANCELLED');
  assert.equal(targetRec.clawbackOffsetAppliedAmount, 120);
  assert.equal(targetRec.remainingPayableAmount, 180);
  assert.equal(targetRec.status, 'APPROVED');

  // 16b: Custom rule allowOnCancellationPenalty = true computes ONLY on actually collected penalty (NOT original sell!)
  const penRepo = await createFreshRepo();
  await penRepo.upsertCommissionRule({
    code: 'CRUL-PEN-10',
    nameAr: 'عمولة 10% مسموحة على غرامة الإلغاء المحصلة فقط',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 10,
    eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
    allowOnCancellationPenalty: true,
    effectiveFrom: '2026-01-01',
  });
  await penRepo.switchActiveUser('USR-02', DEFAULT_PIN);
  const resNoShow = await createStandardContractReservation(penRepo, {
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    sellRatePerNight: 1000, // 2,000 sell -> original 200 SAR
    taxesAndFeesAmount: 0,
  });
  await penRepo.switchActiveUser('USR-01', DEFAULT_PIN);
  // Customer pays 500 SAR deposit, then NO_SHOW retains 500 SAR penalty -> 10% of 500 = 50 SAR (NOT 200!)
  await penRepo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: resNoShow.id,
    amount: 500,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'عربون عميل',
  });
  const noShowTx = await penRepo.executeReservationCancellationOrNoShow({
    reservationId: resNoShow.id,
    eventType: 'NO_SHOW',
    eventTimestampIso: '2027-06-10T18:00:00Z',
    reason: 'عدم حضور النزيل مع احتجاز الغرامة المحصلة',
  });
  assert.equal(noShowTx.success, true, noShowTx.messageAr);
  const penComm = penRepo.getCommissionRecords().find((c) => c.reservationId === resNoShow.id)!;
  const collectedPen = Math.min(
    noShowTx.data!.cancellationOutcome!.finalCustomerPenaltyAmount,
    noShowTx.data!.cancellationOutcome!.retainedFromCustomerAmount
  );
  assert.equal(penComm.currentApprovedAmount, Math.round(collectedPen * 10) / 100);
  assert.ok(penComm.currentApprovedAmount < 200, 'Must never compute on original cancelled sell value');
});

test('Scenario 19: Rule edits NEVER mutate historical snapshots & Partner deactivation is blocked when open obligations exist', async () => {
  const repo = await createFreshRepo();
  const partnerRes = await repo.upsertCommissionPartner({
    code: 'CPT-EXT-01',
    fullName: 'شركة الوساطة المتقدمة',
    partnerKind: 'EXTERNAL_BROKER',
    phone: '+966500112233',
    preferredCurrency: 'SAR',
  });
  assert.equal(partnerRes.success, true, partnerRes.messageAr);
  const partnerId = partnerRes.data!.id;

  const ruleRes = await repo.upsertCommissionRule({
    code: 'CRUL-PART-8',
    nameAr: 'عمولة شريك خارجي 8%',
    beneficiaryType: 'EXTERNAL_PARTNER',
    specificBeneficiaryId: partnerId,
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 8,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
  });
  assert.equal(ruleRes.success, true, ruleRes.messageAr);
  const ruleId = ruleRes.data!.id;

  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const res = await createStandardContractReservation(repo, {
    sellRatePerNight: 1000, // 2,000 -> 8% = 160 SAR
    taxesAndFeesAmount: 0,
    referringPartnerId: partnerId,
    referringPartnerType: 'EXTERNAL_PARTNER',
  });
  const commBefore = repo.getCommissionRecords().find((c) => c.reservationId === res.id)!;
  assert.equal(commBefore.currentApprovedAmount, 160);
  assert.equal(commBefore.calculationSnapshot.appliedRatePercent, 8);

  // Admin updates rule from 8% -> 15%
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const updRule = await repo.upsertCommissionRule({
    id: ruleId,
    code: 'CRUL-PART-8',
    nameAr: 'عمولة شريك خارجي محدثة 15%',
    beneficiaryType: 'EXTERNAL_PARTNER',
    specificBeneficiaryId: partnerId,
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 15,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
    expectedVersion: 1,
  });
  assert.equal(updRule.success, true, updRule.messageAr);

  // Historical snapshot & amount MUST remain 8% / 160 SAR!
  const commAfterRuleEdit = repo.getCommissionRecords().find((c) => c.id === commBefore.id)!;
  assert.equal(commAfterRuleEdit.calculationSnapshot.appliedRatePercent, 8);
  assert.equal(commAfterRuleEdit.currentApprovedAmount, 160);

  // Attempting to deactivate partner with active open commission -> BLOCKED
  const deactFail = await repo.upsertCommissionPartner({
    id: partnerId,
    fullName: 'شركة الوساطة المتقدمة',
    partnerKind: 'EXTERNAL_BROKER',
    phone: '+966500112233',
    preferredCurrency: 'SAR',
    isActive: false,
    expectedVersion: 1,
  });
  assert.equal(deactFail.success, false);
  assert.equal(deactFail.outcomeStatus, 'CONFLICT');
});

test('Scenario 20: Mid-transaction rollback, OCC conflict, Idempotency replay, Granular RBAC + Audit Trail, Financial Reconciliation & Legacy Snapshot Upgrade', async () => {
  // 20a: Legacy snapshot upgrade (missing commission* arrays & missing COMMISSION_* permissions)
  const legacySnapshot = createInitialSeedSnapshot() as IrmDatabaseSnapshot;
  const legacyContract = legacySnapshot.contracts.find((c) => c.id === 'CON-2026-01');
  if (legacyContract) {
    legacyContract.endDate = '2028-12-31';
  }
  delete legacySnapshot.commissionPartners;
  delete legacySnapshot.commissionRules;
  delete legacySnapshot.commissionRecords;
  delete legacySnapshot.commissionPayouts;
  delete legacySnapshot.commissionClawbackOffsets;
  delete legacySnapshot.commissionClawbackCollections;
  delete legacySnapshot.systemMigrationMetadata;
  for (const role of legacySnapshot.roles) {
    role.permissions = role.permissions.filter((p) => !p.startsWith('COMMISSION_'));
  }

  const repo = new IrmRepository(legacySnapshot);
  await repo.verifyPinAndLogin(DEFAULT_PIN, 'USR-01');
  assert.deepEqual(repo.getCommissionRecords(), []);
  assert.ok(repo.getSnapshot().roles.find((r) => r.id === 'ROLE-ADMIN')!.permissions.includes('COMMISSION_APPROVE'));
  assert.ok(repo.getSnapshot().roles.find((r) => r.id === 'ROLE-ACCOUNTANT')!.permissions.includes('COMMISSION_PAYOUT'));
  assert.equal(
    repo.getSnapshot().roles.find((r) => r.id === 'ROLE-ACCOUNTANT')!.permissions.includes('COMMISSION_APPROVE'),
    false
  );

  // Setup rule + eligible + approved commission
  await repo.upsertCommissionRule({
    code: 'CRUL-RESIL-10',
    nameAr: 'عمولة 10%',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    ratePercent: 10,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
  });
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const res = await createStandardContractReservation(repo, {
    sellRatePerNight: 1000,
    taxesAndFeesAmount: 0,
  });
  const comm = repo.getCommissionRecords().find((c) => c.reservationId === res.id)!;

  // 20b: RBAC denial checks + Audit Trail recording
  // Booking specialist (USR-02) CANNOT approve or pay
  const bookingApprove = await repo.approveCommissionRecord({ commissionRecordId: comm.id });
  assert.equal(bookingApprove.success, false);
  assert.equal(bookingApprove.errorCode, 'RBAC_DENIED');

  // Accountant (USR-03) CANNOT approve or manage rules or reverse
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const accApprove = await repo.approveCommissionRecord({ commissionRecordId: comm.id });
  assert.equal(accApprove.success, false);
  assert.equal(accApprove.errorCode, 'RBAC_DENIED');
  const denyLogs = repo
    .getSnapshot()
    .auditLogs.filter((a) => a.entityName === 'CommissionAccessControl' && a.actionType === 'COMMISSION');
  assert.ok(denyLogs.length >= 2, 'Denied RBAC attempts must be recorded in AuditLog');

  // Admin approves
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const appRes = await repo.approveCommissionRecord({ commissionRecordId: comm.id });
  assert.equal(appRes.success, true);

  // 20c: Simulated mid-transaction failure -> 100% atomic rollback!
  const snapBeforeFail = repo.getSnapshot();
  const cashAccBefore = snapBeforeFail.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!;
  const failedPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: comm.id, amount: 200 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
    idempotencyKey: 'IDEMP-ROLLBACK-PAY-01',
    simulatedFailure: 'LEDGER_WRITE_FAILURE',
  });
  assert.equal(failedPay.success, false);
  assert.equal(failedPay.rolledBack, true);
  assert.equal(
    repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance,
    cashAccBefore.currentBalance
  );
  assert.equal(repo.getCommissionPayouts().length, 0);
  assert.equal(repo.getCommissionRecords().find((c) => c.id === comm.id)!.status, 'APPROVED');
  assert.equal(repo.getCommissionRecords().find((c) => c.id === comm.id)!.paidAmount, 0);

  // 20d: OCC stale version rejection
  const staleOcc = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: comm.id, amount: 200 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
    expectedAccountVersion: (cashAccBefore.version ?? 1) + 99,
    idempotencyKey: 'IDEMP-OCC-PAY-01',
  });
  assert.equal(staleOcc.success, false);
  assert.equal(staleOcc.outcomeStatus, 'CONFLICT');

  // 20e: Successful payout + Idempotency Replay -> ZERO duplicate deduction!
  const okPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: comm.id, amount: 200 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
    expectedAccountVersion: cashAccBefore.version ?? 1,
    idempotencyKey: 'IDEMP-OK-PAY-01',
  });
  assert.equal(okPay.success, true, okPay.messageAr);

  const replayPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: comm.id, amount: 200 }],
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
    expectedAccountVersion: cashAccBefore.version ?? 1,
    idempotencyKey: 'IDEMP-OK-PAY-01',
  });
  assert.equal(replayPay.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(repo.getCommissionPayouts().length, 1);
  assert.equal(
    repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance,
    cashAccBefore.currentBalance - 200
  );

  // 20f: Full Financial Reconciliation Summary has ZERO discrepancies
  const finalSnap = repo.getSnapshot();
  const recon = buildFinancialReconciliationReportPure({
    state: finalSnap,
  });
  assert.equal(recon.isBalanced, true);
});
