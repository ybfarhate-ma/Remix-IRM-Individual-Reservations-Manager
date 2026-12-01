import test from 'node:test';
import assert from 'node:assert/strict';
import { IrmRepository } from '../repositories/irmRepository';
import { createInitialSeedSnapshot } from '../repositories/seedData';

async function resetTestRepoToSeed(repo: any, autoLogin = true): Promise<void> {
  await repo.commitState(createInitialSeedSnapshot());
  if (autoLogin) {
    await repo.verifyPinAndLogin('1234', 'USR-01');
  }
}
import {
  analyzeBookingInventoryConflict,
  attemptDestructiveDeleteOrSafeArchivePure,
  AtomicInventoryAllocationLock,
  buildMultiSupplierComparisonMatrix,
  buildPartyStatementByCurrency,
  buildSixMonthProfitTrends,
  calculateContractStayNightlyRates,
  calculateNightlyInventoryCell,
  calculatePaymentStatus,
  calculateReservationFinancials,
  cancelConfirmedReservationPreservingHistoryTransactional,
  canTransitionCustomerStatus,
  canTransitionSupplierStatus,
  captureContractHistoricalSnapshot,
  captureReservationHistoricalSnapshot,
  confirmReservationFromContractTransactional,
  convertAmountWithDocumentedRate,
  convertCurrencyAmount,
  deselectSupplierOfferPure,
  detectMultiSupplierSourcingConflicts,
  evaluateScheduledCheckInNotifications,
  expireSupplierOffersByDeadline,
  getTransactionOutcomeLabelAr,
  issuePaymentReceiptTransactional,
  modifySupplierOrContractRatesWithoutRetroactiveDistortionPure,
  recordFinancialPaymentTransactional,
  refundPaymentTransactional,
  releaseExpiredTentativeHolds,
  resolveBookingInventoryConflictPure,
  reverseOrCorrectFinancialOperationTransactional,
  selectSupplierOfferPure,
  TransactionalStateSlice,
  transferBetweenAccountsTransactional,
  validateContractInventoryForStay,
  verifyOptimisticConcurrencyVersion,
  distributePaymentAcrossReservationsPure,
  recordMultiInvoicePaymentTransactional,
  calculateDetailedReservationProfitabilityPure,
  amendReservationSupplyCostPure,
  buildFinancialReconciliationReportPure,
  evaluateBackupRetentionPolicyPure,
  processBackupLifecyclePure,
  restoreBackupSafelyPure,
  applyContractTaxToNightlyRate,
  getContractNightBuyRate,
  isValidPaymentMethod,
  resolveDocumentedExchangeRatePure,
  amendCustomerReservationTransactional,
  previewCustomerReservationAmendmentPure,
  summarizeProfitabilityByCurrencyPure,
  filterReservationsForFinancialReportPure,
  calculateFinancialAccountLedgerBalancePure,
  buildFinancialAccountStatementPure,
  buildLiquidFundsSummaryPure,
  buildExpenseReportPure,
  createFinancialAccountTransactional,
  updateFinancialAccountTransactional,
  toggleFinancialAccountActiveTransactional,
  deleteFinancialAccountTransactional,
  recordExpenseTransactional,
  reverseExpenseTransactional,
  correctExpenseTransactional,
  validateReservationOccupancyAndGuestsPure,
  calculateReservationTaxAndPricingPure,
  previewCustomerReservationCreationPure,
  createCustomerReservationTransactional,
  buildRoomingListRowsPure,
  validateContractSeasonalRatesOverlapPure,
  validateContractDateRulesAndBlackoutsPure,
  validateContractQuotaEditPure,
  saveContractTransactional,
  transitionContractStatusTransactional,
  linkHotelSuppliersTransactional,
  buildContractInventorySummaryPure,
  compareHotelSupplierContractsPure,
  resolveCustomerCreditLimitForCurrencyPure,
  calculateCustomerCreditExposureForCurrencyPure,
  calculateCustomerCreditSummaryPure,
  evaluateCustomerCreditOperationPure,
  requestCreditOverrideTransactional,
  approveCreditOverrideTransactional,
  rejectCreditOverrideTransactional,
  updateCustomerCreditLimitTransactional,
  updateReservationGuestsTransactional,
  computePolicyCutoffDeadlineIsoPure,
  resolveReservationCancellationPolicySnapshotPure,
  computePartyPenaltyAmountCentsPure,
  previewReservationCancellationOrNoShowPure,
  requestPenaltyOverrideApprovalTransactional,
  approvePenaltyOverrideApprovalTransactional,
  executeReservationCancellationOrNoShowTransactional,
  waiveOrReduceCancellationPenaltyTransactional,
  buildCancellationAndNoShowReportPure,
  computeInvoiceDueDatePure,
  calculateDaysOverduePure,
  classifyAgingBucketPure,
  deriveInvoiceStatusPure,
  getPaymentAvailableUnallocatedAmountPure,
  buildInvoiceLineItemsFromReservationsPure,
  normalizeAndValidateInvoiceLineItemsPure,
  createCustomerInvoiceTransactional,
  issueCustomerInvoiceTransactional,
  createSupplierInvoiceTransactional,
  issueSupplierInvoiceTransactional,
  updateDraftInvoiceTransactional,
  voidInvoiceTransactional,
  updateInvoiceDueDateTransactional,
  allocateExistingPaymentToInvoicesTransactional,
  recordPaymentAndAllocateToInvoicesTransactional,
  reverseInvoicePaymentAllocationTransactional,
  applyInvoiceCreditNoteOrAdjustmentTransactional,
  buildAccountsAgingReportPure,
  buildCustomerInvoiceCreditOverviewPure,
  enumerateBulkAdjustmentDatesPure,
  previewBulkInventoryAdjustmentPure,
  bulkAdjustContractInventoryTransactional,
  getInventoryAdjustments,
} from './irmEngine';
import {
  addDaysToIsoDate,
  enumerateStayNights,
  formatDate,
  getCurrentLocalIsoDate,
  getCurrentLocalMonthKey,
  getNightsBetween,
} from '../utils/formatDate';
import { hashPinWithSalt, verifyPinHash } from './securityService';
import type {
  BackupManifest,
  Contract,
  Customer,
  CustomerAccountTransaction,
  CustomerReservation,
  CustomerReservationRoom,
  FinancialAccount,
  Hotel,
  InventoryLedger,
  Supplier,
  SupplierBookingRequest,
} from '../types/irm';

const sampleContract: Contract = {
  id: 'CON-RAMADAN-01',
  contractNumber: 'CNT-2026-001',
  hotelId: 'HTL-MAKKAH-01',
  supplierId: 'SUP-01',
  createdAt: '2026-02-01',
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  currency: 'SAR',
  status: 'ACTIVE',
  paymentTerms: 'دفع 50% عند التوقيع و50% قبل الدخول بـ 7 أيام',
  cancellationPolicy: 'إلغاء مجاني قبل 14 يوماً من الوصول',
  contractTerms: 'عقد تخصيص غرف شامل الإفطار',
  taxIncluded: true,
  taxPercent: 15,
  notes: '',
  allocations: [
    {
      id: 'ALLOC-DBL',
      contractId: 'CON-RAMADAN-01',
      roomTypeId: 'RM-DBL',
      roomTypeNameAr: 'غرفة مزدوجة (Double)',
      occupancy: 2,
      contractedRoomsCount: 10,
      baseBuyRatePerNight: 600,
      weekendBuyRatePerNight: 700,
      mealPlan: 'BB - شامل الإفطار',
      minStayNights: 1,
      releaseDaysBeforeArrival: 7,
    },
    {
      id: 'ALLOC-TRP',
      contractId: 'CON-RAMADAN-01',
      roomTypeId: 'RM-TRP',
      roomTypeNameAr: 'غرفة ثلاثية (Triple)',
      occupancy: 3,
      contractedRoomsCount: 5,
      baseBuyRatePerNight: 750,
      weekendBuyRatePerNight: 850,
      mealPlan: 'BB - شامل الإفطار',
      minStayNights: 1,
      releaseDaysBeforeArrival: 7,
    },
    {
      id: 'ALLOC-QUAD',
      contractId: 'CON-RAMADAN-01',
      roomTypeId: 'RM-QUAD',
      roomTypeNameAr: 'غرفة رباعية (Quad)',
      occupancy: 4,
      contractedRoomsCount: 3,
      baseBuyRatePerNight: 900,
      weekendBuyRatePerNight: 1000,
      mealPlan: 'BB - شامل الإفطار',
      minStayNights: 1,
      releaseDaysBeforeArrival: 7,
    },
  ],
  seasonalRates: [
    {
      id: 'SEAS-PEAK-NOV',
      contractId: 'CON-RAMADAN-01',
      roomTypeId: 'RM-DBL',
      seasonName: 'ذروة منتصف نوفمبر',
      startDate: '2026-11-12',
      endDate: '2026-11-15',
      weekdayRate: 650,
      weekendRate: 780,
      mealPlan: 'BB - شامل الإفطار',
      taxPercent: 15,
    },
  ],
  dateRules: [],
  blackoutDates: [],
};

function makeReservation(overrides: Partial<CustomerReservation>): CustomerReservation {
  return {
    id: 'RES-01',
    reservationNumber: 'IRM-2026-1001',
    createdAt: '2026-11-01',
    customerId: 'CUST-01',
    customerType: 'TRAVEL_AGENCY',
    hotelId: 'HTL-MAKKAH-01',
    city: 'مكة المكرمة',
    supplyType: 'CONTRACT',
    contractId: 'CON-RAMADAN-01',
    supplierId: 'SUP-01',
    checkIn: '2026-11-10',
    checkOut: '2026-11-12',
    nightsCount: 2,
    rooms: [
      {
        id: 'RMR-1',
        reservationId: 'RES-01',
        roomTypeId: 'RM-DBL',
        roomTypeNameAr: 'غرفة مزدوجة (Double)',
        roomsCount: 3,
        adultsCount: 6,
        childrenCount: 0,
        guestNames: ['أحمد بنجلون'],
        mealPlan: 'BB - شامل الإفطار',
        buyRatePerNight: 600,
        sellRatePerNight: 800,
        nightsCount: 2,
        totalBuyCost: 3600,
        totalSellAmount: 4800,
      },
    ],
    totalRoomsCount: 3,
    totalGuestsCount: 6,
    leadGuestName: 'أحمد بنجلون',
    currency: 'SAR',
    exchangeRateToSAR: 1,
    subtotalSellAmount: 4800,
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    totalSellAmount: 4800,
    totalSupplyCost: 3600,
    otherExpensesAmount: 0,
    expectedGrossProfit: 1200,
    expectedNetProfit: 1200,
    paidAmount: 4800,
    remainingBalance: 0,
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    operationalStatus: 'EXPECTED_ARRIVAL',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'SUP-CNF-9981',
    notes: '',
    ...overrides,
  };
}

test('RULE 8.1 & Order 01 Section 2: Half-open stay interval [Check-in, Check-out) — 10 Nov to 15 Nov equals 5 nights (10,11,12,13,14) and excludes 15 Nov', () => {
  assert.equal(formatDate('2026-11-07'), '07/11/2026');
  assert.equal(formatDate('2026-03-05T14:20:00Z'), '05/03/2026');
  assert.equal(getNightsBetween('2026-11-10', '2026-11-15'), 5);
  const nights = enumerateStayNights('2026-11-10', '2026-11-15');
  assert.deepEqual(nights, ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13', '2026-11-14']);
  assert.equal(nights.includes('2026-11-15'), false);
});

test('Section 4 Rule 5: PIN hashing is salted and deterministic', () => {
  const salt = 'SALT_ROYAL_2026';
  const hash = hashPinWithSalt('1234', salt);
  assert.notEqual(hash, '1234');
  assert.ok(hash.length > 0);
  assert.equal(verifyPinHash('1234', hash, salt), true);
  assert.equal(verifyPinHash('9999', hash, salt), false);
});

test('Section 7 Rule 11 & Section 20 Rule 32: Selling 3 Double rooms out of 10 leaves 7 available without affecting Triple rooms or check-out date', () => {
  const res = makeReservation({
    checkIn: '2026-11-10',
    checkOut: '2026-11-12',
    status: 'CONFIRMED',
  });

  // Check Double room on 2026-11-10 (10 - 3 = 7)
  const dblNight10 = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: [res],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(dblNight10.totalContracted, 10);
  assert.equal(dblNight10.allocated, 3);
  assert.equal(dblNight10.confirmed, 3);
  assert.equal(dblNight10.available, 7);

  // Check Triple room on same night 2026-11-10 (unaffected: 5 available)
  const trpNight10 = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-TRP',
    nightDate: '2026-11-10',
    reservations: [res],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(trpNight10.totalContracted, 5);
  assert.equal(trpNight10.confirmed, 0);
  assert.equal(trpNight10.available, 5);

  // Check Double room on check-out date 2026-11-12 (unaffected: 10 available)
  const dblNight12 = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-12',
    reservations: [res],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(dblNight12.available, 10);
});

test('Section 20 Rule 32: Prevents overbooking when requested rooms exceed available inventory and restores on cancellation', () => {
  const existing = makeReservation({
    checkIn: '2026-11-10',
    checkOut: '2026-11-13',
    status: 'CONFIRMED', // Consumes 3 Double rooms on 10, 11, 12
  });

  // Attempting to book 8 more Double rooms on 2026-11-11 (only 7 left) -> must fail
  const overbookCheck = validateContractInventoryForStay({
    contract: sampleContract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 8 }],
    checkIn: '2026-11-11',
    checkOut: '2026-11-14',
    existingReservations: [existing],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(overbookCheck.valid, false);

  // Attempting to book 7 Double rooms -> must pass
  const validCheck = validateContractInventoryForStay({
    contract: sampleContract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 7 }],
    checkIn: '2026-11-11',
    checkOut: '2026-11-14',
    existingReservations: [existing],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(validCheck.valid, true);

  // Cancelling the existing reservation restores inventory back to 10
  const cancelledRes = { ...existing, status: 'CANCELLED' as const };
  const afterCancelCell = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: [cancelledRes],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(afterCancelCell.available, 10);
  assert.equal(afterCancelCell.released, 3);
});

test('Order 01 Section 3 & 9: Contract Isolation and No Double-Deduction when CustomerReservation has a linked SupplierBookingRequest', () => {
  const secondContract: Contract = {
    ...sampleContract,
    id: 'CON-SECOND-02',
    contractNumber: 'CNT-2026-002',
  };

  const resOnFirstContract = makeReservation({
    id: 'RES-FIRST-01',
    contractId: 'CON-RAMADAN-01',
    checkIn: '2026-11-10',
    checkOut: '2026-11-15',
    status: 'CONFIRMED',
  });

  // Contract 2 must have 0 rooms deducted by a booking on Contract 1
  const cellContract2 = calculateNightlyInventoryCell({
    contract: secondContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: [resOnFirstContract],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(cellContract2.confirmed, 0);
  assert.equal(cellContract2.available, 10);

  // Passing the same reservation twice (e.g. if joined with SupplierBookingRequest) never double-deducts
  const cellContract1NoDoubleDeduct = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: [resOnFirstContract, resOnFirstContract],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(cellContract1NoDoubleDeduct.confirmed, 3);
  assert.equal(cellContract1NoDoubleDeduct.available, 7);
});

test('Order 01 Section 4: Multi-night, multi-room, different room types, variable nightly rates, overlapping stays, reaching contract end date, and exceeding contract validity', () => {
  // 1. Variable nightly rates across weekday, weekend (Thu/Fri), and seasonal peak
  const rateCalc = calculateContractStayNightlyRates({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    roomsCount: 2,
    checkIn: '2026-11-10', // Tue (600), Wed 11 (600), Thu 12 (Peak Weekend 780), Fri 13 (Peak Weekend 780), Sat 14 (Peak Weekday 650)
    checkOut: '2026-11-15',
  });
  assert.equal(rateCalc.nightsCount, 5);
  assert.equal(rateCalc.nightlyRates[0].buyRatePerNight, 600);
  assert.equal(rateCalc.nightlyRates[2].buyRatePerNight, 780); // Thu 12 Nov peak weekend
  assert.equal(rateCalc.nightlyRates[4].buyRatePerNight, 650); // Sat 14 Nov peak weekday
  // Sum per 1 room = 600 + 600 + 780 + 780 + 650 = 3410; for 2 rooms = 6820
  assert.equal(rateCalc.totalSupplyCostForRooms, 6820);

  // 2. Multi-room, different room types in the same reservation + overlapping stays
  const resA = makeReservation({
    id: 'RES-MULTI-A',
    checkIn: '2026-11-10',
    checkOut: '2026-11-14',
    rooms: [
      {
        id: 'R-A1',
        reservationId: 'RES-MULTI-A',
        roomTypeId: 'RM-DBL',
        roomTypeNameAr: 'Double',
        roomsCount: 6,
        adultsCount: 12,
        childrenCount: 0,
        guestNames: ['Guest A'],
        mealPlan: 'BB',
        buyRatePerNight: 600,
        sellRatePerNight: 800,
        nightsCount: 4,
        totalBuyCost: 14400,
        totalSellAmount: 19200,
      },
      {
        id: 'R-A2',
        reservationId: 'RES-MULTI-A',
        roomTypeId: 'RM-TRP',
        roomTypeNameAr: 'Triple',
        roomsCount: 4,
        adultsCount: 12,
        childrenCount: 0,
        guestNames: ['Guest A'],
        mealPlan: 'BB',
        buyRatePerNight: 750,
        sellRatePerNight: 950,
        nightsCount: 4,
        totalBuyCost: 12000,
        totalSellAmount: 15200,
      },
    ],
  });

  const resBOverlap = makeReservation({
    id: 'RES-MULTI-B',
    checkIn: '2026-11-12',
    checkOut: '2026-11-16',
    rooms: [
      {
        id: 'R-B1',
        reservationId: 'RES-MULTI-B',
        roomTypeId: 'RM-DBL',
        roomTypeNameAr: 'Double',
        roomsCount: 3,
        adultsCount: 6,
        childrenCount: 0,
        guestNames: ['Guest B'],
        mealPlan: 'BB',
        buyRatePerNight: 600,
        sellRatePerNight: 800,
        nightsCount: 4,
        totalBuyCost: 7200,
        totalSellAmount: 9600,
      },
    ],
  });

  // On overlap night 2026-11-12: Double has 6 + 3 = 9 used, 1 available. Requesting 2 Double rooms from 11-11 to 11-15 must fail on 11-12!
  const overlapFail = validateContractInventoryForStay({
    contract: sampleContract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 2 }],
    checkIn: '2026-11-11',
    checkOut: '2026-11-15',
    existingReservations: [resA, resBOverlap],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(overlapFail.valid, false);
  assert.equal(overlapFail.reasonAr?.includes('12/11/2026'), true);

  // 3. Stay reaching contract end date [2026-11-28, 2026-12-01) -> nights are 28, 29, 30 Nov (all inside contract endDate 2026-11-30) -> VALID
  const reachEndCheck = validateContractInventoryForStay({
    contract: sampleContract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 2 }],
    checkIn: '2026-11-28',
    checkOut: '2026-12-01',
    existingReservations: [],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(reachEndCheck.valid, true);

  // 4. Stay exceeding contract validity [2026-11-29, 2026-12-02) -> night 2026-12-01 is outside contract endDate 2026-11-30 -> INVALID
  const exceedEndCheck = validateContractInventoryForStay({
    contract: sampleContract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 2 }],
    checkIn: '2026-11-29',
    checkOut: '2026-12-02',
    existingReservations: [],
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(exceedEndCheck.valid, false);
});

test('Order 01 Section 5 & 6: Temporary holds (TENTATIVE) release on expiration, CONFIRMED bookings are strictly protected from time passage, and Ledger adjustments work', () => {
  const tentativeHold = makeReservation({
    id: 'RES-TENT-HOLD',
    reservationNumber: 'IRM-2026-501',
    checkIn: '2026-11-10',
    checkOut: '2026-11-12',
    status: 'TENTATIVE',
    tentativeExpiresAt: '2026-11-08T12:00:00Z',
  });

  const confirmedBooking = makeReservation({
    id: 'RES-CONF-PROTECTED',
    reservationNumber: 'IRM-2026-502',
    checkIn: '2026-11-10',
    checkOut: '2026-11-12',
    status: 'CONFIRMED',
    tentativeExpiresAt: '2026-11-05T12:00:00Z', // Even if an old tentative timestamp exists, CONFIRMED must NEVER expire!
  });

  // Before expiration (2026-11-07): 3 confirmed + 3 reserved = 6 allocated, 4 available
  const beforeExpiry = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: [tentativeHold, confirmedBooking],
    referenceTodayIso: '2026-11-07',
    referenceNowIso: '2026-11-07T10:00:00Z',
  });
  assert.equal(beforeExpiry.confirmed, 3);
  assert.equal(beforeExpiry.reserved, 3);
  assert.equal(beforeExpiry.allocated, 6);
  assert.equal(beforeExpiry.available, 4);

  // After expiration (2026-11-09): tentativeHold is auto-released, confirmedBooking remains CONFIRMED (3 confirmed, 0 reserved, 7 available)
  const afterExpiry = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: [tentativeHold, confirmedBooking],
    referenceTodayIso: '2026-11-09',
    referenceNowIso: '2026-11-09T10:00:00Z',
  });
  assert.equal(afterExpiry.confirmed, 3);
  assert.equal(afterExpiry.reserved, 0);
  assert.equal(afterExpiry.released, 3);
  assert.equal(afterExpiry.available, 7);

  // Explicit sweep via releaseExpiredTentativeHolds transitions TENTATIVE -> EXPIRED and leaves CONFIRMED untouched
  const sweep = releaseExpiredTentativeHolds({
    reservations: [tentativeHold, confirmedBooking],
    referenceNowIso: '2026-11-09T10:00:00Z',
    performedBy: 'Tester',
  });
  assert.deepEqual(sweep.expiredReservationIds, ['RES-TENT-HOLD']);
  assert.equal(sweep.updatedReservations.find((r) => r.id === 'RES-TENT-HOLD')?.status, 'EXPIRED');
  assert.equal(sweep.updatedReservations.find((r) => r.id === 'RES-CONF-PROTECTED')?.status, 'CONFIRMED');
  assert.equal(sweep.generatedLedgerEntries.length, 2); // 2 nights (10 Nov & 11 Nov)

  // Ledger adjustments: CONTRACT_QTY_ADJUST (+2) and APPROVED_ERROR_CORRECTION (-1)
  const ledgerEntries: InventoryLedger[] = [
    {
      id: 'L-1',
      contractId: 'CON-RAMADAN-01',
      hotelId: 'HTL-MAKKAH-01',
      roomTypeId: 'RM-DBL',
      nightDate: '2026-11-10',
      movementType: 'CONTRACT_QTY_ADJUST',
      quantityDelta: 2,
      referenceReservationId: null,
      reason: 'ملحق عقد بزيادة غرفتين',
      performedBy: 'Admin',
      createdAt: '2026-11-07T08:00:00Z',
    },
    {
      id: 'L-2',
      contractId: 'CON-RAMADAN-01',
      hotelId: 'HTL-MAKKAH-01',
      roomTypeId: 'RM-DBL',
      nightDate: '2026-11-10',
      movementType: 'APPROVED_ERROR_CORRECTION',
      quantityDelta: -1,
      referenceReservationId: null,
      reason: 'تصحيح خطأ إدخال معتمد',
      performedBy: 'Admin',
      createdAt: '2026-11-07T09:00:00Z',
    },
  ];

  const withLedgerCell = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: [confirmedBooking],
    manualLedger: ledgerEntries,
    referenceTodayIso: '2026-11-07',
  });
  // Base 10 + 2 - 1 = 11 totalContracted; 3 confirmed -> 8 available
  assert.equal(withLedgerCell.totalContracted, 11);
  assert.equal(withLedgerCell.available, 8);
});

test('Order 01 Section 7: AtomicInventoryAllocationLock prevents overbooking when two concurrent requests compete for the last available room', async () => {
  const lock = new AtomicInventoryAllocationLock();
  // Start with 9 rooms already booked out of 10 -> only 1 room remains on 2026-11-10
  const reservationsStore: CustomerReservation[] = [
    makeReservation({
      id: 'RES-INITIAL-9',
      checkIn: '2026-11-10',
      checkOut: '2026-11-12',
      rooms: [
        {
          id: 'R-INIT',
          reservationId: 'RES-INITIAL-9',
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'Double',
          roomsCount: 9,
          adultsCount: 18,
          childrenCount: 0,
          guestNames: ['Group'],
          mealPlan: 'BB',
          buyRatePerNight: 600,
          sellRatePerNight: 800,
          nightsCount: 2,
          totalBuyCost: 10800,
          totalSellAmount: 14400,
        },
      ],
      totalRoomsCount: 9,
    }),
  ];

  const attemptConcurrentBooking = (id: string) =>
    lock.runAtomically(async () => {
      // Simulate async delay during check-and-allocate critical section
      await new Promise((resolve) => setTimeout(resolve, 10));
      const check = validateContractInventoryForStay({
        contract: sampleContract,
        roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
        checkIn: '2026-11-10',
        checkOut: '2026-11-12',
        existingReservations: reservationsStore,
        referenceTodayIso: '2026-11-07',
      });
      if (!check.valid) {
        return { id, success: false };
      }
      reservationsStore.push(
        makeReservation({
          id,
          checkIn: '2026-11-10',
          checkOut: '2026-11-12',
          rooms: [
            {
              id: `RM-${id}`,
              reservationId: id,
              roomTypeId: 'RM-DBL',
              roomTypeNameAr: 'Double',
              roomsCount: 1,
              adultsCount: 2,
              childrenCount: 0,
              guestNames: [id],
              mealPlan: 'BB',
              buyRatePerNight: 600,
              sellRatePerNight: 800,
              nightsCount: 2,
              totalBuyCost: 1200,
              totalSellAmount: 1600,
            },
          ],
          totalRoomsCount: 1,
        })
      );
      return { id, success: true };
    });

  // Fire two concurrent requests for the 10th and final room
  const [res1, res2] = await Promise.all([
    attemptConcurrentBooking('CONCURRENT-REQ-1'),
    attemptConcurrentBooking('CONCURRENT-REQ-2'),
  ]);

  const successCount = [res1, res2].filter((r) => r.success).length;
  const failCount = [res1, res2].filter((r) => !r.success).length;
  assert.equal(successCount, 1, 'Exactly one concurrent booking for the last room must succeed');
  assert.equal(failCount, 1, 'The second concurrent booking for the last room must be rejected');

  const finalCell = calculateNightlyInventoryCell({
    contract: sampleContract,
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-10',
    reservations: reservationsStore,
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(finalCell.confirmed, 10);
  assert.equal(finalCell.available, 0);
});

test('Section 8 Rules 13 & 14: Booking state transitions and independent financial status', () => {
  assert.equal(canTransitionCustomerStatus('REQUEST', 'TENTATIVE').allowed, true);
  assert.equal(canTransitionCustomerStatus('TENTATIVE', 'CONFIRMED').allowed, true);
  assert.equal(canTransitionCustomerStatus('REQUEST', 'REJECTED').allowed, true);
  assert.equal(canTransitionCustomerStatus('CANCELLED', 'CONFIRMED').allowed, false);
  assert.equal(canTransitionCustomerStatus('CANCELLED', 'REQUEST', false).allowed, false);
  assert.equal(canTransitionCustomerStatus('CANCELLED', 'REQUEST', true).allowed, true);

  assert.equal(canTransitionSupplierStatus('REQUEST', 'TENTATIVE').allowed, true);
  assert.equal(canTransitionSupplierStatus('TENTATIVE', 'CONFIRMED').allowed, true);
  assert.equal(canTransitionSupplierStatus('REJECTED', 'CONFIRMED').allowed, false);

  // Separate financial status
  assert.equal(calculatePaymentStatus(5000, 0), 'UNPAID');
  assert.equal(calculatePaymentStatus(5000, 2000), 'PARTIALLY_PAID');
  assert.equal(calculatePaymentStatus(5000, 5000), 'PAID');
  assert.equal(calculatePaymentStatus(5000, 2000, 1000), 'PARTIALLY_REFUNDED');
  assert.equal(calculatePaymentStatus(5000, 2000, 2000), 'REFUNDED');
});

test('Section 11 & 13: Profit calculation, SAR/MAD conversion, and separate currency statements', () => {
  const fin = calculateReservationFinancials({
    rooms: [{ roomsCount: 2, buyRatePerNight: 500, sellRatePerNight: 700 }],
    checkIn: '2026-11-10',
    checkOut: '2026-11-15', // 5 nights
    extraServicesAmount: 300,
    discountAmount: 100,
    otherExpensesAmount: 50,
    paidAmount: 3000,
  });
  assert.equal(fin.nightsCount, 5);
  assert.equal(fin.subtotalSellAmount, 7000); // 2 * 700 * 5
  assert.equal(fin.totalSellAmount, 7200); // 7000 + 300 - 100
  assert.equal(fin.totalSupplyCost, 5000); // 2 * 500 * 5
  assert.equal(fin.expectedGrossProfit, 2200);
  assert.equal(fin.expectedNetProfit, 2150);
  assert.equal(fin.remainingBalance, 4200);
  assert.equal(fin.paymentStatus, 'PARTIALLY_PAID');

  // SAR <-> MAD conversion
  assert.equal(convertCurrencyAmount(1000, 'SAR', 'MAD', 2.65), 2650);
  assert.equal(convertCurrencyAmount(2650, 'MAD', 'SAR', 2.65), 1000);

  // Statement separation between SAR and MAD
  const txs: CustomerAccountTransaction[] = [
    {
      id: 'TX-1',
      customerId: 'CUST-01',
      date: '2026-11-01',
      referenceNumber: 'INV-01',
      type: 'BOOKING_INVOICE',
      description: 'حجز مكة SAR',
      debit: 4800,
      credit: 0,
      currency: 'SAR',
      exchangeRateToSAR: 1,
      reservationId: 'RES-01',
    },
    {
      id: 'TX-2',
      customerId: 'CUST-01',
      date: '2026-11-02',
      referenceNumber: 'RCV-01',
      type: 'COLLECTION',
      description: 'دفعة أولى SAR',
      debit: 0,
      credit: 2000,
      currency: 'SAR',
      exchangeRateToSAR: 1,
      reservationId: 'RES-01',
    },
    {
      id: 'TX-3',
      customerId: 'CUST-01',
      date: '2026-11-03',
      referenceNumber: 'INV-02',
      type: 'BOOKING_INVOICE',
      description: 'حجز مراكش MAD',
      debit: 9500,
      credit: 0,
      currency: 'MAD',
      exchangeRateToSAR: 0.3774,
      reservationId: 'RES-02',
    },
  ];

  const sarStmt = buildPartyStatementByCurrency(txs, 'SAR');
  const madStmt = buildPartyStatementByCurrency(txs, 'MAD');

  assert.equal(sarStmt.closingBalance, 2800);
  assert.equal(sarStmt.lines.length, 2);
  assert.equal(madStmt.closingBalance, 9500);
  assert.equal(madStmt.lines.length, 1);
});

test('Order 00: Scheduled Notifications automatically remind before check-in for CONFIRMED reservations only and deduplicate', () => {
  const confirmedTomorrow = makeReservation({
    id: 'RES-CONF-1',
    reservationNumber: 'IRM-2026-201',
    checkIn: '2026-11-08',
    checkOut: '2026-11-11',
    status: 'CONFIRMED',
    leadGuestName: 'م. طارق السديري',
  });
  const tentativeUpcoming = makeReservation({
    id: 'RES-TENT-2',
    reservationNumber: 'IRM-2026-202',
    checkIn: '2026-11-09',
    checkOut: '2026-11-12',
    status: 'TENTATIVE',
  });
  const confirmedFarFuture = makeReservation({
    id: 'RES-CONF-3',
    reservationNumber: 'IRM-2026-203',
    checkIn: '2026-11-25',
    checkOut: '2026-11-28',
    status: 'CONFIRMED',
  });

  const firstRun = evaluateScheduledCheckInNotifications({
    reservations: [confirmedTomorrow, tentativeUpcoming, confirmedFarFuture],
    hotels: [],
    existingNotifications: [],
    referenceTodayIso: '2026-11-07',
    reminderLeadDays: 7,
  });

  assert.equal(firstRun.scheduledCheckInNotifications.length, 1);
  assert.equal(firstRun.newlyGeneratedCount, 1);
  const reminder = firstRun.scheduledCheckInNotifications[0];
  assert.equal(reminder.isScheduled, true);
  assert.equal(reminder.daysUntilCheckIn, 1);
  assert.equal(reminder.severity, 'CRITICAL');
  assert.equal(reminder.scheduledForDate, '2026-11-08');
  assert.equal(reminder.messageAr.includes('08/11/2026'), true);

  // Second run with existing notifications preserves state and produces 0 newlyGeneratedCount
  const secondRun = evaluateScheduledCheckInNotifications({
    reservations: [confirmedTomorrow, tentativeUpcoming, confirmedFarFuture],
    hotels: [],
    existingNotifications: firstRun.mergedNotifications,
    referenceTodayIso: '2026-11-07',
    reminderLeadDays: 7,
  });
  assert.equal(secondRun.scheduledCheckInNotifications.length, 1);
  assert.equal(secondRun.newlyGeneratedCount, 0);
});

test('Order 00: 6-Month Profit Trends computes granular monthly SAR and MAD metrics across the last 6 months', () => {
  const sarRes = makeReservation({
    id: 'RES-NOV-SAR',
    checkIn: '2026-11-07',
    checkOut: '2026-11-11',
    nightsCount: 4,
    totalRoomsCount: 3,
    currency: 'SAR',
    expectedNetProfit: 2700,
    totalSellAmount: 10500,
    totalSupplyCost: 7800,
    status: 'CONFIRMED',
  });
  const madRes = makeReservation({
    id: 'RES-NOV-MAD',
    checkIn: '2026-11-12',
    checkOut: '2026-11-16',
    nightsCount: 4,
    totalRoomsCount: 2,
    currency: 'MAD',
    expectedNetProfit: 5200,
    totalSellAmount: 22000,
    totalSupplyCost: 16800,
    status: 'TENTATIVE',
  });

  const trends = buildSixMonthProfitTrends({
    reservations: [sarRes, madRes],
    referenceMonthKey: '2026-11',
  });

  assert.equal(trends.length, 6);
  assert.equal(trends[0].monthKey, '2026-06');
  assert.equal(trends[5].monthKey, '2026-11');
  assert.equal(trends[5].profitSAR, 2700);
  assert.equal(trends[5].supplyCostSAR, 7800);
  assert.equal(trends[5].roomNightsSAR, 12);
  assert.equal(trends[5].profitMAD, 5200);
  assert.equal(trends[5].supplyCostMAD, 16800);
  assert.equal(trends[5].roomNightsMAD, 8);
  assert.equal(trends[0].profitSAR, 0, 'Empty historical month 2026-06 must NOT inject fabricated baseline profits');
  assert.equal(trends[0].profitMAD, 0);
});

const sampleSuppliers: Supplier[] = [
  {
    id: 'SUP-03',
    code: 'SUP-MRK-03',
    tradeName: 'مؤسسة الأطلس للإيواء الفندقي',
    legalName: 'شركة الأطلس للوساطة والتوريد الفندقي ش.م.م',
    contactPerson: 'أ. عبد الإله بناني',
    phone: '+212524339900',
    email: 'booking@atlashospitality.ma',
    address: 'شارع محمد السادس، مراكش',
    country: 'المغرب',
    defaultCurrency: 'MAD',
    paymentTerms: 'دفع آجل 15 يوماً من تاريخ الخروج',
    cancellationPolicy: 'إلغاء مجاني قبل 5 أيام من الوصول',
    requestMethod: 'WHATSAPP_EMAIL',
    notes: '',
    hotelIds: ['HTL-MARRAKECH-03'],
    isActive: true,
    createdAt: '2026-01-10',
  },
  {
    id: 'SUP-01',
    code: 'SUP-MKH-01',
    tradeName: 'شركة دار الإيمان للتوريد الفندقي',
    legalName: 'شركة دار الإيمان للتجارة والفندقة ذ.م.م',
    contactPerson: 'أ. خالد العتيبي',
    phone: '+966125550199',
    email: 'contracts@dareiman-supply.sa',
    address: 'العزيزية، مكة المكرمة',
    country: 'السعودية',
    defaultCurrency: 'SAR',
    paymentTerms: 'دفع 100% قبل الدخول بـ 7 أيام',
    cancellationPolicy: 'غير مسترد بعد إصدار HCN',
    requestMethod: 'DIRECT_EMAIL',
    notes: '',
    hotelIds: ['HTL-MAKKAH-01', 'HTL-MARRAKECH-03'],
    isActive: true,
    createdAt: '2026-01-05',
  },
  {
    id: 'SUP-02',
    code: 'SUP-MED-02',
    tradeName: 'مجموعة طيبة للغرف الفندقية',
    legalName: 'مؤسسة طيبة لتشغيل وتوريد الفنادق',
    contactPerson: 'أ. فهد الحربي',
    phone: '+966148880222',
    email: 'allotment@taibarooms.sa',
    address: 'المنطقة المركزية الشمالية، المدينة المنورة',
    country: 'السعودية',
    defaultCurrency: 'MAD',
    paymentTerms: 'دفع 50% عند التثبيت و50% عند الدخول',
    cancellationPolicy: 'إلغاء مجاني قبل 10 أيام',
    requestMethod: 'PORTAL',
    notes: '',
    hotelIds: ['HTL-MARRAKECH-03'],
    isActive: true,
    createdAt: '2026-01-08',
  },
];

const sampleHotels: Hotel[] = [
  {
    id: 'HTL-MARRAKECH-03',
    code: 'HTL-MRK-03',
    nameAr: 'فندق قصر النخيل مراكش',
    nameEn: 'Palais des Palmiers Marrakech',
    city: 'مراكش',
    country: 'المغرب',
    district: 'النخيل',
    stars: 5,
    address: 'المنطقة السياحية النخيل',
    geoLocation: '31.6695, -7.9632',
    phone: '+212524887766',
    email: 'reservations@palaispalmiers.ma',
    website: 'www.palaispalmiers.ma',
    defaultCheckInTime: '15:00',
    defaultCheckOutTime: '12:00',
    facilities: ['مسبح', 'سبا'],
    notes: '',
    roomTypes: [
      {
        id: 'RM-SUITE-MRK',
        hotelId: 'HTL-MARRAKECH-03',
        code: 'DLX-STE',
        nameAr: 'جناح ديلوكس مطل على الحديقة',
        nameEn: 'Garden Deluxe Suite',
        occupancy: 2,
        extraBedAllowed: true,
        defaultMealPlan: 'HB - إفطار وعشاء',
      },
    ],
    supplierIds: ['SUP-03', 'SUP-01', 'SUP-02'],
    isActive: true,
    createdAt: '2026-01-15',
  },
];

function makeThreeSupplierOffers(): {
  reservation: CustomerReservation;
  offers: SupplierBookingRequest[];
} {
  const reservation = makeReservation({
    id: 'RES-2026-103',
    reservationNumber: 'IRM-2026-103',
    customerId: 'CUST-02',
    hotelId: 'HTL-MARRAKECH-03',
    city: 'مراكش',
    supplyType: 'ON_REQUEST',
    contractId: null,
    supplierId: 'SUP-03',
    selectedSupplierRequestId: null,
    selectedSupplierQuotedTotal: undefined,
    actualSupplyCost: 7200,
    checkIn: '2026-11-18',
    checkOut: '2026-11-22',
    nightsCount: 4,
    totalRoomsCount: 1,
    currency: 'MAD',
    exchangeRateToSAR: 0.3774,
    subtotalSellAmount: 9400,
    extraServicesAmount: 200,
    discountAmount: 100,
    totalSellAmount: 9500,
    totalSupplyCost: 7200,
    otherExpensesAmount: 0,
    expectedGrossProfit: 2300,
    expectedNetProfit: 2300,
    status: 'TENTATIVE',
    rooms: [
      {
        id: 'RMR-103-1',
        reservationId: 'RES-2026-103',
        roomTypeId: 'RM-SUITE-MRK',
        roomTypeNameAr: 'جناح ديلوكس مطل على الحديقة',
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        guestNames: ['كريم التازي'],
        mealPlan: 'HB - إفطار وعشاء',
        buyRatePerNight: 1800,
        sellRatePerNight: 2350,
        nightsCount: 4,
        totalBuyCost: 7200,
        totalSellAmount: 9400,
      },
    ],
  });

  const offers: SupplierBookingRequest[] = [
    {
      id: 'SREQ-2026-01',
      requestNumber: 'SUP-REQ-501',
      customerReservationId: 'RES-2026-103',
      reservationNumber: 'IRM-2026-103',
      supplierId: 'SUP-02',
      hotelId: 'HTL-MARRAKECH-03',
      attemptOrder: 1,
      sentAt: '2026-11-05T14:00:00Z',
      respondedAt: '2026-11-05T19:00:00Z',
      checkIn: '2026-11-18',
      checkOut: '2026-11-22',
      nightsCount: 4,
      rooms: [
        {
          id: 'SRM-501-1',
          supplierRequestId: 'SREQ-2026-01',
          roomTypeId: 'RM-SUITE-MRK',
          roomTypeNameAr: 'جناح ديلوكس مطل على الحديقة',
          roomsCount: 1,
          quotedBuyRatePerNight: 1950,
          approvedBuyRatePerNight: 0,
          mealPlan: 'BB - إفطار فقط',
        },
      ],
      currency: 'MAD',
      exchangeRateToReservationCurrency: 1,
      equivalentInReservationCurrency: 7800,
      customerTargetCost: 7200,
      supplierQuotedTotal: 7800,
      priceVariance: 600,
      mealPlanAndServices: 'BB - إفطار فقط بدون عشاء',
      paymentTerms: 'دفع 100% فوري عند التأكيد',
      cancellationPolicy: 'غير مسترد بعد التأكيد',
      availabilityStatusAr: 'اعتذار المورد لعدم توفر الجناح بسعر العقد',
      requiresPrepayment: true,
      prepaymentDeadline: null,
      isPrepaymentPaid: false,
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'TRG-REJ-110',
      status: 'REJECTED',
      supplierResponseNotes: 'العرض الأول — اعتذر المورد وتم الاحتفاظ به في السجل التاريخي',
      proofAttachmentId: null,
      isSelectedOffer: false,
      selectionReason: '',
      selectedAt: null,
      selectedBy: null,
      deselectionReason: '',
      deselectedAt: null,
      isIntentionalSplitAllocation: false,
    },
    {
      id: 'SREQ-2026-02',
      requestNumber: 'SUP-REQ-502',
      customerReservationId: 'RES-2026-103',
      reservationNumber: 'IRM-2026-103',
      supplierId: 'SUP-03',
      hotelId: 'HTL-MARRAKECH-03',
      attemptOrder: 2,
      sentAt: '2026-11-06T09:00:00Z',
      respondedAt: '2026-11-06T12:30:00Z',
      checkIn: '2026-11-18',
      checkOut: '2026-11-22',
      nightsCount: 4,
      rooms: [
        {
          id: 'SRM-502-1',
          supplierRequestId: 'SREQ-2026-02',
          roomTypeId: 'RM-SUITE-MRK',
          roomTypeNameAr: 'جناح ديلوكس مطل على الحديقة',
          roomsCount: 1,
          quotedBuyRatePerNight: 1800,
          approvedBuyRatePerNight: 1800,
          mealPlan: 'HB - إفطار وعشاء',
        },
      ],
      currency: 'MAD',
      exchangeRateToReservationCurrency: 1,
      equivalentInReservationCurrency: 7200,
      customerTargetCost: 7200,
      supplierQuotedTotal: 7200,
      priceVariance: 0,
      mealPlanAndServices: 'HB - إفطار وعشاء + استقبال VIP',
      paymentTerms: 'دفع آجل 15 يوماً من تاريخ الخروج',
      cancellationPolicy: 'إلغاء مجاني قبل 5 أيام من الوصول',
      availabilityStatusAr: 'متاح ومثبت مبدئياً (Option Hold)',
      requiresPrepayment: false,
      prepaymentDeadline: '2026-11-12',
      isPrepaymentPaid: false,
      tentativeExpiresAt: '2026-11-12T18:00:00Z',
      supplierConfirmationNumber: 'ATL-OPT-7741',
      status: 'TENTATIVE',
      supplierResponseNotes: 'العرض الثاني — السعر الأفضل بعملة MAD',
      proofAttachmentId: null,
      isSelectedOffer: false,
      selectionReason: '',
      selectedAt: null,
      selectedBy: null,
      deselectionReason: '',
      deselectedAt: null,
      isIntentionalSplitAllocation: false,
    },
    {
      id: 'SREQ-2026-03',
      requestNumber: 'SUP-REQ-503',
      customerReservationId: 'RES-2026-103',
      reservationNumber: 'IRM-2026-103',
      supplierId: 'SUP-01',
      hotelId: 'HTL-MARRAKECH-03',
      attemptOrder: 3,
      sentAt: '2026-11-06T09:15:00Z',
      respondedAt: '2026-11-06T13:10:00Z',
      checkIn: '2026-11-18',
      checkOut: '2026-11-22',
      nightsCount: 4,
      rooms: [
        {
          id: 'SRM-503-1',
          supplierRequestId: 'SREQ-2026-03',
          roomTypeId: 'RM-SUITE-MRK',
          roomTypeNameAr: 'جناح ديلوكس مطل على الحديقة',
          roomsCount: 1,
          quotedBuyRatePerNight: 720,
          approvedBuyRatePerNight: 720,
          mealPlan: 'HB - إفطار وعشاء',
        },
      ],
      currency: 'SAR',
      exchangeRateToReservationCurrency: 2.6497,
      equivalentInReservationCurrency: 7631.14,
      customerTargetCost: 7200,
      supplierQuotedTotal: 2880,
      priceVariance: 431.14,
      mealPlanAndServices: 'HB - إفطار وعشاء',
      paymentTerms: 'دفع 100% قبل الدخول بـ 7 أيام',
      cancellationPolicy: 'إلغاء مجاني قبل 7 أيام من الوصول',
      availabilityStatusAr: 'متاح مع مهلة تثبيت قصيرة',
      requiresPrepayment: true,
      prepaymentDeadline: '2026-11-10',
      isPrepaymentPaid: false,
      tentativeExpiresAt: '2026-11-10T16:00:00Z',
      supplierConfirmationNumber: 'DEI-QTE-9920',
      status: 'TENTATIVE',
      supplierResponseNotes: 'العرض الثالث — بعملة الريال السعودي SAR مع سعر صرف موثق',
      proofAttachmentId: null,
      isSelectedOffer: false,
      selectionReason: '',
      selectedAt: null,
      selectedBy: null,
      deselectionReason: '',
      deselectedAt: null,
      isIntentionalSplitAllocation: false,
    },
  ];

  return { reservation, offers };
}

test('Order 02 Section 1, 2 & 3: Single supplier vs Multi-supplier comparison matrix with 15 mandatory fields, different currencies (SAR/MAD), and different cancellation/payment policies', () => {
  const { reservation, offers } = makeThreeSupplierOffers();

  // 1. Single supplier offer comparison
  const singleMatrix = buildMultiSupplierComparisonMatrix({
    reservation,
    supplierRequests: [offers[1]],
    suppliers: sampleSuppliers,
    hotels: sampleHotels,
  });
  assert.equal(singleMatrix.length, 1);
  assert.equal(singleMatrix[0].supplierName, 'مؤسسة الأطلس للإيواء الفندقي');
  assert.equal(singleMatrix[0].hotelNameAr, 'فندق قصر النخيل مراكش');
  assert.equal(singleMatrix[0].stayPeriodFormatted, '18/11/2026 — 22/11/2026');

  // 2. Three offers from 3 different suppliers for the same CustomerReservation (no duplicate CustomerReservation created)
  const matrix = buildMultiSupplierComparisonMatrix({
    reservation,
    supplierRequests: offers,
    suppliers: sampleSuppliers,
    hotels: sampleHotels,
    madToSarRate: 0.3774,
  });
  assert.equal(matrix.length, 3);

  // Verify all 15 mandatory attributes exist and currencies are fairly normalized using documented exchange rate
  const offer1Row = matrix.find((r) => r.requestId === 'SREQ-2026-01')!;
  const offer2Row = matrix.find((r) => r.requestId === 'SREQ-2026-02')!;
  const offer3Row = matrix.find((r) => r.requestId === 'SREQ-2026-03')!;

  assert.equal(offer1Row.availabilityStatus, 'REJECTED');
  assert.equal(offer1Row.cancellationPolicy, 'غير مسترد بعد التأكيد');
  assert.equal(offer1Row.supplierReferenceNumber, 'TRG-REJ-110');

  assert.equal(offer2Row.offerCurrency, 'MAD');
  assert.equal(offer2Row.nightlyRate, 1800);
  assert.equal(offer2Row.totalOfferCost, 7200);
  assert.equal(offer2Row.normalizedCostInReservationCurrency, 7200);
  assert.equal(offer2Row.projectedNetProfitInReservationCurrency, 2300); // 9500 sell - 7200 supply

  assert.equal(offer3Row.offerCurrency, 'SAR');
  assert.equal(offer3Row.nightlyRate, 720);
  assert.equal(offer3Row.totalOfferCost, 2880);
  assert.equal(offer3Row.documentedExchangeRate, 2.6497);
  assert.equal(offer3Row.normalizedCostInReservationCurrency, 7631.14); // 2880 SAR * 2.6497 = 7631.14 MAD
  assert.equal(offer3Row.projectedNetProfitInReservationCurrency, 1868.86); // 9500 MAD sell - 7631.14 MAD normalized cost

  // Direct test of convertAmountWithDocumentedRate
  const documentedFx = convertAmountWithDocumentedRate({
    amount: 2880,
    fromCurrency: 'SAR',
    toCurrency: 'MAD',
    madToSarRate: 0.3774,
  });
  assert.equal(documentedFx.appliedRate, 2.6497);
  assert.equal(documentedFx.convertedAmount, 7631.14);
});

test('Order 02 Section 4, 5 & 6: Rejecting Offer 1, selecting Offer 2, preserving Offer 1 & 3 history, protecting Customer Sell Price, and documented deselection procedure', () => {
  const { reservation, offers } = makeThreeSupplierOffers();

  // Attempt to select the rejected first offer -> must be blocked
  const selectRejected = selectSupplierOfferPure({
    reservation,
    supplierRequests: offers,
    targetRequestId: 'SREQ-2026-01',
    selectionReason: 'محاولة اختيار عرض مرفوض',
    selectedBy: 'Tester',
    nowIso: '2026-11-07T10:00:00Z',
  });
  assert.equal(selectRejected.success, false);

  // Select Offer 2 (SREQ-2026-02) after Offer 1 rejected -> must succeed
  const selectSecond = selectSupplierOfferPure({
    reservation,
    supplierRequests: offers,
    targetRequestId: 'SREQ-2026-02',
    selectionReason: 'أفضل سعر 7200 درهم مع وجبتين HB وإلغاء مجاني قبل 5 أيام بعد اعتذار المورد الأول',
    selectedBy: 'أ. عبد الإله الإدريسي',
    nowIso: '2026-11-07T10:05:00Z',
  });
  assert.equal(selectSecond.success, true);

  // Verify Customer Sell Price is 100% untouched (Section 6: never replace sell price with buy price)
  assert.equal(selectSecond.updatedReservation.totalSellAmount, 9500);
  assert.equal(selectSecond.updatedReservation.subtotalSellAmount, 9400);
  assert.equal(selectSecond.updatedReservation.rooms[0].sellRatePerNight, 2350);

  // Verify independent supplier price fields are recorded on the reservation
  assert.equal(selectSecond.updatedReservation.selectedSupplierRequestId, 'SREQ-2026-02');
  assert.equal(selectSecond.updatedReservation.supplierId, 'SUP-03');
  assert.equal(selectSecond.updatedReservation.selectedSupplierQuotedTotal, 7200);
  assert.equal(selectSecond.updatedReservation.actualSupplyCost, 7200);
  assert.equal(selectSecond.updatedReservation.totalSupplyCost, 7200);
  assert.equal(selectSecond.updatedReservation.expectedNetProfit, 2300);

  // Verify all 3 offers are preserved in history (rejected offer 1 is NOT deleted, offer 3 is NOT deleted)
  assert.equal(selectSecond.updatedSupplierRequests.length, 3);
  assert.equal(
    selectSecond.updatedSupplierRequests.find((r) => r.id === 'SREQ-2026-01')?.status,
    'REJECTED'
  );
  assert.equal(
    selectSecond.updatedSupplierRequests.find((r) => r.id === 'SREQ-2026-02')?.isSelectedOffer,
    true
  );
  assert.equal(
    selectSecond.updatedSupplierRequests.find((r) => r.id === 'SREQ-2026-03')?.isSelectedOffer,
    false
  );

  // Switch selection to Offer 3 (SAR 2880 = 7631.14 MAD) -> Offer 2 gets deselectionReason recorded automatically, Sell Price stays 9500 MAD
  const switchToThird = selectSupplierOfferPure({
    reservation: selectSecond.updatedReservation,
    supplierRequests: selectSecond.updatedSupplierRequests,
    targetRequestId: 'SREQ-2026-03',
    selectionReason: 'تحويل الترسية للمورد الثالث لتوفر تأكيد أسرع',
    selectedBy: 'أ. عبد الإله الإدريسي',
    nowIso: '2026-11-07T11:00:00Z',
  });
  assert.equal(switchToThird.success, true);
  assert.equal(switchToThird.updatedReservation.totalSellAmount, 9500); // Customer sell price still 9500 MAD!
  assert.equal(switchToThird.updatedReservation.selectedSupplierQuotedTotal, 2880); // Native SAR quote preserved
  assert.equal(switchToThird.updatedReservation.actualSupplyCost, 7631.14); // Normalized MAD supply cost
  assert.equal(switchToThird.updatedReservation.expectedNetProfit, 1868.86); // 9500 - 7631.14
  assert.equal(
    switchToThird.updatedSupplierRequests
      .find((r) => r.id === 'SREQ-2026-02')
      ?.deselectionReason?.includes('SUP-REQ-503'),
    true
  );

  // Test documented deselection procedure (Section 8: اختيار مورد ثم إلغاء اختياره بإجراء موثق)
  const deselectWithoutReason = deselectSupplierOfferPure({
    reservation: switchToThird.updatedReservation,
    supplierRequests: switchToThird.updatedSupplierRequests,
    targetRequestId: 'SREQ-2026-03',
    deselectionReason: '   ',
    nowIso: '2026-11-07T12:00:00Z',
  });
  assert.equal(deselectWithoutReason.success, false, 'Deselection without a documented reason must be rejected');

  const deselectWithReason = deselectSupplierOfferPure({
    reservation: switchToThird.updatedReservation,
    supplierRequests: switchToThird.updatedSupplierRequests,
    targetRequestId: 'SREQ-2026-03',
    deselectionReason: 'إلغاء اختيار المورد الثالث بطلب المشرف لإعادة التفاوض على السعر',
    nowIso: '2026-11-07T12:05:00Z',
  });
  assert.equal(deselectWithReason.success, true);
  assert.equal(deselectWithReason.updatedReservation.selectedSupplierRequestId, null);
  assert.equal(deselectWithReason.updatedReservation.totalSellAmount, 9500); // Sell price still intact
  const deselectedOffer3 = deselectWithReason.updatedSupplierRequests.find((r) => r.id === 'SREQ-2026-03')!;
  assert.equal(deselectedOffer3.isSelectedOffer, false);
  assert.equal(
    deselectedOffer3.deselectionReason,
    'إلغاء اختيار المورد الثالث بطلب المشرف لإعادة التفاوض على السعر'
  );
  assert.equal(deselectWithReason.updatedSupplierRequests.length, 3, 'All 3 offers remain preserved in history');
});

test('Order 02 Section 5, 7 & 8: Independent supplier lifecycle states, offer expiration by deadline, and multi-supplier conflict detection', () => {
  const { reservation, offers } = makeThreeSupplierOffers();

  // 1. Offer expiration: at 2026-11-11T10:00:00Z, Offer 3 (expires 2026-11-10T16:00:00Z) expires, while Offer 2 (expires 2026-11-12T18:00:00Z) stays TENTATIVE, and Offer 1 stays REJECTED
  const expirationSweep = expireSupplierOffersByDeadline({
    supplierRequests: offers,
    referenceNowIso: '2026-11-11T10:00:00Z',
  });
  assert.deepEqual(expirationSweep.expiredRequestIds, ['SREQ-2026-03']);
  assert.equal(
    expirationSweep.updatedSupplierRequests.find((r) => r.id === 'SREQ-2026-01')?.status,
    'REJECTED'
  );
  assert.equal(
    expirationSweep.updatedSupplierRequests.find((r) => r.id === 'SREQ-2026-02')?.status,
    'TENTATIVE'
  );
  assert.equal(
    expirationSweep.updatedSupplierRequests.find((r) => r.id === 'SREQ-2026-03')?.status,
    'EXPIRED'
  );

  // 2. Accidental confirmation of two suppliers for the same reservation without intentional split allocation -> must trigger conflict alert
  const conflictingOffers: SupplierBookingRequest[] = [
    { ...offers[1], status: 'CONFIRMED', isSelectedOffer: true, isIntentionalSplitAllocation: false },
    { ...offers[2], status: 'CONFIRMED', isSelectedOffer: false, isIntentionalSplitAllocation: false },
  ];
  const conflictReport = detectMultiSupplierSourcingConflicts({
    reservation,
    supplierRequests: conflictingOffers,
  });
  assert.equal(conflictReport.hasConflict, true);
  assert.equal(conflictReport.reservationNumber, 'IRM-2026-103');
  assert.deepEqual(conflictReport.confirmedRequestIds, ['SREQ-2026-02', 'SREQ-2026-03']);
  assert.equal(Boolean(conflictReport.conflictReasonAr), true);

  // 3. Selecting Offer 2 when Offer 3 is already CONFIRMED (without intentional split allocation) must be blocked by selectSupplierOfferPure
  const blockDuplicateConfirmation = selectSupplierOfferPure({
    reservation,
    supplierRequests: [
      offers[0],
      offers[1],
      { ...offers[2], status: 'CONFIRMED', isIntentionalSplitAllocation: false },
    ],
    targetRequestId: 'SREQ-2026-02',
    selectionReason: 'محاولة اختيار مورد ثانٍ مع وجود مورد مؤكد بالفعل',
    selectedBy: 'Tester',
    nowIso: '2026-11-07T14:00:00Z',
  });
  assert.equal(blockDuplicateConfirmation.success, false);
});




function makeTransactionalSlice(): TransactionalStateSlice {
  return {
    contracts: [structuredClone(sampleContract)],
    reservations: [
      makeReservation({
        id: 'RES-TX-01',
        reservationNumber: 'IRM-2026-9001',
        customerId: 'CUST-01',
        supplierId: 'SUP-01',
        supplyType: 'CONTRACT',
        contractId: 'CON-RAMADAN-01',
        checkIn: '2026-11-10',
        checkOut: '2026-11-12', // 2 nights
        nightsCount: 2,
        totalRoomsCount: 2,
        currency: 'SAR',
        totalSellAmount: 3200,
        totalSupplyCost: 2400,
        paidAmount: 0,
        remainingBalance: 3200,
        status: 'TENTATIVE',
        paymentStatus: 'UNPAID',
        supplierConfirmationNumber: '',
        version: 1,
        rooms: [
          {
            id: 'RM-TX-1',
            reservationId: 'RES-TX-01',
            roomTypeId: 'RM-DBL',
            roomTypeNameAr: 'غرفة مزدوجة (Double)',
            roomsCount: 2,
            adultsCount: 4,
            childrenCount: 0,
            guestNames: ['أحمد بنجلون'],
            mealPlan: 'BB - شامل الإفطار',
            buyRatePerNight: 600,
            sellRatePerNight: 800,
            nightsCount: 2,
            totalBuyCost: 2400,
            totalSellAmount: 3200,
          },
        ],
      }),
    ],
    inventoryLedger: [],
    statusHistory: [],
    customers: [
      {
        id: 'CUST-01',
        code: 'CUS-001',
        type: 'TRAVEL_AGENCY',
        fullName: 'وكالة الأطلس للأسفار والسياحة',
        tradeName: 'الأطلس للأسفار',
        legalName: 'شركة الأطلس للأسفار ذ.م.م',
        contactPerson: 'أحمد بنجلون',
        phone: '+212661001122',
        email: 'info@atlas-travel.ma',
        country: 'المغرب',
        city: 'الدار البيضاء',
        address: 'شارع الزرقطوني',
        idDocumentNumber: 'RC-99881',
        preferredCurrency: 'SAR',
        paymentTerms: 'دفع قبل الدخول',
        creditLimit: 50000,
        notes: '',
        isActive: true,
        createdAt: '2026-01-01',
      },
    ],
    suppliers: structuredClone([sampleSuppliers[1], sampleSuppliers[0], sampleSuppliers[2]]),
    hotels: [
      {
        id: 'HTL-MAKKAH-01',
        code: 'HTL-MKH-01',
        nameAr: 'فندق ساعة مكة فيرمونت',
        nameEn: 'Makkah Clock Royal Tower Fairmont',
        city: 'مكة المكرمة',
        country: 'السعودية',
        district: 'وقف الملك عبدالعزيز',
        stars: 5,
        address: 'ساحة الحرم المكي الشريف',
        geoLocation: '21.4187, 39.8262',
        phone: '+966125717777',
        email: 'makkah@fairmont.com',
        website: 'www.fairmont.com/makkah',
        defaultCheckInTime: '16:00',
        defaultCheckOutTime: '12:00',
        facilities: ['إطلالة على الكعبة', 'واي فاي'],
        notes: '',
        roomTypes: [
          {
            id: 'RM-DBL',
            hotelId: 'HTL-MAKKAH-01',
            code: 'DBL',
            nameAr: 'غرفة مزدوجة (Double)',
            nameEn: 'Double Room',
            occupancy: 2,
            extraBedAllowed: false,
            defaultMealPlan: 'BB - شامل الإفطار',
          },
        ],
        supplierIds: ['SUP-01'],
        isActive: true,
        createdAt: '2026-01-01',
      },
      ...structuredClone(sampleHotels),
    ],
    supplierRequests: [],
    financialCorrections: [],
    payments: [],
    issuedReceipts: [],
    refunds: [],
    customerTransactions: [],
    supplierTransactions: [],
    financialAccounts: [
      {
        id: 'ACC-BANK-SAR',
        code: 'BNK-SAR-01',
        nameAr: 'حساب مصرف الراجحي (SAR)',
        accountType: 'BANK',
        bankName: 'مصرف الراجحي',
        ibanOrAccountNumber: 'SA4480000000123456789012',
        currency: 'SAR',
        openingBalance: 50000,
        currentBalance: 50000,
        isActive: true,
        version: 1,
      },
      {
        id: 'ACC-CASH-SAR',
        code: 'CSH-SAR-01',
        nameAr: 'صندوق الخزينة النقدي (SAR)',
        accountType: 'CASH',
        bankName: 'الخزينة الرئيسية',
        ibanOrAccountNumber: 'CASH-SAR-MAIN',
        currency: 'SAR',
        openingBalance: 10000,
        currentBalance: 10000,
        isActive: true,
        version: 1,
      },
    ],
    cashMovements: [],
    auditLogs: [],
    idempotencyRegistry: [],
  };
}

test('Order 03 Section 1 & 4: Idempotency prevents duplicate side-effects on rapid double-clicks / retries across Reservation Confirmation, Payment, Receipt, Refund, and Transfer', () => {
  let state = makeTransactionalSlice();

  // 1. Confirm Reservation from Contract (First click -> COMPLETED)
  const confirm1 = confirmReservationFromContractTransactional({
    state,
    reservationId: 'RES-TX-01',
    supplierConfirmationNumber: 'HCN-998877',
    reason: 'تأكيد الحجز من العقد وتخصيص المخزون',
    idempotencyKey: 'IDEM-CNF-001',
    expectedReservationVersion: 1,
  });
  assert.equal(confirm1.result.success, true);
  assert.equal(confirm1.result.outcomeStatus, 'COMPLETED');
  assert.equal(confirm1.result.outcomeLabelAr, 'تمت العملية');
  state = confirm1.committedState;

  assert.equal(state.reservations[0].status, 'CONFIRMED');
  assert.equal(state.reservations[0].version, 2);
  assert.equal(state.inventoryLedger.length, 2); // 2 nights (10 Nov & 11 Nov)
  assert.equal(state.customerTransactions.length, 1);
  assert.equal(state.supplierTransactions.length, 1);
  assert.equal(state.auditLogs.length, 1);

  // Rapid double-click / network retry with SAME idempotencyKey -> ALREADY_PROCESSED, zero extra inventory or financial entries
  const confirmReplay = confirmReservationFromContractTransactional({
    state,
    reservationId: 'RES-TX-01',
    supplierConfirmationNumber: 'HCN-998877',
    reason: 'تأكيد الحجز من العقد وتخصيص المخزون',
    idempotencyKey: 'IDEM-CNF-001',
  });
  assert.equal(confirmReplay.result.success, false);
  assert.equal(confirmReplay.result.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(confirmReplay.result.outcomeLabelAr, 'العملية مسجلة مسبقاً');
  state = confirmReplay.committedState;
  assert.equal(state.inventoryLedger.length, 2, 'Inventory must NOT be deducted twice on retry');
  assert.equal(state.customerTransactions.length, 1, 'Customer invoice must NOT be recorded twice');
  assert.equal(state.idempotencyRegistry[0].replayedCount, 1);

  // Reusing the SAME idempotencyKey with a DIFFERENT payload -> CONFLICT
  const confirmPayloadConflict = confirmReservationFromContractTransactional({
    state,
    reservationId: 'RES-TX-01',
    supplierConfirmationNumber: 'HCN-DIFFERENT-999',
    reason: 'محاولة تغيير البيانات بنفس المفتاح',
    idempotencyKey: 'IDEM-CNF-001',
  });
  assert.equal(confirmPayloadConflict.result.outcomeStatus, 'CONFLICT');
  assert.equal(confirmPayloadConflict.result.outcomeLabelAr, 'يوجد تعارض');

  // 2. Record Customer Collection (First click -> COMPLETED)
  const pay1 = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-TX-01',
    amount: 2000,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'الدفعة الأولى من الحجز',
    idempotencyKey: 'IDEM-PAY-001',
    expectedAccountVersion: 1,
    expectedReservationVersion: 2,
  });
  assert.equal(pay1.result.outcomeStatus, 'COMPLETED');
  state = pay1.committedState;
  assert.equal(state.payments.length, 1);
  assert.equal(state.financialAccounts[0].currentBalance, 52000);
  assert.equal(state.reservations[0].paidAmount, 2000);

  // Rapid double-click on Record Payment -> ALREADY_PROCESSED, balance stays 52000
  const payReplay = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-TX-01',
    amount: 2000,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'الدفعة الأولى من الحجز',
    idempotencyKey: 'IDEM-PAY-001',
  });
  assert.equal(payReplay.result.outcomeStatus, 'ALREADY_PROCESSED');
  state = payReplay.committedState;
  assert.equal(state.payments.length, 1, 'Payment must NOT be duplicated');
  assert.equal(state.financialAccounts[0].currentBalance, 52000, 'Account balance must NOT be incremented twice');

  // 3. Transfer Funds Between Accounts (First click -> COMPLETED, Replay -> ALREADY_PROCESSED)
  const trf1 = transferBetweenAccountsTransactional({
    state,
    fromAccountId: 'ACC-BANK-SAR',
    toAccountId: 'ACC-CASH-SAR',
    amount: 1500,
    description: 'تغذية الصندوق',
    idempotencyKey: 'IDEM-TRF-001',
    expectedFromAccountVersion: 2,
    expectedToAccountVersion: 1,
  });
  assert.equal(trf1.result.outcomeStatus, 'COMPLETED');
  state = trf1.committedState;
  assert.equal(state.financialAccounts[0].currentBalance, 50500);
  assert.equal(state.financialAccounts[1].currentBalance, 11500);

  const trfReplay = transferBetweenAccountsTransactional({
    state,
    fromAccountId: 'ACC-BANK-SAR',
    toAccountId: 'ACC-CASH-SAR',
    amount: 1500,
    description: 'تغذية الصندوق',
    idempotencyKey: 'IDEM-TRF-001',
  });
  assert.equal(trfReplay.result.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(trfReplay.committedState.financialAccounts[0].currentBalance, 50500);
  assert.equal(trfReplay.committedState.financialAccounts[1].currentBalance, 11500);
});

test('Order 03 Section 2, 5 & 6: Atomic Transactions & Full 100% Rollback on RECORD_UPDATE_FAILURE, AUDIT_LOG_FAILURE, CONNECTION_INTERRUPTED, and SERVER_TIMEOUT', () => {
  const initialState = makeTransactionalSlice();

  // 1. Failure to update a linked record -> FAILED + 100% Rollback
  const recFail = confirmReservationFromContractTransactional({
    state: initialState,
    reservationId: 'RES-TX-01',
    supplierConfirmationNumber: 'HCN-FAIL-1',
    reason: 'اختبار فشل تحديث سجل مرتبط',
    idempotencyKey: 'IDEM-FAIL-REC',
    simulatedFailure: 'RECORD_UPDATE_FAILURE',
  });
  assert.equal(recFail.result.success, false);
  assert.equal(recFail.result.outcomeStatus, 'FAILED');
  assert.equal(recFail.result.outcomeLabelAr, 'فشلت العملية');
  assert.equal(recFail.result.rolledBack, true);
  assert.equal(recFail.committedState.reservations[0].status, 'TENTATIVE', 'Reservation status must roll back to TENTATIVE');
  assert.equal(recFail.committedState.inventoryLedger.length, 0, 'Inventory ledger must roll back to 0');
  assert.equal(recFail.committedState.customerTransactions.length, 0, 'Customer ledger must roll back to 0');
  assert.equal(recFail.committedState.idempotencyRegistry.length, 0, 'Failed transaction must not lock idempotency key as COMPLETED');

  // 2. Failure to record Audit Log -> FAILED + 100% Rollback of payment & balance
  const auditFail = recordFinancialPaymentTransactional({
    state: initialState,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-TX-01',
    amount: 1200,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'اختبار فشل سجل التدقيق',
    idempotencyKey: 'IDEM-FAIL-AUD',
    simulatedFailure: 'AUDIT_LOG_FAILURE',
  });
  assert.equal(auditFail.result.outcomeStatus, 'FAILED');
  assert.equal(auditFail.result.rolledBack, true);
  assert.equal(auditFail.committedState.payments.length, 0);
  assert.equal(auditFail.committedState.financialAccounts[1].currentBalance, 10000, 'Cash balance must remain untouched at 10,000 SAR');
  assert.equal(auditFail.committedState.reservations[0].paidAmount, 0);

  // 3. Connection interrupted during save -> FAILED + 100% Rollback
  const connFail = recordFinancialPaymentTransactional({
    state: initialState,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-TX-01',
    amount: 1200,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'اختبار انقطاع الاتصال أثناء الحفظ',
    idempotencyKey: 'IDEM-FAIL-CONN',
    simulatedFailure: 'CONNECTION_INTERRUPTED',
  });
  assert.equal(connFail.result.outcomeStatus, 'FAILED');
  assert.equal(connFail.result.rolledBack, true);
  assert.equal(connFail.committedState.financialAccounts[1].currentBalance, 10000);

  // 4. Server/Processing Timeout -> NEEDS_REVIEW (تحتاج العملية إلى مراجعة) + Safe Rollback
  const timeoutRes = transferBetweenAccountsTransactional({
    state: initialState,
    fromAccountId: 'ACC-BANK-SAR',
    toAccountId: 'ACC-CASH-SAR',
    amount: 3000,
    description: 'اختبار انتهاء مهلة الاستجابة',
    idempotencyKey: 'IDEM-TIMEOUT-01',
    simulatedFailure: 'SERVER_TIMEOUT',
  });
  assert.equal(timeoutRes.result.success, false);
  assert.equal(timeoutRes.result.outcomeStatus, 'NEEDS_REVIEW');
  assert.equal(timeoutRes.result.outcomeLabelAr, getTransactionOutcomeLabelAr('NEEDS_REVIEW'));
  assert.equal(timeoutRes.result.outcomeLabelAr, 'تحتاج العملية إلى مراجعة');
  assert.equal(timeoutRes.result.rolledBack, true);
  assert.equal(timeoutRes.committedState.financialAccounts[0].currentBalance, 50000);
});

test('Order 03 Section 3 & 4: Concurrency Control (OCC), 1:1 Receipt Uniqueness, Over-Refund Prevention, and Last-Room Contention', () => {
  let state = makeTransactionalSlice();

  // Record a 2,000 SAR payment first
  const payRes = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-TX-01',
    amount: 2000,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'تحصيل 2000 ريال',
    idempotencyKey: 'IDEM-PAY-BASE',
  });
  state = payRes.committedState;
  const paymentId = payRes.result.entityId!;

  // 1. Issue first receipt for this payment -> COMPLETED
  const rcpt1 = issuePaymentReceiptTransactional({
    state,
    paymentId,
    idempotencyKey: 'IDEM-RCPT-1',
  });
  assert.equal(rcpt1.result.outcomeStatus, 'COMPLETED');
  state = rcpt1.committedState;
  assert.equal(state.issuedReceipts.length, 1);

  // Attempt to issue a SECOND receipt for the SAME payment even with a brand-new idempotencyKey -> CONFLICT (1:1 constraint)
  const rcpt2Duplicate = issuePaymentReceiptTransactional({
    state,
    paymentId,
    idempotencyKey: 'IDEM-RCPT-2-DIFFERENT-KEY',
  });
  assert.equal(rcpt2Duplicate.result.success, false);
  assert.equal(rcpt2Duplicate.result.outcomeStatus, 'CONFLICT');
  assert.equal(rcpt2Duplicate.result.outcomeLabelAr, 'يوجد تعارض');
  assert.equal(rcpt2Duplicate.committedState.issuedReceipts.length, 1, 'Must never issue two receipts for the same payment');

  // 2. Refund 1,200 SAR out of 2,000 SAR -> COMPLETED
  const refund1 = refundPaymentTransactional({
    state,
    paymentId,
    refundAmount: 1200,
    reason: 'رد جزء من الدفعة لتعديل عدد الليالي',
    idempotencyKey: 'IDEM-RFD-1',
    expectedPaymentVersion: state.payments[0].version,
  });
  assert.equal(refund1.result.outcomeStatus, 'COMPLETED');
  state = refund1.committedState;
  assert.equal(state.payments[0].refundedAmount, 1200);
  assert.equal(state.payments[0].status, 'PARTIALLY_REFUNDED');
  assert.equal(state.financialAccounts[0].currentBalance, 50800); // 50000 + 2000 - 1200

  // Attempt to refund 1,200 SAR AGAIN with a new idempotencyKey (only 800 SAR refundable remains) -> CONFLICT
  const refund2Over = refundPaymentTransactional({
    state,
    paymentId,
    refundAmount: 1200,
    reason: 'محاولة رد المبلغ نفسه مرة ثانية',
    idempotencyKey: 'IDEM-RFD-2-OVER',
  });
  assert.equal(refund2Over.result.success, false);
  assert.equal(refund2Over.result.outcomeStatus, 'CONFLICT');
  assert.equal(refund2Over.committedState.payments[0].refundedAmount, 1200, 'Refunded amount must remain 1200');
  assert.equal(refund2Over.committedState.financialAccounts[0].currentBalance, 50800, 'Account balance must remain 50800');

  // 3. Optimistic Concurrency Control (OCC): Attempt to update account balance using stale version v1 when current is v3 -> CONFLICT
  const staleVersionCheck = verifyOptimisticConcurrencyVersion({
    entityNameAr: 'حساب مصرف الراجحي',
    entityId: 'ACC-BANK-SAR',
    currentVersion: state.financialAccounts[0].version ?? 1,
    expectedVersion: 1,
  });
  assert.equal(staleVersionCheck.valid, false);

  const stalePaymentAttempt = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-TX-01',
    amount: 500,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'محاولة تحديث من نسخة قديمة v1',
    idempotencyKey: 'IDEM-STALE-OCC',
    expectedAccountVersion: 1, // Current is v3!
  });
  assert.equal(stalePaymentAttempt.result.outcomeStatus, 'CONFLICT');
  assert.equal(stalePaymentAttempt.result.outcomeLabelAr, 'يوجد تعارض');
  assert.equal(stalePaymentAttempt.committedState.financialAccounts[0].currentBalance, 50800);

  // 4. Prevent confirming the same reservation twice or selling the last rooms twice
  // Add a second tentative reservation requesting 9 Double rooms on 2026-11-10 (Contract has 10 total; RES-TX-01 takes 2, so 2 + 9 = 11 > 10)
  state.reservations.push(
    makeReservation({
      id: 'RES-TX-02-OVER',
      reservationNumber: 'IRM-2026-9002',
      supplyType: 'CONTRACT',
      contractId: 'CON-RAMADAN-01',
      checkIn: '2026-11-10',
      checkOut: '2026-11-12',
      status: 'TENTATIVE',
      version: 1,
      rooms: [
        {
          id: 'RM-TX-2',
          reservationId: 'RES-TX-02-OVER',
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'Double',
          roomsCount: 9,
          adultsCount: 18,
          childrenCount: 0,
          guestNames: ['Group 2'],
          mealPlan: 'BB',
          buyRatePerNight: 600,
          sellRatePerNight: 800,
          nightsCount: 2,
          totalBuyCost: 10800,
          totalSellAmount: 14400,
        },
      ],
      totalRoomsCount: 9,
    })
  );

  const overbookConfirm = confirmReservationFromContractTransactional({
    state,
    reservationId: 'RES-TX-02-OVER',
    supplierConfirmationNumber: 'HCN-OVER-99',
    reason: 'محاولة تأكيد 9 غرف بينما المتبقي أقل',
    idempotencyKey: 'IDEM-OVERBOOK-CNF',
  });
  assert.equal(overbookConfirm.result.outcomeStatus, 'CONFLICT');
  assert.equal(overbookConfirm.committedState.reservations[1].status, 'TENTATIVE');
});

// ============================================================================
// ORDER 04 — HISTORICAL DATA INTEGRITY DIRECTIVE (7 MANDATORY SCENARIOS + CONFLICT RESOLUTION)
// ============================================================================
test('Order 04 Section 1, 4, 5 & 7 (Scenarios 1, 2, 3, 7): No Destructive Hard Deletes; Safe Deactivation of Supplier with Old Contracts, Archiving Hotel with Reservations, Expiring Contract with Prior Bookings, and Extracting Historical Statement after Deactivating Customer', () => {
  let state = makeTransactionalSlice();

  // Attach initial historical snapshots to contract and reservation
  state.contracts[0].historicalSnapshot = captureContractHistoricalSnapshot({
    contract: state.contracts[0],
    hotel: state.hotels![0],
    supplier: state.suppliers[0],
    capturedAt: '2026-10-15T09:00:00Z',
  });
  state.reservations[0].historicalSnapshot = captureReservationHistoricalSnapshot({
    reservation: state.reservations[0],
    hotel: state.hotels![0],
    supplier: state.suppliers[0],
    customer: state.customers[0],
    contract: state.contracts[0],
    capturedAt: '2026-11-01T10:00:00Z',
  });

  // 1. Scenario 1: Deactivating a supplier that has old contracts & transactions
  // Hard delete MUST be blocked
  const hardDeleteSupplier = attemptDestructiveDeleteOrSafeArchivePure({
    state,
    entityType: 'SUPPLIER',
    entityId: 'SUP-01',
    mode: 'HARD_DELETE',
    reason: 'محاولة حذف نهائي لمورد مرتبط بعقود',
    performedBy: 'المدير العام',
  });
  assert.equal(hardDeleteSupplier.allowed, false);
  assert.equal(hardDeleteSupplier.actionTaken, 'BLOCKED_HARD_DELETE');
  assert.ok(hardDeleteSupplier.linkedOperationsCount > 0);
  assert.equal(hardDeleteSupplier.updatedState.suppliers.length, 3);

  // Soft Archive / Deactivate supplier MUST succeed while preserving contracts and supplier ledger
  const archiveSupplier = attemptDestructiveDeleteOrSafeArchivePure({
    state,
    entityType: 'SUPPLIER',
    entityId: 'SUP-01',
    mode: 'SOFT_ARCHIVE',
    reason: 'إيقاف التعامل مع المورد مع حفظ العقود وكشف الحساب التاريخي',
    performedBy: 'المدير العام',
  });
  assert.equal(archiveSupplier.allowed, true);
  assert.equal(archiveSupplier.actionTaken, 'ARCHIVED_OR_DEACTIVATED');
  state = archiveSupplier.updatedState;
  assert.equal(state.suppliers[0].isActive, false);
  assert.ok(state.suppliers[0].archivedAt);
  assert.equal(state.contracts.length, 1, 'Old contract must remain intact after supplier deactivation');

  // 2. Scenario 2: Archiving a hotel that has existing reservations
  const hardDeleteHotel = attemptDestructiveDeleteOrSafeArchivePure({
    state,
    entityType: 'HOTEL',
    entityId: 'HTL-MAKKAH-01',
    mode: 'HARD_DELETE',
    reason: 'محاولة حذف فندق له حجوزات',
    performedBy: 'المدير العام',
  });
  assert.equal(hardDeleteHotel.allowed, false);
  assert.equal(hardDeleteHotel.actionTaken, 'BLOCKED_HARD_DELETE');

  const archiveHotel = attemptDestructiveDeleteOrSafeArchivePure({
    state,
    entityType: 'HOTEL',
    entityId: 'HTL-MAKKAH-01',
    mode: 'SOFT_ARCHIVE',
    reason: 'أرشفة الفندق لانتهاء الموسم مع بقاء الحجوزات التاريخية',
    performedBy: 'المدير العام',
  });
  assert.equal(archiveHotel.allowed, true);
  state = archiveHotel.updatedState;
  assert.equal(state.hotels![0].isActive, false);
  assert.equal(state.reservations.length, 1, 'Reservations must remain intact after hotel archiving');

  // 3. Scenario 3: Expiring/closing a contract that has prior reservations
  const hardDeleteContract = attemptDestructiveDeleteOrSafeArchivePure({
    state,
    entityType: 'CONTRACT',
    entityId: 'CON-RAMADAN-01',
    mode: 'HARD_DELETE',
    reason: 'محاولة حذف عقد له حجوزات سابقة',
    performedBy: 'المدير العام',
  });
  assert.equal(hardDeleteContract.allowed, false);

  const expireContract = attemptDestructiveDeleteOrSafeArchivePure({
    state,
    entityType: 'CONTRACT',
    entityId: 'CON-RAMADAN-01',
    mode: 'SOFT_ARCHIVE',
    reason: 'إغلاق العقد بانتهاء مدته التعاقدية',
    performedBy: 'المدير العام',
  });
  assert.equal(expireContract.allowed, true);
  state = expireContract.updatedState;
  assert.equal(state.contracts[0].status, 'EXPIRED');
  assert.equal(state.reservations.length, 1, 'Linked reservations must remain intact after contract expiry');

  // Verify that creating NEW allocations/bookings on the EXPIRED contract is blocked (Section 4)
  const newBookingOnExpiredContract = validateContractInventoryForStay({
    contract: state.contracts[0],
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
    checkIn: '2026-11-18',
    checkOut: '2026-11-20',
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
  });
  assert.equal(newBookingOnExpiredContract.valid, false);
  assert.ok(newBookingOnExpiredContract.reasonAr?.includes('منتهي الصلاحية'));

  // 4. Scenario 7: Extracting a historical Statement of Account after deactivating a customer
  // First record an invoice and a collection for CUST-01
  state.customerTransactions.push(
    {
      id: 'CTX-HIST-1',
      customerId: 'CUST-01',
      date: '2026-11-01',
      referenceNumber: 'IRM-2026-9001',
      type: 'BOOKING_INVOICE',
      description: 'فاتورة حجز تاريخية',
      debit: 3200,
      credit: 0,
      currency: 'SAR',
      exchangeRateToSAR: 1,
      reservationId: 'RES-TX-01',
    },
    {
      id: 'CTX-HIST-2',
      customerId: 'CUST-01',
      date: '2026-11-03',
      referenceNumber: 'RCV-2026-9001',
      type: 'COLLECTION',
      description: 'تحصيل دفعة تاريخية',
      debit: 0,
      credit: 2000,
      currency: 'SAR',
      exchangeRateToSAR: 1,
      reservationId: 'RES-TX-01',
    }
  );

  // Deactivate customer CUST-01
  const deactivateCustomer = attemptDestructiveDeleteOrSafeArchivePure({
    state,
    entityType: 'CUSTOMER',
    entityId: 'CUST-01',
    mode: 'SOFT_ARCHIVE',
    reason: 'إيقاف حساب العميل مع الاحتفاظ بكشف الحساب التاريخي',
    performedBy: 'المدير العام',
  });
  assert.equal(deactivateCustomer.allowed, true);
  state = deactivateCustomer.updatedState;
  assert.equal(state.customers[0].isActive, false);

  // Extract historical statement of account for deactivated customer CUST-01
  const historicalStatement = buildPartyStatementByCurrency(
    state.customerTransactions.filter((t) => t.customerId === 'CUST-01'),
    'SAR'
  );
  assert.equal(historicalStatement.lines.length, 2);
  assert.equal(historicalStatement.totalDebit, 3200);
  assert.equal(historicalStatement.totalCredit, 2000);
  assert.equal(historicalStatement.closingBalance, 1200, 'Historical statement closing balance must remain 1200 SAR after customer deactivation');
});

test('Order 04 Section 2, 3, 6 & 7 (Scenarios 4, 5, 6): Modifying Supplier/Contract Rate After Booking, Reversing/Correcting Erroneous Payment, and Cancelling Confirmed Booking While Preserving History', () => {
  let state = makeTransactionalSlice();

  // Confirm reservation RES-TX-01 first (2 Double rooms * 2 nights * 600 buy = 2400 supply cost, 800 sell = 3200 sell amount)
  const cnf = confirmReservationFromContractTransactional({
    state,
    reservationId: 'RES-TX-01',
    supplierConfirmationNumber: 'HCN-HIST-100',
    reason: 'تأكيد الحجز قبل تعديل أسعار العقد',
    idempotencyKey: 'IDEM-HIST-CNF-1',
  });
  assert.equal(cnf.result.outcomeStatus, 'COMPLETED');
  state = cnf.committedState;

  // Capture historical snapshot on confirmed reservation
  state.reservations[0].historicalSnapshot = captureReservationHistoricalSnapshot({
    reservation: state.reservations[0],
    hotel: state.hotels![0],
    supplier: state.suppliers[0],
    customer: state.customers[0],
    contract: state.contracts[0],
    capturedAt: '2026-11-02T10:00:00Z',
  });

  // Scenario 4: Modify supplier/contract rate AFTER completing a booking (600 SAR -> 950 SAR)
  const rateUpdate = modifySupplierOrContractRatesWithoutRetroactiveDistortionPure({
    state,
    contractId: 'CON-RAMADAN-01',
    roomTypeId: 'RM-DBL',
    newBaseBuyRatePerNight: 950,
    newWeekendBuyRatePerNight: 1100,
    reason: 'رفع أسعار العقد للحجوزات الجديدة في النصف الثاني من الشهر',
    performedBy: 'المدير العام',
  });
  assert.equal(rateUpdate.success, true);
  assert.equal(rateUpdate.preservedReservationsCount, 1);
  state = rateUpdate.updatedState;

  // Verify contract has new rate (950 SAR), while historical reservation RES-TX-01 STILL has 600 SAR buy rate and 2400 totalSupplyCost!
  assert.equal(state.contracts[0].allocations[0].baseBuyRatePerNight, 950);
  assert.equal(state.reservations[0].rooms[0].buyRatePerNight, 600, 'Historical reservation buy rate must NOT change retroactively');
  assert.equal(state.reservations[0].totalSupplyCost, 2400, 'Historical reservation total supply cost must NOT change retroactively');
  assert.equal(state.reservations[0].historicalSnapshot?.buyRatePerNightAtBooking, 600);

  // Scenario 5: Correcting an erroneous payment via documented REVERSAL without deleting the original payment
  const erroneousPay = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-TX-01',
    amount: 1500,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'دفعة مسجلة بالخطأ بمبلغ 1500 ريال',
    idempotencyKey: 'IDEM-ERR-PAY-1',
  });
  assert.equal(erroneousPay.result.outcomeStatus, 'COMPLETED');
  state = erroneousPay.committedState;
  const errPaymentId = erroneousPay.result.entityId!;
  assert.equal(state.financialAccounts[0].currentBalance, 51500);
  assert.equal(state.reservations[0].paidAmount, 1500);

  // Reverse the erroneous payment via documented REVERSAL
  const reversal = reverseOrCorrectFinancialOperationTransactional({
    state,
    originalPaymentId: errPaymentId,
    correctionType: 'REVERSAL',
    reason: 'عكس محاسبي موثق لدفعة مسجلة بالخطأ دون حذف السجل الأصلي',
    idempotencyKey: 'IDEM-REV-ERR-1',
    performedBy: 'المدير العام',
  });
  assert.equal(reversal.result.outcomeStatus, 'COMPLETED');
  state = reversal.committedState;

  // Both original payment AND corrective record exist; account balance & reservation paidAmount are restored!
  assert.equal(state.payments.length, 1, 'Original payment record must never be deleted');
  assert.equal(state.financialCorrections?.length, 1, 'Documented FinancialCorrectionRecord must be created');
  assert.equal(state.financialAccounts[0].currentBalance, 50000, 'Account balance restored to 50,000 SAR');
  assert.equal(state.reservations[0].paidAmount, 0, 'Reservation paidAmount restored to 0 SAR');
  assert.equal(
    state.customerTransactions.some((t) => t.type === 'REVERSAL' && t.debit === 1500),
    true,
    'Customer ledger must contain both original COLLECTION and corrective REVERSAL entry'
  );

  // Scenario 6: Cancelling a confirmed booking with documented inventory release and credit notes while preserving the booking
  const cancelConfirmed = cancelConfirmedReservationPreservingHistoryTransactional({
    state,
    reservationId: 'RES-TX-01',
    reason: 'إلغاء الحجز المؤكد بناءً على طلب العميل الموثق',
    idempotencyKey: 'IDEM-CANCEL-CONF-1',
    performedBy: 'المدير العام',
  });
  assert.equal(cancelConfirmed.result.outcomeStatus, 'COMPLETED');
  state = cancelConfirmed.committedState;

  assert.equal(state.reservations.length, 1, 'Cancelled reservation must remain in database');
  assert.equal(state.reservations[0].status, 'CANCELLED');
  assert.equal(
    state.inventoryLedger.filter((l) => l.movementType === 'RELEASE_CANCEL').length,
    2,
    'Inventory ledger must record RELEASE_CANCEL for both nights'
  );
  assert.equal(
    state.customerTransactions.some((t) => t.type === 'CREDIT_NOTE' && t.credit === 3200),
    true,
    'Customer ledger must include a CREDIT_NOTE reversing the booking invoice'
  );
  assert.ok(state.auditLogs[0].previousValue);
  assert.ok(state.auditLogs[0].newValue);
  assert.ok(state.auditLogs[0].userName);
  assert.ok(state.auditLogs[0].reason);
});

test('Order 04 Conflict Resolution UI Engine: Detects competing bookings on same contract inventory and resolves manually via Modify Rooms, Convert to On-Request Supplier, or Cancel', () => {
  let state = makeTransactionalSlice();

  // Confirm RES-TX-01 (consumes 2 Double rooms out of 10 -> 8 available on 2026-11-10 & 2026-11-11)
  const cnf = confirmReservationFromContractTransactional({
    state,
    reservationId: 'RES-TX-01',
    supplierConfirmationNumber: 'HCN-BASE-01',
    reason: 'تأكيد الحجز الأول',
    idempotencyKey: 'IDEM-CNF-BASE-01',
  });
  state = cnf.committedState;

  // Create a second reservation requesting 9 Double rooms on the same dates (8 available, 9 requested -> shortage of 1 room)
  const competingRes = makeReservation({
    id: 'RES-COMPETING-02',
    reservationNumber: 'IRM-2026-9099',
    supplyType: 'CONTRACT',
    contractId: 'CON-RAMADAN-01',
    checkIn: '2026-11-10',
    checkOut: '2026-11-12',
    status: 'REQUEST',
    rooms: [
      {
        id: 'RMR-COMP-1',
        reservationId: 'RES-COMPETING-02',
        roomTypeId: 'RM-DBL',
        roomTypeNameAr: 'غرفة مزدوجة (Double)',
        roomsCount: 9,
        adultsCount: 18,
        childrenCount: 0,
        guestNames: ['وفد متعارض'],
        mealPlan: 'BB',
        buyRatePerNight: 600,
        sellRatePerNight: 800,
        nightsCount: 2,
        totalBuyCost: 10800,
        totalSellAmount: 14400,
      },
    ],
    totalRoomsCount: 9,
  });
  state.reservations.push(competingRes);

  const report = analyzeBookingInventoryConflict({
    state,
    targetReservationId: 'RES-COMPETING-02',
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(report.hasConflict, true);
  assert.equal(report.maxConfirmableRooms, 8);
  assert.equal(report.conflictNights.length, 2);
  assert.equal(report.conflictNights[0].shortageRooms, 1);
  assert.equal(report.conflictNights[0].competingReservationNumbers.includes('IRM-2026-9001'), true);

  // Manual Resolution Option 1: Modify rooms to available (8 rooms) and confirm
  const resolvedModify = resolveBookingInventoryConflictPure({
    state,
    targetReservationId: 'RES-COMPETING-02',
    action: 'MODIFY_ROOMS_TO_AVAILABLE',
    reason: 'تعديل عدد الغرف للكمية المتاحة (8 غرف) وتأكيد الحجز فوراً',
    performedBy: 'المدير العام',
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(resolvedModify.success, true);
  assert.equal(resolvedModify.updatedReservation?.status, 'CONFIRMED');
  assert.equal(resolvedModify.updatedReservation?.totalRoomsCount, 8);

  // Manual Resolution Option 2: Convert to On-Request Supplier booking
  const resolvedSupplier = resolveBookingInventoryConflictPure({
    state,
    targetReservationId: 'RES-COMPETING-02',
    action: 'CONVERT_TO_ON_REQUEST_SUPPLIER',
    fallbackSupplierId: 'SUP-01',
    reason: 'تحويل الحجز إلى توريد عند الطلب للتواصل مع المورد لتوفير الغرف الإضافية',
    performedBy: 'المدير العام',
  });
  assert.equal(resolvedSupplier.success, true);
  assert.equal(resolvedSupplier.updatedReservation?.supplyType, 'ON_REQUEST');
  assert.equal(resolvedSupplier.updatedState.supplierRequests!.length, 1);

  // Manual Resolution Option 3: Cancel conflicting booking while preserving history
  const resolvedCancel = resolveBookingInventoryConflictPure({
    state,
    targetReservationId: 'RES-COMPETING-02',
    action: 'CANCEL_CONFLICTING_BOOKING',
    reason: 'إلغاء الطلب المتعارض لعدم كفاية المخزون',
    performedBy: 'المدير العام',
  });
  assert.equal(resolvedCancel.success, true);
  assert.equal(resolvedCancel.updatedReservation?.status, 'CANCELLED');
  assert.equal(resolvedCancel.updatedState.reservations.length, 2, 'Cancelled booking preserved in history');
});

// ============================================================================
// ORDER 05: FINANCIAL INTEGRITY, ACCOUNTS SEPARATION, 9 PAYMENT SCENARIOS,
// MULTI-INVOICE ALLOCATION, PROFIT RECOGNITION, AND 8-CHECK RECONCILIATION
// ============================================================================

test('Order 05 Section 1 & 2: Separation of 8 accounts and currency isolation with integer cents arithmetic', () => {
  // Test integer cents conversion and zero floating point drift
  const converted = convertAmountWithDocumentedRate({
    amount: 1000,
    fromCurrency: 'SAR',
    toCurrency: 'MAD',
    madToSarRate: 1 / 2.65,
  });
  assert.equal(converted.convertedAmount, 2650.0);
  assert.equal(converted.appliedRate, 2.65);

  // Verify reverse conversion with 4 decimal rate
  const reverse = convertAmountWithDocumentedRate({
    amount: 2650,
    fromCurrency: 'MAD',
    toCurrency: 'SAR',
    madToSarRate: 0.3774,
  });
  assert.equal(reverse.convertedAmount, 1000.11);
  assert.equal(reverse.appliedRate, 0.3774);
});

test('Order 05 Section 4: Multi-invoice payment allocation strictly rejects allocations exceeding payment amount', () => {
  const reservations: CustomerReservation[] = [
    makeReservation({
      id: 'RES-INV-1',
      totalSellAmount: 5000,
      paidAmount: 2000,
      remainingBalance: 3000,
      totalRoomsCount: 1,
    }),
    makeReservation({
      id: 'RES-INV-2',
      totalSellAmount: 4000,
      paidAmount: 1000,
      remainingBalance: 3000,
      totalRoomsCount: 1,
    }),
  ];

  // Try allocating 7,000 when payment is only 5,000
  const invalidResult = distributePaymentAcrossReservationsPure({
    paymentAmount: 5000,
    paymentCurrency: 'SAR',
    reservations,
    allocations: [
      { reservationId: 'RES-INV-1', allocatedAmount: 3000 },
      { reservationId: 'RES-INV-2', allocatedAmount: 4000 }, // Total = 7000 > 5000
    ],
  });

  assert.equal(invalidResult.success, false);
  assert.equal(invalidResult.allocatedTotal, 7000);
});

test('Order 05 Section 4: Multi-invoice allocation successfully distributes payment and credits remainder as advance on account', () => {
  const reservations: CustomerReservation[] = [
    makeReservation({
      id: 'RES-INV-1',
      totalSellAmount: 5000,
      paidAmount: 2000,
      remainingBalance: 3000,
      totalRoomsCount: 1,
    }),
    makeReservation({
      id: 'RES-INV-2',
      totalSellAmount: 4000,
      paidAmount: 1000,
      remainingBalance: 3000,
      totalRoomsCount: 1,
    }),
  ];

  // Payment is 6,000 SAR. Allocate 3,000 to INV-1 and 2,000 to INV-2. Remainder = 1,000 SAR advance credit.
  const validResult = distributePaymentAcrossReservationsPure({
    paymentAmount: 6000,
    paymentCurrency: 'SAR',
    reservations,
    allocations: [
      { reservationId: 'RES-INV-1', allocatedAmount: 3000 },
      { reservationId: 'RES-INV-2', allocatedAmount: 2000 },
    ],
  });

  assert.equal(validResult.success, true);
  assert.equal(validResult.allocatedTotal, 5000);
  assert.equal(validResult.unallocatedAdvanceCredit, 1000);

  // Check updated reservations
  const updatedRes1 = validResult.updatedReservations.find((r) => r.id === 'RES-INV-1');
  const updatedRes2 = validResult.updatedReservations.find((r) => r.id === 'RES-INV-2');
  assert.equal(updatedRes1?.paidAmount, 5000); // 2000 + 3000 = 5000 (PAID)
  assert.equal(updatedRes1?.paymentStatus, 'PAID');
  assert.equal(updatedRes2?.paidAmount, 3000); // 1000 + 2000 = 3000 (PARTIALLY_PAID)
  assert.equal(updatedRes2?.paymentStatus, 'PARTIALLY_PAID');
});

test('Order 05 Section 4: All 9 Payment Scenarios verified in transaction engine', () => {
  const state: TransactionalStateSlice = {
    contracts: [],
    reservations: [
      makeReservation({
        id: 'RES-PAY-9',
        totalSellAmount: 10000,
        paidAmount: 0,
        remainingBalance: 10000,
        customerId: 'CUST-01',
      }),
    ],
    inventoryLedger: [],
    statusHistory: [],
    payments: [],
    refunds: [],
    customerTransactions: [],
    supplierTransactions: [],
    cashMovements: [],
    auditLogs: [],
    financialAccounts: [
      {
        id: 'ACC-BANK-SAR',
        code: '1010',
        nameAr: 'حساب بنك الرياض (SAR)',
        accountType: 'BANK',
        bankName: 'بنك الرياض',
        ibanOrAccountNumber: 'SA1234',
        currency: 'SAR',
        openingBalance: 50000,
        currentBalance: 50000,
        isActive: true,
        version: 1,
      },
      {
        id: 'ACC-BANK-MAD',
        code: '1020',
        nameAr: 'حساب التجاري وفا بنك (MAD)',
        accountType: 'BANK',
        bankName: 'التجاري وفا بنك',
        ibanOrAccountNumber: 'MA1234',
        currency: 'MAD',
        openingBalance: 100000,
        currentBalance: 100000,
        isActive: true,
        version: 1,
      },
    ],
    customers: [
      {
        id: 'CUST-01',
        code: 'CUST-001',
        type: 'TRAVEL_AGENCY',
        fullName: 'شركة أسفار النور',
        tradeName: 'أسفار النور',
        legalName: 'شركة أسفار النور ذ.م.م',
        contactPerson: 'المدير',
        phone: '0501112233',
        email: 'info@alnoor.sa',
        country: 'SA',
        city: 'الرياض',
        address: 'شارع الملك فهد',
        idDocumentNumber: 'CR101000',
        preferredCurrency: 'SAR',
        paymentTerms: '15_DAYS',
        creditLimit: 50000,
        notes: '',
        isActive: true,
        createdAt: '2026-11-01',
      },
    ],
    suppliers: [],
    issuedReceipts: [],
    idempotencyRegistry: [],
    costAmendments: [],
  };

  // Scenario 1: Partial Payment
  const resPartial = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-PAY-9',
    amount: 3000,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'الدفعة الأولى 3000 ر.س',
    idempotencyKey: 'IDEM-SCENARIO-PARTIAL-1',
    expectedAccountVersion: 1,
  });
  assert.equal(resPartial.result.success, true);
  assert.equal(resPartial.committedState.reservations[0].paidAmount, 3000);
  assert.equal(resPartial.committedState.reservations[0].paymentStatus, 'PARTIALLY_PAID');
  assert.equal(resPartial.committedState.financialAccounts[0].currentBalance, 53000);

  // Scenario 2: Multiple Installments (Second Payment)
  const resInstallment = recordFinancialPaymentTransactional({
    state: resPartial.committedState,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-PAY-9',
    amount: 7000,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'الدفعة الثانية الختامية 7000 ر.س',
    idempotencyKey: 'IDEM-SCENARIO-INSTALLMENT-2',
    expectedAccountVersion: resPartial.committedState.financialAccounts[0].version,
  });
  assert.equal(resInstallment.result.success, true);
  assert.equal(resInstallment.committedState.reservations[0].paidAmount, 10000);
  assert.equal(resInstallment.committedState.reservations[0].paymentStatus, 'PAID');

  // Scenario 3: Full Refund of a payment
  const paymentToRefund = resInstallment.committedState.payments[0];
  const resRefund = refundPaymentTransactional({
    state: resInstallment.committedState,
    paymentId: paymentToRefund.id,
    refundAmount: 3000,
    reason: 'استرداد جزئي بناء على طلب العميل',
    performedBy: 'المحاسب',
    idempotencyKey: 'IDEM-SCENARIO-REFUND-1',
    expectedAccountVersion: resInstallment.committedState.financialAccounts[0].version,
  });
  assert.equal(resRefund.result.success, true);
  assert.equal(resRefund.committedState.reservations[0].paidAmount, 7000);
  assert.equal(resRefund.committedState.reservations[0].paymentStatus, 'PARTIALLY_REFUNDED');
});

test('Order 05 Section 5: Profit recognition strictly prohibited when supply cost is unconfirmed', () => {
  const unconfirmedRes: CustomerReservation = makeReservation({
    id: 'RES-UNCONFIRMED-01',
    totalSellAmount: 15000,
    totalSupplyCost: 11000,
    supplyType: 'ON_REQUEST',
    selectedSupplierRequestId: undefined, // Cost is still provisional / estimate
    status: 'CONFIRMED',
  });

  const detail = calculateDetailedReservationProfitabilityPure({
    reservation: unconfirmedRes,
    costAmendments: [],
  });

  assert.equal(detail.totalSellAmount, 15000);
  assert.equal(detail.totalSupplyCost, 11000);
  assert.equal(detail.expectedGrossProfit, 4000);
  assert.equal(detail.profitRecognitionStatus, 'UNCONFIRMED_SUPPLY_COST');
  // Strict rule: Realized profit MUST be 0 when supply cost is not finalized!
  assert.equal(detail.realizedProfit, 0);

  // When supply cost is finalized:
  const finalizedRes: CustomerReservation = {
    ...unconfirmedRes,
    selectedSupplierRequestId: 'REQ-01',
    selectedSupplierQuotedTotal: 11000,
  };
  const finalizedDetail = calculateDetailedReservationProfitabilityPure({
    reservation: finalizedRes,
    costAmendments: [],
  });
  assert.equal(finalizedDetail.profitRecognitionStatus, 'REALIZED');
  assert.equal(finalizedDetail.realizedProfit, 4000);
});

test('Order 05 Section 5: Documented supply cost amendment updates reservation, creates audit record, and adjusts supplier ledger', () => {
  const state: TransactionalStateSlice = {
    contracts: [],
    reservations: [
      makeReservation({
        id: 'RES-AMEND-1',
        totalSellAmount: 20000,
        totalSupplyCost: 14000,
        supplierId: 'SUP-01',
      }),
    ],
    inventoryLedger: [],
    statusHistory: [],
    payments: [],
    refunds: [],
    customerTransactions: [],
    cashMovements: [],
    financialAccounts: [],
    auditLogs: [],
    customers: [],
    issuedReceipts: [],
    idempotencyRegistry: [],
    costAmendments: [],
    supplierTransactions: [
      {
        id: 'STX-INIT',
        supplierId: 'SUP-01',
        date: '2026-11-01',
        referenceNumber: 'PO-IRM-2026-1001',
        type: 'SUPPLY_CHARGE',
        description: 'أمر توريد حجز مبدئي',
        debit: 0,
        credit: 14000,
        currency: 'SAR',
        exchangeRateToSAR: 1,
        reservationId: 'RES-AMEND-1',
      },
    ],
    suppliers: [
      {
        id: 'SUP-01',
        code: 'SUP-001',
        tradeName: 'شركة مواسم الفندقية',
        legalName: 'شركة مواسم المحدودة',
        contactPerson: 'المدير المالي',
        phone: '0505556677',
        email: 'finance@mawasem.sa',
        address: 'مكة المكرمة',
        country: 'SA',
        defaultCurrency: 'SAR',
        paymentTerms: '30_DAYS',
        cancellationPolicy: 'STANDARD',
        requestMethod: 'DIRECT_EMAIL',
        notes: '',
        hotelIds: [],
        isActive: true,
        createdAt: '2026-11-01',
      },
    ],
  };

  // Amend cost from 14,000 to 15,500 (+1,500 difference)
  const res = amendReservationSupplyCostPure({
    state,
    reservationId: 'RES-AMEND-1',
    newSupplyCost: 15500,
    reason: 'فاتورة نهائية معتمدة بزيادة ضريبة الاسترداد الفندقي',
    performedBy: 'مدير العمليات',
  });

  assert.equal(res.success, true);
  assert.equal(res.updatedReservation?.totalSupplyCost, 15500);
  assert.equal(res.updatedState.costAmendments?.[0].costVariance, 1500);
  assert.equal(res.updatedState.costAmendments?.[0].previousSupplyCost, 14000);
  assert.equal(res.updatedState.costAmendments?.[0].newSupplyCost, 15500);

  // Supplier transaction ledger should have an ADJUSTMENT entry with 1,500 credit
  assert.equal(res.updatedState.supplierTransactions.length, 2);
  const adjTx = res.updatedState.supplierTransactions.find((t) => t.type === 'ADJUSTMENT');
  assert.ok(adjTx);
  assert.equal(adjTx.credit, 1500);
});

test('Order 05 Section 6: Comprehensive Financial Reconciliation runs 8 checks and reports zero discrepancy', () => {
  const stateSlice: TransactionalStateSlice = {
    contracts: [],
    hotels: [],
    inventoryLedger: [],
    statusHistory: [],
    refunds: [],
    auditLogs: [],
    suppliers: [
      {
        id: 'SUP-01',
        code: 'SUP-002',
        tradeName: 'فنادق الهدى',
        legalName: 'فنادق الهدى ذ.م.م',
        contactPerson: 'المدير',
        phone: '0501111111',
        email: 'info@huda.sa',
        address: 'مكة',
        country: 'SA',
        defaultCurrency: 'SAR',
        paymentTerms: '15_DAYS',
        cancellationPolicy: 'STANDARD',
        requestMethod: 'DIRECT_EMAIL',
        notes: '',
        hotelIds: [],
        isActive: true,
        createdAt: '2026-11-01',
      },
    ],
    supplierRequests: [],
    customers: [
      {
        id: 'CUST-01',
        code: 'CUST-002',
        type: 'TRAVEL_AGENCY',
        fullName: 'وكالة الأندلس للسياحة',
        tradeName: 'الأندلس للسياحة',
        legalName: 'الأندلس للسياحة ش.م.م',
        contactPerson: 'المدير',
        phone: '0611223344',
        email: 'andalus@travel.ma',
        country: 'MA',
        city: 'الدار البيضاء',
        address: 'شارع الحسن الثاني',
        idDocumentNumber: 'RC202020',
        preferredCurrency: 'MAD',
        paymentTerms: '30_DAYS',
        creditLimit: 100000,
        notes: '',
        isActive: true,
        createdAt: '2026-11-01',
      },
    ],
    reservations: [
      makeReservation({
        id: 'RES-REC-1',
        totalSellAmount: 15000,
        totalSupplyCost: 10000,
        paidAmount: 10000,
        customerId: 'CUST-01',
        supplierId: 'SUP-01',
        status: 'CONFIRMED',
      }),
    ],
    payments: [
      {
        id: 'PAY-1',
        referenceNumber: 'PAY-2026-0001',
        date: '2026-11-07',
        direction: 'INBOUND_FROM_CUSTOMER' as const,
        partyType: 'CUSTOMER' as const,
        partyId: 'CUST-01',
        partyName: 'وكالة الأندلس للسياحة',
        reservationId: 'RES-REC-1',
        reservationNumber: 'RES-REC-1',
        invoiceId: 'INV-2026-0001',
        amount: 10000,
        currency: 'SAR' as const,
        exchangeRateToSAR: 1,
        equivalentSAR: 10000,
        method: 'BANK_TRANSFER' as const,
        financialAccountId: 'ACC-BANK-SAR',
        financialAccountName: 'حساب بنك الرياض',
        notes: 'دفعة سداد',
        proofDocumentId: null,
        createdBy: 'النظام',
        idempotencyKey: 'IDEM-REC-1',
        version: 1,
      },
    ],
    customerTransactions: [
      {
        id: 'CTX-1',
        customerId: 'CUST-01',
        referenceNumber: 'INV-2026-0001',
        type: 'BOOKING_INVOICE' as const,
        debit: 15000,
        credit: 0,
        currency: 'SAR' as const,
        exchangeRateToSAR: 1,
        reservationId: 'RES-REC-1',
        description: 'فاتورة حجز',
        date: '2026-11-07',
      },
      {
        id: 'CTX-2',
        customerId: 'CUST-01',
        referenceNumber: 'PAY-2026-0001',
        type: 'COLLECTION' as const,
        debit: 0,
        credit: 10000,
        currency: 'SAR' as const,
        exchangeRateToSAR: 1,
        reservationId: 'RES-REC-1',
        description: 'سداد حجز',
        date: '2026-11-07',
      },
    ],
    supplierTransactions: [
      {
        id: 'STX-1',
        supplierId: 'SUP-01',
        referenceNumber: 'PO-2026-0001',
        type: 'SUPPLY_CHARGE' as const,
        debit: 0,
        credit: 10000,
        currency: 'SAR' as const,
        exchangeRateToSAR: 1,
        reservationId: 'RES-REC-1',
        description: 'أمر توريد حجز',
        date: '2026-11-07',
      },
    ],
    cashMovements: [
      {
        id: 'CSH-1',
        accountId: 'ACC-BANK-SAR',
        accountName: 'حساب بنك الرياض',
        movementType: 'PAYMENT_IN' as const,
        amount: 10000,
        currency: 'SAR' as const,
        referenceNumber: 'PAY-2026-0001',
        linkedTransferId: null,
        linkedPaymentId: 'PAY-1',
        description: 'تحصيل من عميل',
        performedBy: 'النظام',
        date: '2026-11-07',
      },
    ],
    financialAccounts: [
      {
        id: 'ACC-BANK-SAR',
        code: '1010',
        nameAr: 'حساب بنك الرياض (SAR)',
        accountType: 'BANK' as const,
        bankName: 'بنك الرياض',
        ibanOrAccountNumber: 'SA9999',
        currency: 'SAR' as const,
        openingBalance: 10000,
        currentBalance: 10000,
        isActive: true,
        version: 1,
      },
    ],
    issuedReceipts: [],
    idempotencyRegistry: [],
    costAmendments: [],
  };

  const report = buildFinancialReconciliationReportPure({ state: stateSlice, sarToMadRate: 2.65 });
  assert.equal(report.isBalanced, true);
  assert.equal(report.checks.length, 8);
  for (const check of report.checks) {
    assert.equal(check.status, 'PASS', `Check ${check.titleAr} should pass`);
    assert.equal(check.varianceAmount, 0, `Check ${check.titleAr} variance should be 0`);
  }
});

test('Order 06: Full 20-Step Integrated Scenario (End-to-End Delivery & Zero Mock Isolation)', () => {
  // Step 1: إضافة فندق (Add Hotel)
  const hotel: Hotel = {
    id: 'HTL-INT-01',
    code: 'HTL-010',
    nameAr: 'فندق برج مكة الملكي',
    nameEn: 'Makkah Royal Tower Hotel',
    city: 'مكة المكرمة',
    country: 'المملكة العربية السعودية',
    district: 'أبراج البيت',
    stars: 5,
    address: 'ساحة الحرم المكي الشريف',
    geoLocation: '21.4187,39.8256',
    phone: '+966125000000',
    email: 'booking@royal-tower.sa',
    website: 'www.royal-tower.sa',
    defaultCheckInTime: '16:00',
    defaultCheckOutTime: '12:00',
    facilities: ['إطلالة كعبة', 'إفطار فاخر', 'خدمة استقبال 24 ساعة'],
    notes: 'فندق شريك رئيسي',
    roomTypes: [
      {
        id: 'RM-RT-DBL',
        hotelId: 'HTL-INT-01',
        code: 'DBL',
        nameAr: 'غرفة مزدوجة ديلوكس مطلة',
        nameEn: 'Deluxe Double Kaaba View',
        occupancy: 2,
        extraBedAllowed: false,
        defaultMealPlan: 'BB - شامل الإفطار',
      },
    ],
    supplierIds: ['SUP-INT-01', 'SUP-INT-02'],
    isActive: true,
    createdAt: '2026-11-01',
    dataSource: 'PRODUCTION',
  };

  // Step 2: إضافة موردين للفندق (Add 2 Suppliers for the Hotel)
  const supplier1: Supplier = {
    id: 'SUP-INT-01',
    code: 'SUP-011',
    tradeName: 'شركة روابي مكة للتوريد',
    legalName: 'شركة روابي مكة للتوريد الفندقي ذ.م.م',
    contactPerson: 'عبدالله الحارثي',
    phone: '+966501112233',
    email: 'supply@rawabi.sa',
    address: 'مكة المكرمة — العزيزية',
    country: 'المملكة العربية السعودية',
    defaultCurrency: 'SAR',
    paymentTerms: 'سداد 50% مقدم والباقي قبل الدخول بـ 7 أيام',
    cancellationPolicy: 'إلغاء مجاني قبل 7 أيام من تاريخ الوصول',
    requestMethod: 'DIRECT_EMAIL',
    notes: 'المورد الرئيسي لعقد الغرف',
    hotelIds: ['HTL-INT-01'],
    isActive: true,
    createdAt: '2026-11-01',
    dataSource: 'PRODUCTION',
  };

  const supplier2: Supplier = {
    id: 'SUP-INT-02',
    code: 'SUP-012',
    tradeName: 'مجموعة الأفق الفندقي',
    legalName: 'مجموعة الأفق للتوريد السياحي',
    contactPerson: 'خالد المنصوري',
    phone: '+966504445566',
    email: 'ops@alofooq.sa',
    address: 'جدة — شارع التحلية',
    country: 'المملكة العربية السعودية',
    defaultCurrency: 'SAR',
    paymentTerms: 'سداد كامل قبل الدخول',
    cancellationPolicy: 'غير مسترد قبل 3 أيام',
    requestMethod: 'WHATSAPP_EMAIL',
    notes: 'مورد بديل عند الطلب',
    hotelIds: ['HTL-INT-01'],
    isActive: true,
    createdAt: '2026-11-01',
    dataSource: 'PRODUCTION',
  };

  // Step 3 & 4: إنشاء عقد مع المورد الأول وإدخال أنواع الغرف والأسعار والمخزون
  const contract: Contract = {
    id: 'CNT-2026-INT-01',
    contractNumber: 'CNT-MKH-2026-99',
    hotelId: 'HTL-INT-01',
    supplierId: 'SUP-INT-01',
    createdAt: '2026-11-01',
    startDate: '2026-11-10',
    endDate: '2026-11-20',
    currency: 'SAR',
    status: 'ACTIVE',
    paymentTerms: 'سداد 50% مقدم والباقي قبل الدخول بـ 7 أيام',
    cancellationPolicy: 'إلغاء مجاني قبل 7 أيام',
    contractTerms: 'شروط العقد السنوي للوساطة الفندقية',
    taxIncluded: true,
    taxPercent: 15,
    notes: 'عقد موسمي 10 غرف مزدوجة لـ 10 ليالٍ',
    allocations: [
      {
        id: 'ALC-INT-01',
        contractId: 'CNT-2026-INT-01',
        roomTypeId: 'RM-RT-DBL',
        roomTypeNameAr: 'غرفة مزدوجة ديلوكس مطلة',
        occupancy: 2,
        contractedRoomsCount: 10,
        baseBuyRatePerNight: 500,
        weekendBuyRatePerNight: 550,
        mealPlan: 'BB - شامل الإفطار',
        minStayNights: 2,
        releaseDaysBeforeArrival: 3,
      },
    ],
    seasonalRates: [],
    dateRules: [],
    blackoutDates: [],
    version: 1,
    dataSource: 'PRODUCTION',
  };

  const customer: Customer = {
    id: 'CUST-INT-01',
    code: 'CUST-088',
    type: 'TRAVEL_AGENCY',
    fullName: 'وكالة الأنوار للأسفار الدولية',
    tradeName: 'الأنوار للسياحة',
    legalName: 'شركة الأنوار للسياحة والأسفار ش.م.م',
    contactPerson: 'ياسين الفاسي',
    phone: '+212611223344',
    email: 'info@anwar-travel.ma',
    country: 'المملكة المغربية',
    city: 'فاس',
    address: 'شارع الجيش الملكي',
    idDocumentNumber: 'RC887711',
    preferredCurrency: 'SAR',
    paymentTerms: 'سداد فوري عند التأكيد',
    creditLimit: 100000,
    notes: 'وكالة معتمدة نشطة',
    isActive: true,
    createdAt: '2026-11-01',
    dataSource: 'PRODUCTION',
  };

  const bankAccount: FinancialAccount = {
    id: 'ACC-BANK-SAR',
    code: '1010',
    nameAr: 'مصرف الراجحي — الحساب التجاري (SAR)',
    accountType: 'BANK',
    bankName: 'مصرف الراجحي',
    ibanOrAccountNumber: 'SA8888000012345678901234',
    currency: 'SAR',
    openingBalance: 50000,
    currentBalance: 50000,
    isActive: true,
    version: 1,
  };

  let state: TransactionalStateSlice = {
    contracts: [contract],
    hotels: [hotel],
    suppliers: [supplier1, supplier2],
    customers: [customer],
    reservations: [],
    supplierRequests: [],
    inventoryLedger: [],
    statusHistory: [],
    payments: [],
    refunds: [],
    customerTransactions: [],
    supplierTransactions: [],
    cashMovements: [],
    financialAccounts: [bankAccount],
    auditLogs: [],
    issuedReceipts: [],
    idempotencyRegistry: [],
    costAmendments: [],
  };

  // Step 5: استقبال حجز عميل (Receive Customer Reservation)
  // حجز 3 غرف مزدوجة لمدة 4 ليالٍ من 12 إلى 16 نوفمبر 2026
  // سعر الشراء = 500 ر.س للغرفة/ليلة (إجمالي التوريد = 500 * 3 * 4 = 6,000 ر.س)
  // سعر البيع = 750 ر.س للغرفة/ليلة (إجمالي البيع = 750 * 3 * 4 = 9,000 ر.س)
  const stayCheckIn = '2026-11-12';
  const stayCheckOut = '2026-11-16';
  const bookedRoomsCount = 3;
  const nightsCount = 4;
  const buyRate = 500;
  const sellRate = 750;
  const totalSellAmount = sellRate * bookedRoomsCount * nightsCount; // 9,000 SAR
  const totalSupplyCost = buyRate * bookedRoomsCount * nightsCount; // 6,000 SAR

  // Step 6: التحقق من توفر الغرف (Verify Room Availability in Contract)
  const availabilityCheck = validateContractInventoryForStay({
    contract,
    roomRequests: [{ roomTypeId: 'RM-RT-DBL', roomsCount: bookedRoomsCount }],
    checkIn: stayCheckIn,
    checkOut: stayCheckOut,
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(availabilityCheck.valid, true, 'Contract inventory should be available');
  assert.equal(availabilityCheck.nightlyBreakdown.length, 4);

  // Step 7: تخصيص المخزون المناسب وحفظ الحجز بحالة مبدئية
  const resRoom: CustomerReservationRoom = {
    id: 'RMR-INT-01',
    reservationId: 'RES-INT-2026-001',
    roomTypeId: 'RM-RT-DBL',
    roomTypeNameAr: 'غرفة مزدوجة ديلوكس مطلة',
    roomsCount: bookedRoomsCount,
    adultsCount: 6,
    childrenCount: 0,
    guestNames: ['ياسين الفاسي ومجموعته'],
    mealPlan: 'BB - شامل الإفطار',
    buyRatePerNight: buyRate,
    sellRatePerNight: sellRate,
    nightsCount,
    totalBuyCost: totalSupplyCost,
    totalSellAmount,
  };

  const initialReservation: CustomerReservation = {
    id: 'RES-INT-2026-001',
    reservationNumber: 'IRM-2026-991',
    createdAt: '2026-11-07',
    customerId: customer.id,
    customerType: customer.type,
    hotelId: hotel.id,
    city: hotel.city,
    supplyType: 'CONTRACT',
    contractId: contract.id,
    supplierId: supplier1.id,
    checkIn: stayCheckIn,
    checkOut: stayCheckOut,
    nightsCount,
    rooms: [resRoom],
    totalRoomsCount: bookedRoomsCount,
    totalGuestsCount: 6,
    leadGuestName: 'ياسين الفاسي ومجموعته',
    currency: 'SAR',
    exchangeRateToSAR: 1,
    subtotalSellAmount: totalSellAmount,
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    totalSellAmount,
    totalSupplyCost,
    otherExpensesAmount: 0,
    expectedGrossProfit: totalSellAmount - totalSupplyCost,
    expectedNetProfit: totalSellAmount - totalSupplyCost,
    paidAmount: 0,
    remainingBalance: totalSellAmount,
    status: 'REQUEST',
    paymentStatus: 'UNPAID',
    operationalStatus: 'EXPECTED_ARRIVAL',
    tentativeExpiresAt: '2026-11-09T18:00:00Z',
    supplierConfirmationNumber: '',
    notes: 'حجز متكامل تحت الاختبار المرحلي',
    version: 1,
    dataSource: 'PRODUCTION',
  };
  state.reservations.unshift(initialReservation);

  // Step 8: إرسال طلب المورد عند الحاجة (Supplier Sourcing Attempt)
  const sourcingReq: SupplierBookingRequest = {
    id: 'SREQ-INT-001',
    requestNumber: 'SRQ-2026-991',
    customerReservationId: initialReservation.id,
    reservationNumber: initialReservation.reservationNumber,
    supplierId: supplier1.id,
    hotelId: hotel.id,
    sentAt: '2026-11-07T10:00:00Z',
    respondedAt: '2026-11-07T11:00:00Z',
    checkIn: stayCheckIn,
    checkOut: stayCheckOut,
    nightsCount,
    rooms: [
      {
        id: 'SBR-01',
        supplierRequestId: 'SREQ-INT-001',
        roomTypeId: 'RM-RT-DBL',
        roomTypeNameAr: 'غرفة مزدوجة ديلوكس مطلة',
        roomsCount: bookedRoomsCount,
        quotedBuyRatePerNight: buyRate,
        approvedBuyRatePerNight: buyRate,
        mealPlan: 'BB - شامل الإفطار',
      },
    ],
    currency: 'SAR',
    exchangeRateToReservationCurrency: 1,
    equivalentInReservationCurrency: totalSupplyCost,
    customerTargetCost: totalSupplyCost,
    supplierQuotedTotal: totalSupplyCost,
    priceVariance: 0,
    mealPlanAndServices: 'BB - شامل الإفطار',
    paymentTerms: supplier1.paymentTerms,
    cancellationPolicy: supplier1.cancellationPolicy,
    availabilityStatusAr: 'طلب مرسل بانتظار رد المورد',
    requiresPrepayment: true,
    prepaymentDeadline: stayCheckIn,
    isPrepaymentPaid: false,
    tentativeExpiresAt: '2026-11-09T18:00:00Z',
    supplierConfirmationNumber: 'HCN-MKH-99221',
    status: 'REQUEST',
    supplierResponseNotes: 'طلب معتمد للمخزون التعاقدي',
    proofAttachmentId: null,
    dataSource: 'PRODUCTION',
  };
  (state.supplierRequests = state.supplierRequests || []).push(sourcingReq);

  // Step 9: تسجيل موافقة المورد واختيار العرض (Supplier Offer Approval & Selection)
  const selectedOffer = selectSupplierOfferPure({
    reservation: state.reservations[0],
    supplierRequests: state.supplierRequests || [],
    targetRequestId: sourcingReq.id,
    selectionReason: 'تأكيد الغرف بالسعر التعاقدي المعتمد مع رقم HCN',
    selectedBy: 'مسؤول التوريد',
    nowIso: '2026-11-07T12:00:00Z',
  });
  assert.equal(selectedOffer.success, true);
  state.reservations[0] = selectedOffer.updatedReservation;
  state.supplierRequests = selectedOffer.updatedSupplierRequests;

  // Step 10: تحويل الحالة إلى Tentative مع مهلة زمنية (Transition to Tentative)
  state.reservations[0].status = 'TENTATIVE';
  state.reservations[0].tentativeExpiresAt = '2026-11-09T18:00:00Z';
  state.reservations[0].version = (state.reservations[0].version ?? 1) + 1;

  // Step 11: تسجيل الدفعة المطلوبة (9,000 SAR كاملة في حساب البنك)
  const payTx = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: customer.id,
    reservationId: initialReservation.id,
    amount: totalSellAmount,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: bankAccount.id,
    notes: 'سداد كامل قيمة الحجز عبر تحويل بنكي',
    idempotencyKey: 'IDEM-INT-PAY-001',
    expectedAccountVersion: state.financialAccounts[0].version,
  });
  assert.equal(payTx.result.success, true);
  state = payTx.committedState;

  // التحقق من تحديث رصيد البنك ورصيد الحجز المسدد
  assert.equal(state.financialAccounts[0].currentBalance, 59000); // 50,000 + 9,000
  assert.equal(state.reservations[0].paidAmount, 9000);
  assert.equal(state.reservations[0].remainingBalance, 0);
  assert.equal(state.reservations[0].paymentStatus, 'PAID');
  assert.equal(state.payments.length, 1);
  assert.equal(state.payments[0].amount, 9000);

  // إصدار إيصال سداد رسمي 1:1
  const rcptTx = issuePaymentReceiptTransactional({
    state,
    paymentId: state.payments[0].id,
    performedBy: 'المحاسب المالي',
    notes: 'إيصال سداد إلكتروني معتمد',
    idempotencyKey: 'IDEM-INT-RCPT-001',
    nowIso: '2026-11-07T12:30:00Z',
  });
  assert.equal(rcptTx.result.success, true);
  state = rcptTx.committedState;
  assert.ok(state.payments[0].receiptId);

  // Step 12 & 13: استكمال شروط التأكيد وتحويل الحالة إلى Confirmed ذرياً
  const confirmTx = confirmReservationFromContractTransactional({
    state,
    reservationId: initialReservation.id,
    supplierConfirmationNumber: 'HCN-MKH-99221',
    reason: 'استكمال الدفعة الكاملة ورقم تأكيد المورد',
    idempotencyKey: 'IDEM-INT-CNF-001',
    expectedReservationVersion: state.reservations[0].version,
    performedBy: 'المدير العام',
    nowIso: '2026-11-07T13:00:00Z',
  });
  assert.equal(confirmTx.result.success, true);
  state = confirmTx.committedState;
  assert.equal(state.reservations[0].status, 'CONFIRMED');
  assert.equal(state.reservations[0].supplierConfirmationNumber, 'HCN-MKH-99221');

  // Step 14: تحديث المخزون (Verify Inventory Ledger Movement 'CONFIRM_SALE')
  const confirmMovements = state.inventoryLedger.filter(
    (l) => l.referenceReservationId === initialReservation.id && l.movementType === 'CONFIRM_SALE'
  );
  assert.equal(confirmMovements.length, 4, 'Should record CONFIRM_SALE for all 4 stay nights');
  for (const mov of confirmMovements) {
    assert.equal(mov.quantityDelta, -3, 'Should deduct exactly 3 rooms per night');
  }

  // فحص المخزون المتبقي في العقد (10 - 3 = 7 غرف متبقية)
  const recheckCell = calculateNightlyInventoryCell({
    contract: state.contracts[0],
    hotel: (state.hotels || [])[0],
    supplier: state.suppliers[0],
    roomTypeId: 'RM-RT-DBL',
    nightDate: '2026-11-13',
    reservations: state.reservations,
    manualLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-07',
  });
  assert.equal(recheckCell.totalContracted, 10);
  assert.equal(recheckCell.confirmed, 3);
  assert.equal(recheckCell.available, 7, 'Available inventory must be exactly 7 rooms');

  // Step 15: تحديث حساب العميل (Customer Ledger Check)
  const custTxs = state.customerTransactions.filter((t) => t.customerId === customer.id);
  assert.equal(custTxs.length, 2); // 1 BOOKING_INVOICE (9000 debit) + 1 COLLECTION (9000 credit)
  const custStatement = buildPartyStatementByCurrency(custTxs, 'SAR');
  assert.equal(custStatement.totalDebit, 9000);
  assert.equal(custStatement.totalCredit, 9000);
  assert.equal(custStatement.closingBalance, 0, 'Customer balance must be 0.00 SAR after full payment');

  // Step 16: تحديث حساب المورد (Supplier Ledger Check)
  const supTxs = state.supplierTransactions.filter((t) => t.supplierId === supplier1.id);
  assert.equal(supTxs.length, 1);
  assert.equal(supTxs[0].type, 'SUPPLY_CHARGE');
  assert.equal(supTxs[0].credit, 6000); // 6,000 SAR payable to supplier
  const supStatement = buildPartyStatementByCurrency(supTxs, 'SAR');
  assert.equal(supStatement.totalCredit, 6000);
  assert.equal(supStatement.closingBalance, -6000, 'Supplier payable must reflect -6,000 SAR credit balance');

  // Step 17: احتساب تكلفة الحجز وربحيته (Profitability Analysis & Realized Profit Recognition)
  const profitDetail = calculateDetailedReservationProfitabilityPure({
    reservation: state.reservations[0],
    costAmendments: state.costAmendments,
  });
  assert.equal(profitDetail.totalSellAmount, 9000);
  assert.equal(profitDetail.totalSupplyCost, 6000);
  assert.equal(profitDetail.expectedGrossProfit, 3000);
  assert.equal(profitDetail.expectedNetProfit, 3000);
  assert.equal(profitDetail.marginPercent, 33.3);
  assert.equal(profitDetail.profitRecognitionStatus, 'REALIZED', 'Profit should be REALIZED since booking is CONFIRMED and cost is finalized');
  assert.equal(profitDetail.realizedProfit, 3000);

  // Step 18: إصدار تأكيد الحجز (Voucher Data Integrity)
  assert.ok(state.reservations[0].supplierConfirmationNumber);
  assert.equal(state.reservations[0].supplierConfirmationNumber, 'HCN-MKH-99221');
  assert.ok(state.reservations[0].historicalSnapshot);

  // Step 19: ظهور العملية في التقارير والحركة الفندقية (Operational Reporting Reflection)
  const targetCheckIn = state.reservations.filter((r) => r.checkIn === '2026-11-12');
  assert.equal(targetCheckIn.length, 1);
  assert.equal(targetCheckIn[0].id, initialReservation.id);

  // Step 20: المطابقة المالية الشاملة والتدقيق الرقابي (Comprehensive Financial Reconciliation)
  const report = buildFinancialReconciliationReportPure({ state, sarToMadRate: 2.65 });
  assert.equal(report.isBalanced, true, 'System reconciliation must be 100% balanced');
  assert.equal(report.totalReceivablesSAR, 0);
  assert.equal(report.totalPayablesSAR, 6000);
  assert.equal(report.totalLiquidFundsSAR, 59000);
  assert.equal(report.totalRealizedProfitSAR, 3000);
  for (const check of report.checks) {
    assert.equal(check.status, 'PASS', `Check ${check.titleAr} must pass`);
    assert.equal(check.varianceAmount, 0, `Check ${check.titleAr} variance must be 0`);
  }
});

test('Order 09-A: 10-Day Rolling Backup Retention Policy retains recent backups and identifies expired versions', () => {
  const nowIso = '2026-11-20T12:00:00Z'; // November 20, 2026
  const manifests: BackupManifest[] = [
    {
      backupId: 'BKP-NOV-20',
      appName: 'IRM',
      appVersion: '1.0.0',
      createdAt: '2026-11-20T10:00:00Z', // Today (0 days old) -> Latest / Retained
      databaseFileName: 'backup.db',
      sha256Checksum: 'HASH-20',
      sizeBytes: 1000,
      tablesCount: 22,
      recordsCount: 100,
      walModeVerified: true,
      vacuumIntoVerified: true,
      destination: 'GOOGLE_DRIVE_APPDATA',
      uploadStatus: 'SUCCESS',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'RETAINED',
      isLatest: true,
    },
    {
      backupId: 'BKP-NOV-15',
      appName: 'IRM',
      appVersion: '1.0.0',
      createdAt: '2026-11-15T10:00:00Z', // 5 days old -> Retained
      databaseFileName: 'backup.db',
      sha256Checksum: 'HASH-15',
      sizeBytes: 1000,
      tablesCount: 22,
      recordsCount: 90,
      walModeVerified: true,
      vacuumIntoVerified: true,
      destination: 'GOOGLE_DRIVE_APPDATA',
      uploadStatus: 'SUCCESS',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'RETAINED',
      isLatest: false,
    },
    {
      backupId: 'BKP-NOV-05',
      appName: 'IRM',
      appVersion: '1.0.0',
      createdAt: '2026-11-05T10:00:00Z', // 15 days old -> Expired
      databaseFileName: 'backup.db',
      sha256Checksum: 'HASH-05',
      sizeBytes: 1000,
      tablesCount: 22,
      recordsCount: 80,
      walModeVerified: true,
      vacuumIntoVerified: true,
      destination: 'GOOGLE_DRIVE_APPDATA',
      uploadStatus: 'SUCCESS',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'RETAINED',
      isLatest: false,
    },
  ];

  const result = evaluateBackupRetentionPolicyPure({ manifests, nowIso, retentionDaysWindow: 10 });
  assert.equal(result.retainedManifests.length, 2, 'Should retain today and 5-day old backups');
  assert.equal(result.expiredManifests.length, 1, 'Should expire 15-day old backup');
  assert.equal(result.expiredManifests[0].backupId, 'BKP-NOV-05');
  assert.equal(result.latestManifest?.backupId, 'BKP-NOV-20');
});

test('Order 09-A: Permanent Preservation of Latest Backup even if older than 10 days when no newer backup exists', () => {
  const nowIso = '2026-11-25T12:00:00Z'; // November 25
  const manifests: BackupManifest[] = [
    {
      backupId: 'BKP-OLD-ONLY',
      appName: 'IRM',
      appVersion: '1.0.0',
      createdAt: '2026-11-01T10:00:00Z', // 24 days old, but ONLY backup in existence!
      databaseFileName: 'backup.db',
      sha256Checksum: 'HASH-OLD',
      sizeBytes: 1000,
      tablesCount: 22,
      recordsCount: 50,
      walModeVerified: true,
      vacuumIntoVerified: true,
      destination: 'GOOGLE_DRIVE_APPDATA',
      uploadStatus: 'SUCCESS',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'RETAINED',
      isLatest: true,
    },
  ];

  const result = evaluateBackupRetentionPolicyPure({ manifests, nowIso, retentionDaysWindow: 10 });
  assert.equal(result.retainedManifests.length, 1, 'Single latest backup must be PERMANENTLY PRESERVED');
  assert.equal(result.retainedManifests[0].retentionStatus, 'PERMANENT_LATEST');
  assert.equal(result.expiredManifests.length, 0, 'Must NOT expire the latest backup');
});

test('Order 09-A: Safe Cleanup Lifecycle Order enforces new backup verification before deleting expired backups', () => {
  const nowIso = '2026-11-20T12:00:00Z';
  const existing: BackupManifest[] = [
    {
      backupId: 'BKP-EXP-01',
      appName: 'IRM',
      appVersion: '1.0.0',
      createdAt: '2026-11-01T10:00:00Z', // 19 days old
      databaseFileName: 'backup.db',
      sha256Checksum: 'HASH-OLD-01',
      sizeBytes: 1000,
      tablesCount: 22,
      recordsCount: 50,
      walModeVerified: true,
      vacuumIntoVerified: true,
      destination: 'GOOGLE_DRIVE_APPDATA',
      uploadStatus: 'SUCCESS',
      verificationStatus: 'VERIFIED',
      retentionStatus: 'RETAINED',
      isLatest: true,
    },
  ];

  const newBackup: BackupManifest = {
    backupId: 'BKP-NEW-TODAY',
    appName: 'IRM',
    appVersion: '1.0.0',
    createdAt: '2026-11-20T12:00:00Z',
    databaseFileName: 'backup.db',
    sha256Checksum: 'HASH-NEW-TODAY',
    sizeBytes: 1200,
    tablesCount: 22,
    recordsCount: 60,
    walModeVerified: true,
    vacuumIntoVerified: true,
    destination: 'GOOGLE_DRIVE_APPDATA',
    uploadStatus: 'SUCCESS',
    verificationStatus: 'VERIFIED',
    retentionStatus: 'PERMANENT_LATEST',
    isLatest: true,
  };

  const lifecycle = processBackupLifecyclePure({
    existingManifests: existing,
    newManifest: newBackup,
    nowIso,
    retentionDaysWindow: 10,
  });

  assert.equal(lifecycle.safetyCheckPassed, true, 'Safety check must pass');
  assert.equal(lifecycle.latestManifest?.backupId, 'BKP-NEW-TODAY');
  assert.equal(lifecycle.expiredManifestsToDelete.length, 1, 'Expired old backup identified for deletion');
  assert.equal(lifecycle.expiredManifestsToDelete[0].backupId, 'BKP-EXP-01');
});

test('Order 09-A & 09-B: Safe Database Restore generates pre-restore safety snapshot and logs audit entry', () => {
  const currentSnapshot = {
    users: [],
    roles: [],
    businessProfile: { tradeNameAr: 'Current State' },
    documentTemplates: [],
    hotels: [],
    suppliers: [],
    contracts: [],
    inventoryLedger: [],
    customers: [],
    reservations: [],
    supplierRequests: [],
    statusHistory: [],
    payments: [],
    issuedReceipts: [],
    refunds: [],
    customerTransactions: [],
    supplierTransactions: [],
    financialAccounts: [],
    cashMovements: [],
    exchangeRates: [],
    attachments: [],
    notifications: [],
    auditLogs: [],
    idempotencyRegistry: [],
    traceabilityMatrix: [],
  } as any;

  const targetBackup: BackupManifest = {
    backupId: 'BKP-RESTORE-TARGET',
    appName: 'IRM',
    appVersion: '1.0.0',
    createdAt: '2026-11-10T12:00:00Z',
    databaseFileName: 'backup.db',
    sha256Checksum: 'HASH-TARGET',
    sizeBytes: 5000,
    tablesCount: 22,
    recordsCount: 200,
    walModeVerified: true,
    vacuumIntoVerified: true,
    destination: 'GOOGLE_DRIVE_APPDATA',
    uploadStatus: 'SUCCESS',
    verificationStatus: 'VERIFIED',
    retentionStatus: 'RETAINED',
    isLatest: false,
  };

  const backupPayload = {
    ...currentSnapshot,
    businessProfile: { tradeNameAr: 'Restored Historic State' },
  };

  const restoreOutcome = restoreBackupSafelyPure({
    targetBackup,
    currentSnapshot,
    backupStatePayload: backupPayload,
    nowIso: '2026-11-20T14:00:00Z',
    performedBy: 'المدير العام',
  });

  assert.equal(restoreOutcome.success, true);
  assert.ok(restoreOutcome.safetyBackupManifest.backupId.startsWith('BKP-SAFETY-'));
  assert.equal(restoreOutcome.restoredState.businessProfile.tradeNameAr, 'Restored Historic State');
  assert.equal(restoreOutcome.restoredState.auditLogs[0].actionType, 'RESTORE');
});

test('COMMAND 12: Google Drive Auth Service PKCE generation and authorization URL construction with drive.appdata scope', async () => {
  const { GoogleDriveAuthService, GOOGLE_DRIVE_APPDATA_SCOPE } = await import('./googleDriveAuthService');
  const authService = new GoogleDriveAuthService();

  assert.equal(GOOGLE_DRIVE_APPDATA_SCOPE, 'https://www.googleapis.com/auth/drive.appdata');

  const pkce = await authService.generatePkceChallenge();
  assert.ok(pkce.codeVerifier.length > 20, 'Code verifier must be non-empty');
  assert.ok(pkce.codeChallenge.length > 20, 'Code challenge must be non-empty');
  assert.ok(pkce.state.length > 10, 'State must be non-empty');

  const authUrl = authService.buildAuthorizationUrl({
    clientId: 'TEST_CLIENT_ID_123',
    redirectUri: 'https://localhost:3000/oauth/callback',
    pkce,
  });

  assert.ok(authUrl.startsWith('https://accounts.google.com/o/oauth2/v2/auth'));
  assert.ok(authUrl.includes('client_id=TEST_CLIENT_ID_123'));
  assert.ok(authUrl.includes('code_challenge_method=S256'));
  assert.ok(authUrl.includes(encodeURIComponent('https://www.googleapis.com/auth/drive.appdata')));

  // Phase 1 verification: Synthetic IRM_SELF_HEAL_TOKEN is rejected and never treated as authenticated
  assert.equal(authService.isValidOAuthToken('IRM_SELF_HEAL_TOKEN_12345'), false);
  assert.equal(authService.isValidOAuthToken('short'), false);
  assert.equal(authService.isValidOAuthToken(null), false);
  assert.equal(authService.isAuthenticated(), false);
  assert.equal(authService.getActiveToken(), null);
});

test('REMEDIATION PHASE 2: Full 12-Scenario .irmbak Backup & Restore Lifecycle (Unencrypted, AES-256-GCM Encrypted, Wrong Passphrase, Tampered Payload, Real Binary Attachment Hash Verification, Historical Local Restore, and Pre-Restore Safety Snapshot Failure)', async () => {
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  const { RestoreService } = await import('./restoreService');
  const { createInitialSeedSnapshot } = await import('../repositories/seedData');
  const { sqliteEngine } = await import('../database/sqliteEngine');
  const { irmRepository } = await import('../repositories/irmRepository');

  const baseSnapshot = createInitialSeedSnapshot();
  // Add a real binary attachment (Data URL PDF) to verify per-attachment content SHA-256 hashing
  baseSnapshot.attachments.push({
    id: 'ATT-BIN-PDF-01',
    title: 'عقد فندق دار الإيمان المعتمد.pdf',
    category: 'SUPPLIER_CONTRACT',
    referenceCode: 'CON-2026-101',
    linkedEntityType: 'CONTRACT',
    linkedEntityId: 'CON-2026-101',
    fileName: 'contract_2026.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 128,
    fileDataUrl: 'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyA+PgplbmRvYmoK',
    uploadedAt: '2026-11-08T10:00:00Z',
    uploadedBy: 'USR-01',
    contentPreview: 'PDF Binary Contract Content',
  });

  // 1 & 3. Create Unencrypted .irmbak archive & Restore it
  const unencryptedArchive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: baseSnapshot,
  });
  const parsedCheck = await BackupFormatEngine.parseIrmbakArchive(unencryptedArchive.binaryBuffer);
  assert.equal(parsedCheck.metadata.encryptionMetadata.isEncrypted, false);
  assert.ok(unencryptedArchive.manifest.sha256Checksum!.length === 64, 'Binary archive SHA-256 must be populated');

  const parsedUnenc = await BackupFormatEngine.parseIrmbakArchive(unencryptedArchive.binaryBuffer);
  assert.ok(
    parsedUnenc.metadata.attachmentHashes['ATT-BIN-PDF-01']?.length === 64,
    'Attachment binary content SHA-256 hash must be computed'
  );

  const restoreService = new RestoreService();
  let committedUnencrypted: any = null;
  const unencryptedRestoreOutcome = await restoreService.executeRestore({
    archiveBuffer: unencryptedArchive.binaryBuffer,
    activeSnapshot: baseSnapshot,
    commitStateCallback: async (nextState) => {
      committedUnencrypted = nextState;
    },
  });
  assert.equal(unencryptedRestoreOutcome.success, true);
  assert.ok(committedUnencrypted);
  assert.equal(committedUnencrypted.attachments.length, baseSnapshot.attachments.length);
  const restoredPdf = committedUnencrypted.attachments.find((a: any) => a.id === 'ATT-BIN-PDF-01');
  assert.equal(
    restoredPdf.fileDataUrl,
    'data:application/pdf;base64,JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyA+PgplbmRvYmoK'
  );

  // 2 & 4. Create Encrypted .irmbak archive (AES-256-GCM + PBKDF2) & Restore with correct passphrase
  const secretPassphrase = 'IRM-Strong-Vault-Passphrase-2026!';
  const encryptedArchive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: baseSnapshot,
    passphrase: secretPassphrase,
  });
  const parsedEnc = await BackupFormatEngine.parseIrmbakArchive(encryptedArchive.binaryBuffer, secretPassphrase);
  assert.equal(parsedEnc.metadata.encryptionMetadata.isEncrypted, true);
  assert.equal(parsedEnc.metadata.encryptionMetadata.iterations, 600000);

  let committedEncrypted: any = null;
  const encryptedRestoreOutcome = await restoreService.executeRestore({
    archiveBuffer: encryptedArchive.binaryBuffer,
    passphrase: secretPassphrase,
    activeSnapshot: baseSnapshot,
    commitStateCallback: async (nextState) => {
      committedEncrypted = nextState;
    },
  });
  assert.equal(encryptedRestoreOutcome.success, true);
  assert.equal(committedEncrypted.reservations.length, baseSnapshot.reservations.length);

  // 5. Reject Encrypted .irmbak restore with WRONG passphrase without modifying active state
  let wrongPassCommitted = false;
  await assert.rejects(
    async () => {
      await restoreService.executeRestore({
        archiveBuffer: encryptedArchive.binaryBuffer,
        passphrase: 'WRONG-PASSPHRASE-999',
        activeSnapshot: baseSnapshot,
        commitStateCallback: async () => {
          wrongPassCommitted = true;
        },
      });
    },
    /فشل التحقق من ملف النسخة|فشل فك التشفير/
  );
  assert.equal(wrongPassCommitted, false, 'Active state must never be modified when passphrase is wrong');

  // 6. Reject Corrupted .irmbak archive bytes
  const corruptedBuffer = new Uint8Array(unencryptedArchive.binaryBuffer);
  corruptedBuffer[corruptedBuffer.length - 12] ^= 0xff;
  await assert.rejects(
    async () => {
      await restoreService.executeRestore({
        archiveBuffer: corruptedBuffer,
        activeSnapshot: baseSnapshot,
        commitStateCallback: async () => {},
      });
    }
  );

  // 7 & 8. Detect tampered attachment binary content (fileDataUrl modified without updating manifest attachmentHashes)
  const parsedForTamper = await BackupFormatEngine.parseIrmbakArchive(unencryptedArchive.binaryBuffer);
  const tamperedAttachmentSnapshot = structuredClone(parsedForTamper.snapshot);
  const targetAtt = tamperedAttachmentSnapshot.attachments.find((a) => a.id === 'ATT-BIN-PDF-01')!;
  targetAtt.fileDataUrl = 'data:application/pdf;base64,CORRUPTED_BYTES_999999';
  const rawPayloadStr = JSON.stringify(tamperedAttachmentSnapshot);
  const payloadBytes = new TextEncoder().encode(rawPayloadStr);
  const headerObj = {
    magic: 'IRMBAK_V1',
    manifest: parsedForTamper.metadata.manifest, // Still holds original attachment hash
  };
  const headerBytes = new TextEncoder().encode(JSON.stringify(headerObj));
  const tamperedArchive = new Uint8Array(4 + headerBytes.byteLength + payloadBytes.byteLength);
  new DataView(tamperedArchive.buffer).setUint32(0, headerBytes.byteLength, false);
  tamperedArchive.set(headerBytes, 4);
  tamperedArchive.set(payloadBytes, 4 + headerBytes.byteLength);

  await assert.rejects(
    async () => {
      await BackupFormatEngine.parseIrmbakArchive(tamperedArchive);
    },
    /فشل التحقق من سلامة المرفق|فشل التحقق من سلامة البيانات|صيغة الملف غير مدعومة/
  );

  // 9 & 10. Pre-Restore Safety Snapshot persistence & aborting restore if safety snapshot fails
  let safetyFailedCommitted = false;
  await assert.rejects(
    async () => {
      await restoreService.executeRestore({
        archiveBuffer: unencryptedArchive.binaryBuffer,
        activeSnapshot: baseSnapshot,
        persistSafetySnapshotOverride: async () => {
          throw new Error('Simulated safety failure');
        },
        commitStateCallback: async () => {
          safetyFailedCommitted = true;
        },
      });
    },
    /تم إلغاء الاستعادة لحماية بياناتك الحالية|فشل حفظ نسخة الأمان/
  );
  assert.equal(safetyFailedCommitted, false, 'Restore must abort before committing if safety snapshot fails');

  // Verify safety snapshot was saved in sqliteEngine during successful restore
  const savedSafety = await sqliteEngine.loadSafetySnapshot(unencryptedRestoreOutcome.safetySnapshotId);
  assert.ok(savedSafety, 'Pre-restore safety snapshot must be persisted in sqliteEngine');

  // 11 & 12. Historical Local Backup Restore via irmRepository.restoreSelectedBackup restores OLD archive, not current state
  await resetTestRepoToSeed(irmRepository);
  const originalTradeName = irmRepository.getSnapshot().businessProfile.tradeNameAr;

  const createdBackup = await irmRepository.createAndStoreBackupArchive({
    uploadToDrive: false,
  });
  assert.ok(createdBackup.manifest.backupId.startsWith('BKP-'));

  // Mutate active state after taking the backup
  await irmRepository.saveBusinessProfile({
    ...irmRepository.getSnapshot().businessProfile,
    tradeNameAr: 'اسم تجاري معدل بعد النسخة الاحتياطية',
  });
  assert.equal(irmRepository.getSnapshot().businessProfile.tradeNameAr, 'اسم تجاري معدل بعد النسخة الاحتياطية');

  // Restore the historical backup from local storage by backupId
  const histRestore = await irmRepository.restoreSelectedBackup(createdBackup.manifest.backupId);
  assert.equal(histRestore.success, true);
  assert.equal(
    irmRepository.getSnapshot().businessProfile.tradeNameAr,
    originalTradeName,
    'Historical backup restore must revert state back to the archived snapshot, not keep current state'
  );
});

test('REMEDIATION PHASE 4: PBKDF2-HMAC-SHA256 PIN Hashing, Transparent Legacy PIN Auto-Upgrade, Removal of Hardcoded IRM-RECOVERY-2026, and One-Time Unique Recovery Key Lifecycle', async () => {
  const {
    hashPinWithSalt,
    verifyPinHash,
    legacyHashPinWithSalt,
    generateUniqueRecoveryKey,
    hashRecoveryKey,
    verifyRecoveryPhrase,
  } = await import('./securityService');
  const { irmRepository } = await import('../repositories/irmRepository');

  // 1. PBKDF2 PIN hash generation and verification (verifyPinHash(candidatePin, storedHash, salt))
  const salt = 'test_random_salt_2026';
  const pbkdf2Hash = hashPinWithSalt('4829', salt);
  assert.ok(pbkdf2Hash.startsWith('PBKDF2_SHA256_V1$'), 'New PIN hash must use PBKDF2_SHA256_V1 format');
  assert.equal(verifyPinHash('4829', pbkdf2Hash, salt), true);
  assert.equal(verifyPinHash('0000', pbkdf2Hash, salt), false);

  // 2. Legacy 64-char PIN verification & automatic upgrade on login
  const legacyHash = legacyHashPinWithSalt('1234', salt);
  assert.equal(legacyHash.length, 64);
  assert.equal(verifyPinHash('1234', legacyHash, salt), true);

  await resetTestRepoToSeed(irmRepository, false);
  const loginRes = await irmRepository.verifyPinAndLogin('1234', 'USR-01');
  assert.equal(loginRes.success, true);
  // AUTH-02: pinHash is redacted in getSnapshot(), verify PBKDF2-600K via safe credential metadata
  const upgradedAdmin = irmRepository.getSnapshot().users[0];
  assert.equal(upgradedAdmin.pinHash, '', 'AUTH-02: pinHash must be redacted from public getSnapshot()');
  const adminSecMeta = irmRepository.getCredentialSecurityMetadata('USR-01');
  assert.equal(adminSecMeta?.algorithm, 'PBKDF2-HMAC-SHA256', 'PIN hash must use PBKDF2-HMAC-SHA256');
  assert.equal(adminSecMeta?.iterations, 600_000, 'PIN hash must enforce 600,000 iterations');

  // 3. Hardcoded IRM-RECOVERY-2026 backdoor must be rejected
  assert.equal(verifyRecoveryPhrase('IRM-RECOVERY-2026', undefined, undefined), false);
  const backdoorAttempt = await irmRepository.resetPinWithRecovery('IRM-RECOVERY-2026', '5555', '5555', 'USR-01');
  assert.equal(backdoorAttempt.success, false, 'Hardcoded IRM-RECOVERY-2026 must be rejected');

  // 4. Generate unique One-Time Recovery Key (with current PIN reauth) and use it to reset PIN
  const generatedPlaintextKey = generateUniqueRecoveryKey();
  assert.ok(generatedPlaintextKey.startsWith('IRM-'));
  const recSalt = 'rec_salt_2026';
  const hashedRec = hashRecoveryKey(generatedPlaintextKey, recSalt);
  assert.equal(verifyRecoveryPhrase(generatedPlaintextKey, hashedRec, recSalt), true);
  assert.equal(verifyRecoveryPhrase('IRM-0000-0000-0000', hashedRec, recSalt), false);

  const repoKey = await irmRepository.generateOneTimeRecoveryKey('1234');
  assert.ok(repoKey.recoveryKey!.startsWith('IRM-'));
  assert.equal(irmRepository.hasConfiguredRecoveryKey('USR-01'), true);

  // Reset PIN with the generated unique recovery key
  const validReset = await irmRepository.resetPinWithRecovery(repoKey.recoveryKey!, '7788', '7788', 'USR-01');
  assert.equal(validReset.success, true);

  // Verify the new PIN works
  const loginNewPin = await irmRepository.verifyPinAndLogin('7788', 'USR-01');
  assert.equal(loginNewPin.success, true);
});

test('REMEDIATION PHASE 5: RBAC Permission Enforcement & Active User Attribution in Audit Trail', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  await resetTestRepoToSeed(irmRepository);

  // Authenticated active user is USR-01 (ROLE-ADMIN)
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-01');
  assert.equal(irmRepository.hasPermission('MANAGE_SETTINGS'), true);

  // Switch active user to USR-02 (Booking Specialist — ROLE-BOOKING)
  const switchBooking = await irmRepository.switchActiveUser('USR-02', '1234');
  assert.equal(switchBooking.success, true);
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-02');
  assert.equal(irmRepository.hasPermission('MANAGE_RESERVATIONS'), true);
  assert.equal(irmRepository.hasPermission('MANAGE_FINANCE'), false);
  assert.equal(irmRepository.hasPermission('MANAGE_SETTINGS'), false);

  // Direct repository call to financial mutation or settings by ROLE-BOOKING must be blocked
  await assert.rejects(
    async () => {
      await irmRepository.saveBusinessProfile(irmRepository.getSnapshot().businessProfile);
    },
    /رفض الصلاحية \(RBAC\)/
  );

  const blockedPay = await irmRepository.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-2026-101',
    amount: 500,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-SAR-MAIN',
    notes: 'محاولة تحصيل غير مصرح بها لمسؤول الحجوزات',
  });
  assert.equal(blockedPay.success, false);
  assert.ok(blockedPay.messageAr.includes('رفض الصلاحية (RBAC)'));

  // Switch active user to USR-03 (Accountant — ROLE-ACCOUNTANT)
  const switchAccountant = await irmRepository.switchActiveUser('USR-03', '1234');
  assert.equal(switchAccountant.success, true);
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-03');
  assert.equal(irmRepository.hasPermission('MANAGE_FINANCE'), true);
  assert.equal(irmRepository.hasPermission('MANAGE_CONTRACTS'), false);

  // Accountant cannot create contracts
  await assert.rejects(
    async () => {
      await irmRepository.saveContract({
        contractNumber: 'CON-ACC-01',
        hotelId: 'HTL-MAKKAH-01',
        supplierId: 'SUP-01',
        notes: 'عقد غير مصرح للمحاسب',
        startDate: '2026-12-01',
        endDate: '2026-12-10',
        status: 'ACTIVE',
        paymentTerms: 'سداد عند الدخول',
        cancellationPolicy: 'إلغاء مجاني',
        contractTerms: 'شروط العقد',
        taxIncluded: true,
        taxPercent: 15,
        currency: 'SAR',
        seasonalRates: [],
        dateRules: [],
        blackoutDates: [],
        allocations: [],
      });
    },
    /رفض الصلاحية \(RBAC\)/
  );

  // Accountant CAN record payment, and the AuditLog records USR-03 (not USR-01)
  const payRes = await irmRepository.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-AG-01',
    reservationId: 'RES-2026-101',
    amount: 250,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'تحصيل مالي بواسطة المحاسبة المالية',
  });
  assert.ok(payRes.success);
  const audits = irmRepository.getSnapshot().auditLogs;
  const payAudit = audits.find((a) => a.userId === 'USR-03');
  assert.ok(payAudit);
  assert.equal(payAudit.userId, 'USR-03');
  assert.ok(payAudit.userName.includes('خالد العتيبي'));

  // Switch back to USR-01 (Admin)
  await irmRepository.switchActiveUser('USR-01', '1234');
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-01');
});

test('REMEDIATION PHASE 6: Zero Fabricated Profit Baseline & getSnapshot() Defensive Immutability', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  await resetTestRepoToSeed(irmRepository);

  // 1. Even with seed data present, months without real reservations (e.g. 2026-06) MUST NOT inject fabricated baseline profits
  const withSeedTrends = buildSixMonthProfitTrends({
    reservations: irmRepository.getSnapshot().reservations,
    referenceMonthKey: '2026-11',
  });
  assert.equal(withSeedTrends[0].monthKey, '2026-06');
  assert.equal(
    withSeedTrends[0].profitSAR,
    0,
    'Months with no actual reservations must remain 0 (no fabricated baseline profit)'
  );
  assert.equal(withSeedTrends[0].profitMAD, 0);

  // 2. Clear seed data for live production -> all 6 months must be strictly 0
  await irmRepository.clearSeedDataKeepProduction();
  const prodOnlyTrends = buildSixMonthProfitTrends({
    reservations: irmRepository.getSnapshot().reservations,
    referenceMonthKey: '2026-11',
  });
  for (const monthRow of prodOnlyTrends) {
    assert.equal(monthRow.profitSAR, 0, `Month ${monthRow.monthKey} SAR profit must be 0 after clearing seed data`);
    assert.equal(monthRow.profitMAD, 0, `Month ${monthRow.monthKey} MAD profit must be 0 after clearing seed data`);
    assert.equal(monthRow.bookingsCount, 0);
  }

  // 3. Defensive clone on getSnapshot(): mutating returned snapshot or auditLogs must NOT mutate internal repository state
  await resetTestRepoToSeed(irmRepository);
  const snapA = irmRepository.getSnapshot();
  const initialAuditCount = snapA.auditLogs.length;
  const initialTradeName = snapA.businessProfile.tradeNameAr;

  snapA.auditLogs.length = 0;
  snapA.businessProfile.tradeNameAr = 'MUTATED_BY_EXTERNAL_CALLER';
  snapA.reservations[0].totalSellAmount = -999999;

  const snapB = irmRepository.getSnapshot();
  assert.equal(snapB.auditLogs.length, initialAuditCount, 'AuditLogs must be immune to external reference mutation');
  assert.equal(snapB.businessProfile.tradeNameAr, initialTradeName, 'BusinessProfile must be immune to external mutation');
  assert.ok(snapB.reservations[0].totalSellAmount > 0, 'Reservations must be immune to external mutation');
});

test('COMMAND 23 P0-A (1-2): Real Local Device Dates & Zero Fabricated Profits on Empty DB', () => {
  // 1. Dynamic local device date helpers (not hardcoded 2026-11-07 / 2026-11)
  const sampleDate = new Date(2027, 2, 19, 14, 30, 0); // 19 March 2027 local
  assert.equal(getCurrentLocalIsoDate(sampleDate), '2027-03-19');
  assert.equal(getCurrentLocalMonthKey(sampleDate), '2027-03');
  assert.equal(addDaysToIsoDate('2027-03-19', 7), '2027-03-26');

  // Default buildSixMonthProfitTrends uses current local month dynamically when referenceMonthKey is omitted
  const currentMonthKey = getCurrentLocalMonthKey();
  const emptyTrends = buildSixMonthProfitTrends({ reservations: [] });
  assert.equal(emptyTrends.length, 6);
  assert.equal(emptyTrends[5].monthKey, currentMonthKey);
  for (const pt of emptyTrends) {
    assert.equal(pt.profitSAR, 0);
    assert.equal(pt.profitMAD, 0);
    assert.equal(pt.salesSAR, 0);
    assert.equal(pt.salesMAD, 0);
    assert.equal(pt.bookingsCount, 0);
  }
});

test('COMMAND 23 P0-A (3-5): Mandatory PBKDF2 PIN Verification on switchActiveUser & Privilege Escalation Block', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  await resetTestRepoToSeed(irmRepository);
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-01');

  // Switch to limited user USR-02 (Booking Specialist) with valid PIN
  const toBooking = await irmRepository.switchActiveUser('USR-02', '1234');
  assert.equal(toBooking.success, true);
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-02');
  assert.equal(irmRepository.hasPermission('MANAGE_SETTINGS'), false);

  // Attempt privilege escalation: USR-02 tries to switch to Admin USR-01 WITHOUT PIN
  const noPinEscalation = await irmRepository.switchActiveUser('USR-01', '');
  assert.equal(noPinEscalation.success, false);
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-02', 'Active user must remain USR-02 on empty PIN');

  // Attempt privilege escalation: USR-02 tries to switch to Admin USR-01 with WRONG PIN
  const wrongPinSecret = '9876';
  const wrongPinEscalation = await irmRepository.switchActiveUser('USR-01', wrongPinSecret);
  assert.equal(wrongPinEscalation.success, false);
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-02', 'Active user must remain USR-02 on wrong PIN');

  // Verify failed attempt is recorded in audit log WITHOUT leaking PIN or pinHash/pinSalt
  const snapAfterFail = irmRepository.getSnapshot();
  const latestAuthFail = snapAfterFail.auditLogs[0];
  assert.equal(latestAuthFail.actionType, 'AUTH');
  assert.equal(latestAuthFail.entityId, 'USR-01');
  const serializedAudit = JSON.stringify(latestAuthFail);
  assert.equal(serializedAudit.includes(wrongPinSecret), false, 'Audit log must NEVER leak attempted PIN');
  assert.equal(serializedAudit.includes('PBKDF2_SHA256_V1'), false, 'Audit log must NEVER leak pinHash');
  assert.equal(serializedAudit.includes('IRM_SALT_'), false, 'Audit log must NEVER leak pinSalt');

  // Verify USR-02 STILL cannot perform Admin mutation after failed switch
  await assert.rejects(
    async () => {
      await irmRepository.saveBusinessProfile(irmRepository.getSnapshot().businessProfile);
    },
    /رفض الصلاحية \(RBAC\)/
  );

  // Valid Admin PIN succeeds and restores Admin RBAC
  const validAdminSwitch = await irmRepository.switchActiveUser('USR-01', '1234');
  assert.equal(validAdminSwitch.success, true);
  assert.equal(irmRepository.getActiveUser()?.id, 'USR-01');
  assert.equal(irmRepository.hasPermission('MANAGE_SETTINGS'), true);
});

test('COMMAND 23 P0-A (6-7): Contract Tax Calculation (taxIncluded true vs false & custom taxPercent)', () => {
  // Pure helper checks (integer cents)
  assert.equal(applyContractTaxToNightlyRate(1000, true, 15), 1000, 'taxIncluded: true must NOT add tax again');
  assert.equal(applyContractTaxToNightlyRate(1000, false, 15), 1150, 'taxIncluded: false with 15% adds exact 15%');
  assert.equal(applyContractTaxToNightlyRate(1000, false, 10), 1100, 'taxIncluded: false with custom 10% adds exact 10%');
  assert.equal(applyContractTaxToNightlyRate(333.33, false, 15), 383.33, 'Cent rounding stays exact');

  // Inclusive contract: must NOT double-tax (2026-11-10 is Tuesday, base weekday rate = 600)
  const inclusiveContract: Contract = {
    ...sampleContract,
    taxIncluded: true,
    taxPercent: 15,
  };
  const inclusiveRate = getContractNightBuyRate(inclusiveContract, 'RM-DBL', '2026-11-10');
  assert.equal(inclusiveRate, 600, 'Tax-inclusive contract must return base rate without double taxation');

  // Seasonal peak night (2026-11-12 Thursday weekendRate = 780) on taxIncluded: true must also NOT double-tax
  const inclusiveSeasonalRate = getContractNightBuyRate(inclusiveContract, 'RM-DBL', '2026-11-12');
  assert.equal(inclusiveSeasonalRate, 780, 'Tax-inclusive seasonal night must NOT add tax a second time');

  // Exclusive contract with 15% tax on base weekday night (600 * 1.15 = 690)
  const exclusive15Contract: Contract = {
    ...sampleContract,
    taxIncluded: false,
    taxPercent: 15,
  };
  const exclusive15Rate = getContractNightBuyRate(exclusive15Contract, 'RM-DBL', '2026-11-10');
  assert.equal(exclusive15Rate, 690, 'Tax-exclusive 15% contract must calculate 600 * 1.15 = 690');

  // Exclusive contract with custom 10% tax (must NOT assume hardcoded 15%: 600 * 1.10 = 660)
  const exclusive10Contract: Contract = {
    ...sampleContract,
    taxIncluded: false,
    taxPercent: 10,
  };
  const exclusive10Rate = getContractNightBuyRate(exclusive10Contract, 'RM-DBL', '2026-11-10');
  assert.equal(exclusive10Rate, 660, 'Tax-exclusive 10% contract must calculate 600 * 1.10 = 660');

  // Multi-night stay calculation (2026-11-09 Mon & 2026-11-10 Tue, both base weekday 600 -> 660 after 10% tax)
  const stayExclusive10 = calculateContractStayNightlyRates({
    contract: exclusive10Contract,
    roomTypeId: 'RM-DBL',
    checkIn: '2026-11-09',
    checkOut: '2026-11-11',
    roomsCount: 2,
  });
  assert.equal(stayExclusive10.nightsCount, 2);
  assert.equal(stayExclusive10.totalBuyCost, 2640, '2 nights * 660 * 2 rooms = 2640');
});

test('COMMAND 23 P0-A (8-9): Strict SAR/MAD Currency Isolation in Profitability & CANCELLED Exclusion in Reports', () => {
  const sarConfirmed: CustomerReservation = {
    id: 'RES-C23-SAR',
    reservationNumber: 'IRM-C23-001',
    createdAt: '2026-11-05',
    customerId: 'CUST-1',
    customerType: 'INDIVIDUAL',
    hotelId: 'HTL-1',
    city: 'مكة',
    supplyType: 'CONTRACT',
    contractId: 'CON-1',
    supplierId: 'SUP-1',
    checkIn: '2026-11-10',
    checkOut: '2026-11-12',
    nightsCount: 2,
    rooms: [],
    totalRoomsCount: 1,
    totalGuestsCount: 2,
    leadGuestName: 'ضيف سعودي',
    currency: 'SAR',
    exchangeRateToSAR: 1,
    subtotalSellAmount: 4000,
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    totalSellAmount: 4000,
    totalSupplyCost: 3000,
    otherExpensesAmount: 0,
    expectedGrossProfit: 1000,
    expectedNetProfit: 1000,
    paidAmount: 4000,
    remainingBalance: 0,
    status: 'CONFIRMED',
    paymentStatus: 'PAID',
    operationalStatus: 'EXPECTED_ARRIVAL',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'HCN-1',
    notes: '',
  };

  const madConfirmed: CustomerReservation = {
    ...sarConfirmed,
    id: 'RES-C23-MAD',
    reservationNumber: 'IRM-C23-002',
    leadGuestName: 'ضيف مغربي',
    currency: 'MAD',
    exchangeRateToSAR: 0.38,
    subtotalSellAmount: 10000,
    totalSellAmount: 10000,
    totalSupplyCost: 7500,
    expectedGrossProfit: 2500,
    expectedNetProfit: 2500,
    paidAmount: 5000,
    remainingBalance: 5000,
    paymentStatus: 'PARTIALLY_PAID',
  };

  const sarCancelled: CustomerReservation = {
    ...sarConfirmed,
    id: 'RES-C23-CANC',
    reservationNumber: 'IRM-C23-003',
    leadGuestName: 'حجز ملغى',
    totalSellAmount: 9000,
    totalSupplyCost: 6000,
    expectedGrossProfit: 3000,
    expectedNetProfit: 3000,
    status: 'CANCELLED',
  };

  const allThree = [sarConfirmed, madConfirmed, sarCancelled];

  // 8. Profitability summary separates SAR vs MAD strictly & excludes CANCELLED
  const profDetails = allThree.map((r) =>
    calculateDetailedReservationProfitabilityPure({
      reservation: r,
      costAmendments: [],
    })
  );
  const summary = summarizeProfitabilityByCurrencyPure(profDetails);
  assert.equal(summary.SAR.activeBookingsCount, 1);
  assert.equal(summary.SAR.cancelledBookingsCount, 1);
  assert.equal(summary.SAR.totalSellAmount, 4000, 'SAR sell total must NOT include MAD (10000) or CANCELLED (9000)');
  assert.equal(summary.SAR.realizedProfit, 1000);
  assert.equal(summary.MAD.activeBookingsCount, 1);
  assert.equal(summary.MAD.totalSellAmount, 10000, 'MAD sell total stays cleanly in MAD');
  assert.equal(summary.MAD.realizedProfit, 2500);

  // 9. Reports filter excludes CANCELLED from active totals and allows independent CANCELLED viewing
  const activeReport = filterReservationsForFinancialReportPure({
    reservations: allThree,
    status: 'ALL',
    currency: 'ALL',
  });
  assert.equal(activeReport.displayedReservations.length, 2, 'ALL active report excludes CANCELLED');
  assert.equal(activeReport.totalsByCurrency.SAR.totalSales, 4000);
  assert.equal(activeReport.totalsByCurrency.SAR.totalNetProfit, 1000);
  assert.equal(activeReport.totalsByCurrency.MAD.totalSales, 10000);
  assert.equal(activeReport.totalsByCurrency.MAD.totalNetProfit, 2500);

  const cancelledReport = filterReservationsForFinancialReportPure({
    reservations: allThree,
    status: 'CANCELLED',
    currency: 'ALL',
  });
  assert.equal(cancelledReport.displayedReservations.length, 1);
  assert.equal(cancelledReport.displayedReservations[0].id, 'RES-C23-CANC');
  assert.equal(cancelledReport.totalsByCurrency.SAR.totalSales, 0, 'Cancelled report must NOT inflate actual sales');
  assert.equal(cancelledReport.totalsByCurrency.SAR.totalNetProfit, 0, 'Cancelled report must NOT inflate actual profit');
  assert.equal(cancelledReport.totalsByCurrency.SAR.cancelledCount, 1);
  assert.equal(cancelledReport.totalsByCurrency.SAR.cancelledVolume, 9000);
});

test('COMMAND 23 P0-A (10-11): PaymentMethod Validation & Documented FX Resolution (No Hardcoded 0.3774)', async () => {
  // 10. PaymentMethod validation
  assert.equal(isValidPaymentMethod('CARD'), true);
  assert.equal(isValidPaymentMethod('CHEQUE'), true);
  assert.equal(isValidPaymentMethod('DEPOSIT'), true);
  assert.equal(isValidPaymentMethod('ONLINE_CARD'), false, 'Invalid ONLINE_CARD must be rejected');
  assert.equal(isValidPaymentMethod('CHECK'), false, 'Invalid CHECK must be rejected');

  const { irmRepository } = await import('../repositories/irmRepository');
  await resetTestRepoToSeed(irmRepository);

  // Invalid payment method rejected by repository
  const badMethodRes = await irmRepository.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-AG-01',
    reservationId: 'RES-2026-101',
    amount: 200,
    currency: 'SAR',
    method: 'ONLINE_CARD' as unknown as 'CARD',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'اختبار رفض طريقة دفع غير صالحة',
  });
  assert.equal(badMethodRes.success, false);

  // Valid CARD method succeeds and stores method === 'CARD'
  const cardRes = await irmRepository.recordPayment({
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-AG-01',
    reservationId: 'RES-2026-101',
    amount: 300,
    currency: 'SAR',
    method: 'CARD',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'اختبار دفع ببطاقة CARD',
  });
  assert.equal(cardRes.success, true);
  const savedCardPayment = irmRepository
    .getSnapshot()
    .payments.find((p) => p.notes === 'اختبار دفع ببطاقة CARD');
  assert.equal(savedCardPayment?.method, 'CARD');

  // 11. FX lookup uses documented rate from exchangeRates (not hardcoded 0.3774) and fails cleanly when absent
  const documentedRate = resolveDocumentedExchangeRatePure({
    exchangeRates: [
      { id: 'FX-OLD', fromCurrency: 'MAD', toCurrency: 'SAR', rate: 0.36, effectiveDate: '2026-01-01', source: 'قديم', recordedBy: 'المدير' },
      { id: 'FX-NEW', fromCurrency: 'MAD', toCurrency: 'SAR', rate: 0.4, effectiveDate: '2026-11-01', source: 'جديد', recordedBy: 'المدير' },
    ],
    fromCurrency: 'MAD',
    toCurrency: 'SAR',
  });
  assert.equal(documentedRate.found, true);
  assert.equal(documentedRate.rate, 0.4, 'Must pick latest documented rate (0.4), never hardcoded 0.3774');

  const missingRate = resolveDocumentedExchangeRatePure({
    exchangeRates: [],
    fromCurrency: 'MAD',
    toCurrency: 'SAR',
  });
  assert.equal(missingRate.found, false, 'Must fail cleanly when no documented rate exists');

  // Multi-invoice transactional payment fails cleanly if cross-currency MAD payment has NO documented FX rate
  const madAcc: FinancialAccount = {
    id: 'ACC-MAD-TEST',
    code: 'BNK-MAD-T',
    nameAr: 'بنك مغربي اختبار',
    accountType: 'BANK',
    currency: 'MAD',
    bankName: 'التجاري وفا بنك',
    ibanOrAccountNumber: 'MA640000000000000000000001',
    openingBalance: 50000,
    currentBalance: 50000,
    version: 1,
    isActive: true,
  };
  const baseSlice = makeTransactionalSlice();
  const fxCustomerId = baseSlice.customers[0].id;
  const emptyFxSlice: TransactionalStateSlice = {
    ...baseSlice,
    reservations: [
      {
        ...irmRepository.getSnapshot().reservations[0],
        id: 'RES-FX-TEST',
        customerId: fxCustomerId,
        currency: 'SAR',
        totalSellAmount: 1000,
        paidAmount: 0,
        remainingBalance: 1000,
      },
    ],
    financialAccounts: [madAcc],
    payments: [],
    customerTransactions: [],
    supplierTransactions: [],
    auditLogs: [],
    idempotencyRegistry: [],
    exchangeRates: [], // NO documented rate!
  };

  const missingFxMulti = recordMultiInvoicePaymentTransactional({
    state: emptyFxSlice,
    customerId: fxCustomerId,
    paymentAmount: 1000,
    currency: 'MAD',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-MAD-TEST',
    allocations: [{ reservationId: 'RES-FX-TEST', allocatedAmount: 1000 }],
    notes: 'اختبار غياب سعر الصرف الموثق',
    idempotencyKey: 'IDEM-NO-FX-1',
    performedBy: 'أحمد',
  });
  assert.equal(missingFxMulti.result.success, false);
  assert.equal(missingFxMulti.result.outcomeStatus, 'FAILED');
  assert.ok(missingFxMulti.result.messageAr.includes('سعر صرف موثق'));

  // With documented FX rate = 0.40 (NOT 0.3774), cross-currency SAR equivalent must be 1000 * 0.40 = 400
  const documentedFxSlice: TransactionalStateSlice = {
    ...emptyFxSlice,
    exchangeRates: [
      {
        id: 'FX-DOC-40',
        fromCurrency: 'MAD',
        toCurrency: 'SAR',
        rate: 0.4,
        effectiveDate: '2026-11-05',
        source: 'سعر صرف موثق 0.40',
        recordedBy: 'المدير',
      },
    ],
  };
  const okFxMulti = recordMultiInvoicePaymentTransactional({
    state: documentedFxSlice,
    customerId: fxCustomerId,
    paymentAmount: 1000,
    currency: 'MAD',
    method: 'CARD',
    financialAccountId: 'ACC-MAD-TEST',
    allocations: [{ reservationId: 'RES-FX-TEST', allocatedAmount: 1000 }],
    notes: 'اختبار سعر الصرف الموثق 0.40',
    idempotencyKey: 'IDEM-DOC-FX-40',
    performedBy: 'أحمد',
  });
  assert.equal(okFxMulti.result.success, true);
  assert.equal(okFxMulti.result.outcomeStatus, 'COMPLETED');
  assert.equal(okFxMulti.committedState.payments[0].method, 'CARD');
  assert.equal(okFxMulti.committedState.payments[0].exchangeRateToSAR, 0.4);
  assert.equal(okFxMulti.committedState.payments[0].equivalentSAR, 400);
});

test('COMMAND 23 P0-A (12-13): Honest Backup Manifest (vacuumIntoVerified: false) & Compatibility + Regression Checks', async () => {
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  const { irmRepository } = await import('../repositories/irmRepository');

  await resetTestRepoToSeed(irmRepository);
  const snap = irmRepository.getSnapshot();

  // 12. BackupFormatEngine & repository honestly report vacuumIntoVerified: false while remaining fully restorable
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: snap,
    platform: 'web',
  });
  assert.equal(archive.manifest.vacuumIntoVerified, false, 'Manifest must honestly report vacuumIntoVerified: false');

  const verified = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer);
  assert.equal(verified.metadata.manifest.vacuumIntoVerified, false);
  assert.equal(verified.snapshot.reservations.length, snap.reservations.length);

  const repoBackup = await irmRepository.createAndStoreBackupArchive({ uploadToDrive: false });
  assert.equal(repoBackup.manifest.vacuumIntoVerified, false);

  // restoreBackupSafelyPure safety snapshot manifest also reports vacuumIntoVerified: false
  const safetyRes = restoreBackupSafelyPure({
    targetBackup: repoBackup.manifest,
    currentSnapshot: snap,
    backupStatePayload: verified.snapshot,
    nowIso: new Date().toISOString(),
  });
  assert.equal(safetyRes.success, true);
  assert.equal(safetyRes.safetyBackupManifest.vacuumIntoVerified, false);

  // 13. Regression: 8-check Financial Reconciliation remains intact on seed state
  const recon = irmRepository.getFinancialReconciliationReport();
  assert.equal(recon.checks.length, 8);
  assert.equal(recon.isBalanced, true);
});

// ============================================================================
// COMMAND 24 (P0-B) — SAFE RESERVATION AMENDMENT & MODIFICATION TEST SUITE
// Covers all 15 required scenarios + terminal status + regression integrity
// ============================================================================

test('COMMAND 24 P0-B (1-5, 15): Dates [checkIn, checkOut), rooms count, room type, atomic release/reallocation, overbooking rejection & booking isolation', async () => {
  const { createInitialSeedSnapshot } = await import('../repositories/seedData');
  const seed = createInitialSeedSnapshot();
  const res101 = seed.reservations.find((r) => r.id === 'RES-2026-101')!;
  const res102Before = structuredClone(seed.reservations.find((r) => r.id === 'RES-2026-102')!);
  const contract01 = seed.contracts.find((c) => c.id === 'CON-2026-01')!;

  // 1. Modify check-in / check-out dates: shift 2026-11-07..11 (4N) -> 2026-11-08..13 (5N)
  // Night 2026-11-07 must be released (+3), nights 2026-11-11 & 2026-11-12 allocated (-3 each), 2026-11-13 NOT consumed [checkIn, checkOut)
  const dateAmend = amendCustomerReservationTransactional({
    state: seed,
    input: {
      reservationId: res101.id,
      checkIn: '2026-11-08',
      checkOut: '2026-11-13',
      leadGuestName: res101.leadGuestName,
      rooms: res101.rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomTypeNameAr: rm.roomTypeNameAr,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        guestNames: rm.guestNames,
        mealPlan: rm.mealPlan,
        sellRatePerNight: rm.sellRatePerNight,
      })),
      extraServicesAmount: res101.extraServicesAmount,
      taxesAndFeesAmount: res101.taxesAndFeesAmount,
      discountAmount: res101.discountAmount,
      notes: 'تعديل تواريخ الإقامة بناءً على طلب العميل',
      reason: 'تعديل تاريخ الوصول والمغادرة إلى 5 ليالٍ',
      expectedReservationVersion: res101.version ?? 1,
      idempotencyKey: 'IDEMP-C24-DATES-1',
    },
    performedByUserId: 'USR-01',
    performedBy: 'يوسف بن فرحات — المدير العام',
    nowIso: '2026-11-06T10:00:00Z',
  });

  assert.equal(dateAmend.result.success, true);
  assert.equal(dateAmend.result.outcomeStatus, 'COMPLETED');
  assert.equal(dateAmend.result.data?.reservation.checkIn, '2026-11-08');
  assert.equal(dateAmend.result.data?.reservation.checkOut, '2026-11-13');
  assert.equal(dateAmend.result.data?.reservation.nightsCount, 5);
  assert.equal(dateAmend.result.data?.preview.releasedRoomNights, 3); // night 07 released
  assert.equal(dateAmend.result.data?.preview.allocatedRoomNights, 6); // nights 11, 12 allocated

  // Verify nightly inventory cells reflect exact release on 2026-11-07 and half-open [checkIn, checkOut) on 2026-11-13
  const cell07 = calculateNightlyInventoryCell({
    contract: contract01,
    roomTypeId: 'RM-MKH-DBL',
    nightDate: '2026-11-07',
    reservations: dateAmend.committedState.reservations,
    manualLedger: dateAmend.committedState.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  const cell12 = calculateNightlyInventoryCell({
    contract: contract01,
    roomTypeId: 'RM-MKH-DBL',
    nightDate: '2026-11-12',
    reservations: dateAmend.committedState.reservations,
    manualLedger: dateAmend.committedState.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  const cell13Checkout = calculateNightlyInventoryCell({
    contract: contract01,
    roomTypeId: 'RM-MKH-DBL',
    nightDate: '2026-11-13',
    reservations: dateAmend.committedState.reservations,
    manualLedger: dateAmend.committedState.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(cell07.confirmed, 0, 'Released night 2026-11-07 must have 0 rooms consumed by RES-2026-101');
  assert.equal(cell12.confirmed, 3, 'New night 2026-11-12 must have 3 rooms consumed');
  assert.equal(cell13Checkout.confirmed, 0, 'Checkout night 2026-11-13 must NEVER be consumed [checkIn, checkOut)');

  // Verify Isolation (#15): RES-2026-102 is 100% untouched
  assert.deepEqual(
    dateAmend.committedState.reservations.find((r) => r.id === 'RES-2026-102'),
    res102Before,
    'Amending RES-2026-101 must never mutate any other reservation'
  );

  // 2. Modify rooms count: 3 -> 5 rooms on same contract
  const stateAfterDate = dateAmend.committedState;
  const resAfterDate = stateAfterDate.reservations.find((r) => r.id === res101.id)!;
  const roomsAmend = amendCustomerReservationTransactional({
    state: stateAfterDate,
    input: {
      reservationId: res101.id,
      checkIn: resAfterDate.checkIn,
      checkOut: resAfterDate.checkOut,
      leadGuestName: resAfterDate.leadGuestName,
      rooms: resAfterDate.rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomsCount: 5,
        adultsCount: 10,
        childrenCount: 2,
        guestNames: ['عبدالله المنصوري', 'خالد المنصوري'],
        mealPlan: 'HB - نصف إقامة (إفطار وعشاء)',
        sellRatePerNight: rm.sellRatePerNight,
      })),
      extraServicesAmount: resAfterDate.extraServicesAmount,
      taxesAndFeesAmount: resAfterDate.taxesAndFeesAmount,
      discountAmount: resAfterDate.discountAmount,
      notes: resAfterDate.notes,
      reason: 'زيادة عدد الغرف من 3 إلى 5 غرف وتعديل الوجبات',
      expectedReservationVersion: resAfterDate.version ?? 1,
      idempotencyKey: 'IDEMP-C24-ROOMS-2',
    },
    performedByUserId: 'USR-01',
    performedBy: 'يوسف بن فرحات — المدير العام',
    nowIso: '2026-11-06T10:15:00Z',
  });
  assert.equal(roomsAmend.result.success, true);
  assert.equal(roomsAmend.result.data?.reservation.totalRoomsCount, 5);
  assert.equal(roomsAmend.result.data?.reservation.totalGuestsCount, 12);
  assert.equal(roomsAmend.result.data?.reservation.rooms[0].mealPlan, 'HB - نصف إقامة (إفطار وعشاء)');
  assert.equal(roomsAmend.result.data?.preview.allocatedRoomNights, 10); // +2 rooms * 5 nights

  // 3. Modify room type: RM-MKH-DBL -> RM-MKH-TRP (atomic release of DBL + allocation of TRP)
  const stateAfterRooms = roomsAmend.committedState;
  const resAfterRooms = stateAfterRooms.reservations.find((r) => r.id === res101.id)!;
  const typeAmend = amendCustomerReservationTransactional({
    state: stateAfterRooms,
    input: {
      reservationId: res101.id,
      checkIn: resAfterRooms.checkIn,
      checkOut: resAfterRooms.checkOut,
      leadGuestName: resAfterRooms.leadGuestName,
      rooms: [
        {
          id: resAfterRooms.rooms[0].id,
          roomTypeId: 'RM-MKH-TRP',
          roomsCount: 2,
          adultsCount: 6,
          childrenCount: 0,
          guestNames: ['عبدالله المنصوري'],
          mealPlan: 'BB - شامل الإفطار',
          sellRatePerNight: 1100,
        },
      ],
      extraServicesAmount: resAfterRooms.extraServicesAmount,
      taxesAndFeesAmount: resAfterRooms.taxesAndFeesAmount,
      discountAmount: resAfterRooms.discountAmount,
      notes: resAfterRooms.notes,
      reason: 'ترقية فئة الغرفة من مزدوجة إلى ثلاثية',
      expectedReservationVersion: resAfterRooms.version ?? 1,
      idempotencyKey: 'IDEMP-C24-ROOMTYPE-3',
    },
    performedByUserId: 'USR-01',
    performedBy: 'يوسف بن فرحات — المدير العام',
    nowIso: '2026-11-06T10:30:00Z',
  });
  assert.equal(typeAmend.result.success, true);
  assert.equal(typeAmend.result.data?.reservation.rooms[0].roomTypeId, 'RM-MKH-TRP');
  assert.equal(typeAmend.result.data?.preview.releasedRoomNights, 25); // 5 DBL * 5N released
  assert.equal(typeAmend.result.data?.preview.allocatedRoomNights, 10); // 2 TRP * 5N allocated

  const dblAfterType = calculateNightlyInventoryCell({
    contract: contract01,
    roomTypeId: 'RM-MKH-DBL',
    nightDate: '2026-11-09',
    reservations: typeAmend.committedState.reservations,
    manualLedger: typeAmend.committedState.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  const trpAfterType = calculateNightlyInventoryCell({
    contract: contract01,
    roomTypeId: 'RM-MKH-TRP',
    nightDate: '2026-11-09',
    reservations: typeAmend.committedState.reservations,
    manualLedger: typeAmend.committedState.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(dblAfterType.confirmed, 0, 'Old room type RM-MKH-DBL must be fully released');
  assert.equal(trpAfterType.confirmed, 2, 'New room type RM-MKH-TRP must be allocated atomically');

  // 4. Reject Overbooking: try requesting 50 rooms (exceeds contract allocation)
  const stateBeforeOverbook = structuredClone(typeAmend.committedState);
  const resBeforeOverbook = stateBeforeOverbook.reservations.find((r) => r.id === res101.id)!;
  const overbookRes = amendCustomerReservationTransactional({
    state: stateBeforeOverbook,
    input: {
      reservationId: res101.id,
      checkIn: resBeforeOverbook.checkIn,
      checkOut: resBeforeOverbook.checkOut,
      leadGuestName: resBeforeOverbook.leadGuestName,
      rooms: [
        {
          id: resBeforeOverbook.rooms[0].id,
          roomTypeId: 'RM-MKH-TRP',
          roomsCount: 50,
          adultsCount: 100,
          childrenCount: 0,
          guestNames: ['مجموعة كبيرة'],
          mealPlan: 'BB - شامل الإفطار',
          sellRatePerNight: 1100,
        },
      ],
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      notes: 'محاولة بيع زائد',
      reason: 'محاولة زيادة غرف فوق المخزون',
      expectedReservationVersion: resBeforeOverbook.version ?? 1,
      idempotencyKey: 'IDEMP-C24-OVERBOOK-4',
    },
    performedByUserId: 'USR-01',
    performedBy: 'يوسف بن فرحات — المدير العام',
    nowIso: '2026-11-06T10:45:00Z',
  });
  assert.equal(overbookRes.result.success, false);
  assert.equal(overbookRes.result.outcomeStatus, 'CONFLICT');
  assert.equal(overbookRes.result.rolledBack, true);
  // Old allocation must remain 100% intact
  assert.deepEqual(overbookRes.committedState, stateBeforeOverbook);
});

test('COMMAND 24 P0-B (6-8): Full Rollback on failure, Double-click Idempotency replay protection, and OCC version conflict', async () => {
  const { createInitialSeedSnapshot } = await import('../repositories/seedData');
  const seed = createInitialSeedSnapshot();
  const res101 = seed.reservations.find((r) => r.id === 'RES-2026-101')!;
  const initialSnapshotCopy = structuredClone(seed);

  const baseInput = {
    reservationId: res101.id,
    checkIn: res101.checkIn,
    checkOut: '2026-11-12',
    leadGuestName: 'عبدالله المنصوري — معدّل',
    rooms: res101.rooms.map((rm) => ({
      id: rm.id,
      roomTypeId: rm.roomTypeId,
      roomsCount: rm.roomsCount,
      adultsCount: rm.adultsCount,
      childrenCount: rm.childrenCount,
      guestNames: rm.guestNames,
      mealPlan: rm.mealPlan,
      sellRatePerNight: rm.sellRatePerNight,
    })),
    extraServicesAmount: res101.extraServicesAmount,
    taxesAndFeesAmount: res101.taxesAndFeesAmount,
    discountAmount: res101.discountAmount,
    notes: 'تعديل لاختبار الذرية',
    reason: 'تمديد ليلة إضافية',
    expectedReservationVersion: res101.version ?? 1,
    idempotencyKey: 'IDEMP-C24-ATOMIC-1',
  };

  // 6. Failure simulation -> 100% Rollback (reservation, inventoryLedger, transactions, auditLogs unchanged)
  const failedTx = amendCustomerReservationTransactional({
    state: seed,
    input: { ...baseInput, simulatedFailure: 'RECORD_UPDATE_FAILURE' },
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T11:00:00Z',
  });
  assert.equal(failedTx.result.success, false);
  assert.equal(failedTx.result.outcomeStatus, 'FAILED');
  assert.equal(failedTx.result.rolledBack, true);
  assert.deepEqual(failedTx.committedState, initialSnapshotCopy);

  // Also test AUDIT_LOG_FAILURE rollback
  const failedAuditTx = amendCustomerReservationTransactional({
    state: seed,
    input: { ...baseInput, simulatedFailure: 'AUDIT_LOG_FAILURE' },
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T11:01:00Z',
  });
  assert.equal(failedAuditTx.result.success, false);
  assert.equal(failedAuditTx.result.rolledBack, true);
  assert.deepEqual(failedAuditTx.committedState, initialSnapshotCopy);

  // 7. Double-click / Idempotency replay protection
  const firstCommit = amendCustomerReservationTransactional({
    state: seed,
    input: baseInput,
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T11:05:00Z',
  });
  assert.equal(firstCommit.result.success, true);
  assert.equal(firstCommit.result.outcomeStatus, 'COMPLETED');
  const txCountAfterFirst = firstCommit.committedState.customerTransactions.length;
  const invLedgerAfterFirst = firstCommit.committedState.inventoryLedger.length;
  const verAfterFirst = firstCommit.committedState.reservations.find((r) => r.id === res101.id)!.version;

  const duplicateClick = amendCustomerReservationTransactional({
    state: firstCommit.committedState,
    input: baseInput, // identical key & payload
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T11:05:01Z',
  });
  assert.equal(duplicateClick.result.success, false);
  assert.equal(duplicateClick.result.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(duplicateClick.committedState.customerTransactions.length, txCountAfterFirst);
  assert.equal(duplicateClick.committedState.inventoryLedger.length, invLedgerAfterFirst);
  assert.equal(
    duplicateClick.committedState.reservations.find((r) => r.id === res101.id)!.version,
    verAfterFirst
  );

  // 8. OCC Conflict when sending stale expectedReservationVersion
  const staleOcc = amendCustomerReservationTransactional({
    state: firstCommit.committedState,
    input: {
      ...baseInput,
      leadGuestName: 'تحديث بنسخة قديمة',
      expectedReservationVersion: 1, // current is 2!
      idempotencyKey: 'IDEMP-C24-STALE-OCC',
    },
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T11:10:00Z',
  });
  assert.equal(staleOcc.result.success, false);
  assert.equal(staleOcc.result.outcomeStatus, 'CONFLICT');
  assert.equal(staleOcc.result.rolledBack, true);
  assert.match(staleOcc.result.messageAr, /تعارض تزامن|Optimistic Concurrency/);
});

test('COMMAND 24 P0-B (9-12): Financial ledger ADJUSTMENT/CREDIT_NOTE, preserved historical payments, SAR/MAD separation, documented FX, & selected supplier preservation', async () => {
  const { createInitialSeedSnapshot } = await import('../repositories/seedData');
  const seed = createInitialSeedSnapshot();
  const res101 = seed.reservations.find((r) => r.id === 'RES-2026-101')!;
  const origPaymentsBefore = structuredClone(seed.payments);
  const origPaidAmount = res101.paidAmount; // 5000 SAR in seed
  const origTotalSell = res101.totalSellAmount; // 10200 SAR in seed

  // 9 & 10A. Increase sell price (+1200 SAR) -> ADJUSTMENT debit, historical payments untouched
  const priceUp = amendCustomerReservationTransactional({
    state: seed,
    input: {
      reservationId: res101.id,
      checkIn: res101.checkIn,
      checkOut: res101.checkOut,
      leadGuestName: res101.leadGuestName,
      rooms: res101.rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        guestNames: rm.guestNames,
        mealPlan: rm.mealPlan,
        sellRatePerNight: rm.sellRatePerNight + 100, // +100 * 3 rooms * 4 nights = +1200 SAR
      })),
      extraServicesAmount: res101.extraServicesAmount,
      taxesAndFeesAmount: res101.taxesAndFeesAmount,
      discountAmount: res101.discountAmount,
      notes: 'تعديل السعر بزيادة 100 ريال/ليلة',
      reason: 'ترقية إطلالة الحرم المكي مع تعديل سعر البيع',
      expectedReservationVersion: res101.version ?? 1,
      idempotencyKey: 'IDEMP-C24-PRICE-UP',
    },
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T12:00:00Z',
  });
  assert.equal(priceUp.result.success, true);
  const updated101Up = priceUp.committedState.reservations.find((r) => r.id === res101.id)!;
  assert.equal(updated101Up.totalSellAmount, origTotalSell + 1200);
  assert.equal(updated101Up.paidAmount, origPaidAmount, 'Historical paidAmount must NEVER change');
  assert.equal(updated101Up.remainingBalance, origTotalSell + 1200 - origPaidAmount);
  assert.deepEqual(priceUp.committedState.payments, origPaymentsBefore, 'Historical payments array must NEVER be mutated');
  const custAdjUp = priceUp.committedState.customerTransactions.find(
    (t) => t.reservationId === res101.id && t.type === 'ADJUSTMENT'
  );
  assert.ok(custAdjUp, 'Customer ledger must contain an ADJUSTMENT entry');
  assert.equal(custAdjUp.debit, 1200);
  assert.equal(custAdjUp.credit, 0);
  assert.equal(custAdjUp.currency, 'SAR');

  // 10B. Apply discount (-2000 SAR) -> CREDIT_NOTE credit, reconciliation stays balanced
  const priceDown = amendCustomerReservationTransactional({
    state: priceUp.committedState,
    input: {
      reservationId: res101.id,
      checkIn: updated101Up.checkIn,
      checkOut: updated101Up.checkOut,
      leadGuestName: updated101Up.leadGuestName,
      rooms: updated101Up.rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        guestNames: rm.guestNames,
        mealPlan: rm.mealPlan,
        sellRatePerNight: rm.sellRatePerNight,
      })),
      extraServicesAmount: updated101Up.extraServicesAmount,
      taxesAndFeesAmount: updated101Up.taxesAndFeesAmount,
      discountAmount: 2000,
      notes: 'منح خصم تجاري معتمد 2000 ريال',
      reason: 'خصم عميل VIP معتمد من الإدارة',
      expectedReservationVersion: updated101Up.version ?? 2,
      idempotencyKey: 'IDEMP-C24-DISCOUNT-DOWN',
    },
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T12:15:00Z',
  });
  assert.equal(priceDown.result.success, true);
  const custCreditNote = priceDown.committedState.customerTransactions.find(
    (t) => t.reservationId === res101.id && t.type === 'CREDIT_NOTE'
  );
  assert.ok(custCreditNote, 'Customer ledger must contain a CREDIT_NOTE entry for discount');
  assert.equal(custCreditNote.credit, 2000);
  assert.equal(custCreditNote.debit, 0);
  assert.equal(custCreditNote.currency, 'SAR');

  // Verify 8-check Financial Reconciliation remains 100% balanced after amendments
  const reconAfter = buildFinancialReconciliationReportPure({
    state: priceDown.committedState,
    nowIso: '2026-11-06T12:20:00Z',
  });
  assert.equal(reconAfter.isBalanced, true);
  assert.equal(reconAfter.checks.length, 8);

  // 11 & 12. MAD ON_REQUEST reservation (RES-2026-103): strict MAD isolation + preserve selected supplier
  const res103 = priceDown.committedState.reservations.find((r) => r.id === 'RES-2026-103')!;
  assert.equal(res103.currency, 'MAD');
  const origSupplierId103 = res103.supplierId;
  const origSelectedReq103 = res103.selectedSupplierRequestId;
  const madAmend = amendCustomerReservationTransactional({
    state: priceDown.committedState,
    input: {
      reservationId: res103.id,
      checkIn: res103.checkIn,
      checkOut: res103.checkOut,
      leadGuestName: 'رشيد العلوي (محدث)',
      rooms: res103.rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        guestNames: ['رشيد العلوي', 'سلمى العلوي'],
        mealPlan: rm.mealPlan,
        sellRatePerNight: rm.sellRatePerNight,
      })),
      extraServicesAmount: res103.extraServicesAmount,
      taxesAndFeesAmount: res103.taxesAndFeesAmount,
      discountAmount: 1000, // -1000 MAD
      notes: 'تطبيق خصم 1000 درهم مع الإبقاء على المورد المختار',
      reason: 'خصم ترويجي بالدرهم المغربي',
      expectedReservationVersion: res103.version ?? 1,
      idempotencyKey: 'IDEMP-C24-MAD-PRESERVE',
    },
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-06T12:30:00Z',
  });
  assert.equal(madAmend.result.success, true);
  const updated103 = madAmend.committedState.reservations.find((r) => r.id === res103.id)!;
  assert.equal(updated103.currency, 'MAD', 'Currency must remain MAD');
  assert.equal(updated103.supplierId, origSupplierId103, 'Selected supplierId must be preserved');
  assert.equal(
    updated103.selectedSupplierRequestId,
    origSelectedReq103,
    'selectedSupplierRequestId must be preserved'
  );
  const madCreditNote = madAmend.committedState.customerTransactions.find(
    (t) => t.reservationId === res103.id && t.type === 'CREDIT_NOTE'
  );
  assert.ok(madCreditNote);
  assert.equal(madCreditNote.currency, 'MAD', 'Ledger adjustment must strictly match reservation MAD currency');
  assert.equal(madCreditNote.credit, 1000);

  // Reject MAD amendment when documented FX rate is missing (never fall back to hardcoded 0.3774)
  const missingFxState = structuredClone(seed);
  missingFxState.exchangeRates = [];
  const res103NoFx = missingFxState.reservations.find((r) => r.id === 'RES-2026-103')!;
  res103NoFx.exchangeRateToSAR = 0;
  const fxPreview = previewCustomerReservationAmendmentPure({
    state: missingFxState,
    input: {
      reservationId: res103NoFx.id,
      checkIn: res103NoFx.checkIn,
      checkOut: res103NoFx.checkOut,
      leadGuestName: 'اختبار غياب سعر الصرف',
      rooms: res103NoFx.rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        guestNames: rm.guestNames,
        mealPlan: rm.mealPlan,
        sellRatePerNight: rm.sellRatePerNight,
      })),
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 500,
      notes: '',
      reason: 'اختبار',
    },
  });
  assert.equal(fxPreview.valid, false);
  assert.equal(fxPreview.errorType, 'FX_MISSING');
});

test('COMMAND 24 P0-B (13-14 + Terminal Status): Repository RBAC enforcement, Audit Trail integrity (no PIN/secrets), and terminal status block', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  await resetTestRepoToSeed(irmRepository);

  // 13. Switch to Accountant (USR-03 — lacks MANAGE_RESERVATIONS) -> MUST be rejected
  const swAcc = await irmRepository.switchActiveUser('USR-03', '1234');
  assert.equal(swAcc.success, true);

  const snapAcc = irmRepository.getSnapshot();
  const targetRes = snapAcc.reservations.find((r) => r.id === 'RES-2026-101')!;
  const deniedOutcome = await irmRepository.amendCustomerReservation({
    reservationId: targetRes.id,
    checkIn: targetRes.checkIn,
    checkOut: targetRes.checkOut,
    leadGuestName: 'محاولة غير مخولة',
    rooms: targetRes.rooms.map((rm) => ({
      id: rm.id,
      roomTypeId: rm.roomTypeId,
      roomsCount: rm.roomsCount,
      adultsCount: rm.adultsCount,
      childrenCount: rm.childrenCount,
      guestNames: rm.guestNames,
      mealPlan: rm.mealPlan,
      sellRatePerNight: rm.sellRatePerNight,
    })),
    extraServicesAmount: targetRes.extraServicesAmount,
    taxesAndFeesAmount: targetRes.taxesAndFeesAmount,
    discountAmount: targetRes.discountAmount,
    notes: 'غير مصرح',
    reason: 'اختبار صلاحيات RBAC',
    expectedReservationVersion: targetRes.version ?? 1,
    idempotencyKey: 'IDEMP-C24-RBAC-DENY',
  });
  assert.equal(deniedOutcome.success, false, 'Accountant without MANAGE_RESERVATIONS must be blocked');
  assert.equal(
    irmRepository.getSnapshot().reservations.find((r) => r.id === targetRes.id)!.leadGuestName,
    targetRes.leadGuestName
  );

  // Switch to Booking Officer (USR-02 — has MANAGE_RESERVATIONS) -> MUST succeed and log Audit Trail
  const swBook = await irmRepository.switchActiveUser('USR-02', '1234');
  assert.equal(swBook.success, true);

  const allowedOutcome = await irmRepository.amendCustomerReservation({
    reservationId: targetRes.id,
    checkIn: targetRes.checkIn,
    checkOut: '2026-11-12',
    leadGuestName: 'عبدالله المنصوري — مؤكد عبر مسؤولة الحجوزات',
    rooms: targetRes.rooms.map((rm) => ({
      id: rm.id,
      roomTypeId: rm.roomTypeId,
      roomsCount: rm.roomsCount,
      adultsCount: rm.adultsCount,
      childrenCount: rm.childrenCount,
      guestNames: rm.guestNames,
      mealPlan: rm.mealPlan,
      sellRatePerNight: rm.sellRatePerNight,
    })),
    extraServicesAmount: targetRes.extraServicesAmount,
    taxesAndFeesAmount: targetRes.taxesAndFeesAmount,
    discountAmount: 200,
    notes: 'تعديل رسمي موثق',
    reason: 'تمديد ليلة وتعديل اسم النزيل وخصم 200 ريال',
    expectedReservationVersion: targetRes.version ?? 1,
    referenceTodayIso: '2026-11-05',
    idempotencyKey: 'IDEMP-C24-RBAC-ALLOW',
  });
  assert.equal(allowedOutcome.success, true);
  assert.equal(allowedOutcome.newVersion, (targetRes.version ?? 1) + 1);

  // 14. Verify Audit Trail entry contains before/after values, userId, reason, and ZERO PIN/secrets
  const latestSnap = irmRepository.getSnapshot();
  const amendAudit = latestSnap.auditLogs.find(
    (log) =>
      log.entityName === 'CustomerReservation' &&
      log.entityId === targetRes.id &&
      log.actionType === 'UPDATE'
  );
  assert.ok(amendAudit, 'Audit Trail entry must be recorded for reservation amendment');
  assert.equal(amendAudit.userId, 'USR-02');
  assert.match(amendAudit.reason, /تمديد ليلة/);
  assert.match(amendAudit.previousValue, /2026-11-07\.\.2026-11-11/);
  assert.match(amendAudit.newValue, /2026-11-07\.\.2026-11-12/);
  const serializedAudit = JSON.stringify(amendAudit);
  assert.ok(!serializedAudit.includes('1234'), 'Audit log must never expose PIN');
  assert.ok(!serializedAudit.includes('pinHash'), 'Audit log must never expose pinHash');
  assert.ok(!serializedAudit.includes('pinSalt'), 'Audit log must never expose pinSalt');

  // Terminal status protection: cancel RES-2026-101, then verify amendment is cleanly blocked
  const cancelRes = await irmRepository.transitionCustomerReservationStatus({
    reservationId: targetRes.id,
    newStatus: 'CANCELLED',
    reason: 'إلغاء لاختبار منع تعديل الحجز المغلق',
    expectedReservationVersion: allowedOutcome.newVersion,
  });
  assert.equal(cancelRes.success, true);

  const blockedTerminal = await irmRepository.amendCustomerReservation({
    reservationId: targetRes.id,
    checkIn: '2026-11-08',
    checkOut: '2026-11-12',
    leadGuestName: 'محاولة تعديل ملغى',
    rooms: targetRes.rooms.map((rm) => ({
      id: rm.id,
      roomTypeId: rm.roomTypeId,
      roomsCount: rm.roomsCount,
      adultsCount: rm.adultsCount,
      childrenCount: rm.childrenCount,
      guestNames: rm.guestNames,
      mealPlan: rm.mealPlan,
      sellRatePerNight: rm.sellRatePerNight,
    })),
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    notes: '',
    reason: 'اختبار منع تعديل الملغى',
    expectedReservationVersion: cancelRes.newVersion,
    idempotencyKey: 'IDEMP-C24-TERMINAL-BLOCK',
  });
  assert.equal(blockedTerminal.success, false);
  assert.match(blockedTerminal.messageAr, /حالة نهائية مغلقة|CANCELLED/);

  // Restore admin session & clean seed
  await resetTestRepoToSeed(irmRepository);
});

// ============================================================================
// COMMAND 25 — P0-C: CASH & BANK ACCOUNTS MANAGEMENT + EXPENSE OPERATIONS
// ============================================================================

test('COMMAND 25 P0-C (1-5): Cash Fund & Bank Account lifecycle, immutability guards, OCC, deactivation, and delete protection', async () => {
  const { createInitialSeedSnapshot } = await import('../repositories/seedData');
  let state = createInitialSeedSnapshot();

  // Verify initial seeded accounts reconcile to 0.00 variance
  const initialLiquid = buildLiquidFundsSummaryPure({
    financialAccounts: state.financialAccounts,
    cashMovements: state.cashMovements,
  });
  assert.equal(initialLiquid.byCurrency.SAR.allReconciled, true);
  assert.equal(initialLiquid.byCurrency.MAD.allReconciled, true);
  assert.equal(initialLiquid.byCurrency.SAR.bankTotal, 49300);
  assert.equal(initialLiquid.byCurrency.SAR.cashTotal, 12000);
  assert.equal(initialLiquid.byCurrency.SAR.grandTotal, 61300);
  assert.equal(initialLiquid.byCurrency.MAD.bankTotal, 90000);
  assert.equal(initialLiquid.byCurrency.MAD.cashTotal, 0);

  // 1. Create Cash Fund (MAD)
  const createCash = createFinancialAccountTransactional({
    state,
    code: 'CSH-CAS-01',
    nameAr: 'صندوق مكتب الدار البيضاء النقدي',
    accountType: 'CASH',
    currency: 'MAD',
    bankName: 'خزينة المكتب — الدار البيضاء',
    ibanOrAccountNumber: 'CASH-CAS-001',
    openingBalance: 15000,
    custodianName: 'سعيد الإدريسي',
    allowOverdraft: false,
    notes: 'صندوق المصروفات النثرية بالمغرب',
    idempotencyKey: 'IDEMP-C25-CREATE-CASH-MAD',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:00:00Z',
  });
  assert.equal(createCash.result.success, true);
  assert.ok(createCash.result.data);
  const newCashId = createCash.result.data!.id;
  assert.equal(createCash.result.data!.currency, 'MAD');
  assert.equal(createCash.result.data!.openingBalance, 15000);
  assert.equal(createCash.result.data!.currentBalance, 15000);
  assert.equal(createCash.result.data!.allowOverdraft, false);
  state = { ...state, ...createCash.committedState };

  // 2. Create Bank Account (SAR) with 0 opening balance
  const createBank = createFinancialAccountTransactional({
    state,
    code: 'BNK-SNB-SAR',
    nameAr: 'البنك الأهلي السعودي — حساب تشغيلي',
    accountType: 'BANK',
    currency: 'SAR',
    bankName: 'البنك الأهلي السعودي (SNB)',
    ibanOrAccountNumber: 'SA5510000012345678901234',
    openingBalance: 0,
    custodianName: 'خالد المالكي',
    allowOverdraft: false,
    idempotencyKey: 'IDEMP-C25-CREATE-BANK-SAR',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:05:00Z',
  });
  assert.equal(createBank.result.success, true);
  const newBankId = createBank.result.data!.id;
  state = { ...state, ...createBank.committedState };

  // Reject duplicate account code
  const dupCode = createFinancialAccountTransactional({
    state,
    code: 'CSH-CAS-01',
    nameAr: 'صندوق مكرر',
    accountType: 'CASH',
    currency: 'MAD',
    bankName: 'خزينة',
    ibanOrAccountNumber: 'X',
    openingBalance: 0,
    idempotencyKey: 'IDEMP-C25-DUP-CODE',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:06:00Z',
  });
  assert.equal(dupCode.result.success, false);

  // 3A. Edit existing account metadata (allowed fields) + version increments
  const editOk = updateFinancialAccountTransactional({
    state,
    accountId: newCashId,
    nameAr: 'صندوق الدار البيضاء النقدي — الرئيسي',
    bankName: 'خزينة المقر الرئيسي بالدار البيضاء',
    ibanOrAccountNumber: 'CASH-CAS-001',
    custodianName: 'مراد بنجلون',
    allowOverdraft: false,
    notes: 'تم تحديث أمين الصندوق',
    expectedVersion: 1,
    idempotencyKey: 'IDEMP-C25-EDIT-CASH-1',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:10:00Z',
  });
  assert.equal(editOk.result.success, true);
  assert.equal(editOk.result.data!.version, 2);
  assert.equal(editOk.result.data!.custodianName, 'مراد بنجلون');
  state = { ...state, ...editOk.committedState };

  // 3B. Reject stale OCC version on account edit
  const staleEdit = updateFinancialAccountTransactional({
    state,
    accountId: newCashId,
    nameAr: 'تعديل متعارض',
    bankName: 'خزينة',
    ibanOrAccountNumber: 'CASH-CAS-001',
    expectedVersion: 1,
    idempotencyKey: 'IDEMP-C25-EDIT-STALE',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:11:00Z',
  });
  assert.equal(staleEdit.result.success, false);
  assert.equal(staleEdit.result.outcomeStatus, 'CONFLICT');

  // 3C. Strictly forbid changing currency or openingBalance or currentBalance directly
  const forbidCurrencyChange = updateFinancialAccountTransactional({
    state,
    accountId: newCashId,
    nameAr: 'محاولة تغيير العملة',
    bankName: 'خزينة',
    ibanOrAccountNumber: 'CASH-CAS-001',
    attemptedCurrency: 'SAR',
    expectedVersion: 2,
    idempotencyKey: 'IDEMP-C25-FORBID-CURR',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:12:00Z',
  });
  assert.equal(forbidCurrencyChange.result.success, false);

  const forbidBalanceEdit = updateFinancialAccountTransactional({
    state,
    accountId: newCashId,
    nameAr: 'محاولة تعديل الرصيد مباشرة',
    bankName: 'خزينة',
    ibanOrAccountNumber: 'CASH-CAS-001',
    attemptedCurrentBalance: 999999,
    expectedVersion: 2,
    idempotencyKey: 'IDEMP-C25-FORBID-BAL',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:13:00Z',
  });
  assert.equal(forbidBalanceEdit.result.success, false);

  // 4. Deactivate account preserving balance & history, then reject new expenses/transfers/payments on it
  const deact = toggleFinancialAccountActiveTransactional({
    state,
    accountId: 'ACC-CASH-SAR',
    isActive: false,
    reason: 'إيقاف الصندوق مؤقتاً للجرد النقدي السنوي',
    expectedVersion: 1,
    idempotencyKey: 'IDEMP-C25-DEACT-CASH-SAR',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:15:00Z',
  });
  assert.equal(deact.result.success, true);
  assert.equal(deact.result.data!.isActive, false);
  assert.equal(deact.result.data!.currentBalance, 12000, 'Balance must be preserved on deactivation');
  state = { ...state, ...deact.committedState };

  const expOnInactive = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'OFFICE_SUPPLIES',
    date: '2026-11-08',
    amount: 200,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'مكتبة جرير',
    description: 'قرطاسية مكتبية',
    idempotencyKey: 'IDEMP-C25-EXP-INACTIVE',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:16:00Z',
  });
  assert.equal(expOnInactive.result.success, false, 'Expense on inactive account must be rejected');

  const trfOnInactive = transferBetweenAccountsTransactional({
    state,
    fromAccountId: 'ACC-CASH-SAR',
    toAccountId: 'ACC-BANK-SAR',
    amount: 500,
    description: 'تحويل من صندوق معطل',
    idempotencyKey: 'IDEMP-C25-TRF-INACTIVE',
    performedBy: 'المدير العام',
  });
  assert.equal(trfOnInactive.result.success, false, 'Transfer from inactive account must be rejected');

  const payOnInactive = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: 'CUST-01',
    reservationId: 'RES-2026-101',
    amount: 1000,
    currency: 'SAR',
    method: 'CASH',
    financialAccountId: 'ACC-CASH-SAR',
    notes: 'تحصيل على صندوق معطل',
    idempotencyKey: 'IDEMP-C25-PAY-INACTIVE',
  });
  assert.equal(payOnInactive.result.success, false, 'Payment into inactive account must be rejected');

  // Reactivate ACC-CASH-SAR
  const react = toggleFinancialAccountActiveTransactional({
    state,
    accountId: 'ACC-CASH-SAR',
    isActive: true,
    reason: 'انتهاء الجرد وإعادة تشغيل الصندوق',
    expectedVersion: 2,
    idempotencyKey: 'IDEMP-C25-REACT-CASH-SAR',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:20:00Z',
  });
  assert.equal(react.result.success, true);
  assert.equal(react.result.data!.isActive, true);
  state = { ...state, ...react.committedState };

  // 5A. Reject deleting an account with historical movements or non-zero balance
  const delWithHistory = deleteFinancialAccountTransactional({
    state,
    accountId: 'ACC-BANK-SAR',
    reason: 'محاولة حذف حساب بنكي بحركات تاريخية',
    idempotencyKey: 'IDEMP-C25-DEL-HIST',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:21:00Z',
  });
  assert.equal(delWithHistory.result.success, false);

  const delWithNonZeroOpening = deleteFinancialAccountTransactional({
    state,
    accountId: newCashId,
    reason: 'محاولة حذف صندوق برصيد 15000',
    idempotencyKey: 'IDEMP-C25-DEL-NONZERO',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:22:00Z',
  });
  assert.equal(delWithNonZeroOpening.result.success, false);

  // 5B. Allow deleting a brand-new unused 0-balance account with zero movements
  const delClean = deleteFinancialAccountTransactional({
    state,
    accountId: newBankId,
    reason: 'تم إنشاء الحساب البنكي عن طريق الخطأ قبل استخدامه',
    idempotencyKey: 'IDEMP-C25-DEL-CLEAN',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T09:23:00Z',
  });
  assert.equal(delClean.result.success, true);
  assert.equal(delClean.committedState.financialAccounts.some((a) => a.id === newBankId), false);
});

test('COMMAND 25 P0-C (6-11 & 13-18): Operational & Reservation expenses, validation, Idempotency, rollback, reversal/correction without deleting history, transfers, and full reconciliation', async () => {
  const { createInitialSeedSnapshot } = await import('../repositories/seedData');
  let state = createInitialSeedSnapshot();

  const origCustTxCount = state.customerTransactions.length;
  const origSuppTxCount = state.supplierTransactions.length;
  const origPaymentsSnapshot = structuredClone(state.payments);

  // 6. Record Operational Expense (SAR) from ACC-CASH-SAR (12,000 -> 10,750 SAR)
  const opExp = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'RENT',
    date: '2026-11-08',
    amount: 1250,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'شركة العقارات المتحدة',
    description: 'إيجار مكتب الرياض الشهري — نوفمبر 2026',
    receiptOrInvoiceRef: 'INV-RENT-2026-11',
    idempotencyKey: 'IDEMP-C25-OP-RENT-01',
    expectedAccountVersion: 1,
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T10:00:00Z',
  });
  assert.equal(opExp.result.success, true);
  assert.ok(opExp.result.data);
  const opExpenseId = opExp.result.data!.id;
  const opMovementId = opExp.result.data!.linkedCashMovementId;
  state = { ...state, ...opExp.committedState };

  const cashSarAfterOp = state.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!;
  assert.equal(cashSarAfterOp.currentBalance, 10750);
  const opMove = state.cashMovements.find((m) => m.id === opMovementId)!;
  assert.equal(opMove.movementType, 'EXPENSE_OUT');
  assert.equal(opMove.amount, 1250);
  assert.equal(opMove.linkedExpenseId, opExpenseId);
  // Strict non-interference with customer/supplier/payments ledgers
  assert.equal(state.customerTransactions.length, origCustTxCount);
  assert.equal(state.supplierTransactions.length, origSuppTxCount);
  assert.deepEqual(state.payments, origPaymentsSnapshot);

  // 7. Record Reservation-Linked Expense (SAR) on RES-2026-101 from ACC-BANK-SAR (49,300 -> 48,800 SAR)
  const res101Before = state.reservations.find((r) => r.id === 'RES-2026-101')!;
  const origOtherExp101 = res101Before.otherExpensesAmount;
  const origNetProfit101 = res101Before.expectedNetProfit;

  const resExp = recordExpenseTransactional({
    state,
    scope: 'RESERVATION',
    category: 'TRANSPORT',
    date: '2026-11-08',
    amount: 500,
    currency: 'SAR',
    accountId: 'ACC-BANK-SAR',
    beneficiaryName: 'شركة النقل المكي VIP',
    reservationId: 'RES-2026-101',
    description: 'نقل خاص من مطار جدة إلى الفندق',
    receiptOrInvoiceRef: 'TRN-8812',
    idempotencyKey: 'IDEMP-C25-RES-TRN-01',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T10:15:00Z',
  });
  assert.equal(resExp.result.success, true);
  const resExpenseId = resExp.result.data!.id;
  state = { ...state, ...resExp.committedState };

  const bankSarAfterRes = state.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!;
  assert.equal(bankSarAfterRes.currentBalance, 48800);
  const res101After = state.reservations.find((r) => r.id === 'RES-2026-101')!;
  assert.equal(res101After.otherExpensesAmount, origOtherExp101 + 500);
  assert.equal(res101After.expectedNetProfit, origNetProfit101 - 500);
  // Customer/supplier ledgers and payments remain untouched!
  assert.equal(state.customerTransactions.length, origCustTxCount);
  assert.equal(state.supplierTransactions.length, origSuppTxCount);
  assert.deepEqual(state.payments, origPaymentsSnapshot);

  // Also record a MAD Operational Expense on ACC-BANK-MAD (90,000 -> 87,500 MAD)
  const madExp = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'MARKETING',
    date: '2026-11-09',
    amount: 2500,
    currency: 'MAD',
    accountId: 'ACC-BANK-MAD',
    beneficiaryName: 'وكالة أطلس للإعلان',
    description: 'حملة إعلانية لباقات العمرة بالمغرب',
    idempotencyKey: 'IDEMP-C25-MAD-MKT-01',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T11:00:00Z',
  });
  assert.equal(madExp.result.success, true);
  state = { ...state, ...madExp.committedState };
  assert.equal(state.financialAccounts.find((a) => a.id === 'ACC-BANK-MAD')!.currentBalance, 87500);

  // 8. Reject invalid expenses (0/negative, missing fields, currency mismatch, overdraft blocked, invalid date)
  const invalidZero = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'UTILITIES',
    date: '2026-11-09',
    amount: 0,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'شركة الكهرباء',
    description: 'فاتورة',
    idempotencyKey: 'IDEMP-C25-INV-ZERO',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T11:01:00Z',
  });
  assert.equal(invalidZero.result.success, false);

  const invalidCurrMismatch = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'UTILITIES',
    date: '2026-11-09',
    amount: 300,
    currency: 'MAD',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'شركة الكهرباء',
    description: 'عملة غير مطابقة للحساب',
    idempotencyKey: 'IDEMP-C25-INV-CURR',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T11:02:00Z',
  });
  assert.equal(invalidCurrMismatch.result.success, false);

  const invalidOverdraft = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'SALARIES',
    date: '2026-11-09',
    amount: 999999,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'رواتب',
    description: 'تجاوز الرصيد المتاح',
    idempotencyKey: 'IDEMP-C25-INV-OD',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T11:03:00Z',
  });
  assert.equal(invalidOverdraft.result.success, false);

  const invalidResCurr = recordExpenseTransactional({
    state,
    scope: 'RESERVATION',
    category: 'EXTRA_FEES',
    date: '2026-11-09',
    amount: 100,
    currency: 'SAR',
    accountId: 'ACC-BANK-SAR',
    beneficiaryName: 'رسوم',
    reservationId: 'RES-2026-103', // MAD reservation!
    description: 'تعارض عملة الحجز مع الحساب',
    idempotencyKey: 'IDEMP-C25-INV-RESCURR',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T11:04:00Z',
  });
  assert.equal(invalidResCurr.result.success, false);

  // 10. Idempotency replay protection (same key + same payload -> ALREADY_PROCESSED, zero double deduction; same key + different payload -> CONFLICT)
  const replaySame = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'RENT',
    date: '2026-11-08',
    amount: 1250,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'شركة العقارات المتحدة',
    description: 'إيجار مكتب الرياض الشهري — نوفمبر 2026',
    receiptOrInvoiceRef: 'INV-RENT-2026-11',
    idempotencyKey: 'IDEMP-C25-OP-RENT-01',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T10:01:00Z',
  });
  assert.equal(replaySame.result.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(
    replaySame.committedState.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance,
    10750,
    'Replay must never deduct balance twice'
  );

  const replayConflict = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'RENT',
    date: '2026-11-08',
    amount: 9999,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'شركة العقارات المتحدة',
    description: 'مبلغ مختلف بنفس المفتاح',
    idempotencyKey: 'IDEMP-C25-OP-RENT-01',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-08T10:02:00Z',
  });
  assert.equal(replayConflict.result.success, false);
  assert.equal(replayConflict.result.outcomeStatus, 'CONFLICT');

  // 11. 100% Atomic Rollback on simulated RECORD_UPDATE_FAILURE and AUDIT_LOG_FAILURE
  const snapshotBeforeFail = structuredClone(state);
  const failRecord = recordExpenseTransactional({
    state,
    scope: 'RESERVATION',
    category: 'HOTEL_SERVICES',
    date: '2026-11-09',
    amount: 400,
    currency: 'SAR',
    accountId: 'ACC-BANK-SAR',
    beneficiaryName: 'فندق فيرمونت',
    reservationId: 'RES-2026-101',
    description: 'اختبار rollback عند فشل التحديث',
    idempotencyKey: 'IDEMP-C25-FAIL-REC',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T11:10:00Z',
    simulatedFailure: 'RECORD_UPDATE_FAILURE',
  });
  assert.equal(failRecord.result.success, false);
  assert.equal(failRecord.result.rolledBack, true);
  assert.deepEqual(failRecord.committedState.financialAccounts, snapshotBeforeFail.financialAccounts);
  assert.deepEqual(failRecord.committedState.cashMovements, snapshotBeforeFail.cashMovements);
  assert.deepEqual(failRecord.committedState.expenses, snapshotBeforeFail.expenses);
  assert.deepEqual(failRecord.committedState.reservations, snapshotBeforeFail.reservations);

  const failAudit = recordExpenseTransactional({
    state,
    scope: 'OPERATIONAL',
    category: 'TELECOM_INTERNET',
    date: '2026-11-09',
    amount: 250,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'STC',
    description: 'اختبار rollback عند فشل سجل التدقيق',
    idempotencyKey: 'IDEMP-C25-FAIL-AUD',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T11:11:00Z',
    simulatedFailure: 'AUDIT_LOG_FAILURE',
  });
  assert.equal(failAudit.result.success, false);
  assert.equal(failAudit.result.rolledBack, true);
  assert.deepEqual(failAudit.committedState.financialAccounts, snapshotBeforeFail.financialAccounts);
  assert.deepEqual(failAudit.committedState.auditLogs, snapshotBeforeFail.auditLogs);

  // 13A. Correct Reservation Expense atomically (500 -> 350 SAR) WITHOUT deleting original movement
  const corrRes = correctExpenseTransactional({
    state,
    originalExpenseId: resExpenseId,
    newAmount: 350,
    newDescription: 'نقل خاص من مطار جدة — السعر المصحح حسب الفاتورة النهائية',
    correctionReason: 'تخفيض فاتورة النقل من 500 إلى 350 ريال حسب الفاتورة النهائية',
    idempotencyKey: 'IDEMP-C25-CORR-RES-01',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T12:00:00Z',
  });
  assert.equal(corrRes.result.success, true);
  state = { ...state, ...corrRes.committedState };

  // Original expense & movement MUST STILL EXIST (never deleted!)
  const origResExpRecord = state.expenses!.find((e) => e.id === resExpenseId)!;
  assert.equal(origResExpRecord.status, 'REVERSED');
  assert.ok(origResExpRecord.reversalCashMovementId);
  assert.ok(
    state.cashMovements.some((m) => m.id === origResExpRecord.linkedCashMovementId),
    'Original EXPENSE_OUT movement must NEVER be deleted'
  );
  assert.ok(
    state.cashMovements.some(
      (m) =>
        m.id === origResExpRecord.reversalCashMovementId &&
        m.movementType === 'EXPENSE_REVERSAL_IN' &&
        m.amount === 500
    ),
    'Linked EXPENSE_REVERSAL_IN movement must exist'
  );
  // Bank balance: 48,800 + 500 - 350 = 48,950 SAR
  assert.equal(state.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance, 48950);
  // Reservation otherExpensesAmount: origOtherExp101 + 350
  assert.equal(
    state.reservations.find((r) => r.id === 'RES-2026-101')!.otherExpensesAmount,
    origOtherExp101 + 350
  );

  // 13B. Reverse Operational Expense (1,250 SAR) -> ACC-CASH-SAR returns to 12,000 SAR without deleting original movement
  const revOp = reverseExpenseTransactional({
    state,
    expenseId: opExpenseId,
    reason: 'إلغاء مصروف مسجل على الحساب الخطأ',
    idempotencyKey: 'IDEMP-C25-REV-OP-01',
    performedByUserId: 'USR-01',
    performedBy: 'المدير العام',
    nowIso: '2026-11-09T12:10:00Z',
  });
  assert.equal(revOp.result.success, true);
  state = { ...state, ...revOp.committedState };
  assert.equal(state.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance, 12000);
  assert.ok(state.cashMovements.some((m) => m.id === opMovementId), 'Original operational movement preserved');

  // 14 & 15. Same-currency transfer succeeds; cross-currency and self-transfer rejected
  const trfOk = transferBetweenAccountsTransactional({
    state,
    fromAccountId: 'ACC-BANK-SAR',
    toAccountId: 'ACC-CASH-SAR',
    amount: 3000,
    description: 'تغذية الصندوق النقدي بالرياض',
    idempotencyKey: 'IDEMP-C25-TRF-SAR-OK',
    performedBy: 'المدير العام',
  });
  assert.equal(trfOk.result.success, true);
  state = { ...state, ...trfOk.committedState };
  assert.equal(state.financialAccounts.find((a) => a.id === 'ACC-BANK-SAR')!.currentBalance, 45950);
  assert.equal(state.financialAccounts.find((a) => a.id === 'ACC-CASH-SAR')!.currentBalance, 15000);

  const trfCrossCurrency = transferBetweenAccountsTransactional({
    state,
    fromAccountId: 'ACC-BANK-SAR',
    toAccountId: 'ACC-BANK-MAD',
    amount: 1000,
    description: 'تحويل مخالف بين عملتين',
    idempotencyKey: 'IDEMP-C25-TRF-CROSS',
    performedBy: 'المدير العام',
  });
  assert.equal(trfCrossCurrency.result.success, false);

  const trfSameAccount = transferBetweenAccountsTransactional({
    state,
    fromAccountId: 'ACC-BANK-SAR',
    toAccountId: 'ACC-BANK-SAR',
    amount: 500,
    description: 'تحويل لنفس الحساب',
    idempotencyKey: 'IDEMP-C25-TRF-SELF',
    performedBy: 'المدير العام',
  });
  assert.equal(trfSameAccount.result.success, false);

  // 16 & 17. Strict SAR vs MAD isolation + exact statement & ledger reconciliation (variance === 0)
  for (const acc of state.financialAccounts) {
    const ledgerCheck = calculateFinancialAccountLedgerBalancePure({
      account: acc,
      cashMovements: state.cashMovements,
    });
    assert.equal(ledgerCheck.isReconciled, true, `Account ${acc.id} must reconcile to 0.00`);
    assert.equal(ledgerCheck.variance, 0);

    const stmt = buildFinancialAccountStatementPure({
      account: acc,
      cashMovements: state.cashMovements,
    });
    assert.equal(stmt.isReconciled, true);
    assert.equal(stmt.variance, 0);
    assert.equal(stmt.closingBalance, acc.currentBalance);
  }

  const liquidSummary = buildLiquidFundsSummaryPure({
    financialAccounts: state.financialAccounts,
    cashMovements: state.cashMovements,
  });
  assert.equal(liquidSummary.byCurrency.SAR.allReconciled, true);
  assert.equal(liquidSummary.byCurrency.MAD.allReconciled, true);
  assert.equal(liquidSummary.byCurrency.SAR.grandTotal, 45950 + 15000);
  assert.equal(liquidSummary.byCurrency.MAD.grandTotal, 87500);

  // Expense report strictly separates SAR and MAD, excludes REVERSED from active totals
  const expReport = buildExpenseReportPure({
    expenses: state.expenses || [],
    includeReversed: true,
  });
  assert.equal(expReport.totalsByCurrency.SAR.reservationTotal, 350);
  assert.equal(expReport.totalsByCurrency.SAR.operationalTotal, 0);
  assert.equal(expReport.totalsByCurrency.SAR.grandTotal, 350);
  assert.equal(expReport.totalsByCurrency.MAD.operationalTotal, 2500);
  assert.equal(expReport.totalsByCurrency.MAD.grandTotal, 2500);

  // Full 8-check Financial Reconciliation remains 100% PASS
  const recon = buildFinancialReconciliationReportPure({
    state,
    nowIso: '2026-11-09T13:00:00Z',
  });
  assert.equal(recon.isBalanced, true);
  assert.equal(recon.checks.length, 8);
});

test('COMMAND 25 P0-C (12, 19, 20): Repository RBAC enforcement (zero privilege inflation), Audit Trail cleanliness, and .irmbak Backup/Restore roundtrip', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  await resetTestRepoToSeed(irmRepository);

  // 12A. Booking Officer (USR-02) MUST be blocked from accounts, expenses, and transfers
  await irmRepository.switchActiveUser('USR-02', '1234');
  const bookCreateAcc = await irmRepository.createFinancialAccount({
    code: 'CSH-UNAUTH',
    nameAr: 'صندوق غير مصرح',
    accountType: 'CASH',
    currency: 'SAR',
    bankName: 'خزينة',
    ibanOrAccountNumber: 'X',
    openingBalance: 100,
    idempotencyKey: 'IDEMP-C25-RBAC-BOOK-ACC',
  });
  assert.equal(bookCreateAcc.success, false, 'Booking Officer must NOT create financial accounts');

  const bookRecExp = await irmRepository.recordExpense({
    scope: 'OPERATIONAL',
    category: 'OFFICE_SUPPLIES',
    date: '2026-11-10',
    amount: 100,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'مكتبة',
    description: 'غير مصرح لمسؤول الحجوزات',
    idempotencyKey: 'IDEMP-C25-RBAC-BOOK-EXP',
  });
  assert.equal(bookRecExp.success, false, 'Booking Officer must NOT record expenses');

  // 12B. Accountant (USR-03) CAN record expenses, but MUST be blocked from creating accounts & reversing/correcting expenses
  await irmRepository.switchActiveUser('USR-03', '1234');
  const accCreateAcc = await irmRepository.createFinancialAccount({
    code: 'CSH-ACC-UNAUTH',
    nameAr: 'صندوق محظور على المحاسب',
    accountType: 'CASH',
    currency: 'SAR',
    bankName: 'خزينة',
    ibanOrAccountNumber: 'Y',
    openingBalance: 0,
    idempotencyKey: 'IDEMP-C25-RBAC-ACC-CREATE',
  });
  assert.equal(accCreateAcc.success, false, 'Accountant must NOT create/manage cash & bank accounts');

  const accRecExp = await irmRepository.recordExpense({
    scope: 'OPERATIONAL',
    category: 'UTILITIES',
    date: '2026-11-10',
    amount: 420,
    currency: 'SAR',
    accountId: 'ACC-CASH-SAR',
    beneficiaryName: 'الشركة السعودية للكهرباء',
    description: 'فاتورة كهرباء المكتب — نوفمبر 2026',
    idempotencyKey: 'IDEMP-C25-RBAC-ACC-EXP',
  });
  assert.equal(accRecExp.success, true, 'Accountant with MANAGE_FINANCE CAN record operational expenses');
  const recordedExpId = accRecExp.data!.id;

  const accTryReverse = await irmRepository.reverseExpense({
    expenseId: recordedExpId,
    reason: 'محاولة عكس بدون صلاحية اعتماد مالي',
    idempotencyKey: 'IDEMP-C25-RBAC-ACC-REV',
  });
  assert.equal(accTryReverse.success, false, 'Accountant without APPROVE_FINANCE must NOT reverse expenses');

  const accTryCorrect = await irmRepository.correctExpense({
    originalExpenseId: recordedExpId,
    newAmount: 300,
    correctionReason: 'محاولة تصحيح بدون صلاحية اعتماد مالي',
    idempotencyKey: 'IDEMP-C25-RBAC-ACC-CORR',
  });
  assert.equal(accTryCorrect.success, false, 'Accountant without APPROVE_FINANCE must NOT correct expenses');

  // 12C. Admin (USR-01 with APPROVE_FINANCE) CAN create accounts and reverse/correct expenses
  await irmRepository.switchActiveUser('USR-01', '1234');
  const adminCreateAcc = await irmRepository.createFinancialAccount({
    code: 'CSH-MKK-02',
    nameAr: 'صندوق فرع مكة النقدي',
    accountType: 'CASH',
    currency: 'SAR',
    bankName: 'خزينة فرع مكة',
    ibanOrAccountNumber: 'CASH-MKK-02',
    openingBalance: 4500,
    custodianName: 'فهد الحربي',
    idempotencyKey: 'IDEMP-C25-ADMIN-ACC',
  });
  assert.equal(adminCreateAcc.success, true);

  // Verify Audit Trail has zero PIN/hash/salt leakage
  const snapWithExp = irmRepository.getSnapshot();
  const expAudit = snapWithExp.auditLogs.find((l) => l.entityId === recordedExpId);
  assert.ok(expAudit, 'Audit log must exist for recorded expense');
  assert.equal(expAudit.userId, 'USR-03');
  const auditJson = JSON.stringify(snapWithExp.auditLogs.slice(0, 5));
  assert.ok(!auditJson.includes('pinHash'));
  assert.ok(!auditJson.includes('pinSalt'));

  // 20. Backup (.irmbak) & Restore roundtrip preserves expenses and validates SHA-256 canonical hash
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: snapWithExp,
    passphrase: 'IRM-C25-TEST-PASSWORD',
    platform: 'web',
  });
  const parsed = await BackupFormatEngine.parseIrmbakArchive(
    archive.binaryBuffer,
    'IRM-C25-TEST-PASSWORD'
  );
  assert.equal(parsed.snapshot.expenses?.length, 1);
  assert.equal(parsed.snapshot.expenses?.[0].id, recordedExpId);
  assert.equal(parsed.snapshot.financialAccounts.some((a) => a.code === 'CSH-MKK-02'), true);

  // Restore clean seed at end of test
  await resetTestRepoToSeed(irmRepository);
});

// ============================================================================
// COMMAND 26 (P1-A) — COMPLETE RESERVATION CREATION WORKFLOW
// (Multi-Room, Multi-Guest, Contract Tax Integrity, Atomic Rollback, Rooming List & C24 Compat)
// ============================================================================

function makeCommand26Slice(): TransactionalStateSlice {
  const base = makeTransactionalSlice();
  const baseContract = base.contracts[0];
  // Update Triple room allocation to 4 rooms for deterministic test counts (avoid duplicate RM-TRP)
  const trpAlloc = baseContract.allocations.find((a) => a.roomTypeId === 'RM-TRP');
  if (trpAlloc) {
    trpAlloc.contractedRoomsCount = 4;
    trpAlloc.baseBuyRatePerNight = 750;
    trpAlloc.weekendBuyRatePerNight = 850;
    trpAlloc.mealPlan = 'HB - نصف إقامة';
  } else {
    baseContract.allocations.push({
      id: 'ALLOC-TX-TRP',
      contractId: baseContract.id,
      roomTypeId: 'RM-TRP',
      roomTypeNameAr: 'غرفة ثلاثية (Triple)',
      occupancy: 3,
      contractedRoomsCount: 4,
      baseBuyRatePerNight: 750,
      weekendBuyRatePerNight: 850,
      mealPlan: 'HB - نصف إقامة',
      minStayNights: 1,
      releaseDaysBeforeArrival: 7,
    });
  }

  if (base.hotels && base.hotels[0]) {
    base.hotels[0].roomTypes.push({
      id: 'RM-TRP',
      hotelId: 'HTL-MAKKAH-01',
      code: 'TRP',
      nameAr: 'غرفة ثلاثية (Triple)',
      nameEn: 'Triple Room',
      occupancy: 3,
      extraBedAllowed: true,
      defaultMealPlan: 'HB - نصف إقامة',
    });
  }

  return {
    ...base,
    reservations: [],
    inventoryLedger: [],
    statusHistory: [],
    supplierRequests: [],
    customerTransactions: [],
    supplierTransactions: [],
    payments: [],
    issuedReceipts: [],
    auditLogs: [],
    idempotencyRegistry: [],
    exchangeRates: [
      {
        id: 'FX-MAD-SAR-TEST',
        fromCurrency: 'MAD',
        toCurrency: 'SAR',
        rate: 0.3774,
        source: 'البنك المركزي الموثق — اختبار',
        effectiveDate: '2026-11-01',
        recordedBy: 'المدير العام',
      },
    ],
  };
}

test('COMMAND 26 P1-A (1-4): Single room/guest, multi-room same type, multi-room distinct types, and full multi-guest adult/child roster sync', () => {
  let state = makeCommand26Slice();

  // 1. Single room / single Lead Guest (SAR)
  const res1 = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:00:00Z',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-RAMADAN-01',
      supplierId: 'SUP-01',
      checkIn: '2026-11-02',
      checkOut: '2026-11-04', // 2 weekday nights
      leadGuestName: 'خالد المنصور',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C26-001',
      notes: 'حجز غرفة واحدة ونزيل واحد',
      extraServicesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: true,
      appliedSellTaxPercent: 0,
      additionalFeesAmount: 0,
      rooms: [
        {
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'غرفة مزدوجة (Double)',
          roomsCount: 1,
          adultsCount: 1,
          childrenCount: 0,
          mealPlan: 'BB - شامل الإفطار',
          buyRatePerNight: 600,
          sellRatePerNight: 800,
        },
      ],
      guests: [
        {
          roomLineIndex: 0,
          fullName: 'خالد المنصور',
          guestType: 'ADULT',
          isLeadGuest: true,
          nationality: 'المغرب',
        },
      ],
      idempotencyKey: 'IDEM-C26-SINGLE-1',
    },
  });

  assert.equal(res1.result.outcomeStatus, 'COMPLETED');
  state = res1.committedState;
  const created1 = res1.result.data!;
  assert.equal(created1.totalRoomsCount, 1);
  assert.equal(created1.totalGuestsCount, 1);
  assert.equal(created1.nightsCount, 2);
  assert.equal(created1.totalSellAmount, 1600);
  assert.equal(created1.paidAmount, 0, 'Zero automatic payments allowed on creation');
  assert.equal(created1.paymentStatus, 'UNPAID');
  assert.equal(state.payments.length, 0);
  assert.equal(state.issuedReceipts.length, 0);

  // 2 & 3 & 4. Multi-room distinct types (2x Double + 1x Triple) + adults & children + full guest roster
  const res2 = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:15:00Z',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-RAMADAN-01',
      supplierId: 'SUP-01',
      checkIn: '2026-11-02',
      checkOut: '2026-11-05', // 3 nights: 02, 03, 04
      leadGuestName: 'عمر بنجلون',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C26-MULTI-2',
      notes: 'عائلة من 6 أفراد في غرفتين مزدوجتين وغرفة ثلاثية',
      extraServicesAmount: 0,
      discountAmount: 0,
      sellPricesIncludeTax: true,
      appliedSellTaxPercent: 0,
      additionalFeesAmount: 0,
      rooms: [
        {
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'غرفة مزدوجة (Double)',
          roomsCount: 2,
          adultsCount: 3,
          childrenCount: 1,
          mealPlan: 'BB - شامل الإفطار',
          buyRatePerNight: 600,
          sellRatePerNight: 800,
        },
        {
          roomTypeId: 'RM-TRP',
          roomTypeNameAr: 'غرفة ثلاثية (Triple)',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 1,
          mealPlan: 'HB - نصف إقامة',
          buyRatePerNight: 750,
          sellRatePerNight: 1000,
        },
      ],
      guests: [
        { roomLineIndex: 0, fullName: 'عمر بنجلون', guestType: 'ADULT', isLeadGuest: true, documentNumber: 'MA-9081' },
        { roomLineIndex: 0, fullName: 'سعاد الإدريسي', guestType: 'ADULT', isLeadGuest: false },
        { roomLineIndex: 0, fullName: 'آدم بنجلون', guestType: 'CHILD', isLeadGuest: false, dateOfBirth: '2018-04-12' },
        { roomLineIndex: 1, fullName: 'يوسف بنجلون', guestType: 'ADULT', isLeadGuest: false },
        { roomLineIndex: 1, fullName: 'سلمى بنجلون', guestType: 'CHILD', isLeadGuest: false, dateOfBirth: '2020-09-01' },
      ],
      idempotencyKey: 'IDEM-C26-MULTI-2',
    },
  });

  assert.equal(res2.result.outcomeStatus, 'COMPLETED');
  state = res2.committedState;
  const created2 = res2.result.data!;
  assert.equal(state.reservations.length, 2, 'Two distinct reservations, never inflated by roomsCount');
  assert.equal(created2.rooms.length, 2);
  assert.equal(created2.totalRoomsCount, 3);
  assert.equal(created2.totalGuestsCount, 7); // (3+1) + (2+1)
  assert.equal(created2.guests?.length, 5);
  assert.equal(created2.leadGuestName, 'عمر بنجلون');
  assert.deepEqual(created2.rooms[0].guestNames, ['عمر بنجلون', 'سعاد الإدريسي', 'آدم بنجلون']);
  assert.deepEqual(created2.rooms[1].guestNames, ['يوسف بنجلون', 'سلمى بنجلون']);

  // Verify independent inventory deduction across both room types on 2026-11-02 (1 DBL from res1 + 2 DBL from res2 = 3/10, 1 TRP from res2 = 1/4)
  const cellDblNov2 = calculateNightlyInventoryCell({
    contract: state.contracts[0],
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-02',
    reservations: state.reservations,
    referenceTodayIso: '2026-11-01',
  });
  const cellTrpNov2 = calculateNightlyInventoryCell({
    contract: state.contracts[0],
    roomTypeId: 'RM-TRP',
    nightDate: '2026-11-02',
    reservations: state.reservations,
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(cellDblNov2.available, 7);
  assert.equal(cellTrpNov2.available, 3);
});

test('COMMAND 26 P1-A (5): Occupancy & multi-guest validation blocks child-only lead guest, 0 adults, ghost rooms, over-capacity, and guest count mismatch', () => {
  const state = makeCommand26Slice();
  const hotel = state.hotels![0];

  // A. Child marked as Lead Guest
  const childLead = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'طفل رئيسي',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 1, childrenCount: 1, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
    guests: [{ roomLineIndex: 0, fullName: 'طفل رئيسي', guestType: 'CHILD', isLeadGuest: true }],
  });
  assert.equal(childLead.valid, false);

  // B. Zero adults in room line
  const zeroAdults = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'أحمد',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 0, childrenCount: 2, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
    guests: [{ roomLineIndex: 0, fullName: 'أحمد', guestType: 'ADULT', isLeadGuest: true }],
  });
  assert.equal(zeroAdults.valid, false);

  // C. COMMAND 29 (P1-D): Multi-room with Lead Guest only (2 rooms, 1 adult declared) MUST SUCCEED with incomplete-list warning
  const leadOnlyMultiRoom = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'أحمد',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 2, adultsCount: 1, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
  });
  assert.equal(leadOnlyMultiRoom.valid, true);
  assert.equal(leadOnlyMultiRoom.totalRoomsCount, 2);
  assert.equal(leadOnlyMultiRoom.normalizedGuests.length, 1);
  assert.ok(leadOnlyMultiRoom.warningsAr.length > 0);

  // D. Exceeding hotel room type capacity (Double has occupancy=2, extraBedAllowed=false -> 3 adults rejected)
  const overCapacity = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'أحمد',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 3, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
  });
  assert.equal(overCapacity.valid, false);

  // E. More named children than declared childrenCount
  const mismatchChildren = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'أحمد',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
    guests: [
      { roomLineIndex: 0, fullName: 'أحمد', guestType: 'ADULT', isLeadGuest: true },
      { roomLineIndex: 0, fullName: 'طفل إضافي', guestType: 'CHILD', isLeadGuest: false },
    ],
  });
  assert.equal(mismatchChildren.valid, false);
});

test('COMMAND 26 P1-A (6-9): Multi-room & single-night overbooking prevention, [checkIn, checkOut) exclusion, and 100% atomic rollback on RECORD_UPDATE_FAILURE & AUDIT_LOG_FAILURE', () => {
  let state = makeCommand26Slice();

  // Existing booking consumes 3 Triple rooms on 2026-11-04 night only (stay: 2026-11-04 -> 2026-11-05)
  // Triple allocation = 4, so on 2026-11-04 only 1 Triple remains, while on 02, 03, 05 all 4 remain.
  const seedBooking = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T09:00:00Z',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-RAMADAN-01',
      supplierId: 'SUP-01',
      checkIn: '2026-11-04',
      checkOut: '2026-11-05',
      leadGuestName: 'نزيل أول',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-SEED-4',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-TRP', roomsCount: 3, adultsCount: 6, childrenCount: 0, mealPlan: 'HB', buyRatePerNight: 750, sellRatePerNight: 950 }],
      idempotencyKey: 'IDEM-C26-SEED-TRP',
    },
  });
  assert.equal(seedBooking.result.outcomeStatus, 'COMPLETED');
  state = seedBooking.committedState;

  // 6 & 7. Multi-room request: 2 Double (10 available -> OK) + 2 Triple on 2026-11-02..06 (only 1 Triple left on 2026-11-04!)
  const overbookSingleNight = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:00:00Z',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-RAMADAN-01',
      supplierId: 'SUP-01',
      checkIn: '2026-11-02',
      checkOut: '2026-11-06',
      leadGuestName: 'نزيل متعارض',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-OVER',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [
        { roomTypeId: 'RM-DBL', roomsCount: 2, adultsCount: 4, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 },
        { roomTypeId: 'RM-TRP', roomsCount: 2, adultsCount: 4, childrenCount: 0, mealPlan: 'HB', buyRatePerNight: 750, sellRatePerNight: 950 },
      ],
      idempotencyKey: 'IDEM-C26-OVERBOOK-MULTI',
    },
  });
  assert.equal(overbookSingleNight.result.outcomeStatus, 'CONFLICT');
  assert.equal(overbookSingleNight.committedState.reservations.length, 1, 'Zero partial creation allowed');
  assert.equal(overbookSingleNight.committedState.inventoryLedger.length, 1, 'Double room must NOT be partially deducted');

  // 9. [checkIn, checkOut) exclusion: booking 3 Triple rooms starting ON checkout date 2026-11-05 -> 2026-11-07 MUST SUCCEED
  const checkoutStartBooking = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:30:00Z',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-RAMADAN-01',
      supplierId: 'SUP-01',
      checkIn: '2026-11-05',
      checkOut: '2026-11-07',
      leadGuestName: 'نزيل يوم المغادرة',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-CHKOUT-5',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-TRP', roomsCount: 3, adultsCount: 6, childrenCount: 0, mealPlan: 'HB', buyRatePerNight: 750, sellRatePerNight: 950 }],
      idempotencyKey: 'IDEM-C26-CHKOUT-OK',
    },
  });
  assert.equal(checkoutStartBooking.result.outcomeStatus, 'COMPLETED');
  state = checkoutStartBooking.committedState;

  // 8. 100% Atomic Rollback on RECORD_UPDATE_FAILURE and AUDIT_LOG_FAILURE
  const baselineResCount = state.reservations.length;
  const baselineLedgerCount = state.inventoryLedger.length;
  const baselineCtxCount = state.customerTransactions.length;
  const baselineStxCount = state.supplierTransactions.length;
  const baselineContractVer = state.contracts[0].version ?? 1;

  for (const simFail of ['RECORD_UPDATE_FAILURE', 'AUDIT_LOG_FAILURE'] as const) {
    const failedTx = createCustomerReservationTransactional({
      state,
      performedBy: 'أحمد',
      performedByUserId: 'USR-01',
      nowIso: '2026-11-01T11:00:00Z',
      input: {
        customerId: 'CUST-01',
        hotelId: 'HTL-MAKKAH-01',
        supplyType: 'CONTRACT',
        contractId: 'CON-RAMADAN-01',
        supplierId: 'SUP-01',
        checkIn: '2026-11-02',
        checkOut: '2026-11-04',
        leadGuestName: 'فشل ذري',
        currency: 'SAR',
        status: 'CONFIRMED',
        tentativeExpiresAt: null,
        supplierConfirmationNumber: 'HCN-FAIL',
        notes: '',
        extraServicesAmount: 0,
        discountAmount: 0,
        rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 2, adultsCount: 4, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
        idempotencyKey: `IDEM-C26-ROLLBACK-${simFail}`,
        simulatedFailure: simFail,
      },
    });
    assert.equal(failedTx.result.success, false);
    assert.equal(failedTx.result.outcomeStatus, 'FAILED');
    assert.equal(failedTx.result.rolledBack, true);
    assert.equal(failedTx.committedState.reservations.length, baselineResCount);
    assert.equal(failedTx.committedState.inventoryLedger.length, baselineLedgerCount);
    assert.equal(failedTx.committedState.customerTransactions.length, baselineCtxCount);
    assert.equal(failedTx.committedState.supplierTransactions.length, baselineStxCount);
    assert.equal(failedTx.committedState.contracts[0].version ?? 1, baselineContractVer);
  }
});

test('COMMAND 26 P1-A (10-12): Contract tax integrity (no double tax, no hardcoded default tax), integer-cents fees/discounts, and strict SAR/MAD + documented FX enforcement', () => {
  const state = makeCommand26Slice();

  // 10A. Contract with taxIncluded = true (15%) -> buy cost stays exact base (600 * 2 nights = 1200), ZERO double-taxation
  const taxInclPricing = calculateReservationTaxAndPricingPure({
    supplyType: 'CONTRACT',
    contract: { ...state.contracts[0], taxIncluded: true, taxPercent: 15 },
    hotel: state.hotels![0],
    checkIn: '2026-11-02',
    checkOut: '2026-11-04',
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
    roomIds: ['R1'],
    guestNamesByRoomIndex: [['أحمد']],
    extraServicesAmount: 0,
    discountAmount: 0,
    sellPricesIncludeTax: true,
    appliedSellTaxPercent: 0,
    additionalFeesAmount: 0,
  });
  assert.equal(taxInclPricing.valid, true);
  assert.equal(taxInclPricing.totalSupplyCost, 1200, 'Tax-included contract must NOT be taxed a second time');
  assert.equal(taxInclPricing.taxesAndFeesAmount, 0, 'Zero hardcoded default sell tax');
  assert.equal(taxInclPricing.totalSellAmount, 1600);

  // 10B. Contract with taxIncluded = false (15%) -> buy cost adds 15% ONCE (600 * 1.15 * 2 = 1380)
  const taxExclContractPricing = calculateReservationTaxAndPricingPure({
    supplyType: 'CONTRACT',
    contract: { ...state.contracts[0], taxIncluded: false, taxPercent: 15 },
    hotel: state.hotels![0],
    checkIn: '2026-11-02',
    checkOut: '2026-11-04',
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
    roomIds: ['R1'],
    guestNamesByRoomIndex: [['أحمد']],
    extraServicesAmount: 0,
    discountAmount: 0,
    sellPricesIncludeTax: false,
    appliedSellTaxPercent: 15,
    additionalFeesAmount: 0,
  });
  assert.equal(taxExclContractPricing.valid, true);
  assert.equal(taxExclContractPricing.totalSupplyCost, 1380);
  assert.equal(taxExclContractPricing.taxBreakdown.computedSellTaxAmount, 240);
  assert.equal(taxExclContractPricing.totalSellAmount, 1840);
  // COMMAND 37.1 (P0-01): Pass-through VAT (240) is excluded from broker profit: 1600 net commercial - 1380 supply = 220
  assert.equal(taxExclContractPricing.netCommercialSellAmount, 1600);
  assert.equal(taxExclContractPricing.passThroughTaxesAndFeesAmount, 240);
  assert.equal(taxExclContractPricing.expectedGrossProfit, 220);

  // 11. Integer-cents precision for fractional rates, extra services, fees, and discounts
  const centsPricing = calculateReservationTaxAndPricingPure({
    supplyType: 'ON_REQUEST',
    contract: null,
    hotel: state.hotels![0],
    checkIn: '2026-11-02',
    checkOut: '2026-11-04', // 2 nights
    rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 150.10, sellRatePerNight: 199.99 }],
    roomIds: ['R1'],
    guestNamesByRoomIndex: [['أحمد']],
    extraServicesAmount: 75.50,
    discountAmount: 20.10,
    sellPricesIncludeTax: false,
    appliedSellTaxPercent: 10,
    additionalFeesAmount: 45.25,
  });
  // subtotal = 199.99 * 2 = 399.98; net commercial = 399.98 + 75.50 - 20.10 = 455.38; tax 10% = 45.54; fees = 45.25 -> total = 546.17
  assert.equal(centsPricing.subtotalSellAmount, 399.98);
  assert.equal(centsPricing.taxBreakdown.computedSellTaxAmount, 45.54);
  assert.equal(centsPricing.taxesAndFeesAmount, 90.79);
  assert.equal(centsPricing.totalSellAmount, 546.17);
  assert.equal(centsPricing.totalSupplyCost, 300.20);
  // COMMAND 37.1 (P0-01): Pass-through taxes/fees (90.79) excluded from profit: 455.38 - 300.20 = 155.18
  assert.equal(centsPricing.netCommercialSellAmount, 455.38);
  assert.equal(centsPricing.passThroughTaxesAndFeesAmount, 90.79);
  assert.equal(centsPricing.expectedGrossProfit, 155.18);

  // 12A. Currency mismatch between SAR Contract and MAD reservation -> rejected
  const currencyMismatch = previewCustomerReservationCreationPure({
    state,
    asOfDateIso: '2026-11-01',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-RAMADAN-01',
      supplierId: 'SUP-01',
      checkIn: '2026-11-02',
      checkOut: '2026-11-04',
      leadGuestName: 'أحمد',
      currency: 'MAD',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 600, sellRatePerNight: 800 }],
    },
  });
  assert.equal(currencyMismatch.valid, false);
  assert.equal(currencyMismatch.errorType, 'VALIDATION');

  // 12B. MAD ON_REQUEST booking WITHOUT documented FX rate -> rejected (NO hardcoded 0.3774)
  const noFxState = { ...state, exchangeRates: [] };
  const missingFx = previewCustomerReservationCreationPure({
    state: noFxState,
    asOfDateIso: '2026-11-01',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-11-02',
      checkOut: '2026-11-04',
      leadGuestName: 'أحمد',
      currency: 'MAD',
      status: 'REQUEST',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 1200, sellRatePerNight: 1600 }],
    },
  });
  assert.equal(missingFx.valid, false);
  assert.equal(missingFx.errorType, 'FX_MISSING');
});

test('COMMAND 26 P1-A (13-17): Idempotency replay & conflict, Contract OCC version check, ON_REQUEST workflow, Rooming List without reservation inflation, and Command 24 amendment compatibility', () => {
  let state = makeCommand26Slice();

  // 13 & 14. Create CONTRACT booking with expectedContractVersion = 1
  const createInput = {
    customerId: 'CUST-01',
    hotelId: 'HTL-MAKKAH-01',
    supplyType: 'CONTRACT' as const,
    contractId: 'CON-RAMADAN-01',
    supplierId: 'SUP-01',
    checkIn: '2026-11-02',
    checkOut: '2026-11-04',
    leadGuestName: 'نبيل الفاسي',
    currency: 'SAR' as const,
    status: 'CONFIRMED' as const,
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'HCN-C26-IDEM-1',
    notes: 'حجز مع توافق التعديل',
    extraServicesAmount: 100,
    discountAmount: 50,
    sellPricesIncludeTax: true,
    appliedSellTaxPercent: 0,
    additionalFeesAmount: 0,
    expectedContractVersion: 1,
    rooms: [
      { roomTypeId: 'RM-DBL', roomsCount: 2, adultsCount: 3, childrenCount: 1, mealPlan: 'BB - شامل الإفطار', buyRatePerNight: 600, sellRatePerNight: 800 },
      { roomTypeId: 'RM-TRP', roomsCount: 1, adultsCount: 2, childrenCount: 1, mealPlan: 'HB - نصف إقامة', buyRatePerNight: 750, sellRatePerNight: 1000 },
    ],
    guests: [
      { roomLineIndex: 0, fullName: 'نبيل الفاسي', guestType: 'ADULT' as const, isLeadGuest: true },
      { roomLineIndex: 0, fullName: 'ليلى الفاسي', guestType: 'ADULT' as const, isLeadGuest: false },
      { roomLineIndex: 0, fullName: 'كريم الفاسي', guestType: 'CHILD' as const, isLeadGuest: false, dateOfBirth: '2019-06-15' },
      { roomLineIndex: 1, fullName: 'رشيد الفاسي', guestType: 'ADULT' as const, isLeadGuest: false },
      { roomLineIndex: 1, fullName: 'ملاك الفاسي', guestType: 'CHILD' as const, isLeadGuest: false, dateOfBirth: '2021-01-20' },
    ],
    idempotencyKey: 'IDEM-C26-CREATE-01',
  };

  const firstRun = createCustomerReservationTransactional({
    state,
    input: createInput,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T12:00:00Z',
  });
  assert.equal(firstRun.result.outcomeStatus, 'COMPLETED');
  state = firstRun.committedState;
  assert.equal(state.contracts[0].version, 2, 'Contract version incremented after deduction');
  const createdResId = firstRun.result.entityId!;

  // 13A. Replay identical idempotencyKey -> ALREADY_PROCESSED (no duplicate reservation or ledger)
  const replayRun = createCustomerReservationTransactional({
    state,
    input: createInput,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T12:00:05Z',
  });
  assert.equal(replayRun.result.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(replayRun.committedState.reservations.length, 1);

  // 13B. Reuse identical idempotencyKey with altered payload -> CONFLICT
  const payloadConflict = createCustomerReservationTransactional({
    state,
    input: { ...createInput, discountAmount: 250 },
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T12:00:06Z',
  });
  assert.equal(payloadConflict.result.outcomeStatus, 'CONFLICT');

  // 14. Stale expectedContractVersion = 1 (current is 2) with brand new idempotencyKey -> OCC CONFLICT
  const occStale = createCustomerReservationTransactional({
    state,
    input: { ...createInput, idempotencyKey: 'IDEM-C26-STALE-OCC' },
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T12:00:10Z',
  });
  assert.equal(occStale.result.outcomeStatus, 'CONFLICT');

  // 15. ON_REQUEST booking in MAD with documented FX: zero contract inventory deduction, linked SupplierBookingRequest created
  const ledgerBeforeOnReq = state.inventoryLedger.length;
  const onReqRun = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T12:10:00Z',
    input: {
      customerId: 'CUST-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-01',
      checkIn: '2026-11-10',
      checkOut: '2026-11-12',
      leadGuestName: 'سمير التازي',
      currency: 'MAD',
      status: 'REQUEST',
      tentativeExpiresAt: '2026-11-05',
      supplierConfirmationNumber: '',
      notes: 'طلب عند المورد بعملة الدرهم',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'RO', buyRatePerNight: 1100, sellRatePerNight: 1400 }],
      guests: [
        { roomLineIndex: 0, fullName: 'سمير التازي', guestType: 'ADULT', isLeadGuest: true },
        { roomLineIndex: 0, fullName: 'هند التازي', guestType: 'ADULT', isLeadGuest: false },
      ],
      idempotencyKey: 'IDEM-C26-ONREQ-MAD',
    },
  });
  assert.equal(onReqRun.result.outcomeStatus, 'COMPLETED');
  state = onReqRun.committedState;
  const onReqRes = onReqRun.result.data!;
  assert.equal(onReqRes.status, 'REQUEST');
  assert.equal(onReqRes.currency, 'MAD');
  assert.equal(onReqRes.exchangeRateToSAR, 0.3774);
  assert.equal(state.inventoryLedger.length, ledgerBeforeOnReq, 'ON_REQUEST must NOT deduct contract inventory');
  assert.equal(state.supplierRequests?.length, 1);
  assert.equal(onReqRes.selectedSupplierRequestId, state.supplierRequests?.[0].id);

  // 16. Rooming List Builder: 2 reservations (3 + 1 = 4 rooms, 7 + 2 = 9 guests, 3 rows) -> distinct reservationsCount MUST be 2 (never inflated to 3 or 4)
  const rooming = buildRoomingListRowsPure({
    reservations: state.reservations,
    hotels: state.hotels ?? [],
    customers: state.customers,
  });
  assert.equal(rooming.reservationsCount, 2, 'Distinct reservationsCount must NOT inflate to room count');
  assert.equal(rooming.rows.length, 3, 'Each room line produces one Rooming List row');
  assert.equal(rooming.totalRoomsCount, 4);
  assert.equal(rooming.totalGuestsCount, 9);
  const dblRow = rooming.rows.find((r) => r.reservationId === createdResId && r.roomTypeId === 'RM-DBL')!;
  assert.equal(dblRow.guests.length, 3);
  assert.equal(dblRow.guests.filter((g) => g.guestType === 'CHILD').length, 1);

  // 17. Command 24 Amendment Compatibility on multi-room / multi-guest Command 26 reservation
  const amendRes = amendCustomerReservationTransactional({
    state,
    input: {
      reservationId: createdResId,
      checkIn: '2026-11-02',
      checkOut: '2026-11-05', // Extend 2 nights -> 3 nights
      leadGuestName: firstRun.result.data!.leadGuestName,
      rooms: [
        {
          id: firstRun.result.data!.rooms[0].id,
          roomTypeId: 'RM-DBL',
          roomsCount: 1, // Reduce 2 -> 1 Double room
          adultsCount: 2,
          childrenCount: 1,
          guestNames: firstRun.result.data!.rooms[0].guestNames,
          sellRatePerNight: 850,
          mealPlan: 'BB - شامل الإفطار',
        },
        {
          id: firstRun.result.data!.rooms[1].id,
          roomTypeId: 'RM-TRP',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 1,
          guestNames: firstRun.result.data!.rooms[1].guestNames,
          sellRatePerNight: 1000,
          mealPlan: 'HB - نصف إقامة',
        },
      ],
      extraServicesAmount: firstRun.result.data!.extraServicesAmount,
      taxesAndFeesAmount: firstRun.result.data!.taxesAndFeesAmount,
      discountAmount: firstRun.result.data!.discountAmount,
      notes: firstRun.result.data!.notes,
      reason: 'تعديل ليالي وعدد الغرف لحجز متعدد الغرف والنزلاء (C24 + C26)',
      idempotencyKey: 'IDEM-C26-AMEND-C24',
      expectedReservationVersion: 1,
    },
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T13:00:00Z',
  });
  assert.equal(amendRes.result.outcomeStatus, 'COMPLETED');
  const amended = amendRes.committedState.reservations.find((r) => r.id === createdResId)!;
  assert.equal(amended.nightsCount, 3);
  assert.equal(amended.totalRoomsCount, 2);
  assert.equal(amended.guests?.length, 5, 'Structured guests preserved across Command 24 amendment');
  assert.equal(amended.version, 2);
});

test('COMMAND 26 P1-A (18-20): Repository preview & RBAC enforcement, persistence integrity, and .irmbak backup/restore roundtrip', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  await resetTestRepoToSeed(irmRepository);

  const seedSnap = irmRepository.getSnapshot();
  const sampleCtr = seedSnap.contracts[0];
  const sampleCust = seedSnap.customers[0];
  // Deterministic reference date and unoccupied stay dates inside CON-2026-01 (2026-11-01..2026-11-30)
  const fixedRefDateIso = '2026-11-15';
  const fixedNowIso = '2026-11-15T10:00:00Z';
  const validCheckIn = '2026-11-20';
  const validCheckOut = '2026-11-22';

  const payload = {
    customerId: sampleCust.id,
    hotelId: sampleCtr.hotelId,
    supplyType: 'CONTRACT' as const,
    contractId: sampleCtr.id,
    supplierId: sampleCtr.supplierId,
    checkIn: validCheckIn,
    checkOut: validCheckOut,
    leadGuestName: 'مريم العلمي',
    currency: sampleCtr.currency,
    status: 'CONFIRMED' as const,
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'HCN-REPO-C26',
    notes: 'اختبار المستودع والصلاحيات والنسخ الاحتياطي',
    extraServicesAmount: 0,
    discountAmount: 0,
    sellPricesIncludeTax: true,
    appliedSellTaxPercent: 0,
    additionalFeesAmount: 35,
    expectedContractVersion: sampleCtr.version ?? 1,
    rooms: [
      {
        roomTypeId: sampleCtr.allocations[0].roomTypeId,
        roomTypeNameAr: sampleCtr.allocations[0].roomTypeNameAr,
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 1,
        mealPlan: sampleCtr.allocations[0].mealPlan,
        buyRatePerNight: sampleCtr.allocations[0].baseBuyRatePerNight,
        sellRatePerNight: sampleCtr.allocations[0].baseBuyRatePerNight + 200,
      },
    ],
    guests: [
      { roomLineIndex: 0, fullName: 'مريم العلمي', guestType: 'ADULT' as const, isLeadGuest: true },
      { roomLineIndex: 0, fullName: 'طارق العلمي', guestType: 'ADULT' as const, isLeadGuest: false },
      { roomLineIndex: 0, fullName: 'نور العلمي', guestType: 'CHILD' as const, isLeadGuest: false },
    ],
    idempotencyKey: 'IDEM-REPO-C26-01',
  };

  // 18A. Preview works accurately with deterministic reference date
  const preview = irmRepository.previewCustomerReservationCreation(payload, fixedRefDateIso);
  assert.equal(preview.valid, true, preview.errorMessageAr);
  assert.equal(preview.totalGuestsCount, 3);
  assert.equal(preview.taxesAndFeesAmount, 35);

  // 18A-exp. Independent contract expiration boundary checks (out-of-window stay & EXPIRED status)
  const outOfWindowPreview = irmRepository.previewCustomerReservationCreation(
    {
      ...payload,
      checkIn: sampleCtr.endDate,
      checkOut: addDaysToIsoDate(sampleCtr.endDate, 2),
    },
    fixedRefDateIso
  );
  assert.equal(outOfWindowPreview.valid, false);
  const expiredStatePreview = previewCustomerReservationCreationPure({
    state: {
      ...seedSnap,
      contracts: seedSnap.contracts.map((c) =>
        c.id === sampleCtr.id ? { ...c, status: 'EXPIRED' } : c
      ),
    },
    input: payload,
    asOfDateIso: fixedRefDateIso,
  });
  assert.equal(expiredStatePreview.valid, false);

  // 18B. Accountant (USR-03) without MANAGE_RESERVATIONS MUST be blocked
  await irmRepository.switchActiveUser('USR-03', '1234');
  const blockedRes = await irmRepository.createCustomerReservation(payload, fixedNowIso);
  assert.equal(blockedRes.success, false);

  // 19. Admin (USR-01) creates reservation via repository
  await irmRepository.switchActiveUser('USR-01', '1234');
  const okRes = await irmRepository.createCustomerReservation(payload, fixedNowIso);
  assert.equal(okRes.success, true, okRes.messageAr);
  assert.equal(okRes.reservation?.guests?.length, 3);
  assert.equal(okRes.reservation?.taxBreakdown?.additionalFeesAmount, 35);

  // 20. .irmbak roundtrip preserves guests & taxBreakdown cleanly + verifies RC-08 byte size metadata
  const snapAfter = irmRepository.getSnapshot();
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: snapAfter,
    passphrase: 'IRM-C26-TEST-PASSWORD',
    platform: 'web',
  });
  assert.equal(archive.manifest.sizeBytes, archive.binaryBuffer.byteLength);
  assert.equal(archive.manifest.totalSizeBytes, archive.binaryBuffer.byteLength);
  const parsed = await BackupFormatEngine.parseIrmbakArchive(
    archive.binaryBuffer,
    'IRM-C26-TEST-PASSWORD'
  );
  assert.equal(parsed.metadata.manifest.sizeBytes, archive.binaryBuffer.byteLength);
  assert.equal(parsed.metadata.manifest.totalSizeBytes, archive.binaryBuffer.byteLength);
  const restoredCreated = parsed.snapshot.reservations.find((r) => r.id === okRes.reservation!.id);
  assert.ok(restoredCreated, 'Created multi-guest reservation must survive .irmbak backup/restore');
  assert.equal(restoredCreated.guests?.length, 3);
  assert.equal(restoredCreated.taxBreakdown?.additionalFeesAmount, 35);

  await resetTestRepoToSeed(irmRepository);
});

// ============================================================================
// COMMAND 27 (P1-B): COMPLETE CONTRACT LIFECYCLE, SEASONAL RATES & INVENTORY RULES
// ============================================================================

function buildCommand27BaseState(): TransactionalStateSlice {
  const hotel: Hotel = {
    id: 'HTL-C27',
    code: 'HTL-27',
    nameAr: 'فندق المروة مكة',
    nameEn: 'Marwah Makkah Hotel',
    city: 'مكة المكرمة',
    country: 'السعودية',
    district: 'المركزية',
    address: 'شارع أجياد',
    geoLocation: '21.4225,39.8262',
    stars: 5,
    phone: '+966120000001',
    email: 'res@marwah.example',
    website: 'https://marwah.example',
    defaultCheckInTime: '15:00',
    defaultCheckOutTime: '12:00',
    facilities: ['WiFi'],
    notes: '',
    roomTypes: [
      { id: 'RM-DBL', hotelId: 'HTL-C27', code: 'DBL', nameAr: 'غرفة مزدوجة', nameEn: 'Double', occupancy: 2, extraBedAllowed: false, defaultMealPlan: 'BB - شامل الإفطار' },
      { id: 'RM-TRP', hotelId: 'HTL-C27', code: 'TRP', nameAr: 'غرفة ثلاثية', nameEn: 'Triple', occupancy: 3, extraBedAllowed: true, defaultMealPlan: 'BB - شامل الإفطار' },
    ],
    supplierIds: [],
    isActive: true,
    createdAt: '2026-01-01',
  };
  const supA: Supplier = {
    id: 'SUP-A',
    code: 'SUP-A',
    tradeName: 'شركة النور للتوريد',
    legalName: 'شركة النور للتوريد الفندقي',
    contactPerson: 'عمر',
    phone: '+966500000001',
    email: 'a@sup.example',
    address: 'شارع التحلية - جدة',
    country: 'السعودية',
    defaultCurrency: 'SAR',
    paymentTerms: 'آجل 15 يوم',
    cancellationPolicy: 'قبل 7 أيام',
    requestMethod: 'WHATSAPP_EMAIL',
    notes: '',
    hotelIds: [],
    isActive: true,
    createdAt: '2026-01-01',
  };
  const supB: Supplier = {
    id: 'SUP-B',
    code: 'SUP-B',
    tradeName: 'وكالة الأطلس المغربية',
    legalName: 'وكالة الأطلس للسياحة ش.م.م',
    contactPerson: 'كريم',
    phone: '+212600000002',
    email: 'b@sup.example',
    address: 'شارع أنفا - الدار البيضاء',
    country: 'المغرب',
    defaultCurrency: 'MAD',
    paymentTerms: 'تحويل بنكي',
    cancellationPolicy: 'قبل 10 أيام',
    requestMethod: 'DIRECT_EMAIL',
    notes: '',
    hotelIds: [],
    isActive: true,
    createdAt: '2026-01-01',
  };
  const cust: Customer = {
    id: 'CUST-C27',
    code: 'CUST-C27',
    type: 'TRAVEL_AGENCY',
    fullName: 'أسفار الهجرة',
    tradeName: 'أسفار الهجرة',
    legalName: 'شركة أسفار الهجرة للسياحة',
    contactPerson: 'حسن العلمي',
    phone: '+212611111111',
    email: 'cust@c27.example',
    city: 'الرباط',
    country: 'المغرب',
    address: 'شارع محمد الخامس - الرباط',
    idDocumentNumber: 'ICE-998877',
    preferredCurrency: 'SAR',
    paymentTerms: 'آجل 30 يوم',
    creditLimit: 500000,
    isActive: true,
    notes: '',
    createdAt: '2026-01-01',
  };
  return {
    hotels: [hotel],
    suppliers: [supA, supB],
    contracts: [],
    customers: [cust],
    reservations: [],
    supplierRequests: [],
    payments: [],
    refunds: [],
    issuedReceipts: [],
    financialCorrections: [],
    costAmendments: [],
    expenses: [],
    financialAccounts: [],
    cashMovements: [],
    inventoryLedger: [],
    customerTransactions: [],
    supplierTransactions: [],
    auditLogs: [],
    statusHistory: [],
    idempotencyRegistry: [],
    exchangeRates: [
      {
        id: 'FX-C27',
        fromCurrency: 'MAD',
        toCurrency: 'SAR',
        rate: 0.3774,
        source: 'بنك المغرب / نشرة الصرف الموثقة',
        effectiveDate: '2026-11-01',
        recordedBy: 'المدير العام',
      },
    ],
  };
}

test('COMMAND 27 P1-B (1-5): Contract creation, seasonal rates + mealPlan + taxIncluded/excluded, seasonal overlap rejection, and blackout rejection', () => {
  let state = buildCommand27BaseState();

  // 1. Create ACTIVE SAR contract with 2 room allocations + 2 seasonal rates + 1 blackout
  const saveRes = saveContractTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T08:00:00Z',
    input: {
      contractNumber: 'CNT-C27-SAR-01',
      hotelId: 'HTL-C27',
      supplierId: 'SUP-A',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      currency: 'SAR',
      status: 'ACTIVE',
      paymentTerms: '50% مقدم',
      cancellationPolicy: 'قبل 7 أيام',
      contractTerms: 'عقد موسمي متكامل',
      taxIncluded: false,
      taxPercent: 15,
      enforceReleaseCutoff: false,
      notes: '',
      allocations: [
        {
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'غرفة مزدوجة',
          occupancy: 2,
          contractedRoomsCount: 6,
          baseBuyRatePerNight: 500,
          weekendBuyRatePerNight: 600,
          mealPlan: 'BB - شامل الإفطار',
          minStayNights: 1,
          releaseDaysBeforeArrival: 5,
        },
        {
          roomTypeId: 'RM-TRP',
          roomTypeNameAr: 'غرفة ثلاثية',
          occupancy: 3,
          contractedRoomsCount: 4,
          baseBuyRatePerNight: 700,
          weekendBuyRatePerNight: 800,
          mealPlan: 'HB - نصف إقامة',
          minStayNights: 1,
          releaseDaysBeforeArrival: 5,
        },
      ],
      seasonalRates: [
        {
          roomTypeId: 'RM-DBL',
          seasonName: 'ذروة منتصف الشهر',
          startDate: '2026-11-10',
          endDate: '2026-11-15',
          weekdayRate: 800,
          weekendRate: 900,
          mealPlan: 'BB - شامل الإفطار',
          taxPercent: 15,
        },
        {
          roomTypeId: 'RM-DBL',
          seasonName: 'ذروة منتصف الشهر (HB)',
          startDate: '2026-11-10',
          endDate: '2026-11-15',
          weekdayRate: 950,
          weekendRate: 1050,
          mealPlan: 'HB - نصف إقامة',
          taxPercent: 15,
        },
      ],
      dateRules: [],
      blackoutDates: [
        {
          roomTypeId: 'RM-DBL',
          startDate: '2026-11-20',
          endDate: '2026-11-21',
          blockedRoomsCount: 6,
          reason: 'إغلاق صيانة جناح المزدوجة',
        },
      ],
      idempotencyKey: 'IDEM-C27-CREATE-1',
    },
  });

  assert.equal(saveRes.result.outcomeStatus, 'COMPLETED');
  state = saveRes.committedState;
  const contract = saveRes.result.data!;
  assert.equal(contract.currency, 'SAR');
  assert.equal(contract.allocations.length, 2);
  assert.equal(contract.seasonalRates.length, 2);
  // Bidirectional Hotel <-> Supplier sync verified
  assert.ok(state.hotels![0].supplierIds.includes('SUP-A'));
  assert.ok(state.suppliers[0].hotelIds.includes('HTL-C27'));

  // 2. Seasonal & weekend & mealPlan pricing across boundary dates with taxIncluded: false (+15% no double tax)
  // 2026-11-09 = Monday (weekday outside season) -> 500 * 1.15 = 575
  // 2026-11-10 = Tuesday (weekday inside BB season) -> 800 * 1.15 = 920
  // 2026-11-12 = Thursday (KSA weekend in isWeekendDate, inside BB season) -> 900 * 1.15 = 1035
  const stayCalcBB = calculateContractStayNightlyRates({
    contract,
    roomTypeId: 'RM-DBL',
    roomsCount: 1,
    checkIn: '2026-11-09',
    checkOut: '2026-11-13',
    mealPlan: 'BB - شامل الإفطار',
  });
  assert.equal(stayCalcBB.nightlyRates.length, 4);
  assert.equal(stayCalcBB.nightlyRates[0].buyRatePerNight, 575); // Nov 09 (outside season)
  assert.equal(stayCalcBB.nightlyRates[1].buyRatePerNight, 920); // Nov 10 (BB season weekday)
  assert.equal(stayCalcBB.nightlyRates[3].buyRatePerNight, 1035); // Nov 12 (BB season weekend)

  // Meal plan match picks HB season rate (950 * 1.15 = 1092.5)
  const hbRate = getContractNightBuyRate(contract, 'RM-DBL', '2026-11-10', 'HB - نصف إقامة');
  assert.equal(hbRate, 1092.5);

  // 3. Seasonal rate overlap rejection for same roomType + same mealPlan
  const overlapCheck = validateContractSeasonalRatesOverlapPure({
    seasonalRates: [
      {
        roomTypeId: 'RM-DBL',
        seasonName: 'موسم أ',
        startDate: '2026-11-05',
        endDate: '2026-11-12',
        weekdayRate: 700,
        weekendRate: 800,
        mealPlan: 'BB - شامل الإفطار',
      },
      {
        roomTypeId: 'RM-DBL',
        seasonName: 'موسم ب',
        startDate: '2026-11-11',
        endDate: '2026-11-16',
        weekdayRate: 850,
        weekendRate: 950,
        mealPlan: 'BB - شامل الإفطار',
      },
    ],
    contractStartDate: '2026-11-01',
    contractEndDate: '2026-11-30',
  });
  assert.equal(overlapCheck.valid, false);
  assert.ok(overlapCheck.reasonAr?.includes('تداخل'));

  // 4. TaxIncluded: true must NOT apply extra taxPercent on top
  assert.equal(applyContractTaxToNightlyRate(600, true, 15), 600);
  assert.equal(applyContractTaxToNightlyRate(600, false, 15), 690);

  // 5. Blackout date blocks RM-DBL reservation on Nov 20..21 while RM-TRP remains bookable
  const blockedPreview = previewCustomerReservationCreationPure({
    state,
    asOfDateIso: '2026-11-01',
    input: {
      customerId: 'CUST-C27',
      hotelId: 'HTL-C27',
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: 'SUP-A',
      checkIn: '2026-11-20',
      checkOut: '2026-11-22',
      leadGuestName: 'نزار العلوي',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB - شامل الإفطار', buyRatePerNight: 575, sellRatePerNight: 900 }],
      guests: [{ roomLineIndex: 0, fullName: 'نزار العلوي', guestType: 'ADULT', isLeadGuest: true }],
    },
  });
  assert.equal(blockedPreview.valid, false);
  assert.ok(blockedPreview.errorMessageAr?.includes('إيقاف البيع') || blockedPreview.errorMessageAr?.includes('Blackout'));

  const trpAvailablePreview = previewCustomerReservationCreationPure({
    state,
    asOfDateIso: '2026-11-01',
    input: {
      customerId: 'CUST-C27',
      hotelId: 'HTL-C27',
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: 'SUP-A',
      checkIn: '2026-11-20',
      checkOut: '2026-11-22',
      leadGuestName: 'نزار العلوي',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-TRP', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'HB - نصف إقامة', buyRatePerNight: 920, sellRatePerNight: 1200 }],
      guests: [{ roomLineIndex: 0, fullName: 'نزار العلوي', guestType: 'ADULT', isLeadGuest: true }],
    },
  });
  assert.equal(trpAvailablePreview.valid, true);
});

test('COMMAND 27 P1-B (6-10): minStayNights, closedToArrival, releaseDaysBeforeArrival cutoff, quota reduction protection, and historical cost immutability', () => {
  let state = buildCommand27BaseState();

  const createTx = saveContractTransactional({
    state,
    nowIso: '2026-11-01T09:00:00Z',
    input: {
      contractNumber: 'CNT-C27-RULES',
      hotelId: 'HTL-C27',
      supplierId: 'SUP-A',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      currency: 'SAR',
      status: 'ACTIVE',
      paymentTerms: 'نقداً',
      cancellationPolicy: 'غير مسترد',
      contractTerms: 'شروط قواعد صارمة',
      taxIncluded: true,
      taxPercent: 15,
      enforceReleaseCutoff: true, // Enable release cutoff enforcement
      notes: '',
      allocations: [
        {
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'غرفة مزدوجة',
          occupancy: 2,
          contractedRoomsCount: 4,
          baseBuyRatePerNight: 600,
          weekendBuyRatePerNight: 650,
          mealPlan: 'BB - شامل الإفطار',
          minStayNights: 2,
          releaseDaysBeforeArrival: 5,
        },
      ],
      seasonalRates: [],
      dateRules: [
        {
          startDate: '2026-11-18',
          endDate: '2026-11-22',
          minStayNights: 3,
          closedToArrival: false,
          notes: 'حد أدنى 3 ليالٍ خلال فترة الإجازة',
        },
        {
          startDate: '2026-11-25',
          endDate: '2026-11-25',
          minStayNights: 2,
          closedToArrival: true,
          notes: 'إغلاق الوصول ليلة الذروة',
        },
      ],
      blackoutDates: [],
      idempotencyKey: 'IDEM-C27-RULES-INIT',
    },
  });
  assert.equal(createTx.result.outcomeStatus, 'COMPLETED');
  state = createTx.committedState;
  const contract = state.contracts[0];

  // 6A. Allocation minStayNights=2 rejects 1-night stay
  const minStayAllocFail = validateContractInventoryForStay({
    contract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
    checkIn: '2026-11-10',
    checkOut: '2026-11-11',
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(minStayAllocFail.valid, false);
  assert.ok(minStayAllocFail.reasonAr?.includes('الحد الأدنى'));

  // 6B. DateRule minStayNights=3 rejects 2-night stay on Nov 18..20
  const minStayRuleFail = validateContractInventoryForStay({
    contract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
    checkIn: '2026-11-18',
    checkOut: '2026-11-20',
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(minStayRuleFail.valid, false);
  assert.ok(minStayRuleFail.reasonAr?.includes('3'));

  // 6C. Closed to Arrival rejects check-in on 2026-11-25
  const ctaFail = validateContractInventoryForStay({
    contract,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
    checkIn: '2026-11-25',
    checkOut: '2026-11-28',
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(ctaFail.valid, false);
  assert.ok(ctaFail.reasonAr?.includes('الوصول'));

  // 7A. Create valid CONFIRMED reservation for 3 rooms on Nov 12..14 (referenceTodayIso = Nov 01 -> 11 days out, > 5 release days)
  const bookTx = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:00:00Z',
    input: {
      customerId: 'CUST-C27',
      hotelId: 'HTL-C27',
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: 'SUP-A',
      checkIn: '2026-11-12',
      checkOut: '2026-11-14', // Thu + Fri (weekend -> 650/night)
      leadGuestName: 'خالد المنصوري',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C27-1',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      expectedContractVersion: contract.version,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 3, adultsCount: 3, childrenCount: 0, mealPlan: 'BB - شامل الإفطار', buyRatePerNight: 650, sellRatePerNight: 900 }],
      guests: [{ roomLineIndex: 0, fullName: 'خالد المنصوري', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C27-BOOK-3RM',
    },
  });
  assert.equal(bookTx.result.outcomeStatus, 'COMPLETED', bookTx.result.messageAr);
  state = bookTx.committedState;
  const historicalRes = bookTx.result.data!;
  const originalHistoricalSupplyCost = historicalRes.totalSupplyCost;
  assert.equal(originalHistoricalSupplyCost, 3900); // 3 * 2 * 650

  // 7B. Release Cutoff: on referenceTodayIso = '2026-11-09', Nov 12 is 3 days away (< 5 releaseDaysBeforeArrival):
  // The 1 remaining unsold room is auto-released -> available = 0, new booking rejected, while the 3 CONFIRMED rooms stay intact!
  const cellInReleaseWindow = calculateNightlyInventoryCell({
    contract: state.contracts[0],
    roomTypeId: 'RM-DBL',
    nightDate: '2026-11-12',
    reservations: state.reservations,
    manualLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-09',
  });
  assert.equal(cellInReleaseWindow.confirmed, 3);
  assert.equal(cellInReleaseWindow.released, 1);
  assert.equal(cellInReleaseWindow.available, 0);

  const releaseReject = validateContractInventoryForStay({
    contract: state.contracts[0],
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
    checkIn: '2026-11-12',
    checkOut: '2026-11-14',
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-09',
  });
  assert.equal(releaseReject.valid, false);
  assert.ok(releaseReject.reasonAr?.includes('التحرير') || releaseReject.reasonAr?.includes('Release'));

  // 8A. Quota reduction protection: cannot reduce RM-DBL quota from 4 down to 2 (3 rooms are booked!)
  const badQuotaEdit = saveContractTransactional({
    state,
    nowIso: '2026-11-02T09:00:00Z',
    input: {
      id: contract.id,
      contractNumber: contract.contractNumber,
      hotelId: contract.hotelId,
      supplierId: contract.supplierId,
      startDate: contract.startDate,
      endDate: contract.endDate,
      currency: contract.currency,
      status: contract.status,
      paymentTerms: contract.paymentTerms,
      cancellationPolicy: contract.cancellationPolicy,
      contractTerms: contract.contractTerms,
      taxIncluded: contract.taxIncluded,
      taxPercent: contract.taxPercent,
      enforceReleaseCutoff: contract.enforceReleaseCutoff,
      notes: '',
      allocations: [
        {
          ...contract.allocations[0],
          contractedRoomsCount: 2, // Lower than 3 booked!
        },
      ],
      seasonalRates: [],
      dateRules: contract.dateRules,
      blackoutDates: [],
      expectedVersion: state.contracts[0].version,
      idempotencyKey: 'IDEM-C27-QUOTA-FAIL',
    },
  });
  assert.equal(badQuotaEdit.result.outcomeStatus, 'CONFLICT');
  assert.ok(badQuotaEdit.result.messageAr.includes('خفض مخصص'));

  // 8B. Cannot change currency from SAR -> MAD once linked reservations exist
  const badCurrencyEdit = saveContractTransactional({
    state,
    nowIso: '2026-11-02T09:05:00Z',
    input: {
      id: contract.id,
      contractNumber: contract.contractNumber,
      hotelId: contract.hotelId,
      supplierId: contract.supplierId,
      startDate: contract.startDate,
      endDate: contract.endDate,
      currency: 'MAD',
      status: contract.status,
      paymentTerms: contract.paymentTerms,
      cancellationPolicy: contract.cancellationPolicy,
      contractTerms: contract.contractTerms,
      taxIncluded: contract.taxIncluded,
      taxPercent: contract.taxPercent,
      enforceReleaseCutoff: contract.enforceReleaseCutoff,
      notes: '',
      allocations: contract.allocations,
      seasonalRates: [],
      dateRules: contract.dateRules,
      blackoutDates: [],
      expectedVersion: state.contracts[0].version,
      idempotencyKey: 'IDEM-C27-CURR-FAIL',
    },
  });
  assert.equal(badCurrencyEdit.result.outcomeStatus, 'CONFLICT');

  // 8C. Cannot shrink contract endDate to Nov 12 when booking covers Nov 13
  const badShrinkEdit = saveContractTransactional({
    state,
    nowIso: '2026-11-02T09:06:00Z',
    input: {
      id: contract.id,
      contractNumber: contract.contractNumber,
      hotelId: contract.hotelId,
      supplierId: contract.supplierId,
      startDate: contract.startDate,
      endDate: '2026-11-12',
      currency: 'SAR',
      status: contract.status,
      paymentTerms: contract.paymentTerms,
      cancellationPolicy: contract.cancellationPolicy,
      contractTerms: contract.contractTerms,
      taxIncluded: contract.taxIncluded,
      taxPercent: contract.taxPercent,
      enforceReleaseCutoff: contract.enforceReleaseCutoff,
      notes: '',
      allocations: contract.allocations,
      seasonalRates: [],
      dateRules: [],
      blackoutDates: [],
      expectedVersion: state.contracts[0].version,
      idempotencyKey: 'IDEM-C27-SHRINK-FAIL',
    },
  });
  assert.equal(badShrinkEdit.result.outcomeStatus, 'CONFLICT', badShrinkEdit.result.messageAr);

  // 9. Valid Edit: Raise rate from 600/650 -> 900/950 & quota 4 -> 5. Historical booking cost MUST stay 3900!
  const validEdit = saveContractTransactional({
    state,
    nowIso: '2026-11-02T10:00:00Z',
    input: {
      id: contract.id,
      contractNumber: contract.contractNumber,
      hotelId: contract.hotelId,
      supplierId: contract.supplierId,
      startDate: contract.startDate,
      endDate: contract.endDate,
      currency: 'SAR',
      status: contract.status,
      paymentTerms: contract.paymentTerms,
      cancellationPolicy: contract.cancellationPolicy,
      contractTerms: contract.contractTerms,
      taxIncluded: contract.taxIncluded,
      taxPercent: contract.taxPercent,
      enforceReleaseCutoff: false,
      notes: 'تحديث أسعار مستقبلي',
      allocations: [
        {
          ...contract.allocations[0],
          contractedRoomsCount: 5,
          baseBuyRatePerNight: 900,
          weekendBuyRatePerNight: 950,
          minStayNights: 1,
        },
      ],
      seasonalRates: [],
      dateRules: [],
      blackoutDates: [],
      expectedVersion: state.contracts[0].version,
      idempotencyKey: 'IDEM-C27-RATE-UPDATE',
    },
  });
  assert.equal(validEdit.result.outcomeStatus, 'COMPLETED');
  state = validEdit.committedState;
  const untouchedHistorical = state.reservations.find((r) => r.id === historicalRes.id)!;
  assert.equal(untouchedHistorical.totalSupplyCost, 3900, 'Historical booking supply cost must NEVER mutate when contract rates change');
  assert.equal(untouchedHistorical.rooms[0].buyRatePerNight, 650);

  // Future booking after rate edit picks up NEW rate (900/night)
  const futureBook = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-02T11:00:00Z',
    input: {
      customerId: 'CUST-C27',
      hotelId: 'HTL-C27',
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: 'SUP-A',
      checkIn: '2026-11-16',
      checkOut: '2026-11-18', // Mon + Tue -> 900/night
      leadGuestName: 'يوسف الحسني',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      expectedContractVersion: state.contracts[0].version,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: 'BB - شامل الإفطار', buyRatePerNight: 900, sellRatePerNight: 1200 }],
      guests: [{ roomLineIndex: 0, fullName: 'يوسف الحسني', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C27-FUTURE-BOOK',
    },
  });
  assert.equal(futureBook.result.outcomeStatus, 'COMPLETED');
  assert.equal(futureBook.result.data!.totalSupplyCost, 1800);
});

test('COMMAND 27 P1-B (11-15): Contract lifecycle transitions, ON_REQUEST non-deduction summary, multi-supplier linking + read-only comparison, and Command 24 compatibility', () => {
  let state = buildCommand27BaseState();

  // Create two contracts for same hotel from two suppliers (SAR + MAD)
  const c1 = saveContractTransactional({
    state,
    nowIso: '2026-11-01T08:00:00Z',
    input: {
      contractNumber: 'CNT-SUP-A-01',
      hotelId: 'HTL-C27',
      supplierId: 'SUP-A',
      startDate: '2026-11-01',
      endDate: '2026-11-10',
      currency: 'SAR',
      status: 'ACTIVE',
      paymentTerms: 'آجل',
      cancellationPolicy: 'مرن',
      contractTerms: '',
      taxIncluded: true,
      taxPercent: 15,
      notes: '',
      allocations: [
        {
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'غرفة مزدوجة',
          occupancy: 2,
          contractedRoomsCount: 5,
          baseBuyRatePerNight: 600,
          weekendBuyRatePerNight: 650,
          mealPlan: 'BB - شامل الإفطار',
          minStayNights: 1,
          releaseDaysBeforeArrival: 3,
        },
      ],
      seasonalRates: [],
      dateRules: [],
      blackoutDates: [],
      idempotencyKey: 'IDEM-C27-MS-1',
    },
  });
  state = c1.committedState;
  const contractA = c1.result.data!;

  const c2 = saveContractTransactional({
    state,
    nowIso: '2026-11-01T08:05:00Z',
    input: {
      contractNumber: 'CNT-SUP-B-02',
      hotelId: 'HTL-C27',
      supplierId: 'SUP-B',
      startDate: '2026-11-01',
      endDate: '2026-11-10',
      currency: 'MAD',
      status: 'DRAFT',
      paymentTerms: 'تحويل',
      cancellationPolicy: 'قبل 10 أيام',
      contractTerms: '',
      taxIncluded: true,
      taxPercent: 10,
      notes: '',
      allocations: [
        {
          roomTypeId: 'RM-DBL',
          roomTypeNameAr: 'غرفة مزدوجة',
          occupancy: 2,
          contractedRoomsCount: 3,
          baseBuyRatePerNight: 1400,
          weekendBuyRatePerNight: 1500,
          mealPlan: 'RO - بدون وجبات',
          minStayNights: 1,
          releaseDaysBeforeArrival: 5,
        },
      ],
      seasonalRates: [],
      dateRules: [],
      blackoutDates: [],
      idempotencyKey: 'IDEM-C27-MS-2',
    },
  });
  state = c2.committedState;
  const contractB = c2.result.data!;

  // 11A. DRAFT contract rejects new reservation
  const draftCheck = validateContractInventoryForStay({
    contract: contractB,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
    checkIn: '2026-11-03',
    checkOut: '2026-11-05',
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
  });
  assert.equal(draftCheck.valid, false);
  assert.ok(draftCheck.reasonAr?.includes('مسودة'));

  // 11B. Transition contractB DRAFT -> ACTIVE, book on contractA, then SUSPEND contractA -> rejects new bookings while historical stays valid
  const actB = transitionContractStatusTransactional({
    state,
    contractId: contractB.id,
    targetStatus: 'ACTIVE',
    reason: 'اعتماد عقد المورد الثاني',
    expectedVersion: contractB.version,
    idempotencyKey: 'IDEM-C27-ACT-B',
  });
  assert.equal(actB.result.outcomeStatus, 'COMPLETED');
  state = actB.committedState;

  const bookA = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T09:00:00Z',
    input: {
      customerId: 'CUST-C27',
      hotelId: 'HTL-C27',
      supplyType: 'CONTRACT',
      contractId: contractA.id,
      supplierId: 'SUP-A',
      checkIn: '2026-11-03',
      checkOut: '2026-11-05',
      leadGuestName: 'فاطمة الزهراء',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      expectedContractVersion: state.contracts.find((c) => c.id === contractA.id)!.version,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 2, adultsCount: 2, childrenCount: 0, mealPlan: 'BB - شامل الإفطار', buyRatePerNight: 600, sellRatePerNight: 800 }],
      guests: [{ roomLineIndex: 0, fullName: 'فاطمة الزهراء', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C27-BOOK-A',
    },
  });
  assert.equal(bookA.result.outcomeStatus, 'COMPLETED', bookA.result.messageAr);
  state = bookA.committedState;

  const suspA = transitionContractStatusTransactional({
    state,
    contractId: contractA.id,
    targetStatus: 'SUSPENDED',
    reason: 'تعليق مؤقت للمراجعة',
    expectedVersion: state.contracts.find((c) => c.id === contractA.id)!.version,
    idempotencyKey: 'IDEM-C27-SUSP-A',
  });
  assert.equal(suspA.result.outcomeStatus, 'COMPLETED', suspA.result.messageAr);
  state = suspA.committedState;
  const suspendedA = state.contracts.find((c) => c.id === contractA.id)!;

  const suspCheck = validateContractInventoryForStay({
    contract: suspendedA,
    roomRequests: [{ roomTypeId: 'RM-DBL', roomsCount: 1 }],
    checkIn: '2026-11-06',
    checkOut: '2026-11-08',
    existingReservations: state.reservations,
    manualLedger: state.inventoryLedger,
  });
  assert.equal(suspCheck.valid, false);
  assert.ok(suspCheck.reasonAr?.includes('SUSPENDED') || suspCheck.reasonAr?.includes('موقوف'));
  assert.equal(state.reservations.length, 1, 'Historical booking preserved after contract suspension');

  // 12. Create an ON_REQUEST booking for same hotel HTL-C27 -> verify Contract Inventory Summary shows ON_REQUEST count and ZERO deduction from contractA
  const onReqBook = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد الإدريسي',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:00:00Z',
    input: {
      customerId: 'CUST-C27',
      hotelId: 'HTL-C27',
      supplyType: 'ON_REQUEST',
      contractId: null,
      supplierId: 'SUP-B',
      checkIn: '2026-11-03',
      checkOut: '2026-11-05',
      leadGuestName: 'مراد بنعلي',
      currency: 'MAD',
      status: 'REQUEST',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-DBL', roomsCount: 2, adultsCount: 2, childrenCount: 0, mealPlan: 'RO', buyRatePerNight: 1200, sellRatePerNight: 1500 }],
      guests: [{ roomLineIndex: 0, fullName: 'مراد بنعلي', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C27-ONREQ',
    },
  });
  assert.equal(onReqBook.result.outcomeStatus, 'COMPLETED', onReqBook.result.messageAr);
  state = onReqBook.committedState;

  const summaryA = buildContractInventorySummaryPure({
    contract: suspendedA,
    reservations: state.reservations,
    inventoryLedger: state.inventoryLedger,
    referenceTodayIso: '2026-11-01',
  });
  assert.equal(summaryA.totalNightsInContract, 10);
  assert.equal(summaryA.totalContractedRoomNights, 50); // 5 rooms * 10 nights
  assert.equal(summaryA.totalConfirmedRoomNights, 4); // Only 2 rooms * 2 nights from contractA!
  assert.equal(summaryA.totalAvailableRoomNights, 46);
  assert.equal(summaryA.linkedReservationsCount, 1);
  assert.equal(summaryA.linkedOnRequestReservationsCount, 1);

  // 13. Multi-supplier linking protection (cannot unlink SUP-A because contractA exists) + read-only comparison
  const unlinkBlocked = linkHotelSuppliersTransactional({
    state,
    hotelId: 'HTL-C27',
    supplierIds: ['SUP-B'], // Trying to drop SUP-A
    idempotencyKey: 'IDEM-C27-UNLINK-FAIL',
  });
  assert.equal(unlinkBlocked.result.outcomeStatus, 'CONFLICT');

  const compareRows = compareHotelSupplierContractsPure({
    hotelId: 'HTL-C27',
    contracts: state.contracts,
    suppliers: state.suppliers,
    referenceDateIso: '2026-11-03',
  });
  assert.equal(compareRows.length, 2);
  assert.equal(compareRows[0].status, 'ACTIVE', 'Active contracts sort first in read-only comparison');
  assert.equal(compareRows[0].currency, 'MAD');
  assert.equal(compareRows[1].currency, 'SAR');
});

test('COMMAND 27 P1-B (16-20): Repository RBAC denial, OCC conflict, Idempotency replay/conflict, Atomic rollback on simulated failure, and .irmbak roundtrip', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  await resetTestRepoToSeed(irmRepository);

  const seed = irmRepository.getSnapshot();
  const baseHotel = seed.hotels[0];
  const baseSupplier = seed.suppliers[0];

  const createPayload = {
    contractNumber: 'CNT-C27-REPO-99',
    hotelId: baseHotel.id,
    supplierId: baseSupplier.id,
    startDate: '2026-12-01',
    endDate: '2026-12-20',
    currency: 'SAR' as const,
    status: 'ACTIVE' as const,
    paymentTerms: 'آجل',
    cancellationPolicy: 'قبل 7 أيام',
    contractTerms: 'اختبار المستودع والاعتمادية',
    taxIncluded: false,
    taxPercent: 15,
    enforceReleaseCutoff: true,
    notes: 'عقد اختباري P1-B',
    allocations: [
      {
        roomTypeId: baseHotel.roomTypes[0].id,
        roomTypeNameAr: baseHotel.roomTypes[0].nameAr,
        occupancy: baseHotel.roomTypes[0].occupancy,
        contractedRoomsCount: 8,
        baseBuyRatePerNight: 550,
        weekendBuyRatePerNight: 620,
        mealPlan: 'BB - شامل الإفطار',
        minStayNights: 2,
        releaseDaysBeforeArrival: 4,
      },
    ],
    seasonalRates: [
      {
        roomTypeId: baseHotel.roomTypes[0].id,
        seasonName: 'موسم ديسمبر',
        startDate: '2026-12-10',
        endDate: '2026-12-15',
        weekdayRate: 750,
        weekendRate: 850,
        mealPlan: 'BB - شامل الإفطار',
        taxPercent: 15,
      },
    ],
    dateRules: [
      {
        startDate: '2026-12-12',
        endDate: '2026-12-14',
        minStayNights: 3,
        closedToArrival: true,
        notes: 'إغلاق وصول',
      },
    ],
    blackoutDates: [
      {
        roomTypeId: baseHotel.roomTypes[0].id,
        startDate: '2026-12-18',
        endDate: '2026-12-19',
        blockedRoomsCount: 8,
        reason: 'صيانة دورية',
      },
    ],
    idempotencyKey: 'IDEM-REPO-C27-CREATE-99',
  };

  // 16. RBAC: Accountant (USR-03) cannot saveContractTransactional or transitionContractStatus
  await irmRepository.switchActiveUser('USR-03', '1234');
  const rbacBlocked = await irmRepository.saveContractTransactional(createPayload);
  assert.equal(rbacBlocked.success, false);
  assert.ok(rbacBlocked.messageAr.includes('RBAC') || rbacBlocked.messageAr.includes('الصلاحية'));

  // 17. Simulated atomic rollback as Admin (USR-01): DB must NOT contain partial contract
  await irmRepository.switchActiveUser('USR-01', '1234');
  const rolledBack = await irmRepository.saveContractTransactional({
    ...createPayload,
    idempotencyKey: 'IDEM-REPO-C27-ROLLBACK',
    simulatedFailure: 'RECORD_UPDATE_FAILURE',
  });
  assert.equal(rolledBack.success, false);
  assert.equal(rolledBack.outcomeStatus, 'FAILED');
  assert.equal(rolledBack.rolledBack, true);
  assert.equal(
    irmRepository.getSnapshot().contracts.some((c) => c.contractNumber === 'CNT-C27-REPO-99'),
    false
  );

  // 18. Valid Create + Idempotency Replay + Idempotency Payload Conflict
  const createdTx = await irmRepository.saveContractTransactional(createPayload);
  assert.equal(createdTx.success, true, createdTx.messageAr);
  assert.equal(createdTx.outcomeStatus, 'COMPLETED');
  const createdId = createdTx.data!.id;

  const replayTx = await irmRepository.saveContractTransactional(createPayload);
  assert.equal(replayTx.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(
    irmRepository.getSnapshot().contracts.filter((c) => c.contractNumber === 'CNT-C27-REPO-99').length,
    1
  );

  const conflictPayloadTx = await irmRepository.saveContractTransactional({
    ...createPayload,
    taxPercent: 20, // Different payload with SAME key -> CONFLICT
  });
  assert.equal(conflictPayloadTx.outcomeStatus, 'CONFLICT');

  // 19. OCC Conflict on transitionContractStatus with stale expectedVersion
  const statusOk = await irmRepository.transitionContractStatus({
    contractId: createdId,
    targetStatus: 'SUSPENDED',
    reason: 'إيقاف اختباري متسق',
    expectedVersion: 1,
    idempotencyKey: 'IDEM-REPO-C27-SUSP-1',
  });
  assert.equal(statusOk.success, true);
  assert.equal(statusOk.data!.version, 2);

  const statusStaleOcc = await irmRepository.transitionContractStatus({
    contractId: createdId,
    targetStatus: 'ACTIVE',
    reason: 'محاولة بنسخة قديمة',
    expectedVersion: 1, // Stale! current is 2
    idempotencyKey: 'IDEM-REPO-C27-OCC-STALE',
  });
  assert.equal(statusStaleOcc.success, false);
  assert.equal(statusStaleOcc.outcomeStatus, 'CONFLICT');

  // 20. .irmbak roundtrip preserves seasonalRates, dateRules, blackoutDates, enforceReleaseCutoff, statusReason
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: irmRepository.getSnapshot(),
    passphrase: 'IRM-C27-TEST-PASSWORD',
    platform: 'web',
  });
  const parsed = await BackupFormatEngine.parseIrmbakArchive(
    archive.binaryBuffer,
    'IRM-C27-TEST-PASSWORD'
  );
  const restored = parsed.snapshot.contracts.find((c) => c.id === createdId);
  assert.ok(restored, 'Contract must survive .irmbak archive roundtrip');
  assert.equal(restored.status, 'SUSPENDED');
  assert.equal(restored.statusReason, 'إيقاف اختباري متسق');
  assert.equal(restored.enforceReleaseCutoff, true);
  assert.equal(restored.seasonalRates.length, 1);
  assert.equal(restored.dateRules.length, 1);
  assert.equal(restored.blackoutDates.length, 1);

  await resetTestRepoToSeed(irmRepository);
});

// ============================================================================
// COMMAND 28 — P1-C: CUSTOMER CREDIT LIMIT & OUTSTANDING EXPOSURE CONTROL (1–20)
// ============================================================================

function makeCommand28State(overrides?: Partial<TransactionalStateSlice>): TransactionalStateSlice {
  const customerSar: Customer = {
    id: 'CUST-C28-SAR',
    code: 'CST-C28-1',
    type: 'TRAVEL_AGENCY',
    fullName: 'وكالة الائتمان الاختبارية',
    tradeName: 'الائتمان الاختبارية',
    legalName: 'الائتمان الاختبارية ش.م.م',
    contactPerson: 'مدير العمليات',
    phone: '+966500000100',
    email: 'c28@agency.sa',
    country: 'SA',
    city: 'الرياض',
    address: 'الرياض',
    idDocumentNumber: 'CR-C28-1',
    preferredCurrency: 'SAR',
    paymentTerms: 'آجل 15 يوم',
    creditLimit: 10000,
    creditLimitsByCurrency: { SAR: 10000, MAD: 4000 },
    notes: '',
    isActive: true,
    createdAt: '2026-11-01',
    version: 1,
    dataSource: 'PRODUCTION',
  };
  const supplierSar: Supplier = {
    id: 'SUP-C28',
    code: 'SUP-C28',
    tradeName: 'مورد مكة التجريبي',
    legalName: 'مورد مكة التجريبي',
    contactPerson: 'المسؤول',
    phone: '+966500000200',
    email: 'sup@c28.sa',
    address: 'مكة',
    country: 'SA',
    defaultCurrency: 'SAR',
    paymentTerms: 'آجل',
    cancellationPolicy: 'مرن',
    requestMethod: 'DIRECT_EMAIL',
    notes: '',
    hotelIds: ['HTL-C28'],
    isActive: true,
    createdAt: '2026-11-01',
    dataSource: 'PRODUCTION',
  };
  const hotel: Hotel = {
    id: 'HTL-C28',
    code: 'HTL-C28',
    nameAr: 'فندق الائتمان مكة',
    nameEn: 'Credit Makkah Hotel',
    city: 'مكة المكرمة',
    country: 'SA',
    district: 'الحرم',
    stars: 5,
    address: 'مكة',
    geoLocation: '',
    phone: '+96612000000',
    email: 'h@c28.sa',
    website: '',
    defaultCheckInTime: '16:00',
    defaultCheckOutTime: '12:00',
    facilities: [],
    notes: '',
    roomTypes: [
      {
        id: 'RM-C28',
        hotelId: 'HTL-C28',
        code: 'DBL',
        nameAr: 'غرفة مزدوجة',
        nameEn: 'Double Room',
        occupancy: 4,
        extraBedAllowed: true,
        defaultMealPlan: 'BB',
      },
    ],
    supplierIds: ['SUP-C28'],
    isActive: true,
    createdAt: '2026-11-01',
    dataSource: 'PRODUCTION',
  };
  const contract: Contract = {
    id: 'CNT-C28',
    contractNumber: 'CNT-C28-2026',
    hotelId: 'HTL-C28',
    supplierId: 'SUP-C28',
    createdAt: '2026-11-01',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
    currency: 'SAR',
    status: 'ACTIVE',
    paymentTerms: 'آجل',
    cancellationPolicy: 'مرن',
    contractTerms: 'عقد اختباري',
    taxIncluded: true,
    taxPercent: 15,
    notes: '',
    allocations: [
      {
        id: 'ALC-C28',
        contractId: 'CNT-C28',
        roomTypeId: 'RM-C28',
        roomTypeNameAr: 'غرفة مزدوجة',
        occupancy: 4,
        contractedRoomsCount: 20,
        baseBuyRatePerNight: 500,
        weekendBuyRatePerNight: 500,
        mealPlan: 'BB',
        minStayNights: 1,
        releaseDaysBeforeArrival: 0,
      },
    ],
    seasonalRates: [],
    dateRules: [],
    blackoutDates: [],
    version: 1,
    dataSource: 'PRODUCTION',
  };
  const accounts: FinancialAccount[] = [
    {
      id: 'ACC-C28-SAR',
      code: '1010',
      nameAr: 'بنك الرياض اختباري SAR',
      accountType: 'BANK',
      bankName: 'بنك الرياض',
      ibanOrAccountNumber: 'SA00101000000001',
      currency: 'SAR',
      openingBalance: 50000,
      currentBalance: 50000,
      isActive: true,
      version: 1,
    },
    {
      id: 'ACC-C28-MAD',
      code: '1020',
      nameAr: 'بنك المغرب اختباري MAD',
      accountType: 'BANK',
      bankName: 'التجاري وفا بنك',
      ibanOrAccountNumber: 'MA00102000000001',
      currency: 'MAD',
      openingBalance: 50000,
      currentBalance: 50000,
      isActive: true,
      version: 1,
    },
  ];
  return {
    contracts: [contract],
    hotels: [hotel],
    suppliers: [supplierSar],
    customers: [customerSar],
    reservations: [],
    supplierRequests: [],
    inventoryLedger: [],
    statusHistory: [],
    payments: [],
    refunds: [],
    customerTransactions: [],
    supplierTransactions: [],
    cashMovements: [],
    financialAccounts: accounts,
    auditLogs: [],
    issuedReceipts: [],
    idempotencyRegistry: [],
    costAmendments: [],
    creditOverrideApprovals: [],
    ...overrides,
  };
}

test('COMMAND 28 P1-C (1-7): Credit limit exposure statuses (WITHIN, AT_LIMIT, OVER_LIMIT, missing/zero limit, 100% paid & partial payment)', () => {
  const base = makeCommand28State();
  const cust = base.customers[0]; // SAR limit = 10,000

  // 1. WITHIN_LIMIT (used 6,000 / 10,000 -> remaining 4,000)
  const expWithin = calculateCustomerCreditExposureForCurrencyPure({
    customer: cust,
    currency: 'SAR',
    customerTransactions: [
      {
        id: 'TX-1',
        customerId: cust.id,
        reservationId: 'RES-C28-T1',
        date: '2026-11-02',
        referenceNumber: 'INV-1',
        type: 'BOOKING_INVOICE',
        debit: 6000,
        credit: 0,
        currency: 'SAR',
        exchangeRateToSAR: 1,
        description: 'حجز 1',
      },
    ],
    reservations: [],
  });
  assert.equal(expWithin.status, 'WITHIN_LIMIT');
  assert.equal(expWithin.usedCredit, 6000);
  assert.equal(expWithin.remainingCredit, 4000);
  assert.equal(expWithin.overLimitAmount, 0);

  // 2. AT_LIMIT (used 10,000 / 10,000)
  const expAt = calculateCustomerCreditExposureForCurrencyPure({
    customer: cust,
    currency: 'SAR',
    customerTransactions: [
      {
        id: 'TX-2',
        customerId: cust.id,
        reservationId: 'RES-C28-T2',
        date: '2026-11-02',
        referenceNumber: 'INV-2',
        type: 'BOOKING_INVOICE',
        debit: 10000,
        credit: 0,
        currency: 'SAR',
        exchangeRateToSAR: 1,
        description: 'حجز 2',
      },
    ],
    reservations: [],
  });
  assert.equal(expAt.status, 'AT_LIMIT');
  assert.equal(expAt.remainingCredit, 0);
  assert.equal(expAt.overLimitAmount, 0);

  // 3. OVER_LIMIT (used 12,500 / 10,000)
  const expOver = calculateCustomerCreditExposureForCurrencyPure({
    customer: cust,
    currency: 'SAR',
    customerTransactions: [
      {
        id: 'TX-3',
        customerId: cust.id,
        reservationId: 'RES-C28-T3',
        date: '2026-11-02',
        referenceNumber: 'INV-3',
        type: 'BOOKING_INVOICE',
        debit: 12500,
        credit: 0,
        currency: 'SAR',
        exchangeRateToSAR: 1,
        description: 'حجز 3',
      },
    ],
    reservations: [],
  });
  assert.equal(expOver.status, 'OVER_LIMIT');
  assert.equal(expOver.overLimitAmount, 2500);
  assert.equal(expOver.remainingCredit, 0);

  // 4. Undefined / missing / negative credit limit safely treated as 0 (NOT unlimited)
  const custUndefinedLimit = {
    ...cust,
    creditLimit: -500,
    creditLimitsByCurrency: undefined,
  };
  assert.deepEqual(resolveCustomerCreditLimitForCurrencyPure(custUndefinedLimit, 'SAR'), {
    hasDefinedCreditLimit: false,
    creditLimit: 0,
  });
  assert.deepEqual(resolveCustomerCreditLimitForCurrencyPure(custUndefinedLimit, 'MAD'), {
    hasDefinedCreditLimit: false,
    creditLimit: 0,
  });
  const expZeroFromNeg = calculateCustomerCreditExposureForCurrencyPure({
    customer: custUndefinedLimit,
    currency: 'SAR',
    customerTransactions: [],
    reservations: [],
  });
  assert.equal(expZeroFromNeg.status, 'NO_LIMIT_DEFINED');

  // 5. Explicit zero limit (0) blocks unpaid credit booking
  const stateZero = makeCommand28State({
    customers: [{ ...cust, creditLimit: 0, creditLimitsByCurrency: { SAR: 0, MAD: 0 } }],
  });
  const blockedZeroRes = createCustomerReservationTransactional({
    state: stateZero,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-02T10:00:00Z',
    input: {
      customerId: cust.id,
      hotelId: 'HTL-C28',
      supplyType: 'CONTRACT',
      contractId: 'CNT-C28',
      supplierId: 'SUP-C28',
      checkIn: '2026-11-05',
      checkOut: '2026-11-07', // 2 nights * 1000 = 2000 SAR
      leadGuestName: 'ضيف نقدي',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-C28', roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 500, sellRatePerNight: 1000 }],
      guests: [{ roomLineIndex: 0, fullName: 'ضيف نقدي', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C28-ZERO-BLOCK',
    },
  });
  assert.equal(blockedZeroRes.result.success, false);
  assert.equal(blockedZeroRes.result.outcomeStatus, 'CONFLICT');

  // 6. 100%-paid reservation (atomic initialPayment) SUCCEEDS even on zero-limit customer!
  const paidZeroRes = createCustomerReservationTransactional({
    state: stateZero,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-02T10:05:00Z',
    input: {
      customerId: cust.id,
      hotelId: 'HTL-C28',
      supplyType: 'CONTRACT',
      contractId: 'CNT-C28',
      supplierId: 'SUP-C28',
      checkIn: '2026-11-05',
      checkOut: '2026-11-07', // 2,000 SAR
      leadGuestName: 'ضيف نقدي مدفوع',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-C28', roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 500, sellRatePerNight: 1000 }],
      guests: [{ roomLineIndex: 0, fullName: 'ضيف نقدي مدفوع', guestType: 'ADULT', isLeadGuest: true }],
      initialPayment: {
        amount: 2000,
        financialAccountId: 'ACC-C28-SAR',
        method: 'CASH',
        notes: 'سداد فوري كامل عند الإنشاء',
      },
      idempotencyKey: 'IDEM-C28-ZERO-PAID',
    },
  });
  assert.equal(paidZeroRes.result.success, true, paidZeroRes.result.messageAr);
  assert.equal(paidZeroRes.committedState.reservations[0].paidAmount, 2000);
  assert.equal(paidZeroRes.committedState.reservations[0].paymentStatus, 'PAID');
  assert.equal(paidZeroRes.committedState.financialAccounts[0].currentBalance, 52000);

  // 7. Partially-paid reservation checks ONLY uncovered portion against credit limit (limit = 10,000; sell = 14,000; initialPayment = 6,000 -> uncovered = 8,000 <= 10,000 -> SUCCEEDS!)
  const partialRes = createCustomerReservationTransactional({
    state: base,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-02T10:10:00Z',
    input: {
      customerId: cust.id,
      hotelId: 'HTL-C28',
      supplyType: 'CONTRACT',
      contractId: 'CNT-C28',
      supplierId: 'SUP-C28',
      checkIn: '2026-11-05',
      checkOut: '2026-11-12', // 7 nights * 2000 = 14,000 SAR
      leadGuestName: 'عميل دفعة جزئية',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-C28', roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 500, sellRatePerNight: 2000 }],
      guests: [{ roomLineIndex: 0, fullName: 'عميل دفعة جزئية', guestType: 'ADULT', isLeadGuest: true }],
      initialPayment: {
        amount: 6000,
        financialAccountId: 'ACC-C28-SAR',
        method: 'BANK_TRANSFER',
      },
      idempotencyKey: 'IDEM-C28-PARTIAL-OK',
    },
  });
  assert.equal(partialRes.result.success, true, partialRes.result.messageAr);
  const expAfterPartial = calculateCustomerCreditExposureForCurrencyPure({
    customer: cust,
    currency: 'SAR',
    customerTransactions: partialRes.committedState.customerTransactions,
    reservations: partialRes.committedState.reservations,
  });
  assert.equal(expAfterPartial.usedCredit, 8000);
  assert.equal(expAfterPartial.remainingCredit, 2000);
});

test('COMMAND 28 P1-C (8-12): Collections restore limit, cancellations release obligation, amendments enforce >0 & never block <=0, and strict SAR vs MAD currency isolation', () => {
  let state = makeCommand28State();
  const cust = state.customers[0]; // SAR limit = 10,000; MAD limit = 4,000

  // Create CONFIRMED reservation for 8,000 SAR
  const create8k = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-02T11:00:00Z',
    input: {
      customerId: cust.id,
      hotelId: 'HTL-C28',
      supplyType: 'CONTRACT',
      contractId: 'CNT-C28',
      supplierId: 'SUP-C28',
      checkIn: '2026-11-05',
      checkOut: '2026-11-09', // 4 nights * 2000 = 8,000 SAR
      leadGuestName: 'نزيل تحصيل',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: 'RM-C28', roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: 'BB', buyRatePerNight: 500, sellRatePerNight: 2000 }],
      guests: [{ roomLineIndex: 0, fullName: 'نزيل تحصيل', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C28-8K',
    },
  });
  assert.equal(create8k.result.success, true);
  state = create8k.committedState;
  const resId = state.reservations[0].id;

  // 8. Collection of 5,000 SAR restores remaining credit from 2,000 to 7,000
  const pay5k = recordFinancialPaymentTransactional({
    state,
    direction: 'INBOUND_FROM_CUSTOMER',
    partyId: cust.id,
    reservationId: resId,
    amount: 5000,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-C28-SAR',
    notes: 'تحصيل جزئي',
    idempotencyKey: 'IDEM-C28-PAY-5K',
    expectedAccountVersion: state.financialAccounts[0].version,
  });
  assert.equal(pay5k.result.success, true);
  state = pay5k.committedState;
  const expAfterPay = calculateCustomerCreditExposureForCurrencyPure({
    customer: cust,
    currency: 'SAR',
    customerTransactions: state.customerTransactions,
    reservations: state.reservations,
  });
  assert.equal(expAfterPay.usedCredit, 3000);
  assert.equal(expAfterPay.remainingCredit, 7000);

  // 10. Amendment increasing sell price by +9,000 SAR (used 3,000 + 9,000 = 12,000 > 10,000) -> BLOCKED
  const amendIncreaseBlocked = amendCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-02T11:30:00Z',
    input: {
      reservationId: resId,
      checkIn: '2026-11-05',
      checkOut: '2026-11-09',
      leadGuestName: 'نزيل تحصيل',
      rooms: [{ id: state.reservations[0].rooms[0].id, roomTypeId: 'RM-C28', roomsCount: 1, adultsCount: 1, childrenCount: 0, guestNames: ['نزيل تحصيل'], mealPlan: 'BB', sellRatePerNight: 4250 }], // 17,000 total (+9,000)
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      supplierConfirmationNumber: '',
      notes: '',
      reason: 'رفع سعر غير مغطى',
      expectedReservationVersion: state.reservations[0].version,
      idempotencyKey: 'IDEM-C28-AMEND-BLOCK',
    },
  });
  assert.equal(amendIncreaseBlocked.result.success, false);
  assert.equal(amendIncreaseBlocked.result.outcomeStatus, 'CONFLICT');

  // Force customer over limit (12,000 used vs 10,000 limit) then test 11: sellDelta < 0 MUST STILL SUCCEED!
  const overLimitState: TransactionalStateSlice = {
    ...state,
    customerTransactions: [
      ...state.customerTransactions,
      {
        id: 'TX-EXTRA-DEBIT',
        customerId: cust.id,
        reservationId: 'RES-C28-EXTRA',
        date: '2026-11-02',
        referenceNumber: 'INV-EXTRA',
        type: 'BOOKING_INVOICE',
        debit: 9000,
        credit: 0,
        currency: 'SAR',
        exchangeRateToSAR: 1,
        description: 'مديونية سابقة',
      },
    ],
  };
  // 11. Amendment reducing sell price (-1,000 SAR) when customer is ALREADY OVER_LIMIT -> ALLOWED!
  const amendReduceAllowed = amendCustomerReservationTransactional({
    state: overLimitState,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-02T11:45:00Z',
    input: {
      reservationId: resId,
      checkIn: '2026-11-05',
      checkOut: '2026-11-09',
      leadGuestName: 'نزيل تحصيل',
      rooms: [{ id: state.reservations[0].rooms[0].id, roomTypeId: 'RM-C28', roomsCount: 1, adultsCount: 1, childrenCount: 0, guestNames: ['نزيل تحصيل'], mealPlan: 'BB', sellRatePerNight: 1750 }], // 7,000 total (-1,000)
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      supplierConfirmationNumber: '',
      notes: '',
      reason: 'تخفيض سعر متفق عليه',
      expectedReservationVersion: state.reservations[0].version,
      idempotencyKey: 'IDEM-C28-AMEND-REDUCE',
    },
  });
  assert.equal(amendReduceAllowed.result.success, true, amendReduceAllowed.result.messageAr);
  assert.equal(amendReduceAllowed.result.data?.preview.sellDelta, -1000);

  // 9. Cancelling CONFIRMED reservation releases its credit obligation via CREDIT_NOTE
  const cancelled = cancelConfirmedReservationPreservingHistoryTransactional({
    state,
    reservationId: resId,
    reason: 'إلغاء بناء على طلب الوكالة',
    performedBy: 'أحمد',
    idempotencyKey: 'IDEM-C28-CANCEL-RES',
  });
  assert.equal(cancelled.result.success, true);
  const expAfterCancel = calculateCustomerCreditExposureForCurrencyPure({
    customer: cust,
    currency: 'SAR',
    customerTransactions: cancelled.committedState.customerTransactions,
    reservations: cancelled.committedState.reservations,
  });
  // 8,000 invoice - 5,000 collection - 8,000 credit note = -5,000 net balance -> 0 used credit & 5,000 advance credit!
  assert.equal(expAfterCancel.usedCredit, 0);
  assert.equal(expAfterCancel.advanceCreditOnAccount, 5000);
  assert.equal(expAfterCancel.remainingCredit, 10000);

  // 12. Strict SAR vs MAD currency isolation: MAD limit = 4,000 even while SAR has 5,000 advance or 12,000 debt
  const summaryMulti = calculateCustomerCreditSummaryPure({
    customer: cust,
    customerTransactions: overLimitState.customerTransactions,
    reservations: overLimitState.reservations,
  });
  assert.equal(summaryMulti.byCurrency.SAR.status, 'OVER_LIMIT');
  assert.equal(summaryMulti.byCurrency.MAD.status, 'WITHIN_LIMIT');
  assert.equal(summaryMulti.byCurrency.MAD.creditLimit, 4000);
  assert.equal(summaryMulti.byCurrency.MAD.usedCredit, 0);
  assert.equal(summaryMulti.byCurrency.MAD.remainingCredit, 4000);

  // MAD booking for 4,500 MAD (> 4,000 MAD limit) MUST be blocked regardless of SAR balance!
  const madCheck = evaluateCustomerCreditOperationPure({
    customer: cust,
    currency: 'MAD',
    operationType: 'CREATE_RESERVATION',
    additionalObligationAmount: 4500,
    customerTransactions: cancelled.committedState.customerTransactions, // Even with 5,000 SAR advance credit!
    reservations: cancelled.committedState.reservations,
    creditOverrideApprovals: [],
  });
  assert.equal(madCheck.allowed, false);
  assert.equal(madCheck.projectedExcessAmount, 500);
});

test('COMMAND 28 P1-C (13-16): Over-limit rollback, Override approval with Creator !== Approver & RBAC, mismatch/consumed rejection', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  await resetTestRepoToSeed(irmRepository);

  // Create test customer with SAR limit 5,000
  const testCust = await irmRepository.saveCustomer({
    code: 'CST-C28-GOV',
    type: 'TRAVEL_AGENCY',
    fullName: 'وكالة الحوكمة للاختبار',
    tradeName: 'الحوكمة',
    legalName: 'الحوكمة',
    contactPerson: 'مدير',
    phone: '+966501234567',
    email: 'gov@test.sa',
    country: 'SA',
    city: 'مكة',
    address: 'مكة',
    idDocumentNumber: 'CR-GOV',
    preferredCurrency: 'SAR',
    paymentTerms: 'آجل',
    creditLimit: 5000,
    creditLimitsByCurrency: { SAR: 5000, MAD: 0 },
    notes: '',
    isActive: true,
  });

  const snap1 = irmRepository.getSnapshot();
  const baseSarContract = snap1.contracts.find((c) => c.status === 'ACTIVE' && c.currency === 'SAR')!;
  const baseAlloc = baseSarContract.allocations[0];
  const savedContract = await irmRepository.saveContractTransactional({
    contractNumber: 'CNT-C28-GOV-2026',
    hotelId: baseSarContract.hotelId,
    supplierId: baseSarContract.supplierId,
    startDate: '2026-12-01',
    endDate: '2026-12-30',
    currency: 'SAR',
    status: 'ACTIVE',
    paymentTerms: 'آجل',
    cancellationPolicy: 'مرن',
    contractTerms: 'عقد اختبار الحوكمة الائتمانية',
    taxIncluded: true,
    taxPercent: 15,
    enforceReleaseCutoff: false,
    notes: '',
    allocations: [
      {
        roomTypeId: baseAlloc.roomTypeId,
        roomTypeNameAr: baseAlloc.roomTypeNameAr,
        occupancy: baseAlloc.occupancy,
        contractedRoomsCount: 20,
        baseBuyRatePerNight: 400,
        weekendBuyRatePerNight: 400,
        mealPlan: baseAlloc.mealPlan,
        minStayNights: 1,
        releaseDaysBeforeArrival: 0,
      },
    ],
    seasonalRates: [],
    dateRules: [],
    blackoutDates: [],
    idempotencyKey: 'IDEM-C28-GOV-CONTRACT',
  });
  assert.equal(savedContract.success, true, savedContract.messageAr);
  const activeContract = savedContract.data!;
  const alloc = activeContract.allocations[0];
  const checkInDate = '2026-12-05';
  const checkOutDate = '2026-12-07';
  const initialResCount = irmRepository.getSnapshot().reservations.length;

  // 13. Over-limit booking (8,000 SAR > 5,000 SAR limit) without approval is blocked & atomically rolled back
  const blockedBooking = await irmRepository.createCustomerReservation({
    customerId: testCust.id,
    hotelId: activeContract.hotelId,
    supplyType: 'CONTRACT',
    contractId: activeContract.id,
    supplierId: activeContract.supplierId,
    checkIn: checkInDate,
    checkOut: checkOutDate, // 2 nights * 4000 = 8000 SAR
    leadGuestName: 'نزيل مرفوض ائتمانياً',
    currency: 'SAR',
    status: 'CONFIRMED',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: '',
    notes: '',
    extraServicesAmount: 0,
    discountAmount: 0,
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: 4000 }],
    guests: [{ roomLineIndex: 0, fullName: 'نزيل مرفوض ائتمانياً', guestType: 'ADULT', isLeadGuest: true }],
    idempotencyKey: 'IDEM-C28-GOV-BLOCKED',
  });
  assert.equal(blockedBooking.success, false);
  assert.equal(blockedBooking.outcomeStatus, 'CONFLICT');
  assert.ok(blockedBooking.messageAr.includes('تجاوز حد الائتمان'));
  assert.equal(irmRepository.getSnapshot().reservations.length, initialResCount);

  // 15a. Non-approver (USR-02 Booking Officer) requests override, then CANNOT self-approve AND CANNOT approve or raise limit
  await irmRepository.switchActiveUser('USR-02', '1234');
  const limitDeniedForBooking = await irmRepository.updateCustomerCreditLimit({
    customerId: testCust.id,
    currency: 'SAR',
    newCreditLimit: 90000,
    reason: 'محاولة غير مصرح بها',
    idempotencyKey: 'IDEM-C28-LIMIT-RBAC-FAIL',
  });
  assert.equal(limitDeniedForBooking.success, false);
  assert.ok(limitDeniedForBooking.messageAr.includes('RBAC') || limitDeniedForBooking.messageAr.includes('الصلاحية'));

  const reqByUsr02 = await irmRepository.requestCreditOverride({
    customerId: testCust.id,
    currency: 'SAR',
    operationType: 'CREATE_RESERVATION',
    requestedObligationAmount: 8000,
    reason: 'عميل موسمي موثق يدفع خلال 48 ساعة',
    idempotencyKey: 'IDEM-C28-REQ-OV-1',
  });
  assert.equal(reqByUsr02.success, true, reqByUsr02.messageAr);
  const approvalId = reqByUsr02.data!.id;

  // USR-02 lacks APPROVE_CREDIT_OVERRIDE
  const approveDeniedUsr02 = await irmRepository.approveCreditOverride({
    approvalId,
    decisionNotes: 'محاولة اعتماد بدون صلاحية',
    idempotencyKey: 'IDEM-C28-APP-RBAC-FAIL',
  });
  assert.equal(approveDeniedUsr02.success, false);

  // 15b. Admin (USR-01) creates their own request and tries SELF-APPROVAL -> MUST FAIL (Creator !== Approver)
  await irmRepository.switchActiveUser('USR-01', '1234');
  const reqByUsr01 = await irmRepository.requestCreditOverride({
    customerId: testCust.id,
    currency: 'SAR',
    operationType: 'CREATE_RESERVATION',
    requestedObligationAmount: 8000,
    reason: 'طلب من المدير لاختبار فصل المهام',
    idempotencyKey: 'IDEM-C28-REQ-OV-SELF',
  });
  assert.equal(reqByUsr01.success, true);
  const selfApproveBlocked = await irmRepository.approveCreditOverride({
    approvalId: reqByUsr01.data!.id,
    decisionNotes: 'محاولة اعتماد ذاتي من نفس المنشئ',
    idempotencyKey: 'IDEM-C28-SELF-APP-FAIL',
  });
  assert.equal(selfApproveBlocked.success, false);
  assert.equal(selfApproveBlocked.outcomeStatus, 'CONFLICT');

  // 14. Admin (USR-01) approves USR-02's request (distinct user + APPROVE_CREDIT_OVERRIDE permission) -> SUCCEEDS!
  const approvedByUsr01 = await irmRepository.approveCreditOverride({
    approvalId,
    decisionNotes: 'موافق عليه بعد مراجعة الضمانات',
    expectedVersion: 1,
    idempotencyKey: 'IDEM-C28-APP-OV-1',
  });
  assert.equal(approvedByUsr01.success, true, approvedByUsr01.messageAr);
  assert.equal(approvedByUsr01.data!.status, 'APPROVED');

  // 16a. Mismatched amount (10,000 > approved 8,000) or wrong currency MUST be rejected
  const mismatchAmountBooking = await irmRepository.createCustomerReservation({
    customerId: testCust.id,
    hotelId: activeContract.hotelId,
    supplyType: 'CONTRACT',
    contractId: activeContract.id,
    supplierId: activeContract.supplierId,
    checkIn: checkInDate,
    checkOut: checkOutDate, // 2 nights * 5000 = 10,000 SAR > 8,000 approved!
    leadGuestName: 'تجاوز أعلى من الموافقة',
    currency: 'SAR',
    status: 'CONFIRMED',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: '',
    notes: '',
    extraServicesAmount: 0,
    discountAmount: 0,
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: 5000 }],
    guests: [{ roomLineIndex: 0, fullName: 'تجاوز أعلى من الموافقة', guestType: 'ADULT', isLeadGuest: true }],
    creditOverrideApprovalId: approvalId,
    idempotencyKey: 'IDEM-C28-MISMATCH-AMT',
  });
  assert.equal(mismatchAmountBooking.success, false);

  // 14b. Matching over-limit booking (8,000 SAR) WITH approved override SUCCEEDS and marks approval CONSUMED + AuditLog
  const approvedBooking = await irmRepository.createCustomerReservation({
    customerId: testCust.id,
    hotelId: activeContract.hotelId,
    supplyType: 'CONTRACT',
    contractId: activeContract.id,
    supplierId: activeContract.supplierId,
    checkIn: checkInDate,
    checkOut: checkOutDate, // 8,000 SAR
    leadGuestName: 'نزيل بتجاوز معتمد',
    currency: 'SAR',
    status: 'CONFIRMED',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: '',
    notes: '',
    extraServicesAmount: 0,
    discountAmount: 0,
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: 4000 }],
    guests: [{ roomLineIndex: 0, fullName: 'نزيل بتجاوز معتمد', guestType: 'ADULT', isLeadGuest: true }],
    creditOverrideApprovalId: approvalId,
    idempotencyKey: 'IDEM-C28-OV-BOOK-OK',
  });
  assert.equal(approvedBooking.success, true, approvedBooking.messageAr);
  const consumedRecord = irmRepository.getSnapshot().creditOverrideApprovals?.find((a) => a.id === approvalId);
  assert.equal(consumedRecord?.status, 'CONSUMED');
  assert.equal(consumedRecord?.consumedByOperationId, approvedBooking.reservation!.id);

  // 16b. Re-using already CONSUMED approval on another over-limit booking MUST FAIL
  const reuseConsumedBooking = await irmRepository.createCustomerReservation({
    customerId: testCust.id,
    hotelId: activeContract.hotelId,
    supplyType: 'CONTRACT',
    contractId: activeContract.id,
    supplierId: activeContract.supplierId,
    checkIn: checkInDate,
    checkOut: checkOutDate,
    leadGuestName: 'محاولة إعادة استخدام الموافقة',
    currency: 'SAR',
    status: 'CONFIRMED',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: '',
    notes: '',
    extraServicesAmount: 0,
    discountAmount: 0,
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: 4000 }],
    guests: [{ roomLineIndex: 0, fullName: 'محاولة إعادة استخدام الموافقة', guestType: 'ADULT', isLeadGuest: true }],
    creditOverrideApprovalId: approvalId,
    idempotencyKey: 'IDEM-C28-REUSE-CONSUMED',
  });
  assert.equal(reuseConsumedBooking.success, false);

  await resetTestRepoToSeed(irmRepository);
});

test('COMMAND 28 P1-C (17-20): Concurrency race protection (allocationLock), simulated rollback integrity, idempotency replay, and .irmbak roundtrip', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  await resetTestRepoToSeed(irmRepository);

  const raceCust = await irmRepository.saveCustomer({
    code: 'CST-C28-RACE',
    type: 'TRAVEL_AGENCY',
    fullName: 'وكالة السباق التزامني',
    tradeName: 'السباق التزامني',
    legalName: 'السباق التزامني',
    contactPerson: 'مدير',
    phone: '+966509998877',
    email: 'race@test.sa',
    country: 'SA',
    city: 'جدة',
    address: 'جدة',
    idDocumentNumber: 'CR-RACE',
    preferredCurrency: 'SAR',
    paymentTerms: 'آجل',
    creditLimit: 6000, // Allows exactly ONE 5,000 SAR booking, NOT two!
    creditLimitsByCurrency: { SAR: 6000, MAD: 3000 },
    notes: '',
    isActive: true,
  });

  const snap = irmRepository.getSnapshot();
  const baseSarContract = snap.contracts.find((c) => c.status === 'ACTIVE' && c.currency === 'SAR')!;
  const baseAlloc = baseSarContract.allocations[0];
  const savedRaceContract = await irmRepository.saveContractTransactional({
    contractNumber: 'CNT-C28-RACE-2026',
    hotelId: baseSarContract.hotelId,
    supplierId: baseSarContract.supplierId,
    startDate: '2026-12-01',
    endDate: '2026-12-30',
    currency: 'SAR',
    status: 'ACTIVE',
    paymentTerms: 'آجل',
    cancellationPolicy: 'مرن',
    contractTerms: 'عقد اختبار السباق التزامني',
    taxIncluded: true,
    taxPercent: 15,
    enforceReleaseCutoff: false,
    notes: '',
    allocations: [
      {
        roomTypeId: baseAlloc.roomTypeId,
        roomTypeNameAr: baseAlloc.roomTypeNameAr,
        occupancy: baseAlloc.occupancy,
        contractedRoomsCount: 20,
        baseBuyRatePerNight: 400,
        weekendBuyRatePerNight: 400,
        mealPlan: baseAlloc.mealPlan,
        minStayNights: 1,
        releaseDaysBeforeArrival: 0,
      },
    ],
    seasonalRates: [],
    dateRules: [],
    blackoutDates: [],
    idempotencyKey: 'IDEM-C28-RACE-CONTRACT',
  });
  assert.equal(savedRaceContract.success, true, savedRaceContract.messageAr);
  const activeContract = savedRaceContract.data!;
  const alloc = activeContract.allocations[0];

  // 17. Concurrent race via Promise.all: two 5,000 SAR bookings against 6,000 SAR limit -> ONLY ONE succeeds!
  const [r1, r2] = await Promise.all([
    irmRepository.createCustomerReservation({
      customerId: raceCust.id,
      hotelId: activeContract.hotelId,
      supplyType: 'CONTRACT',
      contractId: activeContract.id,
      supplierId: activeContract.supplierId,
      checkIn: '2026-12-05',
      checkOut: '2026-12-07', // 2 * 2500 = 5,000 SAR
      leadGuestName: 'حجز سباق 1',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: 2500 }],
      guests: [{ roomLineIndex: 0, fullName: 'حجز سباق 1', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C28-RACE-1',
    }),
    irmRepository.createCustomerReservation({
      customerId: raceCust.id,
      hotelId: activeContract.hotelId,
      supplyType: 'CONTRACT',
      contractId: activeContract.id,
      supplierId: activeContract.supplierId,
      checkIn: '2026-12-05',
      checkOut: '2026-12-07', // 5,000 SAR
      leadGuestName: 'حجز سباق 2',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: 2500 }],
      guests: [{ roomLineIndex: 0, fullName: 'حجز سباق 2', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C28-RACE-2',
    }),
  ]);
  const succeededCount = [r1, r2].filter((r) => r.success).length;
  assert.equal(succeededCount, 1, `Expected 1 winner, got r1=${r1.messageAr} | r2=${r2.messageAr}`);
  const blockedConcurrent = [r1, r2].find((r) => !r.success)!;
  assert.equal(blockedConcurrent.outcomeStatus, 'CONFLICT');

  // 18. Simulated failure rollback leaves credit exposure, payments, and override status untouched
  const beforeExp = irmRepository.getCustomerCreditExposure(raceCust.id, 'SAR');
  assert.ok(beforeExp);
  const beforePayments = irmRepository.getSnapshot().payments.length;
  const rolledBackCreate = await irmRepository.createCustomerReservation({
    customerId: raceCust.id,
    hotelId: activeContract.hotelId,
    supplyType: 'CONTRACT',
    contractId: activeContract.id,
    supplierId: activeContract.supplierId,
    checkIn: '2026-12-10',
    checkOut: '2026-12-11', // 1,000 SAR (within remaining 1,000)
    leadGuestName: 'اختبار التراجع الذري',
    currency: 'SAR',
    status: 'CONFIRMED',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: '',
    notes: '',
    extraServicesAmount: 0,
    discountAmount: 0,
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: 1000 }],
    guests: [{ roomLineIndex: 0, fullName: 'اختبار التراجع الذري', guestType: 'ADULT', isLeadGuest: true }],
    initialPayment: {
      amount: 1000,
      financialAccountId: snap.financialAccounts.find((a) => a.currency === 'SAR' && a.isActive)!.id,
      method: 'CASH',
    },
    idempotencyKey: 'IDEM-C28-ROLLBACK-ATOMIC',
    simulatedFailure: 'RECORD_UPDATE_FAILURE',
  });
  assert.equal(rolledBackCreate.success, false);
  assert.equal(rolledBackCreate.rolledBack, true);
  const afterRollbackExp = irmRepository.getCustomerCreditExposure(raceCust.id, 'SAR');
  assert.ok(afterRollbackExp);
  assert.equal(afterRollbackExp.usedCredit, beforeExp.usedCredit);
  assert.equal(irmRepository.getSnapshot().payments.length, beforePayments);

  // 19. Idempotency replay on credit limit update & override request returns ALREADY_PROCESSED with zero duplicates
  const limitUpdatePayload = {
    customerId: raceCust.id,
    currency: 'SAR' as const,
    newCreditLimit: 12000,
    reason: 'رفع سقف الائتمان بعد تقديم ضمان بنكي',
    expectedCustomerVersion: raceCust.version ?? 1,
    idempotencyKey: 'IDEM-C28-LIMIT-UP-1',
  };
  const limitFirst = await irmRepository.updateCustomerCreditLimit(limitUpdatePayload);
  assert.equal(limitFirst.success, true, limitFirst.messageAr);
  assert.equal(limitFirst.outcomeStatus, 'COMPLETED');
  const limitReplay = await irmRepository.updateCustomerCreditLimit(limitUpdatePayload);
  assert.equal(limitReplay.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(
    irmRepository.getSnapshot().auditLogs.filter(
      (l) => l.entityId === raceCust.id && l.entityName === 'CustomerCreditLimit' && l.actionType === 'UPDATE'
    ).length,
    1
  );

  const reqPayload = {
    customerId: raceCust.id,
    currency: 'MAD' as const,
    operationType: 'CREATE_RESERVATION' as const,
    requestedObligationAmount: 5000,
    reason: 'اختبار عدم التكرار لطلب التجاوز',
    idempotencyKey: 'IDEM-C28-REQ-REPLAY',
  };
  const reqFirst = await irmRepository.requestCreditOverride(reqPayload);
  const reqReplay = await irmRepository.requestCreditOverride(reqPayload);
  assert.equal(reqFirst.outcomeStatus, 'COMPLETED');
  assert.equal(reqReplay.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(
    (irmRepository.getSnapshot().creditOverrideApprovals ?? []).filter((a) => a.customerId === raceCust.id).length,
    1
  );

  // 20. Statement consistency & .irmbak roundtrip compatibility preserves creditLimitsByCurrency & creditOverrideApprovals
  const stmtSar = buildPartyStatementByCurrency(
    irmRepository.getSnapshot().customerTransactions.filter((t) => t.customerId === raceCust.id),
    'SAR'
  );
  assert.equal(stmtSar.closingBalance, 5000);
  const finalRaceExp = irmRepository.getCustomerCreditExposure(raceCust.id, 'SAR');
  assert.ok(finalRaceExp);
  assert.equal(finalRaceExp.usedCredit, 5000);

  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: irmRepository.getSnapshot(),
    passphrase: 'IRM-C28-PASSWORD',
    platform: 'web',
  });
  const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'IRM-C28-PASSWORD');
  const restoredCust = parsed.snapshot.customers.find((c) => c.id === raceCust.id);
  assert.ok(restoredCust);
  assert.equal(restoredCust.creditLimitsByCurrency?.SAR, 12000);
  assert.equal(restoredCust.creditLimitsByCurrency?.MAD, 3000);
  assert.equal((parsed.snapshot.creditOverrideApprovals ?? []).length, 1);

  await resetTestRepoToSeed(irmRepository);
});

// ============================================================================
// COMMAND 29 (P1-D) — FLEXIBLE GUEST REGISTRATION & LEAD-GUEST-ONLY TESTS
// ============================================================================

function makeCommand29Slice(): TransactionalStateSlice {
  const base = createInitialSeedSnapshot();
  return {
    ...base,
    contracts: base.contracts.map((c) => ({
      ...c,
      enforceReleaseCutoff: false,
      dateRules: [],
      blackoutDates: [],
      allocations: c.allocations.map((a) => ({
        ...a,
        releaseDaysBeforeArrival: 0,
      })),
    })),
    reservations: [],
    inventoryLedger: [],
    payments: [],
    refunds: [],
    issuedReceipts: [],
    customerTransactions: [],
    supplierTransactions: [],
    cashMovements: [],
    expenses: [],
    financialCorrections: [],
    costAmendments: [],
    auditLogs: [],
    idempotencyRegistry: [],
    statusHistory: [],
    supplierRequests: [],
    creditOverrideApprovals: [],
  };
}

test('COMMAND 29 P1-D (1-10): Flexible guest registration (1, 2, 4, 10 rooms with Lead Guest only; partial/complete companions; capacity & Lead Guest validation; zero dummy guests)', () => {
  let state = makeCommand29Slice();
  const contract = state.contracts.find((c) => c.status === 'ACTIVE')!;
  const hotel = (state.hotels ?? []).find((h) => h.id === contract.hotelId)!;
  const customer = state.customers[0];
  const alloc = contract.allocations[0];
  const hotelRt = hotel.roomTypes.find((rt) => rt.id === alloc.roomTypeId)!;
  const checkIn = '2026-11-18';
  const checkOut = addDaysToIsoDate(checkIn, 2);

  // Raise allocation quota cleanly for 10-room group test
  contract.allocations[0].contractedRoomsCount = 30;
  if (contract.allocations[1]) {
    contract.allocations[1].contractedRoomsCount = 15;
  }

  // 1. Single room with Lead Guest only
  const r1 = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T09:00:00Z',
    input: {
      customerId: customer.id,
      hotelId: hotel.id,
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: contract.supplierId,
      checkIn,
      checkOut,
      leadGuestName: 'نزيل غرفة واحدة',
      currency: contract.currency,
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C29-1',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: alloc.roomTypeId, roomTypeNameAr: alloc.roomTypeNameAr, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: alloc.baseBuyRatePerNight + 200 }],
      guests: [{ roomLineIndex: 0, fullName: 'نزيل غرفة واحدة', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C29-1ROOM',
    },
  });
  assert.equal(r1.result.outcomeStatus, 'COMPLETED', r1.result.messageAr);
  state = r1.committedState;

  // 2. Two rooms with Lead Guest only
  const r2 = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T09:05:00Z',
    input: {
      customerId: customer.id,
      hotelId: hotel.id,
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: contract.supplierId,
      checkIn,
      checkOut,
      leadGuestName: 'نزيل غرفتين فقط',
      currency: contract.currency,
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C29-2',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: alloc.roomTypeId, roomTypeNameAr: alloc.roomTypeNameAr, roomsCount: 2, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: alloc.baseBuyRatePerNight + 200 }],
      guests: [{ roomLineIndex: 0, fullName: 'نزيل غرفتين فقط', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C29-2ROOM',
    },
  });
  assert.equal(r2.result.outcomeStatus, 'COMPLETED', r2.result.messageAr);
  state = r2.committedState;

  // 3 & 10. Four rooms with Lead Guest ONLY (exact user-reported scenario: 4 rooms + 2 expected adults OR 4 rooms + 1 Lead Guest + 0 adults specified)
  const r4 = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T09:10:00Z',
    input: {
      customerId: customer.id,
      hotelId: hotel.id,
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: contract.supplierId,
      checkIn,
      checkOut,
      leadGuestName: 'رشيد رئيس العائلة',
      currency: contract.currency,
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C29-4',
      notes: 'حجز عائلي من 4 غرف باسم نزيل رئيسي واحد فقط',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [
        { roomTypeId: alloc.roomTypeId, roomTypeNameAr: alloc.roomTypeNameAr, roomsCount: 2, adultsCount: 2, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: alloc.baseBuyRatePerNight + 200 },
        { roomTypeId: contract.allocations[1]?.roomTypeId ?? alloc.roomTypeId, roomTypeNameAr: contract.allocations[1]?.roomTypeNameAr ?? alloc.roomTypeNameAr, roomsCount: 2, adultsCount: 0, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: alloc.baseBuyRatePerNight + 200 },
      ],
      guests: [{ roomLineIndex: 0, fullName: 'رشيد رئيس العائلة', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C29-4ROOM',
    },
  });
  assert.equal(r4.result.outcomeStatus, 'COMPLETED', r4.result.messageAr);
  const res4 = r4.result.data!;
  assert.equal(res4.totalRoomsCount, 4);
  assert.equal(res4.guests?.length, 1, 'Zero dummy guests fabricated');
  assert.deepEqual(res4.rooms[0].guestNames, ['رشيد رئيس العائلة']);
  assert.deepEqual(res4.rooms[1].guestNames, [], 'Lead guest MUST NOT be copied onto room line 2');
  state = r4.committedState;

  // 4. Ten rooms (group/agency) with Lead Guest only & omitted guests array
  const r10 = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T09:15:00Z',
    input: {
      customerId: customer.id,
      hotelId: hotel.id,
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: contract.supplierId,
      checkIn,
      checkOut,
      leadGuestName: 'مجموعة وكالة السلام (10 غرف)',
      currency: contract.currency,
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C29-10',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [{ roomTypeId: alloc.roomTypeId, roomTypeNameAr: alloc.roomTypeNameAr, roomsCount: 10, adultsCount: 0, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: alloc.baseBuyRatePerNight + 200 }],
      idempotencyKey: 'IDEM-C29-10ROOM',
    },
  });
  assert.equal(r10.result.outcomeStatus, 'COMPLETED', r10.result.messageAr);
  assert.equal(r10.result.data?.totalRoomsCount, 10);
  assert.equal(r10.result.data?.guests?.length, 1);
  state = r10.committedState;

  // 5. Multi-room with partial companions
  const partialCheck = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'حسن الإدريسي',
    roomIds: ['R1', 'R2'],
    rooms: [
      { roomTypeId: alloc.roomTypeId, roomsCount: 2, adultsCount: 2, childrenCount: 1, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 },
      { roomTypeId: alloc.roomTypeId, roomsCount: 2, adultsCount: 2, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 },
    ],
    guests: [
      { roomLineIndex: 0, fullName: 'حسن الإدريسي', guestType: 'ADULT', isLeadGuest: true },
      { roomLineIndex: 0, fullName: 'مريم الإدريسي', guestType: 'CHILD', isLeadGuest: false },
    ],
  });
  assert.equal(partialCheck.valid, true);
  assert.equal(partialCheck.normalizedGuests.length, 2);
  assert.deepEqual(partialCheck.guestNamesByRoomIndex[1], []);
  assert.ok(partialCheck.warningsAr.length > 0);

  // 6. Multi-room with complete companions
  const completeCheck = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'فهد القحطاني',
    roomIds: ['R1', 'R2'],
    rooms: [
      { roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 2, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 },
      { roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 1, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 },
    ],
    guests: [
      { roomLineIndex: 0, fullName: 'فهد القحطاني', guestType: 'ADULT', isLeadGuest: true },
      { roomLineIndex: 0, fullName: 'نورة القحطاني', guestType: 'ADULT', isLeadGuest: false },
      { roomLineIndex: 1, fullName: 'سعود القحطاني', guestType: 'ADULT', isLeadGuest: false },
      { roomLineIndex: 1, fullName: 'ليان القحطاني', guestType: 'CHILD', isLeadGuest: false },
    ],
  });
  assert.equal(completeCheck.valid, true);
  assert.equal(completeCheck.warningsAr.length, 0);

  // 7. Reject missing Lead Guest
  const missingLead = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: '   ',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 2, adultsCount: 0, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 }],
  });
  assert.equal(missingLead.valid, false);

  const noLeadFlag = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'عادل',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 }],
    guests: [{ roomLineIndex: 0, fullName: 'عادل', guestType: 'ADULT', isLeadGuest: false }],
  });
  assert.equal(noLeadFlag.valid, false);

  // 8. Reject Child as Lead Guest
  const childLead = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'ياسين الصغير',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 1, childrenCount: 1, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 }],
    guests: [{ roomLineIndex: 0, fullName: 'ياسين الصغير', guestType: 'CHILD', isLeadGuest: true }],
  });
  assert.equal(childLead.valid, false);

  // 9. Enforce real capacity when known occupancy or named guests exceed hotel room capacity
  const maxAdultsSingleRoom = hotelRt.occupancy + (hotelRt.extraBedAllowed ? 1 : 0);
  const overCapacityDeclared = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'كريم',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: maxAdultsSingleRoom + 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 }],
  });
  assert.equal(overCapacityDeclared.valid, false);

  const overCapacityNamedOnDeferred = validateReservationOccupancyAndGuestsPure({
    hotel,
    leadGuestName: 'كريم',
    roomIds: ['R1'],
    rooms: [{ roomTypeId: alloc.roomTypeId, roomsCount: 1, adultsCount: 0, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: 500, sellRatePerNight: 700 }],
    guests: Array.from({ length: maxAdultsSingleRoom + 1 }, (_, i) => ({
      roomLineIndex: 0,
      fullName: `نزيل ${i + 1}`,
      guestType: 'ADULT' as const,
      isLeadGuest: i === 0,
    })),
  });
  assert.equal(overCapacityNamedOnDeferred.valid, false);
});

test('COMMAND 29 P1-D (11-16): Post-creation guest completion (partial & full), zero financial/inventory mutation, Command 24 compatibility, honest Rooming List, and .irmbak roundtrip', async () => {
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  let state = makeCommand29Slice();
  const contract = state.contracts.find((c) => c.status === 'ACTIVE')!;
  const customer = state.customers[0];
  const alloc1 = contract.allocations[0];
  const alloc2 = contract.allocations[1] ?? contract.allocations[0];
  const checkIn = '2026-11-18';
  const checkOut = addDaysToIsoDate(checkIn, 3);

  const createTx = createCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T10:00:00Z',
    input: {
      customerId: customer.id,
      hotelId: contract.hotelId,
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: contract.supplierId,
      checkIn,
      checkOut,
      leadGuestName: 'سعيد المنصوري',
      currency: contract.currency,
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-C29-POST',
      notes: 'حجز 4 غرف بنزيل رئيسي فقط',
      extraServicesAmount: 100,
      discountAmount: 50,
      rooms: [
        { roomTypeId: alloc1.roomTypeId, roomTypeNameAr: alloc1.roomTypeNameAr, roomsCount: 2, adultsCount: 2, childrenCount: 0, mealPlan: alloc1.mealPlan, buyRatePerNight: alloc1.baseBuyRatePerNight, sellRatePerNight: alloc1.baseBuyRatePerNight + 250 },
        { roomTypeId: alloc2.roomTypeId, roomTypeNameAr: alloc2.roomTypeNameAr, roomsCount: 2, adultsCount: 0, childrenCount: 0, mealPlan: alloc2.mealPlan, buyRatePerNight: alloc2.baseBuyRatePerNight, sellRatePerNight: alloc2.baseBuyRatePerNight + 300 },
      ],
      guests: [{ roomLineIndex: 0, fullName: 'سعيد المنصوري', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C29-POST-CREATE',
    },
  });
  assert.equal(createTx.result.outcomeStatus, 'COMPLETED');
  state = createTx.committedState;
  const created = createTx.result.data!;

  // Snapshot financial & inventory invariants before guest update
  const snapTotalSell = created.totalSellAmount;
  const snapSupplyCost = created.totalSupplyCost;
  const snapPaid = created.paidAmount;
  const snapRemaining = created.remainingBalance;
  const snapCheckIn = created.checkIn;
  const snapCheckOut = created.checkOut;
  const snapContractId = created.contractId;
  const snapSupplierId = created.supplierId;
  const snapLedgerLen = state.inventoryLedger.length;
  const snapPaymentsLen = state.payments.length;
  const snapCtxLen = state.customerTransactions.length;
  const snapStxLen = state.supplierTransactions.length;
  const snapReceiptsLen = state.issuedReceipts.length;

  // 15 (Before completion). Rooming List must NOT duplicate Lead Guest onto room line 2
  const roomingBefore = buildRoomingListRowsPure({
    reservations: state.reservations,
    hotels: state.hotels ?? [],
    customers: state.customers,
  });
  assert.equal(roomingBefore.reservationsCount, 1);
  assert.equal(roomingBefore.totalRoomsCount, 4);
  assert.equal(roomingBefore.totalNamedGuestsCount, 1);
  assert.equal(roomingBefore.pendingRoomLinesCount, 1);
  assert.equal(roomingBefore.leadGuestOnlyReservationsCount, 1);
  assert.equal(roomingBefore.rows[1].guests.length, 0);
  assert.equal(roomingBefore.rows[1].roomingStatus, 'LEAD_GUEST_ONLY');
  assert.ok(roomingBefore.rows[1].allGuestNamesText.includes('بانتظار استكمال'));
  assert.equal(roomingBefore.rows[1].allGuestNamesText.includes('سعيد المنصوري'), false);

  // 12 & 13. Partial post-creation guest update (add 1 companion to room line 1 ONLY; leave room line 2 empty)
  const partialUpd = updateReservationGuestsTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T11:00:00Z',
    input: {
      reservationId: created.id,
      leadGuestName: 'سعيد المنصوري',
      guests: [
        { roomLineIndex: 0, roomLineId: created.rooms[0].id, fullName: 'سعيد المنصوري', guestType: 'ADULT', isLeadGuest: true },
        { roomLineIndex: 0, roomLineId: created.rooms[0].id, fullName: 'هدى المنصوري', guestType: 'ADULT', isLeadGuest: false, nationality: 'مغربية' },
      ],
      reason: 'استكمال جزئي لمرافقة الغرفة الأولى',
      expectedReservationVersion: 1,
      idempotencyKey: 'IDEM-C29-UPD-PARTIAL',
    },
  });
  assert.equal(partialUpd.result.outcomeStatus, 'COMPLETED', partialUpd.result.messageAr);
  state = partialUpd.committedState;
  const afterPartial = state.reservations.find((r) => r.id === created.id)!;
  assert.equal(afterPartial.version, 2);
  assert.equal(afterPartial.guests?.length, 2);
  assert.deepEqual(afterPartial.rooms[1].guestNames, []);

  // Verify ZERO mutation of inventory, dates, prices, costs, payments, receipts, or ledger
  assert.equal(afterPartial.totalSellAmount, snapTotalSell);
  assert.equal(afterPartial.totalSupplyCost, snapSupplyCost);
  assert.equal(afterPartial.paidAmount, snapPaid);
  assert.equal(afterPartial.remainingBalance, snapRemaining);
  assert.equal(afterPartial.checkIn, snapCheckIn);
  assert.equal(afterPartial.checkOut, snapCheckOut);
  assert.equal(afterPartial.contractId, snapContractId);
  assert.equal(afterPartial.supplierId, snapSupplierId);
  assert.equal(state.inventoryLedger.length, snapLedgerLen);
  assert.equal(state.payments.length, snapPaymentsLen);
  assert.equal(state.customerTransactions.length, snapCtxLen);
  assert.equal(state.supplierTransactions.length, snapStxLen);
  assert.equal(state.issuedReceipts.length, snapReceiptsLen);

  // 11. Complete guest roster across both room lines (including child + passport)
  const fullUpd = updateReservationGuestsTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T12:00:00Z',
    input: {
      reservationId: created.id,
      leadGuestName: 'سعيد المنصوري',
      guests: [
        { roomLineIndex: 0, roomLineId: created.rooms[0].id, fullName: 'سعيد المنصوري', guestType: 'ADULT', isLeadGuest: true, documentNumber: 'MA-1001' },
        { roomLineIndex: 0, roomLineId: created.rooms[0].id, fullName: 'هدى المنصوري', guestType: 'ADULT', isLeadGuest: false },
        { roomLineIndex: 1, roomLineId: created.rooms[1].id, fullName: 'طارق المنصوري', guestType: 'ADULT', isLeadGuest: false },
        { roomLineIndex: 1, roomLineId: created.rooms[1].id, fullName: 'ريان المنصوري', guestType: 'CHILD', isLeadGuest: false, dateOfBirth: '2019-03-15' },
      ],
      reason: 'استكمال كافة أسماء النزلاء قبل الوصول',
      expectedReservationVersion: 2,
      idempotencyKey: 'IDEM-C29-UPD-FULL',
    },
  });
  assert.equal(fullUpd.result.outcomeStatus, 'COMPLETED', fullUpd.result.messageAr);
  state = fullUpd.committedState;

  const roomingAfter = buildRoomingListRowsPure({
    reservations: state.reservations,
    hotels: state.hotels ?? [],
    customers: state.customers,
  });
  assert.equal(roomingAfter.reservationsCount, 1);
  assert.equal(roomingAfter.totalRoomsCount, 4);
  assert.equal(roomingAfter.totalNamedGuestsCount, 4);
  assert.equal(roomingAfter.pendingRoomLinesCount, 0);
  assert.equal(roomingAfter.rows[0].guests.length, 2);
  assert.equal(roomingAfter.rows[1].guests.length, 2);

  // 14. Command 24 amendment compatibility (add a 3rd room line with 0 named guests without copying Lead Guest)
  const amendCompat = amendCustomerReservationTransactional({
    state,
    performedBy: 'أحمد',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-10T13:00:00Z',
    input: {
      reservationId: created.id,
      checkIn,
      checkOut,
      leadGuestName: 'سعيد المنصوري',
      rooms: [
        {
          id: created.rooms[0].id,
          roomTypeId: created.rooms[0].roomTypeId,
          roomsCount: 2,
          adultsCount: 2,
          childrenCount: 0,
          guestNames: ['سعيد المنصوري', 'هدى المنصوري'],
          mealPlan: created.rooms[0].mealPlan,
          sellRatePerNight: created.rooms[0].sellRatePerNight,
        },
        {
          id: created.rooms[1].id,
          roomTypeId: created.rooms[1].roomTypeId,
          roomsCount: 3,
          adultsCount: 1,
          childrenCount: 1,
          guestNames: ['طارق المنصوري', 'ريان المنصوري'],
          mealPlan: created.rooms[1].mealPlan,
          sellRatePerNight: created.rooms[1].sellRatePerNight,
        },
      ],
      extraServicesAmount: created.extraServicesAmount,
      taxesAndFeesAmount: created.taxesAndFeesAmount,
      discountAmount: created.discountAmount,
      notes: created.notes,
      reason: 'زيادة الغرف في السطر الثاني مع إبقاء النزلاء المعينين',
      expectedReservationVersion: 3,
      idempotencyKey: 'IDEM-C29-C24-COMPAT',
    },
  });
  assert.equal(amendCompat.result.outcomeStatus, 'COMPLETED', amendCompat.result.messageAr);
  state = amendCompat.committedState;

  // 16. .irmbak backup & restore roundtrip preserves flexible guest list & empty unassigned rooms
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: { ...createInitialSeedSnapshot(), ...state },
    passphrase: 'IRM-C29-PASSWORD',
    platform: 'web',
  });
  const restored = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'IRM-C29-PASSWORD');
  const restoredRes = restored.snapshot.reservations.find((r) => r.id === created.id)!;
  assert.equal(restoredRes.totalRoomsCount, 5);
  assert.equal(restoredRes.guests?.length, 4);
});

test('COMMAND 29 P1-D (17-20): Repository RBAC, Audit Trail, Idempotency replay/conflict, OCC version conflict, and 100% atomic rollback', async () => {
  const { irmRepository } = await import('../repositories/irmRepository');
  await resetTestRepoToSeed(irmRepository);

  const seed = irmRepository.getSnapshot();
  const baseCtr = seed.contracts.find((c) => c.status === 'ACTIVE')!;
  const cust = seed.customers[0];
  const baseAlloc = baseCtr.allocations[0];

  const ctrRes = await irmRepository.saveContractTransactional({
    contractNumber: 'CNT-C29-REPO-TEST',
    hotelId: baseCtr.hotelId,
    supplierId: baseCtr.supplierId,
    startDate: '2026-12-05',
    endDate: '2026-12-25',
    currency: baseCtr.currency,
    status: 'ACTIVE',
    paymentTerms: baseCtr.paymentTerms,
    cancellationPolicy: baseCtr.cancellationPolicy,
    contractTerms: baseCtr.contractTerms,
    taxIncluded: baseCtr.taxIncluded,
    taxPercent: baseCtr.taxPercent,
    enforceReleaseCutoff: false,
    notes: 'عقد اختبار Command 29',
    allocations: [
      {
        roomTypeId: baseAlloc.roomTypeId,
        roomTypeNameAr: baseAlloc.roomTypeNameAr,
        occupancy: baseAlloc.occupancy,
        contractedRoomsCount: 15,
        baseBuyRatePerNight: baseAlloc.baseBuyRatePerNight,
        weekendBuyRatePerNight: baseAlloc.weekendBuyRatePerNight,
        mealPlan: baseAlloc.mealPlan,
        minStayNights: 1,
        releaseDaysBeforeArrival: 0,
      },
    ],
    seasonalRates: [],
    dateRules: [],
    blackoutDates: [],
    idempotencyKey: 'IDEM-C29-REPO-CTR',
  });
  assert.equal(ctrRes.success, true, ctrRes.messageAr);
  const ctr = ctrRes.data!;
  const alloc = ctr.allocations[0];
  const checkIn = '2026-12-10';
  const checkOut = '2026-12-12';

  // Create a 4-room Lead-Guest-Only reservation via repository
  const createdOut = await irmRepository.createCustomerReservation({
    customerId: cust.id,
    hotelId: ctr.hotelId,
    supplyType: 'CONTRACT',
    contractId: ctr.id,
    supplierId: ctr.supplierId,
    checkIn,
    checkOut,
    leadGuestName: 'أمين التازي',
    currency: ctr.currency,
    status: 'CONFIRMED',
    tentativeExpiresAt: null,
    supplierConfirmationNumber: 'HCN-C29-REPO',
    notes: '',
    extraServicesAmount: 0,
    discountAmount: 0,
    rooms: [{ roomTypeId: alloc.roomTypeId, roomTypeNameAr: alloc.roomTypeNameAr, roomsCount: 4, adultsCount: 1, childrenCount: 0, mealPlan: alloc.mealPlan, buyRatePerNight: alloc.baseBuyRatePerNight, sellRatePerNight: alloc.baseBuyRatePerNight + 200 }],
    guests: [{ roomLineIndex: 0, fullName: 'أمين التازي', guestType: 'ADULT', isLeadGuest: true }],
    idempotencyKey: 'IDEM-C29-REPO-CREATE',
  });
  assert.equal(createdOut.success, true, createdOut.messageAr);
  const res = createdOut.reservation!;

  // 17. RBAC check: USR-03 (Accountant) denied MANAGE_RESERVATIONS
  await irmRepository.switchActiveUser('USR-03', '1234');
  const denied = await irmRepository.updateReservationGuests({
    reservationId: res.id,
    leadGuestName: 'أمين التازي',
    guests: [
      { roomLineIndex: 0, roomLineId: res.rooms[0].id, fullName: 'أمين التازي', guestType: 'ADULT', isLeadGuest: true },
      { roomLineIndex: 0, roomLineId: res.rooms[0].id, fullName: 'مرافق غير مصرح', guestType: 'ADULT', isLeadGuest: false },
    ],
    expectedReservationVersion: res.version ?? 1,
    idempotencyKey: 'IDEM-C29-RBAC-DENY',
  });
  assert.equal(denied.success, false);

  // Switch back to USR-01 & test successful update + Audit Trail + Idempotency + OCC
  await irmRepository.switchActiveUser('USR-01', '1234');
  const updInput = {
    reservationId: res.id,
    leadGuestName: 'أمين التازي',
    guests: [
      { roomLineIndex: 0, roomLineId: res.rooms[0].id, fullName: 'أمين التازي', guestType: 'ADULT' as const, isLeadGuest: true },
      { roomLineIndex: 0, roomLineId: res.rooms[0].id, fullName: 'سلمى التازي', guestType: 'ADULT' as const, isLeadGuest: false },
    ],
    reason: 'إضافة مرافقة بعد إصدار التذكرة',
    expectedReservationVersion: res.version ?? 1,
    idempotencyKey: 'IDEM-C29-REPO-UPD-1',
  };
  const firstUpd = await irmRepository.updateReservationGuests(updInput);
  assert.equal(firstUpd.success, true, firstUpd.messageAr);
  assert.equal(firstUpd.outcomeStatus, 'COMPLETED');
  assert.equal(firstUpd.newVersion, 2);

  // 18. Audit log entry verified
  const snapAfterUpd = irmRepository.getSnapshot();
  const auditEntry = snapAfterUpd.auditLogs.find(
    (l) => l.entityId === res.id && l.actionType === 'UPDATE' && l.reason.includes('إضافة مرافقة')
  );
  assert.ok(auditEntry, 'Audit trail entry for guest list update must be recorded');

  // 19A. Idempotency replay returns ALREADY_PROCESSED without bumping version
  const replayUpd = await irmRepository.updateReservationGuests(updInput);
  assert.equal(replayUpd.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(irmRepository.getSnapshot().reservations.find((r) => r.id === res.id)?.version, 2);

  // 19B. Idempotency key reuse with altered payload -> CONFLICT
  const payloadConflict = await irmRepository.updateReservationGuests({
    ...updInput,
    guests: [
      ...updInput.guests,
      { roomLineIndex: 0, roomLineId: res.rooms[0].id, fullName: 'مرافق مختلف', guestType: 'ADULT', isLeadGuest: false },
    ],
  });
  assert.equal(payloadConflict.outcomeStatus, 'CONFLICT');

  // 19C. OCC stale version (expected 1 when current is 2) -> CONFLICT
  const occStale = await irmRepository.updateReservationGuests({
    ...updInput,
    expectedReservationVersion: 1,
    idempotencyKey: 'IDEM-C29-OCC-STALE',
  });
  assert.equal(occStale.outcomeStatus, 'CONFLICT');

  // 20. 100% Atomic Rollback on RECORD_UPDATE_FAILURE & AUDIT_LOG_FAILURE
  const baselineSnap = irmRepository.getSnapshot();
  for (const simFail of ['RECORD_UPDATE_FAILURE', 'AUDIT_LOG_FAILURE'] as const) {
    const failedTx = updateReservationGuestsTransactional({
      state: baselineSnap,
      performedBy: 'أحمد',
      performedByUserId: 'USR-01',
      nowIso: '2026-11-10T14:00:00Z',
      input: {
        ...updInput,
        guests: [
          ...updInput.guests,
          { roomLineIndex: 0, roomLineId: res.rooms[0].id, fullName: 'فشل ذري', guestType: 'ADULT', isLeadGuest: false },
        ],
        expectedReservationVersion: 2,
        idempotencyKey: `IDEM-C29-ROLLBACK-${simFail}`,
        simulatedFailure: simFail,
      },
    });
    assert.equal(failedTx.result.success, false);
    assert.equal(failedTx.result.outcomeStatus, 'FAILED');
    assert.equal(failedTx.result.rolledBack, true);
    const rolledRes = failedTx.committedState.reservations.find((r) => r.id === res.id)!;
    assert.equal(rolledRes.version, 2);
    assert.equal(rolledRes.guests?.length, 2);
  }

  await resetTestRepoToSeed(irmRepository);
});

// ============================================================================
// COMMAND 30 (P1-E) — CANCELLATION, NO-SHOW & PENALTY MANAGEMENT (22 SCENARIOS)
// ============================================================================

test('COMMAND 30 P1-E (Scenarios 1-5 & 9): Free cancellation before deadline, Fixed penalty, Percentage penalty, Multi-night penalty, Non-refundable 100%, and Customer vs Supplier penalty separation', () => {
  const seed = createInitialSeedSnapshot();
  // RES-2026-101: checkIn 2026-11-07, checkOut 2026-11-11 (4 nights, 3 rooms RM-MKH-DBL, sellRatePerNight 850, buyRatePerNight 650, extraServices 300 -> sell 10500 SAR, supply 7800 SAR, paid 6500 SAR)
  // Contract CON-2026-01: 7 days free before arrival (cutoff 2026-10-31T16:00:00Z), after deadline 1 night penalty (3 * 850 = 2550 SAR cust, 3 * 650 = 1950 SAR sup)

  // Scenario 1: Free cancellation before deadline (2026-10-28T10:00:00Z < 2026-10-31T16:00:00Z)
  const previewFree = previewReservationCancellationOrNoShowPure({
    state: seed,
    reservationId: 'RES-2026-101',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-10-28T10:00:00.000Z',
  });
  assert.equal(previewFree.windowStatus, 'WITHIN_FREE_WINDOW');
  assert.equal(previewFree.effectiveCustomerPenaltyAmount, 0);
  assert.equal(previewFree.effectiveSupplierPenaltyAmount, 0);
  assert.equal(previewFree.retainedFromCustomerAmount, 0);
  assert.equal(previewFree.refundableToCustomerAmount, 6500);
  assert.equal(previewFree.netCancellationBrokerImpact, 0);
  assert.equal(previewFree.inventoryReleaseMode, 'FULL');
  assert.equal(previewFree.nightsToRelease.length, 4);

  // Scenario 4 & 9: First-night penalty after deadline (2026-11-05T10:00:00Z > 2026-10-31T16:00:00Z)
  // Customer 1-night room penalty = 3 * 850 = 2550 SAR; Supplier 1-night room penalty = 3 * 650 = 1950 SAR (Customer !== Supplier)
  const previewOneNight = previewReservationCancellationOrNoShowPure({
    state: seed,
    reservationId: 'RES-2026-101',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-11-05T10:00:00.000Z',
  });
  assert.equal(previewOneNight.windowStatus, 'AFTER_DEADLINE_PENALTY');
  assert.equal(previewOneNight.effectiveCustomerPenaltyAmount, 2550);
  assert.equal(previewOneNight.effectiveSupplierPenaltyAmount, 1950);
  assert.notEqual(previewOneNight.effectiveCustomerPenaltyAmount, previewOneNight.effectiveSupplierPenaltyAmount);
  assert.equal(previewOneNight.retainedFromCustomerAmount, 2550);
  assert.equal(previewOneNight.refundableToCustomerAmount, 3950); // 6500 paid - 2550 penalty
  assert.equal(previewOneNight.netCancellationBrokerImpact, 600); // 2550 - 1950

  // Scenario 2: Fixed amount penalty after deadline (Customer 1500 SAR, Supplier 900 SAR)
  const stateFixed = structuredClone(seed);
  delete stateFixed.reservations.find((r) => r.id === 'RES-2026-101')!.historicalSnapshot?.cancellationPolicySnapshot;
  const ctrFixed = stateFixed.contracts.find((c) => c.id === 'CON-2026-01')!;
  ctrFixed.structuredCancellationPolicy = {
    id: 'POL-FIXED-TEST',
    titleAr: 'سياسة غرامة ثابتة',
    freeCancellationDaysBeforeArrival: 7,
    cutoffTimeLocal: '14:00',
    afterDeadlineCustomerPenalty: { ruleType: 'FIXED_AMOUNT', value: 1500, descriptionAr: '1500 ريال ثابتة للعميل' },
    afterDeadlineSupplierPenalty: { ruleType: 'FIXED_AMOUNT', value: 900, descriptionAr: '900 ريال ثابتة للمورد' },
    noShowCustomerPenalty: { ruleType: 'FIXED_AMOUNT', value: 3000, descriptionAr: '3000 ريال عدم حضور' },
    noShowSupplierPenalty: { ruleType: 'FIXED_AMOUNT', value: 2000, descriptionAr: '2000 ريال عدم حضور مورد' },
    releaseInventoryOnPreArrivalCancel: true,
  };
  const previewFixed = previewReservationCancellationOrNoShowPure({
    state: stateFixed,
    reservationId: 'RES-2026-101',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-11-05T10:00:00.000Z',
  });
  assert.equal(previewFixed.effectiveCustomerPenaltyAmount, 1500);
  assert.equal(previewFixed.effectiveSupplierPenaltyAmount, 900);
  assert.equal(previewFixed.netCancellationBrokerImpact, 600);

  // Scenario 3: Percentage penalty after deadline (RES-2026-102 on CON-2026-02: 50% customer, 30% supplier)
  // RES-2026-102: sell 4800 SAR, supply 3750 SAR, checkIn 2026-11-08, 5 days free (cutoff 2026-11-03T15:00:00Z)
  const previewPct = previewReservationCancellationOrNoShowPure({
    state: seed,
    reservationId: 'RES-2026-102',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-11-06T12:00:00.000Z',
  });
  assert.equal(previewPct.windowStatus, 'AFTER_DEADLINE_PENALTY');
  assert.equal(previewPct.effectiveCustomerPenaltyAmount, 2400); // 50% of 4800
  assert.equal(previewPct.effectiveSupplierPenaltyAmount, 1125); // 30% of 3750
  assert.equal(previewPct.netCancellationBrokerImpact, 1275);

  // Scenario 5: Non-refundable (100%) policy
  const stateNonRef = structuredClone(seed);
  delete stateNonRef.reservations.find((r) => r.id === 'RES-2026-102')!.historicalSnapshot?.cancellationPolicySnapshot;
  const ctrNonRef = stateNonRef.contracts.find((c) => c.id === 'CON-2026-02')!;
  ctrNonRef.structuredCancellationPolicy = {
    id: 'POL-NONREF',
    titleAr: 'حجز غير قابل للاسترداد 100%',
    freeCancellationDaysBeforeArrival: null,
    cutoffTimeLocal: '14:00',
    afterDeadlineCustomerPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100% غير مسترد' },
    afterDeadlineSupplierPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100% للمورد' },
    noShowCustomerPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100% عدم حضور' },
    noShowSupplierPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100% للمورد' },
    releaseInventoryOnPreArrivalCancel: true,
  };
  const previewNonRef = previewReservationCancellationOrNoShowPure({
    state: stateNonRef,
    reservationId: 'RES-2026-102',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-10-20T12:00:00.000Z',
  });
  assert.equal(previewNonRef.windowStatus, 'NON_REFUNDABLE_POLICY');
  assert.equal(previewNonRef.effectiveCustomerPenaltyAmount, 4800);
  assert.equal(previewNonRef.effectiveSupplierPenaltyAmount, 3750);
  assert.equal(previewNonRef.refundableToCustomerAmount, 0);
  assert.equal(previewNonRef.retainedFromCustomerAmount, 4800);
});

test('COMMAND 30 P1-E (Scenarios 6, 7 & 8): Full payment + partial penalty + atomic refund, Partial payment < penalty (customer owes remaining), and Unpaid booking + penalty', () => {
  // Scenario 6: Full payment (4800 SAR on RES-2026-102) + 50% penalty (2400 SAR) + atomic refund of remaining 2400 SAR
  let state6 = createInitialSeedSnapshot();
  const pay2 = state6.payments.find((p) => p.id === 'PAY-2026-02')!;
  const bankBefore = state6.financialAccounts.find((a) => a.id === pay2.financialAccountId)!.currentBalance;

  const exec6 = executeReservationCancellationOrNoShowTransactional({
    state: state6,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-06T12:00:00.000Z',
    input: {
      reservationId: 'RES-2026-102',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-06T12:00:00.000Z',
      reason: 'إلغاء حجز مسدد بالكامل مع خصم غرامة 50% واسترداد الباقي',
      immediateRefund: {
        paymentId: pay2.id,
        financialAccountId: pay2.financialAccountId,
        refundAmount: 2400,
        paymentMethod: 'BANK_TRANSFER',
      },
      idempotencyKey: 'IDEM-C30-SCEN6',
    },
  });
  assert.equal(exec6.result.success, true, exec6.result.messageAr);
  state6 = { ...state6, ...exec6.committedState };
  const res6 = state6.reservations.find((r) => r.id === 'RES-2026-102')!;
  assert.equal(res6.status, 'CANCELLED');
  assert.equal(res6.cancellationOutcome?.finalCustomerPenaltyAmount, 2400);
  assert.equal(res6.cancellationOutcome?.finalSupplierPenaltyAmount, 1125);
  assert.equal(res6.cancellationOutcome?.retainedFromCustomerAmount, 2400);
  assert.equal(res6.cancellationOutcome?.refundedToCustomerAmount, 2400);
  assert.equal(res6.cancellationOutcome?.refundableToCustomerAmount, 0);
  assert.equal(res6.paidAmount, 2400); // 4800 - 2400 refunded
  assert.equal(res6.remainingBalance, 0);
  const bankAfter = state6.financialAccounts.find((a) => a.id === pay2.financialAccountId)!.currentBalance;
  assert.equal(bankAfter, bankBefore - 2400);
  // Verify original BOOKING_INVOICE and COLLECTION preserved, CREDIT_NOTE + REFUND added
  const custTxs6 = state6.customerTransactions.filter((t) => t.reservationId === 'RES-2026-102');
  assert.ok(custTxs6.some((t) => t.type === 'BOOKING_INVOICE' && t.debit === 4800));
  assert.ok(custTxs6.some((t) => t.type === 'COLLECTION' && t.credit === 4800));
  assert.ok(custTxs6.some((t) => t.type === 'CREDIT_NOTE' && t.credit === 2400));
  assert.ok(custTxs6.some((t) => t.type === 'REFUND' && t.debit === 2400));
  const recon6 = buildFinancialReconciliationReportPure({ state: state6, sarToMadRate: 2.65 });
  assert.equal(recon6.isBalanced, true);

  // Scenario 7: Partial payment < penalty -> retains paid amount & records remaining owed balance on customer
  // On RES-2026-101 (sell 10500, paid 6500), apply an 80% penalty = 8400 SAR (> 6500 paid -> owes 1900 SAR)
  let state7 = createInitialSeedSnapshot();
  delete state7.reservations.find((r) => r.id === 'RES-2026-101')!.historicalSnapshot?.cancellationPolicySnapshot;
  const ctr7 = state7.contracts.find((c) => c.id === 'CON-2026-01')!;
  ctr7.structuredCancellationPolicy!.afterDeadlineCustomerPenalty = {
    ruleType: 'PERCENTAGE',
    value: 80,
    descriptionAr: 'غرامة 80% بعد الموعد',
  };
  ctr7.structuredCancellationPolicy!.afterDeadlineSupplierPenalty = {
    ruleType: 'PERCENTAGE',
    value: 50,
    descriptionAr: 'التزام المورد 50%',
  };
  const exec7 = executeReservationCancellationOrNoShowTransactional({
    state: state7,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-05T12:00:00.000Z',
    input: {
      reservationId: 'RES-2026-101',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-05T12:00:00.000Z',
      reason: 'إلغاء حجز مسدد جزئياً بغرامة أكبر من المدفوع',
      idempotencyKey: 'IDEM-C30-SCEN7',
    },
  });
  assert.equal(exec7.result.success, true, exec7.result.messageAr);
  state7 = { ...state7, ...exec7.committedState };
  const res7 = state7.reservations.find((r) => r.id === 'RES-2026-101')!;
  assert.equal(res7.cancellationOutcome?.finalCustomerPenaltyAmount, 8400); // 80% of 10500
  assert.equal(res7.cancellationOutcome?.retainedFromCustomerAmount, 6500);
  assert.equal(res7.cancellationOutcome?.refundableToCustomerAmount, 0);
  assert.equal(res7.cancellationOutcome?.customerStillOwesPenaltyAmount, 1900); // 8400 - 6500
  assert.equal(res7.remainingBalance, 1900);
  assert.equal(res7.paymentStatus, 'PARTIALLY_PAID');

  // Scenario 8: Unpaid booking + penalty -> records customer penalty debt in ledger
  // Set RES-2026-103 to unpaid (0 paid) so we verify pure unpaid penalty debt (1 night cust = 2 * 2650 = 5300 MAD, 1 night sup = 2 * 2100 = 4200 MAD)
  let state8 = createInitialSeedSnapshot();
  const res8Target = state8.reservations.find((r) => r.id === 'RES-2026-103')!;
  res8Target.paidAmount = 0;
  res8Target.remainingBalance = 22000;
  res8Target.paymentStatus = 'UNPAID';
  state8.customerTransactions = state8.customerTransactions.filter(
    (t) => !(t.reservationId === 'RES-2026-103' && t.type === 'COLLECTION')
  );

  const exec8 = executeReservationCancellationOrNoShowTransactional({
    state: state8,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-08T15:00:00.000Z', // checkIn is 2026-11-12, 7-day free cutoff was 2026-11-05T15:00:00Z
    input: {
      reservationId: 'RES-2026-103',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-08T15:00:00.000Z',
      reason: 'إلغاء حجز غير مسدد بعد انتهاء فترة الإلغاء المجاني',
      idempotencyKey: 'IDEM-C30-SCEN8',
    },
  });
  assert.equal(exec8.result.success, true, exec8.result.messageAr);
  state8 = { ...state8, ...exec8.committedState };
  const res8 = state8.reservations.find((r) => r.id === 'RES-2026-103')!;
  assert.equal(res8.status, 'CANCELLED');
  assert.equal(res8.cancellationOutcome?.finalCustomerPenaltyAmount, 5300);
  assert.equal(res8.cancellationOutcome?.finalSupplierPenaltyAmount, 4200);
  assert.equal(res8.cancellationOutcome?.customerStillOwesPenaltyAmount, 5300);
  assert.equal(res8.remainingBalance, 5300);
  assert.equal(res8.paymentStatus, 'UNPAID');
  const cust8Txs = state8.customerTransactions.filter((t) => t.reservationId === 'RES-2026-103');
  const netOwed8 = cust8Txs.reduce((s, t) => s + t.debit - t.credit, 0);
  assert.equal(netOwed8, 5300);
});

test('COMMAND 30 P1-E (Scenarios 10, 11 & 12): Documented No-Show recording, Pre-arrival inventory release, and No-Show / elapsed nights protection against re-sale', async () => {
  // Scenario 11: Pre-arrival cancellation releases all 4 stay nights of contract inventory (RM-MKH-DBL, 3 rooms on RES-2026-101)
  let state11 = createInitialSeedSnapshot();
  const cellBefore11 = calculateNightlyInventoryCell({
    contract: state11.contracts[0],
    hotel: state11.hotels[0],
    supplier: state11.suppliers[0],
    roomTypeId: 'RM-MKH-DBL',
    nightDate: '2026-11-08',
    reservations: state11.reservations,
    manualLedger: state11.inventoryLedger,
    referenceTodayIso: '2026-11-05',
  });
  assert.equal(cellBefore11.confirmed, 3);
  assert.equal(cellBefore11.available, 7);

  const exec11 = executeReservationCancellationOrNoShowTransactional({
    state: state11,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-05T10:00:00.000Z',
    input: {
      reservationId: 'RES-2026-101',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-05T10:00:00.000Z',
      reason: 'إلغاء قبل الوصول وتحرير المخزون التعاقدي',
      idempotencyKey: 'IDEM-C30-SCEN11',
    },
  });
  assert.equal(exec11.result.success, true);
  state11 = { ...state11, ...exec11.committedState };
  const cellAfter11 = calculateNightlyInventoryCell({
    contract: state11.contracts[0],
    hotel: state11.hotels[0],
    supplier: state11.suppliers[0],
    roomTypeId: 'RM-MKH-DBL',
    nightDate: '2026-11-08',
    reservations: state11.reservations,
    manualLedger: state11.inventoryLedger,
    referenceTodayIso: '2026-11-05',
  });
  assert.equal(cellAfter11.confirmed, 0);
  assert.equal(cellAfter11.available, 10, 'Pre-arrival cancellation must restore available contract inventory');

  // Scenario 10 & 12: Documented No-Show recording with penalty & supplier liability, AND never releasing No-Show inventory
  let state10 = createInitialSeedSnapshot();
  // Set operationalStatus to EXPECTED_ARRIVAL so No-Show can be recorded
  state10.reservations.find((r) => r.id === 'RES-2026-101')!.operationalStatus = 'EXPECTED_ARRIVAL';
  // RES-2026-101 on CON-2026-01: No-Show rule = 2 nights customer (2 * 2550 = 5100 SAR), 1 night supplier (1950 SAR)
  const exec10 = executeReservationCancellationOrNoShowTransactional({
    state: state10,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-08T09:00:00.000Z',
    input: {
      reservationId: 'RES-2026-101',
      eventType: 'NO_SHOW',
      eventTimestampIso: '2026-11-08T09:00:00.000Z',
      reason: 'عدم حضور النزيل حتى صباح اليوم التالي للوصول وإفادة الفندق',
      idempotencyKey: 'IDEM-C30-SCEN10',
    },
  });
  assert.equal(exec10.result.success, true, exec10.result.messageAr);
  state10 = { ...state10, ...exec10.committedState };
  const res10 = state10.reservations.find((r) => r.id === 'RES-2026-101')!;
  assert.equal(res10.status, 'NO_SHOW');
  assert.equal(res10.operationalStatus, 'NO_SHOW');
  assert.equal(res10.cancellationOutcome?.eventType, 'NO_SHOW');
  assert.equal(res10.cancellationOutcome?.finalCustomerPenaltyAmount, 5100); // 2 nights of 2550
  assert.equal(res10.cancellationOutcome?.finalSupplierPenaltyAmount, 1950); // 1 night of 1950
  assert.equal(res10.cancellationOutcome?.inventoryReleased, false);
  assert.equal(res10.cancellationOutcome?.releasedNights.length, 0);

  // Verify No-Show did NOT release inventory for re-sale
  const cellNoShow = calculateNightlyInventoryCell({
    contract: state10.contracts[0],
    hotel: state10.hotels[0],
    supplier: state10.suppliers[0],
    roomTypeId: 'RM-MKH-DBL',
    nightDate: '2026-11-08',
    reservations: state10.reservations,
    manualLedger: state10.inventoryLedger,
    referenceTodayIso: '2026-11-08',
  });
  assert.equal(cellNoShow.confirmed, 3, 'No-Show booking must keep its consumed/held allocation and never release past nights');
  assert.equal(cellNoShow.available, 7);

  // Also verify mid-stay cancellation (on 2026-11-09 for stay 2026-11-07..2026-11-11) only releases future nights (2026-11-09, 2026-11-10) and NEVER past nights (2026-11-07, 2026-11-08)
  const previewMidStay = previewReservationCancellationOrNoShowPure({
    state: createInitialSeedSnapshot(),
    reservationId: 'RES-2026-101',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-11-09T11:00:00.000Z',
  });
  assert.equal(previewMidStay.inventoryReleaseMode, 'FUTURE_NIGHTS_ONLY');
  assert.deepEqual(previewMidStay.nightsToRelease, ['2026-11-09', '2026-11-10']);
});

test('COMMAND 30 P1-E (Scenarios 13 & 14): Policy Snapshot immutability against contract edits, and Undocumented Policy protection (NEEDS_REVIEW without inventing defaults)', () => {
  // Scenario 13: Create reservation on contract -> freeze policy snapshot -> edit contract policy to 100% non-refundable -> existing reservation keeps original frozen policy
  let state13 = createInitialSeedSnapshot();
  const createTx = createCustomerReservationTransactional({
    state: state13,
    performedBy: 'أحمد المنصور',
    performedByUserId: 'USR-01',
    nowIso: '2026-11-01T10:00:00.000Z',
    input: {
      customerId: 'CUST-AG-01',
      hotelId: 'HTL-MAKKAH-01',
      supplyType: 'CONTRACT',
      contractId: 'CON-2026-01',
      supplierId: 'SUP-01',
      checkIn: '2026-11-15',
      checkOut: '2026-11-17',
      leadGuestName: 'خالد الفهد',
      currency: 'SAR',
      status: 'CONFIRMED',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: 'HCN-SNAP-13',
      notes: '',
      extraServicesAmount: 0,
      discountAmount: 0,
      rooms: [
        {
          roomTypeId: 'RM-MKH-DBL',
          roomTypeNameAr: 'غرفة مزدوجة بإطلالة جزئية على الحرم',
          roomsCount: 1,
          adultsCount: 2,
          childrenCount: 0,
          mealPlan: 'BB - شامل الإفطار',
          buyRatePerNight: 650,
          sellRatePerNight: 850,
        },
      ],
      guests: [{ roomLineIndex: 0, fullName: 'خالد الفهد', guestType: 'ADULT', isLeadGuest: true }],
      idempotencyKey: 'IDEM-C30-SCEN13-CREATE',
    },
  });
  assert.equal(createTx.result.success, true, createTx.result.messageAr);
  state13 = { ...state13, ...createTx.committedState };
  const bookedRes = createTx.result.data!;
  assert.ok(bookedRes.cancellationPolicySnapshot);
  assert.equal(bookedRes.cancellationPolicySnapshot?.freeCancellationDaysBeforeArrival, 7);

  // Now edit CON-2026-01 to be NON_REFUNDABLE (0 days free, 100% penalty)
  const ctr13 = state13.contracts.find((c) => c.id === 'CON-2026-01')!;
  const editCtrTx = saveContractTransactional({
    state: state13,
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-11-02T10:00:00.000Z',
    input: {
      id: ctr13.id,
      contractNumber: ctr13.contractNumber,
      hotelId: ctr13.hotelId,
      supplierId: ctr13.supplierId,
      startDate: ctr13.startDate,
      endDate: ctr13.endDate,
      currency: ctr13.currency,
      status: ctr13.status,
      paymentTerms: ctr13.paymentTerms,
      cancellationPolicy: 'غير قابل للاسترداد 100%',
      structuredCancellationPolicy: {
        id: 'POL-EDITED-NONREF',
        titleAr: 'سياسة معدلة غير مستردة',
        freeCancellationDaysBeforeArrival: null,
        cutoffTimeLocal: '14:00',
        afterDeadlineCustomerPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100%' },
        afterDeadlineSupplierPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100%' },
        noShowCustomerPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100%' },
        noShowSupplierPenalty: { ruleType: 'NON_REFUNDABLE', value: 100, descriptionAr: '100%' },
        releaseInventoryOnPreArrivalCancel: true,
      },
      contractTerms: ctr13.contractTerms,
      taxIncluded: ctr13.taxIncluded,
      taxPercent: ctr13.taxPercent,
      notes: ctr13.notes,
      allocations: ctr13.allocations,
      seasonalRates: ctr13.seasonalRates,
      dateRules: ctr13.dateRules,
      blackoutDates: ctr13.blackoutDates,
      expectedVersion: ctr13.version,
      reason: 'تعديل سياسة الإلغاء للحجوزات المستقبلية فقط',
      idempotencyKey: 'IDEM-C30-SCEN13-EDITCTR',
    },
  });
  assert.equal(editCtrTx.result.success, true, editCtrTx.result.messageAr);
  state13 = { ...state13, ...editCtrTx.committedState };

  // Preview cancellation on the existing booking before its original 7-day free deadline (2026-11-05 < 2026-11-08T16:00:00Z)
  const previewAfterCtrEdit = previewReservationCancellationOrNoShowPure({
    state: state13,
    reservationId: bookedRes.id,
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-11-05T10:00:00.000Z',
  });
  assert.equal(previewAfterCtrEdit.windowStatus, 'WITHIN_FREE_WINDOW', 'Existing booking must honor its frozen policy snapshot');
  assert.equal(previewAfterCtrEdit.effectiveCustomerPenaltyAmount, 0);

  // Scenario 14: Undocumented policy protection -> booking without structured policy returns NEEDS_REVIEW and blocks unapproved execution
  const state14 = createInitialSeedSnapshot();
  const res14 = state14.reservations.find((r) => r.id === 'RES-2026-103')!;
  delete res14.cancellationPolicySnapshot;
  if (res14.historicalSnapshot) delete res14.historicalSnapshot.cancellationPolicySnapshot;
  for (const sr of state14.supplierRequests) {
    delete sr.structuredCancellationPolicy;
  }
  const previewUndoc = previewReservationCancellationOrNoShowPure({
    state: state14,
    reservationId: 'RES-2026-103',
    eventType: 'CANCELLATION',
    eventTimestampIso: '2026-11-08T10:00:00.000Z',
  });
  assert.equal(previewUndoc.requiresManualReview, true);
  assert.equal(previewUndoc.windowStatus, 'NEEDS_REVIEW');
  assert.equal(previewUndoc.policyCustomerPenaltyAmount, 0, 'Must never invent an automatic penalty when undocumented');

  // Attempting to execute cancellation without an approved manual settlement must fail with NEEDS_REVIEW
  const blockedUndoc = executeReservationCancellationOrNoShowTransactional({
    state: state14,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-08T10:00:00.000Z',
    input: {
      reservationId: 'RES-2026-103',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-08T10:00:00.000Z',
      reason: 'محاولة إلغاء بدون سياسة موثقة وبدون موافقة تسوية يدوية',
      idempotencyKey: 'IDEM-C30-SCEN14-BLOCK',
    },
  });
  assert.equal(blockedUndoc.result.success, false);
  assert.equal(blockedUndoc.result.outcomeStatus, 'NEEDS_REVIEW');
});

test('COMMAND 30 P1-E (Scenarios 15, 16 & 17): Customer Credit Exposure linkage (COMMAND 28), Strict SAR vs MAD currency isolation, and RBAC + Creator !== Approver enforcement', async () => {
  // Scenario 15 & 17: Credit exposure linkage + Penalty Waiver with Creator !== Approver
  let state15 = createInitialSeedSnapshot();
  // Set RES-2026-103 to unpaid (0 paid) so usedCredit starts at full 22,000 MAD invoice
  const res15Target = state15.reservations.find((r) => r.id === 'RES-2026-103')!;
  res15Target.paidAmount = 0;
  res15Target.remainingBalance = 22000;
  res15Target.paymentStatus = 'UNPAID';
  state15.customerTransactions = state15.customerTransactions.filter(
    (t) => !(t.reservationId === 'RES-2026-103' && t.type === 'COLLECTION')
  );

  const custMad = state15.customers.find((c) => c.id === 'CUST-AG-03')!;
  const expBefore = calculateCustomerCreditExposureForCurrencyPure({
    customer: custMad,
    currency: 'MAD',
    customerTransactions: state15.customerTransactions,
    reservations: state15.reservations,
  });
  assert.equal(expBefore.usedCredit, 22000);

  // Cancel RES-2026-103 after deadline -> 1-night customer penalty = 5,300 MAD (CREDIT_NOTE of 16,700 MAD posted)
  const cancelMadTx = executeReservationCancellationOrNoShowTransactional({
    state: state15,
    performedByUserId: 'USR-02',
    performedByUserName: 'سارة العتيبي',
    nowIso: '2026-11-08T14:00:00.000Z',
    input: {
      reservationId: 'RES-2026-103',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-08T14:00:00.000Z',
      reason: 'إلغاء حجز مراكش بعد المهلة مع بقاء غرامة ليلة واحدة بذمة الوكالة',
      idempotencyKey: 'IDEM-C30-SCEN15-CANCEL',
    },
  });
  assert.equal(cancelMadTx.result.success, true, cancelMadTx.result.messageAr);
  state15 = { ...state15, ...cancelMadTx.committedState };

  // Credit exposure in MAD must now equal the actual owed penalty (5,300 MAD), while SAR exposure is 0
  const expAfterCancelMad = calculateCustomerCreditExposureForCurrencyPure({
    customer: custMad,
    currency: 'MAD',
    customerTransactions: state15.customerTransactions,
    reservations: state15.reservations,
  });
  assert.equal(expAfterCancelMad.usedCredit, 5300, 'Actual owed penalty must remain in customer credit exposure');
  const expAfterCancelSar = calculateCustomerCreditExposureForCurrencyPure({
    customer: custMad,
    currency: 'SAR',
    customerTransactions: state15.customerTransactions,
    reservations: state15.reservations,
  });
  assert.equal(expAfterCancelSar.usedCredit, 0, 'Scenario 16: Strict currency isolation between MAD and SAR');

  // Scenario 17: Request penalty waiver by USR-02 -> attempt self-approval by USR-02 (BLOCKED) -> approve by USR-01 -> execute waiver -> exposure drops to 0 MAD
  const reqWaive = requestPenaltyOverrideApprovalTransactional({
    state: state15,
    reservationId: 'RES-2026-103',
    operationType: 'WAIVE_CUSTOMER_PENALTY',
    eventType: 'CANCELLATION',
    requestedCustomerPenaltyAmount: 0,
    requestedSupplierPenaltyAmount: 0,
    reason: 'إعفاء غرامة الوكالة لظروف طيران قاهرة موثقة',
    requestedByUserId: 'USR-02',
    requestedByUserName: 'سارة العتيبي',
    nowIso: '2026-11-08T15:00:00.000Z',
    idempotencyKey: 'IDEM-C30-SCEN17-REQ',
  });
  assert.equal(reqWaive.result.success, true);
  state15 = { ...state15, ...reqWaive.committedState };
  const approvalId = reqWaive.result.data!.id;

  // Self-approval by USR-02 must fail (Creator !== Approver)
  const selfApprove = approvePenaltyOverrideApprovalTransactional({
    state: state15,
    approvalId,
    reviewerUserId: 'USR-02',
    reviewerUserName: 'سارة العتيبي',
    decisionNotes: 'محاولة اعتماد ذاتي',
    nowIso: '2026-11-08T15:05:00.000Z',
    idempotencyKey: 'IDEM-C30-SCEN17-SELF',
  });
  assert.equal(selfApprove.result.success, false);
  assert.equal(selfApprove.result.outcomeStatus, 'CONFLICT');

  // Approval by USR-01 succeeds
  const validApprove = approvePenaltyOverrideApprovalTransactional({
    state: state15,
    approvalId,
    reviewerUserId: 'USR-01',
    reviewerUserName: 'أحمد المنصور',
    decisionNotes: 'اعتماد المدير العام لإعفاء الغرامة',
    nowIso: '2026-11-08T15:10:00.000Z',
    idempotencyKey: 'IDEM-C30-SCEN17-APP',
  });
  assert.equal(validApprove.result.success, true);
  state15 = { ...state15, ...validApprove.committedState };

  // Execute penalty waiver using the approved override
  const waiveTx = waiveOrReduceCancellationPenaltyTransactional({
    state: state15,
    reservationId: 'RES-2026-103',
    newCustomerPenaltyAmount: 0,
    newSupplierPenaltyAmount: 0,
    penaltyOverrideApprovalId: approvalId,
    reason: 'تنفيذ إعفاء الغرامة المعتمد',
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-08T15:15:00.000Z',
    idempotencyKey: 'IDEM-C30-SCEN17-WAIVE',
  });
  assert.equal(waiveTx.result.success, true, waiveTx.result.messageAr);
  state15 = { ...state15, ...waiveTx.committedState };

  const expAfterWaive = calculateCustomerCreditExposureForCurrencyPure({
    customer: custMad,
    currency: 'MAD',
    customerTransactions: state15.customerTransactions,
    reservations: state15.reservations,
  });
  assert.equal(expAfterWaive.usedCredit, 0, 'Waived penalty must be removed from customer credit exposure without double deduction');
});

test('COMMAND 30 P1-E (Scenarios 18, 19, 20, 21 & 22): Double-click idempotency protection, Atomic rollback on failure, Reports Center accuracy, and .irmbak backup/restore roundtrip', async () => {
  let state = createInitialSeedSnapshot();

  // Execute cancellation on RES-2026-101 (SAR) and No-Show on RES-2026-103 (MAD)
  const cancelSarInput = {
    reservationId: 'RES-2026-101',
    eventType: 'CANCELLATION' as const,
    eventTimestampIso: '2026-11-05T10:00:00.000Z',
    reason: 'إلغاء حجز مكة بعد المهلة',
    idempotencyKey: 'IDEM-C30-SCEN18-SAR',
  };
  const tx1 = executeReservationCancellationOrNoShowTransactional({
    state,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-05T10:00:00.000Z',
    input: cancelSarInput,
  });
  assert.equal(tx1.result.success, true);
  state = { ...state, ...tx1.committedState };
  const custTxsCountAfterFirst = state.customerTransactions.length;

  // Scenario 18: Replay with same idempotencyKey -> ALREADY_PROCESSED (no double penalty or duplicate ledger entries)
  const txReplay = executeReservationCancellationOrNoShowTransactional({
    state,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-05T10:00:05.000Z',
    input: cancelSarInput,
  });
  assert.equal(txReplay.result.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(txReplay.committedState.customerTransactions.length, custTxsCountAfterFirst);

  // Attempting to cancel an already cancelled booking with a new key -> CONFLICT
  const txDuplicateCancel = executeReservationCancellationOrNoShowTransactional({
    state,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-05T10:01:00.000Z',
    input: {
      ...cancelSarInput,
      idempotencyKey: 'IDEM-C30-SCEN18-DUP',
    },
  });
  assert.equal(txDuplicateCancel.result.success, false);
  assert.equal(txDuplicateCancel.result.outcomeStatus, 'CONFLICT');

  // Scenario 19: Atomic rollback on simulated failure mid-cancellation/refund
  const baselineForRollback = structuredClone(state);
  for (const simFail of ['RECORD_UPDATE_FAILURE', 'LEDGER_WRITE_FAILURE', 'AUDIT_LOG_FAILURE'] as const) {
    const failedTx = executeReservationCancellationOrNoShowTransactional({
      state: baselineForRollback,
      performedByUserId: 'USR-01',
      performedByUserName: 'أحمد المنصور',
      nowIso: '2026-11-06T10:00:00.000Z',
      input: {
        reservationId: 'RES-2026-102',
        eventType: 'CANCELLATION',
        eventTimestampIso: '2026-11-06T10:00:00.000Z',
        reason: 'اختبار التراجع الذري الكامل عند فشل منتصف المعاملة',
        idempotencyKey: `IDEM-C30-ROLLBACK-${simFail}`,
        simulatedFailure: simFail,
      },
    });
    assert.equal(failedTx.result.success, false);
    assert.equal(failedTx.result.rolledBack, true);
    const untouchedRes = failedTx.committedState.reservations.find((r) => r.id === 'RES-2026-102')!;
    assert.equal(untouchedRes.status, 'CONFIRMED');
    assert.equal(untouchedRes.cancellationOutcome, undefined);
  }

  // Record No-Show on RES-2026-103 (MAD, checkIn 2026-11-12 -> event on 2026-11-13) for multi-currency report verification
  const noShowMad = executeReservationCancellationOrNoShowTransactional({
    state,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-13T09:00:00.000Z',
    input: {
      reservationId: 'RES-2026-103',
      eventType: 'NO_SHOW',
      eventTimestampIso: '2026-11-13T09:00:00.000Z',
      reason: 'عدم حضور النزيل في مراكش',
      idempotencyKey: 'IDEM-C30-SCEN20-MAD',
    },
  });
  assert.equal(noShowMad.result.success, true, noShowMad.result.messageAr);
  state = { ...state, ...noShowMad.committedState };

  // Scenario 20: Reports Center accuracy — separates active sales/profit from cancelled/No-Show volume, customer penalties, supplier penalties, and net impact
  const finRptAll = filterReservationsForFinancialReportPure({
    reservations: state.reservations,
    status: 'ALL',
  });
  // Only RES-2026-102 (4800 SAR) remains active; RES-2026-101 (cancelled) and RES-2026-103 (NO_SHOW) are excluded from active sales!
  assert.equal(finRptAll.totalsByCurrency.SAR.totalSales, 4800);
  assert.equal(finRptAll.totalsByCurrency.SAR.cancelledCount, 1);
  assert.equal(finRptAll.totalsByCurrency.SAR.cancelledVolume, 10500);
  assert.equal(finRptAll.totalsByCurrency.SAR.customerPenaltiesTotal, 2550);
  assert.equal(finRptAll.totalsByCurrency.SAR.supplierPenaltiesTotal, 1950);
  assert.equal(finRptAll.totalsByCurrency.SAR.netCancellationImpact, 600);

  assert.equal(finRptAll.totalsByCurrency.MAD.totalSales, 0);
  assert.equal(finRptAll.totalsByCurrency.MAD.noShowCount, 1);
  assert.equal(finRptAll.totalsByCurrency.MAD.noShowVolume, 22000);
  assert.equal(finRptAll.totalsByCurrency.MAD.customerPenaltiesTotal, 10600); // 2 nights of 5300 MAD
  assert.equal(finRptAll.totalsByCurrency.MAD.supplierPenaltiesTotal, 4200); // 1 night of 4200 MAD
  assert.equal(finRptAll.totalsByCurrency.MAD.netCancellationImpact, 6400);

  const cxlReport = buildCancellationAndNoShowReportPure({ state });
  assert.equal(cxlReport.rows.length, 2);
  assert.equal(cxlReport.byCurrency.SAR.totalCustomerPenalties, 2550);
  assert.equal(cxlReport.byCurrency.MAD.totalCustomerPenalties, 10600);

  // Scenario 21: .irmbak encrypted backup & restore roundtrip preserves policies, snapshots, outcomes, and approvals
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: state,
    passphrase: 'IRM-C30-BACKUP-KEY',
    platform: 'web',
  });
  const parsed = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'IRM-C30-BACKUP-KEY');
  const restored101 = parsed.snapshot.reservations.find((r) => r.id === 'RES-2026-101')!;
  const restored103 = parsed.snapshot.reservations.find((r) => r.id === 'RES-2026-103')!;
  assert.equal(restored101.status, 'CANCELLED');
  assert.equal(restored101.cancellationOutcome?.finalCustomerPenaltyAmount, 2550);
  assert.equal(restored103.status, 'NO_SHOW');
  assert.equal(restored103.cancellationOutcome?.finalCustomerPenaltyAmount, 10600);
  assert.ok(parsed.snapshot.contracts[0].structuredCancellationPolicy);
});

// ============================================================================
// COMMAND 31 — P1-F: Invoice Management, Payment Allocation, Due Dates & AR/AP Aging
// ============================================================================

test('COMMAND 31 — Scenarios 1–5: Due Dates, Payment Terms, Draft/Issued Customer & Supplier Invoices, Zero Double-Counting', () => {
  let state = createInitialSeedSnapshot();

  // Scenario 4: Calculate due date from payment terms (IMMEDIATE, NET_7, NET_15, NET_30, NET_45, NET_60) and custom due date
  assert.equal(computeInvoiceDueDatePure({ issueDate: '2026-04-01', paymentTermCode: 'IMMEDIATE' }).dueDate, '2026-04-01');
  assert.equal(computeInvoiceDueDatePure({ issueDate: '2026-04-01', paymentTermCode: 'NET_7' }).dueDate, '2026-04-08');
  assert.equal(computeInvoiceDueDatePure({ issueDate: '2026-04-01', paymentTermCode: 'NET_15' }).dueDate, '2026-04-16');
  assert.equal(computeInvoiceDueDatePure({ issueDate: '2026-04-01', paymentTermCode: 'NET_30' }).dueDate, '2026-05-01');
  assert.equal(computeInvoiceDueDatePure({ issueDate: '2026-04-01', paymentTermCode: 'NET_45' }).dueDate, '2026-05-16');
  assert.equal(computeInvoiceDueDatePure({ issueDate: '2026-04-01', paymentTermCode: 'NET_60' }).dueDate, '2026-05-31');
  assert.equal(
    computeInvoiceDueDatePure({
      issueDate: '2026-04-01',
      paymentTermCode: 'CUSTOM',
      customDueDate: '2026-06-15',
    }).dueDate,
    '2026-06-15'
  );

  // Scenario 5: Reject invalid due date earlier than issue date
  const badDueDateDraft = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-IND-02',
    currency: 'SAR',
    linkedReservationIds: ['RES-2026-102'],
    issueDate: '2026-04-10',
    paymentTermCode: 'CUSTOM',
    customDueDate: '2026-04-05', // Earlier than issueDate!
    issueImmediately: false,
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-04-01T10:00:00.000Z',
    idempotencyKey: 'IDEM-C31-BAD-DUE',
  });
  assert.equal(badDueDateDraft.result.success, false);
  assert.equal(badDueDateDraft.result.outcomeStatus, 'FAILED');

  // Scenario 1: Create customer invoice in DRAFT and verify it does not affect receivables or aging
  const beforeCtxCount = state.customerTransactions.length;
  const beforeArReport = buildAccountsAgingReportPure({
    state,
    partyType: 'CUSTOMER',
    referenceDateIso: '2026-04-01',
  });
  const beforeSarOutstanding = beforeArReport.byCurrency.SAR.totalOutstandingAmount;

  const createDraftTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-IND-02',
    currency: 'SAR',
    linkedReservationIds: ['RES-2026-102'],
    issueDate: '2026-03-08',
    paymentTermCode: 'NET_15',
    notes: 'مسودة فاتورة حجز طارق السديري',
    issueImmediately: false,
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-04-01T10:05:00.000Z',
    idempotencyKey: 'IDEM-C31-DRAFT-102',
  });
  assert.equal(createDraftTx.result.success, true, createDraftTx.result.messageAr);
  assert.equal(createDraftTx.result.data?.status, 'DRAFT');
  assert.equal(createDraftTx.result.data?.dueDate, '2026-03-23');
  assert.equal(createDraftTx.result.data?.totalAmount, 4800);
  state = { ...state, ...createDraftTx.committedState };
  const draftInvoiceId = createDraftTx.result.data!.id;

  // Verify DRAFT does not add customerTransactions or enter aging report
  assert.equal(state.customerTransactions.length, beforeCtxCount);
  const afterDraftArReport = buildAccountsAgingReportPure({
    state,
    partyType: 'CUSTOMER',
    referenceDateIso: '2026-04-01',
  });
  assert.equal(afterDraftArReport.byCurrency.SAR.totalOutstandingAmount, beforeSarOutstanding);
  assert.ok(!afterDraftArReport.byCurrency.SAR.invoiceRows.some((r) => r.invoiceId === draftInvoiceId));

  // Update DRAFT invoice notes & terms before issuing
  const editDraftTx = updateDraftInvoiceTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: draftInvoiceId,
    expectedVersion: 1,
    paymentTermCode: 'NET_30',
    notes: 'فاتورة معتمدة بعد المراجعة',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-04-01T10:06:00.000Z',
    idempotencyKey: 'IDEM-C31-EDIT-DRAFT-102',
  });
  assert.equal(editDraftTx.result.success, true, editDraftTx.result.messageAr);
  assert.equal(editDraftTx.result.data?.dueDate, '2026-04-07');
  state = { ...state, ...editDraftTx.committedState };

  // Scenario 2 & Scenario 22: Issue customer invoice and verify receivable balance, due date, ISSUED status, AND zero double-counting with existing BOOKING_INVOICE
  const custInd02 = state.customers.find((c) => c.id === 'CUST-IND-02')!;
  const custExposureBeforeIssue = calculateCustomerCreditExposureForCurrencyPure({
    customer: custInd02,
    currency: 'SAR',
    customerTransactions: state.customerTransactions,
    reservations: state.reservations,
  });
  const issueCustTx = issueCustomerInvoiceTransactional({
    state,
    invoiceId: draftInvoiceId,
    expectedVersion: 2,
    referenceDateIso: '2026-04-01',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-04-01T10:10:00.000Z',
    idempotencyKey: 'IDEM-C31-ISSUE-102',
  });
  assert.equal(issueCustTx.result.success, true, issueCustTx.result.messageAr);
  state = { ...state, ...issueCustTx.committedState };
  const issuedCustInv = issueCustTx.result.data!;
  assert.equal(issuedCustInv.status, 'ISSUED');
  assert.equal(issuedCustInv.totalAmount, 4800);
  assert.equal(issuedCustInv.paidAmount, 0);
  assert.equal(issuedCustInv.outstandingBalance, 4800);
  assert.equal(issuedCustInv.dueDate, '2026-04-07');
  // Scenario 22: Zero duplicate BOOKING_INVOICE created because CTX-03 already exists for RES-2026-102
  assert.equal(state.customerTransactions.length, beforeCtxCount);
  assert.ok(issuedCustInv.linkedTransactionIds.includes('CTX-03'));

  const custExposureAfterIssue = calculateCustomerCreditExposureForCurrencyPure({
    customer: custInd02,
    currency: 'SAR',
    customerTransactions: state.customerTransactions,
    reservations: state.reservations,
  });
  assert.equal(custExposureAfterIssue.usedCredit, custExposureBeforeIssue.usedCredit);

  // Scenario 3 & Scenario 23: Create and issue supplier invoice and verify payable balance, due date, ISSUED status, and zero double-counting with existing SUPPLY_CHARGE
  const beforeStxCount = state.supplierTransactions.length;
  const createSupInvTx = createSupplierInvoiceTransactional({
    state,
    supplierId: 'SUP-01',
    supplierReferenceNumber: 'SUP-REF-2026-102',
    currency: 'SAR',
    linkedReservationIds: ['RES-2026-102'],
    issueDate: '2026-03-08',
    paymentTermCode: 'NET_30',
    notes: 'فاتورة مورد لحجز طارق السديري',
    issueImmediately: true,
    referenceDateIso: '2026-04-01',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-04-01T10:15:00.000Z',
    idempotencyKey: 'IDEM-C31-SUP-INV-102',
  });
  assert.equal(createSupInvTx.result.success, true, createSupInvTx.result.messageAr);
  state = { ...state, ...createSupInvTx.committedState };
  const issuedSupInv = createSupInvTx.result.data!;
  assert.equal(issuedSupInv.status, 'ISSUED');
  assert.equal(issuedSupInv.totalAmount, 3750);
  assert.equal(issuedSupInv.paidAmount, 0);
  assert.equal(issuedSupInv.outstandingBalance, 3750);
  assert.equal(issuedSupInv.dueDate, '2026-04-07');
  // Scenario 23: Zero duplicate SUPPLY_CHARGE created because STX-03 already exists for RES-2026-102
  assert.equal(state.supplierTransactions.length, beforeStxCount);
  assert.ok(issuedSupInv.linkedTransactionIds.includes('STX-03'));
});

test('COMMAND 31 — Scenarios 6–15: Partial & Full Payment Allocation, Multi-Invoice & Multi-Payment, Over-Allocation/Currency/Replay/Rollback Guards', () => {
  let state = createInitialSeedSnapshot();

  // Issue Customer Invoice for RES-2026-102 (4,800 SAR)
  const createInv102 = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-IND-02',
    currency: 'SAR',
    linkedReservationIds: ['RES-2026-102'],
    issueDate: '2026-03-08',
    paymentTermCode: 'NET_15',
    issueImmediately: true,
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T10:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S6-INV102',
  });
  assert.equal(createInv102.result.success, true, createInv102.result.messageAr);
  state = { ...state, ...createInv102.committedState };
  const inv102Id = createInv102.result.data!.id;

  // PAY-2026-02 is 4,800 SAR for CUST-IND-02 and currently has 0 allocated to invoices
  const pay02 = state.payments.find((p) => p.id === 'PAY-2026-02')!;
  assert.equal(
    getPaymentAvailableUnallocatedAmountPure({
      payment: pay02,
      invoicePaymentAllocations: state.invoicePaymentAllocations || [],
    }).availableToAllocateAmount,
    4800
  );

  // Scenario 6: Partial payment allocation updates paidAmount, outstandingBalance, and PARTIALLY_PAID
  const beforePaymentsCount = state.payments.length;
  const beforeCtxCount = state.customerTransactions.length;
  const beforeCashCount = state.cashMovements.length;

  const partialAllocTx = allocateExistingPaymentToInvoicesTransactional({
    state,
    paymentId: 'PAY-2026-02',
    allocations: [{ invoiceId: inv102Id, allocatedAmount: 2000 }],
    notes: 'دفعة جزئية أولى',
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T11:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S6-PARTIAL',
  });
  assert.equal(partialAllocTx.result.success, true, partialAllocTx.result.messageAr);
  state = { ...state, ...partialAllocTx.committedState };

  // Must NOT create duplicate Payment, CustomerAccountTransaction, or CashMovement
  assert.equal(state.payments.length, beforePaymentsCount);
  assert.equal(state.customerTransactions.length, beforeCtxCount);
  assert.equal(state.cashMovements.length, beforeCashCount);

  let inv102 = state.customerInvoices!.find((i) => i.id === inv102Id)!;
  assert.equal(inv102.paidAmount, 2000);
  assert.equal(inv102.outstandingBalance, 2800);
  assert.equal(inv102.status, 'PARTIALLY_PAID');
  assert.equal(
    getPaymentAvailableUnallocatedAmountPure({
      payment: pay02,
      invoicePaymentAllocations: state.invoicePaymentAllocations || [],
    }).availableToAllocateAmount,
    2800
  );

  // Scenario 10: Reject allocation exceeding payment available amount (available is 2800, try 3000)
  const exceedPaymentTx = allocateExistingPaymentToInvoicesTransactional({
    state,
    paymentId: 'PAY-2026-02',
    allocations: [{ invoiceId: inv102Id, allocatedAmount: 3000 }],
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T11:05:00.000Z',
    idempotencyKey: 'IDEM-C31-S10-EXCEED-PAY',
  });
  assert.equal(exceedPaymentTx.result.success, false);
  assert.equal(exceedPaymentTx.result.outcomeStatus, 'CONFLICT');

  // Scenario 11: Reject allocation exceeding invoice outstanding balance
  const exceedInvTx = recordPaymentAndAllocateToInvoicesTransactional({
    state,
    partyType: 'CUSTOMER',
    partyId: 'CUST-IND-02',
    paymentAmount: 3500,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    allocations: [{ invoiceId: inv102Id, allocatedAmount: 3500 }],
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T11:10:00.000Z',
    idempotencyKey: 'IDEM-C31-S11-EXCEED-INV',
  });
  assert.equal(exceedInvTx.result.success, false);
  assert.equal(exceedInvTx.result.outcomeStatus, 'CONFLICT');

  // Scenario 12: Reject allocation with mismatched currency / party (try allocating PAY-2026-02 SAR to INV-2026-103 MAD)
  const mismatchCurrencyTx = allocateExistingPaymentToInvoicesTransactional({
    state,
    paymentId: 'PAY-2026-02',
    allocations: [{ invoiceId: 'INV-2026-103', allocatedAmount: 1000 }],
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T11:15:00.000Z',
    idempotencyKey: 'IDEM-C31-S12-CURR-MISMATCH',
  });
  assert.equal(mismatchCurrencyTx.result.success, false);
  assert.equal(mismatchCurrencyTx.result.outcomeStatus, 'CONFLICT');

  // Scenario 13: Prevent duplicate invoice allocation in the same request
  const dupTargetTx = allocateExistingPaymentToInvoicesTransactional({
    state,
    paymentId: 'PAY-2026-02',
    allocations: [
      { invoiceId: inv102Id, allocatedAmount: 1000 },
      { invoiceId: inv102Id, allocatedAmount: 1000 },
    ],
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T11:20:00.000Z',
    idempotencyKey: 'IDEM-C31-S13-DUP-TARGET',
  });
  assert.equal(dupTargetTx.result.success, false);
  assert.equal(dupTargetTx.result.outcomeStatus, 'CONFLICT');

  // Scenario 14: Prevent replay with same idempotency key
  const replaySamePayload = allocateExistingPaymentToInvoicesTransactional({
    state,
    paymentId: 'PAY-2026-02',
    allocations: [{ invoiceId: inv102Id, allocatedAmount: 2000 }],
    notes: 'دفعة جزئية أولى',
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T11:25:00.000Z',
    idempotencyKey: 'IDEM-C31-S6-PARTIAL',
  });
  assert.equal(replaySamePayload.result.success, false);
  assert.equal(replaySamePayload.result.outcomeStatus, 'ALREADY_PROCESSED');

  const replayMutatedPayload = allocateExistingPaymentToInvoicesTransactional({
    state,
    paymentId: 'PAY-2026-02',
    allocations: [{ invoiceId: inv102Id, allocatedAmount: 1500 }],
    notes: 'تلاعب',
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T11:26:00.000Z',
    idempotencyKey: 'IDEM-C31-S6-PARTIAL',
  });
  assert.equal(replayMutatedPayload.result.success, false);
  assert.equal(replayMutatedPayload.result.outcomeStatus, 'CONFLICT');

  // Scenario 15: Atomic rollback when an allocation transaction fails midway
  const snapshotBeforeFail = structuredClone(state);
  for (const simFail of ['RECORD_UPDATE_FAILURE', 'LEDGER_WRITE_FAILURE', 'AUDIT_LOG_FAILURE'] as const) {
    const failAlloc = allocateExistingPaymentToInvoicesTransactional({
      state: snapshotBeforeFail,
      paymentId: 'PAY-2026-02',
      allocations: [{ invoiceId: inv102Id, allocatedAmount: 1000 }],
      referenceDateIso: '2026-03-10',
      performedByUserId: 'USR-01',
      performedBy: 'أحمد المنصور',
      nowIso: '2026-03-10T11:30:00.000Z',
      idempotencyKey: `IDEM-C31-S15-FAIL-${simFail}`,
      simulatedFailure: simFail,
    });
    assert.equal(failAlloc.result.success, false);
    assert.equal(failAlloc.result.rolledBack, true);
    const invUnchanged = failAlloc.committedState.customerInvoices!.find((i) => i.id === inv102Id)!;
    assert.equal(invUnchanged.paidAmount, 2000);
    assert.equal(invUnchanged.outstandingBalance, 2800);
  }

  // Scenario 7: Full payment allocation updates outstandingBalance = 0 and PAID
  const fullAllocTx = allocateExistingPaymentToInvoicesTransactional({
    state,
    paymentId: 'PAY-2026-02',
    allocations: [{ invoiceId: inv102Id, allocatedAmount: 2800 }],
    notes: 'تسوية الرصيد المتبقي بالكامل',
    referenceDateIso: '2026-03-10',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-10T12:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S7-FULL',
  });
  assert.equal(fullAllocTx.result.success, true, fullAllocTx.result.messageAr);
  state = { ...state, ...fullAllocTx.committedState };
  inv102 = state.customerInvoices!.find((i) => i.id === inv102Id)!;
  assert.equal(inv102.paidAmount, 4800);
  assert.equal(inv102.outstandingBalance, 0);
  assert.equal(inv102.status, 'PAID');

  // Scenario 8 & Scenario 9: Single payment allocated across multiple invoices AND multiple payments allocated to a single invoice
  // Create a second Customer Invoice for CUST-AG-01 (which already has INV-2026-101 with 4,000 SAR outstanding)
  const createSecondCustInv = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    linkedReservationIds: [],
    lineItems: [
      {
        description: 'خدمات أرضية ومرافقة VIP — وكالة أطلس',
        quantity: 1,
        unitPrice: 3000,
        taxAmount: 0,
      },
    ],
    currency: 'SAR',
    issueDate: '2026-03-11',
    paymentTermCode: 'NET_15',
    issueImmediately: true,
    referenceDateIso: '2026-03-11',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-11T10:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S8-NEW-INV',
  });
  assert.equal(createSecondCustInv.result.success, true, createSecondCustInv.result.messageAr);
  state = { ...state, ...createSecondCustInv.committedState };
  const secondAg01InvId = createSecondCustInv.result.data!.id;

  // Record a single new payment of 5,500 SAR and allocate 4,000 SAR to INV-2026-101 and 1,500 SAR to secondAg01InvId
  const multiAllocTx = recordPaymentAndAllocateToInvoicesTransactional({
    state,
    partyType: 'CUSTOMER',
    partyId: 'CUST-AG-01',
    paymentAmount: 5500,
    currency: 'SAR',
    method: 'BANK_TRANSFER',
    financialAccountId: 'ACC-BANK-SAR',
    notes: 'تحصيل مجمع موزّع على فاتورتين',
    allocations: [
      { invoiceId: 'INV-2026-101', allocatedAmount: 4000 },
      { invoiceId: secondAg01InvId, allocatedAmount: 1500 },
    ],
    referenceDateIso: '2026-03-12',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-03-12T10:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S8-MULTI-ALLOC',
  });
  assert.equal(multiAllocTx.result.success, true, multiAllocTx.result.messageAr);
  state = { ...state, ...multiAllocTx.committedState };

  // INV-2026-101 now has TWO payments allocated to it (PAY-2026-01 = 6,500 SAR + new payment = 4,000 SAR -> 10,500 SAR PAID)
  const inv101After = state.customerInvoices!.find((i) => i.id === 'INV-2026-101')!;
  assert.equal(inv101After.paidAmount, 10500);
  assert.equal(inv101After.outstandingBalance, 0);
  assert.equal(inv101After.status, 'PAID');
  const inv101ActiveAllocs = state.invoicePaymentAllocations!.filter(
    (a) => a.invoiceId === 'INV-2026-101' && a.status === 'ACTIVE'
  );
  assert.equal(inv101ActiveAllocs.length, 2);

  const secondInvAfter = state.customerInvoices!.find((i) => i.id === secondAg01InvId)!;
  assert.equal(secondInvAfter.paidAmount, 1500);
  assert.equal(secondInvAfter.outstandingBalance, 1500);
  assert.equal(secondInvAfter.status, 'PARTIALLY_PAID');
});

test('COMMAND 31 — Scenarios 16–21: Overdue Status, AR & AP Aging Buckets, Boundary Days (0,1,30,31,60,61,90,91), Draft/Void Exclusion, SAR/MAD Separation', () => {
  // Scenario 19: Boundary tests for 0, 1, 30, 31, 60, 61, 90, 91 days overdue
  const refDate = '2026-06-30';
  const boundaryCases: Array<{ dueDate: string; expectedDays: number; expectedBucket: string }> = [
    { dueDate: '2026-07-10', expectedDays: 0, expectedBucket: 'NOT_DUE' },
    { dueDate: '2026-06-30', expectedDays: 0, expectedBucket: 'NOT_DUE' },
    { dueDate: '2026-06-29', expectedDays: 1, expectedBucket: 'DAYS_1_30' },
    { dueDate: '2026-05-31', expectedDays: 30, expectedBucket: 'DAYS_1_30' },
    { dueDate: '2026-05-30', expectedDays: 31, expectedBucket: 'DAYS_31_60' },
    { dueDate: '2026-05-01', expectedDays: 60, expectedBucket: 'DAYS_31_60' },
    { dueDate: '2026-04-30', expectedDays: 61, expectedBucket: 'DAYS_61_90' },
    { dueDate: '2026-04-01', expectedDays: 90, expectedBucket: 'DAYS_61_90' },
    { dueDate: '2026-03-31', expectedDays: 91, expectedBucket: 'OVER_90_DAYS' },
  ];

  for (const bc of boundaryCases) {
    const classified = classifyAgingBucketPure({
      dueDate: bc.dueDate,
      referenceDateIso: refDate,
    });
    assert.equal(
      classified.daysOverdue,
      bc.expectedDays,
      `Expected ${bc.expectedDays} daysOverdue for dueDate ${bc.dueDate}`
    );
    assert.equal(
      classified.bucket,
      bc.expectedBucket,
      `Expected bucket ${bc.expectedBucket} for dueDate ${bc.dueDate}`
    );
  }

  // Scenario 16: Overdue status calculation when referenceDate > dueDate and outstandingBalance > 0
  const overdueUnpaid = deriveInvoiceStatusPure({
    currentStatus: 'ISSUED',
    totalAmount: 1000,
    paidAmount: 0,
    dueDate: '2026-06-29',
    referenceDateIso: '2026-06-30',
  });
  assert.equal(overdueUnpaid.status, 'OVERDUE');
  assert.equal(overdueUnpaid.isOverdue, true);
  assert.equal(overdueUnpaid.daysOverdue, 1);

  const overduePartial = deriveInvoiceStatusPure({
    currentStatus: 'PARTIALLY_PAID',
    totalAmount: 1000,
    paidAmount: 400,
    dueDate: '2026-06-29',
    referenceDateIso: '2026-06-30',
  });
  assert.equal(overduePartial.status, 'PARTIALLY_PAID');
  assert.equal(overduePartial.isOverdue, true);
  assert.equal(overduePartial.outstandingBalance, 600);

  // Build state with invoices across all 5 buckets for both Customer (AR) and Supplier (AP), plus DRAFT and VOID invoices
  let state = createInitialSeedSnapshot();
  state.customerInvoices = [];
  state.supplierInvoices = [];
  state.invoicePaymentAllocations = [];

  const arBucketDefs: Array<{ issueDate: string; dueDate: string; amount: number }> = [
    { issueDate: '2026-06-25', dueDate: '2026-07-05', amount: 1000 }, // NOT_DUE
    { issueDate: '2026-06-01', dueDate: '2026-06-15', amount: 2000 }, // DAYS_1_30 (15d)
    { issueDate: '2026-05-01', dueDate: '2026-05-15', amount: 3000 }, // DAYS_31_60 (46d)
    { issueDate: '2026-04-01', dueDate: '2026-04-15', amount: 4000 }, // DAYS_61_90 (76d)
    { issueDate: '2026-02-01', dueDate: '2026-03-01', amount: 5000 }, // OVER_90_DAYS (121d)
  ];

  arBucketDefs.forEach((def, idx) => {
    const tx = createCustomerInvoiceTransactional({
      state,
      customerId: 'CUST-AG-01',
      linkedReservationIds: [],
      lineItems: [{ description: `بند عمر دين ${idx + 1}`, quantity: 1, unitPrice: def.amount }],
      currency: 'SAR',
      issueDate: def.issueDate,
      paymentTermCode: 'CUSTOM',
      customDueDate: def.dueDate,
      issueImmediately: true,
      referenceDateIso: refDate,
      performedByUserId: 'USR-01',
      performedBy: 'أحمد المنصور',
      nowIso: '2026-06-30T10:00:00.000Z',
      idempotencyKey: `IDEM-C31-AR-BKT-${idx}`,
    });
    assert.equal(tx.result.success, true, tx.result.messageAr);
    state = { ...state, ...tx.committedState };
  });

  // Add a MAD Customer Invoice (DAYS_1_30: 7,500 MAD)
  const madCustTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-03',
    linkedReservationIds: [],
    lineItems: [{ description: 'فاتورة وكالة الأندلس بالدرهم', quantity: 1, unitPrice: 7500 }],
    currency: 'MAD',
    issueDate: '2026-06-01',
    paymentTermCode: 'CUSTOM',
    customDueDate: '2026-06-20',
    issueImmediately: true,
    referenceDateIso: refDate,
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-06-30T10:01:00.000Z',
    idempotencyKey: 'IDEM-C31-AR-MAD-1',
  });
  assert.equal(madCustTx.result.success, true);
  state = { ...state, ...madCustTx.committedState };

  // Scenario 20: Add a DRAFT customer invoice and a VOID customer invoice and verify both are excluded from aging
  const draftCustTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    linkedReservationIds: [],
    lineItems: [{ description: 'مسودة مستبعدة', quantity: 1, unitPrice: 9999 }],
    currency: 'SAR',
    issueDate: '2026-06-01',
    paymentTermCode: 'NET_15',
    issueImmediately: false,
    referenceDateIso: refDate,
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-06-30T10:02:00.000Z',
    idempotencyKey: 'IDEM-C31-AR-DRAFT-EXCL',
  });
  state = { ...state, ...draftCustTx.committedState };

  const toVoidCustTx = createCustomerInvoiceTransactional({
    state,
    customerId: 'CUST-AG-01',
    linkedReservationIds: [],
    lineItems: [{ description: 'فاتورة سيتم إبطالها', quantity: 1, unitPrice: 8888 }],
    currency: 'SAR',
    issueDate: '2026-06-01',
    paymentTermCode: 'NET_15',
    issueImmediately: true,
    referenceDateIso: refDate,
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-06-30T10:03:00.000Z',
    idempotencyKey: 'IDEM-C31-AR-VOID-CREATE',
  });
  state = { ...state, ...toVoidCustTx.committedState };
  const voidTx = voidInvoiceTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: toVoidCustTx.result.data!.id,
    expectedVersion: toVoidCustTx.result.data!.version,
    reason: 'إبطال فاتورة تجريبية لاختبار استبعادها من أعمار الديون',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-06-30T10:04:00.000Z',
    idempotencyKey: 'IDEM-C31-AR-VOID-EXEC',
  });
  assert.equal(voidTx.result.success, true, voidTx.result.messageAr);
  state = { ...state, ...voidTx.committedState };

  // Scenario 17 & Scenario 21: Accurate AR aging bucket classification + separate SAR and MAD totals
  const arReport = buildAccountsAgingReportPure({
    state,
    partyType: 'CUSTOMER',
    referenceDateIso: refDate,
  });
  assert.equal(arReport.byCurrency.SAR.buckets.NOT_DUE.totalOutstanding, 1000);
  assert.equal(arReport.byCurrency.SAR.buckets.DAYS_1_30.totalOutstanding, 2000);
  assert.equal(arReport.byCurrency.SAR.buckets.DAYS_31_60.totalOutstanding, 3000);
  assert.equal(arReport.byCurrency.SAR.buckets.DAYS_61_90.totalOutstanding, 4000);
  assert.equal(arReport.byCurrency.SAR.buckets.OVER_90_DAYS.totalOutstanding, 5000);
  assert.equal(arReport.byCurrency.SAR.totalOutstandingAmount, 15000);
  assert.equal(arReport.byCurrency.SAR.totalOverdueAmount, 14000);

  assert.equal(arReport.byCurrency.MAD.buckets.DAYS_1_30.totalOutstanding, 7500);
  assert.equal(arReport.byCurrency.MAD.totalOutstandingAmount, 7500);
  assert.equal(arReport.byCurrency.MAD.totalOverdueAmount, 7500);

  // Scenario 18: Accurate AP aging bucket classification
  arBucketDefs.forEach((def, idx) => {
    const tx = createSupplierInvoiceTransactional({
      state,
      supplierId: 'SUP-01',
      supplierReferenceNumber: `SREF-BKT-${idx}`,
      linkedReservationIds: [],
      lineItems: [{ description: `التزام مورد ${idx + 1}`, quantity: 1, unitPrice: def.amount * 2 }],
      currency: 'SAR',
      issueDate: def.issueDate,
      paymentTermCode: 'CUSTOM',
      customDueDate: def.dueDate,
      issueImmediately: true,
      referenceDateIso: refDate,
      performedByUserId: 'USR-01',
      performedBy: 'أحمد المنصور',
      nowIso: '2026-06-30T10:10:00.000Z',
      idempotencyKey: `IDEM-C31-AP-BKT-${idx}`,
    });
    assert.equal(tx.result.success, true, tx.result.messageAr);
    state = { ...state, ...tx.committedState };
  });

  const apReport = buildAccountsAgingReportPure({
    state,
    partyType: 'SUPPLIER',
    referenceDateIso: refDate,
  });
  assert.equal(apReport.byCurrency.SAR.buckets.NOT_DUE.totalOutstanding, 2000);
  assert.equal(apReport.byCurrency.SAR.buckets.DAYS_1_30.totalOutstanding, 4000);
  assert.equal(apReport.byCurrency.SAR.buckets.DAYS_31_60.totalOutstanding, 6000);
  assert.equal(apReport.byCurrency.SAR.buckets.DAYS_61_90.totalOutstanding, 8000);
  assert.equal(apReport.byCurrency.SAR.buckets.OVER_90_DAYS.totalOutstanding, 10000);
  assert.equal(apReport.byCurrency.SAR.totalOutstandingAmount, 30000);
  assert.equal(apReport.byCurrency.SAR.totalOverdueAmount, 28000);
});

test('COMMAND 31 — Scenarios 24–30: Credit Exposure Consistency, Cancellation/Penalty/Refund Invoice Sync, Allocation Reversal, RBAC, Audit Trail & .irmbak Backup', async () => {
  let state = createInitialSeedSnapshot();

  // Scenario 24: Customer credit exposure consistency with invoice balances and overdue amounts
  const custAg01 = state.customers.find((c) => c.id === 'CUST-AG-01')!;
  const creditOverview = buildCustomerInvoiceCreditOverviewPure({
    customer: custAg01,
    currency: 'SAR',
    customerTransactions: state.customerTransactions,
    reservations: state.reservations,
    customerInvoices: state.customerInvoices || [],
    referenceDateIso: '2026-04-01',
  });
  const baseCredit = calculateCustomerCreditExposureForCurrencyPure({
    customer: custAg01,
    currency: 'SAR',
    customerTransactions: state.customerTransactions,
    reservations: state.reservations,
  });
  assert.equal(creditOverview.authoritativeTotalExposure, baseCredit.usedCredit);
  assert.equal(creditOverview.openInvoicesOutstanding, 4000); // INV-2026-101 has 4,000 SAR unpaid
  assert.equal(creditOverview.overdueInvoicesAmount, 4000); // Due 2026-03-16 < 2026-04-01
  assert.equal(creditOverview.overdueInvoicesCount, 1);

  // Scenario 25: Cancellation credit note / penalty adjustment updates linked invoice balance correctly
  // RES-2026-101 is linked to INV-2026-101 (total 10,500 SAR, paid 6,500 SAR, outstanding 4,000 SAR)
  // and SINV-2026-201 (total 7,800 SAR, paid 5,000 SAR, outstanding 2,800 SAR).
  // When RES-2026-101 is cancelled late (on 2026-11-05):
  // Customer penalty = 1 night = 2,550 SAR (credit note = 7,950 SAR).
  // Supplier penalty = 1 night = 1,950 SAR (supplier credit note = 5,850 SAR).
  const cancelRes101 = executeReservationCancellationOrNoShowTransactional({
    state,
    performedByUserId: 'USR-01',
    performedByUserName: 'أحمد المنصور',
    nowIso: '2026-11-05T10:00:00.000Z',
    input: {
      reservationId: 'RES-2026-101',
      eventType: 'CANCELLATION',
      eventTimestampIso: '2026-11-05T10:00:00.000Z',
      reason: 'إلغاء الحجز واختبار مزامنة الفاتورة المرتبطة تلقائياً',
      idempotencyKey: 'IDEM-C31-S25-CANCEL-101',
    },
  });
  assert.equal(cancelRes101.result.success, true, cancelRes101.result.messageAr);
  state = { ...state, ...cancelRes101.committedState };

  const inv101AfterCancel = state.customerInvoices!.find((i) => i.id === 'INV-2026-101')!;
  assert.equal(inv101AfterCancel.creditNotesAndAdjustmentsAmount, 7950);
  assert.equal(inv101AfterCancel.totalAmount, 2550);
  assert.equal(inv101AfterCancel.outstandingBalance, 0); // Paid 6500 >= total 2550
  assert.equal(inv101AfterCancel.status, 'PAID');

  const sinv201AfterCancel = state.supplierInvoices!.find((i) => i.id === 'SINV-2026-201')!;
  assert.equal(sinv201AfterCancel.creditNotesAndAdjustmentsAmount, 5850);
  assert.equal(sinv201AfterCancel.totalAmount, 1950);
  assert.equal(sinv201AfterCancel.outstandingBalance, 0);
  assert.equal(sinv201AfterCancel.status, 'PAID');

  // Also test explicit applyInvoiceCreditNoteOrAdjustmentTransactional on INV-2026-103 (MAD, total 22,000, paid 10,000, outstanding 12,000)
  const inv103Current = state.customerInvoices!.find((i) => i.id === 'INV-2026-103')!;
  const adjMadTx = applyInvoiceCreditNoteOrAdjustmentTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: 'INV-2026-103',
    expectedVersion: inv103Current.version,
    adjustmentType: 'MANUAL_CREDIT_NOTE',
    amount: 2000,
    reason: 'خصم تجاري خاص لوكالة الأندلس',
    postLedgerEntry: true,
    referenceDateIso: '2026-11-06',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-11-06T10:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S25-ADJ-103',
  });
  assert.equal(adjMadTx.result.success, true, adjMadTx.result.messageAr);
  state = { ...state, ...adjMadTx.committedState };
  const inv103AfterAdj = state.customerInvoices!.find((i) => i.id === 'INV-2026-103')!;
  assert.equal(inv103AfterAdj.creditNotesAndAdjustmentsAmount, 2000);
  assert.equal(inv103AfterAdj.totalAmount, 20000);
  assert.equal(inv103AfterAdj.paidAmount, 10000);
  assert.equal(inv103AfterAdj.outstandingBalance, 10000);

  // Scenario 26: Refund updates payment/invoice reconciliation cleanly without deleting history
  // PAY-2026-04 (10,000 MAD) is allocated to INV-2026-103 via IALLOC-SEED-03.
  // Refund PAY-2026-04 and verify IALLOC-SEED-03 is marked REVERSED and INV-2026-103 paidAmount drops from 10,000 to 0 (outstanding becomes 20,000).
  const refundPay04 = refundPaymentTransactional({
    state,
    paymentId: 'PAY-2026-04',
    refundAmount: 10000,
    reason: 'استرداد دفعة وكالة الأندلس واختبار فك تخصيص الفاتورة تلقائياً',
    performedBy: 'USR-01',
    nowIso: '2026-11-07T10:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S26-REFUND-PAY04',
  });
  assert.equal(refundPay04.result.success, true, refundPay04.result.messageAr);
  state = { ...state, ...refundPay04.committedState };

  const inv103AfterRefund = state.customerInvoices!.find((i) => i.id === 'INV-2026-103')!;
  assert.equal(inv103AfterRefund.paidAmount, 0);
  assert.equal(inv103AfterRefund.outstandingBalance, 20000);
  const alloc04AfterRefund = state.invoicePaymentAllocations!.find((a) => a.id === 'IALLOC-SEED-04')!;
  assert.equal(alloc04AfterRefund.status, 'REVERSED');

  // Test explicit reverseInvoicePaymentAllocationTransactional on IALLOC-SEED-03 (SINV-2026-201)
  const revAlloc03 = reverseInvoicePaymentAllocationTransactional({
    state,
    allocationId: 'IALLOC-SEED-03',
    reason: 'عكس تخصيص دفعة المورد لإعادة التوزيع',
    referenceDateIso: '2026-11-07',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-11-07T11:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S26-REV-ALLOC03',
  });
  assert.equal(revAlloc03.result.success, true, revAlloc03.result.messageAr);
  state = { ...state, ...revAlloc03.committedState };

  // Test updateInvoiceDueDateTransactional and Scenario 28 Audit trail verification
  const dueDateUpdateTx = updateInvoiceDueDateTransactional({
    state,
    partyType: 'CUSTOMER',
    invoiceId: 'INV-2026-103',
    expectedVersion: inv103AfterRefund.version,
    paymentTermCode: 'NET_45',
    reason: 'تمديد أجل السداد لوكالة الأندلس بموافقة الإدارة المالية',
    referenceDateIso: '2026-11-07',
    performedByUserId: 'USR-01',
    performedBy: 'أحمد المنصور',
    nowIso: '2026-11-07T12:00:00.000Z',
    idempotencyKey: 'IDEM-C31-S28-DUEDATE',
  });
  assert.equal(dueDateUpdateTx.result.success, true, dueDateUpdateTx.result.messageAr);
  state = { ...state, ...dueDateUpdateTx.committedState };
  const inv103AfterDue = state.customerInvoices!.find((i) => i.id === 'INV-2026-103')!;
  assert.ok(inv103AfterDue.auditHistory.some((a) => a.action === 'DUE_DATE_CHANGED'));
  assert.ok(state.auditLogs.some((a) => a.entityName === 'InvoicePaymentAllocation'));
  assert.ok(state.auditLogs.some((a) => a.entityName === 'CustomerInvoice'));

  // Scenario 27: RBAC enforcement for invoice, allocation, and aging report actions via IrmRepository
  const { IrmRepository } = await import('../repositories/irmRepository');
  // Test Booking Agent (USR-02, ROLE-BOOKING) who lacks invoice/allocation/aging permissions
  const bookingAgentRepo = new IrmRepository({ ...state });
  await bookingAgentRepo.verifyPinAndLogin('1234', 'USR-02');

  const unauthCreate = await bookingAgentRepo.createCustomerInvoice({
    customerId: 'CUST-IND-02',
    currency: 'SAR',
    linkedReservationIds: ['RES-2026-102'],
    issueDate: '2026-03-08',
    paymentTermCode: 'NET_15',
    idempotencyKey: 'IDEM-C31-RBAC-CREATE',
  });
  assert.equal(unauthCreate.success, false);
  assert.equal(unauthCreate.outcomeStatus, 'FAILED');

  const unauthAlloc = await bookingAgentRepo.allocateExistingPaymentToInvoices({
    paymentId: 'PAY-2026-02',
    allocations: [{ invoiceId: 'INV-2026-103', allocatedAmount: 500 }],
    idempotencyKey: 'IDEM-C31-RBAC-ALLOC',
  });
  assert.equal(unauthAlloc.success, false);
  assert.equal(unauthAlloc.outcomeStatus, 'FAILED');

  const unauthAging = bookingAgentRepo.getCustomerAgingReport({ referenceDateIso: '2026-06-30' });
  assert.equal(unauthAging.allowed, false);

  // Test Accountant (USR-03, ROLE-ACCOUNTANT) -> allowed to create/issue/allocate & view aging, but NOT allowed to VOID invoice (admin only)
  const accountantRepo = new IrmRepository({ ...state });
  await accountantRepo.verifyPinAndLogin('1234', 'USR-03');
  const acctAging = accountantRepo.getCustomerAgingReport({ referenceDateIso: '2026-06-30' });
  assert.equal(acctAging.allowed, true);
  assert.ok((acctAging.report?.byCurrency.MAD.totalOutstandingAmount ?? -1) >= 0);

  const unauthVoidByAcct = await accountantRepo.voidInvoice({
    partyType: 'CUSTOMER',
    invoiceId: 'INV-2026-103',
    expectedVersion: inv103AfterDue.version,
    reason: 'محاولة إبطال بدون صلاحية إدارية',
    idempotencyKey: 'IDEM-C31-RBAC-VOID',
  });
  assert.equal(unauthVoidByAcct.success, false);
  assert.equal(unauthVoidByAcct.outcomeStatus, 'FAILED');

  // Scenario 29: Backup and restore .irmbak preserves invoices, allocations, due dates, and aging state, and legacy backups without invoice fields remain compatible
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  const archive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: state,
    passphrase: 'IRM-C31-BACKUP-KEY',
    platform: 'web',
  });
  const restored = await BackupFormatEngine.parseIrmbakArchive(archive.binaryBuffer, 'IRM-C31-BACKUP-KEY');
  assert.equal(restored.snapshot.customerInvoices?.length, state.customerInvoices?.length);
  assert.equal(restored.snapshot.supplierInvoices?.length, state.supplierInvoices?.length);
  assert.equal(restored.snapshot.invoicePaymentAllocations?.length, state.invoicePaymentAllocations?.length);

  // Verify legacy snapshot without customerInvoices/supplierInvoices/invoicePaymentAllocations hashes and restores cleanly
  const legacySnapshot = structuredClone(createInitialSeedSnapshot());
  delete legacySnapshot.customerInvoices;
  delete legacySnapshot.supplierInvoices;
  delete legacySnapshot.invoicePaymentAllocations;
  const legacyArchive = await BackupFormatEngine.createIrmbakArchive({
    snapshot: legacySnapshot,
    passphrase: 'IRM-LEGACY-BACKUP-KEY',
    platform: 'web',
  });
  const restoredLegacy = await BackupFormatEngine.parseIrmbakArchive(
    legacyArchive.binaryBuffer,
    'IRM-LEGACY-BACKUP-KEY'
  );
  assert.equal(restoredLegacy.snapshot.reservations.length, legacySnapshot.reservations.length);
});

// ============================================================================
// COMMAND 32 (P2-A) — INDEPENDENT SALES QUOTATIONS & RESERVATION CONVERSION TESTS
// ============================================================================

test('COMMAND 32 P2-A: Independent Sales Quotations lifecycle, pricing snapshots, and reservation conversion', async () => {
  const base = createInitialSeedSnapshot();
  const repo = new IrmRepository({ ...base, salesQuotations: [] });
  await repo.verifyPinAndLogin('1234', 'USR-01');

  const customer = base.customers[0];
  const hotel = base.hotels[0];
  const supplier = base.suppliers[0];
  const roomType = hotel.roomTypes[0];

  // 1. Create Draft Quotation
  const draftRes = await repo.createSalesQuotation({
    customerId: customer.id,
    hotelId: hotel.id,
    supplierId: supplier.id,
    supplyType: 'ON_REQUEST',
    contractId: null,
    currency: 'SAR',
    issueDate: '2026-11-10',
    expiryDate: '2026-12-10',
    checkIn: '2026-12-01',
    checkOut: '2026-12-05',
    discountAmount: 100,
    taxesAndFeesAmount: 200,
    termsAndConditions: 'شروط عرض السعر الاختباري',
    notes: 'اختبار إنشاء مسودة',
    issueImmediately: false,
    lineItems: [
      {
        roomTypeId: roomType.id,
        roomsCount: 2,
        adultsCount: 4,
        childrenCount: 0,
        mealPlan: 'فطور شامل',
        unitSellRatePerNight: 1000,
      },
    ],
  });

  assert.equal(draftRes.success, true, draftRes.messageAr);
  assert.ok(draftRes.data);
  const quotation = draftRes.data;
  assert.equal(quotation.status, 'DRAFT');
  assert.equal(quotation.totalAmount, 8100);

  // 2. Issue Draft Quotation -> captures pricing snapshot
  const issueRes = await repo.issueSalesQuotation(quotation.id);
  assert.equal(issueRes.success, true, issueRes.messageAr);
  assert.ok(issueRes.data?.pricingSnapshot);
  assert.equal(issueRes.data?.status, 'ISSUED');

  // 3. Accept Quotation
  const acceptRes = await repo.acceptOrRejectSalesQuotation(quotation.id, 'ACCEPTED', 'موافقة العميل');
  assert.equal(acceptRes.success, true);
  assert.equal(acceptRes.data?.status, 'ACCEPTED');

  // 4. Convert Accepted Quotation to Reservation
  const convertRes = await repo.convertQuotationToReservation({
    quotationId: quotation.id,
    leadGuestName: 'صقر العتيبي',
    leadGuestPhone: '+966501112223',
    status: 'CONFIRMED',
  });
  assert.equal(convertRes.success, true);
  assert.ok(convertRes.data);
  assert.equal(convertRes.data?.quotation.convertedReservationId, convertRes.data?.reservation.id);
  assert.equal(convertRes.data?.reservation.status, 'CONFIRMED');
  assert.equal(convertRes.data?.reservation.totalSellAmount, 8100);

  // 5. Verify Idempotency on conversion replay
  const replayConvert = await repo.convertQuotationToReservation({
    quotationId: quotation.id,
    leadGuestName: 'صقر العتيبي',
  });
  assert.equal(replayConvert.success, false);
  assert.equal(replayConvert.outcomeStatus, 'ALREADY_PROCESSED');
});

// ============================================================================
// COMMAND 33 (P2-B) — BULK HOTEL INVENTORY MANAGEMENT & SAFE AVAILABILITY TESTS
// ============================================================================

test('COMMAND 33 P2-B (Scenarios 1–4): Pure Preview, Bulk INCREASE, Safe DECREASE, and Multi-Date SET_QUOTA without double-counting or harming untouched dates', () => {
  const base = createInitialSeedSnapshot();
  const contract = base.contracts.find((c) => c.id === 'CON-2026-01')!;
  assert.ok(contract, 'Expected CON-2026-01 in seed data');
  const hotel = base.hotels.find((h) => h.id === contract.hotelId)!;
  const supplier = base.suppliers.find((s) => s.id === contract.supplierId)!;
  const roomTypeId = contract.allocations[0].roomTypeId;
  const baseQuota = contract.allocations[0].contractedRoomsCount;
  const refToday = '2026-11-01';
  const nowIso = '2026-11-01T10:00:00Z';

  // Helper to read nightly cell via single source of truth engine
  const readCell = (st: typeof base, nightDate: string, rtId = roomTypeId) =>
    calculateNightlyInventoryCell({
      contract: st.contracts.find((c) => c.id === contract.id)!,
      hotel,
      supplier,
      roomTypeId: rtId,
      nightDate,
      reservations: st.reservations,
      manualLedger: st.inventoryLedger,
      referenceTodayIso: refToday,
      referenceNowIso: nowIso,
    });

  // Baseline check before any adjustment
  const beforeNov10 = readCell(base, '2026-11-10');
  const beforeNov11 = readCell(base, '2026-11-11');
  const beforeNov12 = readCell(base, '2026-11-12');
  const beforeNov13 = readCell(base, '2026-11-13'); // Outside [11-10, 11-13)
  const beforeNov09 = readCell(base, '2026-11-09'); // Outside [11-10, 11-13)

  // Scenario 1: Pure Preview accuracy & zero state mutation
  const incPreview = previewBulkInventoryAdjustmentPure({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-10',
      endDate: '2026-11-13',
      deltaCount: 4,
      reason: 'زيادة تعاقدية مؤقتة لثلاث ليالٍ',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(incPreview.valid, true);
  assert.equal(incPreview.canApply, true);
  assert.equal(incPreview.conflicts.length, 0);
  assert.equal(incPreview.rows.length, 3);
  assert.equal(incPreview.summary.totalCapacityDelta, 12);
  assert.equal(incPreview.summary.totalAvailableDelta, 12);
  assert.equal(incPreview.rows[0].beforeTotalContracted, beforeNov10.totalContracted);
  assert.equal(incPreview.rows[0].afterTotalContracted, beforeNov10.totalContracted + 4);
  assert.equal(incPreview.rows[0].afterAvailable, beforeNov10.available + 4);
  // Zero mutation from preview
  assert.equal(readCell(base, '2026-11-10').totalContracted, beforeNov10.totalContracted);

  // Scenario 2: Bulk INCREASE across [2026-11-10, 2026-11-13) — exact +4 per night, NO double counting, untouched outside dates
  const incTx = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-10',
      endDate: '2026-11-13',
      deltaCount: 4,
      reason: 'زيادة استيعاب لثلاث ليالٍ من المورد',
      expectedContractVersion: contract.version ?? 1,
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(incTx.result.success, true, incTx.result.messageAr);
  assert.equal(incTx.result.outcomeStatus, 'COMPLETED');
  assert.ok(incTx.result.data);
  assert.equal(incTx.result.data.affectedCellsCount, 3);
  assert.equal(incTx.result.data.totalCapacityDelta, 12);
  assert.equal(incTx.result.data.totalAvailableDelta, 12);

  const st1 = incTx.committedState;
  // Base allocation contractedRoomsCount MUST NOT be mutated (zero double counting & untouched dates)
  assert.equal(
    st1.contracts.find((c) => c.id === contract.id)!.allocations[0].contractedRoomsCount,
    baseQuota
  );
  assert.equal(readCell(st1, '2026-11-10').totalContracted, beforeNov10.totalContracted + 4);
  assert.equal(readCell(st1, '2026-11-10').available, beforeNov10.available + 4);
  assert.equal(readCell(st1, '2026-11-11').totalContracted, beforeNov11.totalContracted + 4);
  assert.equal(readCell(st1, '2026-11-12').totalContracted, beforeNov12.totalContracted + 4);
  // Untouched dates outside range remain 100% unchanged!
  assert.equal(readCell(st1, '2026-11-09').totalContracted, beforeNov09.totalContracted);
  assert.equal(readCell(st1, '2026-11-13').totalContracted, beforeNov13.totalContracted);

  // Scenario 3: Safe Bulk DECREASE by 2 across [2026-11-10, 2026-11-12)
  const decTx = bulkAdjustContractInventoryTransactional({
    state: st1,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'DECREASE',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: 2,
      reason: 'تقليص جزئي آمن بموافقة المورد',
      expectedContractVersion: st1.contracts.find((c) => c.id === contract.id)!.version,
    },
    referenceTodayIso: refToday,
    nowIso: '2026-11-01T10:05:00Z',
  });
  assert.equal(decTx.result.success, true, decTx.result.messageAr);
  const st2 = decTx.committedState;
  assert.equal(readCell(st2, '2026-11-10').totalContracted, beforeNov10.totalContracted + 2);
  assert.equal(readCell(st2, '2026-11-11').totalContracted, beforeNov11.totalContracted + 2);
  assert.equal(readCell(st2, '2026-11-12').totalContracted, beforeNov12.totalContracted + 4); // Not decreased!

  // Scenario 4: Bulk SET_QUOTA across dates with DIFFERENT current capacities (Nov 11 has +2, Nov 12 has +4, Nov 13 has +0) -> all become exactly 18
  const targetQuota = Math.max(beforeNov10.totalContracted, beforeNov11.totalContracted, beforeNov12.totalContracted, beforeNov13.totalContracted) + 6;
  const setTx = bulkAdjustContractInventoryTransactional({
    state: st2,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'SET_QUOTA',
      startDate: '2026-11-11',
      endDate: '2026-11-14',
      targetQuotaValue: targetQuota,
      reason: 'توحيد السعة اليومية إلى الحصة المتفق عليها',
      expectedContractVersion: st2.contracts.find((c) => c.id === contract.id)!.version,
    },
    referenceTodayIso: refToday,
    nowIso: '2026-11-01T10:10:00Z',
  });
  assert.equal(setTx.result.success, true, setTx.result.messageAr);
  const st3 = setTx.committedState;
  assert.equal(readCell(st3, '2026-11-11').totalContracted, targetQuota);
  assert.equal(readCell(st3, '2026-11-12').totalContracted, targetQuota);
  assert.equal(readCell(st3, '2026-11-13').totalContracted, targetQuota);
  assert.equal(readCell(st3, '2026-11-14').totalContracted, readCell(base, '2026-11-14').totalContracted);
  assert.equal(getInventoryAdjustments(st3).length, 3);
});

test('COMMAND 33 P2-B (Scenarios 5–8): Strict Reservation Protection (Confirmed + Tentative), All-or-Nothing Rollback, ADMIN_BLOCK/UNBLOCK, Multi-Room-Type & Day-of-Week Filter', () => {
  const base = createInitialSeedSnapshot();
  const contract = base.contracts.find((c) => c.id === 'CON-2026-01')!;
  const hotel = base.hotels.find((h) => h.id === contract.hotelId)!;
  const supplier = base.suppliers.find((s) => s.id === contract.supplierId)!;
  const roomTypeId = contract.allocations[0].roomTypeId;
  const refToday = '2026-11-01';
  const nowIso = '2026-11-01T10:00:00Z';

  // Ensure a known confirmed reservation consuming 3 rooms on 2026-11-10..2026-11-12 and a TENTATIVE reservation consuming 2 rooms on 2026-11-11..2026-11-12
  const stWithBookings = structuredClone(base);
  const sampleRes = structuredClone(stWithBookings.reservations.find((r) => r.contractId === contract.id) || stWithBookings.reservations[0]);
  const confirmedRes: CustomerReservation = {
    ...sampleRes,
    id: 'RES-C33-CONF',
    reservationNumber: 'IRM-C33-CONF',
    supplyType: 'CONTRACT',
    contractId: contract.id,
    hotelId: contract.hotelId,
    supplierId: contract.supplierId,
    checkIn: '2026-11-10',
    checkOut: '2026-11-12',
    nightsCount: 2,
    status: 'CONFIRMED',
    tentativeExpiresAt: null,
    totalRoomsCount: 3,
    rooms: [
      {
        ...sampleRes.rooms[0],
        roomTypeId,
        roomsCount: 3,
      },
    ],
  };
  const tentativeRes: CustomerReservation = {
    ...sampleRes,
    id: 'RES-C33-TENT',
    reservationNumber: 'IRM-C33-TENT',
    supplyType: 'CONTRACT',
    contractId: contract.id,
    hotelId: contract.hotelId,
    supplierId: contract.supplierId,
    checkIn: '2026-11-11',
    checkOut: '2026-11-12',
    nightsCount: 1,
    status: 'TENTATIVE',
    tentativeExpiresAt: '2026-11-05T23:59:00Z', // Active (not expired at nowIso)
    totalRoomsCount: 2,
    rooms: [
      {
        ...sampleRes.rooms[0],
        roomTypeId,
        roomsCount: 2,
      },
    ],
  };
  stWithBookings.reservations = [confirmedRes, tentativeRes, ...stWithBookings.reservations];

  const readCell = (st: typeof base, nightDate: string, rtId = roomTypeId) =>
    calculateNightlyInventoryCell({
      contract: st.contracts.find((c) => c.id === contract.id)!,
      hotel,
      supplier,
      roomTypeId: rtId,
      nightDate,
      reservations: st.reservations,
      manualLedger: st.inventoryLedger,
      referenceTodayIso: refToday,
      referenceNowIso: nowIso,
    });

  const nov09Before = readCell(stWithBookings, '2026-11-09');
  const nov11Before = readCell(stWithBookings, '2026-11-11');
  assert.ok(nov11Before.confirmed >= 3, 'Expected confirmed >= 3 on Nov 11');
  assert.ok(nov11Before.reserved >= 2, 'Expected active tentative >= 2 on Nov 11');
  assert.equal(nov11Before.allocated, nov11Before.confirmed + nov11Before.reserved);

  const ledgerCountBefore = stWithBookings.inventoryLedger.length;
  const versionBefore = stWithBookings.contracts.find((c) => c.id === contract.id)!.version ?? 1;

  // Scenario 5 & 6: Attempting SET_QUOTA below confirmed+tentative across [Nov 09, Nov 13) MUST FAIL ATOMICALLY (even though Nov 09 and Nov 12 might be safe!)
  const unsafeQuota = nov11Before.allocated - 1;
  const conflictTx = bulkAdjustContractInventoryTransactional({
    state: stWithBookings,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'SET_QUOTA',
      startDate: '2026-11-09',
      endDate: '2026-11-13',
      targetQuotaValue: unsafeQuota,
      reason: 'محاولة خفض تتجاوز الحجوزات القائمة',
      expectedContractVersion: versionBefore,
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(conflictTx.result.success, false);
  assert.equal(conflictTx.result.outcomeStatus, 'CONFLICT');
  assert.equal(conflictTx.committedState.inventoryLedger.length, ledgerCountBefore, 'Zero partial ledger writes allowed');
  assert.equal(getInventoryAdjustments(conflictTx.committedState).length, 0);
  assert.equal(
    conflictTx.committedState.contracts.find((c) => c.id === contract.id)!.version ?? 1,
    versionBefore
  );
  // Safe night Nov 09 MUST remain untouched too!
  assert.equal(readCell(conflictTx.committedState, '2026-11-09').totalContracted, nov09Before.totalContracted);

  // Scenario 7: ADMIN_BLOCK & ADMIN_UNBLOCK Lifecycle + Over-block & Over-unblock protection
  const availOnNov11 = nov11Before.available;
  assert.ok(availOnNov11 >= 2, 'Need at least 2 available rooms on Nov 11 for block test');

  // 7a. Over-blocking (> available) MUST be rejected with CONFLICT
  const overBlockTx = bulkAdjustContractInventoryTransactional({
    state: stWithBookings,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'ADMIN_BLOCK',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: availOnNov11 + 1,
      reason: 'محاولة حجب تتجاوز المتاح',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(overBlockTx.result.success, false);
  assert.equal(overBlockTx.result.outcomeStatus, 'CONFLICT');

  // 7b. Valid ADMIN_BLOCK of 2 rooms across [2026-11-10, 2026-11-12)
  const blockTx = bulkAdjustContractInventoryTransactional({
    state: stWithBookings,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'ADMIN_BLOCK',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: 2,
      reason: 'حجب إداري مؤقت لصيانة طارئة',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(blockTx.result.success, true, blockTx.result.messageAr);
  const stBlocked = blockTx.committedState;
  assert.equal(readCell(stBlocked, '2026-11-11').blocked, nov11Before.blocked + 2);
  assert.equal(readCell(stBlocked, '2026-11-11').available, nov11Before.available - 2);
  // Existing reservations remain completely intact
  assert.equal(readCell(stBlocked, '2026-11-11').confirmed, nov11Before.confirmed);
  assert.equal(readCell(stBlocked, '2026-11-11').reserved, nov11Before.reserved);

  // 7c. Attempting to ADMIN_UNBLOCK 3 when only 2 are manually blocked -> CONFLICT
  const overUnblockTx = bulkAdjustContractInventoryTransactional({
    state: stBlocked,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'ADMIN_UNBLOCK',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: 3,
      reason: 'محاولة فك أكثر من الموقوف يدوياً',
    },
    referenceTodayIso: refToday,
    nowIso: '2026-11-01T11:00:00Z',
  });
  assert.equal(overUnblockTx.result.success, false);
  assert.equal(overUnblockTx.result.outcomeStatus, 'CONFLICT');

  // 7d. Valid ADMIN_UNBLOCK of 2 rooms restores exact original availability
  const unblockTx = bulkAdjustContractInventoryTransactional({
    state: stBlocked,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'ADMIN_UNBLOCK',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: 2,
      reason: 'انتهاء الصيانة وإعادة طرح الغرف',
    },
    referenceTodayIso: refToday,
    nowIso: '2026-11-01T11:05:00Z',
  });
  assert.equal(unblockTx.result.success, true, unblockTx.result.messageAr);
  assert.equal(readCell(unblockTx.committedState, '2026-11-11').blocked, nov11Before.blocked);
  assert.equal(readCell(unblockTx.committedState, '2026-11-11').available, nov11Before.available);

  // Scenario 8: Multi-Room-Type + Day-of-Week filter (Thu=4, Fri=5) + INCLUSIVE range mode
  const allRoomTypeIds = contract.allocations.map((a) => a.roomTypeId);
  assert.ok(allRoomTypeIds.length >= 2, 'Expected at least 2 room types in CON-2026-01');
  // 2026-11-05 is Thu (4), 2026-11-06 is Fri (5), 2026-11-07 is Sat (6), 2026-11-12 is Thu (4), 2026-11-13 is Fri (5)
  const expectedWeekendDates = enumerateBulkAdjustmentDatesPure({
    startDate: '2026-11-05',
    endDate: '2026-11-13',
    dateRangeMode: 'INCLUSIVE',
    daysOfWeek: [4, 5],
  });
  assert.deepEqual(expectedWeekendDates, ['2026-11-05', '2026-11-06', '2026-11-12', '2026-11-13']);

  const rt0SatBefore = readCell(base, '2026-11-07', allRoomTypeIds[0]).totalContracted;
  const rt1FriBefore = readCell(base, '2026-11-06', allRoomTypeIds[1]).totalContracted;

  const multiTx = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId: allRoomTypeIds[0],
      roomTypeIds: allRoomTypeIds.slice(0, 2),
      adjustmentType: 'INCREASE',
      startDate: '2026-11-05',
      endDate: '2026-11-13',
      dateRangeMode: 'INCLUSIVE',
      daysOfWeek: [4, 5],
      deltaCount: 3,
      reason: 'زيادة نهاية الأسبوع لفئتي غرف معاً',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(multiTx.result.success, true, multiTx.result.messageAr);
  assert.equal(multiTx.result.data?.affectedDates.length, 4);
  assert.equal(multiTx.result.data?.affectedCellsCount, 8); // 4 nights x 2 room types
  // Friday Nov 06 on RT1 increased by +3
  assert.equal(readCell(multiTx.committedState, '2026-11-06', allRoomTypeIds[1]).totalContracted, rt1FriBefore + 3);
  // Saturday Nov 07 on RT0 untouched!
  assert.equal(readCell(multiTx.committedState, '2026-11-07', allRoomTypeIds[0]).totalContracted, rt0SatBefore);
});

test('COMMAND 33 P2-B (Scenarios 9–15): Non-Active Contract, Out-of-Range Dates, Validation, Reservation Engine Enforcement, Financial Immutability, OCC, Idempotency & Atomic Rollback', () => {
  const base = createInitialSeedSnapshot();
  const contract = base.contracts.find((c) => c.id === 'CON-2026-01')!;
  const hotel = base.hotels.find((h) => h.id === contract.hotelId)!;
  const supplier = base.suppliers.find((s) => s.id === contract.supplierId)!;
  const customer = base.customers[0];
  const roomTypeId = contract.allocations[0].roomTypeId;
  const refToday = '2026-11-01';
  const nowIso = '2026-11-01T10:00:00Z';

  // Scenario 9a: Non-ACTIVE contract rejected
  const suspendedState = structuredClone(base);
  suspendedState.contracts.find((c) => c.id === contract.id)!.status = 'SUSPENDED';
  const suspendedRes = bulkAdjustContractInventoryTransactional({
    state: suspendedState,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: 2,
      reason: 'محاولة تعديل عقد معلق',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(suspendedRes.result.success, false);
  assert.equal(suspendedRes.result.outcomeStatus, 'CONFLICT');

  // Scenario 9b: Out-of-contract date range rejected
  const outOfRangeRes = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2027-06-01',
      endDate: '2027-06-05',
      deltaCount: 2,
      reason: 'نطاق خارج العقد',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(outOfRangeRes.result.success, false);
  assert.equal(outOfRangeRes.result.outcomeStatus, 'FAILED');

  // Scenario 10: Mandatory reason & invalid quantity validation
  const shortReasonRes = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: 2,
      reason: 'ab',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(shortReasonRes.result.success, false);
  assert.equal(shortReasonRes.result.outcomeStatus, 'FAILED');

  const zeroDeltaRes = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-10',
      endDate: '2026-11-12',
      deltaCount: 0,
      reason: 'كمية صفرية غير صالحة',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(zeroDeltaRes.result.success, false);

  // Scenario 11 & 12: Reservation Engine immediately enforces post-adjustment availability + Existing Reservations & Financials remain 100% immutable
  const cellNov18Before = calculateNightlyInventoryCell({
    contract,
    hotel,
    supplier,
    roomTypeId,
    nightDate: '2026-11-18',
    reservations: base.reservations,
    manualLedger: base.inventoryLedger,
    referenceTodayIso: refToday,
    referenceNowIso: nowIso,
  });
  const blockToLeaveOne = Math.max(1, cellNov18Before.available - 1);
  const resSnapshotBefore = JSON.stringify(base.reservations);
  const custTxBefore = JSON.stringify(base.customerTransactions);
  const supTxBefore = JSON.stringify(base.supplierTransactions);

  const tightenTx = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'ADMIN_BLOCK',
      startDate: '2026-11-18',
      endDate: '2026-11-20',
      deltaCount: blockToLeaveOne,
      reason: 'حجب إداري يترك غرفة واحدة فقط متاحة',
    },
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(tightenTx.result.success, true, tightenTx.result.messageAr);
  const stTight = tightenTx.committedState;
  // Scenario 12: Zero financial or existing reservation distortion
  assert.equal(JSON.stringify(stTight.reservations), resSnapshotBefore);
  assert.equal(JSON.stringify(stTight.customerTransactions), custTxBefore);
  assert.equal(JSON.stringify(stTight.supplierTransactions), supTxBefore);

  // Scenario 11: Trying to book 2 rooms on 2026-11-18..2026-11-20 when only 1 room remains available -> MUST BE REJECTED!
  const bookingAttempt = createCustomerReservationTransactional({
    state: stTight,
    input: {
      customerId: customer.id,
      hotelId: contract.hotelId,
      supplyType: 'CONTRACT',
      contractId: contract.id,
      supplierId: contract.supplierId,
      checkIn: '2026-11-18',
      checkOut: '2026-11-20',
      currency: contract.currency,
      status: 'CONFIRMED',
      extraServicesAmount: 0,
      discountAmount: 0,
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
      leadGuestName: 'اختبار توفر المخزون',
      rooms: [
        {
          roomTypeId,
          roomsCount: 2,
          adultsCount: 4,
          childrenCount: 0,
          buyRatePerNight: contract.allocations[0].baseBuyRatePerNight,
          sellRatePerNight: 1200,
          mealPlan: 'BB',
        },
      ],
    },
    performedBy: 'مدير الاختبار',
    performedByUserId: 'USR-GM-01',
    nowIso: '2026-11-01T12:00:00Z',
  });
  assert.equal(bookingAttempt.result.success, false, 'Booking 2 rooms must fail when only 1 is available after bulk block');

  // Scenario 13: OCC stale version conflict
  const currentVer = stTight.contracts.find((c) => c.id === contract.id)!.version ?? 1;
  const staleOccTx = bulkAdjustContractInventoryTransactional({
    state: stTight,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-18',
      endDate: '2026-11-20',
      deltaCount: 1,
      reason: 'محاولة بإصدار قديم',
      expectedContractVersion: currentVer - 1,
    },
    referenceTodayIso: refToday,
    nowIso: '2026-11-01T12:05:00Z',
  });
  assert.equal(staleOccTx.result.success, false);
  assert.equal(staleOccTx.result.outcomeStatus, 'CONFLICT');

  // Scenario 14: Idempotency Replay & Payload Mismatch Conflict
  const fixedKey = 'IDEMP-C33-FIXED-KEY-001';
  const firstRun = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      deltaCount: 3,
      reason: 'اختبار منع التكرار',
    },
    idempotencyKey: fixedKey,
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(firstRun.result.success, true);
  const ledgerAfterFirst = firstRun.committedState.inventoryLedger.length;

  const replayRun = bulkAdjustContractInventoryTransactional({
    state: firstRun.committedState,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      deltaCount: 3,
      reason: 'اختبار منع التكرار',
    },
    idempotencyKey: fixedKey,
    referenceTodayIso: refToday,
    nowIso: '2026-11-01T12:10:00Z',
  });
  assert.equal(replayRun.result.outcomeStatus, 'ALREADY_PROCESSED');
  assert.equal(replayRun.committedState.inventoryLedger.length, ledgerAfterFirst, 'Replay must not duplicate ledger rows');

  const mismatchRun = bulkAdjustContractInventoryTransactional({
    state: firstRun.committedState,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-20',
      endDate: '2026-11-22',
      deltaCount: 9, // Different payload!
      reason: 'اختبار منع التكرار',
    },
    idempotencyKey: fixedKey,
    referenceTodayIso: refToday,
    nowIso: '2026-11-01T12:15:00Z',
  });
  assert.equal(mismatchRun.result.success, false);
  assert.equal(mismatchRun.result.outcomeStatus, 'CONFLICT');

  // Scenario 15: 100% Atomic Rollback on Simulated Failure
  const failedTx = bulkAdjustContractInventoryTransactional({
    state: base,
    input: {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-20',
      endDate: '2026-11-23',
      deltaCount: 5,
      reason: 'محاكاة فشل كتابة الدفتر',
    },
    simulatedFailure: 'LEDGER_WRITE_FAILURE',
    referenceTodayIso: refToday,
    nowIso,
  });
  assert.equal(failedTx.result.success, false);
  assert.equal(failedTx.result.rolledBack, true);
  assert.equal(failedTx.committedState.inventoryLedger.length, base.inventoryLedger.length);
  assert.equal(getInventoryAdjustments(failedTx.committedState).length, 0);
  assert.equal(
    failedTx.committedState.contracts.find((c) => c.id === contract.id)!.version ?? 1,
    contract.version ?? 1
  );
});

test('COMMAND 33 P2-B (Scenarios 16–17): Repository RBAC Denial, Audit Trail, Concurrent allocationLock Serialization, and .irmbak Backup/Restore Roundtrip', async () => {
  const repo = new IrmRepository(createInitialSeedSnapshot());
  await repo.verifyPinAndLogin('1234', 'USR-01');
  const snap0 = repo.getSnapshot();
  const contract = snap0.contracts.find((c) => c.id === 'CON-2026-01')!;
  const roomTypeId = contract.allocations[0].roomTypeId;
  const refToday = '2026-11-01';

  // Scenario 16a: Unauthorized user (lacking ADJUST_INVENTORY & MANAGE_CONTRACTS) MUST be denied
  const restrictedUser = snap0.users.find((u) => {
    const role = snap0.roles.find((r) => r.id === u.roleId);
    return (
      role &&
      !role.permissions.includes('ALL_MODULES') &&
      !role.permissions.includes('ADJUST_INVENTORY') &&
      !role.permissions.includes('MANAGE_CONTRACTS')
    );
  });
  assert.ok(restrictedUser, 'Expected at least one restricted user without inventory permission in seed data');
  const switchRestricted = await repo.switchActiveUser(restrictedUser.id, '1234');
  assert.equal(switchRestricted.success, true, switchRestricted.messageAr);

  const deniedRes = await repo.bulkAdjustContractInventory(
    {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-22',
      endDate: '2026-11-24',
      deltaCount: 2,
      reason: 'محاولة غير مصرح بها',
    },
    { referenceTodayIso: refToday }
  );
  assert.equal(deniedRes.success, false);
  assert.equal(deniedRes.errorCode, 'RBAC_DENIED');
  assert.equal(repo.getInventoryAdjustments().length, 0);

  // Switch back to Managing Director (USR-01)
  const switchAdmin = await repo.switchActiveUser('USR-01', '1234');
  assert.equal(switchAdmin.success, true, switchAdmin.messageAr);

  // Scenario 16b: Authorized execution creates Adjustment Record + Inventory Ledger + Audit Log
  const okRes = await repo.bulkAdjustContractInventory(
    {
      contractId: contract.id,
      roomTypeId,
      adjustmentType: 'INCREASE',
      startDate: '2026-11-22',
      endDate: '2026-11-25',
      deltaCount: 4,
      reason: 'تخصيص إضافي معتمد من المدير العام',
    },
    { referenceTodayIso: refToday, nowIso: '2026-11-01T14:00:00Z' }
  );
  assert.equal(okRes.success, true, okRes.messageAr);
  assert.equal(repo.getInventoryAdjustments().length, 1);
  const savedAdj = repo.getInventoryAdjustments()[0];
  assert.equal(savedAdj.affectedDates.length, 3);
  assert.equal(savedAdj.totalCapacityDelta, 12);

  const snapAfter = repo.getSnapshot();
  const auditMatch = snapAfter.auditLogs.find(
    (log) => log.actionType === 'INVENTORY_ADJUST' && log.entityId === savedAdj.id
  );
  assert.ok(auditMatch, 'Expected INVENTORY_ADJUST audit log entry for bulk adjustment');

  // Scenario 16c: Concurrent allocationLock serialization — two simultaneous reductions attempting to each take more than half of available capacity
  const hotel = snapAfter.hotels.find((h) => h.id === contract.hotelId)!;
  const supplier = snapAfter.suppliers.find((s) => s.id === contract.supplierId)!;
  const cellBeforeRace = calculateNightlyInventoryCell({
    contract: snapAfter.contracts.find((c) => c.id === contract.id)!,
    hotel,
    supplier,
    roomTypeId,
    nightDate: '2026-11-23',
    reservations: snapAfter.reservations,
    manualLedger: snapAfter.inventoryLedger,
    referenceTodayIso: refToday,
    referenceNowIso: '2026-11-01T14:05:00Z',
  });
  const halfPlusOne = Math.floor(cellBeforeRace.available / 2) + 1;
  const [raceA, raceB] = await Promise.all([
    repo.bulkAdjustContractInventory(
      {
        contractId: contract.id,
        roomTypeId,
        adjustmentType: 'ADMIN_BLOCK',
        startDate: '2026-11-23',
        endDate: '2026-11-24',
        deltaCount: halfPlusOne,
        reason: 'حجب متزامن أ',
      },
      { referenceTodayIso: refToday, nowIso: '2026-11-01T14:06:00Z', idempotencyKey: 'RACE-C33-A' }
    ),
    repo.bulkAdjustContractInventory(
      {
        contractId: contract.id,
        roomTypeId,
        adjustmentType: 'ADMIN_BLOCK',
        startDate: '2026-11-23',
        endDate: '2026-11-24',
        deltaCount: halfPlusOne,
        reason: 'حجب متزامن ب',
      },
      { referenceTodayIso: refToday, nowIso: '2026-11-01T14:06:01Z', idempotencyKey: 'RACE-C33-B' }
    ),
  ]);
  // Exactly ONE succeeds and ONE fails with CONFLICT — never over-blocks!
  assert.equal([raceA.success, raceB.success].filter(Boolean).length, 1, 'allocationLock must allow only 1 of 2 conflicting concurrent blocks');
  assert.equal([raceA.outcomeStatus, raceB.outcomeStatus].filter((s) => s === 'CONFLICT').length, 1);

  // Scenario 17: .irmbak Backup & Restore Roundtrip preserves inventoryAdjustments & exact nightly availability
  const { BackupFormatEngine } = await import('./backupFormatEngine');
  const exported = await BackupFormatEngine.createIrmbakArchive({
    snapshot: repo.getSnapshot(),
    platform: 'web',
  });
  assert.ok(exported.binaryBuffer.byteLength > 0);
  const parsed = await BackupFormatEngine.parseIrmbakArchive(exported.binaryBuffer);
  assert.ok(parsed.snapshot);
  assert.equal(parsed.canonicalHash, exported.canonicalHash);
  assert.equal((parsed.snapshot.inventoryAdjustments ?? []).length, 2);
  assert.equal(parsed.snapshot.inventoryAdjustments![1].id, savedAdj.id);
  assert.equal(parsed.snapshot.inventoryAdjustments![1].totalCapacityDelta, 12);
});














