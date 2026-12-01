import type {
  CommissionAdjustmentReasonType,
  CommissionApprovalGovernanceResult,
  CommissionBeneficiaryType,
  CommissionCalculationBasis,
  CommissionCalculationResult,
  CommissionCalculationSnapshot,
  CommissionClawbackOffsetAllocation,
  CommissionClawbackOffsetCalculationResult,
  CommissionDirection,
  CommissionEligibilityEvaluation,
  CommissionEligibilityTrigger,
  CommissionFinancialFlowKind,
  CommissionRecord,
  CommissionRecordStatus,
  CommissionRecalculationPreview,
  CommissionRule,
  CommissionRuleSelectionResult,
  CommissionSellBaseMode,
  CommissionSettlementMode,
  CommissionTransitionValidationResult,
  ContractCommissionFormulaType,
  CurrencyCode,
  CurrencyProfitabilityAfterCommissionsSummary,
  CustomerInvoice,
  CustomerReservation,
  CustomerType,
  ProfitabilityAfterCommissionsReport,
  ReservationProfitabilityAfterCommissionsRow,
  Role,
  User,
} from '../types/irm';
import {
  computeReservationNetSellPure,
  decomposeReservationSellAndProfitPure,
} from './taxAndFeeEngine';

// ============================================================================
// COMMAND 36.1 (P2-E.1) — APPROVED BUSINESS DEFAULTS & CONSTANTS
// ============================================================================

/** Approved Decision #1: Default eligibility requires check-out completion AND full customer payment. */
export const DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER: CommissionEligibilityTrigger =
  'ON_CHECK_OUT_COMPLETED_AND_PAID';

/** Approved Decision #2: Default percentage sell base is net sell after discount & before taxes/fees. */
export const DEFAULT_COMMISSION_SELL_BASE_MODE: CommissionSellBaseMode =
  'NET_SELL_EXCLUDING_TAX';

/** Approved Decision #3: Default cancellation/No-Show commission entitlement is disabled unless explicitly enabled. */
export const DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY = false;

/** Approved Decision #4: Travel agencies settle via independent CommissionPayout (no automatic statement offset). */
export const DEFAULT_COMMISSION_SETTLEMENT_MODE: CommissionSettlementMode =
  'INDEPENDENT_PAYOUT';

/** Unified 7 calculation models required by COMMAND 36.1. */
export const COMMISSION_CALCULATION_BASES: readonly CommissionCalculationBasis[] = [
  'PERCENT_OF_SELL',
  'FIXED_PER_BOOKING',
  'FIXED_PER_ROOM',
  'FIXED_PER_ROOM_NIGHT',
  'PERCENT_OF_GROSS_MARGIN',
  'CONTRACT_AGREEMENT_RATE',
  'CUSTOM_MANUAL',
] as const;

const ACCRUED_EXPENSE_COMMISSION_STATUSES: ReadonlySet<CommissionRecordStatus> = new Set([
  'APPROVED',
  'PARTIALLY_PAID',
  'PAID',
  'CLAWBACK_DUE',
]);

const PROJECTED_OR_PENDING_COMMISSION_STATUSES: ReadonlySet<CommissionRecordStatus> = new Set([
  'PROJECTED',
  'ELIGIBLE',
]);

const ACTIVE_NON_TERMINAL_COMMISSION_STATUSES: ReadonlySet<CommissionRecordStatus> = new Set([
  'PROJECTED',
  'ELIGIBLE',
  'APPROVED',
  'PARTIALLY_PAID',
  'PAID',
  'CLAWBACK_DUE',
]);

const NON_REVENUE_RESERVATION_STATUSES: ReadonlySet<string> = new Set([
  'CANCELLED',
  'NO_SHOW',
  'REJECTED',
  'EXPIRED',
]);

const ALLOWED_STATUS_TRANSITIONS: Record<CommissionRecordStatus, readonly CommissionRecordStatus[]> = {
  PROJECTED: ['ELIGIBLE', 'CANCELLED'],
  ELIGIBLE: ['APPROVED', 'PROJECTED', 'CANCELLED'],
  APPROVED: ['PARTIALLY_PAID', 'PAID', 'ELIGIBLE', 'CANCELLED', 'REVERSED'],
  PARTIALLY_PAID: ['PAID', 'APPROVED', 'CLAWBACK_DUE', 'REVERSED'],
  PAID: ['CLAWBACK_DUE', 'APPROVED', 'PARTIALLY_PAID', 'REVERSED'],
  CLAWBACK_DUE: ['PAID', 'CANCELLED', 'REVERSED'],
  CANCELLED: [],
  REVERSED: [],
};

// ============================================================================
// INTEGER-CENT ARITHMETIC UTILITIES (ZERO FLOATING-POINT DRIFT)
// ============================================================================

export function toCommissionCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round((amount + Number.EPSILON) * 100);
}

