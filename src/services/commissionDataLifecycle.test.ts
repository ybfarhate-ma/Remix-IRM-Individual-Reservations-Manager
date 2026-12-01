import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository, irmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot, type IrmDatabaseSnapshot } from '../repositories/seedData';
import {
  evaluateArchiveEligibilityPure,
  evaluateRestoreEligibilityPure,
  listArchivableCandidatesPure,
} from './archiveEngine';
import {
  BackupFormatEngine,
  validateCommissionSnapshotIntegrityPure,
} from './backupFormatEngine';
import { RestoreService } from './restoreService';
import { calculateFinancialAccountLedgerBalancePure } from './irmEngine';
import type { CommissionRecord, FinancialAccount } from '../types/irm';

const DEFAULT_PIN = '1234';
let seqCounter = 0;

function nextKey(prefix: string): string {
  seqCounter += 1;
  return `${prefix}-${seqCounter}-${Date.now()}`;
}

function createCleanRepo(): IrmRepository {
  const snap = createInitialSeedSnapshot();
  const c1 = snap.contracts.find((c) => c.id === 'CON-2026-01');
  if (c1) {
    c1.endDate = '2028-12-31';
  }
  return new IrmRepository(snap);
}

/**
 * Helper: Builds a rich, multi-currency, multi-state Commission scenario inside a real IrmRepository:
 * - External partner (PRT-1) + Commission rule (RUL-1, 10% SAR, ON_BOOKING_CONFIRMED)
 * - Completed + Paid reservation A -> Approved + Fully Paid commission (REC-PAID)
 * - Reservation B -> Approved + Unpaid commission (REC-UNPAID)
 * - Reservation C -> Paid 300, then amended down -> CLAWBACK_DUE 100 -> Partially/Not yet collected (REC-CLAWBACK-OPEN)
 * - Reservation D -> Paid 300, amended down -> CLAWBACK_DUE 100 -> Settled via CASH collection (COMMISSION_CLAWBACK_IN) (REC-CLAWBACK-COLLECTED)
 * - Reservation E + F -> Paid 300 amended down (CLAWBACK 100) settled via NON-CASH OFFSET against REC-TARGET (200 -> net paid 100)
 * - Reversed payout reservation G -> Paid then reversed via COMMISSION_REVERSAL_IN -> REVERSED (REC-REVERSED)
 */
