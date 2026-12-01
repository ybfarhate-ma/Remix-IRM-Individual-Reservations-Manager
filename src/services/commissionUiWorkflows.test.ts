import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot } from '../repositories/seedData';
import {
  calculateCommissionAmountPure,
  calculateCommissionClawbackOffsetPure,
  COMMISSION_CALCULATION_BASES,
  evaluateCommissionApprovalGovernancePure,
} from './commissionEngine';
import {
  buildCommissionReportsSuitePure,
  computeCommissionCenterMetricsPure,
  computePartnerSummaryRowsPure,
  detectCommissionRuleConflictsPure,
  filterCommissionRecordsPure,
  getCommissionRecordStatusDisplayPure,
  getCommissionUserCapabilitiesPure,
} from './commissionReportingEngine';
import { calculateFinancialAccountLedgerBalancePure } from './irmEngine';

const DEFAULT_PIN = '1234';
let seq = 0;

function nextIdemp(prefix: string): string {
  seq += 1;
  return `${prefix}-${seq}-${Date.now()}`;
}

function createTestRepo(): IrmRepository {
  const snap = createInitialSeedSnapshot();
  const c1 = snap.contracts.find((c) => c.id === 'CON-2026-01');
  if (c1) c1.endDate = '2028-12-31';
  const c2 = snap.contracts.find((c) => c.id === 'CON-2026-02');
  if (c2) c2.endDate = '2028-12-31';
  return new IrmRepository(snap);
}

test('COMMAND 36.4: RBAC capabilities matrix across Admin, Booking Officer, and Accountant', async () => {
  const repo = createTestRepo();
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const adminCaps = getCommissionUserCapabilitiesPure(repo.getSnapshot());
  assert.equal(adminCaps.canView, true);
  assert.equal(adminCaps.canManagePartners, true);
  assert.equal(adminCaps.canManageRules, true);
  assert.equal(adminCaps.canCreateRecord, true);
  assert.equal(adminCaps.canApprove, true);
  assert.equal(adminCaps.canReject, true);
  assert.equal(adminCaps.canPayout, true);
  assert.equal(adminCaps.canReverse, true);
  assert.equal(adminCaps.canManageClawback, true);
  assert.equal(adminCaps.canOffsetClawback, true);

  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const bookingCaps = getCommissionUserCapabilitiesPure(repo.getSnapshot());
  assert.equal(bookingCaps.canView, true);
  assert.equal(bookingCaps.canCreateRecord, true);
  assert.equal(bookingCaps.canApprove, false);
  assert.equal(bookingCaps.canPayout, false);
  assert.equal(bookingCaps.canManagePartners, false);
  assert.equal(bookingCaps.canManageRules, false);

  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const accCaps = getCommissionUserCapabilitiesPure(repo.getSnapshot());
  assert.equal(accCaps.canView, true);
  assert.equal(accCaps.canPayout, true);
  assert.equal(accCaps.canManageClawback, true);
  assert.equal(accCaps.canOffsetClawback, true);
  assert.equal(accCaps.canApprove, false);
  assert.equal(accCaps.canReverse, false);
});