export function fromCommissionCents(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

/**
 * Computes percentage of an integer-cent amount with deterministic half-away-from-zero rounding to cents.
 */
export function roundPercentageOfCents(baseCents: number, ratePercent: number): number {
  if (!Number.isFinite(baseCents) || !Number.isFinite(ratePercent) || baseCents === 0 || ratePercent === 0) {
    return 0;
  }
  const scaled = (baseCents * ratePercent) / 100;
  return scaled >= 0 ? Math.round(scaled + Number.EPSILON) : -Math.round(-scaled + Number.EPSILON);
}

// ============================================================================
// RESERVATION METRICS & SUPPLY-COST FINALIZATION HELPERS
// ============================================================================

/**
 * Computes net sell before taxes & pass-through fees in cents:
 * Excludes exclusive taxes, inclusive extracted taxes, and pass-through fees.
 * Retains BROKER_REVENUE fees by default unless `excludeBrokerFeeFromSellBase === true`.
 */
export function getReservationNetSellExTaxCents(
  reservation: CustomerReservation,
  options?: { excludeBrokerFeeFromSellBase?: boolean }
): number {
  return computeReservationNetSellPure(reservation, options);
}

export function getReservationGrossSellCents(reservation: CustomerReservation): number {
  return Math.max(0, toCommissionCents(reservation.totalSellAmount));
}

export function getReservationRoomAndNightMetrics(reservation: CustomerReservation): {
  roomsCount: number;
  nightsCount: number;
  roomNightsCount: number;
} {
  const rooms = reservation.rooms ?? [];
  if (rooms.length > 0) {
    let roomsCount = 0;
    let roomNightsCount = 0;
    for (const line of rooms) {
      const rCount = Math.max(0, Math.round(line.roomsCount || 0));
      const nCount = Math.max(0, Math.round(line.nightsCount || reservation.nightsCount || 0));
      roomsCount += rCount;
      roomNightsCount += rCount * nCount;
    }
    const nightsCount = Math.max(0, Math.round(reservation.nightsCount || 0));
    return { roomsCount, nightsCount, roomNightsCount };
  }
  const roomsCount = Math.max(0, Math.round(reservation.totalRoomsCount || 0));
  const nightsCount = Math.max(0, Math.round(reservation.nightsCount || 0));
  return {
    roomsCount,
    nightsCount,
    roomNightsCount: roomsCount * nightsCount,
  };
}

/**
 * Mirrors Order 05 (`calculateDetailedReservationProfitabilityPure` in irmEngine.ts:5323-5329):
 * CONTRACT bookings have finalized buy cost; ON_REQUEST bookings require a selected supplier offer
 * with a confirmed quote or actual supply cost before margin-based commissions can become ELIGIBLE.
 */
export function isReservationSupplyCostFinalizedPure(reservation: CustomerReservation): boolean {
  if (reservation.supplyType === 'CONTRACT') {
    return true;
  }
  if (reservation.status === 'REQUEST') {
    return false;
  }
  return Boolean(
    reservation.selectedSupplierRequestId &&
      (reservation.selectedSupplierQuotedTotal !== undefined || reservation.actualSupplyCost !== undefined)
  );
}

// ============================================================================
// DEDUPLICATION & MULTI-BENEFICIARY ANTI-STACKING GUARDS
// ============================================================================

export function buildCommissionDedupeKey(
  reservationId: string,
  beneficiaryType: CommissionBeneficiaryType,
  beneficiaryId: string
): string {
  return `${reservationId.trim()}::${beneficiaryType}::${beneficiaryId.trim()}`;
}

/**
 * Ensures one reservation never gets duplicate active commission records for the SAME beneficiary,
 * while explicitly permitting distinct beneficiaries (e.g. sales employee + external referring partner).
 */
export function validateCommissionBeneficiaryUniquenessPure(params: {
  existingRecords: CommissionRecord[];
  reservationId: string;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
}): {
  allowed: boolean;
  dedupeKey: string;
  conflictingRecordId?: string;
  reasonAr: string;
} {
  const dedupeKey = buildCommissionDedupeKey(
    params.reservationId,
    params.beneficiaryType,
    params.beneficiaryId
  );

  const duplicate = params.existingRecords.find(
    (rec) =>
      rec.dedupeKey === dedupeKey &&
      ACTIVE_NON_TERMINAL_COMMISSION_STATUSES.has(rec.status)
  );

  if (duplicate) {
    return {
      allowed: false,
      dedupeKey,
      conflictingRecordId: duplicate.id,
      reasonAr: `يوجد بالفعل سجل عمولة نشط (${duplicate.commissionNumber}) لنفس المستفيد على هذا الحجز — يُمنع الاحتساب المزدوج لنفس المستفيد.`,
    };
  }

  return {
    allowed: true,
    dedupeKey,
    reasonAr: 'لا يوجد تعارض أو تكرار لنفس المستفيد على هذا الحجز.',
  };
}

// ============================================================================
// RULE SPECIFICITY & CONFLICT RESOLUTION (NEVER SUMS CONFLICTING RULES)
// ============================================================================

export function computeCommissionRuleSpecificityScore(rule: CommissionRule): number {
  let score = 0;
  if (rule.calculationBasis === 'CONTRACT_AGREEMENT_RATE' && rule.scopeContractId) {
    score += 1000;
  } else if (rule.scopeContractId) {
    score += 500;
  }
  if (rule.specificBeneficiaryId) {
    score += 200;
  }
  if (rule.scopeHotelId) {
    score += 100;
  }
  if (rule.scopeCustomerType) {
    score += 50;
  }
  return score;
}

/**
 * Deterministically selects AT MOST ONE applicable CommissionRule for a given
 * (reservation, beneficiaryType, beneficiaryId, direction).
 * Conflicting candidate rules are NEVER summed; they are suppressed and reported explicitly.
 */
export function selectApplicableCommissionRulePure(params: {
  rules: CommissionRule[];
  reservation: CustomerReservation;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  direction?: CommissionDirection;
  evaluationDateYmd?: string;
}): CommissionRuleSelectionResult {
  const {
    rules,
    reservation,
    beneficiaryType,
    beneficiaryId,
    direction = 'PAYABLE_TO_BENEFICIARY',
    evaluationDateYmd = (reservation.createdAt || '').slice(0, 10),
  } = params;

  const matching = rules.filter((rule) => {
    if (!rule.isActive) return false;
    if (rule.direction !== direction) return false;
    if (rule.beneficiaryType !== beneficiaryType) return false;
    // Strict SAR vs MAD separation — never match rule of a different currency
    if (rule.currency !== reservation.currency) return false;
    // Specific beneficiary scope
    if (rule.specificBeneficiaryId && rule.specificBeneficiaryId !== beneficiaryId) return false;
    // Contract scope (mandatory match for CONTRACT_AGREEMENT_RATE)
    if (rule.calculationBasis === 'CONTRACT_AGREEMENT_RATE') {
      if (!rule.scopeContractId || !reservation.contractId || rule.scopeContractId !== reservation.contractId) {
        return false;
      }
    } else if (rule.scopeContractId && rule.scopeContractId !== reservation.contractId) {
      return false;
    }
    // Hotel scope
    if (rule.scopeHotelId && rule.scopeHotelId !== reservation.hotelId) return false;
    // Customer type scope
    if (rule.scopeCustomerType && rule.scopeCustomerType !== reservation.customerType) return false;
    // Effective date window
    if (evaluationDateYmd) {
      if (rule.effectiveFrom && evaluationDateYmd < rule.effectiveFrom) return false;
      if (rule.effectiveTo && evaluationDateYmd > rule.effectiveTo) return false;
    }
    return true;
  });

  if (matching.length === 0) {
    return {
      matched: false,
      selectedRule: null,
      candidateRulesCount: 0,
      suppressedConflictingRuleIds: [],
      specificityScore: 0,
      selectionReasonAr: `لا توجد قاعدة عمولة نشطة ومطابقة لنوع المستفيد (${beneficiaryType}) بعملة (${reservation.currency}).`,
    };
  }

  const ranked = matching
    .map((rule) => ({
      rule,
      specificityScore: computeCommissionRuleSpecificityScore(rule),
    }))
    .sort((a, b) => {
      if (b.specificityScore !== a.specificityScore) return b.specificityScore - a.specificityScore;
      if (b.rule.priority !== a.rule.priority) return b.rule.priority - a.rule.priority;
      if (b.rule.effectiveFrom !== a.rule.effectiveFrom) {
        return b.rule.effectiveFrom.localeCompare(a.rule.effectiveFrom);
      }
      return a.rule.id.localeCompare(b.rule.id);
    });

  const winner = ranked[0];
  const suppressed = ranked.slice(1).map((item) => item.rule.id);

  return {
    matched: true,
    selectedRule: structuredClone(winner.rule),
    candidateRulesCount: ranked.length,
    suppressedConflictingRuleIds: suppressed,
    specificityScore: winner.specificityScore,
    selectionReasonAr:
      suppressed.length > 0
        ? `تم اختيار القاعدة الأعلى تخصصاً وأولوية (${winner.rule.code} — درجة التخصص ${winner.specificityScore}) مع تعطيل ${suppressed.length} قاعدة متعارضة دون جمعها.`
        : `تم تطبيق القاعدة المطابقة (${winner.rule.code}) بدقة دون تعارض.`,
  };
}

// ============================================================================
// PURE 7-MODEL COMMISSION CALCULATION & HISTORICAL SNAPSHOT BUILDER
// ============================================================================

function applyCommissionCaps(
  rawCents: number,
  minCapAmount?: number | null,
  maxCapAmount?: number | null
): { finalCents: number; minCapApplied: boolean; maxCapApplied: boolean } {
  let finalCents = Math.max(0, rawCents);
  let minCapApplied = false;
  let maxCapApplied = false;

  if (minCapAmount !== undefined && minCapAmount !== null && Number.isFinite(minCapAmount) && minCapAmount > 0) {
    const minCents = toCommissionCents(minCapAmount);
    if (finalCents < minCents) {
      finalCents = minCents;
      minCapApplied = true;
    }
  }

  if (maxCapAmount !== undefined && maxCapAmount !== null && Number.isFinite(maxCapAmount) && maxCapAmount >= 0) {
    const maxCents = toCommissionCents(maxCapAmount);
    if (finalCents > maxCents) {
      finalCents = maxCents;
      maxCapApplied = true;
    }
  }

  return { finalCents, minCapApplied, maxCapApplied };
}

export interface CalculateCommissionParams {
  reservation: CustomerReservation;
  rule?: CommissionRule | null;
  manualOverride?: {
    currency: CurrencyCode;
    manualAmount?: number | null;
    manualRatePercent?: number | null;
    sellBaseMode?: CommissionSellBaseMode;
    reason: string;
  } | null;
  nowIso?: string;
}

/**
 * Pure deterministic calculator covering all 7 unified calculation models in integer cents.
 * Produces an immutable `CommissionCalculationSnapshot` frozen at calculation time.
 */
export function calculateCommissionAmountPure(
  params: CalculateCommissionParams
): CommissionCalculationResult {
  const { reservation, rule = null, manualOverride = null, nowIso = new Date().toISOString() } = params;

  const isSupplyCostFinalized = isReservationSupplyCostFinalizedPure(reservation);
  const decompDefault = decomposeReservationSellAndProfitPure(reservation);
  const excludeBrokerFeeFromSellBase = Boolean(rule?.excludeBrokerFeeFromSellBase);
  const netSellExTaxCents = excludeBrokerFeeFromSellBase
    ? computeReservationNetSellPure(reservation, { excludeBrokerFeeFromSellBase: true })
    : decompDefault.commissionNetSellBaseCents;
  const grossSellCents = decompDefault.totalSellCents;
  const supplyCostCents = decompDefault.supplyCostCents;
  // Gross Margin strictly excludes pass-through taxes/fees (P0-01 + COMMAND 37.1)
  const grossMarginCents = Math.max(0, decompDefault.grossProfitCents);
  const combinedTaxesAndFeesCents = Math.max(
    toCommissionCents(reservation.taxesAndFeesAmount ?? 0),
    decompDefault.passThroughTaxesAndFeesCents + decompDefault.brokerFeeRevenueCents
  );
  const metrics = getReservationRoomAndNightMetrics(reservation);

  // Branch A: CUSTOM_MANUAL (either via rule with calculationBasis === 'CUSTOM_MANUAL' or direct manualOverride)
  const isCustomManual =
    Boolean(manualOverride) || (rule !== null && rule.calculationBasis === 'CUSTOM_MANUAL');

  if (isCustomManual) {
    const manualCurrency = manualOverride?.currency ?? rule?.currency ?? reservation.currency;
    if (manualCurrency !== reservation.currency) {
      return {
        valid: false,
        errorCode: 'CURRENCY_MISMATCH',
        errorMessageAr: `يوجد تعارض عملة: عملة العمولة المخصصة (${manualCurrency}) لا تطابق عملة الحجز (${reservation.currency}) — يُمنع التحويل الضمني.`,
        amount: 0,
        amountCents: 0,
        isSupplyCostFinalized,
        deferredUntilSupplyCostFinalized: false,
        snapshot: null,
      };
    }

    const cleanReason = (manualOverride?.reason ?? rule?.notes ?? '').trim();
    if (!cleanReason) {
      return {
        valid: false,
        errorCode: 'MISSING_MANUAL_REASON',
        errorMessageAr: 'العمولة الخاصة المخصصة (CUSTOM_MANUAL) تتطلب تدوين مبرر تجاري واضح.',
        amount: 0,
        amountCents: 0,
        isSupplyCostFinalized,
        deferredUntilSupplyCostFinalized: false,
        snapshot: null,
      };
    }

    const sellBaseMode =
      manualOverride?.sellBaseMode ?? rule?.sellBaseMode ?? DEFAULT_COMMISSION_SELL_BASE_MODE;
    const sellBaseCents =
      sellBaseMode === 'GROSS_TOTAL_SELL' ? grossSellCents : netSellExTaxCents;

    let rawCents = 0;
    let appliedRatePercent: number | null = null;
    let appliedFixedAmount: number | null = null;
    let computedBaseCents = sellBaseCents;

    const candidateFixed = manualOverride?.manualAmount ?? rule?.fixedAmount ?? null;
    const candidateRate = manualOverride?.manualRatePercent ?? rule?.ratePercent ?? null;

    if (candidateFixed !== null && candidateFixed !== undefined) {
      if (!Number.isFinite(candidateFixed) || candidateFixed < 0) {
        return {
          valid: false,
          errorCode: 'NEGATIVE_AMOUNT',
          errorMessageAr: 'لا يمكن أن يكون مبلغ العمولة الخاصة سالباً.',
          amount: 0,
          amountCents: 0,
          isSupplyCostFinalized,
          deferredUntilSupplyCostFinalized: false,
          snapshot: null,
        };
      }
      rawCents = toCommissionCents(candidateFixed);
      appliedFixedAmount = fromCommissionCents(rawCents);
      computedBaseCents = rawCents;
    } else if (candidateRate !== null && candidateRate !== undefined) {
      if (!Number.isFinite(candidateRate) || candidateRate < 0 || candidateRate > 100) {
        return {
          valid: false,
          errorCode: 'INVALID_RATE',
          errorMessageAr: 'نسبة العمولة المخصصة يجب أن تكون بين 0% و100%.',
          amount: 0,
          amountCents: 0,
          isSupplyCostFinalized,
          deferredUntilSupplyCostFinalized: false,
          snapshot: null,
        };
      }
      appliedRatePercent = candidateRate;
      rawCents = roundPercentageOfCents(sellBaseCents, candidateRate);
    } else {
      return {
        valid: false,
        errorCode: 'INVALID_FIXED_AMOUNT',
        errorMessageAr: 'يجب تحديد مبلغ أو نسبة صالحة للعمولة الخاصة (CUSTOM_MANUAL).',
        amount: 0,
        amountCents: 0,
        isSupplyCostFinalized,
        deferredUntilSupplyCostFinalized: false,
        snapshot: null,
      };
    }

    const capped = applyCommissionCaps(rawCents, rule?.minCapAmount, rule?.maxCapAmount);
    const snapshot: CommissionCalculationSnapshot = {
      capturedAt: nowIso,
      ruleId: rule?.id ?? null,
      ruleCode: rule?.code ?? 'CUSTOM_MANUAL',
      ruleVersion: rule?.version ?? null,
      calculationBasis: 'CUSTOM_MANUAL',
      effectiveFormulaType: 'CUSTOM_MANUAL',
      sellBaseMode,
      appliedRatePercent,
      appliedFixedAmount,
      minCapApplied: capped.minCapApplied,
      maxCapApplied: capped.maxCapApplied,
      reservationTotalSell: fromCommissionCents(grossSellCents),
      reservationNetSellExTax: fromCommissionCents(netSellExTaxCents),
      reservationTaxesAndFees: fromCommissionCents(combinedTaxesAndFeesCents),
      reservationPassThroughTaxesAndFees: fromCommissionCents(decompDefault.passThroughTaxesAndFeesCents),
      reservationBrokerFeeRevenue: fromCommissionCents(decompDefault.brokerFeeRevenueCents),
      reservationInclusiveTaxExtracted: fromCommissionCents(decompDefault.inclusiveTaxesExtractedCents),
      reservationDiscount: fromCommissionCents(toCommissionCents(reservation.discountAmount ?? 0)),
      reservationSupplyCost: fromCommissionCents(supplyCostCents),
      reservationGrossMargin: fromCommissionCents(grossMarginCents),
      isSupplyCostFinalized,
      roomsCount: metrics.roomsCount,
      nightsCount: metrics.nightsCount,
      roomNightsCount: metrics.roomNightsCount,
      computedBaseAmount: fromCommissionCents(computedBaseCents),
      computedCommissionAmount: fromCommissionCents(capped.finalCents),
      currency: reservation.currency,
      basisDescriptionAr: `عمولة خاصة مخصصة: ${cleanReason}`,
    };

    return {
      valid: true,
      amount: snapshot.computedCommissionAmount,
      amountCents: capped.finalCents,
      isSupplyCostFinalized,
      deferredUntilSupplyCostFinalized: false,
      snapshot,
    };
  }

  // Branch B: Rule-driven calculation (remaining 6 models)
  if (!rule) {
    return {
      valid: false,
      errorCode: 'INVALID_FIXED_AMOUNT',
      errorMessageAr: 'يجب تمرير قاعدة عمولة صالحة أو تحديد عمولة مخصصة.',
      amount: 0,
      amountCents: 0,
      isSupplyCostFinalized,
      deferredUntilSupplyCostFinalized: false,
      snapshot: null,
    };
  }

  if (rule.currency !== reservation.currency) {
    return {
      valid: false,
      errorCode: 'CURRENCY_MISMATCH',
      errorMessageAr: `يوجد تعارض عملة: عملة القاعدة (${rule.currency}) لا تطابق عملة الحجز (${reservation.currency}) — يُمنع التحويل الضمني بين SAR وMAD.`,
      amount: 0,
      amountCents: 0,
      isSupplyCostFinalized,
      deferredUntilSupplyCostFinalized: false,
      snapshot: null,
    };
  }

  if (rule.calculationBasis === 'CONTRACT_AGREEMENT_RATE') {
    if (!rule.scopeContractId || !reservation.contractId || rule.scopeContractId !== reservation.contractId) {
      return {
        valid: false,
        errorCode: 'CONTRACT_MISMATCH',
        errorMessageAr: 'قاعدة عمولة العقد (CONTRACT_AGREEMENT_RATE) تتطلب تطابق رقم العقد مع عقد الحجز الفعلي.',
        amount: 0,
        amountCents: 0,
        isSupplyCostFinalized,
        deferredUntilSupplyCostFinalized: false,
        snapshot: null,
      };
    }
  }

  const effectiveFormula: ContractCommissionFormulaType =
    rule.calculationBasis === 'CONTRACT_AGREEMENT_RATE'
      ? rule.contractFormulaType ?? 'PERCENT_OF_SELL'
      : rule.calculationBasis === 'CUSTOM_MANUAL'
        ? 'PERCENT_OF_SELL'
        : rule.calculationBasis;

  const sellBaseMode: CommissionSellBaseMode =
    rule.sellBaseMode ?? DEFAULT_COMMISSION_SELL_BASE_MODE;

  let rawCents = 0;
  let computedBaseCents = 0;
  let appliedRatePercent: number | null = null;
  let appliedFixedAmount: number | null = null;
  let deferredUntilSupplyCostFinalized = false;
  let basisDescriptionAr = '';

  switch (effectiveFormula) {
    case 'PERCENT_OF_SELL': {
      const rate = rule.ratePercent;
      if (rate === null || rate === undefined || !Number.isFinite(rate) || rate < 0 || rate > 100) {
        return {
          valid: false,
          errorCode: 'INVALID_RATE',
          errorMessageAr: 'نسبة العمولة من قيمة البيع يجب أن تكون بين 0% و100%.',
          amount: 0,
          amountCents: 0,
          isSupplyCostFinalized,
          deferredUntilSupplyCostFinalized: false,
          snapshot: null,
        };
      }
      computedBaseCents = sellBaseMode === 'GROSS_TOTAL_SELL' ? grossSellCents : netSellExTaxCents;
      rawCents = roundPercentageOfCents(computedBaseCents, rate);
      appliedRatePercent = rate;
      basisDescriptionAr =
        sellBaseMode === 'GROSS_TOTAL_SELL'
          ? `${rate}% من إجمالي البيع شامل الضرائب (${fromCommissionCents(computedBaseCents)} ${reservation.currency})`
          : `${rate}% من صافي البيع قبل الضرائب والرسوم (${fromCommissionCents(computedBaseCents)} ${reservation.currency})`;
      break;
    }

    case 'FIXED_PER_BOOKING': {
      const fixed = rule.fixedAmount;
      if (fixed === null || fixed === undefined || !Number.isFinite(fixed) || fixed < 0) {
        return {
          valid: false,
          errorCode: 'INVALID_FIXED_AMOUNT',
          errorMessageAr: 'مبلغ العمولة الثابت للحجز يجب أن يكون صفراً أو أكبر.',
          amount: 0,
          amountCents: 0,
          isSupplyCostFinalized,
          deferredUntilSupplyCostFinalized: false,
          snapshot: null,
        };
      }
      rawCents = toCommissionCents(fixed);
      computedBaseCents = rawCents;
      appliedFixedAmount = fromCommissionCents(rawCents);
      basisDescriptionAr = `مبلغ ثابت لكل حجز (${appliedFixedAmount} ${reservation.currency})`;
      break;
    }

    case 'FIXED_PER_ROOM': {
      const fixed = rule.fixedAmount;
      if (fixed === null || fixed === undefined || !Number.isFinite(fixed) || fixed < 0) {
        return {
          valid: false,
          errorCode: 'INVALID_FIXED_AMOUNT',
          errorMessageAr: 'مبلغ العمولة لكل غرفة يجب أن يكون صفراً أو أكبر.',
          amount: 0,
          amountCents: 0,
          isSupplyCostFinalized,
          deferredUntilSupplyCostFinalized: false,
          snapshot: null,
        };
      }
      const perRoomCents = toCommissionCents(fixed);
      rawCents = perRoomCents * metrics.roomsCount;
      computedBaseCents = perRoomCents;
      appliedFixedAmount = fromCommissionCents(perRoomCents);
      basisDescriptionAr = `${appliedFixedAmount} ${reservation.currency} × ${metrics.roomsCount} غرفة`;
      break;
    }

    case 'FIXED_PER_ROOM_NIGHT': {
      const fixed = rule.fixedAmount;
      if (fixed === null || fixed === undefined || !Number.isFinite(fixed) || fixed < 0) {
        return {
          valid: false,
          errorCode: 'INVALID_FIXED_AMOUNT',
          errorMessageAr: 'مبلغ العمولة لكل غرفة/ليلة يجب أن يكون صفراً أو أكبر.',
          amount: 0,
          amountCents: 0,
          isSupplyCostFinalized,
          deferredUntilSupplyCostFinalized: false,
          snapshot: null,
        };
      }
      const perNightCents = toCommissionCents(fixed);
      rawCents = perNightCents * metrics.roomNightsCount;
      computedBaseCents = perNightCents;
      appliedFixedAmount = fromCommissionCents(perNightCents);
      basisDescriptionAr = `${appliedFixedAmount} ${reservation.currency} × ${metrics.roomNightsCount} غرفة/ليلة`;
      break;
    }

    case 'PERCENT_OF_GROSS_MARGIN': {
      const rate = rule.ratePercent;
      if (rate === null || rate === undefined || !Number.isFinite(rate) || rate < 0 || rate > 100) {
        return {
          valid: false,
          errorCode: 'INVALID_RATE',
          errorMessageAr: 'نسبة العمولة من هامش الربح يجب أن تكون بين 0% و100%.',
          amount: 0,
          amountCents: 0,
          isSupplyCostFinalized,
          deferredUntilSupplyCostFinalized: false,
          snapshot: null,
        };
      }
      appliedRatePercent = rate;
      if (!isSupplyCostFinalized) {
        // Supply cost not confirmed yet on ON_REQUEST booking: keep deferred (0 eligible until confirmed)
        deferredUntilSupplyCostFinalized = true;
        computedBaseCents = 0;
        rawCents = 0;
        basisDescriptionAr = `معلّقة لحين تأكيد تكلفة التوريد للحجز عند الطلب (${rate}% من الهامش بعد التأكيد)`;
      } else {
        computedBaseCents = grossMarginCents;
        rawCents = roundPercentageOfCents(grossMarginCents, rate);
        basisDescriptionAr = `${rate}% من هامش الشراء والبيع (${fromCommissionCents(grossMarginCents)} ${reservation.currency})`;
      }
      break;
    }
  }

  if (rule.calculationBasis === 'CONTRACT_AGREEMENT_RATE') {
    basisDescriptionAr = `اتفاقية عقد (${rule.scopeContractId}): ${basisDescriptionAr}`;
  }

  const capped = deferredUntilSupplyCostFinalized
    ? { finalCents: 0, minCapApplied: false, maxCapApplied: false }
    : applyCommissionCaps(rawCents, rule.minCapAmount, rule.maxCapAmount);

  const snapshot: CommissionCalculationSnapshot = {
    capturedAt: nowIso,
    ruleId: rule.id,
    ruleCode: rule.code,
    ruleVersion: rule.version,
    calculationBasis: rule.calculationBasis,
    effectiveFormulaType: effectiveFormula,
    sellBaseMode,
    appliedRatePercent,
    appliedFixedAmount,
    minCapApplied: capped.minCapApplied,
    maxCapApplied: capped.maxCapApplied,
    reservationTotalSell: fromCommissionCents(grossSellCents),
    reservationNetSellExTax: fromCommissionCents(netSellExTaxCents),
    reservationTaxesAndFees: fromCommissionCents(combinedTaxesAndFeesCents),
    reservationPassThroughTaxesAndFees: fromCommissionCents(decompDefault.passThroughTaxesAndFeesCents),
    reservationBrokerFeeRevenue: fromCommissionCents(decompDefault.brokerFeeRevenueCents),
    reservationInclusiveTaxExtracted: fromCommissionCents(decompDefault.inclusiveTaxesExtractedCents),
    reservationDiscount: fromCommissionCents(toCommissionCents(reservation.discountAmount ?? 0)),
    reservationSupplyCost: fromCommissionCents(supplyCostCents),
    reservationGrossMargin: fromCommissionCents(grossMarginCents),
    isSupplyCostFinalized,
    roomsCount: metrics.roomsCount,
    nightsCount: metrics.nightsCount,
    roomNightsCount: metrics.roomNightsCount,
    computedBaseAmount: fromCommissionCents(computedBaseCents),
    computedCommissionAmount: fromCommissionCents(capped.finalCents),
    currency: reservation.currency,
    basisDescriptionAr,
  };

  return {
    valid: true,
    amount: snapshot.computedCommissionAmount,
    amountCents: capped.finalCents,
    isSupplyCostFinalized,
    deferredUntilSupplyCostFinalized,
    snapshot,
  };
}

/**
 * Pure builder for an initial PROJECTED CommissionRecord with an immutable historical Calculation Snapshot.
 * Does NOT mutate any ledger or create any cash movement.
 */
export function createProjectedCommissionRecordPure(params: {
  id: string;
  commissionNumber: string;
  reservation: CustomerReservation;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName: string;
  beneficiaryUserId?: string | null;
  direction?: CommissionDirection;
  rule?: CommissionRule | null;
  manualOverride?: CalculateCommissionParams['manualOverride'];
  createdByUserId: string;
  createdBy: string;
  existingRecords?: CommissionRecord[];
  idempotencyKey?: string;
  nowIso?: string;
}): {
  success: boolean;
  errorCode?: string;
  errorMessageAr?: string;
  record?: CommissionRecord;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const dedupeCheck = validateCommissionBeneficiaryUniquenessPure({
    existingRecords: params.existingRecords ?? [],
    reservationId: params.reservation.id,
    beneficiaryType: params.beneficiaryType,
    beneficiaryId: params.beneficiaryId,
  });

  if (!dedupeCheck.allowed) {
    return {
      success: false,
      errorCode: 'DUPLICATE_BENEFICIARY_COMMISSION',
      errorMessageAr: dedupeCheck.reasonAr,
    };
  }

  const calc = calculateCommissionAmountPure({
    reservation: params.reservation,
    rule: params.rule,
    manualOverride: params.manualOverride,
    nowIso,
  });

  if (!calc.valid || !calc.snapshot) {
    return {
      success: false,
      errorCode: calc.errorCode,
      errorMessageAr: calc.errorMessageAr || 'تعذر احتساب العمولة.',
    };
  }

  const record: CommissionRecord = {
    id: params.id,
    commissionNumber: params.commissionNumber,
    reservationId: params.reservation.id,
    reservationNumber: params.reservation.reservationNumber,
    contractId: params.reservation.contractId ?? null,
    direction: params.direction ?? params.rule?.direction ?? 'PAYABLE_TO_BENEFICIARY',
    settlementMode: params.rule?.settlementMode ?? DEFAULT_COMMISSION_SETTLEMENT_MODE,
    beneficiaryType: params.beneficiaryType,
    beneficiaryId: params.beneficiaryId,
    beneficiaryName: params.beneficiaryName,
    beneficiaryUserId:
      params.beneficiaryUserId ??
      (params.beneficiaryType === 'EMPLOYEE' ? params.beneficiaryId : null),
    dedupeKey: dedupeCheck.dedupeKey,
    currency: params.reservation.currency,
    originalCalculatedAmount: calc.amount,
    currentApprovedAmount: calc.amount,
    paidAmount: 0,
    clawbackOffsetAppliedAmount: 0,
    // Remaining payable becomes active ONLY upon APPROVED; stays 0 while PROJECTED/ELIGIBLE
    remainingPayableAmount: 0,
    clawbackDueAmount: 0,
    clawbackSettledAmount: 0,
    status: 'PROJECTED',
    eligibilityTrigger: params.rule?.eligibilityTrigger ?? DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
    allowOnCancellationPenalty:
      params.rule?.allowOnCancellationPenalty ?? DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
    eligibleAt: null,
    approvedByUserId: null,
    approvedBy: null,
    approvedAt: null,
    approvalNotes: null,
    approvedViaSingleOwnerException: false,
    singleOwnerExceptionReason: null,
    calculationSnapshot: structuredClone(calc.snapshot),
    adjustments: [],
    createdByUserId: params.createdByUserId,
    createdBy: params.createdBy,
    createdAt: nowIso,
    updatedAt: nowIso,
    idempotencyKey: params.idempotencyKey,
    version: 1,
    archivedAt: null,
    archiveReason: null,
  };

  return { success: true, record };
}

// ============================================================================
// ELIGIBILITY EVALUATION ENGINE (DEFAULT & CUSTOM TRIGGERS)
// ============================================================================

export function evaluateCommissionEligibilityPure(params: {
  record: CommissionRecord;
  reservation: CustomerReservation;
  linkedCustomerInvoices?: CustomerInvoice[];
  nowIso?: string;
}): CommissionEligibilityEvaluation {
  const { record, reservation, linkedCustomerInvoices = [], nowIso = new Date().toISOString() } = params;
  const trigger = record.eligibilityTrigger ?? DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER;

  if (
    record.status === 'CANCELLED' ||
    record.status === 'REVERSED' ||
    record.status === 'PAID' ||
    record.status === 'CLAWBACK_DUE'
  ) {
    return {
      eligible: false,
      trigger,
      blockingCode: 'ALREADY_TERMINAL',
      reasonAr: `حالة العمولة الحالية (${record.status}) لا تقبل إعادة التقييم للأهلية.`,
      evaluatedAt: nowIso,
    };
  }

  // Margin commissions MUST NEVER become eligible if supply cost is unconfirmed
  const isMarginModel =
    record.calculationSnapshot.effectiveFormulaType === 'PERCENT_OF_GROSS_MARGIN' ||
    record.calculationSnapshot.calculationBasis === 'PERCENT_OF_GROSS_MARGIN';

  if (isMarginModel && !isReservationSupplyCostFinalizedPure(reservation)) {
    return {
      eligible: false,
      trigger,
      blockingCode: 'SUPPLY_COST_UNCONFIRMED',
      reasonAr: 'لا يمكن استحقاق عمولة الهامش لأن تكلفة التوريد الفندقي غير مؤكدة بعد (ON_REQUEST).',
      requiredActionAr: 'اعتمد عرض المورد وثبّت تكلفة التوريد النهائية للحجز أولاً.',
      evaluatedAt: nowIso,
    };
  }

  // Handle Cancelled / No-Show reservations
  if (reservation.status === 'CANCELLED' || reservation.status === 'NO_SHOW') {
    if (!record.allowOnCancellationPenalty) {
      return {
        eligible: false,
        trigger,
        blockingCode: 'RESERVATION_CANCELLED_OR_NO_SHOW',
        reasonAr: 'لا تستحق عمولة على حجز ملغى أو عدم حضور (No-Show) وفق القاعدة المعتمدة.',
        evaluatedAt: nowIso,
      };
    }

    const collectedPenaltyCents = getCollectedCancellationPenaltyCents(reservation);
    if (collectedPenaltyCents <= 0 || toCommissionCents(record.currentApprovedAmount) <= 0) {
      return {
        eligible: false,
        trigger,
        blockingCode: 'ZERO_ENTITLED_AMOUNT',
        reasonAr: 'لا توجد غرامة إلغاء محصّلة فعلياً لتستحق عليها العمولة.',
        requiredActionAr: 'تحقق من تحصيل غرامة الإلغاء من العميل أولاً.',
        evaluatedAt: nowIso,
      };
    }

    return {
      eligible: true,
      trigger,
      reasonAr: 'العمولة مؤهلة للاستحقاق بناءً على غرامة الإلغاء المحصّلة فعلياً وفق قاعدة مخصصة.',
      evaluatedAt: nowIso,
    };
  }

  if (reservation.status === 'REJECTED' || reservation.status === 'EXPIRED') {
    return {
      eligible: false,
      trigger,
      blockingCode: 'RESERVATION_CANCELLED_OR_NO_SHOW',
      reasonAr: `لا تستحق عمولة لأن حالة الحجز (${reservation.status}).`,
      evaluatedAt: nowIso,
    };
  }

  if (toCommissionCents(record.currentApprovedAmount) <= 0) {
    return {
      eligible: false,
      trigger,
      blockingCode: 'ZERO_ENTITLED_AMOUNT',
      reasonAr: 'مبلغ العمولة المحتسب يساوي صفراً، لذا لا توجد عمولة مستحقة للاعتماد.',
      evaluatedAt: nowIso,
    };
  }

  const isConfirmedOrCompleted =
    reservation.status === 'CONFIRMED' || reservation.status === 'COMPLETED';
  const isCheckOutCompleted =
    reservation.status === 'COMPLETED' || reservation.operationalStatus === 'CHECKED_OUT';
  const isCheckedInOrBeyond =
    reservation.operationalStatus === 'CHECKED_IN' ||
    reservation.operationalStatus === 'IN_HOUSE' ||
    reservation.operationalStatus === 'CHECKED_OUT' ||
    reservation.status === 'COMPLETED';
  const isCustomerFullyPaid =
    reservation.paymentStatus === 'PAID' && toCommissionCents(reservation.remainingBalance) <= 0;

  switch (trigger) {
    case 'ON_CHECK_OUT_COMPLETED_AND_PAID': {
      if (!isCheckOutCompleted) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'CHECKOUT_NOT_COMPLETED',
          reasonAr: 'لم يكتمل تسجيل مغادرة النزيل / إتمام الإقامة بعد (الشرط الافتراضي المعتمد).',
          requiredActionAr: 'أكمل حالة الإقامة (COMPLETED / CHECKED_OUT) مع تمام سداد العميل.',
          evaluatedAt: nowIso,
        };
      }
      if (!isCustomerFullyPaid) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'CUSTOMER_NOT_FULLY_PAID',
          reasonAr: 'لم يُسدّد العميل كامل قيمة الحجز بعد (الشرط الافتراضي يتطلب السداد الكامل).',
          requiredActionAr: 'حصّل الرصيد المتبقي على العميل بالكامل قبل اعتماد العمولة.',
          evaluatedAt: nowIso,
        };
      }
      return {
        eligible: true,
        trigger,
        reasonAr: 'تحقق الشرط الافتراضي: اكتملت الإقامة وسُدّد الحجز بالكامل.',
        evaluatedAt: nowIso,
      };
    }

    case 'ON_BOOKING_CONFIRMED': {
      if (!isConfirmedOrCompleted) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'RESERVATION_NOT_CONFIRMED',
          reasonAr: `الحجز ما زال بحالة (${reservation.status}) ولم يُؤكد بعد.`,
          requiredActionAr: 'أكّد الحجز نهائياً (CONFIRMED).',
          evaluatedAt: nowIso,
        };
      }
      return {
        eligible: true,
        trigger,
        reasonAr: 'تحقق شرط الاستحقاق: الحجز مؤكد نهائياً.',
        evaluatedAt: nowIso,
      };
    }

    case 'ON_FULL_CUSTOMER_PAYMENT': {
      if (!isConfirmedOrCompleted) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'RESERVATION_NOT_CONFIRMED',
          reasonAr: 'الحجز غير مؤكد بعد.',
          evaluatedAt: nowIso,
        };
      }
      if (!isCustomerFullyPaid) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'CUSTOMER_NOT_FULLY_PAID',
          reasonAr: 'لم يُسدّد العميل كامل قيمة الحجز بعد.',
          requiredActionAr: 'أكمل تحصيل كامل المبلغ من العميل.',
          evaluatedAt: nowIso,
        };
      }
      return {
        eligible: true,
        trigger,
        reasonAr: 'تحقق شرط الاستحقاق: الحجز مؤكد ومسدّد بالكامل.',
        evaluatedAt: nowIso,
      };
    }

    case 'ON_CHECK_IN': {
      if (!isConfirmedOrCompleted) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'RESERVATION_NOT_CONFIRMED',
          reasonAr: 'الحجز غير مؤكد بعد.',
          evaluatedAt: nowIso,
        };
      }
      if (!isCheckedInOrBeyond) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'GUEST_NOT_CHECKED_IN',
          reasonAr: 'لم يسجّل النزيل دخوله للفندق بعد.',
          requiredActionAr: 'حدّث الحالة التشغيلية إلى تسجيل الدخول (CHECKED_IN).',
          evaluatedAt: nowIso,
        };
      }
      return {
        eligible: true,
        trigger,
        reasonAr: 'تحقق شرط الاستحقاق: تم تسجيل دخول النزيل.',
        evaluatedAt: nowIso,
      };
    }

    case 'ON_CHECK_OUT_COMPLETED': {
      if (!isCheckOutCompleted) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'CHECKOUT_NOT_COMPLETED',
          reasonAr: 'لم يكتمل تسجيل مغادرة النزيل بعد.',
          requiredActionAr: 'أكمل الإقامة (COMPLETED / CHECKED_OUT).',
          evaluatedAt: nowIso,
        };
      }
      return {
        eligible: true,
        trigger,
        reasonAr: 'تحقق شرط الاستحقاق: اكتملت إقامة النزيل.',
        evaluatedAt: nowIso,
      };
    }

    case 'ON_INVOICE_PAID': {
      const relevantInvoices = linkedCustomerInvoices.filter(
        (inv) =>
          inv.status !== 'VOID' &&
          inv.status !== 'DRAFT' &&
          (inv.linkedReservationIds.includes(reservation.id) ||
            (inv.reservationIds ?? []).includes(reservation.id))
      );
      if (relevantInvoices.length === 0) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'INVOICE_NOT_PAID',
          reasonAr: 'لا توجد فاتورة عميل صادرة ومسددة مرتبطة بهذا الحجز.',
          requiredActionAr: 'أصدر فاتورة العميل وخصّص سدادها بالكامل.',
          evaluatedAt: nowIso,
        };
      }
      const allPaid = relevantInvoices.every(
        (inv) => inv.status === 'PAID' && toCommissionCents(inv.outstandingBalance) <= 0
      );
      if (!allPaid) {
        return {
          eligible: false,
          trigger,
          blockingCode: 'INVOICE_NOT_PAID',
          reasonAr: 'الفاتورة المرتبطة بالحجز ما زال عليها رصيد مفتوح غير مسدد.',
          requiredActionAr: 'أكمل تخصيص الدفعات على الفاتورة لتصبح مسددة بالكامل.',
          evaluatedAt: nowIso,
        };
      }
      return {
        eligible: true,
        trigger,
        reasonAr: 'تحقق شرط الاستحقاق: سُدّدت فاتورة الحجز بالكامل.',
        evaluatedAt: nowIso,
      };
    }
  }
}