async function buildFullCommissionLifecycleRepo(): Promise<{
  repo: IrmRepository;
  partnerId: string;
  ruleId: string;
  paidRecId: string;
  unpaidRecId: string;
  openClawbackRecId: string;
  collectedClawbackRecId: string;
  offsetSourceRecId: string;
  offsetTargetRecId: string;
  reversedRecId: string;
  payoutId: string;
  reversedPayoutId: string;
  clawbackCollectionId: string;
}> {
  const repo = createCleanRepo();
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  const partnerRes = await repo.upsertCommissionPartner({
    code: 'PRT-C36-01',
    fullName: 'مؤسسة الرواد للوساطة الفندقية',
    tradeName: 'الرواد للوساطة',
    partnerKind: 'EXTERNAL_BROKER',
    phone: '+966501112233',
    preferredCurrency: 'SAR',
    isActive: true,
    idempotencyKey: nextKey('IDEMP-PRT'),
  });
  assert.equal(partnerRes.success, true, partnerRes.messageAr);
  const partnerId = partnerRes.data!.id;

  const ruleRes = await repo.upsertCommissionRule({
    code: 'CRUL-C36-10',
    nameAr: 'عمولة وساطة خارجية 10% فورية عند التأكيد',
    beneficiaryType: 'EXTERNAL_PARTNER',
    specificBeneficiaryId: partnerId,
    currency: 'SAR',
    calculationBasis: 'PERCENT_OF_SELL',
    sellBaseMode: 'NET_SELL_EXCLUDING_TAX',
    ratePercent: 10,
    eligibilityTrigger: 'ON_BOOKING_CONFIRMED',
    effectiveFrom: '2026-01-01',
    idempotencyKey: nextKey('IDEMP-RUL'),
  });
  assert.equal(ruleRes.success, true, ruleRes.messageAr);
  const ruleId = ruleRes.data!.id;

  const createBookingForPartner = async (checkIn: string, checkOut: string, sellPerNight = 1000) => {
    await repo.switchActiveUser('USR-02', DEFAULT_PIN);
    const created = await repo.createCustomerReservation({
      customerId: 'CUST-IND-02',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-2026-01',
      supplierId: 'SUP-01',
      checkIn,
      checkOut,
      leadGuestName: `نزيل أرشفة العمولات ${checkIn}`,
      currency: 'SAR',
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      tentativeExpiresAt: null,
      supplierConfirmationNumber: `HCN-${checkIn}`,
      notes: 'اختبار دورة حياة العمولات 36.3',
      referringPartnerId: partnerId,
      referringPartnerType: 'EXTERNAL_PARTNER',
      idempotencyKey: nextKey('IDEMP-RES'),
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          buyRatePerNight: 650,
          sellRatePerNight: sellPerNight,
          mealPlan: 'إفطار',
        },
      ],
    });
    assert.equal(created.success, true, created.messageAr);
    const res = created.reservation!;
    const comm = repo.getCommissionRecords().find((c) => c.reservationId === res.id)!;
    assert.ok(comm, 'Expected commission record to be generated');
    return { res, comm };
  };

  // A) Paid & settled commission (2 nights * 1000 = 2000 -> 200 SAR)
  const { res: resPaid, comm: cPaid } = await createBookingForPartner('2027-07-01', '2027-07-03');
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const appPaid = await repo.approveCommissionRecord({
    commissionRecordId: cPaid.id,
    approvalNotes: 'اعتماد عمولة مكتملة للنسخ والأرشفة',
    idempotencyKey: nextKey('IDEMP-APP'),
  });
  assert.equal(appPaid.success, true, appPaid.messageAr);

  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const pay1 = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: cPaid.id, amount: 200 }],
    financialAccountId: 'ACC-BANK-SAR',
    method: 'BANK_TRANSFER',
    notes: 'صرف عمولة مكتملة',
    idempotencyKey: nextKey('IDEMP-PAYCOM'),
  });
  assert.equal(pay1.success, true, pay1.messageAr);
  const payoutId = pay1.data!.payout.id;

  // Close reservation A cleanly too
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  await repo.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-IND-02',
    reservationId: resPaid.id,
    amount: resPaid.totalSellAmount,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'تحصيل الحجز A',
    idempotencyKey: nextKey('IDEMP-CUSTPAY'),
  });
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  await repo.updateOperationalStatus(resPaid.id, 'CHECKED_OUT');

  // B) Unpaid approved commission (200 SAR)
  const { comm: cUnpaid } = await createBookingForPartner('2027-07-04', '2027-07-06');
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  assert.equal(
    (await repo.approveCommissionRecord({ commissionRecordId: cUnpaid.id, idempotencyKey: nextKey('IDEMP-APP') })).success,
    true
  );

  // C) Open CLAWBACK_DUE commission (3 nights = 300 paid -> amend to 2 nights = 200 -> clawbackDue = 100)
  const { res: resOpenCb, comm: cOpenCb } = await createBookingForPartner('2027-07-07', '2027-07-10');
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  assert.equal(
    (await repo.approveCommissionRecord({ commissionRecordId: cOpenCb.id, idempotencyKey: nextKey('IDEMP-APP') })).success,
    true
  );
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  assert.equal(
    (
      await repo.payCommissionRecords({
        allocations: [{ commissionRecordId: cOpenCb.id, amount: 300 }],
        financialAccountId: 'ACC-CASH-SAR',
        method: 'CASH',
        idempotencyKey: nextKey('IDEMP-PAYCOM'),
      })
    ).success,
    true
  );
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  const amendOpenCb = await repo.amendCustomerReservation({
    reservationId: resOpenCb.id,
    checkIn: '2027-07-07',
    checkOut: '2027-07-09',
    leadGuestName: resOpenCb.leadGuestName,
    notes: 'تخفيض ليلة',
    rooms: [
      {
        roomTypeId: 'RM-MKH-DBL',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        sellRatePerNight: 1000,
        mealPlan: 'إفطار',
        guestNames: [resOpenCb.leadGuestName],
      },
    ],
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    reason: 'تعديل لإنشاء Clawback مفتوح',
    idempotencyKey: nextKey('IDEMP-AMEND'),
  });
  assert.equal(amendOpenCb.success, true, amendOpenCb.messageAr);

  // D) CLAWBACK_DUE settled via Cash Collection (COMMISSION_CLAWBACK_IN)
  const { res: resColCb, comm: cColCb } = await createBookingForPartner('2027-07-11', '2027-07-14');
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  assert.equal(
    (await repo.approveCommissionRecord({ commissionRecordId: cColCb.id, idempotencyKey: nextKey('IDEMP-APP') })).success,
    true
  );
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  assert.equal(
    (
      await repo.payCommissionRecords({
        allocations: [{ commissionRecordId: cColCb.id, amount: 300 }],
        financialAccountId: 'ACC-CASH-SAR',
        method: 'CASH',
        idempotencyKey: nextKey('IDEMP-PAYCOM'),
      })
    ).success,
    true
  );
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  assert.equal(
    (
      await repo.amendCustomerReservation({
        reservationId: resColCb.id,
        checkIn: '2027-07-11',
        checkOut: '2027-07-13',
        leadGuestName: resColCb.leadGuestName,
        notes: 'تخفيض ليلة للتحصيل النقدي',
        rooms: [
          {
            roomTypeId: 'RM-MKH-DBL',
            roomsCount: 1,
            adultsCount: 2,
            childrenCount: 0,
            sellRatePerNight: 1000,
            mealPlan: 'إفطار',
            guestNames: [resColCb.leadGuestName],
          },
        ],
        extraServicesAmount: 0,
        taxesAndFeesAmount: 0,
        discountAmount: 0,
        reason: 'تعديل ثم تحصيل استرداد نقدي',
        idempotencyKey: nextKey('IDEMP-AMEND'),
      })
    ).success,
    true
  );
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const colRes = await repo.collectCommissionClawback({
    commissionRecordId: cColCb.id,
    amount: 100,
    financialAccountId: 'ACC-CASH-SAR',
    method: 'CASH',
    reason: 'استرداد نقدي كامل للعمولة الزائدة',
    idempotencyKey: nextKey('IDEMP-CBCOL'),
  });
  assert.equal(colRes.success, true, colRes.messageAr);
  const clawbackCollectionId = colRes.data!.collection.id;

  // E & F) CLAWBACK_DUE settled via Non-Cash Offset against Target Commission (paid 100 cash after 100 offset)
  const { res: resOffSrc, comm: cOffSrc } = await createBookingForPartner('2027-07-15', '2027-07-18');
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  assert.equal(
    (await repo.approveCommissionRecord({ commissionRecordId: cOffSrc.id, idempotencyKey: nextKey('IDEMP-APP') })).success,
    true
  );
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  assert.equal(
    (
      await repo.payCommissionRecords({
        allocations: [{ commissionRecordId: cOffSrc.id, amount: 300 }],
        financialAccountId: 'ACC-BANK-SAR',
        method: 'BANK_TRANSFER',
        idempotencyKey: nextKey('IDEMP-PAYCOM'),
      })
    ).success,
    true
  );
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  assert.equal(
    (
      await repo.amendCustomerReservation({
        reservationId: resOffSrc.id,
        checkIn: '2027-07-15',
        checkOut: '2027-07-17',
        leadGuestName: resOffSrc.leadGuestName,
        notes: 'تخفيض ليلة للمقاصة',
        rooms: [
          {
            roomTypeId: 'RM-MKH-DBL',
            roomsCount: 1,
            adultsCount: 2,
            childrenCount: 0,
            sellRatePerNight: 1000,
            mealPlan: 'إفطار',
            guestNames: [resOffSrc.leadGuestName],
          },
        ],
        extraServicesAmount: 0,
        taxesAndFeesAmount: 0,
        discountAmount: 0,
        reason: 'تعديل للمقاصة غير النقدية',
        idempotencyKey: nextKey('IDEMP-AMEND'),
      })
    ).success,
    true
  );

  const { comm: cOffTgt } = await createBookingForPartner('2027-07-19', '2027-07-21'); // 200 SAR
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  assert.equal(
    (await repo.approveCommissionRecord({ commissionRecordId: cOffTgt.id, idempotencyKey: nextKey('IDEMP-APP') })).success,
    true
  );
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const offsetRes = await repo.applyCommissionClawbackOffset({
    targetCommissionRecordId: cOffTgt.id,
    sourceClawbackRecordIds: [cOffSrc.id],
    reason: 'مقاصة غير نقدية بين عمولتين لنفس الشريك',
    idempotencyKey: nextKey('IDEMP-OFFSET'),
  });
  assert.equal(offsetRes.success, true, offsetRes.messageAr);
  // Pay remaining 100 SAR of cOffTgt
  assert.equal(
    (
      await repo.payCommissionRecords({
        allocations: [{ commissionRecordId: cOffTgt.id, amount: 100 }],
        financialAccountId: 'ACC-BANK-SAR',
        method: 'BANK_TRANSFER',
        idempotencyKey: nextKey('IDEMP-PAYCOM'),
      })
    ).success,
    true
  );

  // G) Payout + Reversal (COMMISSION_REVERSAL_IN)
  const { comm: cRev } = await createBookingForPartner('2027-07-22', '2027-07-24');
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  assert.equal(
    (await repo.approveCommissionRecord({ commissionRecordId: cRev.id, idempotencyKey: nextKey('IDEMP-APP') })).success,
    true
  );
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  const payToReverse = await repo.payCommissionRecords({
    allocations: [{ commissionRecordId: cRev.id, amount: 200 }],
    financialAccountId: 'ACC-BANK-SAR',
    method: 'BANK_TRANSFER',
    idempotencyKey: nextKey('IDEMP-PAYCOM'),
  });
  assert.equal(payToReverse.success, true, payToReverse.messageAr);
  const reversedPayoutId = payToReverse.data!.payout.id;

  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  const revOutcome = await repo.reverseCommissionPayout({
    payoutId: reversedPayoutId,
    reason: 'عكس صرف خاطئ لاختبار العكس والأرشفة',
    idempotencyKey: nextKey('IDEMP-REVPAY'),
  });
  assert.equal(revOutcome.success, true, revOutcome.messageAr);
  // Mark reversed payout's underlying commission cancelled or check its status
  const cRevUpdated = repo.getCommissionRecords().find((r) => r.id === cRev.id)!;
  if (cRevUpdated.status === 'APPROVED') {
    await repo.cancelCommissionRecord({
      commissionRecordId: cRevUpdated.id,
      reason: 'إلغاء العمولة بعد عكس الصرف لإغلاقها',
      idempotencyKey: nextKey('IDEMP-CANCOM'),
    });
  }

  return {
    repo,
    partnerId,
    ruleId,
    paidRecId: cPaid.id,
    unpaidRecId: cUnpaid.id,
    openClawbackRecId: cOpenCb.id,
    collectedClawbackRecId: cColCb.id,
    offsetSourceRecId: cOffSrc.id,
    offsetTargetRecId: cOffTgt.id,
    reversedRecId: cRev.id,
    payoutId,
    reversedPayoutId,
    clawbackCollectionId,
  };
}