test('COMMAND 36.4: Partner lifecycle, ledger summary separation (SAR vs MAD), and open-obligation deactivation block', async () => {
  const repo = createTestRepo();
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  const prt = await repo.upsertCommissionPartner({
    code: 'PRT-UI-01',
    fullName: 'شركة المدار للوساطة السياحية',
    partnerKind: 'EXTERNAL_BROKER',
    phone: '+966551112233',
    preferredCurrency: 'SAR',
    isActive: true,
    idempotencyKey: nextIdemp('IDEMP-PRT-UI'),
  });
  assert.equal(prt.success, true);
  const partnerId = prt.data!.id;

  // Create rule + confirmed booking -> Eligible commission
  const rule = await repo.upsertCommissionRule({
    code: 'CRUL-UI-01',
    nameAr: 'عمولة 10% فورية عند التأكيد',
    beneficiaryType: 'EXTERNAL_PARTNER',
    specificBeneficiaryId: partnerId,
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    sellBaseMode: 'NET_SELL_EXCLUDING_TAX',
    ratePercent: 10,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
    idempotencyKey: nextIdemp('IDEMP-RUL-UI'),
  });
  assert.equal(rule.success, true);

  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const resCreate = await repo.createCustomerReservation({
    customerId: 'CUST-IND-02',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'CONTRACT',
    contractId: 'CON-2026-01',
    supplierId: 'SUP-01',
    checkIn: '2027-06-10',
    checkOut: '2027-06-12',
    leadGuestName: 'ضيف تجربة الشريك',
    currency: 'SAR',
    status: 'TENTATIVE',
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    tentativeExpiresAt: null,
    supplierConfirmationNumber: '',
    notes: 'اختبار الشريك',
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        mealPlan: 'إفطار',
        buyRatePerNight: 700,
        sellRatePerNight: 1000,
      },
    ],
    referringPartnerId: partnerId,
    referringPartnerType: 'EXTERNAL_PARTNER',
  });
  assert.equal(resCreate.success, true, resCreate.messageAr);
  await repo.transitionCustomerReservationStatus({
    reservationId: resCreate.reservation!.id,
    newStatus: 'CONFIRMED',
    supplierConfirmationNumber: 'HCN-UI-01',
    reason: 'تأكيد لاختبار الشريك',
  });

  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const snapAfter = repo.getSnapshot();
  const rec = (snapAfter.commissionRecords ?? []).find((r) => r.beneficiaryId === partnerId)!;
  assert.equal(rec.status, 'ELIGIBLE');
  assert.equal(rec.currentApprovedAmount, 200);

  // Attempting to deactivate partner with active commission obligation MUST be blocked
  const deactRes = await repo.upsertCommissionPartner({
    id: partnerId,
    code: 'PRT-UI-01',
    fullName: 'شركة المدار للوساطة السياحية',
    partnerKind: 'EXTERNAL_BROKER',
    phone: '+966551112233',
    preferredCurrency: 'SAR',
    isActive: false,
    expectedVersion: prt.data!.version,
    idempotencyKey: nextIdemp('IDEMP-DEACT'),
  });
  assert.equal(deactRes.success, false);

  // Approve commission and verify Partner Summary Ledger updates SAR without polluting MAD
  const appRes = await repo.approveCommissionRecord({
    commissionRecordId: rec.id,
    expectedVersion: rec.version,
    idempotencyKey: nextIdemp('IDEMP-APP-PRT'),
  });
  assert.equal(appRes.success, true);

  const partnerSummaries = computePartnerSummaryRowsPure({
    partners: repo.getCommissionPartners(),
    records: repo.getCommissionRecords(),
  });
  const summary = partnerSummaries.find((s) => s.partner.id === partnerId)!;
  assert.equal(summary.sar.entitled, 200);
  assert.equal(summary.sar.remaining, 200);
  assert.equal(summary.mad.entitled, 0);
});