// ============================================================================
// STATE MACHINE TRANSITION VALIDATION
// ============================================================================

export function validateCommissionStatusTransitionPure(
  fromStatus: CommissionRecordStatus,
  toStatus: CommissionRecordStatus
): CommissionTransitionValidationResult {
  if (fromStatus === toStatus) {
    return {
      allowed: false,
      fromStatus,
      toStatus,
      reasonAr: `العمولة موجودة بالفعل في الحالة (${fromStatus}).`,
    };
  }
  const allowedTargets = ALLOWED_STATUS_TRANSITIONS[fromStatus] ?? [];
  if (allowedTargets.includes(toStatus)) {
    return {
      allowed: true,
      fromStatus,
      toStatus,
      reasonAr: `الانتقال من (${fromStatus}) إلى (${toStatus}) مسموح وفق دورة حياة العمولات.`,
    };
  }
  return {
    allowed: false,
    fromStatus,
    toStatus,
    reasonAr: `انتقال حالة غير مسموح: لا يمكن نقل العمولة مباشرة من (${fromStatus}) إلى (${toStatus}).`,
  };
}

// ============================================================================
// AMENDMENTS, CANCELLATION, NO-SHOW & CLAWBACK CALCULATIONS (PURE — NO LEDGER WRITES)
// ============================================================================