// ============================================================================
// TESTS 1–5: Archive Eligibility Rules for Commission Records, Partners & Rules
// ============================================================================
test('COMMAND 36.3 (1–5): Commission archiving eligibility — allow settled, block unpaid, open clawback (even if PAID), incomplete links, open partner, active/linked rule', async () => {
  const ctx = await buildFullCommissionLifecycleRepo();
  const { repo } = ctx;
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  // Test 1: Financially settled PAID commission IS eligible and archives without deleting CashMovements
  const evalPaid = repo.previewArchiveEligibility('COMMISSION_RECORD', ctx.paidRecId);
  assert.equal(evalPaid.eligible, true, evalPaid.reasonAr);

  const cashCountBefore = repo.getSnapshot().cashMovements.length;
  const payoutsCountBefore = (repo.getSnapshot().commissionPayouts || []).length;
  const arcPaid = await repo.archiveSingleRecord({
    entityType: 'COMMISSION_RECORD',
    entityId: ctx.paidRecId,
    reason: 'أرشفة عمولة مدفوعة ومكتملة مالياً بنجاح',
    idempotencyKey: nextKey('IDEMP-ARC-PAID'),
  });
  assert.equal(arcPaid.success, true, arcPaid.messageAr);
  assert.equal(repo.getSnapshot().cashMovements.length, cashCountBefore);
  assert.equal((repo.getSnapshot().commissionPayouts || []).length, payoutsCountBefore);

  // Test 2: Unpaid APPROVED commission MUST be blocked
  const evalUnpaid = repo.previewArchiveEligibility('COMMISSION_RECORD', ctx.unpaidRecId);
  assert.equal(evalUnpaid.eligible, false);
  assert.equal(evalUnpaid.blockingCode, 'COMMISSION_UNPAID_BALANCE');
  const arcUnpaid = await repo.archiveSingleRecord({
    entityType: 'COMMISSION_RECORD',
    entityId: ctx.unpaidRecId,
    reason: 'محاولة أرشفة عمولة غير مصروفة',
    idempotencyKey: nextKey('IDEMP-ARC-UNPAID'),
  });
  assert.equal(arcUnpaid.success, false);
  assert.equal(arcUnpaid.errorCode, 'COMMISSION_UNPAID_BALANCE');

  // Test 3a: Open CLAWBACK_DUE commission MUST be blocked
  const evalClawback = repo.previewArchiveEligibility('COMMISSION_RECORD', ctx.openClawbackRecId);
  assert.equal(evalClawback.eligible, false);
  assert.equal(evalClawback.blockingCode, 'COMMISSION_OPEN_CLAWBACK');
  const arcClawback = await repo.archiveSingleRecord({
    entityType: 'COMMISSION_RECORD',
    entityId: ctx.openClawbackRecId,
    reason: 'محاولة أرشفة عمولة عليها Clawback',
  });
  assert.equal(arcClawback.success, false);

  // Test 3b: Even if status === 'PAID', open clawbackDueAmount > 0 MUST STILL block archiving!
  const snapBadPaid = structuredClone(repo.getSnapshot());
  const targetRec = snapBadPaid.commissionRecords!.find((r) => r.id === ctx.collectedClawbackRecId)!;
  targetRec.status = 'PAID';
  targetRec.clawbackDueAmount = 50; // synthetic unresolved clawback on PAID record
  const evalPaidWithClawback = evaluateArchiveEligibilityPure(
    snapBadPaid,
    'COMMISSION_RECORD',
    ctx.collectedClawbackRecId
  );
  assert.equal(evalPaidWithClawback.eligible, false);
  assert.equal(evalPaidWithClawback.blockingCode, 'COMMISSION_OPEN_CLAWBACK');

  // Test 3c: Incomplete settlement link (e.g. missing CashMovement for payout) MUST block archiving
  const snapBrokenLink = structuredClone(repo.getSnapshot());
  snapBrokenLink.cashMovements = snapBrokenLink.cashMovements.filter(
    (m) => m.linkedCommissionPayoutId !== ctx.reversedPayoutId
  );
  const evalIncomplete = evaluateArchiveEligibilityPure(
    snapBrokenLink,
    'COMMISSION_RECORD',
    ctx.reversedRecId
  );
  assert.equal(evalIncomplete.eligible, false);
  assert.equal(evalIncomplete.blockingCode, 'COMMISSION_INCOMPLETE_SETTLEMENT');

  // Test 4: Partner with active status or open obligations MUST be blocked
  const evalPartnerActive = repo.previewArchiveEligibility('COMMISSION_PARTNER', ctx.partnerId);
  assert.equal(evalPartnerActive.eligible, false);
  assert.equal(evalPartnerActive.blockingCode, 'ENTITY_STILL_ACTIVE');

  // Inactive partner with open obligations (cUnpaid & cOpenCb still open) -> STILL blocked!
  const snapInactivePartner = structuredClone(repo.getSnapshot());
  snapInactivePartner.commissionPartners!.find((p) => p.id === ctx.partnerId)!.isActive = false;
  const evalPartnerOpenObl = evaluateArchiveEligibilityPure(
    snapInactivePartner,
    'COMMISSION_PARTNER',
    ctx.partnerId
  );
  assert.equal(evalPartnerOpenObl.eligible, false);
  assert.equal(evalPartnerOpenObl.blockingCode, 'COMMISSION_OPEN_PARTNER_OBLIGATIONS');

  // Test 5: Active rule OR inactive rule still linked to open commission records MUST be blocked
  const evalRuleActive = repo.previewArchiveEligibility('COMMISSION_RULE', ctx.ruleId);
  assert.equal(evalRuleActive.eligible, false);
  assert.equal(evalRuleActive.blockingCode, 'COMMISSION_RULE_ACTIVE_OR_LINKED');

  const snapInactiveRule = structuredClone(repo.getSnapshot());
  const rCopy = snapInactiveRule.commissionRules!.find((r) => r.id === ctx.ruleId)!;
  rCopy.isActive = false;
  rCopy.effectiveTo = '2026-12-31';
  const evalRuleLinked = evaluateArchiveEligibilityPure(
    snapInactiveRule,
    'COMMISSION_RULE',
    ctx.ruleId,
    '2027-01-01'
  );
  assert.equal(evalRuleLinked.eligible, false);
  assert.equal(evalRuleLinked.blockingCode, 'COMMISSION_RULE_ACTIVE_OR_LINKED');

  // Test: Candidate list includes commission entities cleanly
  const candRes = repo.getArchivableCandidates('COMMISSION_RECORD');
  assert.equal(candRes.allowed, true);
  assert.ok(candRes.candidates.some((c) => c.entityId === ctx.collectedClawbackRecId && c.eligibility.eligible));
});