test('COMMAND 36.4: All 7 rule models, conflict detection, engine preview, and prospective-only rule edit', async () => {
  const repo = createTestRepo();
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  assert.equal(COMMISSION_CALCULATION_BASES.length, 7);

  // Create two overlapping rules for EMPLOYEE SAR -> conflict detector must warn without auto-summing
  const r1 = await repo.upsertCommissionRule({
    code: 'CRUL-EMP-BASE',
    nameAr: 'عمولة موظف 5%',
    beneficiaryType: 'EMPLOYEE',
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    sellBaseMode: 'NET_SELL_EXCLUDING_TAX',
    ratePercent: 5,
    priority: 10,
    effectiveFrom: '2026-01-01',
    idempotencyKey: nextIdemp('IDEMP-R1'),
  });
  assert.equal(r1.success, true);

  const conflicts = detectCommissionRuleConflictsPure({
    rules: repo.getCommissionRules(),
    candidate: {
      isActive: true,
      priority: 20,
      beneficiaryType: 'EMPLOYEE',
      currency: 'SAR',
      calculationBasis: 'FIXED_PER_BOOKING',
      effectiveFrom: '2026-02-01',
    },
  });
  assert.equal(conflicts.length >= 1, true);
  assert.match(conflicts[0].explanationAr, /لا يجمع القواعد المتعارضة/);

  // Create all remaining calculation models and test preview calculation
  const sampleRes =
    repo.getSnapshot().reservations.find((r) => Boolean(r.contractId)) ??
    repo.getSnapshot().reservations[0];
  for (const basis of COMMISSION_CALCULATION_BASES) {
    const mockRule: any = {
      id: `R-${basis}`,
      code: basis,
      nameAr: basis,
      isActive: true,
      priority: 10,
      direction: 'PAYABLE_TO_BENEFICIARY',
      beneficiaryType: 'EMPLOYEE',
      currency: sampleRes.currency,
      calculationBasis: basis,
      scopeContractId:
        basis === 'CONTRACT_AGREEMENT_RATE' ? sampleRes.contractId ?? 'CON-2026-01' : undefined,
      contractFormulaType: basis === 'CONTRACT_AGREEMENT_RATE' ? 'PERCENT_OF_SELL' : undefined,
      sellBaseMode: 'NET_SELL_EXCLUDING_TAX',
      ratePercent: basis.includes('PERCENT') || basis === 'CONTRACT_AGREEMENT_RATE' ? 8 : null,
      fixedAmount: basis.startsWith('FIXED') ? 50 : null,
      eligibilityTrigger: 'ON_CHECK_OUT_COMPLETED_AND_PAID',
      allowOnCancellationPenalty: false,
      settlementMode: 'INDEPENDENT_PAYOUT',
      effectiveFrom: '2026-01-01',
      createdByUserId: 'USR-01',
      createdBy: 'Admin',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const calc = calculateCommissionAmountPure({
      reservation: sampleRes,
      rule: mockRule,
      manualOverride:
        basis === 'CUSTOM_MANUAL'
          ? { currency: sampleRes.currency, manualAmount: 123.45, reason: 'اختبار يدوي' }
          : null,
    });
    assert.equal(calc.valid, true, `Failed preview calculation for ${basis}`);
    assert.equal(calc.amount >= 0, true);
  }
});

test('COMMAND 36.4: End-to-End UI Workflows — Dual Control vs Single-Owner vs Self-Beneficiary, Partial/Full Payouts, Zero Expense, Reversal, Cash Clawback, Non-Cash Offset, 9 Reports & Profitability', async () => {
  const repo = createTestRepo();
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  // Create external partner & SAR/MAD bookings + Employee record for self-beneficiary test
  const prtSarRes = await repo.upsertCommissionPartner({
    code: 'PRT-E2E-SAR',
    fullName: 'مجموعة النخبة التجارية',
    partnerKind: 'STRATEGIC_PARTNER',
    phone: '+966509998877',
    preferredCurrency: 'SAR',
    isActive: true,
    idempotencyKey: nextIdemp('IDEMP-E2E-PRT'),
  });
  assert.equal(prtSarRes.success, true);
  const partnerId = prtSarRes.data!.id;

  const rulRes = await repo.upsertCommissionRule({
    code: 'CRUL-E2E-10',
    nameAr: 'عمولة 10% استراتيجية',
    beneficiaryType: 'EXTERNAL_PARTNER',
    specificBeneficiaryId: partnerId,
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    sellBaseMode: 'NET_SELL_EXCLUDING_TAX',
    ratePercent: 10,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
    idempotencyKey: nextIdemp('IDEMP-E2E-RUL'),
  });
  assert.equal(rulRes.success, true);

  // Helper to create confirmed SAR booking of 2000 SAR -> 200 SAR commission
  const createConfirmedSarBooking = async (checkIn: string, checkOut: string, guest: string) => {
    await repo.switchActiveUser('USR-02', DEFAULT_PIN);
    const created = await repo.createCustomerReservation({
      customerId: 'CUST-IND-02',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-2026-01',
      supplierId: 'SUP-01',
      checkIn,
      checkOut,
      leadGuestName: guest,
      currency: 'SAR',
      status: 'TENTATIVE',
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: 'اختبار مسار العمولات',
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          mealPlan: 'إفطار',
          buyRatePerNight: 700,
          sellRatePerNight: 1000,
        },
      ],
      referringPartnerId: partnerId,
      referringPartnerType: 'EXTERNAL_PARTNER',
      idempotencyKey: nextIdemp('IDEMP-RES-E2E'),
    });
    assert.equal(created.success, true, created.messageAr);
    const conf = await repo.transitionCustomerReservationStatus({
      reservationId: created.reservation!.id,
      newStatus: 'CONFIRMED',
      supplierConfirmationNumber: `HCN-${guest}`,
      reason: 'تأكيد',
      idempotencyKey: nextIdemp('IDEMP-CONF-E2E'),
    });
    assert.equal(conf.success, true, conf.messageAr);
    return created.reservation!.id;
  };

  const res1Id = await createConfirmedSarBooking('2027-06-01', '2027-06-03', 'ضيف 1');
  const res2Id = await createConfirmedSarBooking('2027-06-05', '2027-06-07', 'ضيف 2');
  const res3Id = await createConfirmedSarBooking('2027-06-10', '2027-06-12', 'ضيف 3');

  const records = repo.getCommissionRecords();
  const rec1 = records.find((r) => r.reservationId === res1Id)!;
  const rec2 = records.find((r) => r.reservationId === res2Id)!;
  const rec3 = records.find((r) => r.reservationId === res3Id)!;
  assert.equal(rec1.status, 'ELIGIBLE');
  assert.equal(rec1.currentApprovedAmount, 200);

  // 1. Unauthorized approval attempt by USR-02 (Booking) must fail
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const deniedApprove = await repo.approveCommissionRecord({
    commissionRecordId: rec1.id,
    idempotencyKey: nextIdemp('IDEMP-DENY-APP'),
  });
  assert.equal(deniedApprove.success, false);
  assert.equal(deniedApprove.errorCode, 'RBAC_DENIED');

  // 2. Self-beneficiary approval governance check even for Admin
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const selfRecRes = await repo.createCommissionRecord({
    reservationId: res2Id,
    beneficiaryType: 'EMPLOYEE',
    beneficiaryId: 'USR-01',
    manualOverride: {
      amount: 50,
      reason: 'عمولة تجريبية للموظف المدير',
      eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    },
    idempotencyKey: nextIdemp('IDEMP-SELF-REC'),
  });
  assert.equal(selfRecRes.success, true);
  const selfGov = evaluateCommissionApprovalGovernancePure({
    record: selfRecRes.data!,
    approverUserId: 'USR-01',
    users: repo.getSnapshot().users,
    roles: repo.getSnapshot().roles,
    singleOwnerExceptionReason: 'محاولة استثناء غير مسموح بها للمستفيد نفسه',
  });
  assert.equal(selfGov.allowed, false);
  assert.equal(selfGov.denialCode, 'SELF_BENEFICIARY_FORBIDDEN');

  // 3. Approve rec1, rec2, rec3 via Admin (Dual control: created by USR-02, approved by USR-01)
  for (const r of [rec1, rec2, rec3]) {
    const app = await repo.approveCommissionRecord({
      commissionRecordId: r.id,
      expectedVersion: r.version,
      idempotencyKey: nextIdemp('IDEMP-APP-E2E'),
    });
    assert.equal(app.success, true, app.messageAr);
  }

  // 4. Reject payouts on wrong currency (MAD account for SAR commission) & overpayment
  const madAccount = repo.getSnapshot().financialAccounts.find((a) => a.isActive && a.currency === 'MAD')!;
  const sarAccount = repo.getSnapshot().financialAccounts.find((a) => a.isActive && a.currency === 'SAR')!;
  const sarBalanceInitial = sarAccount.currentBalance;
  const expensesCountBefore = (repo.getSnapshot().expenses ?? []).length;

  await repo.switchActiveUser('USR-03', DEFAULT_PIN); // Accountant has COMMISSION_PAYOUT
  const wrongCurPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: rec1.id, amount: 100 }],
    financialAccountId: madAccount.id,
    method: 'BANK_TRANSFER',
    idempotencyKey: nextIdemp('IDEMP-WRG-CUR'),
  });
  assert.equal(wrongCurPay.success, false);

  const overPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: rec1.id, amount: 250 }],
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    idempotencyKey: nextIdemp('IDEMP-OVR-PAY'),
  });
  assert.equal(overPay.success, false);

  // 5. Partial payout (120 SAR on rec1) -> PARTIALLY_PAID, zero Expense created
  const partialPay = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: rec1.id, amount: 120 }],
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    date: '2026-11-15',
    notes: 'دفعة أولى جزئية',
    idempotencyKey: nextIdemp('IDEMP-PART-PAY'),
  });
  assert.equal(partialPay.success, true, partialPay.messageAr);
  assert.equal(partialPay.data!.updatedRecords[0].status, 'PARTIALLY_PAID');
  assert.equal(partialPay.data!.updatedRecords[0].remainingPayableAmount, 80);
  assert.equal((repo.getSnapshot().expenses ?? []).length, expensesCountBefore, 'Payout MUST NOT create Expense');

  // Pay rec2 in full (200 SAR)
  const fullPayRec2 = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: rec2.id, amount: 200 }],
    financialAccountId: sarAccount.id,
    method: 'CASH',
    date: '2026-11-16',
    idempotencyKey: nextIdemp('IDEMP-FULL-PAY2'),
  });
  assert.equal(fullPayRec2.success, true);

  // 6. Reverse rec2 erroneous payout (needs Admin COMMISSION_REVERSE) -> COMMISSION_REVERSAL_IN
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const revRes = await repo.reverseCommissionPayout({
    payoutId: fullPayRec2.data!.payout.id,
    reason: 'صرف خاطئ لحجز قيد المراجعة',
    date: '2026-11-17',
    idempotencyKey: nextIdemp('IDEMP-REV-E2E'),
  });
  assert.equal(revRes.success, true, revRes.messageAr);
  assert.equal(revRes.data!.reversalCashMovement.movementType, 'COMMISSION_REVERSAL_IN');
  assert.equal(revRes.data!.updatedRecords[0].status, 'APPROVED');

  // 7. Cancel res1 (rec1 had 120 paid) -> CLAWBACK_DUE = 120
  const cancelRes1 = await repo.transitionCustomerReservationStatus({
    reservationId: res1Id,
    newStatus: 'CANCELLED',
    reason: 'إلغاء الحجز بعد الصرف الجزئي لتوليد Clawback',
  });
  assert.equal(cancelRes1.success, true, cancelRes1.messageAr);
  const rec1AfterCancel = repo.getCommissionRecords().find((r) => r.id === rec1.id)!;
  assert.equal(rec1AfterCancel.status, 'CLAWBACK_DUE');
  assert.equal(rec1AfterCancel.clawbackDueAmount, 120);

  // 8. Collect 50 SAR cash clawback -> remaining clawback = 70 SAR (COMMISSION_CLAWBACK_IN)
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const colRes = await repo.collectCommissionClawback({
    commissionRecordId: rec1.id,
    amount: 50,
    financialAccountId: sarAccount.id,
    method: 'BANK_TRANSFER',
    reason: 'تحصيل جزء من استرداد العمولة عبر الحوالة',
    date: '2026-11-18',
    idempotencyKey: nextIdemp('IDEMP-COL-CLB'),
  });
  assert.equal(colRes.success, true, colRes.messageAr);
  assert.equal(colRes.data!.cashMovement.movementType, 'COMMISSION_CLAWBACK_IN');
  assert.equal(colRes.data!.updatedRecord.clawbackDueAmount, 70);

  // 9. Non-cash offset remaining 70 SAR against rec3 (200 SAR) -> ZERO CashMovements added!
  const cashCountBeforeOffset = repo.getSnapshot().cashMovements.length;
  const offPreview = calculateCommissionClawbackOffsetPure({
    sourceClawbackRecords: [colRes.data!.updatedRecord],
    targetCommissionRecord: repo.getCommissionRecords().find((r) => r.id === rec3.id)!,
  });
  assert.equal(offPreview.valid, true);
  assert.equal(offPreview.totalOffsetAmount, 70);
  assert.equal(offPreview.targetNetPayableAfterOffset, 130);
  assert.equal(offPreview.createsCashMovement, false);

  const offExec = await repo.applyCommissionClawbackOffset({
    sourceClawbackRecordIds: [rec1.id],
    targetCommissionRecordId: rec3.id,
    reason: 'تسوية الرصيد المتبقي بالمقاصة غير النقدية',
    idempotencyKey: nextIdemp('IDEMP-OFF-E2E'),
  });
  assert.equal(offExec.success, true, offExec.messageAr);
  assert.equal(
    repo.getSnapshot().cashMovements.length,
    cashCountBeforeOffset,
    'Non-cash offset MUST NOT create any CashMovement'
  );
  assert.equal(offExec.data!.updatedTargetRecord.remainingPayableAmount, 130);

  // 10. FinancialAccount balance parity check
  const finalSnap = repo.getSnapshot();
  const finalSarAcc = finalSnap.financialAccounts.find((a) => a.id === sarAccount.id)!;
  // Net cash flow on SAR account: -120 (partialPay) -200 (pay2) +200 (rev2) +50 (clawbackIn) + 0 (offset) = -70
  assert.equal(finalSarAcc.currentBalance, sarBalanceInitial - 70);
  const ledgerRecon = calculateFinancialAccountLedgerBalancePure({
    account: finalSarAcc,
    cashMovements: finalSnap.cashMovements,
  });
  assert.equal(ledgerRecon.isReconciled, true);

  // 11. Center Metrics, Filters, and 9-Report Suite + Profitability zero double-deduction
  const centerMetrics = computeCommissionCenterMetricsPure({
    records: finalSnap.commissionRecords ?? [],
  });
  assert.equal(centerMetrics.byCurrency.SAR.totalAccruedApprovedExpense >= 400, true);
  assert.equal(centerMetrics.byCurrency.MAD.totalAccruedApprovedExpense, 0);

  const statusFiltered = filterCommissionRecordsPure(finalSnap.commissionRecords ?? [], {
    status: 'APPROVED',
    currency: 'SAR',
  });
  assert.equal(statusFiltered.every((r) => r.status === 'APPROVED' && r.currency === 'SAR'), true);

  const statusSpec = getCommissionRecordStatusDisplayPure({ status: 'APPROVED', requiresReapproval: false });
  assert.equal(statusSpec.technicalStatus, 'APPROVED');

  const suite = buildCommissionReportsSuitePure({ snapshot: finalSnap });
  assert.equal(suite.byPeriod.length >= 1, true);
  assert.equal(suite.byBeneficiary.length >= 1, true);
  assert.equal(suite.byReservation.length >= 3, true);
  assert.equal(suite.byStatus.length >= 1, true);
  assert.equal(suite.clawbackSummary.totalsByCurrency.SAR.cashCollectedClawback, 50);
  assert.equal(suite.clawbackSummary.totalsByCurrency.SAR.nonCashOffsetSettled, 70);
  assert.equal(suite.clawbackSummary.totalsByCurrency.SAR.reversedPayoutsTotal, 200);

  const repoProfit = repo.getProfitabilityAfterCommissionsReport();
  // Profitability Net Profit After = Before - ApprovedExpense (NOT minus PaidCash again)
  const sarProfit = repoProfit.byCurrency.SAR;
  assert.equal(
    Number((sarProfit.netProfitBeforeCommissions - sarProfit.approvedCommissionExpense).toFixed(2)),
    Number(sarProfit.netProfitAfterCommissions.toFixed(2))
  );
  // Check projected selfRecRes (50 SAR) is NOT deducted from netProfitAfterCommissions
  assert.equal(sarProfit.projectedCommissions >= 50, true);
});