/**
 * Re-computes entitled commission on an amended reservation using the record's FROZEN
 * Calculation Snapshot parameters (never mutated retroactively by external rule edits).
 */
export function previewCommissionAmendmentRecalculationPure(params: {
  record: CommissionRecord;
  amendedReservation: CustomerReservation;
  reasonType?: 'RESERVATION_AMENDMENT' | 'SUPPLY_COST_AMENDMENT';
  nowIso?: string;
}): CommissionRecalculationPreview {
  const {
    record,
    amendedReservation,
    reasonType = 'RESERVATION_AMENDMENT',
    nowIso = new Date().toISOString(),
  } = params;

  if (record.status === 'CANCELLED' || record.status === 'REVERSED') {
    return {
      valid: false,
      errorMessageAr: `لا يمكن إعادة احتساب عمولة في حالة نهائية (${record.status}).`,
      previousApprovedAmount: record.currentApprovedAmount,
      recalculatedAmount: record.currentApprovedAmount,
      deltaAmount: 0,
      previousStatus: record.status,
      recommendedStatus: record.status,
      requiresReapproval: false,
      newRemainingPayableAmount: record.remainingPayableAmount,
      newClawbackDueAmount: record.clawbackDueAmount,
      adjustmentReasonType: reasonType,
      updatedSnapshot: null,
      summaryAr: 'السجل مغلق نهائياً ولا يقبل التعديل.',
    };
  }

  if (amendedReservation.currency !== record.currency) {
    return {
      valid: false,
      errorMessageAr: `تعارض عملة بين العمولة (${record.currency}) والحجز المعدّل (${amendedReservation.currency}).`,
      previousApprovedAmount: record.currentApprovedAmount,
      recalculatedAmount: record.currentApprovedAmount,
      deltaAmount: 0,
      previousStatus: record.status,
      recommendedStatus: record.status,
      requiresReapproval: false,
      newRemainingPayableAmount: record.remainingPayableAmount,
      newClawbackDueAmount: record.clawbackDueAmount,
      adjustmentReasonType: reasonType,
      updatedSnapshot: null,
      summaryAr: 'تعارض عملة.',
    };
  }

  const snap = record.calculationSnapshot;
  // Reconstruct frozen rule parameters directly from CalculationSnapshot so historical rates never drift
  let calc: CommissionCalculationResult;
  if (snap.calculationBasis === 'CUSTOM_MANUAL') {
    calc = calculateCommissionAmountPure({
      reservation: amendedReservation,
      manualOverride: {
        currency: record.currency,
        manualAmount: snap.appliedRatePercent === null ? snap.appliedFixedAmount ?? record.originalCalculatedAmount : null,
        manualRatePercent: snap.appliedRatePercent,
        sellBaseMode: snap.sellBaseMode,
        reason: snap.basisDescriptionAr,
      },
      nowIso,
    });
  } else {
    const frozenSyntheticRule: CommissionRule = {
      id: snap.ruleId ?? 'FROZEN_SNAPSHOT_RULE',
      code: snap.ruleCode ?? 'FROZEN',
      nameAr: snap.basisDescriptionAr,
      isActive: true,
      priority: 1,
      direction: record.direction,
      beneficiaryType: record.beneficiaryType,
      scopeContractId:
        snap.calculationBasis === 'CONTRACT_AGREEMENT_RATE'
          ? amendedReservation.contractId ?? record.contractId
          : null,
      currency: record.currency,
      calculationBasis: snap.calculationBasis,
      contractFormulaType:
        snap.effectiveFormulaType === 'CUSTOM_MANUAL' ? 'PERCENT_OF_SELL' : snap.effectiveFormulaType,
      sellBaseMode: snap.sellBaseMode,
      ratePercent: snap.appliedRatePercent,
      fixedAmount: snap.appliedFixedAmount,
      eligibilityTrigger: record.eligibilityTrigger,
      allowOnCancellationPenalty: record.allowOnCancellationPenalty,
      settlementMode: record.settlementMode,
      effectiveFrom: '2000-01-01',
      createdByUserId: record.createdByUserId,
      createdBy: record.createdBy,
      createdAt: record.createdAt,
      updatedAt: nowIso,
      version: snap.ruleVersion ?? 1,
    };
    calc = calculateCommissionAmountPure({
      reservation: amendedReservation,
      rule: frozenSyntheticRule,
      nowIso,
    });
  }

  if (!calc.valid || !calc.snapshot) {
    return {
      valid: false,
      errorMessageAr: calc.errorMessageAr || 'فشل إعادة احتساب العمولة.',
      previousApprovedAmount: record.currentApprovedAmount,
      recalculatedAmount: record.currentApprovedAmount,
      deltaAmount: 0,
      previousStatus: record.status,
      recommendedStatus: record.status,
      requiresReapproval: false,
      newRemainingPayableAmount: record.remainingPayableAmount,
      newClawbackDueAmount: record.clawbackDueAmount,
      adjustmentReasonType: reasonType,
      updatedSnapshot: null,
      summaryAr: calc.errorMessageAr || 'فشل إعادة الاحتساب.',
    };
  }

  const prevCents = toCommissionCents(record.currentApprovedAmount);
  const nextCents = calc.amountCents;
  const deltaCents = nextCents - prevCents;
  const paidCents = toCommissionCents(record.paidAmount);
  const offsetAppliedCents = toCommissionCents(record.clawbackOffsetAppliedAmount ?? 0);
  const settledAgainstPayableCents = paidCents + offsetAppliedCents;

  let recommendedStatus: CommissionRecordStatus = record.status;
  let requiresReapproval = false;
  let newRemainingPayableCents = 0;
  let newClawbackDueCents = 0;

  if (record.status === 'PROJECTED' || record.status === 'ELIGIBLE') {
    if (calc.deferredUntilSupplyCostFinalized) {
      recommendedStatus = 'PROJECTED';
    } else {
      recommendedStatus = record.status;
    }
    newRemainingPayableCents = 0;
    newClawbackDueCents = 0;
  } else if (record.status === 'APPROVED') {
    if (nextCents === 0) {
      recommendedStatus = 'CANCELLED';
      newRemainingPayableCents = 0;
    } else if (deltaCents > 0) {
      // Upward change after approval requires re-approval before increasing payable commitment
      requiresReapproval = true;
      recommendedStatus = 'ELIGIBLE';
      newRemainingPayableCents = 0;
    } else {
      recommendedStatus = 'APPROVED';
      newRemainingPayableCents = Math.max(0, nextCents - settledAgainstPayableCents);
    }
  } else if (record.status === 'PARTIALLY_PAID' || record.status === 'PAID' || record.status === 'CLAWBACK_DUE') {
    // Historical paidAmount is NEVER erased; difference creates payable balance or CLAWBACK_DUE
    if (nextCents < paidCents) {
      newClawbackDueCents = paidCents - nextCents;
      newRemainingPayableCents = 0;
      recommendedStatus = 'CLAWBACK_DUE';
    } else if (nextCents > settledAgainstPayableCents) {
      newClawbackDueCents = 0;
      newRemainingPayableCents = nextCents - settledAgainstPayableCents;
      recommendedStatus = paidCents > 0 ? 'PARTIALLY_PAID' : 'APPROVED';
      if (deltaCents > 0) requiresReapproval = true;
    } else {
      newClawbackDueCents = 0;
      newRemainingPayableCents = 0;
      recommendedStatus = 'PAID';
    }
  }

  return {
    valid: true,
    previousApprovedAmount: fromCommissionCents(prevCents),
    recalculatedAmount: fromCommissionCents(nextCents),
    deltaAmount: fromCommissionCents(deltaCents),
    previousStatus: record.status,
    recommendedStatus,
    requiresReapproval,
    newRemainingPayableAmount: fromCommissionCents(newRemainingPayableCents),
    newClawbackDueAmount: fromCommissionCents(newClawbackDueCents),
    adjustmentReasonType: reasonType,
    updatedSnapshot: calc.snapshot,
    summaryAr:
      deltaCents === 0
        ? 'لم يتغير مبلغ العمولة بعد تعديل الحجز.'
        : deltaCents > 0
          ? `ارتفعت العمولة بمقدار ${fromCommissionCents(deltaCents)} ${record.currency}${requiresReapproval ? ' (تتطلب إعادة اعتماد للزيادة).' : '.'}`
          : newClawbackDueCents > 0
            ? `انخفضت العمولة بمقدار ${fromCommissionCents(-deltaCents)} ${record.currency} وتولّد مبلغ استرداد (Clawback) بقيمة ${fromCommissionCents(newClawbackDueCents)} ${record.currency} دون تعديل قيد الصرف التاريخي.`
            : `انخفضت العمولة بمقدار ${fromCommissionCents(-deltaCents)} ${record.currency}.`,
  };
}