// ============================================================================
// TESTS 6–9: Single & Bulk Archive/Restore, Zero Financial Duplication, Link Preservation
// ============================================================================
test('COMMAND 36.3 (6–9): Single & bulk commission archive/restore preserves Payout, CashMovement, Clawback & Offset links with ZERO new financial movements & conflict guards', async () => {
  const ctx = await buildFullCommissionLifecycleRepo();
  const { repo } = ctx;
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  // Close remaining open obligations so partner and rule also become archivable
  // 1) Pay cUnpaid
  await repo.switchActiveUser('USR-03', DEFAULT_PIN);
  assert.equal(
    (
      await repo.payCommissionRecords({
        allocations: [{ commissionRecordId: ctx.unpaidRecId, amount: 200 }],
        financialAccountId: 'ACC-BANK-SAR',
        method: 'BANK_TRANSFER',
        idempotencyKey: nextKey('IDEMP-PAYCOM'),
      })
    ).success,
    true
  );
  // 2) Collect cOpenCb 100
  assert.equal(
    (
      await repo.collectCommissionClawback({
        commissionRecordId: ctx.openClawbackRecId,
        amount: 100,
        financialAccountId: 'ACC-CASH-SAR',
        method: 'CASH',
        reason: 'تحصيل الرصيد لإتاحة أرشفة الشريك والقاعدة',
        idempotencyKey: nextKey('IDEMP-CBCOL'),
      })
    ).success,
    true
  );
  // 3) Close all reservations belonging to this partner/rule so rule is also clean
  await repo.switchActiveUser('USR-02', DEFAULT_PIN);
  for (const res of repo.getSnapshot().reservations) {
    if (res.referringPartnerId === ctx.partnerId && res.status === 'CONFIRMED') {
      await repo.updateOperationalStatus(res.id, 'CHECKED_OUT');
    }
  }
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);
  // Deactivate partner & rule cleanly
  const pDeact = await repo.upsertCommissionPartner({
    id: ctx.partnerId,
    fullName: 'مؤسسة الرواد للوساطة الفندقية',
    partnerKind: 'EXTERNAL_BROKER',
    phone: '+966501112233',
    preferredCurrency: 'SAR',
    isActive: false,
    expectedVersion: repo.getCommissionPartners().find((p) => p.id === ctx.partnerId)!.version,
    idempotencyKey: nextKey('IDEMP-PRT-DEACT'),
  });
  assert.equal(pDeact.success, true, pDeact.messageAr);

  const curRule = repo.getCommissionRules().find((r) => r.id === ctx.ruleId)!;
  const rDeact = await repo.upsertCommissionRule({
    id: ctx.ruleId,
    code: curRule.code,
    nameAr: curRule.nameAr,
    beneficiaryType: curRule.beneficiaryType,
    specificBeneficiaryId: curRule.specificBeneficiaryId,
    currency: curRule.currency,
    calculationBasis: curRule.calculationBasis,
    sellBaseMode: curRule.sellBaseMode,
    ratePercent: curRule.ratePercent,
    eligibilityTrigger: curRule.eligibilityTrigger,
    effectiveFrom: '2026-01-01',
    effectiveTo: '2026-12-31',
    isActive: false,
    expectedVersion: curRule.version,
    idempotencyKey: nextKey('IDEMP-RUL-DEACT'),
  });
  assert.equal(rDeact.success, true, rDeact.messageAr);

  const beforeCashMovements = structuredClone(repo.getSnapshot().cashMovements);
  const beforePayouts = structuredClone(repo.getSnapshot().commissionPayouts || []);
  const beforeCollections = structuredClone(repo.getSnapshot().commissionClawbackCollections || []);
  const beforeOffsets = structuredClone(repo.getSnapshot().commissionClawbackOffsets || []);
  const beforeSarBank = repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance;
  const beforeSarCash = repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance;

  // Test 7: Bulk archive multiple commission entities together (Records + Clawback-settled + Offset-settled + Partner + Rule)
  const bulkTargets = [
    { entityType: 'COMMISSION_RECORD' as const, entityId: ctx.paidRecId },
    { entityType: 'COMMISSION_RECORD' as const, entityId: ctx.collectedClawbackRecId },
    { entityType: 'COMMISSION_RECORD' as const, entityId: ctx.offsetSourceRecId },
    { entityType: 'COMMISSION_RECORD' as const, entityId: ctx.offsetTargetRecId },
    { entityType: 'COMMISSION_PARTNER' as const, entityId: ctx.partnerId },
    { entityType: 'COMMISSION_RULE' as const, entityId: ctx.ruleId },
  ];
  const bulkArc = await repo.bulkArchiveRecords({
    targets: bulkTargets,
    reason: 'أرشفة جماعية دورية للعمولات والشريك والقاعدة المغلقة',
    idempotencyKey: nextKey('IDEMP-BULK-ARC'),
    referenceTodayIso: '2027-08-01',
  });
  assert.equal(bulkArc.success, true, bulkArc.messageAr);
  assert.equal(bulkArc.batchStatus, 'COMPLETED');
  assert.equal(bulkArc.archivedCount, 6);

  // Tests 8 & 9: Payout, CashMovement, ClawbackCollection, and Non-Cash Offset links remain 100% intact
  assert.deepEqual(repo.getSnapshot().cashMovements, beforeCashMovements);
  assert.deepEqual(repo.getSnapshot().commissionPayouts || [], beforePayouts);
  assert.deepEqual(repo.getSnapshot().commissionClawbackCollections || [], beforeCollections);
  assert.deepEqual(repo.getSnapshot().commissionClawbackOffsets || [], beforeOffsets);
  assert.equal(repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance, beforeSarBank);
  assert.equal(repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance, beforeSarCash);

  // Verify specific links survive inside snapshot
  const payout = (repo.getSnapshot().commissionPayouts || []).find((p) => p.id === ctx.payoutId)!;
  assert.ok(repo.getSnapshot().cashMovements.some((m) => m.id === payout.cashMovementId && m.movementType === 'COMMISSION_PAYOUT'));
  const col = (repo.getSnapshot().commissionClawbackCollections || []).find((c) => c.id === ctx.clawbackCollectionId)!;
  assert.ok(repo.getSnapshot().cashMovements.some((m) => m.id === col.cashMovementId && m.movementType === 'COMMISSION_CLAWBACK_IN'));
  const off = (repo.getSnapshot().commissionClawbackOffsets || []).find((o) => o.sourceClawbackRecordId === ctx.offsetSourceRecId)!;
  assert.equal(off.targetCommissionRecordId, ctx.offsetTargetRecId);
  assert.equal(off.createsCashMovement, false);

  // Test 6a: Single restore of PAID commission record creates ZERO cash movements & preserves links
  const paidArcRec = bulkArc.archivedRecords.find((a) => a.entityId === ctx.paidRecId)!;
  const singleRestore = await repo.restoreArchivedRecord({
    archiveRecordId: paidArcRec.id,
    reason: 'استعادة سجل العمولة للمراجعة المحاسبية دون أي قيود جديدة',
    idempotencyKey: nextKey('IDEMP-RES-SINGLE'),
  });
  assert.equal(singleRestore.success, true, singleRestore.messageAr);
  assert.equal(repo.getSnapshot().cashMovements.length, beforeCashMovements.length);
  assert.equal(
    repo.getCommissionRecords().find((r) => r.id === ctx.paidRecId)!.archivedAt,
    null
  );

  // Test 6b: Conflict guard on restore — block if another non-archived record has same dedupeKey
  const conflictSnap = structuredClone(repo.getSnapshot());
  const colArcRec = bulkArc.archivedRecords.find((a) => a.entityId === ctx.collectedClawbackRecId)!;
  const archivedTarget = conflictSnap.commissionRecords!.find((r) => r.id === ctx.collectedClawbackRecId)!;
  const dupActive: CommissionRecord = {
    ...structuredClone(archivedTarget),
    id: 'COMREC-DUP-CONFLICT',
    commissionNumber: 'COM-2027-DUP-999',
    archivedAt: null,
  };
  conflictSnap.commissionRecords!.push(dupActive);
  const evalConflict = evaluateRestoreEligibilityPure(conflictSnap, colArcRec.id);
  assert.equal(evalConflict.eligible, false);
  assert.match(evalConflict.reasonAr, /ازدواج/);

  // Test 7b: Bulk restore remaining 5 archived commission records/partner/rule together with ZERO new cash movements
  const remainingArcIds = bulkArc.archivedRecords
    .filter((a) => a.entityId !== ctx.paidRecId)
    .map((a) => a.id);

  // Verify rollback on FAIL_ON_COMMIT leaves records archived
  const rolledBackBulk = await repo.bulkRestoreArchivedRecords({
    archiveRecordIds: remainingArcIds,
    reason: 'محاكاة فشل أثناء الاستعادة الجماعية',
    simulatedFailure: 'FAIL_ON_COMMIT',
  });
  assert.equal(rolledBackBulk.success, false);
  assert.ok(repo.getCommissionRecords().find((r) => r.id === ctx.offsetSourceRecId)!.archivedAt);

  const bulkRestoreOk = await repo.bulkRestoreArchivedRecords({
    archiveRecordIds: remainingArcIds,
    reason: 'استعادة جماعية آمنة لجميع سجلات وشريك وقاعدة العمولات',
    idempotencyKey: nextKey('IDEMP-BULK-RES'),
  });
  assert.equal(bulkRestoreOk.success, true, bulkRestoreOk.messageAr);
  assert.equal(bulkRestoreOk.restoredCount, 5);
  assert.deepEqual(repo.getSnapshot().cashMovements, beforeCashMovements);
  assert.equal(repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance, beforeSarBank);
  assert.equal(repo.getSnapshot().financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance, beforeSarCash);
});

