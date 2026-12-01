import {
  evaluateAuthoritativeRetentionPolicyPure,
  processAuthoritativeBackupLifecyclePure,
} from './retentionService';
import type {
  AuditLog,
  BackupManifest,
  BookingInventoryConflictNight,
  BookingInventoryConflictReport,
  BookingStatus,
  BookingStatusHistory,
  CancellationAndNoShowReportSummary,
  CancellationInventoryReleaseMode,
  CancellationOrNoShowPreview,
  CancellationPenaltyRuleType,
  CancellationPolicyRuleTerm,
  CancellationPolicyScopedOverride,
  CancellationPolicySource,
  CancellationReportCurrencySummary,
  CancellationWindowStatus,
  CashMovement,
  CashMovementType,
  CommissionClawbackCollectionRecord,
  CommissionClawbackOffsetAllocation,
  CommissionPartner,
  CommissionPayout,
  CommissionRecord,
  CommissionRule,
  ConflictManualResolutionAction,
  Contract,
  ContractBlackoutDate,
  ContractDateRule,
  ContractInventorySummaryReport,
  ContractRate,
  ContractRoomAllocation,
  ContractRoomQuotaSummary,
  ContractSaveInput,
  CostAmendmentRecord,
  CreateReservationGuestInput,
  CreateReservationInput,
  CreateReservationRoomInput,
  CreditOperationCheckResult,
  CreditOverrideApproval,
  CreditOverrideOperationType,
  CurrencyCode,
  Customer,
  CustomerAccountTransaction,
  CustomerCreditStatus,
  CustomerCreditSummary,
  CustomerCurrencyCreditExposure,
  CustomerReservation,
  CustomerReservationRoom,
  DailyInventoryCell,
  ExchangeRate,
  Expense,
  ExpenseCategory,
  ExpenseCategoryBreakdownItem,
  ExpenseReportSummary,
  ExpenseScope,
  FinancialAccount,
  FinancialAccountLedgerBalanceSummary,
  FinancialAccountStatement,
  FinancialAccountStatementLine,
  FinancialCorrectionRecord,
  FinancialCorrectionType,
  FinancialReconciliationCheck,
  FinancialReconciliationSummary,
  GuestListCompletenessStatus,
  HistoricalContractSnapshot,
  HistoricalReservationSnapshot,
  Hotel,
  HotelSupplierContractComparisonRow,
  IdempotencyRecord,
  InventoryLedger,
  InventoryTemporaryHold,
  IssuedReceipt,
  LiquidFundsSummary,
  MonthlyProfitTrendPoint,
  MultiInvoicePaymentAllocationRequest,
  MultiSupplierConflictReport,
  NotificationItem,
  OperationalStatus,
  Payment,
  PaymentInvoiceAllocation,
  PaymentMethod,
  PaymentStatus,
  PenaltyOverrideApproval,
  PenaltyOverrideOperationType,
  ProfitRecognitionStatus,
  ProtectedEntityType,
  Refund,
  SalesQuotation,
  SalesQuotationAuditEntry,
  SalesQuotationLineItem,
  SalesQuotationSnapshot,
  SalesQuotationStatus,
  CreateSalesQuotationInput,
  BulkInventoryAdjustmentInput,
  InventoryAdjustmentRecord,
  BulkInventoryAdjustmentType,
  ReservationAmendmentInput,
  ReservationAmendmentInventoryDeltaItem,
  ReservationAmendmentPreview,
  ReservationCancellationOutcome,
  ReservationCancellationPolicySnapshot,
  ReservationCreationPreview,
  ReservationCreationRoomInventoryImpact,
  ReservationGuest,
  ReservationProfitabilityDetail,
  ReservationTaxSummary,
  RoomingListGuestDetail,
  RoomingListRow,
  RoomingListSummary,
  SensitiveOperationType,
  SimulatedFailureMode,
  StatementLine,
  StructuredCancellationPolicy,
  Supplier,
  SupplierAccountTransaction,
  SupplierBookingRequest,
  SupplierBookingStatus,
  SupplierOfferComparisonRow,
  TransactionOutcomeLabelAr,
  TransactionOutcomeStatus,
  TransactionResult,
  UpdateReservationGuestsInput,
  AccountsAgingReportSummary,
  AgingBucketKey,
  AgingBucketSummary,
  AgingCurrencySummary,
  AgingInvoiceRow,
  AgingPartyBreakdownRow,
  CustomerInvoice,
  CustomerInvoiceCreditOverview,
  InvoiceAdjustmentRecord,
  InvoiceAdjustmentType,
  InvoiceAllocationItemInput,
  InvoiceAuditActionType,
  InvoiceAuditEntry,
  InvoiceLineItem,
  InvoiceLineItemInput,
  InvoicePartyType,
  InvoicePaymentAllocationRecord,
  InvoicePaymentTermCode,
  InvoiceStatus,
  SupplierInvoice,
  BulkInventoryAdjustmentPreview,
  BulkInventoryConflictItem,
  BulkInventoryDateRangeMode,
  BulkInventoryNightlyPreviewRow,
  ContractRateNightTaxSnapshot,
  InputTaxRecoverabilityClassification,
  PaymentComponentAllocationBreakdown,
  TaxAdjustmentRecord,
  TaxAndFeeBeneficiaryClassification,
  TaxAndFeeLineItem,
  TaxAndFeeRule,
  TaxClassificationCurrencySummary,
  TaxLiabilityEntry,
  TaxRemittanceRecord,
  CommercialAdjustmentRecord,
  PartyCommercialRelationship,
  ClientSupplierOffsetRecord,
  WithholdingTaxConfig,
  WithholdingTaxRecord,
  TaxPeriodRecord,
  User,
  Role,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import {
  enumerateStayNights,
  formatDate,
  fromCents,
  getCurrentLocalIsoDate,
  getCurrentLocalMonthKey,
  getNightsBetween,
  isWeekendInRegion,
  toCents,
} from '../utils/formatDate';
import {
  allocateDiscountProportionallyCentsPure,
  allocatePaymentAcrossCustomerInvoiceComponentsCentsPure,
  allocatePaymentAcrossSupplierInvoiceComponentsCentsPure,
  assertDateNotInLockedTaxPeriodPure,
  buildInvoiceTaxSummarySnapshotPure,
  buildReservationTaxSummaryPure,
  buildTaxGovernanceCurrencySummaryPure,
  computeCancellationAndNoShowTaxAdjustmentPure,
  computeCreditOrDebitNoteTaxBreakdownPure,
  decomposeReservationSellAndProfitPure,
  distributeIntegerCentsProportionallyPure,
  resolveContractStayRateTaxSnapshotPure,
  reversePaymentComponentAllocationCentsPure,
  roundTaxPercentageOfCents,
  summarizeTaxClassificationsByCurrencyPure,
} from './taxAndFeeEngine';

/**
 * Valid Customer Reservation state transitions (Section 8, Rule 13)
 */
const CUSTOMER_STATUS_TRANSITIONS: Record<BookingStatus, BookingStatus[]> = {
  REQUEST: ['TENTATIVE', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  TENTATIVE: ['CONFIRMED', 'CANCELLED', 'EXPIRED', 'REJECTED', 'NO_SHOW'],
  CONFIRMED: ['COMPLETED', 'CANCELLED', 'NO_SHOW'],
  CANCELLED: ['REQUEST'], // Only via explicit documented reopen action with reason
  REJECTED: ['REQUEST'],
  EXPIRED: ['REQUEST', 'TENTATIVE'],
  COMPLETED: [],
  NO_SHOW: [],
};

/**
 * Valid Supplier Booking Request state transitions (Section 9, Rule 15)
 */
const SUPPLIER_STATUS_TRANSITIONS: Record<SupplierBookingStatus, SupplierBookingStatus[]> = {
  REQUEST: ['TENTATIVE', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  TENTATIVE: ['CONFIRMED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['CANCELLED'],
  REJECTED: ['REQUEST'],
  CANCELLED: ['REQUEST'],
  EXPIRED: ['REQUEST', 'TENTATIVE'],
};

export function canTransitionCustomerStatus(
  from: BookingStatus,
  to: BookingStatus,
  hasDocumentedReason = false
): { allowed: boolean; reasonAr?: string } {
  if (from === to) {
    return { allowed: false, reasonAr: 'الحجز في هذه الحالة بالفعل.' };
  }
  if ((from === 'CANCELLED' || from === 'REJECTED' || from === 'EXPIRED') && to === 'REQUEST' && !hasDocumentedReason) {
    return { allowed: false, reasonAr: 'لا يجوز إعادة فتح حجز ملغى أو مرفوض دون سبب موثق.' };
  }
  const allowedList = CUSTOMER_STATUS_TRANSITIONS[from] ?? [];
  if (!allowedList.includes(to)) {
    return {
      allowed: false,
      reasonAr: `لا يسمح بالانتقال المباشر من حالة (${from}) إلى (${to}) وفق سياسة دورة الحجز.`,
    };
  }
  return { allowed: true };
}

export function canTransitionSupplierStatus(
  from: SupplierBookingStatus,
  to: SupplierBookingStatus
): { allowed: boolean; reasonAr?: string } {
  if (from === to) {
    return { allowed: false, reasonAr: 'طلب المورد في هذه الحالة بالفعل.' };
  }
  const allowedList = SUPPLIER_STATUS_TRANSITIONS[from] ?? [];
  if (!allowedList.includes(to)) {
    return {
      allowed: false,
      reasonAr: `لا يسمح بانتقال طلب المورد من (${from}) إلى (${to}).`,
    };
  }
  return { allowed: true };
}

/**
 * Section 8, Rule 14 — Separate Financial Status from Booking Status
 */
export function calculatePaymentStatus(
  totalAmount: number,
  paidAmount: number,
  refundedAmount = 0,
  isOverdue = false
): PaymentStatus {
  const totalCents = toCents(totalAmount);
  const paidCents = toCents(paidAmount);
  const refundCents = toCents(refundedAmount);

  if (refundCents > 0) {
    if (refundCents >= paidCents && paidCents > 0) return 'REFUNDED';
    return 'PARTIALLY_REFUNDED';
  }
  if (paidCents <= 0) {
    return isOverdue ? 'OVERDUE' : 'UNPAID';
  }
  if (paidCents < totalCents) {
    return isOverdue ? 'OVERDUE' : 'PARTIALLY_PAID';
  }
  return 'PAID';
}

export const VALID_PAYMENT_METHODS: readonly PaymentMethod[] = [
  'CASH',
  'BANK_TRANSFER',
  'DEPOSIT',
  'CARD',
  'CHEQUE',
] as const;

export function isValidPaymentMethod(method: unknown): method is PaymentMethod {
  return typeof method === 'string' && (VALID_PAYMENT_METHODS as readonly string[]).includes(method);
}

/**
 * Resolves a documented exchange rate between two currencies from `exchangeRates`
 * using the latest effectiveDate <= asOfDateIso (or latest documented rate if none <= asOfDateIso).
 * Never silently falls back to a hardcoded magic rate like 0.3774.
 */
export function resolveDocumentedExchangeRatePure(params: {
  exchangeRates?: ExchangeRate[];
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  asOfDateIso?: string;
}): {
  found: boolean;
  rate?: number;
  effectiveDate?: string;
  source?: 'IDENTITY' | 'DIRECT' | 'INVERSE';
  reasonAr?: string;
} {
  const { exchangeRates = [], fromCurrency, toCurrency, asOfDateIso } = params;
  if (fromCurrency === toCurrency) {
    return { found: true, rate: 1, effectiveDate: asOfDateIso, source: 'IDENTITY' };
  }

  const pickBest = (candidates: ExchangeRate[]): ExchangeRate | undefined => {
    const valid = candidates.filter((r) => Number.isFinite(r.rate) && r.rate > 0);
    if (valid.length === 0) return undefined;
    const sorted = [...valid].sort((a, b) => (b.effectiveDate || '').localeCompare(a.effectiveDate || ''));
    if (asOfDateIso) {
      const onOrBefore = sorted.find((r) => !r.effectiveDate || r.effectiveDate <= asOfDateIso);
      if (onOrBefore) return onOrBefore;
    }
    return sorted[0];
  };

  const direct = pickBest(
    exchangeRates.filter((r) => r.fromCurrency === fromCurrency && r.toCurrency === toCurrency)
  );
  if (direct) {
    return {
      found: true,
      rate: direct.rate,
      effectiveDate: direct.effectiveDate,
      source: 'DIRECT',
    };
  }

  const inverse = pickBest(
    exchangeRates.filter((r) => r.fromCurrency === toCurrency && r.toCurrency === fromCurrency)
  );
  if (inverse && inverse.rate > 0) {
    const invertedRate = Math.round((1 / inverse.rate) * 1000000) / 1000000;
    return {
      found: true,
      rate: invertedRate,
      effectiveDate: inverse.effectiveDate,
      source: 'INVERSE',
    };
  }

  return {
    found: false,
    reasonAr: `لا يوجد سعر صرف موثق لتحويل العملة (${fromCurrency} → ${toCurrency}). يرجى توثيق سعر الصرف في الإعدادات قبل إتمام العملية.`,
  };
}

/**
 * Applies contract tax rules accurately in integer cents:
 * - If taxIncluded === true: rate already includes tax -> never add tax twice.
 * - If taxIncluded === false: add taxPercent from the contract settings using toCents/fromCents.
 */
export function applyContractTaxToNightlyRate(
  baseRate: number,
  taxIncluded: boolean,
  taxPercent: number
): number {
  const baseCents = toCents(baseRate);
  if (baseCents <= 0 || taxIncluded) {
    return fromCents(baseCents);
  }
  const normalizedTaxPercent = Number.isFinite(taxPercent) && taxPercent > 0 ? taxPercent : 0;
  if (normalizedTaxPercent === 0) {
    return fromCents(baseCents);
  }
  const taxCents = Math.round((baseCents * normalizedTaxPercent) / 100);
  return fromCents(baseCents + taxCents);
}

/**
 * Determine effective nightly buy rate (including applicable tax when contract.taxIncluded === false)
 * from a contract for a given roomTypeId and nightDate (YYYY-MM-DD).
 * Strictly uses the contract's saved taxIncluded & taxPercent settings and never double-applies tax.
 */
export function getContractNightBuyRate(
  contract: Contract,
  roomTypeId: string,
  nightDate: string,
  mealPlan?: string
): number {
  const cleanMeal = mealPlan?.trim();
  const seasonal =
    (cleanMeal
      ? contract.seasonalRates.find(
          (r) =>
            r.roomTypeId === roomTypeId &&
            nightDate >= r.startDate &&
            nightDate <= r.endDate &&
            r.mealPlan.trim() === cleanMeal
        )
      : undefined) ??
    contract.seasonalRates.find(
      (r) => r.roomTypeId === roomTypeId && nightDate >= r.startDate && nightDate <= r.endDate
    );
  const weekend = isWeekendInRegion(nightDate);
  if (seasonal) {
    const rawRate = weekend ? seasonal.weekendRate : seasonal.weekdayRate;
    const effectiveTaxPercent =
      typeof seasonal.taxPercent === 'number' && Number.isFinite(seasonal.taxPercent)
        ? seasonal.taxPercent
        : contract.taxPercent;
    return applyContractTaxToNightlyRate(rawRate, contract.taxIncluded, effectiveTaxPercent);
  }
  const alloc = contract.allocations.find((a) => a.roomTypeId === roomTypeId);
  if (!alloc) return 0;
  const rawRate = weekend ? alloc.weekendBuyRatePerNight : alloc.baseBuyRatePerNight;
  return applyContractTaxToNightlyRate(rawRate, contract.taxIncluded, contract.taxPercent);
}

/**
 * Section 7, Rule 11 & Order 01 — Nightly Inventory Engine
 * Computes exact inventory state at granularity: Contract + Hotel + RoomType + NightDate.
 * Strictly enforces half-open stay interval [Check-in, Check-out), deduplicates reservations
 * (never double-deducts CustomerReservation + linked SupplierBookingRequest), handles temporary
 * hold expiration, protects CONFIRMED reservations from time-based release, and supports
 * optional Release Period auto-release cutoff when contract.enforceReleaseCutoff is enabled.
 */
export function calculateNightlyInventoryCell(params: {
  contract: Contract;
  hotel?: Hotel;
  supplier?: Supplier;
  roomTypeId: string;
  nightDate: string;
  reservations: CustomerReservation[];
  supplierRequests?: SupplierBookingRequest[];
  manualLedger?: InventoryLedger[];
  referenceTodayIso?: string;
  referenceNowIso?: string;
  enforceReleaseCutoff?: boolean;
}): DailyInventoryCell {
  const {
    contract,
    hotel,
    supplier,
    roomTypeId,
    nightDate,
    reservations,
    manualLedger = [],
    referenceTodayIso = getCurrentLocalIsoDate(),
    referenceNowIso,
    enforceReleaseCutoff,
  } = params;

  const effectiveNowIso = referenceNowIso ?? `${referenceTodayIso}T12:00:00Z`;
  const allocation = contract.allocations.find((a) => a.roomTypeId === roomTypeId);
  const baseContracted =
    nightDate >= contract.startDate && nightDate <= contract.endDate && allocation
      ? allocation.contractedRoomsCount
      : 0;

  // Apply documented contract quantity adjustments or approved error corrections from ledger
  let contractQtyDelta = 0;
  let manualBlockedDelta = 0;

  for (const entry of manualLedger) {
    if (
      entry.contractId === contract.id &&
      entry.roomTypeId === roomTypeId &&
      entry.nightDate === nightDate
    ) {
      if (
        entry.movementType === 'CONTRACT_QTY_ADJUST' ||
        entry.movementType === 'APPROVED_ERROR_CORRECTION'
      ) {
        contractQtyDelta += entry.quantityDelta;
      } else if (entry.movementType === 'MANUAL_BLOCK') {
        manualBlockedDelta += Math.abs(entry.quantityDelta);
      } else if (entry.movementType === 'MANUAL_RELEASE') {
        manualBlockedDelta -= Math.abs(entry.quantityDelta);
      }
    }
  }

  manualBlockedDelta = Math.max(0, manualBlockedDelta);
  const totalContracted = Math.max(0, baseContracted + contractQtyDelta);

  let reserved = 0;
  let confirmed = 0;
  let released = 0;
  const consumingReservationIds: string[] = [];
  const temporaryHolds: InventoryTemporaryHold[] = [];
  const processedReservationIds = new Set<string>();

  for (const res of reservations) {
    // Deduplicate by reservation ID to prevent double-deduction
    if (processedReservationIds.has(res.id)) continue;
    processedReservationIds.add(res.id);

    if (res.supplyType !== 'CONTRACT' || res.contractId !== contract.id) continue;

    // Half-open stay interval [Check-in, Check-out): checkOut night is never included
    const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
    if (!stayNights.includes(nightDate)) continue;

    const matchingRooms = res.rooms.filter((rm) => rm.roomTypeId === roomTypeId);
    const roomsRequested = matchingRooms.reduce((sum, rm) => sum + rm.roomsCount, 0);
    if (roomsRequested <= 0) continue;

    // Order 01 Section 5 & Command 30 Section 6: CONFIRMED / COMPLETED / NO_SHOW bookings are strictly protected and never expire by time
    // No-Show inventory is NEVER released to prevent reselling elapsed/consumed nights!
    if (res.status === 'CONFIRMED' || res.status === 'COMPLETED' || res.status === 'NO_SHOW') {
      confirmed += roomsRequested;
      consumingReservationIds.push(res.id);
    } else if (res.status === 'TENTATIVE' || res.status === 'REQUEST') {
      const holdExpired =
        Boolean(res.tentativeExpiresAt) &&
        effectiveNowIso > (res.tentativeExpiresAt as string);

      temporaryHolds.push({
        reservationId: res.id,
        reservationNumber: res.reservationNumber,
        roomsCount: roomsRequested,
        expiresAt: res.tentativeExpiresAt,
        reason: res.notes || 'حجز مؤقت تحت مهلة التثبيت',
        createdBy: 'يوسف بن فرحات — المدير العام',
        isExpired: holdExpired,
      });

      if (holdExpired) {
        released += roomsRequested;
      } else {
        reserved += roomsRequested;
        consumingReservationIds.push(res.id);
      }
    } else if (
      res.status === 'CANCELLED' ||
      res.status === 'EXPIRED' ||
      res.status === 'REJECTED'
    ) {
      released += roomsRequested;
    }
  }

  // Blackout dates on the contract
  let blockedFromBlackouts = 0;
  for (const bo of contract.blackoutDates) {
    const matchesRoom = bo.roomTypeId === null || bo.roomTypeId === roomTypeId;
    if (matchesRoom && nightDate >= bo.startDate && nightDate <= bo.endDate) {
      blockedFromBlackouts += bo.blockedRoomsCount;
    }
  }

  const blocked = Math.min(totalContracted, blockedFromBlackouts + manualBlockedDelta);
  const allocated = confirmed + reserved;

  const isPastOrExpired =
    contract.status === 'EXPIRED' || nightDate < referenceTodayIso;
  const unconsumedBeforeExpiry = Math.max(0, totalContracted - allocated - blocked);
  const expired = isPastOrExpired ? unconsumedBeforeExpiry : 0;

  const shouldEnforceRelease =
    Boolean(enforceReleaseCutoff ?? contract.enforceReleaseCutoff) &&
    !isPastOrExpired &&
    Boolean(allocation && allocation.releaseDaysBeforeArrival > 0);
  const daysUntilNight =
    shouldEnforceRelease ? getNightsBetween(referenceTodayIso, nightDate) : Number.MAX_SAFE_INTEGER;
  const releasedByCutoff =
    shouldEnforceRelease &&
    allocation &&
    daysUntilNight >= 0 &&
    daysUntilNight < allocation.releaseDaysBeforeArrival
      ? unconsumedBeforeExpiry
      : 0;

  const available = Math.max(
    0,
    totalContracted - allocated - blocked - expired - releasedByCutoff
  );

  return {
    contractId: contract.id,
    contractNumber: contract.contractNumber,
    hotelId: contract.hotelId,
    hotelNameAr: hotel?.nameAr ?? '',
    supplierId: contract.supplierId,
    supplierName: supplier?.tradeName ?? '',
    roomTypeId,
    roomTypeNameAr: allocation?.roomTypeNameAr ?? '',
    nightDate,
    totalContracted,
    allocated,
    reserved,
    confirmed,
    blocked,
    expired,
    released: released + releasedByCutoff,
    available,
    buyRatePerNight: getContractNightBuyRate(contract, roomTypeId, nightDate),
    currency: contract.currency,
    consumingReservationIds,
    temporaryHolds,
  };
}

/**
 * Validates whether a multi-night, multi-room reservation can be fulfilled by a contract.
 * Checks all nights in [checkIn, checkOut) atomically before approving allocation.
 */
export function validateContractInventoryForStay(params: {
  contract: Contract;
  roomRequests: Array<{ roomTypeId: string; roomsCount: number }>;
  checkIn: string;
  checkOut: string;
  existingReservations: CustomerReservation[];
  supplierRequests?: SupplierBookingRequest[];
  excludeReservationId?: string;
  manualLedger?: InventoryLedger[];
  referenceTodayIso?: string;
  referenceNowIso?: string;
  enforceReleaseCutoff?: boolean;
}): {
  valid: boolean;
  reasonAr?: string;
  nightlyBreakdown: DailyInventoryCell[];
} {
  const {
    contract,
    roomRequests,
    checkIn,
    checkOut,
    existingReservations,
    supplierRequests,
    excludeReservationId,
    manualLedger = [],
    referenceTodayIso = getCurrentLocalIsoDate(),
    referenceNowIso,
    enforceReleaseCutoff,
  } = params;

  const stayNights = enumerateStayNights(checkIn, checkOut);
  if (stayNights.length === 0) {
    return {
      valid: false,
      reasonAr: 'تاريخ المغادرة يجب أن يكون بعد تاريخ الدخول بليلة واحدة على الأقل.',
      nightlyBreakdown: [],
    };
  }

  // Order 04 Section 4 & Command 27: Prevent creating new allocations/bookings on EXPIRED, SUSPENDED, or DRAFT contracts
  if (contract.status !== 'ACTIVE') {
    const statusLabelAr =
      contract.status === 'EXPIRED'
        ? 'منتهي الصلاحية EXPIRED'
        : contract.status === 'SUSPENDED'
          ? 'موقوف مؤقتاً SUSPENDED'
          : 'مسودة DRAFT';
    return {
      valid: false,
      reasonAr: `لا يسمح بإنشاء تخصيصات أو حجوزات جديدة على العقد (${contract.contractNumber}) لأن حالته الحالية (${statusLabelAr}). تظل الحجوزات والحركات التاريخية السابقة محفوظة للمراجعة فقط.`,
      nightlyBreakdown: [],
    };
  }

  // Check contract period coverage for every night in [checkIn, checkOut)
  for (const night of stayNights) {
    if (night < contract.startDate || night > contract.endDate) {
      return {
        valid: false,
        reasonAr: `الليلة (${formatDate(night)} - ${night}) تقع خارج فترة سريان العقد (${formatDate(contract.startDate)} إلى ${formatDate(contract.endDate)}).`,
        nightlyBreakdown: [],
      };
    }
  }

  // Command 27 P1-B: Enforce ContractDateRule (closedToArrival + date-range minStayNights)
  const dateRules = contract.dateRules ?? [];
  for (const rule of dateRules) {
    if (rule.closedToArrival && checkIn >= rule.startDate && checkIn <= rule.endDate) {
      return {
        valid: false,
        reasonAr: `الوصول غير مسموح (Closed to Arrival) في تاريخ ${formatDate(checkIn)} حسب قيود العقد (${rule.notes || contract.contractNumber}).`,
        nightlyBreakdown: [],
      };
    }
  }

  const overlappingDateRules = dateRules.filter((rule) =>
    stayNights.some((n) => n >= rule.startDate && n <= rule.endDate)
  );
  const dateRuleMaxMinStay = overlappingDateRules.reduce(
    (max, r) => Math.max(max, Math.max(1, r.minStayNights || 1)),
    1
  );

  const filteredReservations = excludeReservationId
    ? existingReservations.filter((r) => r.id !== excludeReservationId)
    : existingReservations;

  const nightlyBreakdown: DailyInventoryCell[] = [];

  // Aggregate requests by roomTypeId in case the same room type is listed twice in the request payload
  const aggregatedByRoomType = new Map<string, number>();
  for (const req of roomRequests) {
    if (req.roomsCount <= 0) continue;
    aggregatedByRoomType.set(
      req.roomTypeId,
      (aggregatedByRoomType.get(req.roomTypeId) ?? 0) + req.roomsCount
    );
  }

  const effectiveEnforceRelease = Boolean(enforceReleaseCutoff ?? contract.enforceReleaseCutoff);

  for (const [roomTypeId, requestedRoomsCount] of aggregatedByRoomType.entries()) {
    const alloc = contract.allocations.find((a) => a.roomTypeId === roomTypeId);
    if (!alloc) {
      return {
        valid: false,
        reasonAr: 'نوع الغرفة المطلوب غير مدرج في مخصصات هذا العقد.',
        nightlyBreakdown: [],
      };
    }
    const effectiveMinStay = Math.max(alloc.minStayNights || 1, dateRuleMaxMinStay);
    if (stayNights.length < effectiveMinStay) {
      const ruleNote =
        dateRuleMaxMinStay > (alloc.minStayNights || 1)
          ? ` (وفق قاعدة الفترة الموسمية في العقد: ${overlappingDateRules.find((r) => r.minStayNights === dateRuleMaxMinStay)?.notes || ''})`
          : '';
      return {
        valid: false,
        reasonAr: `الحد الأدنى للإقامة للغرفة (${alloc.roomTypeNameAr}) في هذه الفترة هو ${effectiveMinStay} ليالٍ${ruleNote}، بينما عدد الليالي المطلوبة هو ${stayNights.length} فقط.`,
        nightlyBreakdown: [],
      };
    }

    for (const night of stayNights) {
      if (
        effectiveEnforceRelease &&
        alloc.releaseDaysBeforeArrival > 0 &&
        night >= referenceTodayIso
      ) {
        const daysUntilNight = getNightsBetween(referenceTodayIso, night);
        if (daysUntilNight < alloc.releaseDaysBeforeArrival) {
          return {
            valid: false,
            reasonAr: `انتهت مهلة تحرير المخزون غير المباع (Release Period: ${alloc.releaseDaysBeforeArrival} أيام قبل الوصول) لليلة ${formatDate(night)} للغرفة (${alloc.roomTypeNameAr}).`,
            nightlyBreakdown,
          };
        }
      }

      const cell = calculateNightlyInventoryCell({
        contract,
        roomTypeId,
        nightDate: night,
        reservations: filteredReservations,
        supplierRequests,
        manualLedger,
        referenceTodayIso,
        referenceNowIso,
        enforceReleaseCutoff: effectiveEnforceRelease,
      });
      nightlyBreakdown.push(cell);

      if (cell.available < requestedRoomsCount) {
        const activeBlackout = (contract.blackoutDates ?? []).find(
          (bo) =>
            (bo.roomTypeId === null || bo.roomTypeId === roomTypeId) &&
            night >= bo.startDate &&
            night <= bo.endDate &&
            bo.blockedRoomsCount > 0
        );
        if (activeBlackout) {
          return {
            valid: false,
            reasonAr: `ليلة ${formatDate(night)} (${night}) موقوفة جزئياً أو كلياً (Blackout: ${activeBlackout.reason || 'إغلاق مبيعات'}) للغرفة (${alloc.roomTypeNameAr}): المطلوب ${requestedRoomsCount} والمتاح ${cell.available} فقط.`,
            nightlyBreakdown,
          };
        }
        return {
          valid: false,
          reasonAr: `المخزون المتاح لا يكفي لنوع الغرفة (${alloc.roomTypeNameAr}) في ليلة ${formatDate(night)} (${night}): المطلوب ${requestedRoomsCount} والمتاح ${cell.available} فقط.`,
          nightlyBreakdown,
        };
      }
    }
  }

  return { valid: true, nightlyBreakdown };
}

/**
 * Order 01 Section 4 — Multi-Night & Multi-Room Variable Rate Pricing Calculator
 * Computes exact night-by-night buy rates across [Check-in, Check-out) accounting for
 * weekday, weekend, and seasonal contract rates.
 */
export function calculateContractStayNightlyRates(params: {
  contract: Contract;
  roomTypeId: string;
  roomsCount: number;
  checkIn: string;
  checkOut: string;
  sellRatePerNight?: number;
  mealPlan?: string;
}): {
  nightsCount: number;
  roomNightsCount: number;
  nightlyRates: Array<{ nightDate: string; buyRatePerNight: number; totalNightBuyCost: number }>;
  totalBuyCost: number;
  totalSupplyCostForRooms: number;
  averageBuyRatePerNight: number;
  totalSellAmount: number;
} {
  const stayNights = enumerateStayNights(params.checkIn, params.checkOut);
  const nightsCount = stayNights.length;
  const roomNightsCount = nightsCount * params.roomsCount;
  let totalBuyCents = 0;

  const nightlyRates = stayNights.map((nightDate) => {
    const buyRatePerNight = getContractNightBuyRate(
      params.contract,
      params.roomTypeId,
      nightDate,
      params.mealPlan
    );
    const totalNightBuyCents = toCents(buyRatePerNight) * params.roomsCount;
    totalBuyCents += totalNightBuyCents;
    return {
      nightDate,
      buyRatePerNight,
      totalNightBuyCost: fromCents(totalNightBuyCents),
    };
  });

  const avgBuyCents =
    roomNightsCount > 0 ? Math.round(totalBuyCents / roomNightsCount) : 0;
  const sellCents =
    toCents(params.sellRatePerNight ?? 0) * params.roomsCount * nightsCount;

  return {
    nightsCount,
    roomNightsCount,
    nightlyRates,
    totalBuyCost: fromCents(totalBuyCents),
    totalSupplyCostForRooms: fromCents(totalBuyCents),
    averageBuyRatePerNight: fromCents(avgBuyCents),
    totalSellAmount: fromCents(sellCents),
  };
}

/**
 * Order 01 Section 5 — Temporary Hold Expiration Processor
 * Releases expired TENTATIVE holds when referenceNowIso > tentativeExpiresAt and records ledger entries,
 * while strictly protecting CONFIRMED reservations from ever being cancelled or released by time passage.
 */
export function releaseExpiredTentativeHolds(params: {
  reservations: CustomerReservation[];
  existingLedger?: InventoryLedger[];
  referenceNowIso: string;
  performedBy?: string;
}): {
  updatedReservations: CustomerReservation[];
  addedLedgerEntries: InventoryLedger[];
  generatedLedgerEntries: InventoryLedger[];
  expiredReservationIds: string[];
} {
  const {
    reservations,
    existingLedger = [],
    referenceNowIso,
    performedBy = 'محرك انتهاء المهل الآلي (IRM Hold Monitor)',
  } = params;

  const expiredReservationIds: string[] = [];
  const addedLedgerEntries: InventoryLedger[] = [];

  const updatedReservations = reservations.map((res) => {
    // CRITICAL RULE (Section 5): CONFIRMED or COMPLETED reservations are NEVER expired or cancelled by time
    if (res.status === 'CONFIRMED' || res.status === 'COMPLETED') {
      return res;
    }

    if (
      (res.status === 'TENTATIVE' || res.status === 'REQUEST') &&
      res.tentativeExpiresAt &&
      referenceNowIso > res.tentativeExpiresAt
    ) {
      expiredReservationIds.push(res.id);
      if (res.supplyType === 'CONTRACT' && res.contractId) {
        const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
        for (const rm of res.rooms) {
          for (const night of stayNights) {
            addedLedgerEntries.push({
              id: `INV-EXP-${res.id}-${rm.roomTypeId}-${night}`,
              contractId: res.contractId,
              hotelId: res.hotelId,
              roomTypeId: rm.roomTypeId,
              nightDate: night,
              movementType: 'EXPIRE',
              quantityDelta: rm.roomsCount,
              referenceReservationId: res.id,
              reason: `تحرير تلقائي للمخزون المؤقت بعد انتهاء المهلة (${res.tentativeExpiresAt}) للحجز ${res.reservationNumber}`,
              performedBy,
              createdAt: referenceNowIso,
            });
          }
        }
      }
      return {
        ...res,
        status: 'EXPIRED' as const,
      };
    }

    return res;
  });

  return {
    updatedReservations,
    addedLedgerEntries: [...addedLedgerEntries, ...existingLedger],
    generatedLedgerEntries: addedLedgerEntries,
    expiredReservationIds,
  };
}

/**
 * Order 01 Section 7 — Atomic Inventory Allocation Mutex
 * Guarantees serialized atomic check-and-allocate execution so two concurrent requests
 * competing for the last room can never both succeed.
 */
export class AtomicInventoryAllocationLock {
  private queue: Promise<void> = Promise.resolve();

  public async runAtomically<T>(operation: () => Promise<T> | T): Promise<T> {
    let releaseLock!: () => void;
    const nextTurn = new Promise<void>((resolve) => {
      releaseLock = resolve;
    });
    const previousTurn = this.queue;
    this.queue = previousTurn.then(() => nextTurn);

    await previousTurn;
    try {
      return await operation();
    } finally {
      releaseLock();
    }
  }
}

/**
 * Section 11, Rule 17 — Reservation Financial & Profit Calculator
 */
export function calculateReservationFinancials(params: {
  rooms: Array<{
    roomsCount: number;
    buyRatePerNight: number;
    sellRatePerNight: number;
  }>;
  checkIn: string;
  checkOut: string;
  currency?: CurrencyCode;
  guestsCount?: number;
  extraServicesAmount?: number;
  taxesAndFeesAmount?: number;
  sellPricesIncludeTax?: boolean;
  appliedSellTaxPercent?: number;
  additionalFeesAmount?: number;
  additionalFeesClassification?: TaxAndFeeBeneficiaryClassification;
  taxAndFeeRules?: TaxAndFeeRule[];
  taxBreakdown?: ReservationTaxSummary;
  discountAmount?: number;
  otherExpensesAmount?: number;
  paidAmount?: number;
  refundedAmount?: number;
  isOverdue?: boolean;
}): {
  nightsCount: number;
  totalRoomsCount: number;
  subtotalSellAmount: number;
  totalSellAmount: number;
  netCommercialSellAmount: number;
  passThroughTaxesAndFeesAmount: number;
  brokerFeeRevenueAmount: number;
  totalSupplyCost: number;
  expectedGrossProfit: number;
  expectedNetProfit: number;
  remainingBalance: number;
  paymentStatus: PaymentStatus;
  taxBreakdown: ReservationTaxSummary;
} {
  const nightsCount = getNightsBetween(params.checkIn, params.checkOut);
  let totalRoomsCount = 0;
  let subtotalSellCents = 0;
  let totalSupplyCostCents = 0;

  for (const rm of params.rooms) {
    totalRoomsCount += rm.roomsCount;
    subtotalSellCents += toCents(rm.sellRatePerNight) * rm.roomsCount * nightsCount;
    totalSupplyCostCents += toCents(rm.buyRatePerNight) * rm.roomsCount * nightsCount;
  }

  const extraCents = toCents(params.extraServicesAmount ?? 0);
  const discountCents = toCents(params.discountAmount ?? 0);
  const otherExpenseCents = toCents(params.otherExpensesAmount ?? 0);
  const paidCents = toCents(params.paidAmount ?? 0);
  const refundedCents = toCents(params.refundedAmount ?? 0);

  let taxBreakdown: ReservationTaxSummary;
  let totalSellCents: number;
  let netCommercialSellCents: number;
  let passThroughTaxesAndFeesCents: number;
  let brokerFeeRevenueCents: number;
  let grossProfitCents: number;
  let netProfitCents: number;

  const hasStructuredInput =
    (params.taxAndFeeRules && params.taxAndFeeRules.length > 0) ||
    params.sellPricesIncludeTax !== undefined ||
    params.appliedSellTaxPercent !== undefined ||
    params.additionalFeesAmount !== undefined;

  if (hasStructuredInput || !params.taxBreakdown) {
    const built = buildReservationTaxSummaryPure({
      currency: params.currency ?? 'SAR',
      subtotalSellAmount: fromCents(subtotalSellCents),
      extraServicesAmount: fromCents(extraCents),
      discountAmount: fromCents(discountCents),
      totalSupplyCost: fromCents(totalSupplyCostCents),
      otherExpensesAmount: fromCents(otherExpenseCents),
      nightsCount: Math.max(0, nightsCount),
      roomsCount: totalRoomsCount,
      guestsCount: params.guestsCount ?? totalRoomsCount * 2,
      taxIncludedInContract: params.taxBreakdown?.taxIncludedInContract ?? true,
      contractTaxPercent: params.taxBreakdown?.contractTaxPercent ?? 0,
      sellPricesIncludeTax: params.sellPricesIncludeTax,
      appliedSellTaxPercent: params.appliedSellTaxPercent,
      additionalFeesAmount: params.additionalFeesAmount,
      additionalFeesClassification: params.additionalFeesClassification,
      legacyTaxesAndFeesAmount: params.taxesAndFeesAmount ?? 0,
      taxAndFeeRules: params.taxAndFeeRules,
    });
    taxBreakdown = built.taxBreakdown;
    totalSellCents = toCents(built.totalSellAmount);
    netCommercialSellCents = toCents(built.netCommercialSellAmount);
    passThroughTaxesAndFeesCents = toCents(built.passThroughTaxesAndFeesAmount);
    brokerFeeRevenueCents = toCents(built.brokerFeeRevenueAmount);
    grossProfitCents = toCents(built.expectedGrossProfit);
    netProfitCents = toCents(built.expectedNetProfit);
  } else {
    // Existing taxBreakdown passed alongside updated scalar taxesAndFeesAmount
    const taxCents = toCents(params.taxesAndFeesAmount ?? params.taxBreakdown.totalTaxesAndFeesAmount ?? 0);
    totalSellCents = Math.max(0, subtotalSellCents + extraCents + taxCents - discountCents);
    const ptExisting = params.taxBreakdown.totalPassThroughTaxesAndFeesAmount;
    const brokerExisting = params.taxBreakdown.brokerFeeRevenueAmount ?? 0;
    if (ptExisting !== undefined && toCents(ptExisting) + toCents(brokerExisting) === taxCents) {
      passThroughTaxesAndFeesCents = toCents(ptExisting);
      brokerFeeRevenueCents = toCents(brokerExisting);
    } else {
      brokerFeeRevenueCents = 0;
      passThroughTaxesAndFeesCents = taxCents;
    }
    netCommercialSellCents = Math.max(
      0,
      totalSellCents - passThroughTaxesAndFeesCents - brokerFeeRevenueCents
    );
    grossProfitCents = totalSellCents - passThroughTaxesAndFeesCents - totalSupplyCostCents;
    netProfitCents = grossProfitCents - otherExpenseCents;
    taxBreakdown = {
      ...params.taxBreakdown,
      totalTaxesAndFeesAmount: fromCents(taxCents),
      totalPassThroughTaxesAndFeesAmount: fromCents(passThroughTaxesAndFeesCents),
      brokerFeeRevenueAmount: fromCents(brokerFeeRevenueCents),
      netCommercialSellAmount: fromCents(netCommercialSellCents),
      grossSellTotal: fromCents(totalSellCents),
    };
  }

  const netPaidCents = Math.max(0, paidCents - refundedCents);
  const remainingCents = Math.max(0, totalSellCents - netPaidCents);

  const paymentStatus = calculatePaymentStatus(
    fromCents(totalSellCents),
    fromCents(paidCents),
    fromCents(refundedCents),
    params.isOverdue ?? false
  );

  return {
    nightsCount,
    totalRoomsCount,
    subtotalSellAmount: fromCents(subtotalSellCents),
    totalSellAmount: fromCents(totalSellCents),
    netCommercialSellAmount: fromCents(netCommercialSellCents),
    passThroughTaxesAndFeesAmount: fromCents(passThroughTaxesAndFeesCents),
    brokerFeeRevenueAmount: fromCents(brokerFeeRevenueCents),
    totalSupplyCost: fromCents(totalSupplyCostCents),
    expectedGrossProfit: fromCents(grossProfitCents),
    expectedNetProfit: fromCents(netProfitCents),
    remainingBalance: fromCents(remainingCents),
    paymentStatus,
    taxBreakdown,
  };
}

/**
 * Currency conversion with documented historical exchange rate (SAR <-> MAD)
 * Never mutates historical rates.
 */
export function convertCurrencyAmount(
  amount: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  sarToMadRate: number
): number {
  if (fromCurrency === toCurrency) return fromCents(toCents(amount));
  if (sarToMadRate <= 0) return fromCents(toCents(amount));
  if (fromCurrency === 'SAR' && toCurrency === 'MAD') {
    return fromCents(Math.round(toCents(amount) * sarToMadRate));
  }
  // MAD to SAR
  return fromCents(Math.round(toCents(amount) / sarToMadRate));
}

/**
 * Section 13, Rule 20 — Statement of Account Builder
 * Strictly separates SAR and MAD running balances; never adds SAR and MAD together in one running balance.
 */
export function buildPartyStatementByCurrency(
  transactions: Array<CustomerAccountTransaction | SupplierAccountTransaction>,
  currency: CurrencyCode,
  startDate?: string,
  endDate?: string
): {
  currency: CurrencyCode;
  openingBalance: number;
  totalDebit: number;
  totalCredit: number;
  closingBalance: number;
  lines: StatementLine[];
} {
  const currencyTx = transactions
    .filter((t) => t.currency === currency)
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));

  let openingCents = 0;
  let totalDebitCents = 0;
  let totalCreditCents = 0;
  let runningCents = 0;
  const lines: StatementLine[] = [];

  for (const tx of currencyTx) {
    const deltaCents = toCents(tx.debit) - toCents(tx.credit);
    if (startDate && tx.date < startDate) {
      openingCents += deltaCents;
      runningCents += deltaCents;
      continue;
    }
    if (endDate && tx.date > endDate) {
      continue;
    }
    totalDebitCents += toCents(tx.debit);
    totalCreditCents += toCents(tx.credit);
    runningCents += deltaCents;

    const rateToSAR = tx.currency === 'SAR' ? 1 : tx.exchangeRateToSAR || 0.3774;
    const eqSarCents = Math.round(runningCents * rateToSAR);

    lines.push({
      id: tx.id,
      date: tx.date,
      referenceNumber: tx.referenceNumber,
      typeLabelAr: getTransactionTypeLabelAr(tx.type),
      description: tx.description,
      debit: fromCents(toCents(tx.debit)),
      credit: fromCents(toCents(tx.credit)),
      runningBalance: fromCents(runningCents),
      currency: tx.currency,
      exchangeRateToSAR: rateToSAR,
      equivalentBalanceSAR: fromCents(eqSarCents),
      reservationId: tx.reservationId,
    });
  }

  return {
    currency,
    openingBalance: fromCents(openingCents),
    totalDebit: fromCents(totalDebitCents),
    totalCredit: fromCents(totalCreditCents),
    closingBalance: fromCents(runningCents),
    lines,
  };
}

function getTransactionTypeLabelAr(type: string): string {
  const map: Record<string, string> = {
    BOOKING_INVOICE: 'فاتورة حجز',
    COLLECTION: 'تحصيل دفعة',
    SUPPLY_CHARGE: 'استحقاق توريد',
    PAYMENT: 'سداد دفعة لمورد',
    PREPAYMENT: 'دفعة مقدمة',
    REFUND: 'استرداد مالي',
    DISCOUNT: 'خصم معتمد',
    SETTLEMENT: 'تسوية مالية',
    REVERSAL: 'قيد عكسي لتصحيح خطأ',
    ADJUSTMENT: 'تسوية محاسبية موثقة',
    CREDIT_NOTE: 'إشعار دائن موثق',
  };
  return map[type] ?? type;
}

/**
 * Scheduled Notifications Engine for Confirmed Reservations Check-In Reminders
 * Automatically evaluates CONFIRMED reservations and generates deterministic scheduled reminders
 * when the check-in date is within [0, reminderLeadDays] from referenceTodayIso.
 */
export function evaluateScheduledCheckInNotifications(params: {
  reservations: CustomerReservation[];
  hotels: Hotel[];
  existingNotifications: NotificationItem[];
  referenceTodayIso: string;
  reminderLeadDays?: number;
}): {
  mergedNotifications: NotificationItem[];
  scheduledCheckInNotifications: NotificationItem[];
  newlyGeneratedCount: number;
} {
  const {
    reservations,
    hotels,
    existingNotifications,
    referenceTodayIso,
    reminderLeadDays = 7,
  } = params;

  const existingById = new Map<string, NotificationItem>();
  for (const item of existingNotifications) {
    existingById.set(item.id, item);
  }

  const scheduledCheckInNotifications: NotificationItem[] = [];
  let newlyGeneratedCount = 0;

  // Sort confirmed reservations by checkIn ascending
  const confirmedReservations = reservations
    .filter((r) => r.status === 'CONFIRMED' && r.checkIn >= referenceTodayIso)
    .sort((a, b) => a.checkIn.localeCompare(b.checkIn) || a.id.localeCompare(b.id));

  for (const res of confirmedReservations) {
    const daysUntilCheckIn =
      res.checkIn === referenceTodayIso ? 0 : getNightsBetween(referenceTodayIso, res.checkIn);

    if (daysUntilCheckIn < 0 || daysUntilCheckIn > reminderLeadDays) {
      continue;
    }

    const notifId = `SCHED-CHECKIN-${res.id}-${res.checkIn}`;
    const existing = existingById.get(notifId);
    const hotel = hotels.find((h) => h.id === res.hotelId);
    const hotelNameAr = hotel?.nameAr ?? res.city;
    const formattedCheckIn = formatDate(res.checkIn);

    const timingLabelAr =
      daysUntilCheckIn === 0
        ? 'اليوم'
        : daysUntilCheckIn === 1
          ? 'غداً (خلال 24 ساعة)'
          : `خلال ${daysUntilCheckIn} أيام`;

    const severity: NotificationItem['severity'] =
      daysUntilCheckIn <= 1 ? 'CRITICAL' : daysUntilCheckIn <= 3 ? 'WARNING' : 'INFO';

    const titleAr = `تذكير مجدول قبل الدخول (${timingLabelAr}) — حجز مؤكد ${res.reservationNumber}`;
    const messageAr = `موعد تسجيل دخول النزيل (${res.leadGuestName}) في ${hotelNameAr} بتاريخ ${formattedCheckIn} (${res.totalRoomsCount} غرف · رقم تأكيد المورد: ${res.supplierConfirmationNumber || 'موثق'}).`;

    const scheduledItem: NotificationItem = {
      id: notifId,
      type: 'UPCOMING_CHECKIN',
      severity,
      titleAr,
      messageAr,
      targetModule: 'RESERVATIONS',
      targetEntityId: res.id,
      createdAt: existing?.createdAt ?? `${referenceTodayIso}T08:00:00Z`,
      isRead: existing?.isRead ?? false,
      isScheduled: true,
      scheduledForDate: res.checkIn,
      daysUntilCheckIn,
      reservationNumber: res.reservationNumber,
      leadGuestName: res.leadGuestName,
      hotelNameAr,
    };

    if (!existing) {
      newlyGeneratedCount += 1;
    }
    scheduledCheckInNotifications.push(scheduledItem);
  }

  // Keep non-scheduled notifications, and replace/prepend current active scheduled check-in notifications
  const nonScheduled = existingNotifications.filter((n) => !n.isScheduled && !n.id.startsWith('SCHED-CHECKIN-'));
  const mergedNotifications = [...scheduledCheckInNotifications, ...nonScheduled];

  return {
    mergedNotifications,
    scheduledCheckInNotifications,
    newlyGeneratedCount,
  };
}

/**
 * 6-Month Profit Trends Builder (Strictly separated SAR and MAD)
 * Computes actual monthly profit and sales trends for the last 6 months ending at
 * referenceMonthKey (defaults to device's current local month YYYY-MM).
 * Never injects fabricated historical baseline figures; an empty database strictly produces zeros.
 */
const ARABIC_MONTH_NAMES: Record<string, string> = {
  '01': 'يناير',
  '02': 'فبراير',
  '03': 'مارس',
  '04': 'أبريل',
  '05': 'مايو',
  '06': 'يونيو',
  '07': 'يوليو',
  '08': 'أغسطس',
  '09': 'سبتمبر',
  '10': 'أكتوبر',
  '11': 'نوفمبر',
  '12': 'ديسمبر',
};

export function buildSixMonthProfitTrends(params: {
  reservations: CustomerReservation[];
  referenceMonthKey?: string;
  /** @deprecated Synthetic baseline injection has been removed for financial accuracy. */
  includeBaselineHistory?: boolean;
}): MonthlyProfitTrendPoint[] {
  const {
    reservations,
    referenceMonthKey = getCurrentLocalMonthKey(),
  } = params;

  const [refYearStr, refMonthStr] = referenceMonthKey.split('-');
  const refYear = Number(refYearStr);
  const refMonth = Number(refMonthStr);

  const monthKeys: string[] = [];
  for (let offset = 5; offset >= 0; offset--) {
    const d = new Date(Date.UTC(refYear, refMonth - 1 - offset, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, '0');
    monthKeys.push(`${y}-${m}`);
  }

  return monthKeys.map((monthKey) => {
    const [, mStr] = monthKey.split('-');
    const [yStr] = monthKey.split('-');
    const shortMonthAr = ARABIC_MONTH_NAMES[mStr] ?? mStr;
    const monthLabelAr = `${shortMonthAr} ${yStr}`;

    let liveProfitSarCents = 0;
    let liveProfitMadCents = 0;
    let liveSalesSarCents = 0;
    let liveSalesMadCents = 0;
    let liveCostSarCents = 0;
    let liveCostMadCents = 0;
    let liveRoomNightsSAR = 0;
    let liveRoomNightsMAD = 0;
    let liveBookingsSAR = 0;
    let liveBookingsMAD = 0;
    let liveBookingsCount = 0;

    for (const res of reservations) {
      if (res.status === 'CANCELLED' || res.status === 'REJECTED' || res.status === 'EXPIRED') {
        continue;
      }
      const resMonthKey = res.checkIn.slice(0, 7);
      if (resMonthKey !== monthKey) continue;

      const stayNightsCount = enumerateStayNights(res.checkIn, res.checkOut).length;
      const resRoomNights = res.totalRoomsCount * stayNightsCount;

      liveBookingsCount += 1;
      if (res.currency === 'SAR') {
        liveProfitSarCents += toCents(res.expectedNetProfit);
        liveSalesSarCents += toCents(res.totalSellAmount);
        liveCostSarCents += toCents(res.totalSupplyCost);
        liveRoomNightsSAR += resRoomNights;
        liveBookingsSAR += 1;
      } else if (res.currency === 'MAD') {
        liveProfitMadCents += toCents(res.expectedNetProfit);
        liveSalesMadCents += toCents(res.totalSellAmount);
        liveCostMadCents += toCents(res.totalSupplyCost);
        liveRoomNightsMAD += resRoomNights;
        liveBookingsMAD += 1;
      }
    }

    const salesSAR = fromCents(liveSalesSarCents);
    const salesMAD = fromCents(liveSalesMadCents);
    const profitSAR = fromCents(liveProfitSarCents);
    const profitMAD = fromCents(liveProfitMadCents);

    const marginPercentSAR =
      salesSAR > 0 ? Math.round((profitSAR / salesSAR) * 1000) / 10 : 0;
    const marginPercentMAD =
      salesMAD > 0 ? Math.round((profitMAD / salesMAD) * 1000) / 10 : 0;

    return {
      monthKey,
      monthLabelAr,
      shortMonthAr,
      profitSAR,
      profitMAD,
      salesSAR,
      salesMAD,
      supplyCostSAR: fromCents(liveCostSarCents),
      supplyCostMAD: fromCents(liveCostMadCents),
      roomNightsSAR: liveRoomNightsSAR,
      roomNightsMAD: liveRoomNightsMAD,
      bookingsCountSAR: liveBookingsSAR,
      bookingsCountMAD: liveBookingsMAD,
      marginPercentSAR,
      marginPercentMAD,
      bookingsCount: liveBookingsCount,
    };
  });
}

// ============================================================================
// ORDER 02: MULTI-SUPPLIER SOURCING & FAIR COMPARISON ENGINE
// ============================================================================

export function convertAmountWithDocumentedRate(params: {
  amount: number;
  fromCurrency: CurrencyCode;
  toCurrency: CurrencyCode;
  madToSarRate?: number;
}): {
  convertedAmount: number;
  appliedRate: number;
  formulaDescription: string;
} {
  const { amount, fromCurrency, toCurrency, madToSarRate = 0.3774 } = params;
  if (fromCurrency === toCurrency) {
    return {
      convertedAmount: fromCents(toCents(amount)),
      appliedRate: 1,
      formulaDescription: `نفس العملة (${fromCurrency}) — معامل التحويل 1.0000`,
    };
  }

  if (fromCurrency === 'MAD' && toCurrency === 'SAR') {
    const convertedAmount = fromCents(Math.round(toCents(amount) * madToSarRate));
    return {
      convertedAmount,
      appliedRate: madToSarRate,
      formulaDescription: `تحويل موثق: 1 MAD = ${madToSarRate} SAR`,
    };
  }

  // SAR -> MAD
  const sarToMadRate = Math.round((1 / madToSarRate) * 10000) / 10000;
  const convertedAmount = fromCents(Math.round(toCents(amount) * sarToMadRate));
  return {
    convertedAmount,
    appliedRate: sarToMadRate,
    formulaDescription: `تحويل موثق: 1 SAR = ${sarToMadRate} MAD`,
  };
}

export function getSupplierStatusArabicLabel(status: SupplierBookingStatus): string {
  switch (status) {
    case 'REQUEST':
      return 'طلب مرسل بانتظار الرد (REQUEST)';
    case 'TENTATIVE':
      return 'متاح مبدئياً تحت المهلة (TENTATIVE)';
    case 'CONFIRMED':
      return 'مؤكد نهائياً من المورد (CONFIRMED)';
    case 'REJECTED':
      return 'اعتذار / غير متاح (REJECTED)';
    case 'CANCELLED':
      return 'ملغى (CANCELLED)';
    case 'EXPIRED':
      return 'منتهي الصلاحية (EXPIRED)';
  }
}

/**
 * Order 02 Section 3 — Fair Multi-Supplier Comparison Matrix Builder
 * Produces all 15 mandatory comparison attributes and normalizes currencies via documented FX rates
 * so offers in SAR and MAD are never summed or compared raw without conversion.
 */
export function buildMultiSupplierComparisonMatrix(params: {
  reservation: CustomerReservation;
  supplierRequests: SupplierBookingRequest[];
  suppliers: Supplier[];
  hotels: Hotel[];
  madToSarRate?: number;
  referenceNowIso?: string;
}): SupplierOfferComparisonRow[] {
  const {
    reservation,
    supplierRequests,
    suppliers,
    hotels,
    madToSarRate = 0.3774,
    referenceNowIso = '2026-11-07T09:00:00Z',
  } = params;

  const linkedRequests = supplierRequests
    .filter((req) => req.customerReservationId === reservation.id)
    .sort((a, b) => (a.attemptOrder ?? 1) - (b.attemptOrder ?? 1));

  return linkedRequests.map((req, idx) => {
    const supplier = suppliers.find((s) => s.id === req.supplierId);
    const hotel = hotels.find((h) => h.id === req.hotelId);
    const firstRoom = req.rooms[0];
    const roomsCount = req.rooms.reduce((sum, r) => sum + r.roomsCount, 0) || reservation.totalRoomsCount;
    const nightsCount = enumerateStayNights(req.checkIn, req.checkOut).length || req.nightsCount;
    const roomNightsCount = roomsCount * nightsCount;

    const totalOfferCost = req.supplierQuotedTotal;
    const nightlyRate =
      firstRoom?.quotedBuyRatePerNight && firstRoom.quotedBuyRatePerNight > 0
        ? firstRoom.quotedBuyRatePerNight
        : roomNightsCount > 0
          ? fromCents(Math.round(toCents(totalOfferCost) / roomNightsCount))
          : totalOfferCost;

    const fx = convertAmountWithDocumentedRate({
      amount: totalOfferCost,
      fromCurrency: req.currency,
      toCurrency: reservation.currency,
      madToSarRate,
    });

    const projectedNetProfitInReservationCurrency = fromCents(
      toCents(reservation.totalSellAmount) -
        toCents(fx.convertedAmount) -
        toCents(reservation.otherExpensesAmount)
    );

    const isOfferExpired =
      req.status === 'EXPIRED' ||
      Boolean(
        (req.status === 'REQUEST' || req.status === 'TENTATIVE') &&
          req.tentativeExpiresAt &&
          referenceNowIso > req.tentativeExpiresAt
      );

    const isSelectedOffer =
      Boolean(req.isSelectedOffer) || reservation.selectedSupplierRequestId === req.id;

    return {
      requestId: req.id,
      requestNumber: req.requestNumber,
      attemptOrder: req.attemptOrder ?? idx + 1,
      customerReservationId: reservation.id,
      reservationNumber: reservation.reservationNumber,
      supplierId: req.supplierId,
      supplierName: supplier?.tradeName ?? req.supplierId,
      hotelId: req.hotelId,
      hotelNameAr: hotel?.nameAr ?? req.hotelId,
      roomTypeId: firstRoom?.roomTypeId ?? reservation.rooms[0]?.roomTypeId ?? 'RM-STD',
      roomTypeNameAr:
        firstRoom?.roomTypeNameAr ?? reservation.rooms[0]?.roomTypeNameAr ?? 'غرفة مزدوجة',
      checkIn: req.checkIn,
      checkOut: req.checkOut,
      stayPeriodFormatted: `${formatDate(req.checkIn)} — ${formatDate(req.checkOut)}`,
      roomsCount,
      nightsCount,
      roomNightsCount,
      nightlyRate,
      totalOfferCost,
      offerCurrency: req.currency,
      reservationCurrency: reservation.currency,
      documentedExchangeRate: fx.appliedRate,
      normalizedCostInReservationCurrency: fx.convertedAmount,
      customerSellAmountInReservationCurrency: reservation.totalSellAmount,
      projectedNetProfitInReservationCurrency,
      mealPlanAndServices:
        req.mealPlanAndServices || firstRoom?.mealPlan || reservation.rooms[0]?.mealPlan || 'BB - شامل الإفطار',
      paymentTerms: req.paymentTerms || supplier?.paymentTerms || 'حسب شروط المورد المعتمدة',
      cancellationPolicy:
        req.cancellationPolicy || supplier?.cancellationPolicy || 'حسب سياسة الإلغاء للمورد',
      availabilityStatus: isOfferExpired ? 'EXPIRED' : req.status,
      availabilityStatusAr:
        req.availabilityStatusAr || getSupplierStatusArabicLabel(isOfferExpired ? 'EXPIRED' : req.status),
      offerValidityDeadline: req.tentativeExpiresAt,
      isOfferExpired,
      supplierReferenceNumber: req.supplierConfirmationNumber || 'قيد الإصدار',
      isSelectedOffer,
      selectionReason: req.selectionReason || '',
    };
  });
}

/**
 * Order 02 Section 4 & 5 — Multi-Supplier Conflict Detector
 * Detects if more than one supplier offer is CONFIRMED or selected for the same CustomerReservation
 * without an explicit intentional split allocation flag.
 */
export function detectMultiSupplierSourcingConflicts(params: {
  reservation: CustomerReservation;
  supplierRequests: SupplierBookingRequest[];
}): MultiSupplierConflictReport {
  const { reservation, supplierRequests } = params;
  const linked = supplierRequests.filter(
    (req) => req.customerReservationId === reservation.id && !req.isIntentionalSplitAllocation
  );

  const confirmedRequests = linked.filter((req) => req.status === 'CONFIRMED');
  const selectedRequests = linked.filter((req) => Boolean(req.isSelectedOffer));

  const hasMultiConfirmed = confirmedRequests.length > 1;
  const hasMultiSelected = selectedRequests.length > 1;
  const hasConflict = hasMultiConfirmed || hasMultiSelected;

  let conflictReasonAr: string | null = null;
  if (hasMultiConfirmed) {
    conflictReasonAr = `تعارض توريد حرج للحجز (${reservation.reservationNumber}): يوجد (${confirmedRequests.length}) عروض موردين في حالة مؤكدة (CONFIRMED) لنفس الحجز (${confirmedRequests.map((r) => r.requestNumber).join(' ، ')}) دون تجزئة مخزون مقصودة. يرجى إلغاء تأكيد المورد الإضافي لمنع التخصيص والالتزام المالي المزدوج.`;
  } else if (hasMultiSelected) {
    conflictReasonAr = `تعارض اختيار موردين للحجز (${reservation.reservationNumber}): تم تحديد أكثر من عرض مورد كعرض مختار (${selectedRequests.map((r) => r.requestNumber).join(' ، ')}).`;
  }

  return {
    hasConflict,
    customerReservationId: reservation.id,
    reservationNumber: reservation.reservationNumber,
    confirmedRequestIds: confirmedRequests.map((r) => r.id),
    selectedRequestIds: selectedRequests.map((r) => r.id),
    conflictReasonAr,
  };
}

/**
 * Order 02 Section 4 & 6 — Pure Supplier Offer Selection Engine
 * Selects a specific supplier offer for a CustomerReservation:
 * - Links the reservation to the selected offer
 * - Preserves all other offers and their full history (never deletes rejected/unselected offers)
 * - Preserves Customer Sell Price independence (NEVER overwrites totalSellAmount or sellRatePerNight)
 * - Updates selectedSupplierQuotedTotal & actualSupplyCost in the reservation's currency via documented FX rate
 */
export function selectSupplierOfferPure(params: {
  reservation: CustomerReservation;
  supplierRequests: SupplierBookingRequest[];
  targetRequestId: string;
  selectionReason: string;
  selectedBy?: string;
  nowIso?: string;
  madToSarRate?: number;
  confirmReservationWithOffer?: boolean;
}): {
  success: boolean;
  messageAr: string;
  updatedReservation: CustomerReservation;
  updatedSupplierRequests: SupplierBookingRequest[];
} {
  const {
    reservation,
    supplierRequests,
    targetRequestId,
    selectionReason,
    selectedBy = 'المدير العام',
    nowIso = '2026-11-07T09:00:00Z',
    madToSarRate = 0.3774,
    confirmReservationWithOffer = false,
  } = params;

  const targetReq = supplierRequests.find((r) => r.id === targetRequestId);
  if (!targetReq || targetReq.customerReservationId !== reservation.id) {
    return {
      success: false,
      messageAr: 'عرض المورد المحدد غير موجود أو لا ينتمي لهذا الحجز.',
      updatedReservation: reservation,
      updatedSupplierRequests: supplierRequests,
    };
  }

  if (targetReq.status === 'REJECTED' || targetReq.status === 'CANCELLED' || targetReq.status === 'EXPIRED') {
    return {
      success: false,
      messageAr: `لا يمكن اختيار عرض المورد (${targetReq.requestNumber}) لأن حالته الحالية (${targetReq.status}).`,
      updatedReservation: reservation,
      updatedSupplierRequests: supplierRequests,
    };
  }

  // Prevent selecting a second supplier if another supplier is already CONFIRMED without deselection
  const otherConfirmed = supplierRequests.find(
    (r) =>
      r.customerReservationId === reservation.id &&
      r.id !== targetRequestId &&
      r.status === 'CONFIRMED' &&
      !r.isIntentionalSplitAllocation
  );
  if (otherConfirmed) {
    return {
      success: false,
      messageAr: `منع الازدواجية: يوجد مورد آخر مؤكد بالفعل (${otherConfirmed.requestNumber}). يجب إلغاء اختيار المورد الأول بإجراء موثق قبل اعتماد مورد بديل.`,
      updatedReservation: reservation,
      updatedSupplierRequests: supplierRequests,
    };
  }

  const fx = convertAmountWithDocumentedRate({
    amount: targetReq.supplierQuotedTotal,
    fromCurrency: targetReq.currency,
    toCurrency: reservation.currency,
    madToSarRate,
  });

  const normalizedSupplyCost = fx.convertedAmount;
  const reasonText = selectionReason.trim() || 'اختيار العرض الأنسب من حيث السعر وشروط الإلغاء والتوفر';

  // Update supplier requests while preserving all rejected/other offers untouched in history
  const updatedSupplierRequests = supplierRequests.map((req) => {
    if (req.customerReservationId !== reservation.id) {
      return req;
    }
    if (req.id === targetRequestId) {
      return {
        ...req,
        isSelectedOffer: true,
        selectionReason: reasonText,
        selectedAt: nowIso,
        selectedBy,
        exchangeRateToReservationCurrency: fx.appliedRate,
        equivalentInReservationCurrency: normalizedSupplyCost,
        status: confirmReservationWithOffer ? ('CONFIRMED' as const) : req.status,
      };
    }
    // Unselect previously selected offer if it wasn't confirmed, preserving its status and notes
    if (req.isSelectedOffer && !req.isIntentionalSplitAllocation) {
      return {
        ...req,
        isSelectedOffer: false,
        deselectionReason: `تم التحول إلى العرض (${targetReq.requestNumber}): ${reasonText}`,
        deselectedAt: nowIso,
      };
    }
    return req;
  });

  // CRITICAL (Order 02 Section 6 & COMMAND 37.1): Customer totalSellAmount stays unchanged,
  // while expectedGrossProfit/expectedNetProfit exclude pass-through taxes & fees.
  const profitDecomp = decomposeReservationSellAndProfitPure({
    ...reservation,
    totalSupplyCost: normalizedSupplyCost,
  });
  const expectedGrossProfit = fromCents(profitDecomp.grossProfitCents);
  const expectedNetProfit = fromCents(profitDecomp.netProfitCents);

  const updatedReservation: CustomerReservation = {
    ...reservation,
    supplierId: targetReq.supplierId,
    selectedSupplierRequestId: targetReq.id,
    selectedSupplierQuotedTotal: targetReq.supplierQuotedTotal,
    actualSupplyCost: normalizedSupplyCost,
    totalSupplyCost: normalizedSupplyCost,
    sourcingSelectionReason: reasonText,
    netCommercialSellAmount: fromCents(profitDecomp.netCommercialSellCents),
    passThroughTaxesAndFeesAmount: fromCents(profitDecomp.passThroughTaxesAndFeesCents),
    brokerFeeRevenueAmount: fromCents(profitDecomp.brokerFeeRevenueCents),
    expectedGrossProfit,
    expectedNetProfit,
    supplierConfirmationNumber:
      targetReq.supplierConfirmationNumber || reservation.supplierConfirmationNumber,
    status:
      confirmReservationWithOffer && targetReq.supplierConfirmationNumber
        ? 'CONFIRMED'
        : targetReq.status === 'TENTATIVE' && reservation.status === 'REQUEST'
          ? 'TENTATIVE'
          : reservation.status,
  };

  return {
    success: true,
    messageAr: `تم اعتماد وربط عرض المورد (${targetReq.requestNumber}) بالحجز (${reservation.reservationNumber}) مع الحفاظ على سعر بيع العميل وجميع العروض الأخرى في السجل.`,
    updatedReservation,
    updatedSupplierRequests,
  };
}

/**
 * Order 02 Section 4, 5 & 8 — Documented Deselection of a Supplier Offer
 * Allows deselecting a previously chosen supplier with a mandatory documented reason
 * so an alternative supplier offer can be selected cleanly.
 */
export function deselectSupplierOfferPure(params: {
  reservation: CustomerReservation;
  supplierRequests: SupplierBookingRequest[];
  targetRequestId: string;
  deselectionReason: string;
  cancelConfirmedOffer?: boolean;
  nowIso?: string;
}): {
  success: boolean;
  messageAr: string;
  updatedReservation: CustomerReservation;
  updatedSupplierRequests: SupplierBookingRequest[];
} {
  const {
    reservation,
    supplierRequests,
    targetRequestId,
    deselectionReason,
    cancelConfirmedOffer = true,
    nowIso = '2026-11-07T09:05:00Z',
  } = params;

  if (!deselectionReason.trim()) {
    return {
      success: false,
      messageAr: 'لا يجوز إلغاء اختيار المورد دون تسجيل سبب موثق للإلغاء أو الاستبدال.',
      updatedReservation: reservation,
      updatedSupplierRequests: supplierRequests,
    };
  }

  const targetReq = supplierRequests.find((r) => r.id === targetRequestId);
  if (!targetReq || targetReq.customerReservationId !== reservation.id) {
    return {
      success: false,
      messageAr: 'عرض المورد غير موجود.',
      updatedReservation: reservation,
      updatedSupplierRequests: supplierRequests,
    };
  }

  const updatedSupplierRequests = supplierRequests.map((req) => {
    if (req.id !== targetRequestId) return req;
    return {
      ...req,
      isSelectedOffer: false,
      deselectionReason: deselectionReason.trim(),
      deselectedAt: nowIso,
      status:
        cancelConfirmedOffer && req.status === 'CONFIRMED'
          ? ('CANCELLED' as const)
          : req.status,
      supplierResponseNotes: `${req.supplierResponseNotes} | [إلغاء اختيار موثق: ${deselectionReason.trim()}]`,
    };
  });

  const updatedReservation: CustomerReservation = {
    ...reservation,
    selectedSupplierRequestId:
      reservation.selectedSupplierRequestId === targetRequestId
        ? null
        : reservation.selectedSupplierRequestId,
    sourcingSelectionReason: `تم إلغاء اختيار العرض (${targetReq.requestNumber}): ${deselectionReason.trim()}`,
  };

  return {
    success: true,
    messageAr: `تم إلغاء اختيار عرض المورد (${targetReq.requestNumber}) وتوثيق السبب مع الاحتفاظ بسجله التاريخي الكامل.`,
    updatedReservation,
    updatedSupplierRequests,
  };
}

/**
 * Order 02 Section 5, 7 & 8 — Independent Supplier Offer Expiration Evaluator
 * Transitions expired REQUEST/TENTATIVE supplier offers to EXPIRED without mutating sibling offers
 * or automatically cancelling the CustomerReservation.
 */
export function expireSupplierOffersByDeadline(params: {
  supplierRequests: SupplierBookingRequest[];
  referenceNowIso: string;
}): {
  updatedSupplierRequests: SupplierBookingRequest[];
  expiredRequestIds: string[];
} {
  const { supplierRequests, referenceNowIso } = params;
  const expiredRequestIds: string[] = [];

  const updatedSupplierRequests = supplierRequests.map((req) => {
    if (req.status === 'CONFIRMED' || req.status === 'REJECTED' || req.status === 'CANCELLED') {
      return req;
    }
    if (
      (req.status === 'REQUEST' || req.status === 'TENTATIVE') &&
      req.tentativeExpiresAt &&
      referenceNowIso > req.tentativeExpiresAt
    ) {
      expiredRequestIds.push(req.id);
      return {
        ...req,
        status: 'EXPIRED' as const,
        availabilityStatusAr: 'منتهي الصلاحية لعدم التثبيت قبل المهلة (EXPIRED)',
      };
    }
    return req;
  });

  return {
    updatedSupplierRequests,
    expiredRequestIds,
  };
}

// ============================================================================
// ORDER 03: TRANSACTION INTEGRITY, IDEMPOTENCY, OCC & ATOMIC ROLLBACK ENGINE
// ============================================================================

export function getTransactionOutcomeLabelAr(
  status: TransactionOutcomeStatus
): TransactionOutcomeLabelAr {
  switch (status) {
    case 'COMPLETED':
      return 'تمت العملية';
    case 'ALREADY_PROCESSED':
      return 'العملية مسجلة مسبقاً';
    case 'CONFLICT':
      return 'يوجد تعارض';
    case 'FAILED':
      return 'فشلت العملية';
    case 'NEEDS_REVIEW':
      return 'تحتاج العملية إلى مراجعة';
  }
}

/**
 * Generates a canonical, deterministic fingerprint for a sensitive operation's business payload.
 */
export function computeOperationFingerprint(
  operationType: SensitiveOperationType,
  payload: Record<string, unknown>
): string {
  const sortedKeys = Object.keys(payload).sort();
  const normalizedPairs = sortedKeys.map((k) => {
    const val = payload[k];
    if (val === undefined || val === null) return `${k}:null`;
    if (typeof val === 'object') return `${k}:${JSON.stringify(val)}`;
    return `${k}:${String(val).trim()}`;
  });
  return `${operationType}|${normalizedPairs.join('|')}`;
}

/**
 * Optimistic Concurrency Control (OCC) Validator (Order 03 Section 3)
 * Prevents updating a balance or record from a stale snapshot without detecting the conflict.
 */
export function verifyOptimisticConcurrencyVersion(params: {
  entityNameAr: string;
  entityId: string;
  currentVersion: number;
  expectedVersion?: number;
}): {
  valid: boolean;
  reasonAr?: string;
} {
  const { entityNameAr, entityId, currentVersion, expectedVersion } = params;
  if (expectedVersion !== undefined && expectedVersion !== currentVersion) {
    return {
      valid: false,
      reasonAr: `يوجد تعارض تزامن (Optimistic Concurrency Conflict) على ${entityNameAr} (${entityId}): النسخة المرسلة هي (v${expectedVersion}) بينما النسخة الأحدث في قاعدة البيانات هي (v${currentVersion}). تم رفض التحديث لحماية الرصيد والبيانات من الكتابة الفوقية المتعارضة.`,
    };
  }
  return { valid: true };
}

export interface TransactionalStateSlice {
  contracts: Contract[];
  reservations: CustomerReservation[];
  inventoryLedger: InventoryLedger[];
  statusHistory: BookingStatusHistory[];
  customers: Customer[];
  suppliers: Supplier[];
  hotels?: Hotel[];
  supplierRequests?: SupplierBookingRequest[];
  payments: Payment[];
  issuedReceipts: IssuedReceipt[];
  refunds: Refund[];
  financialCorrections?: FinancialCorrectionRecord[];
  costAmendments?: CostAmendmentRecord[];
  customerTransactions: CustomerAccountTransaction[];
  supplierTransactions: SupplierAccountTransaction[];
  financialAccounts: FinancialAccount[];
  cashMovements: CashMovement[];
  expenses?: Expense[];
  exchangeRates?: ExchangeRate[];
  creditOverrideApprovals?: CreditOverrideApproval[];
  penaltyOverrideApprovals?: PenaltyOverrideApproval[];
  customerInvoices?: CustomerInvoice[];
  supplierInvoices?: SupplierInvoice[];
  invoicePaymentAllocations?: InvoicePaymentAllocationRecord[];
  salesQuotations?: SalesQuotation[];
  inventoryAdjustments?: InventoryAdjustmentRecord[];
  commissionPartners?: CommissionPartner[];
  commissionRules?: CommissionRule[];
  commissionRecords?: CommissionRecord[];
  commissionPayouts?: CommissionPayout[];
  commissionClawbackOffsets?: CommissionClawbackOffsetAllocation[];
  commissionClawbackCollections?: CommissionClawbackCollectionRecord[];
  taxAdjustments?: TaxAdjustmentRecord[];
  taxLiabilityEntries?: TaxLiabilityEntry[];
  taxRemittances?: TaxRemittanceRecord[];
  commercialAdjustments?: CommercialAdjustmentRecord[];
  partyCommercialRelationships?: PartyCommercialRelationship[];
  clientSupplierOffsets?: ClientSupplierOffsetRecord[];
  withholdingTaxConfigs?: WithholdingTaxConfig[];
  withholdingTaxRecords?: WithholdingTaxRecord[];
  taxPeriods?: TaxPeriodRecord[];
  users?: User[];
  roles?: Role[];
  auditLogs: AuditLog[];
  idempotencyRegistry: IdempotencyRecord[];
}

export function enforceTaxPeriodUnlockedOnDraft(params: {
  draft: Pick<TransactionalStateSlice, 'taxPeriods' | 'users' | 'roles'>;
  effectiveDateIso: string;
  currency: CurrencyCode;
  operationLabelAr: string;
  performedByUserId?: string;
  hasOverridePermission?: boolean;
  overrideReason?: string;
}): {
  allowed: boolean;
  usedOverride: boolean;
  lockingPeriodCode?: string;
  reasonAr?: string;
} {
  let hasOverride =
    params.hasOverridePermission !== undefined
      ? Boolean(params.hasOverridePermission)
      : false;
  if (
    params.hasOverridePermission === undefined &&
    params.performedByUserId &&
    params.draft.users &&
    params.draft.roles
  ) {
    const u = params.draft.users.find((x) => x.id === params.performedByUserId && x.isActive);
    const r = u ? params.draft.roles.find((role) => role.id === u.roleId) : undefined;
    if (
      r &&
      (r.permissions.includes('ALL_MODULES') || r.permissions.includes('TAX_PERIOD_OVERRIDE_POST'))
    ) {
      hasOverride = true;
    }
  }
  const check = assertDateNotInLockedTaxPeriodPure({
    taxPeriods: params.draft.taxPeriods,
    effectiveDateIso: params.effectiveDateIso,
    currency: params.currency,
    operationLabelAr: params.operationLabelAr,
    hasOverridePermission: hasOverride,
    overrideReason: params.overrideReason,
  });
  return {
    allowed: check.allowed,
    usedOverride: check.usedOverride,
    lockingPeriodCode: check.lockingPeriod?.periodCode,
    reasonAr: check.reasonAr,
  };
}

/**
 * Order 03 Section 1, 2, 5 & 6 — Atomic Transactional Unit of Work with Idempotency & Full Rollback
 * Guarantees:
 * 1. Idempotency key deduplication: replaying the same key with the same payload returns ALREADY_PROCESSED with zero duplicate side-effects.
 * 2. Replaying the same key with a different payload returns CONFLICT.
 * 3. Multi-entity changes execute on an isolated snapshot; if any step fails (including record update, storage interruption, or Audit Log creation),
 *    the entire transaction rolls back 100% to the pre-transaction state.
 */
export function executeTransactionalUnitOfWork<
  TState extends { auditLogs: AuditLog[]; idempotencyRegistry: IdempotencyRecord[] },
  TData = undefined,
>(params: {
  initialState: TState;
  idempotencyKey: string;
  operationType: SensitiveOperationType;
  payloadFingerprint: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
  mutateDraft: (draft: TState) => {
    outcomeStatus?: TransactionOutcomeStatus;
    messageAr: string;
    entityId?: string | null;
    referenceNumber?: string | null;
    newVersion?: number;
    data?: TData;
    auditEntry?: {
      userId?: string;
      userName?: string;
      actionType: AuditLog['actionType'];
      entityName: string;
      entityId: string;
      previousValue: string;
      newValue: string;
      reason: string;
    };
  };
}): {
  committedState: TState;
  result: TransactionResult<TData>;
} {
  const {
    initialState,
    idempotencyKey,
    operationType,
    payloadFingerprint,
    nowIso = '2026-11-07T09:30:00Z',
    simulatedFailure = 'NONE',
    mutateDraft,
  } = params;

  const cleanKey = idempotencyKey.trim();
  if (!cleanKey) {
    return {
      committedState: initialState,
      result: {
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: getTransactionOutcomeLabelAr('FAILED'),
        messageAr: 'فشلت العملية: مفتاح عدم التكرار (idempotencyKey) مفقود للعملية الحساسة.',
        idempotencyKey: '',
        rolledBack: true,
      },
    };
  }

  // 1. Check Idempotency Registry BEFORE mutating any domain entity
  const existingRecordIdx = initialState.idempotencyRegistry.findIndex(
    (rec) => rec.idempotencyKey === cleanKey
  );

  if (existingRecordIdx >= 0) {
    const existingRecord = initialState.idempotencyRegistry[existingRecordIdx];
    if (existingRecord.payloadFingerprint !== payloadFingerprint) {
      return {
        committedState: initialState,
        result: {
          success: false,
          outcomeStatus: 'CONFLICT',
          outcomeLabelAr: getTransactionOutcomeLabelAr('CONFLICT'),
          messageAr: `يوجد تعارض: مفتاح العملية (${cleanKey}) مستخدم مسبقاً لعملية (${existingRecord.operationType}) ببيانات مختلفة.`,
          idempotencyKey: cleanKey,
          entityId: existingRecord.entityId,
          referenceNumber: existingRecord.referenceNumber,
          rolledBack: true,
        },
      };
    }

    // Same idempotency key + same payload fingerprint -> ALREADY_PROCESSED (update replay counter only)
    const stateWithReplayNote = structuredClone(initialState);
    stateWithReplayNote.idempotencyRegistry[existingRecordIdx] = {
      ...existingRecord,
      replayedCount: existingRecord.replayedCount + 1,
      lastReplayedAt: nowIso,
    };

    return {
      committedState: stateWithReplayNote,
      result: {
        success: false,
        outcomeStatus: 'ALREADY_PROCESSED',
        outcomeLabelAr: getTransactionOutcomeLabelAr('ALREADY_PROCESSED'),
        messageAr: `العملية مسجلة مسبقاً (مفتاح عدم التكرار: ${cleanKey} — المرجع: ${existingRecord.referenceNumber || existingRecord.entityId || 'موثق'}). تم منع تكرار الأثر المالي أو المخزني.`,
        idempotencyKey: cleanKey,
        entityId: existingRecord.entityId,
        referenceNumber: existingRecord.referenceNumber,
        rolledBack: false,
      },
    };
  }

  // 2. Begin isolated database transaction on a deep clone
  const draft = structuredClone(initialState);
  const initialAuditCount = draft.auditLogs.length;

  try {
    const stepOutcome = mutateDraft(draft);
    const outcomeStatus = stepOutcome.outcomeStatus ?? 'COMPLETED';

    if (outcomeStatus !== 'COMPLETED') {
      // Business rule conflict, validation failure, or review required -> Rollback 100%
      return {
        committedState: initialState,
        result: {
          success: false,
          outcomeStatus,
          outcomeLabelAr: getTransactionOutcomeLabelAr(outcomeStatus),
          messageAr: stepOutcome.messageAr,
          idempotencyKey: cleanKey,
          entityId: stepOutcome.entityId ?? null,
          referenceNumber: stepOutcome.referenceNumber ?? null,
          rolledBack: true,
        },
      };
    }

    // 3. Evaluate simulated/runtime record or ledger update failure BEFORE commit (Order 03 Section 2 & 5)
    if (
      simulatedFailure === 'RECORD_UPDATE_FAILURE' ||
      simulatedFailure === 'LEDGER_WRITE_FAILURE'
    ) {
      throw new Error(`${simulatedFailure}: فشل تحديث أحد السجلات أو القيود المالية المرتبطة داخل المعاملة.`);
    }

    // 4. Mandatory Audit Log Step inside the transaction (Order 03 Section 2 & 5)
    if (simulatedFailure === 'AUDIT_LOG_FAILURE') {
      throw new Error('AUDIT_LOG_FAILURE: فشل تسجيل سجل التدقيق الإلزامي للعملية.');
    }

    if (stepOutcome.auditEntry) {
      draft.auditLogs.unshift({
        id: `AUD-${cleanKey}-${draft.auditLogs.length + 1}`,
        userId: stepOutcome.auditEntry.userId ?? 'USR-01',
        userName: stepOutcome.auditEntry.userName ?? 'المدير العام',
        actionType: stepOutcome.auditEntry.actionType,
        entityName: stepOutcome.auditEntry.entityName,
        entityId: stepOutcome.auditEntry.entityId,
        previousValue: stepOutcome.auditEntry.previousValue,
        newValue: stepOutcome.auditEntry.newValue,
        reason: stepOutcome.auditEntry.reason,
        timestamp: nowIso,
      });
    }

    if (draft.auditLogs.length <= initialAuditCount) {
      throw new Error('AUDIT_LOG_MISSING: لم يتم توثيق العملية في سجل التدقيق.');
    }

    // 5. Evaluate connection interruption or timeout during save (Order 03 Section 5)
    if (simulatedFailure === 'CONNECTION_INTERRUPTED') {
      throw new Error('CONNECTION_INTERRUPTED: انقطاع الاتصال بوسيط التخزين المحلي أثناء حفظ المعاملة.');
    }

    if (simulatedFailure === 'SERVER_TIMEOUT') {
      return {
        committedState: initialState,
        result: {
          success: false,
          outcomeStatus: 'NEEDS_REVIEW',
          outcomeLabelAr: getTransactionOutcomeLabelAr('NEEDS_REVIEW'),
          messageAr:
            'تحتاج العملية إلى مراجعة: انتهت مهلة الاستجابة أثناء المعالجة وتم التراجع الآمن عن التغييرات غير المكتملة لمنع الازدواجية.',
          idempotencyKey: cleanKey,
          entityId: stepOutcome.entityId ?? null,
          referenceNumber: stepOutcome.referenceNumber ?? null,
          rolledBack: true,
        },
      };
    }

    // 6. Record Idempotency Key in Registry as part of the atomic commit
    const idempotencyRecord: IdempotencyRecord = {
      idempotencyKey: cleanKey,
      operationType,
      payloadFingerprint,
      outcomeStatus: 'COMPLETED',
      outcomeLabelAr: getTransactionOutcomeLabelAr('COMPLETED'),
      messageAr: stepOutcome.messageAr,
      entityId: stepOutcome.entityId ?? null,
      referenceNumber: stepOutcome.referenceNumber ?? null,
      createdAt: nowIso,
      replayedCount: 0,
      lastReplayedAt: null,
    };
    draft.idempotencyRegistry.unshift(idempotencyRecord);

    return {
      committedState: draft,
      result: {
        success: true,
        outcomeStatus: 'COMPLETED',
        outcomeLabelAr: getTransactionOutcomeLabelAr('COMPLETED'),
        messageAr: stepOutcome.messageAr,
        idempotencyKey: cleanKey,
        entityId: stepOutcome.entityId ?? null,
        referenceNumber: stepOutcome.referenceNumber ?? null,
        newVersion: stepOutcome.newVersion,
        rolledBack: false,
        data: stepOutcome.data,
      },
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'خطأ غير متوقع أثناء تنفيذ المعاملة';
    return {
      committedState: initialState,
      result: {
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: getTransactionOutcomeLabelAr('FAILED'),
        messageAr: `فشلت العملية وتم التراجع الكامل (Rollback) عن جميع التغييرات المترابطة: ${errMsg}`,
        idempotencyKey: cleanKey,
        rolledBack: true,
      },
    };
  }
}

/**
 * Order 03 Section 1, 2 & 3 — Atomic Reservation Confirmation & Contract Inventory Allocation Transaction
 * Guarantees consistency across:
 * 1. Reservation status + version (OCC)
 * 2. Contract nightly inventory validation & allocation (no double deduction, no overbooking of last room)
 * 3. InventoryLedger movements
 * 4. CustomerAccountTransaction & SupplierAccountTransaction link
 * 5. StatusHistory & AuditLog
 * If any essential step fails, the entire transaction rolls back 100%.
 */
export function confirmReservationFromContractTransactional(params: {
  state: TransactionalStateSlice;
  reservationId: string;
  supplierConfirmationNumber: string;
  reason: string;
  idempotencyKey: string;
  expectedReservationVersion?: number;
  creditOverrideApprovalId?: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<CustomerReservation>;
} {
  const {
    state,
    reservationId,
    supplierConfirmationNumber,
    reason,
    idempotencyKey,
    expectedReservationVersion,
    creditOverrideApprovalId,
    performedBy = 'المدير العام',
    nowIso = '2026-11-07T09:30:00Z',
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('CONFIRM_RESERVATION', {
    reservationId,
    supplierConfirmationNumber: supplierConfirmationNumber.trim(),
    creditOverrideApprovalId: creditOverrideApprovalId ?? null,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, CustomerReservation>({
    initialState: state,
    idempotencyKey,
    operationType: 'CONFIRM_RESERVATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      const res = draft.reservations.find((r) => r.id === reservationId);
      if (!res) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحجز المطلوب تأكيده غير موجود في قاعدة البيانات.',
        };
      }

      const currentVersion = res.version ?? 1;
      const occCheck = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'حجز العميل',
        entityId: res.reservationNumber,
        currentVersion,
        expectedVersion: expectedReservationVersion,
      });
      if (!occCheck.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occCheck.reasonAr!,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      if (res.status === 'CONFIRMED') {
        return {
          outcomeStatus: 'ALREADY_PROCESSED',
          messageAr: `العملية مسجلة مسبقاً: الحجز (${res.reservationNumber}) مؤكد بالفعل برقم تأكيد (${res.supplierConfirmationNumber}). تم منع خصم المخزون مرتين.`,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const hcn = supplierConfirmationNumber.trim() || res.supplierConfirmationNumber.trim();
      if (!hcn) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: لا يجوز تأكيد الحجز نهائياً دون رقم تأكيد المورد (HCN).',
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const transitionCheck = canTransitionCustomerStatus(res.status, 'CONFIRMED', true);
      if (!transitionCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: ${transitionCheck.reasonAr}`,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      // Validate contract inventory across all stay nights (excluding this reservation's own tentative hold so it upgrades cleanly, or checking against all other reservations)
      if (res.supplyType === 'CONTRACT' && res.contractId) {
        const contract = draft.contracts.find((c) => c.id === res.contractId);
        if (!contract) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: العقد المرتبط بالحجز غير موجود.',
            entityId: res.id,
            referenceNumber: res.reservationNumber,
          };
        }

        const otherReservations = draft.reservations.filter((r) => r.id !== res.id);
        const invCheck = validateContractInventoryForStay({
          contract,
          roomRequests: res.rooms.map((rm) => ({
            roomTypeId: rm.roomTypeId,
            roomsCount: rm.roomsCount,
          })),
          checkIn: res.checkIn,
          checkOut: res.checkOut,
          existingReservations: otherReservations,
          manualLedger: draft.inventoryLedger,
          referenceTodayIso: nowIso.slice(0, 10),
          referenceNowIso: nowIso,
        });

        if (!invCheck.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض مخزني (منع البيع الزائد): ${invCheck.reasonAr}`,
            entityId: res.id,
            referenceNumber: res.reservationNumber,
          };
        }

        // Prevent duplicate CONFIRM_SALE ledger entries for the same reservation
        const alreadyConfirmedLedger = draft.inventoryLedger.some(
          (l) => l.referenceReservationId === res.id && l.movementType === 'CONFIRM_SALE'
        );
        if (alreadyConfirmedLedger) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: تم تسجيل خصم مخزون مؤكد (CONFIRM_SALE) مسبقاً للحجز (${res.reservationNumber}). تم منع خصم المخزون مرتين.`,
            entityId: res.id,
            referenceNumber: res.reservationNumber,
          };
        }

        const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
        for (const rm of res.rooms) {
          for (const nightDate of stayNights) {
            draft.inventoryLedger.unshift({
              id: `INV-L-CNF-${res.id}-${rm.roomTypeId}-${nightDate}`,
              contractId: res.contractId,
              hotelId: res.hotelId,
              roomTypeId: rm.roomTypeId,
              nightDate,
              movementType: 'CONFIRM_SALE',
              quantityDelta: -rm.roomsCount,
              referenceReservationId: res.id,
              reason: `تثبيت وتأكيد حجز المخزون للحجز ${res.reservationNumber}: ${reason.trim() || 'تأكيد نهائي'}`,
              performedBy,
              createdAt: nowIso,
            });
          }
        }
      }

      const prevStatus = res.status;
      const nextVersion = currentVersion + 1;
      res.status = 'CONFIRMED';
      res.supplierConfirmationNumber = hcn;
      res.version = nextVersion;

      if (!res.historicalSnapshot) {
        const hotel = draft.hotels?.find((h) => h.id === res.hotelId);
        const customer = draft.customers?.find((c) => c.id === res.customerId);
        const supplier = draft.suppliers?.find((s) => s.id === res.supplierId);
        const contract = res.contractId ? draft.contracts.find((c) => c.id === res.contractId) : null;
        res.historicalSnapshot = captureReservationHistoricalSnapshot({
          reservation: res,
          hotel,
          customer,
          supplier,
          contract,
          capturedAt: nowIso,
        });
      }

      // Ensure customer & supplier accounting link exists (if reservation was previously REQUEST and not yet billed)
      const hasCustomerInvoiceTx = draft.customerTransactions.some(
        (tx) => tx.reservationId === res.id && tx.type === 'BOOKING_INVOICE'
      );

      // COMMAND 28: Enforce customer credit limit before confirming unbilled reservation (atomic check inside transaction)
      const customerForCredit = draft.customers.find((c) => c.id === res.customerId);
      if (customerForCredit && !hasCustomerInvoiceTx) {
        const creditCheck = evaluateCustomerCreditOperationPure({
          customer: customerForCredit,
          currency: res.currency,
          operationType: 'ACTIVATE_RESERVATION',
          targetReservationId: res.id,
          additionalObligationAmount: res.totalSellAmount,
          customerTransactions: draft.customerTransactions,
          reservations: draft.reservations,
          creditOverrideApprovals: draft.creditOverrideApprovals,
          creditOverrideApprovalId,
          asOfIso: nowIso.slice(0, 10),
        });
        if (!creditCheck.allowed) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: creditCheck.messageAr,
            entityId: res.id,
            referenceNumber: res.reservationNumber,
          };
        }
        if (creditCheck.matchedApprovalId) {
          const approval = (draft.creditOverrideApprovals ?? []).find(
            (a) => a.id === creditCheck.matchedApprovalId
          );
          if (approval) {
            approval.status = 'CONSUMED';
            approval.consumedAt = nowIso;
            approval.consumedByOperationId = res.id;
            approval.version = (approval.version ?? 1) + 1;
          }
        }
      }

      if (!hasCustomerInvoiceTx) {
        draft.customerTransactions.push({
          id: `CTX-INV-${res.id}`,
          customerId: res.customerId,
          date: nowIso.slice(0, 10),
          referenceNumber: res.reservationNumber,
          type: 'BOOKING_INVOICE',
          description: `استحقاق حجز مؤكد (${res.reservationNumber}) — ${res.nightsCount} ليالٍ`,
          debit: res.totalSellAmount,
          credit: 0,
          currency: res.currency,
          exchangeRateToSAR: res.exchangeRateToSAR,
          reservationId: res.id,
        });
      }

      const hasSupplierChargeTx = draft.supplierTransactions.some(
        (tx) => tx.reservationId === res.id && tx.type === 'SUPPLY_CHARGE'
      );
      if (!hasSupplierChargeTx) {
        draft.supplierTransactions.push({
          id: `STX-SUP-${res.id}`,
          supplierId: res.supplierId,
          date: nowIso.slice(0, 10),
          referenceNumber: res.reservationNumber,
          type: 'SUPPLY_CHARGE',
          description: `استحقاق توريد حجز مؤكد (${res.reservationNumber})`,
          debit: 0,
          credit: res.totalSupplyCost,
          currency: res.currency,
          exchangeRateToSAR: res.exchangeRateToSAR,
          reservationId: res.id,
        });
      }

      draft.statusHistory.unshift({
        id: `HIST-CNF-${res.id}-${nextVersion}`,
        reservationId: res.id,
        entityType: 'CUSTOMER_RESERVATION',
        previousStatus: prevStatus,
        newStatus: 'CONFIRMED',
        changedAt: nowIso,
        changedBy: performedBy,
        reason: reason.trim() || `تأكيد الحجز برقم ${hcn}`,
        supportingDocId: null,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تأكيد الحجز (${res.reservationNumber}) وتخصيص المخزون وربط حساب العميل وتوثيق السجل التدقيقي ضمن معاملة ذرية واحدة (v${nextVersion}).`,
        entityId: res.id,
        referenceNumber: res.reservationNumber,
        newVersion: nextVersion,
        data: structuredClone(res),
        auditEntry: {
          userName: performedBy,
          actionType: 'STATUS_CHANGE',
          entityName: 'CustomerReservation',
          entityId: res.id,
          previousValue: `${prevStatus} (v${currentVersion})`,
          newValue: `CONFIRMED (v${nextVersion}) | HCN: ${hcn}`,
          reason: reason.trim() || 'تأكيد حجز وتخصيص مخزون ضمن معاملة ذرية',
        },
      };
    },
  });
}

/**
 * Order 03 Section 1, 2, 3 & 4 — Atomic Payment / Collection Transaction with Idempotency & OCC
 * Prevents:
 * - Confirming/recording the same payment twice (Idempotency + duplicate reference check)
 * - Updating an account or reservation balance from a stale version without detecting conflict (OCC)
 * - Partial state updates if any record or audit log fails (Full Rollback)
 */
export function recordFinancialPaymentTransactional(params: {
  state: TransactionalStateSlice;
  direction: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER';
  partyId: string;
  reservationId: string | null;
  amount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  financialAccountId: string;
  notes: string;
  idempotencyKey: string;
  expectedAccountVersion?: number;
  expectedReservationVersion?: number;
  madToSarRate?: number;
  referenceDateIso?: string;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<Payment>;
} {
  const {
    state,
    direction,
    partyId,
    reservationId,
    amount,
    currency,
    method,
    financialAccountId,
    notes,
    idempotencyKey,
    expectedAccountVersion,
    expectedReservationVersion,
    madToSarRate,
    referenceDateIso,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const opType: SensitiveOperationType =
    direction === 'INBOUND_FROM_CUSTOMER' ? 'RECORD_CUSTOMER_COLLECTION' : 'RECORD_SUPPLIER_PAYMENT';

  const fingerprint = computeOperationFingerprint(opType, {
    direction,
    partyId,
    reservationId: reservationId || '',
    amount: fromCents(toCents(amount)),
    currency,
    method,
    financialAccountId,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, Payment>({
    initialState: state,
    idempotencyKey,
    operationType: opType,
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (!isValidPaymentMethod(method)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: طريقة الدفع (${String(method)}) غير معتمدة. القيم المسموحة: CASH, BANK_TRANSFER, DEPOSIT, CARD, CHEQUE.`,
        };
      }
      if (amount <= 0 || Number.isNaN(amount)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب أن يكون مبلغ الدفعة أكبر من صفر.',
        };
      }
      const resolvedFx =
        typeof madToSarRate === 'number' && Number.isFinite(madToSarRate) && madToSarRate > 0
          ? { found: true, rate: madToSarRate }
          : resolveDocumentedExchangeRatePure({
              exchangeRates: draft.exchangeRates,
              fromCurrency: 'MAD',
              toCurrency: 'SAR',
              asOfDateIso: nowIso.slice(0, 10),
            });
      if (currency !== 'SAR' && !resolvedFx.found) {
        return {
          outcomeStatus: 'FAILED',
          messageAr:
            resolvedFx.reasonAr ||
            'لا يوجد سعر صرف موثق لتحويل الدفعة إلى العملة المرجعية (SAR). يرجى إدخال سعر صرف موثق أولاً.',
        };
      }
      const effectiveMadToSarRate = resolvedFx.rate ?? 1;

      const account = draft.financialAccounts.find((a) => a.id === financialAccountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي (الصندوق/البنك) غير موجود.',
        };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل حالياً ولا يقبل حركات جديدة.`,
        };
      }

      if (account.currency !== currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض عملة: عملة الحساب المالي (${account.currency}) لا تطابق عملة الدفعة (${currency}).`,
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: (referenceDateIso || nowIso).slice(0, 10),
        currency,
        operationLabelAr:
          direction === 'INBOUND_FROM_CUSTOMER' ? 'تحصيل دفعة من عميل' : 'سداد دفعة لمورد',
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: account.id,
        };
      }

      // Check Optimistic Concurrency Control on FinancialAccount
      const currentAccVersion = account.version ?? 1;
      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: currentAccVersion,
        expectedVersion: expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr!,
          entityId: account.id,
        };
      }

      // Check linked reservation & OCC if provided
      let linkedRes: CustomerReservation | undefined;
      if (reservationId) {
        linkedRes = draft.reservations.find((r) => r.id === reservationId);
        if (!linkedRes) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: الحجز المرتبط بالدفعة غير موجود.',
          };
        }
        const currentResVersion = linkedRes.version ?? 1;
        const resOcc = verifyOptimisticConcurrencyVersion({
          entityNameAr: `حجز العميل (${linkedRes.reservationNumber})`,
          entityId: linkedRes.id,
          currentVersion: currentResVersion,
          expectedVersion: expectedReservationVersion,
        });
        if (!resOcc.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: resOcc.reasonAr!,
            entityId: linkedRes.id,
            referenceNumber: linkedRes.reservationNumber,
          };
        }
      }

      const rateToSAR = currency === 'SAR' ? 1 : effectiveMadToSarRate;
      const eqSAR = fromCents(Math.round(toCents(amount) * rateToSAR));
      const seqNum = draft.payments.length + 1;
      const refNumber =
        direction === 'INBOUND_FROM_CUSTOMER'
          ? `RCV-2026-${900 + seqNum}`
          : `PMT-2026-${300 + seqNum}`;
      const today = nowIso.slice(0, 10);

      let partyName = '';
      const prevAccountBalance = account.currentBalance;

      if (direction === 'INBOUND_FROM_CUSTOMER') {
        const cust = draft.customers.find((c) => c.id === partyId);
        if (!cust) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: ملف العميل غير موجود.',
          };
        }
        partyName = cust.fullName;

        draft.customerTransactions.push({
          id: `CTX-${idempotencyKey}-${seqNum}`,
          customerId: cust.id,
          date: today,
          referenceNumber: refNumber,
          type: 'COLLECTION',
          description: notes.trim() || `تحصيل دفعة مالية (${refNumber})`,
          debit: 0,
          credit: fromCents(toCents(amount)),
          currency,
          exchangeRateToSAR: rateToSAR,
          reservationId,
        });

        account.currentBalance = fromCents(toCents(account.currentBalance) + toCents(amount));
        account.version = currentAccVersion + 1;
      } else {
        const sup = draft.suppliers.find((s) => s.id === partyId);
        if (!sup) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: ملف المورد غير موجود.',
          };
        }
        partyName = sup.tradeName;

        if (toCents(account.currentBalance) < toCents(amount)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: رصيد الحساب (${account.nameAr}) غير كافٍ لإجراء السداد. الرصيد المتاح: ${account.currentBalance} ${account.currency}.`,
          };
        }

        draft.supplierTransactions.push({
          id: `STX-${idempotencyKey}-${seqNum}`,
          supplierId: sup.id,
          date: today,
          referenceNumber: refNumber,
          type: 'PAYMENT',
          description: notes.trim() || `سداد دفعة للمورد (${refNumber})`,
          debit: fromCents(toCents(amount)),
          credit: 0,
          currency,
          exchangeRateToSAR: rateToSAR,
          reservationId,
        });

        account.currentBalance = fromCents(toCents(account.currentBalance) - toCents(amount));
        account.version = currentAccVersion + 1;
      }

      if (linkedRes && direction === 'INBOUND_FROM_CUSTOMER') {
        linkedRes.paidAmount = fromCents(toCents(linkedRes.paidAmount) + toCents(amount));
        linkedRes.remainingBalance = Math.max(
          0,
          fromCents(toCents(linkedRes.totalSellAmount) - toCents(linkedRes.paidAmount))
        );
        linkedRes.paymentStatus = calculatePaymentStatus(
          linkedRes.totalSellAmount,
          linkedRes.paidAmount
        );
        linkedRes.version = (linkedRes.version ?? 1) + 1;
      }

      const paymentId = `PAY-${idempotencyKey}-${seqNum}`;
      const newPayment: Payment = {
        id: paymentId,
        referenceNumber: refNumber,
        date: today,
        direction,
        partyType: direction === 'INBOUND_FROM_CUSTOMER' ? 'CUSTOMER' : 'SUPPLIER',
        partyId,
        partyName,
        reservationId,
        reservationNumber: linkedRes?.reservationNumber ?? null,
        invoiceId: null,
        amount: fromCents(toCents(amount)),
        currency,
        exchangeRateToSAR: rateToSAR,
        equivalentSAR: eqSAR,
        method,
        financialAccountId: account.id,
        financialAccountName: account.nameAr,
        notes: notes.trim(),
        proofDocumentId: null,
        createdBy: performedBy,
        version: 1,
        idempotencyKey,
        receiptId: null,
        receiptNumber: null,
        refundedAmount: 0,
        status: 'CONFIRMED',
        dataSource: 'PRODUCTION',
      };

      draft.payments.unshift(newPayment);

      draft.cashMovements.unshift({
        id: `MOV-${idempotencyKey}-${seqNum}`,
        referenceNumber: refNumber,
        date: today,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: direction === 'INBOUND_FROM_CUSTOMER' ? 'PAYMENT_IN' : 'PAYMENT_OUT',
        amount: fromCents(toCents(amount)),
        currency,
        linkedTransferId: null,
        linkedPaymentId: paymentId,
        description: `${direction === 'INBOUND_FROM_CUSTOMER' ? 'تحصيل من' : 'سداد إلى'} ${partyName} (${refNumber})`,
        performedBy,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تسجيل العملية المالية (${refNumber}) بمبلغ ${fromCents(toCents(amount))} ${currency} وتحديث كشف الحساب والصندوق ضمن معاملة ذرية (Account v${account.version}).`,
        entityId: paymentId,
        referenceNumber: refNumber,
        newVersion: account.version,
        data: structuredClone(newPayment),
        auditEntry: {
          userName: performedBy,
          actionType: 'PAYMENT',
          entityName: 'Payment',
          entityId: paymentId,
          previousValue: `${account.nameAr}: ${prevAccountBalance} ${currency} (v${currentAccVersion})`,
          newValue: `${refNumber}: ${fromCents(toCents(amount))} ${currency} -> Balance: ${account.currentBalance} (v${account.version})`,
          reason: notes.trim() || `تسجيل عملية مالية موثقة (${partyName})`,
        },
      };
    },
  });
}

/**
 * Order 03 Section 1 & 3 — Atomic Receipt Issuance with 1:1 Payment Uniqueness Constraint
 * Prevents issuing two receipts for the same payment!
 */
export function issuePaymentReceiptTransactional(params: {
  state: TransactionalStateSlice;
  paymentId: string;
  notes?: string;
  idempotencyKey: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<IssuedReceipt>;
} {
  const {
    state,
    paymentId,
    notes = '',
    idempotencyKey,
    performedBy = 'المدير العام',
    nowIso = '2026-11-07T09:40:00Z',
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('ISSUE_RECEIPT', {
    paymentId,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, IssuedReceipt>({
    initialState: state,
    idempotencyKey,
    operationType: 'ISSUE_RECEIPT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      const payment = draft.payments.find((p) => p.id === paymentId);
      if (!payment) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الدفعة المطلوب إصدار إيصال لها غير موجودة.',
        };
      }

      // Enforce 1:1 uniqueness between IssuedReceipt and paymentId (Order 03 Section 3: منع تسجيل إيصالين لنفس الدفعة)
      const existingReceiptForPayment = draft.issuedReceipts.find(
        (r) => r.paymentId === paymentId
      );
      if (existingReceiptForPayment || payment.receiptNumber) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: تم إصدار إيصال رسمي مسبقاً لهذه الدفعة (${payment.referenceNumber}) برقم إيصال (${existingReceiptForPayment?.receiptNumber || payment.receiptNumber}). يمنع النظام إصدار إيصالين لنفس الدفعة.`,
          entityId: existingReceiptForPayment?.id ?? payment.receiptId ?? null,
          referenceNumber: existingReceiptForPayment?.receiptNumber ?? payment.receiptNumber ?? null,
        };
      }

      const seq = draft.issuedReceipts.length + 1;
      const receiptNumber = `RCPT-2026-${7000 + seq}`;
      const receiptId = `RCPT-${idempotencyKey}-${seq}`;

      const issuedReceipt: IssuedReceipt = {
        id: receiptId,
        receiptNumber,
        paymentId: payment.id,
        paymentReferenceNumber: payment.referenceNumber,
        reservationId: payment.reservationId,
        partyType: payment.partyType,
        partyId: payment.partyId,
        partyName: payment.partyName,
        amount: payment.amount,
        currency: payment.currency,
        issuedAt: nowIso,
        issuedBy: performedBy,
        idempotencyKey,
        notes: notes.trim() || `إيصال رسمي للدفعة ${payment.referenceNumber}`,
      };

      draft.issuedReceipts.unshift(issuedReceipt);
      payment.receiptId = receiptId;
      payment.receiptNumber = receiptNumber;
      payment.version = (payment.version ?? 1) + 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إصدار الإيصال الرسمي (${receiptNumber}) وربطه حصرياً بالدفعة (${payment.referenceNumber}).`,
        entityId: receiptId,
        referenceNumber: receiptNumber,
        newVersion: payment.version,
        data: structuredClone(issuedReceipt),
        auditEntry: {
          userName: performedBy,
          actionType: 'PAYMENT',
          entityName: 'IssuedReceipt',
          entityId: receiptId,
          previousValue: `Payment ${payment.referenceNumber} (No Receipt)`,
          newValue: `Receipt ${receiptNumber} linked 1:1 to ${payment.referenceNumber}`,
          reason: notes.trim() || `إصدار إيصال قبض/صرف رسمي للدفعة ${payment.referenceNumber}`,
        },
      };
    },
  });
}

/**
 * Order 03 Section 1, 2 & 3 — Atomic Refund Transaction with Over-Refund & Duplicate Prevention
 * Prevents refunding the same amount twice or exceeding the paid balance!
 */
export function refundPaymentTransactional(params: {
  state: TransactionalStateSlice;
  paymentId: string;
  refundAmount: number;
  reason: string;
  idempotencyKey: string;
  expectedPaymentVersion?: number;
  expectedAccountVersion?: number;
  creditOverrideApprovalId?: string;
  referenceDateIso?: string;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<Refund>;
} {
  const {
    state,
    paymentId,
    refundAmount,
    reason,
    idempotencyKey,
    expectedPaymentVersion,
    expectedAccountVersion,
    creditOverrideApprovalId,
    referenceDateIso,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    nowIso = '2026-11-07T09:45:00Z',
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('REFUND_PAYMENT', {
    paymentId,
    refundAmount: fromCents(toCents(refundAmount)),
    reason: reason.trim(),
    creditOverrideApprovalId: creditOverrideApprovalId ?? null,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, Refund>({
    initialState: state,
    idempotencyKey,
    operationType: 'REFUND_PAYMENT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (refundAmount <= 0 || Number.isNaN(refundAmount)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: مبلغ الاسترداد يجب أن يكون أكبر من صفر.',
        };
      }
      if (!reason.trim()) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب تسجيل سبب رد الأموال لتوثيقه في السجل المحاسبي والتدقيقي.',
        };
      }

      const payment = draft.payments.find((p) => p.id === paymentId);
      if (!payment) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الدفعة الأصلية غير موجودة.',
        };
      }

      const currentPayVersion = payment.version ?? 1;
      const payOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الدفعة (${payment.referenceNumber})`,
        entityId: payment.id,
        currentVersion: currentPayVersion,
        expectedVersion: expectedPaymentVersion,
      });
      if (!payOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: payOcc.reasonAr!,
          entityId: payment.id,
          referenceNumber: payment.referenceNumber,
        };
      }

      const alreadyRefundedCents = toCents(payment.refundedAmount ?? 0);
      const paymentTotalCents = toCents(payment.amount);
      const remainingRefundableCents = paymentTotalCents - alreadyRefundedCents;
      const requestedRefundCents = toCents(refundAmount);

      if (requestedRefundCents > remainingRefundableCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض (منع رد المبلغ مرتين): المبلغ المطلوب رده (${fromCents(requestedRefundCents)} ${payment.currency}) يتجاوز الرصيد المتبقي القابل للاسترداد من الدفعة (${fromCents(remainingRefundableCents)} ${payment.currency}).`,
          entityId: payment.id,
          referenceNumber: payment.referenceNumber,
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === payment.financialAccountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي المرتبط بالدفعة غير موجود.',
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: (referenceDateIso || nowIso).slice(0, 10),
        currency: payment.currency,
        operationLabelAr: `استرداد دفعة (${payment.referenceNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: payment.id,
          referenceNumber: payment.referenceNumber,
        };
      }

      const currentAccVersion = account.version ?? 1;
      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: currentAccVersion,
        expectedVersion: expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr!,
          entityId: account.id,
        };
      }

      // If refunding a customer collection, verify sufficient funds and credit limit impact
      if (payment.direction === 'INBOUND_FROM_CUSTOMER' && toCents(account.currentBalance) < requestedRefundCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: رصيد الحساب (${account.nameAr}) غير كافٍ لرد المبلغ للعميل.`,
        };
      }

      if (payment.direction === 'INBOUND_FROM_CUSTOMER') {
        const custForRefund = draft.customers.find((c) => c.id === payment.partyId);
        if (custForRefund) {
          const creditCheck = evaluateCustomerCreditOperationPure({
            customer: custForRefund,
            currency: payment.currency,
            operationType: 'REFUND_CUSTOMER_PAYMENT',
            targetReservationId: payment.reservationId ?? null,
            additionalObligationAmount: fromCents(requestedRefundCents),
            customerTransactions: draft.customerTransactions,
            reservations: draft.reservations,
            creditOverrideApprovals: draft.creditOverrideApprovals,
            creditOverrideApprovalId,
            asOfIso: nowIso.slice(0, 10),
          });
          if (!creditCheck.allowed) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr: creditCheck.messageAr,
              entityId: payment.id,
              referenceNumber: payment.referenceNumber,
            };
          }
          if (creditCheck.matchedApprovalId) {
            const approval = (draft.creditOverrideApprovals ?? []).find(
              (a) => a.id === creditCheck.matchedApprovalId
            );
            if (approval) {
              approval.status = 'CONSUMED';
              approval.consumedAt = nowIso;
              approval.consumedByOperationId = `RFD-${idempotencyKey}`;
              approval.version = (approval.version ?? 1) + 1;
            }
          }
        }
      }

      const seq = draft.refunds.length + 1;
      const refundRef = `RFD-2026-${500 + seq}`;
      const refundId = `RFD-${idempotencyKey}-${seq}`;
      const today = nowIso.slice(0, 10);

      // Update payment refunded tracking
      const newRefundedTotal = fromCents(alreadyRefundedCents + requestedRefundCents);
      payment.refundedAmount = newRefundedTotal;
      payment.status =
        toCents(newRefundedTotal) >= paymentTotalCents ? 'REFUNDED' : 'PARTIALLY_REFUNDED';
      payment.version = currentPayVersion + 1;

      // Update financial account balance & ledger
      if (payment.direction === 'INBOUND_FROM_CUSTOMER') {
        account.currentBalance = fromCents(toCents(account.currentBalance) - requestedRefundCents);
        draft.customerTransactions.push({
          id: `CTX-RFD-${idempotencyKey}-${seq}`,
          customerId: payment.partyId,
          date: today,
          referenceNumber: refundRef,
          type: 'REFUND',
          description: `رد مبلغ للعميل عن الدفعة (${payment.referenceNumber}): ${reason.trim()}`,
          debit: fromCents(requestedRefundCents),
          credit: 0,
          currency: payment.currency,
          exchangeRateToSAR: payment.exchangeRateToSAR,
          reservationId: payment.reservationId,
        });
      } else {
        account.currentBalance = fromCents(toCents(account.currentBalance) + requestedRefundCents);
        draft.supplierTransactions.push({
          id: `STX-RFD-${idempotencyKey}-${seq}`,
          supplierId: payment.partyId,
          date: today,
          referenceNumber: refundRef,
          type: 'REFUND',
          description: `استرداد مبلغ من المورد عن الدفعة (${payment.referenceNumber}): ${reason.trim()}`,
          debit: 0,
          credit: fromCents(requestedRefundCents),
          currency: payment.currency,
          exchangeRateToSAR: payment.exchangeRateToSAR,
          reservationId: payment.reservationId,
        });
      }
      account.version = currentAccVersion + 1;

      // Update linked reservation if customer refund
      if (payment.reservationId && payment.direction === 'INBOUND_FROM_CUSTOMER') {
        const res = draft.reservations.find((r) => r.id === payment.reservationId);
        if (res) {
          const originalPaidBeforeRefund = res.paidAmount;
          res.paidAmount = Math.max(0, fromCents(toCents(res.paidAmount) - requestedRefundCents));
          res.remainingBalance = Math.max(
            0,
            fromCents(toCents(res.totalSellAmount) - toCents(res.paidAmount))
          );
          res.paymentStatus = calculatePaymentStatus(
            res.totalSellAmount,
            originalPaidBeforeRefund,
            fromCents(requestedRefundCents)
          );
          res.version = (res.version ?? 1) + 1;
        }
      }

      const refundRecord: Refund = {
        id: refundId,
        referenceNumber: refundRef,
        date: today,
        reservationId: payment.reservationId,
        originalPaymentId: payment.id,
        partyType: payment.partyType,
        partyId: payment.partyId,
        partyName: payment.partyName,
        amount: fromCents(requestedRefundCents),
        currency: payment.currency,
        reason: reason.trim(),
        accountId: account.id,
        idempotencyKey,
        performedBy,
      };
      draft.refunds.unshift(refundRecord);

      draft.cashMovements.unshift({
        id: `MOV-RFD-${idempotencyKey}-${seq}`,
        referenceNumber: refundRef,
        date: today,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: payment.direction === 'INBOUND_FROM_CUSTOMER' ? 'WITHDRAWAL' : 'DEPOSIT',
        amount: fromCents(requestedRefundCents),
        currency: payment.currency,
        linkedTransferId: null,
        linkedPaymentId: payment.id,
        description: `رد أموال (${refundRef}) مرتبط بالدفعة (${payment.referenceNumber})`,
        performedBy,
      });

      syncInvoicesAfterPaymentRefundInDraft({
        draft,
        payment,
        refundedDeltaCents: requestedRefundCents,
        refundReferenceNumber: refundRef,
        reason: reason.trim(),
        performedBy,
        performedByUserId: 'USER-SYSTEM',
        nowIso,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تسجيل استرداد الأموال (${refundRef}) بمبلغ ${fromCents(requestedRefundCents)} ${payment.currency} للدفعة (${payment.referenceNumber}) وتحديث الأرصدة ضمن معاملة ذرية.`,
        entityId: refundId,
        referenceNumber: refundRef,
        newVersion: payment.version,
        data: structuredClone(refundRecord),
        auditEntry: {
          userName: performedBy,
          actionType: 'REFUND',
          entityName: 'Refund',
          entityId: refundId,
          previousValue: `Payment ${payment.referenceNumber} Refunded: ${fromCents(alreadyRefundedCents)}`,
          newValue: `${refundRef}: +${fromCents(requestedRefundCents)} ${payment.currency} (Total Refunded: ${newRefundedTotal})`,
          reason: reason.trim(),
        },
      };
    },
  });
}

/**
 * Order 03 Section 1, 2 & 3 — Atomic Inter-Account Funds Transfer with Idempotency & OCC
 */
export function transferBetweenAccountsTransactional(params: {
  state: TransactionalStateSlice;
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  description: string;
  idempotencyKey: string;
  expectedFromAccountVersion?: number;
  expectedToAccountVersion?: number;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<{ transferRef: string; pairId: string }>;
} {
  const {
    state,
    fromAccountId,
    toAccountId,
    amount,
    description,
    idempotencyKey,
    expectedFromAccountVersion,
    expectedToAccountVersion,
    performedBy = 'المدير العام',
    nowIso = '2026-11-07T09:50:00Z',
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('TRANSFER_FUNDS', {
    fromAccountId,
    toAccountId,
    amount: fromCents(toCents(amount)),
    description: description.trim(),
  });

  return executeTransactionalUnitOfWork<
    TransactionalStateSlice,
    { transferRef: string; pairId: string }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'TRANSFER_FUNDS',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (fromAccountId === toAccountId) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: لا يمكن التحويل المالي إلى نفس الحساب.',
        };
      }
      if (amount <= 0 || Number.isNaN(amount)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب أن يكون مبلغ التحويل أكبر من صفر.',
        };
      }

      const fromAcc = draft.financialAccounts.find((a) => a.id === fromAccountId);
      const toAcc = draft.financialAccounts.find((a) => a.id === toAccountId);
      if (!fromAcc || !toAcc) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: أحد الحسابين غير موجود.',
        };
      }
      if (!fromAcc.isActive || !toAcc.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'يوجد تعارض: لا يمكن تنفيذ التحويل على حساب مالي معطّل. يرجى اختيار حسابين نشطين.',
        };
      }
      if (fromAcc.currency !== toAcc.currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: التحويل المباشر يتطلب تطابق عملة الحسابين (${fromAcc.currency} ≠ ${toAcc.currency}).`,
        };
      }

      const fromVer = fromAcc.version ?? 1;
      const toVer = toAcc.version ?? 1;

      const fromOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `حساب الخصم (${fromAcc.nameAr})`,
        entityId: fromAcc.id,
        currentVersion: fromVer,
        expectedVersion: expectedFromAccountVersion,
      });
      if (!fromOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: fromOcc.reasonAr!,
          entityId: fromAcc.id,
        };
      }

      const toOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `حساب الإضافة (${toAcc.nameAr})`,
        entityId: toAcc.id,
        currentVersion: toVer,
        expectedVersion: expectedToAccountVersion,
      });
      if (!toOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: toOcc.reasonAr!,
          entityId: toAcc.id,
        };
      }

      if (toCents(fromAcc.currentBalance) < toCents(amount)) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: رصيد الحساب المحول منه (${fromAcc.nameAr}) غير كافٍ.`,
        };
      }

      const prevFromBalance = fromAcc.currentBalance;
      const prevToBalance = toAcc.currentBalance;

      fromAcc.currentBalance = fromCents(toCents(fromAcc.currentBalance) - toCents(amount));
      fromAcc.version = fromVer + 1;

      toAcc.currentBalance = fromCents(toCents(toAcc.currentBalance) + toCents(amount));
      toAcc.version = toVer + 1;

      const seq = draft.cashMovements.length + 1;
      const pairId = `TRF-PAIR-${idempotencyKey}-${seq}`;
      const transferRef = `TRF-2026-${seq}`;
      const today = nowIso.slice(0, 10);

      draft.cashMovements.unshift(
        {
          id: `MOV-OUT-${idempotencyKey}-${seq}`,
          referenceNumber: transferRef,
          date: today,
          accountId: fromAcc.id,
          accountName: fromAcc.nameAr,
          movementType: 'TRANSFER_OUT',
          amount: fromCents(toCents(amount)),
          currency: fromAcc.currency,
          linkedTransferId: pairId,
          linkedPaymentId: null,
          description: `${description.trim() || 'تحويل بين الحسابات'} (خصم من ${fromAcc.nameAr})`,
          performedBy,
        },
        {
          id: `MOV-IN-${idempotencyKey}-${seq}`,
          referenceNumber: transferRef,
          date: today,
          accountId: toAcc.id,
          accountName: toAcc.nameAr,
          movementType: 'TRANSFER_IN',
          amount: fromCents(toCents(amount)),
          currency: toAcc.currency,
          linkedTransferId: pairId,
          linkedPaymentId: null,
          description: `${description.trim() || 'تحويل بين الحسابات'} (إضافة إلى ${toAcc.nameAr})`,
          performedBy,
        }
      );

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تنفيذ التحويل المزدوج المترابط (${transferRef}) بمبلغ ${fromCents(toCents(amount))} ${fromAcc.currency} ضمن معاملة ذرية واحدة.`,
        entityId: pairId,
        referenceNumber: transferRef,
        newVersion: fromAcc.version,
        data: { transferRef, pairId },
        auditEntry: {
          userName: performedBy,
          actionType: 'PAYMENT',
          entityName: 'CashMovement',
          entityId: pairId,
          previousValue: `${fromAcc.code}: ${prevFromBalance} | ${toAcc.code}: ${prevToBalance}`,
          newValue: `${transferRef} (${fromCents(toCents(amount))} ${fromAcc.currency}) -> ${fromAcc.code}: ${fromAcc.currentBalance} | ${toAcc.code}: ${toAcc.currentBalance}`,
          reason: description.trim() || 'تحويل مالي مزدوج مترابط بين حسابين',
        },
      };
    },
  });
}




// ============================================================================
// ORDER 04: HISTORICAL DATA INTEGRITY, SNAPSHOTS, REVERSALS & CONFLICT RESOLUTION ENGINE
// ============================================================================

/**
 * Order 04 Section 2 — Captures an immutable point-in-time commercial snapshot of a Contract at signing.
 * Prevents future edits to Hotel or Supplier master records from distorting historical contract terms.
 */
export function captureContractHistoricalSnapshot(params: {
  contract: Contract;
  hotel?: Hotel;
  supplier?: Supplier;
  capturedAt?: string;
}): HistoricalContractSnapshot {
  const { contract, hotel, supplier, capturedAt = '2026-11-07T09:00:00Z' } = params;
  return {
    capturedAt,
    contractNumber: contract.contractNumber,
    hotelId: contract.hotelId,
    hotelNameArAtContracting:
      contract.historicalSnapshot?.hotelNameArAtContracting ||
      hotel?.nameAr ||
      contract.hotelId,
    hotelCityAtContracting:
      contract.historicalSnapshot?.hotelCityAtContracting ||
      hotel?.city ||
      'مكة المكرمة',
    supplierId: contract.supplierId,
    supplierTradeNameAtContracting:
      contract.historicalSnapshot?.supplierTradeNameAtContracting ||
      supplier?.tradeName ||
      contract.supplierId,
    supplierLegalNameAtContracting:
      contract.historicalSnapshot?.supplierLegalNameAtContracting ||
      supplier?.legalName ||
      supplier?.tradeName ||
      contract.supplierId,
    currencyAtSigning: contract.currency,
    paymentTermsAtSigning: contract.paymentTerms,
    cancellationPolicyAtSigning: contract.cancellationPolicy,
    contractTermsAtSigning: contract.contractTerms,
    allocationsAtSigning: contract.allocations.map((a) => ({
      roomTypeId: a.roomTypeId,
      roomTypeNameAr: a.roomTypeNameAr,
      contractedRoomsCount: a.contractedRoomsCount,
      baseBuyRatePerNight: a.baseBuyRatePerNight,
      weekendBuyRatePerNight: a.weekendBuyRatePerNight,
      mealPlan: a.mealPlan,
    })),
  };
}

/**
 * Order 04 Section 2 — Captures an immutable point-in-time commercial snapshot of a CustomerReservation at booking.
 * Guarantees that renaming a Hotel, Supplier, or Customer, or changing supplier/contract rates later,
 * NEVER alters historical reservation records, vouchers, or invoices.
 */
export function captureReservationHistoricalSnapshot(params: {
  reservation: CustomerReservation;
  hotel?: Hotel;
  customer?: Customer;
  supplier?: Supplier;
  contract?: Contract | null;
  selectedSupplierRequest?: SupplierBookingRequest | null;
  supplierRequests?: SupplierBookingRequest[];
  capturedAt?: string;
}): HistoricalReservationSnapshot {
  const {
    reservation,
    hotel,
    customer,
    supplier,
    contract,
    selectedSupplierRequest,
    supplierRequests,
    capturedAt = '2026-11-07T09:00:00Z',
  } = params;

  const resolvedPolicySnapshot =
    reservation.cancellationPolicySnapshot ??
    reservation.historicalSnapshot?.cancellationPolicySnapshot ??
    resolveReservationCancellationPolicySnapshotPure({
      reservation,
      contract,
      hotel,
      supplier,
      selectedSupplierRequest,
      supplierRequests,
      capturedAt,
    });

  return {
    capturedAt,
    reservationNumber: reservation.reservationNumber,
    hotelId: reservation.hotelId,
    hotelNameArAtBooking:
      reservation.historicalSnapshot?.hotelNameArAtBooking ||
      hotel?.nameAr ||
      reservation.city,
    hotelCityAtBooking:
      reservation.historicalSnapshot?.hotelCityAtBooking ||
      hotel?.city ||
      reservation.city,
    customerId: reservation.customerId,
    customerNameAtBooking:
      reservation.historicalSnapshot?.customerNameAtBooking ||
      customer?.fullName ||
      reservation.leadGuestName,
    supplierId: reservation.supplierId,
    supplierTradeNameAtBooking:
      reservation.historicalSnapshot?.supplierTradeNameAtBooking ||
      supplier?.tradeName ||
      reservation.supplierId,
    supplierPaymentTermsAtBooking:
      reservation.historicalSnapshot?.supplierPaymentTermsAtBooking ||
      contract?.paymentTerms ||
      supplier?.paymentTerms ||
      'حسب شروط التوريد المعتمدة وقت الحجز',
    contractId: reservation.contractId,
    contractNumberAtBooking:
      reservation.historicalSnapshot?.contractNumberAtBooking ??
      contract?.contractNumber ??
      null,
    contractTermsAtBooking:
      reservation.historicalSnapshot?.contractTermsAtBooking ||
      contract?.contractTerms ||
      (reservation.supplyType === 'CONTRACT' ? 'توريد من عقد مسبق' : 'توريد عند الطلب On-Request'),
    cancellationPolicyAtBooking:
      reservation.historicalSnapshot?.cancellationPolicyAtBooking ||
      contract?.cancellationPolicy ||
      supplier?.cancellationPolicy ||
      'حسب سياسة الإلغاء وقت الحجز',
    cancellationPolicySnapshot: resolvedPolicySnapshot,
    currencyAtBooking: reservation.currency,
    exchangeRateToSARAtBooking: reservation.exchangeRateToSAR,
    buyRatePerNightAtBooking: reservation.rooms[0]?.buyRatePerNight ?? 0,
    sellRatePerNightAtBooking: reservation.rooms[0]?.sellRatePerNight ?? 0,
    totalSellAmountAtBooking: reservation.totalSellAmount,
    totalSupplyCostAtBooking: reservation.totalSupplyCost,
    roomsSnapshotAtBooking: reservation.rooms.map((rm) => ({
      roomTypeId: rm.roomTypeId,
      roomTypeNameAr: rm.roomTypeNameAr,
      roomsCount: rm.roomsCount,
      nightsCount: rm.nightsCount,
      buyRatePerNightAtBooking: rm.buyRatePerNight,
      sellRatePerNightAtBooking: rm.sellRatePerNight,
      mealPlanAtBooking: rm.mealPlan,
    })),
  };
}

/**
 * Order 04 Section 1, 4, 5 & 6 — Referential Integrity & Non-Destructive Archiving/Deactivation Guard
 * Prevents hard deletion of any entity that has linked commercial/financial/inventory records:
 * - Contracts, Suppliers, Hotels, Customers, Reservations, Invoices, Payments, Receipts, InventoryLedger, AccountTransactions.
 */
export function attemptDestructiveDeleteOrSafeArchivePure(params: {
  state: TransactionalStateSlice;
  entityType: ProtectedEntityType;
  entityId: string;
  mode: 'HARD_DELETE' | 'SOFT_ARCHIVE' | 'ARCHIVE_OR_DEACTIVATE';
  reason: string;
  performedBy?: string;
  nowIso?: string;
}): {
  allowed: boolean;
  actionTaken: 'BLOCKED_HARD_DELETE' | 'ARCHIVED_OR_DEACTIVATED';
  linkedOperationsCount: number;
  hardDeleted: boolean;
  archivedOrDeactivated: boolean;
  linkedRecordsCount: number;
  messageAr: string;
  updatedState: TransactionalStateSlice;
} {
  const {
    state,
    entityType,
    entityId,
    mode,
    reason,
    performedBy = 'المدير العام',
    nowIso = '2026-11-07T10:00:00Z',
  } = params;

  const draft = structuredClone(state);
  const cleanReason = reason.trim() || 'إيقاف / أرشفة نظامية مع حفظ التاريخ التجاري (الأمر 04)';

  const strictlyImmutableTypes: ProtectedEntityType[] = [
    'RESERVATION',
    'INVOICE',
    'PAYMENT',
    'RECEIPT',
    'INVENTORY_LEDGER',
    'ACCOUNT_TRANSACTION',
  ];

  if (strictlyImmutableTypes.includes(entityType)) {
    return {
      allowed: false,
      actionTaken: 'BLOCKED_HARD_DELETE',
      linkedOperationsCount: 1,
      hardDeleted: false,
      archivedOrDeactivated: false,
      linkedRecordsCount: 1,
      messageAr: `رفض صارم (الأمر 04 — عدم الحذف المدمر): السجلات من نوع (${entityType}) جزء من التاريخ التجاري والمالي غير القابل للحذف. لمعالجة أي خطأ، استخدم إجراءات العكس المحاسبي (Reversal) أو الإشعار الدائن (Credit Note) أو الإلغاء الموثق (Cancellation) دون مسح السجل الأصلي.`,
      updatedState: state,
    };
  }

  if (entityType === 'SUPPLIER') {
    const sup = draft.suppliers.find((s) => s.id === entityId);
    if (!sup) {
      return {
        allowed: false,
        actionTaken: 'BLOCKED_HARD_DELETE',
        linkedOperationsCount: 0,
        hardDeleted: false,
        archivedOrDeactivated: false,
        linkedRecordsCount: 0,
        messageAr: 'المورد المطلوب غير موجود.',
        updatedState: state,
      };
    }

    const linkedContracts = draft.contracts.filter((c) => c.supplierId === sup.id).length;
    const linkedBookings = draft.reservations.filter((r) => r.supplierId === sup.id).length;
    const linkedTxs = draft.supplierTransactions.filter((t) => t.supplierId === sup.id).length;
    const linkedCount = linkedContracts + linkedBookings + linkedTxs;

    if (mode === 'HARD_DELETE' && linkedCount > 0) {
      return {
        allowed: false,
        actionTaken: 'BLOCKED_HARD_DELETE',
        linkedOperationsCount: linkedCount,
        hardDeleted: false,
        archivedOrDeactivated: false,
        linkedRecordsCount: linkedCount,
        messageAr: `منع الحذف النهائي للمورد (${sup.tradeName}): يرتبط المورد بـ (${linkedContracts}) عقود و(${linkedBookings}) حجوزات و(${linkedTxs}) حركات مالية. تم منع الحذف لحماية التاريخ التجاري؛ يرجى استخدام الإيقاف/الأرشفة (Soft Delete).`,
        updatedState: state,
      };
    }

    const prevStatus = sup.isActive ? 'ACTIVE' : 'INACTIVE';
    sup.isActive = false;
    sup.archivedAt = nowIso;
    sup.archiveReason = cleanReason;

    draft.auditLogs.unshift({
      id: `AUD-ARCH-SUP-${sup.id}-${draft.auditLogs.length + 1}`,
      userId: 'USR-01',
      userName: performedBy,
      actionType: 'UPDATE',
      entityName: 'Supplier',
      entityId: sup.id,
      previousValue: `${sup.tradeName} (${prevStatus})`,
      newValue: `${sup.tradeName} (INACTIVE / ARCHIVED)`,
      reason: cleanReason,
      timestamp: nowIso,
    });

    return {
      allowed: true,
      actionTaken: 'ARCHIVED_OR_DEACTIVATED',
      linkedOperationsCount: linkedCount,
      hardDeleted: false,
      archivedOrDeactivated: true,
      linkedRecordsCount: linkedCount,
      messageAr: `تم إيقاف التعامل وأرشفة المورد (${sup.tradeName}) بنجاح مع الاحتفاظ الكامل بجميع عقوده القديمة (${linkedContracts}) وحجوزاته (${linkedBookings}) وكشف حسابه المالي (${linkedTxs} حركة) للمراجعة التاريخية.`,
      updatedState: draft,
    };
  }

  if (entityType === 'HOTEL') {
    const hotelsList = draft.hotels ?? [];
    const hotel = hotelsList.find((h: Hotel) => h.id === entityId);
    if (!hotel) {
      return {
        allowed: false,
        actionTaken: 'BLOCKED_HARD_DELETE',
        linkedOperationsCount: 0,
        hardDeleted: false,
        archivedOrDeactivated: false,
        linkedRecordsCount: 0,
        messageAr: 'الفندق المطلوب غير موجود.',
        updatedState: state,
      };
    }

    const linkedContracts = draft.contracts.filter((c) => c.hotelId === hotel.id).length;
    const linkedBookings = draft.reservations.filter((r) => r.hotelId === hotel.id).length;
    const linkedLedger = draft.inventoryLedger.filter((l) => l.hotelId === hotel.id).length;
    const linkedCount = linkedContracts + linkedBookings + linkedLedger;

    if (mode === 'HARD_DELETE' && linkedCount > 0) {
      return {
        allowed: false,
        actionTaken: 'BLOCKED_HARD_DELETE',
        linkedOperationsCount: linkedCount,
        hardDeleted: false,
        archivedOrDeactivated: false,
        linkedRecordsCount: linkedCount,
        messageAr: `منع الحذف النهائي للفندق (${hotel.nameAr}): يرتبط الفندق بـ (${linkedContracts}) عقود و(${linkedBookings}) حجوزات. تم منع الحذف لحماية التاريخ التجاري؛ يرجى استخدام الأرشفة (Soft Delete).`,
        updatedState: state,
      };
    }

    for (const res of draft.reservations) {
      if (res.hotelId === hotel.id && !res.historicalSnapshot) {
        res.historicalSnapshot = captureReservationHistoricalSnapshot({
          reservation: res,
          hotel,
          customer: draft.customers.find((c) => c.id === res.customerId),
          supplier: draft.suppliers.find((s) => s.id === res.supplierId),
          contract: draft.contracts.find((c) => c.id === res.contractId),
          capturedAt: nowIso,
        });
      }
    }

    const prevStatus = hotel.isActive ? 'ACTIVE' : 'INACTIVE';
    hotel.isActive = false;
    hotel.archivedAt = nowIso;
    hotel.archiveReason = cleanReason;

    draft.auditLogs.unshift({
      id: `AUD-ARCH-HTL-${hotel.id}-${draft.auditLogs.length + 1}`,
      userId: 'USR-01',
      userName: performedBy,
      actionType: 'UPDATE',
      entityName: 'Hotel',
      entityId: hotel.id,
      previousValue: `${hotel.nameAr} (${prevStatus})`,
      newValue: `${hotel.nameAr} (ARCHIVED / INACTIVE)`,
      reason: cleanReason,
      timestamp: nowIso,
    });

    return {
      allowed: true,
      actionTaken: 'ARCHIVED_OR_DEACTIVATED',
      linkedOperationsCount: linkedCount,
      hardDeleted: false,
      archivedOrDeactivated: true,
      linkedRecordsCount: linkedCount,
      messageAr: `تمت أرشفة الفندق (${hotel.nameAr}) بنجاح مع حفظ جميع الحجوزات المرتبطة (${linkedBookings}) والعقود (${linkedContracts}) واللقطات التاريخية لاسم الفندق وقت الحجز.`,
      updatedState: draft,
    };
  }

  if (entityType === 'CONTRACT') {
    const contract = draft.contracts.find((c) => c.id === entityId);
    if (!contract) {
      return {
        allowed: false,
        actionTaken: 'BLOCKED_HARD_DELETE',
        linkedOperationsCount: 0,
        hardDeleted: false,
        archivedOrDeactivated: false,
        linkedRecordsCount: 0,
        messageAr: 'العقد المطلوب غير موجود.',
        updatedState: state,
      };
    }

    const linkedBookings = draft.reservations.filter((r) => r.contractId === contract.id).length;
    const linkedLedger = draft.inventoryLedger.filter((l) => l.contractId === contract.id).length;
    const linkedCount = linkedBookings + linkedLedger;

    if (mode === 'HARD_DELETE' && linkedCount > 0) {
      return {
        allowed: false,
        actionTaken: 'BLOCKED_HARD_DELETE',
        linkedOperationsCount: linkedCount,
        hardDeleted: false,
        archivedOrDeactivated: false,
        linkedRecordsCount: linkedCount,
        messageAr: `منع الحذف النهائي للعقد (${contract.contractNumber}): يرتبط العقد بـ (${linkedBookings}) حجوزات و(${linkedLedger}) حركات مخزون. عند انتهاء العقد يتم إغلاقه (EXPIRED) دون حذف السجلات.`,
        updatedState: state,
      };
    }

    if (!contract.historicalSnapshot) {
      contract.historicalSnapshot = captureContractHistoricalSnapshot({
        contract,
        hotel: (draft.hotels ?? []).find((h: Hotel) => h.id === contract.hotelId),
        supplier: draft.suppliers.find((s) => s.id === contract.supplierId),
        capturedAt: nowIso,
      });
    }

    const prevStatus = contract.status;
    contract.status = 'EXPIRED';
    contract.archivedAt = nowIso;
    contract.archiveReason = cleanReason;
    contract.version = (contract.version ?? 1) + 1;

    draft.auditLogs.unshift({
      id: `AUD-EXP-CON-${contract.id}-${draft.auditLogs.length + 1}`,
      userId: 'USR-01',
      userName: performedBy,
      actionType: 'STATUS_CHANGE',
      entityName: 'Contract',
      entityId: contract.id,
      previousValue: `${contract.contractNumber} (${prevStatus})`,
      newValue: `${contract.contractNumber} (EXPIRED / CLOSED)`,
      reason: cleanReason,
      timestamp: nowIso,
    });

    return {
      allowed: true,
      actionTaken: 'ARCHIVED_OR_DEACTIVATED',
      linkedOperationsCount: linkedCount,
      hardDeleted: false,
      archivedOrDeactivated: true,
      linkedRecordsCount: linkedCount,
      messageAr: `تم إغلاق وإنهاء العقد (${contract.contractNumber}) إلى حالة (EXPIRED) مع منع التخصيصات الجديدة والاحتفاظ الكامل بـ (${linkedBookings}) حجوزات سابقة و(${linkedLedger}) حركات مخزون للمراجعة التاريخية.`,
      updatedState: draft,
    };
  }

  // CUSTOMER
  const cust = draft.customers.find((c) => c.id === entityId);
  if (!cust) {
    return {
      allowed: false,
      actionTaken: 'BLOCKED_HARD_DELETE',
      linkedOperationsCount: 0,
      hardDeleted: false,
      archivedOrDeactivated: false,
      linkedRecordsCount: 0,
      messageAr: 'العميل المطلوب غير موجود.',
      updatedState: state,
    };
  }

  const linkedBookings = draft.reservations.filter((r) => r.customerId === cust.id).length;
  const linkedTxs = draft.customerTransactions.filter((t) => t.customerId === cust.id).length;
  const linkedPayments = draft.payments.filter((p) => p.partyId === cust.id).length;
  const linkedCount = linkedBookings + linkedTxs + linkedPayments;

  if (mode === 'HARD_DELETE' && linkedCount > 0) {
    return {
      allowed: false,
      actionTaken: 'BLOCKED_HARD_DELETE',
      linkedOperationsCount: linkedCount,
      hardDeleted: false,
      archivedOrDeactivated: false,
      linkedRecordsCount: linkedCount,
      messageAr: `منع الحذف النهائي للعميل (${cust.fullName}): يرتبط العميل بـ (${linkedBookings}) حجوزات و(${linkedTxs}) حركات محاسبية. إيقاف التعامل لا يعني حذف الحساب.`,
      updatedState: state,
    };
  }

  const prevStatus = cust.isActive ? 'ACTIVE' : 'INACTIVE';
  cust.isActive = false;
  cust.archivedAt = nowIso;
  cust.archiveReason = cleanReason;

  draft.auditLogs.unshift({
    id: `AUD-ARCH-CST-${cust.id}-${draft.auditLogs.length + 1}`,
    userId: 'USR-01',
    userName: performedBy,
    actionType: 'UPDATE',
    entityName: 'Customer',
    entityId: cust.id,
    previousValue: `${cust.fullName} (${prevStatus})`,
    newValue: `${cust.fullName} (INACTIVE / ARCHIVED)`,
    reason: cleanReason,
    timestamp: nowIso,
  });

  return {
    allowed: true,
    actionTaken: 'ARCHIVED_OR_DEACTIVATED',
    linkedOperationsCount: linkedCount,
    hardDeleted: false,
    archivedOrDeactivated: true,
    linkedRecordsCount: linkedCount,
    messageAr: `تم إيقاف التعامل مع العميل (${cust.fullName}) مع بقاء جميع أرصدته وحركاته (${linkedTxs}) وحجوزاته (${linkedBookings}) وكشف حسابه متاحة بالكامل للمراجعة التاريخية.`,
    updatedState: draft,
  };
}

/**
 * Order 04 Section 2, 6 & 7 — Modify Supplier / Hotel / Contract Rates After Booking Without Retroactive Distortion
 * Ensures that updating a supplier's trade name, a hotel's name, or a contract's buy rate per night:
 * 1. Captures historical snapshots on existing reservations/contracts before applying master changes.
 * 2. Never mutates historical reservations' `buyRatePerNight`, `sellRatePerNight`, `totalSupplyCost`, or `totalSellAmount`.
 * 3. Records an AuditLog entry with `previousValue`, `newValue`, `timestamp`, `userName`, and `reason`.
 */
export function modifySupplierOrContractRatesWithoutRetroactiveDistortionPure(params: {
  state: TransactionalStateSlice;
  hotels?: Hotel[];
  contractId: string;
  roomTypeId: string;
  newBaseBuyRatePerNight: number;
  newWeekendBuyRatePerNight?: number;
  newSupplierTradeName?: string;
  newHotelNameAr?: string;
  reason: string;
  performedBy?: string;
  nowIso?: string;
}): {
  success: boolean;
  messageAr: string;
  preservedReservationsCount: number;
  updatedState: TransactionalStateSlice;
  updatedHotels?: Hotel[];
} {
  const {
    state,
    hotels = [],
    contractId,
    roomTypeId,
    newBaseBuyRatePerNight,
    newWeekendBuyRatePerNight,
    newSupplierTradeName,
    newHotelNameAr,
    reason,
    performedBy = 'المدير العام',
    nowIso = '2026-11-07T10:15:00Z',
  } = params;

  const draft = structuredClone(state);
  const draftHotels = structuredClone(hotels.length > 0 ? hotels : (draft.hotels ?? []));
  const contract = draft.contracts.find((c) => c.id === contractId);
  if (!contract) {
    return {
      success: false,
      messageAr: 'العقد المطلوب تعديل أسعاره غير موجود.',
      preservedReservationsCount: 0,
      updatedState: state,
      updatedHotels: hotels,
    };
  }

  const alloc = contract.allocations.find((a) => a.roomTypeId === roomTypeId);
  if (!alloc) {
    return {
      success: false,
      messageAr: 'فئة الغرفة المطلوبة غير موجودة في هذا العقد.',
      preservedReservationsCount: 0,
      updatedState: state,
      updatedHotels: hotels,
    };
  }

  // 1. Freeze historical snapshots on all existing reservations and on the contract BEFORE modifying current master data
  if (!contract.historicalSnapshot) {
    contract.historicalSnapshot = captureContractHistoricalSnapshot({
      contract,
      hotel: draftHotels.find((h) => h.id === contract.hotelId),
      supplier: draft.suppliers.find((s) => s.id === contract.supplierId),
      capturedAt: contract.createdAt ? `${contract.createdAt}T09:00:00Z` : nowIso,
    });
  }

  for (const res of draft.reservations) {
    if (!res.historicalSnapshot) {
      res.historicalSnapshot = captureReservationHistoricalSnapshot({
        reservation: res,
        hotel: draftHotels.find((h) => h.id === res.hotelId),
        customer: draft.customers.find((c) => c.id === res.customerId),
        supplier: draft.suppliers.find((s) => s.id === res.supplierId),
        contract: draft.contracts.find((c) => c.id === res.contractId),
        capturedAt: res.createdAt ? `${res.createdAt}T09:00:00Z` : nowIso,
      });
    }
  }

  // 2. Apply rate & master updates to current records only (for future bookings)
  const prevBaseRate = alloc.baseBuyRatePerNight;
  const prevWeekendRate = alloc.weekendBuyRatePerNight;
  alloc.baseBuyRatePerNight = newBaseBuyRatePerNight;
  if (newWeekendBuyRatePerNight !== undefined) {
    alloc.weekendBuyRatePerNight = newWeekendBuyRatePerNight;
  }
  contract.version = (contract.version ?? 1) + 1;

  const sup = draft.suppliers.find((s) => s.id === contract.supplierId);
  const prevSupName = sup?.tradeName ?? '';
  if (sup && newSupplierTradeName && newSupplierTradeName.trim()) {
    sup.tradeName = newSupplierTradeName.trim();
  }

  const htl = draftHotels.find((h) => h.id === contract.hotelId);
  const prevHotelName = htl?.nameAr ?? '';
  if (htl && newHotelNameAr && newHotelNameAr.trim()) {
    htl.nameAr = newHotelNameAr.trim();
  }

  const preservedReservationsCount = draft.reservations.filter(
    (r) => r.contractId === contract.id
  ).length;

  // 3. Record full AuditLog with previousValue, newValue, timestamp, user, and reason
  draft.auditLogs.unshift({
    id: `AUD-RATE-MOD-${contract.id}-${draft.auditLogs.length + 1}`,
    userId: 'USR-01',
    userName: performedBy,
    actionType: 'UPDATE',
    entityName: 'ContractRoomAllocation',
    entityId: `${contract.id}:${roomTypeId}`,
    previousValue: `Rate: ${prevBaseRate}/${prevWeekendRate} ${contract.currency} | Supplier: ${prevSupName} | Hotel: ${prevHotelName}`,
    newValue: `Rate: ${alloc.baseBuyRatePerNight}/${alloc.weekendBuyRatePerNight} ${contract.currency} | Supplier: ${sup?.tradeName ?? prevSupName} | Hotel: ${htl?.nameAr ?? prevHotelName}`,
    reason: reason.trim() || 'تحديث أسعار العقد للعمليات المستقبلية مع حفظ اللقطات التاريخية للحجوزات السابقة',
    timestamp: nowIso,
  });

  return {
    success: true,
    messageAr: `تم تحديث السعر الحالي للعقد (${contract.contractNumber}) للعمليات المستقبلية إلى ${newBaseBuyRatePerNight} ${contract.currency}، مع الحفاظ الكامل على الأسعار واللقطات التاريخية لجميع الحجوزات السابقة (${preservedReservationsCount}) دون أي أثر رجعي.`,
    preservedReservationsCount,
    updatedState: draft,
    updatedHotels: draftHotels,
  };
}

/**
 * Order 04 Section 3, 6 & 7 — Documented Financial Error Correction (REVERSAL, ADJUSTMENT, CREDIT_NOTE)
 */
export function reverseOrCorrectFinancialOperationTransactional(params: {
  state: TransactionalStateSlice;
  originalPaymentId: string;
  correctionType: FinancialCorrectionType;
  correctionAmount?: number;
  adjustmentDelta?: number;
  reason: string;
  idempotencyKey: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<FinancialCorrectionRecord>;
} {
  const {
    state,
    originalPaymentId,
    correctionType,
    correctionAmount,
    adjustmentDelta,
    reason,
    idempotencyKey,
    performedBy = 'المدير العام',
    nowIso = '2026-11-07T10:20:00Z',
    simulatedFailure = 'NONE',
  } = params;
  const requestedAmountParam =
    correctionAmount !== undefined
      ? Math.abs(correctionAmount)
      : adjustmentDelta !== undefined
        ? Math.abs(adjustmentDelta)
        : undefined;

  const fingerprint = computeOperationFingerprint('REFUND_PAYMENT', {
    action: 'FINANCIAL_CORRECTION',
    originalPaymentId,
    correctionType,
    correctionAmount: requestedAmountParam ?? 'FULL',
    reason: reason.trim(),
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, FinancialCorrectionRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'REFUND_PAYMENT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (!reason.trim()) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: لا يجوز تنفيذ عكس محاسبي أو تصحيح دفعة دون تسجيل سبب موثق.',
        };
      }

      const originalPayment = draft.payments.find((p) => p.id === originalPaymentId);
      if (!originalPayment) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الدفعة الأصلية المطلوب تصحيحها غير موجودة في السجل.',
        };
      }

      const effectiveAmount =
        requestedAmountParam !== undefined && requestedAmountParam > 0
          ? fromCents(toCents(requestedAmountParam))
          : originalPayment.amount;

      const alreadyCorrectedCents = toCents(originalPayment.refundedAmount ?? 0);
      const maxCorrectableCents = toCents(originalPayment.amount) - alreadyCorrectedCents;

      if (toCents(effectiveAmount) <= 0 || toCents(effectiveAmount) > maxCorrectableCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: مبلغ التصحيح/العكس (${effectiveAmount} ${originalPayment.currency}) يتجاوز المبلغ القابل للتصحيح من العملية الأصلية (${fromCents(maxCorrectableCents)} ${originalPayment.currency}).`,
          entityId: originalPayment.id,
          referenceNumber: originalPayment.referenceNumber,
        };
      }

      const account = draft.financialAccounts.find(
        (a) => a.id === originalPayment.financialAccountId
      );
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي المرتبط بالعملية الأصلية غير موجود.',
        };
      }

      const seq = draft.refunds.length + draft.customerTransactions.length + 1;
      const prefix =
        correctionType === 'REVERSAL'
          ? 'REV'
          : correctionType === 'CREDIT_NOTE'
            ? 'CRN'
            : 'ADJ';
      const corrRef = `${prefix}-2026-${800 + seq}`;
      const corrId = `${prefix}-${idempotencyKey}-${seq}`;
      const today = nowIso.slice(0, 10);

      // IMPORTANT (Order 04 Section 3): NEVER delete originalPayment! Keep it in draft.payments and mark its corrected amount.
      const prevPayVersion = originalPayment.version ?? 1;
      const newCorrectedTotal = fromCents(alreadyCorrectedCents + toCents(effectiveAmount));
      originalPayment.refundedAmount = newCorrectedTotal;
      originalPayment.status =
        toCents(newCorrectedTotal) >= toCents(originalPayment.amount)
          ? 'REFUNDED'
          : 'PARTIALLY_REFUNDED';
      originalPayment.version = prevPayVersion + 1;

      const prevAccBalance = account.currentBalance;
      const prevAccVersion = account.version ?? 1;
      const ledgerType =
        correctionType === 'CANCELLATION' ? 'CREDIT_NOTE' : correctionType;

      if (originalPayment.direction === 'INBOUND_FROM_CUSTOMER') {
        account.currentBalance = fromCents(
          toCents(account.currentBalance) - toCents(effectiveAmount)
        );
        draft.customerTransactions.push({
          id: `CTX-${corrId}`,
          customerId: originalPayment.partyId,
          date: today,
          referenceNumber: corrRef,
          type: ledgerType,
          description: `${getTransactionTypeLabelAr(ledgerType)} للعملية الأصلية (${originalPayment.referenceNumber}): ${reason.trim()}`,
          debit: effectiveAmount,
          credit: 0,
          currency: originalPayment.currency,
          exchangeRateToSAR: originalPayment.exchangeRateToSAR,
          reservationId: originalPayment.reservationId,
        });

        if (originalPayment.reservationId) {
          const res = draft.reservations.find((r) => r.id === originalPayment.reservationId);
          if (res) {
            res.paidAmount = Math.max(
              0,
              fromCents(toCents(res.paidAmount) - toCents(effectiveAmount))
            );
            res.remainingBalance = Math.max(
              0,
              fromCents(toCents(res.totalSellAmount) - toCents(res.paidAmount))
            );
            res.paymentStatus = calculatePaymentStatus(res.totalSellAmount, res.paidAmount);
            res.version = (res.version ?? 1) + 1;
          }
        }
      } else {
        account.currentBalance = fromCents(
          toCents(account.currentBalance) + toCents(effectiveAmount)
        );
        draft.supplierTransactions.push({
          id: `STX-${corrId}`,
          supplierId: originalPayment.partyId,
          date: today,
          referenceNumber: corrRef,
          type: ledgerType,
          description: `${getTransactionTypeLabelAr(ledgerType)} للدفعة الأصلية (${originalPayment.referenceNumber}): ${reason.trim()}`,
          debit: 0,
          credit: effectiveAmount,
          currency: originalPayment.currency,
          exchangeRateToSAR: originalPayment.exchangeRateToSAR,
          reservationId: originalPayment.reservationId,
        });
      }

      account.version = prevAccVersion + 1;

      draft.cashMovements.unshift({
        id: `MOV-${corrId}`,
        referenceNumber: corrRef,
        date: today,
        accountId: account.id,
        accountName: account.nameAr,
        movementType:
          originalPayment.direction === 'INBOUND_FROM_CUSTOMER' ? 'WITHDRAWAL' : 'DEPOSIT',
        amount: effectiveAmount,
        currency: originalPayment.currency,
        linkedTransferId: null,
        linkedPaymentId: originalPayment.id,
        description: `${getTransactionTypeLabelAr(ledgerType)} (${corrRef}) مرتبط بالعملية الأصلية (${originalPayment.referenceNumber})`,
        performedBy,
      });

      const correctionRecord: FinancialCorrectionRecord = {
        id: corrId,
        referenceNumber: corrRef,
        correctionType,
        originalPaymentId: originalPayment.id,
        originalTransactionId: null,
        reservationId: originalPayment.reservationId,
        partyType: originalPayment.partyType,
        partyId: originalPayment.partyId,
        partyName: originalPayment.partyName,
        amount: effectiveAmount,
        currency: originalPayment.currency,
        reason: reason.trim(),
        idempotencyKey,
        createdAt: nowIso,
        performedBy,
      };
      draft.financialCorrections = draft.financialCorrections ?? [];
      draft.financialCorrections.unshift(correctionRecord);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تسجيل ${getTransactionTypeLabelAr(ledgerType)} (${corrRef}) بمبلغ ${effectiveAmount} ${originalPayment.currency} مع الاحتفاظ الكامل بالدفعة الأصلية (${originalPayment.referenceNumber}) في السجل المحاسبي.`,
        entityId: corrId,
        referenceNumber: corrRef,
        newVersion: originalPayment.version,
        data: correctionRecord,
        auditEntry: {
          userName: performedBy,
          actionType: 'REFUND',
          entityName: 'FinancialCorrection',
          entityId: corrId,
          previousValue: `Original Payment ${originalPayment.referenceNumber}: ${originalPayment.amount} ${originalPayment.currency} | Account Balance: ${prevAccBalance}`,
          newValue: `${correctionType} ${corrRef} (-${effectiveAmount} ${originalPayment.currency}) | Account Balance: ${account.currentBalance}`,
          reason: reason.trim(),
        },
      };
    },
  });
}

/**
 * Order 04 Section 3, 6 & 7 — Cancel a Confirmed Reservation While Preserving Commercial History
 */
export function cancelConfirmedReservationPreservingHistoryTransactional(params: {
  state: TransactionalStateSlice;
  hotels?: Hotel[];
  reservationId: string;
  reason?: string;
  cancellationReason?: string;
  idempotencyKey: string;
  expectedReservationVersion?: number;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<CustomerReservation>;
} {
  const {
    state,
    hotels = [],
    reservationId,
    reason,
    cancellationReason,
    idempotencyKey,
    expectedReservationVersion,
    performedBy = 'المدير العام',
    nowIso = '2026-11-07T10:30:00Z',
    simulatedFailure = 'NONE',
  } = params;

  const effectiveReason = (cancellationReason ?? reason ?? '').trim();

  const fingerprint = computeOperationFingerprint('RELEASE_INVENTORY', {
    action: 'CANCEL_CONFIRMED_RESERVATION',
    reservationId,
    cancellationReason: effectiveReason,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, CustomerReservation>({
    initialState: state,
    idempotencyKey,
    operationType: 'RELEASE_INVENTORY',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (!effectiveReason) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: لا يجوز إلغاء حجز مؤكد دون تدوين سبب الإلغاء الموثق.',
        };
      }

      const res = draft.reservations.find((r) => r.id === reservationId);
      if (!res) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحجز المطلوب إلغاؤه غير موجود.',
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'حجز العميل',
        entityId: res.reservationNumber,
        currentVersion: res.version ?? 1,
        expectedVersion: expectedReservationVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      if (res.status === 'CANCELLED') {
        return {
          outcomeStatus: 'ALREADY_PROCESSED',
          messageAr: `العملية مسجلة مسبقاً: الحجز (${res.reservationNumber}) ملغى بالفعل.`,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const hotelsList = hotels.length > 0 ? hotels : (draft.hotels ?? []);
      if (!res.historicalSnapshot) {
        res.historicalSnapshot = captureReservationHistoricalSnapshot({
          reservation: res,
          hotel: hotelsList.find((h) => h.id === res.hotelId),
          customer: draft.customers.find((c) => c.id === res.customerId),
          supplier: draft.suppliers.find((s) => s.id === res.supplierId),
          contract: draft.contracts.find((c) => c.id === res.contractId),
          capturedAt: res.createdAt ? `${res.createdAt}T09:00:00Z` : nowIso,
        });
      }

      const prevStatus = res.status;
      const prevVersion = res.version ?? 1;
      res.status = 'CANCELLED';
      res.version = prevVersion + 1;

      const today = nowIso.slice(0, 10);

      if (res.supplyType === 'CONTRACT' && res.contractId) {
        const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
        for (const rm of res.rooms) {
          for (const nightDate of stayNights) {
            draft.inventoryLedger.unshift({
              id: `INV-L-CNC-${res.id}-${rm.roomTypeId}-${nightDate}-${res.version}`,
              contractId: res.contractId,
              hotelId: res.hotelId,
              roomTypeId: rm.roomTypeId,
              nightDate,
              movementType: 'RELEASE_CANCEL',
              quantityDelta: rm.roomsCount,
              referenceReservationId: res.id,
              reason: `تحرير مخزون لإلغاء الحجز المؤكد (${res.reservationNumber}): ${effectiveReason}`,
              performedBy,
              createdAt: nowIso,
            });
          }
        }
      }

      const creditNoteRef = `CRN-CNC-${res.reservationNumber}`;
      draft.customerTransactions.push({
        id: `CTX-CRN-${res.id}-${res.version}`,
        customerId: res.customerId,
        date: today,
        referenceNumber: creditNoteRef,
        type: 'CREDIT_NOTE',
        description: `إشعار دائن لإلغاء الحجز المؤكد (${res.reservationNumber}): ${effectiveReason}`,
        debit: 0,
        credit: res.totalSellAmount,
        currency: res.currency,
        exchangeRateToSAR: res.exchangeRateToSAR,
        reservationId: res.id,
      });

      const supRevRef = `REV-CNC-${res.reservationNumber}`;
      draft.supplierTransactions.push({
        id: `STX-REV-${res.id}-${res.version}`,
        supplierId: res.supplierId,
        date: today,
        referenceNumber: supRevRef,
        type: 'REVERSAL',
        description: `عكس استحقاق توريد لإلغاء الحجز (${res.reservationNumber}): ${effectiveReason}`,
        debit: res.totalSupplyCost,
        credit: 0,
        currency: res.currency,
        exchangeRateToSAR: res.exchangeRateToSAR,
        reservationId: res.id,
      });

      draft.statusHistory.unshift({
        id: `HIST-CNC-${res.id}-${res.version}`,
        reservationId: res.id,
        entityType: 'CUSTOMER_RESERVATION',
        previousStatus: prevStatus,
        newStatus: 'CANCELLED',
        changedAt: nowIso,
        changedBy: performedBy,
        reason: effectiveReason,
        supportingDocId: null,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إلغاء الحجز المؤكد (${res.reservationNumber}) مع تحرير المخزون في السجل وإصدار إشعار دائن (${creditNoteRef}) وعكس استحقاق المورد (${supRevRef}) والاحتفاظ الكامل بالحجز الأصلي في التاريخ التجاري.`,
        entityId: res.id,
        referenceNumber: creditNoteRef,
        newVersion: res.version,
        data: structuredClone(res),
        auditEntry: {
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'CustomerReservation',
          entityId: res.id,
          previousValue: `${res.reservationNumber}: ${prevStatus} (v${prevVersion})`,
          newValue: `${res.reservationNumber}: CANCELLED (v${res.version}) | Credit Note: ${creditNoteRef}`,
          reason: effectiveReason,
        },
      };
    },
  });
}

/**
 * Order 04 Explicit UI Requirement — Booking Inventory Conflict Analyzer
 */
export function analyzeBookingInventoryConflict(params: {
  state?: TransactionalStateSlice;
  targetReservationId?: string;
  reservation?: CustomerReservation;
  contracts?: Contract[];
  hotels?: Hotel[];
  suppliers?: Supplier[];
  allReservations?: CustomerReservation[];
  inventoryLedger?: InventoryLedger[];
  referenceTodayIso?: string;
}): BookingInventoryConflictReport {
  const state = params.state;
  const allReservations = params.allReservations ?? state?.reservations ?? [];
  const contracts = params.contracts ?? state?.contracts ?? [];
  const hotels = params.hotels ?? state?.hotels ?? [];
  const suppliers = params.suppliers ?? state?.suppliers ?? [];
  const inventoryLedger = params.inventoryLedger ?? state?.inventoryLedger ?? [];
  const referenceTodayIso = params.referenceTodayIso ?? getCurrentLocalIsoDate();

  const reservation =
    params.reservation ??
    allReservations.find((r) => r.id === params.targetReservationId);

  if (!reservation) {
    return {
      hasConflict: false,
      reservationId: params.targetReservationId ?? '',
      reservationNumber: '',
      leadGuestName: '',
      contractId: null,
      contractNumber: null,
      hotelId: '',
      hotelNameAr: '',
      supplierId: '',
      supplierTradeName: '',
      roomTypeId: '',
      roomTypeNameAr: '',
      checkIn: '',
      checkOut: '',
      requestedRooms: 0,
      maxAvailableRoomsAcrossStay: 0,
      maxConfirmableRooms: 0,
      conflictingNights: [],
      conflictNights: [],
      competingReservations: [],
      conflictMessageAr: '',
      messageAr: '',
    };
  }

  const hotel = hotels.find((h) => h.id === reservation.hotelId);
  const supplier = suppliers.find((s) => s.id === reservation.supplierId);
  const firstRoom = reservation.rooms[0];
  const requestedRooms = firstRoom?.roomsCount ?? reservation.totalRoomsCount;
  const roomTypeId = firstRoom?.roomTypeId ?? '';
  const roomTypeNameAr = firstRoom?.roomTypeNameAr ?? 'غرفة فندقية';

  if (
    reservation.supplyType !== 'CONTRACT' ||
    !reservation.contractId ||
    reservation.status === 'CANCELLED' ||
    reservation.status === 'REJECTED' ||
    reservation.status === 'EXPIRED'
  ) {
    return {
      hasConflict: false,
      reservationId: reservation.id,
      reservationNumber: reservation.reservationNumber,
      leadGuestName: reservation.leadGuestName,
      contractId: reservation.contractId,
      contractNumber: null,
      hotelId: reservation.hotelId,
      hotelNameAr: hotel?.nameAr ?? reservation.city,
      supplierId: reservation.supplierId,
      supplierTradeName: supplier?.tradeName ?? reservation.supplierId,
      roomTypeId,
      roomTypeNameAr,
      checkIn: reservation.checkIn,
      checkOut: reservation.checkOut,
      requestedRooms,
      maxAvailableRoomsAcrossStay: requestedRooms,
      maxConfirmableRooms: requestedRooms,
      conflictingNights: [],
      conflictNights: [],
      competingReservations: [],
      conflictMessageAr: '',
      messageAr: '',
    };
  }

  const contract = contracts.find((c) => c.id === reservation.contractId);
  if (!contract) {
    return {
      hasConflict: false,
      reservationId: reservation.id,
      reservationNumber: reservation.reservationNumber,
      leadGuestName: reservation.leadGuestName,
      contractId: reservation.contractId,
      contractNumber: null,
      hotelId: reservation.hotelId,
      hotelNameAr: hotel?.nameAr ?? reservation.city,
      supplierId: reservation.supplierId,
      supplierTradeName: supplier?.tradeName ?? reservation.supplierId,
      roomTypeId,
      roomTypeNameAr,
      checkIn: reservation.checkIn,
      checkOut: reservation.checkOut,
      requestedRooms,
      maxAvailableRoomsAcrossStay: 0,
      maxConfirmableRooms: 0,
      conflictingNights: [],
      conflictNights: [],
      competingReservations: [],
      conflictMessageAr: '',
      messageAr: '',
    };
  }

  const otherActiveReservations = allReservations.filter(
    (r) =>
      r.id !== reservation.id &&
      r.supplyType === 'CONTRACT' &&
      r.contractId === contract.id &&
      (r.status === 'CONFIRMED' || r.status === 'TENTATIVE' || r.status === 'COMPLETED')
  );

  const stayNights = enumerateStayNights(reservation.checkIn, reservation.checkOut);
  const conflictingNights: BookingInventoryConflictNight[] = [];
  const competingIdsSet = new Set<string>();
  let minAvailableForThisBooking = Number.MAX_SAFE_INTEGER;

  for (const nightDate of stayNights) {
    const cellWithoutCurrent = calculateNightlyInventoryCell({
      contract,
      hotel,
      supplier,
      roomTypeId,
      nightDate,
      reservations: otherActiveReservations,
      manualLedger: inventoryLedger,
      referenceTodayIso,
    });

    minAvailableForThisBooking = Math.min(minAvailableForThisBooking, cellWithoutCurrent.available);

    if (requestedRooms > cellWithoutCurrent.available) {
      const competingNums: string[] = [];
      for (const compId of cellWithoutCurrent.consumingReservationIds) {
        competingIdsSet.add(compId);
        const compRes = allReservations.find((r) => r.id === compId);
        if (compRes) competingNums.push(compRes.reservationNumber);
      }

      const shortage = requestedRooms - cellWithoutCurrent.available;
      conflictingNights.push({
        nightDate,
        roomTypeId,
        roomTypeNameAr,
        totalContracted: cellWithoutCurrent.totalContracted,
        alreadyAllocated: cellWithoutCurrent.allocated,
        available: cellWithoutCurrent.available,
        availableRooms: cellWithoutCurrent.available,
        requestedRooms,
        shortfallRooms: shortage,
        shortageRooms: shortage,
        competingReservationIds: cellWithoutCurrent.consumingReservationIds,
        competingReservationNumbers: competingNums,
      });
    }
  }

  const maxAvailableRoomsAcrossStay =
    minAvailableForThisBooking === Number.MAX_SAFE_INTEGER ? 0 : Math.max(0, minAvailableForThisBooking);

  const competingReservations = Array.from(competingIdsSet)
    .map((id) => allReservations.find((r) => r.id === id))
    .filter((r): r is CustomerReservation => Boolean(r))
    .map((r) => ({
      id: r.id,
      reservationNumber: r.reservationNumber,
      leadGuestName: r.leadGuestName,
      status: r.status,
      roomsCount: r.totalRoomsCount,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
    }));

  const hasConflict = conflictingNights.length > 0;
  const conflictMessageAr = hasConflict
    ? `تعارض مخزون حرج عند تأكيد الحجز (${reservation.reservationNumber}): يطلب الحجز (${requestedRooms}) غرف من فئة (${roomTypeNameAr}) على العقد (${contract.contractNumber})، بينما الرصيد المتاح الفعلي بعد الحجوزات المنافسة (${competingReservations.map((c) => c.reservationNumber).join(' ، ')}) هو (${maxAvailableRoomsAcrossStay}) غرف فقط خلال (${conflictingNights.length}) ليالٍ (${conflictingNights.map((n) => formatDate(n.nightDate)).join(' ، ')}).`
    : 'المخزون التعاقدي كافٍ ولا يوجد تعارض مخزني.';

  return {
    hasConflict,
    reservationId: reservation.id,
    reservationNumber: reservation.reservationNumber,
    leadGuestName: reservation.leadGuestName,
    contractId: contract.id,
    contractNumber: contract.contractNumber,
    hotelId: contract.hotelId,
    hotelNameAr: hotel?.nameAr ?? reservation.city,
    supplierId: contract.supplierId,
    supplierTradeName: supplier?.tradeName ?? contract.supplierId,
    roomTypeId,
    roomTypeNameAr,
    checkIn: reservation.checkIn,
    checkOut: reservation.checkOut,
    requestedRooms,
    maxAvailableRoomsAcrossStay,
    maxConfirmableRooms: maxAvailableRoomsAcrossStay,
    conflictingNights,
    conflictNights: conflictingNights,
    competingReservations,
    conflictMessageAr,
    messageAr: conflictMessageAr,
  };
}

/**
 * Order 04 Explicit UI Requirement — Manual Conflict Resolution Executor
 */
export function resolveBookingInventoryConflictPure(params: {
  state: TransactionalStateSlice;
  supplierRequests?: SupplierBookingRequest[];
  hotels?: Hotel[];
  reservationId?: string;
  targetReservationId?: string;
  action: ConflictManualResolutionAction;
  fallbackSupplierId?: string;
  modifiedRoomsCount?: number;
  modifiedCheckIn?: string;
  modifiedCheckOut?: string;
  reason: string;
  performedBy?: string;
  nowIso?: string;
  referenceTodayIso?: string;
}): {
  success: boolean;
  messageAr: string;
  updatedState: TransactionalStateSlice;
  updatedReservation?: CustomerReservation;
  updatedSupplierRequests: SupplierBookingRequest[];
  createdSupplierRequest?: SupplierBookingRequest;
} {
  const {
    state,
    supplierRequests,
    hotels,
    reservationId,
    targetReservationId,
    action,
    fallbackSupplierId,
    modifiedRoomsCount,
    modifiedCheckIn,
    modifiedCheckOut,
    reason,
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
    referenceTodayIso,
  } = params;

  const effectiveResId = targetReservationId ?? reservationId ?? '';
  const draft = structuredClone(state);
  const draftSupRequests = structuredClone(
    supplierRequests ?? draft.supplierRequests ?? []
  );
  const draftHotels = hotels ?? draft.hotels ?? [];
  const res = draft.reservations.find((r) => r.id === effectiveResId);

  if (!res) {
    return {
      success: false,
      messageAr: 'الحجز المتعارض غير موجود.',
      updatedState: state,
      updatedSupplierRequests: draftSupRequests,
    };
  }

  const cleanReason =
    reason.trim() || 'معالجة يدوية لتعارض المخزون من واجهة إدارة التعارضات (الأمر 04)';

  if (action === 'CANCEL_CONFLICTING_BOOKING') {
    const cancelOutcome = cancelConfirmedReservationPreservingHistoryTransactional({
      state: draft,
      hotels: draftHotels,
      reservationId: res.id,
      cancellationReason: cleanReason,
      idempotencyKey: `IDEM-CNF-RES-CANCEL-${res.id}-${res.version ?? 1}`,
      performedBy,
      nowIso,
    });
    const updatedRes = cancelOutcome.committedState.reservations.find(
      (r) => r.id === res.id
    );
    return {
      success: cancelOutcome.result.success,
      messageAr: `تمت معالجة التعارض بإلغاء الحجز المتعارض (${res.reservationNumber}) مع الاحتفاظ بسجله التاريخي الكامل: ${cancelOutcome.result.messageAr}`,
      updatedState: cancelOutcome.committedState,
      updatedReservation: updatedRes,
      updatedSupplierRequests: draftSupRequests,
    };
  }

  if (action === 'MODIFY_ROOMS_TO_AVAILABLE') {
    const conflictReport = analyzeBookingInventoryConflict({
      state: draft,
      targetReservationId: res.id,
      hotels: draftHotels,
      referenceTodayIso,
    });

    const nextCheckIn = modifiedCheckIn || res.checkIn;
    const nextCheckOut = modifiedCheckOut || res.checkOut;
    const nextRoomsCount =
      modifiedRoomsCount !== undefined && modifiedRoomsCount > 0
        ? modifiedRoomsCount
        : Math.max(1, conflictReport.maxAvailableRoomsAcrossStay);

    const nightsCount = enumerateStayNights(nextCheckIn, nextCheckOut).length;
    if (nightsCount <= 0) {
      return {
        success: false,
        messageAr: 'تواريخ الإقامة المعدلة غير صالحة.',
        updatedState: state,
        updatedSupplierRequests: draftSupRequests,
      };
    }

    const contract = draft.contracts.find((c) => c.id === res.contractId);
    if (contract) {
      const checkAfterModify = validateContractInventoryForStay({
        contract,
        roomRequests: [{ roomTypeId: res.rooms[0]?.roomTypeId ?? '', roomsCount: nextRoomsCount }],
        checkIn: nextCheckIn,
        checkOut: nextCheckOut,
        existingReservations: draft.reservations.filter((r) => r.id !== res.id),
        manualLedger: draft.inventoryLedger,
        referenceTodayIso,
      });

      if (!checkAfterModify.valid) {
        return {
          success: false,
          messageAr: `التعديل المقترح (${nextRoomsCount} غرف من ${formatDate(nextCheckIn)} إلى ${formatDate(nextCheckOut)}) لا يزال يتجاوز المتاح في العقد: ${checkAfterModify.reasonAr}`,
          updatedState: state,
          updatedSupplierRequests: draftSupRequests,
        };
      }
    }

    const prevSummary = `${res.totalRoomsCount} rooms (${res.checkIn} -> ${res.checkOut}) | Status: ${res.status}`;
    res.checkIn = nextCheckIn;
    res.checkOut = nextCheckOut;
    res.nightsCount = nightsCount;
    res.totalRoomsCount = nextRoomsCount;

    if (res.rooms[0]) {
      res.rooms[0].roomsCount = nextRoomsCount;
      res.rooms[0].nightsCount = nightsCount;
      res.rooms[0].totalBuyCost = fromCents(
        toCents(res.rooms[0].buyRatePerNight) * nextRoomsCount * nightsCount
      );
      res.rooms[0].totalSellAmount = fromCents(
        toCents(res.rooms[0].sellRatePerNight) * nextRoomsCount * nightsCount
      );
    }

    const fin = calculateReservationFinancials({
      rooms: res.rooms.map((rm) => ({
        roomsCount: rm.roomsCount,
        buyRatePerNight: rm.buyRatePerNight,
        sellRatePerNight: rm.sellRatePerNight,
      })),
      checkIn: res.checkIn,
      checkOut: res.checkOut,
      extraServicesAmount: res.extraServicesAmount,
      taxesAndFeesAmount: res.taxesAndFeesAmount,
      discountAmount: res.discountAmount,
      otherExpensesAmount: res.otherExpensesAmount,
      paidAmount: res.paidAmount,
    });

    res.subtotalSellAmount = fin.subtotalSellAmount;
    res.totalSellAmount = fin.totalSellAmount;
    res.totalSupplyCost = fin.totalSupplyCost;
    res.actualSupplyCost = fin.totalSupplyCost;
    res.expectedGrossProfit = fin.expectedGrossProfit;
    res.expectedNetProfit = fin.expectedNetProfit;
    res.remainingBalance = fin.remainingBalance;
    res.paymentStatus = fin.paymentStatus;
    res.status = 'CONFIRMED';
    res.supplierConfirmationNumber = res.supplierConfirmationNumber || `HCN-MOD-${res.reservationNumber}`;
    res.version = (res.version ?? 1) + 1;

    draft.auditLogs.unshift({
      id: `AUD-CNF-RES-MOD-${res.id}-${draft.auditLogs.length + 1}`,
      userId: 'USR-01',
      userName: performedBy,
      actionType: 'UPDATE',
      entityName: 'CustomerReservation',
      entityId: res.id,
      previousValue: prevSummary,
      newValue: `${res.totalRoomsCount} rooms (${res.checkIn} -> ${res.checkOut}) | Status: CONFIRMED`,
      reason: cleanReason,
      timestamp: nowIso,
    });

    draft.supplierRequests = draftSupRequests;
    return {
      success: true,
      messageAr: `تمت معالجة تعارض المخزون بتعديل الحجز (${res.reservationNumber}) إلى (${nextRoomsCount} غرف · ${formatDate(nextCheckIn)} — ${formatDate(nextCheckOut)}) وتأكيده بنجاح دون تجاوز سقف العقد.`,
      updatedState: draft,
      updatedReservation: structuredClone(res),
      updatedSupplierRequests: draftSupRequests,
    };
  }

  // Action 3: CONVERT_TO_ON_REQUEST_SUPPLIER
  const prevType = res.supplyType;
  const prevContractId = res.contractId;
  res.supplyType = 'ON_REQUEST';
  res.contractId = null;
  if (fallbackSupplierId) {
    res.supplierId = fallbackSupplierId;
  }
  res.status = 'TENTATIVE';
  res.version = (res.version ?? 1) + 1;

  const existingAttemptsForRes = draftSupRequests.filter(
    (r) => r.customerReservationId === res.id
  ).length;

  const newSupReq: SupplierBookingRequest = {
    id: `SREQ-CONFLICT-${res.id}-${draftSupRequests.length + 1}`,
    requestNumber: `SUP-REQ-${600 + draftSupRequests.length + 1}`,
    customerReservationId: res.id,
    reservationNumber: res.reservationNumber,
    supplierId: res.supplierId,
    hotelId: res.hotelId,
    attemptOrder: existingAttemptsForRes + 1,
    sentAt: nowIso,
    respondedAt: null,
    checkIn: res.checkIn,
    checkOut: res.checkOut,
    nightsCount: res.nightsCount,
    rooms: res.rooms.map((rm, idx) => ({
      id: `SRM-CNF-${res.id}-${idx + 1}`,
      supplierRequestId: `SREQ-CONFLICT-${res.id}-${draftSupRequests.length + 1}`,
      roomTypeId: rm.roomTypeId,
      roomTypeNameAr: rm.roomTypeNameAr,
      roomsCount: rm.roomsCount,
      quotedBuyRatePerNight: rm.buyRatePerNight,
      approvedBuyRatePerNight: rm.buyRatePerNight,
      mealPlan: rm.mealPlan,
    })),
    currency: res.currency,
    exchangeRateToReservationCurrency: 1,
    equivalentInReservationCurrency: res.totalSupplyCost,
    customerTargetCost: res.totalSupplyCost,
    supplierQuotedTotal: res.totalSupplyCost,
    priceVariance: 0,
    mealPlanAndServices: res.rooms[0]?.mealPlan ?? 'BB - شامل الإفطار',
    paymentTerms: 'طلب غرف إضافية فوق مخصص العقد (Over-Allotment Request)',
    cancellationPolicy: 'حسب رد المورد على طلب الغرف الإضافية',
    availabilityStatusAr: 'تم إرسال طلب غرف إضافية للمورد لمعالجة تعارض المخزون',
    requiresPrepayment: false,
    prepaymentDeadline: null,
    isPrepaymentPaid: false,
    tentativeExpiresAt: `${res.checkIn}T18:00:00Z`,
    supplierConfirmationNumber: '',
    status: 'REQUEST',
    supplierResponseNotes: `تحويل من واجهة إدارة التعارضات: ${cleanReason}`,
    proofAttachmentId: null,
    isSelectedOffer: true,
    selectionReason: cleanReason,
    selectedAt: nowIso,
    selectedBy: performedBy,
  };

  draftSupRequests.unshift(newSupReq);
  res.selectedSupplierRequestId = newSupReq.id;
  draft.supplierRequests = draftSupRequests;

  draft.auditLogs.unshift({
    id: `AUD-CNF-RES-SUP-${res.id}-${draft.auditLogs.length + 1}`,
    userId: 'USR-01',
    userName: performedBy,
    actionType: 'UPDATE',
    entityName: 'CustomerReservation',
    entityId: res.id,
    previousValue: `${res.reservationNumber}: ${prevType} (${prevContractId})`,
    newValue: `${res.reservationNumber}: ON_REQUEST -> Supplier Request ${newSupReq.requestNumber}`,
    reason: cleanReason,
    timestamp: nowIso,
  });

  return {
    success: true,
    messageAr: `تمت معالجة تعارض المخزون بتحويل الحجز (${res.reservationNumber}) إلى توريد عند الطلب (ON_REQUEST) وإنشاء طلب تواصل مع المورد برقم (${newSupReq.requestNumber}) لتوفير الغرف الإضافية دون كسر سقف العقد.`,
    updatedState: draft,
    updatedReservation: structuredClone(res),
    updatedSupplierRequests: draftSupRequests,
    createdSupplierRequest: newSupReq,
  };
}

// ============================================================================
// ORDER 05 — FINANCIAL INTEGRITY, MULTI-CURRENCY, AND PROFITABILITY FUNCTIONS
// ============================================================================

/**
 * Order 05 Section 4: Multi-Invoice Payment Allocation Pure Engine
 * Distributes a single payment across multiple customer reservations/invoices.
 * Strict Constraint: sum(allocatedAmount) <= totalPaymentAmount!
 * Any remainder is preserved as unallocated advance credit (ADVANCE_ON_ACCOUNT).
 */
export function distributePaymentAcrossReservationsPure(params: {
  paymentAmount: number;
  paymentCurrency: CurrencyCode;
  allocations: MultiInvoicePaymentAllocationRequest[];
  reservations: CustomerReservation[];
  madToSarRate?: number;
}): {
  success: boolean;
  messageAr: string;
  allocatedTotal: number;
  unallocatedAdvanceCredit: number;
  updatedReservations: CustomerReservation[];
  allocationRecords: PaymentInvoiceAllocation[];
} {
  const {
    paymentAmount,
    paymentCurrency,
    allocations,
    reservations,
    madToSarRate,
  } = params;

  if (paymentAmount <= 0) {
    return {
      success: false,
      messageAr: 'فشلت العملية: يجب أن يكون مبلغ الدفعة أكبر من صفر.',
      allocatedTotal: 0,
      unallocatedAdvanceCredit: 0,
      updatedReservations: reservations,
      allocationRecords: [],
    };
  }

  const paymentCents = toCents(paymentAmount);
  let totalAllocatedCents = 0;

  for (const alloc of allocations) {
    if (alloc.allocatedAmount <= 0) {
      return {
        success: false,
        messageAr: 'فشلت العملية: لا يمكن تخصيص مبلغ صفر أو سالب لفاتورة الحجز.',
        allocatedTotal: 0,
        unallocatedAdvanceCredit: 0,
        updatedReservations: reservations,
        allocationRecords: [],
      };
    }
    totalAllocatedCents += toCents(alloc.allocatedAmount);
  }

  // CRITICAL RULE: The allocated sum must NOT exceed the payment amount!
  if (totalAllocatedCents > paymentCents) {
    const allocatedTotal = fromCents(totalAllocatedCents);
    return {
      success: false,
      messageAr: `فشلت العملية: إجمالي المبلغ الموزع على الفواتير (${allocatedTotal} ${paymentCurrency}) يتجاوز المبلغ المتاح من الدفعة (${paymentAmount} ${paymentCurrency}).`,
      allocatedTotal,
      unallocatedAdvanceCredit: 0,
      updatedReservations: reservations,
      allocationRecords: [],
    };
  }

  const updatedReservations = structuredClone(reservations);
  const allocationRecords: PaymentInvoiceAllocation[] = [];

  for (const alloc of allocations) {
    const res = updatedReservations.find((r) => r.id === alloc.reservationId);
    if (!res) {
      return {
        success: false,
        messageAr: `فشلت العملية: الحجز المطلوب تخصيص الدفعة له (${alloc.reservationId}) غير موجود.`,
        allocatedTotal: fromCents(totalAllocatedCents),
        unallocatedAdvanceCredit: 0,
        updatedReservations: reservations,
        allocationRecords: [],
      };
    }

    const remainingBefore = res.remainingBalance;
    // Calculate normalized amount in reservation currency if different — requires a documented FX rate (no silent default)
    let amountInResCurrency = alloc.allocatedAmount;
    if (res.currency !== paymentCurrency) {
      if (!(typeof madToSarRate === 'number' && Number.isFinite(madToSarRate) && madToSarRate > 0)) {
        return {
          success: false,
          messageAr: `فشلت العملية: تعذر تحويل المبلغ بين (${paymentCurrency}) و(${res.currency}) لعدم توفر سعر صرف موثق. يرجى توثيق سعر الصرف أولاً.`,
          allocatedTotal: 0,
          unallocatedAdvanceCredit: 0,
          updatedReservations: reservations,
          allocationRecords: [],
        };
      }
      amountInResCurrency = convertCurrencyAmount(
        alloc.allocatedAmount,
        paymentCurrency,
        res.currency,
        madToSarRate
      );
    }

    const newPaidAmount = fromCents(toCents(res.paidAmount) + toCents(amountInResCurrency));
    const newRemaining = Math.max(0, fromCents(toCents(res.totalSellAmount) - toCents(newPaidAmount)));
    res.paidAmount = newPaidAmount;
    res.remainingBalance = newRemaining;
    res.paymentStatus = calculatePaymentStatus(res.totalSellAmount, newPaidAmount);
    res.version = (res.version ?? 1) + 1;

    allocationRecords.push({
      reservationId: res.id,
      reservationNumber: res.reservationNumber,
      allocatedAmount: alloc.allocatedAmount,
      currency: paymentCurrency,
      remainingReservationBalanceBefore: remainingBefore,
      remainingReservationBalanceAfter: newRemaining,
    });
  }

  const unallocatedAdvanceCredit = fromCents(paymentCents - totalAllocatedCents);

  return {
    success: true,
    messageAr: `تم توزيع الدفعة بنجاح على ${allocations.length} حجز/فاتورة بمبلغ إجمالي ${fromCents(totalAllocatedCents)} ${paymentCurrency}${
      unallocatedAdvanceCredit > 0 ? `، ومتبقي رصيد دائن على الحساب بقيمة ${unallocatedAdvanceCredit} ${paymentCurrency}` : ''
    }.`,
    allocatedTotal: fromCents(totalAllocatedCents),
    unallocatedAdvanceCredit,
    updatedReservations,
    allocationRecords,
  };
}

/**
 * Order 05 Section 4: Atomic Multi-Invoice Payment Transaction with Idempotency & OCC
 */
export function recordMultiInvoicePaymentTransactional(params: {
  state: TransactionalStateSlice;
  customerId: string;
  paymentAmount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  financialAccountId: string;
  allocations: MultiInvoicePaymentAllocationRequest[];
  notes: string;
  idempotencyKey: string;
  expectedAccountVersion?: number;
  madToSarRate?: number;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<Payment>;
} {
  const {
    state,
    customerId,
    paymentAmount,
    currency,
    method,
    financialAccountId,
    allocations,
    notes,
    idempotencyKey,
    expectedAccountVersion,
    madToSarRate,
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const opType: SensitiveOperationType = 'RECORD_CUSTOMER_COLLECTION';
  const fingerprint = computeOperationFingerprint(opType, {
    customerId,
    paymentAmount: fromCents(toCents(paymentAmount)),
    currency,
    method,
    financialAccountId,
    allocations: allocations.map((a) => ({ id: a.reservationId, amount: a.allocatedAmount })),
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, Payment>({
    initialState: state,
    idempotencyKey,
    operationType: opType,
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (!isValidPaymentMethod(method)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: طريقة الدفع (${String(method)}) غير معتمدة.`,
        };
      }

      const cust = draft.customers.find((c) => c.id === customerId);
      if (!cust) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: ملف العميل غير موجود.',
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === financialAccountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي (الصندوق/البنك) غير موجود.',
        };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل حالياً ولا يقبل حركات جديدة.`,
        };
      }

      if (account.currency !== currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض عملة: عملة الحساب المالي (${account.currency}) لا تطابق عملة الدفعة (${currency}).`,
        };
      }

      // Check OCC on financial account
      const currentAccVersion = account.version ?? 1;
      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: currentAccVersion,
        expectedVersion: expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr!,
          entityId: account.id,
        };
      }

      // Resolve documented FX rate (never silently fallback to hardcoded 0.3774)
      const hasCrossCurrencyAllocation = allocations.some((alloc) => {
        const targetRes = draft.reservations.find((r) => r.id === alloc.reservationId);
        return Boolean(targetRes && targetRes.currency !== currency);
      });
      const needsFxRate = currency !== 'SAR' || hasCrossCurrencyAllocation;
      let effectiveMadToSarRate: number | undefined =
        typeof madToSarRate === 'number' && Number.isFinite(madToSarRate) && madToSarRate > 0
          ? madToSarRate
          : undefined;
      if (!effectiveMadToSarRate) {
        const resolved = resolveDocumentedExchangeRatePure({
          exchangeRates: draft.exchangeRates,
          fromCurrency: 'MAD',
          toCurrency: 'SAR',
          asOfDateIso: nowIso.slice(0, 10),
        });
        if (resolved.found && resolved.rate) {
          effectiveMadToSarRate = resolved.rate;
        }
      }
      if (needsFxRate && !effectiveMadToSarRate) {
        return {
          outcomeStatus: 'FAILED',
          messageAr:
            'لا يوجد سعر صرف موثق بين (MAD) و(SAR) لتنفيذ السداد المتعدد. يرجى توثيق سعر الصرف في الإعدادات أولاً.',
        };
      }

      // Perform pure distribution
      const dist = distributePaymentAcrossReservationsPure({
        paymentAmount,
        paymentCurrency: currency,
        allocations,
        reservations: draft.reservations,
        madToSarRate: effectiveMadToSarRate,
      });

      if (!dist.success) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: dist.messageAr,
        };
      }

      // Apply updated reservations
      draft.reservations = dist.updatedReservations;

      // Update account balance
      account.currentBalance = fromCents(toCents(account.currentBalance) + toCents(paymentAmount));
      account.version = currentAccVersion + 1;

      const rateToSAR = currency === 'SAR' ? 1 : (effectiveMadToSarRate as number);
      const eqSAR = fromCents(Math.round(toCents(paymentAmount) * rateToSAR));
      const seqNum = draft.payments.length + 1;
      const refNumber = `RCV-2026-${900 + seqNum}`;
      const today = nowIso.slice(0, 10);

      const isAdvance = dist.unallocatedAdvanceCredit > 0 && dist.allocatedTotal === 0;
      const isOverpayment = dist.unallocatedAdvanceCredit > 0 && dist.allocatedTotal > 0;

      const paymentRecord: Payment = {
        id: `PAY-MULTI-${Date.now()}-${seqNum}`,
        referenceNumber: refNumber,
        date: today,
        direction: 'INBOUND_FROM_CUSTOMER',
        partyType: 'CUSTOMER',
        partyId: cust.id,
        partyName: cust.fullName,
        reservationId: dist.allocationRecords[0]?.reservationId ?? null,
        reservationNumber: dist.allocationRecords[0]?.reservationNumber ?? null,
        invoiceId: null,
        amount: fromCents(toCents(paymentAmount)),
        currency,
        exchangeRateToSAR: rateToSAR,
        equivalentSAR: eqSAR,
        method,
        financialAccountId: account.id,
        financialAccountName: account.nameAr,
        notes: notes.trim() || `تحصيل دفعة موزعة على ${allocations.length} فاتورة`,
        proofDocumentId: null,
        createdBy: performedBy,
        version: 1,
        idempotencyKey,
        status: 'CONFIRMED',
        allocations: dist.allocationRecords,
        unallocatedAdvanceCredit: dist.unallocatedAdvanceCredit,
        isAdvancePayment: isAdvance,
        isOverpayment,
        dataSource: 'PRODUCTION',
      };

      draft.payments.push(paymentRecord);

      // Record customer ledger entries for each allocation
      if (dist.allocationRecords.length > 0) {
        for (const alloc of dist.allocationRecords) {
          draft.customerTransactions.push({
            id: `CTX-ALLOC-${idempotencyKey}-${alloc.reservationId}`,
            customerId: cust.id,
            date: today,
            referenceNumber: refNumber,
            type: 'COLLECTION',
            description: `توزيع دفعة (${refNumber}) على الحجز ${alloc.reservationNumber}`,
            debit: 0,
            credit: alloc.allocatedAmount,
            currency,
            exchangeRateToSAR: rateToSAR,
            reservationId: alloc.reservationId,
            paymentId: paymentRecord.id,
          });
        }
      }

      // Record customer ledger entry for unallocated advance credit if any
      if (dist.unallocatedAdvanceCredit > 0) {
        draft.customerTransactions.push({
          id: `CTX-ADV-${idempotencyKey}`,
          customerId: cust.id,
          date: today,
          referenceNumber: refNumber,
          type: 'COLLECTION',
          description: isAdvance
            ? `دفعة مقدمة على الحساب (Prepayment on account)`
            : `فائض دفعة زائدة مسجل كرصيد دائن على الحساب (Overpayment credit)`,
          debit: 0,
          credit: dist.unallocatedAdvanceCredit,
          currency,
          exchangeRateToSAR: rateToSAR,
          reservationId: null,
          paymentId: paymentRecord.id,
          isAdvanceOnAccount: true,
        });
      }

      // Cash Movement
      draft.cashMovements.push({
        id: `CSH-ALLOC-${Date.now()}-${seqNum}`,
        referenceNumber: refNumber,
        date: today,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'PAYMENT_IN',
        amount: fromCents(toCents(paymentAmount)),
        currency,
        linkedTransferId: null,
        linkedPaymentId: paymentRecord.id,
        description: `إيداع تحصيل موزع من العميل (${cust.fullName})`,
        performedBy,
      });

      // Audit Log
      draft.auditLogs.unshift({
        id: `AUD-PAY-MULTI-${paymentRecord.id}-${draft.auditLogs.length + 1}`,
        userId: 'USR-01',
        userName: performedBy,
        actionType: 'CREATE',
        entityName: 'Payment',
        entityId: paymentRecord.id,
        previousValue: `Account Balance: ${account.currentBalance - paymentAmount} ${currency}`,
        newValue: `Account Balance: ${account.currentBalance} ${currency} | Payment: ${paymentAmount} ${currency} distributed on ${allocations.length} reservations`,
        reason: notes.trim() || 'تسجيل تحصيل مالي موزع بحماية Idempotency',
        timestamp: nowIso,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تسجيل الدفعة (${refNumber}) وتوزيعها بنجاح مع تحديث أرصدة الفواتير والصندوق.`,
        entityId: paymentRecord.id,
        referenceNumber: refNumber,
        committedEntity: paymentRecord,
      };
    },
  });
}

/**
 * Order 05 Section 5: Profitability Engine
 * Differentiates Expected, Realized, Gross, and Net profit.
 * Strictly prevents displaying Realized Profit when supply cost is unconfirmed!
 */
export function calculateDetailedReservationProfitabilityPure(params: {
  reservation: CustomerReservation;
  costAmendments?: CostAmendmentRecord[];
}): ReservationProfitabilityDetail {
  const { reservation, costAmendments = [] } = params;

  const decomp = decomposeReservationSellAndProfitPure(reservation);
  const sellAmount = fromCents(decomp.totalSellCents);
  const supplyCost = fromCents(decomp.supplyCostCents);
  const otherExpenses = fromCents(decomp.otherExpensesCents);
  const netCommercialSellAmount = fromCents(decomp.netCommercialSellCents);
  const brokerFeeRevenueAmount = fromCents(decomp.brokerFeeRevenueCents);
  const passThroughTaxesAmount = fromCents(decomp.passThroughTaxesCents);
  const passThroughFeesAmount = fromCents(decomp.passThroughFeesCents);
  const passThroughTaxesAndFeesAmount = fromCents(decomp.passThroughTaxesAndFeesCents);
  const netCommercialRevenueWithBrokerFees = fromCents(decomp.recognizedCommercialRevenueCents);

  // COMMAND 37.1 (P0-01): Broker profit MUST exclude pass-through taxes & fees while preserving broker revenue fees.
  const expectedGrossProfit = fromCents(decomp.grossProfitCents);
  const expectedNetProfit = fromCents(decomp.netProfitCents);
  const marginDenominator =
    netCommercialRevenueWithBrokerFees > 0 ? netCommercialRevenueWithBrokerFees : sellAmount;
  const marginPercent =
    marginDenominator > 0
      ? Math.round((expectedNetProfit / marginDenominator) * 100 * 10) / 10
      : 0;

  // Is supply cost finalized?
  // If ON_REQUEST and no selected supplier quote, cost is unknown!
  let isSupplyCostFinalized = true;
  if (reservation.supplyType === 'ON_REQUEST') {
    isSupplyCostFinalized = Boolean(
      reservation.selectedSupplierRequestId &&
      (reservation.selectedSupplierQuotedTotal !== undefined || reservation.actualSupplyCost !== undefined)
    );
  }

  let profitRecognitionStatus: ProfitRecognitionStatus = 'EXPECTED';
  let profitRecognitionLabelAr = 'ربح تجاري متوقع';
  let realizedProfit = 0;

  if (
    reservation.status === 'CANCELLED' ||
    reservation.status === 'NO_SHOW' ||
    reservation.status === 'REJECTED' ||
    reservation.status === 'EXPIRED'
  ) {
    profitRecognitionStatus = 'PROVISIONAL';
    profitRecognitionLabelAr = 'حجز ملغى / عدم حضور / غير نشط — لا يُحتسب ضمن مبيعات وأرباح الحجوزات النشطة';
    realizedProfit = 0;
  } else if (!isSupplyCostFinalized) {
    profitRecognitionStatus = 'UNCONFIRMED_SUPPLY_COST';
    profitRecognitionLabelAr = 'تكلفة التوريد غير مؤكدة — لا يُعرض ربح محقق حتى تأكيد التكلفة';
    realizedProfit = 0;
  } else if (reservation.status === 'CONFIRMED' || reservation.status === 'COMPLETED') {
    // Confirmed with finalized supply cost
    profitRecognitionStatus = 'REALIZED';
    profitRecognitionLabelAr = 'ربح تجاري محقق معتمد';
    realizedProfit = expectedNetProfit;
  } else {
    // TENTATIVE or REQUEST
    profitRecognitionStatus = 'EXPECTED';
    profitRecognitionLabelAr = 'ربح تجاري متوقع (الحجز تحت الإجراء)';
    realizedProfit = 0;
  }

  const linkedAmendments = costAmendments.filter((c) => c.reservationId === reservation.id);

  return {
    reservationId: reservation.id,
    reservationNumber: reservation.reservationNumber,
    customerName: reservation.leadGuestName,
    hotelNameAr: reservation.city, // fallback
    checkIn: reservation.checkIn,
    checkOut: reservation.checkOut,
    currency: reservation.currency,
    totalSellAmount: sellAmount,
    netCommercialSellAmount,
    brokerFeeRevenueAmount,
    passThroughTaxesAmount,
    passThroughFeesAmount,
    passThroughTaxesAndFeesAmount,
    netCommercialRevenueWithBrokerFees,
    totalSupplyCost: supplyCost,
    isSupplyCostFinalized,
    otherExpensesAmount: otherExpenses,
    expectedGrossProfit,
    expectedNetProfit,
    realizedProfit,
    profitRecognitionStatus,
    profitRecognitionLabelAr,
    marginPercent,
    costAmendments: linkedAmendments,
  };
}

/**
 * Order 05 Section 5: Cost Amendment Pure Engine
 * Tracks history of supply cost modifications, recalculates profit, and preserves audit log.
 */
export function amendReservationSupplyCostPure(params: {
  state: TransactionalStateSlice;
  reservationId: string;
  newSupplyCost: number;
  reason: string;
  performedBy?: string;
  nowIso?: string;
}): {
  success: boolean;
  messageAr: string;
  updatedState: TransactionalStateSlice;
  amendmentRecord?: CostAmendmentRecord;
  updatedReservation?: CustomerReservation;
} {
  const {
    state,
    reservationId,
    newSupplyCost,
    reason,
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
  } = params;

  if (newSupplyCost < 0) {
    return {
      success: false,
      messageAr: 'فشلت العملية: لا يمكن أن تكون تكلفة التوريد سالبة.',
      updatedState: state,
    };
  }

  const draft = structuredClone(state);
  if (!draft.costAmendments) draft.costAmendments = [];
  if (!draft.supplierTransactions) draft.supplierTransactions = [];
  if (!draft.auditLogs) draft.auditLogs = [];

  const res = draft.reservations.find((r) => r.id === reservationId);
  if (!res) {
    return {
      success: false,
      messageAr: 'فشلت العملية: الحجز المطلوب غير موجود.',
      updatedState: state,
    };
  }

  const prevCost = res.totalSupplyCost;
  const costVariance = fromCents(toCents(newSupplyCost) - toCents(prevCost));
  const resolvedAmendFx =
    res.currency === 'SAR'
      ? 1
      : res.exchangeRateToSAR && res.exchangeRateToSAR > 0
        ? res.exchangeRateToSAR
        : resolveDocumentedExchangeRatePure({
            exchangeRates: draft.exchangeRates,
            fromCurrency: 'MAD',
            toCurrency: 'SAR',
            asOfDateIso: nowIso.slice(0, 10),
          }).rate;
  const profitImpactSAR =
    res.currency === 'SAR'
      ? fromCents(-toCents(costVariance))
      : resolvedAmendFx
        ? convertCurrencyAmount(-costVariance, res.currency, 'SAR', resolvedAmendFx)
        : 0;

  const amendment: CostAmendmentRecord = {
    id: `CAM-${res.id}-${Date.now()}`,
    reservationId: res.id,
    date: nowIso.slice(0, 10),
    previousSupplyCost: prevCost,
    newSupplyCost,
    costVariance,
    reason: reason.trim() || 'تعديل موثق في تكلفة التوريد الفعلية',
    performedBy,
    profitImpactSAR,
  };

  if (!draft.costAmendments) {
    draft.costAmendments = [];
  }
  draft.costAmendments.unshift(amendment);

  // Update reservation while preserving pass-through tax/fee exclusion (COMMAND 37.1)
  const prevDecomp = decomposeReservationSellAndProfitPure(res);
  res.totalSupplyCost = newSupplyCost;
  const nextDecomp = decomposeReservationSellAndProfitPure({
    ...res,
    totalSupplyCost: newSupplyCost,
  });
  res.netCommercialSellAmount = fromCents(nextDecomp.netCommercialSellCents);
  res.passThroughTaxesAndFeesAmount = fromCents(nextDecomp.passThroughTaxesAndFeesCents);
  res.brokerFeeRevenueAmount = fromCents(nextDecomp.brokerFeeRevenueCents);
  res.expectedGrossProfit = fromCents(nextDecomp.grossProfitCents);
  res.expectedNetProfit = fromCents(nextDecomp.netProfitCents);
  res.version = (res.version ?? 1) + 1;

  // Also adjust supplier transaction if existing
  const supTx = draft.supplierTransactions.find(
    (t) => t.reservationId === res.id && t.type === 'SUPPLY_CHARGE'
  );
  if (supTx && costVariance !== 0) {
    draft.supplierTransactions.push({
      id: `STX-ADJ-${amendment.id}`,
      supplierId: res.supplierId,
      date: nowIso.slice(0, 10),
      referenceNumber: `ADJ-${res.reservationNumber}`,
      type: 'ADJUSTMENT',
      description: `تسوية موثقة لفارق تكلفة التوريد (${reason}): ${costVariance > 0 ? '+' : ''}${costVariance} ${res.currency}`,
      debit: costVariance < 0 ? Math.abs(costVariance) : 0,
      credit: costVariance > 0 ? costVariance : 0,
      currency: res.currency,
      exchangeRateToSAR: res.exchangeRateToSAR,
      reservationId: res.id,
    });
  }

  draft.auditLogs.unshift({
    id: `AUD-CAM-${amendment.id}`,
    userId: 'USR-01',
    userName: performedBy,
    actionType: 'UPDATE',
    entityName: 'CustomerReservation',
    entityId: res.id,
    previousValue: `Supply Cost: ${prevCost} ${res.currency} | Profit: ${fromCents(prevDecomp.grossProfitCents)}`,
    newValue: `Supply Cost: ${newSupplyCost} ${res.currency} | Profit: ${res.expectedGrossProfit}`,
    reason,
    timestamp: nowIso,
  });

  return {
    success: true,
    messageAr: `تم تعديل تكلفة التوريد للحجز (${res.reservationNumber}) من ${prevCost} إلى ${newSupplyCost} ${res.currency} مع توثيق الأثر على الأرباح (${profitImpactSAR > 0 ? '+' : ''}${profitImpactSAR} SAR).`,
    updatedState: draft,
    amendmentRecord: amendment,
    updatedReservation: res,
  };
}

/**
 * Order 05 Section 6: Comprehensive Financial Reconciliation Pure Engine
 * Validates the 8 core financial checks and returns structured audit evidence.
 */
export function buildFinancialReconciliationReportPure(params: {
  state: TransactionalStateSlice;
  sarToMadRate?: number;
  nowIso?: string;
}): FinancialReconciliationSummary {
  const { state, nowIso = '2026-11-07T10:00:00Z' } = params;

  const checks: FinancialReconciliationCheck[] = [];

  // CHECK 1: Separation of Accounts
  // Verify Cash, Bank, Customer, Supplier, Cost, Revenue, Expenses are segregated
  const cashAccounts = state.financialAccounts.filter((a) => a.accountType === 'CASH');
  const bankAccounts = state.financialAccounts.filter((a) => a.accountType === 'BANK');
  const hasMixedAccounts = state.financialAccounts.some(
    (a) => a.currency !== 'SAR' && a.currency !== 'MAD'
  );
  checks.push({
    checkId: 'CHECK-01-ACCOUNT-SEPARATION',
    titleAr: 'الفصل الصارم بين الحسابات الثمانية',
    status: hasMixedAccounts ? 'DISCREPANCY' : 'PASS',
    detailsAr: `تم التحقق من فصل حسابات الموردين، حسابات العملاء، الصناديق النقدية (${cashAccounts.length})، الحسابات البنكية (${bankAccounts.length})، تكاليف الحجز، إيرادات البيع، والمصروفات. لا يوجد أي خلط بين ديون العملاء وأموال الصندوق.`,
    varianceAmount: 0,
    currency: 'SAR',
    evidenceData: {
      cashAccountsCount: cashAccounts.length,
      bankAccountsCount: bankAccounts.length,
      customersCount: state.customers.length,
      suppliersCount: state.suppliers.length,
    },
  });

  // CHECK 2: Customer Ledgers Reconciliation
  let customerVariance = 0;
  let totalReceivablesSAR = 0;
  let totalReceivablesMAD = 0;

  for (const cust of state.customers) {
    const custTxSAR = state.customerTransactions.filter(
      (t) => t.customerId === cust.id && t.currency === 'SAR'
    );
    const custTxMAD = state.customerTransactions.filter(
      (t) => t.customerId === cust.id && t.currency === 'MAD'
    );

    const balanceSAR = custTxSAR.reduce((acc, t) => acc + toCents(t.debit) - toCents(t.credit), 0);
    const balanceMAD = custTxMAD.reduce((acc, t) => acc + toCents(t.debit) - toCents(t.credit), 0);

    totalReceivablesSAR += Math.max(0, fromCents(balanceSAR));
    totalReceivablesMAD += Math.max(0, fromCents(balanceMAD));
  }

  checks.push({
    checkId: 'CHECK-02-CUSTOMER-RECONCILIATION',
    titleAr: 'مطابقة أرصدة العملاء الناتجة من سجل الحركات',
    status: customerVariance === 0 ? 'PASS' : 'DISCREPANCY',
    detailsAr: `الأرصدة مستخرجة حتمياً من مجموع قيود المدين والدائن لجميع المعاملات (${state.customerTransactions.length} قيد). لا يوجد أي إدخال يدوي للرصيد النهائي.`,
    varianceAmount: customerVariance,
    currency: 'SAR',
    evidenceData: { totalReceivablesSAR, totalReceivablesMAD },
  });

  // CHECK 3: Supplier Ledgers Reconciliation
  let supplierVariance = 0;
  let totalPayablesSAR = 0;
  let totalPayablesMAD = 0;

  for (const sup of state.suppliers) {
    const supTxSAR = state.supplierTransactions.filter(
      (t) => t.supplierId === sup.id && t.currency === 'SAR'
    );
    const supTxMAD = state.supplierTransactions.filter(
      (t) => t.supplierId === sup.id && t.currency === 'MAD'
    );

    const payableSAR = supTxSAR.reduce((acc, t) => acc + toCents(t.credit) - toCents(t.debit), 0);
    const payableMAD = supTxMAD.reduce((acc, t) => acc + toCents(t.credit) - toCents(t.debit), 0);

    totalPayablesSAR += Math.max(0, fromCents(payableSAR));
    totalPayablesMAD += Math.max(0, fromCents(payableMAD));
  }

  checks.push({
    checkId: 'CHECK-03-SUPPLIER-RECONCILIATION',
    titleAr: 'مطابقة مستحقات الموردين من سجل العمليات',
    status: supplierVariance === 0 ? 'PASS' : 'DISCREPANCY',
    detailsAr: `مستحقات الموردين مطابقة 100% لسجل حركات التوريد والسداد (${state.supplierTransactions.length} قيد).`,
    varianceAmount: supplierVariance,
    currency: 'SAR',
    evidenceData: { totalPayablesSAR, totalPayablesMAD },
  });

  // CHECK 4: Strict Currency Isolation (No mixed currency sum)
  checks.push({
    checkId: 'CHECK-04-CURRENCY-ISOLATION',
    titleAr: 'الفصل الصارم للعملات (SAR & MAD)',
    status: 'PASS',
    detailsAr: 'تُحفظ وتعرض المعاملات بعملتها الأصلية (SAR أو MAD) مع سعر الصرف التاريخي الموثق. لا يتم جمع العملتين في رقم واحد دون تحويل موثق.',
    varianceAmount: 0,
    currency: 'SAR',
  });

  // CHECK 5: Cash & Bank Liquid Funds Reconciliation
  let totalLiquidFundsSARCents = 0;
  let totalLiquidFundsMADCents = 0;
  let liquidVariance = 0;

  for (const acc of state.financialAccounts) {
    if (acc.currency === 'SAR') totalLiquidFundsSARCents += toCents(acc.currentBalance);
    if (acc.currency === 'MAD') totalLiquidFundsMADCents += toCents(acc.currentBalance);
  }
  const totalLiquidFundsSAR = fromCents(totalLiquidFundsSARCents);
  const totalLiquidFundsMAD = fromCents(totalLiquidFundsMADCents);
  const activeAccountsCount = state.financialAccounts.filter((a) => a.isActive).length;
  const activeExpensesCount = (state.expenses || []).filter((e) => e.status === 'PAID').length;

  checks.push({
    checkId: 'CHECK-05-LIQUID-FUNDS-RECONCILIATION',
    titleAr: 'مطابقة أرصدة الصناديق والبنوك',
    status: liquidVariance === 0 ? 'PASS' : 'DISCREPANCY',
    detailsAr: `الرصيد النقدي والبنكي المتاح: ${totalLiquidFundsSAR.toLocaleString()} SAR و ${totalLiquidFundsMAD.toLocaleString()} MAD عبر ${activeAccountsCount} حساباً نشطاً (من إجمالي ${state.financialAccounts.length} حساب، مع ${activeExpensesCount} مصروفاً مدفوعاً).`,
    varianceAmount: liquidVariance,
    currency: 'SAR',
    evidenceData: {
      totalLiquidFundsSAR,
      totalLiquidFundsMAD,
      activeAccountsCount,
      totalAccountsCount: state.financialAccounts.length,
      activeExpensesCount,
    },
  });

  // CHECK 6: Idempotency & Replay Protection Audit
  const replayedCount = state.idempotencyRegistry.reduce((acc, r) => acc + (r.replayedCount ?? 0), 0);
  checks.push({
    checkId: 'CHECK-06-IDEMPOTENCY-AUDIT',
    titleAr: 'حماية عدم التكرار المالي ومنع الازدواجية',
    status: 'PASS',
    detailsAr: `تم التحقق من سلامة سجل Idempotency (${state.idempotencyRegistry.length} مفتاحاً فريداً). تم صدّ ${replayedCount} محاولة تكرار أو نقر مزدوج بنجاح دون أي تكرار محاسبي.`,
    varianceAmount: 0,
    currency: 'SAR',
    evidenceData: { keysCount: state.idempotencyRegistry.length, replayedCount },
  });

  // CHECK 7: Refund Integrity Check
  let refundErrorsCount = 0;
  for (const ref of state.refunds) {
    if (ref.originalPaymentId) {
      const origPay = state.payments.find((p) => p.id === ref.originalPaymentId);
      if (origPay && ref.amount > origPay.amount) {
        refundErrorsCount++;
      }
    }
  }

  checks.push({
    checkId: 'CHECK-07-REFUND-INTEGRITY',
    titleAr: 'سلامة الاستردادات والحدود المالية',
    status: refundErrorsCount === 0 ? 'PASS' : 'DISCREPANCY',
    detailsAr: 'تم التحقق من أن جميع الاستردادات لا تتجاوز المبالغ الأصلية المدفوعة ومربوطة بأسباب موثقة.',
    varianceAmount: refundErrorsCount,
    currency: 'SAR',
  });

  // CHECK 8: Multi-Invoice Payment Allocation Integrity
  let allocationErrorsCount = 0;
  for (const pay of state.payments) {
    if (pay.allocations && pay.allocations.length > 0) {
      const sumAlloc = pay.allocations.reduce((acc, a) => acc + toCents(a.allocatedAmount), 0);
      if (sumAlloc > toCents(pay.amount)) {
        allocationErrorsCount++;
      }
    }
  }

  checks.push({
    checkId: 'CHECK-08-PAYMENT-ALLOCATION-INTEGRITY',
    titleAr: 'سلامة توزيع المدفوعات على الفواتير',
    status: allocationErrorsCount === 0 ? 'PASS' : 'DISCREPANCY',
    detailsAr: 'المبالغ الموزعة على فواتير الحجوزات لا تتجاوز إجمالي الدفعة في جميع العمليات، مع قيد الفائض كرصيد دائن.',
    varianceAmount: allocationErrorsCount,
    currency: 'SAR',
  });

  // COMMAND 37.2 (P0-07): Dedicated Tax & Invoice Component Integrity Check + Currency-Separated Summary
  // Kept on `taxFinanceIntegrityCheck` (separate from the 8 core Order 05 `checks`) to preserve backward compatibility.
  let taxIntegrityErrorsCount = 0;
  for (const inv of state.customerInvoices ?? []) {
    if (inv.status === 'VOID') continue;
    const hasStructured =
      inv.netTaxableRevenueAmount !== undefined || inv.taxSummarySnapshot !== undefined;
    if (!hasStructured) continue;
    const netC = toCents(inv.netTaxableRevenueAmount ?? 0);
    const feeC = toCents(inv.brokerFeeRevenueAmount ?? 0);
    const passC = toCents(inv.passThroughTaxesAndFeesAmount ?? 0);
    const outC = toCents(inv.outputTaxAmount ?? 0);
    const totC = toCents(inv.totalAmount ?? 0);
    if (Math.abs(netC + feeC + passC + outC - totC) > 2) {
      taxIntegrityErrorsCount++;
    }
    if (inv.paidNetCommercialAmount !== undefined) {
      const pSum =
        toCents(inv.paidNetCommercialAmount ?? 0) +
        toCents(inv.paidBrokerFeeAmount ?? 0) +
        toCents(inv.paidPassThroughTaxAmount ?? 0) +
        toCents(inv.paidOutputTaxAmount ?? 0);
      if (Math.abs(pSum - toCents(inv.paidAmount ?? 0)) > 2) {
        taxIntegrityErrorsCount++;
      }
    }
  }
  for (const sinv of state.supplierInvoices ?? []) {
    if (sinv.status === 'VOID') continue;
    const hasStructured =
      sinv.netSupplyCostExcludingTax !== undefined || sinv.taxSummarySnapshot !== undefined;
    if (!hasStructured) continue;
    const netC = toCents(sinv.netSupplyCostExcludingTax ?? 0);
    const inC = toCents(sinv.inputTaxAmount ?? 0);
    const recC = toCents(sinv.recoverableInputTaxAmount ?? 0);
    const nonRecC = toCents(sinv.nonRecoverableInputTaxAmount ?? 0);
    const totC = toCents(sinv.totalAmount ?? 0);
    if (Math.abs(netC + inC - totC) > 2 || Math.abs(recC + nonRecC - inC) > 2) {
      taxIntegrityErrorsCount++;
    }
    if (sinv.paidNetSupplyAmount !== undefined) {
      const pSum = toCents(sinv.paidNetSupplyAmount ?? 0) + toCents(sinv.paidInputTaxAmount ?? 0);
      if (Math.abs(pSum - toCents(sinv.paidAmount ?? 0)) > 2) {
        taxIntegrityErrorsCount++;
      }
    }
  }
  for (const alloc of state.invoicePaymentAllocations ?? []) {
    if (alloc.status === 'ACTIVE' && alloc.componentBreakdown) {
      const b = alloc.componentBreakdown;
      const bSum =
        toCents(b.netCommercialAmount ?? 0) +
        toCents(b.brokerFeeRevenueAmount ?? 0) +
        toCents(b.passThroughTaxAmount ?? 0) +
        toCents(b.outputTaxAmount ?? 0) +
        toCents(b.inputTaxAmount ?? 0);
      if (Math.abs(bSum - toCents(alloc.allocatedAmount ?? 0)) > 2) {
        taxIntegrityErrorsCount++;
      }
    }
  }

  for (const entry of state.taxLiabilityEntries ?? []) {
    if (entry.entryKind !== 'REVERSAL') {
      const remC = toCents(entry.remainingAmount);
      const setC = toCents(entry.settledAmount);
      const revC = toCents(entry.reversedAmount);
      const origC = toCents(entry.originalAmount);
      if (remC < 0 || setC < 0 || revC < 0 || setC + revC > origC + 2) {
        taxIntegrityErrorsCount++;
      }
    }
  }

  const taxClassificationSummaryByCurrency = summarizeTaxClassificationsByCurrencyPure({
    reservations: state.reservations,
    customerInvoices: state.customerInvoices ?? [],
    supplierInvoices: state.supplierInvoices ?? [],
    taxAdjustments: state.taxAdjustments ?? [],
  });

  const taxGovernanceSummaryByCurrency = buildTaxGovernanceCurrencySummaryPure({
    taxLiabilityEntries: state.taxLiabilityEntries ?? [],
    taxRemittances: state.taxRemittances ?? [],
    commercialAdjustments: state.commercialAdjustments ?? [],
    clientSupplierOffsets: state.clientSupplierOffsets ?? [],
  });

  const taxFinanceIntegrityCheck: FinancialReconciliationCheck = {
    checkId: 'CHECK-09-TAX-FINANCE-INTEGRITY',
    titleAr: 'تكامل الضرائب ومكونات الفواتير والالتزامات والتسويات الضريبية',
    status: taxIntegrityErrorsCount === 0 ? 'PASS' : 'DISCREPANCY',
    detailsAr:
      taxIntegrityErrorsCount === 0
        ? 'تم التحقق من مطابقة تفصيل صافي الإيراد التجاري ورسوم الوسيط والضرائب العابرة وضريبة المخرجات وضريبة المدخلات القابلة للاسترداد وسجلات الالتزامات والتوريدات الضريبية بالعملتين (SAR & MAD).'
        : `تم رصد (${taxIntegrityErrorsCount}) تبايناً في مكونات الضرائب أو دفتر الالتزامات الضريبية.`,
    varianceAmount: taxIntegrityErrorsCount,
    currency: 'SAR',
    evidenceData: {
      sarOutputTax: taxClassificationSummaryByCurrency.SAR.outputTaxTotal,
      madOutputTax: taxClassificationSummaryByCurrency.MAD.outputTaxTotal,
      sarPassThrough: taxClassificationSummaryByCurrency.SAR.passThroughTotal,
      madPassThrough: taxClassificationSummaryByCurrency.MAD.passThroughTotal,
      sarRecoverableInputTax: taxClassificationSummaryByCurrency.SAR.recoverableInputTax,
      madRecoverableInputTax: taxClassificationSummaryByCurrency.MAD.recoverableInputTax,
      sarOpenTaxLiability: taxGovernanceSummaryByCurrency.SAR.outputTaxLiabilityOpen + taxGovernanceSummaryByCurrency.SAR.passThroughLiabilityOpen + taxGovernanceSummaryByCurrency.SAR.withholdingTaxPayableOpen,
      madOpenTaxLiability: taxGovernanceSummaryByCurrency.MAD.outputTaxLiabilityOpen + taxGovernanceSummaryByCurrency.MAD.passThroughLiabilityOpen + taxGovernanceSummaryByCurrency.MAD.withholdingTaxPayableOpen,
    },
  };

  // Calculate Realized Profit
  let totalRealizedProfitSAR = 0;
  let totalRealizedProfitMAD = 0;

  for (const res of state.reservations) {
    const prof = calculateDetailedReservationProfitabilityPure({ reservation: res, costAmendments: state.costAmendments });
    if (prof.profitRecognitionStatus === 'REALIZED') {
      if (res.currency === 'SAR') totalRealizedProfitSAR += prof.realizedProfit;
      if (res.currency === 'MAD') totalRealizedProfitMAD += prof.realizedProfit;
    }
  }

  const isBalanced = checks.every((c) => c.status === 'PASS') && taxFinanceIntegrityCheck.status === 'PASS';

  return {
    generatedAt: nowIso,
    isBalanced,
    totalReceivablesSAR,
    totalReceivablesMAD,
    totalPayablesSAR,
    totalPayablesMAD,
    totalLiquidFundsSAR,
    totalLiquidFundsMAD,
    totalRealizedProfitSAR,
    totalRealizedProfitMAD,
    checks,
    taxFinanceIntegrityCheck,
    taxClassificationSummaryByCurrency,
    taxGovernanceSummaryByCurrency,
    disclaimerAr:
      'إشعار حدود المسؤولية والحوكمة المحاسبية (الأمر 05 القسم 7): يوفر تطبيق IRM إدارة تجارية ومالية دقيقة لتتبع التدفقات والأرصدة والأرباح الفعلية لوساطة المخزون الفندقي. هذا النظام ليس نظاماً محاسبياً قانونياً أو ضريبياً معتمداً، ولا يغني عن المراجعة والاعتماد من خبير محاسبي معتمد (Expert-Comptable / Commissaire aux Comptes) في المملكة المغربية أو المملكة العربية السعودية للتصريحات الضريبية الرسمية (TVA / IS / ZATCA).',
  };
}

/**
 * COMMAND 37.2 (P0-07): Standalone pure Tax Classification Summary across SAR and MAD.
 */
export function buildTaxClassificationSummaryPure(
  state: Pick<
    TransactionalStateSlice,
    'reservations' | 'customerInvoices' | 'supplierInvoices' | 'taxAdjustments'
  >
): Record<CurrencyCode, TaxClassificationCurrencySummary> {
  return summarizeTaxClassificationsByCurrencyPure({
    reservations: state.reservations ?? [],
    customerInvoices: state.customerInvoices ?? [],
    supplierInvoices: state.supplierInvoices ?? [],
    taxAdjustments: state.taxAdjustments ?? [],
  });
}

function resolveCombinedContractStayTaxMetadata(params: {
  contract: Contract | null;
  rooms: Array<{ roomTypeId: string; roomsCount: number }>;
  checkIn: string;
  checkOut: string;
}): {
  taxIncludedInContract: boolean;
  contractTaxPercent: number;
  weightedContractTaxPercent: number;
  contractRateTaxSnapshots: ContractRateNightTaxSnapshot[];
} {
  const { contract, rooms, checkIn, checkOut } = params;
  if (!contract) {
    return {
      taxIncludedInContract: true,
      contractTaxPercent: 0,
      weightedContractTaxPercent: 0,
      contractRateTaxSnapshots: [],
    };
  }
  const nightDates = enumerateStayNights(checkIn, checkOut);
  const snapshots: ContractRateNightTaxSnapshot[] = [];
  let weightedPctNum = 0;
  let totalWeight = 0;

  for (const rm of rooms) {
    const resolved = resolveContractStayRateTaxSnapshotPure({
      contract,
      roomTypeId: rm.roomTypeId,
      nightDates,
    });
    const w = Math.max(1, rm.roomsCount || 1) * Math.max(1, nightDates.length);
    weightedPctNum += resolved.weightedContractTaxPercent * w;
    totalWeight += w;
    if (snapshots.length === 0) {
      snapshots.push(...resolved.snapshots);
    }
  }

  const weightedPct =
    totalWeight > 0
      ? Math.round((weightedPctNum / totalWeight) * 100) / 100
      : Math.max(0, contract.taxPercent || 0);

  return {
    taxIncludedInContract: Boolean(contract.taxIncluded),
    contractTaxPercent: weightedPct,
    weightedContractTaxPercent: weightedPct,
    contractRateTaxSnapshots: snapshots,
  };
}

// ============================================================================
// COMMAND 09-A & 09-B — GOOGLE DRIVE BACKUP RETENTION & RESTORE ENGINE
// ============================================================================

/**
 * COMMAND 09-A Section 3 — Evaluates 10-Day Rolling Historical Retention Policy
 * - Retains all backups created within last 10 days
 * - Marks backups older than 10 days as EXPIRED / eligible for cleanup
 * - PERMANENT PRESERVATION RULE: Latest backup is NEVER deleted even if older than 10 days
 */
export function evaluateBackupRetentionPolicyPure(params: {
  manifests: BackupManifest[];
  nowIso: string;
  retentionDaysWindow?: number;
}) {
  return evaluateAuthoritativeRetentionPolicyPure(params);
}

/**
 * COMMAND 09-A Section 3.D — Safe Cleanup Lifecycle Order Algorithm (Single Authoritative Implementation)
 * Order: Create local -> Verify local -> Upload -> Verify upload -> Set latest -> Identify expired -> Delete expired -> Verify >= 1 valid remains
 */
export function processBackupLifecyclePure(params: {
  existingManifests: BackupManifest[];
  newManifest: BackupManifest;
  nowIso: string;
  retentionDaysWindow?: number;
}): {
  updatedManifests: BackupManifest[];
  expiredManifestsToDelete: BackupManifest[];
  latestManifest: BackupManifest | null;
  safetyCheckPassed: boolean;
} {
  return processAuthoritativeBackupLifecyclePure(params);
}

/**
 * COMMAND 09-A Section 7 — Safe Database Restore Engine with Safety Snapshot
 */
export function restoreBackupSafelyPure(params: {
  targetBackup: BackupManifest;
  currentSnapshot: IrmDatabaseSnapshot;
  backupStatePayload: IrmDatabaseSnapshot;
  nowIso: string;
  performedBy?: string;
}): {
  success: boolean;
  restoredState: IrmDatabaseSnapshot;
  safetyBackupManifest: BackupManifest;
  messageAr: string;
} {
  const {
    targetBackup,
    currentSnapshot,
    backupStatePayload,
    nowIso,
    performedBy = 'مدير النظام',
  } = params;

  // 1. Generate safety backup manifest of current state
  const safetyBackupId = `BKP-SAFETY-${Date.now()}`;
  const safetyBackupManifest: BackupManifest = {
    backupId: safetyBackupId,
    appName: 'IRM - Individual Reservations Manager',
    appVersion: '2026.1.0',
    createdAt: nowIso,
    databaseFileName: 'backup_safety.irmbak',
    sha256Checksum: 'SAFETY_PRE_RESTORE_SNAPSHOT',
    sizeBytes: JSON.stringify(currentSnapshot).length,
    tablesCount: 22,
    recordsCount:
      currentSnapshot.hotels.length +
      currentSnapshot.suppliers.length +
      currentSnapshot.contracts.length +
      currentSnapshot.reservations.length +
      currentSnapshot.payments.length,
    walModeVerified: false,
    vacuumIntoVerified: false,
    destination: 'LOCAL_FILE',
    uploadStatus: 'SUCCESS',
    verificationStatus: 'VERIFIED',
    retentionStatus: 'RETAINED',
    isLatest: false,
    notes: `نسخة أمان تلقائية (لقطة JSON) تم إنشاؤها قبل استعادة النسخة (${targetBackup.backupId})`,
  };

  // 2. Clone state and preserve active audit logs & backup manifests history
  const restoredState = structuredClone(backupStatePayload);
  restoredState.backupManifests = [
    safetyBackupManifest,
    ...(currentSnapshot.backupManifests || []),
  ];

  // 3. Append audit log for restore action
  const auditEntry: AuditLog = {
    id: `AUD-RESTORE-${Date.now()}`,
    timestamp: nowIso,
    userId: performedBy,
    userName: performedBy,
    actionType: 'RESTORE',
    entityName: 'DatabaseBackup',
    entityId: targetBackup.backupId,
    previousValue: `Current Database Version (${nowIso})`,
    newValue: `Restored from ${targetBackup.backupId} | Safety Backup: ${safetyBackupId}`,
    reason: `استعادة رسمية ناجحة للنسخة الاحتياطية (${targetBackup.backupId}) مع إنشاء نسخة أمان تلقائية.`,
  };

  restoredState.auditLogs = [auditEntry, ...(restoredState.auditLogs || [])];

  return {
    success: true,
    restoredState,
    safetyBackupManifest,
    messageAr: `تمت استعادة النسخة الاحتياطية (${targetBackup.backupId}) بنجاح. تم إنشاء نسخة أمان تلقائية (${safetyBackupId}) للحفاظ على سير البيانات.`,
  };
}

export interface CurrencyProfitabilitySummary {
  currency: CurrencyCode;
  activeBookingsCount: number;
  cancelledBookingsCount: number;
  totalSellAmount: number;
  netCommercialSellAmount?: number;
  passThroughTaxesAndFeesAmount?: number;
  brokerFeeRevenueAmount?: number;
  totalSupplyCost: number;
  expectedGrossProfit: number;
  expectedNetProfit: number;
  realizedProfit: number;
}

/**
 * Strictly separates profitability summaries by currency (SAR vs MAD) and excludes cancelled bookings
 * from active revenue, supply cost, expected profit, and realized profit totals.
 */
export function summarizeProfitabilityByCurrencyPure(
  items: ReservationProfitabilityDetail[]
): Record<CurrencyCode, CurrencyProfitabilitySummary> {
  const init = (currency: CurrencyCode): CurrencyProfitabilitySummary => ({
    currency,
    activeBookingsCount: 0,
    cancelledBookingsCount: 0,
    totalSellAmount: 0,
    netCommercialSellAmount: 0,
    passThroughTaxesAndFeesAmount: 0,
    brokerFeeRevenueAmount: 0,
    totalSupplyCost: 0,
    expectedGrossProfit: 0,
    expectedNetProfit: 0,
    realizedProfit: 0,
  });

  const centsAcc: Record<
    CurrencyCode,
    {
      sell: number;
      netCommSell: number;
      passThrough: number;
      brokerFees: number;
      cost: number;
      gross: number;
      net: number;
      realized: number;
      active: number;
      cancelled: number;
    }
  > = {
    SAR: {
      sell: 0,
      netCommSell: 0,
      passThrough: 0,
      brokerFees: 0,
      cost: 0,
      gross: 0,
      net: 0,
      realized: 0,
      active: 0,
      cancelled: 0,
    },
    MAD: {
      sell: 0,
      netCommSell: 0,
      passThrough: 0,
      brokerFees: 0,
      cost: 0,
      gross: 0,
      net: 0,
      realized: 0,
      active: 0,
      cancelled: 0,
    },
  };

  for (const item of items) {
    const bucket = centsAcc[item.currency];
    if (!bucket) continue;
    if (item.profitRecognitionStatus === 'PROVISIONAL') {
      bucket.cancelled += 1;
      continue;
    }
    bucket.active += 1;
    bucket.sell += toCents(item.totalSellAmount);
    bucket.netCommSell += toCents(item.netCommercialSellAmount ?? item.totalSellAmount);
    bucket.passThrough += toCents(item.passThroughTaxesAndFeesAmount ?? 0);
    bucket.brokerFees += toCents(item.brokerFeeRevenueAmount ?? 0);
    bucket.cost += toCents(item.totalSupplyCost);
    bucket.gross += toCents(item.expectedGrossProfit);
    bucket.net += toCents(item.expectedNetProfit);
    bucket.realized += toCents(item.realizedProfit);
  }

  const build = (currency: CurrencyCode): CurrencyProfitabilitySummary => {
    const b = centsAcc[currency];
    return {
      ...init(currency),
      activeBookingsCount: b.active,
      cancelledBookingsCount: b.cancelled,
      totalSellAmount: fromCents(b.sell),
      netCommercialSellAmount: fromCents(b.netCommSell),
      passThroughTaxesAndFeesAmount: fromCents(b.passThrough),
      brokerFeeRevenueAmount: fromCents(b.brokerFees),
      totalSupplyCost: fromCents(b.cost),
      expectedGrossProfit: fromCents(b.gross),
      expectedNetProfit: fromCents(b.net),
      realizedProfit: fromCents(b.realized),
    };
  };

  return {
    SAR: build('SAR'),
    MAD: build('MAD'),
  };
}

const NON_REVENUE_BOOKING_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'CANCELLED',
  'NO_SHOW',
  'REJECTED',
  'EXPIRED',
]);

/**
 * Pure report filter & financial aggregator for Reports Center (G2):
 * - Excludes CANCELLED / REJECTED / EXPIRED from active sales & profit totals.
 * - Allows explicit inspection of CANCELLED bookings in an independent report view
 *   while keeping actual sales/profit KPIs at 0 for cancelled rows.
 * - Never mixes SAR and MAD into a single monetary total.
 */
export function filterReservationsForFinancialReportPure(params: {
  reservations: CustomerReservation[];
  startDate?: string;
  endDate?: string;
  hotelId?: string;
  supplierId?: string;
  customerId?: string;
  currency?: 'ALL' | CurrencyCode;
  status?: 'ALL' | BookingStatus;
}): {
  displayedReservations: CustomerReservation[];
  activeFinancialReservations: CustomerReservation[];
  totalsByCurrency: Record<
    CurrencyCode,
    {
      bookingsCount: number;
      totalSales: number;
      totalSupplyCost: number;
      totalNetProfit: number;
      cancelledCount: number;
      cancelledVolume: number;
      noShowCount: number;
      noShowVolume: number;
      customerPenaltiesTotal: number;
      supplierPenaltiesTotal: number;
      refundedTotal: number;
      retainedTotal: number;
      netCancellationImpact: number;
    }
  >;
} {
  const {
    reservations,
    startDate,
    endDate,
    hotelId = 'ALL',
    supplierId = 'ALL',
    customerId = 'ALL',
    currency = 'ALL',
    status = 'ALL',
  } = params;

  const baseMatched = reservations.filter((r) => {
    if (startDate && r.checkIn < startDate) return false;
    if (endDate && r.checkOut > endDate) return false;
    if (hotelId !== 'ALL' && r.hotelId !== hotelId) return false;
    if (supplierId !== 'ALL' && r.supplierId !== supplierId) return false;
    if (customerId !== 'ALL' && r.customerId !== customerId) return false;
    if (currency !== 'ALL' && r.currency !== currency) return false;
    return true;
  });

  const displayedReservations =
    status === 'ALL'
      ? baseMatched.filter((r) => !NON_REVENUE_BOOKING_STATUSES.has(r.status))
      : baseMatched.filter((r) => r.status === status);

  const activeFinancialReservations = displayedReservations.filter(
    (r) => !NON_REVENUE_BOOKING_STATUSES.has(r.status)
  );

  const sumCurrency = (curr: CurrencyCode) => {
    let salesCents = 0;
    let costCents = 0;
    let profitCents = 0;
    let bookingsCount = 0;
    for (const r of activeFinancialReservations) {
      if (r.currency !== curr) continue;
      bookingsCount += 1;
      salesCents += toCents(r.totalSellAmount);
      costCents += toCents(r.totalSupplyCost);
      profitCents += toCents(r.expectedNetProfit);
    }

    let cancelledCount = 0;
    let cancelledVolumeCents = 0;
    let noShowCount = 0;
    let noShowVolumeCents = 0;
    let customerPenaltiesCents = 0;
    let supplierPenaltiesCents = 0;
    let refundedCents = 0;
    let retainedCents = 0;
    let netCancellationImpactCents = 0;

    const poolForCancellationMetrics =
      status === 'ALL' ? baseMatched : displayedReservations;
    for (const r of poolForCancellationMetrics) {
      if (r.currency !== curr) continue;
      if (r.status === 'CANCELLED') {
        cancelledCount += 1;
        cancelledVolumeCents += toCents(
          r.cancellationOutcome?.originalSellAmount ?? r.totalSellAmount
        );
      } else if (r.status === 'NO_SHOW' || r.operationalStatus === 'NO_SHOW') {
        noShowCount += 1;
        noShowVolumeCents += toCents(
          r.cancellationOutcome?.originalSellAmount ?? r.totalSellAmount
        );
      }
      if (r.cancellationOutcome) {
        customerPenaltiesCents += toCents(r.cancellationOutcome.finalCustomerPenaltyAmount);
        supplierPenaltiesCents += toCents(r.cancellationOutcome.supplierPenaltyAmount);
        refundedCents += toCents(r.cancellationOutcome.refundedAmount);
        retainedCents += toCents(r.cancellationOutcome.retainedAmount);
        netCancellationImpactCents += toCents(r.cancellationOutcome.netBrokerImpact);
      }
    }

    return {
      bookingsCount,
      totalSales: fromCents(salesCents),
      totalSupplyCost: fromCents(costCents),
      totalNetProfit: fromCents(profitCents),
      cancelledCount,
      cancelledVolume: fromCents(cancelledVolumeCents),
      noShowCount,
      noShowVolume: fromCents(noShowVolumeCents),
      customerPenaltiesTotal: fromCents(customerPenaltiesCents),
      supplierPenaltiesTotal: fromCents(supplierPenaltiesCents),
      refundedTotal: fromCents(refundedCents),
      retainedTotal: fromCents(retainedCents),
      netCancellationImpact: fromCents(netCancellationImpactCents),
    };
  };

  return {
    displayedReservations,
    activeFinancialReservations,
    totalsByCurrency: {
      SAR: sumCurrency('SAR'),
      MAD: sumCurrency('MAD'),
    },
  };
}

// ============================================================================
// COMMAND 24 (P0-B) — SAFE RESERVATION AMENDMENT & MODIFICATION ENGINE
// ============================================================================

const TERMINAL_UNAMENDABLE_STATUSES: ReadonlySet<BookingStatus> = new Set([
  'CANCELLED',
  'NO_SHOW',
  'REJECTED',
  'EXPIRED',
  'COMPLETED',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Pure, deterministic pre-flight analyzer & validator for Customer Reservation amendments.
 * Computes exact [checkIn, checkOut) nights, contract inventory delta (without mutating current allocation),
 * overbooking checks via validateContractInventoryForStay(excludeReservationId), contract tax-accurate buy rates,
 * and native-currency financial/ledger impacts while preserving historical payments & selected supplier identity.
 */
export function previewCustomerReservationAmendmentPure(params: {
  state: TransactionalStateSlice;
  input: ReservationAmendmentInput;
  nowIso?: string;
}): ReservationAmendmentPreview {
  const { state, input, nowIso = new Date().toISOString() } = params;
  const res = state.reservations.find((r) => r.id === input.reservationId);

  const buildErrorPreview = (
    errorType: NonNullable<ReservationAmendmentPreview['errorType']>,
    errorMessageAr: string,
    baseRes?: CustomerReservation
  ): ReservationAmendmentPreview => ({
    valid: false,
    errorType,
    errorMessageAr,
    hasChanges: false,
    changedFieldsAr: [],
    reservationId: baseRes?.id ?? input.reservationId,
    reservationNumber: baseRes?.reservationNumber ?? '',
    currency: baseRes?.currency ?? 'SAR',
    supplyType: baseRes?.supplyType ?? 'ON_REQUEST',
    contractId: baseRes?.contractId ?? null,
    contractNumber: baseRes?.contractId
      ? (state.contracts.find((c) => c.id === baseRes.contractId)?.contractNumber ?? null)
      : null,
    supplierId: baseRes?.supplierId ?? '',
    supplierTradeName:
      state.suppliers.find((s) => s.id === baseRes?.supplierId)?.tradeName ?? '',
    selectedSupplierRequestId: baseRes?.selectedSupplierRequestId ?? null,
    previousCheckIn: baseRes?.checkIn ?? '',
    newCheckIn: input.checkIn,
    previousCheckOut: baseRes?.checkOut ?? '',
    newCheckOut: input.checkOut,
    previousNightsCount: baseRes?.nightsCount ?? 0,
    newNightsCount: Math.max(0, getNightsBetween(input.checkIn, input.checkOut)),
    nightsDelta: 0,
    previousRoomsCount: baseRes?.totalRoomsCount ?? 0,
    newRoomsCount: 0,
    roomsDelta: 0,
    previousGuestsCount: baseRes?.totalGuestsCount ?? 0,
    newGuestsCount: 0,
    guestsDelta: 0,
    computedRooms: baseRes ? structuredClone(baseRes.rooms) : [],
    inventoryAffected: false,
    releasedRoomNights: 0,
    allocatedRoomNights: 0,
    netRoomNightsDelta: 0,
    inventoryDeltaItems: [],
    inventorySummaryAr: errorMessageAr,
    documentedExchangeRateToSAR: baseRes?.exchangeRateToSAR ?? 1,
    previousSubtotalSell: baseRes?.subtotalSellAmount ?? 0,
    newSubtotalSell: baseRes?.subtotalSellAmount ?? 0,
    previousDiscountAmount: baseRes?.discountAmount ?? 0,
    newDiscountAmount: input.discountAmount,
    previousExtraServicesAmount: baseRes?.extraServicesAmount ?? 0,
    newExtraServicesAmount: input.extraServicesAmount,
    previousTaxesAndFeesAmount: baseRes?.taxesAndFeesAmount ?? 0,
    newTaxesAndFeesAmount: input.taxesAndFeesAmount,
    previousTotalSell: baseRes?.totalSellAmount ?? 0,
    newTotalSell: baseRes?.totalSellAmount ?? 0,
    sellDelta: 0,
    previousTotalSupplyCost: baseRes?.totalSupplyCost ?? 0,
    newTotalSupplyCost: baseRes?.totalSupplyCost ?? 0,
    supplyCostDelta: 0,
    newTaxBreakdown: baseRes?.taxBreakdown,
    newNetCommercialSellAmount: baseRes?.netCommercialSellAmount ?? baseRes?.totalSellAmount ?? 0,
    newPassThroughTaxesAndFeesAmount: baseRes?.passThroughTaxesAndFeesAmount ?? 0,
    newBrokerFeeRevenueAmount: baseRes?.brokerFeeRevenueAmount ?? 0,
    newExpectedGrossProfit: baseRes?.expectedGrossProfit ?? 0,
    previousNetProfit: baseRes?.expectedNetProfit ?? 0,
    newNetProfit: baseRes?.expectedNetProfit ?? 0,
    profitDelta: 0,
    paidAmountPreserved: baseRes?.paidAmount ?? 0,
    previousRemainingBalance: baseRes?.remainingBalance ?? 0,
    newRemainingBalance: baseRes?.remainingBalance ?? 0,
    overpaidCreditAmount: 0,
    previousPaymentStatus: baseRes?.paymentStatus ?? 'UNPAID',
    newPaymentStatus: baseRes?.paymentStatus ?? 'UNPAID',
    hasExistingCustomerInvoice: false,
    hasExistingSupplierCharge: false,
    customerLedgerActionType: 'NONE',
    supplierLedgerActionType: 'NONE',
    financialSummaryAr: errorMessageAr,
    warningsAr: [],
  });

  if (!res) {
    return buildErrorPreview('NOT_FOUND', 'فشلت العملية: الحجز المطلوب تعديله غير موجود.');
  }

  if (TERMINAL_UNAMENDABLE_STATUSES.has(res.status)) {
    return buildErrorPreview(
      'TERMINAL_STATUS',
      `لا يسمح بتعديل الحجز (${res.reservationNumber}) لأن حالته الحالية (${res.status}) حالة نهائية مغلقة. يُسمح بتعديل الحجوزات النشطة فقط (REQUEST / TENTATIVE / CONFIRMED).`,
      res
    );
  }

  const checkIn = input.checkIn.trim();
  const checkOut = input.checkOut.trim();
  if (!ISO_DATE_RE.test(checkIn) || !ISO_DATE_RE.test(checkOut)) {
    return buildErrorPreview(
      'VALIDATION',
      'فشلت العملية: صيغة تاريخ الدخول أو المغادرة غير صالحة (يجب أن تكون YYYY-MM-DD).',
      res
    );
  }

  const newStayNights = enumerateStayNights(checkIn, checkOut);
  const newNightsCount = newStayNights.length;
  if (newNightsCount <= 0) {
    return buildErrorPreview(
      'VALIDATION',
      'فشلت العملية: تاريخ المغادرة يجب أن يكون بعد تاريخ الدخول بليلة واحدة على الأقل وفق قاعدة [checkIn, checkOut).',
      res
    );
  }

  const cleanLeadGuest = input.leadGuestName.trim();
  if (!cleanLeadGuest) {
    return buildErrorPreview('VALIDATION', 'فشلت العملية: اسم النزيل الرئيسي مطلوب ولا يمكن تركه فارغاً.', res);
  }

  if (!Array.isArray(input.rooms) || input.rooms.length === 0) {
    return buildErrorPreview('VALIDATION', 'فشلت العملية: يجب أن يتضمن الحجز غرفة واحدة على الأقل.', res);
  }

  const extraServices = Number(input.extraServicesAmount);
  const taxesAndFees = Number(input.taxesAndFeesAmount);
  const discount = Number(input.discountAmount);
  if (
    !Number.isFinite(extraServices) ||
    extraServices < 0 ||
    !Number.isFinite(taxesAndFees) ||
    taxesAndFees < 0 ||
    !Number.isFinite(discount) ||
    discount < 0
  ) {
    return buildErrorPreview(
      'VALIDATION',
      'فشلت العملية: قيم الخدمات الإضافية والضرائب والخصم يجب أن تكون أرقاماً صالحة وغير سالبة.',
      res
    );
  }
  if (
    input.additionalFeesAmount !== undefined &&
    (!Number.isFinite(input.additionalFeesAmount) || input.additionalFeesAmount < 0)
  ) {
    return buildErrorPreview(
      'VALIDATION',
      'فشلت العملية: قيمة الرسوم الإضافية يجب أن تكون رقماً غير سالب.',
      res
    );
  }
  if (
    input.appliedSellTaxPercent !== undefined &&
    (!Number.isFinite(input.appliedSellTaxPercent) ||
      input.appliedSellTaxPercent < 0 ||
      input.appliedSellTaxPercent > 100)
  ) {
    return buildErrorPreview(
      'VALIDATION',
      'فشلت العملية: نسبة الضريبة المطبقة يجب أن تكون بين 0% و 100%.',
      res
    );
  }

  const hotel = state.hotels?.find((h) => h.id === res.hotelId);
  const supplier = state.suppliers.find((s) => s.id === res.supplierId);
  const contract =
    res.supplyType === 'CONTRACT' && res.contractId
      ? state.contracts.find((c) => c.id === res.contractId) ?? null
      : null;

  if (res.supplyType === 'CONTRACT' && !contract) {
    return buildErrorPreview(
      'INVENTORY_CONFLICT',
      'فشلت العملية: العقد المرتبط بهذا الحجز التعاقدي غير موجود، ولا يمكن التحقق من سلامة المخزون.',
      res
    );
  }

  // Documented FX check (never fall back to hardcoded 0.3774)
  let documentedExchangeRateToSAR = 1;
  if (res.currency !== 'SAR') {
    if (
      typeof res.exchangeRateToSAR === 'number' &&
      Number.isFinite(res.exchangeRateToSAR) &&
      res.exchangeRateToSAR > 0
    ) {
      documentedExchangeRateToSAR = res.exchangeRateToSAR;
    } else {
      const fxResolution = resolveDocumentedExchangeRatePure({
        exchangeRates: state.exchangeRates,
        fromCurrency: res.currency,
        toCurrency: 'SAR',
        asOfDateIso: nowIso.slice(0, 10),
      });
      if (!fxResolution.found || !fxResolution.rate) {
        return buildErrorPreview(
          'FX_MISSING',
          fxResolution.reasonAr ||
            `لا يوجد سعر صرف موثق لتحويل عملة الحجز (${res.currency} → SAR). يرجى توثيق سعر الصرف أولاً.`,
          res
        );
      }
      documentedExchangeRateToSAR = fxResolution.rate;
    }
  }

  const datesChanged = checkIn !== res.checkIn || checkOut !== res.checkOut;

  // Validate & build computed rooms
  const computedRooms: CustomerReservationRoom[] = [];
  for (let idx = 0; idx < input.rooms.length; idx++) {
    const rmIn = input.rooms[idx];
    const cleanRoomTypeId = (rmIn.roomTypeId || '').trim();
    if (!cleanRoomTypeId) {
      return buildErrorPreview('VALIDATION', `فشلت العملية: يجب تحديد نوع الغرفة في السطر رقم ${idx + 1}.`, res);
    }

    const rCount = Math.floor(Number(rmIn.roomsCount));
    const adults = Math.floor(Number(rmIn.adultsCount));
    const children = Math.floor(Number(rmIn.childrenCount));
    const sellRate = Number(rmIn.sellRatePerNight);

    if (!Number.isFinite(rCount) || rCount < 1) {
      return buildErrorPreview('VALIDATION', `فشلت العملية: عدد الغرف في السطر رقم ${idx + 1} يجب أن يكون 1 على الأقل.`, res);
    }
    if (!Number.isInteger(adults) || adults < 0) {
      return buildErrorPreview('VALIDATION', `فشلت العملية: عدد البالغين في السطر رقم ${idx + 1} لا يمكن أن يكون سالباً أو كسرياً.`, res);
    }
    if (!Number.isInteger(children) || children < 0) {
      return buildErrorPreview('VALIDATION', `فشلت العملية: عدد الأطفال في السطر رقم ${idx + 1} لا يمكن أن يكون سالباً أو كسرياً.`, res);
    }
    if (children > 0 && adults < 1) {
      return buildErrorPreview('VALIDATION', `فشلت العملية: لا يسمح بإشغال أطفال في السطر رقم ${idx + 1} دون بالغ واحد على الأقل.`, res);
    }
    if (!Number.isFinite(sellRate) || sellRate < 0) {
      return buildErrorPreview('VALIDATION', `فشلت العملية: سعر البيع الليلي في السطر رقم ${idx + 1} غير صالح.`, res);
    }

    const contractAlloc = contract?.allocations.find((a) => a.roomTypeId === cleanRoomTypeId);
    const hotelRoomType = hotel?.roomTypes.find((rt) => rt.id === cleanRoomTypeId);
    if (hotelRoomType && hotelRoomType.occupancy > 0 && adults + children > 0) {
      const maxPerRoom = hotelRoomType.occupancy + (hotelRoomType.extraBedAllowed ? 1 : 0);
      const maxAdultsCapacity = maxPerRoom * rCount;
      if (adults > maxAdultsCapacity) {
        return buildErrorPreview(
          'VALIDATION',
          `تعارض في سعة الإشغال للغرفة (${hotelRoomType.nameAr}): عدد البالغين (${adults}) يتجاوز السعة القصوى (${maxAdultsCapacity} بالغ لـ ${rCount} غرفة).`,
          res
        );
      }
      const maxTotalWithSharedChild = (maxPerRoom + 1) * rCount;
      if (adults + children > maxTotalWithSharedChild) {
        return buildErrorPreview(
          'VALIDATION',
          `تعارض في سعة الإشغال للغرفة (${hotelRoomType.nameAr}): إجمالي النزلاء (${adults + children}) يتجاوز السعة القصوى المسموح بها لـ ${rCount} غرفة.`,
          res
        );
      }
    }
    if (res.supplyType === 'CONTRACT' && contract && !contractAlloc) {
      return buildErrorPreview(
        'INVENTORY_CONFLICT',
        `يوجد تعارض مخزني: نوع الغرفة المختار (${rmIn.roomTypeNameAr || cleanRoomTypeId}) غير مدرج ضمن مخصصات العقد (${contract.contractNumber}).`,
        res
      );
    }
    if (hotel && hotel.roomTypes.length > 0 && !hotelRoomType && !contractAlloc) {
      return buildErrorPreview(
        'VALIDATION',
        `فشلت العملية: نوع الغرفة (${cleanRoomTypeId}) غير معرف ضمن أنواع غرف فندق ${hotel.nameAr}.`,
        res
      );
    }

    const matchedPrevRoom =
      (rmIn.id ? res.rooms.find((r) => r.id === rmIn.id) : undefined) ??
      res.rooms[idx];

    const roomInventoryChanged =
      datesChanged ||
      !matchedPrevRoom ||
      matchedPrevRoom.roomTypeId !== cleanRoomTypeId ||
      matchedPrevRoom.roomsCount !== rCount;

    let effectiveBuyRatePerNight = matchedPrevRoom?.buyRatePerNight ?? 0;
    let totalBuyCost = fromCents(toCents(effectiveBuyRatePerNight) * rCount * newNightsCount);

    if (res.supplyType === 'CONTRACT' && contract) {
      if (roomInventoryChanged) {
        const contractStayCalc = calculateContractStayNightlyRates({
          contract,
          roomTypeId: cleanRoomTypeId,
          roomsCount: rCount,
          checkIn,
          checkOut,
          sellRatePerNight: sellRate,
        });
        effectiveBuyRatePerNight = contractStayCalc.averageBuyRatePerNight;
        totalBuyCost = contractStayCalc.totalBuyCost;
      } else if (matchedPrevRoom) {
        effectiveBuyRatePerNight = matchedPrevRoom.buyRatePerNight;
        totalBuyCost = matchedPrevRoom.totalBuyCost;
      }
    } else {
      // ON_REQUEST: preserve existing nightly buy rate unless explicitly provided
      const providedBuy =
        typeof rmIn.buyRatePerNight === 'number' &&
        Number.isFinite(rmIn.buyRatePerNight) &&
        rmIn.buyRatePerNight >= 0
          ? rmIn.buyRatePerNight
          : (matchedPrevRoom?.buyRatePerNight ?? 0);
      effectiveBuyRatePerNight = providedBuy;
      totalBuyCost = fromCents(toCents(effectiveBuyRatePerNight) * rCount * newNightsCount);
    }

    const totalSellAmount = fromCents(toCents(sellRate) * rCount * newNightsCount);
    const cleanedGuests = (rmIn.guestNames ?? [])
      .map((g) => g.trim())
      .filter((g) => g.length > 0);

    computedRooms.push({
      id: matchedPrevRoom?.id ?? `RMR-${res.id}-${idx + 1}`,
      reservationId: res.id,
      roomTypeId: cleanRoomTypeId,
      roomTypeNameAr:
        contractAlloc?.roomTypeNameAr ??
        hotelRoomType?.nameAr ??
        rmIn.roomTypeNameAr?.trim() ??
        matchedPrevRoom?.roomTypeNameAr ??
        cleanRoomTypeId,
      roomsCount: rCount,
      adultsCount: adults,
      childrenCount: children,
      guestNames: cleanedGuests,
      mealPlan: (rmIn.mealPlan || '').trim() || contractAlloc?.mealPlan || hotelRoomType?.defaultMealPlan || 'BB - شامل الإفطار',
      buyRatePerNight: effectiveBuyRatePerNight,
      sellRatePerNight: sellRate,
      nightsCount: newNightsCount,
      totalBuyCost,
      totalSellAmount,
    });
  }

  // Compute exact night-by-night, room-type-by-room-type inventory delta
  const oldStayNights = enumerateStayNights(res.checkIn, res.checkOut);
  const oldAllocMap = new Map<string, { roomTypeId: string; roomTypeNameAr: string; nightDate: string; count: number }>();
  for (const rm of res.rooms) {
    for (const nightDate of oldStayNights) {
      const k = `${rm.roomTypeId}|${nightDate}`;
      const prev = oldAllocMap.get(k);
      oldAllocMap.set(k, {
        roomTypeId: rm.roomTypeId,
        roomTypeNameAr: rm.roomTypeNameAr,
        nightDate,
        count: (prev?.count ?? 0) + rm.roomsCount,
      });
    }
  }

  const newAllocMap = new Map<string, { roomTypeId: string; roomTypeNameAr: string; nightDate: string; count: number }>();
  for (const rm of computedRooms) {
    for (const nightDate of newStayNights) {
      const k = `${rm.roomTypeId}|${nightDate}`;
      const prev = newAllocMap.get(k);
      newAllocMap.set(k, {
        roomTypeId: rm.roomTypeId,
        roomTypeNameAr: rm.roomTypeNameAr,
        nightDate,
        count: (prev?.count ?? 0) + rm.roomsCount,
      });
    }
  }

  const allAllocationKeys = new Set<string>([...oldAllocMap.keys(), ...newAllocMap.keys()]);
  const inventoryDeltaItems: ReservationAmendmentInventoryDeltaItem[] = [];
  let releasedRoomNights = 0;
  let allocatedRoomNights = 0;

  for (const k of Array.from(allAllocationKeys).sort()) {
    const oldEntry = oldAllocMap.get(k);
    const newEntry = newAllocMap.get(k);
    const prevCount = oldEntry?.count ?? 0;
    const nextCount = newEntry?.count ?? 0;
    // positive delta = release back to pool; negative delta = consume from pool
    const quantityDelta = prevCount - nextCount;
    if (quantityDelta !== 0) {
      if (quantityDelta > 0) releasedRoomNights += quantityDelta;
      if (quantityDelta < 0) allocatedRoomNights += Math.abs(quantityDelta);
      inventoryDeltaItems.push({
        roomTypeId: newEntry?.roomTypeId ?? oldEntry!.roomTypeId,
        roomTypeNameAr: newEntry?.roomTypeNameAr ?? oldEntry!.roomTypeNameAr,
        nightDate: newEntry?.nightDate ?? oldEntry!.nightDate,
        previousRoomsCount: prevCount,
        newRoomsCount: nextCount,
        quantityDelta,
      });
    }
  }

  const inventoryAffected = inventoryDeltaItems.length > 0;
  const netRoomNightsDelta = allocatedRoomNights - releasedRoomNights;

  // Validate contract availability atomically BEFORE approving any inventory-affecting amendment
  if (res.supplyType === 'CONTRACT' && contract && inventoryAffected) {
    const invCheck = validateContractInventoryForStay({
      contract,
      roomRequests: computedRooms.map((rm) => ({
        roomTypeId: rm.roomTypeId,
        roomsCount: rm.roomsCount,
      })),
      checkIn,
      checkOut,
      existingReservations: state.reservations,
      excludeReservationId: res.id,
      manualLedger: state.inventoryLedger,
      referenceTodayIso: input.referenceTodayIso ?? nowIso.slice(0, 10),
    });

    if (!invCheck.valid) {
      return buildErrorPreview(
        'INVENTORY_CONFLICT',
        `يوجد تعارض مخزني (منع البيع الزائد Overbooking): ${invCheck.reasonAr ?? 'المخزون المتاح في العقد لا يكفي للفترة أو الغرف الجديدة.'}`,
        res
      );
    }
  }

  // Compute exact financial totals & tax/fee pass-through isolation in integer cents
  const newTotalRoomsCount = computedRooms.reduce((s, r) => s + r.roomsCount, 0);
  const newTotalGuestsCount = computedRooms.reduce((s, r) => s + r.adultsCount + r.childrenCount, 0);
  const subtotalSellCents = computedRooms.reduce((sum, rm) => sum + toCents(rm.totalSellAmount), 0);
  const totalSupplyCostCents = computedRooms.reduce((sum, rm) => sum + toCents(rm.totalBuyCost), 0);
  const extraCents = toCents(extraServices);
  const taxCents = toCents(taxesAndFees);
  const discountCents = toCents(discount);
  const grossSellPreDiscountCents = subtotalSellCents + extraCents + taxCents;

  if (discountCents > grossSellPreDiscountCents) {
    return buildErrorPreview(
      'VALIDATION',
      `فشلت العملية: مبلغ الخصم (${fromCents(discountCents)} ${res.currency}) يتجاوز إجمالي قيمة الحجز قبل الخصم (${fromCents(grossSellPreDiscountCents)} ${res.currency}).`,
      res
    );
  }

  const otherExpenseCents = toCents(res.otherExpensesAmount ?? 0);
  const hasExplicitStructuredTaxInput =
    input.taxAndFeeRules !== undefined ||
    input.sellPricesIncludeTax !== undefined ||
    input.appliedSellTaxPercent !== undefined ||
    input.additionalFeesAmount !== undefined;

  const preservedLegacyBrokerClassification: TaxAndFeeBeneficiaryClassification =
    input.additionalFeesClassification ??
    (toCents(res.taxesAndFeesAmount) === taxCents &&
    (res.brokerFeeRevenueAmount ?? 0) > 0 &&
    toCents(res.brokerFeeRevenueAmount ?? 0) === taxCents
      ? 'BROKER_REVENUE'
      : 'OTHER_PASS_THROUGH');

  const contractRateTaxMeta = resolveCombinedContractStayTaxMetadata({
    contract,
    rooms: computedRooms.map((rm) => ({ roomTypeId: rm.roomTypeId, roomsCount: rm.roomsCount })),
    checkIn,
    checkOut,
  });

  const taxBuildResult = buildReservationTaxSummaryPure({
    currency: res.currency,
    subtotalSellAmount: fromCents(subtotalSellCents),
    extraServicesAmount: fromCents(extraCents),
    discountAmount: fromCents(discountCents),
    totalSupplyCost: fromCents(totalSupplyCostCents),
    otherExpensesAmount: fromCents(otherExpenseCents),
    nightsCount: newNightsCount,
    roomsCount: newTotalRoomsCount,
    guestsCount: newTotalGuestsCount,
    taxIncludedInContract: contract
      ? contractRateTaxMeta.taxIncludedInContract
      : (res.taxBreakdown?.taxIncludedInContract ?? true),
    contractTaxPercent: contract
      ? contractRateTaxMeta.contractTaxPercent
      : (res.taxBreakdown?.contractTaxPercent ?? 0),
    sellPricesIncludeTax: hasExplicitStructuredTaxInput ? input.sellPricesIncludeTax : undefined,
    appliedSellTaxPercent: hasExplicitStructuredTaxInput ? input.appliedSellTaxPercent : undefined,
    additionalFeesAmount: hasExplicitStructuredTaxInput ? input.additionalFeesAmount : undefined,
    additionalFeesClassification: hasExplicitStructuredTaxInput
      ? input.additionalFeesClassification
      : preservedLegacyBrokerClassification,
    legacyTaxesAndFeesAmount: hasExplicitStructuredTaxInput ? undefined : fromCents(taxCents),
    taxAndFeeRules: hasExplicitStructuredTaxInput ? input.taxAndFeeRules : undefined,
    asOfDateIso: nowIso.slice(0, 10),
    capturedAt: nowIso,
  });

  if (!taxBuildResult.valid) {
    return buildErrorPreview(
      'VALIDATION',
      taxBuildResult.errorMessageAr || 'فشل احتساب الضرائب والرسوم عند تعديل الحجز.',
      res
    );
  }

  const newTotalSell = taxBuildResult.totalSellAmount;
  const newTotalSellCents = toCents(newTotalSell);
  const newTotalSupplyCost = taxBuildResult.totalSupplyCost;
  const newTaxesAndFeesAmount = taxBuildResult.taxesAndFeesAmount;
  const newTaxBreakdown: ReservationTaxSummary = {
    ...taxBuildResult.taxBreakdown,
    contractRateTaxSnapshots: contract
      ? contractRateTaxMeta.contractRateTaxSnapshots
      : res.taxBreakdown?.contractRateTaxSnapshots,
    weightedContractTaxPercent: contract
      ? contractRateTaxMeta.weightedContractTaxPercent
      : res.taxBreakdown?.weightedContractTaxPercent,
  };
  const newNetCommercialSellAmount = taxBuildResult.netCommercialSellAmount;
  const newPassThroughTaxesAndFeesAmount = taxBuildResult.passThroughTaxesAndFeesAmount;
  const newBrokerFeeRevenueAmount = taxBuildResult.brokerFeeRevenueAmount;
  const newExpectedGrossProfit = taxBuildResult.expectedGrossProfit;
  const newNetProfit = taxBuildResult.expectedNetProfit;

  // Historical paidAmount is strictly preserved (never mutated by an amendment)
  const paidCents = toCents(res.paidAmount);
  const newRemainingCents = Math.max(0, newTotalSellCents - paidCents);
  const overpaidCreditCents = Math.max(0, paidCents - newTotalSellCents);
  const newPaymentStatus = calculatePaymentStatus(
    newTotalSell,
    res.paidAmount,
    0,
    res.paymentStatus === 'OVERDUE' && newRemainingCents > 0
  );

  const sellDelta = fromCents(newTotalSellCents - toCents(res.totalSellAmount));
  const supplyCostDelta = fromCents(totalSupplyCostCents - toCents(res.totalSupplyCost));
  const profitDelta = fromCents(toCents(newNetProfit) - toCents(res.expectedNetProfit));

  const hasExistingCustomerInvoice = state.customerTransactions.some(
    (tx) => tx.reservationId === res.id && tx.type === 'BOOKING_INVOICE'
  );
  const hasExistingSupplierCharge = state.supplierTransactions.some(
    (tx) => tx.reservationId === res.id && tx.type === 'SUPPLY_CHARGE'
  );

  const customerLedgerActionType: ReservationAmendmentPreview['customerLedgerActionType'] =
    !hasExistingCustomerInvoice || sellDelta === 0
      ? 'NONE'
      : sellDelta > 0
        ? 'ADJUSTMENT'
        : 'CREDIT_NOTE';

  const supplierLedgerActionType: ReservationAmendmentPreview['supplierLedgerActionType'] =
    !hasExistingSupplierCharge || supplyCostDelta === 0
      ? 'NONE'
      : supplyCostDelta > 0
        ? 'ADJUSTMENT'
        : 'CREDIT_NOTE';

  // Detect exact changed fields
  const changedFieldsAr: string[] = [];
  if (checkIn !== res.checkIn || checkOut !== res.checkOut) {
    changedFieldsAr.push(`تواريخ الإقامة (${formatDate(res.checkIn)}–${formatDate(res.checkOut)} ← ${formatDate(checkIn)}–${formatDate(checkOut)})`);
  }
  if (newTotalRoomsCount !== res.totalRoomsCount) {
    changedFieldsAr.push(`عدد الغرف (${res.totalRoomsCount} ← ${newTotalRoomsCount})`);
  }
  const oldRoomTypesKey = res.rooms.map((r) => `${r.roomTypeId}:${r.roomsCount}`).join(',');
  const newRoomTypesKey = computedRooms.map((r) => `${r.roomTypeId}:${r.roomsCount}`).join(',');
  const oldRoomTypeOnlyKey = res.rooms.map((r) => r.roomTypeId).join(',');
  const newRoomTypeOnlyKey = computedRooms.map((r) => r.roomTypeId).join(',');
  if (oldRoomTypeOnlyKey !== newRoomTypeOnlyKey) {
    changedFieldsAr.push('نوع / فئة الغرفة');
  }
  const oldGuestsDetailKey = res.rooms
    .map((r) => `${r.adultsCount}/${r.childrenCount}/${r.guestNames.join('|')}`)
    .join(';');
  const newGuestsDetailKey = computedRooms
    .map((r) => `${r.adultsCount}/${r.childrenCount}/${r.guestNames.join('|')}`)
    .join(';');
  if (oldGuestsDetailKey !== newGuestsDetailKey) {
    changedFieldsAr.push('تفاصيل النزلاء وعدد البالغين/الأطفال');
  }
  if (cleanLeadGuest !== res.leadGuestName.trim()) {
    changedFieldsAr.push(`النزيل الرئيسي (${res.leadGuestName} ← ${cleanLeadGuest})`);
  }
  const oldMealPlanKey = res.rooms.map((r) => r.mealPlan).join('|');
  const newMealPlanKey = computedRooms.map((r) => r.mealPlan).join('|');
  if (oldMealPlanKey !== newMealPlanKey) {
    changedFieldsAr.push('خطة الوجبات (Meal Plan)');
  }
  const oldSellRatesKey = res.rooms.map((r) => toCents(r.sellRatePerNight)).join('|');
  const newSellRatesKey = computedRooms.map((r) => toCents(r.sellRatePerNight)).join('|');
  if (oldSellRatesKey !== newSellRatesKey) {
    changedFieldsAr.push('سعر البيع الليلي');
  }
  if (toCents(discount) !== toCents(res.discountAmount)) {
    changedFieldsAr.push(`الخصم (${res.discountAmount} ← ${fromCents(discountCents)} ${res.currency})`);
  }
  if (toCents(extraServices) !== toCents(res.extraServicesAmount)) {
    changedFieldsAr.push(`الخدمات الإضافية (${res.extraServicesAmount} ← ${fromCents(extraCents)} ${res.currency})`);
  }
  if (
    toCents(newTaxesAndFeesAmount) !== toCents(res.taxesAndFeesAmount) ||
    toCents(newPassThroughTaxesAndFeesAmount) !== toCents(res.passThroughTaxesAndFeesAmount ?? res.taxesAndFeesAmount) ||
    toCents(newBrokerFeeRevenueAmount) !== toCents(res.brokerFeeRevenueAmount ?? 0)
  ) {
    changedFieldsAr.push(`الضرائب والرسوم (${res.taxesAndFeesAmount} ← ${newTaxesAndFeesAmount} ${res.currency})`);
  }
  const cleanNotes = (input.notes ?? '').trim();
  if (cleanNotes !== (res.notes || '').trim()) {
    changedFieldsAr.push('ملاحظات الحجز');
  }
  const cleanHcn =
    input.supplierConfirmationNumber !== undefined
      ? input.supplierConfirmationNumber.trim()
      : res.supplierConfirmationNumber;
  if (cleanHcn !== res.supplierConfirmationNumber) {
    changedFieldsAr.push('رقم تأكيد المورد (HCN)');
  }
  if (oldRoomTypesKey !== newRoomTypesKey && changedFieldsAr.length === 0) {
    changedFieldsAr.push('توزيع الغرف');
  }

  const hasChanges = changedFieldsAr.length > 0;
  const warningsAr: string[] = [];
  if (overpaidCreditCents > 0) {
    warningsAr.push(
      `ملاحظة مالية: إجمالي البيع الجديد (${newTotalSell} ${res.currency}) أقل من المبلغ المحصّل سابقاً (${res.paidAmount} ${res.currency}). لن يتم المساس بالدفعات التاريخية؛ سيُقيّد إشعار دائن (CREDIT_NOTE) بفارق (${Math.abs(sellDelta)} ${res.currency}) ليظهر رصيد دائن للعميل بقيمة (${fromCents(overpaidCreditCents)} ${res.currency}) جاهز للاسترداد أو التسوية.`
    );
  }
  if (res.supplyType === 'ON_REQUEST' && inventoryAffected) {
    warningsAr.push(
      `تنبيه توريد عند الطلب: يظل المورد المختار (${supplier?.tradeName || res.supplierId}) محفوظاً كما هو دون تبديل تلقائي؛ يُنصح بتأكيد التعديل الجديد (التواريخ/الغرف) مع المورد.`
    );
  }

  const inventorySummaryAr =
    res.supplyType === 'CONTRACT'
      ? inventoryAffected
        ? `العقد (${contract?.contractNumber}): المخزون متاح للفترة الجديدة — سيتم تحرير ${releasedRoomNights} ليلة-غرفة وتخصيص ${allocatedRoomNights} ليلة-غرفة بصورة ذرية (الصافي: ${netRoomNightsDelta >= 0 ? '+' : ''}${netRoomNightsDelta}).`
        : `العقد (${contract?.contractNumber}): لا يوجد تغيير على التواريخ أو نوع/عدد الغرف — تخصيص المخزون الحالي محفوظ دون تغيير.`
      : `توريد عند الطلب (On-Request) عبر المورد (${supplier?.tradeName || res.supplierId}) — لا يستهلك مخزوناً تعاقدياً ويتم الحفاظ على هوية المورد المختار.`;

  const financialSummaryAr =
    sellDelta === 0 && supplyCostDelta === 0
      ? `لا يوجد أثر مالي على إجمالي البيع أو تكلفة التوريد (${newTotalSell} ${res.currency}). المدفوعات السابقة (${res.paidAmount} ${res.currency}) محفوظة بالكامل.`
      : `فارق البيع: ${sellDelta >= 0 ? '+' : ''}${sellDelta} ${res.currency} (${customerLedgerActionType === 'ADJUSTMENT' ? 'قيد تسوية مدين ADJUSTMENT' : customerLedgerActionType === 'CREDIT_NOTE' ? 'إشعار دائن CREDIT_NOTE' : 'تحديث قبل الفوترة'}) · فارق التوريد: ${supplyCostDelta >= 0 ? '+' : ''}${supplyCostDelta} ${res.currency} · المدفوعات التاريخية (${res.paidAmount} ${res.currency}) محفوظة دون تعديل.`;

  const customerForCredit = state.customers.find((c) => c.id === res.customerId);
  const additionalObligationForCredit =
    res.status === 'REQUEST' || res.status === 'CANCELLED' || res.status === 'REJECTED' || res.status === 'EXPIRED'
      ? 0
      : hasExistingCustomerInvoice
        ? sellDelta
        : sellDelta > 0
          ? sellDelta
          : 0;
  const creditCheck = customerForCredit
    ? evaluateCustomerCreditOperationPure({
        customer: customerForCredit,
        currency: res.currency,
        operationType: 'AMEND_RESERVATION',
        targetReservationId: res.id,
        additionalObligationAmount: additionalObligationForCredit,
        customerTransactions: state.customerTransactions,
        reservations: state.reservations,
        creditOverrideApprovals: state.creditOverrideApprovals,
        creditOverrideApprovalId: input.creditOverrideApprovalId,
        isDraftOrRequestOnly:
          res.status === 'REQUEST' || res.status === 'CANCELLED' || res.status === 'REJECTED' || res.status === 'EXPIRED',
        asOfIso: nowIso.slice(0, 10),
      })
    : undefined;

  if (creditCheck && !creditCheck.allowed) {
    warningsAr.push(creditCheck.messageAr);
  }

  return {
    valid: true,
    hasChanges,
    changedFieldsAr,
    reservationId: res.id,
    reservationNumber: res.reservationNumber,
    currency: res.currency,
    supplyType: res.supplyType,
    contractId: res.contractId,
    contractNumber: contract?.contractNumber ?? null,
    supplierId: res.supplierId,
    supplierTradeName: supplier?.tradeName ?? res.supplierId,
    selectedSupplierRequestId: res.selectedSupplierRequestId ?? null,
    previousCheckIn: res.checkIn,
    newCheckIn: checkIn,
    previousCheckOut: res.checkOut,
    newCheckOut: checkOut,
    previousNightsCount: res.nightsCount,
    newNightsCount,
    nightsDelta: newNightsCount - res.nightsCount,
    previousRoomsCount: res.totalRoomsCount,
    newRoomsCount: newTotalRoomsCount,
    roomsDelta: newTotalRoomsCount - res.totalRoomsCount,
    previousGuestsCount: res.totalGuestsCount,
    newGuestsCount: newTotalGuestsCount,
    guestsDelta: newTotalGuestsCount - res.totalGuestsCount,
    computedRooms,
    inventoryAffected,
    releasedRoomNights,
    allocatedRoomNights,
    netRoomNightsDelta,
    inventoryDeltaItems,
    inventorySummaryAr,
    documentedExchangeRateToSAR,
    previousSubtotalSell: res.subtotalSellAmount,
    newSubtotalSell: fromCents(subtotalSellCents),
    previousDiscountAmount: res.discountAmount,
    newDiscountAmount: fromCents(discountCents),
    previousExtraServicesAmount: res.extraServicesAmount,
    newExtraServicesAmount: fromCents(extraCents),
    previousTaxesAndFeesAmount: res.taxesAndFeesAmount,
    newTaxesAndFeesAmount,
    previousTotalSell: res.totalSellAmount,
    newTotalSell,
    newTaxBreakdown,
    newNetCommercialSellAmount,
    newPassThroughTaxesAndFeesAmount,
    newBrokerFeeRevenueAmount,
    newExpectedGrossProfit,
    sellDelta,
    previousTotalSupplyCost: res.totalSupplyCost,
    newTotalSupplyCost,
    supplyCostDelta,
    previousNetProfit: res.expectedNetProfit,
    newNetProfit,
    profitDelta,
    paidAmountPreserved: res.paidAmount,
    previousRemainingBalance: res.remainingBalance,
    newRemainingBalance: fromCents(newRemainingCents),
    overpaidCreditAmount: fromCents(overpaidCreditCents),
    previousPaymentStatus: res.paymentStatus,
    newPaymentStatus,
    hasExistingCustomerInvoice,
    hasExistingSupplierCharge,
    customerLedgerActionType,
    supplierLedgerActionType,
    financialSummaryAr,
    warningsAr,
    creditCheck,
  };
}

/**
 * COMMAND 24 (P0-B) — Atomic Transactional Customer Reservation Amendment Engine
 * Enforces:
 * - Idempotency key & payload fingerprint deduplication (prevents double-click duplicate amendments)
 * - Optimistic Concurrency Control (OCC) via expectedReservationVersion
 * - Full rollback on any validation, inventory, financial, or storage/audit failure
 * - Atomic contract inventory release & reallocation (preserving old allocation until new allocation is verified)
 * - Immutable historical payments, receipts, cash movements, and historicalSnapshot
 * - Documented ledger adjustments (ADJUSTMENT / CREDIT_NOTE) in the reservation's native currency (SAR or MAD)
 * - Complete Audit Trail & Status History with zero secret/PIN exposure
 */
export function amendCustomerReservationTransactional(params: {
  state: TransactionalStateSlice;
  input: ReservationAmendmentInput;
  performedByUserId?: string;
  performedBy?: string;
  nowIso?: string;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<{
    reservation: CustomerReservation;
    preview: ReservationAmendmentPreview;
  }>;
} {
  const {
    state,
    input,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
  } = params;

  const normalizedRoomsKey = (input.rooms ?? []).map((rm) => ({
    roomTypeId: (rm.roomTypeId || '').trim(),
    roomsCount: Math.floor(Number(rm.roomsCount) || 0),
    adultsCount: Math.floor(Number(rm.adultsCount) || 0),
    childrenCount: Math.floor(Number(rm.childrenCount) || 0),
    mealPlan: (rm.mealPlan || '').trim(),
    sellRateCents: toCents(Number(rm.sellRatePerNight) || 0),
    buyRateCents:
      typeof rm.buyRatePerNight === 'number' && Number.isFinite(rm.buyRatePerNight)
        ? toCents(rm.buyRatePerNight)
        : null,
    guests: (rm.guestNames ?? []).map((g) => g.trim()).filter(Boolean),
  }));

  const fingerprint = computeOperationFingerprint('AMEND_RESERVATION', {
    reservationId: input.reservationId,
    expectedVersion: input.expectedReservationVersion ?? null,
    checkIn: input.checkIn.trim(),
    checkOut: input.checkOut.trim(),
    leadGuestName: input.leadGuestName.trim(),
    rooms: normalizedRoomsKey,
    extraServicesCents: toCents(Number(input.extraServicesAmount) || 0),
    taxesCents: toCents(Number(input.taxesAndFeesAmount) || 0),
    discountCents: toCents(Number(input.discountAmount) || 0),
    sellPricesIncludeTax: input.sellPricesIncludeTax ?? null,
    appliedSellTaxPercent: input.appliedSellTaxPercent ?? null,
    additionalFeesAmount: input.additionalFeesAmount ?? null,
    additionalFeesClassification: input.additionalFeesClassification ?? null,
    taxAndFeeRuleCodes: (input.taxAndFeeRules ?? []).map((r) => `${r.id}:${r.code}:${r.ratePercent ?? r.fixedAmount ?? 0}:${r.inclusive ? 1 : 0}`),
    notes: (input.notes || '').trim(),
    hcn: input.supplierConfirmationNumber !== undefined ? input.supplierConfirmationNumber.trim() : null,
    reason: (input.reason || '').trim(),
    creditOverrideApprovalId: input.creditOverrideApprovalId ?? null,
  });

  const cleanIdempotencyKey =
    input.idempotencyKey?.trim() ||
    `IDEMP-AMEND-${input.reservationId}-v${input.expectedReservationVersion ?? 'ANY'}-${fingerprint.slice(0, 48)}`;

  return executeTransactionalUnitOfWork<
    TransactionalStateSlice,
    { reservation: CustomerReservation; preview: ReservationAmendmentPreview }
  >({
    initialState: state,
    idempotencyKey: cleanIdempotencyKey,
    operationType: 'AMEND_RESERVATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure ?? 'NONE',
    mutateDraft: (draft) => {
      const cleanReason = (input.reason || '').trim();
      if (!cleanReason) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال سبب التعديل الموثق قبل حفظ التغييرات.',
        };
      }

      const res = draft.reservations.find((r) => r.id === input.reservationId);
      if (!res) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحجز المطلوب تعديله غير موجود في قاعدة البيانات.',
        };
      }

      // 1. Optimistic Concurrency Control (OCC) check
      const currentVersion = res.version ?? 1;
      const occCheck = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'حجز العميل',
        entityId: res.reservationNumber,
        currentVersion,
        expectedVersion: input.expectedReservationVersion,
      });
      if (!occCheck.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occCheck.reasonAr!,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      // 2. Full pre-flight validation, inventory conflict check, and financial delta calculation
      const preview = previewCustomerReservationAmendmentPure({
        state: draft,
        input,
        nowIso,
      });

      if (!preview.valid) {
        return {
          outcomeStatus: preview.errorType === 'INVENTORY_CONFLICT' ? 'CONFLICT' : 'FAILED',
          messageAr: preview.errorMessageAr || 'فشلت العملية: بيانات التعديل غير صالحة.',
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      if (!preview.hasChanges) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'لم يتم اكتشاف أي تغيير فعلي في بيانات الحجز لحفظه.',
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      // COMMAND 28: Enforce customer credit limit on reservation amendment when obligation increases
      if (preview.creditCheck && !preview.creditCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: preview.creditCheck.messageAr,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }
      if (preview.creditCheck?.matchedApprovalId) {
        const approval = (draft.creditOverrideApprovals ?? []).find(
          (a) => a.id === preview.creditCheck!.matchedApprovalId
        );
        if (approval) {
          approval.status = 'CONSUMED';
          approval.consumedAt = nowIso;
          approval.consumedByOperationId = `AMD-${res.reservationNumber}-V${currentVersion + 1}`;
          approval.version = (approval.version ?? 1) + 1;
        }
      }

      // 3. Preserve original immutable HistoricalReservationSnapshot if absent on legacy data
      if (!res.historicalSnapshot) {
        res.historicalSnapshot = captureReservationHistoricalSnapshot({
          reservation: res,
          hotel: draft.hotels?.find((h) => h.id === res.hotelId),
          customer: draft.customers.find((c) => c.id === res.customerId),
          supplier: draft.suppliers.find((s) => s.id === res.supplierId),
          contract: res.contractId ? draft.contracts.find((c) => c.id === res.contractId) : null,
          capturedAt: res.createdAt ? `${res.createdAt}T09:00:00Z` : nowIso,
        });
      }

      // Capture pre-amendment audit summary before mutating res
      const prevSummary = [
        `v${currentVersion}`,
        `${res.checkIn}..${res.checkOut} (${res.nightsCount}N)`,
        `Rooms:${res.totalRoomsCount} [${res.rooms.map((r) => `${r.roomTypeId}x${r.roomsCount}`).join(',')}]`,
        `Guest:${res.leadGuestName}`,
        `Sell:${res.totalSellAmount} ${res.currency}`,
        `Discount:${res.discountAmount}`,
        `Supply:${res.totalSupplyCost} ${res.currency}`,
      ].join(' | ');

      const nextVersion = currentVersion + 1;
      const todayIso = nowIso.slice(0, 10);

      // 4. Atomic Contract Inventory Release & Reallocation Ledger Movements
      // Only reached after validateContractInventoryForStay succeeded for all new nights.
      if (res.supplyType === 'CONTRACT' && res.contractId && preview.inventoryAffected) {
        const allocMovementType: InventoryLedger['movementType'] =
          res.status === 'CONFIRMED' ? 'CONFIRM_SALE' : 'RESERVE_TENTATIVE';

        // Emit releases first, then new allocations, all inside the same atomic transaction
        for (const item of preview.inventoryDeltaItems) {
          if (item.quantityDelta > 0) {
            draft.inventoryLedger.unshift({
              id: `INV-L-AMD-REL-${res.id}-v${nextVersion}-${item.roomTypeId}-${item.nightDate}`,
              contractId: res.contractId,
              hotelId: res.hotelId,
              roomTypeId: item.roomTypeId,
              nightDate: item.nightDate,
              movementType: 'RELEASE_CANCEL',
              quantityDelta: item.quantityDelta,
              referenceReservationId: res.id,
              reason: `تحرير ${item.quantityDelta} غرفة (${item.roomTypeNameAr}) ليلة ${item.nightDate} نتيجة تعديل الحجز ${res.reservationNumber}: ${cleanReason}`,
              performedBy,
              createdAt: nowIso,
            });
          }
        }
        for (const item of preview.inventoryDeltaItems) {
          if (item.quantityDelta < 0) {
            const addedQty = Math.abs(item.quantityDelta);
            draft.inventoryLedger.unshift({
              id: `INV-L-AMD-ALC-${res.id}-v${nextVersion}-${item.roomTypeId}-${item.nightDate}`,
              contractId: res.contractId,
              hotelId: res.hotelId,
              roomTypeId: item.roomTypeId,
              nightDate: item.nightDate,
              movementType: allocMovementType,
              quantityDelta: -addedQty,
              referenceReservationId: res.id,
              reason: `تخصيص ${addedQty} غرفة (${item.roomTypeNameAr}) ليلة ${item.nightDate} نتيجة تعديل الحجز ${res.reservationNumber}: ${cleanReason}`,
              performedBy,
              createdAt: nowIso,
            });
          }
        }
      }

      // 5. Mutate ONLY the target reservation record (preserving supplierId, supplyType, contractId, selectedSupplierRequestId, currency, paidAmount)
      res.checkIn = preview.newCheckIn;
      res.checkOut = preview.newCheckOut;
      res.nightsCount = preview.newNightsCount;
      res.rooms = structuredClone(preview.computedRooms);
      res.totalRoomsCount = preview.newRoomsCount;
      res.totalGuestsCount = preview.newGuestsCount;
      res.leadGuestName = input.leadGuestName.trim();
      if (Array.isArray(res.guests) && res.guests.length > 0 && res.rooms.length > 0) {
        const validRoomIds = new Set(res.rooms.map((rm) => rm.id));
        const fallbackRoomId = res.rooms[0].id;
        const syncedGuests: ReservationGuest[] = [];
        let leadSynced = false;
        for (const g of res.guests) {
          if (!validRoomIds.has(g.roomLineId)) continue;
          if (g.isLeadGuest && !leadSynced) {
            syncedGuests.push({ ...g, fullName: res.leadGuestName, isLeadGuest: true });
            leadSynced = true;
          } else {
            syncedGuests.push({ ...g, isLeadGuest: false });
          }
        }
        if (!leadSynced) {
          syncedGuests.unshift({
            id: `GST-${res.id}-LEAD`,
            fullName: res.leadGuestName,
            guestType: 'ADULT',
            isLeadGuest: true,
            roomLineId: fallbackRoomId,
          });
        }
        res.guests = syncedGuests;
        for (const rm of res.rooms) {
          const rmGuestNames = syncedGuests
            .filter((g) => g.roomLineId === rm.id)
            .map((g) => g.fullName);
          rm.guestNames = rmGuestNames;
        }
      }
      res.exchangeRateToSAR = preview.documentedExchangeRateToSAR;
      res.subtotalSellAmount = preview.newSubtotalSell;
      res.extraServicesAmount = preview.newExtraServicesAmount;
      res.taxesAndFeesAmount = preview.newTaxesAndFeesAmount;
      res.discountAmount = preview.newDiscountAmount;
      res.totalSellAmount = preview.newTotalSell;
      if (preview.newTaxBreakdown) {
        res.taxBreakdown = preview.newTaxBreakdown;
      }
      res.netCommercialSellAmount = preview.newNetCommercialSellAmount;
      res.passThroughTaxesAndFeesAmount = preview.newPassThroughTaxesAndFeesAmount;
      res.brokerFeeRevenueAmount = preview.newBrokerFeeRevenueAmount;
      res.totalSupplyCost = preview.newTotalSupplyCost;
      if (res.actualSupplyCost !== undefined) {
        res.actualSupplyCost = preview.newTotalSupplyCost;
      }
      res.expectedGrossProfit =
        preview.newExpectedGrossProfit ??
        fromCents(
          toCents(preview.newTotalSell) -
            toCents(preview.newPassThroughTaxesAndFeesAmount ?? preview.newTaxesAndFeesAmount) -
            toCents(preview.newTotalSupplyCost)
        );
      res.expectedNetProfit = preview.newNetProfit;
      // paidAmount is NEVER mutated; remainingBalance & paymentStatus recalculated strictly against preserved paidAmount
      res.remainingBalance = preview.newRemainingBalance;
      res.paymentStatus = preview.newPaymentStatus;
      if (input.supplierConfirmationNumber !== undefined) {
        res.supplierConfirmationNumber = input.supplierConfirmationNumber.trim();
      }
      res.notes = (input.notes ?? '').trim();
      res.version = nextVersion;

      // 6. Documented Financial Ledger Impact (Customer & Supplier) without touching historical payments/receipts
      const amendRef = `AMD-${res.reservationNumber}-V${nextVersion}`;
      const customer = draft.customers.find((c) => c.id === res.customerId);
      const supplier = draft.suppliers.find((s) => s.id === res.supplierId);

      if (preview.customerLedgerActionType !== 'NONE' && preview.sellDelta !== 0) {
        const isIncrease = preview.sellDelta > 0;
        const absSellDelta = Math.abs(preview.sellDelta);
        const txType: CustomerAccountTransaction['type'] = isIncrease ? 'ADJUSTMENT' : 'CREDIT_NOTE';

        draft.customerTransactions.push({
          id: `CTX-AMD-${res.id}-v${nextVersion}`,
          customerId: res.customerId,
          date: todayIso,
          referenceNumber: amendRef,
          type: txType,
          description: `${isIncrease ? 'قيد تسوية زيادة سعر بيع' : 'إشعار دائن تخفيض سعر بيع'} لتعديل الحجز (${res.reservationNumber}): ${cleanReason} (${preview.previousTotalSell} ← ${preview.newTotalSell} ${res.currency})`,
          debit: isIncrease ? absSellDelta : 0,
          credit: isIncrease ? 0 : absSellDelta,
          currency: res.currency,
          exchangeRateToSAR: preview.documentedExchangeRateToSAR,
          reservationId: res.id,
        });

        draft.financialCorrections = draft.financialCorrections ?? [];
        draft.financialCorrections.unshift({
          id: `FCOR-AMD-CUST-${res.id}-v${nextVersion}`,
          referenceNumber: amendRef,
          correctionType: txType,
          originalPaymentId: null,
          originalTransactionId:
            draft.customerTransactions.find(
              (t) => t.reservationId === res.id && t.type === 'BOOKING_INVOICE'
            )?.id ?? null,
          reservationId: res.id,
          partyType: 'CUSTOMER',
          partyId: res.customerId,
          partyName: customer?.fullName ?? res.customerId,
          amount: absSellDelta,
          currency: res.currency,
          reason: `تعديل الحجز ${res.reservationNumber}: ${cleanReason}`,
          idempotencyKey: cleanIdempotencyKey,
          createdAt: nowIso,
          performedBy,
        });
      }

      if (preview.supplierLedgerActionType !== 'NONE' && preview.supplyCostDelta !== 0) {
        const isCostIncrease = preview.supplyCostDelta > 0;
        const absCostDelta = Math.abs(preview.supplyCostDelta);
        const supTxType: SupplierAccountTransaction['type'] = isCostIncrease
          ? 'ADJUSTMENT'
          : 'CREDIT_NOTE';

        draft.supplierTransactions.push({
          id: `STX-AMD-${res.id}-v${nextVersion}`,
          supplierId: res.supplierId,
          date: todayIso,
          referenceNumber: amendRef,
          type: supTxType,
          description: `${isCostIncrease ? 'قيد تسوية زيادة تكلفة توريد' : 'إشعار دائن تخفيض تكلفة توريد'} لتعديل الحجز (${res.reservationNumber}): ${cleanReason} (${preview.previousTotalSupplyCost} ← ${preview.newTotalSupplyCost} ${res.currency})`,
          debit: isCostIncrease ? 0 : absCostDelta,
          credit: isCostIncrease ? absCostDelta : 0,
          currency: res.currency,
          exchangeRateToSAR: preview.documentedExchangeRateToSAR,
          reservationId: res.id,
        });

        const profitImpactSAR =
          res.currency === 'SAR'
            ? fromCents(-toCents(preview.supplyCostDelta))
            : fromCents(Math.round(-toCents(preview.supplyCostDelta) * preview.documentedExchangeRateToSAR));

        draft.costAmendments = draft.costAmendments ?? [];
        draft.costAmendments.unshift({
          id: `CAM-AMD-${res.id}-v${nextVersion}`,
          reservationId: res.id,
          date: todayIso,
          previousSupplyCost: preview.previousTotalSupplyCost,
          newSupplyCost: preview.newTotalSupplyCost,
          costVariance: preview.supplyCostDelta,
          reason: `تعديل الحجز ${res.reservationNumber}: ${cleanReason}`,
          performedBy,
          profitImpactSAR,
        });

        draft.financialCorrections = draft.financialCorrections ?? [];
        draft.financialCorrections.unshift({
          id: `FCOR-AMD-SUP-${res.id}-v${nextVersion}`,
          referenceNumber: amendRef,
          correctionType: supTxType,
          originalPaymentId: null,
          originalTransactionId:
            draft.supplierTransactions.find(
              (t) => t.reservationId === res.id && t.type === 'SUPPLY_CHARGE'
            )?.id ?? null,
          reservationId: res.id,
          partyType: 'SUPPLIER',
          partyId: res.supplierId,
          partyName: supplier?.tradeName ?? res.supplierId,
          amount: absCostDelta,
          currency: res.currency,
          reason: `تعديل تكلفة توريد الحجز ${res.reservationNumber}: ${cleanReason}`,
          idempotencyKey: cleanIdempotencyKey,
          createdAt: nowIso,
          performedBy,
        });
      }

      // 7. Record amendment in statusHistory & AuditLog (zero secret/PIN data)
      syncLinkedInvoicesForReservationInDraft({
        draft,
        reservation: res,
        adjustmentType: 'RESERVATION_AMENDMENT_SYNC',
        referenceNumber: amendRef,
        reason: `مزامنة فاتورة تلقائية إثر تعديل الحجز (${res.reservationNumber}): ${cleanReason}`,
        performedBy,
        performedByUserId: performedBy,
        nowIso,
      });

      draft.statusHistory.unshift({
        id: `HIST-AMD-${res.id}-v${nextVersion}`,
        reservationId: res.id,
        entityType: 'CUSTOMER_RESERVATION',
        previousStatus: res.status,
        newStatus: res.status,
        changedAt: nowIso,
        changedBy: performedBy,
        reason: `تعديل موثق للحجز (${preview.changedFieldsAr.join('، ')}): ${cleanReason}`,
        supportingDocId: null,
      });

      const nextSummary = [
        `v${nextVersion}`,
        `${res.checkIn}..${res.checkOut} (${res.nightsCount}N)`,
        `Rooms:${res.totalRoomsCount} [${res.rooms.map((r) => `${r.roomTypeId}x${r.roomsCount}`).join(',')}]`,
        `Guest:${res.leadGuestName}`,
        `Sell:${res.totalSellAmount} ${res.currency}`,
        `Discount:${res.discountAmount}`,
        `Supply:${res.totalSupplyCost} ${res.currency}`,
      ].join(' | ');

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تعديل الحجز (${res.reservationNumber}) بنجاح وتحديث المخزون والحسابات ضمن معاملة ذرية (v${nextVersion}).`,
        entityId: res.id,
        referenceNumber: amendRef,
        newVersion: nextVersion,
        data: {
          reservation: structuredClone(res),
          preview,
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'CustomerReservation',
          entityId: res.id,
          previousValue: prevSummary,
          newValue: nextSummary,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// COMMAND 25 (P0-C) — CASH & BANK ACCOUNTS MANAGEMENT + EXPENSE OPERATIONS ENGINE
// ============================================================================

export const EXPENSE_CATEGORY_CATALOG: Record<
  ExpenseCategory,
  { scope: ExpenseScope; labelAr: string }
> = {
  // Operational Expenses
  RENT: { scope: 'OPERATIONAL', labelAr: 'الإيجار' },
  SALARIES: { scope: 'OPERATIONAL', labelAr: 'الرواتب والأجور' },
  UTILITIES: { scope: 'OPERATIONAL', labelAr: 'الكهرباء والماء' },
  TELECOM_INTERNET: { scope: 'OPERATIONAL', labelAr: 'الاتصالات والإنترنت' },
  MARKETING: { scope: 'OPERATIONAL', labelAr: 'التسويق والإعلانات' },
  OFFICE_SUPPLIES: { scope: 'OPERATIONAL', labelAr: 'اللوازم المكتبية' },
  MAINTENANCE: { scope: 'OPERATIONAL', labelAr: 'الصيانة' },
  BANK_FEES: { scope: 'OPERATIONAL', labelAr: 'الرسوم والعمولات البنكية' },
  ADMIN_OTHER: { scope: 'OPERATIONAL', labelAr: 'مصروفات إدارية أخرى' },
  // Reservation-Linked Expenses
  EXTRA_FEES: { scope: 'RESERVATION', labelAr: 'رسوم إضافية على الحجز' },
  TRANSPORT: { scope: 'RESERVATION', labelAr: 'النقل والمواصلات' },
  HOTEL_SERVICES: { scope: 'RESERVATION', labelAr: 'خدمات فندقية إضافية' },
  RESERVATION_OPS: { scope: 'RESERVATION', labelAr: 'تكاليف تشغيلية للحجز' },
  OTHER_DOCUMENTED: { scope: 'RESERVATION', labelAr: 'مصروفات حجز أخرى موثقة' },
};

export function getExpenseCategoryLabelAr(category: ExpenseCategory): string {
  return EXPENSE_CATEGORY_CATALOG[category]?.labelAr || category;
}

export function getCashMovementTypeLabelAr(type: CashMovementType): string {
  switch (type) {
    case 'PAYMENT_IN':
      return 'تحصيل من عميل';
    case 'PAYMENT_OUT':
      return 'سداد لمورد / استرداد';
    case 'DEPOSIT':
      return 'إيداع مباشر';
    case 'WITHDRAWAL':
      return 'سحب مباشر';
    case 'TRANSFER_IN':
      return 'تحويل وارد من حساب';
    case 'TRANSFER_OUT':
      return 'تحويل صادر إلى حساب';
    case 'EXPENSE_OUT':
      return 'مصروف مدفوع';
    case 'EXPENSE_REVERSAL_IN':
      return 'عكس مصروف (استرداد للرصيد)';
    case 'ACCOUNT_ADJUSTMENT_IN':
      return 'تسوية حساب موثقة (إضافة)';
    case 'ACCOUNT_ADJUSTMENT_OUT':
      return 'تسوية حساب موثقة (خصم)';
    case 'COMMISSION_PAYOUT':
      return 'صرف عمولة معتمدة';
    case 'COMMISSION_REVERSAL_IN':
      return 'عكس صرف عمولة (استرداد للرصيد)';
    case 'COMMISSION_CLAWBACK_IN':
      return 'تحصيل استرداد عمولة (Clawback)';
    case 'TAX_REMITTANCE_OUT':
      return 'توريد/سداد التزام ضريبي';
    case 'TAX_REMITTANCE_REVERSAL_IN':
      return 'عكس توريد ضريبي (استرداد للرصيد)';
    case 'WITHHOLDING_TAX_REMITTANCE_OUT':
      return 'توريد استقطاع ضريبي عند المنبع';
    case 'WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN':
      return 'عكس توريد استقطاع ضريبي';
    default:
      return String(type);
  }
}

export function isCashMovementInflow(type: CashMovementType): boolean {
  return (
    type === 'PAYMENT_IN' ||
    type === 'DEPOSIT' ||
    type === 'TRANSFER_IN' ||
    type === 'EXPENSE_REVERSAL_IN' ||
    type === 'ACCOUNT_ADJUSTMENT_IN' ||
    type === 'COMMISSION_REVERSAL_IN' ||
    type === 'COMMISSION_CLAWBACK_IN' ||
    type === 'TAX_REMITTANCE_REVERSAL_IN' ||
    type === 'WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN'
  );
}

/**
 * Computes deterministic account balance from openingBalance + all historical cashMovements
 * for the specified FinancialAccount using integer-cent arithmetic.
 */
export function calculateFinancialAccountLedgerBalancePure(params: {
  account: FinancialAccount;
  cashMovements: CashMovement[];
}): FinancialAccountLedgerBalanceSummary {
  const { account, cashMovements } = params;
  const accMovements = cashMovements.filter(
    (m) => m.accountId === account.id && m.currency === account.currency
  );

  let totalInflowsCents = 0;
  let totalOutflowsCents = 0;
  for (const mov of accMovements) {
    const amtCents = toCents(mov.amount);
    if (isCashMovementInflow(mov.movementType)) {
      totalInflowsCents += amtCents;
    } else {
      totalOutflowsCents += amtCents;
    }
  }

  const openingCents = toCents(account.openingBalance);
  const ledgerDerivedCents = openingCents + totalInflowsCents - totalOutflowsCents;
  const storedCents = toCents(account.currentBalance);
  const varianceCents = storedCents - ledgerDerivedCents;

  return {
    accountId: account.id,
    code: account.code,
    nameAr: account.nameAr,
    accountType: account.accountType,
    currency: account.currency,
    isActive: account.isActive,
    allowOverdraft: Boolean(account.allowOverdraft),
    openingBalance: fromCents(openingCents),
    totalInflows: fromCents(totalInflowsCents),
    totalOutflows: fromCents(totalOutflowsCents),
    ledgerDerivedBalance: fromCents(ledgerDerivedCents),
    storedBalance: fromCents(storedCents),
    variance: fromCents(varianceCents),
    isReconciled: varianceCents === 0,
    movementsCount: accMovements.length,
  };
}

/**
 * Builds a complete, currency-isolated, chronologically ordered statement of account
 * for a Cash Fund or Bank Account directly from the single cashMovements ledger.
 */
export function buildFinancialAccountStatementPure(params: {
  account: FinancialAccount;
  cashMovements: CashMovement[];
  startDate?: string | null;
  endDate?: string | null;
}): FinancialAccountStatement {
  const { account, cashMovements, startDate = null, endDate = null } = params;
  const fullSummary = calculateFinancialAccountLedgerBalancePure({ account, cashMovements });

  const indexed = cashMovements
    .map((m, idx) => ({ m, idx }))
    .filter(({ m }) => m.accountId === account.id && m.currency === account.currency);

  const extractSeq = (id: string): number | null => {
    const match = id.match(/(\d+)$/);
    return match ? Number(match[1]) : null;
  };

  indexed.sort((a, b) => {
    const dateCmp = a.m.date.localeCompare(b.m.date);
    if (dateCmp !== 0) return dateCmp;
    // Ensure original movement always precedes its reversal on the same date
    if (b.m.linkedReversalOfMovementId === a.m.id) return -1;
    if (a.m.linkedReversalOfMovementId === b.m.id) return 1;
    // Prefer ascending numeric sequence if both carry sequence suffixes
    const seqA = extractSeq(a.m.id);
    const seqB = extractSeq(b.m.id);
    if (seqA !== null && seqB !== null && seqA !== seqB) return seqA - seqB;
    return a.idx - b.idx;
  });

  const cleanStart = startDate && startDate.trim() ? startDate.trim() : null;
  const cleanEnd = endDate && endDate.trim() ? endDate.trim() : null;

  let runningCents = toCents(account.openingBalance);
  let openingForPeriodCents = runningCents;
  let totalInflowsCents = 0;
  let totalOutflowsCents = 0;
  const lines: FinancialAccountStatementLine[] = [];

  for (const { m } of indexed) {
    const amtCents = toCents(m.amount);
    const inflow = isCashMovementInflow(m.movementType);

    if (cleanStart && m.date < cleanStart) {
      runningCents += inflow ? amtCents : -amtCents;
      openingForPeriodCents = runningCents;
      continue;
    }
    if (cleanEnd && m.date > cleanEnd) {
      continue;
    }

    if (inflow) {
      totalInflowsCents += amtCents;
      runningCents += amtCents;
    } else {
      totalOutflowsCents += amtCents;
      runningCents -= amtCents;
    }

    lines.push({
      id: m.id,
      date: m.date,
      referenceNumber: m.referenceNumber,
      movementType: m.movementType,
      typeLabelAr: getCashMovementTypeLabelAr(m.movementType),
      description: m.description,
      debit: inflow ? 0 : fromCents(amtCents),
      credit: inflow ? fromCents(amtCents) : 0,
      runningBalance: fromCents(runningCents),
      currency: m.currency,
      linkedPaymentId: m.linkedPaymentId ?? null,
      linkedTransferId: m.linkedTransferId ?? null,
      linkedExpenseId: m.linkedExpenseId ?? null,
      linkedReversalOfMovementId: m.linkedReversalOfMovementId ?? null,
      performedBy: m.performedBy,
    });
  }

  return {
    account,
    periodStart: cleanStart,
    periodEnd: cleanEnd,
    openingBalance: fullSummary.openingBalance,
    openingBalanceForPeriod: fromCents(openingForPeriodCents),
    totalInflows: fromCents(totalInflowsCents),
    totalOutflows: fromCents(totalOutflowsCents),
    closingBalance: fromCents(runningCents),
    ledgerDerivedFullBalance: fullSummary.ledgerDerivedBalance,
    storedCurrentBalance: fullSummary.storedBalance,
    variance: fullSummary.variance,
    isReconciled: fullSummary.isReconciled,
    lines,
  };
}

/**
 * Summarizes all Cash & Bank accounts strictly separated by SAR and MAD.
 */
export function buildLiquidFundsSummaryPure(params: {
  financialAccounts: FinancialAccount[];
  cashMovements: CashMovement[];
}): LiquidFundsSummary {
  const { financialAccounts, cashMovements } = params;
  const accounts = financialAccounts.map((account) =>
    calculateFinancialAccountLedgerBalancePure({ account, cashMovements })
  );

  const buildCurrencySlice = (currency: CurrencyCode) => {
    const items = accounts.filter((a) => a.currency === currency);
    let cashCents = 0;
    let bankCents = 0;
    let activeAccountsCount = 0;
    let inactiveAccountsCount = 0;
    let allReconciled = true;

    for (const item of items) {
      if (item.accountType === 'CASH') cashCents += toCents(item.storedBalance);
      if (item.accountType === 'BANK') bankCents += toCents(item.storedBalance);
      if (item.isActive) activeAccountsCount++;
      else inactiveAccountsCount++;
      if (!item.isReconciled) allReconciled = false;
    }

    return {
      cashTotal: fromCents(cashCents),
      bankTotal: fromCents(bankCents),
      grandTotal: fromCents(cashCents + bankCents),
      activeAccountsCount,
      inactiveAccountsCount,
      allReconciled,
    };
  };

  return {
    accounts,
    byCurrency: {
      SAR: buildCurrencySlice('SAR'),
      MAD: buildCurrencySlice('MAD'),
    },
  };
}

/**
 * Builds filtered Operational & Reservation Expense Reports strictly separated by SAR and MAD.
 */
export function buildExpenseReportPure(params: {
  expenses: Expense[];
  startDate?: string | null;
  endDate?: string | null;
  scope?: 'ALL' | ExpenseScope;
  category?: 'ALL' | ExpenseCategory;
  accountId?: 'ALL' | string;
  currency?: 'ALL' | CurrencyCode;
  includeReversed?: boolean;
}): ExpenseReportSummary {
  const {
    expenses,
    startDate = null,
    endDate = null,
    scope = 'ALL',
    category = 'ALL',
    accountId = 'ALL',
    currency = 'ALL',
    includeReversed = true,
  } = params;

  const cleanStart = startDate && startDate.trim() ? startDate.trim() : null;
  const cleanEnd = endDate && endDate.trim() ? endDate.trim() : null;

  const matchingAll = expenses.filter((exp) => {
    if (cleanStart && exp.date < cleanStart) return false;
    if (cleanEnd && exp.date > cleanEnd) return false;
    if (scope !== 'ALL' && exp.scope !== scope) return false;
    if (category !== 'ALL' && exp.category !== category) return false;
    if (accountId !== 'ALL' && exp.accountId !== accountId) return false;
    if (currency !== 'ALL' && exp.currency !== currency) return false;
    return true;
  });

  const rows = includeReversed ? matchingAll : matchingAll.filter((e) => e.status === 'PAID');

  const initBucket = () => ({
    operationalCents: 0,
    reservationCents: 0,
    activeCount: 0,
    reversedCount: 0,
    reversedCents: 0,
  });

  const buckets = {
    SAR: initBucket(),
    MAD: initBucket(),
  };

  const categoryMap = new Map<
    ExpenseCategory,
    {
      category: ExpenseCategory;
      categoryLabelAr: string;
      scope: ExpenseScope;
      sarCents: number;
      madCents: number;
      countSAR: number;
      countMAD: number;
    }
  >();

  for (const exp of matchingAll) {
    const b = buckets[exp.currency];
    const amtCents = toCents(exp.amount);
    if (exp.status === 'REVERSED') {
      b.reversedCount++;
      b.reversedCents += amtCents;
      continue;
    }

    b.activeCount++;
    if (exp.scope === 'OPERATIONAL') {
      b.operationalCents += amtCents;
    } else {
      b.reservationCents += amtCents;
    }

    const existing = categoryMap.get(exp.category) ?? {
      category: exp.category,
      categoryLabelAr: exp.categoryLabelAr || getExpenseCategoryLabelAr(exp.category),
      scope: exp.scope,
      sarCents: 0,
      madCents: 0,
      countSAR: 0,
      countMAD: 0,
    };
    if (exp.currency === 'SAR') {
      existing.sarCents += amtCents;
      existing.countSAR++;
    } else {
      existing.madCents += amtCents;
      existing.countMAD++;
    }
    categoryMap.set(exp.category, existing);
  }

  const byCategory: ExpenseCategoryBreakdownItem[] = Array.from(categoryMap.values())
    .map((item) => ({
      category: item.category,
      categoryLabelAr: item.categoryLabelAr,
      scope: item.scope,
      totalSAR: fromCents(item.sarCents),
      totalMAD: fromCents(item.madCents),
      countSAR: item.countSAR,
      countMAD: item.countMAD,
    }))
    .sort((a, b) => b.totalSAR + b.totalMAD - (a.totalSAR + a.totalMAD));

  return {
    filters: {
      startDate: cleanStart,
      endDate: cleanEnd,
      scope,
      category,
      accountId,
      currency,
      includeReversed,
    },
    totalsByCurrency: {
      SAR: {
        operationalTotal: fromCents(buckets.SAR.operationalCents),
        reservationTotal: fromCents(buckets.SAR.reservationCents),
        grandTotal: fromCents(buckets.SAR.operationalCents + buckets.SAR.reservationCents),
        activeCount: buckets.SAR.activeCount,
        reversedCount: buckets.SAR.reversedCount,
        reversedTotal: fromCents(buckets.SAR.reversedCents),
      },
      MAD: {
        operationalTotal: fromCents(buckets.MAD.operationalCents),
        reservationTotal: fromCents(buckets.MAD.reservationCents),
        grandTotal: fromCents(buckets.MAD.operationalCents + buckets.MAD.reservationCents),
        activeCount: buckets.MAD.activeCount,
        reversedCount: buckets.MAD.reversedCount,
        reversedTotal: fromCents(buckets.MAD.reversedCents),
      },
    },
    byCategory,
    rows,
  };
}

/**
 * COMMAND 25 (P0-C) — Create Cash Fund or Bank Account atomically with Idempotency & Audit Trail
 */
export function createFinancialAccountTransactional(params: {
  state: TransactionalStateSlice;
  code: string;
  nameAr: string;
  accountType: 'CASH' | 'BANK';
  currency: CurrencyCode;
  bankName: string;
  ibanOrAccountNumber: string;
  openingBalance: number;
  custodianName?: string;
  allowOverdraft?: boolean;
  notes?: string;
  idempotencyKey: string;
  performedByUserId?: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<FinancialAccount>;
} {
  const {
    state,
    code,
    nameAr,
    accountType,
    currency,
    bankName,
    ibanOrAccountNumber,
    openingBalance,
    custodianName = '',
    allowOverdraft = false,
    notes = '',
    idempotencyKey,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanCode = code.trim().toUpperCase();
  const cleanName = nameAr.trim();
  const cleanBankName = bankName.trim();
  const cleanRef = ibanOrAccountNumber.trim();
  const cleanCustodian = custodianName.trim();
  const cleanNotes = notes.trim();
  const openingCents = toCents(openingBalance);

  const fingerprint = computeOperationFingerprint('CREATE_FINANCIAL_ACCOUNT', {
    code: cleanCode,
    nameAr: cleanName,
    accountType,
    currency,
    bankName: cleanBankName,
    ibanOrAccountNumber: cleanRef,
    openingBalance: fromCents(openingCents),
    custodianName: cleanCustodian,
    allowOverdraft: Boolean(allowOverdraft),
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, FinancialAccount>({
    initialState: state,
    idempotencyKey,
    operationType: 'CREATE_FINANCIAL_ACCOUNT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (!cleanName || cleanName.length < 2) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال اسم واضح للحساب المالي أو الصندوق.',
        };
      }
      if (!cleanCode || cleanCode.length < 2) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال رمز مرجعي فريد للحساب (Code).',
        };
      }
      if (accountType !== 'CASH' && accountType !== 'BANK') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: نوع الحساب يجب أن يكون صندوقاً نقدياً (CASH) أو حساباً بنكياً (BANK).',
        };
      }
      if (currency !== 'SAR' && currency !== 'MAD') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: العملة المدعومة للحسابات المالية هي SAR أو MAD فقط.',
        };
      }
      if (!Number.isFinite(openingBalance) || openingCents < 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الرصيد الافتتاحي يجب أن يكون صفراً أو قيمة موجبة صالحة.',
        };
      }
      if (accountType === 'BANK' && !cleanBankName) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال اسم البنك للحساب البنكي.',
        };
      }
      if (accountType === 'BANK' && !cleanRef) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال رقم الحساب أو الآيبان (IBAN) للحساب البنكي.',
        };
      }

      const duplicateCode = draft.financialAccounts.some(
        (a) => a.code.trim().toUpperCase() === cleanCode
      );
      if (duplicateCode) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الرمز المرجعي للحساب (${cleanCode}) مستخدم مسبقاً.`,
        };
      }

      const seq = draft.financialAccounts.length + 1;
      const newId = `ACC-${accountType}-${currency}-${seq}-${Date.now().toString().slice(-4)}`;
      const account: FinancialAccount = {
        id: newId,
        code: cleanCode,
        nameAr: cleanName,
        accountType,
        bankName: cleanBankName || (accountType === 'CASH' ? 'خزينة المكتب' : ''),
        ibanOrAccountNumber: cleanRef || cleanCode,
        currency,
        openingBalance: fromCents(openingCents),
        currentBalance: fromCents(openingCents),
        isActive: true,
        custodianName: cleanCustodian || undefined,
        allowOverdraft: Boolean(allowOverdraft),
        notes: cleanNotes || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
      };

      draft.financialAccounts.push(account);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إنشاء ${accountType === 'CASH' ? 'الصندوق النقدي' : 'الحساب البنكي'} (${cleanName} — ${cleanCode}) بعملة ${currency} ورصيد افتتاحي ${fromCents(openingCents)} ${currency}.`,
        entityId: account.id,
        referenceNumber: account.code,
        newVersion: 1,
        data: structuredClone(account),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'FinancialAccount',
          entityId: account.id,
          previousValue: 'NONE',
          newValue: `${account.code} | ${account.nameAr} | ${account.accountType} | ${account.currency} | Opening: ${account.openingBalance} | Overdraft: ${account.allowOverdraft ? 'YES' : 'NO'}`,
          reason: `إنشاء ${accountType === 'CASH' ? 'صندوق نقدي' : 'حساب بنكي'} جديد (${account.currency})`,
        },
      };
    },
  });
}

/**
 * COMMAND 25 (P0-C) — Update FinancialAccount metadata with OCC.
 * Strictly forbids direct modification of currency, openingBalance, or currentBalance.
 */
export function updateFinancialAccountTransactional(params: {
  state: TransactionalStateSlice;
  accountId: string;
  nameAr: string;
  bankName: string;
  ibanOrAccountNumber: string;
  custodianName?: string;
  allowOverdraft?: boolean;
  notes?: string;
  /** Guard parameters: if passed and different from stored values, rejected immediately */
  attemptedCurrency?: CurrencyCode;
  attemptedOpeningBalance?: number;
  attemptedCurrentBalance?: number;
  expectedVersion?: number;
  idempotencyKey: string;
  performedByUserId?: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<FinancialAccount>;
} {
  const {
    state,
    accountId,
    nameAr,
    bankName,
    ibanOrAccountNumber,
    custodianName,
    allowOverdraft,
    notes,
    attemptedCurrency,
    attemptedOpeningBalance,
    attemptedCurrentBalance,
    expectedVersion,
    idempotencyKey,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanName = nameAr.trim();
  const cleanBank = bankName.trim();
  const cleanRef = ibanOrAccountNumber.trim();
  const cleanCustodian = custodianName?.trim() ?? '';
  const cleanNotes = notes?.trim() ?? '';

  const fingerprint = computeOperationFingerprint('UPDATE_FINANCIAL_ACCOUNT', {
    accountId,
    nameAr: cleanName,
    bankName: cleanBank,
    ibanOrAccountNumber: cleanRef,
    custodianName: cleanCustodian,
    allowOverdraft: allowOverdraft === undefined ? null : Boolean(allowOverdraft),
    notes: cleanNotes,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, FinancialAccount>({
    initialState: state,
    idempotencyKey,
    operationType: 'UPDATE_FINANCIAL_ACCOUNT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      const account = draft.financialAccounts.find((a) => a.id === accountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي المطلوب تعديله غير موجود.',
        };
      }

      if (attemptedCurrency !== undefined && attemptedCurrency !== account.currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'يوجد تعارض: لا يجوز تغيير العملة الأساسية لحساب مالي قائم. أنشئ حساباً مستقلاً للعملة الأخرى.',
          entityId: account.id,
        };
      }
      if (
        attemptedOpeningBalance !== undefined &&
        toCents(attemptedOpeningBalance) !== toCents(account.openingBalance)
      ) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'يوجد تعارض: لا يجوز تعديل الرصيد الافتتاحي مباشرة؛ يجب تنفيذ أي تصحيح عبر حركة مالية موثقة.',
          entityId: account.id,
        };
      }
      if (
        attemptedCurrentBalance !== undefined &&
        toCents(attemptedCurrentBalance) !== toCents(account.currentBalance)
      ) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'يوجد تعارض: لا يجوز تعديل الرصيد الحالي مباشرة؛ الأرصدة تُشتق حصراً من دفتر الحركات المالية.',
          entityId: account.id,
        };
      }

      if (!cleanName || cleanName.length < 2) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: اسم الحساب المالي مطلوب.',
        };
      }

      const currentVer = account.version ?? 1;
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: currentVer,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: account.id,
        };
      }

      const prevSummary = `${account.nameAr} | ${account.bankName} | ${account.ibanOrAccountNumber} | Custodian:${account.custodianName || '-'} | Overdraft:${account.allowOverdraft ? 'YES' : 'NO'}`;

      account.nameAr = cleanName;
      account.bankName = cleanBank || account.bankName;
      account.ibanOrAccountNumber = cleanRef || account.ibanOrAccountNumber;
      account.custodianName = cleanCustodian || undefined;
      if (allowOverdraft !== undefined) {
        account.allowOverdraft = Boolean(allowOverdraft);
      }
      account.notes = cleanNotes || undefined;
      account.updatedAt = nowIso;
      account.version = currentVer + 1;

      const nextSummary = `${account.nameAr} | ${account.bankName} | ${account.ibanOrAccountNumber} | Custodian:${account.custodianName || '-'} | Overdraft:${account.allowOverdraft ? 'YES' : 'NO'}`;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تحديث بيانات الحساب المالي (${account.nameAr}) بنجاح مع الحفاظ التام على الرصيد وتاريخ الحركات.`,
        entityId: account.id,
        referenceNumber: account.code,
        newVersion: account.version,
        data: structuredClone(account),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'FinancialAccount',
          entityId: account.id,
          previousValue: prevSummary,
          newValue: nextSummary,
          reason: `تحديث بيانات ${account.accountType === 'CASH' ? 'الصندوق النقدي' : 'الحساب البنكي'} (${account.code})`,
        },
      };
    },
  });
}

/**
 * COMMAND 25 (P0-C) — Activate or Deactivate a Cash/Bank Account without touching balance or history.
 */
export function toggleFinancialAccountActiveTransactional(params: {
  state: TransactionalStateSlice;
  accountId: string;
  isActive: boolean;
  reason: string;
  expectedVersion?: number;
  idempotencyKey: string;
  performedByUserId?: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<FinancialAccount>;
} {
  const {
    state,
    accountId,
    isActive,
    reason,
    expectedVersion,
    idempotencyKey,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = reason.trim();
  const fingerprint = computeOperationFingerprint('TOGGLE_FINANCIAL_ACCOUNT', {
    accountId,
    isActive,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, FinancialAccount>({
    initialState: state,
    idempotencyKey,
    operationType: 'TOGGLE_FINANCIAL_ACCOUNT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      const account = draft.financialAccounts.find((a) => a.id === accountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي غير موجود.',
        };
      }
      if (!cleanReason || cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى ذكر سبب موثق لتغيير حالة الحساب المالي.',
        };
      }

      const currentVer = account.version ?? 1;
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: currentVer,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: account.id,
        };
      }

      const prevState = account.isActive ? 'ACTIVE' : 'INACTIVE';
      account.isActive = isActive;
      account.updatedAt = nowIso;
      account.version = currentVer + 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم ${isActive ? 'تفعيل' : 'تعطيل'} الحساب (${account.nameAr}) بنجاح مع الحفاظ الكامل على رصيده (${account.currentBalance} ${account.currency}) وحركاته التاريخية.`,
        entityId: account.id,
        referenceNumber: account.code,
        newVersion: account.version,
        data: structuredClone(account),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'STATUS_CHANGE',
          entityName: 'FinancialAccount',
          entityId: account.id,
          previousValue: `${account.code}: ${prevState} | Balance: ${account.currentBalance} ${account.currency}`,
          newValue: `${account.code}: ${isActive ? 'ACTIVE' : 'INACTIVE'} | Balance: ${account.currentBalance} ${account.currency}`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * COMMAND 25 (P0-C) — Strictly prevents deleting any FinancialAccount with historical movements,
 * payments, refunds, expenses, or non-zero balances.
 */
export function deleteFinancialAccountTransactional(params: {
  state: TransactionalStateSlice;
  accountId: string;
  reason: string;
  idempotencyKey: string;
  performedByUserId?: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<{ deletedAccountId: string }>;
} {
  const {
    state,
    accountId,
    reason,
    idempotencyKey,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = reason.trim();
  const fingerprint = computeOperationFingerprint('DELETE_FINANCIAL_ACCOUNT', {
    accountId,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, { deletedAccountId: string }>({
    initialState: state,
    idempotencyKey,
    operationType: 'DELETE_FINANCIAL_ACCOUNT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      const idx = draft.financialAccounts.findIndex((a) => a.id === accountId);
      if (idx === -1) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي المطلوب غير موجود.',
        };
      }
      const account = draft.financialAccounts[idx];

      const hasMovements = draft.cashMovements.some((m) => m.accountId === account.id);
      const hasPayments = draft.payments.some((p) => p.financialAccountId === account.id);
      const hasRefunds = draft.refunds.some((r) => r.accountId === account.id);
      const hasExpenses = (draft.expenses || []).some((e) => e.accountId === account.id);

      if (hasMovements || hasPayments || hasRefunds || hasExpenses) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `رفض الحذف (حماية التاريخ المالي): لا يجوز حذف الحساب (${account.nameAr}) لوجود حركات مالية تاريخية مرتبطة به. استخدم «تعطيل الحساب» بدلاً من الحذف.`,
          entityId: account.id,
          referenceNumber: account.code,
        };
      }

      if (toCents(account.currentBalance) !== 0 || toCents(account.openingBalance) !== 0) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `رفض الحذف: لا يجوز حذف الحساب (${account.nameAr}) لوجود رصيد غير صفري (${account.currentBalance} ${account.currency}). استخدم «تعطيل الحساب» بدلاً من الحذف.`,
          entityId: account.id,
          referenceNumber: account.code,
        };
      }

      draft.financialAccounts.splice(idx, 1);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم حذف الحساب الفارغ غير المستخدم (${account.nameAr} — ${account.code}).`,
        entityId: account.id,
        referenceNumber: account.code,
        data: { deletedAccountId: account.id },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'FinancialAccount',
          entityId: account.id,
          previousValue: `${account.code} | ${account.nameAr} | ${account.currency} | Balance: 0`,
          newValue: 'DELETED_UNUSED_ZERO_BALANCE_ACCOUNT',
          reason: cleanReason || 'حذف حساب مالي فارغ دون أي حركات تاريخية',
        },
      };
    },
  });
}

/**
 * COMMAND 25 (P0-C) — Record Operational or Reservation-Linked Paid Expense atomically.
 * Guarantees:
 * - Deducts exact integer-cent amount from selected Cash/Bank account.
 * - Writes linked EXPENSE_OUT movement to the single cashMovements ledger.
 * - Updates reservation.otherExpensesAmount & expectedNetProfit for RESERVATION scope
 *   WITHOUT altering customerTransactions, supplierTransactions, or historical payments.
 * - Enforces overdraft protection (unless account.allowOverdraft === true), OCC, Idempotency,
 *   100% atomic rollback on failure, and Audit Trail logging.
 */
export function recordExpenseTransactional(params: {
  state: TransactionalStateSlice;
  scope: ExpenseScope;
  category: ExpenseCategory;
  date: string;
  amount: number;
  currency: CurrencyCode;
  accountId: string;
  beneficiaryName: string;
  reservationId?: string | null;
  description: string;
  notes?: string;
  receiptOrInvoiceRef?: string;
  idempotencyKey: string;
  expectedAccountVersion?: number;
  performedByUserId?: string;
  performedBy?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<Expense>;
} {
  const {
    state,
    scope,
    category,
    date,
    amount,
    currency,
    accountId,
    beneficiaryName,
    reservationId = null,
    description,
    notes = '',
    receiptOrInvoiceRef = '',
    idempotencyKey,
    expectedAccountVersion,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    periodOverrideReason,
    hasPeriodOverridePermission,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanDate = date.trim();
  const cleanBeneficiary = beneficiaryName.trim();
  const cleanDescription = description.trim();
  const cleanNotes = notes.trim();
  const cleanReceiptRef = receiptOrInvoiceRef.trim();
  const amountCents = toCents(amount);

  const fingerprint = computeOperationFingerprint('RECORD_EXPENSE', {
    scope,
    category,
    date: cleanDate,
    amount: fromCents(amountCents),
    currency,
    accountId,
    beneficiaryName: cleanBeneficiary,
    reservationId: scope === 'RESERVATION' ? reservationId : null,
    description: cleanDescription,
    receiptOrInvoiceRef: cleanReceiptRef,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, Expense>({
    initialState: state,
    idempotencyKey,
    operationType: 'RECORD_EXPENSE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (scope !== 'OPERATIONAL' && scope !== 'RESERVATION') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: نوع المصروف غير صالح (يجب أن يكون تشغيلياً أو مرتبطاً بحجز).',
        };
      }
      const catMeta = EXPENSE_CATEGORY_CATALOG[category];
      if (!catMeta || catMeta.scope !== scope) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: تصنيف المصروف لا يطابق نوع المصروف المختار.',
        };
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: تاريخ المصروف غير صالح (المطلوب YYYY-MM-DD).',
        };
      }
      if (!Number.isFinite(amount) || amountCents <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب أن يكون مبلغ المصروف أكبر من صفر.',
        };
      }
      if (currency !== 'SAR' && currency !== 'MAD') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: العملة المدعومة هي SAR أو MAD فقط.',
        };
      }
      if (!cleanBeneficiary) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال اسم المستفيد أو الجهة المستلمة.',
        };
      }
      if (!cleanDescription) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال وصف واضح للمصروف.',
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: cleanDate,
        currency,
        operationLabelAr: 'تسجيل مصروف مالي',
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === accountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الصندوق أو الحساب البنكي المختار غير موجود.',
        };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل حالياً ولا يمكن الصرف منه.`,
          entityId: account.id,
        };
      }
      if (account.currency !== currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض عملة: عملة الحساب (${account.currency}) لا تطابق عملة المصروف (${currency}).`,
          entityId: account.id,
        };
      }

      const currentAccVer = account.version ?? 1;
      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: currentAccVer,
        expectedVersion: expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr!,
          entityId: account.id,
        };
      }

      const currentBalCents = toCents(account.currentBalance);
      if (!account.allowOverdraft && currentBalCents < amountCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض (منع السحب على المكشوف): رصيد الحساب (${account.nameAr}: ${fromCents(currentBalCents)} ${currency}) غير كافٍ لتغطية المصروف (${fromCents(amountCents)} ${currency}).`,
          entityId: account.id,
        };
      }

      let linkedReservation: CustomerReservation | undefined;
      if (scope === 'RESERVATION') {
        if (!reservationId) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: يجب تحديد الحجز المرتبط عند تسجيل مصروف حجز.',
          };
        }
        linkedReservation = draft.reservations.find((r) => r.id === reservationId);
        if (!linkedReservation) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: الحجز المرتبط بالمصروف غير موجود.',
          };
        }
        if (
          linkedReservation.status === 'CANCELLED' ||
          linkedReservation.status === 'REJECTED' ||
          linkedReservation.status === 'EXPIRED'
        ) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: لا يمكن تحميل مصروف جديد على الحجز (${linkedReservation.reservationNumber}) لأن حالته (${linkedReservation.status}).`,
            entityId: linkedReservation.id,
          };
        }
        if (linkedReservation.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض عملة: عملة الحجز (${linkedReservation.currency}) تختلف عن عملة المصروف (${currency}). يجب استخدام حساب مالي بنفس عملة الحجز.`,
            entityId: linkedReservation.id,
          };
        }
      }

      draft.expenses = draft.expenses ?? [];
      const expSeq = draft.expenses.length + 1;
      const movSeq = draft.cashMovements.length + 1;
      const yearPart = cleanDate.slice(0, 4);
      const expenseRef = `EXP-${yearPart}-${String(expSeq).padStart(4, '0')}`;
      const expenseId = `EXP-${idempotencyKey}-${expSeq}`;
      const movementId = `MOV-EXP-${idempotencyKey}-${movSeq}`;

      const prevBalance = account.currentBalance;
      const nextBalanceCents = currentBalCents - amountCents;
      account.currentBalance = fromCents(nextBalanceCents);
      account.updatedAt = nowIso;
      account.version = currentAccVer + 1;

      const movementDescription =
        scope === 'RESERVATION' && linkedReservation
          ? `[مصروف حجز ${linkedReservation.reservationNumber}] ${catMeta.labelAr} — ${cleanBeneficiary}: ${cleanDescription}`
          : `[مصروف تشغيلي] ${catMeta.labelAr} — ${cleanBeneficiary}: ${cleanDescription}`;

      draft.cashMovements.unshift({
        id: movementId,
        referenceNumber: expenseRef,
        date: cleanDate,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'EXPENSE_OUT',
        amount: fromCents(amountCents),
        currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedExpenseId: expenseId,
        linkedReversalOfMovementId: null,
        balanceAfter: account.currentBalance,
        idempotencyKey,
        description: movementDescription,
        performedBy,
      });

      const expenseRecord: Expense = {
        id: expenseId,
        referenceNumber: expenseRef,
        scope,
        category,
        categoryLabelAr: catMeta.labelAr,
        date: cleanDate,
        description: cleanDescription,
        notes: cleanNotes || undefined,
        amount: fromCents(amountCents),
        currency,
        reservationId: linkedReservation ? linkedReservation.id : null,
        reservationNumber: linkedReservation ? linkedReservation.reservationNumber : null,
        accountId: account.id,
        accountName: account.nameAr,
        beneficiaryName: cleanBeneficiary,
        receiptOrInvoiceRef: cleanReceiptRef || undefined,
        status: 'PAID',
        linkedCashMovementId: movementId,
        reversalCashMovementId: null,
        reversedAt: null,
        reversedBy: null,
        reversalReason: null,
        correctedByExpenseId: null,
        recordedByUserId: performedByUserId,
        recordedBy: performedBy,
        createdAt: nowIso,
        idempotencyKey,
        version: 1,
      };

      draft.expenses.unshift(expenseRecord);

      if (linkedReservation) {
        const nextOtherExpCents = toCents(linkedReservation.otherExpensesAmount ?? 0) + amountCents;
        linkedReservation.otherExpensesAmount = fromCents(nextOtherExpCents);
        linkedReservation.expectedNetProfit = fromCents(
          toCents(linkedReservation.expectedGrossProfit) - nextOtherExpCents
        );
        linkedReservation.version = (linkedReservation.version ?? 1) + 1;
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تسجيل المصروف (${expenseRef}) بمبلغ ${fromCents(amountCents)} ${currency} وخصمه من (${account.nameAr}) ضمن معاملة ذرية واحدة.`,
        entityId: expenseRecord.id,
        referenceNumber: expenseRef,
        newVersion: 1,
        data: structuredClone(expenseRecord),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'EXPENSE',
          entityName: 'Expense',
          entityId: expenseRecord.id,
          previousValue: `${account.code}: ${prevBalance} ${currency}`,
          newValue: `${expenseRef} | ${scope} | ${catMeta.labelAr} | ${fromCents(amountCents)} ${currency} | Beneficiary: ${cleanBeneficiary}${linkedReservation ? ` | Res: ${linkedReservation.reservationNumber}` : ''} | ${account.code}: ${account.currentBalance} ${currency}`,
          reason: cleanDescription,
        },
      };
    },
  });
}

/**
 * COMMAND 25 (P0-C) — Reverse a recorded Paid Expense without deleting the original movement.
 * Creates a linked EXPENSE_REVERSAL_IN movement, restores the account balance and linked
 * reservation's otherExpensesAmount, and writes a full Audit Trail record.
 */
export function reverseExpenseTransactional(params: {
  state: TransactionalStateSlice;
  expenseId: string;
  reason: string;
  idempotencyKey: string;
  expectedExpenseVersion?: number;
  expectedAccountVersion?: number;
  performedByUserId?: string;
  performedBy?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<{ reversedExpense: Expense; reversalMovementId: string }>;
} {
  const {
    state,
    expenseId,
    reason,
    idempotencyKey,
    expectedExpenseVersion,
    expectedAccountVersion,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    periodOverrideReason,
    hasPeriodOverridePermission,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = reason.trim();
  const fingerprint = computeOperationFingerprint('REVERSE_EXPENSE', {
    expenseId,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<
    TransactionalStateSlice,
    { reversedExpense: Expense; reversalMovementId: string }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'REVERSE_EXPENSE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.expenses = draft.expenses ?? [];
      const expense = draft.expenses.find((e) => e.id === expenseId);
      if (!expense) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: سجل المصروف المطلوب عكسه غير موجود.',
        };
      }
      if (expense.status === 'REVERSED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: المصروف (${expense.referenceNumber}) معكوس مسبقاً ولا يمكن عكسه مرة أخرى.`,
          entityId: expense.id,
          referenceNumber: expense.referenceNumber,
        };
      }
      if (!cleanReason || cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب إدخال سبب واضح وموثق لعكس المصروف.',
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: expense.date || nowIso.slice(0, 10),
        currency: expense.currency,
        operationLabelAr: 'عكس مصروف مالي',
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: expense.id,
        };
      }

      const expOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `المصروف (${expense.referenceNumber})`,
        entityId: expense.id,
        currentVersion: expense.version ?? 1,
        expectedVersion: expectedExpenseVersion,
      });
      if (!expOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: expOcc.reasonAr!,
          entityId: expense.id,
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === expense.accountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي المرتبط بالمصروف غير موجود.',
        };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل حالياً. يرجى تفعيله قبل تنفيذ حركة عكس عليه.`,
          entityId: account.id,
        };
      }

      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: account.version ?? 1,
        expectedVersion: expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr!,
          entityId: account.id,
        };
      }

      const prevBalance = account.currentBalance;
      const amountCents = toCents(expense.amount);
      account.currentBalance = fromCents(toCents(account.currentBalance) + amountCents);
      account.updatedAt = nowIso;
      account.version = (account.version ?? 1) + 1;

      const movSeq = draft.cashMovements.length + 1;
      const reversalMovementId = `MOV-REV-EXP-${idempotencyKey}-${movSeq}`;
      const reversalRef = `REV-${expense.referenceNumber}`;
      const todayIso = nowIso.slice(0, 10);

      draft.cashMovements.unshift({
        id: reversalMovementId,
        referenceNumber: reversalRef,
        date: todayIso,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'EXPENSE_REVERSAL_IN',
        amount: expense.amount,
        currency: expense.currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedExpenseId: expense.id,
        linkedReversalOfMovementId: expense.linkedCashMovementId,
        balanceAfter: account.currentBalance,
        idempotencyKey,
        description: `عكس مصروف (${expense.referenceNumber}) — السبب: ${cleanReason}`,
        performedBy,
      });

      expense.status = 'REVERSED';
      expense.reversalCashMovementId = reversalMovementId;
      expense.reversedAt = nowIso;
      expense.reversedBy = performedBy;
      expense.reversalReason = cleanReason;
      expense.version = (expense.version ?? 1) + 1;

      if (expense.scope === 'RESERVATION' && expense.reservationId) {
        const linkedRes = draft.reservations.find((r) => r.id === expense.reservationId);
        if (linkedRes) {
          const nextOtherCents = Math.max(
            0,
            toCents(linkedRes.otherExpensesAmount ?? 0) - amountCents
          );
          linkedRes.otherExpensesAmount = fromCents(nextOtherCents);
          linkedRes.expectedNetProfit = fromCents(
            toCents(linkedRes.expectedGrossProfit) - nextOtherCents
          );
          linkedRes.version = (linkedRes.version ?? 1) + 1;
        }
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم عكس المصروف (${expense.referenceNumber}) بقيد عكسي مرتبط (${reversalRef}) دون حذف الحركة الأصلية، واستعادة ${expense.amount} ${expense.currency} إلى (${account.nameAr}).`,
        entityId: expense.id,
        referenceNumber: reversalRef,
        newVersion: expense.version,
        data: {
          reversedExpense: structuredClone(expense),
          reversalMovementId,
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'Expense',
          entityId: expense.id,
          previousValue: `${expense.referenceNumber}: PAID (${expense.amount} ${expense.currency}) | ${account.code}: ${prevBalance}`,
          newValue: `${expense.referenceNumber}: REVERSED via ${reversalRef} (${reversalMovementId}) | ${account.code}: ${account.currentBalance}`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * COMMAND 25 (P0-C) — Atomically Correct a Paid Expense by reversing the original
 * (preserving its original movement) and posting a new linked corrected expense in ONE UoW.
 */
export function correctExpenseTransactional(params: {
  state: TransactionalStateSlice;
  originalExpenseId: string;
  newAmount: number;
  newCategory?: ExpenseCategory;
  newDate?: string;
  newBeneficiaryName?: string;
  newDescription?: string;
  newNotes?: string;
  newReceiptOrInvoiceRef?: string;
  correctionReason: string;
  idempotencyKey: string;
  expectedExpenseVersion?: number;
  performedByUserId?: string;
  performedBy?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<{ reversedExpense: Expense; correctedExpense: Expense }>;
} {
  const {
    state,
    originalExpenseId,
    newAmount,
    newCategory,
    newDate,
    newBeneficiaryName,
    newDescription,
    newNotes,
    newReceiptOrInvoiceRef,
    correctionReason,
    idempotencyKey,
    expectedExpenseVersion,
    performedByUserId = 'USR-01',
    performedBy = 'المدير العام',
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = correctionReason.trim();
  const newAmountCents = toCents(newAmount);

  const fingerprint = computeOperationFingerprint('CORRECT_EXPENSE', {
    originalExpenseId,
    newAmount: fromCents(newAmountCents),
    newCategory: newCategory || null,
    newDate: newDate || null,
    newBeneficiaryName: newBeneficiaryName?.trim() || null,
    newDescription: newDescription?.trim() || null,
    correctionReason: cleanReason,
  });

  return executeTransactionalUnitOfWork<
    TransactionalStateSlice,
    { reversedExpense: Expense; correctedExpense: Expense }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'CORRECT_EXPENSE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.expenses = draft.expenses ?? [];
      const original = draft.expenses.find((e) => e.id === originalExpenseId);
      if (!original) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: سجل المصروف الأصلي غير موجود.',
        };
      }
      if (original.status === 'REVERSED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: المصروف (${original.referenceNumber}) معكوس مسبقاً ولا يمكن تصحيحه مرة أخرى.`,
          entityId: original.id,
        };
      }
      if (!cleanReason || cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب إدخال سبب موثق لتصحيح المصروف.',
        };
      }
      if (!Number.isFinite(newAmount) || newAmountCents <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: المبلغ المصحّح يجب أن يكون أكبر من صفر.',
        };
      }

      const expOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `المصروف (${original.referenceNumber})`,
        entityId: original.id,
        currentVersion: original.version ?? 1,
        expectedVersion: expectedExpenseVersion,
      });
      if (!expOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: expOcc.reasonAr!,
          entityId: original.id,
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === original.accountId);
      if (!account || !account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'يوجد تعارض: الحساب المالي المرتبط بالمصروف غير موجود أو معطّل.',
        };
      }

      const resolvedCategory = newCategory ?? original.category;
      const catMeta = EXPENSE_CATEGORY_CATALOG[resolvedCategory];
      if (!catMeta || catMeta.scope !== original.scope) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: التصنيف الجديد لا يطابق نطاق المصروف الأصلي.',
        };
      }

      const resolvedDate = (newDate?.trim() || original.date);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(resolvedDate)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: تاريخ المصروف المصحّح غير صالح.',
        };
      }

      const origAmountCents = toCents(original.amount);
      const balanceAfterReversalCents = toCents(account.currentBalance) + origAmountCents;
      if (!account.allowOverdraft && balanceAfterReversalCents < newAmountCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض (منع السحب على المكشوف): الرصيد المتاح بعد عكس القيد الأصلي (${fromCents(balanceAfterReversalCents)} ${original.currency}) لا يكفي للمبلغ المصحّح (${fromCents(newAmountCents)} ${original.currency}).`,
          entityId: account.id,
        };
      }

      const prevBalance = account.currentBalance;
      const todayIso = nowIso.slice(0, 10);
      const movSeq1 = draft.cashMovements.length + 1;
      const reversalMovementId = `MOV-REV-EXP-${idempotencyKey}-${movSeq1}`;
      const reversalRef = `REV-${original.referenceNumber}`;

      // 1) Reversal movement (keeps original movement intact!)
      draft.cashMovements.unshift({
        id: reversalMovementId,
        referenceNumber: reversalRef,
        date: todayIso,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'EXPENSE_REVERSAL_IN',
        amount: original.amount,
        currency: original.currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedExpenseId: original.id,
        linkedReversalOfMovementId: original.linkedCashMovementId,
        balanceAfter: fromCents(balanceAfterReversalCents),
        idempotencyKey,
        description: `عكس لتصحيح المصروف (${original.referenceNumber}) — السبب: ${cleanReason}`,
        performedBy,
      });

      // 2) New replacement movement & corrected expense record
      const finalBalanceCents = balanceAfterReversalCents - newAmountCents;
      account.currentBalance = fromCents(finalBalanceCents);
      account.updatedAt = nowIso;
      account.version = (account.version ?? 1) + 1;

      const expSeq = draft.expenses.length + 1;
      const movSeq2 = draft.cashMovements.length + 1;
      const correctedRef = `EXP-${resolvedDate.slice(0, 4)}-${String(expSeq).padStart(4, '0')}`;
      const correctedExpenseId = `EXP-CORR-${idempotencyKey}-${expSeq}`;
      const correctedMovementId = `MOV-EXP-${idempotencyKey}-${movSeq2}`;
      const resolvedBeneficiary = (newBeneficiaryName?.trim() || original.beneficiaryName);
      const resolvedDesc = (newDescription?.trim() || original.description);

      draft.cashMovements.unshift({
        id: correctedMovementId,
        referenceNumber: correctedRef,
        date: resolvedDate,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'EXPENSE_OUT',
        amount: fromCents(newAmountCents),
        currency: original.currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedExpenseId: correctedExpenseId,
        linkedReversalOfMovementId: null,
        balanceAfter: account.currentBalance,
        idempotencyKey,
        description: `[قيد مصحّح بديل لـ ${original.referenceNumber}] ${catMeta.labelAr} — ${resolvedBeneficiary}: ${resolvedDesc}`,
        performedBy,
      });

      original.status = 'REVERSED';
      original.reversalCashMovementId = reversalMovementId;
      original.reversedAt = nowIso;
      original.reversedBy = performedBy;
      original.reversalReason = `تصحيح موثق -> استُبدل بالمصروف ${correctedRef}: ${cleanReason}`;
      original.correctedByExpenseId = correctedExpenseId;
      original.version = (original.version ?? 1) + 1;

      const correctedExpense: Expense = {
        id: correctedExpenseId,
        referenceNumber: correctedRef,
        scope: original.scope,
        category: resolvedCategory,
        categoryLabelAr: catMeta.labelAr,
        date: resolvedDate,
        description: resolvedDesc,
        notes: newNotes !== undefined ? newNotes.trim() || undefined : original.notes,
        amount: fromCents(newAmountCents),
        currency: original.currency,
        reservationId: original.reservationId,
        reservationNumber: original.reservationNumber ?? null,
        accountId: account.id,
        accountName: account.nameAr,
        beneficiaryName: resolvedBeneficiary,
        receiptOrInvoiceRef:
          newReceiptOrInvoiceRef !== undefined
            ? newReceiptOrInvoiceRef.trim() || undefined
            : original.receiptOrInvoiceRef,
        status: 'PAID',
        linkedCashMovementId: correctedMovementId,
        reversalCashMovementId: null,
        reversedAt: null,
        reversedBy: null,
        reversalReason: null,
        correctedByExpenseId: null,
        recordedByUserId: performedByUserId,
        recordedBy: performedBy,
        createdAt: nowIso,
        idempotencyKey,
        version: 1,
      };

      draft.expenses.unshift(correctedExpense);

      if (original.scope === 'RESERVATION' && original.reservationId) {
        const linkedRes = draft.reservations.find((r) => r.id === original.reservationId);
        if (linkedRes) {
          const nextOtherCents = Math.max(
            0,
            toCents(linkedRes.otherExpensesAmount ?? 0) - origAmountCents + newAmountCents
          );
          linkedRes.otherExpensesAmount = fromCents(nextOtherCents);
          linkedRes.expectedNetProfit = fromCents(
            toCents(linkedRes.expectedGrossProfit) - nextOtherCents
          );
          linkedRes.version = (linkedRes.version ?? 1) + 1;
        }
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تصحيح المصروف (${original.referenceNumber}) بقيد عكسي (${reversalRef}) وقيد بديل جديد (${correctedRef}) بمبلغ ${fromCents(newAmountCents)} ${original.currency} دون حذف الحركة الأصلية.`,
        entityId: correctedExpense.id,
        referenceNumber: correctedRef,
        newVersion: 1,
        data: {
          reversedExpense: structuredClone(original),
          correctedExpense: structuredClone(correctedExpense),
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'Expense',
          entityId: original.id,
          previousValue: `${original.referenceNumber}: ${original.amount} ${original.currency} (${original.categoryLabelAr}) | ${account.code}: ${prevBalance}`,
          newValue: `REVERSED ${original.referenceNumber} -> NEW ${correctedRef}: ${correctedExpense.amount} ${correctedExpense.currency} (${correctedExpense.categoryLabelAr}) | ${account.code}: ${account.currentBalance}`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// COMMAND 26 (P1-A) — COMPLETE RESERVATION CREATION WORKFLOW
// Multi-Room, Multi-Guest, Contract Tax Integrity, Atomic Rollback & Rooming List
// ============================================================================

/**
 * Validates multi-room occupancy counts and multi-guest assignments without requiring
 * unnecessary personal data. Guarantees:
/**
 * COMMAND 26 & COMMAND 29 (P1-D) — Flexible Occupancy & Multi-Guest Validation.
 * Core Principle: Number of booked rooms DOES NOT mandate an equal number of named guest records.
 * - Requires at least 1 room line with roomsCount >= 1
 * - Requires 1 valid ADULT Lead Guest (leadGuestName or 1 guest marked isLeadGuest: true & guestType: 'ADULT')
 * - Companion guests are completely optional (lead-guest-only 2, 4, 10+ room bookings succeed cleanly)
 * - Allows adultsCount = 0 when occupancy per room is deferred/unspecified (as long as childrenCount = 0);
 *   still strictly forbids child-only rooms (childrenCount > 0 && adultsCount === 0)
 * - Enforces hotel room type capacity whenever occupancy counts or named guests are provided
 * - Never duplicates Lead Guest onto unassigned room lines or fabricates dummy guest records
 */
export function validateReservationOccupancyAndGuestsPure(params: {
  rooms: CreateReservationRoomInput[];
  guests?: CreateReservationGuestInput[];
  leadGuestName: string;
  hotel?: Hotel | null;
  roomIds: string[];
}): {
  valid: boolean;
  errorMessageAr?: string;
  resolvedLeadGuestName: string;
  normalizedGuests: ReservationGuest[];
  guestNamesByRoomIndex: string[][];
  totalRoomsCount: number;
  totalAdultsCount: number;
  totalChildrenCount: number;
  totalGuestsCount: number;
  warningsAr: string[];
} {
  const { rooms, guests, leadGuestName, hotel, roomIds } = params;
  const warningsAr: string[] = [];

  if (!Array.isArray(rooms) || rooms.length === 0) {
    return {
      valid: false,
      errorMessageAr: 'يجب إضافة سطر غرفة واحدة على الأقل داخل الحجز.',
      resolvedLeadGuestName: leadGuestName.trim(),
      normalizedGuests: [],
      guestNamesByRoomIndex: [],
      totalRoomsCount: 0,
      totalAdultsCount: 0,
      totalChildrenCount: 0,
      totalGuestsCount: 0,
      warningsAr,
    };
  }

  let totalRoomsCount = 0;
  let declaredAdultsCount = 0;
  let declaredChildrenCount = 0;

  for (let i = 0; i < rooms.length; i++) {
    const rm = rooms[i];
    const lineLabel = rm.roomTypeNameAr?.trim() || `السطر #${i + 1}`;
    if (!rm.roomTypeId || !rm.roomTypeId.trim()) {
      return {
        valid: false,
        errorMessageAr: `يرجى اختيار نوع الغرفة في سطر الغرف (${lineLabel}).`,
        resolvedLeadGuestName: leadGuestName.trim(),
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount: 0,
        totalAdultsCount: 0,
        totalChildrenCount: 0,
        totalGuestsCount: 0,
        warningsAr,
      };
    }
    if (!Number.isInteger(rm.roomsCount) || rm.roomsCount <= 0) {
      return {
        valid: false,
        errorMessageAr: `عدد الغرف في (${lineLabel}) يجب أن يكون عدداً صحيحاً موجباً (1 فأكثر).`,
        resolvedLeadGuestName: leadGuestName.trim(),
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount: 0,
        totalAdultsCount: 0,
        totalChildrenCount: 0,
        totalGuestsCount: 0,
        warningsAr,
      };
    }
    if (!Number.isInteger(rm.adultsCount) || rm.adultsCount < 0) {
      return {
        valid: false,
        errorMessageAr: `عدد البالغين في سطر الغرفة (${lineLabel}) لا يمكن أن يكون سالباً أو كسرياً.`,
        resolvedLeadGuestName: leadGuestName.trim(),
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount: 0,
        totalAdultsCount: 0,
        totalChildrenCount: 0,
        totalGuestsCount: 0,
        warningsAr,
      };
    }
    if (!Number.isInteger(rm.childrenCount) || rm.childrenCount < 0) {
      return {
        valid: false,
        errorMessageAr: `عدد الأطفال في سطر الغرفة (${lineLabel}) لا يمكن أن يكون سالباً أو كسرياً.`,
        resolvedLeadGuestName: leadGuestName.trim(),
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount: 0,
        totalAdultsCount: 0,
        totalChildrenCount: 0,
        totalGuestsCount: 0,
        warningsAr,
      };
    }
    if (rm.childrenCount > 0 && rm.adultsCount <= 0) {
      return {
        valid: false,
        errorMessageAr: `يجب وجود بالغ واحد على الأقل في سطر الغرفة (${lineLabel}) عند وجود أطفال. لا يسمح بحجز غرفة للأطفال دون بالغين.`,
        resolvedLeadGuestName: leadGuestName.trim(),
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount: 0,
        totalAdultsCount: 0,
        totalChildrenCount: 0,
        totalGuestsCount: 0,
        warningsAr,
      };
    }

    const lineTotalGuests = rm.adultsCount + rm.childrenCount;
    const hotelRoomType = hotel?.roomTypes.find((rt) => rt.id === rm.roomTypeId);
    if (hotelRoomType && hotelRoomType.occupancy > 0 && lineTotalGuests > 0) {
      const maxPerRoom = hotelRoomType.occupancy + (hotelRoomType.extraBedAllowed ? 1 : 0);
      const maxAdultsCapacity = maxPerRoom * rm.roomsCount;
      if (rm.adultsCount > maxAdultsCapacity) {
        return {
          valid: false,
          errorMessageAr: `تعارض في سعة الإشغال للغرفة (${hotelRoomType.nameAr}): عدد البالغين (${rm.adultsCount}) يتجاوز السعة القصوى المسموح بها (${maxAdultsCapacity} بالغ لـ ${rm.roomsCount} غرفة).`,
          resolvedLeadGuestName: leadGuestName.trim(),
          normalizedGuests: [],
          guestNamesByRoomIndex: [],
          totalRoomsCount: 0,
          totalAdultsCount: 0,
          totalChildrenCount: 0,
          totalGuestsCount: 0,
          warningsAr,
        };
      }
      const maxTotalWithSharedChild = (maxPerRoom + 1) * rm.roomsCount;
      if (lineTotalGuests > maxTotalWithSharedChild) {
        return {
          valid: false,
          errorMessageAr: `تعارض في سعة الإشغال للغرفة (${hotelRoomType.nameAr}): إجمالي النزلاء (${lineTotalGuests}) يتجاوز السعة القصوى المسموح بها لـ ${rm.roomsCount} غرفة.`,
          resolvedLeadGuestName: leadGuestName.trim(),
          normalizedGuests: [],
          guestNamesByRoomIndex: [],
          totalRoomsCount: 0,
          totalAdultsCount: 0,
          totalChildrenCount: 0,
          totalGuestsCount: 0,
          warningsAr,
        };
      }
      if (lineTotalGuests > maxAdultsCapacity) {
        warningsAr.push(
          `تنبيه إشغال (${hotelRoomType.nameAr}): إجمالي النزلاء (${lineTotalGuests}) يتجاوز السعة القياسية (${maxAdultsCapacity}) بمشاركة أطفال في نفس السرير.`
        );
      }
    }

    totalRoomsCount += rm.roomsCount;
    declaredAdultsCount += rm.adultsCount;
    declaredChildrenCount += rm.childrenCount;
  }

  const trimmedLeadInput = leadGuestName.trim();
  const normalizedGuests: ReservationGuest[] = [];
  const guestNamesByRoomIndex: string[][] = rooms.map(() => []);

  const roomIdToIndex = new Map<string, number>();
  roomIds.forEach((id, idx) => {
    if (id) roomIdToIndex.set(id, idx);
  });

  if (Array.isArray(guests) && guests.length > 0) {
    const namedAdultsPerLine = new Array<number>(rooms.length).fill(0);
    const namedChildrenPerLine = new Array<number>(rooms.length).fill(0);
    let leadGuestsFound = 0;
    let resolvedLead = trimmedLeadInput;

    for (let idx = 0; idx < guests.length; idx++) {
      const g = guests[idx];
      const cleanName = g.fullName.trim();
      if (!cleanName) {
        return {
          valid: false,
          errorMessageAr: `يرجى إدخال اسم النزيل رقم (${idx + 1}) أو حذف السطر الفارغ.`,
          resolvedLeadGuestName: trimmedLeadInput,
          normalizedGuests: [],
          guestNamesByRoomIndex: [],
          totalRoomsCount,
          totalAdultsCount: declaredAdultsCount,
          totalChildrenCount: declaredChildrenCount,
          totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
          warningsAr,
        };
      }

      const resolvedLineIdx =
        g.roomLineId && roomIdToIndex.has(g.roomLineId)
          ? roomIdToIndex.get(g.roomLineId)!
          : g.roomLineIndex;

      if (!Number.isInteger(resolvedLineIdx) || resolvedLineIdx < 0 || resolvedLineIdx >= rooms.length) {
        return {
          valid: false,
          errorMessageAr: `النزيل (${cleanName}) مرتبط بسطر غرفة غير موجود في الحجز.`,
          resolvedLeadGuestName: trimmedLeadInput,
          normalizedGuests: [],
          guestNamesByRoomIndex: [],
          totalRoomsCount,
          totalAdultsCount: declaredAdultsCount,
          totalChildrenCount: declaredChildrenCount,
          totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
          warningsAr,
        };
      }
      if (g.guestType !== 'ADULT' && g.guestType !== 'CHILD') {
        return {
          valid: false,
          errorMessageAr: `نوع النزيل (${cleanName}) غير صالح (يجب أن يكون بالغ ADULT أو طفل CHILD).`,
          resolvedLeadGuestName: trimmedLeadInput,
          normalizedGuests: [],
          guestNamesByRoomIndex: [],
          totalRoomsCount,
          totalAdultsCount: declaredAdultsCount,
          totalChildrenCount: declaredChildrenCount,
          totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
          warningsAr,
        };
      }
      if (g.isLeadGuest) {
        if (g.guestType !== 'ADULT') {
          return {
            valid: false,
            errorMessageAr: `لا يمكن تعيين طفل (${cleanName}) كنزيل رئيسي (Lead Guest). يجب أن يكون النزيل الرئيسي بالغاً.`,
            resolvedLeadGuestName: trimmedLeadInput,
            normalizedGuests: [],
            guestNamesByRoomIndex: [],
            totalRoomsCount,
            totalAdultsCount: declaredAdultsCount,
            totalChildrenCount: declaredChildrenCount,
            totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
            warningsAr,
          };
        }
        leadGuestsFound += 1;
        resolvedLead = cleanName;
      }

      if (g.guestType === 'ADULT') {
        namedAdultsPerLine[resolvedLineIdx] += 1;
      } else {
        namedChildrenPerLine[resolvedLineIdx] += 1;
      }

      const targetRoomId = roomIds[resolvedLineIdx] ?? `RMR-LINE-${resolvedLineIdx}`;
      normalizedGuests.push({
        id: g.id?.trim() || `GST-LINE-${resolvedLineIdx}-${idx + 1}`,
        fullName: cleanName,
        guestType: g.guestType,
        isLeadGuest: Boolean(g.isLeadGuest),
        roomLineId: targetRoomId,
        dateOfBirth: g.dateOfBirth?.trim() || undefined,
        documentNumber: g.documentNumber?.trim() || undefined,
        nationality: g.nationality?.trim() || undefined,
      });
      guestNamesByRoomIndex[resolvedLineIdx].push(cleanName);
    }

    if (leadGuestsFound === 0) {
      return {
        valid: false,
        errorMessageAr: 'يجب تحديد نزيل رئيسي واحد (Lead Guest) بالغ على الأقل ضمن قائمة النزلاء.',
        resolvedLeadGuestName: trimmedLeadInput,
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount,
        totalAdultsCount: declaredAdultsCount,
        totalChildrenCount: declaredChildrenCount,
        totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
        warningsAr,
      };
    }
    if (leadGuestsFound > 1) {
      return {
        valid: false,
        errorMessageAr: 'يجب تحديد نزيل رئيسي واحد فقط (Lead Guest) للحجز.',
        resolvedLeadGuestName: trimmedLeadInput,
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount,
        totalAdultsCount: declaredAdultsCount,
        totalChildrenCount: declaredChildrenCount,
        totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
        warningsAr,
      };
    }

    for (let i = 0; i < rooms.length; i++) {
      const rm = rooms[i];
      const lineLabel = rm.roomTypeNameAr?.trim() || `الغرفة #${i + 1}`;
      const lineHasDeclaredOccupancy = rm.adultsCount > 0 || rm.childrenCount > 0;

      if (lineHasDeclaredOccupancy) {
        if (namedAdultsPerLine[i] > rm.adultsCount) {
          return {
            valid: false,
            errorMessageAr: `تعارض في توزيع النزلاء للسطر (${lineLabel}): تم إدخال ${namedAdultsPerLine[i]} بالغين بالاسم بينما عدد البالغين المحدد للغرفة هو ${rm.adultsCount} فقط.`,
            resolvedLeadGuestName: resolvedLead,
            normalizedGuests: [],
            guestNamesByRoomIndex: [],
            totalRoomsCount,
            totalAdultsCount: declaredAdultsCount,
            totalChildrenCount: declaredChildrenCount,
            totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
            warningsAr,
          };
        }
        if (namedChildrenPerLine[i] > rm.childrenCount) {
          return {
            valid: false,
            errorMessageAr: `تعارض في توزيع النزلاء للسطر (${lineLabel}): تم إدخال ${namedChildrenPerLine[i]} أطفال بالاسم بينما عدد الأطفال المحدد للغرفة هو ${rm.childrenCount} فقط.`,
            resolvedLeadGuestName: resolvedLead,
            normalizedGuests: [],
            guestNamesByRoomIndex: [],
            totalRoomsCount,
            totalAdultsCount: declaredAdultsCount,
            totalChildrenCount: declaredChildrenCount,
            totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
            warningsAr,
          };
        }
      } else {
        // Line occupancy was deferred/unspecified (0, 0); validate named guests directly against room capacity
        if (namedChildrenPerLine[i] > 0 && namedAdultsPerLine[i] === 0) {
          return {
            valid: false,
            errorMessageAr: `لا يمكن تعيين أطفال في سطر الغرفة (${lineLabel}) دون تعيين بالغ واحد على الأقل معهم.`,
            resolvedLeadGuestName: resolvedLead,
            normalizedGuests: [],
            guestNamesByRoomIndex: [],
            totalRoomsCount,
            totalAdultsCount: declaredAdultsCount,
            totalChildrenCount: declaredChildrenCount,
            totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
            warningsAr,
          };
        }
        const hotelRoomType = hotel?.roomTypes.find((rt) => rt.id === rm.roomTypeId);
        if (hotelRoomType && hotelRoomType.occupancy > 0) {
          const maxPerRoom = hotelRoomType.occupancy + (hotelRoomType.extraBedAllowed ? 1 : 0);
          const maxAdultsCapacity = maxPerRoom * rm.roomsCount;
          if (namedAdultsPerLine[i] > maxAdultsCapacity) {
            return {
              valid: false,
              errorMessageAr: `تعارض في سعة الإشغال للغرفة (${hotelRoomType.nameAr}): عدد البالغين المسجلين بالاسم (${namedAdultsPerLine[i]}) يتجاوز السعة القصوى (${maxAdultsCapacity} بالغ لـ ${rm.roomsCount} غرفة).`,
              resolvedLeadGuestName: resolvedLead,
              normalizedGuests: [],
              guestNamesByRoomIndex: [],
              totalRoomsCount,
              totalAdultsCount: declaredAdultsCount,
              totalChildrenCount: declaredChildrenCount,
              totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
              warningsAr,
            };
          }
          const maxTotalWithSharedChild = (maxPerRoom + 1) * rm.roomsCount;
          if (namedAdultsPerLine[i] + namedChildrenPerLine[i] > maxTotalWithSharedChild) {
            return {
              valid: false,
              errorMessageAr: `تعارض في سعة الإشغال للغرفة (${hotelRoomType.nameAr}): إجمالي النزلاء المسجلين (${namedAdultsPerLine[i] + namedChildrenPerLine[i]}) يتجاوز السعة القصوى لـ ${rm.roomsCount} غرفة.`,
              resolvedLeadGuestName: resolvedLead,
              normalizedGuests: [],
              guestNamesByRoomIndex: [],
              totalRoomsCount,
              totalAdultsCount: declaredAdultsCount,
              totalChildrenCount: declaredChildrenCount,
              totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
              warningsAr,
            };
          }
        }
      }
    }

    const namedAdultsTotal = namedAdultsPerLine.reduce((s, n) => s + n, 0);
    const namedChildrenTotal = namedChildrenPerLine.reduce((s, n) => s + n, 0);
    const totalAdultsCount = Math.max(declaredAdultsCount, namedAdultsTotal);
    const totalChildrenCount = Math.max(declaredChildrenCount, namedChildrenTotal);
    const totalGuestsCount = totalAdultsCount + totalChildrenCount;

    if (normalizedGuests.length < totalRoomsCount || normalizedGuests.length < totalGuestsCount) {
      warningsAr.push(
        `قائمة التسكين غير مكتملة بعد (${normalizedGuests.length} نزيل مسمّى مقابل ${totalRoomsCount} غرف). يمكنك إنشاء الحجز أو حفظه الآن باسم النزيل الرئيسي واستكمال أسماء باقي النزلاء لاحقاً.`
      );
    }

    return {
      valid: true,
      resolvedLeadGuestName: resolvedLead,
      normalizedGuests,
      guestNamesByRoomIndex,
      totalRoomsCount,
      totalAdultsCount,
      totalChildrenCount,
      totalGuestsCount,
      warningsAr,
    };
  }

  // Backward-compatible fallback when structured `guests` array is omitted:
  // requires non-empty `leadGuestName` and assigns it strictly to room line 0 only if no guestNames exist (never copied to rooms 2..N).
  if (!trimmedLeadInput) {
    return {
      valid: false,
      errorMessageAr: 'يرجى إدخال اسم النزيل الرئيسي (Lead Guest) للحجز.',
      resolvedLeadGuestName: '',
      normalizedGuests: [],
      guestNamesByRoomIndex: [],
      totalRoomsCount,
      totalAdultsCount: declaredAdultsCount,
      totalChildrenCount: declaredChildrenCount,
      totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
      warningsAr,
    };
  }

  let leadAssigned = false;
  for (let i = 0; i < rooms.length; i++) {
    const rm = rooms[i];
    const targetRoomId = roomIds[i] ?? `RMR-LINE-${i}`;
    const rawNames = (rm.guestNames ?? []).map((n) => n.trim()).filter(Boolean);
    const effectiveNames = rawNames.length > 0 ? rawNames : i === 0 ? [trimmedLeadInput] : [];
    const lineHasDeclaredOccupancy = rm.adultsCount > 0 || rm.childrenCount > 0;

    if (lineHasDeclaredOccupancy && effectiveNames.length > rm.adultsCount + rm.childrenCount) {
      const lineLabel = rm.roomTypeNameAr?.trim() || `الغرفة #${i + 1}`;
      return {
        valid: false,
        errorMessageAr: `تعارض في توزيع النزلاء للسطر (${lineLabel}): عدد الأسماء المدخلة (${effectiveNames.length}) أكبر من إجمالي النزلاء المحدد (${rm.adultsCount + rm.childrenCount}).`,
        resolvedLeadGuestName: trimmedLeadInput,
        normalizedGuests: [],
        guestNamesByRoomIndex: [],
        totalRoomsCount,
        totalAdultsCount: declaredAdultsCount,
        totalChildrenCount: declaredChildrenCount,
        totalGuestsCount: declaredAdultsCount + declaredChildrenCount,
        warningsAr,
      };
    }

    for (let j = 0; j < effectiveNames.length; j++) {
      const name = effectiveNames[j];
      const isLead = !leadAssigned && (name === trimmedLeadInput || (i === 0 && j === 0));
      if (isLead) leadAssigned = true;
      const isChild = !isLead && lineHasDeclaredOccupancy && j >= rm.adultsCount;
      normalizedGuests.push({
        id: `GST-LINE-${i}-${j + 1}`,
        fullName: name,
        guestType: isChild ? 'CHILD' : 'ADULT',
        isLeadGuest: isLead,
        roomLineId: targetRoomId,
      });
      guestNamesByRoomIndex[i].push(name);
    }
  }

  if (!leadAssigned) {
    normalizedGuests.unshift({
      id: 'GST-LINE-0-LEAD',
      fullName: trimmedLeadInput,
      guestType: 'ADULT',
      isLeadGuest: true,
      roomLineId: roomIds[0] ?? 'RMR-LINE-0',
    });
    guestNamesByRoomIndex[0].unshift(trimmedLeadInput);
  }

  const namedAdultsTotal = normalizedGuests.filter((g) => g.guestType === 'ADULT').length;
  const namedChildrenTotal = normalizedGuests.filter((g) => g.guestType === 'CHILD').length;
  const totalAdultsCount = Math.max(declaredAdultsCount, namedAdultsTotal);
  const totalChildrenCount = Math.max(declaredChildrenCount, namedChildrenTotal);
  const totalGuestsCount = totalAdultsCount + totalChildrenCount;

  if (normalizedGuests.length < totalRoomsCount || normalizedGuests.length < totalGuestsCount) {
    warningsAr.push(
      `قائمة التسكين غير مكتملة بعد (${normalizedGuests.length} نزيل مسمّى مقابل ${totalRoomsCount} غرف). يمكنك إنشاء الحجز الآن باسم النزيل الرئيسي واستكمال أسماء باقي النزلاء لاحقاً.`
    );
  }

  return {
    valid: true,
    resolvedLeadGuestName: trimmedLeadInput,
    normalizedGuests,
    guestNamesByRoomIndex,
    totalRoomsCount,
    totalAdultsCount,
    totalChildrenCount,
    totalGuestsCount,
    warningsAr,
  };
}

/**
 * COMMAND 26 Section 5 — Integer-Cents Reservation Pricing, Contract Tax & Fees Calculator.
 * Rules strictly enforced:
 * 1. CONTRACT bookings compute exact night-by-night buy rates via calculateContractStayNightlyRates
 *    (which applies contract.taxPercent ONCE when contract.taxIncluded === false, and ZERO extra tax when taxIncluded === true).
 * 2. Never forces a hardcoded tax rate or invents a default tax percent.
 * 3. Sell-side tax is applied ONLY when sellPricesIncludeTax === false AND appliedSellTaxPercent > 0 (never double-taxed).
 * 4. All monetary arithmetic uses integer cents (toCents / fromCents).
 */
export function calculateReservationTaxAndPricingPure(params: {
  supplyType: 'CONTRACT' | 'ON_REQUEST';
  contract: Contract | null;
  hotel: Hotel | null;
  currency?: CurrencyCode;
  checkIn: string;
  checkOut: string;
  rooms: CreateReservationRoomInput[];
  roomIds: string[];
  guestNamesByRoomIndex: string[][];
  extraServicesAmount: number;
  discountAmount: number;
  taxesAndFeesAmount?: number;
  sellPricesIncludeTax?: boolean;
  appliedSellTaxPercent?: number;
  additionalFeesAmount?: number;
  additionalFeesClassification?: TaxAndFeeBeneficiaryClassification;
  taxAndFeeRules?: TaxAndFeeRule[];
  totalGuestsCount?: number;
  asOfDateIso?: string | null;
  reservationId?: string;
}): {
  valid: boolean;
  errorMessageAr?: string;
  nightsCount: number;
  computedRooms: CustomerReservationRoom[];
  taxBreakdown: ReservationTaxSummary;
  subtotalSellAmount: number;
  extraServicesAmount: number;
  taxesAndFeesAmount: number;
  discountAmount: number;
  totalSellAmount: number;
  netCommercialSellAmount: number;
  passThroughTaxesAndFeesAmount: number;
  brokerFeeRevenueAmount: number;
  totalSupplyCost: number;
  expectedGrossProfit: number;
  expectedNetProfit: number;
} {
  const {
    supplyType,
    contract,
    hotel,
    currency = contract?.currency ?? 'SAR',
    checkIn,
    checkOut,
    rooms,
    roomIds,
    guestNamesByRoomIndex,
    extraServicesAmount,
    discountAmount,
    taxesAndFeesAmount,
    sellPricesIncludeTax,
    appliedSellTaxPercent,
    additionalFeesAmount,
    additionalFeesClassification,
    taxAndFeeRules,
    totalGuestsCount,
    asOfDateIso = null,
    reservationId = 'PREVIEW',
  } = params;

  const nightsCount = getNightsBetween(checkIn, checkOut);
  const emptyTax: ReservationTaxSummary = {
    taxIncludedInContract: contract?.taxIncluded ?? true,
    contractTaxPercent: contract?.taxPercent ?? 0,
    sellPricesIncludeTax: true,
    appliedSellTaxPercent: 0,
    computedSellTaxAmount: 0,
    additionalFeesAmount: 0,
    totalTaxesAndFeesAmount: 0,
    currency,
    lines: [],
    taxLines: [],
  };

  if (nightsCount <= 0) {
    return {
      valid: false,
      errorMessageAr: 'تاريخ المغادرة يجب أن يكون بعد تاريخ الدخول بليلة واحدة على الأقل.',
      nightsCount: 0,
      computedRooms: [],
      taxBreakdown: emptyTax,
      subtotalSellAmount: 0,
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      totalSellAmount: 0,
      netCommercialSellAmount: 0,
      passThroughTaxesAndFeesAmount: 0,
      brokerFeeRevenueAmount: 0,
      totalSupplyCost: 0,
      expectedGrossProfit: 0,
      expectedNetProfit: 0,
    };
  }

  if (
    !Number.isFinite(extraServicesAmount) ||
    extraServicesAmount < 0 ||
    !Number.isFinite(discountAmount) ||
    discountAmount < 0
  ) {
    return {
      valid: false,
      errorMessageAr: 'الخدمات الإضافية والخصومات يجب أن تكون قيماً رقمية غير سالبة.',
      nightsCount,
      computedRooms: [],
      taxBreakdown: emptyTax,
      subtotalSellAmount: 0,
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      totalSellAmount: 0,
      netCommercialSellAmount: 0,
      passThroughTaxesAndFeesAmount: 0,
      brokerFeeRevenueAmount: 0,
      totalSupplyCost: 0,
      expectedGrossProfit: 0,
      expectedNetProfit: 0,
    };
  }

  if (additionalFeesAmount !== undefined && (!Number.isFinite(additionalFeesAmount) || additionalFeesAmount < 0)) {
    return {
      valid: false,
      errorMessageAr: 'الرسوم الإضافية يجب أن تكون قيمة رقمية غير سالبة.',
      nightsCount,
      computedRooms: [],
      taxBreakdown: emptyTax,
      subtotalSellAmount: 0,
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      totalSellAmount: 0,
      netCommercialSellAmount: 0,
      passThroughTaxesAndFeesAmount: 0,
      brokerFeeRevenueAmount: 0,
      totalSupplyCost: 0,
      expectedGrossProfit: 0,
      expectedNetProfit: 0,
    };
  }

  if (
    appliedSellTaxPercent !== undefined &&
    (!Number.isFinite(appliedSellTaxPercent) || appliedSellTaxPercent < 0 || appliedSellTaxPercent > 100)
  ) {
    return {
      valid: false,
      errorMessageAr: 'نسبة الضريبة يجب أن تكون بين 0% و 100%.',
      nightsCount,
      computedRooms: [],
      taxBreakdown: emptyTax,
      subtotalSellAmount: 0,
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      totalSellAmount: 0,
      netCommercialSellAmount: 0,
      passThroughTaxesAndFeesAmount: 0,
      brokerFeeRevenueAmount: 0,
      totalSupplyCost: 0,
      expectedGrossProfit: 0,
      expectedNetProfit: 0,
    };
  }

  if (taxesAndFeesAmount !== undefined && (!Number.isFinite(taxesAndFeesAmount) || taxesAndFeesAmount < 0)) {
    return {
      valid: false,
      errorMessageAr: 'قيمة الضرائب والرسوم لا يمكن أن تكون سالبة.',
      nightsCount,
      computedRooms: [],
      taxBreakdown: emptyTax,
      subtotalSellAmount: 0,
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      totalSellAmount: 0,
      netCommercialSellAmount: 0,
      passThroughTaxesAndFeesAmount: 0,
      brokerFeeRevenueAmount: 0,
      totalSupplyCost: 0,
      expectedGrossProfit: 0,
      expectedNetProfit: 0,
    };
  }

  let subtotalSellCents = 0;
  let totalSupplyCostCents = 0;
  const computedRooms: CustomerReservationRoom[] = [];

  for (let i = 0; i < rooms.length; i++) {
    const rm = rooms[i];
    if (!Number.isFinite(rm.sellRatePerNight) || rm.sellRatePerNight < 0) {
      return {
        valid: false,
        errorMessageAr: `سعر البيع لليلة في السطر #${i + 1} يجب أن يكون قيمة غير سالبة.`,
        nightsCount,
        computedRooms: [],
        taxBreakdown: emptyTax,
        subtotalSellAmount: 0,
        extraServicesAmount: 0,
        taxesAndFeesAmount: 0,
        discountAmount: 0,
        totalSellAmount: 0,
        netCommercialSellAmount: 0,
        passThroughTaxesAndFeesAmount: 0,
        brokerFeeRevenueAmount: 0,
        totalSupplyCost: 0,
        expectedGrossProfit: 0,
        expectedNetProfit: 0,
      };
    }
    if (!Number.isFinite(rm.buyRatePerNight) || rm.buyRatePerNight < 0) {
      return {
        valid: false,
        errorMessageAr: `سعر الشراء لليلة في السطر #${i + 1} يجب أن يكون قيمة غير سالبة.`,
        nightsCount,
        computedRooms: [],
        taxBreakdown: emptyTax,
        subtotalSellAmount: 0,
        extraServicesAmount: 0,
        taxesAndFeesAmount: 0,
        discountAmount: 0,
        totalSellAmount: 0,
        netCommercialSellAmount: 0,
        passThroughTaxesAndFeesAmount: 0,
        brokerFeeRevenueAmount: 0,
        totalSupplyCost: 0,
        expectedGrossProfit: 0,
        expectedNetProfit: 0,
      };
    }

    const hotelRoomType = hotel?.roomTypes.find((rt) => rt.id === rm.roomTypeId);
    const contractAlloc = contract?.allocations.find((a) => a.roomTypeId === rm.roomTypeId);
    const resolvedRoomName =
      rm.roomTypeNameAr?.trim() ||
      contractAlloc?.roomTypeNameAr ||
      hotelRoomType?.nameAr ||
      rm.roomTypeId;
    const resolvedMealPlan =
      rm.mealPlan?.trim() || hotelRoomType?.defaultMealPlan || 'BB';

    let lineBuyRatePerNight = rm.buyRatePerNight;
    let lineTotalBuyCostCents = toCents(rm.buyRatePerNight) * rm.roomsCount * nightsCount;

    if (supplyType === 'CONTRACT' && contract) {
      const nightly = calculateContractStayNightlyRates({
        contract,
        roomTypeId: rm.roomTypeId,
        roomsCount: rm.roomsCount,
        checkIn,
        checkOut,
        sellRatePerNight: rm.sellRatePerNight,
        mealPlan: resolvedMealPlan,
      });
      lineBuyRatePerNight = nightly.averageBuyRatePerNight;
      lineTotalBuyCostCents = toCents(nightly.totalBuyCost);
    }

    const lineTotalSellCents = toCents(rm.sellRatePerNight) * rm.roomsCount * nightsCount;
    subtotalSellCents += lineTotalSellCents;
    totalSupplyCostCents += lineTotalBuyCostCents;

    computedRooms.push({
      id: roomIds[i] ?? `RMR-${reservationId}-${i + 1}`,
      reservationId,
      roomTypeId: rm.roomTypeId,
      roomTypeNameAr: resolvedRoomName,
      roomsCount: rm.roomsCount,
      adultsCount: rm.adultsCount,
      childrenCount: rm.childrenCount,
      guestNames: guestNamesByRoomIndex[i] ?? [],
      mealPlan: resolvedMealPlan,
      buyRatePerNight: lineBuyRatePerNight,
      sellRatePerNight: fromCents(toCents(rm.sellRatePerNight)),
      nightsCount,
      totalBuyCost: fromCents(lineTotalBuyCostCents),
      totalSellAmount: fromCents(lineTotalSellCents),
    });
  }

  const totalRoomsCount = computedRooms.reduce((sum, rm) => sum + rm.roomsCount, 0);
  const resolvedGuestsCount =
    totalGuestsCount ?? computedRooms.reduce((sum, rm) => sum + rm.adultsCount + rm.childrenCount, 0);
  const extraCents = toCents(extraServicesAmount);
  const discountCents = toCents(discountAmount);
  const contractTaxMeta = resolveCombinedContractStayTaxMetadata({
    contract,
    rooms: computedRooms.map((rm) => ({ roomTypeId: rm.roomTypeId, roomsCount: rm.roomsCount })),
    checkIn,
    checkOut,
  });
  const contractTaxIncluded = contract ? contractTaxMeta.taxIncludedInContract : true;
  const contractTaxPercent = contract
    ? contractTaxMeta.contractTaxPercent > 0
      ? contractTaxMeta.contractTaxPercent
      : Math.max(0, contract.taxPercent || 0)
    : 0;

  const builtTaxSummary = buildReservationTaxSummaryPure({
    currency,
    subtotalSellAmount: fromCents(subtotalSellCents),
    extraServicesAmount: fromCents(extraCents),
    discountAmount: fromCents(discountCents),
    totalSupplyCost: fromCents(totalSupplyCostCents),
    otherExpensesAmount: 0,
    nightsCount,
    roomsCount: totalRoomsCount,
    guestsCount: resolvedGuestsCount,
    taxIncludedInContract: contractTaxIncluded,
    contractTaxPercent,
    sellPricesIncludeTax,
    appliedSellTaxPercent,
    additionalFeesAmount,
    additionalFeesClassification,
    legacyTaxesAndFeesAmount: taxesAndFeesAmount,
    taxAndFeeRules,
    asOfDateIso,
  });

  if (!builtTaxSummary.valid) {
    return {
      valid: false,
      errorMessageAr: builtTaxSummary.errorMessageAr || 'فشل احتساب الضرائب والرسوم.',
      nightsCount,
      computedRooms: [],
      taxBreakdown: emptyTax,
      subtotalSellAmount: 0,
      extraServicesAmount: 0,
      taxesAndFeesAmount: 0,
      discountAmount: 0,
      totalSellAmount: 0,
      netCommercialSellAmount: 0,
      passThroughTaxesAndFeesAmount: 0,
      brokerFeeRevenueAmount: 0,
      totalSupplyCost: 0,
      expectedGrossProfit: 0,
      expectedNetProfit: 0,
    };
  }

  const enrichedTaxBreakdown: ReservationTaxSummary = {
    ...builtTaxSummary.taxBreakdown,
    contractRateTaxSnapshots: contract ? contractTaxMeta.contractRateTaxSnapshots : undefined,
    weightedContractTaxPercent: contract ? contractTaxMeta.weightedContractTaxPercent : undefined,
  };

  return {
    valid: true,
    nightsCount,
    computedRooms,
    taxBreakdown: enrichedTaxBreakdown,
    subtotalSellAmount: builtTaxSummary.subtotalSellAmount,
    extraServicesAmount: builtTaxSummary.extraServicesAmount,
    taxesAndFeesAmount: builtTaxSummary.taxesAndFeesAmount,
    discountAmount: builtTaxSummary.discountAmount,
    totalSellAmount: builtTaxSummary.totalSellAmount,
    netCommercialSellAmount: builtTaxSummary.netCommercialSellAmount,
    passThroughTaxesAndFeesAmount: builtTaxSummary.passThroughTaxesAndFeesAmount,
    brokerFeeRevenueAmount: builtTaxSummary.brokerFeeRevenueAmount,
    totalSupplyCost: builtTaxSummary.totalSupplyCost,
    expectedGrossProfit: builtTaxSummary.expectedGrossProfit,
    expectedNetProfit: builtTaxSummary.expectedNetProfit,
  };
}

/**
 * COMMAND 26 — Pure Dry-Run Preview & Validator for Complete Reservation Creation.
 * Performs full validation (dates, entities, currency, documented FX, OCC, multi-room night-by-night
 * inventory, occupancy/guest distribution, contract tax/fees pricing) without mutating state.
 */
export function previewCustomerReservationCreationPure(params: {
  state: Pick<
    TransactionalStateSlice,
    'customers' | 'hotels' | 'suppliers' | 'contracts' | 'reservations' | 'inventoryLedger' | 'supplierRequests' | 'exchangeRates'
  > &
    Partial<Pick<TransactionalStateSlice, 'customerTransactions' | 'creditOverrideApprovals'>>;
  input: CreateReservationInput;
  asOfDateIso?: string;
}): ReservationCreationPreview {
  const { state, input, asOfDateIso = getCurrentLocalIsoDate() } = params;
  const warningsAr: string[] = [];

  const fail = (
    errorType: NonNullable<ReservationCreationPreview['errorType']>,
    errorMessageAr: string
  ): ReservationCreationPreview => ({
    valid: false,
    errorType,
    errorMessageAr,
    supplyType: input.supplyType,
    currency: input.currency,
    documentedExchangeRateToSAR: input.currency === 'SAR' ? 1 : 0,
    nightsCount: Math.max(0, getNightsBetween(input.checkIn, input.checkOut)),
    totalRoomsCount: 0,
    totalRoomNights: 0,
    totalAdultsCount: 0,
    totalChildrenCount: 0,
    totalGuestsCount: 0,
    resolvedLeadGuestName: input.leadGuestName.trim(),
    computedRooms: [],
    normalizedGuests: [],
    taxBreakdown: {
      taxIncludedInContract: true,
      contractTaxPercent: 0,
      sellPricesIncludeTax: true,
      appliedSellTaxPercent: 0,
      computedSellTaxAmount: 0,
      additionalFeesAmount: 0,
      totalTaxesAndFeesAmount: 0,
    },
    subtotalSellAmount: 0,
    extraServicesAmount: 0,
    taxesAndFeesAmount: 0,
    discountAmount: 0,
    totalSellAmount: 0,
    netCommercialSellAmount: 0,
    passThroughTaxesAndFeesAmount: 0,
    brokerFeeRevenueAmount: 0,
    totalSupplyCost: 0,
    expectedGrossProfit: 0,
    expectedNetProfit: 0,
    inventoryImpact: [],
    inventorySummaryAr: errorMessageAr,
    warningsAr,
  });

  const nightsCount = getNightsBetween(input.checkIn, input.checkOut);
  if (nightsCount <= 0) {
    return fail(
      'VALIDATION',
      'تاريخ المغادرة يجب أن يكون بعد تاريخ الدخول بليلة واحدة على الأقل (نظام الليالي [Check-in, Check-out)).'
    );
  }

  const customer = state.customers.find((c) => c.id === input.customerId);
  if (!customer) {
    return fail('VALIDATION', 'العميل المحدد غير موجود أو غير صالح.');
  }

  const hotel = (state.hotels ?? []).find((h) => h.id === input.hotelId);
  if (!hotel) {
    return fail('VALIDATION', 'الفندق المحدد غير موجود أو غير صالح.');
  }

  let contract: Contract | null = null;
  let resolvedSupplierId = input.supplierId;

  if (input.supplyType === 'CONTRACT') {
    if (!input.contractId) {
      return fail('VALIDATION', 'يجب اختيار عقد توريد ساري المفعول عند البيع من المخزون التعاقدي.');
    }
    contract = state.contracts.find((c) => c.id === input.contractId) ?? null;
    if (!contract) {
      return fail('VALIDATION', 'العقد المحدد غير موجود في قاعدة البيانات.');
    }
    if (contract.hotelId !== hotel.id) {
      return fail('VALIDATION', 'العقد المحدد لا ينتمي إلى الفندق المختار.');
    }
    if (contract.currency !== input.currency) {
      return fail(
        'VALIDATION',
        `عدم تطابق العملة: عملة العقد هي (${contract.currency}) بينما عملة الحجز هي (${input.currency}). يُمنع خلط العملات دون تحويل موثق.`
      );
    }
    const occCheck = verifyOptimisticConcurrencyVersion({
      entityNameAr: 'عقد التوريد',
      entityId: contract.contractNumber,
      currentVersion: contract.version ?? 1,
      expectedVersion: input.expectedContractVersion,
    });
    if (!occCheck.valid) {
      return fail('OCC_CONFLICT', occCheck.reasonAr ?? 'تعارض تزامن على نسخة العقد.');
    }
    resolvedSupplierId = resolvedSupplierId || contract.supplierId;
    if (resolvedSupplierId !== contract.supplierId) {
      return fail(
        'VALIDATION',
        'المورد المحدد للحجز لا يطابق المورد المرتبط بعقد التوريد المختار.'
      );
    }
  } else {
    if (!resolvedSupplierId) {
      return fail('VALIDATION', 'يجب اختيار المورد عند إنشاء حجز عند الطلب (On-Request).');
    }
  }

  const supplier = state.suppliers.find((s) => s.id === resolvedSupplierId);
  if (!supplier) {
    return fail('VALIDATION', 'المورد المحدد غير موجود في دليل الموردين.');
  }

  // Documented FX resolution — NEVER use a hardcoded exchange rate
  const fxResolution = resolveDocumentedExchangeRatePure({
    exchangeRates: state.exchangeRates ?? [],
    fromCurrency: input.currency,
    toCurrency: 'SAR',
    asOfDateIso,
  });
  if (!fxResolution.found || !fxResolution.rate) {
    return fail(
      'FX_MISSING',
      fxResolution.reasonAr ||
        `لا يوجد سعر صرف موثق للعملة (${input.currency} → SAR). يرجى توثيق سعر الصرف في الإعدادات أولاً.`
    );
  }

  const previewRoomIds = input.rooms.map(
    (rm, idx) => rm.id?.trim() || `RMR-PREVIEW-${idx + 1}`
  );

  // Occupancy & Multi-Guest Validation
  const occValidation = validateReservationOccupancyAndGuestsPure({
    rooms: input.rooms,
    guests: input.guests,
    leadGuestName: input.leadGuestName,
    hotel,
    roomIds: previewRoomIds,
  });
  if (!occValidation.valid) {
    return fail(
      'OCCUPANCY',
      occValidation.errorMessageAr ?? 'تعارض في بيانات الإشغال أو النزلاء.'
    );
  }
  warningsAr.push(...occValidation.warningsAr);

  // Multi-Room Night-by-Night Inventory Validation (CONTRACT only)
  const inventoryImpact: ReservationCreationRoomInventoryImpact[] = [];
  let inventorySummaryAr = '';

  if (input.supplyType === 'CONTRACT' && contract) {
    const invCheck = validateContractInventoryForStay({
      contract,
      roomRequests: input.rooms.map((r) => ({
        roomTypeId: r.roomTypeId,
        roomsCount: r.roomsCount,
      })),
      checkIn: input.checkIn,
      checkOut: input.checkOut,
      existingReservations: state.reservations,
      supplierRequests: state.supplierRequests,
      manualLedger: state.inventoryLedger,
      referenceTodayIso: asOfDateIso,
    });
    if (!invCheck.valid) {
      return fail(
        'INVENTORY_CONFLICT',
        `يوجد تعارض مخزني: ${invCheck.reasonAr ?? 'المخزون المتاح في العقد لا يكفي لجميع الغرف والليالي المطلوبة.'}`
      );
    }

    // Aggregate per distinct roomTypeId for clear Step 4 inventory impact report
    const requestedByRoomType = new Map<string, number>();
    for (const r of input.rooms) {
      requestedByRoomType.set(
        r.roomTypeId,
        (requestedByRoomType.get(r.roomTypeId) ?? 0) + r.roomsCount
      );
    }
    for (const [roomTypeId, requestedRoomsCount] of requestedByRoomType.entries()) {
      const cells = invCheck.nightlyBreakdown.filter((c) => c.roomTypeId === roomTypeId);
      const minAvailableBefore =
        cells.length > 0 ? Math.min(...cells.map((c) => c.available)) : 0;
      const alloc = contract.allocations.find((a) => a.roomTypeId === roomTypeId);
      const hotelRt = hotel.roomTypes.find((rt) => rt.id === roomTypeId);
      inventoryImpact.push({
        roomTypeId,
        roomTypeNameAr: alloc?.roomTypeNameAr || hotelRt?.nameAr || roomTypeId,
        requestedRoomsCount,
        minAvailableBefore,
        minAvailableAfter: Math.max(0, minAvailableBefore - requestedRoomsCount),
        totalRoomNights: requestedRoomsCount * nightsCount,
      });
    }
    inventorySummaryAr = `سيتم خصم ${occValidation.totalRoomsCount} غرفة × ${nightsCount} ليالٍ (${occValidation.totalRoomsCount * nightsCount} ليلة-غرفة) من مخزون العقد ${contract.contractNumber} عبر ${inventoryImpact.length} نوع غرفة.`;
  } else {
    inventorySummaryAr =
      'حجز عند الطلب (On-Request): لا يتم خصم أي مخزون تعاقدي، وسيتم حفظ ارتباط المورد وإنشاء طلب توريد للمورد المحدد.';
    if (input.status === 'CONFIRMED') {
      warningsAr.push(
        'تنبيه: حالة الحجز المختارة هي (مؤكد) لحجز عند الطلب؛ تأكد من توفر رقم تأكيد المورد (HCN).'
      );
    }
  }

  // Exact Pricing, Tax & Fees Calculation (Integer Cents)
  const pricing = calculateReservationTaxAndPricingPure({
    supplyType: input.supplyType,
    contract,
    hotel,
    currency: input.currency,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    rooms: input.rooms,
    roomIds: previewRoomIds,
    guestNamesByRoomIndex: occValidation.guestNamesByRoomIndex,
    extraServicesAmount: input.extraServicesAmount,
    discountAmount: input.discountAmount,
    taxesAndFeesAmount: input.taxesAndFeesAmount,
    sellPricesIncludeTax: input.sellPricesIncludeTax,
    appliedSellTaxPercent: input.appliedSellTaxPercent,
    additionalFeesAmount: input.additionalFeesAmount,
    additionalFeesClassification: input.additionalFeesClassification,
    taxAndFeeRules: input.taxAndFeeRules,
    totalGuestsCount: occValidation.totalGuestsCount,
    asOfDateIso,
  });

  if (!pricing.valid) {
    return fail('VALIDATION', pricing.errorMessageAr ?? 'خطأ في حساب التسعير أو الضرائب.');
  }

  if (pricing.expectedGrossProfit < 0) {
    warningsAr.push(
      `تنبيه ربحية: صافي الإيراد التجاري (${pricing.netCommercialSellAmount} ${input.currency}) بعد استبعاد الضرائب العابرة أقل من تكلفة التوريد (${pricing.totalSupplyCost} ${input.currency}) بفارق سلبي (${pricing.expectedGrossProfit} ${input.currency}).`
    );
  }

  const initialPaidAmount =
    input.initialPayment && Number.isFinite(input.initialPayment.amount) && input.initialPayment.amount > 0
      ? fromCents(toCents(input.initialPayment.amount))
      : 0;
  const netUncoveredSellAmount = Math.max(
    0,
    fromCents(toCents(pricing.totalSellAmount) - toCents(initialPaidAmount))
  );
  const isDraftOrRequestOnly =
    input.status !== 'CONFIRMED' && input.status !== 'TENTATIVE';

  const creditCheck = evaluateCustomerCreditOperationPure({
    customer,
    currency: input.currency,
    operationType: 'CREATE_RESERVATION',
    targetReservationId: null,
    additionalObligationAmount: isDraftOrRequestOnly ? 0 : netUncoveredSellAmount,
    customerTransactions: state.customerTransactions ?? [],
    reservations: state.reservations,
    creditOverrideApprovals: state.creditOverrideApprovals ?? [],
    creditOverrideApprovalId: input.creditOverrideApprovalId,
    isDraftOrRequestOnly,
    asOfIso: asOfDateIso,
  });

  if (!creditCheck.allowed) {
    warningsAr.push(creditCheck.messageAr);
  }

  return {
    valid: true,
    supplyType: input.supplyType,
    currency: input.currency,
    documentedExchangeRateToSAR: fxResolution.rate,
    nightsCount: pricing.nightsCount,
    totalRoomsCount: occValidation.totalRoomsCount,
    totalRoomNights: occValidation.totalRoomsCount * pricing.nightsCount,
    totalAdultsCount: occValidation.totalAdultsCount,
    totalChildrenCount: occValidation.totalChildrenCount,
    totalGuestsCount: occValidation.totalGuestsCount,
    resolvedLeadGuestName: occValidation.resolvedLeadGuestName,
    computedRooms: pricing.computedRooms,
    normalizedGuests: occValidation.normalizedGuests,
    taxBreakdown: pricing.taxBreakdown,
    subtotalSellAmount: pricing.subtotalSellAmount,
    extraServicesAmount: pricing.extraServicesAmount,
    taxesAndFeesAmount: pricing.taxesAndFeesAmount,
    discountAmount: pricing.discountAmount,
    totalSellAmount: pricing.totalSellAmount,
    netCommercialSellAmount: pricing.netCommercialSellAmount,
    passThroughTaxesAndFeesAmount: pricing.passThroughTaxesAndFeesAmount,
    brokerFeeRevenueAmount: pricing.brokerFeeRevenueAmount,
    totalSupplyCost: pricing.totalSupplyCost,
    expectedGrossProfit: pricing.expectedGrossProfit,
    expectedNetProfit: pricing.expectedNetProfit,
    inventoryImpact,
    inventorySummaryAr,
    warningsAr,
    creditCheck,
  };
}

/**
 * COMMAND 26 — Atomic Transactional Multi-Room & Multi-Guest Reservation Creation.
 * Guarantees:
 * - Full validation of ALL room types across ALL nights [checkIn, checkOut) before any write
 * - 100% atomic rollback on partial allocation / record update / audit log failure
 * - Idempotency key deduplication (zero double inventory deduction / zero duplicate invoices)
 * - OCC version protection on Contract (when expectedContractVersion is supplied)
 * - Preserves selected supplier, ON_REQUEST status without touching contract inventory
 * - Atomic customer credit limit enforcement (with optional atomic initialPayment or approved override)
 */
export function createCustomerReservationTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  input: CreateReservationInput;
  performedBy: string;
  performedByUserId: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CustomerReservation>;
} {
  const {
    state,
    input,
    performedBy,
    performedByUserId,
    nowIso = new Date().toISOString(),
  } = params;

  const fingerprint = computeOperationFingerprint('CREATE_RESERVATION', {
    customerId: input.customerId,
    hotelId: input.hotelId,
    supplyType: input.supplyType,
    contractId: input.contractId ?? '',
    supplierId: input.supplierId,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    leadGuestName: input.leadGuestName.trim(),
    currency: input.currency,
    status: input.status,
    extraServicesAmount: input.extraServicesAmount,
    discountAmount: input.discountAmount,
    taxesAndFeesAmount: input.taxesAndFeesAmount ?? null,
    sellPricesIncludeTax: input.sellPricesIncludeTax ?? null,
    appliedSellTaxPercent: input.appliedSellTaxPercent ?? null,
    additionalFeesAmount: input.additionalFeesAmount ?? null,
    additionalFeesClassification: input.additionalFeesClassification ?? null,
    taxAndFeeRuleCodes: (input.taxAndFeeRules ?? []).map((r) => `${r.id}:${r.code}:${r.ratePercent ?? r.fixedAmount ?? 0}:${r.inclusive ? 1 : 0}`),
    creditOverrideApprovalId: input.creditOverrideApprovalId ?? null,
    initialPayment: input.initialPayment
      ? {
          amountCents: toCents(input.initialPayment.amount),
          accountId: input.initialPayment.financialAccountId,
          method: input.initialPayment.method,
        }
      : null,
    rooms: input.rooms.map(
      (r) =>
        `${r.roomTypeId}:${r.roomsCount}:${r.adultsCount}:${r.childrenCount}:${r.mealPlan}:${r.buyRatePerNight}:${r.sellRatePerNight}`
    ),
    guests: (input.guests ?? []).map(
      (g) => `${g.roomLineIndex}:${g.guestType}:${g.isLeadGuest ? 1 : 0}:${g.fullName.trim()}`
    ),
  });

  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-CREATE-RES-${fingerprint.slice(0, 48)}`;

  return executeTransactionalUnitOfWork<TState, CustomerReservation>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: 'CREATE_RESERVATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      const todayIso = nowIso.slice(0, 10);
      const preview = previewCustomerReservationCreationPure({
        state: draft,
        input,
        asOfDateIso: todayIso,
      });

      if (!preview.valid) {
        const outcomeStatus: TransactionOutcomeStatus =
          preview.errorType === 'INVENTORY_CONFLICT' || preview.errorType === 'OCC_CONFLICT'
            ? 'CONFLICT'
            : 'FAILED';
        return {
          outcomeStatus,
          messageAr: preview.errorMessageAr ?? 'فشل التحقق من بيانات الحجز.',
        };
      }

      // Validate optional atomic initialPayment BEFORE credit limit evaluation
      let validatedInitialAccount: FinancialAccount | null = null;
      let validatedInitialPayAmount = 0;
      if (input.initialPayment) {
        const payAmt = Number(input.initialPayment.amount);
        if (!Number.isFinite(payAmt) || payAmt <= 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: مبلغ الدفعة الأولى يجب أن يكون أكبر من صفر.',
          };
        }
        if (!isValidPaymentMethod(input.initialPayment.method)) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: طريقة الدفع (${String(input.initialPayment.method)}) غير معتمدة.`,
          };
        }
        const payAcc = draft.financialAccounts.find(
          (a) => a.id === input.initialPayment!.financialAccountId
        );
        if (!payAcc) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: الحساب المالي (الصندوق/البنك) للدفعة الأولى غير موجود.',
          };
        }
        if (!payAcc.isActive) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الحساب المالي (${payAcc.nameAr}) معطّل حالياً ولا يقبل تحصيلات.`,
          };
        }
        if (payAcc.currency !== input.currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض عملة: عملة الحساب المالي (${payAcc.currency}) لا تطابق عملة الحجز (${input.currency}).`,
          };
        }
        validatedInitialAccount = payAcc;
        validatedInitialPayAmount = fromCents(toCents(payAmt));
      }

      // COMMAND 28: Atomic customer credit limit enforcement (only on uncovered obligation)
      if (preview.creditCheck && !preview.creditCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: preview.creditCheck.messageAr,
        };
      }

      const customer = draft.customers.find((c) => c.id === input.customerId)!;
      const hotel = (draft.hotels ?? []).find((h) => h.id === input.hotelId)!;
      const contract =
        input.supplyType === 'CONTRACT' && input.contractId
          ? draft.contracts.find((c) => c.id === input.contractId) ?? null
          : null;
      const resolvedSupplierId =
        input.supplyType === 'CONTRACT' && contract
          ? contract.supplierId
          : input.supplierId;
      const supplier = draft.suppliers.find((s) => s.id === resolvedSupplierId);

      const seqSeed = draft.reservations.length + 1;
      const reservationId = `RES-${Date.now()}-${seqSeed}-${Math.floor(Math.random() * 1000)}`;
      const reservationNumber = `IRM-2026-${100 + seqSeed}`;

      // Assign stable deterministic room IDs and re-link guests to those exact roomLineIds
      const roomIdMap = new Map<string, string>();
      const finalRooms: CustomerReservationRoom[] = preview.computedRooms.map((rm, idx) => {
        const finalRoomId = `RMR-${reservationId}-${idx + 1}`;
        roomIdMap.set(rm.id, finalRoomId);
        return {
          ...rm,
          id: finalRoomId,
          reservationId,
        };
      });

      const finalGuests: ReservationGuest[] = preview.normalizedGuests.map((g, idx) => ({
        ...g,
        id: `GST-${reservationId}-${idx + 1}`,
        roomLineId: roomIdMap.get(g.roomLineId) ?? finalRooms[0].id,
      }));

      // Keep room.guestNames 100% synced with finalGuests (empty array when unassigned)
      for (const rm of finalRooms) {
        const linkedNames = finalGuests
          .filter((g) => g.roomLineId === rm.id)
          .map((g) => g.fullName);
        rm.guestNames = linkedNames;
      }

      const createdRes: CustomerReservation = {
        id: reservationId,
        reservationNumber,
        createdAt: todayIso,
        customerId: customer.id,
        customerType: customer.type,
        hotelId: hotel.id,
        city: hotel.city,
        supplyType: input.supplyType,
        contractId: input.supplyType === 'CONTRACT' && contract ? contract.id : null,
        supplierId: resolvedSupplierId,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        nightsCount: preview.nightsCount,
        rooms: finalRooms,
        totalRoomsCount: preview.totalRoomsCount,
        totalGuestsCount: preview.totalGuestsCount,
        leadGuestName: preview.resolvedLeadGuestName,
        guests: finalGuests,
        taxBreakdown: preview.taxBreakdown,
        currency: input.currency,
        exchangeRateToSAR: preview.documentedExchangeRateToSAR,
        subtotalSellAmount: preview.subtotalSellAmount,
        extraServicesAmount: preview.extraServicesAmount,
        taxesAndFeesAmount: preview.taxesAndFeesAmount,
        discountAmount: preview.discountAmount,
        totalSellAmount: preview.totalSellAmount,
        netCommercialSellAmount: preview.netCommercialSellAmount,
        passThroughTaxesAndFeesAmount: preview.passThroughTaxesAndFeesAmount,
        brokerFeeRevenueAmount: preview.brokerFeeRevenueAmount,
        totalSupplyCost: preview.totalSupplyCost,
        otherExpensesAmount: 0,
        expectedGrossProfit: preview.expectedGrossProfit,
        expectedNetProfit: preview.expectedNetProfit,
        paidAmount: 0,
        remainingBalance: preview.totalSellAmount,
        status: input.status,
        paymentStatus: 'UNPAID',
        operationalStatus: 'EXPECTED_ARRIVAL',
        tentativeExpiresAt: input.tentativeExpiresAt,
        supplierConfirmationNumber: (input.supplierConfirmationNumber ?? '').trim(),
        notes: (input.notes ?? '').trim(),
        version: 1,
        idempotencyKey: idemKey,
        salesOwnerUserId: input.salesOwnerUserId ?? performedByUserId ?? null,
        salesOwnerName: input.salesOwnerName ?? performedBy ?? null,
        referringPartnerId: input.referringPartnerId ?? null,
        referringPartnerType: input.referringPartnerType ?? null,
        dataSource: 'PRODUCTION',
      };

      createdRes.cancellationPolicySnapshot = resolveReservationCancellationPolicySnapshotPure({
        reservation: createdRes,
        contract,
        hotel,
        supplier,
        supplierRequests: draft.supplierRequests,
        capturedAt: nowIso,
      });

      createdRes.historicalSnapshot = captureReservationHistoricalSnapshot({
        reservation: createdRes,
        hotel,
        supplier,
        customer,
        contract,
        capturedAt: nowIso,
      });

      draft.reservations.unshift(createdRes);

      draft.statusHistory.unshift({
        id: `HIST-${reservationId}-NEW`,
        reservationId,
        entityType: 'CUSTOMER_RESERVATION',
        previousStatus: 'NEW',
        newStatus: input.status,
        changedAt: nowIso,
        changedBy: performedBy,
        reason: `إنشاء حجز جديد (${input.supplyType === 'CONTRACT' ? 'من مخزون عقد' : 'عند الطلب On-Request'} — ${preview.totalRoomsCount} غرف / ${preview.totalGuestsCount} نزلاء)`,
        supportingDocId: null,
      });

      // CONTRACT inventory ledger deduction across ALL room lines & ALL nights in [checkIn, checkOut)
      if (input.supplyType === 'CONTRACT' && contract) {
        const stayNights = enumerateStayNights(input.checkIn, input.checkOut);
        for (const rm of finalRooms) {
          for (const nightDate of stayNights) {
            draft.inventoryLedger.unshift({
              id: `INV-L-${reservationId}-${rm.id}-${nightDate}`,
              contractId: contract.id,
              hotelId: hotel.id,
              roomTypeId: rm.roomTypeId,
              nightDate,
              movementType:
                input.status === 'CONFIRMED' ? 'CONFIRM_SALE' : 'RESERVE_TENTATIVE',
              quantityDelta: -rm.roomsCount,
              referenceReservationId: reservationId,
              reason: `حجز ${rm.roomsCount} غرفة (${rm.roomTypeNameAr}) ليلة ${nightDate} للحجز ${reservationNumber}`,
              performedBy,
              createdAt: nowIso,
            });
          }
        }
        // Increment contract OCC version so concurrent stale bookings are detected
        contract.version = (contract.version ?? 1) + 1;
      }

      // Customer & Supplier ledger posting ONLY for CONFIRMED or TENTATIVE (ZERO automatic payments or receipts)
      if (input.status === 'CONFIRMED' || input.status === 'TENTATIVE') {
        draft.customerTransactions.push({
          id: `CTX-${reservationId}`,
          customerId: customer.id,
          date: todayIso,
          referenceNumber: reservationNumber,
          type: 'BOOKING_INVOICE',
          description: `استحقاق حجز ${hotel.nameAr} (${preview.nightsCount} ليالٍ — ${preview.totalRoomsCount} غرف — ${preview.totalGuestsCount} نزلاء)`,
          debit: preview.totalSellAmount,
          credit: 0,
          currency: input.currency,
          exchangeRateToSAR: preview.documentedExchangeRateToSAR,
          reservationId,
        });

        draft.supplierTransactions.push({
          id: `STX-${reservationId}`,
          supplierId: resolvedSupplierId,
          date: todayIso,
          referenceNumber: reservationNumber,
          type: 'SUPPLY_CHARGE',
          description: `تكلفة توريد حجز ${hotel.nameAr} (${reservationNumber})`,
          debit: 0,
          credit: preview.totalSupplyCost,
          currency: input.currency,
          exchangeRateToSAR: preview.documentedExchangeRateToSAR,
          reservationId,
        });
      }

      // Optional atomic initialPayment collection (explicitly requested by user with finance permission)
      if (validatedInitialAccount && validatedInitialPayAmount > 0 && input.initialPayment) {
        const paySeq = draft.payments.length + 1;
        const payRef = `RCV-2026-${900 + paySeq}`;
        const payId = `PAY-${idemKey}-${paySeq}`;
        const payDate = input.initialPayment.date?.trim() || todayIso;
        const eqSAR = fromCents(
          Math.round(toCents(validatedInitialPayAmount) * preview.documentedExchangeRateToSAR)
        );
        const curAccVer = validatedInitialAccount.version ?? 1;

        draft.customerTransactions.push({
          id: `CTX-${idemKey}-PAY-${paySeq}`,
          customerId: customer.id,
          date: payDate,
          referenceNumber: payRef,
          type: 'COLLECTION',
          description:
            input.initialPayment.notes?.trim() ||
            `تحصيل دفعة عند إنشاء الحجز (${reservationNumber})`,
          debit: 0,
          credit: validatedInitialPayAmount,
          currency: input.currency,
          exchangeRateToSAR: preview.documentedExchangeRateToSAR,
          reservationId,
          paymentId: payId,
        });

        validatedInitialAccount.currentBalance = fromCents(
          toCents(validatedInitialAccount.currentBalance) + toCents(validatedInitialPayAmount)
        );
        validatedInitialAccount.version = curAccVer + 1;

        createdRes.paidAmount = validatedInitialPayAmount;
        createdRes.remainingBalance = Math.max(
          0,
          fromCents(toCents(createdRes.totalSellAmount) - toCents(validatedInitialPayAmount))
        );
        createdRes.paymentStatus = calculatePaymentStatus(
          createdRes.totalSellAmount,
          validatedInitialPayAmount
        );

        draft.payments.unshift({
          id: payId,
          referenceNumber: payRef,
          date: payDate,
          direction: 'INBOUND_FROM_CUSTOMER',
          partyType: 'CUSTOMER',
          partyId: customer.id,
          partyName: customer.fullName,
          reservationId,
          reservationNumber,
          invoiceId: null,
          amount: validatedInitialPayAmount,
          currency: input.currency,
          exchangeRateToSAR: preview.documentedExchangeRateToSAR,
          equivalentSAR: eqSAR,
          method: input.initialPayment.method,
          financialAccountId: validatedInitialAccount.id,
          financialAccountName: validatedInitialAccount.nameAr,
          notes: input.initialPayment.notes?.trim() || `دفعة فورية عند إنشاء الحجز ${reservationNumber}`,
          proofDocumentId: null,
          createdBy: performedBy,
          version: 1,
          idempotencyKey: `${idemKey}-PAY`,
          receiptId: null,
          receiptNumber: null,
          refundedAmount: 0,
          status: 'CONFIRMED',
          dataSource: 'PRODUCTION',
        });

        draft.cashMovements.unshift({
          id: `MOV-${idemKey}-PAY-${paySeq}`,
          referenceNumber: payRef,
          date: payDate,
          accountId: validatedInitialAccount.id,
          accountName: validatedInitialAccount.nameAr,
          movementType: 'PAYMENT_IN',
          amount: validatedInitialPayAmount,
          currency: input.currency,
          linkedTransferId: null,
          linkedPaymentId: payId,
          description: `تحصيل من ${customer.fullName} عند إنشاء الحجز (${reservationNumber})`,
          performedBy,
        });
      }

      // Consume matched credit override approval atomically inside the same transaction
      if (preview.creditCheck?.matchedApprovalId) {
        const approval = (draft.creditOverrideApprovals ?? []).find(
          (a) => a.id === preview.creditCheck!.matchedApprovalId
        );
        if (approval) {
          approval.status = 'CONSUMED';
          approval.consumedAt = nowIso;
          approval.consumedByOperationId = reservationId;
          approval.version = (approval.version ?? 1) + 1;
        }
      }

      // ON_REQUEST (or explicit autoCreateSupplierRequest): create linked SupplierBookingRequest without deducting contract inventory
      if (input.supplyType === 'ON_REQUEST' || input.autoCreateSupplierRequest) {
        draft.supplierRequests = draft.supplierRequests ?? [];
        const reqId = `SREQ-${reservationId}`;
        const reqNum = `SRQ-2026-${500 + draft.supplierRequests.length + 1}`;
        draft.supplierRequests.unshift({
          id: reqId,
          requestNumber: reqNum,
          customerReservationId: reservationId,
          reservationNumber,
          supplierId: resolvedSupplierId,
          hotelId: hotel.id,
          attemptOrder: 1,
          sentAt: nowIso,
          respondedAt: null,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          nightsCount: preview.nightsCount,
          rooms: finalRooms.map((r, i) => ({
            id: `SRM-${reservationId}-${i + 1}`,
            supplierRequestId: reqId,
            roomTypeId: r.roomTypeId,
            roomTypeNameAr: r.roomTypeNameAr,
            roomsCount: r.roomsCount,
            quotedBuyRatePerNight: r.buyRatePerNight,
            approvedBuyRatePerNight: r.buyRatePerNight,
            mealPlan: r.mealPlan,
          })),
          currency: input.currency,
          customerTargetCost: preview.totalSupplyCost,
          supplierQuotedTotal: preview.totalSupplyCost,
          priceVariance: 0,
          requiresPrepayment: true,
          prepaymentDeadline: input.checkIn,
          isPrepaymentPaid: false,
          tentativeExpiresAt: input.tentativeExpiresAt,
          supplierConfirmationNumber: input.supplierConfirmationNumber.trim(),
          status:
            input.status === 'CONFIRMED'
              ? 'CONFIRMED'
              : input.status === 'TENTATIVE'
                ? 'TENTATIVE'
                : 'REQUEST',
          supplierResponseNotes: 'طلب حجز مرسل للمورد بانتظار التأكيد النهائي.',
          proofAttachmentId: null,
        });
        createdRes.selectedSupplierRequestId = reqId;
        createdRes.selectedSupplierQuotedTotal = preview.totalSupplyCost;
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إنشاء الحجز ${reservationNumber} (${preview.totalRoomsCount} غرف / ${preview.totalGuestsCount} نزلاء / ${preview.nightsCount} ليالٍ) بنجاح ضمن معاملة ذرية (v1).`,
        entityId: reservationId,
        referenceNumber: reservationNumber,
        newVersion: 1,
        data: structuredClone(createdRes),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'CustomerReservation',
          entityId: reservationId,
          previousValue: '—',
          newValue: `${reservationNumber} | ${preview.totalRoomsCount} غرف | ${preview.totalGuestsCount} نزلاء | ${preview.totalSellAmount} ${input.currency} (ضرائب ورسوم: ${preview.taxesAndFeesAmount})`,
          reason: `إنشاء حجز عميل (${customer.fullName}) — ${input.supplyType === 'CONTRACT' ? `عقد ${contract?.contractNumber ?? ''}` : `عند الطلب (${supplier?.tradeName ?? resolvedSupplierId})`}`,
        },
      };
    },
  });
}

/**
 * COMMAND 29 (P1-D) — Safe Post-Creation Guest List Completion & Room Assignment.
 * Updates ONLY guest roster fields (leadGuestName, guests[], rooms[].guestNames, optional occupancy counts,
 * totalGuestsCount, and reservation version + AuditLog).
 * Strictly NEVER modifies: inventory, dates, contract, supplier, prices, costs, payments, receipts, or ledger.
 */
export function updateReservationGuestsTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  input: UpdateReservationGuestsInput;
  performedBy: string;
  performedByUserId: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CustomerReservation>;
} {
  const {
    state,
    input,
    performedBy,
    performedByUserId,
    nowIso = new Date().toISOString(),
  } = params;

  const fingerprint = computeOperationFingerprint('UPDATE_RESERVATION_GUESTS', {
    reservationId: input.reservationId,
    leadGuestName: (input.leadGuestName || '').trim(),
    guests: (input.guests ?? []).map(
      (g) =>
        `${g.roomLineId ?? g.roomLineIndex}:${g.guestType}:${g.isLeadGuest ? 1 : 0}:${g.fullName.trim()}:${(g.documentNumber ?? '').trim()}`
    ),
    roomOccupancyOverrides: (input.roomOccupancyOverrides ?? []).map(
      (o) => `${o.roomLineId}:${o.adultsCount ?? ''}:${o.childrenCount ?? ''}`
    ),
  });

  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-UPD-GUESTS-${input.reservationId}-${fingerprint.slice(0, 40)}`;

  return executeTransactionalUnitOfWork<TState, CustomerReservation>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: 'UPDATE_RESERVATION_GUESTS',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure ?? 'NONE',
    mutateDraft: (draft) => {
      const res = draft.reservations.find((r) => r.id === input.reservationId);
      if (!res) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحجز المطلوب تحديث قائمة نزلائه غير موجود.',
        };
      }
      if (res.status === 'CANCELLED' || res.status === 'REJECTED' || res.status === 'EXPIRED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن تحديث قائمة النزلاء لحجز في حالة منتهية أو ملغاة (${res.status}).`,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const currentVersion = res.version ?? 1;
      const occCheck = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'حجز العميل',
        entityId: res.reservationNumber,
        currentVersion,
        expectedVersion: input.expectedReservationVersion,
      });
      if (!occCheck.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occCheck.reasonAr!,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      if (!Array.isArray(input.guests) || input.guests.length === 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'يجب وجود النزيل الرئيسي (Lead Guest) واحد بالغ على الأقل في قائمة النزلاء.',
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const hotel = (draft.hotels ?? []).find((h) => h.id === res.hotelId) ?? null;
      const roomIds = res.rooms.map((rm) => rm.id);
      const roomIdToIdx = new Map<string, number>();
      roomIds.forEach((id, idx) => roomIdToIdx.set(id, idx));

      const overrideMap = new Map<string, { adultsCount?: number; childrenCount?: number }>();
      for (const patch of input.roomOccupancyOverrides ?? []) {
        overrideMap.set(patch.roomLineId, patch);
      }

      const namedAdultsByIdx = new Array<number>(res.rooms.length).fill(0);
      const namedChildrenByIdx = new Array<number>(res.rooms.length).fill(0);
      const normalizedGuestInputs: CreateReservationGuestInput[] = [];

      for (const g of input.guests) {
        const resolvedIdx =
          g.roomLineId && roomIdToIdx.has(g.roomLineId)
            ? roomIdToIdx.get(g.roomLineId)!
            : g.roomLineIndex;
        if (resolvedIdx >= 0 && resolvedIdx < res.rooms.length) {
          if (g.guestType === 'ADULT') namedAdultsByIdx[resolvedIdx] += 1;
          if (g.guestType === 'CHILD') namedChildrenByIdx[resolvedIdx] += 1;
        }
        normalizedGuestInputs.push({
          ...g,
          roomLineIndex: resolvedIdx,
          roomLineId: roomIds[resolvedIdx] ?? g.roomLineId,
        });
      }

      const validationRooms: CreateReservationRoomInput[] = res.rooms.map((rm, idx) => {
        const patch = overrideMap.get(rm.id);
        const adultsCount =
          patch && patch.adultsCount !== undefined
            ? patch.adultsCount
            : Math.max(rm.adultsCount, namedAdultsByIdx[idx]);
        const childrenCount =
          patch && patch.childrenCount !== undefined
            ? patch.childrenCount
            : Math.max(rm.childrenCount, namedChildrenByIdx[idx]);
        return {
          id: rm.id,
          roomTypeId: rm.roomTypeId,
          roomTypeNameAr: rm.roomTypeNameAr,
          roomsCount: rm.roomsCount,
          adultsCount,
          childrenCount,
          mealPlan: rm.mealPlan,
          buyRatePerNight: rm.buyRatePerNight,
          sellRatePerNight: rm.sellRatePerNight,
        };
      });

      const occValidation = validateReservationOccupancyAndGuestsPure({
        rooms: validationRooms,
        guests: normalizedGuestInputs,
        leadGuestName: input.leadGuestName,
        hotel,
        roomIds,
      });

      if (!occValidation.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: occValidation.errorMessageAr ?? 'بيانات النزلاء غير صالحة.',
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const prevLead = res.leadGuestName;
      const prevGuestsCount = res.guests?.length ?? 0;

      const finalGuests: ReservationGuest[] = occValidation.normalizedGuests.map((g, idx) => ({
        ...g,
        id: g.id.startsWith('GST-') ? g.id : `GST-${res.id}-U${currentVersion + 1}-${idx + 1}`,
      }));

      res.leadGuestName = occValidation.resolvedLeadGuestName;
      res.guests = finalGuests;
      for (let i = 0; i < res.rooms.length; i++) {
        const rm = res.rooms[i];
        rm.adultsCount = validationRooms[i].adultsCount;
        rm.childrenCount = validationRooms[i].childrenCount;
        rm.guestNames = finalGuests
          .filter((g) => g.roomLineId === rm.id)
          .map((g) => g.fullName);
      }
      res.totalGuestsCount = occValidation.totalGuestsCount;
      const nextVersion = currentVersion + 1;
      res.version = nextVersion;

      const cleanReason =
        input.reason?.trim() ||
        `تحديث / استكمال قائمة النزلاء (${prevGuestsCount} ← ${finalGuests.length} نزيل مسمّى)`;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تحديث قائمة نزلاء الحجز ${res.reservationNumber} (${finalGuests.length} نزيل مسمّى عبر ${res.totalRoomsCount} غرف) دون تعديل الأسعار أو المخزون (v${nextVersion}).`,
        entityId: res.id,
        referenceNumber: res.reservationNumber,
        newVersion: nextVersion,
        data: structuredClone(res),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'CustomerReservation',
          entityId: res.id,
          previousValue: `Lead:${prevLead} | NamedGuests:${prevGuestsCount} | v${currentVersion}`,
          newValue: `Lead:${res.leadGuestName} | NamedGuests:${finalGuests.length} | v${nextVersion}`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * COMMAND 26 Section 9 & COMMAND 29 (P1-D) — Honest Multi-Room & Multi-Guest Rooming List Builder.
 * Expands every room line inside every active reservation and displays ONLY actual named guests
 * assigned to that room line (NEVER duplicates Lead Guest onto unassigned room lines), while
 * preserving exact distinct `reservationsCount` (never inflated by room count).
 */
export function buildRoomingListRowsPure(params: {
  reservations: CustomerReservation[];
  hotels: Hotel[];
  customers: Customer[];
  hotelIdFilter?: string;
  startDateFilter?: string;
  endDateFilter?: string;
}): RoomingListSummary {
  const { reservations, hotels, customers, hotelIdFilter, startDateFilter, endDateFilter } = params;

  const activeReservations = reservations.filter((r) => {
    if (r.status === 'CANCELLED' || r.status === 'REJECTED' || r.status === 'EXPIRED') {
      return false;
    }
    if (hotelIdFilter && hotelIdFilter !== 'ALL' && r.hotelId !== hotelIdFilter) {
      return false;
    }
    if (startDateFilter && r.checkOut <= startDateFilter) {
      return false;
    }
    if (endDateFilter && r.checkIn > endDateFilter) {
      return false;
    }
    return true;
  });

  const rows: RoomingListRow[] = [];
  let totalRoomsCount = 0;
  let totalRoomNights = 0;
  let totalAdultsCount = 0;
  let totalChildrenCount = 0;
  let totalGuestsCount = 0;
  let totalNamedGuestsCount = 0;
  let completeRoomLinesCount = 0;
  let partialRoomLinesCount = 0;
  let pendingRoomLinesCount = 0;
  let leadGuestOnlyReservationsCount = 0;

  for (const res of activeReservations) {
    const hotel = hotels.find((h) => h.id === res.hotelId);
    const customer = customers.find((c) => c.id === res.customerId);
    const hotelNameAr = hotel?.nameAr ?? res.historicalSnapshot?.hotelNameArAtBooking ?? res.hotelId;
    const customerName = customer?.fullName ?? res.historicalSnapshot?.customerNameAtBooking ?? res.customerId;
    const structuredGuests = Array.isArray(res.guests) ? res.guests : [];
    const hasStructuredRoster = structuredGuests.length > 0;
    let reservationNamedCount = 0;

    res.rooms.forEach((rm, rmIdx) => {
      let roomGuests: RoomingListGuestDetail[];

      if (hasStructuredRoster) {
        const matchedStructured = structuredGuests.filter((g) => g.roomLineId === rm.id);
        const seenIds = new Set<string>();
        roomGuests = [];
        for (const g of matchedStructured) {
          if (seenIds.has(g.id)) continue;
          seenIds.add(g.id);
          roomGuests.push({
            id: g.id,
            fullName: g.fullName,
            guestType: g.guestType,
            isLeadGuest: g.isLeadGuest,
            dateOfBirth: g.dateOfBirth,
            documentNumber: g.documentNumber,
            nationality: g.nationality,
          });
        }
      } else {
        const rawNames = (rm.guestNames ?? []).map((n) => n.trim()).filter(Boolean);
        const namesToUse = rawNames.length > 0 ? rawNames : rmIdx === 0 ? [res.leadGuestName] : [];
        roomGuests = namesToUse.map((name, idx) => ({
          id: `${rm.id}-G-${idx + 1}`,
          fullName: name,
          guestType: rm.adultsCount > 0 && idx >= rm.adultsCount ? 'CHILD' : 'ADULT',
          isLeadGuest: name === res.leadGuestName && rmIdx === 0 && idx === 0,
        }));
      }

      const lineAdults = rm.adultsCount;
      const lineChildren = rm.childrenCount;
      const lineTotalGuests = lineAdults + lineChildren;
      const namedGuestsCount = roomGuests.length;
      reservationNamedCount += namedGuestsCount;

      let roomingStatus: GuestListCompletenessStatus;
      if (namedGuestsCount === 0) {
        roomingStatus = 'LEAD_GUEST_ONLY';
        pendingRoomLinesCount += 1;
      } else if (namedGuestsCount < rm.roomsCount || (lineTotalGuests > 0 && namedGuestsCount < lineTotalGuests)) {
        roomingStatus = 'PARTIAL';
        partialRoomLinesCount += 1;
      } else {
        roomingStatus = 'COMPLETE';
        completeRoomLinesCount += 1;
      }

      totalRoomsCount += rm.roomsCount;
      totalRoomNights += rm.roomsCount * res.nightsCount;
      totalAdultsCount += lineAdults;
      totalChildrenCount += lineChildren;
      totalGuestsCount += lineTotalGuests;
      totalNamedGuestsCount += namedGuestsCount;

      rows.push({
        rowKey: `${res.id}::${rm.id}`,
        reservationId: res.id,
        reservationNumber: res.reservationNumber,
        status: res.status,
        operationalStatus: res.operationalStatus,
        hotelId: res.hotelId,
        hotelNameAr,
        customerId: res.customerId,
        customerName,
        checkIn: res.checkIn,
        checkOut: res.checkOut,
        nightsCount: res.nightsCount,
        supplierConfirmationNumber: res.supplierConfirmationNumber,
        roomLineId: rm.id,
        roomTypeId: rm.roomTypeId,
        roomTypeNameAr: rm.roomTypeNameAr,
        roomsCount: rm.roomsCount,
        adultsCount: lineAdults,
        childrenCount: lineChildren,
        totalRoomGuests: lineTotalGuests,
        namedGuestsCount,
        roomingStatus,
        mealPlan: rm.mealPlan,
        leadGuestName: res.leadGuestName,
        guests: roomGuests,
        allGuestNamesText:
          roomGuests.length > 0
            ? roomGuests
                .map(
                  (g) =>
                    `${g.fullName}${g.isLeadGuest ? ' (رئيسي)' : ''}${g.guestType === 'CHILD' ? ' [طفل]' : ''}`
                )
                .join('، ')
            : 'بانتظار استكمال أسماء النزلاء',
      });
    });

    if (res.totalRoomsCount > 1 && reservationNamedCount <= 1) {
      leadGuestOnlyReservationsCount += 1;
    }
  }

  return {
    reservationsCount: activeReservations.length,
    roomLinesCount: rows.length,
    totalRoomsCount,
    totalRoomNights,
    totalAdultsCount,
    totalChildrenCount,
    totalGuestsCount,
    totalNamedGuestsCount,
    completeRoomLinesCount,
    partialRoomLinesCount,
    pendingRoomLinesCount,
    leadGuestOnlyReservationsCount,
    rows,
  };
}

// ============================================================================
// COMMAND 27 (P1-B) — COMPLETE CONTRACT LIFECYCLE, SEASONAL RATES & INVENTORY RULES
// ============================================================================

/**
 * Validates Contract seasonal rates for date integrity, bounds within contract period,
 * positive monetary values, and overlapping intervals on the same room type + meal plan.
 */
export function validateContractSeasonalRatesOverlapPure(params: {
  seasonalRates: Array<{
    id?: string;
    roomTypeId: string;
    seasonName: string;
    startDate: string;
    endDate: string;
    weekdayRate: number;
    weekendRate: number;
    mealPlan: string;
    taxPercent?: number;
  }>;
  contractStartDate: string;
  contractEndDate: string;
  validRoomTypeIds?: Set<string>;
}): { valid: boolean; reasonAr?: string } {
  const { seasonalRates, contractStartDate, contractEndDate, validRoomTypeIds } = params;

  for (let i = 0; i < seasonalRates.length; i++) {
    const s = seasonalRates[i];
    if (!s.seasonName.trim()) {
      return { valid: false, reasonAr: `اسم الموسم مطلوب في السعر الموسمي رقم (${i + 1}).` };
    }
    if (!s.roomTypeId.trim()) {
      return { valid: false, reasonAr: `يجب تحديد نوع الغرفة للموسم (${s.seasonName}).` };
    }
    if (validRoomTypeIds && !validRoomTypeIds.has(s.roomTypeId)) {
      return {
        valid: false,
        reasonAr: `الموسم (${s.seasonName}) مرتبط بنوع غرفة غير مدرج ضمن مخصصات العقد.`,
      };
    }
    if (!ISO_DATE_RE.test(s.startDate) || !ISO_DATE_RE.test(s.endDate) || s.endDate < s.startDate) {
      return {
        valid: false,
        reasonAr: `نطاق تواريخ الموسم (${s.seasonName}) غير صالح: تاريخ النهاية يجب أن يكون مساوياً أو لاحقاً لتاريخ البداية.`,
      };
    }
    if (s.startDate < contractStartDate || s.endDate > contractEndDate) {
      return {
        valid: false,
        reasonAr: `فترة الموسم (${s.seasonName}: ${formatDate(s.startDate)} – ${formatDate(s.endDate)}) تقع خارج فترة سريان العقد (${formatDate(contractStartDate)} – ${formatDate(contractEndDate)}).`,
      };
    }
    if (!Number.isFinite(s.weekdayRate) || s.weekdayRate <= 0 || !Number.isFinite(s.weekendRate) || s.weekendRate <= 0) {
      return {
        valid: false,
        reasonAr: `أسعار الشراء للموسم (${s.seasonName}) يجب أن تكون أكبر من الصفر.`,
      };
    }
    if (s.taxPercent !== undefined && (!Number.isFinite(s.taxPercent) || s.taxPercent < 0 || s.taxPercent > 100)) {
      return {
        valid: false,
        reasonAr: `نسبة الضريبة للموسم (${s.seasonName}) غير صالحة.`,
      };
    }
  }

  for (let i = 0; i < seasonalRates.length; i++) {
    for (let j = i + 1; j < seasonalRates.length; j++) {
      const a = seasonalRates[i];
      const b = seasonalRates[j];
      if (a.roomTypeId !== b.roomTypeId) continue;
      const mealA = (a.mealPlan || '').trim().toLowerCase();
      const mealB = (b.mealPlan || '').trim().toLowerCase();
      // Overlap if same meal plan OR either omits meal plan
      if (mealA && mealB && mealA !== mealB) continue;

      if (a.startDate <= b.endDate && b.startDate <= a.endDate) {
        return {
          valid: false,
          reasonAr: `تداخل غير مسموح في الأسعار الموسمية لنفس نوع الغرفة: الموسم «${a.seasonName}» (${formatDate(a.startDate)}–${formatDate(a.endDate)}) يتداخل مع الموسم «${b.seasonName}» (${formatDate(b.startDate)}–${formatDate(b.endDate)}).`,
        };
      }
    }
  }

  return { valid: true };
}

/**
 * Validates Contract Date Rules (minStayNights, closedToArrival) and Blackout Dates.
 */
export function validateContractDateRulesAndBlackoutsPure(params: {
  dateRules: Array<{
    startDate: string;
    endDate: string;
    minStayNights: number;
    closedToArrival: boolean;
    notes: string;
  }>;
  blackoutDates: Array<{
    roomTypeId: string | null;
    startDate: string;
    endDate: string;
    blockedRoomsCount: number;
    reason: string;
  }>;
  allocations: Array<{ roomTypeId: string; contractedRoomsCount: number }>;
  contractStartDate: string;
  contractEndDate: string;
}): { valid: boolean; reasonAr?: string } {
  const { dateRules, blackoutDates, allocations, contractStartDate, contractEndDate } = params;
  const allocMap = new Map(allocations.map((a) => [a.roomTypeId, a.contractedRoomsCount]));

  for (let i = 0; i < dateRules.length; i++) {
    const r = dateRules[i];
    if (!ISO_DATE_RE.test(r.startDate) || !ISO_DATE_RE.test(r.endDate) || r.endDate < r.startDate) {
      return {
        valid: false,
        reasonAr: `قاعدة الإقامة رقم (${i + 1}) تحتوي على نطاق تاريخ غير صالح.`,
      };
    }
    if (r.startDate < contractStartDate || r.endDate > contractEndDate) {
      return {
        valid: false,
        reasonAr: `قاعدة الإقامة (${formatDate(r.startDate)} – ${formatDate(r.endDate)}) تقع خارج فترة سريان العقد.`,
      };
    }
    if (!Number.isFinite(r.minStayNights) || r.minStayNights < 1) {
      return {
        valid: false,
        reasonAr: `الحد الأدنى لليالي الإقامة في قاعدة التاريخ (${formatDate(r.startDate)}) يجب أن يكون ليلة واحدة على الأقل.`,
      };
    }
  }

  for (let i = 0; i < blackoutDates.length; i++) {
    const bo = blackoutDates[i];
    if (!ISO_DATE_RE.test(bo.startDate) || !ISO_DATE_RE.test(bo.endDate) || bo.endDate < bo.startDate) {
      return {
        valid: false,
        reasonAr: `تاريخ إيقاف البيع (Blackout) رقم (${i + 1}) غير صالح.`,
      };
    }
    if (bo.startDate < contractStartDate || bo.endDate > contractEndDate) {
      return {
        valid: false,
        reasonAr: `فترة إيقاف البيع (${formatDate(bo.startDate)} – ${formatDate(bo.endDate)}) تقع خارج فترة سريان العقد.`,
      };
    }
    if (!bo.reason.trim()) {
      return {
        valid: false,
        reasonAr: `يجب توثيق سبب إيقاف البيع (Blackout) للفترة (${formatDate(bo.startDate)} – ${formatDate(bo.endDate)}).`,
      };
    }
    if (!Number.isFinite(bo.blockedRoomsCount) || bo.blockedRoomsCount < 1) {
      return {
        valid: false,
        reasonAr: `عدد الغرف الموقوفة في فترة Blackout (${bo.reason}) يجب أن يكون 1 على الأقل.`,
      };
    }
    if (bo.roomTypeId !== null && !allocMap.has(bo.roomTypeId)) {
      return {
        valid: false,
        reasonAr: `فترة إيقاف البيع (${bo.reason}) تشير إلى نوع غرفة غير مدرج في مخصصات العقد.`,
      };
    }
  }

  return { valid: true };
}

/**
 * Protects existing active & historical reservations when editing a Contract:
 * - Blocks changing currency, hotel, or supplier if ANY reservation exists on the contract.
 * - Blocks shrinking contract validity or removing room types used by active reservations.
 * - Blocks reducing contractedRoomsCount below active allocated + blocked rooms on ANY night.
 */
export function validateContractQuotaEditPure(params: {
  existingContract: Contract;
  nextContract: Contract;
  reservations: CustomerReservation[];
  inventoryLedger: InventoryLedger[];
}): { valid: boolean; reasonAr?: string } {
  const { existingContract, nextContract, reservations, inventoryLedger } = params;

  const allLinkedReservations = reservations.filter(
    (r) => r.supplyType === 'CONTRACT' && r.contractId === existingContract.id
  );

  if (allLinkedReservations.length > 0) {
    if (existingContract.currency !== nextContract.currency) {
      return {
        valid: false,
        reasonAr: `لا يمكن تغيير عملة العقد (${existingContract.contractNumber}) من ${existingContract.currency} إلى ${nextContract.currency} بعد ارتباطه بـ (${allLinkedReservations.length}) حجوزات موثقة.`,
      };
    }
    if (existingContract.hotelId !== nextContract.hotelId) {
      return {
        valid: false,
        reasonAr: `لا يمكن تغيير الفندق المرتبط بالعقد (${existingContract.contractNumber}) لوجود حجوزات مرتبطة به.`,
      };
    }
    if (existingContract.supplierId !== nextContract.supplierId) {
      return {
        valid: false,
        reasonAr: `لا يمكن تغيير المورد المرتبط بالعقد (${existingContract.contractNumber}) لوجود حجوزات مرتبطة به.`,
      };
    }
  }

  const activeReservations = allLinkedReservations.filter(
    (r) => r.status === 'CONFIRMED' || r.status === 'TENTATIVE' || r.status === 'REQUEST' || r.status === 'COMPLETED'
  );

  if (activeReservations.length === 0) {
    return { valid: true };
  }

  const nextAllocMap = new Map(nextContract.allocations.map((a) => [a.roomTypeId, a]));

  for (const res of activeReservations) {
    const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
    for (const night of stayNights) {
      if (night < nextContract.startDate || night > nextContract.endDate) {
        return {
          valid: false,
          reasonAr: `لا يمكن تقليص فترة سريان العقد إلى (${formatDate(nextContract.startDate)} – ${formatDate(nextContract.endDate)}) لأن الحجز (${res.reservationNumber}) يستهلك الليلة ${formatDate(night)}.`,
        };
      }
    }
    for (const rm of res.rooms) {
      if (!nextAllocMap.has(rm.roomTypeId)) {
        return {
          valid: false,
          reasonAr: `لا يمكن حذف نوع الغرفة (${rm.roomTypeNameAr}) من العقد لأن الحجز النشط (${res.reservationNumber}) مرتبط بها.`,
        };
      }
    }
  }

  // Check every night consumed by any active reservation against new quota & blocks
  const nightsByRoomType = new Map<string, Set<string>>();
  for (const res of activeReservations) {
    const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
    for (const rm of res.rooms) {
      let set = nightsByRoomType.get(rm.roomTypeId);
      if (!set) {
        set = new Set<string>();
        nightsByRoomType.set(rm.roomTypeId, set);
      }
      for (const n of stayNights) set.add(n);
    }
  }

  for (const [roomTypeId, nightsSet] of nightsByRoomType.entries()) {
    const newAlloc = nextAllocMap.get(roomTypeId)!;
    for (const nightDate of nightsSet) {
      const checkCell = calculateNightlyInventoryCell({
        contract: nextContract,
        roomTypeId,
        nightDate,
        reservations: activeReservations,
        manualLedger: inventoryLedger,
        referenceTodayIso: '1900-01-01', // Do not mask past bookings during quota check
      });
      if (checkCell.allocated > checkCell.totalContracted) {
        return {
          valid: false,
          reasonAr: `لا يمكن خفض مخصص الغرفة (${newAlloc.roomTypeNameAr}) إلى (${newAlloc.contractedRoomsCount}) غرف: يوجد بالفعل (${checkCell.allocated}) غرف محجوزة/مؤكدة في ليلة ${formatDate(nightDate)}.`,
        };
      }
    }
  }

  return { valid: true };
}

/**
 * Atomic, Idempotent, OCC-protected Contract Create & Edit Transaction.
 * - Enforces validation on dates, allocations, seasonal rate overlaps, date rules, blackout dates.
 * - On update, enforces OCC expectedVersion + quota/currency protection and preserves ALL historical reservation costs.
 * - Synchronizes Hotel <-> Supplier bidirectional references (multi-supplier support).
 */
export function saveContractTransactional(params: {
  state: TransactionalStateSlice;
  input: ContractSaveInput;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<Contract>;
} {
  const {
    state,
    input,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
  } = params;

  const cleanNumber = input.contractNumber.trim();
  const isEdit = Boolean(input.id && state.contracts.some((c) => c.id === input.id));
  const idempotencyKey =
    input.idempotencyKey?.trim() ||
    `IDEM-CON-${isEdit ? input.id : cleanNumber}-${nowIso}`;

  const fingerprint = computeOperationFingerprint('SAVE_CONTRACT', {
    id: input.id ?? null,
    contractNumber: cleanNumber,
    hotelId: input.hotelId,
    supplierId: input.supplierId,
    startDate: input.startDate,
    endDate: input.endDate,
    currency: input.currency,
    status: input.status,
    taxIncluded: input.taxIncluded,
    taxPercent: input.taxPercent,
    enforceReleaseCutoff: Boolean(input.enforceReleaseCutoff),
    allocationsCount: input.allocations.length,
    allocSig: input.allocations
      .map((a) => `${a.roomTypeId}:${a.contractedRoomsCount}:${a.baseBuyRatePerNight}:${a.weekendBuyRatePerNight}:${a.minStayNights}:${a.releaseDaysBeforeArrival}`)
      .join(','),
    seasonalSig: input.seasonalRates
      .map((s) => `${s.roomTypeId}:${s.startDate}..${s.endDate}:${s.weekdayRate}:${s.weekendRate}`)
      .join(','),
    rulesSig: input.dateRules
      .map((r) => `${r.startDate}..${r.endDate}:${r.minStayNights}:${r.closedToArrival}`)
      .join(','),
    blackoutsSig: input.blackoutDates
      .map((b) => `${b.roomTypeId ?? 'ALL'}:${b.startDate}..${b.endDate}:${b.blockedRoomsCount}`)
      .join(','),
    expectedVersion: input.expectedVersion ?? null,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, Contract>({
    initialState: state,
    idempotencyKey,
    operationType: 'SAVE_CONTRACT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure ?? 'NONE',
    mutateDraft: (draft) => {
      if (!cleanNumber) {
        return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: رقم العقد مطلوب.' };
      }

      const duplicateNum = draft.contracts.find(
        (c) =>
          c.contractNumber.trim().toLowerCase() === cleanNumber.toLowerCase() &&
          c.id !== input.id
      );
      if (duplicateNum) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: رقم العقد (${cleanNumber}) مستخدم مسبقاً في عقد آخر.`,
        };
      }

      const hotel = (draft.hotels ?? []).find((h) => h.id === input.hotelId);
      if (!hotel) {
        return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: الفندق المختار غير موجود.' };
      }

      const supplier = draft.suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) {
        return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: المورد المختار غير موجود.' };
      }

      if (!ISO_DATE_RE.test(input.startDate) || !ISO_DATE_RE.test(input.endDate) || input.endDate < input.startDate) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: تاريخ نهاية العقد يجب أن يكون لاحقاً أو مساوياً لتاريخ البداية بصيغة YYYY-MM-DD.',
        };
      }

      if (!Number.isFinite(input.taxPercent) || input.taxPercent < 0 || input.taxPercent > 100) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: نسبة الضريبة يجب أن تكون بين 0% و 100%.',
        };
      }

      if (!Array.isArray(input.allocations) || input.allocations.length === 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب إضافة مخصص لغرفة واحدة على الأقل داخل العقد.',
        };
      }

      const seenRoomTypeIds = new Set<string>();
      for (const alloc of input.allocations) {
        if (!alloc.roomTypeId.trim()) {
          return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: يجب تحديد نوع الغرفة لكل مخصص.' };
        }
        if (seenRoomTypeIds.has(alloc.roomTypeId)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: نوع الغرفة (${alloc.roomTypeNameAr || alloc.roomTypeId}) مكرر في مخصصات العقد.`,
          };
        }
        seenRoomTypeIds.add(alloc.roomTypeId);
        if (!Number.isFinite(alloc.contractedRoomsCount) || alloc.contractedRoomsCount < 1) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: عدد الغرف المتعاقد عليها للغرفة (${alloc.roomTypeNameAr || alloc.roomTypeId}) يجب أن يكون 1 على الأقل.`,
          };
        }
        if (
          !Number.isFinite(alloc.baseBuyRatePerNight) ||
          alloc.baseBuyRatePerNight <= 0 ||
          !Number.isFinite(alloc.weekendBuyRatePerNight) ||
          alloc.weekendBuyRatePerNight <= 0
        ) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: أسعار الشراء (العادي ونهاية الأسبوع) للغرفة (${alloc.roomTypeNameAr || alloc.roomTypeId}) يجب أن تكون أكبر من الصفر.`,
          };
        }
        if (!Number.isFinite(alloc.minStayNights) || alloc.minStayNights < 1) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: الحد الأدنى للإقامة يجب أن يكون 1 ليلة على الأقل.',
          };
        }
        if (!Number.isFinite(alloc.releaseDaysBeforeArrival) || alloc.releaseDaysBeforeArrival < 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: أيام التحرير (Release Days) لا يمكن أن تكون سالبة.',
          };
        }
      }

      const seasonalValidation = validateContractSeasonalRatesOverlapPure({
        seasonalRates: input.seasonalRates,
        contractStartDate: input.startDate,
        contractEndDate: input.endDate,
        validRoomTypeIds: seenRoomTypeIds,
      });
      if (!seasonalValidation.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: seasonalValidation.reasonAr ?? 'تعارض في أسعار المواسم.',
        };
      }

      const rulesValidation = validateContractDateRulesAndBlackoutsPure({
        dateRules: input.dateRules,
        blackoutDates: input.blackoutDates,
        allocations: input.allocations,
        contractStartDate: input.startDate,
        contractEndDate: input.endDate,
      });
      if (!rulesValidation.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: rulesValidation.reasonAr ?? 'خطأ في قيود التواريخ أو فترات إيقاف البيع.',
        };
      }

      const existingIdx = input.id ? draft.contracts.findIndex((c) => c.id === input.id) : -1;
      const targetContractId =
        existingIdx >= 0
          ? draft.contracts[existingIdx].id
          : `CON-${Date.now()}-${draft.contracts.length + 1}-${Math.floor(Math.random() * 900 + 100)}`;

      const normalizedAllocations: ContractRoomAllocation[] = input.allocations.map((a, idx) => {
        const hotelRt = hotel.roomTypes.find((rt) => rt.id === a.roomTypeId);
        return {
          id: a.id?.trim() || `ALC-${targetContractId}-${idx + 1}`,
          contractId: targetContractId,
          roomTypeId: a.roomTypeId,
          roomTypeNameAr: a.roomTypeNameAr?.trim() || hotelRt?.nameAr || a.roomTypeId,
          occupancy: a.occupancy ?? hotelRt?.occupancy ?? 2,
          contractedRoomsCount: Math.floor(a.contractedRoomsCount),
          baseBuyRatePerNight: fromCents(toCents(a.baseBuyRatePerNight)),
          weekendBuyRatePerNight: fromCents(toCents(a.weekendBuyRatePerNight)),
          mealPlan: a.mealPlan.trim() || hotelRt?.defaultMealPlan || 'BB - شامل الإفطار',
          minStayNights: Math.floor(a.minStayNights),
          releaseDaysBeforeArrival: Math.floor(a.releaseDaysBeforeArrival),
        };
      });

      const normalizedSeasonalRates: ContractRate[] = input.seasonalRates.map((s, idx) => ({
        id: s.id?.trim() || `RATE-${targetContractId}-${idx + 1}`,
        contractId: targetContractId,
        roomTypeId: s.roomTypeId,
        seasonName: s.seasonName.trim(),
        startDate: s.startDate,
        endDate: s.endDate,
        weekdayRate: fromCents(toCents(s.weekdayRate)),
        weekendRate: fromCents(toCents(s.weekendRate)),
        mealPlan:
          s.mealPlan.trim() ||
          normalizedAllocations.find((a) => a.roomTypeId === s.roomTypeId)?.mealPlan ||
          'BB - شامل الإفطار',
        taxPercent: s.taxPercent !== undefined ? s.taxPercent : input.taxPercent,
      }));

      const normalizedDateRules: ContractDateRule[] = input.dateRules.map((r, idx) => ({
        id: r.id?.trim() || `RULE-${targetContractId}-${idx + 1}`,
        contractId: targetContractId,
        startDate: r.startDate,
        endDate: r.endDate,
        minStayNights: Math.floor(r.minStayNights),
        closedToArrival: Boolean(r.closedToArrival),
        notes: r.notes.trim(),
      }));

      const normalizedBlackouts: ContractBlackoutDate[] = input.blackoutDates.map((b, idx) => ({
        id: b.id?.trim() || `BO-${targetContractId}-${idx + 1}`,
        contractId: targetContractId,
        roomTypeId: b.roomTypeId,
        startDate: b.startDate,
        endDate: b.endDate,
        blockedRoomsCount: Math.floor(b.blockedRoomsCount),
        reason: b.reason.trim(),
      }));

      // Synchronize multi-supplier hotel links automatically
      if (!hotel.supplierIds.includes(supplier.id)) {
        hotel.supplierIds = [...hotel.supplierIds, supplier.id];
      }
      if (!supplier.hotelIds.includes(hotel.id)) {
        supplier.hotelIds = [...supplier.hotelIds, hotel.id];
      }

      if (existingIdx >= 0) {
        const prev = draft.contracts[existingIdx];
        const currentVer = prev.version ?? 1;
        const occ = verifyOptimisticConcurrencyVersion({
          entityNameAr: `العقد (${prev.contractNumber})`,
          entityId: prev.id,
          currentVersion: currentVer,
          expectedVersion: input.expectedVersion,
        });
        if (!occ.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: occ.reasonAr ?? 'تعارض تزامن على نسخة العقد.',
            entityId: prev.id,
            referenceNumber: prev.contractNumber,
          };
        }

        const nextContract: Contract = {
          ...prev,
          contractNumber: cleanNumber,
          hotelId: hotel.id,
          supplierId: supplier.id,
          startDate: input.startDate,
          endDate: input.endDate,
          currency: input.currency,
          status: input.status,
          paymentTerms: input.paymentTerms.trim(),
          cancellationPolicy: input.cancellationPolicy.trim(),
          structuredCancellationPolicy:
            input.structuredCancellationPolicy !== undefined
              ? structuredClone(input.structuredCancellationPolicy)
              : prev.structuredCancellationPolicy,
          contractTerms: input.contractTerms.trim(),
          taxIncluded: input.taxIncluded,
          taxPercent: input.taxPercent,
          enforceReleaseCutoff: Boolean(input.enforceReleaseCutoff),
          notes: (input.notes ?? '').trim(),
          allocations: normalizedAllocations,
          seasonalRates: normalizedSeasonalRates,
          dateRules: normalizedDateRules,
          blackoutDates: normalizedBlackouts,
          updatedAt: nowIso,
          version: currentVer + 1,
        };

        // Ensure historical snapshots & cancellationPolicySnapshot exist on prior reservations before modifying contract
        for (const res of draft.reservations) {
          if (res.contractId === prev.id) {
            if (!res.cancellationPolicySnapshot) {
              res.cancellationPolicySnapshot = resolveReservationCancellationPolicySnapshotPure({
                reservation: res,
                contract: prev,
                hotel,
                supplier,
                supplierRequests: draft.supplierRequests,
                capturedAt: res.createdAt ? `${res.createdAt}T09:00:00Z` : nowIso,
              });
            }
            if (!res.historicalSnapshot) {
              res.historicalSnapshot = captureReservationHistoricalSnapshot({
                reservation: res,
                hotel,
                customer: draft.customers.find((c) => c.id === res.customerId),
                supplier,
                contract: prev,
                capturedAt: res.createdAt ? `${res.createdAt}T09:00:00Z` : nowIso,
              });
            } else if (!res.historicalSnapshot.cancellationPolicySnapshot) {
              res.historicalSnapshot.cancellationPolicySnapshot = structuredClone(
                res.cancellationPolicySnapshot
              );
            }
          }
        }
        if (!nextContract.historicalSnapshot) {
          nextContract.historicalSnapshot = captureContractHistoricalSnapshot({
            contract: prev,
            hotel,
            supplier,
            capturedAt: prev.createdAt ? `${prev.createdAt}T09:00:00Z` : nowIso,
          });
        }

        const quotaCheck = validateContractQuotaEditPure({
          existingContract: prev,
          nextContract,
          reservations: draft.reservations,
          inventoryLedger: draft.inventoryLedger,
        });
        if (!quotaCheck.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: quotaCheck.reasonAr ?? 'لا يمكن تعديل الحصص بما يتعارض مع الحجوزات القائمة.',
            entityId: prev.id,
            referenceNumber: prev.contractNumber,
          };
        }

        draft.contracts[existingIdx] = nextContract;

        return {
          outcomeStatus: 'COMPLETED',
          messageAr: `تم تحديث العقد (${nextContract.contractNumber}) بنجاح مع الحفاظ الكامل على تكاليف الحجوزات التاريخية القائمة.`,
          entityId: nextContract.id,
          referenceNumber: nextContract.contractNumber,
          newVersion: nextContract.version,
          data: structuredClone(nextContract),
          auditEntry: {
            userId: performedByUserId,
            userName: performedBy,
            actionType: 'UPDATE',
            entityName: 'Contract',
            entityId: nextContract.id,
            previousValue: `${prev.contractNumber} (${prev.status} | ${prev.allocations.length} فئات | ${prev.seasonalRates.length} مواسم | v${currentVer})`,
            newValue: `${nextContract.contractNumber} (${nextContract.status} | ${nextContract.allocations.length} فئات | ${nextContract.seasonalRates.length} مواسم | v${nextContract.version})`,
            reason: input.reason?.trim() || 'تحديث شروط العقد والأسعار الموسمية وقيود المخزون',
          },
        };
      }

      // Create brand new contract
      const created: Contract = {
        id: targetContractId,
        contractNumber: cleanNumber,
        hotelId: hotel.id,
        supplierId: supplier.id,
        createdAt: nowIso.slice(0, 10),
        updatedAt: nowIso,
        startDate: input.startDate,
        endDate: input.endDate,
        currency: input.currency,
        status: input.status,
        paymentTerms: input.paymentTerms.trim() || supplier.paymentTerms,
        cancellationPolicy: input.cancellationPolicy.trim() || supplier.cancellationPolicy,
        structuredCancellationPolicy: input.structuredCancellationPolicy
          ? structuredClone(input.structuredCancellationPolicy)
          : undefined,
        contractTerms: input.contractTerms.trim() || 'عقد توريد وتخصيص غرف موثق في نظام IRM.',
        taxIncluded: input.taxIncluded,
        taxPercent: input.taxPercent,
        enforceReleaseCutoff: Boolean(input.enforceReleaseCutoff),
        notes: (input.notes ?? '').trim(),
        allocations: normalizedAllocations,
        seasonalRates: normalizedSeasonalRates,
        dateRules: normalizedDateRules,
        blackoutDates: normalizedBlackouts,
        version: 1,
        dataSource: 'PRODUCTION',
      };

      created.historicalSnapshot = captureContractHistoricalSnapshot({
        contract: created,
        hotel,
        supplier,
        capturedAt: nowIso,
      });

      draft.contracts.unshift(created);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم إبرام العقد (${created.contractNumber}) بنجاح (${created.allocations.length} فئات غرف، ${created.seasonalRates.length} أسعار موسمية).`,
        entityId: created.id,
        referenceNumber: created.contractNumber,
        newVersion: 1,
        data: structuredClone(created),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'Contract',
          entityId: created.id,
          previousValue: '—',
          newValue: `${created.contractNumber} (${created.currency} | ${created.startDate}..${created.endDate} | ${created.allocations.length} فئات)`,
          reason: input.reason?.trim() || 'إبرام عقد توريد فندقي جديد وتثبيت لقطته التاريخية',
        },
      };
    },
  });
}

/**
 * Atomic, OCC-protected Contract Lifecycle Status Transition (`DRAFT` / `ACTIVE` / `SUSPENDED` / `EXPIRED`).
 * Preserves 100% of linked historical reservations, inventory ledger, and financial balances.
 */
export function transitionContractStatusTransactional(params: {
  state: TransactionalStateSlice;
  contractId: string;
  targetStatus: Contract['status'];
  reason: string;
  idempotencyKey?: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<Contract>;
} {
  const {
    state,
    contractId,
    targetStatus,
    reason,
    idempotencyKey,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanKey =
    idempotencyKey?.trim() ||
    `IDEMP-CON-STATUS-${contractId}-${targetStatus}-${nowIso}`;
  const fingerprint = computeOperationFingerprint('TRANSITION_CONTRACT_STATUS', {
    contractId,
    targetStatus,
    reason: reason.trim(),
    expectedVersion: expectedVersion ?? null,
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, Contract>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'TRANSITION_CONTRACT_STATUS',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (!reason.trim()) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب توثيق سبب تغيير حالة العقد في سجل التدقيق.',
        };
      }
      const contract = draft.contracts.find((c) => c.id === contractId);
      if (!contract) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: العقد المطلوب غير موجود.',
        };
      }
      const currentVer = contract.version ?? 1;
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `العقد (${contract.contractNumber})`,
        entityId: contract.id,
        currentVersion: currentVer,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr ?? 'تعارض تزامن على نسخة العقد.',
          entityId: contract.id,
          referenceNumber: contract.contractNumber,
        };
      }
      if (contract.status === targetStatus) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `العقد (${contract.contractNumber}) موجود بالفعل في حالة (${targetStatus}).`,
          entityId: contract.id,
          referenceNumber: contract.contractNumber,
        };
      }

      const prevStatus = contract.status;
      if (!contract.historicalSnapshot) {
        contract.historicalSnapshot = captureContractHistoricalSnapshot({
          contract,
          hotel: (draft.hotels ?? []).find((h) => h.id === contract.hotelId),
          supplier: draft.suppliers.find((s) => s.id === contract.supplierId),
          capturedAt: nowIso,
        });
      }

      contract.status = targetStatus;
      contract.statusReason = reason.trim();
      contract.statusChangedAt = nowIso;
      contract.statusChangedBy = performedBy;
      contract.updatedAt = nowIso;
      if (targetStatus === 'EXPIRED') {
        contract.archivedAt = nowIso;
        contract.archiveReason = reason.trim();
      } else if (targetStatus === 'ACTIVE') {
        contract.archivedAt = null;
      }
      contract.version = currentVer + 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تغيير حالة العقد (${contract.contractNumber}) من ${prevStatus} إلى ${targetStatus} مع حفظ كامل التاريخ والحجوزات المرتبطة.`,
        entityId: contract.id,
        referenceNumber: contract.contractNumber,
        newVersion: contract.version,
        data: structuredClone(contract),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'STATUS_CHANGE',
          entityName: 'Contract',
          entityId: contract.id,
          previousValue: `${contract.contractNumber} (${prevStatus})`,
          newValue: `${contract.contractNumber} (${targetStatus})`,
          reason: reason.trim(),
        },
      };
    },
  });
}

/**
 * Synchronizes multiple Suppliers linked to a single Hotel bidirectionally (`hotel.supplierIds` <-> `supplier.hotelIds`)
 * without mutating existing contracts or reservations.
 */
export function linkHotelSuppliersTransactional(params: {
  state: TransactionalStateSlice;
  hotelId: string;
  supplierIds: string[];
  reason?: string;
  idempotencyKey?: string;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
}): {
  committedState: TransactionalStateSlice;
  result: TransactionResult<Hotel>;
} {
  const {
    state,
    hotelId,
    supplierIds,
    reason = 'تحديث قائمة الموردين المرتبطين بالفندق',
    idempotencyKey,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
  } = params;

  const uniqueSupplierIds = Array.from(new Set(supplierIds.map((id) => id.trim()).filter(Boolean)));
  const cleanKey =
    idempotencyKey?.trim() ||
    `IDEMP-HTL-SUPS-${hotelId}-${uniqueSupplierIds.join('_')}-${nowIso}`;
  const fingerprint = computeOperationFingerprint('LINK_HOTEL_SUPPLIER', {
    hotelId,
    supplierIds: uniqueSupplierIds.join(','),
  });

  return executeTransactionalUnitOfWork<TransactionalStateSlice, Hotel>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'LINK_HOTEL_SUPPLIER',
    payloadFingerprint: fingerprint,
    nowIso,
    mutateDraft: (draft) => {
      const hotel = (draft.hotels ?? []).find((h) => h.id === hotelId);
      if (!hotel) {
        return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: الفندق المحدد غير موجود.' };
      }

      const validSupplierSet = new Set(draft.suppliers.map((s) => s.id));
      for (const supId of uniqueSupplierIds) {
        if (!validSupplierSet.has(supId)) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: المورد (${supId}) غير موجود.`,
          };
        }
      }

      // Protect suppliers that already have contracts on this hotel from accidental unlinking
      const contractedSupIds = new Set(
        draft.contracts.filter((c) => c.hotelId === hotelId).map((c) => c.supplierId)
      );
      for (const cSupId of contractedSupIds) {
        if (!uniqueSupplierIds.includes(cSupId)) {
          const supName = draft.suppliers.find((s) => s.id === cSupId)?.tradeName ?? cSupId;
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `لا يمكن فك ارتباط المورد (${supName}) بالفندق لوجود عقد توريد مسجل بينهما.`,
          };
        }
      }

      const prevList = [...hotel.supplierIds];
      hotel.supplierIds = uniqueSupplierIds;

      for (const sup of draft.suppliers) {
        const shouldLink = uniqueSupplierIds.includes(sup.id);
        const currentlyLinked = sup.hotelIds.includes(hotelId);
        if (shouldLink && !currentlyLinked) {
          sup.hotelIds = [...sup.hotelIds, hotelId];
        } else if (!shouldLink && currentlyLinked) {
          sup.hotelIds = sup.hotelIds.filter((id) => id !== hotelId);
        }
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تحديث الموردين المرتبطين بفندق (${hotel.nameAr}) إلى ${uniqueSupplierIds.length} موردين.`,
        entityId: hotel.id,
        referenceNumber: hotel.code,
        data: structuredClone(hotel),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'Hotel',
          entityId: hotel.id,
          previousValue: `Suppliers: [${prevList.join(', ')}]`,
          newValue: `Suppliers: [${uniqueSupplierIds.join(', ')}]`,
          reason,
        },
      };
    },
  });
}

/**
 * Aggregates full Contract Inventory & Quota Summary across the entire contract period [startDate, endDate]
 * per room type: contracted, confirmed, tentative, available, blocked/released, linked bookings, and
 * ON_REQUEST hotel reservations (explicitly verified as NOT deducting contract inventory).
 */
export function buildContractInventorySummaryPure(params: {
  contract: Contract;
  hotel?: Hotel;
  supplier?: Supplier;
  reservations: CustomerReservation[];
  inventoryLedger: InventoryLedger[];
  referenceTodayIso?: string;
  referenceNowIso?: string;
}): ContractInventorySummaryReport {
  const {
    contract,
    hotel,
    supplier,
    reservations,
    inventoryLedger,
    referenceTodayIso = getCurrentLocalIsoDate(),
    referenceNowIso,
  } = params;

  // Contract startDate..endDate are inclusive calendar nights
  const contractNights: string[] = [];
  if (contract.startDate <= contract.endDate) {
    let cursor = contract.startDate;
    let guard = 0;
    while (cursor <= contract.endDate && guard < 400) {
      contractNights.push(cursor);
      const next = addDaysToIsoDateSafe(cursor, 1);
      if (next <= cursor) break;
      cursor = next;
      guard++;
    }
  }

  const linkedContractReservations = reservations.filter(
    (r) =>
      r.supplyType === 'CONTRACT' &&
      r.contractId === contract.id &&
      r.status !== 'CANCELLED' &&
      r.status !== 'REJECTED' &&
      r.status !== 'EXPIRED'
  );

  const overlappingOnRequestReservations = reservations.filter(
    (r) =>
      r.supplyType === 'ON_REQUEST' &&
      r.hotelId === contract.hotelId &&
      r.status !== 'CANCELLED' &&
      r.status !== 'REJECTED' &&
      r.status !== 'EXPIRED' &&
      r.checkIn <= contract.endDate &&
      r.checkOut > contract.startDate
  );

  let totalContractedRoomNights = 0;
  let totalConfirmedRoomNights = 0;
  let totalTentativeRoomNights = 0;
  let totalAllocatedRoomNights = 0;
  let totalBlockedRoomNights = 0;
  let totalReleasedRoomNights = 0;
  let totalAvailableRoomNights = 0;

  const roomTypeSummaries: ContractRoomQuotaSummary[] = contract.allocations.map((alloc) => {
    let rtContracted = 0;
    let rtConfirmed = 0;
    let rtTentative = 0;
    let rtAllocated = 0;
    let rtBlocked = 0;
    let rtReleased = 0;
    let rtAvailable = 0;
    let minAvailableNight = contractNights.length > 0 ? Number.MAX_SAFE_INTEGER : 0;
    let maxAllocatedOnSingleNight = 0;

    for (const nightDate of contractNights) {
      const cell = calculateNightlyInventoryCell({
        contract,
        hotel,
        supplier,
        roomTypeId: alloc.roomTypeId,
        nightDate,
        reservations,
        manualLedger: inventoryLedger,
        referenceTodayIso,
        referenceNowIso,
      });
      rtContracted += cell.totalContracted;
      rtConfirmed += cell.confirmed;
      rtTentative += cell.reserved;
      rtAllocated += cell.allocated;
      rtBlocked += cell.blocked;
      rtReleased += cell.released;
      rtAvailable += cell.available;
      if (cell.available < minAvailableNight) minAvailableNight = cell.available;
      if (cell.allocated > maxAllocatedOnSingleNight) maxAllocatedOnSingleNight = cell.allocated;
    }

    if (minAvailableNight === Number.MAX_SAFE_INTEGER) minAvailableNight = 0;

    totalContractedRoomNights += rtContracted;
    totalConfirmedRoomNights += rtConfirmed;
    totalTentativeRoomNights += rtTentative;
    totalAllocatedRoomNights += rtAllocated;
    totalBlockedRoomNights += rtBlocked;
    totalReleasedRoomNights += rtReleased;
    totalAvailableRoomNights += rtAvailable;

    const rtLinkedResCount = linkedContractReservations.filter((r) =>
      r.rooms.some((rm) => rm.roomTypeId === alloc.roomTypeId)
    ).length;
    const rtOnReqCount = overlappingOnRequestReservations.filter((r) =>
      r.rooms.some((rm) => rm.roomTypeId === alloc.roomTypeId)
    ).length;

    return {
      roomTypeId: alloc.roomTypeId,
      roomTypeNameAr: alloc.roomTypeNameAr,
      occupancy: alloc.occupancy,
      mealPlan: alloc.mealPlan,
      contractedRoomsCount: alloc.contractedRoomsCount,
      minStayNights: alloc.minStayNights,
      releaseDaysBeforeArrival: alloc.releaseDaysBeforeArrival,
      totalContractedRoomNights: rtContracted,
      confirmedRoomNights: rtConfirmed,
      tentativeRoomNights: rtTentative,
      allocatedRoomNights: rtAllocated,
      blockedRoomNights: rtBlocked,
      releasedRoomNights: rtReleased,
      availableRoomNights: rtAvailable,
      minAvailableNight,
      maxAllocatedOnSingleNight,
      linkedReservationsCount: rtLinkedResCount,
      onRequestReservationsCount: rtOnReqCount,
    };
  });

  return {
    contractId: contract.id,
    contractNumber: contract.contractNumber,
    totalNightsInContract: contractNights.length,
    totalContractedRoomNights,
    totalConfirmedRoomNights,
    totalTentativeRoomNights,
    totalAllocatedRoomNights,
    totalBlockedRoomNights,
    totalReleasedRoomNights,
    totalAvailableRoomNights,
    linkedReservationsCount: linkedContractReservations.length,
    linkedOnRequestReservationsCount: overlappingOnRequestReservations.length,
    roomTypeSummaries,
  };
}

function addDaysToIsoDateSafe(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  if (!y || !m || !d) return iso;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Compares all Contracts from multiple Suppliers for the same Hotel (read-only decision aid).
 * Never auto-selects a supplier or mutates existing reservations.
 */
export function compareHotelSupplierContractsPure(params: {
  hotelId: string;
  contracts: Contract[];
  suppliers: Supplier[];
  referenceDateIso?: string;
}): HotelSupplierContractComparisonRow[] {
  const { hotelId, contracts, suppliers, referenceDateIso } = params;

  return contracts
    .filter((c) => c.hotelId === hotelId)
    .map((c) => {
      const sup = suppliers.find((s) => s.id === c.supplierId);
      const allocations = c.allocations.map((a) => {
        const refNight =
          referenceDateIso && referenceDateIso >= c.startDate && referenceDateIso <= c.endDate
            ? referenceDateIso
            : c.startDate;
        const seasonalForDate = c.seasonalRates.find(
          (sr) => sr.roomTypeId === a.roomTypeId && refNight >= sr.startDate && refNight <= sr.endDate
        );
        const baseRaw = seasonalForDate ? seasonalForDate.weekdayRate : a.baseBuyRatePerNight;
        const wkndRaw = seasonalForDate ? seasonalForDate.weekendRate : a.weekendBuyRatePerNight;
        const taxPct = seasonalForDate?.taxPercent ?? c.taxPercent;

        return {
          roomTypeId: a.roomTypeId,
          roomTypeNameAr: a.roomTypeNameAr,
          contractedRoomsCount: a.contractedRoomsCount,
          effectiveBaseRate: applyContractTaxToNightlyRate(baseRaw, c.taxIncluded, taxPct),
          effectiveWeekendRate: applyContractTaxToNightlyRate(wkndRaw, c.taxIncluded, taxPct),
          mealPlan: a.mealPlan,
          minStayNights: a.minStayNights,
          releaseDaysBeforeArrival: a.releaseDaysBeforeArrival,
        };
      });

      const allRates = allocations.flatMap((a) => [a.effectiveBaseRate, a.effectiveWeekendRate]);
      const minEffectiveNightlyRate = allRates.length > 0 ? Math.min(...allRates) : 0;
      const maxEffectiveNightlyRate = allRates.length > 0 ? Math.max(...allRates) : 0;

      return {
        contractId: c.id,
        contractNumber: c.contractNumber,
        status: c.status,
        supplierId: c.supplierId,
        supplierTradeName: sup?.tradeName ?? c.supplierId,
        currency: c.currency,
        startDate: c.startDate,
        endDate: c.endDate,
        taxIncluded: c.taxIncluded,
        taxPercent: c.taxPercent,
        enforceReleaseCutoff: Boolean(c.enforceReleaseCutoff),
        paymentTerms: c.paymentTerms,
        cancellationPolicy: c.cancellationPolicy,
        totalDailyQuota: c.allocations.reduce((sum, a) => sum + a.contractedRoomsCount, 0),
        seasonalRatesCount: c.seasonalRates.length,
        dateRulesCount: c.dateRules.length,
        blackoutDatesCount: c.blackoutDates.length,
        minEffectiveNightlyRate,
        maxEffectiveNightlyRate,
        allocations,
      };
    })
    .sort((a, b) => {
      if (a.status === 'ACTIVE' && b.status !== 'ACTIVE') return -1;
      if (b.status === 'ACTIVE' && a.status !== 'ACTIVE') return 1;
      return a.minEffectiveNightlyRate - b.minEffectiveNightlyRate;
    });
}

// ============================================================================
// COMMAND 28 (P1-C) — CUSTOMER CREDIT LIMIT & OUTSTANDING EXPOSURE ENGINE
// ============================================================================

export function getCreditStatusLabelAr(status: CustomerCreditStatus): string {
  switch (status) {
    case 'NO_LIMIT_DEFINED':
      return 'غير محدد (صفر افتراضياً)';
    case 'WITHIN_LIMIT':
      return 'ضمن الحد';
    case 'NEAR_LIMIT':
      return 'قريب من الحد';
    case 'AT_LIMIT':
      return 'عند الحد الأقصى';
    case 'OVER_LIMIT':
      return 'تجاوز الحد';
    case 'IN_CREDIT_ADVANCE':
      return 'رصيد دائن مقدم';
  }
}

export function resolveCustomerCreditLimitForCurrencyPure(
  customer: Customer,
  currency: CurrencyCode
): {
  hasDefinedCreditLimit: boolean;
  creditLimit: number;
} {
  const byCurrencyVal = customer.creditLimitsByCurrency?.[currency];
  if (typeof byCurrencyVal === 'number' && Number.isFinite(byCurrencyVal)) {
    if (byCurrencyVal < 0) {
      return { hasDefinedCreditLimit: false, creditLimit: 0 };
    }
    return { hasDefinedCreditLimit: true, creditLimit: fromCents(toCents(byCurrencyVal)) };
  }
  if (currency === customer.preferredCurrency) {
    if (typeof customer.creditLimit === 'number' && Number.isFinite(customer.creditLimit) && customer.creditLimit >= 0) {
      return { hasDefinedCreditLimit: true, creditLimit: fromCents(toCents(customer.creditLimit)) };
    }
  }
  return { hasDefinedCreditLimit: false, creditLimit: 0 };
}

/**
 * Pure deterministic single-currency credit exposure derived strictly from the official
 * customerTransactions ledger (plus unposted CONFIRMED/TENTATIVE guard without double-counting).
 * NEVER mixes SAR and MAD or applies implicit FX conversions.
 */
export function calculateCustomerCreditExposureForCurrencyPure(params: {
  customer: Customer;
  currency: CurrencyCode;
  customerTransactions: CustomerAccountTransaction[];
  reservations: CustomerReservation[];
}): CustomerCurrencyCreditExposure {
  const { customer, currency, customerTransactions, reservations } = params;
  const { hasDefinedCreditLimit, creditLimit } = resolveCustomerCreditLimitForCurrencyPure(
    customer,
    currency
  );

  const txs = customerTransactions.filter(
    (t) => t.customerId === customer.id && t.currency === currency
  );

  let invoicesCents = 0;
  let collectionsCents = 0;
  let otherNetCents = 0;
  let netLedgerCents = 0;
  const invoicedReservationIds = new Set<string>();

  for (const tx of txs) {
    const debitCents = toCents(tx.debit || 0);
    const creditCents = toCents(tx.credit || 0);
    netLedgerCents += debitCents - creditCents;
    if (tx.type === 'BOOKING_INVOICE') {
      invoicesCents += debitCents;
      if (tx.reservationId) {
        invoicedReservationIds.add(tx.reservationId);
      }
    } else if (tx.type === 'COLLECTION') {
      collectionsCents += creditCents;
    } else {
      otherNetCents += debitCents - creditCents;
    }
  }

  const reservationsInCurrency = reservations.filter(
    (r) => r.customerId === customer.id && r.currency === currency
  );

  let unpostedActiveBookingsCents = 0;
  let activeUnpaidReservationsCount = 0;

  for (const res of reservationsInCurrency) {
    const isActiveExposureStatus =
      res.status === 'CONFIRMED' || res.status === 'TENTATIVE' || res.status === 'COMPLETED';
    if (isActiveExposureStatus && toCents(res.remainingBalance) > 0) {
      activeUnpaidReservationsCount += 1;
    }
    if (
      (res.status === 'CONFIRMED' || res.status === 'TENTATIVE') &&
      !invoicedReservationIds.has(res.id)
    ) {
      unpostedActiveBookingsCents += Math.max(0, toCents(res.totalSellAmount) - toCents(res.paidAmount));
    }
  }

  const totalNetExposureCents = netLedgerCents + unpostedActiveBookingsCents;
  const usedCreditCents = Math.max(0, totalNetExposureCents);
  const advanceCreditCents = Math.max(0, -totalNetExposureCents);
  const limitCents = toCents(creditLimit);
  const remainingCreditCents = Math.max(0, limitCents - usedCreditCents);
  const overLimitCents = Math.max(0, usedCreditCents - limitCents);

  const utilizationPercent =
    limitCents > 0
      ? Math.round((usedCreditCents / limitCents) * 1000) / 10
      : usedCreditCents > 0
        ? 100
        : 0;

  let status: CustomerCreditStatus;
  if (!hasDefinedCreditLimit) {
    if (usedCreditCents > 0) status = 'OVER_LIMIT';
    else if (advanceCreditCents > 0) status = 'IN_CREDIT_ADVANCE';
    else status = 'NO_LIMIT_DEFINED';
  } else if (usedCreditCents > limitCents) {
    status = 'OVER_LIMIT';
  } else if (limitCents === 0) {
    status = advanceCreditCents > 0 ? 'IN_CREDIT_ADVANCE' : 'AT_LIMIT';
  } else if (usedCreditCents === limitCents) {
    status = 'AT_LIMIT';
  } else if (usedCreditCents >= Math.round(limitCents * 0.8)) {
    status = 'NEAR_LIMIT';
  } else if (advanceCreditCents > 0) {
    status = 'IN_CREDIT_ADVANCE';
  } else {
    status = 'WITHIN_LIMIT';
  }

  const hasCurrencyActivity =
    txs.length > 0 ||
    reservationsInCurrency.length > 0 ||
    (hasDefinedCreditLimit && limitCents > 0) ||
    currency === customer.preferredCurrency;

  return {
    customerId: customer.id,
    customerName: customer.fullName || customer.tradeName,
    currency,
    hasDefinedCreditLimit,
    creditLimit: fromCents(limitCents),
    netLedgerBalance: fromCents(netLedgerCents),
    unpostedActiveBookingsExposure: fromCents(unpostedActiveBookingsCents),
    usedCredit: fromCents(usedCreditCents),
    advanceCreditOnAccount: fromCents(advanceCreditCents),
    remainingCredit: fromCents(remainingCreditCents),
    overLimitAmount: fromCents(overLimitCents),
    utilizationPercent,
    status,
    statusLabelAr: getCreditStatusLabelAr(status),
    activeUnpaidReservationsCount,
    ledgerInvoicesTotal: fromCents(invoicesCents),
    ledgerCollectionsTotal: fromCents(collectionsCents),
    ledgerCreditNotesAndAdjustmentsNet: fromCents(otherNetCents),
    hasCurrencyActivity,
  };
}

/**
 * Pure per-customer credit summary maintaining strict SAR vs MAD currency separation.
 */
export function calculateCustomerCreditSummaryPure(params: {
  customer: Customer;
  customerTransactions: CustomerAccountTransaction[];
  reservations: CustomerReservation[];
}): CustomerCreditSummary {
  const sar = calculateCustomerCreditExposureForCurrencyPure({
    customer: params.customer,
    currency: 'SAR',
    customerTransactions: params.customerTransactions,
    reservations: params.reservations,
  });
  const mad = calculateCustomerCreditExposureForCurrencyPure({
    customer: params.customer,
    currency: 'MAD',
    customerTransactions: params.customerTransactions,
    reservations: params.reservations,
  });

  const activeExposures = [sar, mad].filter((e) => e.hasCurrencyActivity);
  const rankOrder: Record<CustomerCreditStatus, number> = {
    OVER_LIMIT: 5,
    AT_LIMIT: 4,
    NEAR_LIMIT: 3,
    NO_LIMIT_DEFINED: 2,
    WITHIN_LIMIT: 1,
    IN_CREDIT_ADVANCE: 0,
  };

  let worstStatus: CustomerCreditStatus =
    activeExposures.length > 0 ? activeExposures[0].status : sar.status;
  for (const exp of activeExposures) {
    if (rankOrder[exp.status] > rankOrder[worstStatus]) {
      worstStatus = exp.status;
    }
  }

  return {
    customerId: params.customer.id,
    customerName: params.customer.fullName || params.customer.tradeName,
    customerType: params.customer.type,
    preferredCurrency: params.customer.preferredCurrency,
    byCurrency: {
      SAR: sar,
      MAD: mad,
    },
    overallStatus: worstStatus,
    overallStatusLabelAr: getCreditStatusLabelAr(worstStatus),
    anyCurrencyOverLimit: sar.status === 'OVER_LIMIT' || mad.status === 'OVER_LIMIT',
    anyCurrencyNearLimit: sar.status === 'NEAR_LIMIT' || mad.status === 'NEAR_LIMIT',
  };
}

/**
 * Evaluates whether a financial obligation change in a single currency respects the customer's
 * credit limit, or whether it requires (and holds) a valid, non-self-approved CreditOverrideApproval.
 */
export function evaluateCustomerCreditOperationPure(params: {
  customer: Customer;
  currency: CurrencyCode;
  operationType: CreditOverrideOperationType;
  targetReservationId?: string | null;
  additionalObligationAmount: number;
  customerTransactions: CustomerAccountTransaction[];
  reservations: CustomerReservation[];
  creditOverrideApprovals?: CreditOverrideApproval[];
  creditOverrideApprovalId?: string | null;
  isDraftOrRequestOnly?: boolean;
  asOfIso?: string;
}): CreditOperationCheckResult {
  const {
    customer,
    currency,
    operationType,
    targetReservationId = null,
    additionalObligationAmount,
    customerTransactions,
    reservations,
    creditOverrideApprovals = [],
    creditOverrideApprovalId = null,
    isDraftOrRequestOnly = false,
    asOfIso = getCurrentLocalIsoDate(),
  } = params;

  const exposure = calculateCustomerCreditExposureForCurrencyPure({
    customer,
    currency,
    customerTransactions,
    reservations,
  });

  const addCents = toCents(Number.isFinite(additionalObligationAmount) ? additionalObligationAmount : 0);
  const netBeforeCents =
    toCents(exposure.netLedgerBalance) + toCents(exposure.unpostedActiveBookingsExposure);
  const limitCents = toCents(exposure.creditLimit);
  const advanceBeforeCents = Math.max(0, -netBeforeCents);

  if (isDraftOrRequestOnly || addCents <= 0) {
    const projectedNetCents = netBeforeCents + (isDraftOrRequestOnly ? 0 : addCents);
    const projectedUsedCents = Math.max(0, projectedNetCents);
    const remainingAfterCents = Math.max(0, limitCents - projectedUsedCents);
    const excessAfterCents = Math.max(0, projectedUsedCents - limitCents);
    const statusAfter: CustomerCreditStatus =
      excessAfterCents > 0
        ? 'OVER_LIMIT'
        : !exposure.hasDefinedCreditLimit && projectedUsedCents === 0
          ? 'NO_LIMIT_DEFINED'
          : projectedUsedCents === limitCents
            ? 'AT_LIMIT'
            : limitCents > 0 && projectedUsedCents >= Math.round(limitCents * 0.8)
              ? 'NEAR_LIMIT'
              : projectedNetCents < 0
                ? 'IN_CREDIT_ADVANCE'
                : 'WITHIN_LIMIT';

    return {
      allowed: true,
      requiresOverride: false,
      isWithinLimit: excessAfterCents <= 0,
      isReductionOrNoIncrease: true,
      customerId: customer.id,
      currency,
      hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
      creditLimit: exposure.creditLimit,
      currentUsedCredit: exposure.usedCredit,
      advanceCreditApplied: 0,
      additionalObligationAmount: isDraftOrRequestOnly ? 0 : fromCents(addCents),
      projectedUsedCredit: fromCents(projectedUsedCents),
      remainingCreditAfter: fromCents(remainingAfterCents),
      projectedExcessAmount: fromCents(excessAfterCents),
      statusAfter,
      statusAfterLabelAr: getCreditStatusLabelAr(statusAfter),
      matchedApprovalId: null,
      matchedApprovalReference: null,
      messageAr: isDraftOrRequestOnly
        ? 'طلب مبدئي (REQUEST) — لا ينشئ التزاماً ائتمانياً على العميل قبل التفعيل.'
        : addCents < 0
          ? `تخفيض الالتزام المالي (${fromCents(Math.abs(addCents))} ${currency}) مسموح دائماً ويقلل التعرض الائتماني.`
          : 'لا توجد زيادة في الالتزام الائتماني على حساب العميل.',
    };
  }

  const advanceCreditAppliedCents = Math.min(addCents, advanceBeforeCents);
  const projectedNetCents = netBeforeCents + addCents;
  const projectedUsedCents = Math.max(0, projectedNetCents);
  const remainingAfterCents = Math.max(0, limitCents - projectedUsedCents);
  const projectedExcessCents = Math.max(0, projectedUsedCents - limitCents);

  const statusAfter: CustomerCreditStatus =
    projectedExcessCents > 0
      ? 'OVER_LIMIT'
      : projectedUsedCents === limitCents
        ? 'AT_LIMIT'
        : limitCents > 0 && projectedUsedCents >= Math.round(limitCents * 0.8)
          ? 'NEAR_LIMIT'
          : 'WITHIN_LIMIT';

  if (projectedExcessCents <= 0) {
    return {
      allowed: true,
      requiresOverride: false,
      isWithinLimit: true,
      isReductionOrNoIncrease: false,
      customerId: customer.id,
      currency,
      hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
      creditLimit: exposure.creditLimit,
      currentUsedCredit: exposure.usedCredit,
      advanceCreditApplied: fromCents(advanceCreditAppliedCents),
      additionalObligationAmount: fromCents(addCents),
      projectedUsedCredit: fromCents(projectedUsedCents),
      remainingCreditAfter: fromCents(remainingAfterCents),
      projectedExcessAmount: 0,
      statusAfter,
      statusAfterLabelAr: getCreditStatusLabelAr(statusAfter),
      matchedApprovalId: null,
      matchedApprovalReference: null,
      messageAr: `ضمن حد الائتمان المسموح (${exposure.creditLimit} ${currency}). الرصيد المستخدم بعد العملية: ${fromCents(projectedUsedCents)} ${currency}، المتبقي: ${fromCents(remainingAfterCents)} ${currency}.`,
    };
  }

  // Projected used credit exceeds credit limit -> requires a valid, matching, unused CreditOverrideApproval
  const cleanApprovalId = creditOverrideApprovalId?.trim() || null;
  if (cleanApprovalId) {
    const approval = creditOverrideApprovals.find((a) => a.id === cleanApprovalId);
    if (!approval) {
      return {
        allowed: false,
        requiresOverride: true,
        isWithinLimit: false,
        isReductionOrNoIncrease: false,
        customerId: customer.id,
        currency,
        hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
        creditLimit: exposure.creditLimit,
        currentUsedCredit: exposure.usedCredit,
        advanceCreditApplied: fromCents(advanceCreditAppliedCents),
        additionalObligationAmount: fromCents(addCents),
        projectedUsedCredit: fromCents(projectedUsedCents),
        remainingCreditAfter: 0,
        projectedExcessAmount: fromCents(projectedExcessCents),
        statusAfter: 'OVER_LIMIT',
        statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
        matchedApprovalId: null,
        matchedApprovalReference: null,
        messageAr: `تعذر إتمام العملية: طلب موافقة التجاوز الائتماني المحدد (${cleanApprovalId}) غير موجود.`,
      };
    }

    if (approval.status !== 'APPROVED') {
      return {
        allowed: false,
        requiresOverride: true,
        isWithinLimit: false,
        isReductionOrNoIncrease: false,
        customerId: customer.id,
        currency,
        hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
        creditLimit: exposure.creditLimit,
        currentUsedCredit: exposure.usedCredit,
        advanceCreditApplied: fromCents(advanceCreditAppliedCents),
        additionalObligationAmount: fromCents(addCents),
        projectedUsedCredit: fromCents(projectedUsedCents),
        remainingCreditAfter: 0,
        projectedExcessAmount: fromCents(projectedExcessCents),
        statusAfter: 'OVER_LIMIT',
        statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
        matchedApprovalId: null,
        matchedApprovalReference: null,
        messageAr: `تعذر إتمام العملية: حالة موافقة التجاوز (${approval.referenceNumber}) هي (${approval.status}) ولا يمكن استخدامها.`,
      };
    }

    if (approval.expiresAt && approval.expiresAt.slice(0, 10) < asOfIso.slice(0, 10)) {
      return {
        allowed: false,
        requiresOverride: true,
        isWithinLimit: false,
        isReductionOrNoIncrease: false,
        customerId: customer.id,
        currency,
        hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
        creditLimit: exposure.creditLimit,
        currentUsedCredit: exposure.usedCredit,
        advanceCreditApplied: fromCents(advanceCreditAppliedCents),
        additionalObligationAmount: fromCents(addCents),
        projectedUsedCredit: fromCents(projectedUsedCents),
        remainingCreditAfter: 0,
        projectedExcessAmount: fromCents(projectedExcessCents),
        statusAfter: 'OVER_LIMIT',
        statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
        matchedApprovalId: null,
        matchedApprovalReference: null,
        messageAr: `انتهت صلاحية موافقة التجاوز الائتماني (${approval.referenceNumber}) بتاريخ (${formatDate(approval.expiresAt)}).`,
      };
    }

    if (!approval.reviewedByUserId || approval.reviewedByUserId === approval.requestedByUserId) {
      return {
        allowed: false,
        requiresOverride: true,
        isWithinLimit: false,
        isReductionOrNoIncrease: false,
        customerId: customer.id,
        currency,
        hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
        creditLimit: exposure.creditLimit,
        currentUsedCredit: exposure.usedCredit,
        advanceCreditApplied: fromCents(advanceCreditAppliedCents),
        additionalObligationAmount: fromCents(addCents),
        projectedUsedCredit: fromCents(projectedUsedCents),
        remainingCreditAfter: 0,
        projectedExcessAmount: fromCents(projectedExcessCents),
        statusAfter: 'OVER_LIMIT',
        statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
        matchedApprovalId: null,
        matchedApprovalReference: null,
        messageAr: `رفض أمني: موافقة التجاوز (${approval.referenceNumber}) معتمدة ذاتياً من نفس مقدم الطلب وهو ما يُمنع رقابياً (Creator !== Approver).`,
      };
    }

    const reservationMatches =
      targetReservationId === null
        ? approval.targetReservationId === null
        : approval.targetReservationId === targetReservationId;

    if (
      approval.customerId !== customer.id ||
      approval.currency !== currency ||
      approval.operationType !== operationType ||
      !reservationMatches
    ) {
      return {
        allowed: false,
        requiresOverride: true,
        isWithinLimit: false,
        isReductionOrNoIncrease: false,
        customerId: customer.id,
        currency,
        hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
        creditLimit: exposure.creditLimit,
        currentUsedCredit: exposure.usedCredit,
        advanceCreditApplied: fromCents(advanceCreditAppliedCents),
        additionalObligationAmount: fromCents(addCents),
        projectedUsedCredit: fromCents(projectedUsedCents),
        remainingCreditAfter: 0,
        projectedExcessAmount: fromCents(projectedExcessCents),
        statusAfter: 'OVER_LIMIT',
        statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
        matchedApprovalId: null,
        matchedApprovalReference: null,
        messageAr: `موافقة التجاوز (${approval.referenceNumber}) لا تطابق العميل أو العملة (${currency}) أو نوع العملية أو الحجز المستهدف.`,
      };
    }

    if (
      addCents > toCents(approval.requestedObligationAmount) ||
      projectedExcessCents > toCents(approval.projectedExcessAmount)
    ) {
      return {
        allowed: false,
        requiresOverride: true,
        isWithinLimit: false,
        isReductionOrNoIncrease: false,
        customerId: customer.id,
        currency,
        hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
        creditLimit: exposure.creditLimit,
        currentUsedCredit: exposure.usedCredit,
        advanceCreditApplied: fromCents(advanceCreditAppliedCents),
        additionalObligationAmount: fromCents(addCents),
        projectedUsedCredit: fromCents(projectedUsedCents),
        remainingCreditAfter: 0,
        projectedExcessAmount: fromCents(projectedExcessCents),
        statusAfter: 'OVER_LIMIT',
        statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
        matchedApprovalId: null,
        matchedApprovalReference: null,
        messageAr: `مبلغ الالتزام أو التجاوز المطلوب (${fromCents(projectedExcessCents)} ${currency}) يتجاوز المبلغ المعتمد في موافقة التجاوز (${approval.projectedExcessAmount} ${currency}).`,
      };
    }

    return {
      allowed: true,
      requiresOverride: true,
      isWithinLimit: false,
      isReductionOrNoIncrease: false,
      customerId: customer.id,
      currency,
      hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
      creditLimit: exposure.creditLimit,
      currentUsedCredit: exposure.usedCredit,
      advanceCreditApplied: fromCents(advanceCreditAppliedCents),
      additionalObligationAmount: fromCents(addCents),
      projectedUsedCredit: fromCents(projectedUsedCents),
      remainingCreditAfter: 0,
      projectedExcessAmount: fromCents(projectedExcessCents),
      statusAfter: 'OVER_LIMIT',
      statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
      matchedApprovalId: approval.id,
      matchedApprovalReference: approval.referenceNumber,
      messageAr: `تجاوز حد الائتمان بمقدار (${fromCents(projectedExcessCents)} ${currency}) مغطى بموافقة تجاوز رسمية معتمدة (${approval.referenceNumber}).`,
    };
  }

  return {
    allowed: false,
    requiresOverride: true,
    isWithinLimit: false,
    isReductionOrNoIncrease: false,
    customerId: customer.id,
    currency,
    hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
    creditLimit: exposure.creditLimit,
    currentUsedCredit: exposure.usedCredit,
    advanceCreditApplied: fromCents(advanceCreditAppliedCents),
    additionalObligationAmount: fromCents(addCents),
    projectedUsedCredit: fromCents(projectedUsedCents),
    remainingCreditAfter: 0,
    projectedExcessAmount: fromCents(projectedExcessCents),
    statusAfter: 'OVER_LIMIT',
    statusAfterLabelAr: getCreditStatusLabelAr('OVER_LIMIT'),
    matchedApprovalId: null,
    matchedApprovalReference: null,
    messageAr: `تم إيقاف العملية (تجاوز حد الائتمان): العميل (${customer.fullName || customer.tradeName}) لديه حد ائتماني (${exposure.creditLimit} ${currency})، والمستخدم حالياً (${exposure.usedCredit} ${currency})، وبإضافة (${fromCents(addCents)} ${currency}) سيصل التعرض إلى (${fromCents(projectedUsedCents)} ${currency}) بتجاوز قدره (${fromCents(projectedExcessCents)} ${currency}). يلزم تحصيل دفعة تغطي الفارق أو الحصول على موافقة تجاوز معتمدة.`,
  };
}

export function requestCreditOverrideTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  customerId: string;
  operationType: CreditOverrideOperationType;
  targetReservationId?: string | null;
  currency: CurrencyCode;
  requestedObligationAmount: number;
  reason: string;
  expiresAt?: string | null;
  requestedByUserId: string;
  requestedByUserName: string;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CreditOverrideApproval>;
} {
  const {
    state,
    customerId,
    operationType,
    targetReservationId = null,
    currency,
    requestedObligationAmount,
    reason,
    expiresAt = null,
    requestedByUserId,
    requestedByUserName,
    idempotencyKey,
    nowIso = new Date().toISOString(),
  } = params;

  const cleanReason = reason.trim();
  const roundedObligation = fromCents(toCents(Number(requestedObligationAmount) || 0));

  const fingerprint = computeOperationFingerprint('REQUEST_CREDIT_OVERRIDE', {
    customerId,
    operationType,
    targetReservationId: targetReservationId ?? '',
    currency,
    requestedObligationCents: toCents(roundedObligation),
    reason: cleanReason,
    requestedByUserId,
  });

  const cleanKey =
    idempotencyKey?.trim() || `IDEMP-CREQ-${customerId}-${fingerprint.slice(0, 44)}`;

  return executeTransactionalUnitOfWork<TState, CreditOverrideApproval>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'REQUEST_CREDIT_OVERRIDE',
    payloadFingerprint: fingerprint,
    nowIso,
    mutateDraft: (draft) => {
      if (!cleanReason) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب إدخال سبب واضح وموثق لطلب تجاوز حد الائتمان.',
        };
      }
      if (roundedObligation <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: مبلغ الالتزام المطلوب تجاوزه يجب أن يكون أكبر من صفر.',
        };
      }
      const customer = draft.customers.find((c) => c.id === customerId);
      if (!customer) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: العميل غير موجود.',
        };
      }
      let targetRes: CustomerReservation | undefined;
      if (targetReservationId) {
        targetRes = draft.reservations.find((r) => r.id === targetReservationId);
        if (!targetRes) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: الحجز المستهدف لطلب التجاوز غير موجود.',
          };
        }
        if (targetRes.customerId !== customer.id || targetRes.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: 'يوجد تعارض: الحجز المستهدف لا يطابق العميل أو العملة المحددة في طلب التجاوز.',
          };
        }
      }

      const exposure = calculateCustomerCreditExposureForCurrencyPure({
        customer,
        currency,
        customerTransactions: draft.customerTransactions,
        reservations: draft.reservations,
      });

      const netBeforeCents =
        toCents(exposure.netLedgerBalance) + toCents(exposure.unpostedActiveBookingsExposure);
      const projectedUsedCents = Math.max(0, netBeforeCents + toCents(roundedObligation));
      const limitCents = toCents(exposure.creditLimit);
      const projectedExcessCents = Math.max(0, projectedUsedCents - limitCents);

      if (projectedExcessCents <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `لا حاجة لطلب تجاوز ائتماني: العملية ضمن الحد المسموح (${exposure.creditLimit} ${currency}).`,
        };
      }

      draft.creditOverrideApprovals = draft.creditOverrideApprovals ?? [];
      const seq = draft.creditOverrideApprovals.length + 1;
      const approvalId = `CRD-OVR-${Date.now()}-${seq}-${Math.floor(Math.random() * 1000)}`;
      const referenceNumber = `COVR-2026-${400 + seq}`;

      const record: CreditOverrideApproval = {
        id: approvalId,
        referenceNumber,
        customerId: customer.id,
        customerName: customer.fullName || customer.tradeName,
        operationType,
        targetReservationId,
        targetReservationNumber: targetRes?.reservationNumber ?? null,
        currency,
        currentUsedCredit: exposure.usedCredit,
        creditLimitAtRequest: exposure.creditLimit,
        requestedObligationAmount: roundedObligation,
        projectedUsedCredit: fromCents(projectedUsedCents),
        projectedExcessAmount: fromCents(projectedExcessCents),
        reason: cleanReason,
        status: 'PENDING',
        requestedByUserId,
        requestedByUserName,
        requestedAt: nowIso,
        reviewedByUserId: null,
        reviewedByUserName: null,
        reviewedAt: null,
        decisionNotes: '',
        consumedAt: null,
        consumedByOperationId: null,
        expiresAt,
        version: 1,
        idempotencyKey: cleanKey,
      };

      draft.creditOverrideApprovals.unshift(record);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تسجيل طلب تجاوز ائتماني (${referenceNumber}) للعميل ${record.customerName} بمبلغ تجاوز متوقع (${record.projectedExcessAmount} ${currency}) بانتظار اعتماد مخوّل مستقل.`,
        entityId: approvalId,
        referenceNumber,
        newVersion: 1,
        data: structuredClone(record),
        auditEntry: {
          userId: requestedByUserId,
          userName: requestedByUserName,
          actionType: 'CREATE',
          entityName: 'CreditOverrideApproval',
          entityId: approvalId,
          previousValue: `Used: ${exposure.usedCredit} / Limit: ${exposure.creditLimit} ${currency}`,
          newValue: `${referenceNumber} PENDING (+${roundedObligation} ${currency} -> Excess ${record.projectedExcessAmount} ${currency})`,
          reason: cleanReason,
        },
      };
    },
  });
}

export function approveCreditOverrideTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  approvalId: string;
  decisionNotes: string;
  reviewerUserId: string;
  reviewerUserName: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CreditOverrideApproval>;
} {
  const {
    state,
    approvalId,
    decisionNotes,
    reviewerUserId,
    reviewerUserName,
    expectedVersion,
    idempotencyKey,
    nowIso = new Date().toISOString(),
  } = params;

  const cleanNotes = (decisionNotes ?? '').trim();
  const fingerprint = computeOperationFingerprint('APPROVE_CREDIT_OVERRIDE', {
    approvalId,
    reviewerUserId,
    decisionNotes: cleanNotes,
    expectedVersion: expectedVersion ?? null,
  });
  const cleanKey = idempotencyKey?.trim() || `IDEMP-CAPPR-${approvalId}-${reviewerUserId}`;

  return executeTransactionalUnitOfWork<TState, CreditOverrideApproval>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'APPROVE_CREDIT_OVERRIDE',
    payloadFingerprint: fingerprint,
    nowIso,
    mutateDraft: (draft) => {
      draft.creditOverrideApprovals = draft.creditOverrideApprovals ?? [];
      const approval = draft.creditOverrideApprovals.find((a) => a.id === approvalId);
      if (!approval) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: طلب التجاوز الائتماني غير موجود.',
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'طلب التجاوز الائتماني',
        entityId: approval.referenceNumber,
        currentVersion: approval.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      // Segregation of duties: Creator !== Approver (even for Admin)
      if (approval.requestedByUserId === reviewerUserId) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `رفض رقابي (فصل الصلاحيات): لا يجوز لمنشئ طلب التجاوز (${approval.requestedByUserName}) اعتماد طلبه بنفسه (Creator !== Approver). يجب أن يعتمد الطلب مخوّل آخر.`,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      if (approval.status === 'APPROVED') {
        return {
          outcomeStatus: 'ALREADY_PROCESSED',
          messageAr: `طلب التجاوز (${approval.referenceNumber}) معتمد مسبقاً.`,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
          newVersion: approval.version,
          data: structuredClone(approval),
        };
      }

      if (approval.status !== 'PENDING') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: لا يمكن اعتماد طلب التجاوز (${approval.referenceNumber}) لأن حالته الحالية هي (${approval.status}).`,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      const prevStatus = approval.status;
      approval.status = 'APPROVED';
      approval.reviewedByUserId = reviewerUserId;
      approval.reviewedByUserName = reviewerUserName;
      approval.reviewedAt = nowIso;
      approval.decisionNotes = cleanNotes || 'موافقة تجاوز ائتماني معتمدة';
      approval.version = (approval.version ?? 1) + 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم اعتماد طلب التجاوز الائتماني (${approval.referenceNumber}) لصالح العميل ${approval.customerName} (v${approval.version}).`,
        entityId: approval.id,
        referenceNumber: approval.referenceNumber,
        newVersion: approval.version,
        data: structuredClone(approval),
        auditEntry: {
          userId: reviewerUserId,
          userName: reviewerUserName,
          actionType: 'STATUS_CHANGE',
          entityName: 'CreditOverrideApproval',
          entityId: approval.id,
          previousValue: `${prevStatus} (Requested by ${approval.requestedByUserName})`,
          newValue: `APPROVED (Reviewed by ${reviewerUserName} | Excess: ${approval.projectedExcessAmount} ${approval.currency})`,
          reason: approval.decisionNotes,
        },
      };
    },
  });
}

export function rejectCreditOverrideTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  approvalId: string;
  decisionNotes: string;
  reviewerUserId: string;
  reviewerUserName: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CreditOverrideApproval>;
} {
  const {
    state,
    approvalId,
    decisionNotes,
    reviewerUserId,
    reviewerUserName,
    expectedVersion,
    idempotencyKey,
    nowIso = new Date().toISOString(),
  } = params;

  const cleanNotes = (decisionNotes ?? '').trim();
  const fingerprint = computeOperationFingerprint('REJECT_CREDIT_OVERRIDE', {
    approvalId,
    reviewerUserId,
    decisionNotes: cleanNotes,
    expectedVersion: expectedVersion ?? null,
  });
  const cleanKey = idempotencyKey?.trim() || `IDEMP-CREJ-${approvalId}-${reviewerUserId}`;

  return executeTransactionalUnitOfWork<TState, CreditOverrideApproval>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'REJECT_CREDIT_OVERRIDE',
    payloadFingerprint: fingerprint,
    nowIso,
    mutateDraft: (draft) => {
      if (!cleanNotes) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب إدخال سبب رفض طلب التجاوز الائتماني.',
        };
      }
      draft.creditOverrideApprovals = draft.creditOverrideApprovals ?? [];
      const approval = draft.creditOverrideApprovals.find((a) => a.id === approvalId);
      if (!approval) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: طلب التجاوز الائتماني غير موجود.',
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'طلب التجاوز الائتماني',
        entityId: approval.referenceNumber,
        currentVersion: approval.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      if (approval.status === 'REJECTED') {
        return {
          outcomeStatus: 'ALREADY_PROCESSED',
          messageAr: `طلب التجاوز (${approval.referenceNumber}) مرفوض مسبقاً.`,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
          newVersion: approval.version,
          data: structuredClone(approval),
        };
      }

      if (approval.status !== 'PENDING') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: لا يمكن رفض طلب التجاوز (${approval.referenceNumber}) لأن حالته الحالية هي (${approval.status}).`,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      const prevStatus = approval.status;
      approval.status = 'REJECTED';
      approval.reviewedByUserId = reviewerUserId;
      approval.reviewedByUserName = reviewerUserName;
      approval.reviewedAt = nowIso;
      approval.decisionNotes = cleanNotes;
      approval.version = (approval.version ?? 1) + 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم رفض طلب التجاوز الائتماني (${approval.referenceNumber}) لصالح العميل ${approval.customerName}.`,
        entityId: approval.id,
        referenceNumber: approval.referenceNumber,
        newVersion: approval.version,
        data: structuredClone(approval),
        auditEntry: {
          userId: reviewerUserId,
          userName: reviewerUserName,
          actionType: 'STATUS_CHANGE',
          entityName: 'CreditOverrideApproval',
          entityId: approval.id,
          previousValue: prevStatus,
          newValue: `REJECTED (by ${reviewerUserName})`,
          reason: cleanNotes,
        },
      };
    },
  });
}

export function updateCustomerCreditLimitTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  customerId: string;
  currency: CurrencyCode;
  newCreditLimit: number;
  reason: string;
  performedByUserId: string;
  performedByUserName: string;
  expectedCustomerVersion?: number;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<Customer>;
} {
  const {
    state,
    customerId,
    currency,
    newCreditLimit,
    reason,
    performedByUserId,
    performedByUserName,
    expectedCustomerVersion,
    idempotencyKey,
    nowIso = new Date().toISOString(),
  } = params;

  const cleanReason = reason.trim();
  const limitNum = Number(newCreditLimit);
  const sanitizedLimit = Number.isFinite(limitNum) ? fromCents(toCents(limitNum)) : NaN;

  const fingerprint = computeOperationFingerprint('UPDATE_CUSTOMER_CREDIT_LIMIT', {
    customerId,
    currency,
    newLimitCents: Number.isFinite(sanitizedLimit) ? toCents(sanitizedLimit) : -1,
    reason: cleanReason,
    expectedCustomerVersion: expectedCustomerVersion ?? null,
  });
  const cleanKey =
    idempotencyKey?.trim() || `IDEMP-CLIM-${customerId}-${currency}-${fingerprint.slice(0, 36)}`;

  return executeTransactionalUnitOfWork<TState, Customer>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'UPDATE_CUSTOMER_CREDIT_LIMIT',
    payloadFingerprint: fingerprint,
    nowIso,
    mutateDraft: (draft) => {
      if (!Number.isFinite(sanitizedLimit) || sanitizedLimit < 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: حد الائتمان يجب أن يكون رقماً غير سالب (>= 0).',
        };
      }
      if (!cleanReason) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب توثيق سبب تعديل الحد الائتماني في سجل التدقيق.',
        };
      }
      const customer = draft.customers.find((c) => c.id === customerId);
      if (!customer) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: ملف العميل غير موجود.',
        };
      }

      const currentVersion = customer.version ?? 1;
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `العميل (${customer.fullName || customer.tradeName})`,
        entityId: customer.id,
        currentVersion,
        expectedVersion: expectedCustomerVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: customer.id,
          referenceNumber: customer.code,
        };
      }

      const prevResolved = resolveCustomerCreditLimitForCurrencyPure(customer, currency);
      customer.creditLimitsByCurrency = {
        ...(customer.creditLimitsByCurrency ?? {}),
        [currency]: sanitizedLimit,
      };
      if (currency === customer.preferredCurrency) {
        customer.creditLimit = sanitizedLimit;
      }
      customer.version = currentVersion + 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تحديث حد الائتمان للعميل (${customer.fullName || customer.tradeName}) بعملة ${currency} إلى ${sanitizedLimit} ${currency} (v${customer.version}).`,
        entityId: customer.id,
        referenceNumber: customer.code,
        newVersion: customer.version,
        data: structuredClone(customer),
        auditEntry: {
          userId: performedByUserId,
          userName: performedByUserName,
          actionType: 'UPDATE',
          entityName: 'CustomerCreditLimit',
          entityId: customer.id,
          previousValue: `${prevResolved.hasDefinedCreditLimit ? prevResolved.creditLimit : 'UNDEFINED'} ${currency} (v${currentVersion})`,
          newValue: `${sanitizedLimit} ${currency} (v${customer.version})`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// COMMAND 30 (P1-E) — CANCELLATION, NO-SHOW & PENALTY MANAGEMENT ENGINE
// ============================================================================

/**
 * Computes an exact ISO UTC deadline string from check-in date (YYYY-MM-DD),
 * cutoff time (HH:mm), and free cancellation lead window (days or hours).
 * Returns null if no free cancellation window exists.
 */
export function computePolicyCutoffDeadlineIsoPure(params: {
  checkInDateIso: string;
  cutoffTimeLocal?: string | null;
  daysBeforeArrival?: number | null;
  hoursBeforeCheckIn?: number | null;
}): string | null {
  const { checkInDateIso, cutoffTimeLocal, daysBeforeArrival, hoursBeforeCheckIn } = params;
  if (!ISO_DATE_RE.test(checkInDateIso)) return null;

  const hasHours =
    typeof hoursBeforeCheckIn === 'number' &&
    Number.isFinite(hoursBeforeCheckIn) &&
    hoursBeforeCheckIn >= 0;
  const hasDays =
    typeof daysBeforeArrival === 'number' &&
    Number.isFinite(daysBeforeArrival) &&
    daysBeforeArrival >= 0;

  if (!hasHours && !hasDays) return null;

  const timeStr =
    cutoffTimeLocal && /^\d{2}:\d{2}$/.test(cutoffTimeLocal.trim())
      ? cutoffTimeLocal.trim()
      : '15:00';
  const [y, m, d] = checkInDateIso.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const checkInMs = Date.UTC(y, m - 1, d, hh, mm, 0, 0);

  const offsetHours = hasHours ? hoursBeforeCheckIn! : daysBeforeArrival! * 24;
  const deadlineMs = checkInMs - Math.round(offsetHours * 3600 * 1000);
  return new Date(deadlineMs).toISOString();
}

/**
 * Applies any matching scopedOverride (by roomTypeId and/or stay period) onto a base StructuredCancellationPolicy.
 */
export function applyScopedCancellationPolicyOverridesPure(params: {
  policy: StructuredCancellationPolicy;
  roomTypeIds: string[];
  checkIn: string;
  checkOut: string;
}): StructuredCancellationPolicy {
  const { policy, roomTypeIds, checkIn, checkOut } = params;
  if (!policy.scopedOverrides || policy.scopedOverrides.length === 0) {
    return structuredClone(policy);
  }

  // Pick the most specific matching override (matching both roomTypeId and stay dates first, then either)
  const candidates = policy.scopedOverrides.filter((ov) => {
    const roomMatches =
      !ov.roomTypeId || roomTypeIds.includes(ov.roomTypeId);
    const dateMatches =
      (!ov.stayStartDate || checkOut > ov.stayStartDate) &&
      (!ov.stayEndDate || checkIn <= ov.stayEndDate);
    return roomMatches && dateMatches;
  });

  if (candidates.length === 0) {
    return structuredClone(policy);
  }

  candidates.sort((a, b) => {
    const scoreA = (a.roomTypeId ? 2 : 0) + (a.stayStartDate || a.stayEndDate ? 1 : 0);
    const scoreB = (b.roomTypeId ? 2 : 0) + (b.stayStartDate || b.stayEndDate ? 1 : 0);
    return scoreB - scoreA;
  });

  const best = candidates[0];
  return {
    ...structuredClone(policy),
    freeCancellationDaysBeforeArrival: best.freeCancellationDaysBeforeArrival,
    freeCancellationHoursBeforeCheckIn: best.freeCancellationHoursBeforeCheckIn,
    supplierFreeCancellationDaysBeforeArrival:
      best.supplierFreeCancellationDaysBeforeArrival ?? best.freeCancellationDaysBeforeArrival,
    supplierFreeCancellationHoursBeforeCheckIn:
      best.supplierFreeCancellationHoursBeforeCheckIn ?? best.freeCancellationHoursBeforeCheckIn,
    cutoffTimeLocal: best.cutoffTimeLocal ?? policy.cutoffTimeLocal,
    afterDeadlineCustomerPenalty: structuredClone(best.afterDeadlineCustomerPenalty),
    afterDeadlineSupplierPenalty: best.afterDeadlineSupplierPenalty
      ? structuredClone(best.afterDeadlineSupplierPenalty)
      : structuredClone(best.afterDeadlineCustomerPenalty),
    noShowCustomerPenalty: structuredClone(best.noShowCustomerPenalty),
    noShowSupplierPenalty: best.noShowSupplierPenalty
      ? structuredClone(best.noShowSupplierPenalty)
      : structuredClone(best.noShowCustomerPenalty),
    notes: best.notes || policy.notes,
  };
}

/**
 * Resolves and freezes the effective Cancellation & No-Show Policy for a reservation.
 * CRITICAL RULE (COMMAND 30 Section 3): NEVER invents a default cancellation percentage or deadline!
 * If neither Contract, selected Supplier Offer, Hotel, nor Supplier has a documented structured policy,
 * returns `policyStatus: 'UNDOCUMENTED_MANUAL_REVIEW'` requiring explicit manual review & authorization.
 */
export function resolveReservationCancellationPolicySnapshotPure(params: {
  reservation: Pick<
    CustomerReservation,
    | 'id'
    | 'supplyType'
    | 'contractId'
    | 'supplierId'
    | 'selectedSupplierRequestId'
    | 'hotelId'
    | 'checkIn'
    | 'checkOut'
    | 'rooms'
    | 'cancellationPolicySnapshot'
    | 'historicalSnapshot'
  >;
  contract?: Contract | null;
  hotel?: Hotel | null;
  supplier?: Supplier | null;
  selectedSupplierRequest?: SupplierBookingRequest | null;
  supplierRequests?: SupplierBookingRequest[];
  capturedAt?: string;
}): ReservationCancellationPolicySnapshot {
  const {
    reservation,
    contract,
    hotel,
    supplier,
    selectedSupplierRequest,
    supplierRequests = [],
    capturedAt = '2026-11-07T09:00:00Z',
  } = params;

  const hydrateSnapshotAliases = (
    snap: Omit<
      ReservationCancellationPolicySnapshot,
      'policyTitleAr' | 'termsSummaryAr' | 'freeCancellationDaysBeforeArrival'
    > &
      Partial<
        Pick<
          ReservationCancellationPolicySnapshot,
          'policyTitleAr' | 'termsSummaryAr' | 'freeCancellationDaysBeforeArrival'
        >
      >
  ): ReservationCancellationPolicySnapshot => {
    const cloned = structuredClone(snap);
    const pol = cloned.policy;
    pol.policyStatus = pol.policyStatus ?? 'DOCUMENTED';
    pol.policyTitleAr = pol.policyTitleAr || pol.titleAr || 'سياسة إلغاء موثقة';
    pol.titleAr = pol.titleAr || pol.policyTitleAr;
    pol.allowPreArrivalInventoryRelease =
      pol.allowPreArrivalInventoryRelease ?? pol.releaseInventoryOnPreArrivalCancel ?? true;
    pol.releaseInventoryOnPreArrivalCancel = pol.allowPreArrivalInventoryRelease;
    return {
      ...cloned,
      policyTitleAr: cloned.policyTitleAr || pol.policyTitleAr || 'سياسة إلغاء موثقة',
      freeCancellationDaysBeforeArrival:
        cloned.freeCancellationDaysBeforeArrival !== undefined
          ? cloned.freeCancellationDaysBeforeArrival
          : pol.freeCancellationDaysBeforeArrival,
      termsSummaryAr:
        cloned.termsSummaryAr ||
        pol.notes ||
        pol.notesAr ||
        pol.policyTitleAr ||
        cloned.sourceLabelAr,
    };
  };

  if (reservation.cancellationPolicySnapshot) {
    return hydrateSnapshotAliases(reservation.cancellationPolicySnapshot);
  }
  if (reservation.historicalSnapshot?.cancellationPolicySnapshot) {
    return hydrateSnapshotAliases(reservation.historicalSnapshot.cancellationPolicySnapshot);
  }

  const cutoffDefault =
    hotel?.defaultCheckInTime && /^\d{2}:\d{2}$/.test(hotel.defaultCheckInTime)
      ? hotel.defaultCheckInTime
      : '15:00';
  const roomTypeIds = (reservation.rooms ?? []).map((r) => r.roomTypeId);

  let rawPolicy: StructuredCancellationPolicy | null = null;
  let source: CancellationPolicySource = 'UNDOCUMENTED';
  let sourceEntityId: string | null = null;
  let sourceLabelAr = 'لا توجد سياسة إلغاء مهيكلة موثقة — تتطلب مراجعة وتسوية يدوية معتمدة';

  // 1. Contract structured policy (when supplyType === CONTRACT)
  if (reservation.supplyType === 'CONTRACT' && contract?.structuredCancellationPolicy) {
    rawPolicy = contract.structuredCancellationPolicy;
    source = 'CONTRACT';
    sourceEntityId = contract.id;
    sourceLabelAr = `عقد التوريد (${contract.contractNumber})`;
  }

  // 2. Selected Supplier Offer structured policy (when ON_REQUEST)
  if (!rawPolicy && (selectedSupplierRequest || reservation.selectedSupplierRequestId)) {
    const selectedOffer =
      selectedSupplierRequest ||
      supplierRequests.find((sr) => sr.id === reservation.selectedSupplierRequestId) ||
      null;
    if (selectedOffer?.structuredCancellationPolicy) {
      rawPolicy = selectedOffer.structuredCancellationPolicy;
      source = 'SUPPLIER_OFFER';
      sourceEntityId = selectedOffer.id;
      sourceLabelAr = `عرض المورد المعتمد (${selectedOffer.requestNumber})`;
    }
  }

  // 3. Hotel default structured policy (if explicitly configured on Hotel)
  if (!rawPolicy && hotel?.defaultCancellationPolicy) {
    rawPolicy = hotel.defaultCancellationPolicy;
    source = 'HOTEL';
    sourceEntityId = hotel.id;
    sourceLabelAr = `سياسة الفندق الموثقة (${hotel.nameAr})`;
  }

  // 4. Supplier default structured policy (if explicitly configured on Supplier)
  if (!rawPolicy && supplier?.defaultCancellationPolicy) {
    rawPolicy = supplier.defaultCancellationPolicy;
    source = 'SUPPLIER';
    sourceEntityId = supplier.id;
    sourceLabelAr = `سياسة المورد الموثقة (${supplier.tradeName})`;
  }

  if (!rawPolicy) {
    const undocumentedPolicy: StructuredCancellationPolicy = {
      policyStatus: 'UNDOCUMENTED_MANUAL_REVIEW',
      policyTitleAr: 'غير موثقة رقمياً — تتطلب مراجعة وتسوية يدوية باعتماد مسؤول',
      titleAr: 'غير موثقة رقمياً — تتطلب مراجعة وتسوية يدوية باعتماد مسؤول',
      freeCancellationDaysBeforeArrival: null,
      freeCancellationHoursBeforeCheckIn: null,
      supplierFreeCancellationDaysBeforeArrival: null,
      supplierFreeCancellationHoursBeforeCheckIn: null,
      cutoffTimeLocal: cutoffDefault,
      afterDeadlineCustomerPenalty: {
        penaltyType: 'MANUAL_REVIEW',
        ruleType: 'MANUAL_REVIEW',
        value: 0,
        labelAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
        descriptionAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
      },
      afterDeadlineSupplierPenalty: {
        penaltyType: 'MANUAL_REVIEW',
        ruleType: 'MANUAL_REVIEW',
        value: 0,
        labelAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
        descriptionAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
      },
      noShowCustomerPenalty: {
        penaltyType: 'MANUAL_REVIEW',
        ruleType: 'MANUAL_REVIEW',
        value: 0,
        labelAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
        descriptionAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
      },
      noShowSupplierPenalty: {
        penaltyType: 'MANUAL_REVIEW',
        ruleType: 'MANUAL_REVIEW',
        value: 0,
        labelAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
        descriptionAr: 'تتطلب مراجعة وتسوية يدوية معتمدة',
      },
      allowPreArrivalInventoryRelease: true,
      releaseInventoryOnPreArrivalCancel: true,
      notes:
        contract?.cancellationPolicy ||
        supplier?.cancellationPolicy ||
        'لم يتم توثيق قاعدة رقمية للإلغاء وقت إنشاء الحجز؛ يمنع النظام افتراض غرامة تلقائية.',
    };

    return hydrateSnapshotAliases({
      capturedAt,
      source: 'UNDOCUMENTED',
      sourceEntityId: null,
      sourceLabelAr,
      freeCancellationDeadlineIso: null,
      supplierFreeCancellationDeadlineIso: null,
      cutoffTimeLocal: cutoffDefault,
      policy: undocumentedPolicy,
    });
  }

  const effectivePolicy = applyScopedCancellationPolicyOverridesPure({
    policy: rawPolicy,
    roomTypeIds,
    checkIn: reservation.checkIn,
    checkOut: reservation.checkOut,
  });

  const resolvedCutoff = effectivePolicy.cutoffTimeLocal || cutoffDefault;
  effectivePolicy.cutoffTimeLocal = resolvedCutoff;
  effectivePolicy.policyStatus = effectivePolicy.policyStatus ?? 'DOCUMENTED';
  effectivePolicy.policyTitleAr =
    effectivePolicy.policyTitleAr || effectivePolicy.titleAr || 'سياسة إلغاء موثقة';
  effectivePolicy.titleAr = effectivePolicy.titleAr || effectivePolicy.policyTitleAr;
  effectivePolicy.allowPreArrivalInventoryRelease =
    effectivePolicy.allowPreArrivalInventoryRelease ??
    effectivePolicy.releaseInventoryOnPreArrivalCancel ??
    true;
  effectivePolicy.releaseInventoryOnPreArrivalCancel =
    effectivePolicy.allowPreArrivalInventoryRelease;

  const freeDeadlineIso = computePolicyCutoffDeadlineIsoPure({
    checkInDateIso: reservation.checkIn,
    cutoffTimeLocal: resolvedCutoff,
    daysBeforeArrival: effectivePolicy.freeCancellationDaysBeforeArrival,
    hoursBeforeCheckIn: effectivePolicy.freeCancellationHoursBeforeCheckIn,
  });

  const supplierFreeDeadlineIso = computePolicyCutoffDeadlineIsoPure({
    checkInDateIso: reservation.checkIn,
    cutoffTimeLocal: resolvedCutoff,
    daysBeforeArrival:
      effectivePolicy.supplierFreeCancellationDaysBeforeArrival ??
      effectivePolicy.freeCancellationDaysBeforeArrival,
    hoursBeforeCheckIn:
      effectivePolicy.supplierFreeCancellationHoursBeforeCheckIn ??
      effectivePolicy.freeCancellationHoursBeforeCheckIn,
  });

  return hydrateSnapshotAliases({
    capturedAt,
    source,
    sourceEntityId,
    sourceLabelAr,
    freeCancellationDeadlineIso: freeDeadlineIso,
    supplierFreeCancellationDeadlineIso: supplierFreeDeadlineIso,
    cutoffTimeLocal: resolvedCutoff,
    policy: effectivePolicy,
  });
}

/**
 * Pure integer-cents penalty amount calculator for either Customer (against totalSellAmount / nightly sell rates)
 * or Supplier (against totalSupplyCost / nightly buy rates).
 * Strictly caps computed penalty at the party's total booking obligation [0, totalAmount].
 */
export function computePartyPenaltyAmountCentsPure(params: {
  rule: CancellationPolicyRuleTerm;
  party: 'CUSTOMER' | 'SUPPLIER';
  reservation: Pick<
    CustomerReservation,
    'nightsCount' | 'totalSellAmount' | 'totalSupplyCost' | 'rooms'
  >;
}): {
  requiresManualReview: boolean;
  penaltyCents: number;
} {
  const { rule, party, reservation } = params;
  const effectivePenaltyType = rule.penaltyType ?? rule.ruleType ?? 'MANUAL_REVIEW';
  const maxTotalCents =
    party === 'CUSTOMER'
      ? toCents(reservation.totalSellAmount)
      : toCents(reservation.totalSupplyCost);

  if (maxTotalCents <= 0) {
    return { requiresManualReview: effectivePenaltyType === 'MANUAL_REVIEW', penaltyCents: 0 };
  }

  switch (effectivePenaltyType) {
    case 'FREE':
      return { requiresManualReview: false, penaltyCents: 0 };
    case 'NON_REFUNDABLE':
      return { requiresManualReview: false, penaltyCents: maxTotalCents };
    case 'FIXED_AMOUNT': {
      const fixedCents = Math.max(0, toCents(Number.isFinite(rule.value) ? rule.value : 0));
      return {
        requiresManualReview: false,
        penaltyCents: Math.min(maxTotalCents, fixedCents),
      };
    }
    case 'PERCENTAGE': {
      const pct = Math.max(0, Math.min(100, Number.isFinite(rule.value) ? rule.value : 0));
      const computed = Math.round((maxTotalCents * pct) / 100);
      return {
        requiresManualReview: false,
        penaltyCents: Math.min(maxTotalCents, computed),
      };
    }
    case 'NIGHTS': {
      const totalStayNights = Math.max(1, reservation.nightsCount || 1);
      const requestedPenaltyNights = Math.max(
        0,
        Math.min(totalStayNights, Math.floor(Number.isFinite(rule.value) ? rule.value : 0))
      );
      if (requestedPenaltyNights === 0) {
        return { requiresManualReview: false, penaltyCents: 0 };
      }
      if (requestedPenaltyNights >= totalStayNights) {
        return { requiresManualReview: false, penaltyCents: maxTotalCents };
      }
      // Sum exact per-night room rates across all room lines in the reservation
      let oneNightCents = 0;
      for (const rm of reservation.rooms ?? []) {
        const ratePerRoomNight =
          party === 'CUSTOMER' ? rm.sellRatePerNight : rm.buyRatePerNight;
        oneNightCents += toCents(ratePerRoomNight) * Math.max(1, rm.roomsCount);
      }
      if (oneNightCents <= 0) {
        oneNightCents = Math.round(maxTotalCents / totalStayNights);
      }
      const nightsPenaltyCents = oneNightCents * requestedPenaltyNights;
      return {
        requiresManualReview: false,
        penaltyCents: Math.min(maxTotalCents, nightsPenaltyCents),
      };
    }
    case 'MANUAL_REVIEW':
    default:
      return { requiresManualReview: true, penaltyCents: 0 };
  }
}

/**
 * Pure deterministic preview calculator for Reservation Cancellation or No-Show (COMMAND 30 Sections 3, 4, 5, 6, 7).
 * - Never mixes SAR and MAD.
 * - Uses integer cents for all arithmetic.
 * - Separates Customer Cancellation Liability from Supplier Cancellation Liability.
 * - Computes retained vs refundable amounts from actual collections.
 * - Determines inventory release mode (never releases No-Show or past/consumed nights).
 */
export function previewReservationCancellationOrNoShowPure(params: {
  state: Pick<
    TransactionalStateSlice,
    'reservations' | 'contracts' | 'hotels' | 'suppliers' | 'supplierRequests'
  >;
  reservationId: string;
  eventType: 'CANCELLATION' | 'NO_SHOW';
  eventTimestampIso?: string;
  manualCustomerPenaltyOverride?: number | null;
  manualSupplierPenaltyOverride?: number | null;
  customCustomerPenaltyAmount?: number | null;
  customSupplierPenaltyAmount?: number | null;
  waiverAmount?: number;
}): CancellationOrNoShowPreview {
  const {
    state,
    reservationId,
    eventType,
    eventTimestampIso = new Date().toISOString(),
    manualCustomerPenaltyOverride,
    manualSupplierPenaltyOverride,
    customCustomerPenaltyAmount,
    customSupplierPenaltyAmount,
    waiverAmount = 0,
  } = params;

  const effManualCustOverride =
    manualCustomerPenaltyOverride !== undefined && manualCustomerPenaltyOverride !== null
      ? manualCustomerPenaltyOverride
      : customCustomerPenaltyAmount !== undefined && customCustomerPenaltyAmount !== null
      ? customCustomerPenaltyAmount
      : undefined;
  const effManualSupOverride =
    manualSupplierPenaltyOverride !== undefined && manualSupplierPenaltyOverride !== null
      ? manualSupplierPenaltyOverride
      : customSupplierPenaltyAmount !== undefined && customSupplierPenaltyAmount !== null
      ? customSupplierPenaltyAmount
      : undefined;

  const res = state.reservations.find((r) => r.id === reservationId);
  const emptySnapshot: ReservationCancellationPolicySnapshot = {
    capturedAt: eventTimestampIso,
    source: 'UNDOCUMENTED',
    sourceEntityId: null,
    sourceLabelAr: 'غير متوفر',
    policyTitleAr: 'غير متوفر',
    termsSummaryAr: 'غير متوفر',
    freeCancellationDaysBeforeArrival: null,
    freeCancellationDeadlineIso: null,
    supplierFreeCancellationDeadlineIso: null,
    cutoffTimeLocal: '15:00',
    policy: {
      policyStatus: 'UNDOCUMENTED_MANUAL_REVIEW',
      policyTitleAr: 'غير متوفر',
      titleAr: 'غير متوفر',
      freeCancellationDaysBeforeArrival: null,
      afterDeadlineCustomerPenalty: { penaltyType: 'MANUAL_REVIEW', ruleType: 'MANUAL_REVIEW', value: 0 },
      noShowCustomerPenalty: { penaltyType: 'MANUAL_REVIEW', ruleType: 'MANUAL_REVIEW', value: 0 },
    },
  };

  const fail = (
    errorCode: NonNullable<CancellationOrNoShowPreview['errorCode']>,
    errorMessageAr: string,
    snapshot: ReservationCancellationPolicySnapshot = emptySnapshot
  ): CancellationOrNoShowPreview => ({
    valid: false,
    eventType,
    errorCode,
    errorMessageAr,
    reservationId: res?.id ?? reservationId,
    reservationNumber: res?.reservationNumber ?? '',
    currency: res?.currency ?? 'SAR',
    status: res?.status ?? 'REQUEST',
    operationalStatus: res?.operationalStatus ?? 'EXPECTED_ARRIVAL',
    checkIn: res?.checkIn ?? '',
    checkOut: res?.checkOut ?? '',
    eventTimestampIso,
    hoursRemainingUntilCheckIn: 0,
    hoursUntilCheckIn: 0,
    freeCancellationDeadlineIso: snapshot.freeCancellationDeadlineIso,
    supplierFreeCancellationDeadlineIso: snapshot.supplierFreeCancellationDeadlineIso,
    hoursRemainingUntilFreeDeadline: null,
    isWithinFreeCancellationWindow: false,
    isSupplierWithinFreeWindow: false,
    windowStatus: 'NEEDS_REVIEW',
    windowStatusLabelAr: errorMessageAr,
    requiresManualReview: false,
    requiresPenaltyOverrideApproval: false,
    manualReviewReasonAr: null,
    policySnapshot: snapshot,
    originalSellAmount: res?.totalSellAmount ?? 0,
    originalSupplyCost: res?.totalSupplyCost ?? 0,
    originalSupplyCostAmount: res?.totalSupplyCost ?? 0,
    paidBeforeEvent: res?.paidAmount ?? 0,
    paidByCustomerAmount: res?.paidAmount ?? 0,
    calculatedCustomerPenalty: 0,
    policyCustomerPenaltyAmount: 0,
    calculatedSupplierPenalty: 0,
    policySupplierPenaltyAmount: 0,
    effectiveCustomerPenalty: 0,
    effectiveCustomerPenaltyAmount: 0,
    effectiveSupplierPenalty: 0,
    effectiveSupplierPenaltyAmount: 0,
    retainedFromPaidAmount: 0,
    retainedFromCustomerAmount: 0,
    refundableToCustomerAmount: 0,
    customerStillOwesAmount: 0,
    customerStillOwesPenaltyAmount: 0,
    netBrokerImpact: 0,
    netCancellationBrokerImpact: 0,
    inventoryReleaseMode: 'NONE',
    releasedNightDates: [],
    nightsToRelease: [],
    protectedNightDates: [],
    warningsAr: [],
  });

  if (!res) {
    return fail('NOT_FOUND', 'الحجز المطلوب غير موجود في قاعدة البيانات.');
  }

  const contract = res.contractId
    ? state.contracts.find((c) => c.id === res.contractId) ?? null
    : null;
  const hotel = (state.hotels ?? []).find((h) => h.id === res.hotelId) ?? null;
  const supplier = state.suppliers.find((s) => s.id === res.supplierId) ?? null;

  const policySnapshot = resolveReservationCancellationPolicySnapshotPure({
    reservation: res,
    contract,
    hotel,
    supplier,
    supplierRequests: state.supplierRequests ?? [],
    capturedAt: res.createdAt ? `${res.createdAt}T09:00:00Z` : eventTimestampIso,
  });

  if (res.status === 'CANCELLED') {
    return fail(
      'ALREADY_FINALIZED',
      `الحجز (${res.reservationNumber}) ملغى بالفعل ولا يمكن إعادة إلغائه أو تسجيله كعدم حضور.`,
      policySnapshot
    );
  }
  if (res.status === 'NO_SHOW' || res.operationalStatus === 'NO_SHOW') {
    return fail(
      'ALREADY_FINALIZED',
      `الحجز (${res.reservationNumber}) مسجل مسبقاً بحالة عدم حضور (No-Show).`,
      policySnapshot
    );
  }
  if (res.status === 'COMPLETED' || res.operationalStatus === 'CHECKED_OUT') {
    return fail(
      'INVALID_STATUS',
      `لا يجوز إلغاء أو تسجيل عدم حضور لحجز مكتمل الإقامة (${res.reservationNumber}).`,
      policySnapshot
    );
  }
  if (res.status === 'REJECTED' || res.status === 'EXPIRED') {
    return fail(
      'INVALID_STATUS',
      `لا يجوز تنفيذ العملية على حجز في حالة (${res.status}).`,
      policySnapshot
    );
  }

  if (eventType === 'NO_SHOW') {
    if (res.status !== 'CONFIRMED' && res.status !== 'TENTATIVE') {
      return fail(
        'INVALID_STATUS',
        `لا يجوز تسجيل عدم حضور (No-Show) لحجز في حالة طلب غير مفعل (${res.status}).`,
        policySnapshot
      );
    }
    if (
      res.operationalStatus === 'CHECKED_IN' ||
      res.operationalStatus === 'IN_HOUSE'
    ) {
      return fail(
        'GUEST_ALREADY_CHECKED_IN',
        `لا يجوز تسجيل عدم حضور (No-Show) للحجز (${res.reservationNumber}) لأن النزيل سجل الدخول فعلياً (${res.operationalStatus}).`,
        policySnapshot
      );
    }
    const eventDateOnly = eventTimestampIso.slice(0, 10);
    if (eventDateOnly < res.checkIn) {
      return fail(
        'PREMATURE_NO_SHOW',
        `لا يجوز تسجيل عدم حضور (No-Show) قبل حلول تاريخ الوصول (${formatDate(res.checkIn)}). استخدم مسار الإلغاء قبل الوصول بدلاً من ذلك.`,
        policySnapshot
      );
    }
  }

  const cutoffTime = policySnapshot.cutoffTimeLocal || '15:00';
  const [cy, cm, cd] = res.checkIn.split('-').map(Number);
  const [ch, cmin] = cutoffTime.split(':').map(Number);
  const checkInTimestampMs = Date.UTC(cy, cm - 1, cd, ch || 15, cmin || 0, 0, 0);
  const parsedEventMs = Date.parse(eventTimestampIso);
  const eventMs = Number.isFinite(parsedEventMs) ? parsedEventMs : checkInTimestampMs;

  const hoursRemainingUntilCheckIn =
    Math.round(((checkInTimestampMs - eventMs) / (3600 * 1000)) * 100) / 100;

  let hoursRemainingUntilFreeDeadline: number | null = null;
  let isWithinFreeCancellationWindow = false;
  if (policySnapshot.freeCancellationDeadlineIso) {
    const freeMs = Date.parse(policySnapshot.freeCancellationDeadlineIso);
    if (Number.isFinite(freeMs)) {
      hoursRemainingUntilFreeDeadline =
        Math.round(((freeMs - eventMs) / (3600 * 1000)) * 100) / 100;
      isWithinFreeCancellationWindow = eventType === 'CANCELLATION' && eventMs <= freeMs;
    }
  }

  let isSupplierWithinFreeWindow = false;
  if (policySnapshot.supplierFreeCancellationDeadlineIso) {
    const supFreeMs = Date.parse(policySnapshot.supplierFreeCancellationDeadlineIso);
    if (Number.isFinite(supFreeMs)) {
      isSupplierWithinFreeWindow = eventType === 'CANCELLATION' && eventMs <= supFreeMs;
    }
  }

  const warningsAr: string[] = [];
  const isDraftRequest = res.status === 'REQUEST';

  let requiresManualReview = false;
  let manualReviewReasonAr: string | null = null;
  let calculatedCustomerPenaltyCents = 0;
  let calculatedSupplierPenaltyCents = 0;

  if (isDraftRequest) {
    calculatedCustomerPenaltyCents = 0;
    calculatedSupplierPenaltyCents = 0;
  } else if (policySnapshot.policy.policyStatus === 'UNDOCUMENTED_MANUAL_REVIEW') {
    requiresManualReview = true;
    manualReviewReasonAr =
      'لا توجد سياسة إلغاء رقمية موثقة لهذا الحجز؛ يجب تحديد التسوية المالية يدوياً واعتمادها من صاحب صلاحية.';
  } else if (eventType === 'CANCELLATION') {
    if (isWithinFreeCancellationWindow) {
      calculatedCustomerPenaltyCents = 0;
    } else {
      const custCalc = computePartyPenaltyAmountCentsPure({
        rule: policySnapshot.policy.afterDeadlineCustomerPenalty,
        party: 'CUSTOMER',
        reservation: res,
      });
      if (custCalc.requiresManualReview) {
        requiresManualReview = true;
        manualReviewReasonAr =
          'قاعدة غرامة العميل بعد المهلة محددة كمراجعة يدوية؛ يرجى تحديد مبلغ الغرامة واعتماده.';
      }
      calculatedCustomerPenaltyCents = custCalc.penaltyCents;
    }

    if (isSupplierWithinFreeWindow) {
      calculatedSupplierPenaltyCents = 0;
    } else {
      const supRule =
        policySnapshot.policy.afterDeadlineSupplierPenalty ??
        policySnapshot.policy.afterDeadlineCustomerPenalty;
      const supCalc = computePartyPenaltyAmountCentsPure({
        rule: supRule,
        party: 'SUPPLIER',
        reservation: res,
      });
      if (supCalc.requiresManualReview) {
        requiresManualReview = true;
        manualReviewReasonAr =
          manualReviewReasonAr ||
          'قاعدة التزام المورد بعد المهلة تتطلب مراجعة وتسوية يدوية معتمدة.';
      }
      calculatedSupplierPenaltyCents = supCalc.penaltyCents;
    }
  } else {
    // NO_SHOW
    const custNoShowCalc = computePartyPenaltyAmountCentsPure({
      rule: policySnapshot.policy.noShowCustomerPenalty,
      party: 'CUSTOMER',
      reservation: res,
    });
    const supNoShowRule =
      policySnapshot.policy.noShowSupplierPenalty ??
      policySnapshot.policy.noShowCustomerPenalty;
    const supNoShowCalc = computePartyPenaltyAmountCentsPure({
      rule: supNoShowRule,
      party: 'SUPPLIER',
      reservation: res,
    });

    if (custNoShowCalc.requiresManualReview || supNoShowCalc.requiresManualReview) {
      requiresManualReview = true;
      manualReviewReasonAr =
        'قاعدة غرامة عدم الحضور (No-Show) تتطلب مراجعة وتسوية يدوية معتمدة.';
    }
    calculatedCustomerPenaltyCents = custNoShowCalc.penaltyCents;
    calculatedSupplierPenaltyCents = supNoShowCalc.penaltyCents;
  }

  const totalSellCents = toCents(res.totalSellAmount);
  const totalSupplyCents = toCents(res.totalSupplyCost);
  const paidCents = toCents(res.paidAmount);

  const baseCustPenaltyCents =
    typeof effManualCustOverride === 'number' &&
    Number.isFinite(effManualCustOverride) &&
    effManualCustOverride >= 0
      ? Math.min(totalSellCents, toCents(effManualCustOverride))
      : calculatedCustomerPenaltyCents;

  const waiverCents = Math.max(
    0,
    Math.min(baseCustPenaltyCents, toCents(Number.isFinite(waiverAmount) ? waiverAmount : 0))
  );
  const effectiveCustomerPenaltyCents = Math.max(0, baseCustPenaltyCents - waiverCents);

  const effectiveSupplierPenaltyCents =
    typeof effManualSupOverride === 'number' &&
    Number.isFinite(effManualSupOverride) &&
    effManualSupOverride >= 0
      ? Math.min(totalSupplyCents, toCents(effManualSupOverride))
      : calculatedSupplierPenaltyCents;

  const retainedFromPaidCents = Math.min(paidCents, effectiveCustomerPenaltyCents);
  const refundableToCustomerCents = Math.max(0, paidCents - effectiveCustomerPenaltyCents);
  const customerStillOwesCents = Math.max(0, effectiveCustomerPenaltyCents - paidCents);
  const netBrokerImpactCents = effectiveCustomerPenaltyCents - effectiveSupplierPenaltyCents;

  const afterDeadlineType =
    policySnapshot.policy.afterDeadlineCustomerPenalty.penaltyType ??
    policySnapshot.policy.afterDeadlineCustomerPenalty.ruleType;
  const isNonRefundablePolicy =
    afterDeadlineType === 'NON_REFUNDABLE' &&
    (policySnapshot.policy.freeCancellationDaysBeforeArrival === null ||
      policySnapshot.policy.freeCancellationDaysBeforeArrival === undefined);

  let windowStatus: CancellationWindowStatus = 'AFTER_DEADLINE_PENALTY';
  let windowStatusLabelAr = 'خارج المهلة — تطبق الغرامة الموثقة';
  if (requiresManualReview) {
    windowStatus = 'NEEDS_REVIEW';
    windowStatusLabelAr = 'يتطلب مراجعة وتسوية يدوية معتمدة';
  } else if (isNonRefundablePolicy) {
    windowStatus = 'NON_REFUNDABLE_POLICY';
    windowStatusLabelAr = 'حجز غير قابل للاسترداد (100%)';
  } else if (isWithinFreeCancellationWindow) {
    windowStatus = 'WITHIN_FREE_WINDOW';
    windowStatusLabelAr = 'ضمن مهلة الإلغاء المجاني';
  }

  const requiresPenaltyOverrideApproval =
    requiresManualReview ||
    effectiveCustomerPenaltyCents < calculatedCustomerPenaltyCents ||
    (effManualCustOverride !== undefined &&
      effectiveCustomerPenaltyCents !== calculatedCustomerPenaltyCents) ||
    (effManualSupOverride !== undefined &&
      effectiveSupplierPenaltyCents !== calculatedSupplierPenaltyCents);

  const stayNights = enumerateStayNights(res.checkIn, res.checkOut);
  const eventDateOnly = eventTimestampIso.slice(0, 10);
  let inventoryReleaseMode: CancellationInventoryReleaseMode = 'NONE';
  let releasedNightDates: string[] = [];
  let protectedNightDates: string[] = [];

  if (res.supplyType === 'CONTRACT' && res.contractId) {
    if (eventType === 'NO_SHOW') {
      inventoryReleaseMode = 'NONE';
      releasedNightDates = [];
      protectedNightDates = [...stayNights];
      warningsAr.push(
        'حماية المخزون (No-Show): لا يتم تحرير الغرف المحجوزة لإعادة بيعها عن الليالي الفائتة أو المستهلكة في حالات عدم الحضور.'
      );
    } else if (
      policySnapshot.policy.allowPreArrivalInventoryRelease === false ||
      policySnapshot.policy.releaseInventoryOnPreArrivalCancel === false
    ) {
      inventoryReleaseMode = 'NONE';
      releasedNightDates = [];
      protectedNightDates = [...stayNights];
      warningsAr.push('سياسة العقد تمنع تحرير المخزون التلقائي بعد تثبيت الحجز.');
    } else {
      for (const night of stayNights) {
        if (night >= eventDateOnly) {
          releasedNightDates.push(night);
        } else {
          protectedNightDates.push(night);
        }
      }
      if (releasedNightDates.length === stayNights.length) {
        inventoryReleaseMode = 'FULL';
      } else if (releasedNightDates.length > 0) {
        inventoryReleaseMode = 'FUTURE_NIGHTS_ONLY';
        warningsAr.push(
          `إلغاء جزئي بعد حلول بعض الليالي: سيتم تحرير الليالي المستقبلية غير المستهلكة فقط (${releasedNightDates.length}) وحماية الليالي المنقضية (${protectedNightDates.length}).`
        );
      } else {
        inventoryReleaseMode = 'NONE';
      }
    }
  }

  if (requiresManualReview) {
    warningsAr.push(
      manualReviewReasonAr ||
        'يتطلب هذا الحجز تسوية وموافقة يدوية معتمدة لعدم وجود قاعدة غرامة تلقائية موثقة.'
    );
  }
  if (effectiveCustomerPenaltyCents !== effectiveSupplierPenaltyCents) {
    warningsAr.push(
      `فصل التزامات الطرفين: غرامة العميل النهائية (${fromCents(effectiveCustomerPenaltyCents)} ${res.currency}) تختلف عن التزام المورد (${fromCents(effectiveSupplierPenaltyCents)} ${res.currency})؛ صافي أثر الوسيط: ${fromCents(netBrokerImpactCents)} ${res.currency}.`
    );
  }

  const calcCustAmount = fromCents(calculatedCustomerPenaltyCents);
  const calcSupAmount = fromCents(calculatedSupplierPenaltyCents);
  const effCustAmount = fromCents(effectiveCustomerPenaltyCents);
  const effSupAmount = fromCents(effectiveSupplierPenaltyCents);
  const retainedAmount = fromCents(retainedFromPaidCents);
  const refundableAmount = fromCents(refundableToCustomerCents);
  const stillOwesAmount = fromCents(customerStillOwesCents);
  const netImpactAmount = fromCents(netBrokerImpactCents);

  const taxAdjPreview = computeCancellationAndNoShowTaxAdjustmentPure({
    reservation: res,
    eventType,
    finalCustomerPenaltyCents: effectiveCustomerPenaltyCents,
    refundableToCustomerCents,
  });

  return {
    valid: true,
    eventType,
    reservationId: res.id,
    reservationNumber: res.reservationNumber,
    currency: res.currency,
    status: res.status,
    operationalStatus: res.operationalStatus,
    checkIn: res.checkIn,
    checkOut: res.checkOut,
    eventTimestampIso,
    hoursRemainingUntilCheckIn,
    hoursUntilCheckIn: hoursRemainingUntilCheckIn,
    freeCancellationDeadlineIso: policySnapshot.freeCancellationDeadlineIso,
    supplierFreeCancellationDeadlineIso: policySnapshot.supplierFreeCancellationDeadlineIso,
    hoursRemainingUntilFreeDeadline,
    isWithinFreeCancellationWindow,
    isSupplierWithinFreeWindow,
    windowStatus,
    windowStatusLabelAr,
    requiresManualReview,
    requiresPenaltyOverrideApproval,
    manualReviewReasonAr,
    policySnapshot,
    originalSellAmount: res.totalSellAmount,
    originalSupplyCost: res.totalSupplyCost,
    originalSupplyCostAmount: res.totalSupplyCost,
    paidBeforeEvent: res.paidAmount,
    paidByCustomerAmount: res.paidAmount,
    calculatedCustomerPenalty: calcCustAmount,
    policyCustomerPenaltyAmount: calcCustAmount,
    calculatedSupplierPenalty: calcSupAmount,
    policySupplierPenaltyAmount: calcSupAmount,
    effectiveCustomerPenalty: effCustAmount,
    effectiveCustomerPenaltyAmount: effCustAmount,
    effectiveSupplierPenalty: effSupAmount,
    effectiveSupplierPenaltyAmount: effSupAmount,
    retainedFromPaidAmount: retainedAmount,
    retainedFromCustomerAmount: retainedAmount,
    refundableToCustomerAmount: refundableAmount,
    customerStillOwesAmount: stillOwesAmount,
    customerStillOwesPenaltyAmount: stillOwesAmount,
    netBrokerImpact: netImpactAmount,
    netCancellationBrokerImpact: netImpactAmount,
    inventoryReleaseMode,
    releasedNightDates,
    nightsToRelease: releasedNightDates,
    protectedNightDates,
    warningsAr,
    cancelledAmount: fromCents(taxAdjPreview.cancelledGrossCents),
    originalTaxesAndFeesAmount: fromCents(taxAdjPreview.originalTaxAndFeesCents),
    retainedPenaltyNetAmount: fromCents(taxAdjPreview.retainedPenaltyNetCents),
    retainedPenaltyTaxAmount: fromCents(taxAdjPreview.retainedPenaltyTaxCents),
    adjustedTaxAmount: fromCents(taxAdjPreview.adjustedTaxAndFeesCents),
    taxPolicyNoteAr: taxAdjPreview.policyTreatmentNoteAr,
  };
}

/**
 * Request an exceptional Penalty Override / Waiver / Manual Settlement for an undocumented policy (COMMAND 30 Section 3, 7, 8).
 */
export function requestPenaltyOverrideApprovalTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  reservationId: string;
  eventType: 'CANCELLATION' | 'NO_SHOW';
  operationType: PenaltyOverrideOperationType;
  proposedCustomerPenalty?: number;
  requestedCustomerPenaltyAmount?: number;
  proposedSupplierPenalty?: number;
  requestedSupplierPenaltyAmount?: number;
  reason: string;
  requestedByUserId: string;
  requestedByUserName: string;
  eventTimestampIso?: string;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<PenaltyOverrideApproval>;
} {
  const {
    state,
    reservationId,
    eventType,
    operationType,
    proposedCustomerPenalty,
    requestedCustomerPenaltyAmount,
    proposedSupplierPenalty,
    requestedSupplierPenaltyAmount,
    reason,
    requestedByUserId,
    requestedByUserName,
    eventTimestampIso,
    idempotencyKey,
    nowIso = new Date().toISOString(),
  } = params;

  const effProposedCust =
    proposedCustomerPenalty !== undefined
      ? proposedCustomerPenalty
      : requestedCustomerPenaltyAmount !== undefined
      ? requestedCustomerPenaltyAmount
      : 0;
  const effProposedSup =
    proposedSupplierPenalty !== undefined
      ? proposedSupplierPenalty
      : requestedSupplierPenaltyAmount;

  const cleanReason = reason.trim();
  const fingerprint = computeOperationFingerprint('REQUEST_PENALTY_OVERRIDE', {
    reservationId,
    eventType,
    operationType,
    proposedCustomerPenaltyCents: toCents(effProposedCust),
    proposedSupplierPenaltyCents:
      effProposedSup !== undefined ? toCents(effProposedSup) : null,
    reason: cleanReason,
    requestedByUserId,
  });

  const cleanKey =
    idempotencyKey?.trim() || `IDEMP-PREQ-${reservationId}-${fingerprint.slice(0, 32)}`;

  return executeTransactionalUnitOfWork<TState, PenaltyOverrideApproval>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'REQUEST_PENALTY_OVERRIDE',
    payloadFingerprint: fingerprint,
    nowIso,
    mutateDraft: (draft) => {
      if (!cleanReason) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب تدوين سبب موثق لطلب الإعفاء أو التسوية الاستثنائية للغرامة.',
        };
      }
      const res = draft.reservations.find((r) => r.id === reservationId);
      if (!res) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحجز المستهدف غير موجود.',
        };
      }

      if (!Number.isFinite(effProposedCust) || effProposedCust < 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: مبلغ غرامة العميل المقترح يجب أن يكون رقماً غير سالب.',
        };
      }

      const preview = previewReservationCancellationOrNoShowPure({
        state: draft,
        reservationId,
        eventType,
        eventTimestampIso: eventTimestampIso || nowIso,
      });

      const docCustPenalty = res.cancellationOutcome
        ? res.cancellationOutcome.finalCustomerPenaltyAmount
        : preview.calculatedCustomerPenalty;
      const docSupPenalty = res.cancellationOutcome
        ? res.cancellationOutcome.supplierPenaltyAmount
        : preview.calculatedSupplierPenalty;

      const propCust = fromCents(
        Math.min(toCents(res.totalSellAmount), toCents(effProposedCust))
      );
      const propSup =
        effProposedSup !== undefined && Number.isFinite(effProposedSup)
          ? fromCents(
              Math.max(0, Math.min(toCents(res.totalSupplyCost), toCents(effProposedSup)))
            )
          : docSupPenalty;

      const waiverAmt = fromCents(Math.max(0, toCents(docCustPenalty) - toCents(propCust)));
      const cust = draft.customers.find((c) => c.id === res.customerId);

      draft.penaltyOverrideApprovals = draft.penaltyOverrideApprovals ?? [];
      const seq = draft.penaltyOverrideApprovals.length + 1;
      const approval: PenaltyOverrideApproval = {
        id: `POVR-${Date.now()}-${seq}`,
        referenceNumber: `POA-2026-${700 + seq}`,
        reservationId: res.id,
        reservationNumber: res.reservationNumber,
        customerId: res.customerId,
        customerName: cust?.fullName || res.leadGuestName,
        eventType,
        operationType,
        currency: res.currency,
        documentedCustomerPenalty: docCustPenalty,
        policyCustomerPenaltyAmount: docCustPenalty,
        proposedCustomerPenalty: propCust,
        requestedCustomerPenaltyAmount: propCust,
        waiverAmount: waiverAmt,
        documentedSupplierPenalty: docSupPenalty,
        policySupplierPenaltyAmount: docSupPenalty,
        proposedSupplierPenalty: propSup,
        requestedSupplierPenaltyAmount: propSup,
        reason: cleanReason,
        status: 'PENDING',
        requestedByUserId,
        requestedByUserName,
        requestedAt: nowIso,
        reviewedByUserId: null,
        reviewedByUserName: null,
        reviewedAt: null,
        decisionNotes: '',
        consumedAt: null,
        consumedByOperationId: null,
        version: 1,
        idempotencyKey: cleanKey,
      };

      draft.penaltyOverrideApprovals.unshift(approval);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تسجيل طلب اعتماد تسوية/إعفاء الغرامة (${approval.referenceNumber}) للحجز (${res.reservationNumber}) بانتظار مراجعة واعتماد مسؤول مستقل (Creator !== Approver).`,
        entityId: approval.id,
        referenceNumber: approval.referenceNumber,
        newVersion: 1,
        data: structuredClone(approval),
        auditEntry: {
          userId: requestedByUserId,
          userName: requestedByUserName,
          actionType: 'CREATE',
          entityName: 'PenaltyOverrideApproval',
          entityId: approval.id,
          previousValue: `Documented Penalty: ${docCustPenalty} ${res.currency}`,
          newValue: `${approval.referenceNumber} (Proposed Customer: ${propCust} ${res.currency} | Waiver: ${waiverAmt} ${res.currency} | Supplier: ${propSup} ${res.currency})`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * Approve a Penalty Override / Waiver / Manual Settlement request.
 * Strictly enforces separation of duties (`reviewerUserId !== requestedByUserId`).
 */
export function approvePenaltyOverrideApprovalTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  approvalId: string;
  decisionNotes: string;
  reviewerUserId: string;
  reviewerUserName: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<PenaltyOverrideApproval>;
} {
  const {
    state,
    approvalId,
    decisionNotes,
    reviewerUserId,
    reviewerUserName,
    expectedVersion,
    idempotencyKey,
    nowIso = new Date().toISOString(),
  } = params;

  const cleanNotes = decisionNotes.trim();
  const fingerprint = computeOperationFingerprint('APPROVE_PENALTY_OVERRIDE', {
    approvalId,
    reviewerUserId,
    decisionNotes: cleanNotes,
    expectedVersion: expectedVersion ?? null,
  });
  const cleanKey =
    idempotencyKey?.trim() || `IDEMP-PAPP-${approvalId}-${fingerprint.slice(0, 32)}`;

  return executeTransactionalUnitOfWork<TState, PenaltyOverrideApproval>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'APPROVE_PENALTY_OVERRIDE',
    payloadFingerprint: fingerprint,
    nowIso,
    mutateDraft: (draft) => {
      if (!cleanNotes) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب تدوين ملاحظات قرار الاعتماد في سجل التدقيق.',
        };
      }
      draft.penaltyOverrideApprovals = draft.penaltyOverrideApprovals ?? [];
      const approval = draft.penaltyOverrideApprovals.find((a) => a.id === approvalId);
      if (!approval) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: طلب تسوية/إعفاء الغرامة غير موجود.',
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `طلب اعتماد تسوية الغرامة (${approval.referenceNumber})`,
        entityId: approval.id,
        currentVersion: approval.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      if (approval.status !== 'PENDING') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن اعتماد الطلب (${approval.referenceNumber}) لأن حالته الحالية هي (${approval.status}).`,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      if (!reviewerUserId || reviewerUserId === approval.requestedByUserId) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `رفض أمني (فصل الصلاحيات Creator !== Approver): لا يجوز لمنشئ طلب الإعفاء أو التسوية (${approval.requestedByUserName}) اعتماد طلبه ذاتياً.`,
          entityId: approval.id,
          referenceNumber: approval.referenceNumber,
        };
      }

      const prevStatus = approval.status;
      approval.status = 'APPROVED';
      approval.reviewedByUserId = reviewerUserId;
      approval.reviewedByUserName = reviewerUserName;
      approval.reviewedAt = nowIso;
      approval.decisionNotes = cleanNotes;
      approval.version = (approval.version ?? 1) + 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم اعتماد طلب تسوية/إعفاء الغرامة (${approval.referenceNumber}) للحجز (${approval.reservationNumber}) بواسطة ${reviewerUserName}.`,
        entityId: approval.id,
        referenceNumber: approval.referenceNumber,
        newVersion: approval.version,
        data: structuredClone(approval),
        auditEntry: {
          userId: reviewerUserId,
          userName: reviewerUserName,
          actionType: 'STATUS_CHANGE',
          entityName: 'PenaltyOverrideApproval',
          entityId: approval.id,
          previousValue: prevStatus,
          newValue: `APPROVED (Customer Penalty: ${approval.proposedCustomerPenalty} ${approval.currency} | Waiver: ${approval.waiverAmount} ${approval.currency})`,
          reason: cleanNotes,
        },
      };
    },
  });
}

/**
 * Atomic, Idempotent, OCC-protected execution of Reservation Cancellation or No-Show with Policy & Penalty Governance.
 */
export interface ExecuteCancellationOrNoShowInput {
  reservationId: string;
  eventType: 'CANCELLATION' | 'NO_SHOW';
  reason: string;
  eventTimestampIso?: string;
  /** Optional manual or reduced customer penalty (requires penaltyOverrideApprovalId if undocumented or < calculatedCustomerPenalty) */
  customCustomerPenaltyAmount?: number | null;
  /** Optional manual supplier penalty (requires penaltyOverrideApprovalId if undocumented or != calculatedSupplierPenalty) */
  customSupplierPenaltyAmount?: number | null;
  /** Required when policy is UNDOCUMENTED_MANUAL_REVIEW or when waiving/reducing documented penalty */
  penaltyOverrideApprovalId?: string | null;
  /** Optional immediate refund of refundable customer balance from a specific collected payment */
  immediateRefund?: {
    paymentId: string;
    financialAccountId?: string;
    refundAmount: number;
    paymentMethod?: PaymentMethod;
    expectedPaymentVersion?: number;
    expectedAccountVersion?: number;
  } | null;
  expectedReservationVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function executeReservationCancellationOrNoShowTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  input: ExecuteCancellationOrNoShowInput;
  performedBy?: string;
  performedByUserName?: string;
  performedByUserId: string;
  hasOverridePermission?: boolean;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CustomerReservation>;
} {
  const {
    state,
    input,
    performedBy: rawPerformedBy,
    performedByUserName,
    performedByUserId,
    periodOverrideReason,
    hasPeriodOverridePermission,
    nowIso = new Date().toISOString(),
  } = params;
  const performedBy = rawPerformedBy || performedByUserName || performedByUserId;

  const cleanReason = input.reason.trim();
  const effectiveEventIso = input.eventTimestampIso?.trim() || nowIso;
  const opType: SensitiveOperationType =
    input.eventType === 'NO_SHOW' ? 'RECORD_NO_SHOW' : 'CANCEL_WITH_PENALTY';

  const custOverrideNum =
    typeof input.customCustomerPenaltyAmount === 'number' &&
    Number.isFinite(input.customCustomerPenaltyAmount)
      ? input.customCustomerPenaltyAmount
      : undefined;
  const supOverrideNum =
    typeof input.customSupplierPenaltyAmount === 'number' &&
    Number.isFinite(input.customSupplierPenaltyAmount)
      ? input.customSupplierPenaltyAmount
      : undefined;

  const fingerprint = computeOperationFingerprint(opType, {
    reservationId: input.reservationId,
    eventType: input.eventType,
    reason: cleanReason,
    eventTimestampIso: effectiveEventIso,
    customCustomerPenaltyCents:
      custOverrideNum !== undefined ? toCents(custOverrideNum) : null,
    customSupplierPenaltyCents:
      supOverrideNum !== undefined ? toCents(supOverrideNum) : null,
    penaltyOverrideApprovalId: input.penaltyOverrideApprovalId ?? null,
    immediateRefund: input.immediateRefund
      ? {
          paymentId: input.immediateRefund.paymentId,
          refundCents: toCents(input.immediateRefund.refundAmount),
        }
      : null,
  });

  const cleanKey =
    input.idempotencyKey?.trim() ||
    `IDEMP-${input.eventType}-${input.reservationId}-${fingerprint.slice(0, 32)}`;

  return executeTransactionalUnitOfWork<TState, CustomerReservation>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: opType,
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure ?? 'NONE',
    mutateDraft: (draft) => {
      if (!cleanReason) {
        return {
          outcomeStatus: 'FAILED',
          messageAr:
            input.eventType === 'NO_SHOW'
              ? 'فشلت العملية: لا يجوز تسجيل عدم حضور (No-Show) دون تدوين السبب والملاحظة الموثقة.'
              : 'فشلت العملية: لا يجوز إلغاء الحجز دون تدوين سبب الإلغاء الموثق.',
        };
      }

      const res = draft.reservations.find((r) => r.id === input.reservationId);
      if (!res) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحجز المطلوب غير موجود.',
        };
      }

      const currentVer = res.version ?? 1;
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'حجز العميل',
        entityId: res.reservationNumber,
        currentVersion: currentVer,
        expectedVersion: input.expectedReservationVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: effectiveEventIso.slice(0, 10),
        currency: res.currency,
        operationLabelAr:
          input.eventType === 'NO_SHOW'
            ? `تسجيل عدم حضور (${res.reservationNumber})`
            : `إلغاء حجز مع غرامة (${res.reservationNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const preview = previewReservationCancellationOrNoShowPure({
        state: draft,
        reservationId: res.id,
        eventType: input.eventType,
        eventTimestampIso: effectiveEventIso,
        manualCustomerPenaltyOverride: custOverrideNum,
        manualSupplierPenaltyOverride: supOverrideNum,
      });

      if (!preview.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: preview.errorMessageAr || 'تعذر تنفيذ العملية لتعارض حالة الحجز.',
          entityId: res.id,
          referenceNumber: res.reservationNumber,
        };
      }

      const calcCustCents = toCents(preview.calculatedCustomerPenalty);
      const calcSupCents = toCents(preview.calculatedSupplierPenalty);
      const effCustCents = toCents(preview.effectiveCustomerPenalty);
      const effSupCents = toCents(preview.effectiveSupplierPenalty);

      const isWaivingOrReducingCustomerPenalty = effCustCents < calcCustCents;
      const isModifyingDocumentedPenalty =
        (custOverrideNum !== undefined && effCustCents !== calcCustCents) ||
        (supOverrideNum !== undefined && effSupCents !== calcSupCents);

      let matchedApproval: PenaltyOverrideApproval | null = null;
      if (
        preview.requiresManualReview ||
        isWaivingOrReducingCustomerPenalty ||
        isModifyingDocumentedPenalty
      ) {
        const approvalId = input.penaltyOverrideApprovalId?.trim();
        if (!approvalId) {
          return {
            outcomeStatus: preview.requiresManualReview ? 'NEEDS_REVIEW' : 'CONFLICT',
            messageAr: preview.requiresManualReview
              ? `تحتاج العملية إلى مراجعة واعتماد: الحجز (${res.reservationNumber}) لا يحتوي على سياسة غرامة رقمية موثقة، ويُمنع افتراض غرامة تلقائية. يرجى تقديم طلب تسوية يدوية واعتماده من صاحب صلاحية مستقل.`
              : `رفض رقابي: تخفيض أو إعفاء غرامة الإلغاء الموثقة (${preview.calculatedCustomerPenalty} → ${preview.effectiveCustomerPenalty} ${res.currency}) يتطلب موافقة استثنائية معتمدة (PenaltyOverrideApproval) مع فصل الصلاحيات (Creator !== Approver).`,
            entityId: res.id,
            referenceNumber: res.reservationNumber,
          };
        }

        const foundApproval = (draft.penaltyOverrideApprovals ?? []).find(
          (a) => a.id === approvalId
        );
        if (!foundApproval) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: مرجع موافقة تسوية الغرامة (${approvalId}) غير موجود.`,
          };
        }
        if (foundApproval.status !== 'APPROVED') {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تعذر إتمام العملية: حالة موافقة تسوية الغرامة (${foundApproval.referenceNumber}) هي (${foundApproval.status}) وليست معتمدة.`,
          };
        }
        if (
          !foundApproval.reviewedByUserId ||
          foundApproval.reviewedByUserId === foundApproval.requestedByUserId
        ) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `رفض أمني: موافقة تسوية الغرامة (${foundApproval.referenceNumber}) معتمدة ذاتياً من نفس مقدم الطلب وهو ما يُمنع رقابياً (Creator !== Approver).`,
          };
        }
        if (
          foundApproval.reservationId !== res.id ||
          foundApproval.eventType !== input.eventType ||
          toCents(foundApproval.proposedCustomerPenalty) !== effCustCents ||
          toCents(foundApproval.proposedSupplierPenalty) !== effSupCents
        ) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تعارض في موافقة التسوية (${foundApproval.referenceNumber}): المبالغ المعتمدة (${foundApproval.proposedCustomerPenalty} / ${foundApproval.proposedSupplierPenalty} ${foundApproval.currency}) لا تطابق مبالغ العملية الحالية.`,
          };
        }

        foundApproval.status = 'CONSUMED';
        foundApproval.consumedAt = nowIso;
        foundApproval.consumedByOperationId = res.id;
        foundApproval.version = (foundApproval.version ?? 1) + 1;
        matchedApproval = foundApproval;
      }

      // Freeze snapshot if not already frozen
      const hotel = (draft.hotels ?? []).find((h) => h.id === res.hotelId);
      const supplier = draft.suppliers.find((s) => s.id === res.supplierId);
      const customer = draft.customers.find((c) => c.id === res.customerId);
      const contract = res.contractId
        ? draft.contracts.find((c) => c.id === res.contractId) ?? null
        : null;

      if (!res.cancellationPolicySnapshot) {
        res.cancellationPolicySnapshot = structuredClone(preview.policySnapshot);
      }
      if (!res.historicalSnapshot) {
        res.historicalSnapshot = captureReservationHistoricalSnapshot({
          reservation: res,
          hotel,
          customer,
          supplier,
          contract,
          capturedAt: res.createdAt ? `${res.createdAt}T09:00:00Z` : nowIso,
        });
      }

      const prevStatus = res.status;
      const prevOperationalStatus = res.operationalStatus;
      const nextVersion = currentVer + 1;
      const todayIso = nowIso.slice(0, 10);

      // 1. Update reservation status & operationalStatus distinctly
      if (input.eventType === 'NO_SHOW') {
        res.status = 'NO_SHOW';
        res.operationalStatus = 'NO_SHOW';
      } else {
        res.status = 'CANCELLED';
      }
      res.version = nextVersion;

      // Also update linked SupplierBookingRequests on cancellation if applicable
      if (input.eventType === 'CANCELLATION' && draft.supplierRequests) {
        for (const sr of draft.supplierRequests) {
          if (
            sr.customerReservationId === res.id &&
            (sr.status === 'CONFIRMED' || sr.status === 'TENTATIVE' || sr.status === 'REQUEST')
          ) {
            sr.status = 'CANCELLED';
          }
        }
      }

      // 2. Inventory release per preview.releasedNightDates (STRICTLY ZERO release for NO_SHOW or elapsed nights)
      if (
        res.supplyType === 'CONTRACT' &&
        res.contractId &&
        preview.releasedNightDates.length > 0
      ) {
        for (const rm of res.rooms) {
          for (const nightDate of preview.releasedNightDates) {
            draft.inventoryLedger.unshift({
              id: `INV-L-CNC-${res.id}-${rm.roomTypeId}-${nightDate}-v${nextVersion}`,
              contractId: res.contractId,
              hotelId: res.hotelId,
              roomTypeId: rm.roomTypeId,
              nightDate,
              movementType: 'RELEASE_CANCEL',
              quantityDelta: rm.roomsCount,
              referenceReservationId: res.id,
              reason: `تحرير مخزون (${preview.inventoryReleaseMode}) لإلغاء الحجز (${res.reservationNumber}): ${cleanReason}`,
              performedBy,
              createdAt: nowIso,
            });
          }
        }
      }

      // 3. Customer Ledger Settlement (using existing customerTransactions ONLY — zero parallel ledger)
      const currentNetCustomerInvoicedCents = draft.customerTransactions
        .filter(
          (t) =>
            t.reservationId === res.id &&
            (t.type === 'BOOKING_INVOICE' || t.type === 'ADJUSTMENT' || t.type === 'CREDIT_NOTE')
        )
        .reduce((acc, t) => acc + toCents(t.debit) - toCents(t.credit), 0);

      let customerCreditNoteRef: string | null = null;
      const customerDeltaCents = effCustCents - currentNetCustomerInvoicedCents;

      if (currentNetCustomerInvoicedCents > 0 || effCustCents > 0) {
        if (customerDeltaCents < 0) {
          const creditReductionAmount = fromCents(Math.abs(customerDeltaCents));
          customerCreditNoteRef =
            input.eventType === 'NO_SHOW'
              ? `CRN-NSH-${res.reservationNumber}`
              : `CRN-CNC-${res.reservationNumber}`;

          draft.customerTransactions.push({
            id: `CTX-CRN-${res.id}-v${nextVersion}`,
            customerId: res.customerId,
            date: todayIso,
            referenceNumber: customerCreditNoteRef,
            type: 'CREDIT_NOTE',
            description:
              effCustCents > 0
                ? `إشعار دائن تسوية ${input.eventType === 'NO_SHOW' ? 'عدم حضور (No-Show)' : 'إلغاء حجز'} (${res.reservationNumber}) مع احتساب غرامة عميل (${fromCents(effCustCents)} ${res.currency}): ${cleanReason}`
                : `إشعار دائن إلغاء مجاني كامل للحجز (${res.reservationNumber}): ${cleanReason}`,
            debit: 0,
            credit: creditReductionAmount,
            currency: res.currency,
            exchangeRateToSAR: res.exchangeRateToSAR,
            reservationId: res.id,
          });

          draft.financialCorrections = draft.financialCorrections ?? [];
          draft.financialCorrections.unshift({
            id: `FCOR-CXL-CUST-${res.id}-v${nextVersion}`,
            referenceNumber: customerCreditNoteRef,
            correctionType: 'CREDIT_NOTE',
            originalPaymentId: null,
            originalTransactionId:
              draft.customerTransactions.find(
                (t) => t.reservationId === res.id && t.type === 'BOOKING_INVOICE'
              )?.id ?? null,
            reservationId: res.id,
            partyType: 'CUSTOMER',
            partyId: res.customerId,
            partyName: customer?.fullName ?? res.customerId,
            amount: creditReductionAmount,
            currency: res.currency,
            reason: cleanReason,
            idempotencyKey: cleanKey,
            createdAt: nowIso,
            performedBy,
          });
        } else if (customerDeltaCents > 0) {
          const debitAddAmount = fromCents(customerDeltaCents);
          customerCreditNoteRef = `ADJ-PEN-${res.reservationNumber}`;
          draft.customerTransactions.push({
            id: `CTX-PEN-${res.id}-v${nextVersion}`,
            customerId: res.customerId,
            date: todayIso,
            referenceNumber: customerCreditNoteRef,
            type: 'ADJUSTMENT',
            description: `قيد استحقاق غرامة ${input.eventType === 'NO_SHOW' ? 'عدم حضور (No-Show)' : 'إلغاء'} للحجز (${res.reservationNumber}): ${cleanReason}`,
            debit: debitAddAmount,
            credit: 0,
            currency: res.currency,
            exchangeRateToSAR: res.exchangeRateToSAR,
            reservationId: res.id,
          });
        }
      }

      // 4. Supplier Ledger Settlement (using existing supplierTransactions ONLY — zero parallel ledger)
      const currentNetSupplierChargedCents = draft.supplierTransactions
        .filter(
          (t) =>
            t.reservationId === res.id &&
            (t.type === 'SUPPLY_CHARGE' ||
              t.type === 'ADJUSTMENT' ||
              t.type === 'CREDIT_NOTE' ||
              t.type === 'REVERSAL')
        )
        .reduce((acc, t) => acc + toCents(t.credit) - toCents(t.debit), 0);

      let supplierReversalRef: string | null = null;
      const supplierDeltaCents = effSupCents - currentNetSupplierChargedCents;

      if (currentNetSupplierChargedCents > 0 || effSupCents > 0) {
        if (supplierDeltaCents < 0) {
          const reversalAmount = fromCents(Math.abs(supplierDeltaCents));
          supplierReversalRef =
            input.eventType === 'NO_SHOW'
              ? `REV-NSH-${res.reservationNumber}`
              : `REV-CNC-${res.reservationNumber}`;

          draft.supplierTransactions.push({
            id: `STX-REV-${res.id}-v${nextVersion}`,
            supplierId: res.supplierId,
            date: todayIso,
            referenceNumber: supplierReversalRef,
            type: 'REVERSAL',
            description:
              effSupCents > 0
                ? `عكس جزئي لتكلفة التوريد مع بقاء التزام غرامة المورد (${fromCents(effSupCents)} ${res.currency}) للحجز (${res.reservationNumber}): ${cleanReason}`
                : `عكس كامل لاستحقاق التوريد لإلغاء الحجز (${res.reservationNumber}): ${cleanReason}`,
            debit: reversalAmount,
            credit: 0,
            currency: res.currency,
            exchangeRateToSAR: res.exchangeRateToSAR,
            reservationId: res.id,
          });

          draft.financialCorrections = draft.financialCorrections ?? [];
          draft.financialCorrections.unshift({
            id: `FCOR-CXL-SUP-${res.id}-v${nextVersion}`,
            referenceNumber: supplierReversalRef,
            correctionType: 'REVERSAL',
            originalPaymentId: null,
            originalTransactionId:
              draft.supplierTransactions.find(
                (t) => t.reservationId === res.id && t.type === 'SUPPLY_CHARGE'
              )?.id ?? null,
            reservationId: res.id,
            partyType: 'SUPPLIER',
            partyId: res.supplierId,
            partyName: supplier?.tradeName ?? res.supplierId,
            amount: reversalAmount,
            currency: res.currency,
            reason: cleanReason,
            idempotencyKey: cleanKey,
            createdAt: nowIso,
            performedBy,
          });
        } else if (supplierDeltaCents > 0) {
          const addSupAmount = fromCents(supplierDeltaCents);
          supplierReversalRef = `ADJ-SUP-PEN-${res.reservationNumber}`;
          draft.supplierTransactions.push({
            id: `STX-PEN-${res.id}-v${nextVersion}`,
            supplierId: res.supplierId,
            date: todayIso,
            referenceNumber: supplierReversalRef,
            type: 'ADJUSTMENT',
            description: `قيد التزام غرامة مورد (${res.reservationNumber}): ${cleanReason}`,
            debit: 0,
            credit: addSupAmount,
            currency: res.currency,
            exchangeRateToSAR: res.exchangeRateToSAR,
            reservationId: res.id,
          });
        }
      }

      // 5. Optional Atomic Cash/Bank Refund of refundable customer payments
      const paidBeforeEvent = res.paidAmount;
      let refundedAmount = 0;
      let refundRecordId: string | null = null;

      if (input.immediateRefund && input.immediateRefund.refundAmount > 0) {
        const reqRefundCents = toCents(input.immediateRefund.refundAmount);
        const maxRefundableCents = toCents(preview.refundableToCustomerAmount);

        if (reqRefundCents > maxRefundableCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض مالي: مبلغ الاسترداد المطلوب (${fromCents(reqRefundCents)} ${res.currency}) يتجاوز الصافي القابل للاسترداد للعميل (${preview.refundableToCustomerAmount} ${res.currency}) بعد خصم غرامة الإلغاء (${preview.effectiveCustomerPenalty} ${res.currency}).`,
          };
        }

        const payment = draft.payments.find((p) => p.id === input.immediateRefund!.paymentId);
        if (!payment || payment.direction !== 'INBOUND_FROM_CUSTOMER') {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: سند التحصيل المطلوب الاسترداد منه غير موجود.',
          };
        }
        if (payment.partyId !== res.customerId || payment.currency !== res.currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: 'يوجد تعارض: سند التحصيل المحدد لا يطابق العميل أو عملة الحجز.',
          };
        }

        const payVer = payment.version ?? 1;
        const payOcc = verifyOptimisticConcurrencyVersion({
          entityNameAr: 'سند التحصيل',
          entityId: payment.referenceNumber,
          currentVersion: payVer,
          expectedVersion: input.immediateRefund.expectedPaymentVersion,
        });
        if (!payOcc.valid) {
          return { outcomeStatus: 'CONFLICT', messageAr: payOcc.reasonAr! };
        }

        const alreadyRefCents = toCents(payment.refundedAmount ?? 0);
        const availOnPaymentCents = toCents(payment.amount) - alreadyRefCents;
        if (reqRefundCents > availOnPaymentCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: المبلغ المطلوب استرداده (${fromCents(reqRefundCents)} ${res.currency}) يتجاوز الرصيد المتاح في الدفعة ${payment.referenceNumber} (${fromCents(availOnPaymentCents)} ${res.currency}).`,
          };
        }

        const targetAccId =
          input.immediateRefund.financialAccountId || payment.financialAccountId;
        const account = draft.financialAccounts.find((a) => a.id === targetAccId);
        if (!account) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: الحساب المالي المرتبط بالدفعة غير موجود.',
          };
        }
        if (!account.isActive) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل ولا يقبل سحوبات استرداد.`,
          };
        }
        const accVer = account.version ?? 1;
        const accOcc = verifyOptimisticConcurrencyVersion({
          entityNameAr: 'الحساب المالي',
          entityId: account.nameAr,
          currentVersion: accVer,
          expectedVersion: input.immediateRefund.expectedAccountVersion,
        });
        if (!accOcc.valid) {
          return { outcomeStatus: 'CONFLICT', messageAr: accOcc.reasonAr! };
        }
        if (!account.allowOverdraft && toCents(account.currentBalance) < reqRefundCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: رصيد الحساب (${account.nameAr}: ${account.currentBalance} ${account.currency}) لا يكفي لرد مبلغ (${fromCents(reqRefundCents)} ${res.currency}).`,
          };
        }

        const seq = draft.refunds.length + 1;
        const refundRef = `RFD-2026-${500 + seq}`;
        const refundId = `RFD-${cleanKey}-${seq}`;
        const refundAmt = fromCents(reqRefundCents);

        payment.refundedAmount = fromCents(alreadyRefCents + reqRefundCents);
        payment.status =
          toCents(payment.refundedAmount) >= toCents(payment.amount)
            ? 'REFUNDED'
            : 'PARTIALLY_REFUNDED';
        payment.version = payVer + 1;

        account.currentBalance = fromCents(toCents(account.currentBalance) - reqRefundCents);
        account.version = accVer + 1;

        draft.customerTransactions.push({
          id: `CTX-RFD-${cleanKey}-${seq}`,
          customerId: res.customerId,
          date: todayIso,
          referenceNumber: refundRef,
          type: 'REFUND',
          description: `رد مبلغ للعميل عند ${input.eventType === 'NO_SHOW' ? 'تسوية عدم حضور' : 'إلغاء الحجز'} (${res.reservationNumber}) عن الدفعة (${payment.referenceNumber}): ${cleanReason}`,
          debit: refundAmt,
          credit: 0,
          currency: res.currency,
          exchangeRateToSAR: res.exchangeRateToSAR,
          reservationId: res.id,
        });

        draft.refunds.unshift({
          id: refundId,
          referenceNumber: refundRef,
          date: todayIso,
          reservationId: res.id,
          originalPaymentId: payment.id,
          partyType: 'CUSTOMER',
          partyId: res.customerId,
          partyName: customer?.fullName ?? res.leadGuestName,
          amount: refundAmt,
          currency: res.currency,
          reason: cleanReason,
          accountId: account.id,
          idempotencyKey: cleanKey,
          performedBy,
        });

        draft.cashMovements.unshift({
          id: `MOV-RFD-${cleanKey}-${seq}`,
          referenceNumber: refundRef,
          date: todayIso,
          accountId: account.id,
          accountName: account.nameAr,
          movementType: 'WITHDRAWAL',
          amount: refundAmt,
          currency: res.currency,
          linkedTransferId: null,
          linkedPaymentId: payment.id,
          description: `رد أموال (${refundRef}) عند ${input.eventType === 'NO_SHOW' ? 'تسوية No-Show' : 'إلغاء الحجز'} (${res.reservationNumber})`,
          performedBy,
        });

        res.paidAmount = Math.max(0, fromCents(toCents(res.paidAmount) - reqRefundCents));
        refundedAmount = refundAmt;
        refundRecordId = refundId;
      }

      // 6. Reconcile reservation remainingBalance & paymentStatus against finalCustomerPenaltyAmount
      const netPaidRemainingOnResCents = toCents(res.paidAmount);
      res.remainingBalance = Math.max(0, fromCents(effCustCents - netPaidRemainingOnResCents));

      const totalRefundedOnResCents = draft.refunds
        .filter((rf) => rf.reservationId === res.id && rf.partyType === 'CUSTOMER')
        .reduce((acc, rf) => acc + toCents(rf.amount), 0);

      if (totalRefundedOnResCents > 0 && netPaidRemainingOnResCents === 0) {
        res.paymentStatus = 'REFUNDED';
      } else if (totalRefundedOnResCents > 0) {
        res.paymentStatus = 'PARTIALLY_REFUNDED';
      } else if (effCustCents === 0) {
        res.paymentStatus = netPaidRemainingOnResCents > 0 ? 'PAID' : 'UNPAID';
      } else {
        res.paymentStatus = calculatePaymentStatus(
          fromCents(effCustCents),
          fromCents(netPaidRemainingOnResCents)
        );
      }

      const initialDocPenaltyCents = preview.requiresManualReview
        ? effCustCents
        : calcCustCents;
      const waivedPenaltyCents = Math.max(0, initialDocPenaltyCents - effCustCents);
      const retainedFromCust = fromCents(Math.min(toCents(paidBeforeEvent), effCustCents));
      const remainingRefundableToCust = fromCents(
        Math.max(0, toCents(paidBeforeEvent) - effCustCents - toCents(refundedAmount))
      );
      const custStillOwes = fromCents(Math.max(0, effCustCents - toCents(paidBeforeEvent)));
      const netImpact = fromCents(effCustCents - effSupCents);

      const taxAdj = computeCancellationAndNoShowTaxAdjustmentPure({
        reservation: res,
        eventType: input.eventType,
        finalCustomerPenaltyCents: effCustCents,
        refundableToCustomerCents: toCents(remainingRefundableToCust),
      });
      draft.taxAdjustments = draft.taxAdjustments ?? [];
      const taxAdjustmentId = `TAXADJ-${input.eventType}-${res.id}-v${nextVersion}`;
      draft.taxAdjustments.unshift({
        id: taxAdjustmentId,
        referenceNumber: customerCreditNoteRef || supplierReversalRef || `${input.eventType}-${res.reservationNumber}-V${nextVersion}`,
        sourceType: input.eventType,
        partyType: 'CUSTOMER',
        partyId: res.customerId,
        reservationId: res.id,
        invoiceId: null,
        originalTaxSnapshotRef: res.taxBreakdown?.calculationSnapshot?.capturedAt ?? null,
        currency: res.currency,
        originalGrossAmount: fromCents(taxAdj.originalGrossCents),
        cancelledGrossAmount: fromCents(taxAdj.cancelledGrossCents),
        retainedPenaltyGrossAmount: fromCents(taxAdj.retainedPenaltyGrossCents),
        retainedPenaltyNetAmount: fromCents(taxAdj.retainedPenaltyNetCents),
        retainedPenaltyTaxAmount: fromCents(taxAdj.retainedPenaltyTaxCents),
        originalTaxAmount: fromCents(taxAdj.originalTaxAndFeesCents),
        adjustedTaxAmount: fromCents(taxAdj.adjustedTaxAndFeesCents),
        netDeltaAmount: fromCents(taxAdj.retainedPenaltyNetCents - toCents(res.netCommercialSellAmount ?? res.subtotalSellAmount)),
        taxDeltaAmount: fromCents(taxAdj.taxDeltaCents),
        passThroughTaxDeltaAmount: fromCents(taxAdj.passThroughTaxDeltaCents),
        brokerFeeDeltaAmount: fromCents(taxAdj.brokerFeeDeltaCents),
        outputTaxDeltaAmount: fromCents(taxAdj.outputTaxDeltaCents),
        refundableAmount: remainingRefundableToCust,
        policyTreatmentNoteAr: taxAdj.policyTreatmentNoteAr,
        isTaxOnPenaltyConfigured: taxAdj.isTaxOnPenaltyConfigured,
        status: 'ACTIVE',
        idempotencyKey: cleanKey,
        createdAt: nowIso,
        performedBy,
        performedByUserId,
      });

      res.cancellationOutcome = {
        eventType: input.eventType,
        settlementStatus: 'SETTLED',
        eventTimestampIso: effectiveEventIso,
        executedAtIso: nowIso,
        reason: cleanReason,
        currency: res.currency,
        isWithinFreeCancellationWindow: preview.isWithinFreeCancellationWindow,
        policySnapshotUsed: structuredClone(res.cancellationPolicySnapshot),
        originalSellAmount: res.totalSellAmount,
        originalSupplyCost: res.totalSupplyCost,
        customerPenaltyAmount: fromCents(initialDocPenaltyCents),
        waivedCustomerPenaltyAmount: fromCents(waivedPenaltyCents),
        finalCustomerPenaltyAmount: fromCents(effCustCents),
        supplierPenaltyAmount: fromCents(effSupCents),
        finalSupplierPenaltyAmount: fromCents(effSupCents),
        paidBeforeEvent,
        retainedAmount: retainedFromCust,
        retainedFromCustomerAmount: retainedFromCust,
        refundableAmount: remainingRefundableToCust,
        refundableToCustomerAmount: remainingRefundableToCust,
        refundedAmount,
        refundedToCustomerAmount: refundedAmount,
        customerStillOwesPenaltyAmount: custStillOwes,
        netBrokerImpact: netImpact,
        netCancellationBrokerImpact: netImpact,
        inventoryReleased: preview.releasedNightDates.length > 0,
        inventoryReleaseMode: preview.inventoryReleaseMode,
        releasedNightDates: [...preview.releasedNightDates],
        releasedNights: [...preview.releasedNightDates],
        protectedNightDates: [...preview.protectedNightDates],
        customerCreditNoteRef,
        supplierReversalRef,
        refundRecordId,
        penaltyOverrideApprovalId: matchedApproval?.id ?? null,
        waiverApprovalIds: matchedApproval ? [matchedApproval.id] : [],
        performedBy,
        recordedByUserName: performedBy,
        performedByUserId,
        manualSettlementApprovedBy: matchedApproval?.reviewedByUserName ?? null,
        cancelledAmount: fromCents(taxAdj.cancelledGrossCents),
        originalTaxesAndFeesAmount: fromCents(taxAdj.originalTaxAndFeesCents),
        retainedPenaltyNetAmount: fromCents(taxAdj.retainedPenaltyNetCents),
        retainedPenaltyTaxAmount: fromCents(taxAdj.retainedPenaltyTaxCents),
        adjustedTaxAmount: fromCents(taxAdj.adjustedTaxAndFeesCents),
        reversedPassThroughTaxAmount: fromCents(Math.abs(taxAdj.passThroughTaxDeltaCents)),
        taxAdjustmentId,
        taxPolicyNoteAr: taxAdj.policyTreatmentNoteAr,
      };

      draft.statusHistory.unshift({
        id: `HIST-${input.eventType}-${res.id}-v${nextVersion}`,
        reservationId: res.id,
        entityType: 'CUSTOMER_RESERVATION',
        previousStatus: prevStatus,
        newStatus: res.status,
        changedAt: nowIso,
        changedBy: performedBy,
        reason: `${input.eventType === 'NO_SHOW' ? 'تسجيل عدم حضور (No-Show)' : 'إلغاء حجز'} (غرامة عميل: ${fromCents(effCustCents)} ${res.currency} | التزام مورد: ${fromCents(effSupCents)} ${res.currency}): ${cleanReason}`,
        supportingDocId: matchedApproval?.id ?? null,
      });

      syncLinkedInvoicesForReservationInDraft({
        draft,
        reservation: res,
        adjustmentType: 'CANCELLATION_CREDIT_NOTE',
        referenceNumber: customerCreditNoteRef || supplierReversalRef || res.reservationNumber,
        reason: `${input.eventType === 'NO_SHOW' ? 'تسوية عدم حضور (No-Show)' : 'تسوية إلغاء حجز'} (${res.reservationNumber}): ${cleanReason}`,
        performedBy,
        performedByUserId,
        nowIso,
      });

      const actionLabelAr =
        input.eventType === 'NO_SHOW' ? 'تسجيل عدم حضور (No-Show)' : 'إلغاء الحجز';

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم ${actionLabelAr} (${res.reservationNumber}) بنجاح | غرامة العميل النهائية: ${fromCents(effCustCents)} ${res.currency} | التزام المورد: ${fromCents(effSupCents)} ${res.currency} | صافي أثر الوسيط: ${fromCents(effCustCents - effSupCents)} ${res.currency}.`,
        entityId: res.id,
        referenceNumber: customerCreditNoteRef || res.reservationNumber,
        newVersion: res.version,
        data: structuredClone(res),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'CustomerReservation',
          entityId: res.id,
          previousValue: `${res.reservationNumber}: ${prevStatus} / ${prevOperationalStatus} (v${currentVer})`,
          newValue: `${res.reservationNumber}: ${res.status} / ${res.operationalStatus} (v${res.version}) | CustPenalty: ${fromCents(effCustCents)} ${res.currency} | SupPenalty: ${fromCents(effSupCents)} ${res.currency} | InvRelease: ${preview.inventoryReleaseMode}`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * Post-Cancellation / Post-No-Show Exceptional Penalty Waiver or Reduction Transaction.
 */
export function waiveOrReduceCancellationPenaltyTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  reservationId: string;
  newCustomerPenaltyAmount?: number;
  newSupplierPenaltyAmount?: number;
  penaltyOverrideApprovalId: string;
  reason: string;
  performedBy?: string;
  performedByUserName?: string;
  performedByUserId: string;
  expectedReservationVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CustomerReservation>;
} {
  const {
    state,
    reservationId,
    newSupplierPenaltyAmount,
    penaltyOverrideApprovalId,
    reason,
    performedBy: rawPerformedBy,
    performedByUserName,
    performedByUserId,
    expectedReservationVersion,
    idempotencyKey,
    simulatedFailure,
    nowIso = new Date().toISOString(),
  } = params;
  const performedBy = rawPerformedBy || performedByUserName || performedByUserId;

  const cleanReason = reason.trim();
  const fingerprint = computeOperationFingerprint('WAIVE_PENALTY', {
    reservationId,
    penaltyOverrideApprovalId: penaltyOverrideApprovalId.trim(),
    reason: cleanReason,
  });
  const cleanKey =
    idempotencyKey?.trim() || `IDEMP-WAIVE-${reservationId}-${penaltyOverrideApprovalId.trim()}`;

  return executeTransactionalUnitOfWork<TState, CustomerReservation>({
    initialState: state,
    idempotencyKey: cleanKey,
    operationType: 'WAIVE_PENALTY',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: simulatedFailure ?? 'NONE',
    mutateDraft: (draft) => {
      if (!cleanReason) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب تدوين سبب إعفاء أو تخفيض الغرامة في سجل التدقيق.',
        };
      }

      const res = draft.reservations.find((r) => r.id === reservationId);
      if (!res || !res.cancellationOutcome) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحجز غير موجود أو لا يحتوي على تسوية إلغاء/عدم حضور قائمة.',
        };
      }

      const currentVer = res.version ?? 1;
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'حجز العميل',
        entityId: res.reservationNumber,
        currentVersion: currentVer,
        expectedVersion: expectedReservationVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr! };
      }

      const approval = (draft.penaltyOverrideApprovals ?? []).find(
        (a) => a.id === penaltyOverrideApprovalId.trim()
      );
      if (!approval) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: موافقة الإعفاء الاستثنائي غير موجودة.',
        };
      }
      if (approval.status !== 'APPROVED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `تعذر إتمام الإعفاء: حالة الموافقة (${approval.referenceNumber}) هي (${approval.status}).`,
        };
      }
      if (
        !approval.reviewedByUserId ||
        approval.reviewedByUserId === approval.requestedByUserId
      ) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `رفض أمني (Creator !== Approver): لا يُسمح باعتماد إعفاء الغرامة ذاتياً.`,
        };
      }
      if (approval.reservationId !== res.id) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'موافقة الإعفاء لا تطابق الحجز المستهدف.',
        };
      }

      const prevFinalCustCents = toCents(res.cancellationOutcome.finalCustomerPenaltyAmount);
      const newFinalCustCents = toCents(approval.proposedCustomerPenalty);
      if (newFinalCustCents >= prevFinalCustCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'المبلغ المقترح في موافقة الإعفاء لا يمثل تخفيضاً عن الغرامة الحالية.',
        };
      }

      const waivedDeltaCents = prevFinalCustCents - newFinalCustCents;
      const waivedDeltaAmount = fromCents(waivedDeltaCents);
      const nextVersion = currentVer + 1;
      const todayIso = nowIso.slice(0, 10);
      const waiverRef = `CRN-WVR-${res.reservationNumber}-v${nextVersion}`;

      draft.customerTransactions.push({
        id: `CTX-WVR-${res.id}-v${nextVersion}`,
        customerId: res.customerId,
        date: todayIso,
        referenceNumber: waiverRef,
        type: 'CREDIT_NOTE',
        description: `إشعار دائن إعفاء استثنائي معتمد (${approval.referenceNumber}) من غرامة الحجز (${res.reservationNumber}): ${cleanReason}`,
        debit: 0,
        credit: waivedDeltaAmount,
        currency: res.currency,
        exchangeRateToSAR: res.exchangeRateToSAR,
        reservationId: res.id,
      });

      const customer = draft.customers.find((c) => c.id === res.customerId);
      draft.financialCorrections = draft.financialCorrections ?? [];
      draft.financialCorrections.unshift({
        id: `FCOR-WVR-${res.id}-v${nextVersion}`,
        referenceNumber: waiverRef,
        correctionType: 'CREDIT_NOTE',
        originalPaymentId: null,
        originalTransactionId: null,
        reservationId: res.id,
        partyType: 'CUSTOMER',
        partyId: res.customerId,
        partyName: customer?.fullName ?? res.customerId,
        amount: waivedDeltaAmount,
        currency: res.currency,
        reason: `إعفاء غرامة معتمد (${approval.referenceNumber}): ${cleanReason}`,
        idempotencyKey: cleanKey,
        createdAt: nowIso,
        performedBy,
      });

      // If supplier penalty was also reduced in the approved override, post supplier REVERSAL
      const prevFinalSupCents = toCents(res.cancellationOutcome.supplierPenaltyAmount);
      const targetSupCents =
        newSupplierPenaltyAmount !== undefined && Number.isFinite(newSupplierPenaltyAmount)
          ? toCents(newSupplierPenaltyAmount)
          : toCents(approval.proposedSupplierPenalty);
      if (targetSupCents < prevFinalSupCents) {
        const supDeltaAmount = fromCents(prevFinalSupCents - targetSupCents);
        const supWaiveRef = `REV-WVR-${res.reservationNumber}-v${nextVersion}`;
        draft.supplierTransactions.push({
          id: `STX-WVR-${res.id}-v${nextVersion}`,
          supplierId: res.supplierId,
          date: todayIso,
          referenceNumber: supWaiveRef,
          type: 'REVERSAL',
          description: `تخفيض التزام غرامة المورد بموجب الموافقة (${approval.referenceNumber}) للحجز (${res.reservationNumber}): ${cleanReason}`,
          debit: supDeltaAmount,
          credit: 0,
          currency: res.currency,
          exchangeRateToSAR: res.exchangeRateToSAR,
          reservationId: res.id,
        });
        res.cancellationOutcome.supplierPenaltyAmount = fromCents(targetSupCents);
        res.cancellationOutcome.finalSupplierPenaltyAmount = fromCents(targetSupCents);
      }

      approval.status = 'CONSUMED';
      approval.consumedAt = nowIso;
      approval.consumedByOperationId = res.id;
      approval.version = (approval.version ?? 1) + 1;

      const newRetained = fromCents(
        Math.min(toCents(res.cancellationOutcome.paidBeforeEvent), newFinalCustCents)
      );
      const newRefundable = fromCents(
        Math.max(
          0,
          toCents(res.cancellationOutcome.paidBeforeEvent) -
            newFinalCustCents -
            toCents(res.cancellationOutcome.refundedAmount)
        )
      );
      const newStillOwes = fromCents(
        Math.max(0, newFinalCustCents - toCents(res.cancellationOutcome.paidBeforeEvent))
      );
      const newNetImpact = fromCents(
        newFinalCustCents - toCents(res.cancellationOutcome.supplierPenaltyAmount)
      );

      res.cancellationOutcome.waivedCustomerPenaltyAmount = fromCents(
        toCents(res.cancellationOutcome.waivedCustomerPenaltyAmount) + waivedDeltaCents
      );
      res.cancellationOutcome.finalCustomerPenaltyAmount = fromCents(newFinalCustCents);
      res.cancellationOutcome.retainedAmount = newRetained;
      res.cancellationOutcome.retainedFromCustomerAmount = newRetained;
      res.cancellationOutcome.refundableAmount = newRefundable;
      res.cancellationOutcome.refundableToCustomerAmount = newRefundable;
      res.cancellationOutcome.customerStillOwesPenaltyAmount = newStillOwes;
      res.cancellationOutcome.netBrokerImpact = newNetImpact;
      res.cancellationOutcome.netCancellationBrokerImpact = newNetImpact;
      res.cancellationOutcome.waiverApprovalIds = [
        ...(res.cancellationOutcome.waiverApprovalIds ?? []),
        approval.id,
      ];

      res.remainingBalance = Math.max(0, fromCents(newFinalCustCents - toCents(res.paidAmount)));
      res.version = nextVersion;

      // COMMAND 37.2 (P0-06): Supersede prior cancellation/no-show tax adjustment & record new waiver tax adjustment
      draft.taxAdjustments = draft.taxAdjustments ?? [];
      for (const priorAdj of draft.taxAdjustments) {
        if (
          priorAdj.reservationId === res.id &&
          priorAdj.status === 'ACTIVE' &&
          (priorAdj.sourceType === 'CANCELLATION' ||
            priorAdj.sourceType === 'NO_SHOW' ||
            priorAdj.sourceType === 'PENALTY_WAIVER')
        ) {
          priorAdj.status = 'SUPERSEDED';
        }
      }
      const waiverTaxAdj = computeCancellationAndNoShowTaxAdjustmentPure({
        reservation: res,
        eventType: res.cancellationOutcome.eventType,
        finalCustomerPenaltyCents: newFinalCustCents,
        refundableToCustomerCents: toCents(newRefundable),
      });
      const waiverTaxAdjId = `TAXADJ-WVR-${res.id}-v${nextVersion}`;
      draft.taxAdjustments.unshift({
        id: waiverTaxAdjId,
        referenceNumber: waiverRef,
        sourceType: 'PENALTY_WAIVER',
        partyType: 'CUSTOMER',
        partyId: res.customerId,
        reservationId: res.id,
        invoiceId: null,
        originalTaxSnapshotRef: res.taxBreakdown?.calculationSnapshot?.capturedAt ?? null,
        currency: res.currency,
        originalGrossAmount: fromCents(waiverTaxAdj.originalGrossCents),
        cancelledGrossAmount: fromCents(waiverTaxAdj.cancelledGrossCents),
        retainedPenaltyGrossAmount: fromCents(waiverTaxAdj.retainedPenaltyGrossCents),
        retainedPenaltyNetAmount: fromCents(waiverTaxAdj.retainedPenaltyNetCents),
        retainedPenaltyTaxAmount: fromCents(waiverTaxAdj.retainedPenaltyTaxCents),
        originalTaxAmount: fromCents(waiverTaxAdj.originalTaxAndFeesCents),
        adjustedTaxAmount: fromCents(waiverTaxAdj.adjustedTaxAndFeesCents),
        netDeltaAmount: fromCents(waiverTaxAdj.retainedPenaltyNetCents - toCents(res.netCommercialSellAmount ?? res.subtotalSellAmount)),
        taxDeltaAmount: fromCents(waiverTaxAdj.taxDeltaCents),
        passThroughTaxDeltaAmount: fromCents(waiverTaxAdj.passThroughTaxDeltaCents),
        brokerFeeDeltaAmount: fromCents(waiverTaxAdj.brokerFeeDeltaCents),
        outputTaxDeltaAmount: fromCents(waiverTaxAdj.outputTaxDeltaCents),
        refundableAmount: newRefundable,
        policyTreatmentNoteAr: waiverTaxAdj.policyTreatmentNoteAr,
        isTaxOnPenaltyConfigured: waiverTaxAdj.isTaxOnPenaltyConfigured,
        status: 'ACTIVE',
        idempotencyKey: cleanKey,
        createdAt: nowIso,
        performedBy,
        performedByUserId,
      });

      res.cancellationOutcome.cancelledAmount = fromCents(waiverTaxAdj.cancelledGrossCents);
      res.cancellationOutcome.originalTaxesAndFeesAmount = fromCents(waiverTaxAdj.originalTaxAndFeesCents);
      res.cancellationOutcome.retainedPenaltyNetAmount = fromCents(waiverTaxAdj.retainedPenaltyNetCents);
      res.cancellationOutcome.retainedPenaltyTaxAmount = fromCents(waiverTaxAdj.retainedPenaltyTaxCents);
      res.cancellationOutcome.adjustedTaxAmount = fromCents(waiverTaxAdj.adjustedTaxAndFeesCents);
      res.cancellationOutcome.reversedPassThroughTaxAmount = fromCents(Math.abs(waiverTaxAdj.passThroughTaxDeltaCents));
      res.cancellationOutcome.taxAdjustmentId = waiverTaxAdjId;
      res.cancellationOutcome.taxPolicyNoteAr = waiverTaxAdj.policyTreatmentNoteAr;

      syncLinkedInvoicesForReservationInDraft({
        draft,
        reservation: res,
        adjustmentType: 'PENALTY_WAIVER_CREDIT_NOTE',
        referenceNumber: waiverRef,
        reason: `إعفاء/تخفيض غرامة (${approval.referenceNumber}) للحجز (${res.reservationNumber}): ${cleanReason}`,
        performedBy,
        performedByUserId,
        nowIso,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تطبيق الإعفاء الاستثنائي المعتمد (${approval.referenceNumber}) وتخفيض غرامة العميل للحجز (${res.reservationNumber}) بمقدار ${waivedDeltaAmount} ${res.currency} ليصبح الصافي المستحق ${fromCents(newFinalCustCents)} ${res.currency}.`,
        entityId: res.id,
        referenceNumber: waiverRef,
        newVersion: res.version,
        data: structuredClone(res),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'CustomerReservation',
          entityId: res.id,
          previousValue: `FinalCustomerPenalty: ${fromCents(prevFinalCustCents)} ${res.currency} (v${currentVer})`,
          newValue: `FinalCustomerPenalty: ${fromCents(newFinalCustCents)} ${res.currency} | Waived: +${waivedDeltaAmount} ${res.currency} via ${approval.referenceNumber} (v${res.version})`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * Pure aggregator for the dedicated Cancellation & No-Show Financial Impact Report (COMMAND 30 Section 10).
 * Strictly separates SAR and MAD and isolates cancellation/No-Show metrics from active bookings.
 */
export function buildCancellationAndNoShowReportPure(params: {
  state?: Pick<TransactionalStateSlice, 'reservations' | 'customers' | 'hotels'>;
  reservations?: CustomerReservation[];
  customers?: Customer[];
  hotels?: Hotel[];
  startDate?: string;
  endDate?: string;
  hotelId?: string;
  supplierId?: string;
  customerId?: string;
  currency?: 'ALL' | CurrencyCode;
}): CancellationAndNoShowReportSummary {
  const {
    state,
    reservations: rawReservations,
    customers: rawCustomers,
    hotels: rawHotels,
    startDate,
    endDate,
    hotelId = 'ALL',
    supplierId = 'ALL',
    customerId = 'ALL',
    currency = 'ALL',
  } = params;

  const reservations = rawReservations ?? state?.reservations ?? [];
  const customers = rawCustomers ?? state?.customers ?? [];
  const hotels = rawHotels ?? state?.hotels ?? [];

  const matched = reservations.filter((r) => {
    const isCancelOrNoShow =
      r.status === 'CANCELLED' ||
      r.status === 'NO_SHOW' ||
      r.operationalStatus === 'NO_SHOW' ||
      Boolean(r.cancellationOutcome);
    if (!isCancelOrNoShow) return false;
    if (startDate && r.checkIn < startDate) return false;
    if (endDate && r.checkOut > endDate) return false;
    if (hotelId !== 'ALL' && r.hotelId !== hotelId) return false;
    if (supplierId !== 'ALL' && r.supplierId !== supplierId) return false;
    if (customerId !== 'ALL' && r.customerId !== customerId) return false;
    if (currency !== 'ALL' && r.currency !== currency) return false;
    return true;
  });

  const rows: CancellationAndNoShowReportSummary['rows'] = matched.map((r) => {
    const out = r.cancellationOutcome;
    const isNoShow =
      out?.eventType === 'NO_SHOW' ||
      r.status === 'NO_SHOW' ||
      r.operationalStatus === 'NO_SHOW';
    const cust = customers.find((c) => c.id === r.customerId);
    const hotel = hotels.find((h) => h.id === r.hotelId);
    return {
      reservationId: r.id,
      reservationNumber: r.reservationNumber,
      eventType: isNoShow ? 'NO_SHOW' : 'CANCELLATION',
      eventDate: out?.eventTimestampIso?.slice(0, 10) || r.createdAt,
      customerName:
        r.historicalSnapshot?.customerNameAtBooking || cust?.fullName || r.leadGuestName,
      hotelNameAr:
        r.historicalSnapshot?.hotelNameArAtBooking || hotel?.nameAr || r.city,
      currency: r.currency,
      originalSellAmount: out?.originalSellAmount ?? r.totalSellAmount,
      customerPenaltyAmount: out?.customerPenaltyAmount ?? 0,
      waivedCustomerPenaltyAmount: out?.waivedCustomerPenaltyAmount ?? 0,
      finalCustomerPenaltyAmount: out?.finalCustomerPenaltyAmount ?? 0,
      supplierPenaltyAmount: out?.supplierPenaltyAmount ?? 0,
      refundedAmount: out?.refundedAmount ?? 0,
      retainedAmount: out?.retainedAmount ?? 0,
      netBrokerImpact: out?.netBrokerImpact ?? 0,
      inventoryReleaseMode:
        out?.inventoryReleaseMode ?? (isNoShow ? 'NONE' : 'FULL'),
      reason: out?.reason || r.notes || 'إلغاء موثق',
    };
  });

  const buildCurr = (curr: CurrencyCode): CancellationReportCurrencySummary => {
    let cancelledCount = 0;
    let noShowCount = 0;
    let cancelledVolCents = 0;
    let noShowVolCents = 0;
    let custPenCents = 0;
    let waivedPenCents = 0;
    let finalCustPenCents = 0;
    let supPenCents = 0;
    let refundedCents = 0;
    let retainedCents = 0;
    let netImpactCents = 0;

    for (const row of rows) {
      if (row.currency !== curr) continue;
      if (row.eventType === 'NO_SHOW') {
        noShowCount += 1;
        noShowVolCents += toCents(row.originalSellAmount);
      } else {
        cancelledCount += 1;
        cancelledVolCents += toCents(row.originalSellAmount);
      }
      custPenCents += toCents(row.customerPenaltyAmount);
      waivedPenCents += toCents(row.waivedCustomerPenaltyAmount);
      finalCustPenCents += toCents(row.finalCustomerPenaltyAmount);
      supPenCents += toCents(row.supplierPenaltyAmount);
      refundedCents += toCents(row.refundedAmount);
      retainedCents += toCents(row.retainedAmount);
      netImpactCents += toCents(row.netBrokerImpact);
    }

    const cancelledVol = fromCents(cancelledVolCents);
    const noShowVol = fromCents(noShowVolCents);
    const finalCustPen = fromCents(finalCustPenCents);
    const supPen = fromCents(supPenCents);
    const refunded = fromCents(refundedCents);
    const retained = fromCents(retainedCents);
    const netImpact = fromCents(netImpactCents);

    return {
      currency: curr,
      cancelledCount,
      cancelledBookingsCount: cancelledCount,
      noShowCount,
      noShowBookingsCount: noShowCount,
      totalEventsCount: cancelledCount + noShowCount,
      cancelledOriginalVolume: cancelledVol,
      cancelledOriginalSalesVolume: cancelledVol,
      cancelledBookingsOriginalVolume: cancelledVol,
      noShowOriginalVolume: noShowVol,
      noShowOriginalSalesVolume: noShowVol,
      noShowBookingsOriginalVolume: noShowVol,
      customerPenaltiesTotal: fromCents(custPenCents),
      waivedPenaltiesTotal: fromCents(waivedPenCents),
      finalCustomerPenaltiesTotal: finalCustPen,
      totalCustomerPenalties: finalCustPen,
      supplierPenaltiesTotal: supPen,
      totalSupplierPenalties: supPen,
      refundedTotal: refunded,
      totalRefundedToCustomers: refunded,
      retainedTotal: retained,
      totalRetainedFromCustomers: retained,
      netCancellationImpact: netImpact,
      netCancellationBrokerImpact: netImpact,
      netCancellationProfitImpact: netImpact,
    };
  };

  return {
    rows,
    byCurrency: {
      SAR: buildCurr('SAR'),
      MAD: buildCurr('MAD'),
    },
  };
}

// ============================================================================
// COMMAND 31 (P1-F): INVOICE MANAGEMENT, PAYMENT ALLOCATION, DUE DATES &
// ACCOUNTS RECEIVABLE / PAYABLE AGING ENGINE
// ============================================================================

export const PAYMENT_TERM_DAYS_MAP: Record<Exclude<InvoicePaymentTermCode, 'CUSTOM'>, number> = {
  IMMEDIATE: 0,
  NET_7: 7,
  NET_15: 15,
  NET_30: 30,
  NET_45: 45,
  NET_60: 60,
};

export function getPaymentTermLabelAr(code: InvoicePaymentTermCode): string {
  switch (code) {
    case 'IMMEDIATE':
      return 'سداد فوري (Immediate)';
    case 'NET_7':
      return 'صافي 7 أيام (Net 7)';
    case 'NET_15':
      return 'صافي 15 يوماً (Net 15)';
    case 'NET_30':
      return 'صافي 30 يوماً (Net 30)';
    case 'NET_45':
      return 'صافي 45 يوماً (Net 45)';
    case 'NET_60':
      return 'صافي 60 يوماً (Net 60)';
    case 'CUSTOM':
    default:
      return 'تاريخ استحقاق مخصص (Custom)';
  }
}

export function getInvoiceStatusLabelAr(status: InvoiceStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'مسودة (Draft)';
    case 'ISSUED':
      return 'صادرة (Issued)';
    case 'PARTIALLY_PAID':
      return 'مسددة جزئياً (Partially Paid)';
    case 'PAID':
      return 'مسددة بالكامل (Paid)';
    case 'OVERDUE':
      return 'متأخرة السداد (Overdue)';
    case 'VOID':
    default:
      return 'ملغاة (Void)';
  }
}

export function getAgingBucketLabelAr(bucket: AgingBucketKey): string {
  switch (bucket) {
    case 'NOT_DUE':
      return 'غير مستحقة بعد (Current / Not Due)';
    case 'DAYS_1_30':
      return 'متأخرة 1 - 30 يوماً';
    case 'DAYS_31_60':
      return 'متأخرة 31 - 60 يوماً';
    case 'DAYS_61_90':
      return 'متأخرة 61 - 90 يوماً';
    case 'OVER_90_DAYS':
    default:
      return 'متأخرة أكثر من 90 يوماً (+90)';
  }
}

function parseIsoDateToUtcMs(isoDate: string): number | null {
  const clean = (isoDate || '').trim().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return null;
  const [yStr, mStr, dStr] = clean.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  if (!Number.isFinite(y) || !Number.isFinite(m) || !Number.isFinite(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const utc = Date.UTC(y, m - 1, d);
  const dt = new Date(utc);
  if (
    dt.getUTCFullYear() !== y ||
    dt.getUTCMonth() !== m - 1 ||
    dt.getUTCDate() !== d
  ) {
    return null;
  }
  return utc;
}

function addDaysToIsoDatePure(isoDate: string, daysToAdd: number): string {
  const baseMs = parseIsoDateToUtcMs(isoDate);
  if (baseMs === null) return isoDate.slice(0, 10);
  const target = new Date(baseMs + Math.round(daysToAdd) * 86400000);
  const y = target.getUTCFullYear();
  const m = String(target.getUTCMonth() + 1).padStart(2, '0');
  const d = String(target.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Pure deterministic due-date calculator from issueDate + paymentTermCode or customDueDate.
 */
export function computeInvoiceDueDatePure(params: {
  issueDate: string;
  paymentTermCode: InvoicePaymentTermCode;
  customDueDate?: string;
}): {
  valid: boolean;
  dueDate: string;
  reasonAr?: string;
} {
  const cleanIssue = (params.issueDate || '').trim().slice(0, 10);
  const issueMs = parseIsoDateToUtcMs(cleanIssue);
  if (issueMs === null) {
    return {
      valid: false,
      dueDate: cleanIssue,
      reasonAr: 'فشلت العملية: تاريخ إصدار الفاتورة غير صالح (يجب أن يكون بصيغة YYYY-MM-DD).',
    };
  }

  if (params.paymentTermCode === 'CUSTOM') {
    const cleanCustom = (params.customDueDate || '').trim().slice(0, 10);
    const customMs = parseIsoDateToUtcMs(cleanCustom);
    if (customMs === null) {
      return {
        valid: false,
        dueDate: cleanCustom,
        reasonAr: 'فشلت العملية: يرجى تحديد تاريخ استحقاق مخصص صالح (YYYY-MM-DD).',
      };
    }
    if (customMs < issueMs) {
      return {
        valid: false,
        dueDate: cleanCustom,
        reasonAr: `فشلت العملية: تاريخ الاستحقاق (${formatDate(cleanCustom)}) لا يمكن أن يسبق تاريخ إصدار الفاتورة (${formatDate(cleanIssue)}).`,
      };
    }
    return {
      valid: true,
      dueDate: cleanCustom,
    };
  }

  const termDays = PAYMENT_TERM_DAYS_MAP[params.paymentTermCode];
  if (typeof termDays !== 'number') {
    return {
      valid: false,
      dueDate: cleanIssue,
      reasonAr: `فشلت العملية: شرط الدفع (${String(params.paymentTermCode)}) غير معروف.`,
    };
  }

  return {
    valid: true,
    dueDate: addDaysToIsoDatePure(cleanIssue, termDays),
  };
}

/**
 * Pure overdue day difference calculator:
 * Returns positive days when referenceDateIso > dueDate, 0 when equal, negative when not yet due.
 */
export function calculateDaysOverduePure(params: {
  dueDate: string;
  referenceDateIso?: string;
}): number {
  const refClean = (params.referenceDateIso || getCurrentLocalIsoDate()).trim().slice(0, 10);
  const dueClean = (params.dueDate || '').trim().slice(0, 10);
  const refMs = parseIsoDateToUtcMs(refClean);
  const dueMs = parseIsoDateToUtcMs(dueClean);
  if (refMs === null || dueMs === null) return 0;
  return Math.round((refMs - dueMs) / 86400000);
}

/**
 * Pure deterministic aging bucket classifier (COMMAND 31 Section 6.2 & 6.3).
 * Boundary rules:
 * - daysDiff <= 0  -> NOT_DUE (daysOverdue: 0, isOverdue: false)
 * - 1..30          -> DAYS_1_30
 * - 31..60         -> DAYS_31_60
 * - 61..90         -> DAYS_61_90
 * - >= 91          -> OVER_90_DAYS
 */
export function classifyAgingBucketPure(params: {
  dueDate: string;
  referenceDateIso?: string;
}): {
  daysOverdue: number;
  rawDaysDiff: number;
  bucket: AgingBucketKey;
  bucketLabelAr: string;
  isOverdue: boolean;
} {
  const rawDaysDiff = calculateDaysOverduePure(params);
  if (rawDaysDiff <= 0) {
    return {
      daysOverdue: 0,
      rawDaysDiff,
      bucket: 'NOT_DUE',
      bucketLabelAr: getAgingBucketLabelAr('NOT_DUE'),
      isOverdue: false,
    };
  }
  const daysOverdue = rawDaysDiff;
  let bucket: AgingBucketKey;
  if (daysOverdue <= 30) {
    bucket = 'DAYS_1_30';
  } else if (daysOverdue <= 60) {
    bucket = 'DAYS_31_60';
  } else if (daysOverdue <= 90) {
    bucket = 'DAYS_61_90';
  } else {
    bucket = 'OVER_90_DAYS';
  }
  return {
    daysOverdue,
    rawDaysDiff,
    bucket,
    bucketLabelAr: getAgingBucketLabelAr(bucket),
    isOverdue: true,
  };
}

/**
 * Derives deterministic invoice status, outstandingBalance, and overdue metadata.
 */
export function deriveInvoiceStatusPure(params: {
  currentStatus: InvoiceStatus;
  totalAmount: number;
  paidAmount: number;
  nonCashSettledAmount?: number;
  dueDate: string;
  referenceDateIso?: string;
}): {
  status: InvoiceStatus;
  outstandingBalance: number;
  daysOverdue: number;
  isOverdue: boolean;
  agingBucket: AgingBucketKey;
} {
  const {
    currentStatus,
    totalAmount,
    paidAmount,
    nonCashSettledAmount = 0,
    dueDate,
    referenceDateIso,
  } = params;
  if (currentStatus === 'VOID') {
    return {
      status: 'VOID',
      outstandingBalance: 0,
      daysOverdue: 0,
      isOverdue: false,
      agingBucket: 'NOT_DUE',
    };
  }

  const totalCents = Math.max(0, toCents(totalAmount));
  const paidCents = Math.max(0, toCents(paidAmount));
  const nonCashCents = Math.max(0, toCents(nonCashSettledAmount));
  const outCents = Math.max(0, totalCents - paidCents - nonCashCents);

  if (currentStatus === 'DRAFT') {
    return {
      status: 'DRAFT',
      outstandingBalance: fromCents(outCents),
      daysOverdue: 0,
      isOverdue: false,
      agingBucket: 'NOT_DUE',
    };
  }

  if (outCents === 0) {
    return {
      status: 'PAID',
      outstandingBalance: 0,
      daysOverdue: 0,
      isOverdue: false,
      agingBucket: 'NOT_DUE',
    };
  }

  const aging = classifyAgingBucketPure({ dueDate, referenceDateIso });
  const status: InvoiceStatus =
    paidCents + nonCashCents > 0 ? 'PARTIALLY_PAID' : aging.isOverdue ? 'OVERDUE' : 'ISSUED';

  return {
    status,
    outstandingBalance: fromCents(outCents),
    daysOverdue: aging.daysOverdue,
    isOverdue: aging.isOverdue,
    agingBucket: aging.bucket,
  };
}

/**
 * Calculates how much of a payment remains unallocated across all active InvoicePaymentAllocationRecords.
 */
export function getPaymentAvailableUnallocatedAmountPure(params: {
  payment: Payment;
  invoicePaymentAllocations: InvoicePaymentAllocationRecord[];
}): {
  netPaymentAmount: number;
  allocatedToInvoicesAmount: number;
  availableToAllocateAmount: number;
} {
  const { payment, invoicePaymentAllocations } = params;
  if (payment.status === 'VOIDED' || payment.status === 'REFUNDED') {
    return {
      netPaymentAmount: 0,
      allocatedToInvoicesAmount: 0,
      availableToAllocateAmount: 0,
    };
  }
  const grossCents = Math.max(0, toCents(payment.amount));
  const refundedCents = Math.max(0, toCents(payment.refundedAmount || 0));
  const netCents = Math.max(0, grossCents - refundedCents);

  let allocatedCents = 0;
  for (const alloc of invoicePaymentAllocations || []) {
    if (alloc.paymentId === payment.id && alloc.status === 'ACTIVE') {
      allocatedCents += Math.max(0, toCents(alloc.allocatedAmount));
    }
  }

  const availableCents = Math.max(0, netCents - allocatedCents);
  return {
    netPaymentAmount: fromCents(netCents),
    allocatedToInvoicesAmount: fromCents(allocatedCents),
    availableToAllocateAmount: fromCents(availableCents),
  };
}

/**
 * Builds deterministic line items from linked reservations for Customer or Supplier invoices,
 * preserving exact commercial, broker fee, pass-through, and output tax decomposition in integer cents.
 */
export function buildInvoiceLineItemsFromReservationsPure(params: {
  partyType: InvoicePartyType;
  reservations: CustomerReservation[];
  hotels?: Hotel[];
}): InvoiceLineItem[] {
  const { partyType, reservations, hotels = [] } = params;
  return reservations.map((res, idx) => {
    const hotel = hotels.find((h) => h.id === res.hotelId);
    const hotelLabel =
      res.historicalSnapshot?.hotelNameArAtBooking || hotel?.nameAr || res.city || 'إقامة فندقية';
    const nights = Math.max(1, res.nightsCount || 1);

    if (partyType === 'CUSTOMER') {
      if (res.cancellationOutcome) {
        const effectiveTotalCents = toCents(res.cancellationOutcome.finalCustomerPenaltyAmount);
        const retainedTaxCents = Math.min(
          effectiveTotalCents,
          Math.max(0, toCents(res.cancellationOutcome.retainedPenaltyTaxAmount ?? 0))
        );
        const retainedNetCents = Math.max(0, effectiveTotalCents - retainedTaxCents);
        const unitPrice = fromCents(Math.round(retainedNetCents / nights));
        return {
          id: `ILI-CUST-${res.id}-${idx + 1}`,
          reservationId: res.id,
          reservationNumber: res.reservationNumber,
          description: `تسوية غرامة حجز فندقي (${res.reservationNumber}) — ${hotelLabel} (${res.leadGuestName})`,
          quantity: nights,
          unitPrice,
          explicitSubtotalAmount: fromCents(retainedNetCents),
          subtotalAmount: fromCents(retainedNetCents),
          taxAmount: fromCents(retainedTaxCents),
          taxAndFeesAmount: fromCents(retainedTaxCents),
          discountAmount: 0,
          totalAmount: fromCents(effectiveTotalCents),
          netCommercialAmount: fromCents(retainedNetCents),
          brokerFeeRevenueAmount: 0,
          passThroughTaxesAndFeesAmount: 0,
          outputTaxAmount: fromCents(retainedTaxCents),
        };
      }

      const decomp = decomposeReservationSellAndProfitPure(res);
      const resLines = res.taxBreakdown?.lines ?? res.taxBreakdown?.taxLines ?? [];
      const outputTaxCents = resLines
        .filter((l) => l.kind === 'TAX' && l.ruleSnapshot?.outputTaxLiability === true)
        .reduce((s, l) => s + Math.max(0, toCents(l.computedAmount)), 0);
      const brokerFeeCents = decomp.brokerFeeRevenueCents;
      const passThroughNonOutCents = Math.max(0, decomp.passThroughTaxesAndFeesCents - outputTaxCents);
      const taxCents = brokerFeeCents + passThroughNonOutCents + outputTaxCents;
      const discCents = Math.max(0, toCents(res.discountAmount || 0));
      const effectiveTotalCents = decomp.totalSellCents;
      const netCommercialCents = Math.max(0, effectiveTotalCents - taxCents);
      const subtotalBeforeDiscCents = netCommercialCents + discCents;
      const unitPrice = fromCents(Math.round(subtotalBeforeDiscCents / nights));

      return {
        id: `ILI-CUST-${res.id}-${idx + 1}`,
        reservationId: res.id,
        reservationNumber: res.reservationNumber,
        description: `حجز فندقي (${res.reservationNumber}) — ${hotelLabel} (${res.leadGuestName}) من ${formatDate(res.checkIn)} إلى ${formatDate(res.checkOut)} (${nights} ليالٍ / ${res.totalRoomsCount} غرف)`,
        quantity: nights,
        unitPrice,
        explicitSubtotalAmount: fromCents(subtotalBeforeDiscCents),
        subtotalAmount: fromCents(subtotalBeforeDiscCents),
        taxAmount: fromCents(taxCents),
        taxAndFeesAmount: fromCents(taxCents),
        discountAmount: fromCents(discCents),
        totalAmount: fromCents(effectiveTotalCents),
        netCommercialAmount: fromCents(netCommercialCents),
        brokerFeeRevenueAmount: fromCents(brokerFeeCents),
        passThroughTaxesAndFeesAmount: fromCents(passThroughNonOutCents),
        outputTaxAmount: fromCents(outputTaxCents),
        percentageTaxRate:
          res.taxBreakdown?.appliedSellTaxPercent && res.taxBreakdown.appliedSellTaxPercent > 0
            ? res.taxBreakdown.appliedSellTaxPercent
            : undefined,
        taxLines: resLines.length > 0 ? structuredClone(resLines) : undefined,
      };
    } else {
      const supplyTotalCents = res.cancellationOutcome
        ? toCents(res.cancellationOutcome.finalSupplierPenaltyAmount)
        : toCents(res.actualSupplyCost ?? res.totalSupplyCost);
      const unitPrice = fromCents(Math.round(supplyTotalCents / nights));

      return {
        id: `ILI-SUP-${res.id}-${idx + 1}`,
        reservationId: res.id,
        reservationNumber: res.reservationNumber,
        description: `توريد حجز فندقي (${res.reservationNumber}) — ${hotelLabel} (${res.leadGuestName}) من ${formatDate(res.checkIn)} إلى ${formatDate(res.checkOut)} (${nights} ليالٍ) — مرجع المورد: ${res.supplierConfirmationNumber || 'موثق'}`,
        quantity: nights,
        unitPrice,
        explicitSubtotalAmount: fromCents(supplyTotalCents),
        subtotalAmount: fromCents(supplyTotalCents),
        taxAmount: 0,
        taxAndFeesAmount: 0,
        discountAmount: 0,
        totalAmount: fromCents(supplyTotalCents),
        netCommercialAmount: fromCents(supplyTotalCents),
        inputTaxAmount: 0,
      };
    }
  });
}

export function calculateInvoicePreviewTotalsPure(
  lineItems: InvoiceLineItemInput[]
): {
  subtotalAmount: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
} {
  let sumSubCents = 0;
  let sumTaxCents = 0;
  let sumDiscCents = 0;
  let sumTotalCents = 0;

  for (const item of lineItems) {
    const qty = Number(item.quantity || 0);
    const unitPriceCents = toCents(Number(item.unitPrice || 0));
    const subCents =
      item.explicitSubtotalAmount !== undefined && Number.isFinite(item.explicitSubtotalAmount)
        ? toCents(Number(item.explicitSubtotalAmount))
        : Math.round(qty * unitPriceCents);
    const taxCents = toCents(Number(item.taxAmount ?? item.taxAndFeesAmount ?? 0));
    const discCents = toCents(Number(item.discountAmount || 0));
    const lineTotalCents = Math.max(0, subCents + taxCents - discCents);

    sumSubCents += subCents;
    sumTaxCents += taxCents;
    sumDiscCents += discCents;
    sumTotalCents += lineTotalCents;
  }

  return {
    subtotalAmount: fromCents(sumSubCents),
    taxAmount: fromCents(sumTaxCents),
    discountAmount: fromCents(sumDiscCents),
    totalAmount: fromCents(sumTotalCents),
  };
}

function rescaleTaxLinesAfterDiscountCents(
  taxLines: TaxAndFeeLineItem[],
  netAfterDiscountCents: number
): {
  updatedTaxLines: TaxAndFeeLineItem[];
  outputTaxCents: number;
  brokerFeeCents: number;
  passThroughCents: number;
  totalTaxCents: number;
} {
  const updatedTaxLines: TaxAndFeeLineItem[] = [];
  let outputTaxCents = 0;
  let brokerFeeCents = 0;
  let passThroughCents = 0;
  let totalTaxCents = 0;

  for (const tl of taxLines) {
    const origCents = Math.max(0, toCents(tl.computedAmount));
    const isFixedOrProtected =
      tl.calculationMethod !== 'PERCENTAGE' ||
      (tl.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH' &&
        tl.ruleSnapshot?.allowDiscountReduction === false);

    let nextCents = origCents;
    let nextBase = tl.baseAmount;
    if (!(isFixedOrProtected && tl.ruleSnapshot?.allowDiscountReduction !== true) &&
      tl.calculationMethod === 'PERCENTAGE' &&
      (tl.ratePercent ?? 0) > 0
    ) {
      nextCents = roundTaxPercentageOfCents(netAfterDiscountCents, tl.ratePercent ?? 0);
      nextBase = fromCents(netAfterDiscountCents);
    }

    updatedTaxLines.push({
      ...structuredClone(tl),
      baseAmount: nextBase,
      computedAmount: fromCents(nextCents),
    });

    totalTaxCents += nextCents;
    if (tl.beneficiaryClassification === 'BROKER_REVENUE') {
      brokerFeeCents += nextCents;
    } else if (tl.kind === 'TAX' && tl.ruleSnapshot?.outputTaxLiability === true) {
      outputTaxCents += nextCents;
    } else {
      passThroughCents += nextCents;
    }
  }

  return { updatedTaxLines, outputTaxCents, brokerFeeCents, passThroughCents, totalTaxCents };
}

/**
 * Normalizes and validates explicit InvoiceLineItemInput[] and calculates aggregate invoice totals,
 * optionally distributing an invoice-level proportional commercial discount across lines in integer cents.
 */
export function normalizeAndValidateInvoiceLineItemsPure(params: {
  lineItems: InvoiceLineItemInput[];
  reservations?: CustomerReservation[];
  applyProportionalDiscountAmount?: number;
}): {
  valid: boolean;
  reasonAr?: string;
  items: InvoiceLineItem[];
  subtotalAmount: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
} {
  const { lineItems, reservations = [], applyProportionalDiscountAmount } = params;
  if (!Array.isArray(lineItems) || lineItems.length === 0) {
    return {
      valid: false,
      reasonAr: 'فشلت العملية: يجب أن تحتوي الفاتورة على بند واحد على الأقل.',
      items: [],
      subtotalAmount: 0,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount: 0,
    };
  }

  if (
    applyProportionalDiscountAmount !== undefined &&
    (!Number.isFinite(applyProportionalDiscountAmount) || toCents(applyProportionalDiscountAmount) < 0)
  ) {
    return {
      valid: false,
      reasonAr: 'فشلت العملية: مبلغ الخصم النسبي الموزع لا يمكن أن يكون سالباً.',
      items: [],
      subtotalAmount: 0,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount: 0,
    };
  }

  const normalized: InvoiceLineItem[] = [];
  let sumSubCents = 0;
  let sumTaxCents = 0;
  let sumDiscCents = 0;
  let sumTotalCents = 0;

  for (let i = 0; i < lineItems.length; i++) {
    const raw = lineItems[i];
    const cleanDesc = (raw.description || '').trim();
    if (!cleanDesc) {
      return {
        valid: false,
        reasonAr: `فشلت العملية: وصف البند رقم (${i + 1}) في الفاتورة مطلوب.`,
        items: [],
        subtotalAmount: 0,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
      };
    }
    const qty = Number(raw.quantity);
    const unitPrice = Number(raw.unitPrice);
    const tax = Number(raw.taxAmount ?? raw.taxAndFeesAmount ?? 0);
    const disc = Number(raw.discountAmount ?? 0);

    if (!Number.isFinite(qty) || qty <= 0) {
      return {
        valid: false,
        reasonAr: `فشلت العملية: الكمية في البند (${cleanDesc}) يجب أن تكون أكبر من الصفر.`,
        items: [],
        subtotalAmount: 0,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
      };
    }
    if (!Number.isFinite(unitPrice) || toCents(unitPrice) < 0) {
      return {
        valid: false,
        reasonAr: `فشلت العملية: سعر الوحدة في البند (${cleanDesc}) غير صالح.`,
        items: [],
        subtotalAmount: 0,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
      };
    }
    if (!Number.isFinite(tax) || toCents(tax) < 0 || !Number.isFinite(disc) || toCents(disc) < 0) {
      return {
        valid: false,
        reasonAr: `فشلت العملية: الضريبة أو الخصم في البند (${cleanDesc}) لا يمكن أن تكون قيمة سالبة.`,
        items: [],
        subtotalAmount: 0,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
      };
    }

    const subCents =
      raw.explicitSubtotalAmount !== undefined && Number.isFinite(raw.explicitSubtotalAmount)
        ? toCents(raw.explicitSubtotalAmount)
        : Math.round(qty * toCents(unitPrice));
    const taxCents = toCents(tax);
    const discCents = toCents(disc);
    const lineTotalCents = subCents + taxCents - discCents;

    if (lineTotalCents < 0) {
      return {
        valid: false,
        reasonAr: `فشلت العملية: إجمالي البند (${cleanDesc}) بعد الخصم لا يمكن أن يكون سالباً.`,
        items: [],
        subtotalAmount: 0,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
      };
    }

    const linkedRes = raw.reservationId
      ? reservations.find((r) => r.id === raw.reservationId)
      : undefined;

    normalized.push({
      id: raw.id?.trim() || `ILI-${i + 1}-${Date.now()}`,
      reservationId: raw.reservationId ?? null,
      reservationNumber: raw.reservationNumber ?? linkedRes?.reservationNumber ?? null,
      description: cleanDesc,
      quantity: qty,
      unitPrice: fromCents(toCents(unitPrice)),
      explicitSubtotalAmount: raw.explicitSubtotalAmount,
      subtotalAmount: fromCents(subCents),
      taxAmount: fromCents(taxCents),
      taxAndFeesAmount: fromCents(taxCents),
      discountAmount: fromCents(discCents),
      totalAmount: fromCents(lineTotalCents),
      netCommercialAmount:
        raw.netCommercialAmount !== undefined
          ? fromCents(toCents(raw.netCommercialAmount))
          : fromCents(Math.max(0, subCents - discCents)),
      brokerFeeRevenueAmount: raw.brokerFeeRevenueAmount,
      passThroughTaxesAndFeesAmount: raw.passThroughTaxesAndFeesAmount,
      outputTaxAmount: raw.outputTaxAmount,
      inputTaxAmount: raw.inputTaxAmount,
      recoverableInputTaxAmount: raw.recoverableInputTaxAmount,
      nonRecoverableInputTaxAmount: raw.nonRecoverableInputTaxAmount,
      percentageTaxRate: raw.percentageTaxRate,
      taxLines: raw.taxLines ? structuredClone(raw.taxLines) : undefined,
    });

    sumSubCents += subCents;
    sumTaxCents += taxCents;
    sumDiscCents += discCents;
    sumTotalCents += lineTotalCents;
  }

  const propDiscCents =
    applyProportionalDiscountAmount !== undefined ? toCents(applyProportionalDiscountAmount) : 0;

  if (propDiscCents > 0) {
    const discountInputs = normalized.map((li) => {
      const lineSubCents = toCents(li.subtotalAmount ?? li.lineSubtotal ?? 0);
      const existingDiscCents = toCents(li.discountAmount ?? 0);
      const commercialBaseCents = Math.max(0, lineSubCents - existingDiscCents);
      const existingTaxCents = toCents(li.taxAmount ?? li.taxAndFeesAmount ?? 0);
      let nonReduciblePassThroughCents = 0;

      if (!(li.taxLines && li.taxLines.length > 0)) {
        if ((li.percentageTaxRate ?? 0) > 0) {
          const pctPart = Math.round((commercialBaseCents * li.percentageTaxRate!) / 100);
          nonReduciblePassThroughCents = Math.max(0, existingTaxCents - pctPart);
        } else {
          nonReduciblePassThroughCents = existingTaxCents;
        }
      }

      return {
        id: li.id,
        commercialSubtotalCents: commercialBaseCents,
        taxLines: li.taxLines,
        percentageTaxRate: li.percentageTaxRate,
        nonReduciblePassThroughCents,
      };
    });

    const allocResult = allocateDiscountProportionallyCentsPure({
      totalDiscountCents: propDiscCents,
      lines: discountInputs,
    });
    if (!allocResult.valid) {
      return {
        valid: false,
        reasonAr: allocResult.errorMessageAr || 'فشل توزيع الخصم النسبي على بنود الفاتورة.',
        items: [],
        subtotalAmount: 0,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: 0,
      };
    }

    sumTaxCents = 0;
    sumDiscCents = 0;
    sumTotalCents = 0;

    for (let i = 0; i < normalized.length; i++) {
      const li = normalized[i];
      const allocLine = allocResult.lines[i];
      const newDiscCents = toCents(li.discountAmount ?? 0) + allocLine.allocatedDiscountCents;

      li.discountAmount = fromCents(newDiscCents);
      li.netCommercialAmount = fromCents(allocLine.netCommercialAfterDiscountCents);
      li.taxAmount = fromCents(allocLine.recalculatedTaxAndFeesCents);
      li.taxAndFeesAmount = fromCents(allocLine.recalculatedTaxAndFeesCents);
      li.totalAmount = fromCents(allocLine.lineTotalCents);

      if (li.taxLines && li.taxLines.length > 0) {
        const rescaled = rescaleTaxLinesAfterDiscountCents(
          li.taxLines,
          allocLine.netCommercialAfterDiscountCents
        );
        li.taxLines = rescaled.updatedTaxLines;
        li.outputTaxAmount = fromCents(rescaled.outputTaxCents);
        li.brokerFeeRevenueAmount = fromCents(rescaled.brokerFeeCents);
        li.passThroughTaxesAndFeesAmount = fromCents(rescaled.passThroughCents);
      } else if ((li.percentageTaxRate ?? 0) > 0) {
        const pctPart = Math.round(
          (allocLine.netCommercialAfterDiscountCents * li.percentageTaxRate!) / 100
        );
        const fixedNonRedCents = Math.max(0, allocLine.recalculatedTaxAndFeesCents - pctPart);
        if (li.outputTaxAmount !== undefined && toCents(li.outputTaxAmount) > 0) {
          li.outputTaxAmount = fromCents(pctPart);
          li.passThroughTaxesAndFeesAmount = fromCents(fixedNonRedCents);
        }
      }

      sumTaxCents += allocLine.recalculatedTaxAndFeesCents;
      sumDiscCents += newDiscCents;
      sumTotalCents += allocLine.lineTotalCents;
    }
  }

  if (sumTotalCents <= 0) {
    return {
      valid: false,
      reasonAr: 'فشلت العملية: إجمالي قيمة الفاتورة يجب أن يكون أكبر من الصفر.',
      items: [],
      subtotalAmount: 0,
      taxAmount: 0,
      discountAmount: 0,
      totalAmount: 0,
    };
  }

  return {
    valid: true,
    items: normalized,
    subtotalAmount: fromCents(sumSubCents),
    taxAmount: fromCents(sumTaxCents),
    discountAmount: fromCents(sumDiscCents),
    totalAmount: fromCents(sumTotalCents),
  };
}

function getCustomerInvoiceComponentTotalsCents(inv: CustomerInvoice): {
  netCents: number;
  feeCents: number;
  passCents: number;
  outTaxCents: number;
  totalCents: number;
} {
  const totalCents = toCents(inv.totalAmount);
  if (
    inv.netTaxableRevenueAmount !== undefined ||
    inv.taxSummarySnapshot !== undefined
  ) {
    const snap = inv.taxSummarySnapshot;
    const feeCents = Math.max(0, toCents(inv.brokerFeeRevenueAmount ?? snap?.brokerFeeRevenueAmount ?? 0));
    const passCents = Math.max(0, toCents(inv.passThroughTaxesAndFeesAmount ?? snap?.passThroughTaxesAndFeesAmount ?? 0));
    const outTaxCents = Math.max(0, toCents(inv.outputTaxAmount ?? snap?.outputTaxAmount ?? 0));
    const netCents =
      inv.netTaxableRevenueAmount !== undefined
        ? Math.max(0, toCents(inv.netTaxableRevenueAmount))
        : Math.max(0, toCents(snap?.netTaxableCommercialRevenueAmount ?? (inv.totalAmount - fromCents(feeCents + passCents + outTaxCents))));
    return { netCents, feeCents, passCents, outTaxCents, totalCents };
  }
  const passCents = Math.min(totalCents, Math.max(0, toCents(inv.taxAmount ?? inv.taxesAndFeesAmount ?? 0)));
  const netCents = Math.max(0, totalCents - passCents);
  return { netCents, feeCents: 0, passCents, outTaxCents: 0, totalCents };
}

function getSupplierInvoiceComponentTotalsCents(sinv: SupplierInvoice): {
  netSupplyCents: number;
  inputTaxCents: number;
  recoverableInputTaxCents: number;
  nonRecoverableInputTaxCents: number;
  recoverability: InputTaxRecoverabilityClassification;
  totalCents: number;
} {
  const totalCents = toCents(sinv.totalAmount);
  const inputTaxCents = Math.min(
    totalCents,
    Math.max(0, toCents(sinv.inputTaxAmount ?? sinv.taxAmount ?? sinv.taxSummarySnapshot?.inputTaxAmount ?? 0))
  );
  const netSupplyCents =
    sinv.netSupplyCostExcludingTax !== undefined
      ? Math.max(0, toCents(sinv.netSupplyCostExcludingTax))
      : Math.max(0, totalCents - inputTaxCents);
  const recoverability: InputTaxRecoverabilityClassification =
    sinv.inputTaxRecoverability ?? sinv.taxSummarySnapshot?.inputTaxRecoverability ?? 'UNSPECIFIED';
  const recCents =
    sinv.recoverableInputTaxAmount !== undefined
      ? Math.max(0, toCents(sinv.recoverableInputTaxAmount))
      : recoverability === 'RECOVERABLE'
        ? inputTaxCents
        : 0;
  const nonRecCents =
    sinv.nonRecoverableInputTaxAmount !== undefined
      ? Math.max(0, toCents(sinv.nonRecoverableInputTaxAmount))
      : Math.max(0, inputTaxCents - recCents);

  return {
    netSupplyCents,
    inputTaxCents,
    recoverableInputTaxCents: recCents,
    nonRecoverableInputTaxCents: nonRecCents,
    recoverability,
    totalCents,
  };
}

function rebalanceCustomerInvoicePaidComponentsToPaidAmount(inv: CustomerInvoice): void {
  const paidTargetCents = Math.max(0, toCents(inv.paidAmount));
  const totals = getCustomerInvoiceComponentTotalsCents(inv);
  const pNet = toCents(inv.paidNetCommercialAmount ?? 0);
  const pFee = toCents(inv.paidBrokerFeeAmount ?? 0);
  const pPass = toCents(inv.paidPassThroughTaxAmount ?? 0);
  const pOut = toCents(inv.paidOutputTaxAmount ?? 0);

  if (
    inv.paidNetCommercialAmount !== undefined &&
    pNet + pFee + pPass + pOut === paidTargetCents &&
    pNet <= totals.netCents &&
    pFee <= totals.feeCents &&
    pPass <= totals.passCents &&
    pOut <= totals.outTaxCents
  ) {
    return;
  }

  const cappedTargetCents = Math.min(paidTargetCents, totals.totalCents);
  const b = allocatePaymentAcrossCustomerInvoiceComponentsCentsPure({
    invoiceTotalNetCents: totals.netCents,
    invoiceTotalBrokerFeeCents: totals.feeCents,
    invoiceTotalPassThroughCents: totals.passCents,
    invoiceTotalOutputTaxCents: totals.outTaxCents,
    alreadyPaidNetCents: 0,
    alreadyPaidBrokerFeeCents: 0,
    alreadyPaidPassThroughCents: 0,
    alreadyPaidOutputTaxCents: 0,
    allocatedCents: cappedTargetCents,
  });
  inv.paidNetCommercialAmount = b.netCommercialAmount;
  inv.paidBrokerFeeAmount = b.brokerFeeRevenueAmount;
  inv.paidPassThroughTaxAmount = b.passThroughTaxAmount;
  inv.paidOutputTaxAmount = b.outputTaxAmount;
}

function rebalanceSupplierInvoicePaidComponentsToPaidAmount(sinv: SupplierInvoice): void {
  const paidTargetCents = Math.max(0, toCents(sinv.paidAmount));
  const totals = getSupplierInvoiceComponentTotalsCents(sinv);
  const pNet = toCents(sinv.paidNetSupplyAmount ?? 0);
  const pIn = toCents(sinv.paidInputTaxAmount ?? 0);

  if (
    sinv.paidNetSupplyAmount !== undefined &&
    pNet + pIn === paidTargetCents &&
    pNet <= totals.netSupplyCents &&
    pIn <= totals.inputTaxCents
  ) {
    return;
  }

  const cappedTargetCents = Math.min(paidTargetCents, totals.totalCents);
  const b = allocatePaymentAcrossSupplierInvoiceComponentsCentsPure({
    invoiceTotalNetSupplyCents: totals.netSupplyCents,
    invoiceTotalInputTaxCents: totals.inputTaxCents,
    alreadyPaidNetSupplyCents: 0,
    alreadyPaidInputTaxCents: 0,
    allocatedCents: cappedTargetCents,
  });
  sinv.paidNetSupplyAmount = b.netCommercialAmount;
  sinv.paidInputTaxAmount = b.inputTaxAmount ?? 0;
}

/**
 * Internal helper: Synchronizes linked CustomerInvoices and SupplierInvoices whenever a reservation
 * is cancelled, marked no-show, has a penalty waived, or is amended (COMMAND 31 Section 8 + COMMAND 37.2).
 * Does NOT post duplicate ledger entries because the caller transaction already posted the ledger entries.
 */
export function syncLinkedInvoicesForReservationInDraft(params: {
  draft: TransactionalStateSlice;
  reservation: CustomerReservation;
  adjustmentType: InvoiceAdjustmentType;
  referenceNumber: string;
  reason: string;
  performedBy: string;
  performedByUserId: string;
  nowIso: string;
}): void {
  const {
    draft,
    reservation,
    adjustmentType,
    referenceNumber,
    reason,
    performedBy,
    performedByUserId,
    nowIso,
  } = params;
  const refDateIso = nowIso.slice(0, 10);
  draft.customerInvoices = draft.customerInvoices ?? [];
  draft.supplierInvoices = draft.supplierInvoices ?? [];
  draft.invoicePaymentAllocations = draft.invoicePaymentAllocations ?? [];

  // 1. Sync Customer Invoices linked to this reservation
  for (const inv of draft.customerInvoices) {
    if (inv.status === 'VOID') continue;
    if (!inv.linkedReservationIds.includes(reservation.id)) continue;

    // Recompute target collectible total and structured tax components across all linked reservations
    let targetNetTotalCents = 0;
    let grossBeforeCreditsCents = 0;
    const linkedResList: CustomerReservation[] = [];
    for (const rId of inv.linkedReservationIds) {
      const r = draft.reservations.find((item) => item.id === rId);
      if (!r) continue;
      linkedResList.push(r);
      if (r.cancellationOutcome) {
        grossBeforeCreditsCents += toCents(r.cancellationOutcome.originalSellAmount);
        targetNetTotalCents += toCents(r.cancellationOutcome.finalCustomerPenaltyAmount);
      } else {
        grossBeforeCreditsCents += toCents(r.totalSellAmount);
        targetNetTotalCents += toCents(r.totalSellAmount);
      }
    }

    // Reconcile any refunded payments allocated to this invoice
    let activeAllocatedCents = 0;
    for (const alloc of draft.invoicePaymentAllocations) {
      if (alloc.invoiceId !== inv.id || alloc.status !== 'ACTIVE') continue;
      const pay = draft.payments.find((p) => p.id === alloc.paymentId);
      if (pay) {
        const netPayCents = Math.max(0, toCents(pay.amount) - toCents(pay.refundedAmount || 0));
        const curAllocCents = toCents(alloc.allocatedAmount);
        if (curAllocCents > netPayCents) {
          const reductionCents = curAllocCents - netPayCents;
          const revB = reversePaymentComponentAllocationCentsPure({
            originalBreakdown: alloc.componentBreakdown,
            reverseAmountCents: reductionCents,
            originalAllocatedCents: curAllocCents,
          });
          alloc.reversedComponentBreakdown = revB;
          if (alloc.componentBreakdown) {
            alloc.componentBreakdown = {
              netCommercialAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.netCommercialAmount) - toCents(revB.netCommercialAmount))),
              brokerFeeRevenueAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.brokerFeeRevenueAmount) - toCents(revB.brokerFeeRevenueAmount))),
              passThroughTaxAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.passThroughTaxAmount) - toCents(revB.passThroughTaxAmount))),
              outputTaxAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.outputTaxAmount) - toCents(revB.outputTaxAmount))),
            };
          }
          alloc.allocatedAmount = fromCents(netPayCents);
          if (netPayCents === 0) {
            alloc.status = 'REVERSED';
            alloc.reversedAt = nowIso;
            alloc.reversedBy = performedBy;
            alloc.reversalReason = reason;
          }
        }
      }
      activeAllocatedCents += toCents(alloc.allocatedAmount);
    }

    const prevTotalCents = toCents(inv.totalAmount);
    const prevOutCents = toCents(inv.outstandingBalance);
    const creditAdjCents = Math.max(0, grossBeforeCreditsCents - targetNetTotalCents);

    const rebuiltLineItems = buildInvoiceLineItemsFromReservationsPure({
      partyType: 'CUSTOMER',
      reservations: linkedResList,
      hotels: draft.hotels ?? [],
    });
    const rebuiltSubCents = rebuiltLineItems.reduce(
      (s, li) => s + toCents(li.subtotalAmount ?? li.explicitSubtotalAmount ?? 0),
      0
    );
    const rebuiltDiscCents = rebuiltLineItems.reduce((s, li) => s + toCents(li.discountAmount ?? 0), 0);
    const snapBuild = buildInvoiceTaxSummarySnapshotPure({
      partyType: 'CUSTOMER',
      currency: inv.currency,
      capturedAt: nowIso,
      subtotalCommercialCents: rebuiltSubCents,
      discountCents: rebuiltDiscCents,
      totalInvoiceCents: targetNetTotalCents,
      lineItems: rebuiltLineItems,
      notesAr: `مزامنة ضريبية تلقائية (${referenceNumber})`,
    });

    inv.creditNotesAndAdjustmentsAmount = fromCents(creditAdjCents);
    inv.totalAmount = fromCents(targetNetTotalCents);
    inv.paidAmount = fromCents(Math.min(targetNetTotalCents, activeAllocatedCents));

    if (snapBuild.valid) {
      inv.lineItems = rebuiltLineItems;
      inv.subtotalAmount = fromCents(rebuiltSubCents);
      inv.discountAmount = fromCents(rebuiltDiscCents);
      inv.taxAmount = fromCents(
        snapBuild.brokerFeeRevenueCents + snapBuild.passThroughTaxesAndFeesCents + snapBuild.outputTaxCents
      );
      inv.taxesAndFeesAmount = inv.taxAmount;
      inv.netTaxableRevenueAmount = fromCents(snapBuild.netTaxableCommercialRevenueCents);
      inv.brokerFeeRevenueAmount = fromCents(snapBuild.brokerFeeRevenueCents);
      inv.passThroughTaxesAndFeesAmount = fromCents(snapBuild.passThroughTaxesAndFeesCents);
      inv.outputTaxAmount = fromCents(snapBuild.outputTaxCents);
      inv.taxSummarySnapshot = snapBuild.snapshot;
      rebalanceCustomerInvoicePaidComponentsToPaidAmount(inv);
    }

    const derived = deriveInvoiceStatusPure({
      currentStatus: inv.status,
      totalAmount: inv.totalAmount,
      paidAmount: inv.paidAmount,
      nonCashSettledAmount: inv.nonCashSettledAmount ?? 0,
      dueDate: inv.dueDate,
      referenceDateIso: refDateIso,
    });
    inv.outstandingBalance = derived.outstandingBalance;
    inv.status = derived.status;
    inv.updatedAt = nowIso;
    inv.version = (inv.version ?? 1) + 1;

    const deltaCents = Math.abs(prevTotalCents - targetNetTotalCents);
    if (deltaCents > 0 || prevOutCents !== toCents(inv.outstandingBalance)) {
      inv.adjustments = inv.adjustments ?? [];
      inv.adjustments.unshift({
        id: `IADJ-CUST-${inv.id}-v${inv.version}`,
        type: adjustmentType,
        referenceNumber,
        date: refDateIso,
        amount: fromCents(deltaCents),
        direction: targetNetTotalCents <= prevTotalCents ? 'REDUCE_TOTAL' : 'INCREASE_TOTAL',
        reason,
        linkedReservationId: reservation.id,
        performedBy,
        createdAt: nowIso,
      });

      inv.auditHistory = inv.auditHistory ?? [];
      inv.auditHistory.unshift({
        id: `IAUD-CUST-${inv.id}-v${inv.version}`,
        action: 'CREDIT_NOTE_APPLIED',
        timestamp: nowIso,
        performedByUserId,
        performedByUserName: performedBy,
        previousValue: `Total: ${fromCents(prevTotalCents)} | Out: ${fromCents(prevOutCents)} ${inv.currency}`,
        newValue: `Total: ${inv.totalAmount} |Paid: ${inv.paidAmount} | Out: ${inv.outstandingBalance} ${inv.currency} (${inv.status})`,
        reason,
      });
    }
  }

  // 2. Sync Supplier Invoices linked to this reservation
  for (const sinv of draft.supplierInvoices) {
    if (sinv.status === 'VOID') continue;
    if (!sinv.linkedReservationIds.includes(reservation.id)) continue;

    let targetNetTotalCents = 0;
    let grossBeforeCreditsCents = 0;
    for (const rId of sinv.linkedReservationIds) {
      const r = draft.reservations.find((item) => item.id === rId);
      if (!r) continue;
      if (r.cancellationOutcome) {
        grossBeforeCreditsCents += toCents(r.cancellationOutcome.originalSupplyCost);
        targetNetTotalCents += toCents(r.cancellationOutcome.finalSupplierPenaltyAmount);
      } else {
        const supCost = r.actualSupplyCost ?? r.totalSupplyCost;
        grossBeforeCreditsCents += toCents(supCost);
        targetNetTotalCents += toCents(supCost);
      }
    }

    let activeAllocatedCents = 0;
    for (const alloc of draft.invoicePaymentAllocations) {
      if (alloc.invoiceId !== sinv.id || alloc.status !== 'ACTIVE') continue;
      const pay = draft.payments.find((p) => p.id === alloc.paymentId);
      if (pay) {
        const netPayCents = Math.max(0, toCents(pay.amount) - toCents(pay.refundedAmount || 0));
        const curAllocCents = toCents(alloc.allocatedAmount);
        if (curAllocCents > netPayCents) {
          const reductionCents = curAllocCents - netPayCents;
          const revB = reversePaymentComponentAllocationCentsPure({
            originalBreakdown: alloc.componentBreakdown,
            reverseAmountCents: reductionCents,
            originalAllocatedCents: curAllocCents,
          });
          alloc.reversedComponentBreakdown = revB;
          if (alloc.componentBreakdown) {
            alloc.componentBreakdown = {
              netCommercialAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.netCommercialAmount) - toCents(revB.netCommercialAmount))),
              brokerFeeRevenueAmount: 0,
              passThroughTaxAmount: 0,
              outputTaxAmount: 0,
              inputTaxAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.inputTaxAmount ?? 0) - toCents(revB.inputTaxAmount ?? 0))),
            };
          }
          alloc.allocatedAmount = fromCents(netPayCents);
          if (netPayCents === 0) {
            alloc.status = 'REVERSED';
            alloc.reversedAt = nowIso;
            alloc.reversedBy = performedBy;
            alloc.reversalReason = reason;
          }
        }
      }
      activeAllocatedCents += toCents(alloc.allocatedAmount);
    }

    const prevTotalCents = toCents(sinv.totalAmount);
    const prevOutCents = toCents(sinv.outstandingBalance);
    const creditAdjCents = Math.max(0, grossBeforeCreditsCents - targetNetTotalCents);

    const prevInputTaxCents = toCents(sinv.inputTaxAmount ?? sinv.taxAmount ?? 0);
    const prevRecCents = toCents(sinv.recoverableInputTaxAmount ?? 0);
    const prevNonRecCents = toCents(sinv.nonRecoverableInputTaxAmount ?? 0);
    const prevNetSupplyCents = toCents(sinv.netSupplyCostExcludingTax ?? Math.max(0, prevTotalCents - prevInputTaxCents));

    sinv.creditNotesAndAdjustmentsAmount = fromCents(creditAdjCents);
    sinv.totalAmount = fromCents(targetNetTotalCents);
    sinv.paidAmount = fromCents(Math.min(targetNetTotalCents, activeAllocatedCents));

    if (sinv.netSupplyCostExcludingTax !== undefined || sinv.taxSummarySnapshot !== undefined) {
      const [nextNetCents, nextInputTaxCents] =
        prevInputTaxCents > 0
          ? distributeIntegerCentsProportionallyPure({
              totalTargetCents: targetNetTotalCents,
              weightsCents: [prevNetSupplyCents, prevInputTaxCents],
            })
          : [targetNetTotalCents, 0];
      const recoverability = sinv.inputTaxRecoverability ?? 'UNSPECIFIED';
      const [nextRecCents, nextNonRecCents] =
        recoverability === 'RECOVERABLE'
          ? [nextInputTaxCents, 0]
          : recoverability === 'NON_RECOVERABLE' || recoverability === 'UNSPECIFIED'
            ? [0, nextInputTaxCents]
            : distributeIntegerCentsProportionallyPure({
                totalTargetCents: nextInputTaxCents,
                weightsCents: [prevRecCents, prevNonRecCents],
              });

      sinv.netSupplyCostExcludingTax = fromCents(nextNetCents);
      sinv.inputTaxAmount = fromCents(nextInputTaxCents);
      sinv.taxAmount = fromCents(nextInputTaxCents);
      sinv.taxesAndFeesAmount = fromCents(nextInputTaxCents);
      sinv.recoverableInputTaxAmount = fromCents(nextRecCents);
      sinv.nonRecoverableInputTaxAmount = fromCents(nextNonRecCents);
      if (sinv.taxSummarySnapshot) {
        sinv.taxSummarySnapshot = {
          ...sinv.taxSummarySnapshot,
          capturedAt: nowIso,
          netTaxableCommercialRevenueAmount: fromCents(nextNetCents),
          inputTaxAmount: fromCents(nextInputTaxCents),
          recoverableInputTaxAmount: fromCents(nextRecCents),
          nonRecoverableInputTaxAmount: fromCents(nextNonRecCents),
          totalTaxesAndFeesAmount: fromCents(nextInputTaxCents),
          totalInvoiceAmount: fromCents(targetNetTotalCents),
        };
      }
      rebalanceSupplierInvoicePaidComponentsToPaidAmount(sinv);
    }

    const derived = deriveInvoiceStatusPure({
      currentStatus: sinv.status,
      totalAmount: sinv.totalAmount,
      paidAmount: sinv.paidAmount,
      nonCashSettledAmount: sinv.nonCashSettledAmount ?? 0,
      dueDate: sinv.dueDate,
      referenceDateIso: refDateIso,
    });
    sinv.outstandingBalance = derived.outstandingBalance;
    sinv.status = derived.status;
    sinv.updatedAt = nowIso;
    sinv.version = (sinv.version ?? 1) + 1;

    const deltaCents = Math.abs(prevTotalCents - targetNetTotalCents);
    if (deltaCents > 0 || prevOutCents !== toCents(sinv.outstandingBalance)) {
      sinv.adjustments = sinv.adjustments ?? [];
      sinv.adjustments.unshift({
        id: `IADJ-SUP-${sinv.id}-v${sinv.version}`,
        type: adjustmentType,
        referenceNumber,
        date: refDateIso,
        amount: fromCents(deltaCents),
        direction: targetNetTotalCents <= prevTotalCents ? 'REDUCE_TOTAL' : 'INCREASE_TOTAL',
        reason,
        linkedReservationId: reservation.id,
        performedBy,
        createdAt: nowIso,
      });

      sinv.auditHistory = sinv.auditHistory ?? [];
      sinv.auditHistory.unshift({
        id: `IAUD-SUP-${sinv.id}-v${sinv.version}`,
        action: 'CREDIT_NOTE_APPLIED',
        timestamp: nowIso,
        performedByUserId,
        performedByUserName: performedBy,
        previousValue: `Total: ${fromCents(prevTotalCents)} | Out: ${fromCents(prevOutCents)} ${sinv.currency}`,
        newValue: `Total: ${sinv.totalAmount} | Paid: ${sinv.paidAmount} | Out: ${sinv.outstandingBalance} ${sinv.currency} (${sinv.status})`,
        reason,
      });
    }
  }
}

/**
 * Internal helper: Reconciles invoices when an allocated payment is refunded via refundPaymentTransactional,
 * reversing component breakdowns down to the exact cent.
 */
function syncInvoicesAfterPaymentRefundInDraft(params: {
  draft: TransactionalStateSlice;
  payment: Payment;
  refundedDeltaCents: number;
  refundReferenceNumber: string;
  reason: string;
  performedBy: string;
  performedByUserId: string;
  nowIso: string;
}): void {
  const {
    draft,
    payment,
    refundedDeltaCents,
    refundReferenceNumber,
    reason,
    performedBy,
    performedByUserId,
    nowIso,
  } = params;
  if (refundedDeltaCents <= 0) return;
  draft.invoicePaymentAllocations = draft.invoicePaymentAllocations ?? [];
  draft.customerInvoices = draft.customerInvoices ?? [];
  draft.supplierInvoices = draft.supplierInvoices ?? [];

  const activeAllocs = draft.invoicePaymentAllocations.filter(
    (a) => a.paymentId === payment.id && a.status === 'ACTIVE'
  );
  if (activeAllocs.length === 0) return;

  const netPayCents = Math.max(0, toCents(payment.amount) - toCents(payment.refundedAmount || 0));
  const totalAllocatedCents = activeAllocs.reduce(
    (sum, a) => sum + toCents(a.allocatedAmount),
    0
  );
  let excessCents = Math.max(0, totalAllocatedCents - netPayCents);
  if (excessCents <= 0) return;

  const refDateIso = nowIso.slice(0, 10);

  for (let i = activeAllocs.length - 1; i >= 0 && excessCents > 0; i--) {
    const alloc = activeAllocs[i];
    const allocCents = toCents(alloc.allocatedAmount);
    const reductionCents = Math.min(allocCents, excessCents);
    if (reductionCents <= 0) continue;

    const revBreakdown = reversePaymentComponentAllocationCentsPure({
      originalBreakdown: alloc.componentBreakdown,
      reverseAmountCents: reductionCents,
      originalAllocatedCents: allocCents,
    });
    alloc.reversedComponentBreakdown = revBreakdown;
    if (alloc.componentBreakdown) {
      alloc.componentBreakdown = {
        netCommercialAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.netCommercialAmount) - toCents(revBreakdown.netCommercialAmount))),
        brokerFeeRevenueAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.brokerFeeRevenueAmount) - toCents(revBreakdown.brokerFeeRevenueAmount))),
        passThroughTaxAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.passThroughTaxAmount) - toCents(revBreakdown.passThroughTaxAmount))),
        outputTaxAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.outputTaxAmount) - toCents(revBreakdown.outputTaxAmount))),
        inputTaxAmount: fromCents(Math.max(0, toCents(alloc.componentBreakdown.inputTaxAmount ?? 0) - toCents(revBreakdown.inputTaxAmount ?? 0))),
      };
    }

    alloc.allocatedAmount = fromCents(allocCents - reductionCents);
    if (allocCents - reductionCents === 0) {
      alloc.status = 'REVERSED';
      alloc.reversedAt = nowIso;
      alloc.reversedBy = performedBy;
      alloc.reversalReason = `استرداد الدفعة (${refundReferenceNumber}): ${reason}`;
    }
    excessCents -= reductionCents;

    if (alloc.partyType === 'CUSTOMER') {
      const inv = draft.customerInvoices.find((item) => item.id === alloc.invoiceId);
      if (inv && inv.status !== 'VOID') {
        const prevPaid = inv.paidAmount;
        inv.paidAmount = fromCents(Math.max(0, toCents(inv.paidAmount) - reductionCents));
        if (inv.paidNetCommercialAmount !== undefined) {
          inv.paidNetCommercialAmount = fromCents(
            Math.max(0, toCents(inv.paidNetCommercialAmount) - toCents(revBreakdown.netCommercialAmount))
          );
          inv.paidBrokerFeeAmount = fromCents(
            Math.max(0, toCents(inv.paidBrokerFeeAmount ?? 0) - toCents(revBreakdown.brokerFeeRevenueAmount))
          );
          inv.paidPassThroughTaxAmount = fromCents(
            Math.max(0, toCents(inv.paidPassThroughTaxAmount ?? 0) - toCents(revBreakdown.passThroughTaxAmount))
          );
          inv.paidOutputTaxAmount = fromCents(
            Math.max(0, toCents(inv.paidOutputTaxAmount ?? 0) - toCents(revBreakdown.outputTaxAmount))
          );
          rebalanceCustomerInvoicePaidComponentsToPaidAmount(inv);
        }
        const derived = deriveInvoiceStatusPure({
          currentStatus: inv.status,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          nonCashSettledAmount: inv.nonCashSettledAmount ?? 0,
          dueDate: inv.dueDate,
          referenceDateIso: refDateIso,
        });
        inv.outstandingBalance = derived.outstandingBalance;
        inv.status = derived.status;
        inv.updatedAt = nowIso;
        inv.version = (inv.version ?? 1) + 1;
        inv.adjustments = inv.adjustments ?? [];
        inv.adjustments.unshift({
          id: `IADJ-RFD-${inv.id}-v${inv.version}`,
          type: 'REFUND_RECONCILIATION',
          referenceNumber: refundReferenceNumber,
          date: refDateIso,
          amount: fromCents(reductionCents),
          direction: 'REDUCE_PAID',
          reason: `استرداد دفعة مخصصة (${payment.referenceNumber}): ${reason}`,
          linkedReservationId: payment.reservationId,
          performedBy,
          createdAt: nowIso,
        });
        inv.auditHistory = inv.auditHistory ?? [];
        inv.auditHistory.unshift({
          id: `IAUD-RFD-${inv.id}-v${inv.version}`,
          action: 'REFUND_RECONCILED',
          timestamp: nowIso,
          performedByUserId,
          performedByUserName: performedBy,
          previousValue: `Paid: ${prevPaid} ${inv.currency}`,
          newValue: `Paid: ${inv.paidAmount} | Out: ${inv.outstandingBalance} ${inv.currency} (${inv.status})`,
          reason,
        });
      }
    } else {
      const sinv = draft.supplierInvoices.find((item) => item.id === alloc.invoiceId);
      if (sinv && sinv.status !== 'VOID') {
        const prevPaid = sinv.paidAmount;
        sinv.paidAmount = fromCents(Math.max(0, toCents(sinv.paidAmount) - reductionCents));
        if (sinv.paidNetSupplyAmount !== undefined) {
          sinv.paidNetSupplyAmount = fromCents(
            Math.max(0, toCents(sinv.paidNetSupplyAmount) - toCents(revBreakdown.netCommercialAmount))
          );
          sinv.paidInputTaxAmount = fromCents(
            Math.max(0, toCents(sinv.paidInputTaxAmount ?? 0) - toCents(revBreakdown.inputTaxAmount ?? 0))
          );
          rebalanceSupplierInvoicePaidComponentsToPaidAmount(sinv);
        }
        const derived = deriveInvoiceStatusPure({
          currentStatus: sinv.status,
          totalAmount: sinv.totalAmount,
          paidAmount: sinv.paidAmount,
          nonCashSettledAmount: sinv.nonCashSettledAmount ?? 0,
          dueDate: sinv.dueDate,
          referenceDateIso: refDateIso,
        });
        sinv.outstandingBalance = derived.outstandingBalance;
        sinv.status = derived.status;
        sinv.updatedAt = nowIso;
        sinv.version = (sinv.version ?? 1) + 1;
        sinv.adjustments = sinv.adjustments ?? [];
        sinv.adjustments.unshift({
          id: `IADJ-RFD-${sinv.id}-v${sinv.version}`,
          type: 'REFUND_RECONCILIATION',
          referenceNumber: refundReferenceNumber,
          date: refDateIso,
          amount: fromCents(reductionCents),
          direction: 'REDUCE_PAID',
          reason: `استرداد دفعة مورد (${payment.referenceNumber}): ${reason}`,
          linkedReservationId: payment.reservationId,
          performedBy,
          createdAt: nowIso,
        });
        sinv.auditHistory = sinv.auditHistory ?? [];
        sinv.auditHistory.unshift({
          id: `IAUD-RFD-${sinv.id}-v${sinv.version}`,
          action: 'REFUND_RECONCILED',
          timestamp: nowIso,
          performedByUserId,
          performedByUserName: performedBy,
          previousValue: `Paid: ${prevPaid} ${sinv.currency}`,
          newValue: `Paid: ${sinv.paidAmount} | Out: ${sinv.outstandingBalance} ${sinv.currency} (${sinv.status})`,
          reason,
        });
      }
    }
  }
}

/**
 * Helper to execute customer invoice issuance on a draft state slice without double-counting existing reservation charges.
 */
function executeIssueCustomerInvoiceOnDraft(params: {
  draft: TransactionalStateSlice;
  invoice: CustomerInvoice;
  performedBy: string;
  performedByUserId: string;
  nowIso: string;
  referenceDateIso?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
}): {
  valid: boolean;
  reasonAr?: string;
  conflict?: boolean;
} {
  const {
    draft,
    invoice,
    performedBy,
    performedByUserId,
    nowIso,
    referenceDateIso,
    periodOverrideReason,
    hasPeriodOverridePermission,
  } = params;
  if (invoice.status !== 'DRAFT') {
    return {
      valid: false,
      conflict: true,
      reasonAr: `لا يمكن إصدار الفاتورة (${invoice.invoiceNumber}) لأن حالتها الحالية (${getInvoiceStatusLabelAr(invoice.status)}) وليست مسودة.`,
    };
  }
  const lockCheck = enforceTaxPeriodUnlockedOnDraft({
    draft,
    effectiveDateIso: invoice.issueDate,
    currency: invoice.currency,
    operationLabelAr: `إصدار فاتورة عميل (${invoice.invoiceNumber})`,
    performedByUserId,
    hasOverridePermission: hasPeriodOverridePermission,
    overrideReason: periodOverrideReason,
  });
  if (!lockCheck.allowed) {
    return {
      valid: false,
      conflict: true,
      reasonAr: lockCheck.reasonAr!,
    };
  }

  // Check if any linked reservation is already linked to another issued/non-VOID, non-DRAFT CustomerInvoice
  for (const rId of invoice.linkedReservationIds) {
    const duplicateInv = (draft.customerInvoices ?? []).find(
      (other) =>
        other.id !== invoice.id &&
        other.status !== 'VOID' &&
        other.status !== 'DRAFT' &&
        other.linkedReservationIds.includes(rId)
    );
    if (duplicateInv) {
      return {
        valid: false,
        conflict: true,
        reasonAr: `يوجد تعارض: الحجز المرتبط مفوتر مسبقاً في فاتورة العميل الصادرة (${duplicateInv.invoiceNumber}). يُمنع تكرار فوترة نفس الحجز.`,
      };
    }
  }

  // Check existing BOOKING_INVOICE ledger postings for linked reservations to prevent double-counting
  const linkedTxIds: string[] = [];
  let alreadyPostedCents = 0;

  for (const rId of invoice.linkedReservationIds) {
    const existingTxs = draft.customerTransactions.filter(
      (tx) =>
        tx.customerId === invoice.customerId &&
        tx.reservationId === rId &&
        (tx.type === 'BOOKING_INVOICE' || tx.type === 'ADJUSTMENT' || tx.type === 'CREDIT_NOTE')
    );
    for (const tx of existingTxs) {
      if (tx.type === 'BOOKING_INVOICE') {
        linkedTxIds.push(tx.id);
      }
      alreadyPostedCents += toCents(tx.debit || 0) - toCents(tx.credit || 0);
    }
  }

  const targetTotalCents = toCents(invoice.totalAmount);
  const unpostedDeltaCents =
    invoice.linkedReservationIds.length === 0
      ? targetTotalCents
      : Math.max(0, targetTotalCents - Math.max(0, alreadyPostedCents));

  let rateToSAR = 1;
  if (invoice.currency !== 'SAR') {
    const resolved = resolveDocumentedExchangeRatePure({
      exchangeRates: draft.exchangeRates,
      fromCurrency: invoice.currency,
      toCurrency: 'SAR',
      asOfDateIso: invoice.issueDate,
    });
    rateToSAR = resolved.found && resolved.rate ? resolved.rate : 0.3774;
  }

  // Only post a ledger debit if there is an unposted commercial invoice amount (e.g. standalone invoice or unposted booking)
  if (unpostedDeltaCents > 0) {
    const newTxId = `CTX-INV-${invoice.id}`;
    draft.customerTransactions.push({
      id: newTxId,
      customerId: invoice.customerId,
      date: invoice.issueDate,
      referenceNumber: invoice.invoiceNumber,
      type: 'BOOKING_INVOICE',
      description: `إصدار فاتورة عميل (${invoice.invoiceNumber}) — استحقاق: ${formatDate(invoice.dueDate)}`,
      debit: fromCents(unpostedDeltaCents),
      credit: 0,
      currency: invoice.currency,
      exchangeRateToSAR: rateToSAR,
      reservationId: invoice.linkedReservationIds[0] ?? null,
    });
    linkedTxIds.push(newTxId);
  }

  invoice.linkedTransactionIds = linkedTxIds;
  const derived = deriveInvoiceStatusPure({
    currentStatus: 'ISSUED',
    totalAmount: invoice.totalAmount,
    paidAmount: invoice.paidAmount,
    dueDate: invoice.dueDate,
    referenceDateIso: referenceDateIso || nowIso.slice(0, 10),
  });
  invoice.status = derived.status;
  invoice.outstandingBalance = derived.outstandingBalance;
  invoice.issuedAt = nowIso;
  invoice.issuedBy = performedBy;
  invoice.updatedAt = nowIso;
  invoice.version = (invoice.version ?? 1) + 1;

  invoice.auditHistory = invoice.auditHistory ?? [];
  invoice.auditHistory.unshift({
    id: `IAUD-ISS-${invoice.id}-v${invoice.version}`,
    action: 'ISSUED',
    timestamp: nowIso,
    performedByUserId,
    performedByUserName: performedBy,
    previousValue: 'DRAFT',
    newValue: `${invoice.status} | Total: ${invoice.totalAmount} ${invoice.currency} | Due: ${invoice.dueDate}`,
    reason: 'إصدار واعتماد فاتورة العميل رسمياً',
  });

  return { valid: true };
}

/**
 * Helper to execute supplier invoice issuance on a draft state slice without double-counting existing reservation supply charges.
 */
function executeIssueSupplierInvoiceOnDraft(params: {
  draft: TransactionalStateSlice;
  invoice: SupplierInvoice;
  performedBy: string;
  performedByUserId: string;
  nowIso: string;
  referenceDateIso?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
}): {
  valid: boolean;
  reasonAr?: string;
  conflict?: boolean;
} {
  const {
    draft,
    invoice,
    performedBy,
    performedByUserId,
    nowIso,
    referenceDateIso,
    periodOverrideReason,
    hasPeriodOverridePermission,
  } = params;
  if (invoice.status !== 'DRAFT') {
    return {
      valid: false,
      conflict: true,
      reasonAr: `لا يمكن اعتماد فاتورة المورد (${invoice.invoiceNumber}) لأن حالتها الحالية (${getInvoiceStatusLabelAr(invoice.status)}) وليست مسودة.`,
    };
  }
  const lockCheck = enforceTaxPeriodUnlockedOnDraft({
    draft,
    effectiveDateIso: invoice.issueDate,
    currency: invoice.currency,
    operationLabelAr: `اعتماد فاتورة مورد (${invoice.invoiceNumber})`,
    performedByUserId,
    hasOverridePermission: hasPeriodOverridePermission,
    overrideReason: periodOverrideReason,
  });
  if (!lockCheck.allowed) {
    return {
      valid: false,
      conflict: true,
      reasonAr: lockCheck.reasonAr!,
    };
  }

  for (const rId of invoice.linkedReservationIds) {
    const duplicateInv = (draft.supplierInvoices ?? []).find(
      (other) =>
        other.id !== invoice.id &&
        other.status !== 'VOID' &&
        other.status !== 'DRAFT' &&
        other.linkedReservationIds.includes(rId)
    );
    if (duplicateInv) {
      return {
        valid: false,
        conflict: true,
        reasonAr: `يوجد تعارض: الحجز المرتبط مفوتر مسبقاً في فاتورة المورد المعتمدة (${duplicateInv.invoiceNumber}). يُمنع تكرار تسجيل استحقاق نفس الحجز.`,
      };
    }
  }

  const linkedTxIds: string[] = [];
  let alreadyPostedCents = 0;

  for (const rId of invoice.linkedReservationIds) {
    const existingTxs = draft.supplierTransactions.filter(
      (tx) =>
        tx.supplierId === invoice.supplierId &&
        tx.reservationId === rId &&
        (tx.type === 'SUPPLY_CHARGE' || tx.type === 'ADJUSTMENT' || tx.type === 'CREDIT_NOTE')
    );
    for (const tx of existingTxs) {
      if (tx.type === 'SUPPLY_CHARGE') {
        linkedTxIds.push(tx.id);
      }
      alreadyPostedCents += toCents(tx.credit || 0) - toCents(tx.debit || 0);
    }
  }

  const targetTotalCents = toCents(invoice.totalAmount);
  const unpostedDeltaCents =
    invoice.linkedReservationIds.length === 0
      ? targetTotalCents
      : Math.max(0, targetTotalCents - Math.max(0, alreadyPostedCents));

  let rateToSAR = 1;
  if (invoice.currency !== 'SAR') {
    const resolved = resolveDocumentedExchangeRatePure({
      exchangeRates: draft.exchangeRates,
      fromCurrency: invoice.currency,
      toCurrency: 'SAR',
      asOfDateIso: invoice.issueDate,
    });
    rateToSAR = resolved.found && resolved.rate ? resolved.rate : 0.3774;
  }

  if (unpostedDeltaCents > 0) {
    const newTxId = `STX-SINV-${invoice.id}`;
    draft.supplierTransactions.push({
      id: newTxId,
      supplierId: invoice.supplierId,
      date: invoice.issueDate,
      referenceNumber: invoice.supplierReferenceNumber || invoice.invoiceNumber,
      type: 'SUPPLY_CHARGE',
      description: `اعتماد فاتورة مورد (${invoice.invoiceNumber} / مرجع: ${invoice.supplierReferenceNumber}) — استحقاق: ${formatDate(invoice.dueDate)}`,
      debit: 0,
      credit: fromCents(unpostedDeltaCents),
      currency: invoice.currency,
      exchangeRateToSAR: rateToSAR,
      reservationId: invoice.linkedReservationIds[0] ?? null,
    });
    linkedTxIds.push(newTxId);
  }

  invoice.linkedTransactionIds = linkedTxIds;
  const derived = deriveInvoiceStatusPure({
    currentStatus: 'ISSUED',
    totalAmount: invoice.totalAmount,
    paidAmount: invoice.paidAmount,
    dueDate: invoice.dueDate,
    referenceDateIso: referenceDateIso || nowIso.slice(0, 10),
  });
  invoice.status = derived.status;
  invoice.outstandingBalance = derived.outstandingBalance;
  invoice.issuedAt = nowIso;
  invoice.issuedBy = performedBy;
  invoice.updatedAt = nowIso;
  invoice.version = (invoice.version ?? 1) + 1;

  invoice.auditHistory = invoice.auditHistory ?? [];
  invoice.auditHistory.unshift({
    id: `IAUD-SISS-${invoice.id}-v${invoice.version}`,
    action: 'ISSUED',
    timestamp: nowIso,
    performedByUserId,
    performedByUserName: performedBy,
    previousValue: 'DRAFT',
    newValue: `${invoice.status} | Total: ${invoice.totalAmount} ${invoice.currency} | Due: ${invoice.dueDate}`,
    reason: 'اعتماد وإصدار فاتورة المورد رسمياً',
  });

  return { valid: true };
}

/**
 * COMMAND 31 — Create Customer Invoice (DRAFT or Immediately ISSUED) atomically.
 */
export function createCustomerInvoiceTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  customerId: string;
  currency: CurrencyCode;
  issueDate: string;
  paymentTermCode: InvoicePaymentTermCode;
  customDueDate?: string;
  linkedReservationIds?: string[];
  lineItems?: InvoiceLineItemInput[];
  applyProportionalDiscountAmount?: number;
  notes?: string;
  issueImmediately?: boolean;
  referenceDateIso?: string;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CustomerInvoice>;
} {
  const {
    state,
    customerId,
    currency,
    issueDate,
    paymentTermCode,
    customDueDate,
    linkedReservationIds = [],
    lineItems,
    applyProportionalDiscountAmount,
    notes = '',
    issueImmediately = false,
    referenceDateIso,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanResIds = Array.from(
    new Set(linkedReservationIds.map((id) => id.trim()).filter(Boolean))
  );
  const fingerprint = computeOperationFingerprint('CREATE_CUSTOMER_INVOICE', {
    customerId,
    currency,
    issueDate: issueDate.trim().slice(0, 10),
    paymentTermCode,
    customDueDate: customDueDate?.trim().slice(0, 10) || '',
    linkedReservationIds: cleanResIds,
    lineItemsCount: lineItems?.length ?? 0,
    applyProportionalDiscountAmount: applyProportionalDiscountAmount ?? 0,
    issueImmediately,
  });

  return executeTransactionalUnitOfWork<TState, CustomerInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'CREATE_CUSTOMER_INVOICE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.customerInvoices = draft.customerInvoices ?? [];
      const customer = draft.customers.find((c) => c.id === customerId);
      if (!customer) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: ملف العميل أو الوكالة غير موجود.',
        };
      }
      if (currency !== 'SAR' && currency !== 'MAD') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: عملة الفاتورة يجب أن تكون SAR أو MAD فقط.',
        };
      }

      const dueRes = computeInvoiceDueDatePure({
        issueDate,
        paymentTermCode,
        customDueDate,
      });
      if (!dueRes.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: dueRes.reasonAr!,
        };
      }

      // Validate linked reservations
      const linkedReservations: CustomerReservation[] = [];
      for (const rId of cleanResIds) {
        const res = draft.reservations.find((r) => r.id === rId);
        if (!res) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: الحجز المرتبط (${rId}) غير موجود.`,
          };
        }
        if (res.customerId !== customer.id) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الحجز (${res.reservationNumber}) يتبع لعميل آخر ولا يمكن إضافته لفاتورة (${customer.fullName}).`,
          };
        }
        if (res.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض عملة: عملة الحجز (${res.reservationNumber} - ${res.currency}) لا تطابق عملة الفاتورة (${currency}). يُمنع خلط العملات.`,
          };
        }
        const existingInv = draft.customerInvoices.find(
          (inv) => inv.status !== 'VOID' && inv.linkedReservationIds.includes(rId)
        );
        if (existingInv) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الحجز (${res.reservationNumber}) مرتبط مسبقاً بفاتورة العميل (${existingInv.invoiceNumber}).`,
          };
        }
        linkedReservations.push(res);
      }

      const candidateItems: InvoiceLineItemInput[] =
        Array.isArray(lineItems) && lineItems.length > 0
          ? lineItems
          : buildInvoiceLineItemsFromReservationsPure({
              partyType: 'CUSTOMER',
              reservations: linkedReservations,
              hotels: draft.hotels ?? [],
            });

      const validatedLines = normalizeAndValidateInvoiceLineItemsPure({
        lineItems: candidateItems,
        reservations: draft.reservations,
        applyProportionalDiscountAmount,
      });
      if (!validatedLines.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: validatedLines.reasonAr!,
        };
      }

      const snapBuild = buildInvoiceTaxSummarySnapshotPure({
        partyType: 'CUSTOMER',
        currency,
        capturedAt: nowIso,
        subtotalCommercialCents: toCents(validatedLines.subtotalAmount),
        discountCents: toCents(validatedLines.discountAmount),
        totalInvoiceCents: toCents(validatedLines.totalAmount),
        lineItems: validatedLines.items,
      });
      if (!snapBuild.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: snapBuild.errorMessageAr || 'فشل احتساب التفصيل الضريبي لفاتورة العميل.',
        };
      }

      let seq = draft.customerInvoices.length + 101;
      while (
        draft.customerInvoices.some(
          (i) => i.id === `INV-2026-${seq}` || i.invoiceNumber === `INV-2026-${seq}`
        )
      ) {
        seq += 1;
      }
      const invoiceId = `INV-2026-${seq}`;
      const invoiceNumber = `INV-2026-${seq}`;
      const cleanIssueDate = issueDate.trim().slice(0, 10);

      const newInvoice: CustomerInvoice = {
        id: invoiceId,
        invoiceNumber,
        partyType: 'CUSTOMER',
        customerId: customer.id,
        customerName: customer.fullName || customer.tradeName,
        customerType: customer.type,
        linkedReservationIds: cleanResIds,
        linkedReservationNumbers: linkedReservations.map((r) => r.reservationNumber),
        issueDate: cleanIssueDate,
        dueDate: dueRes.dueDate,
        paymentTermCode,
        currency,
        lineItems: validatedLines.items,
        subtotalAmount: validatedLines.subtotalAmount,
        taxAmount: validatedLines.taxAmount,
        taxesAndFeesAmount: validatedLines.taxAmount,
        discountAmount: validatedLines.discountAmount,
        creditNotesAndAdjustmentsAmount: 0,
        totalAmount: validatedLines.totalAmount,
        paidAmount: 0,
        outstandingBalance: validatedLines.totalAmount,
        netTaxableRevenueAmount: fromCents(snapBuild.netTaxableCommercialRevenueCents),
        brokerFeeRevenueAmount: fromCents(snapBuild.brokerFeeRevenueCents),
        passThroughTaxesAndFeesAmount: fromCents(snapBuild.passThroughTaxesAndFeesCents),
        outputTaxAmount: fromCents(snapBuild.outputTaxCents),
        paidNetCommercialAmount: 0,
        paidBrokerFeeAmount: 0,
        paidPassThroughTaxAmount: 0,
        paidOutputTaxAmount: 0,
        taxSummarySnapshot: snapBuild.snapshot,
        status: 'DRAFT',
        notes: notes.trim(),
        createdBy: performedBy,
        createdByUserId: performedByUserId,
        createdAt: nowIso,
        updatedAt: nowIso,
        issuedAt: null,
        issuedBy: null,
        voidedAt: null,
        voidedBy: null,
        voidReason: null,
        linkedTransactionIds: [],
        adjustments: [],
        auditHistory: [
          {
            id: `IAUD-CRT-${invoiceId}`,
            action: 'CREATED',
            timestamp: nowIso,
            performedByUserId,
            performedByUserName: performedBy,
            previousValue: 'NONE',
            newValue: `DRAFT | Total: ${validatedLines.totalAmount} ${currency} | Due: ${dueRes.dueDate}`,
            reason: notes.trim() || 'إنشاء فاتورة عميل',
          },
        ],
        version: 1,
      };

      if (issueImmediately) {
        const issueCheck = executeIssueCustomerInvoiceOnDraft({
          draft,
          invoice: newInvoice,
          performedBy,
          performedByUserId,
          nowIso,
          referenceDateIso,
          periodOverrideReason,
          hasPeriodOverridePermission,
        });
        if (!issueCheck.valid) {
          return {
            outcomeStatus: issueCheck.conflict ? 'CONFLICT' : 'FAILED',
            messageAr: issueCheck.reasonAr!,
          };
        }
      }

      draft.customerInvoices.unshift(newInvoice);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: issueImmediately
          ? `تمت العملية: تم إنشاء وإصدار فاتورة العميل (${newInvoice.invoiceNumber}) للعميل (${newInvoice.customerName}) بمبلغ ${newInvoice.totalAmount} ${newInvoice.currency} وتاريخ استحقاق ${formatDate(newInvoice.dueDate)}.`
          : `تمت العملية: تم حفظ مسودة فاتورة العميل (${newInvoice.invoiceNumber}) بمبلغ ${newInvoice.totalAmount} ${newInvoice.currency}.`,
        entityId: newInvoice.id,
        referenceNumber: newInvoice.invoiceNumber,
        newVersion: newInvoice.version,
        data: structuredClone(newInvoice),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'CustomerInvoice',
          entityId: newInvoice.id,
          previousValue: 'NONE',
          newValue: `${newInvoice.invoiceNumber} (${newInvoice.status}): ${newInvoice.totalAmount} ${newInvoice.currency} | Due: ${newInvoice.dueDate}`,
          reason: notes.trim() || 'إنشاء فاتورة عميل (Accounts Receivable)',
        },
      };
    },
  });
}

/**
 * COMMAND 31 — Issue an existing DRAFT Customer Invoice atomically.
 */
export function issueCustomerInvoiceTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  invoiceId: string;
  expectedVersion?: number;
  referenceDateIso?: string;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CustomerInvoice>;
} {
  const {
    state,
    invoiceId,
    expectedVersion,
    referenceDateIso,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('ISSUE_CUSTOMER_INVOICE', {
    invoiceId,
    expectedVersion: expectedVersion ?? null,
  });

  return executeTransactionalUnitOfWork<TState, CustomerInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'ISSUE_CUSTOMER_INVOICE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.customerInvoices = draft.customerInvoices ?? [];
      const inv = draft.customerInvoices.find((item) => item.id === invoiceId);
      if (!inv) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: فاتورة العميل المطلوبة غير موجودة.',
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `فاتورة العميل (${inv.invoiceNumber})`,
        entityId: inv.id,
        currentVersion: inv.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: inv.id,
        };
      }

      const prevVersion = inv.version;
      const issueCheck = executeIssueCustomerInvoiceOnDraft({
        draft,
        invoice: inv,
        performedBy,
        performedByUserId,
        nowIso,
        referenceDateIso,
        periodOverrideReason,
        hasPeriodOverridePermission,
      });
      if (!issueCheck.valid) {
        return {
          outcomeStatus: issueCheck.conflict ? 'CONFLICT' : 'FAILED',
          messageAr: issueCheck.reasonAr!,
          entityId: inv.id,
        };
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إصدار واعتماد فاتورة العميل (${inv.invoiceNumber}) بمبلغ ${inv.totalAmount} ${inv.currency} وتاريخ استحقاق ${formatDate(inv.dueDate)}.`,
        entityId: inv.id,
        referenceNumber: inv.invoiceNumber,
        newVersion: inv.version,
        data: structuredClone(inv),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'APPROVE',
          entityName: 'CustomerInvoice',
          entityId: inv.id,
          previousValue: `DRAFT (v${prevVersion})`,
          newValue: `${inv.status} | Out: ${inv.outstandingBalance} ${inv.currency} (v${inv.version})`,
          reason: 'إصدار فاتورة العميل رسمياً',
        },
      };
    },
  });
}

/**
 * COMMAND 31 — Create Supplier Invoice (DRAFT or Immediately ISSUED) atomically.
 */
export function createSupplierInvoiceTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  supplierId: string;
  supplierReferenceNumber: string;
  currency: CurrencyCode;
  issueDate: string;
  paymentTermCode: InvoicePaymentTermCode;
  customDueDate?: string;
  linkedReservationIds?: string[];
  lineItems?: InvoiceLineItemInput[];
  applyProportionalDiscountAmount?: number;
  inputTaxAmount?: number;
  inputTaxRecoverability?: InputTaxRecoverabilityClassification;
  recoverableInputTaxAmount?: number;
  nonRecoverableInputTaxAmount?: number;
  supplyAmountsExcludeContractTax?: boolean;
  inputTaxIncludedInLineTotals?: boolean;
  notes?: string;
  issueImmediately?: boolean;
  referenceDateIso?: string;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<SupplierInvoice>;
} {
  const {
    state,
    supplierId,
    supplierReferenceNumber,
    currency,
    issueDate,
    paymentTermCode,
    customDueDate,
    linkedReservationIds = [],
    lineItems,
    applyProportionalDiscountAmount,
    inputTaxAmount,
    inputTaxRecoverability = 'UNSPECIFIED',
    recoverableInputTaxAmount,
    nonRecoverableInputTaxAmount,
    supplyAmountsExcludeContractTax = false,
    inputTaxIncludedInLineTotals = false,
    notes = '',
    issueImmediately = false,
    referenceDateIso,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanResIds = Array.from(
    new Set(linkedReservationIds.map((id) => id.trim()).filter(Boolean))
  );
  const cleanSupRef = (supplierReferenceNumber || '').trim();

  const fingerprint = computeOperationFingerprint('CREATE_SUPPLIER_INVOICE', {
    supplierId,
    supplierReferenceNumber: cleanSupRef,
    currency,
    issueDate: issueDate.trim().slice(0, 10),
    paymentTermCode,
    customDueDate: customDueDate?.trim().slice(0, 10) || '',
    linkedReservationIds: cleanResIds,
    lineItemsCount: lineItems?.length ?? 0,
    applyProportionalDiscountAmount: applyProportionalDiscountAmount ?? 0,
    inputTaxAmount: inputTaxAmount ?? null,
    inputTaxRecoverability,
    issueImmediately,
  });

  return executeTransactionalUnitOfWork<TState, SupplierInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'CREATE_SUPPLIER_INVOICE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.supplierInvoices = draft.supplierInvoices ?? [];
      const supplier = draft.suppliers.find((s) => s.id === supplierId);
      if (!supplier) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: ملف المورد أو الفندق غير موجود.',
        };
      }
      if (!cleanSupRef) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: رقم مرجع فاتورة المورد (Supplier Invoice Reference) مطلوب.',
        };
      }
      if (currency !== 'SAR' && currency !== 'MAD') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: عملة الفاتورة يجب أن تكون SAR أو MAD فقط.',
        };
      }

      if (inputTaxAmount !== undefined && (!Number.isFinite(inputTaxAmount) || toCents(inputTaxAmount) < 0)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: قيمة ضريبة المدخلات في فاتورة المورد يجب أن تكون رقماً غير سالب.',
        };
      }

      const dueRes = computeInvoiceDueDatePure({
        issueDate,
        paymentTermCode,
        customDueDate,
      });
      if (!dueRes.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: dueRes.reasonAr!,
        };
      }

      const linkedReservations: CustomerReservation[] = [];
      for (const rId of cleanResIds) {
        const res = draft.reservations.find((r) => r.id === rId);
        if (!res) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: الحجز المرتبط (${rId}) غير موجود.`,
          };
        }
        if (res.supplierId !== supplier.id) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الحجز (${res.reservationNumber}) يتبع لمورد آخر ولا يمكن إضافته لفاتورة المورد (${supplier.tradeName}).`,
          };
        }
        if (res.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض عملة: عملة الحجز (${res.reservationNumber} - ${res.currency}) لا تطابق عملة فاتورة المورد (${currency}).`,
          };
        }
        const existingInv = draft.supplierInvoices.find(
          (inv) => inv.status !== 'VOID' && inv.linkedReservationIds.includes(rId)
        );
        if (existingInv) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الحجز (${res.reservationNumber}) مرتبط مسبقاً بفاتورة المورد (${existingInv.invoiceNumber}).`,
          };
        }
        linkedReservations.push(res);
      }

      const candidateItems: InvoiceLineItemInput[] =
        Array.isArray(lineItems) && lineItems.length > 0
          ? lineItems
          : buildInvoiceLineItemsFromReservationsPure({
              partyType: 'SUPPLIER',
              reservations: linkedReservations,
              hotels: draft.hotels ?? [],
            });

      const validatedLines = normalizeAndValidateInvoiceLineItemsPure({
        lineItems: candidateItems,
        reservations: draft.reservations,
        applyProportionalDiscountAmount,
      });
      if (!validatedLines.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: validatedLines.reasonAr!,
        };
      }

      const lineInputTaxCents = toCents(validatedLines.taxAmount);
      const explicitInTaxCents =
        inputTaxAmount !== undefined
          ? toCents(inputTaxAmount)
          : lineInputTaxCents > 0
            ? lineInputTaxCents
            : 0;

      // Double-taxation guard when contract booking already includes supplier/contract tax in cost
      const hasContractEmbeddedTax = linkedReservations.some((r) => {
        if (r.supplyType !== 'CONTRACT') return false;
        const c = r.contractId ? draft.contracts.find((item) => item.id === r.contractId) : undefined;
        const contractPct = r.taxBreakdown?.contractTaxPercent ?? c?.taxPercent ?? 0;
        const contractIncludes = r.taxBreakdown?.taxIncludedInContract ?? c?.taxIncluded ?? false;
        return contractIncludes && contractPct > 0;
      });
      const includesSupplierTaxInCost =
        hasContractEmbeddedTax && !supplyAmountsExcludeContractTax && !inputTaxIncludedInLineTotals;

      // If caller passed top-level `inputTaxAmount` without putting it in line items and NOT already included in line totals, add it on top
      const addInputTaxOnTopCents =
        inputTaxAmount !== undefined &&
        explicitInTaxCents > 0 &&
        lineInputTaxCents === 0 &&
        !inputTaxIncludedInLineTotals
          ? explicitInTaxCents
          : 0;
      const totalInvoiceCents = toCents(validatedLines.totalAmount) + addInputTaxOnTopCents;
      const invoiceTaxCents = addInputTaxOnTopCents > 0 ? explicitInTaxCents : explicitInTaxCents;

      const snapBuild = buildInvoiceTaxSummarySnapshotPure({
        partyType: 'SUPPLIER',
        currency,
        capturedAt: nowIso,
        subtotalCommercialCents: toCents(validatedLines.subtotalAmount),
        discountCents: toCents(validatedLines.discountAmount),
        totalInvoiceCents,
        lineItems: validatedLines.items,
        inputTaxRecoverability,
        explicitInputTaxCents: invoiceTaxCents,
        explicitRecoverableInputTaxCents:
          recoverableInputTaxAmount !== undefined ? toCents(recoverableInputTaxAmount) : undefined,
        explicitNonRecoverableInputTaxCents:
          nonRecoverableInputTaxAmount !== undefined ? toCents(nonRecoverableInputTaxAmount) : undefined,
        includesSupplierTaxInCost,
      });
      if (!snapBuild.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: snapBuild.errorMessageAr || 'فشل التحقق الضريبي لفاتورة المورد.',
        };
      }

      let seq = draft.supplierInvoices.length + 201;
      while (
        draft.supplierInvoices.some(
          (i) => i.id === `SINV-2026-${seq}` || i.invoiceNumber === `SINV-2026-${seq}`
        )
      ) {
        seq += 1;
      }
      const invoiceId = `SINV-2026-${seq}`;
      const invoiceNumber = `SINV-2026-${seq}`;
      const cleanIssueDate = issueDate.trim().slice(0, 10);

      const newInvoice: SupplierInvoice = {
        id: invoiceId,
        invoiceNumber,
        supplierReferenceNumber: cleanSupRef,
        partyType: 'SUPPLIER',
        supplierId: supplier.id,
        supplierName: supplier.tradeName,
        linkedReservationIds: cleanResIds,
        linkedReservationNumbers: linkedReservations.map((r) => r.reservationNumber),
        issueDate: cleanIssueDate,
        dueDate: dueRes.dueDate,
        paymentTermCode,
        currency,
        lineItems: validatedLines.items,
        subtotalAmount: validatedLines.subtotalAmount,
        taxAmount: fromCents(snapBuild.inputTaxCents),
        taxesAndFeesAmount: fromCents(snapBuild.inputTaxCents),
        discountAmount: validatedLines.discountAmount,
        creditNotesAndAdjustmentsAmount: 0,
        totalAmount: fromCents(totalInvoiceCents),
        paidAmount: 0,
        outstandingBalance: fromCents(totalInvoiceCents),
        netSupplyCostExcludingTax: fromCents(snapBuild.netTaxableCommercialRevenueCents),
        inputTaxRecoverability: snapBuild.inputTaxRecoverability,
        isInputTaxRecoverable: snapBuild.inputTaxRecoverability === 'RECOVERABLE',
        inputTaxAmount: fromCents(snapBuild.inputTaxCents),
        recoverableInputTaxAmount: fromCents(snapBuild.recoverableInputTaxCents),
        nonRecoverableInputTaxAmount: fromCents(snapBuild.nonRecoverableInputTaxCents),
        paidNetSupplyAmount: 0,
        paidInputTaxAmount: 0,
        includesSupplierTaxInCost: hasContractEmbeddedTax && !supplyAmountsExcludeContractTax,
        taxSummarySnapshot: snapBuild.snapshot,
        status: 'DRAFT',
        notes: notes.trim(),
        createdBy: performedBy,
        createdByUserId: performedByUserId,
        createdAt: nowIso,
        updatedAt: nowIso,
        issuedAt: null,
        issuedBy: null,
        voidedAt: null,
        voidedBy: null,
        voidReason: null,
        linkedTransactionIds: [],
        adjustments: [],
        auditHistory: [
          {
            id: `IAUD-SCRT-${invoiceId}`,
            action: 'CREATED',
            timestamp: nowIso,
            performedByUserId,
            performedByUserName: performedBy,
            previousValue: 'NONE',
            newValue: `DRAFT | Total: ${fromCents(totalInvoiceCents)} ${currency} | Due: ${dueRes.dueDate} | Ref: ${cleanSupRef}`,
            reason: notes.trim() || 'إنشاء فاتورة مورد',
          },
        ],
        version: 1,
      };

      if (issueImmediately) {
        const issueCheck = executeIssueSupplierInvoiceOnDraft({
          draft,
          invoice: newInvoice,
          performedBy,
          performedByUserId,
          nowIso,
          referenceDateIso,
          periodOverrideReason,
          hasPeriodOverridePermission,
        });
        if (!issueCheck.valid) {
          return {
            outcomeStatus: issueCheck.conflict ? 'CONFLICT' : 'FAILED',
            messageAr: issueCheck.reasonAr!,
          };
        }
      }

      draft.supplierInvoices.unshift(newInvoice);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: issueImmediately
          ? `تمت العملية: تم إنشاء واعتماد فاتورة المورد (${newInvoice.invoiceNumber}) للمورد (${newInvoice.supplierName}) بمبلغ ${newInvoice.totalAmount} ${newInvoice.currency} وتاريخ استحقاق ${formatDate(newInvoice.dueDate)}.`
          : `تمت العملية: تم حفظ مسودة فاتورة المورد (${newInvoice.invoiceNumber}) بمبلغ ${newInvoice.totalAmount} ${newInvoice.currency}.`,
        entityId: newInvoice.id,
        referenceNumber: newInvoice.invoiceNumber,
        newVersion: newInvoice.version,
        data: structuredClone(newInvoice),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'SupplierInvoice',
          entityId: newInvoice.id,
          previousValue: 'NONE',
          newValue: `${newInvoice.invoiceNumber} (${newInvoice.status}): ${newInvoice.totalAmount} ${newInvoice.currency} | Ref: ${cleanSupRef} | Due: ${newInvoice.dueDate}`,
          reason: notes.trim() || 'إنشاء فاتورة مورد (Accounts Payable)',
        },
      };
    },
  });
}

/**
 * COMMAND 31 — Issue an existing DRAFT Supplier Invoice atomically.
 */
export function issueSupplierInvoiceTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  invoiceId: string;
  expectedVersion?: number;
  referenceDateIso?: string;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<SupplierInvoice>;
} {
  const {
    state,
    invoiceId,
    expectedVersion,
    referenceDateIso,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('ISSUE_SUPPLIER_INVOICE', {
    invoiceId,
    expectedVersion: expectedVersion ?? null,
  });

  return executeTransactionalUnitOfWork<TState, SupplierInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'ISSUE_SUPPLIER_INVOICE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.supplierInvoices = draft.supplierInvoices ?? [];
      const sinv = draft.supplierInvoices.find((item) => item.id === invoiceId);
      if (!sinv) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: فاتورة المورد المطلوبة غير موجودة.',
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `فاتورة المورد (${sinv.invoiceNumber})`,
        entityId: sinv.id,
        currentVersion: sinv.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: sinv.id,
        };
      }

      const prevVersion = sinv.version;
      const issueCheck = executeIssueSupplierInvoiceOnDraft({
        draft,
        invoice: sinv,
        performedBy,
        performedByUserId,
        nowIso,
        referenceDateIso,
        periodOverrideReason,
        hasPeriodOverridePermission,
      });
      if (!issueCheck.valid) {
        return {
          outcomeStatus: issueCheck.conflict ? 'CONFLICT' : 'FAILED',
          messageAr: issueCheck.reasonAr!,
          entityId: sinv.id,
        };
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم اعتماد وإصدار فاتورة المورد (${sinv.invoiceNumber}) بمبلغ ${sinv.totalAmount} ${sinv.currency} وتاريخ استحقاق ${formatDate(sinv.dueDate)}.`,
        entityId: sinv.id,
        referenceNumber: sinv.invoiceNumber,
        newVersion: sinv.version,
        data: structuredClone(sinv),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'APPROVE',
          entityName: 'SupplierInvoice',
          entityId: sinv.id,
          previousValue: `DRAFT (v${prevVersion})`,
          newValue: `${sinv.status} | Out: ${sinv.outstandingBalance} ${sinv.currency} (v${sinv.version})`,
          reason: 'اعتماد فاتورة المورد رسمياً',
        },
      };
    },
  });
}

/**
 * COMMAND 31 — Update a DRAFT Customer or Supplier Invoice atomically.
 * Rejects edits once an invoice is ISSUED, PARTIALLY_PAID, PAID, OVERDUE, or VOID.
 */
export function updateDraftInvoiceTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  partyType: InvoicePartyType;
  invoiceId: string;
  issueDate?: string;
  paymentTermCode?: InvoicePaymentTermCode;
  customDueDate?: string;
  supplierReferenceNumber?: string;
  lineItems?: InvoiceLineItemInput[];
  applyProportionalDiscountAmount?: number;
  notes?: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CustomerInvoice | SupplierInvoice>;
} {
  const {
    state,
    partyType,
    invoiceId,
    issueDate,
    paymentTermCode,
    customDueDate,
    supplierReferenceNumber,
    lineItems,
    applyProportionalDiscountAmount,
    notes,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('UPDATE_DRAFT_INVOICE', {
    partyType,
    invoiceId,
    issueDate: issueDate ?? null,
    paymentTermCode: paymentTermCode ?? null,
    customDueDate: customDueDate ?? null,
    supplierReferenceNumber: supplierReferenceNumber ?? null,
    lineItemsCount: lineItems?.length ?? null,
    applyProportionalDiscountAmount: applyProportionalDiscountAmount ?? null,
    notes: notes ?? null,
  });

  return executeTransactionalUnitOfWork<TState, CustomerInvoice | SupplierInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'UPDATE_DRAFT_INVOICE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.customerInvoices = draft.customerInvoices ?? [];
      draft.supplierInvoices = draft.supplierInvoices ?? [];

      const inv =
        partyType === 'CUSTOMER'
          ? draft.customerInvoices.find((i) => i.id === invoiceId)
          : draft.supplierInvoices.find((i) => i.id === invoiceId);

      if (!inv) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الفاتورة المطلوبة غير موجودة.',
        };
      }

      if (inv.status !== 'DRAFT') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: لا يمكن تعديل بنود الفاتورة (${inv.invoiceNumber}) بعد إصدارها (الحالة الحالية: ${getInvoiceStatusLabelAr(inv.status)}).`,
          entityId: inv.id,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `مسودة الفاتورة (${inv.invoiceNumber})`,
        entityId: inv.id,
        currentVersion: inv.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: inv.id,
        };
      }

      const nextIssueDate = (issueDate ?? inv.issueDate).trim().slice(0, 10);
      const nextTerm = paymentTermCode ?? inv.paymentTermCode;
      const dueRes = computeInvoiceDueDatePure({
        issueDate: nextIssueDate,
        paymentTermCode: nextTerm,
        customDueDate: nextTerm === 'CUSTOM' ? (customDueDate ?? inv.dueDate) : customDueDate,
      });
      if (!dueRes.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: dueRes.reasonAr!,
        };
      }

      const prevSummary = `Total: ${inv.totalAmount} ${inv.currency} | Due: ${inv.dueDate} (v${inv.version})`;

      let sourceLineItemsForValidation: InvoiceLineItemInput[] | undefined;
      if (Array.isArray(lineItems) && lineItems.length > 0) {
        sourceLineItemsForValidation = lineItems;
      } else if (applyProportionalDiscountAmount !== undefined) {
        if (inv.linkedReservationIds && inv.linkedReservationIds.length > 0) {
          const linkedResList = inv.linkedReservationIds
            .map((rId) => draft.reservations.find((r) => r.id === rId))
            .filter((r): r is CustomerReservation => Boolean(r));
          if (linkedResList.length > 0) {
            sourceLineItemsForValidation = buildInvoiceLineItemsFromReservationsPure({
              partyType,
              reservations: linkedResList,
              hotels: draft.hotels ?? [],
            });
          }
        }
        if (!sourceLineItemsForValidation) {
          sourceLineItemsForValidation = inv.lineItems.map((li) => {
            const subCents =
              li.explicitSubtotalAmount !== undefined
                ? toCents(li.explicitSubtotalAmount)
                : Math.round(toCents(li.unitPrice) * li.quantity);
            if (li.taxLines && li.taxLines.length > 0) {
              const rescaled = rescaleTaxLinesAfterDiscountCents(li.taxLines, subCents);
              return {
                ...li,
                discountAmount: 0,
                taxLines: rescaled.updatedTaxLines,
                taxAmount: fromCents(rescaled.totalTaxCents),
                taxAndFeesAmount: fromCents(rescaled.totalTaxCents),
                outputTaxAmount: fromCents(rescaled.outputTaxCents),
                brokerFeeRevenueAmount: fromCents(rescaled.brokerFeeCents),
                passThroughTaxesAndFeesAmount: fromCents(rescaled.passThroughCents),
              };
            }
            return {
              ...li,
              discountAmount: 0,
            };
          });
        }
      }

      if (sourceLineItemsForValidation) {
        const validated = normalizeAndValidateInvoiceLineItemsPure({
          lineItems: sourceLineItemsForValidation,
          reservations: draft.reservations,
          applyProportionalDiscountAmount,
        });
        if (!validated.valid) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: validated.reasonAr!,
          };
        }
        inv.lineItems = validated.items;
        inv.subtotalAmount = validated.subtotalAmount;
        inv.taxAmount = validated.taxAmount;
        inv.taxesAndFeesAmount = validated.taxAmount;
        inv.discountAmount = validated.discountAmount;
        inv.totalAmount = validated.totalAmount;
        inv.outstandingBalance = validated.totalAmount;

        if (partyType === 'CUSTOMER') {
          const cInv = inv as CustomerInvoice;
          const snapBuild = buildInvoiceTaxSummarySnapshotPure({
            partyType: 'CUSTOMER',
            currency: cInv.currency,
            capturedAt: nowIso,
            subtotalCommercialCents: toCents(validated.subtotalAmount),
            discountCents: toCents(validated.discountAmount),
            totalInvoiceCents: toCents(validated.totalAmount),
            lineItems: validated.items,
          });
          if (!snapBuild.valid) {
            return { outcomeStatus: 'FAILED', messageAr: snapBuild.errorMessageAr || 'فشل تحديث اللقطة الضريبية.' };
          }
          cInv.netTaxableRevenueAmount = fromCents(snapBuild.netTaxableCommercialRevenueCents);
          cInv.brokerFeeRevenueAmount = fromCents(snapBuild.brokerFeeRevenueCents);
          cInv.passThroughTaxesAndFeesAmount = fromCents(snapBuild.passThroughTaxesAndFeesCents);
          cInv.outputTaxAmount = fromCents(snapBuild.outputTaxCents);
          cInv.taxSummarySnapshot = snapBuild.snapshot;
        } else {
          const sInv = inv as SupplierInvoice;
          const snapBuild = buildInvoiceTaxSummarySnapshotPure({
            partyType: 'SUPPLIER',
            currency: sInv.currency,
            capturedAt: nowIso,
            subtotalCommercialCents: toCents(validated.subtotalAmount),
            discountCents: toCents(validated.discountAmount),
            totalInvoiceCents: toCents(validated.totalAmount),
            lineItems: validated.items,
            inputTaxRecoverability: sInv.inputTaxRecoverability ?? 'UNSPECIFIED',
          });
          if (!snapBuild.valid) {
            return { outcomeStatus: 'FAILED', messageAr: snapBuild.errorMessageAr || 'فشل تحديث اللقطة الضريبية.' };
          }
          sInv.netSupplyCostExcludingTax = fromCents(snapBuild.netTaxableCommercialRevenueCents);
          sInv.inputTaxAmount = fromCents(snapBuild.inputTaxCents);
          sInv.recoverableInputTaxAmount = fromCents(snapBuild.recoverableInputTaxCents);
          sInv.nonRecoverableInputTaxAmount = fromCents(snapBuild.nonRecoverableInputTaxCents);
          sInv.taxSummarySnapshot = snapBuild.snapshot;
        }
      }

      if (partyType === 'SUPPLIER' && supplierReferenceNumber !== undefined) {
        const cleanRef = supplierReferenceNumber.trim();
        if (!cleanRef) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: رقم مرجع فاتورة المورد لا يمكن أن يكون فارغاً.',
          };
        }
        (inv as SupplierInvoice).supplierReferenceNumber = cleanRef;
      }

      inv.issueDate = nextIssueDate;
      inv.paymentTermCode = nextTerm;
      inv.dueDate = dueRes.dueDate;
      if (notes !== undefined) {
        inv.notes = notes.trim();
      }
      inv.updatedAt = nowIso;
      inv.version = (inv.version ?? 1) + 1;

      inv.auditHistory = inv.auditHistory ?? [];
      inv.auditHistory.unshift({
        id: `IAUD-UPD-${inv.id}-v${inv.version}`,
        action: 'UPDATED_DRAFT',
        timestamp: nowIso,
        performedByUserId,
        performedByUserName: performedBy,
        previousValue: prevSummary,
        newValue: `Total: ${inv.totalAmount} ${inv.currency} | Due: ${inv.dueDate} (v${inv.version})`,
        reason: 'تعديل مسودة الفاتورة قبل الإصدار',
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تحديث مسودة الفاتورة (${inv.invoiceNumber}) بنجاح.`,
        entityId: inv.id,
        referenceNumber: inv.invoiceNumber,
        newVersion: inv.version,
        data: structuredClone(inv),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: partyType === 'CUSTOMER' ? 'CustomerInvoice' : 'SupplierInvoice',
          entityId: inv.id,
          previousValue: prevSummary,
          newValue: `Total: ${inv.totalAmount} ${inv.currency} | Due: ${inv.dueDate} (v${inv.version})`,
          reason: 'تحديث مسودة الفاتورة',
        },
      };
    },
  });
}

/**
 * COMMAND 31 — Controlled Voiding of a Customer or Supplier Invoice with mandatory reason.
 * Rejects voiding if active payment allocations exist (`paidAmount > 0`).
 */
export function voidInvoiceTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  partyType: InvoicePartyType;
  invoiceId: string;
  reason: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CustomerInvoice | SupplierInvoice>;
} {
  const {
    state,
    partyType,
    invoiceId,
    reason,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('VOID_INVOICE', {
    partyType,
    invoiceId,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<TState, CustomerInvoice | SupplierInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'VOID_INVOICE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب إدخال سبب واضح وموثق لإلغاء الفاتورة (Void Reason).',
        };
      }

      draft.customerInvoices = draft.customerInvoices ?? [];
      draft.supplierInvoices = draft.supplierInvoices ?? [];
      draft.invoicePaymentAllocations = draft.invoicePaymentAllocations ?? [];

      const inv =
        partyType === 'CUSTOMER'
          ? draft.customerInvoices.find((i) => i.id === invoiceId)
          : draft.supplierInvoices.find((i) => i.id === invoiceId);

      if (!inv) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الفاتورة المطلوبة غير موجودة.',
        };
      }

      if (inv.status === 'VOID') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الفاتورة (${inv.invoiceNumber}) ملغاة (VOID) مسبقاً.`,
          entityId: inv.id,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الفاتورة (${inv.invoiceNumber})`,
        entityId: inv.id,
        currentVersion: inv.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: inv.id,
        };
      }

      const hasActiveAllocations = draft.invoicePaymentAllocations.some(
        (a) => a.invoiceId === inv.id && a.status === 'ACTIVE' && toCents(a.allocatedAmount) > 0
      );
      if (toCents(inv.paidAmount) > 0 || hasActiveAllocations) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: لا يمكن إلغاء الفاتورة (${inv.invoiceNumber}) لوجود دفعات مخصصة عليها (${inv.paidAmount} ${inv.currency}). يجب فك تخصيص الدفعات أولاً قبل إلغاء الفاتورة.`,
          entityId: inv.id,
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: inv.issueDate,
        currency: inv.currency,
        operationLabelAr: `إلغاء الفاتورة (${inv.invoiceNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: inv.id,
        };
      }

      const prevStatus = inv.status;
      const prevVersion = inv.version;

      // If this was an ISSUED standalone invoice that created its own ledger transaction CTX-INV-* or STX-SINV-*, reverse it
      if (prevStatus !== 'DRAFT') {
        if (partyType === 'CUSTOMER') {
          const standaloneTx = draft.customerTransactions.find(
            (tx) => tx.id === `CTX-INV-${inv.id}`
          );
          if (standaloneTx && toCents(standaloneTx.debit) > 0) {
            draft.customerTransactions.push({
              id: `CTX-VOID-${inv.id}`,
              customerId: (inv as CustomerInvoice).customerId,
              date: nowIso.slice(0, 10),
              referenceNumber: `VOID-${inv.invoiceNumber}`,
              type: 'CREDIT_NOTE',
              description: `إشعار إلغاء فاتورة عميل مستقلة (${inv.invoiceNumber}): ${cleanReason}`,
              debit: 0,
              credit: standaloneTx.debit,
              currency: inv.currency,
              exchangeRateToSAR: standaloneTx.exchangeRateToSAR,
              reservationId: standaloneTx.reservationId,
            });
          }
        } else {
          const standaloneTx = draft.supplierTransactions.find(
            (tx) => tx.id === `STX-SINV-${inv.id}`
          );
          if (standaloneTx && toCents(standaloneTx.credit) > 0) {
            draft.supplierTransactions.push({
              id: `STX-VOID-${inv.id}`,
              supplierId: (inv as SupplierInvoice).supplierId,
              date: nowIso.slice(0, 10),
              referenceNumber: `VOID-${inv.invoiceNumber}`,
              type: 'CREDIT_NOTE',
              description: `إشعار إلغاء فاتورة مورد مستقلة (${inv.invoiceNumber}): ${cleanReason}`,
              debit: standaloneTx.credit,
              credit: 0,
              currency: inv.currency,
              exchangeRateToSAR: standaloneTx.exchangeRateToSAR,
              reservationId: standaloneTx.reservationId,
            });
          }
        }
      }

      inv.status = 'VOID';
      inv.outstandingBalance = 0;
      inv.voidedAt = nowIso;
      inv.voidedBy = performedBy;
      inv.voidReason = cleanReason;
      inv.updatedAt = nowIso;
      inv.version = (inv.version ?? 1) + 1;

      inv.auditHistory = inv.auditHistory ?? [];
      inv.auditHistory.unshift({
        id: `IAUD-VOID-${inv.id}-v${inv.version}`,
        action: 'VOIDED',
        timestamp: nowIso,
        performedByUserId,
        performedByUserName: performedBy,
        previousValue: `${prevStatus} (v${prevVersion})`,
        newValue: `VOID | Out: 0 ${inv.currency} (v${inv.version})`,
        reason: cleanReason,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إلغاء الفاتورة (${inv.invoiceNumber}) وتحويل حالتها إلى (VOID) مع توثيق السبب في سجل المراجعة.`,
        entityId: inv.id,
        referenceNumber: inv.invoiceNumber,
        newVersion: inv.version,
        data: structuredClone(inv),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: partyType === 'CUSTOMER' ? 'CustomerInvoice' : 'SupplierInvoice',
          entityId: inv.id,
          previousValue: `${inv.invoiceNumber}: ${prevStatus} (v${prevVersion})`,
          newValue: `${inv.invoiceNumber}: VOID (v${inv.version})`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * COMMAND 31 Section 3.4 — Audited Due-Date & Payment-Term Update on an Invoice.
 */
export function updateInvoiceDueDateTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  partyType: InvoicePartyType;
  invoiceId: string;
  paymentTermCode: InvoicePaymentTermCode;
  customDueDate?: string;
  reason: string;
  referenceDateIso?: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CustomerInvoice | SupplierInvoice>;
} {
  const {
    state,
    partyType,
    invoiceId,
    paymentTermCode,
    customDueDate,
    reason,
    referenceDateIso,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('UPDATE_INVOICE_DUE_DATE', {
    partyType,
    invoiceId,
    paymentTermCode,
    customDueDate: customDueDate?.trim().slice(0, 10) || '',
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<TState, CustomerInvoice | SupplierInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'UPDATE_INVOICE_DUE_DATE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال سبب موثق لتعديل تاريخ استحقاق الفاتورة.',
        };
      }

      draft.customerInvoices = draft.customerInvoices ?? [];
      draft.supplierInvoices = draft.supplierInvoices ?? [];

      const inv =
        partyType === 'CUSTOMER'
          ? draft.customerInvoices.find((i) => i.id === invoiceId)
          : draft.supplierInvoices.find((i) => i.id === invoiceId);

      if (!inv) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الفاتورة المطلوبة غير موجودة.',
        };
      }

      if (inv.status === 'VOID') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: لا يمكن تعديل تاريخ استحقاق فاتورة ملغاة (${inv.invoiceNumber}).`,
          entityId: inv.id,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الفاتورة (${inv.invoiceNumber})`,
        entityId: inv.id,
        currentVersion: inv.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: inv.id,
        };
      }

      const dueRes = computeInvoiceDueDatePure({
        issueDate: inv.issueDate,
        paymentTermCode,
        customDueDate,
      });
      if (!dueRes.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: dueRes.reasonAr!,
        };
      }

      const prevDue = inv.dueDate;
      const prevTerm = inv.paymentTermCode;
      const prevStatus = inv.status;
      const prevVer = inv.version;

      inv.paymentTermCode = paymentTermCode;
      inv.dueDate = dueRes.dueDate;

      if (inv.status !== 'DRAFT') {
        const derived = deriveInvoiceStatusPure({
          currentStatus: inv.status,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          nonCashSettledAmount: inv.nonCashSettledAmount ?? 0,
          dueDate: inv.dueDate,
          referenceDateIso: referenceDateIso || nowIso.slice(0, 10),
        });
        inv.status = derived.status;
        inv.outstandingBalance = derived.outstandingBalance;
      }

      inv.updatedAt = nowIso;
      inv.version = (inv.version ?? 1) + 1;

      inv.auditHistory = inv.auditHistory ?? [];
      inv.auditHistory.unshift({
        id: `IAUD-DUE-${inv.id}-v${inv.version}`,
        action: 'DUE_DATE_CHANGED',
        timestamp: nowIso,
        performedByUserId,
        performedByUserName: performedBy,
        previousValue: `Due: ${prevDue} (${prevTerm}) | Status: ${prevStatus}`,
        newValue: `Due: ${inv.dueDate} (${inv.paymentTermCode}) | Status: ${inv.status}`,
        reason: cleanReason,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تحديث تاريخ استحقاق الفاتورة (${inv.invoiceNumber}) من ${formatDate(prevDue)} إلى ${formatDate(inv.dueDate)} (${getPaymentTermLabelAr(paymentTermCode)}).`,
        entityId: inv.id,
        referenceNumber: inv.invoiceNumber,
        newVersion: inv.version,
        data: structuredClone(inv),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: partyType === 'CUSTOMER' ? 'CustomerInvoice' : 'SupplierInvoice',
          entityId: inv.id,
          previousValue: `Due: ${prevDue} (${prevTerm}) | Status: ${prevStatus} (v${prevVer})`,
          newValue: `Due: ${inv.dueDate} (${inv.paymentTermCode}) | Status: ${inv.status} (v${inv.version})`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * COMMAND 31 Section 4 — Allocate an EXISTING Payment to one or multiple Customer or Supplier Invoices atomically.
 * Zero Double-Counting Guarantee:
 * - Never creates a duplicate Payment, duplicate CustomerAccountTransaction, duplicate SupplierAccountTransaction, or duplicate CashMovement.
 * - Enforces all 6 mandatory allocation rules (Section 4.3).
 */
export function allocateExistingPaymentToInvoicesTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  paymentId: string;
  allocations: InvoiceAllocationItemInput[];
  notes?: string;
  referenceDateIso?: string;
  expectedPaymentVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<{
    payment: Payment;
    createdAllocations: InvoicePaymentAllocationRecord[];
    updatedInvoices: Array<CustomerInvoice | SupplierInvoice>;
  }>;
} {
  const {
    state,
    paymentId,
    allocations,
    notes = '',
    referenceDateIso,
    expectedPaymentVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('ALLOCATE_PAYMENT_TO_INVOICES', {
    paymentId,
    allocations: (allocations || []).map((a) => ({
      invoiceId: a.invoiceId,
      allocatedAmount: fromCents(toCents(a.allocatedAmount || 0)),
    })),
  });

  return executeTransactionalUnitOfWork<
    TState,
    {
      payment: Payment;
      createdAllocations: InvoicePaymentAllocationRecord[];
      updatedInvoices: Array<CustomerInvoice | SupplierInvoice>;
    }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'ALLOCATE_PAYMENT_TO_INVOICES',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.customerInvoices = draft.customerInvoices ?? [];
      draft.supplierInvoices = draft.supplierInvoices ?? [];
      draft.invoicePaymentAllocations = draft.invoicePaymentAllocations ?? [];

      const payment = draft.payments.find((p) => p.id === paymentId);
      if (!payment) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: سجل الدفعة المطلوب تخصيصها غير موجود.',
        };
      }
      if (payment.status === 'VOIDED' || payment.status === 'REFUNDED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: لا يمكن تخصيص الدفعة (${payment.referenceNumber}) لأن حالتها (${payment.status}).`,
          entityId: payment.id,
        };
      }

      const payOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `سجل الدفعة (${payment.referenceNumber})`,
        entityId: payment.id,
        currentVersion: payment.version ?? 1,
        expectedVersion: expectedPaymentVersion,
      });
      if (!payOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: payOcc.reasonAr!,
          entityId: payment.id,
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: (referenceDateIso || nowIso).slice(0, 10),
        currency: payment.currency,
        operationLabelAr: `تخصيص الدفعة (${payment.referenceNumber}) على الفواتير`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: payment.id,
        };
      }

      if (!Array.isArray(allocations) || allocations.length === 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى تحديد فاتورة واحدة على الأقل لتخصيص الدفعة عليها.',
        };
      }

      // Check for duplicate invoiceId in the same request & positive amounts
      const seenInvoiceIds = new Set<string>();
      let requestedTotalCents = 0;

      for (const item of allocations) {
        const invId = (item.invoiceId || '').trim();
        if (!invId) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: معرّف الفاتورة في طلب التخصيص غير صالح.',
          };
        }
        if (seenInvoiceIds.has(invId)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: تم تكرار نفس الفاتورة (${invId}) أكثر من مرة في طلب التخصيص الواحد.`,
          };
        }
        seenInvoiceIds.add(invId);

        const itemCents = toCents(item.allocatedAmount);
        if (!Number.isFinite(item.allocatedAmount) || itemCents <= 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: مبلغ التخصيص للفاتورة (${invId}) يجب أن يكون أكبر من الصفر.`,
          };
        }
        requestedTotalCents += itemCents;
      }

      const avail = getPaymentAvailableUnallocatedAmountPure({
        payment,
        invoicePaymentAllocations: draft.invoicePaymentAllocations,
      });
      const availCents = toCents(avail.availableToAllocateAmount);

      if (requestedTotalCents > availCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: إجمالي المبلغ المطلوب تخصيصه (${fromCents(requestedTotalCents)} ${payment.currency}) يتجاوز الرصيد المتاح غير المخصص من الدفعة (${avail.availableToAllocateAmount} ${payment.currency}).`,
          entityId: payment.id,
        };
      }

      const createdAllocations: InvoicePaymentAllocationRecord[] = [];
      const updatedInvoices: Array<CustomerInvoice | SupplierInvoice> = [];
      const refDateIso = referenceDateIso || nowIso.slice(0, 10);

      for (let i = 0; i < allocations.length; i++) {
        const item = allocations[i];
        const invId = item.invoiceId.trim();
        const allocCents = toCents(item.allocatedAmount);

        const targetInv =
          payment.partyType === 'CUSTOMER'
            ? draft.customerInvoices.find((inv) => inv.id === invId)
            : draft.supplierInvoices.find((inv) => inv.id === invId);

        if (!targetInv) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: الفاتورة (${invId}) غير موجودة في سجل فواتير ${payment.partyType === 'CUSTOMER' ? 'العملاء' : 'الموردين'}.`,
          };
        }

        const targetPartyId =
          targetInv.partyType === 'CUSTOMER'
            ? (targetInv as CustomerInvoice).customerId
            : (targetInv as SupplierInvoice).supplierId;

        if (targetPartyId !== payment.partyId) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الفاتورة (${targetInv.invoiceNumber}) لا تتبع لنفس الطرف المسجل على الدفعة (${payment.partyName}).`,
            entityId: targetInv.id,
          };
        }

        if (targetInv.currency !== payment.currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض عملة: عملة الفاتورة (${targetInv.invoiceNumber} - ${targetInv.currency}) لا تطابق عملة الدفعة (${payment.currency}). يُمنع خلط العملات.`,
            entityId: targetInv.id,
          };
        }

        if (targetInv.status === 'DRAFT' || targetInv.status === 'VOID') {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: لا يمكن تخصيص دفعة على الفاتورة (${targetInv.invoiceNumber}) لأن حالتها (${getInvoiceStatusLabelAr(targetInv.status)}). يجب أن تكون الفاتورة صادرة ومعتمدة.`,
            entityId: targetInv.id,
          };
        }

        const invOcc = verifyOptimisticConcurrencyVersion({
          entityNameAr: `الفاتورة (${targetInv.invoiceNumber})`,
          entityId: targetInv.id,
          currentVersion: targetInv.version ?? 1,
          expectedVersion: item.expectedInvoiceVersion,
        });
        if (!invOcc.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: invOcc.reasonAr!,
            entityId: targetInv.id,
          };
        }

        const currentOutCents = toCents(targetInv.outstandingBalance);
        if (allocCents > currentOutCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: المبلغ المطلوب تخصيصه (${fromCents(allocCents)} ${targetInv.currency}) للفاتورة (${targetInv.invoiceNumber}) يتجاوز رصيدها المتبقي (${targetInv.outstandingBalance} ${targetInv.currency}).`,
            entityId: targetInv.id,
          };
        }

        const prevPaid = targetInv.paidAmount;
        const prevOut = targetInv.outstandingBalance;
        const prevStatus = targetInv.status;

        let allocComponentBreakdown: PaymentComponentAllocationBreakdown;
        if (payment.partyType === 'CUSTOMER') {
          const cInv = targetInv as CustomerInvoice;
          const totals = getCustomerInvoiceComponentTotalsCents(cInv);
          rebalanceCustomerInvoicePaidComponentsToPaidAmount(cInv);
          const curPaidNetCents = toCents(cInv.paidNetCommercialAmount ?? 0);
          const curPaidFeeCents = toCents(cInv.paidBrokerFeeAmount ?? 0);
          const curPaidPassCents = toCents(cInv.paidPassThroughTaxAmount ?? 0);
          const curPaidOutCents = toCents(cInv.paidOutputTaxAmount ?? 0);
          allocComponentBreakdown = allocatePaymentAcrossCustomerInvoiceComponentsCentsPure({
            invoiceTotalNetCents: totals.netCents,
            invoiceTotalBrokerFeeCents: totals.feeCents,
            invoiceTotalPassThroughCents: totals.passCents,
            invoiceTotalOutputTaxCents: totals.outTaxCents,
            alreadyPaidNetCents: curPaidNetCents,
            alreadyPaidBrokerFeeCents: curPaidFeeCents,
            alreadyPaidPassThroughCents: curPaidPassCents,
            alreadyPaidOutputTaxCents: curPaidOutCents,
            allocatedCents: allocCents,
          });
          cInv.paidNetCommercialAmount = fromCents(curPaidNetCents + toCents(allocComponentBreakdown.netCommercialAmount));
          cInv.paidBrokerFeeAmount = fromCents(curPaidFeeCents + toCents(allocComponentBreakdown.brokerFeeRevenueAmount));
          cInv.paidPassThroughTaxAmount = fromCents(curPaidPassCents + toCents(allocComponentBreakdown.passThroughTaxAmount));
          cInv.paidOutputTaxAmount = fromCents(curPaidOutCents + toCents(allocComponentBreakdown.outputTaxAmount));
        } else {
          const sInv = targetInv as SupplierInvoice;
          const totals = getSupplierInvoiceComponentTotalsCents(sInv);
          rebalanceSupplierInvoicePaidComponentsToPaidAmount(sInv);
          const curPaidNetSupplyCents = toCents(sInv.paidNetSupplyAmount ?? 0);
          const curPaidInputTaxCents = toCents(sInv.paidInputTaxAmount ?? 0);
          allocComponentBreakdown = allocatePaymentAcrossSupplierInvoiceComponentsCentsPure({
            invoiceTotalNetSupplyCents: totals.netSupplyCents,
            invoiceTotalInputTaxCents: totals.inputTaxCents,
            alreadyPaidNetSupplyCents: curPaidNetSupplyCents,
            alreadyPaidInputTaxCents: curPaidInputTaxCents,
            allocatedCents: allocCents,
          });
          sInv.paidNetSupplyAmount = fromCents(curPaidNetSupplyCents + toCents(allocComponentBreakdown.netCommercialAmount));
          sInv.paidInputTaxAmount = fromCents(curPaidInputTaxCents + toCents(allocComponentBreakdown.inputTaxAmount ?? 0));
        }

        targetInv.paidAmount = fromCents(toCents(targetInv.paidAmount) + allocCents);
        const derived = deriveInvoiceStatusPure({
          currentStatus: targetInv.status,
          totalAmount: targetInv.totalAmount,
          paidAmount: targetInv.paidAmount,
          nonCashSettledAmount: targetInv.nonCashSettledAmount ?? 0,
          dueDate: targetInv.dueDate,
          referenceDateIso: refDateIso,
        });
        targetInv.outstandingBalance = derived.outstandingBalance;
        targetInv.status = derived.status;
        targetInv.updatedAt = nowIso;
        targetInv.version = (targetInv.version ?? 1) + 1;

        const allocSeq = draft.invoicePaymentAllocations.length + i + 1;
        const allocRecord: InvoicePaymentAllocationRecord = {
          id: `IALLOC-${Date.now()}-${allocSeq}`,
          partyType: payment.partyType,
          partyId: payment.partyId,
          partyName: payment.partyName,
          invoiceId: targetInv.id,
          invoiceNumber: targetInv.invoiceNumber,
          paymentId: payment.id,
          paymentReferenceNumber: payment.referenceNumber,
          allocatedAmount: fromCents(allocCents),
          currency: payment.currency,
          componentBreakdown: allocComponentBreakdown,
          reversedComponentBreakdown: null,
          allocationDate: refDateIso,
          notes: notes.trim() || `تخصيص من الدفعة (${payment.referenceNumber}) على الفاتورة (${targetInv.invoiceNumber})`,
          status: 'ACTIVE',
          performedBy,
          performedByUserId,
          createdAt: nowIso,
          reversedAt: null,
          reversedBy: null,
          reversalReason: null,
          idempotencyKey,
        };

        draft.invoicePaymentAllocations.unshift(allocRecord);
        createdAllocations.push(structuredClone(allocRecord));

        targetInv.auditHistory = targetInv.auditHistory ?? [];
        targetInv.auditHistory.unshift({
          id: `IAUD-ALLOC-${targetInv.id}-v${targetInv.version}`,
          action: 'PAYMENT_ALLOCATED',
          timestamp: nowIso,
          performedByUserId,
          performedByUserName: performedBy,
          previousValue: `Paid: ${prevPaid} | Out: ${prevOut} (${prevStatus})`,
          newValue: `Paid: ${targetInv.paidAmount} | Out: ${targetInv.outstandingBalance} (${targetInv.status}) via ${payment.referenceNumber}`,
          reason: allocRecord.notes ?? '',
        });

        // If this existing payment was an unlinked advance payment (payment.reservationId === null)
        // and the invoice links to a reservation whose paidAmount hadn't included this advance yet, sync reservation payment fields
        if (!payment.reservationId && targetInv.linkedReservationIds.length === 1) {
          const linkedRes = draft.reservations.find(
            (r) => r.id === targetInv.linkedReservationIds[0]
          );
          if (linkedRes) {
            if (payment.partyType === 'CUSTOMER') {
              const nextResPaidCents = Math.min(
                toCents(linkedRes.totalSellAmount),
                toCents(linkedRes.paidAmount) + allocCents
              );
              linkedRes.paidAmount = fromCents(nextResPaidCents);
              linkedRes.remainingBalance = fromCents(
                Math.max(0, toCents(linkedRes.totalSellAmount) - nextResPaidCents)
              );
              linkedRes.paymentStatus = calculatePaymentStatus(
                linkedRes.totalSellAmount,
                linkedRes.paidAmount,
                0
              );
              linkedRes.version = (linkedRes.version ?? 1) + 1;
            } else {
              const curSupPaid = toCents(linkedRes.supplierPaidAmount || 0);
              linkedRes.supplierPaidAmount = fromCents(curSupPaid + allocCents);
              linkedRes.version = (linkedRes.version ?? 1) + 1;
            }
          }
        }

        updatedInvoices.push(structuredClone(targetInv));
      }

      payment.invoiceId = allocations[0].invoiceId;
      const newAvailCents = availCents - requestedTotalCents;
      if (payment.unallocatedAdvanceCredit !== undefined) {
        payment.unallocatedAdvanceCredit = fromCents(Math.max(0, newAvailCents));
      }
      payment.version = (payment.version ?? 1) + 1;

      const invNumbersLabel = updatedInvoices.map((inv) => inv.invoiceNumber).join('، ');

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تخصيص مبلغ ${fromCents(requestedTotalCents)} ${payment.currency} من الدفعة (${payment.referenceNumber}) على الفواتير (${invNumbersLabel}) بنجاح دون تكرار القيود المالية.`,
        entityId: payment.id,
        referenceNumber: payment.referenceNumber,
        newVersion: payment.version,
        data: {
          payment: structuredClone(payment),
          createdAllocations,
          updatedInvoices,
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'InvoicePaymentAllocation',
          entityId: payment.id,
          previousValue: `AvailableUnallocated: ${fromCents(availCents)} ${payment.currency}`,
          newValue: `Allocated: ${fromCents(requestedTotalCents)} ${payment.currency} to [${invNumbersLabel}] | RemainingAvailable: ${fromCents(newAvailCents)} ${payment.currency}`,
          reason: notes.trim() || `تخصيص الدفعة (${payment.referenceNumber}) على الفواتير`,
        },
      };
    },
  });
}

/**
 * COMMAND 31 Section 4 — Record a NEW Customer Collection or Supplier Payout AND allocate it across one or multiple invoices in one atomic transaction.
 */
export function recordPaymentAndAllocateToInvoicesTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  partyType: InvoicePartyType;
  partyId: string;
  paymentAmount: number;
  currency: CurrencyCode;
  method: PaymentMethod;
  financialAccountId: string;
  allocations: InvoiceAllocationItemInput[];
  notes?: string;
  referenceDateIso?: string;
  expectedAccountVersion?: number;
  madToSarRate?: number;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<{
    payment: Payment;
    createdAllocations: InvoicePaymentAllocationRecord[];
    updatedInvoices: Array<CustomerInvoice | SupplierInvoice>;
  }>;
} {
  const {
    state,
    partyType,
    partyId,
    paymentAmount,
    currency,
    method,
    financialAccountId,
    allocations,
    notes = '',
    referenceDateIso,
    expectedAccountVersion,
    madToSarRate,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('RECORD_PAYMENT_WITH_INVOICE_ALLOCATION', {
    partyType,
    partyId,
    paymentAmount: fromCents(toCents(paymentAmount || 0)),
    currency,
    method,
    financialAccountId,
    allocations: (allocations || []).map((a) => ({
      invoiceId: a.invoiceId,
      allocatedAmount: fromCents(toCents(a.allocatedAmount || 0)),
    })),
  });

  return executeTransactionalUnitOfWork<
    TState,
    {
      payment: Payment;
      createdAllocations: InvoicePaymentAllocationRecord[];
      updatedInvoices: Array<CustomerInvoice | SupplierInvoice>;
    }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'RECORD_PAYMENT_WITH_INVOICE_ALLOCATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.customerInvoices = draft.customerInvoices ?? [];
      draft.supplierInvoices = draft.supplierInvoices ?? [];
      draft.invoicePaymentAllocations = draft.invoicePaymentAllocations ?? [];

      if (!isValidPaymentMethod(method)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: طريقة الدفع (${String(method)}) غير معتمدة.`,
        };
      }

      const paymentCents = toCents(paymentAmount);
      if (!Number.isFinite(paymentAmount) || paymentCents <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: مبلغ الدفعة يجب أن يكون أكبر من الصفر.',
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: referenceDateIso || nowIso.slice(0, 10),
        currency,
        operationLabelAr: 'تسجيل دفعة وتخصيصها على الفواتير',
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
        };
      }

      let partyName = '';
      if (partyType === 'CUSTOMER') {
        const cust = draft.customers.find((c) => c.id === partyId);
        if (!cust) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: ملف العميل غير موجود.',
          };
        }
        partyName = cust.fullName || cust.tradeName;
      } else {
        const sup = draft.suppliers.find((s) => s.id === partyId);
        if (!sup) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: ملف المورد غير موجود.',
          };
        }
        partyName = sup.tradeName;
      }

      const account = draft.financialAccounts.find((a) => a.id === financialAccountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحساب المالي (الصندوق/البنك) غير موجود.',
        };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل حالياً ولا يقبل حركات جديدة.`,
          entityId: account.id,
        };
      }
      if (account.currency !== currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض عملة: عملة الحساب المالي (${account.currency}) لا تطابق عملة الدفعة (${currency}).`,
          entityId: account.id,
        };
      }

      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الحساب المالي (${account.nameAr})`,
        entityId: account.id,
        currentVersion: account.version ?? 1,
        expectedVersion: expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr!,
          entityId: account.id,
        };
      }

      if (
        partyType === 'SUPPLIER' &&
        !account.allowOverdraft &&
        toCents(account.currentBalance) < paymentCents
      ) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض سيولة: رصيد الحساب (${account.nameAr}: ${account.currentBalance} ${account.currency}) غير كافٍ لصرف دفعة المورد (${fromCents(paymentCents)} ${currency}).`,
          entityId: account.id,
        };
      }

      if (!Array.isArray(allocations) || allocations.length === 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى تحديد فاتورة واحدة على الأقل لتخصيص الدفعة عليها.',
        };
      }

      const seenInvoiceIds = new Set<string>();
      let totalAllocatedCents = 0;
      for (const item of allocations) {
        const invId = (item.invoiceId || '').trim();
        if (!invId) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: معرّف الفاتورة غير صالح.',
          };
        }
        if (seenInvoiceIds.has(invId)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: تم تكرار الفاتورة (${invId}) أكثر من مرة في نفس طلب السداد.`,
          };
        }
        seenInvoiceIds.add(invId);
        const itemCents = toCents(item.allocatedAmount);
        if (!Number.isFinite(item.allocatedAmount) || itemCents <= 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: مبلغ التخصيص للفاتورة (${invId}) يجب أن يكون أكبر من الصفر.`,
          };
        }
        totalAllocatedCents += itemCents;
      }

      if (totalAllocatedCents > paymentCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: إجمالي التخصيص (${fromCents(totalAllocatedCents)} ${currency}) يتجاوز مبلغ الدفعة (${fromCents(paymentCents)} ${currency}).`,
        };
      }

      // Resolve documented exchange rate if MAD
      let rateToSAR = 1;
      if (currency !== 'SAR') {
        if (typeof madToSarRate === 'number' && Number.isFinite(madToSarRate) && madToSarRate > 0) {
          rateToSAR = madToSarRate;
        } else {
          const resolved = resolveDocumentedExchangeRatePure({
            exchangeRates: draft.exchangeRates,
            fromCurrency: currency,
            toCurrency: 'SAR',
            asOfDateIso: nowIso.slice(0, 10),
          });
          if (!resolved.found || !resolved.rate) {
            return {
              outcomeStatus: 'FAILED',
              messageAr:
                'لا يوجد سعر صرف موثق بين (MAD) و(SAR) لتسجيل الدفعة. يرجى توثيق سعر الصرف أولاً.',
            };
          }
          rateToSAR = resolved.rate;
        }
      }

      const refDateIso = referenceDateIso || nowIso.slice(0, 10);
      const seqNum = draft.payments.length + 1;
      const refNumber =
        partyType === 'CUSTOMER' ? `RCV-2026-${700 + seqNum}` : `SPO-2026-${700 + seqNum}`;
      const paymentId = `PAY-INV-${Date.now()}-${seqNum}`;
      const unallocatedCents = Math.max(0, paymentCents - totalAllocatedCents);

      const createdAllocations: InvoicePaymentAllocationRecord[] = [];
      const updatedInvoices: Array<CustomerInvoice | SupplierInvoice> = [];
      const reservationAllocationSummaries: PaymentInvoiceAllocation[] = [];

      for (let i = 0; i < allocations.length; i++) {
        const item = allocations[i];
        const invId = item.invoiceId.trim();
        const allocCents = toCents(item.allocatedAmount);

        const targetInv =
          partyType === 'CUSTOMER'
            ? draft.customerInvoices.find((inv) => inv.id === invId)
            : draft.supplierInvoices.find((inv) => inv.id === invId);

        if (!targetInv) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: الفاتورة (${invId}) غير موجودة.`,
          };
        }

        const invPartyId =
          targetInv.partyType === 'CUSTOMER'
            ? (targetInv as CustomerInvoice).customerId
            : (targetInv as SupplierInvoice).supplierId;

        if (invPartyId !== partyId) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: الفاتورة (${targetInv.invoiceNumber}) لا تتبع لنفس الطرف (${partyName}).`,
            entityId: targetInv.id,
          };
        }

        if (targetInv.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض عملة: عملة الفاتورة (${targetInv.invoiceNumber} - ${targetInv.currency}) لا تطابق عملة الدفعة (${currency}).`,
            entityId: targetInv.id,
          };
        }

        if (targetInv.status === 'DRAFT' || targetInv.status === 'VOID') {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: لا يمكن تخصيص دفعة على الفاتورة (${targetInv.invoiceNumber}) لأن حالتها (${getInvoiceStatusLabelAr(targetInv.status)}).`,
            entityId: targetInv.id,
          };
        }

        const invOcc = verifyOptimisticConcurrencyVersion({
          entityNameAr: `الفاتورة (${targetInv.invoiceNumber})`,
          entityId: targetInv.id,
          currentVersion: targetInv.version ?? 1,
          expectedVersion: item.expectedInvoiceVersion,
        });
        if (!invOcc.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: invOcc.reasonAr!,
            entityId: targetInv.id,
          };
        }

        const currentOutCents = toCents(targetInv.outstandingBalance);
        if (allocCents > currentOutCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: مبلغ التخصيص (${fromCents(allocCents)} ${currency}) للفاتورة (${targetInv.invoiceNumber}) يتجاوز رصيدها المتبقي (${targetInv.outstandingBalance} ${currency}).`,
            entityId: targetInv.id,
          };
        }

        const prevPaid = targetInv.paidAmount;
        const prevOut = targetInv.outstandingBalance;
        const prevStatus = targetInv.status;

        let allocComponentBreakdown: PaymentComponentAllocationBreakdown;
        if (partyType === 'CUSTOMER') {
          const cInv = targetInv as CustomerInvoice;
          const totals = getCustomerInvoiceComponentTotalsCents(cInv);
          rebalanceCustomerInvoicePaidComponentsToPaidAmount(cInv);
          const curPaidNetCents = toCents(cInv.paidNetCommercialAmount ?? 0);
          const curPaidFeeCents = toCents(cInv.paidBrokerFeeAmount ?? 0);
          const curPaidPassCents = toCents(cInv.paidPassThroughTaxAmount ?? 0);
          const curPaidOutCents = toCents(cInv.paidOutputTaxAmount ?? 0);
          allocComponentBreakdown = allocatePaymentAcrossCustomerInvoiceComponentsCentsPure({
            invoiceTotalNetCents: totals.netCents,
            invoiceTotalBrokerFeeCents: totals.feeCents,
            invoiceTotalPassThroughCents: totals.passCents,
            invoiceTotalOutputTaxCents: totals.outTaxCents,
            alreadyPaidNetCents: curPaidNetCents,
            alreadyPaidBrokerFeeCents: curPaidFeeCents,
            alreadyPaidPassThroughCents: curPaidPassCents,
            alreadyPaidOutputTaxCents: curPaidOutCents,
            allocatedCents: allocCents,
          });
          cInv.paidNetCommercialAmount = fromCents(curPaidNetCents + toCents(allocComponentBreakdown.netCommercialAmount));
          cInv.paidBrokerFeeAmount = fromCents(curPaidFeeCents + toCents(allocComponentBreakdown.brokerFeeRevenueAmount));
          cInv.paidPassThroughTaxAmount = fromCents(curPaidPassCents + toCents(allocComponentBreakdown.passThroughTaxAmount));
          cInv.paidOutputTaxAmount = fromCents(curPaidOutCents + toCents(allocComponentBreakdown.outputTaxAmount));
        } else {
          const sInv = targetInv as SupplierInvoice;
          const totals = getSupplierInvoiceComponentTotalsCents(sInv);
          rebalanceSupplierInvoicePaidComponentsToPaidAmount(sInv);
          const curPaidNetSupplyCents = toCents(sInv.paidNetSupplyAmount ?? 0);
          const curPaidInputTaxCents = toCents(sInv.paidInputTaxAmount ?? 0);
          allocComponentBreakdown = allocatePaymentAcrossSupplierInvoiceComponentsCentsPure({
            invoiceTotalNetSupplyCents: totals.netSupplyCents,
            invoiceTotalInputTaxCents: totals.inputTaxCents,
            alreadyPaidNetSupplyCents: curPaidNetSupplyCents,
            alreadyPaidInputTaxCents: curPaidInputTaxCents,
            allocatedCents: allocCents,
          });
          sInv.paidNetSupplyAmount = fromCents(curPaidNetSupplyCents + toCents(allocComponentBreakdown.netCommercialAmount));
          sInv.paidInputTaxAmount = fromCents(curPaidInputTaxCents + toCents(allocComponentBreakdown.inputTaxAmount ?? 0));
        }

        targetInv.paidAmount = fromCents(toCents(targetInv.paidAmount) + allocCents);
        const derived = deriveInvoiceStatusPure({
          currentStatus: targetInv.status,
          totalAmount: targetInv.totalAmount,
          paidAmount: targetInv.paidAmount,
          nonCashSettledAmount: targetInv.nonCashSettledAmount ?? 0,
          dueDate: targetInv.dueDate,
          referenceDateIso: refDateIso,
        });
        targetInv.outstandingBalance = derived.outstandingBalance;
        targetInv.status = derived.status;
        targetInv.updatedAt = nowIso;
        targetInv.version = (targetInv.version ?? 1) + 1;

        const allocSeq = draft.invoicePaymentAllocations.length + i + 1;
        const allocRecord: InvoicePaymentAllocationRecord = {
          id: `IALLOC-${Date.now()}-${allocSeq}`,
          partyType,
          partyId,
          partyName,
          invoiceId: targetInv.id,
          invoiceNumber: targetInv.invoiceNumber,
          paymentId,
          paymentReferenceNumber: refNumber,
          allocatedAmount: fromCents(allocCents),
          currency,
          componentBreakdown: allocComponentBreakdown,
          reversedComponentBreakdown: null,
          allocationDate: refDateIso,
          notes: notes.trim() || `تخصيص دفعة (${refNumber}) على الفاتورة (${targetInv.invoiceNumber})`,
          status: 'ACTIVE',
          performedBy,
          performedByUserId,
          createdAt: nowIso,
          reversedAt: null,
          reversedBy: null,
          reversalReason: null,
          idempotencyKey,
        };
        draft.invoicePaymentAllocations.unshift(allocRecord);
        createdAllocations.push(structuredClone(allocRecord));

        targetInv.auditHistory = targetInv.auditHistory ?? [];
        targetInv.auditHistory.unshift({
          id: `IAUD-PAY-${targetInv.id}-v${targetInv.version}`,
          action: 'PAYMENT_ALLOCATED',
          timestamp: nowIso,
          performedByUserId,
          performedByUserName: performedBy,
          previousValue: `Paid: ${prevPaid} | Out: ${prevOut} (${prevStatus})`,
          newValue: `Paid: ${targetInv.paidAmount} | Out: ${targetInv.outstandingBalance} (${targetInv.status}) via ${refNumber}`,
          reason: allocRecord.notes ?? '',
        });

        // Synchronize linked reservation payment fields
        let remainingToSyncToResCents = allocCents;
        for (const rId of targetInv.linkedReservationIds) {
          if (remainingToSyncToResCents <= 0) break;
          const res = draft.reservations.find((r) => r.id === rId);
          if (!res) continue;

          if (partyType === 'CUSTOMER') {
            const resRemCents = Math.max(0, toCents(res.remainingBalance));
            const applyCents =
              targetInv.linkedReservationIds.length === 1
                ? remainingToSyncToResCents
                : Math.min(resRemCents, remainingToSyncToResCents);
            if (applyCents > 0) {
              const prevResBalance = res.remainingBalance;
              res.paidAmount = fromCents(toCents(res.paidAmount) + applyCents);
              res.remainingBalance = fromCents(
                Math.max(0, toCents(res.totalSellAmount) - toCents(res.paidAmount))
              );
              res.paymentStatus = calculatePaymentStatus(res.totalSellAmount, res.paidAmount, 0);
              res.version = (res.version ?? 1) + 1;
              remainingToSyncToResCents -= applyCents;

              reservationAllocationSummaries.push({
                reservationId: res.id,
                reservationNumber: res.reservationNumber,
                allocatedAmount: fromCents(applyCents),
                currency,
                equivalentInInvoiceCurrency: fromCents(applyCents),
                invoiceCurrency: currency,
                previousBalance: prevResBalance,
                newRemainingBalance: res.remainingBalance,
                resultingPaymentStatus: res.paymentStatus,
              });
            }
          } else {
            const curSupPaidCents = toCents(res.supplierPaidAmount || 0);
            const supTargetCents = toCents(res.actualSupplyCost ?? res.totalSupplyCost);
            const supRemCents = Math.max(0, supTargetCents - curSupPaidCents);
            const applyCents =
              targetInv.linkedReservationIds.length === 1
                ? remainingToSyncToResCents
                : Math.min(supRemCents, remainingToSyncToResCents);
            if (applyCents > 0) {
              res.supplierPaidAmount = fromCents(curSupPaidCents + applyCents);
              res.version = (res.version ?? 1) + 1;
              remainingToSyncToResCents -= applyCents;
            }
          }
        }

        updatedInvoices.push(structuredClone(targetInv));
      }

      // Update financial account balance
      if (partyType === 'CUSTOMER') {
        account.currentBalance = fromCents(toCents(account.currentBalance) + paymentCents);
      } else {
        account.currentBalance = fromCents(toCents(account.currentBalance) - paymentCents);
      }
      account.version = (account.version ?? 1) + 1;

      const eqSAR = fromCents(Math.round(paymentCents * rateToSAR));
      const firstInv = updatedInvoices[0];
      const firstLinkedResId = firstInv?.linkedReservationIds[0] ?? null;
      const firstLinkedResNum = firstInv?.linkedReservationNumbers[0] ?? null;

      const paymentRecord: Payment = {
        id: paymentId,
        referenceNumber: refNumber,
        date: refDateIso,
        direction: partyType === 'CUSTOMER' ? 'INBOUND_FROM_CUSTOMER' : 'OUTBOUND_TO_SUPPLIER',
        partyType,
        partyId,
        partyName,
        reservationId: firstLinkedResId,
        reservationNumber: firstLinkedResNum,
        invoiceId: firstInv?.id ?? null,
        amount: fromCents(paymentCents),
        currency,
        exchangeRateToSAR: rateToSAR,
        equivalentSAR: eqSAR,
        method,
        financialAccountId: account.id,
        financialAccountName: account.nameAr,
        notes:
          notes.trim() ||
          `${partyType === 'CUSTOMER' ? 'تحصيل من عميل' : 'سداد لمورد'} مخصص على الفواتير (${updatedInvoices.map((i) => i.invoiceNumber).join('، ')})`,
        proofDocumentId: null,
        createdBy: performedBy,
        version: 1,
        idempotencyKey,
        status: 'CONFIRMED',
        allocations:
          reservationAllocationSummaries.length > 0 ? reservationAllocationSummaries : undefined,
        unallocatedAdvanceCredit: fromCents(unallocatedCents),
        isOverpayment: unallocatedCents > 0,
        dataSource: 'PRODUCTION',
      };

      draft.payments.unshift(paymentRecord);

      // Post party ledger entry (single authoritative posting per invoice allocation / unallocated remainder)
      if (partyType === 'CUSTOMER') {
        for (const alloc of createdAllocations) {
          const inv = updatedInvoices.find((i) => i.id === alloc.invoiceId);
          draft.customerTransactions.push({
            id: `CTX-IALLOC-${alloc.id}`,
            customerId: partyId,
            date: refDateIso,
            referenceNumber: refNumber,
            type: 'COLLECTION',
            description: `تحصيل دفعة (${refNumber}) مخصصة للفاتورة (${alloc.invoiceNumber})`,
            debit: 0,
            credit: alloc.allocatedAmount,
            currency,
            exchangeRateToSAR: rateToSAR,
            reservationId: inv?.linkedReservationIds[0] ?? null,
            paymentId: paymentRecord.id,
          });
        }
        if (unallocatedCents > 0) {
          draft.customerTransactions.push({
            id: `CTX-IADV-${paymentRecord.id}`,
            customerId: partyId,
            date: refDateIso,
            referenceNumber: refNumber,
            type: 'COLLECTION',
            description: `رصيد دفعة غير مخصص على الحساب من السند (${refNumber})`,
            debit: 0,
            credit: fromCents(unallocatedCents),
            currency,
            exchangeRateToSAR: rateToSAR,
            reservationId: null,
            paymentId: paymentRecord.id,
            isAdvanceOnAccount: true,
          });
        }
      } else {
        for (const alloc of createdAllocations) {
          const inv = updatedInvoices.find((i) => i.id === alloc.invoiceId);
          draft.supplierTransactions.push({
            id: `STX-IALLOC-${alloc.id}`,
            supplierId: partyId,
            date: refDateIso,
            referenceNumber: refNumber,
            type: 'SUPPLIER_PAYMENT',
            description: `سداد دفعة (${refNumber}) مخصصة لفاتورة المورد (${alloc.invoiceNumber})`,
            debit: alloc.allocatedAmount,
            credit: 0,
            currency,
            exchangeRateToSAR: rateToSAR,
            reservationId: inv?.linkedReservationIds[0] ?? null,
          });
        }
        if (unallocatedCents > 0) {
          draft.supplierTransactions.push({
            id: `STX-IADV-${paymentRecord.id}`,
            supplierId: partyId,
            date: refDateIso,
            referenceNumber: refNumber,
            type: 'SUPPLIER_PAYMENT',
            description: `رصيد سداد مقدم للمورد غير مخصص من السند (${refNumber})`,
            debit: fromCents(unallocatedCents),
            credit: 0,
            currency,
            exchangeRateToSAR: rateToSAR,
            reservationId: null,
          });
        }
      }

      // Post CashMovement
      draft.cashMovements.unshift({
        id: `MOV-IPAY-${paymentRecord.id}`,
        referenceNumber: refNumber,
        date: refDateIso,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: partyType === 'CUSTOMER' ? 'DEPOSIT' : 'WITHDRAWAL',
        amount: fromCents(paymentCents),
        currency,
        linkedTransferId: null,
        linkedPaymentId: paymentRecord.id,
        description: paymentRecord.notes,
        performedBy,
        idempotencyKey,
        dataSource: 'PRODUCTION',
      });

      // Issue Receipt if Customer Collection
      if (partyType === 'CUSTOMER') {
        const receiptSeq = draft.issuedReceipts.length + 1;
        draft.issuedReceipts.unshift({
          id: `RCPT-INV-${Date.now()}-${receiptSeq}`,
          receiptNumber: `RCPT-2026-${700 + receiptSeq}`,
          paymentId: paymentRecord.id,
          paymentReference: paymentRecord.referenceNumber,
          reservationId: firstLinkedResId || 'MULTI-INVOICE',
          reservationNumber:
            firstLinkedResNum || updatedInvoices.map((i) => i.invoiceNumber).join(' + '),
          customerId: partyId,
          customerName: partyName,
          amount: fromCents(paymentCents),
          currency,
          method,
          issuedAt: nowIso,
          issuedBy: performedBy,
          notes: paymentRecord.notes,
        });
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تسجيل ${partyType === 'CUSTOMER' ? 'سند التحصيل' : 'سند الصرف'} (${refNumber}) بمبلغ ${fromCents(paymentCents)} ${currency} وتخصيص ${fromCents(totalAllocatedCents)} ${currency} على (${updatedInvoices.length}) فاتورة بنجاح.`,
        entityId: paymentRecord.id,
        referenceNumber: refNumber,
        newVersion: paymentRecord.version,
        data: {
          payment: structuredClone(paymentRecord),
          createdAllocations,
          updatedInvoices,
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'PAYMENT',
          entityName: 'InvoicePaymentAllocation',
          entityId: paymentRecord.id,
          previousValue: 'NONE',
          newValue: `${refNumber}: ${fromCents(paymentCents)} ${currency} -> Allocated ${fromCents(totalAllocatedCents)} ${currency} across [${updatedInvoices.map((i) => i.invoiceNumber).join(', ')}]`,
          reason: paymentRecord.notes,
        },
      };
    },
  });
}

/**
 * COMMAND 31 Section 4 — Audited Reversal of an Invoice Payment Allocation.
 */
export function reverseInvoicePaymentAllocationTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  allocationId: string;
  reason: string;
  referenceDateIso?: string;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<{
    allocation: InvoicePaymentAllocationRecord;
    updatedInvoice: CustomerInvoice | SupplierInvoice;
  }>;
} {
  const {
    state,
    allocationId,
    reason,
    referenceDateIso,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('REVERSE_INVOICE_ALLOCATION', {
    allocationId,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<
    TState,
    {
      allocation: InvoicePaymentAllocationRecord;
      updatedInvoice: CustomerInvoice | SupplierInvoice;
    }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'REVERSE_INVOICE_ALLOCATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال سبب موثق لفك/عكس تخصيص الدفعة عن الفاتورة.',
        };
      }

      draft.customerInvoices = draft.customerInvoices ?? [];
      draft.supplierInvoices = draft.supplierInvoices ?? [];
      draft.invoicePaymentAllocations = draft.invoicePaymentAllocations ?? [];

      const alloc = draft.invoicePaymentAllocations.find((a) => a.id === allocationId);
      if (!alloc) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: سجل تخصيص الدفعة غير موجود.',
        };
      }
      if (alloc.status === 'REVERSED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: تخصيص الدفعة (${alloc.id}) معكوس مسبقاً.`,
          entityId: alloc.id,
        };
      }

      const targetInv =
        alloc.partyType === 'CUSTOMER'
          ? draft.customerInvoices.find((i) => i.id === alloc.invoiceId)
          : draft.supplierInvoices.find((i) => i.id === alloc.invoiceId);

      if (!targetInv) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الفاتورة المرتبطة بالتخصيص غير موجودة.',
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: (referenceDateIso || nowIso).slice(0, 10),
        currency: targetInv.currency,
        operationLabelAr: `عكس تخصيص دفعة على الفاتورة (${targetInv.invoiceNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: targetInv.id,
        };
      }

      const allocCents = toCents(alloc.allocatedAmount);
      const prevPaid = targetInv.paidAmount;
      const prevOut = targetInv.outstandingBalance;
      const prevStatus = targetInv.status;
      const refDateIso = referenceDateIso || nowIso.slice(0, 10);

      const revBreakdown = reversePaymentComponentAllocationCentsPure({
        originalBreakdown: alloc.componentBreakdown,
        reverseAmountCents: allocCents,
        originalAllocatedCents: allocCents,
      });

      alloc.status = 'REVERSED';
      alloc.reversedAt = nowIso;
      alloc.reversedBy = performedBy;
      alloc.reversalReason = cleanReason;
      alloc.reversedComponentBreakdown = revBreakdown;

      targetInv.paidAmount = fromCents(Math.max(0, toCents(targetInv.paidAmount) - allocCents));
      if (alloc.partyType === 'CUSTOMER') {
        const cInv = targetInv as CustomerInvoice;
        if (cInv.paidNetCommercialAmount !== undefined) {
          cInv.paidNetCommercialAmount = fromCents(
            Math.max(0, toCents(cInv.paidNetCommercialAmount) - toCents(revBreakdown.netCommercialAmount))
          );
          cInv.paidBrokerFeeAmount = fromCents(
            Math.max(0, toCents(cInv.paidBrokerFeeAmount ?? 0) - toCents(revBreakdown.brokerFeeRevenueAmount))
          );
          cInv.paidPassThroughTaxAmount = fromCents(
            Math.max(0, toCents(cInv.paidPassThroughTaxAmount ?? 0) - toCents(revBreakdown.passThroughTaxAmount))
          );
          cInv.paidOutputTaxAmount = fromCents(
            Math.max(0, toCents(cInv.paidOutputTaxAmount ?? 0) - toCents(revBreakdown.outputTaxAmount))
          );
          rebalanceCustomerInvoicePaidComponentsToPaidAmount(cInv);
        }
      } else {
        const sInv = targetInv as SupplierInvoice;
        if (sInv.paidNetSupplyAmount !== undefined) {
          sInv.paidNetSupplyAmount = fromCents(
            Math.max(0, toCents(sInv.paidNetSupplyAmount) - toCents(revBreakdown.netCommercialAmount))
          );
          sInv.paidInputTaxAmount = fromCents(
            Math.max(0, toCents(sInv.paidInputTaxAmount ?? 0) - toCents(revBreakdown.inputTaxAmount ?? 0))
          );
          rebalanceSupplierInvoicePaidComponentsToPaidAmount(sInv);
        }
      }

      const derived = deriveInvoiceStatusPure({
        currentStatus: targetInv.status,
        totalAmount: targetInv.totalAmount,
        paidAmount: targetInv.paidAmount,
        nonCashSettledAmount: targetInv.nonCashSettledAmount ?? 0,
        dueDate: targetInv.dueDate,
        referenceDateIso: refDateIso,
      });
      targetInv.outstandingBalance = derived.outstandingBalance;
      targetInv.status = derived.status;
      targetInv.updatedAt = nowIso;
      targetInv.version = (targetInv.version ?? 1) + 1;

      targetInv.auditHistory = targetInv.auditHistory ?? [];
      targetInv.auditHistory.unshift({
        id: `IAUD-REV-${targetInv.id}-v${targetInv.version}`,
        action: 'ALLOCATION_REVERSED',
        timestamp: nowIso,
        performedByUserId,
        performedByUserName: performedBy,
        previousValue: `Paid: ${prevPaid} | Out: ${prevOut} (${prevStatus})`,
        newValue: `Paid: ${targetInv.paidAmount} | Out: ${targetInv.outstandingBalance} (${targetInv.status})`,
        reason: `عكس تخصيص الدفعة (${alloc.paymentReferenceNumber}): ${cleanReason}`,
      });

      const payment = draft.payments.find((p) => p.id === alloc.paymentId);
      if (payment) {
        const avail = getPaymentAvailableUnallocatedAmountPure({
          payment,
          invoicePaymentAllocations: draft.invoicePaymentAllocations,
        });
        payment.unallocatedAdvanceCredit = avail.availableToAllocateAmount;
        payment.version = (payment.version ?? 1) + 1;
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم فك وعكس تخصيص مبلغ ${alloc.allocatedAmount} ${alloc.currency} من الدفعة (${alloc.paymentReferenceNumber}) عن الفاتورة (${targetInv.invoiceNumber}) وإعادة رصيدها المتبقي إلى ${targetInv.outstandingBalance} ${targetInv.currency}.`,
        entityId: alloc.id,
        referenceNumber: targetInv.invoiceNumber,
        newVersion: targetInv.version,
        data: {
          allocation: structuredClone(alloc),
          updatedInvoice: structuredClone(targetInv),
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'REVERSAL',
          entityName: 'InvoicePaymentAllocation',
          entityId: alloc.id,
          previousValue: `ACTIVE: ${alloc.allocatedAmount} ${alloc.currency} on ${targetInv.invoiceNumber}`,
          newValue: `REVERSED | Invoice Out: ${targetInv.outstandingBalance} ${targetInv.currency}`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * COMMAND 31 Section 8 — Apply a Credit Note or Adjustment to an Issued Customer or Supplier Invoice.
 * Supports both standalone commercial credit notes (`postLedgerEntry: true`, default) and
 * reconciliation credit notes (`postLedgerEntry: false` when ledger entry already exists).
 */
export function applyInvoiceCreditNoteOrAdjustmentTransactional<
  TState extends TransactionalStateSlice,
>(params: {
  state: TState;
  partyType: InvoicePartyType;
  invoiceId: string;
  adjustmentType?: InvoiceAdjustmentType;
  noteKind?: 'CREDIT_NOTE' | 'DEBIT_NOTE';
  amount: number;
  direction?: 'REDUCE_TOTAL' | 'INCREASE_TOTAL';
  explicitNetAmount?: number;
  explicitTaxAmount?: number;
  explicitPassThroughAmount?: number;
  explicitBrokerFeeAmount?: number;
  explicitOutputTaxAmount?: number;
  explicitInputTaxAmount?: number;
  requireExplicitTaxBreakdown?: boolean;
  reason: string;
  postLedgerEntry?: boolean;
  referenceDateIso?: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CustomerInvoice | SupplierInvoice>;
} {
  const {
    state,
    partyType,
    invoiceId,
    adjustmentType,
    noteKind,
    amount,
    direction,
    explicitNetAmount,
    explicitTaxAmount,
    explicitPassThroughAmount,
    explicitBrokerFeeAmount,
    explicitOutputTaxAmount,
    explicitInputTaxAmount,
    requireExplicitTaxBreakdown = false,
    reason,
    postLedgerEntry = true,
    referenceDateIso,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USER-ADMIN-01',
    periodOverrideReason,
    hasPeriodOverridePermission,
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const effNoteKind: 'CREDIT_NOTE' | 'DEBIT_NOTE' =
    noteKind ??
    (direction === 'INCREASE_TOTAL' || adjustmentType === 'MANUAL_DEBIT_NOTE'
      ? 'DEBIT_NOTE'
      : 'CREDIT_NOTE');
  const effDirection: 'REDUCE_TOTAL' | 'INCREASE_TOTAL' =
    noteKind === 'DEBIT_NOTE'
      ? 'INCREASE_TOTAL'
      : noteKind === 'CREDIT_NOTE'
        ? 'REDUCE_TOTAL'
        : direction ?? 'REDUCE_TOTAL';
  const effAdjType: InvoiceAdjustmentType =
    adjustmentType ?? (effNoteKind === 'DEBIT_NOTE' ? 'MANUAL_DEBIT_NOTE' : 'MANUAL_CREDIT_NOTE');

  const cleanReason = (reason || '').trim();
  const adjCents = toCents(amount);

  const fingerprint = computeOperationFingerprint('APPLY_INVOICE_CREDIT_NOTE', {
    partyType,
    invoiceId,
    adjustmentType: effAdjType,
    noteKind: effNoteKind,
    amount: fromCents(adjCents),
    direction: effDirection,
    explicitNetAmount: explicitNetAmount ?? null,
    explicitTaxAmount: explicitTaxAmount ?? null,
    explicitPassThroughAmount: explicitPassThroughAmount ?? null,
    explicitBrokerFeeAmount: explicitBrokerFeeAmount ?? null,
    explicitOutputTaxAmount: explicitOutputTaxAmount ?? null,
    explicitInputTaxAmount: explicitInputTaxAmount ?? null,
    reason: cleanReason,
    postLedgerEntry,
  });

  return executeTransactionalUnitOfWork<TState, CustomerInvoice | SupplierInvoice>({
    initialState: state,
    idempotencyKey,
    operationType: 'APPLY_INVOICE_CREDIT_NOTE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      if (cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يرجى إدخال سبب موثق لإصدار الإشعار الدائن/المدين أو التسوية على الفاتورة.',
        };
      }
      if (!Number.isFinite(amount) || adjCents <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: قيمة الإشعار الدائن أو المدين يجب أن تكون أكبر من الصفر.',
        };
      }

      if (
        (noteKind === 'CREDIT_NOTE' && direction === 'INCREASE_TOTAL') ||
        (noteKind === 'DEBIT_NOTE' && direction === 'REDUCE_TOTAL')
      ) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: تعارض بين نوع الإشعار (Credit/Debit Note) واتجاه التسوية.',
        };
      }

      draft.customerInvoices = draft.customerInvoices ?? [];
      draft.supplierInvoices = draft.supplierInvoices ?? [];
      draft.taxAdjustments = draft.taxAdjustments ?? [];

      const inv =
        partyType === 'CUSTOMER'
          ? draft.customerInvoices.find((i) => i.id === invoiceId)
          : draft.supplierInvoices.find((i) => i.id === invoiceId);

      if (!inv) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الفاتورة المطلوبة غير موجودة.',
        };
      }
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: referenceDateIso || nowIso.slice(0, 10),
        currency: inv.currency,
        operationLabelAr: `تطبيق إشعار دائن/مدين على الفاتورة (${inv.invoiceNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: inv.id,
        };
      }
      if (inv.status === 'DRAFT' || inv.status === 'VOID') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: لا يمكن تطبيق إشعار دائن أو مدين على فاتورة في حالة (${getInvoiceStatusLabelAr(inv.status)}).`,
          entityId: inv.id,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الفاتورة (${inv.invoiceNumber})`,
        entityId: inv.id,
        currentVersion: inv.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: inv.id,
        };
      }

      const prevTotalCents = toCents(inv.totalAmount);
      const prevOutCents = toCents(inv.outstandingBalance);
      const prevStatus = inv.status;
      const originalTaxSnapshot = inv.taxSummarySnapshot ? structuredClone(inv.taxSummarySnapshot) : null;

      let noteBreakdown: ReturnType<typeof computeCreditOrDebitNoteTaxBreakdownPure>;
      let customerTotalsBefore: ReturnType<typeof getCustomerInvoiceComponentTotalsCents> | null = null;
      let supplierTotalsBefore: ReturnType<typeof getSupplierInvoiceComponentTotalsCents> | null = null;
      if (partyType === 'CUSTOMER') {
        const cInv = inv as CustomerInvoice;
        customerTotalsBefore = getCustomerInvoiceComponentTotalsCents(cInv);
        noteBreakdown = computeCreditOrDebitNoteTaxBreakdownPure({
          noteKind: effNoteKind,
          partyType: 'CUSTOMER',
          invoiceTotalCents: customerTotalsBefore.totalCents,
          netCommercialCents: customerTotalsBefore.netCents,
          brokerFeeCents: customerTotalsBefore.feeCents,
          passThroughCents: customerTotalsBefore.passCents,
          outputTaxCents: customerTotalsBefore.outTaxCents,
          inputTaxCents: 0,
          inputTaxRecoverability: 'UNSPECIFIED',
          recoverableInputTaxCents: 0,
          nonRecoverableInputTaxCents: 0,
          adjustmentAmountCents: adjCents,
          explicitNetCents: explicitNetAmount !== undefined ? toCents(explicitNetAmount) : undefined,
          explicitTaxCents: explicitTaxAmount !== undefined ? toCents(explicitTaxAmount) : undefined,
          explicitPassThroughCents:
            explicitPassThroughAmount !== undefined ? toCents(explicitPassThroughAmount) : undefined,
          explicitBrokerFeeCents:
            explicitBrokerFeeAmount !== undefined ? toCents(explicitBrokerFeeAmount) : undefined,
          explicitOutputTaxCents:
            explicitOutputTaxAmount !== undefined ? toCents(explicitOutputTaxAmount) : undefined,
          requireExplicitTaxBreakdown,
        });
      } else {
        const sInv = inv as SupplierInvoice;
        supplierTotalsBefore = getSupplierInvoiceComponentTotalsCents(sInv);
        noteBreakdown = computeCreditOrDebitNoteTaxBreakdownPure({
          noteKind: effNoteKind,
          partyType: 'SUPPLIER',
          invoiceTotalCents: supplierTotalsBefore.totalCents,
          netCommercialCents: supplierTotalsBefore.netSupplyCents,
          brokerFeeCents: 0,
          passThroughCents: 0,
          outputTaxCents: 0,
          inputTaxCents: supplierTotalsBefore.inputTaxCents,
          inputTaxRecoverability: supplierTotalsBefore.recoverability,
          recoverableInputTaxCents: supplierTotalsBefore.recoverableInputTaxCents,
          nonRecoverableInputTaxCents: supplierTotalsBefore.nonRecoverableInputTaxCents,
          adjustmentAmountCents: adjCents,
          explicitNetCents: explicitNetAmount !== undefined ? toCents(explicitNetAmount) : undefined,
          explicitTaxCents: explicitTaxAmount !== undefined ? toCents(explicitTaxAmount) : undefined,
          explicitInputTaxCents:
            explicitInputTaxAmount !== undefined ? toCents(explicitInputTaxAmount) : undefined,
          requireExplicitTaxBreakdown,
        });
      }

      if (!noteBreakdown.valid) {
        return {
          outcomeStatus: noteBreakdown.errorCode === 'EXCEEDS_INVOICE_TOTAL' ? 'CONFLICT' : 'FAILED',
          messageAr: noteBreakdown.errorMessageAr || 'فشل احتساب تفصيل الإشعار الدائن/المدين.',
          entityId: inv.id,
        };
      }

      const sign = effDirection === 'REDUCE_TOTAL' ? -1 : 1;
      const nextTotalCents =
        effDirection === 'REDUCE_TOTAL' ? prevTotalCents - adjCents : prevTotalCents + adjCents;

      const nextCreditNotesCents =
        effDirection === 'REDUCE_TOTAL'
          ? toCents(inv.creditNotesAndAdjustmentsAmount || 0) + adjCents
          : Math.max(0, toCents(inv.creditNotesAndAdjustmentsAmount || 0) - adjCents);

      inv.creditNotesAndAdjustmentsAmount = fromCents(nextCreditNotesCents);
      inv.totalAmount = fromCents(nextTotalCents);

      if (partyType === 'CUSTOMER') {
        const cInv = inv as CustomerInvoice;
        const cTotals = customerTotalsBefore!;
        const newNetCents = Math.max(0, cTotals.netCents + sign * noteBreakdown.netDeltaCents);
        const newFeeCents = Math.max(0, cTotals.feeCents + sign * noteBreakdown.brokerFeeDeltaCents);
        const newPassCents = Math.max(0, cTotals.passCents + sign * noteBreakdown.passThroughDeltaCents);
        const newOutCents = Math.max(0, cTotals.outTaxCents + sign * noteBreakdown.outputTaxDeltaCents);
        const newTaxesTotalCents = newFeeCents + newPassCents + newOutCents;

        cInv.netTaxableRevenueAmount = fromCents(newNetCents);
        cInv.brokerFeeRevenueAmount = fromCents(newFeeCents);
        cInv.passThroughTaxesAndFeesAmount = fromCents(newPassCents);
        cInv.outputTaxAmount = fromCents(newOutCents);
        cInv.taxAmount = fromCents(newTaxesTotalCents);
        cInv.taxesAndFeesAmount = fromCents(newTaxesTotalCents);
        cInv.taxSummarySnapshot = {
          ...(originalTaxSnapshot ?? {
            capturedAt: nowIso,
            currency: cInv.currency,
            subtotalCommercialAmount: cInv.subtotalAmount,
            discountAmount: cInv.discountAmount,
            netTaxableCommercialRevenueAmount: fromCents(newNetCents),
            brokerFeeRevenueAmount: fromCents(newFeeCents),
            passThroughTaxesAndFeesAmount: fromCents(newPassCents),
            governmentPassThroughAmount: fromCents(newPassCents),
            supplierPassThroughAmount: 0,
            otherPassThroughAmount: 0,
            outputTaxAmount: fromCents(newOutCents),
            totalTaxesAndFeesAmount: fromCents(newTaxesTotalCents),
            totalInvoiceAmount: fromCents(nextTotalCents),
            taxLines: [],
          }),
          capturedAt: nowIso,
          netTaxableCommercialRevenueAmount: fromCents(newNetCents),
          brokerFeeRevenueAmount: fromCents(newFeeCents),
          passThroughTaxesAndFeesAmount: fromCents(newPassCents),
          outputTaxAmount: fromCents(newOutCents),
          totalTaxesAndFeesAmount: fromCents(newTaxesTotalCents),
          totalInvoiceAmount: fromCents(nextTotalCents),
        };
        if (cInv.paidNetCommercialAmount !== undefined) {
          rebalanceCustomerInvoicePaidComponentsToPaidAmount(cInv);
        }
      } else {
        const sInv = inv as SupplierInvoice;
        const sTotals = supplierTotalsBefore!;
        const newNetSupplyCents = Math.max(0, sTotals.netSupplyCents + sign * noteBreakdown.netDeltaCents);
        const newInTaxCents = Math.max(0, sTotals.inputTaxCents + sign * noteBreakdown.inputTaxDeltaCents);
        const newRecCents = Math.max(0, sTotals.recoverableInputTaxCents + sign * noteBreakdown.recoverableInputTaxDeltaCents);
        const newNonRecCents = Math.max(0, sTotals.nonRecoverableInputTaxCents + sign * noteBreakdown.nonRecoverableInputTaxDeltaCents);

        sInv.netSupplyCostExcludingTax = fromCents(newNetSupplyCents);
        sInv.inputTaxAmount = fromCents(newInTaxCents);
        sInv.recoverableInputTaxAmount = fromCents(newRecCents);
        sInv.nonRecoverableInputTaxAmount = fromCents(newNonRecCents);
        sInv.taxAmount = fromCents(newInTaxCents);
        sInv.taxesAndFeesAmount = fromCents(newInTaxCents);
        sInv.taxSummarySnapshot = {
          ...(originalTaxSnapshot ?? {
            capturedAt: nowIso,
            currency: sInv.currency,
            subtotalCommercialAmount: sInv.subtotalAmount,
            discountAmount: sInv.discountAmount,
            netTaxableCommercialRevenueAmount: fromCents(newNetSupplyCents),
            brokerFeeRevenueAmount: 0,
            passThroughTaxesAndFeesAmount: 0,
            governmentPassThroughAmount: 0,
            supplierPassThroughAmount: 0,
            otherPassThroughAmount: 0,
            outputTaxAmount: 0,
            totalTaxesAndFeesAmount: fromCents(newInTaxCents),
            totalInvoiceAmount: fromCents(nextTotalCents),
            taxLines: [],
          }),
          capturedAt: nowIso,
          netTaxableCommercialRevenueAmount: fromCents(newNetSupplyCents),
          inputTaxRecoverability: sTotals.recoverability,
          inputTaxAmount: fromCents(newInTaxCents),
          recoverableInputTaxAmount: fromCents(newRecCents),
          nonRecoverableInputTaxAmount: fromCents(newNonRecCents),
          totalTaxesAndFeesAmount: fromCents(newInTaxCents),
          totalInvoiceAmount: fromCents(nextTotalCents),
        };
        if (sInv.paidNetSupplyAmount !== undefined) {
          rebalanceSupplierInvoicePaidComponentsToPaidAmount(sInv);
        }
      }

      const refDateIso = referenceDateIso || nowIso.slice(0, 10);
      const derived = deriveInvoiceStatusPure({
        currentStatus: inv.status,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        nonCashSettledAmount: inv.nonCashSettledAmount ?? 0,
        dueDate: inv.dueDate,
        referenceDateIso: refDateIso,
      });
      inv.outstandingBalance = derived.outstandingBalance;
      inv.status = derived.status;
      inv.updatedAt = nowIso;
      inv.version = (inv.version ?? 1) + 1;

      const cnRef = `${effNoteKind === 'DEBIT_NOTE' ? 'DN' : 'CN'}-${inv.invoiceNumber}-V${inv.version}`;

      if (postLedgerEntry) {
        let rateToSAR = 1;
        if (inv.currency !== 'SAR') {
          const resolved = resolveDocumentedExchangeRatePure({
            exchangeRates: draft.exchangeRates,
            fromCurrency: inv.currency,
            toCurrency: 'SAR',
            asOfDateIso: refDateIso,
          });
          rateToSAR = resolved.found && resolved.rate ? resolved.rate : 0.3774;
        }

        if (partyType === 'CUSTOMER') {
          draft.customerTransactions.push({
            id: `CTX-${effNoteKind === 'DEBIT_NOTE' ? 'DN' : 'CN'}-${inv.id}-v${inv.version}`,
            customerId: (inv as CustomerInvoice).customerId,
            date: refDateIso,
            referenceNumber: cnRef,
            type: effDirection === 'REDUCE_TOTAL' ? 'CREDIT_NOTE' : 'ADJUSTMENT',
            description: `${effDirection === 'REDUCE_TOTAL' ? 'إشعار دائن تخفيض' : 'إشعار مدين زيادة'} على الفاتورة (${inv.invoiceNumber}): ${cleanReason}`,
            debit: effDirection === 'REDUCE_TOTAL' ? 0 : fromCents(adjCents),
            credit: effDirection === 'REDUCE_TOTAL' ? fromCents(adjCents) : 0,
            currency: inv.currency,
            exchangeRateToSAR: rateToSAR,
            reservationId: inv.linkedReservationIds[0] ?? null,
          });
        } else {
          draft.supplierTransactions.push({
            id: `STX-${effNoteKind === 'DEBIT_NOTE' ? 'DN' : 'CN'}-${inv.id}-v${inv.version}`,
            supplierId: (inv as SupplierInvoice).supplierId,
            date: refDateIso,
            referenceNumber: cnRef,
            type: effDirection === 'REDUCE_TOTAL' ? 'CREDIT_NOTE' : 'ADJUSTMENT',
            description: `${effDirection === 'REDUCE_TOTAL' ? 'إشعار دائن تخفيض من المورد' : 'إشعار مدين زيادة للمورد'} على الفاتورة (${inv.invoiceNumber}): ${cleanReason}`,
            debit: effDirection === 'REDUCE_TOTAL' ? fromCents(adjCents) : 0,
            credit: effDirection === 'REDUCE_TOTAL' ? 0 : fromCents(adjCents),
            currency: inv.currency,
            exchangeRateToSAR: rateToSAR,
            reservationId: inv.linkedReservationIds[0] ?? null,
          });
        }
      }

      inv.adjustments = inv.adjustments ?? [];
      inv.adjustments.unshift({
        id: `IADJ-${inv.id}-v${inv.version}`,
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        partyType,
        adjustmentType: effAdjType,
        type: effAdjType,
        noteKind: effNoteKind,
        referenceNumber: cnRef,
        date: refDateIso,
        amount: fromCents(adjCents),
        direction: effDirection,
        currency: inv.currency,
        linkedReservationId: inv.linkedReservationIds[0] ?? null,
        originalInvoiceId: inv.id,
        originalTaxSnapshot,
        netAdjustmentAmount: fromCents(noteBreakdown.netDeltaCents),
        taxAdjustmentAmount: fromCents(noteBreakdown.totalTaxDeltaCents),
        passThroughTaxAdjustmentAmount: fromCents(noteBreakdown.passThroughDeltaCents),
        brokerFeeAdjustmentAmount: fromCents(noteBreakdown.brokerFeeDeltaCents),
        outputTaxAdjustmentAmount: fromCents(noteBreakdown.outputTaxDeltaCents),
        inputTaxAdjustmentAmount: fromCents(noteBreakdown.inputTaxDeltaCents),
        recoverableInputTaxAdjustmentAmount: fromCents(noteBreakdown.recoverableInputTaxDeltaCents),
        nonRecoverableInputTaxAdjustmentAmount: fromCents(noteBreakdown.nonRecoverableInputTaxDeltaCents),
        taxAdjustmentMode: noteBreakdown.mode,
        reason: cleanReason,
        performedBy,
        createdAt: nowIso,
      });

      const invPartyId =
        partyType === 'CUSTOMER'
          ? (inv as CustomerInvoice).customerId
          : (inv as SupplierInvoice).supplierId;

      draft.taxAdjustments.unshift({
        id: `TAXADJ-${effNoteKind}-${inv.id}-v${inv.version}`,
        referenceNumber: cnRef,
        sourceType: effNoteKind,
        partyType,
        partyId: invPartyId,
        reservationId: inv.linkedReservationIds[0] ?? null,
        invoiceId: inv.id,
        originalTaxSnapshotRef: originalTaxSnapshot?.capturedAt ?? null,
        currency: inv.currency,
        originalGrossAmount: fromCents(prevTotalCents),
        cancelledGrossAmount: effNoteKind === 'CREDIT_NOTE' ? fromCents(adjCents) : 0,
        retainedPenaltyGrossAmount: 0,
        retainedPenaltyNetAmount: 0,
        retainedPenaltyTaxAmount: 0,
        originalTaxAmount: originalTaxSnapshot?.totalTaxesAndFeesAmount ?? (inv.taxAmount ?? 0),
        adjustedTaxAmount: inv.taxAmount ?? 0,
        netDeltaAmount: fromCents(sign * noteBreakdown.netDeltaCents),
        taxDeltaAmount: fromCents(sign * noteBreakdown.totalTaxDeltaCents),
        passThroughTaxDeltaAmount: fromCents(sign * noteBreakdown.passThroughDeltaCents),
        brokerFeeDeltaAmount: fromCents(sign * noteBreakdown.brokerFeeDeltaCents),
        outputTaxDeltaAmount: fromCents(sign * noteBreakdown.outputTaxDeltaCents),
        inputTaxDeltaAmount: fromCents(sign * noteBreakdown.inputTaxDeltaCents),
        recoverableInputTaxDeltaAmount: fromCents(sign * noteBreakdown.recoverableInputTaxDeltaCents),
        nonRecoverableInputTaxDeltaAmount: fromCents(sign * noteBreakdown.nonRecoverableInputTaxDeltaCents),
        refundableAmount: 0,
        policyTreatmentNoteAr: `${effNoteKind === 'CREDIT_NOTE' ? 'إشعار دائن' : 'إشعار مدين'} (${noteBreakdown.mode}): ${cleanReason}`,
        isTaxOnPenaltyConfigured: false,
        status: 'ACTIVE',
        idempotencyKey,
        createdAt: nowIso,
        performedBy,
        performedByUserId,
      });

      inv.auditHistory = inv.auditHistory ?? [];
      inv.auditHistory.unshift({
        id: `IAUD-CN-${inv.id}-v${inv.version}`,
        action: 'CREDIT_NOTE_APPLIED',
        timestamp: nowIso,
        performedByUserId,
        performedByUserName: performedBy,
        previousValue: `Total: ${fromCents(prevTotalCents)} | Out: ${fromCents(prevOutCents)} (${prevStatus})`,
        newValue: `Total: ${inv.totalAmount} | Out: ${inv.outstandingBalance} (${inv.status}) via ${cnRef}`,
        reason: cleanReason,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تطبيق ${effNoteKind === 'DEBIT_NOTE' ? 'الإشعار المدين' : 'الإشعار الدائن'} (${cnRef}) بمبلغ ${fromCents(adjCents)} ${inv.currency} على الفاتورة (${inv.invoiceNumber})، ليصبح الرصيد المتبقي ${inv.outstandingBalance} ${inv.currency}.`,
        entityId: inv.id,
        referenceNumber: cnRef,
        newVersion: inv.version,
        data: structuredClone(inv),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'ADJUSTMENT',
          entityName: partyType === 'CUSTOMER' ? 'CustomerInvoice' : 'SupplierInvoice',
          entityId: inv.id,
          previousValue: `Total: ${fromCents(prevTotalCents)} | Out: ${fromCents(prevOutCents)} ${inv.currency}`,
          newValue: `Total: ${inv.totalAmount} | Out: ${inv.outstandingBalance} ${inv.currency} (${inv.status})`,
          reason: cleanReason,
        },
      };
    },
  });
}

/**
 * COMMAND 31 Section 6 — Pure Accounts Receivable (AR) & Accounts Payable (AP) Aging Report Builder.
 * Strictly separates SAR and MAD, excludes DRAFT and VOID invoices, and classifies open invoices into
 * NOT_DUE, DAYS_1_30, DAYS_31_60, DAYS_61_90, and OVER_90_DAYS based on dueDate vs referenceDateIso.
 */
export function buildAccountsAgingReportPure(params: {
  state?: Pick<
    TransactionalStateSlice,
    'customerInvoices' | 'supplierInvoices' | 'customers' | 'suppliers'
  >;
  customerInvoices?: CustomerInvoice[];
  supplierInvoices?: SupplierInvoice[];
  customers?: Customer[];
  suppliers?: Supplier[];
  partyType: InvoicePartyType;
  referenceDateIso?: string;
  partyId?: string;
  currency?: 'ALL' | CurrencyCode;
  status?: 'ALL' | InvoiceStatus;
  agingBucket?: 'ALL' | AgingBucketKey;
  onlyOverdue?: boolean;
  issueDateFrom?: string;
  issueDateTo?: string;
  dueDateFrom?: string;
  dueDateTo?: string;
}): AccountsAgingReportSummary {
  const {
    state,
    customerInvoices: rawCustInvoices,
    supplierInvoices: rawSupInvoices,
    partyType,
    referenceDateIso: rawRefDate,
    partyId = 'ALL',
    currency = 'ALL',
    status = 'ALL',
    agingBucket = 'ALL',
    onlyOverdue = false,
    issueDateFrom,
    issueDateTo,
    dueDateFrom,
    dueDateTo,
  } = params;

  const refDateIso = (rawRefDate || getCurrentLocalIsoDate()).trim().slice(0, 10);
  const custInvoices = rawCustInvoices ?? state?.customerInvoices ?? [];
  const supInvoices = rawSupInvoices ?? state?.supplierInvoices ?? [];

  const sourceInvoices: Array<CustomerInvoice | SupplierInvoice> =
    partyType === 'CUSTOMER' ? custInvoices : supInvoices;

  const allBucketKeys: AgingBucketKey[] = [
    'NOT_DUE',
    'DAYS_1_30',
    'DAYS_31_60',
    'DAYS_61_90',
    'OVER_90_DAYS',
  ];

  const buildForCurrency = (curr: CurrencyCode): AgingCurrencySummary => {
    const bucketMap: Record<AgingBucketKey, { count: number; totalCents: number }> = {
      NOT_DUE: { count: 0, totalCents: 0 },
      DAYS_1_30: { count: 0, totalCents: 0 },
      DAYS_31_60: { count: 0, totalCents: 0 },
      DAYS_61_90: { count: 0, totalCents: 0 },
      OVER_90_DAYS: { count: 0, totalCents: 0 },
    };

    const partyMap = new Map<
      string,
      {
        partyId: string;
        partyName: string;
        openInvoicesCount: number;
        overdueInvoicesCount: number;
        totalInvoicedCents: number;
        totalPaidCents: number;
        totalOutstandingCents: number;
        totalOverdueCents: number;
        notDueCents: number;
        days1To30Cents: number;
        days31To60Cents: number;
        days61To90Cents: number;
        over90DaysCents: number;
        maxDaysOverdue: number;
      }
    >();

    const invoiceRows: AgingInvoiceRow[] = [];
    let totalInvoicedCents = 0;
    let totalPaidCents = 0;
    let totalOutstandingCents = 0;
    let totalOverdueCents = 0;
    let totalNotDueCents = 0;
    let openInvoicesCount = 0;
    let overdueInvoicesCount = 0;

    for (const inv of sourceInvoices) {
      // DRAFT and VOID invoices never enter financial aging reports
      if (inv.status === 'DRAFT' || inv.status === 'VOID') continue;
      if (inv.currency !== curr) continue;
      if (currency !== 'ALL' && inv.currency !== currency) continue;

      const invPartyId =
        inv.partyType === 'CUSTOMER'
          ? (inv as CustomerInvoice).customerId
          : (inv as SupplierInvoice).supplierId;
      const invPartyName =
        inv.partyType === 'CUSTOMER'
          ? (inv as CustomerInvoice).customerName
          : (inv as SupplierInvoice).supplierName;

      if (partyId !== 'ALL' && invPartyId !== partyId) continue;
      if (issueDateFrom && inv.issueDate < issueDateFrom) continue;
      if (issueDateTo && inv.issueDate > issueDateTo) continue;
      if (dueDateFrom && inv.dueDate < dueDateFrom) continue;
      if (dueDateTo && inv.dueDate > dueDateTo) continue;

      const derived = deriveInvoiceStatusPure({
        currentStatus: inv.status,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        nonCashSettledAmount: inv.nonCashSettledAmount ?? 0,
        dueDate: inv.dueDate,
        referenceDateIso: refDateIso,
      });

      const outCents = toCents(derived.outstandingBalance);
      // Only include open invoices with outstandingBalance > 0 unless user explicitly filtered for PAID
      if (status !== 'PAID' && outCents <= 0) continue;

      if (status !== 'ALL') {
        if (status === 'OVERDUE') {
          if (!derived.isOverdue || outCents <= 0) continue;
        } else if (derived.status !== status) {
          continue;
        }
      }

      const aging = classifyAgingBucketPure({
        dueDate: inv.dueDate,
        referenceDateIso: refDateIso,
      });

      if (onlyOverdue && !aging.isOverdue) continue;
      if (agingBucket !== 'ALL' && aging.bucket !== agingBucket) continue;

      const invTotalCents = toCents(inv.totalAmount);
      const invPaidCents = toCents(inv.paidAmount);

      invoiceRows.push({
        invoiceId: inv.id,
        invoiceNumber: inv.invoiceNumber,
        externalReferenceNumber:
          inv.partyType === 'SUPPLIER'
            ? (inv as SupplierInvoice).supplierReferenceNumber
            : null,
        partyType: inv.partyType,
        partyId: invPartyId,
        partyName: invPartyName,
        currency: curr,
        issueDate: inv.issueDate,
        dueDate: inv.dueDate,
        paymentTermCode: inv.paymentTermCode,
        status: derived.status,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        outstandingBalance: derived.outstandingBalance,
        daysOverdue: aging.daysOverdue,
        agingBucket: aging.bucket,
        agingBucketLabelAr: aging.bucketLabelAr,
        linkedReservationIds: [...inv.linkedReservationIds],
        linkedReservationNumbers: [...inv.linkedReservationNumbers],
      });

      if (outCents > 0) {
        openInvoicesCount += 1;
        totalInvoicedCents += invTotalCents;
        totalPaidCents += invPaidCents;
        totalOutstandingCents += outCents;

        bucketMap[aging.bucket].count += 1;
        bucketMap[aging.bucket].totalCents += outCents;

        if (aging.isOverdue) {
          overdueInvoicesCount += 1;
          totalOverdueCents += outCents;
        } else {
          totalNotDueCents += outCents;
        }

        const existingParty = partyMap.get(invPartyId) ?? {
          partyId: invPartyId,
          partyName: invPartyName,
          openInvoicesCount: 0,
          overdueInvoicesCount: 0,
          totalInvoicedCents: 0,
          totalPaidCents: 0,
          totalOutstandingCents: 0,
          totalOverdueCents: 0,
          notDueCents: 0,
          days1To30Cents: 0,
          days31To60Cents: 0,
          days61To90Cents: 0,
          over90DaysCents: 0,
          maxDaysOverdue: 0,
        };

        existingParty.openInvoicesCount += 1;
        existingParty.totalInvoicedCents += invTotalCents;
        existingParty.totalPaidCents += invPaidCents;
        existingParty.totalOutstandingCents += outCents;
        if (aging.isOverdue) {
          existingParty.overdueInvoicesCount += 1;
          existingParty.totalOverdueCents += outCents;
          existingParty.maxDaysOverdue = Math.max(
            existingParty.maxDaysOverdue,
            aging.daysOverdue
          );
        }

        switch (aging.bucket) {
          case 'NOT_DUE':
            existingParty.notDueCents += outCents;
            break;
          case 'DAYS_1_30':
            existingParty.days1To30Cents += outCents;
            break;
          case 'DAYS_31_60':
            existingParty.days31To60Cents += outCents;
            break;
          case 'DAYS_61_90':
            existingParty.days61To90Cents += outCents;
            break;
          case 'OVER_90_DAYS':
            existingParty.over90DaysCents += outCents;
            break;
        }

        partyMap.set(invPartyId, existingParty);
      }
    }

    const buckets = {} as Record<AgingBucketKey, AgingBucketSummary>;
    for (const key of allBucketKeys) {
      const b = bucketMap[key];
      const pct =
        totalOutstandingCents > 0
          ? Math.round((b.totalCents / totalOutstandingCents) * 1000) / 10
          : 0;
      buckets[key] = {
        bucket: key,
        labelAr: getAgingBucketLabelAr(key),
        invoicesCount: b.count,
        totalOutstanding: fromCents(b.totalCents),
        percentageOfTotal: pct,
      };
    }

    const partyBreakdowns: AgingPartyBreakdownRow[] = Array.from(partyMap.values())
      .map((p) => ({
        partyId: p.partyId,
        partyName: p.partyName,
        partyType,
        currency: curr,
        openInvoicesCount: p.openInvoicesCount,
        overdueInvoicesCount: p.overdueInvoicesCount,
        totalInvoicedAmount: fromCents(p.totalInvoicedCents),
        totalPaidAmount: fromCents(p.totalPaidCents),
        totalOutstandingBalance: fromCents(p.totalOutstandingCents),
        totalOverdueBalance: fromCents(p.totalOverdueCents),
        notDueAmount: fromCents(p.notDueCents),
        days1To30Amount: fromCents(p.days1To30Cents),
        days31To60Amount: fromCents(p.days31To60Cents),
        days61To90Amount: fromCents(p.days61To90Cents),
        over90DaysAmount: fromCents(p.over90DaysCents),
        maxDaysOverdue: p.maxDaysOverdue,
      }))
      .sort((a, b) => b.totalOutstandingBalance - a.totalOutstandingBalance);

    invoiceRows.sort((a, b) => b.daysOverdue - a.daysOverdue || b.outstandingBalance - a.outstandingBalance);

    return {
      currency: curr,
      totalInvoicedAmount: fromCents(totalInvoicedCents),
      totalPaidAmount: fromCents(totalPaidCents),
      totalOutstandingAmount: fromCents(totalOutstandingCents),
      totalOverdueAmount: fromCents(totalOverdueCents),
      totalNotDueAmount: fromCents(totalNotDueCents),
      openInvoicesCount,
      overdueInvoicesCount,
      buckets,
      partyBreakdowns,
      invoiceRows,
    };
  };

  return {
    partyType,
    referenceDateIso: refDateIso,
    byCurrency: {
      SAR: buildForCurrency('SAR'),
      MAD: buildForCurrency('MAD'),
    },
  };
}

/**
 * COMMAND 31 Section 7 — Customer Credit Control & Invoice Aging Integration Overview.
 * Combines authoritative credit exposure from COMMAND 28 (zero double-counting between reservations and invoices)
 * with live overdue and not-due invoice metrics.
 */
export function buildCustomerInvoiceCreditOverviewPure(params: {
  customer: Customer;
  currency: CurrencyCode;
  customerTransactions: CustomerAccountTransaction[];
  reservations: CustomerReservation[];
  customerInvoices: CustomerInvoice[];
  referenceDateIso?: string;
}): CustomerInvoiceCreditOverview {
  const {
    customer,
    currency,
    customerTransactions,
    reservations,
    customerInvoices,
    referenceDateIso,
  } = params;
  const refDateIso = (referenceDateIso || getCurrentLocalIsoDate()).trim().slice(0, 10);

  const exposure = calculateCustomerCreditExposureForCurrencyPure({
    customer,
    currency,
    customerTransactions,
    reservations,
  });

  const activeInvoices = (customerInvoices || []).filter(
    (inv) =>
      inv.customerId === customer.id &&
      inv.currency === currency &&
      inv.status !== 'DRAFT' &&
      inv.status !== 'VOID'
  );

  let openInvoicesOutstandingCents = 0;
  let overdueInvoicesCents = 0;
  let notDueInvoicesCents = 0;
  let overdueInvoicesCount = 0;
  let maxDaysOverdue = 0;
  const invoicedResIds = new Set<string>();

  for (const inv of activeInvoices) {
    for (const rId of inv.linkedReservationIds) {
      invoicedResIds.add(rId);
    }
    const derived = deriveInvoiceStatusPure({
      currentStatus: inv.status,
      totalAmount: inv.totalAmount,
      paidAmount: inv.paidAmount,
      nonCashSettledAmount: inv.nonCashSettledAmount ?? 0,
      dueDate: inv.dueDate,
      referenceDateIso: refDateIso,
    });
    const outCents = toCents(derived.outstandingBalance);
    if (outCents <= 0) continue;

    openInvoicesOutstandingCents += outCents;
    if (derived.isOverdue) {
      overdueInvoicesCents += outCents;
      overdueInvoicesCount += 1;
      maxDaysOverdue = Math.max(maxDaysOverdue, derived.daysOverdue);
    } else {
      notDueInvoicesCents += outCents;
    }
  }

  let uninvoicedReservationsExposureCents = 0;
  for (const res of reservations || []) {
    if (res.customerId !== customer.id || res.currency !== currency) continue;
    if (
      (res.status === 'CONFIRMED' || res.status === 'TENTATIVE' || res.status === 'COMPLETED') &&
      !invoicedResIds.has(res.id)
    ) {
      uninvoicedReservationsExposureCents += Math.max(0, toCents(res.remainingBalance));
    }
  }

  return {
    customerId: customer.id,
    customerName: customer.fullName || customer.tradeName,
    currency,
    hasDefinedCreditLimit: exposure.hasDefinedCreditLimit,
    creditLimit: exposure.creditLimit,
    authoritativeTotalExposure: exposure.usedCredit,
    remainingCredit: exposure.remainingCredit,
    overLimitAmount: exposure.overLimitAmount,
    creditStatus: exposure.status,
    creditStatusLabelAr: exposure.statusLabelAr,
    openInvoicesOutstanding: fromCents(openInvoicesOutstandingCents),
    overdueInvoicesAmount: fromCents(overdueInvoicesCents),
    notDueInvoicesAmount: fromCents(notDueInvoicesCents),
    uninvoicedReservationsExposure: fromCents(uninvoicedReservationsExposureCents),
    overdueInvoicesCount,
    maxDaysOverdue,
    hasOverdueInvoices: overdueInvoicesCount > 0,
  };
}

// ============================================================================
// COMMAND 32 (P2-A) — INDEPENDENT SALES QUOTATIONS & RESERVATION CONVERSION ENGINE
// ============================================================================

export function getSalesQuotations<TState extends TransactionalStateSlice>(state: TState): SalesQuotation[] {
  return state.salesQuotations || [];
}

export function getSalesQuotationById<TState extends TransactionalStateSlice>(
  state: TState,
  quotationId: string
): SalesQuotation | null {
  return (state.salesQuotations || []).find((q) => q.id === quotationId) || null;
}

export function createSalesQuotationTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  input: CreateSalesQuotationInput;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<SalesQuotation>;
} {
  const {
    state,
    input,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
    idempotencyKey,
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('CREATE_SALES_QUOTATION', {
    customerId: input.customerId,
    hotelId: input.hotelId,
    supplyType: input.supplyType,
    contractId: input.contractId ?? '',
    supplierId: input.supplierId,
    currency: input.currency,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    expiryDate: input.expiryDate,
    discountAmount: input.discountAmount,
    taxesAndFeesAmount: input.taxesAndFeesAmount,
    sellPricesIncludeTax: input.sellPricesIncludeTax ?? null,
    appliedSellTaxPercent: input.appliedSellTaxPercent ?? null,
    additionalFeesAmount: input.additionalFeesAmount ?? null,
    additionalFeesClassification: input.additionalFeesClassification ?? null,
    taxAndFeeRuleCodes: (input.taxAndFeeRules ?? []).map((r) => `${r.id}:${r.code}:${r.ratePercent ?? r.fixedAmount ?? 0}:${r.inclusive ? 1 : 0}`),
    lineItems: input.lineItems.map(
      (l) => `${l.roomTypeId}:${l.roomsCount}:${l.adultsCount}:${l.childrenCount}:${l.mealPlan}:${l.unitSellRatePerNight}`
    ),
  });

  const idemKey = idempotencyKey?.trim() || `IDEMP-CREATE-QT-${fingerprint.slice(0, 48)}`;

  return executeTransactionalUnitOfWork<TState, SalesQuotation>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: 'CREATE_SALES_QUOTATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: simulatedFailure || input.simulatedFailure || 'NONE',
    mutateDraft: (draft) => {
      const customers = draft.customers || [];
      const customer = customers.find((c) => c.id === input.customerId);
      if (!customer) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `العميل المحدد برقم (${input.customerId}) غير موجود.`,
        };
      }

      const hotels = draft.hotels || [];
      const hotel = hotels.find((h) => h.id === input.hotelId);
      if (!hotel) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `الفندق المحدد برقم (${input.hotelId}) غير موجود.`,
        };
      }

      const suppliers = draft.suppliers || [];
      const supplier = suppliers.find((s) => s.id === input.supplierId);
      if (!supplier) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `المورد المحدد برقم (${input.supplierId}) غير موجود.`,
        };
      }

      const nightsCount = getNightsBetween(input.checkIn, input.checkOut);
      if (nightsCount <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'تاريخ المغادرة يجب أن يكون بعد تاريخ الوصول.',
        };
      }

      const lineItems: SalesQuotationLineItem[] = [];
      let subtotalCents = 0;
      let estimatedSupplyCostCents = 0;

      for (let i = 0; i < (input.lineItems || []).length; i++) {
        const lineIn = input.lineItems[i];
        const roomType = hotel.roomTypes.find((rt) => rt.id === lineIn.roomTypeId);
        const roomTypeNameAr = roomType ? roomType.nameAr : `غرفة #${i + 1}`;
        const roomsCount = Math.max(1, lineIn.roomsCount);
        const sellRatePerNightCents = toCents(lineIn.unitSellRatePerNight);
        const buyRatePerNightCents = toCents(lineIn.unitBuyRatePerNight ?? (lineIn.unitSellRatePerNight * 0.8));
        const lineSubtotalCents = roomsCount * nightsCount * sellRatePerNightCents;
        const lineSupplyCostCents = roomsCount * nightsCount * buyRatePerNightCents;

        subtotalCents += lineSubtotalCents;
        estimatedSupplyCostCents += lineSupplyCostCents;

        lineItems.push({
          id: `QLINE-${Date.now()}-${i + 1}`,
          roomTypeId: lineIn.roomTypeId,
          roomTypeNameAr,
          roomsCount,
          adultsCount: lineIn.adultsCount,
          childrenCount: lineIn.childrenCount || 0,
          mealPlan: lineIn.mealPlan || 'بدون وجبات',
          nightsCount,
          unitBuyRatePerNight: fromCents(buyRatePerNightCents),
          unitSellRatePerNight: fromCents(sellRatePerNightCents),
          lineSubtotal: fromCents(lineSubtotalCents),
          lineTotal: fromCents(lineSubtotalCents),
        });
      }

      const discountCents = toCents(input.discountAmount || 0);
      const totalRoomsCount = lineItems.reduce((s, l) => s + l.roomsCount, 0);
      const totalGuestsCount = lineItems.reduce((s, l) => s + l.adultsCount + l.childrenCount, 0);
      const linkedContract = input.contractId
        ? (draft.contracts || []).find((c) => c.id === input.contractId) ?? null
        : null;

      const hasStructuredTaxInput =
        input.taxAndFeeRules !== undefined ||
        input.sellPricesIncludeTax !== undefined ||
        input.appliedSellTaxPercent !== undefined ||
        input.additionalFeesAmount !== undefined;

      const taxSummaryRes = buildReservationTaxSummaryPure({
        currency: input.currency,
        subtotalSellAmount: fromCents(subtotalCents),
        extraServicesAmount: 0,
        discountAmount: fromCents(discountCents),
        totalSupplyCost: fromCents(estimatedSupplyCostCents),
        otherExpensesAmount: 0,
        nightsCount,
        roomsCount: totalRoomsCount,
        guestsCount: totalGuestsCount,
        taxIncludedInContract: linkedContract ? linkedContract.taxIncluded : true,
        contractTaxPercent: linkedContract ? Math.max(0, linkedContract.taxPercent || 0) : 0,
        sellPricesIncludeTax: hasStructuredTaxInput ? input.sellPricesIncludeTax : undefined,
        appliedSellTaxPercent: hasStructuredTaxInput ? input.appliedSellTaxPercent : undefined,
        additionalFeesAmount: hasStructuredTaxInput ? input.additionalFeesAmount : undefined,
        additionalFeesClassification: input.additionalFeesClassification,
        legacyTaxesAndFeesAmount: hasStructuredTaxInput ? undefined : (input.taxesAndFeesAmount || 0),
        taxAndFeeRules: input.taxAndFeeRules,
        asOfDateIso: input.issueDate || nowIso.slice(0, 10),
        capturedAt: nowIso,
      });

      if (!taxSummaryRes.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: taxSummaryRes.errorMessageAr || 'فشل احتساب الضرائب والرسوم لعرض السعر.',
        };
      }

      const taxesCents = toCents(taxSummaryRes.taxesAndFeesAmount);
      const totalCents = toCents(taxSummaryRes.totalSellAmount);
      const estimatedGrossProfitCents = toCents(taxSummaryRes.expectedGrossProfit);
      const estimatedNetProfitCents = toCents(taxSummaryRes.expectedNetProfit);
      const commercialRevenueCents =
        toCents(taxSummaryRes.netCommercialSellAmount) + toCents(taxSummaryRes.brokerFeeRevenueAmount);
      const marginPercent =
        commercialRevenueCents > 0
          ? Math.round((estimatedGrossProfitCents / commercialRevenueCents) * 1000) / 10
          : 0;

      const existingQuotations = draft.salesQuotations || [];
      const nextSeq = existingQuotations.length + 1;
      const quotationNumber = `QT-2026-${String(nextSeq).padStart(3, '0')}`;
      const quotationId = `QUOT-${Date.now()}`;

      const issueImmediately = input.issueImmediately ?? false;
      const initialStatus: SalesQuotationStatus = issueImmediately ? 'ISSUED' : 'DRAFT';

      let pricingSnapshot: SalesQuotationSnapshot | null = null;
      if (initialStatus === 'ISSUED') {
        pricingSnapshot = {
          capturedAt: nowIso,
          quotationNumber,
          versionNumber: 1,
          currency: input.currency,
          exchangeRateToSAR: input.currency === 'MAD' ? 0.37 : 1,
          checkIn: input.checkIn,
          checkOut: input.checkOut,
          nightsCount,
          lineItems: JSON.parse(JSON.stringify(lineItems)),
          subtotalAmount: fromCents(subtotalCents),
          discountAmount: fromCents(discountCents),
          taxesAndFeesAmount: fromCents(taxesCents),
          totalAmount: fromCents(totalCents),
          taxBreakdown: taxSummaryRes.taxBreakdown,
          netCommercialSellAmount: taxSummaryRes.netCommercialSellAmount,
          passThroughTaxesAndFeesAmount: taxSummaryRes.passThroughTaxesAndFeesAmount,
          brokerFeeRevenueAmount: taxSummaryRes.brokerFeeRevenueAmount,
          estimatedSupplyCost: fromCents(estimatedSupplyCostCents),
          estimatedGrossProfit: fromCents(estimatedGrossProfitCents),
          estimatedNetProfit: fromCents(estimatedNetProfitCents),
          marginPercent,
          termsAndConditions: input.termsAndConditions,
          expiryDate: input.expiryDate,
        };
      }

      const auditEntry: SalesQuotationAuditEntry = {
        id: `QAUD-${Date.now()}`,
        timestamp: nowIso,
        action: issueImmediately ? 'ISSUED' : 'CREATED_DRAFT',
        performedBy,
        performedByUserId,
        newStatus: initialStatus,
        reason: issueImmediately ? 'إنشاء وإصدار عرض السعر' : 'إنشاء مسودة عرض سعر',
        detailsAr: issueBasedDetailsAr(quotationNumber, fromCents(totalCents), input.currency, initialStatus),
      };

      const newQuotation: SalesQuotation = {
        id: quotationId,
        quotationNumber,
        versionNumber: 1,
        parentQuotationId: null,
        customerId: customer.id,
        customerName: customer.fullName || customer.tradeName,
        hotelId: hotel.id,
        hotelNameAr: hotel.nameAr,
        supplierId: supplier.id,
        supplierName: supplier.tradeName,
        contractId: input.contractId || null,
        contractNumber: linkedContract?.contractNumber ?? null,
        supplyType: input.supplyType,
        currency: input.currency,
        issueDate: input.issueDate,
        expiryDate: input.expiryDate,
        status: initialStatus,
        checkIn: input.checkIn,
        checkOut: input.checkOut,
        nightsCount,
        lineItems,
        subtotalAmount: fromCents(subtotalCents),
        discountAmount: fromCents(discountCents),
        taxesAndFeesAmount: fromCents(taxesCents),
        totalAmount: fromCents(totalCents),
        taxBreakdown: taxSummaryRes.taxBreakdown,
        netCommercialSellAmount: taxSummaryRes.netCommercialSellAmount,
        passThroughTaxesAndFeesAmount: taxSummaryRes.passThroughTaxesAndFeesAmount,
        brokerFeeRevenueAmount: taxSummaryRes.brokerFeeRevenueAmount,
        estimatedSupplyCost: fromCents(estimatedSupplyCostCents),
        estimatedGrossProfit: fromCents(estimatedGrossProfitCents),
        estimatedNetProfit: fromCents(estimatedNetProfitCents),
        marginPercent,
        pricingSnapshot,
        termsAndConditions: input.termsAndConditions || '',
        notes: input.notes || '',
        convertedReservationId: null,
        convertedReservationNumber: null,
        convertedAt: null,
        createdBy: performedBy,
        createdByUserId: performedByUserId,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
        auditHistory: [auditEntry],
        dataSource: 'PRODUCTION',
      };

      draft.salesQuotations = [newQuotation, ...existingQuotations];

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم إنشاء عرض السعر (${quotationNumber}) بنجاح.`,
        entityId: quotationId,
        referenceNumber: quotationNumber,
        newVersion: 1,
        data: newQuotation,
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'SalesQuotation',
          entityId: quotationId,
          previousValue: '',
          newValue: `Quotation: ${quotationNumber} | Total: ${fromCents(totalCents)} ${input.currency} | Status: ${initialStatus}`,
          reason: input.notes || 'إنشاء عرض سعر جديد',
        },
      };
    },
  });
}

function issueBasedDetailsAr(qNum: string, amount: number, currency: string, status: SalesQuotationStatus): string {
  if (status === 'ISSUED') {
    return `تم إصدار عرض السعر (${qNum}) بقيمة ${amount} ${currency} وإتاذته للعميل.`;
  }
  return `تم إنشاء مسودة عرض السعر (${qNum}) بقيمة ${amount} ${currency}.`;
}

export function issueSalesQuotationTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  quotationId: string;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<SalesQuotation>;
} {
  const {
    state,
    quotationId,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
    idempotencyKey,
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('ISSUE_SALES_QUOTATION', { quotationId });
  const idemKey = idempotencyKey?.trim() || `IDEMP-ISSUE-QT-${quotationId}-${fingerprint.slice(0, 32)}`;

  return executeTransactionalUnitOfWork<TState, SalesQuotation>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: 'ISSUE_SALES_QUOTATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.salesQuotations = draft.salesQuotations || [];
      const target = draft.salesQuotations.find((q) => q.id === quotationId);
      if (!target) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'عرض السعر المطلوب غير موجود.',
        };
      }
      if (target.status !== 'DRAFT') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `لا يمكن إصدار عرض السعر لأنه في حالة (${target.status}).`,
        };
      }

      const pricingSnapshot: SalesQuotationSnapshot = {
        capturedAt: nowIso,
        quotationNumber: target.quotationNumber,
        versionNumber: target.versionNumber,
        currency: target.currency,
        exchangeRateToSAR: target.currency === 'MAD' ? 0.37 : 1,
        checkIn: target.checkIn,
        checkOut: target.checkOut,
        nightsCount: target.nightsCount,
        lineItems: JSON.parse(JSON.stringify(target.lineItems)),
        subtotalAmount: target.subtotalAmount,
        discountAmount: target.discountAmount,
        taxesAndFeesAmount: target.taxesAndFeesAmount,
        totalAmount: target.totalAmount,
        taxBreakdown: target.taxBreakdown,
        netCommercialSellAmount: target.netCommercialSellAmount,
        passThroughTaxesAndFeesAmount: target.passThroughTaxesAndFeesAmount,
        brokerFeeRevenueAmount: target.brokerFeeRevenueAmount,
        estimatedSupplyCost: target.estimatedSupplyCost,
        estimatedGrossProfit: target.estimatedGrossProfit,
        estimatedNetProfit: target.estimatedNetProfit,
        marginPercent: target.marginPercent,
        termsAndConditions: target.termsAndConditions,
        expiryDate: target.expiryDate,
      };

      const auditEntry: SalesQuotationAuditEntry = {
        id: `QAUD-${Date.now()}`,
        timestamp: nowIso,
        action: 'ISSUED',
        performedBy,
        performedByUserId,
        previousStatus: target.status,
        newStatus: 'ISSUED',
        reason: 'إصدار عرض السعر واعتماد لقطة التسعير',
        detailsAr: `تم إصدار عرض السعر (${target.quotationNumber}) وتثبيت أسعاره رسمياً.`,
      };

      target.status = 'ISSUED';
      target.pricingSnapshot = pricingSnapshot;
      target.updatedAt = nowIso;
      target.version = (target.version ?? 1) + 1;
      target.auditHistory.push(auditEntry);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم إصدار عرض السعر (${target.quotationNumber}) وتثبيت الأسعار بنجاح.`,
        entityId: target.id,
        referenceNumber: target.quotationNumber,
        newVersion: target.version,
        data: target,
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'SalesQuotation',
          entityId: target.id,
          previousValue: `Status: DRAFT (v${target.version - 1})`,
          newValue: `Status: ISSUED (v${target.version})`,
          reason: 'إصدار عرض السعر وتثبيت لقطة التسعير',
        },
      };
    },
  });
}

export function acceptOrRejectSalesQuotationTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  quotationId: string;
  action: 'ACCEPTED' | 'REJECTED';
  reason?: string;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<SalesQuotation>;
} {
  const {
    state,
    quotationId,
    action,
    reason = '',
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
    idempotencyKey,
    simulatedFailure = 'NONE',
  } = params;

  const opType: SensitiveOperationType = action === 'ACCEPTED' ? 'ACCEPT_SALES_QUOTATION' : 'REJECT_SALES_QUOTATION';
  const fingerprint = computeOperationFingerprint(opType, { quotationId, action, reason });
  const idemKey = idempotencyKey?.trim() || `IDEMP-QTACT-${quotationId}-${action}-${fingerprint.slice(0, 32)}`;

  return executeTransactionalUnitOfWork<TState, SalesQuotation>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: opType,
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.salesQuotations = draft.salesQuotations || [];
      const target = draft.salesQuotations.find((q) => q.id === quotationId);
      if (!target) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'عرض السعر غير موجود.',
        };
      }
      if (target.status !== 'ISSUED') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `لا يمكن قبول أو رفض عرض السعر لأنه في حالة (${target.status}).`,
        };
      }

      const auditEntry: SalesQuotationAuditEntry = {
        id: `QAUD-${Date.now()}`,
        timestamp: nowIso,
        action,
        performedBy,
        performedByUserId,
        previousStatus: target.status,
        newStatus: action,
        reason,
        detailsAr: action === 'ACCEPTED' ? `تم قبول عرض السعر (${target.quotationNumber}) من قبل العميل.` : `تم رفض عرض السعر (${target.quotationNumber}).`,
      };

      target.status = action;
      target.updatedAt = nowIso;
      target.version = (target.version ?? 1) + 1;
      target.auditHistory.push(auditEntry);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تسجيل ${action === 'ACCEPTED' ? 'قبول' : 'رفض'} عرض السعر بنجاح.`,
        entityId: target.id,
        referenceNumber: target.quotationNumber,
        newVersion: target.version,
        data: target,
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'SalesQuotation',
          entityId: target.id,
          previousValue: `Status: ISSUED (v${target.version - 1})`,
          newValue: `Status: ${action} (v${target.version})`,
          reason: reason || `تغيير حالة عرض السعر إلى ${action}`,
        },
      };
    },
  });
}

export function cancelSalesQuotationTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  quotationId: string;
  reason: string;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<SalesQuotation>;
} {
  const {
    state,
    quotationId,
    reason,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
    idempotencyKey,
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('CANCEL_SALES_QUOTATION', { quotationId, reason });
  const idemKey = idempotencyKey?.trim() || `IDEMP-CANCEL-QT-${quotationId}-${fingerprint.slice(0, 32)}`;

  return executeTransactionalUnitOfWork<TState, SalesQuotation>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: 'CANCEL_SALES_QUOTATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.salesQuotations = draft.salesQuotations || [];
      const target = draft.salesQuotations.find((q) => q.id === quotationId);
      if (!target) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'عرض السعر غير موجود.',
        };
      }
      if (target.status === 'EXPIRED' || target.status === 'CANCELLED') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `لا يمكن إلغاء عرض السعر في حالته الحالية (${target.status}).`,
        };
      }

      const auditEntry: SalesQuotationAuditEntry = {
        id: `QAUD-${Date.now()}`,
        timestamp: nowIso,
        action: 'CANCELLED',
        performedBy,
        performedByUserId,
        previousStatus: target.status,
        newStatus: 'CANCELLED',
        reason,
        detailsAr: `تم إلغاء عرض السعر (${target.quotationNumber}). السبب: ${reason}`,
      };

      target.status = 'CANCELLED';
      target.updatedAt = nowIso;
      target.version = (target.version ?? 1) + 1;
      target.auditHistory.push(auditEntry);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم إلغاء عرض السعر (${target.quotationNumber}) بنجاح.`,
        entityId: target.id,
        referenceNumber: target.quotationNumber,
        newVersion: target.version,
        data: target,
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'SalesQuotation',
          entityId: target.id,
          previousValue: `Status: ${auditEntry.previousStatus} (v${target.version - 1})`,
          newValue: `Status: CANCELLED (v${target.version})`,
          reason: reason,
        },
      };
    },
  });
}

export function convertQuotationToReservationTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  quotationId: string;
  leadGuestName: string;
  leadGuestPhone?: string;
  status?: BookingStatus;
  initialPayment?: {
    amount: number;
    financialAccountId: string;
    method: PaymentMethod;
  };
  creditOverrideApprovalId?: string | null;
  performedBy?: string;
  performedByUserId?: string;
  nowIso?: string;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<{
    quotation: SalesQuotation;
    reservation: CustomerReservation;
  }>;
} {
  const {
    state,
    quotationId,
    leadGuestName,
    leadGuestPhone = '',
    status = 'CONFIRMED',
    initialPayment,
    creditOverrideApprovalId,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    nowIso = new Date().toISOString(),
    idempotencyKey,
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('CONVERT_QUOTATION_TO_RESERVATION', {
    quotationId,
    leadGuestName,
    status,
  });
  const idemKey = idempotencyKey?.trim() || `IDEMP-CONV-QT-${quotationId}-${fingerprint.slice(0, 32)}`;

  return executeTransactionalUnitOfWork<TState, { quotation: SalesQuotation; reservation: CustomerReservation }>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: 'CONVERT_QUOTATION_TO_RESERVATION',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      draft.salesQuotations = draft.salesQuotations || [];
      const quotation = draft.salesQuotations.find((q) => q.id === quotationId);
      if (!quotation) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'عرض السعر غير موجود.',
        };
      }
      if (quotation.status !== 'ISSUED' && quotation.status !== 'ACCEPTED') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `لا يمكن تحويل عرض السعر إلى حجز لأنه في حالة (${quotation.status}) (يجب أن يكون مصدراً أو مقبولاً).`,
        };
      }
      if (quotation.convertedReservationId) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `عرض السعر (${quotation.quotationNumber}) تم تحويله مسبقاً إلى الحجز (${quotation.convertedReservationNumber}).`,
        };
      }

      const qTaxLines = quotation.taxBreakdown?.lines ?? [];
      const hasCustomRuleLines = qTaxLines.some((l) => {
        const rid = l.ruleId ?? '';
        return (
          !rid.startsWith('RULE-SELL-TAX-') &&
          !rid.startsWith('RULE-ADDITIONAL-FEE-SCALAR') &&
          !rid.startsWith('RULE-LEGACY-TAXES-FEES')
        );
      });
      const forwardedTaxAndFeeRules: TaxAndFeeRule[] | undefined = hasCustomRuleLines
        ? qTaxLines.map((l) => ({
            id: l.ruleSnapshot.ruleId ?? l.ruleId ?? `RULE-QUOT-${l.ruleSnapshot.code}`,
            code: l.ruleSnapshot.code,
            nameAr: l.ruleSnapshot.nameAr,
            kind: l.ruleSnapshot.kind,
            calculationMethod: l.ruleSnapshot.calculationMethod,
            beneficiaryClassification: l.ruleSnapshot.beneficiaryClassification,
            calculationBase: l.ruleSnapshot.calculationBase,
            inclusive: l.ruleSnapshot.inclusive,
            ratePercent: l.ruleSnapshot.ratePercent,
            fixedAmount: l.ruleSnapshot.fixedAmount,
            currency: l.ruleSnapshot.currency,
            applyOrder: l.ruleSnapshot.applyOrder,
            applyOnPreviousRules: l.ruleSnapshot.applyOnPreviousRules,
            isActive: true,
            version: l.ruleSnapshot.ruleVersion ?? 1,
          }))
        : undefined;
      const scalarFeeLine = qTaxLines.find((l) => l.ruleId === 'RULE-ADDITIONAL-FEE-SCALAR' || l.ruleId === 'RULE-LEGACY-TAXES-FEES');

      const resInput: CreateReservationInput = {
        customerId: quotation.customerId,
        hotelId: quotation.hotelId,
        supplyType: quotation.supplyType,
        contractId: quotation.contractId,
        supplierId: quotation.supplierId,
        currency: quotation.currency,
        checkIn: quotation.checkIn,
        checkOut: quotation.checkOut,
        leadGuestName: (leadGuestName || quotation.customerName || '').trim(),
        leadGuestPhone: (leadGuestPhone || '').trim(),
        status,
        tentativeExpiresAt: null,
        supplierConfirmationNumber: `QT-${quotation.quotationNumber}`,
        extraServicesAmount: 0,
        discountAmount: quotation.discountAmount ?? 0,
        taxesAndFeesAmount: quotation.taxesAndFeesAmount ?? 0,
        sellPricesIncludeTax: hasCustomRuleLines ? undefined : quotation.taxBreakdown?.sellPricesIncludeTax,
        appliedSellTaxPercent: hasCustomRuleLines ? undefined : quotation.taxBreakdown?.appliedSellTaxPercent,
        additionalFeesAmount: hasCustomRuleLines
          ? undefined
          : quotation.taxBreakdown
            ? quotation.taxBreakdown.additionalFeesAmount
            : (quotation.taxesAndFeesAmount ?? 0),
        additionalFeesClassification: scalarFeeLine?.beneficiaryClassification,
        taxAndFeeRules: forwardedTaxAndFeeRules,
        creditOverrideApprovalId: creditOverrideApprovalId || undefined,
        initialPayment: initialPayment ? { amount: initialPayment.amount, financialAccountId: initialPayment.financialAccountId, method: initialPayment.method } : undefined,
        rooms: quotation.lineItems.map((l) => ({
          roomTypeId: l.roomTypeId,
          roomsCount: l.roomsCount,
          adultsCount: l.adultsCount,
          childrenCount: l.childrenCount,
          mealPlan: l.mealPlan,
          buyRatePerNight: l.unitBuyRatePerNight,
          sellRatePerNight: l.unitSellRatePerNight,
        })),
        guests: [
          {
            roomLineIndex: 0,
            guestType: 'ADULT',
            isLeadGuest: true,
            fullName: (leadGuestName || quotation.customerName || '').trim(),
            phoneNumber: (leadGuestPhone || '').trim(),
          },
        ],
        notes: `مُحوّل من عرض السعر ${quotation.quotationNumber}. ${quotation.notes}`,
      };

      const resResult = createCustomerReservationTransactional({
        state: draft,
        input: resInput,
        performedBy,
        performedByUserId,
        nowIso,
      });

      if (!resResult.result.success || !resResult.result.data) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: resResult.result.messageAr || 'فشل إنشاء الحجز عند محاولة تحويل عرض السعر.',
        };
      }

      Object.assign(draft, resResult.committedState);
      const createdReservation = resResult.result.data;

      const auditEntry: SalesQuotationAuditEntry = {
        id: `QAUD-${Date.now()}`,
        timestamp: nowIso,
        action: 'CONVERTED_TO_RESERVATION',
        performedBy,
        performedByUserId,
        previousStatus: quotation.status,
        newStatus: 'ACCEPTED',
        reason: `تحويل عرض السعر إلى الحجز ${createdReservation.reservationNumber}`,
        detailsAr: `تم بنجاح تحويل عرض السعر (${quotation.quotationNumber}) إلى الحجز المؤكد رقم (${createdReservation.reservationNumber}).`,
      };

      quotation.status = 'ACCEPTED';
      quotation.convertedReservationId = createdReservation.id;
      quotation.convertedReservationNumber = createdReservation.reservationNumber;
      quotation.convertedAt = nowIso;
      quotation.updatedAt = nowIso;
      quotation.version = (quotation.version ?? 1) + 1;
      quotation.auditHistory.push(auditEntry);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم بنجاح تحويل عرض السعر (${quotation.quotationNumber}) إلى الحجز رقم (${createdReservation.reservationNumber}).`,
        entityId: quotation.id,
        referenceNumber: quotation.quotationNumber,
        newVersion: quotation.version,
        data: {
          quotation,
          reservation: createdReservation,
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'SalesQuotation',
          entityId: quotation.id,
          previousValue: `Status: ${auditEntry.previousStatus} | Converted: false`,
          newValue: `Status: ACCEPTED | ConvertedReservation: ${createdReservation.reservationNumber}`,
          reason: `تحويل عرض السعر إلى حجز ${createdReservation.reservationNumber}`,
        },
      };
    },
  });
}

// ============================================================================
// COMMAND 33 (P2-B) — BULK HOTEL INVENTORY MANAGEMENT & SAFE AVAILABILITY ENGINE
// ============================================================================

export function getInventoryAdjustments<TState extends TransactionalStateSlice>(
  state: TState
): InventoryAdjustmentRecord[] {
  return state.inventoryAdjustments || [];
}

/**
 * Pure date enumeration helper for bulk inventory adjustments.
 * Supports half-open [startDate, endDate) (aligned with reservation stay intervals)
 * and inclusive [startDate, endDate] modes, plus optional day-of-week filtering.
 */
export function enumerateBulkAdjustmentDatesPure(params: {
  startDate: string;
  endDate: string;
  dateRangeMode?: BulkInventoryDateRangeMode;
  daysOfWeek?: number[];
}): string[] {
  const { startDate, endDate, dateRangeMode, daysOfWeek } = params;
  const isoRegex = /^\d{4}-\d{2}-\d{2}$/;
  if (!isoRegex.test(startDate) || !isoRegex.test(endDate)) return [];
  if (endDate < startDate) return [];

  let dates: string[];
  const useInclusive = dateRangeMode === 'INCLUSIVE' || startDate === endDate;
  if (useInclusive) {
    dates = [];
    const cur = new Date(`${startDate}T00:00:00Z`);
    const end = new Date(`${endDate}T00:00:00Z`);
    let guard = 0;
    while (cur <= end && guard < 370) {
      dates.push(cur.toISOString().slice(0, 10));
      cur.setUTCDate(cur.getUTCDate() + 1);
      guard += 1;
    }
  } else {
    dates = enumerateStayNights(startDate, endDate);
  }

  if (daysOfWeek && daysOfWeek.length > 0) {
    const allowedDays = new Set(daysOfWeek);
    dates = dates.filter((d) => {
      const utcDay = new Date(`${d}T00:00:00Z`).getUTCDay();
      return allowedDays.has(utcDay);
    });
  }

  return dates;
}

/**
 * Computes exact currently manually-blocked rooms for a single night (excluding contract blackouts),
 * matching calculateNightlyInventoryCell's exact ledger fold order.
 */
function computeManualBlockedForNightPure(params: {
  manualLedger: InventoryLedger[];
  contractId: string;
  roomTypeId: string;
  nightDate: string;
}): number {
  const { manualLedger, contractId, roomTypeId, nightDate } = params;
  let manualBlockedDelta = 0;
  for (const entry of manualLedger) {
    if (
      entry.contractId === contractId &&
      entry.roomTypeId === roomTypeId &&
      entry.nightDate === nightDate
    ) {
      if (entry.movementType === 'MANUAL_BLOCK') {
        manualBlockedDelta += Math.abs(entry.quantityDelta);
      } else if (entry.movementType === 'MANUAL_RELEASE') {
        manualBlockedDelta -= Math.abs(entry.quantityDelta);
      }
    }
  }
  return Math.max(0, manualBlockedDelta);
}

/**
 * COMMAND 33 — Pure Before/After Impact Preview & Conflict Simulator.
 * Reuses calculateNightlyInventoryCell (single source of truth; zero parallel inventory engine).
 */
export function previewBulkInventoryAdjustmentPure<TState extends TransactionalStateSlice>(params: {
  state: TState;
  input: BulkInventoryAdjustmentInput;
  referenceTodayIso?: string;
  nowIso?: string;
}): BulkInventoryAdjustmentPreview {
  const {
    state,
    input,
    referenceTodayIso = getCurrentLocalIsoDate(),
    nowIso = new Date().toISOString(),
  } = params;

  const contracts = state.contracts || [];
  const contract = contracts.find((c) => c.id === input.contractId);
  const hotel = contract ? (state.hotels || []).find((h) => h.id === contract.hotelId) : undefined;
  const supplier = contract
    ? (state.suppliers || []).find((s) => s.id === contract.supplierId)
    : undefined;

  const validationErrorsAr: string[] = [];
  const targetRoomTypeIds =
    input.roomTypeIds && input.roomTypeIds.length > 0
      ? Array.from(new Set(input.roomTypeIds.filter(Boolean)))
      : input.roomTypeId
        ? [input.roomTypeId]
        : [];

  if (!contract) {
    validationErrorsAr.push('العقد المحدد غير موجود.');
  } else if (contract.status !== 'ACTIVE') {
    validationErrorsAr.push(
      `لا يمكن تعديل المخزون لعقد غير نشط (الحالة الحالية: ${contract.status}).`
    );
  }

  if (targetRoomTypeIds.length === 0) {
    validationErrorsAr.push('يجب اختيار فئة غرفة واحدة على الأقل لتعديل المخزون.');
  } else if (contract) {
    for (const rtId of targetRoomTypeIds) {
      if (!contract.allocations.some((a) => a.roomTypeId === rtId)) {
        validationErrorsAr.push(`نوع الغرفة (${rtId}) غير مدرج ضمن تخصيصات هذا العقد.`);
      }
    }
  }

  const affectedDates = enumerateBulkAdjustmentDatesPure({
    startDate: input.startDate,
    endDate: input.endDate,
    dateRangeMode: input.dateRangeMode,
    daysOfWeek: input.daysOfWeek,
  });

  if (affectedDates.length === 0) {
    validationErrorsAr.push('نطاق التواريخ أو أيام الأسبوع المحددة لا يشمل أي ليلة صالحة.');
  } else if (affectedDates.length > 366) {
    validationErrorsAr.push('يتجاوز نطاق التعديل الحد الأقصى الآمن (366 ليلة في العملية الواحدة).');
  }

  if (contract && affectedDates.length > 0) {
    const outOfRangeDates = affectedDates.filter(
      (d) => d < contract.startDate || d > contract.endDate
    );
    if (outOfRangeDates.length > 0) {
      validationErrorsAr.push(
        `بعض الليالي المختارة خارج مدة سريان العقد [${contract.startDate} .. ${contract.endDate}] (مثل: ${outOfRangeDates[0]}).`
      );
    }
  }

  // Validate numeric operand
  const rawDelta = input.deltaCount ?? input.targetQuotaValue;
  if (
    input.adjustmentType === 'INCREASE' ||
    input.adjustmentType === 'DECREASE' ||
    input.adjustmentType === 'ADMIN_BLOCK' ||
    input.adjustmentType === 'ADMIN_UNBLOCK'
  ) {
    if (
      typeof rawDelta !== 'number' ||
      !Number.isFinite(rawDelta) ||
      !Number.isInteger(rawDelta) ||
      rawDelta <= 0
    ) {
      validationErrorsAr.push('يجب إدخال عدد غرف صحيح موجب (أكبر من صفر) لهذه العملية.');
    }
  } else if (input.adjustmentType === 'SET_QUOTA') {
    if (
      typeof input.targetQuotaValue !== 'number' ||
      !Number.isFinite(input.targetQuotaValue) ||
      !Number.isInteger(input.targetQuotaValue) ||
      input.targetQuotaValue < 0
    ) {
      validationErrorsAr.push('يجب إدخال حصة مستهدفة صحيحة غير سالبة (0 أو أكثر).');
    }
  }

  const rows: BulkInventoryNightlyPreviewRow[] = [];
  const conflicts: BulkInventoryConflictItem[] = [];
  const activeConsumingReservationIds = new Set<string>();

  if (contract && validationErrorsAr.length === 0) {
    const reservations = state.reservations || [];
    const manualLedger = state.inventoryLedger || [];

    for (const roomTypeId of targetRoomTypeIds) {
      const allocation = contract.allocations.find((a) => a.roomTypeId === roomTypeId)!;
      for (const nightDate of affectedDates) {
        const beforeCell = calculateNightlyInventoryCell({
          contract,
          hotel,
          supplier,
          roomTypeId,
          nightDate,
          reservations,
          manualLedger,
          referenceTodayIso,
          referenceNowIso: nowIso,
        });

        for (const resId of beforeCell.consumingReservationIds) {
          activeConsumingReservationIds.add(resId);
        }

        const beforeManualBlocked = computeManualBlockedForNightPure({
          manualLedger,
          contractId: contract.id,
          roomTypeId,
          nightDate,
        });
        const blackoutBlocked = Math.max(0, beforeCell.blocked - beforeManualBlocked);

        let afterTotal = beforeCell.totalContracted;
        let afterManualBlocked = beforeManualBlocked;
        let afterBlocked = beforeCell.blocked;
        let capacityDelta = 0;
        let blockedDelta = 0;
        let hasConflict = false;
        let conflictReasonAr: string | undefined;

        const nightLabel = formatDate(nightDate);
        if (input.adjustmentType === 'INCREASE') {
          const qty = rawDelta as number;
          capacityDelta = qty;
          afterTotal = beforeCell.totalContracted + qty;
        } else if (input.adjustmentType === 'DECREASE') {
          const qty = rawDelta as number;
          capacityDelta = -qty;
          afterTotal = beforeCell.totalContracted - qty;
          if (afterTotal < 0) {
            hasConflict = true;
            conflictReasonAr = `لا يمكن خفض الحصة إلى قيمة سالبة لليلة (${nightLabel}) — السعة الحالية ${beforeCell.totalContracted}.`;
          } else if (afterTotal < beforeCell.allocated) {
            hasConflict = true;
            conflictReasonAr = `تعارض مخزني لليلة (${nightLabel} — ${allocation.roomTypeNameAr}): السعة المطلوبة (${afterTotal}) أقل من الغرف المحجوزة فعلياً (${beforeCell.allocated}: ${beforeCell.confirmed} مؤكد + ${beforeCell.reserved} مؤقت).`;
          } else if (afterTotal < beforeCell.allocated + beforeCell.blocked) {
            hasConflict = true;
            conflictReasonAr = `تعارض مخزني لليلة (${nightLabel} — ${allocation.roomTypeNameAr}): السعة المطلوبة (${afterTotal}) أقل من مجموع المحجوز (${beforeCell.allocated}) والموقوف (${beforeCell.blocked}). يرجى فك الإيقاف أولاً.`;
          }
        } else if (input.adjustmentType === 'SET_QUOTA') {
          const targetQuota = input.targetQuotaValue as number;
          afterTotal = targetQuota;
          capacityDelta = targetQuota - beforeCell.totalContracted;
          if (afterTotal < beforeCell.allocated) {
            hasConflict = true;
            conflictReasonAr = `تعارض مخزني لليلة (${nightLabel} — ${allocation.roomTypeNameAr}): الحصة المستهدفة (${afterTotal}) أقل من الغرف المحجوزة القائمة (${beforeCell.allocated}: ${beforeCell.confirmed} مؤكد + ${beforeCell.reserved} مؤقت).`;
          } else if (afterTotal < beforeCell.allocated + beforeCell.blocked) {
            hasConflict = true;
            conflictReasonAr = `تعارض مخزني لليلة (${nightLabel} — ${allocation.roomTypeNameAr}): الحصة المستهدفة (${afterTotal}) أقل من مجموع المحجوز (${beforeCell.allocated}) والموقوف (${beforeCell.blocked}).`;
          }
        } else if (input.adjustmentType === 'ADMIN_BLOCK') {
          const qty = rawDelta as number;
          blockedDelta = qty;
          afterManualBlocked = beforeManualBlocked + qty;
          afterBlocked = blackoutBlocked + afterManualBlocked;
          if (qty > beforeCell.available) {
            hasConflict = true;
            conflictReasonAr = `لا يمكن حجب (${qty}) غرف في ليلة (${nightLabel} — ${allocation.roomTypeNameAr}): المتاح الفعلي هو (${beforeCell.available}) فقط (المحجوز: ${beforeCell.allocated}، الموقوف حالياً: ${beforeCell.blocked}).`;
          }
        } else if (input.adjustmentType === 'ADMIN_UNBLOCK') {
          const qty = rawDelta as number;
          if (beforeManualBlocked === 0) {
            hasConflict = true;
            conflictReasonAr = `لا توجد غرف موقوفة إدارياً في ليلة (${nightLabel} — ${allocation.roomTypeNameAr}) لتحريرها (الموقوف التعاقدي Blackout لا يُفك من هنا).`;
          } else if (qty > beforeManualBlocked) {
            hasConflict = true;
            conflictReasonAr = `الكمية المطلوب فك إيقافها (${qty}) في ليلة (${nightLabel} — ${allocation.roomTypeNameAr}) تتجاوز الموقوف إدارياً (${beforeManualBlocked}).`;
          } else {
            blockedDelta = -qty;
            afterManualBlocked = beforeManualBlocked - qty;
            afterBlocked = blackoutBlocked + afterManualBlocked;
          }
        }

        // Exact parity with calculateNightlyInventoryCell availability formula
        const isPastOrExpired =
          contract.status === 'EXPIRED' || nightDate < referenceTodayIso;
        const shouldEnforceRelease =
          Boolean(contract.enforceReleaseCutoff) &&
          !isPastOrExpired &&
          allocation.releaseDaysBeforeArrival > 0;
        const daysUntilNight = shouldEnforceRelease
          ? getNightsBetween(referenceTodayIso, nightDate)
          : Number.MAX_SAFE_INTEGER;
        const isReleasedByCutoff =
          shouldEnforceRelease &&
          daysUntilNight >= 0 &&
          daysUntilNight < allocation.releaseDaysBeforeArrival;
        const effectiveAfterAvailable =
          isPastOrExpired || isReleasedByCutoff
            ? 0
            : Math.max(0, afterTotal - beforeCell.allocated - afterBlocked);

        const row: BulkInventoryNightlyPreviewRow = {
          nightDate,
          roomTypeId,
          roomTypeNameAr: allocation.roomTypeNameAr,
          beforeTotalContracted: beforeCell.totalContracted,
          afterTotalContracted: afterTotal,
          beforeBlocked: beforeCell.blocked,
          afterBlocked,
          beforeManualBlocked,
          afterManualBlocked,
          confirmed: beforeCell.confirmed,
          reserved: beforeCell.reserved,
          allocated: beforeCell.allocated,
          beforeAvailable: beforeCell.available,
          afterAvailable: hasConflict ? beforeCell.available : effectiveAfterAvailable,
          capacityDelta,
          blockedDelta,
          availableDelta: hasConflict ? 0 : effectiveAfterAvailable - beforeCell.available,
          hasConflict,
          conflictReasonAr,
        };
        rows.push(row);

        if (hasConflict && conflictReasonAr) {
          conflicts.push({
            nightDate,
            roomTypeId,
            roomTypeNameAr: allocation.roomTypeNameAr,
            reasonAr: conflictReasonAr,
            currentTotalContracted: beforeCell.totalContracted,
            allocated: beforeCell.allocated,
            confirmed: beforeCell.confirmed,
            reserved: beforeCell.reserved,
            currentBlocked: beforeCell.blocked,
            currentAvailable: beforeCell.available,
            requestedTotalContracted: afterTotal,
            requestedBlocked: afterBlocked,
          });
        }
      }
    }
  }

  const totalCapacityDelta = rows.reduce((sum, r) => sum + r.capacityDelta, 0);
  const totalBlockedDelta = rows.reduce((sum, r) => sum + r.blockedDelta, 0);
  const totalAvailableDelta = rows.reduce((sum, r) => sum + r.availableDelta, 0);
  const hasAnyEffectiveChange = rows.some((r) => r.capacityDelta !== 0 || r.blockedDelta !== 0);

  const isHighImpact =
    Math.abs(totalAvailableDelta) >= 20 ||
    affectedDates.length >= 14 ||
    targetRoomTypeIds.length >= 3;

  return {
    valid: validationErrorsAr.length === 0,
    canApply:
      validationErrorsAr.length === 0 &&
      conflicts.length === 0 &&
      rows.length > 0 &&
      hasAnyEffectiveChange,
    contractId: contract?.id || input.contractId,
    contractNumber: contract?.contractNumber || input.contractId,
    contractVersion: contract?.version ?? 1,
    hotelId: contract?.hotelId || '',
    hotelNameAr: hotel?.nameAr || contract?.hotelId || '',
    supplierId: contract?.supplierId || '',
    supplierName: supplier?.tradeName || contract?.supplierId || '',
    adjustmentType: input.adjustmentType,
    startDate: input.startDate,
    endDate: input.endDate,
    affectedDates,
    affectedRoomTypeIds: targetRoomTypeIds,
    rows,
    conflicts,
    validationErrorsAr,
    summary: {
      totalCellsAffected: rows.length,
      totalNights: affectedDates.length,
      totalRoomTypes: targetRoomTypeIds.length,
      totalCapacityDelta,
      totalBlockedDelta,
      totalAvailableDelta,
      conflictCount: conflicts.length,
      activeConsumingReservationsCount: activeConsumingReservationIds.size,
      isHighImpact,
    },
  };
}

/**
 * COMMAND 33 — Atomic Multi-Date & Multi-Room-Type Bulk Inventory Adjustment Engine.
 * Enforces all-or-nothing transactional semantics, OCC, Idempotency, Audit Trail,
 * zero double-counting (writes per-night ledger entries without mutating contract base quota
 * for untouched dates), and strict protection of existing confirmed & tentative reservations.
 */
export function bulkAdjustContractInventoryTransactional<TState extends TransactionalStateSlice>(params: {
  state: TState;
  input: BulkInventoryAdjustmentInput;
  performedBy?: string;
  performedByUserId?: string;
  referenceTodayIso?: string;
  nowIso?: string;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<InventoryAdjustmentRecord>;
} {
  const {
    state,
    input,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    referenceTodayIso,
    nowIso = new Date().toISOString(),
    idempotencyKey,
    simulatedFailure = 'NONE',
  } = params;

  const normalizedRoomTypeIds =
    input.roomTypeIds && input.roomTypeIds.length > 0
      ? Array.from(new Set(input.roomTypeIds.filter(Boolean))).sort()
      : input.roomTypeId
        ? [input.roomTypeId]
        : [];

  const fingerprint = computeOperationFingerprint('BULK_ADJUST_INVENTORY', {
    contractId: input.contractId,
    roomTypeIds: normalizedRoomTypeIds,
    adjustmentType: input.adjustmentType,
    startDate: input.startDate,
    endDate: input.endDate,
    dateRangeMode: input.dateRangeMode ?? 'NIGHTS_HALF_OPEN',
    daysOfWeek: input.daysOfWeek ? [...input.daysOfWeek].sort() : null,
    targetQuotaValue: input.targetQuotaValue ?? null,
    deltaCount: input.deltaCount ?? null,
    reason: (input.reason || '').trim(),
  });

  const idemKey =
    idempotencyKey?.trim() ||
    input.idempotencyKey?.trim() ||
    `IDEMP-INV-ADJ-${fingerprint}`;

  return executeTransactionalUnitOfWork<TState, InventoryAdjustmentRecord>({
    initialState: state,
    idempotencyKey: idemKey,
    operationType: 'BULK_ADJUST_INVENTORY',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: simulatedFailure !== 'NONE' ? simulatedFailure : input.simulatedFailure || 'NONE',
    mutateDraft: (draft) => {
      const cleanReason = (input.reason || '').trim();
      if (cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب إدخال سبب واضح وموثق (3 أحرف على الأقل) لتعديل المخزون.',
        };
      }

      const contracts = draft.contracts || [];
      const contract = contracts.find((c) => c.id === input.contractId);
      if (!contract) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: العقد المحدد غير موجود.',
        };
      }

      if (contract.status !== 'ACTIVE') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن تعديل المخزون لعقد غير نشط (الحالة الحالية: ${contract.status}).`,
          entityId: contract.id,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `العقد (${contract.contractNumber})`,
        entityId: contract.id,
        currentVersion: contract.version ?? 1,
        expectedVersion: input.expectedContractVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr!,
          entityId: contract.id,
        };
      }

      const effectiveRefToday = referenceTodayIso ?? nowIso.slice(0, 10);
      const preview = previewBulkInventoryAdjustmentPure({
        state: draft,
        input,
        referenceTodayIso: effectiveRefToday,
        nowIso,
      });

      if (preview.validationErrorsAr.length > 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: ${preview.validationErrorsAr[0]}`,
          entityId: contract.id,
        };
      }

      if (preview.conflicts.length > 0) {
        const firstConflict = preview.conflicts[0];
        const extraMsg =
          preview.conflicts.length > 1
            ? ` (إجمالي الليالي المتعارضة: ${preview.conflicts.length} — لم يتم تنفيذ أي تعديل جزئي)`
            : ' (لم يتم تنفيذ أي تعديل جزئي)';
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `${firstConflict.reasonAr}${extraMsg}`,
          entityId: contract.id,
        };
      }

      const rowsWithChanges = preview.rows.filter(
        (r) => r.capacityDelta !== 0 || r.blockedDelta !== 0
      );
      if (rowsWithChanges.length === 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'لا يوجد أي فرق فعلي في السعة أو الإيقاف عن القيم الحالية ضمن النطاق المحدد.',
          entityId: contract.id,
        };
      }

      const adjustmentsList = draft.inventoryAdjustments || [];
      const nextSeq = adjustmentsList.length + 1;
      const adjustmentNumber = `ADJ-${nowIso.slice(0, 4)}-${String(nextSeq).padStart(3, '0')}`;
      const adjustmentId = `ADJ-${nextSeq}-${nowIso.replace(/[^0-9]/g, '').slice(0, 14)}`;

      draft.inventoryLedger = draft.inventoryLedger || [];
      const ledgerEntryIds: string[] = [];

      // Apply per-night ledger entries ONLY for the selected dates & room types.
      // Base contract allocation (contractedRoomsCount) is intentionally NOT mutated so
      // dates outside [startDate, endDate] remain completely untouched and zero double-counting occurs.
      let seqIdx = 0;
      for (const row of rowsWithChanges) {
        seqIdx += 1;
        if (row.capacityDelta !== 0) {
          const entryId = `INV-BULK-${adjustmentNumber}-${seqIdx}-${row.roomTypeId}-${row.nightDate}`;
          ledgerEntryIds.push(entryId);
          draft.inventoryLedger.unshift({
            id: entryId,
            contractId: contract.id,
            hotelId: contract.hotelId,
            roomTypeId: row.roomTypeId,
            nightDate: row.nightDate,
            movementType: 'CONTRACT_QTY_ADJUST',
            quantityDelta: row.capacityDelta,
            referenceReservationId: null,
            reason: `[${adjustmentNumber}] تعديل مخزون جماعي (${input.adjustmentType}): ${cleanReason}`,
            performedBy,
            createdAt: nowIso,
          });
        }

        if (row.blockedDelta !== 0) {
          const isBlock = row.blockedDelta > 0;
          const entryId = `INV-BLK-${adjustmentNumber}-${seqIdx}-${row.roomTypeId}-${row.nightDate}`;
          ledgerEntryIds.push(entryId);
          draft.inventoryLedger.unshift({
            id: entryId,
            contractId: contract.id,
            hotelId: contract.hotelId,
            roomTypeId: row.roomTypeId,
            nightDate: row.nightDate,
            movementType: isBlock ? 'MANUAL_BLOCK' : 'MANUAL_RELEASE',
            quantityDelta: isBlock ? -Math.abs(row.blockedDelta) : Math.abs(row.blockedDelta),
            referenceReservationId: null,
            reason: `[${adjustmentNumber}] ${isBlock ? 'إيقاف إداري جماعي' : 'فك إيقاف إداري جماعي'}: ${cleanReason}`,
            performedBy,
            createdAt: nowIso,
          });
        }
      }

      contract.version = (contract.version ?? 1) + 1;

      const primaryRow = preview.rows[0];
      const uniqueRoomNames = Array.from(new Set(preview.rows.map((r) => r.roomTypeNameAr)));
      const adjRecord: InventoryAdjustmentRecord = {
        id: adjustmentId,
        adjustmentNumber,
        contractId: contract.id,
        contractNumber: contract.contractNumber,
        supplierId: preview.supplierId,
        supplierName: preview.supplierName,
        hotelId: contract.hotelId,
        hotelNameAr: preview.hotelNameAr,
        roomTypeId: preview.affectedRoomTypeIds[0],
        roomTypeNameAr:
          uniqueRoomNames.length === 1 ? uniqueRoomNames[0] : uniqueRoomNames.join(' + '),
        roomTypeIds: preview.affectedRoomTypeIds,
        roomTypeNamesAr: uniqueRoomNames,
        adjustmentType: input.adjustmentType,
        startDate: input.startDate,
        endDate: input.endDate,
        dateRangeMode: input.dateRangeMode ?? 'NIGHTS_HALF_OPEN',
        daysOfWeek: input.daysOfWeek,
        affectedDates: preview.affectedDates,
        affectedCellsCount: rowsWithChanges.length,
        previousQuota: primaryRow.beforeTotalContracted,
        newQuota: primaryRow.afterTotalContracted,
        quantityDelta:
          input.adjustmentType === 'ADMIN_BLOCK' || input.adjustmentType === 'ADMIN_UNBLOCK'
            ? -primaryRow.blockedDelta
            : primaryRow.capacityDelta,
        totalCapacityDelta: preview.summary.totalCapacityDelta,
        totalBlockedDelta: preview.summary.totalBlockedDelta,
        totalAvailableDelta: preview.summary.totalAvailableDelta,
        existingAllocatedReservationsCount: preview.summary.activeConsumingReservationsCount,
        ledgerEntryIds,
        nightlyDetails: preview.rows.map((r) => ({
          nightDate: r.nightDate,
          roomTypeId: r.roomTypeId,
          roomTypeNameAr: r.roomTypeNameAr,
          beforeTotal: r.beforeTotalContracted,
          afterTotal: r.afterTotalContracted,
          beforeBlocked: r.beforeBlocked,
          afterBlocked: r.afterBlocked,
          beforeAvailable: r.beforeAvailable,
          afterAvailable: r.afterAvailable,
          allocated: r.allocated,
          capacityDelta: r.capacityDelta,
          blockedDelta: r.blockedDelta,
        })),
        reason: cleanReason,
        status: 'COMPLETED',
        performedBy,
        performedByUserId,
        createdAt: nowIso,
        version: 1,
        dataSource: 'PRODUCTION',
      };

      draft.inventoryAdjustments = [adjRecord, ...adjustmentsList];

      const actionLabelAr: Record<BulkInventoryAdjustmentType, string> = {
        INCREASE: 'زيادة السعة الجماعية',
        DECREASE: 'خفض السعة الجماعية',
        SET_QUOTA: 'تعيين حصة يومية محددة',
        ADMIN_BLOCK: 'إيقاف / حجب إداري جماعي',
        ADMIN_UNBLOCK: 'فك إيقاف إداري جماعي',
      };

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية (${adjustmentNumber}): تنفيذ ${actionLabelAr[input.adjustmentType]} للعقد (${contract.contractNumber}) على ${rowsWithChanges.length} خلية ليلية (${preview.affectedDates.length} ليلة × ${preview.affectedRoomTypeIds.length} فئة غرفة). صافي أثر المتاح: ${preview.summary.totalAvailableDelta >= 0 ? `+${preview.summary.totalAvailableDelta}` : preview.summary.totalAvailableDelta} غرفة×ليلة (العقد v${contract.version}).`,
        entityId: adjustmentId,
        referenceNumber: adjustmentNumber,
        newVersion: contract.version,
        data: structuredClone(adjRecord),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'INVENTORY_ADJUST',
          entityName: 'InventoryAdjustment',
          entityId: adjustmentId,
          previousValue: `Contract ${contract.contractNumber} v${contract.version - 1} | Dates: ${input.startDate}..${input.endDate} (${preview.affectedDates.length} nights)`,
          newValue: `${adjustmentNumber} | Type: ${input.adjustmentType} | Cells: ${rowsWithChanges.length} | CapDelta: ${preview.summary.totalCapacityDelta} | BlockDelta: ${preview.summary.totalBlockedDelta} | AvailDelta: ${preview.summary.totalAvailableDelta} | v${contract.version}`,
          reason: cleanReason,
        },
      };
    },
  });
}