/**
 * Extracts actually collected cancellation/No-Show penalty in integer cents.
 * Never returns uncollected penalties or original cancelled booking value.
 */
export function getCollectedCancellationPenaltyCents(
  reservation: CustomerReservation,
  collectedPenaltyAmountOverride?: number
): number {
  if (
    collectedPenaltyAmountOverride !== undefined &&
    Number.isFinite(collectedPenaltyAmountOverride)
  ) {
    return Math.max(0, toCommissionCents(collectedPenaltyAmountOverride));
  }
  const outcome = reservation.cancellationOutcome;
  if (!outcome) return 0;
  const finalPenaltyCents = Math.max(0, toCommissionCents(outcome.finalCustomerPenaltyAmount ?? 0));
  const retainedCents = Math.max(
    0,
    toCommissionCents(outcome.retainedFromCustomerAmount ?? outcome.retainedAmount ?? 0)
  );
  // Actually collected portion cannot exceed the final effective penalty
  return Math.min(finalPenaltyCents, retainedCents);
}

/**
 * Computes cancellation or No-Show impact on a CommissionRecord without mutating any ledger.
 * Strict rules:
 * - Default (`allowOnCancellationPenalty = false`): entitled commission becomes 0.
 * - Custom (`allowOnCancellationPenalty = true`): computed ONLY on actually collected penalty,
 *   NEVER on original cancelled booking sell value.
 * - If already paid > new entitled amount -> CLAWBACK_DUE (preserving original payout record intact).
 */