// ============================================================================
// TESTS 10–12 & 17–18: Real .irmbak Backup Creation, SHA-256 Verification & Full End-to-End Restore
// ============================================================================
test('COMMAND 36.3 (10, 11, 12, 17, 18): Real encrypted .irmbak backup & restore preserves all 6 commission collections, CashMovements, Audit Trail, zero duplication & exact balances', async () => {
  const ctx = await buildFullCommissionLifecycleRepo();
  const { repo } = ctx;
  await repo.switchActiveUser('USR-01', DEFAULT_PIN);

  // Archive one settled commission so ArchiveRecord + Commission links are also inside backup
  assert.equal(
    (
      await repo.archiveSingleRecord({
        entityType: 'COMMISSION_RECORD',
        entityId: ctx.paidRecId,
        reason: 'أرشفة قبل أخذ النسخة الاحتياطية الكاملة',
        idempotencyKey: nextKey('IDEMP-ARC-BKP'),
      })
    ).success,
    true
  );

  const preBackupSnap = structuredClone(repo.getSnapshot());
  assert.ok((preBackupSnap.commissionPartners || []).length >= 1);
  assert.ok((preBackupSnap.commissionRules || []).length >= 1);
  assert.ok((preBackupSnap.commissionRecords || []).length >= 7);
  assert.ok((preBackupSnap.commissionPayouts || []).length >= 5);
  assert.ok((preBackupSnap.commissionClawbackOffsets || []).length >= 1);
  assert.ok((preBackupSnap.commissionClawbackCollections || []).length >= 1);

  const preBankSar = preBackupSnap.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance;
  const preCashSar = preBackupSnap.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance;
  const preBankMad = preBackupSnap.financialAccounts.find((a) => a.id === 'ACC-BANK-MAD')!.currentBalance;
  const preCashCount = preBackupSnap.cashMovements.length;
  const preCommissionAuditCount = preBackupSnap.auditLogs.filter((a) => a.actionType === 'COMMISSION').length;
  assert.ok(preCommissionAuditCount > 0, 'Expected commission audit logs');

  // Test 10 & 11: Create encrypted .irmbak backup & inspect manifest/headers/SHA-256
  const passphrase = 'IRM-C36-3-STRONG-BACKUP-KEY';
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: preBackupSnap,
    passphrase,
    platform: 'web',
  });
  assert.ok(archive.binaryBuffer.byteLength > 100);
  assert.ok(archive.canonicalHash.length === 64);

  const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, passphrase);
  assert.equal(parsed.metadata.schemaVersion, 2);
  assert.ok(parsed.metadata.payloadSha256 && parsed.metadata.payloadSha256.length === 64);
  assert.ok(parsed.metadata.commissionCollectionsSummary);
  assert.equal(parsed.metadata.commissionCollectionsSummary!.partnersCount, preBackupSnap.commissionPartners!.length);
  assert.equal(parsed.metadata.commissionCollectionsSummary!.rulesCount, preBackupSnap.commissionRules!.length);
  assert.equal(parsed.metadata.commissionCollectionsSummary!.recordsCount, preBackupSnap.commissionRecords!.length);
  assert.equal(parsed.metadata.commissionCollectionsSummary!.payoutsCount, preBackupSnap.commissionPayouts!.length);
  assert.equal(parsed.metadata.commissionCollectionsSummary!.clawbackOffsetsCount, preBackupSnap.commissionClawbackOffsets!.length);
  assert.equal(parsed.metadata.commissionCollectionsSummary!.clawbackCollectionsCount, preBackupSnap.commissionClawbackCollections!.length);

  // Tampering check on encrypted archive payload MUST fail AES-GCM / SHA-256 check
  const tamperedBuf = new Uint8Array(archive.binaryBuffer);
  tamperedBuf[tamperedBuf.length - 5] ^= 0xff;
  await assert.rejects(
    async () => {
      await BackupFormatEngine.parseIrmbakArchive(tamperedBuf, passphrase);
    },
    (err: Error) => Boolean(err.message)
  );

  // Test 12, 17, 18: Restore into a DIFFERENT wiped/seed repository via real RestoreService & verify exact parity
  const targetRepo = createCleanRepo();
  await targetRepo.verifyPinAndLogin(DEFAULT_PIN, 'USR-01');
  const safetySnapshots = new Map<string, IrmDatabaseSnapshot>();
  const restoreService = new RestoreService();

  const restoreOutcome = await restoreService.executeRestore({
    archiveBuffer: archive.binaryBuffer,
    passphrase,
    activeSnapshot: targetRepo.getSnapshot(),
    performedByUserId: 'USR-01',
    performedByUserName: 'المدير العام',
    persistSafetySnapshotOverride: async (sid, s) => {
      safetySnapshots.set(sid, s);
    },
    commitStateCallback: async (nextSnap) => {
      // Simulate repository persistence commit cleanly into a new IrmRepository
      (targetRepo as any).state = structuredClone(nextSnap);
    },
  });

  assert.equal(restoreOutcome.success, true, restoreOutcome.messageAr);
  assert.ok(safetySnapshots.has(restoreOutcome.safetySnapshotId));
  await targetRepo.verifyPinAndLogin(DEFAULT_PIN, 'USR-01');

  const restoredSnap = JSON.parse(JSON.stringify(targetRepo.getSnapshot())) as IrmDatabaseSnapshot;
  const canonicalPre = JSON.parse(JSON.stringify(preBackupSnap)) as IrmDatabaseSnapshot;
  // Exact 6 commission collections restored
  assert.deepEqual(restoredSnap.commissionPartners, canonicalPre.commissionPartners);
  assert.deepEqual(restoredSnap.commissionRules, canonicalPre.commissionRules);
  assert.deepEqual(restoredSnap.commissionRecords, canonicalPre.commissionRecords);
  assert.deepEqual(restoredSnap.commissionPayouts, canonicalPre.commissionPayouts);
  assert.deepEqual(restoredSnap.commissionClawbackOffsets, canonicalPre.commissionClawbackOffsets);
  assert.deepEqual(restoredSnap.commissionClawbackCollections, canonicalPre.commissionClawbackCollections);

  // Archive records + commission audit logs preserved
  assert.deepEqual(restoredSnap.archiveRecords, canonicalPre.archiveRecords);
  assert.equal(
    restoredSnap.auditLogs.filter((a) => a.actionType === 'COMMISSION').length,
    preCommissionAuditCount
  );

  // Test 17: ZERO extra/duplicate cash movements created by restore
  assert.equal(restoredSnap.cashMovements.length, preCashCount);
  assert.deepEqual(restoredSnap.cashMovements, canonicalPre.cashMovements);

  // Test 18: Exact financial account balances & ledger reconciliation parity across SAR & MAD
  const rBankSar = restoredSnap.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!;
  const rCashSar = restoredSnap.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!;
  const rBankMad = restoredSnap.financialAccounts.find((a) => a.id === 'ACC-BANK-MAD')!;
  assert.equal(rBankSar.currentBalance, preBankSar);
  assert.equal(rCashSar.currentBalance, preCashSar);
  assert.equal(rBankMad.currentBalance, preBankMad);

  for (const acc of restoredSnap.financialAccounts as FinancialAccount[]) {
    const ledger = calculateFinancialAccountLedgerBalancePure({
      account: acc,
      cashMovements: restoredSnap.cashMovements,
    });
    assert.equal(ledger.ledgerDerivedBalance, acc.currentBalance);
    assert.equal(ledger.isReconciled, true);
  }
});