export function previewCommissionCancellationOrNoShowImpactPure(params: {
  record: CommissionRecord;
  reservation: CustomerReservation;
  eventType?: 'CANCELLATION' | 'NO_SHOW';
  collectedPenaltyAmountOverride?: number;
  nowIso?: string;
}): CommissionRecalculationPreview {
  const {
    record,
    reservation,
    eventType = reservation.status === 'NO_SHOW' ? 'NO_SHOW' : 'CANCELLATION',
    collectedPenaltyAmountOverride,
    nowIso = new Date().toISOString(),
  } = params;

  const reasonType: CommissionAdjustmentReasonType =
    eventType === 'NO_SHOW' ? 'NO_SHOW_ADJUSTMENT' : 'CANCELLATION_ADJUSTMENT';

  const prevCents = toCommissionCents(record.currentApprovedAmount);
  const paidCents = toCommissionCents(record.paidAmount);
  const snap = record.calculationSnapshot;

  let entitledCents = 0;
  let penaltyBaseCents = 0;

  if (record.allowOnCancellationPenalty) {
    const collectedPenaltyCents = getCollectedCancellationPenaltyCents(
      reservation,
      collectedPenaltyAmountOverride
    );

    if (collectedPenaltyCents > 0) {
      const outcome = reservation.cancellationOutcome;
      const isMargin =
        snap.effectiveFormulaType === 'PERCENT_OF_GROSS_MARGIN' ||
        snap.calculationBasis === 'PERCENT_OF_GROSS_MARGIN';

      if (isMargin) {
        const netImpactCents = Math.max(
          0,
          toCommissionCents(
            outcome?.netCancellationBrokerImpact ?? outcome?.netBrokerImpact ?? collectedPenaltyCents
          )
        );
        penaltyBaseCents = Math.min(collectedPenaltyCents, netImpactCents);
        entitledCents =
          snap.appliedRatePercent !== null
            ? roundPercentageOfCents(penaltyBaseCents, snap.appliedRatePercent)
            : 0;
      } else if (snap.appliedRatePercent !== null) {
        penaltyBaseCents = collectedPenaltyCents;
        entitledCents = roundPercentageOfCents(collectedPenaltyCents, snap.appliedRatePercent);
      } else {
        // Fixed models when explicitly allowed on penalty: capped at both original commission and collected penalty
        penaltyBaseCents = collectedPenaltyCents;
        const origCents = toCommissionCents(record.originalCalculatedAmount);
        entitledCents = Math.min(origCents, collectedPenaltyCents);
      }
    }
  }

  const deltaCents = entitledCents - prevCents;
  let recommendedStatus: CommissionRecordStatus;
  let newRemainingPayableCents = 0;
  let newClawbackDueCents = 0;

  if (paidCents > entitledCents) {
    recommendedStatus = 'CLAWBACK_DUE';
    newClawbackDueCents = paidCents - entitledCents;
    newRemainingPayableCents = 0;
  } else if (entitledCents === 0) {
    recommendedStatus = 'CANCELLED';
    newRemainingPayableCents = 0;
    newClawbackDueCents = 0;
  } else if (paidCents === entitledCents && paidCents > 0) {
    recommendedStatus = 'PAID';
    newRemainingPayableCents = 0;
    newClawbackDueCents = 0;
  } else {
    recommendedStatus =
      record.status === 'APPROVED' || record.status === 'PARTIALLY_PAID'
        ? paidCents > 0
          ? 'PARTIALLY_PAID'
          : 'APPROVED'
        : 'ELIGIBLE';
    newRemainingPayableCents =
      recommendedStatus === 'APPROVED' || recommendedStatus === 'PARTIALLY_PAID'
        ? Math.max(0, entitledCents - paidCents)
        : 0;
  }

  const updatedSnapshot: CommissionCalculationSnapshot = {
    ...structuredClone(snap),
    capturedAt: nowIso,
    computedBaseAmount: fromCommissionCents(penaltyBaseCents),
    computedCommissionAmount: fromCommissionCents(entitledCents),
    basisDescriptionAr: record.allowOnCancellationPenalty
      ? `تسوية ${eventType === 'NO_SHOW' ? 'عدم حضور (No-Show)' : 'إلغاء'} على الغرامة المحصّلة فعلياً (${fromCommissionCents(penaltyBaseCents)} ${record.currency}) فقط`
      : `إلغاء استحقاق العمولة بسبب ${eventType === 'NO_SHOW' ? 'عدم الحضور (No-Show)' : 'إلغاء الحجز'} (القاعدة الافتراضية: 0)`,
  };

  return {
    valid: true,
    previousApprovedAmount: fromCommissionCents(prevCents),
    recalculatedAmount: fromCommissionCents(entitledCents),
    deltaAmount: fromCommissionCents(deltaCents),
    previousStatus: record.status,
    recommendedStatus,
    requiresReapproval: false,
    newRemainingPayableAmount: fromCommissionCents(newRemainingPayableCents),
    newClawbackDueAmount: fromCommissionCents(newClawbackDueCents),
    adjustmentReasonType: reasonType,
    updatedSnapshot,
    summaryAr:
      newClawbackDueCents > 0
        ? `تولّد مبلغ استرداد (Clawback) بقيمة ${fromCommissionCents(newClawbackDueCents)} ${record.currency} نتيجة ${eventType === 'NO_SHOW' ? 'عدم الحضور' : 'الإلغاء'} بعد صرف سابق دون المساس بقيد الصرف التاريخي.`
        : entitledCents === 0
          ? `أُلغي استحقاق العمولة بالكامل (0 ${record.currency}) نتيجة ${eventType === 'NO_SHOW' ? 'عدم الحضور' : 'الإلغاء'}.`
          : `تعدّل استحقاق العمولة إلى ${fromCommissionCents(entitledCents)} ${record.currency} بناءً على الغرامة المحصّلة فعلياً فقط.`,
  };
}

/**
 * Pure non-cash Clawback offset calculator:
 * Documents exact allocation of open CLAWBACK_DUE record(s) against a subsequent approved commission
 * for the SAME beneficiary and SAME currency, strictly WITHOUT creating any phantom cash movement.
 */