// ============================================================================
// TESTS 13–14: Backward Compatibility with Legacy V1 & V2 Backups (No Commission Data)
// ============================================================================
test('COMMAND 36.3 (13 & 14): Legacy V1 raw snapshot backup and Legacy V2 envelope backup (without commission collections) restore cleanly and initialize empty arrays', async () => {
  const legacySeed = createInitialSeedSnapshot() as any;
  delete legacySeed.commissionPartners;
  delete legacySeed.commissionRules;
  delete legacySeed.commissionRecords;
  delete legacySeed.commissionPayouts;
  delete legacySeed.commissionClawbackOffsets;
  delete legacySeed.commissionClawbackCollections;

  // Test 13: Build a true Legacy V1 un-enveloped .irmbak buffer (no __irmbakPayloadEnvelopeV2, schemaVersion 1, no commission collections)
  const { deflateSync } = await import('fflate');
  const { CryptoUtils } = await import('../utils/cryptoUtils');
  const v1RawBytes = new TextEncoder().encode(JSON.stringify(legacySeed));
  const v1Compressed = deflateSync(v1RawBytes);
  const v1Canonical = await BackupFormatEngine.computeCanonicalHash(legacySeed);
  const v1Meta = {
    formatVersion: 1,
    appVersion: '2025.4.0',
    schemaVersion: 1,
    manifest: {
      backupId: 'BKP-LEGACY-V1-001',
      appName: 'IRM Pro',
      appVersion: '2025.4.0',
      createdAt: '2025-12-01T10:00:00Z',
      sourcePlatform: 'web' as const,
      tablesCount: 25,
      recordsCount: 10,
      canonicalDataHash: v1Canonical,
      attachmentsCount: (legacySeed.attachments || []).length,
      totalSizeBytes: 0,
    },
    encryptionMetadata: {
      isEncrypted: false,
      algorithm: 'AES-256-GCM' as const,
      kdf: 'PBKDF2WithHmacSHA256' as const,
      iterations: 210000,
      saltHex: '',
      ivHex: '',
      authTagHex: '',
    },
    attachmentHashes: {} as Record<string, string>,
    payloadSha256: await CryptoUtils.computeSha256(v1Compressed),
  };
  for (const att of legacySeed.attachments || []) {
    v1Meta.attachmentHashes[att.id] = await BackupFormatEngine.computeAttachmentContentHash(att);
  }
  const v1MetaBytes = new TextEncoder().encode(JSON.stringify(v1Meta));
  const v1Buf = new Uint8Array(32 + v1MetaBytes.length + v1Compressed.length);
  v1Buf.set(new TextEncoder().encode(BackupFormatEngine.MAGIC_STRING), 0);
  const v1View = new DataView(v1Buf.buffer);
  v1View.setUint32(16, v1MetaBytes.length, false);
  v1View.setUint16(20, 1, false);
  v1View.setUint16(22, 1, false); // compressed, unencrypted
  v1Buf.set(v1MetaBytes, 32);
  v1Buf.set(v1Compressed, 32 + v1MetaBytes.length);

  const restoreService = new RestoreService();
  const capturedV1: IrmDatabaseSnapshot[] = [];
  const v1Outcome = await restoreService.executeRestore({
    archiveBuffer: v1Buf,
    activeSnapshot: createInitialSeedSnapshot(),
    persistSafetySnapshotOverride: async () => {},
    commitStateCallback: async (s) => {
      capturedV1.push(s);
    },
  });
  assert.equal(v1Outcome.success, true, v1Outcome.messageAr);
  assert.equal(capturedV1.length, 1);
  const v1Snap = capturedV1[0];
  assert.deepEqual(v1Snap.commissionPartners, []);
  assert.deepEqual(v1Snap.commissionRules, []);
  assert.deepEqual(v1Snap.commissionRecords, []);
  assert.deepEqual(v1Snap.commissionPayouts, []);
  assert.deepEqual(v1Snap.commissionClawbackOffsets, []);
  assert.deepEqual(v1Snap.commissionClawbackCollections, []);
  assert.equal(v1Snap.reservations.length, legacySeed.reservations.length);

  // Test 14: Build a Legacy V2 envelope backup (__irmbakPayloadEnvelopeV2 + schemaVersion 1, missing commission collections)
  const v2BlobBytes = new TextEncoder().encode('LEGACY_V2_PDF_BYTES');
  const v2BlobSha = await CryptoUtils.computeSha256(v2BlobBytes);
  const legacyV2Seed = structuredClone(legacySeed);
  legacyV2Seed.attachments = [
    {
      id: 'ATT-V2-LEGACY',
      fileName: 'legacy-contract.pdf',
      mimeType: 'application/pdf',
      sizeBytes: v2BlobBytes.byteLength,
      sha256Hash: v2BlobSha,
      hasBinaryContent: true,
      storageRef: 'BLOB-LEGACY-V2-1',
      status: 'ACTIVE',
      links: [],
      uploadedAt: '2026-01-01T00:00:00Z',
      uploadedBy: 'USR-01',
    },
  ];
  const v2PayloadObj = {
    __irmbakPayloadEnvelopeV2: true,
    snapshot: legacyV2Seed,
    attachmentBlobsBase64: {
      'BLOB-LEGACY-V2-1': Buffer.from(v2BlobBytes).toString('base64'),
    },
  };
  const v2Compressed = deflateSync(new TextEncoder().encode(JSON.stringify(v2PayloadObj)));
  const v2Canonical = await BackupFormatEngine.computeCanonicalHash(legacyV2Seed);
  const v2Meta = {
    formatVersion: 1,
    appVersion: '2026.0.9',
    schemaVersion: 1,
    manifest: {
      backupId: 'BKP-LEGACY-V2-002',
      appName: 'IRM Pro',
      appVersion: '2026.0.9',
      createdAt: '2026-05-01T10:00:00Z',
      sourcePlatform: 'web' as const,
      tablesCount: 25,
      recordsCount: 11,
      canonicalDataHash: v2Canonical,
      attachmentsCount: 1,
      totalSizeBytes: 0,
    },
    encryptionMetadata: {
      isEncrypted: false,
      algorithm: 'AES-256-GCM' as const,
      kdf: 'PBKDF2WithHmacSHA256' as const,
      iterations: 210000,
      saltHex: '',
      ivHex: '',
      authTagHex: '',
    },
    attachmentHashes: {
      'ATT-V2-LEGACY': await BackupFormatEngine.computeAttachmentContentHash(legacyV2Seed.attachments[0]),
    },
    attachmentBlobHashes: {
      'BLOB-LEGACY-V2-1': v2BlobSha,
    },
    payloadSha256: await CryptoUtils.computeSha256(v2Compressed),
  };
  const v2MetaBytes = new TextEncoder().encode(JSON.stringify(v2Meta));
  const v2Buf = new Uint8Array(32 + v2MetaBytes.length + v2Compressed.length);
  v2Buf.set(new TextEncoder().encode(BackupFormatEngine.MAGIC_STRING), 0);
  const v2View = new DataView(v2Buf.buffer);
  v2View.setUint32(16, v2MetaBytes.length, false);
  v2View.setUint16(20, 1, false);
  v2View.setUint16(22, 1, false);
  v2Buf.set(v2MetaBytes, 32);
  v2Buf.set(v2Compressed, 32 + v2MetaBytes.length);

  const capturedV2: IrmDatabaseSnapshot[] = [];
  const v2Outcome = await restoreService.executeRestore({
    archiveBuffer: v2Buf,
    activeSnapshot: createInitialSeedSnapshot(),
    persistSafetySnapshotOverride: async () => {},
    commitStateCallback: async (s) => {
      capturedV2.push(s);
    },
  });
  assert.equal(v2Outcome.success, true, v2Outcome.messageAr);
  assert.equal(capturedV2.length, 1);
  const v2Snap = capturedV2[0];
  assert.deepEqual(v2Snap.commissionPartners, []);
  assert.deepEqual(v2Snap.commissionRules, []);
  assert.deepEqual(v2Snap.commissionRecords, []);
  assert.deepEqual(v2Snap.commissionPayouts, []);
  assert.deepEqual(v2Snap.commissionClawbackOffsets, []);
  assert.deepEqual(v2Snap.commissionClawbackCollections, []);
  assert.equal(v2Snap.attachments.length, 1);
  assert.equal(v2Snap.reservations.length, legacyV2Seed.reservations.length);
});

// ============================================================================
// TESTS 15–16: Broken References Prevention & Full Atomic Rollback on Restore Failure
// ============================================================================
test('COMMAND 36.3 (15 & 16): Reject backups/restores with broken commission references, financial mismatches, or orphan movements AND roll back 100% on commit failure', async () => {
  const ctx = await buildFullCommissionLifecycleRepo();
  const baseSnap = structuredClone(ctx.repo.getSnapshot());

  // 15a: Broken reservationId on CommissionRecord -> blocked BEFORE backup creation
  const brokenResSnap = structuredClone(baseSnap);
  brokenResSnap.commissionRecords![0].reservationId = 'RES-MISSING-999';
  assert.throws(() => validateCommissionSnapshotIntegrityPure(brokenResSnap), /حجز غير موجود/);
  await assert.rejects(
    () => BackupFormatEngine.createIrmbakArchive({ snapshot: brokenResSnap }),
    /حجز غير موجود/
  );

  // 15b: Missing CashMovement for CommissionPayout -> blocked
  const brokenPayoutMovSnap = structuredClone(baseSnap);
  brokenPayoutMovSnap.commissionPayouts![0].cashMovementId = 'MOV-MISSING-888';
  assert.throws(() => validateCommissionSnapshotIntegrityPure(brokenPayoutMovSnap), /حركة خزينة/);

  // 15c: FinancialAccount balance mismatch vs CashMovements -> blocked
  const badBalanceSnap = structuredClone(baseSnap);
  badBalanceSnap.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance += 777;
  assert.throws(() => validateCommissionSnapshotIntegrityPure(badBalanceSnap), /رصيد الصندوق\/البنك/);

  // 15d: Orphan COMMISSION_PAYOUT CashMovement -> blocked
  const orphanMovSnap = structuredClone(baseSnap);
  orphanMovSnap.cashMovements.push({
    id: 'MOV-ORPHAN-COM-1',
    referenceNumber: 'ORPHAN-1',
    date: '2027-07-02',
    accountId: 'ACC-CASH-SAR',
    accountName: 'الصندوق',
    movementType: 'COMMISSION_PAYOUT',
    amount: 50,
    currency: 'SAR',
    linkedTransferId: null,
    linkedPaymentId: null,
    linkedCommissionPayoutId: 'PAYOUT-NONEXISTENT',
    description: 'حركة يتيمة',
    performedBy: 'tester',
  });
  assert.throws(() => validateCommissionSnapshotIntegrityPure(orphanMovSnap), /يتيمة/);

  // 15e: Non-cash offset violating createsCashMovement = false -> blocked
  const badOffsetSnap = structuredClone(baseSnap);
  badOffsetSnap.commissionClawbackOffsets![0] = {
    ...badOffsetSnap.commissionClawbackOffsets![0],
    createsCashMovement: true as any,
  };
  assert.throws(() => validateCommissionSnapshotIntegrityPure(badOffsetSnap), /غير نقدية/);

  // 16: Full atomic rollback when commitStateCallback fails mid-restore
  const validArchive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: baseSnap,
    passphrase: 'ROLLBACK-TEST-KEY',
  });
  const liveBeforeRestore = createCleanRepo();
  const expectedLiveState = structuredClone(liveBeforeRestore.getSnapshot());
  const restoreService = new RestoreService();

  let currentLiveState = structuredClone(expectedLiveState);
  let commitAttempts = 0;
  await assert.rejects(
    async () => {
      await restoreService.executeRestore({
        archiveBuffer: validArchive.binaryBuffer,
        passphrase: 'ROLLBACK-TEST-KEY',
        activeSnapshot: currentLiveState,
        persistSafetySnapshotOverride: async () => {},
        commitStateCallback: async (nextSnap) => {
          commitAttempts += 1;
          if (commitAttempts === 1) {
            throw new Error('DISK_WRITE_INTERRUPTED');
          }
          currentLiveState = structuredClone(nextSnap);
        },
      });
    },
    /التراجع التلقائي/
  );
  // Safety snapshot rollback was invoked cleanly restoring exact original live state!
  assert.equal(commitAttempts, 2);
  assert.deepEqual(currentLiveState, expectedLiveState);
});