export function calculateCommissionClawbackOffsetPure(params: {
  sourceClawbackRecords: CommissionRecord[];
  targetCommissionRecord: CommissionRecord;
  reason?: string;
  nowIso?: string;
}): CommissionClawbackOffsetCalculationResult {
  const {
    sourceClawbackRecords,
    targetCommissionRecord,
    reason = 'مقاصّة رصيد استرداد عمولة (Clawback) من عمولة لاحقة معتمدة دون حركة نقدية.',
    nowIso = new Date().toISOString(),
  } = params;

  if (
    targetCommissionRecord.status !== 'APPROVED' &&
    targetCommissionRecord.status !== 'PARTIALLY_PAID'
  ) {
    return {
      valid: false,
      errorCode: 'INVALID_TARGET_STATUS',
      errorMessageAr: `لا يمكن تنفيذ المقاصّة إلا مقابل عمولة لاحقة معتمدة للصرف (APPROVED / PARTIALLY_PAID)، والحالة الحالية هي (${targetCommissionRecord.status}).`,
      totalOffsetAmount: 0,
      targetNetPayableAfterOffset: targetCommissionRecord.remainingPayableAmount,
      allocations: [],
      createsCashMovement: false,
      flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH',
      summaryAr: 'حالة العمولة المستهدفة غير مؤهلة للمقاصّة.',
    };
  }

  let targetPayableCents = toCommissionCents(targetCommissionRecord.remainingPayableAmount);
  if (targetPayableCents <= 0) {
    return {
      valid: false,
      errorCode: 'NO_PAYABLE_AVAILABLE',
      errorMessageAr: 'لا يوجد رصيد متبقٍ مستحق للصرف في العمولة المستهدفة لتنفيذ المقاصّة.',
      totalOffsetAmount: 0,
      targetNetPayableAfterOffset: 0,
      allocations: [],
      createsCashMovement: false,
      flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH',
      summaryAr: 'لا يوجد رصيد مستحق للمقاصّة.',
    };
  }

  for (const src of sourceClawbackRecords) {
    if (
      src.beneficiaryType !== targetCommissionRecord.beneficiaryType ||
      src.beneficiaryId !== targetCommissionRecord.beneficiaryId
    ) {
      return {
        valid: false,
        errorCode: 'BENEFICIARY_MISMATCH',
        errorMessageAr: `يُمنع تنفيذ مقاصّة Clawback بين مستفيدَين مختلفَين (${src.beneficiaryName} ≠ ${targetCommissionRecord.beneficiaryName}).`,
        totalOffsetAmount: 0,
        targetNetPayableAfterOffset: fromCommissionCents(targetPayableCents),
        allocations: [],
        createsCashMovement: false,
        flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH',
        summaryAr: 'تعارض مستفيد في المقاصّة.',
      };
    }
    if (src.currency !== targetCommissionRecord.currency) {
      return {
        valid: false,
        errorCode: 'CURRENCY_MISMATCH',
        errorMessageAr: `يُمنع تنفيذ مقاصّة Clawback بين عملتَين مختلفتَين (${src.currency} ≠ ${targetCommissionRecord.currency}) دون تحويل ضمني.`,
        totalOffsetAmount: 0,
        targetNetPayableAfterOffset: fromCommissionCents(targetPayableCents),
        allocations: [],
        createsCashMovement: false,
        flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH',
        summaryAr: 'تعارض عملة في المقاصّة.',
      };
    }
  }

  const eligibleSources = sourceClawbackRecords.filter(
    (src) => src.status === 'CLAWBACK_DUE' && toCommissionCents(src.clawbackDueAmount) > 0
  );

  if (eligibleSources.length === 0) {
    return {
      valid: false,
      errorCode: 'NO_CLAWBACK_DUE',
      errorMessageAr: 'لا توجد أرصدة Clawback مفتوحة قابلة للمقاصّة.',
      totalOffsetAmount: 0,
      targetNetPayableAfterOffset: fromCommissionCents(targetPayableCents),
      allocations: [],
      createsCashMovement: false,
      flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH',
      summaryAr: 'لا يوجد رصيد Clawback مفتوح.',
    };
  }

  const allocations: CommissionClawbackOffsetAllocation[] = [];
  let totalOffsetCents = 0;

  for (let i = 0; i < eligibleSources.length && targetPayableCents > 0; i++) {
    const src = eligibleSources[i];
    const srcClawbackCents = toCommissionCents(src.clawbackDueAmount);
    const allocCents = Math.min(srcClawbackCents, targetPayableCents);
    if (allocCents <= 0) continue;

    const targetBeforeCents = targetPayableCents;
    targetPayableCents -= allocCents;
    totalOffsetCents += allocCents;

    allocations.push({
      id: `COFF-${src.id}-${targetCommissionRecord.id}-${i + 1}`,
      sourceClawbackRecordId: src.id,
      sourceClawbackCommissionNumber: src.commissionNumber,
      targetCommissionRecordId: targetCommissionRecord.id,
      targetCommissionNumber: targetCommissionRecord.commissionNumber,
      beneficiaryType: targetCommissionRecord.beneficiaryType,
      beneficiaryId: targetCommissionRecord.beneficiaryId,
      currency: targetCommissionRecord.currency,
      offsetAmount: fromCommissionCents(allocCents),
      sourceClawbackBefore: fromCommissionCents(srcClawbackCents),
      sourceClawbackAfter: fromCommissionCents(srcClawbackCents - allocCents),
      targetPayableBefore: fromCommissionCents(targetBeforeCents),
      targetPayableAfter: fromCommissionCents(targetPayableCents),
      flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH',
      createsCashMovement: false,
      reason,
      calculatedAt: nowIso,
    });
  }

  return {
    valid: true,
    totalOffsetAmount: fromCommissionCents(totalOffsetCents),
    targetNetPayableAfterOffset: fromCommissionCents(targetPayableCents),
    allocations,
    createsCashMovement: false,
    flowKind: 'COMMISSION_CLAWBACK_OFFSET_NON_CASH',
    summaryAr: `تم احتساب مقاصّة غير نقدية بقيمة ${fromCommissionCents(totalOffsetCents)} ${targetCommissionRecord.currency} (صافي المستحق للصرف بعد المقاصّة: ${fromCommissionCents(targetPayableCents)} ${targetCommissionRecord.currency}) دون إنشاء أي حركة نقدية وهمية.`,
  };
}

/**
 * Explicit semantic classifier separating erroneous payout reversal (`COMMISSION_REVERSAL_IN`)
 * from post-payout clawback collection (`COMMISSION_CLAWBACK_IN`) and non-cash offsets.
 */
export function classifyCommissionFinancialFlowPure(flowKind: CommissionFinancialFlowKind): {
  flowKind: CommissionFinancialFlowKind;
  isHistoricalPayoutReversal: boolean;
  createsCashMovement: boolean;
  direction: 'OUTFLOW' | 'INFLOW' | 'NON_CASH';
  labelAr: string;
} {
  switch (flowKind) {
    case 'COMMISSION_PAYOUT':
      return {
        flowKind,
        isHistoricalPayoutReversal: false,
        createsCashMovement: true,
        direction: 'OUTFLOW',
        labelAr: 'صرف عمولة معتمدة من الصندوق/البنك',
      };
    case 'COMMISSION_REVERSAL_IN':
      return {
        flowKind,
        isHistoricalPayoutReversal: true,
        createsCashMovement: true,
        direction: 'INFLOW',
        labelAr: 'عكس صرف عمولة سابق خاطئ (يردّ القيد ويعيد الرصيد للمستحق)',
      };
    case 'COMMISSION_CLAWBACK_IN':
      return {
        flowKind,
        isHistoricalPayoutReversal: false,
        createsCashMovement: true,
        direction: 'INFLOW',
        labelAr: 'تحصيل استرداد عمولة (Clawback) بعد إلغاء أو تخفيض — ليس عكساً تاريخياً للصرف الأصلي',
      };
    case 'COMMISSION_CLAWBACK_OFFSET_NON_CASH':
      return {
        flowKind,
        isHistoricalPayoutReversal: false,
        createsCashMovement: false,
        direction: 'NON_CASH',
        labelAr: 'مقاصّة استرداد عمولة (Clawback) من عمولة لاحقة دون حركة نقدية',
      };
  }
}

// ============================================================================
// MAKER-CHECKER GOVERNANCE & SINGLE-OWNER EXCEPTION VALIDATOR (PURE)
// ============================================================================

function userHasCommissionApprovePermission(user: User, roles: Role[]): boolean {
  if (!user.isActive) return false;
  const role = roles.find((r) => r.id === user.roleId);
  if (!role) return false;
  return (
    role.permissions.includes('COMMISSION_APPROVE') ||
    role.permissions.includes('ALL_MODULES')
  );
}

/**
 * Pure Maker-Checker governance evaluator (Approved Decision #5):
 * 1. NEVER allows approving one's own personal commission (`approver === beneficiary`) — EVEN for ROLE-ADMIN!
 * 2. Requires active user with `COMMISSION_APPROVE` (or `ALL_MODULES`).
 * 3. Standard Dual Control: `approver.id !== record.createdByUserId` -> allowed.
 * 4. Single-Owner Exception: if `approver.id === record.createdByUserId`, allowed ONLY when:
 *    - `approver.roleId === 'ROLE-ADMIN'`
 *    - Beneficiary is a DIFFERENT party (`beneficiaryUserId !== approver.id`)
 *    - NO other active user holds commission approval authority
 *    - Explicit non-empty documented reason (>= 8 chars) is supplied for the Audit Trail.
 */