// ============================================================================
// TEST 19: Real Repository createAndStoreBackupArchive + restoreSelectedBackup
// ============================================================================
test('COMMAND 36.3 (19): irmRepository.createAndStoreBackupArchive + restoreSelectedBackup roundtrip with commission data', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.verifyPinAndLogin(DEFAULT_PIN, 'USR-01');

  const pRes = await repo.upsertCommissionPartner({
    code: 'PRT-REPO-19',
    fullName: 'شريك اختبار النسخ بالمستودع',
    partnerKind: 'EXTERNAL_BROKER',
    phone: '+966509998877',
    preferredCurrency: 'SAR',
  });
  assert.equal(pRes.success, true, pRes.messageAr);

  const backupRes = await repo.createAndStoreBackupArchive({
    uploadToDrive: false,
  });
  assert.equal(backupRes.manifest.tablesCount, 31);
  const parsedArchive = await BackupFormatEngine.parseIrmbakArchive(backupRes.binaryBuffer);
  assert.equal(parsedArchive.metadata.schemaVersion, 2);
  assert.equal(parsedArchive.metadata.commissionCollectionsSummary?.partnersCount, 1);

  // Mutate state after taking backup
  const p2Res = await repo.upsertCommissionPartner({
    code: 'PRT-POST-MUTATION',
    fullName: 'شريك بعد النسخة الاحتياطية',
    partnerKind: 'MARKETER',
    phone: '+966501110000',
    preferredCurrency: 'SAR',
  });
  assert.equal(p2Res.success, true, p2Res.messageAr);
  assert.equal(repo.getCommissionPartners().length, 2);

  // Restore historical backup via real repository method
  const restoreRes = await repo.restoreSelectedBackup(backupRes.manifest.backupId);
  assert.equal(restoreRes.success, true, restoreRes.messageAr);
  const partnersAfter = repo.getCommissionPartners();
  assert.equal(partnersAfter.length, 1);
  assert.equal(partnersAfter[0].code, 'PRT-REPO-19');
});