export function evaluateCommissionApprovalGovernancePure(params: {
  record: CommissionRecord;
  approverUserId: string;
  users: User[];
  roles: Role[];
  singleOwnerExceptionReason?: string | null;
}): CommissionApprovalGovernanceResult {
  const { record, approverUserId, users, roles, singleOwnerExceptionReason } = params;

  const approver = users.find((u) => u.id === approverUserId);
  if (!approver || !approver.isActive) {
    return {
      allowed: false,
      governanceMode: 'DENIED',
      denialCode: 'APPROVER_INACTIVE_OR_MISSING',
      requiresAuditWarning: false,
      messageAr: 'رفض الحوكمة: المستخدم المعتمد غير موجود أو حسابه غير نشط.',
    };
  }

  if (!userHasCommissionApprovePermission(approver, roles)) {
    return {
      allowed: false,
      governanceMode: 'DENIED',
      denialCode: 'MISSING_APPROVE_PERMISSION',
      requiresAuditWarning: false,
      messageAr: `رفض الصلاحيات: المستخدم (${approver.fullName}) لا يملك صلاحية اعتماد العمولات (COMMISSION_APPROVE).`,
    };
  }

  // HARD INVARIANT: Beneficiary can NEVER approve their own commission (including ROLE-ADMIN!)
  const resolvedBeneficiaryUserId =
    record.beneficiaryUserId ??
    (record.beneficiaryType === 'EMPLOYEE' ? record.beneficiaryId : null);

  if (resolvedBeneficiaryUserId && resolvedBeneficiaryUserId === approver.id) {
    return {
      allowed: false,
      governanceMode: 'DENIED',
      denialCode: 'SELF_BENEFICIARY_FORBIDDEN',
      requiresAuditWarning: false,
      messageAr: `رفض أمني صارم: لا يجوز للمستفيد (${approver.fullName}) اعتماد عمولته الشخصية نهائياً، حتى في وضع المستخدم الوحيد.`,
    };
  }

  // Standard Maker-Checker (Creator !== Approver)
  if (approver.id !== record.createdByUserId) {
    return {
      allowed: true,
      governanceMode: 'STANDARD_DUAL_CONTROL',
      requiresAuditWarning: false,
      messageAr: `مسموح وفق الرقابة الثنائية القياسية (المنشئ ≠ المعتمد ≠ المستفيد).`,
    };
  }

  // Self-approval attempt (Creator === Approver) — check strict Single-Owner Exception
  if (approver.roleId !== 'ROLE-ADMIN') {
    return {
      allowed: false,
      governanceMode: 'DENIED',
      denialCode: 'SELF_APPROVAL_FORBIDDEN',
      requiresAuditWarning: false,
      messageAr: `رفض الحوكمة (Creator !== Approver): لا يجوز لغير المدير العام اعتماد عمولة قام بإنشائها بنفسه.`,
    };
  }

  const otherAuthorizedApprovers = users.filter(
    (u) => u.id !== approver.id && userHasCommissionApprovePermission(u, roles)
  );

  if (otherAuthorizedApprovers.length > 0) {
    return {
      allowed: false,
      governanceMode: 'DENIED',
      denialCode: 'OTHER_APPROVER_AVAILABLE',
      requiresAuditWarning: false,
      messageAr: `رفض استثناء المستخدم الوحيد: يوجد (${otherAuthorizedApprovers.length}) مستخدم نشط آخر يملك صلاحية اعتماد العمولات — يجب الاعتماد عبر مستخدم ثانٍ.`,
    };
  }

  const cleanExceptionReason = (singleOwnerExceptionReason ?? '').trim();
  if (cleanExceptionReason.length < 8) {
    return {
      allowed: false,
      governanceMode: 'DENIED',
      denialCode: 'SINGLE_OWNER_REASON_REQUIRED',
      requiresAuditWarning: false,
      messageAr: 'استثناء وضع المستخدم الوحيد للمدير العام يتطلب تدوين سبب موثق واضح (8 أحرف على الأقل) لسجل التدقيق.',
    };
  }

  return {
    allowed: true,
    governanceMode: 'SINGLE_OWNER_EXCEPTION',
    requiresAuditWarning: true,
    messageAr: `مسموح باستثناء وضع المستخدم الوحيد الموثق للمدير العام (${approver.fullName}) لاعتماد عمولة مستفيد آخر (${record.beneficiaryName}).`,
    auditWarningAr: `[تحذير تدقيق — استثناء المستخدم الوحيد]: اعتمد المدير العام (${approver.fullName}) عمولة أنشأها بنفسه لصالح مستفيد آخر (${record.beneficiaryName}) لعدم وجود معتمد ثانٍ نشط. السبب: ${cleanExceptionReason}`,
  };
}

// ============================================================================
// PROFITABILITY AFTER COMMISSIONS ENGINE (STRICT SAR vs MAD, ZERO DOUBLE-COUNT)
// ============================================================================

/**
 * Pure profitability report separating SAR and MAD strictly without implicit conversion.
 * Accounting formula (MANDATORY):
 *   Net Profit Before Commissions = totalSellAmount - totalSupplyCost - otherExpensesAmount
 *   Approved Commission Expense   = sum(currentApprovedAmount) for PAYABLE_TO_BENEFICIARY records
 *                                   in APPROVED | PARTIALLY_PAID | PAID | CLAWBACK_DUE
 *   Net Profit After Commissions  = Net Profit Before Commissions - Approved Commission Expense
 *
 * Cash-flow metrics (`paidCommissions`, `unpaidPayableCommissions`, `projectedCommissions`)
 * are reported independently and NEVER deducted a second time.
 */
export function calculateProfitabilityAfterCommissionsPure(params: {
  reservations: CustomerReservation[];
  commissionRecords: CommissionRecord[];
}): ProfitabilityAfterCommissionsReport {
  const { reservations, commissionRecords } = params;

  const commissionsByResId = new Map<string, CommissionRecord[]>();
  for (const rec of commissionRecords) {
    const list = commissionsByResId.get(rec.reservationId) ?? [];
    list.push(rec);
    commissionsByResId.set(rec.reservationId, list);
  }

  const rows: ReservationProfitabilityAfterCommissionsRow[] = [];

  type CurrencyAcc = {
    activeCount: number;
    sell: number;
    commercialRev: number;
    cost: number;
    otherExp: number;
    gross: number;
    netBefore: number;
    approvedComm: number;
    netAfter: number;
    projectedComm: number;
    paidComm: number;
    unpaidPayable: number;
    clawbackDue: number;
    cancelledOrReversed: number;
  };

  const acc: Record<CurrencyCode, CurrencyAcc> = {
    SAR: {
      activeCount: 0,
      sell: 0,
      commercialRev: 0,
      cost: 0,
      otherExp: 0,
      gross: 0,
      netBefore: 0,
      approvedComm: 0,
      netAfter: 0,
      projectedComm: 0,
      paidComm: 0,
      unpaidPayable: 0,
      clawbackDue: 0,
      cancelledOrReversed: 0,
    },
    MAD: {
      activeCount: 0,
      sell: 0,
      commercialRev: 0,
      cost: 0,
      otherExp: 0,
      gross: 0,
      netBefore: 0,
      approvedComm: 0,
      netAfter: 0,
      projectedComm: 0,
      paidComm: 0,
      unpaidPayable: 0,
      clawbackDue: 0,
      cancelledOrReversed: 0,
    },
  };

  for (const res of reservations) {
    const isNonRevenue = NON_REVENUE_RESERVATION_STATUSES.has(res.status);
    const decomp = decomposeReservationSellAndProfitPure(res);
    const sellCents = isNonRevenue ? 0 : decomp.totalSellCents;
    const commercialRevCents = isNonRevenue ? 0 : decomp.recognizedCommercialRevenueCents;
    const costCents = isNonRevenue ? 0 : decomp.supplyCostCents;
    const otherExpCents = isNonRevenue ? 0 : decomp.otherExpensesCents;
    const grossCents = isNonRevenue ? 0 : decomp.grossProfitCents;
    const netBeforeCents = isNonRevenue ? 0 : decomp.netProfitCents;

    // Only include commission records matching this reservation's native currency (strict isolation)
    const linkedComms = (commissionsByResId.get(res.id) ?? []).filter(
      (c) => c.currency === res.currency && c.direction === 'PAYABLE_TO_BENEFICIARY'
    );

    let approvedExpenseCents = 0;
    let projectedCents = 0;
    let paidCents = 0;
    let unpaidPayableCents = 0;
    let clawbackCents = 0;
    let cancelledOrReversedCents = 0;

    for (const c of linkedComms) {
      if (ACCRUED_EXPENSE_COMMISSION_STATUSES.has(c.status)) {
        // Deduct ONLY net entitled approved expense (currentApprovedAmount) ONCE — never add paidAmount!
        approvedExpenseCents += toCommissionCents(c.currentApprovedAmount);
        paidCents += toCommissionCents(c.paidAmount);
        unpaidPayableCents += toCommissionCents(c.remainingPayableAmount);
        clawbackCents += toCommissionCents(c.clawbackDueAmount);
      } else if (PROJECTED_OR_PENDING_COMMISSION_STATUSES.has(c.status)) {
        projectedCents += toCommissionCents(c.currentApprovedAmount);
      } else if (c.status === 'CANCELLED' || c.status === 'REVERSED') {
        cancelledOrReversedCents += toCommissionCents(c.originalCalculatedAmount);
      }
    }

    const netAfterCents = netBeforeCents - approvedExpenseCents;

    rows.push({
      reservationId: res.id,
      reservationNumber: res.reservationNumber,
      currency: res.currency,
      reservationStatus: res.status,
      totalSellAmount: fromCommissionCents(sellCents),
      totalSupplyCost: fromCommissionCents(costCents),
      otherExpensesAmount: fromCommissionCents(otherExpCents),
      expectedGrossProfit: fromCommissionCents(grossCents),
      netProfitBeforeCommissions: fromCommissionCents(netBeforeCents),
      approvedCommissionExpense: fromCommissionCents(approvedExpenseCents),
      netProfitAfterCommissions: fromCommissionCents(netAfterCents),
      projectedCommissions: fromCommissionCents(projectedCents),
      paidCommissions: fromCommissionCents(paidCents),
      unpaidPayableCommissions: fromCommissionCents(unpaidPayableCents),
      clawbackDueAmount: fromCommissionCents(clawbackCents),
      cancelledOrReversedAmount: fromCommissionCents(cancelledOrReversedCents),
      exceedsGrossMarginWarning: !isNonRevenue && approvedExpenseCents > grossCents,
    });

    const b = acc[res.currency];
    if (!isNonRevenue) {
      b.activeCount += 1;
    }
    b.sell += sellCents;
    b.commercialRev += commercialRevCents;
    b.cost += costCents;
    b.otherExp += otherExpCents;
    b.gross += grossCents;
    b.netBefore += netBeforeCents;
    b.approvedComm += approvedExpenseCents;
    b.netAfter += netAfterCents;
    b.projectedComm += projectedCents;
    b.paidComm += paidCents;
    b.unpaidPayable += unpaidPayableCents;
    b.clawbackDue += clawbackCents;
    b.cancelledOrReversed += cancelledOrReversedCents;
  }

  const buildCurrencySummary = (currency: CurrencyCode): CurrencyProfitabilityAfterCommissionsSummary => {
    const b = acc[currency];
    const marginPercent =
      b.commercialRev > 0
        ? Math.round((b.netAfter / b.commercialRev) * 1000) / 10
        : 0;

    return {
      currency,
      activeReservationsCount: b.activeCount,
      totalSellAmount: fromCommissionCents(b.sell),
      totalSupplyCost: fromCommissionCents(b.cost),
      totalOtherExpenses: fromCommissionCents(b.otherExp),
      totalGrossProfit: fromCommissionCents(b.gross),
      netProfitBeforeCommissions: fromCommissionCents(b.netBefore),
      approvedCommissionExpense: fromCommissionCents(b.approvedComm),
      netProfitAfterCommissions: fromCommissionCents(b.netAfter),
      netMarginAfterCommissionsPercent: marginPercent,
      projectedCommissions: fromCommissionCents(b.projectedComm),
      paidCommissions: fromCommissionCents(b.paidComm),
      unpaidPayableCommissions: fromCommissionCents(b.unpaidPayable),
      clawbackDueTotal: fromCommissionCents(b.clawbackDue),
      cancelledOrReversedTotal: fromCommissionCents(b.cancelledOrReversed),
    };
  };

  return {
    rows,
    byCurrency: {
      SAR: buildCurrencySummary('SAR'),
      MAD: buildCurrencySummary('MAD'),
    },
  };
}
