import type {
  CancellationEventType,
  Contract,
  ContractRateNightTaxSnapshot,
  CurrencyCode,
  CustomerInvoice,
  CustomerReservation,
  InputTaxRecoverabilityClassification,
  InvoiceLineItem,
  InvoicePartyType,
  InvoiceTaxSummarySnapshot,
  PaymentComponentAllocationBreakdown,
  ReservationTaxSummary,
  SupplierInvoice,
  TaxAccountingCategory,
  TaxAdjustmentRecord,
  TaxAndFeeBeneficiaryClassification,
  TaxAndFeeCalculationBase,
  TaxAndFeeCalculationMethod,
  TaxAndFeeKind,
  TaxAndFeeLineItem,
  TaxAndFeeRule,
  TaxAndFeeRuleSnapshot,
  TaxClassificationCurrencySummary,
  TaxLiabilityEntry,
  TaxLiabilityEntryCategory,
  TaxLiabilityRecognitionPolicy,
  TaxLiabilitySourceType,
  TaxRemittanceRecord,
  CommercialAdjustmentRecord,
  ClientSupplierOffsetRecord,
  WithholdingTaxConfig,
  WithholdingTaxSourceType,
  WithholdingTaxBearerParty,
  WithholdingTaxCalculationMode,
  TaxPeriodRecord,
  TaxPeriodCurrencySummary,
  TaxPeriodSummarySnapshot,
  TaxGovernanceCurrencySummary,
  TaxGovernanceUserCapabilities,
  TaxAnalyticsCurrencyReport,
  TaxAnalyticsPeriodBreakdownRow,
  TaxAnalyticsReportResult,
  Role,
  User,
  WithholdingTaxRecord,
} from '../types/irm';

// ============================================================================
// COMMAND 37.1 (P0/P1) — PURE TAX, FEE, NET REVENUE & PROFITABILITY ENGINE
// Zero React, Repository, SQLite, Network, or Storage dependencies.
// Zero circular dependencies with irmEngine / commissionEngine.
// Strictly preserves SAR vs MAD isolation and integer-cent precision.
// ============================================================================

export function toTaxCents(amount: number): number {
  if (!Number.isFinite(amount)) return 0;
  return Math.round((amount + Number.EPSILON) * 100);
}

export function fromTaxCents(cents: number): number {
  if (!Number.isFinite(cents)) return 0;
  return Math.round(cents) / 100;
}

export function roundTaxPercentageOfCents(baseCents: number, ratePercent: number): number {
  if (!Number.isFinite(baseCents) || !Number.isFinite(ratePercent) || baseCents === 0 || ratePercent === 0) {
    return 0;
  }
  const scaled = (baseCents * ratePercent) / 100;
  return scaled >= 0 ? Math.round(scaled + Number.EPSILON) : -Math.round(-scaled + Number.EPSILON);
}

export function isPassThroughClassification(
  classification: TaxAndFeeBeneficiaryClassification
): boolean {
  return classification !== 'BROKER_REVENUE';
}

export function isBrokerRevenueClassification(
  classification: TaxAndFeeBeneficiaryClassification
): boolean {
  return classification === 'BROKER_REVENUE';
}

export function isTaxAndFeeRuleEffectiveOnDatePure(
  rule: TaxAndFeeRule,
  asOfDateIso?: string | null
): boolean {
  if (!rule.isActive) return false;
  if (!asOfDateIso) return true;
  if (rule.effectiveFrom && asOfDateIso < rule.effectiveFrom) return false;
  if (rule.effectiveTo && asOfDateIso > rule.effectiveTo) return false;
  return true;
}

export interface TaxAndFeeValidationResult {
  valid: boolean;
  errorCode?:
    | 'INVALID_RULE_DEFINITION'
    | 'DUPLICATE_RULE'
    | 'CURRENCY_MISMATCH'
    | 'INVALID_RATE_OR_AMOUNT'
    | 'INVALID_EFFECTIVE_DATES'
    | 'INCLUDED_FEES_EXCEED_BASE';
  errorMessageAr?: string;
}

/**
 * Validates tax/fee rules before calculation:
 * - Prevents duplicate rules (by id or normalized code)
 * - Enforces strict SAR vs MAD currency match (no implicit FX conversion)
 * - Rejects negative amounts/rates, percentages > 100%, NaN/Infinity, and invalid date windows
 */
export function validateTaxAndFeeRulesPure(params: {
  rules: TaxAndFeeRule[];
  currency: CurrencyCode;
  asOfDateIso?: string | null;
}): TaxAndFeeValidationResult {
  const { rules, currency, asOfDateIso } = params;
  const seenIds = new Set<string>();
  const seenCodes = new Set<string>();

  for (let i = 0; i < rules.length; i++) {
    const r = rules[i];
    if (!r || !r.id?.trim() || !r.code?.trim()) {
      return {
        valid: false,
        errorCode: 'INVALID_RULE_DEFINITION',
        errorMessageAr: `تعريف قاعدة الضريبة/الرسم رقم #${i + 1} غير مكتمل (ينقص المعرف أو الرمز).`,
      };
    }

    const normId = r.id.trim();
    const normCode = r.code.trim().toUpperCase();
    if (seenIds.has(normId) || seenCodes.has(normCode)) {
      return {
        valid: false,
        errorCode: 'DUPLICATE_RULE',
        errorMessageAr: `تم رفض التكرار: قاعدة الضريبة/الرسم (${r.code}) مكررة في نفس الحجز.`,
      };
    }
    seenIds.add(normId);
    seenCodes.add(normCode);

    if (r.currency !== currency) {
      return {
        valid: false,
        errorCode: 'CURRENCY_MISMATCH',
        errorMessageAr: `تعارض عملة: قاعدة الضريبة/الرسم (${r.nameAr || r.code}) بعملة (${r.currency}) لا تطابق عملة المعاملة (${currency}).`,
      };
    }

    if (!Number.isFinite(r.applyOrder) || r.applyOrder < 0) {
      return {
        valid: false,
        errorCode: 'INVALID_RULE_DEFINITION',
        errorMessageAr: `ترتيب التطبيق (applyOrder) للقاعدة (${r.code}) يجب أن يكون رقماً غير سالب.`,
      };
    }

    if (r.effectiveFrom && r.effectiveTo && r.effectiveFrom > r.effectiveTo) {
      return {
        valid: false,
        errorCode: 'INVALID_EFFECTIVE_DATES',
        errorMessageAr: `نطاق تواريخ سريان القاعدة (${r.code}) غير صالح (${r.effectiveFrom} > ${r.effectiveTo}).`,
      };
    }

    if (asOfDateIso && r.effectiveFrom && r.effectiveTo && r.effectiveFrom > r.effectiveTo) {
      return {
        valid: false,
        errorCode: 'INVALID_EFFECTIVE_DATES',
        errorMessageAr: `تاريخ السريان للقاعدة (${r.code}) غير متسق.`,
      };
    }

    if (r.calculationMethod === 'PERCENTAGE') {
      const pct = r.ratePercent;
      if (pct === null || pct === undefined || !Number.isFinite(pct) || pct < 0 || pct > 100) {
        return {
          valid: false,
          errorCode: 'INVALID_RATE_OR_AMOUNT',
          errorMessageAr: `نسبة الضريبة/الرسم للقاعدة (${r.nameAr || r.code}) يجب أن تكون بين 0% و 100%.`,
        };
      }
    } else {
      const fixed = r.fixedAmount;
      if (fixed === null || fixed === undefined || !Number.isFinite(fixed) || fixed < 0) {
        return {
          valid: false,
          errorCode: 'INVALID_RATE_OR_AMOUNT',
          errorMessageAr: `القيمة الثابتة للقاعدة (${r.nameAr || r.code}) يجب أن تكون رقماً غير سالب.`,
        };
      }
    }
  }

  return { valid: true };
}

/**
 * Mathematically extracts net commercial base and inclusive tax from a tax-inclusive gross amount
 * using integer-cent basis-point arithmetic (1% = 100 bp) so netCents + taxCents === grossCents always.
 */
export function extractInclusiveTaxPure(params: {
  grossCents: number;
  ratePercent: number;
}): {
  grossCents: number;
  netCents: number;
  taxCents: number;
} {
  const grossCents = Math.max(0, Math.round(params.grossCents || 0));
  const ratePercent = Number.isFinite(params.ratePercent) ? Math.max(0, params.ratePercent) : 0;

  if (grossCents === 0 || ratePercent === 0) {
    return { grossCents, netCents: grossCents, taxCents: 0 };
  }

  const rateBp = Math.round((ratePercent + Number.EPSILON) * 100);
  const netCents = Math.round((grossCents * 10000) / (10000 + rateBp));
  const taxCents = grossCents - netCents;

  return { grossCents, netCents, taxCents };
}

function getQuantityBasisForMethod(
  method: TaxAndFeeCalculationMethod,
  metrics: {
    nightsCount: number;
    roomsCount: number;
    roomNightsCount: number;
    guestsCount: number;
    personNightsCount: number;
  }
): number {
  switch (method) {
    case 'PER_NIGHT':
      return metrics.nightsCount;
    case 'PER_ROOM_NIGHT':
      return metrics.roomNightsCount;
    case 'PER_PERSON_NIGHT':
      return metrics.personNightsCount;
    case 'PER_ROOM':
      return metrics.roomsCount;
    case 'PER_PERSON':
      return metrics.guestsCount;
    case 'FIXED':
    case 'PERCENTAGE':
    default:
      return 1;
  }
}

export interface CalculateTaxAndFeeLinesParams {
  rules: TaxAndFeeRule[];
  currency: CurrencyCode;
  subtotalSellCents: number;
  extraServicesCents: number;
  discountCents: number;
  nightsCount: number;
  roomsCount: number;
  guestsCount: number;
  asOfDateIso?: string | null;
  capturedAt?: string;
}

export interface CalculateTaxAndFeeLinesResult {
  valid: boolean;
  errorCode?: TaxAndFeeValidationResult['errorCode'];
  errorMessageAr?: string;
  lines: TaxAndFeeLineItem[];
  enteredBaseCents: number;
  netCommercialBaseCents: number;
  grossTotalCents: number;
}

/**
 * Deterministic multi-rule tax and fee calculation engine:
 * - Sorts deterministically by (applyOrder ASC, id ASC)
 * - Handles inclusive rules (fixed deductions + percentage back-calculation) cleanly without double-taxation
 * - Handles exclusive rules (NET_BASE, ROOM_SUBTOTAL, NET_AFTER_DISCOUNT, PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES)
 * - Freezes a `TaxAndFeeRuleSnapshot` on every line item
 */
export function calculateTaxAndFeeLinesPure(
  params: CalculateTaxAndFeeLinesParams
): CalculateTaxAndFeeLinesResult {
  const {
    rules,
    currency,
    subtotalSellCents,
    extraServicesCents,
    discountCents,
    nightsCount,
    roomsCount,
    guestsCount,
    asOfDateIso = null,
    capturedAt = new Date().toISOString(),
  } = params;

  const enteredBaseCents = Math.max(0, subtotalSellCents + extraServicesCents - discountCents);
  const validation = validateTaxAndFeeRulesPure({ rules, currency, asOfDateIso });
  if (!validation.valid) {
    return {
      valid: false,
      errorCode: validation.errorCode,
      errorMessageAr: validation.errorMessageAr,
      lines: [],
      enteredBaseCents,
      netCommercialBaseCents: enteredBaseCents,
      grossTotalCents: enteredBaseCents,
    };
  }

  const effectiveRules = [...rules]
    .filter((r) => isTaxAndFeeRuleEffectiveOnDatePure(r, asOfDateIso))
    .sort((a, b) => a.applyOrder - b.applyOrder || a.id.localeCompare(b.id));

  const safeNights = Math.max(0, Math.floor(nightsCount || 0));
  const safeRooms = Math.max(0, Math.floor(roomsCount || 0));
  const safeGuests = Math.max(0, Math.floor(guestsCount || 0));

  const metrics = {
    nightsCount: safeNights,
    roomsCount: safeRooms,
    roomNightsCount: safeRooms * safeNights,
    guestsCount: safeGuests,
    personNightsCount: safeGuests * safeNights,
  };

  const makeSnapshot = (r: TaxAndFeeRule): TaxAndFeeRuleSnapshot => ({
    capturedAt,
    ruleId: r.id,
    code: r.code,
    nameAr: r.nameAr,
    kind: r.kind,
    calculationMethod: r.calculationMethod,
    beneficiaryClassification: r.beneficiaryClassification,
    calculationBase: r.calculationBase,
    inclusive: r.inclusive,
    ratePercent: r.ratePercent ?? null,
    fixedAmount: r.fixedAmount ?? null,
    currency: r.currency,
    applyOrder: r.applyOrder,
    applyOnPreviousRules: Boolean(
      r.applyOnPreviousRules || r.calculationBase === 'PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES'
    ),
    ruleVersion: r.version ?? 1,
    outputTaxLiability: r.outputTaxLiability,
    allowDiscountReduction: r.allowDiscountReduction,
    refundableOnCancellation: r.refundableOnCancellation,
    taxableOnPenalty: r.taxableOnPenalty,
  });

  // 1. Handle inclusive rules first (fixed inclusive amounts subtracted, then inclusive % back-calculated)
  const inclusiveFixedRules = effectiveRules.filter(
    (r) => r.inclusive && r.calculationMethod !== 'PERCENTAGE'
  );
  const inclusivePctRules = effectiveRules.filter(
    (r) => r.inclusive && r.calculationMethod === 'PERCENTAGE'
  );
  const exclusiveRules = effectiveRules.filter((r) => !r.inclusive);

  const lineMap = new Map<string, TaxAndFeeLineItem>();
  let inclusiveFixedTotalCents = 0;

  for (const r of inclusiveFixedRules) {
    const qty = getQuantityBasisForMethod(r.calculationMethod, metrics);
    const unitCents = toTaxCents(r.fixedAmount ?? 0);
    const amountCents = unitCents * qty;
    inclusiveFixedTotalCents += amountCents;
    lineMap.set(r.id, {
      id: `TFL-${r.id}-${lineMap.size + 1}`,
      ruleId: r.id,
      code: r.code,
      nameAr: r.nameAr,
      kind: r.kind,
      beneficiaryClassification: r.beneficiaryClassification,
      calculationMethod: r.calculationMethod,
      calculationBase: r.calculationBase,
      inclusive: true,
      ratePercent: null,
      fixedAmount: fromTaxCents(unitCents),
      quantityBasis: qty,
      baseAmount: fromTaxCents(enteredBaseCents),
      computedAmount: fromTaxCents(amountCents),
      currency: r.currency,
      applyOrder: r.applyOrder,
      ruleSnapshot: makeSnapshot(r),
    });
  }

  const inclusiveTaxPoolCents = enteredBaseCents - inclusiveFixedTotalCents;
  if (inclusiveTaxPoolCents < 0) {
    return {
      valid: false,
      errorCode: 'INCLUDED_FEES_EXCEED_BASE',
      errorMessageAr:
        'مجموع الرسوم المضمّنة في السعر يتجاوز إجمالي قيمة الحجز قبل الإضافات.',
      lines: [],
      enteredBaseCents,
      netCommercialBaseCents: enteredBaseCents,
      grossTotalCents: enteredBaseCents,
    };
  }

  let netCommercialBaseCents = inclusiveTaxPoolCents;

  if (inclusivePctRules.length > 0) {
    const totalInclusivePct = inclusivePctRules.reduce(
      (sum, r) => sum + Math.max(0, r.ratePercent ?? 0),
      0
    );
    const extracted = extractInclusiveTaxPure({
      grossCents: inclusiveTaxPoolCents,
      ratePercent: totalInclusivePct,
    });
    netCommercialBaseCents = extracted.netCents;

    let remainingTaxToAssignCents = extracted.taxCents;
    for (let idx = 0; idx < inclusivePctRules.length; idx++) {
      const r = inclusivePctRules[idx];
      const pct = Math.max(0, r.ratePercent ?? 0);
      const isLast = idx === inclusivePctRules.length - 1;
      const ruleTaxCents = isLast
        ? Math.max(0, remainingTaxToAssignCents)
        : roundTaxPercentageOfCents(netCommercialBaseCents, pct);
      remainingTaxToAssignCents -= ruleTaxCents;

      lineMap.set(r.id, {
        id: `TFL-${r.id}-${lineMap.size + 1}`,
        ruleId: r.id,
        code: r.code,
        nameAr: r.nameAr,
        kind: r.kind,
        beneficiaryClassification: r.beneficiaryClassification,
        calculationMethod: r.calculationMethod,
        calculationBase: r.calculationBase,
        inclusive: true,
        ratePercent: pct,
        fixedAmount: null,
        quantityBasis: 1,
        baseAmount: fromTaxCents(netCommercialBaseCents),
        computedAmount: fromTaxCents(ruleTaxCents),
        currency: r.currency,
        applyOrder: r.applyOrder,
        ruleSnapshot: makeSnapshot(r),
      });
    }
  }

  // Derive consistent sub-bases after inclusive extraction (exact integer basis-point math)
  const totalInclusivePctSum = inclusivePctRules.reduce(
    (sum, r) => sum + Math.max(0, r.ratePercent ?? 0),
    0
  );
  const netRoomSubtotalCents =
    inclusivePctRules.length > 0
      ? Math.min(
          netCommercialBaseCents,
          extractInclusiveTaxPure({
            grossCents: subtotalSellCents,
            ratePercent: totalInclusivePctSum,
          }).netCents
        )
      : subtotalSellCents;
  const netAfterDiscountCents = Math.max(0, netCommercialBaseCents - extraServicesCents);

  // 2. Apply exclusive rules deterministically in applyOrder sequence
  let runningExclusiveSubtotalCents = netCommercialBaseCents;
  let totalExclusiveAdditionsCents = 0;

  for (const r of exclusiveRules) {
    const qty = getQuantityBasisForMethod(r.calculationMethod, metrics);
    let baseCents = netCommercialBaseCents;

    if (
      r.applyOnPreviousRules ||
      r.calculationBase === 'PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES'
    ) {
      baseCents = runningExclusiveSubtotalCents;
    } else if (r.calculationBase === 'ROOM_SUBTOTAL') {
      baseCents = netRoomSubtotalCents;
    } else if (r.calculationBase === 'NET_AFTER_DISCOUNT') {
      baseCents = netAfterDiscountCents;
    }

    let computedCents = 0;
    if (r.calculationMethod === 'PERCENTAGE') {
      const pct = Math.max(0, r.ratePercent ?? 0);
      computedCents = roundTaxPercentageOfCents(baseCents, pct);
    } else {
      const unitCents = toTaxCents(r.fixedAmount ?? 0);
      computedCents = unitCents * qty;
    }

    runningExclusiveSubtotalCents += computedCents;
    totalExclusiveAdditionsCents += computedCents;

    lineMap.set(r.id, {
      id: `TFL-${r.id}-${lineMap.size + 1}`,
      ruleId: r.id,
      code: r.code,
      nameAr: r.nameAr,
      kind: r.kind,
      beneficiaryClassification: r.beneficiaryClassification,
      calculationMethod: r.calculationMethod,
      calculationBase: r.calculationBase,
      inclusive: false,
      ratePercent: r.calculationMethod === 'PERCENTAGE' ? (r.ratePercent ?? 0) : null,
      fixedAmount: r.calculationMethod === 'PERCENTAGE' ? null : fromTaxCents(toTaxCents(r.fixedAmount ?? 0)),
      quantityBasis: qty,
      baseAmount: fromTaxCents(baseCents),
      computedAmount: fromTaxCents(computedCents),
      currency: r.currency,
      applyOrder: r.applyOrder,
      ruleSnapshot: makeSnapshot(r),
    });
  }

  const orderedLines = effectiveRules
    .map((r) => lineMap.get(r.id))
    .filter((l): l is TaxAndFeeLineItem => Boolean(l));

  const grossTotalCents = enteredBaseCents + totalExclusiveAdditionsCents;

  return {
    valid: true,
    lines: orderedLines,
    enteredBaseCents,
    netCommercialBaseCents,
    grossTotalCents,
  };
}

export interface PassThroughTotalsBreakdownCents {
  totalTaxesCents: number;
  totalFeesCents: number;
  totalCombinedTaxesAndFeesCents: number;
  inclusiveTaxesExtractedCents: number;
  exclusiveTaxesAddedCents: number;
  inclusiveFeesExtractedCents: number;
  exclusiveFeesAddedCents: number;
  governmentPassThroughCents: number;
  supplierPassThroughCents: number;
  otherPassThroughCents: number;
  passThroughTaxesCents: number;
  passThroughFeesCents: number;
  totalPassThroughCents: number;
  brokerFeeRevenueCents: number;
  inclusiveBrokerFeeRevenueCents: number;
  exclusiveBrokerFeeRevenueCents: number;
}

/**
 * Classifies and sums structured TaxAndFeeLineItem lines into pass-through obligations
 * versus broker revenue fees in exact integer cents.
 */
export function computePassThroughTotalsPure(
  lines: TaxAndFeeLineItem[]
): PassThroughTotalsBreakdownCents {
  let totalTaxesCents = 0;
  let totalFeesCents = 0;
  let inclusiveTaxesExtractedCents = 0;
  let exclusiveTaxesAddedCents = 0;
  let inclusiveFeesExtractedCents = 0;
  let exclusiveFeesAddedCents = 0;
  let governmentPassThroughCents = 0;
  let supplierPassThroughCents = 0;
  let otherPassThroughCents = 0;
  let passThroughTaxesCents = 0;
  let passThroughFeesCents = 0;
  let brokerFeeRevenueCents = 0;
  let inclusiveBrokerFeeRevenueCents = 0;
  let exclusiveBrokerFeeRevenueCents = 0;

  for (const line of lines) {
    const cents = Math.max(0, toTaxCents(line.computedAmount));

    if (line.kind === 'TAX') {
      totalTaxesCents += cents;
      if (line.inclusive) inclusiveTaxesExtractedCents += cents;
      else exclusiveTaxesAddedCents += cents;
    } else {
      totalFeesCents += cents;
      if (line.inclusive) inclusiveFeesExtractedCents += cents;
      else exclusiveFeesAddedCents += cents;
    }

    if (line.beneficiaryClassification === 'BROKER_REVENUE') {
      brokerFeeRevenueCents += cents;
      if (line.inclusive) inclusiveBrokerFeeRevenueCents += cents;
      else exclusiveBrokerFeeRevenueCents += cents;
    } else {
      if (line.kind === 'TAX') passThroughTaxesCents += cents;
      else passThroughFeesCents += cents;

      if (line.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH') {
        governmentPassThroughCents += cents;
      } else if (line.beneficiaryClassification === 'SUPPLIER_PASS_THROUGH') {
        supplierPassThroughCents += cents;
      } else {
        otherPassThroughCents += cents;
      }
    }
  }

  return {
    totalTaxesCents,
    totalFeesCents,
    totalCombinedTaxesAndFeesCents: totalTaxesCents + totalFeesCents,
    inclusiveTaxesExtractedCents,
    exclusiveTaxesAddedCents,
    inclusiveFeesExtractedCents,
    exclusiveFeesAddedCents,
    governmentPassThroughCents,
    supplierPassThroughCents,
    otherPassThroughCents,
    passThroughTaxesCents,
    passThroughFeesCents,
    totalPassThroughCents: passThroughTaxesCents + passThroughFeesCents,
    brokerFeeRevenueCents,
    inclusiveBrokerFeeRevenueCents,
    exclusiveBrokerFeeRevenueCents,
  };
}

export interface BuildReservationTaxSummaryInput {
  currency: CurrencyCode;
  subtotalSellAmount: number;
  extraServicesAmount: number;
  discountAmount: number;
  totalSupplyCost: number;
  otherExpensesAmount?: number;
  nightsCount: number;
  roomsCount: number;
  guestsCount: number;
  taxIncludedInContract: boolean;
  contractTaxPercent: number;
  sellPricesIncludeTax?: boolean;
  appliedSellTaxPercent?: number;
  additionalFeesAmount?: number;
  additionalFeesClassification?: TaxAndFeeBeneficiaryClassification;
  legacyTaxesAndFeesAmount?: number;
  taxAndFeeRules?: TaxAndFeeRule[];
  asOfDateIso?: string | null;
  capturedAt?: string;
}

export interface BuildReservationTaxSummaryResult {
  valid: boolean;
  errorCode?: TaxAndFeeValidationResult['errorCode'];
  errorMessageAr?: string;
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
}

/**
 * Single authoritative builder for reservation/quotation taxes, fees, net commercial revenue,
 * and pass-through-isolated broker profit.
 */
export function buildReservationTaxSummaryPure(
  params: BuildReservationTaxSummaryInput
): BuildReservationTaxSummaryResult {
  const {
    currency,
    subtotalSellAmount,
    extraServicesAmount,
    discountAmount,
    totalSupplyCost,
    otherExpensesAmount = 0,
    nightsCount,
    roomsCount,
    guestsCount,
    taxIncludedInContract,
    contractTaxPercent,
    sellPricesIncludeTax,
    appliedSellTaxPercent,
    additionalFeesAmount,
    additionalFeesClassification = 'OTHER_PASS_THROUGH',
    legacyTaxesAndFeesAmount,
    taxAndFeeRules,
    asOfDateIso = null,
    capturedAt = new Date().toISOString(),
  } = params;

  const subtotalSellCents = toTaxCents(subtotalSellAmount);
  const extraCents = toTaxCents(extraServicesAmount);
  const discountCents = toTaxCents(discountAmount);
  const supplyCostCents = toTaxCents(totalSupplyCost);
  const otherExpenseCents = toTaxCents(otherExpensesAmount);
  const enteredBaseCents = Math.max(0, subtotalSellCents + extraCents - discountCents);

  const contractTaxPctClean = Math.max(0, Number.isFinite(contractTaxPercent) ? contractTaxPercent : 0);

  let lines: TaxAndFeeLineItem[] = [];
  let resolvedSellPricesIncludeTax = sellPricesIncludeTax !== undefined ? sellPricesIncludeTax : true;
  let resolvedSellTaxPercent = 0;
  let totalSellCents = enteredBaseCents;

  const hasExplicitRules = Array.isArray(taxAndFeeRules) && taxAndFeeRules.length > 0;
  const hasStructuredScalarInput =
    sellPricesIncludeTax !== undefined ||
    appliedSellTaxPercent !== undefined ||
    additionalFeesAmount !== undefined;

  if (hasExplicitRules) {
    const combinedRules: TaxAndFeeRule[] = [...taxAndFeeRules!];
    const extraFeeCents = toTaxCents(additionalFeesAmount ?? 0);
    if (extraFeeCents > 0) {
      combinedRules.push({
        id: 'RULE-ADDITIONAL-FEE-SCALAR',
        code: 'ADDITIONAL_FEE',
        nameAr: 'رسوم إضافية موثقة',
        kind: 'FEE',
        calculationMethod: 'FIXED',
        beneficiaryClassification: additionalFeesClassification,
        calculationBase: 'NET_BASE',
        inclusive: false,
        fixedAmount: fromTaxCents(extraFeeCents),
        currency,
        applyOrder: 999,
        isActive: true,
        version: 1,
      });
    }

    const rulesRes = calculateTaxAndFeeLinesPure({
      rules: combinedRules,
      currency,
      subtotalSellCents,
      extraServicesCents: extraCents,
      discountCents,
      nightsCount,
      roomsCount,
      guestsCount,
      asOfDateIso,
      capturedAt,
    });

    if (!rulesRes.valid) {
      const emptyTax: ReservationTaxSummary = {
        taxIncludedInContract,
        contractTaxPercent: contractTaxPctClean,
        sellPricesIncludeTax: resolvedSellPricesIncludeTax,
        appliedSellTaxPercent: 0,
        computedSellTaxAmount: 0,
        additionalFeesAmount: 0,
        totalTaxesAndFeesAmount: 0,
        currency,
        lines: [],
        taxLines: [],
      };
      return {
        valid: false,
        errorCode: rulesRes.errorCode,
        errorMessageAr: rulesRes.errorMessageAr,
        taxBreakdown: emptyTax,
        subtotalSellAmount: fromTaxCents(subtotalSellCents),
        extraServicesAmount: fromTaxCents(extraCents),
        taxesAndFeesAmount: 0,
        discountAmount: fromTaxCents(discountCents),
        totalSellAmount: fromTaxCents(enteredBaseCents),
        netCommercialSellAmount: fromTaxCents(enteredBaseCents),
        passThroughTaxesAndFeesAmount: 0,
        brokerFeeRevenueAmount: 0,
        totalSupplyCost: fromTaxCents(supplyCostCents),
        expectedGrossProfit: fromTaxCents(enteredBaseCents - supplyCostCents),
        expectedNetProfit: fromTaxCents(enteredBaseCents - supplyCostCents - otherExpenseCents),
      };
    }

    lines = rulesRes.lines;
    totalSellCents = rulesRes.grossTotalCents;
    const taxRulesApplied = lines.filter((l) => l.kind === 'TAX');
    const anyInclusiveTax = taxRulesApplied.some((l) => l.inclusive);
    resolvedSellPricesIncludeTax =
      sellPricesIncludeTax !== undefined
        ? sellPricesIncludeTax
        : taxRulesApplied.length > 0
          ? anyInclusiveTax
          : true;
    resolvedSellTaxPercent = taxRulesApplied.reduce(
      (sum, l) => sum + (l.ratePercent ?? 0),
      0
    );
  } else if (hasStructuredScalarInput) {
    resolvedSellPricesIncludeTax =
      sellPricesIncludeTax !== undefined ? sellPricesIncludeTax : true;
    const rawPct = resolvedSellPricesIncludeTax
      ? appliedSellTaxPercent !== undefined
        ? appliedSellTaxPercent
        : 0
      : appliedSellTaxPercent !== undefined
        ? appliedSellTaxPercent
        : !taxIncludedInContract
          ? contractTaxPctClean
          : 0;
    resolvedSellTaxPercent = Math.max(0, Number.isFinite(rawPct) ? rawPct : 0);

    const syntheticRules: TaxAndFeeRule[] = [];
    if (resolvedSellTaxPercent > 0) {
      syntheticRules.push({
        id: resolvedSellPricesIncludeTax ? 'RULE-SELL-TAX-INCLUSIVE' : 'RULE-SELL-TAX-EXCLUSIVE',
        code: resolvedSellPricesIncludeTax ? 'SELL_TAX_INCLUSIVE' : 'SELL_TAX_EXCLUSIVE',
        nameAr: resolvedSellPricesIncludeTax
          ? `ضريبة بيع مضمنة في السعر (${resolvedSellTaxPercent}%)`
          : `ضريبة بيع مضافة (${resolvedSellTaxPercent}%)`,
        kind: 'TAX',
        calculationMethod: 'PERCENTAGE',
        beneficiaryClassification: 'GOVERNMENT_PASS_THROUGH',
        calculationBase: 'NET_BASE',
        inclusive: resolvedSellPricesIncludeTax,
        ratePercent: resolvedSellTaxPercent,
        currency,
        applyOrder: 1,
        isActive: true,
        version: 1,
      });
    }

    const addFeesCents = toTaxCents(additionalFeesAmount ?? 0);
    if (addFeesCents > 0) {
      syntheticRules.push({
        id: 'RULE-ADDITIONAL-FEE-SCALAR',
        code: 'ADDITIONAL_FEE',
        nameAr:
          additionalFeesClassification === 'BROKER_REVENUE'
            ? 'رسوم خدمة الوسيط'
            : 'رسوم إضافية عابرة',
        kind: 'FEE',
        calculationMethod: 'FIXED',
        beneficiaryClassification: additionalFeesClassification,
        calculationBase: 'NET_BASE',
        inclusive: false,
        fixedAmount: fromTaxCents(addFeesCents),
        currency,
        applyOrder: 2,
        isActive: true,
        version: 1,
      });
    }

    if (syntheticRules.length > 0) {
      const rulesRes = calculateTaxAndFeeLinesPure({
        rules: syntheticRules,
        currency,
        subtotalSellCents,
        extraServicesCents: extraCents,
        discountCents,
        nightsCount,
        roomsCount,
        guestsCount,
        asOfDateIso,
        capturedAt,
      });
      if (!rulesRes.valid) {
        return {
          valid: false,
          errorCode: rulesRes.errorCode,
          errorMessageAr: rulesRes.errorMessageAr,
          taxBreakdown: {
            taxIncludedInContract,
            contractTaxPercent: contractTaxPctClean,
            sellPricesIncludeTax: resolvedSellPricesIncludeTax,
            appliedSellTaxPercent: resolvedSellTaxPercent,
            computedSellTaxAmount: 0,
            additionalFeesAmount: 0,
            totalTaxesAndFeesAmount: 0,
            currency,
            lines: [],
            taxLines: [],
          },
          subtotalSellAmount: fromTaxCents(subtotalSellCents),
          extraServicesAmount: fromTaxCents(extraCents),
          taxesAndFeesAmount: 0,
          discountAmount: fromTaxCents(discountCents),
          totalSellAmount: fromTaxCents(enteredBaseCents),
          netCommercialSellAmount: fromTaxCents(enteredBaseCents),
          passThroughTaxesAndFeesAmount: 0,
          brokerFeeRevenueAmount: 0,
          totalSupplyCost: fromTaxCents(supplyCostCents),
          expectedGrossProfit: fromTaxCents(enteredBaseCents - supplyCostCents),
          expectedNetProfit: fromTaxCents(enteredBaseCents - supplyCostCents - otherExpenseCents),
        };
      }
      lines = rulesRes.lines;
      totalSellCents = rulesRes.grossTotalCents;
    }
  } else {
    // Legacy scalar caller passing flat taxesAndFeesAmount directly (treated as exclusive)
    resolvedSellPricesIncludeTax = true;
    resolvedSellTaxPercent = 0;
    const legacyFeeCents = Math.max(0, toTaxCents(legacyTaxesAndFeesAmount ?? 0));
    if (legacyFeeCents > 0) {
      const syntheticRules: TaxAndFeeRule[] = [
        {
          id: 'RULE-LEGACY-TAXES-FEES',
          code: 'LEGACY_TAXES_AND_FEES',
          nameAr: 'ضرائب ورسوم موثقة',
          kind: 'FEE',
          calculationMethod: 'FIXED',
          beneficiaryClassification: additionalFeesClassification,
          calculationBase: 'NET_BASE',
          inclusive: false,
          fixedAmount: fromTaxCents(legacyFeeCents),
          currency,
          applyOrder: 1,
          isActive: true,
          version: 1,
        },
      ];
      const rulesRes = calculateTaxAndFeeLinesPure({
        rules: syntheticRules,
        currency,
        subtotalSellCents,
        extraServicesCents: extraCents,
        discountCents,
        nightsCount,
        roomsCount,
        guestsCount,
        asOfDateIso,
        capturedAt,
      });
      if (rulesRes.valid) {
        lines = rulesRes.lines;
        totalSellCents = rulesRes.grossTotalCents;
      }
    }
  }

  const breakdown = computePassThroughTotalsPure(lines);
  const netCommercialSellCents = Math.max(
    0,
    totalSellCents - breakdown.totalPassThroughCents - breakdown.brokerFeeRevenueCents
  );
  // Recognized broker revenue = commercial net sell + broker-earned fees (= totalSell - passThrough)
  const recognizedBrokerRevenueCents =
    totalSellCents - breakdown.totalPassThroughCents;
  const expectedGrossProfitCents = recognizedBrokerRevenueCents - supplyCostCents;
  const expectedNetProfitCents = expectedGrossProfitCents - otherExpenseCents;

  const computedSellTaxCents = breakdown.totalTaxesCents;
  const scalarAdditionalFeesCents = breakdown.totalFeesCents;
  const totalTaxesAndFeesCents = breakdown.totalCombinedTaxesAndFeesCents;
  const outputTaxCents = lines
    .filter((l) => l.kind === 'TAX' && l.ruleSnapshot?.outputTaxLiability === true)
    .reduce((sum, l) => sum + Math.max(0, toTaxCents(l.computedAmount)), 0);

  const taxBreakdown: ReservationTaxSummary = {
    taxIncludedInContract,
    contractTaxPercent: contractTaxPctClean,
    sellPricesIncludeTax: resolvedSellPricesIncludeTax,
    appliedSellTaxPercent: resolvedSellTaxPercent,
    computedSellTaxAmount: fromTaxCents(computedSellTaxCents),
    additionalFeesAmount: fromTaxCents(scalarAdditionalFeesCents),
    totalTaxesAndFeesAmount: fromTaxCents(totalTaxesAndFeesCents),
    currency,
    lines,
    taxLines: lines,
    totalTaxesAmount: fromTaxCents(breakdown.totalTaxesCents),
    totalFeesAmount: fromTaxCents(breakdown.totalFeesCents),
    inclusiveTaxesExtractedAmount: fromTaxCents(breakdown.inclusiveTaxesExtractedCents),
    exclusiveTaxesAddedAmount: fromTaxCents(breakdown.exclusiveTaxesAddedCents),
    inclusiveFeesExtractedAmount: fromTaxCents(breakdown.inclusiveFeesExtractedCents),
    exclusiveFeesAddedAmount: fromTaxCents(breakdown.exclusiveFeesAddedCents),
    governmentPassThroughAmount: fromTaxCents(breakdown.governmentPassThroughCents),
    supplierPassThroughAmount: fromTaxCents(breakdown.supplierPassThroughCents),
    otherPassThroughAmount: fromTaxCents(breakdown.otherPassThroughCents),
    totalPassThroughTaxesAndFeesAmount: fromTaxCents(breakdown.totalPassThroughCents),
    brokerFeeRevenueAmount: fromTaxCents(breakdown.brokerFeeRevenueCents),
    outputTaxAmount: fromTaxCents(outputTaxCents),
    netCommercialSellAmount: fromTaxCents(netCommercialSellCents),
    netSellExcludingTaxAndPassThrough: fromTaxCents(netCommercialSellCents),
    grossSellTotal: fromTaxCents(totalSellCents),
    calculationSnapshot: {
      capturedAt,
      calculationVersion: 'C37.1-PURE-V1',
      rulesCount: lines.length,
      includesInclusiveExtraction:
        breakdown.inclusiveTaxesExtractedCents > 0 || breakdown.inclusiveFeesExtractedCents > 0,
    },
  };

  return {
    valid: true,
    taxBreakdown,
    subtotalSellAmount: fromTaxCents(subtotalSellCents),
    extraServicesAmount: fromTaxCents(extraCents),
    taxesAndFeesAmount: fromTaxCents(totalTaxesAndFeesCents),
    discountAmount: fromTaxCents(discountCents),
    totalSellAmount: fromTaxCents(totalSellCents),
    netCommercialSellAmount: fromTaxCents(netCommercialSellCents),
    passThroughTaxesAndFeesAmount: fromTaxCents(breakdown.totalPassThroughCents),
    brokerFeeRevenueAmount: fromTaxCents(breakdown.brokerFeeRevenueCents),
    totalSupplyCost: fromTaxCents(supplyCostCents),
    expectedGrossProfit: fromTaxCents(expectedGrossProfitCents),
    expectedNetProfit: fromTaxCents(expectedNetProfitCents),
  };
}

export interface ReservationFinancialDecompositionCents {
  totalSellCents: number;
  supplyCostCents: number;
  otherExpensesCents: number;
  netCommercialSellCents: number;
  passThroughTaxesCents: number;
  passThroughFeesCents: number;
  passThroughTaxesAndFeesCents: number;
  brokerFeeRevenueCents: number;
  inclusiveTaxesExtractedCents: number;
  recognizedCommercialRevenueCents: number;
  commissionNetSellBaseCents: number;
  grossProfitCents: number;
  netProfitCents: number;
}

/**
 * Computes exact net commercial sell, pass-through taxes/fees, broker fee revenue,
 * and pass-through-isolated gross/net profit for ANY reservation (COMMAND 37.1 or legacy pre-37.1).
 */
export function decomposeReservationSellAndProfitPure(
  reservation: CustomerReservation,
  options?: { excludeBrokerFeeFromSellBase?: boolean }
): ReservationFinancialDecompositionCents {
  const totalSellCents = Math.max(0, toTaxCents(reservation.totalSellAmount));
  const supplyCostCents = Math.max(0, toTaxCents(reservation.totalSupplyCost));
  const otherExpensesCents = Math.max(0, toTaxCents(reservation.otherExpensesAmount ?? 0));

  const tb = reservation.taxBreakdown;
  let passThroughTaxesCents = 0;
  let passThroughFeesCents = 0;
  let passThroughTaxesAndFeesCents = 0;
  let brokerFeeRevenueCents = 0;
  let inclusiveTaxesExtractedCents = 0;

  if (tb?.lines && tb.lines.length > 0) {
    const pt = computePassThroughTotalsPure(tb.lines);
    passThroughTaxesCents = pt.passThroughTaxesCents;
    passThroughFeesCents = pt.passThroughFeesCents;
    passThroughTaxesAndFeesCents = pt.totalPassThroughCents;
    brokerFeeRevenueCents = pt.brokerFeeRevenueCents;
    inclusiveTaxesExtractedCents = pt.inclusiveTaxesExtractedCents;
  } else if (tb && tb.totalPassThroughTaxesAndFeesAmount !== undefined) {
    passThroughTaxesAndFeesCents = Math.max(0, toTaxCents(tb.totalPassThroughTaxesAndFeesAmount));
    brokerFeeRevenueCents = Math.max(0, toTaxCents(tb.brokerFeeRevenueAmount ?? reservation.brokerFeeRevenueAmount ?? 0));
    inclusiveTaxesExtractedCents = Math.max(0, toTaxCents(tb.inclusiveTaxesExtractedAmount ?? 0));
    passThroughTaxesCents = Math.min(
      passThroughTaxesAndFeesCents,
      Math.max(0, toTaxCents(tb.totalTaxesAmount ?? tb.computedSellTaxAmount ?? 0))
    );
    passThroughFeesCents = Math.max(0, passThroughTaxesAndFeesCents - passThroughTaxesCents);
  } else if (reservation.passThroughTaxesAndFeesAmount !== undefined) {
    passThroughTaxesAndFeesCents = Math.max(0, toTaxCents(reservation.passThroughTaxesAndFeesAmount));
    brokerFeeRevenueCents = Math.max(0, toTaxCents(reservation.brokerFeeRevenueAmount ?? 0));
    passThroughTaxesCents = tb
      ? Math.min(passThroughTaxesAndFeesCents, Math.max(0, toTaxCents(tb.computedSellTaxAmount ?? 0)))
      : 0;
    passThroughFeesCents = Math.max(0, passThroughTaxesAndFeesCents - passThroughTaxesCents);
  } else if (tb) {
    // Pre-37.1 taxBreakdown without structured lines:
    // If sellPricesIncludeTax === true & appliedSellTaxPercent > 0 was stored without computedSellTaxAmount, extract it cleanly.
    brokerFeeRevenueCents = Math.max(0, toTaxCents(reservation.brokerFeeRevenueAmount ?? 0));
    const scalarFeesCents = Math.max(0, toTaxCents(tb.additionalFeesAmount ?? 0));
    let taxCents = Math.max(0, toTaxCents(tb.computedSellTaxAmount ?? 0));
    if (tb.sellPricesIncludeTax && (tb.appliedSellTaxPercent ?? 0) > 0 && taxCents === 0) {
      const taxInclPoolCents = Math.max(0, totalSellCents - scalarFeesCents);
      taxCents = extractInclusiveTaxPure({
        grossCents: taxInclPoolCents,
        ratePercent: tb.appliedSellTaxPercent,
      }).taxCents;
      inclusiveTaxesExtractedCents = taxCents;
    } else if (tb.sellPricesIncludeTax && taxCents > 0) {
      inclusiveTaxesExtractedCents = taxCents;
    }
    const combinedFromFieldsCents = Math.max(
      toTaxCents(tb.totalTaxesAndFeesAmount ?? reservation.taxesAndFeesAmount ?? 0),
      taxCents + scalarFeesCents
    );
    passThroughTaxesAndFeesCents = Math.max(0, combinedFromFieldsCents - brokerFeeRevenueCents);
    passThroughTaxesCents = Math.min(passThroughTaxesAndFeesCents, taxCents);
    passThroughFeesCents = Math.max(0, passThroughTaxesAndFeesCents - passThroughTaxesCents);
  } else {
    // Legacy flat reservation without taxBreakdown
    brokerFeeRevenueCents = Math.max(0, toTaxCents(reservation.brokerFeeRevenueAmount ?? 0));
    const legacyTaxFeeCents = Math.max(0, toTaxCents(reservation.taxesAndFeesAmount ?? 0));
    passThroughTaxesAndFeesCents = Math.max(0, legacyTaxFeeCents - brokerFeeRevenueCents);
    passThroughFeesCents = passThroughTaxesAndFeesCents;
  }

  const netCommercialSellCents = Math.max(
    0,
    totalSellCents - passThroughTaxesAndFeesCents - brokerFeeRevenueCents
  );
  const recognizedCommercialRevenueCents = Math.max(
    0,
    totalSellCents - passThroughTaxesAndFeesCents
  );
  const commissionNetSellBaseCents = options?.excludeBrokerFeeFromSellBase
    ? netCommercialSellCents
    : recognizedCommercialRevenueCents;

  const grossProfitCents = recognizedCommercialRevenueCents - supplyCostCents;
  const netProfitCents = grossProfitCents - otherExpensesCents;

  return {
    totalSellCents,
    supplyCostCents,
    otherExpensesCents,
    netCommercialSellCents,
    passThroughTaxesCents,
    passThroughFeesCents,
    passThroughTaxesAndFeesCents,
    brokerFeeRevenueCents,
    inclusiveTaxesExtractedCents,
    recognizedCommercialRevenueCents,
    commissionNetSellBaseCents,
    grossProfitCents,
    netProfitCents,
  };
}

/**
 * Pure helper computing reservation NET_SELL_EXCLUDING_TAX in cents:
 * Excludes exclusive taxes, inclusive extracted taxes, and pass-through fees;
 * retains BROKER_REVENUE fees by default unless `excludeBrokerFeeFromSellBase === true`.
 */
export function computeReservationNetSellPure(
  reservation: CustomerReservation,
  options?: { excludeBrokerFeeFromSellBase?: boolean }
): number {
  return decomposeReservationSellAndProfitPure(reservation, options).commissionNetSellBaseCents;
}

/**
 * Helper to derive a readable tax kind label in Arabic without hardcoding tax rates.
 */
export function getTaxBeneficiaryLabelAr(
  classification: TaxAndFeeBeneficiaryClassification
): string {
  switch (classification) {
    case 'GOVERNMENT_PASS_THROUGH':
      return 'التزام ضريبي/حكومي عابر (يُستبعد من الربح)';
    case 'SUPPLIER_PASS_THROUGH':
      return 'رسم مورد عابر (يُستبعد من الربح)';
    case 'BROKER_REVENUE':
      return 'رسوم خدمة إيراد للوسيط (تدخل في الإيراد والربح)';
    case 'OTHER_PASS_THROUGH':
    default:
      return 'رسوم عابرة لطرف ثالث (تُستبعد من الربح)';
  }
}

export function getTaxKindLabelAr(kind: TaxAndFeeKind): string {
  return kind === 'TAX' ? 'ضريبة' : 'رسم';
}

export function getTaxBaseLabelAr(base: TaxAndFeeCalculationBase): string {
  switch (base) {
    case 'PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES':
      return 'الإجمالي الفرعي المتراكم شاملاً القواعد السابقة';
    case 'ROOM_SUBTOTAL':
      return 'إجمالي الإيواء قبل الخدمات والخصم';
    case 'NET_AFTER_DISCOUNT':
      return 'صافي الإيواء بعد الخصم';
    case 'NET_BASE':
    default:
      return 'الوعاء التجاري الصافي';
  }
}

// ============================================================================
// COMMAND 37.2 (P0-04 .. P0-08) — PURE INVOICE TAX DECOMPOSITION, DISCOUNTS,
// PAYMENT COMPONENT ALLOCATION, CREDIT/DEBIT NOTES, CANCELLATIONS & CONTRACT RATES
// ============================================================================

/**
 * Exact integer-cent proportional allocation using Largest Remainder Method (Hamilton apportionment).
 * Guarantees: sum(allocatedCents) === totalTargetCents exactly, with zero cent drift.
 */
export function distributeIntegerCentsProportionallyPure(params: {
  totalTargetCents: number;
  weightsCents: number[];
}): number[] {
  const safeTarget = Math.max(0, Math.round(params.totalTargetCents || 0));
  const weights = params.weightsCents.map((w) => Math.max(0, Math.round(w || 0)));
  if (weights.length === 0) return [];
  if (safeTarget === 0) return weights.map(() => 0);

  const totalWeight = weights.reduce((s, w) => s + w, 0);
  if (totalWeight <= 0) {
    // Fallback deterministic uniform distribution in cents when all weights are zero
    const base = Math.floor(safeTarget / weights.length);
    const rem = safeTarget - base * weights.length;
    return weights.map((_, idx) => base + (idx < rem ? 1 : 0));
  }

  const exactFloors: number[] = [];
  const remainders: Array<{ idx: number; fracNumerator: number }> = [];
  let floorSum = 0;

  for (let i = 0; i < weights.length; i++) {
    const num = safeTarget * weights[i];
    const fl = Math.floor(num / totalWeight);
    const rem = num % totalWeight;
    exactFloors.push(fl);
    remainders.push({ idx: i, fracNumerator: rem });
    floorSum += fl;
  }

  let remainingCents = safeTarget - floorSum;
  // Deterministic tie-breaking: largest remainder first, then smallest index
  remainders.sort((a, b) => b.fracNumerator - a.fracNumerator || a.idx - b.idx);
  let ptr = 0;
  while (remainingCents > 0 && remainders.length > 0) {
    exactFloors[remainders[ptr % remainders.length].idx] += 1;
    remainingCents -= 1;
    ptr += 1;
  }

  // Clamp safeguard in rare cap edge cases
  return exactFloors;
}

export interface DiscountLineInputCents {
  id: string;
  commercialSubtotalCents: number;
  taxLines?: TaxAndFeeLineItem[];
  percentageTaxRate?: number;
  nonReduciblePassThroughCents?: number;
}

export interface DiscountLineAllocationResult {
  id: string;
  commercialSubtotalCents: number;
  allocatedDiscountCents: number;
  netCommercialAfterDiscountCents: number;
  recalculatedTaxAndFeesCents: number;
  lineTotalCents: number;
}

/**
 * COMMAND 37.2 (P0-05): Distributes a commercial discount proportionally across multiple invoice lines
 * in exact integer cents, protecting fixed / non-reducible government pass-through taxes while
 * recalculating discount-reducible percentage taxes without cent drift.
 */
export function allocateDiscountProportionallyCentsPure(params: {
  totalDiscountCents: number;
  lines: DiscountLineInputCents[];
}): {
  valid: boolean;
  errorMessageAr?: string;
  lines: DiscountLineAllocationResult[];
  totalDiscountCents: number;
  totalNetCommercialCents: number;
  totalTaxAndFeesCents: number;
  grandTotalCents: number;
} {
  const { totalDiscountCents, lines } = params;
  const reqDisc = Math.round(totalDiscountCents || 0);
  if (reqDisc < 0 || !Number.isFinite(reqDisc)) {
    return {
      valid: false,
      errorMessageAr: 'مبلغ الخصم النسبي لا يمكن أن يكون سالباً.',
      lines: [],
      totalDiscountCents: 0,
      totalNetCommercialCents: 0,
      totalTaxAndFeesCents: 0,
      grandTotalCents: 0,
    };
  }
  if (lines.length === 0) {
    return {
      valid: false,
      errorMessageAr: 'لا توجد بنود فاتورة لتوزيع الخصم عليها.',
      lines: [],
      totalDiscountCents: 0,
      totalNetCommercialCents: 0,
      totalTaxAndFeesCents: 0,
      grandTotalCents: 0,
    };
  }

  const totalCommercialBase = lines.reduce(
    (sum, l) => sum + Math.max(0, Math.round(l.commercialSubtotalCents || 0)),
    0
  );
  if (reqDisc > totalCommercialBase) {
    return {
      valid: false,
      errorMessageAr: `الخصم المطلوب (${fromTaxCents(reqDisc).toFixed(2)}) يتجاوز الوعاء التجاري القابل للخصم (${fromTaxCents(totalCommercialBase).toFixed(2)}).`,
      lines: [],
      totalDiscountCents: 0,
      totalNetCommercialCents: 0,
      totalTaxAndFeesCents: 0,
      grandTotalCents: 0,
    };
  }

  const weights = lines.map((l) => Math.max(0, Math.round(l.commercialSubtotalCents || 0)));
  const discShares = distributeIntegerCentsProportionallyPure({
    totalTargetCents: reqDisc,
    weightsCents: weights,
  });

  // Safeguard if rounding ever pushes any line share above its weight
  for (let i = 0; i < discShares.length; i++) {
    if (discShares[i] > weights[i]) {
      const excess = discShares[i] - weights[i];
      discShares[i] = weights[i];
      let rem = excess;
      for (let j = 0; j < discShares.length && rem > 0; j++) {
        const cap = weights[j] - discShares[j];
        if (cap > 0) {
          const add = Math.min(cap, rem);
          discShares[j] += add;
          rem -= add;
        }
      }
    }
  }

  const outLines: DiscountLineAllocationResult[] = [];
  let totalNet = 0;
  let totalTax = 0;
  let totalGrand = 0;

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const subCents = Math.max(0, Math.round(l.commercialSubtotalCents || 0));
    const discCents = discShares[i] ?? 0;
    const netAfterDisc = Math.max(0, subCents - discCents);

    let lineTaxCents = Math.max(0, Math.round(l.nonReduciblePassThroughCents || 0));
    if (l.taxLines && l.taxLines.length > 0) {
      let computedLineTax = 0;
      for (const tl of l.taxLines) {
        const origTlCents = Math.max(0, toTaxCents(tl.computedAmount));
        const isFixedOrProtected =
          tl.calculationMethod !== 'PERCENTAGE' ||
          (tl.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH' &&
            tl.ruleSnapshot?.allowDiscountReduction === false);
        if (isFixedOrProtected && tl.ruleSnapshot?.allowDiscountReduction !== true) {
          computedLineTax += origTlCents;
        } else if (tl.calculationMethod === 'PERCENTAGE' && (tl.ratePercent ?? 0) > 0) {
          computedLineTax += roundTaxPercentageOfCents(netAfterDisc, tl.ratePercent ?? 0);
        } else {
          computedLineTax += origTlCents;
        }
      }
      lineTaxCents += computedLineTax;
    } else if ((l.percentageTaxRate ?? 0) > 0) {
      lineTaxCents += roundTaxPercentageOfCents(netAfterDisc, l.percentageTaxRate!);
    }

    const lineTotal = netAfterDisc + lineTaxCents;
    outLines.push({
      id: l.id,
      commercialSubtotalCents: subCents,
      allocatedDiscountCents: discCents,
      netCommercialAfterDiscountCents: netAfterDisc,
      recalculatedTaxAndFeesCents: lineTaxCents,
      lineTotalCents: lineTotal,
    });
    totalNet += netAfterDisc;
    totalTax += lineTaxCents;
    totalGrand += lineTotal;
  }

  return {
    valid: true,
    lines: outLines,
    totalDiscountCents: reqDisc,
    totalNetCommercialCents: totalNet,
    totalTaxAndFeesCents: totalTax,
    grandTotalCents: totalGrand,
  };
}

/**
 * COMMAND 37.2 (P0-04 / P0-07): Builds a canonical InvoiceTaxSummarySnapshot for Customer or Supplier
 * invoices, reconciling Net Commercial Revenue, Broker Fees, Pass-Through Taxes, Output Tax, and
 * Supplier Input Tax Recoverability down to the exact cent.
 */
export function buildInvoiceTaxSummarySnapshotPure(params: {
  partyType: InvoicePartyType;
  currency: CurrencyCode;
  capturedAt: string;
  subtotalCommercialCents: number;
  discountCents: number;
  totalInvoiceCents: number;
  lineItems: InvoiceLineItem[];
  inputTaxRecoverability?: InputTaxRecoverabilityClassification;
  explicitInputTaxCents?: number;
  explicitRecoverableInputTaxCents?: number;
  explicitNonRecoverableInputTaxCents?: number;
  explicitOutputTaxCents?: number;
  explicitBrokerFeeCents?: number;
  explicitPassThroughCents?: number;
  includesSupplierTaxInCost?: boolean;
  notesAr?: string;
}): {
  valid: boolean;
  errorMessageAr?: string;
  snapshot: InvoiceTaxSummarySnapshot;
  netTaxableCommercialRevenueCents: number;
  brokerFeeRevenueCents: number;
  passThroughTaxesAndFeesCents: number;
  outputTaxCents: number;
  inputTaxCents: number;
  recoverableInputTaxCents: number;
  nonRecoverableInputTaxCents: number;
  inputTaxRecoverability: InputTaxRecoverabilityClassification;
} {
  const {
    partyType,
    currency,
    capturedAt,
    subtotalCommercialCents,
    discountCents,
    totalInvoiceCents,
    lineItems,
    inputTaxRecoverability = 'UNSPECIFIED',
    explicitInputTaxCents,
    explicitRecoverableInputTaxCents,
    explicitNonRecoverableInputTaxCents,
    explicitOutputTaxCents,
    explicitBrokerFeeCents,
    explicitPassThroughCents,
    includesSupplierTaxInCost = false,
    notesAr,
  } = params;

  const aggregatedTaxLines: TaxAndFeeLineItem[] = [];
  for (const item of lineItems) {
    if (Array.isArray(item.taxLines)) {
      for (const tl of item.taxLines) {
        aggregatedTaxLines.push(tl);
      }
    }
  }

  if (partyType === 'SUPPLIER') {
    const rawLineInputTaxCents = lineItems.reduce(
      (sum, li) => sum + Math.max(0, toTaxCents(li.inputTaxAmount ?? li.taxAmount ?? 0)),
      0
    );
    const inputTaxCents =
      explicitInputTaxCents !== undefined
        ? Math.max(0, Math.round(explicitInputTaxCents))
        : rawLineInputTaxCents;

    if (includesSupplierTaxInCost && inputTaxCents > 0) {
      return {
        valid: false,
        errorMessageAr:
          'رفض ازدواج الضريبة (Double-Taxation Guard): الحجز المرتبط يتضمن ضريبة عقد مضافة في تكلفة التوريد بالفعل؛ لا يمكن إضافة ضريبة مدخلات منفصلة إلا بتأكيد استبعاد الضريبة من تكلفة التوريد.',
        snapshot: {
          capturedAt,
          currency,
          subtotalCommercialAmount: fromTaxCents(subtotalCommercialCents),
          discountAmount: fromTaxCents(discountCents),
          netTaxableCommercialRevenueAmount: fromTaxCents(totalInvoiceCents),
          brokerFeeRevenueAmount: 0,
          passThroughTaxesAndFeesAmount: 0,
          governmentPassThroughAmount: 0,
          supplierPassThroughAmount: 0,
          otherPassThroughAmount: 0,
          outputTaxAmount: 0,
          totalTaxesAndFeesAmount: 0,
          totalInvoiceAmount: fromTaxCents(totalInvoiceCents),
          taxLines: [],
          inputTaxRecoverability: 'UNSPECIFIED',
          inputTaxAmount: 0,
          recoverableInputTaxAmount: 0,
          nonRecoverableInputTaxAmount: 0,
        },
        netTaxableCommercialRevenueCents: totalInvoiceCents,
        brokerFeeRevenueCents: 0,
        passThroughTaxesAndFeesCents: 0,
        outputTaxCents: 0,
        inputTaxCents: 0,
        recoverableInputTaxCents: 0,
        nonRecoverableInputTaxCents: 0,
        inputTaxRecoverability: 'UNSPECIFIED',
      };
    }

    if (inputTaxCents > totalInvoiceCents) {
      return {
        valid: false,
        errorMessageAr: `ضريبة المدخلات (${fromTaxCents(inputTaxCents).toFixed(2)}) لا يمكن أن تتجاوز إجمالي فاتورة المورد (${fromTaxCents(totalInvoiceCents).toFixed(2)}).`,
        snapshot: {
          capturedAt,
          currency,
          subtotalCommercialAmount: fromTaxCents(subtotalCommercialCents),
          discountAmount: fromTaxCents(discountCents),
          netTaxableCommercialRevenueAmount: 0,
          brokerFeeRevenueAmount: 0,
          passThroughTaxesAndFeesAmount: 0,
          governmentPassThroughAmount: 0,
          supplierPassThroughAmount: 0,
          otherPassThroughAmount: 0,
          outputTaxAmount: 0,
          totalTaxesAndFeesAmount: 0,
          totalInvoiceAmount: fromTaxCents(totalInvoiceCents),
          taxLines: [],
        },
        netTaxableCommercialRevenueCents: 0,
        brokerFeeRevenueCents: 0,
        passThroughTaxesAndFeesCents: 0,
        outputTaxCents: 0,
        inputTaxCents: 0,
        recoverableInputTaxCents: 0,
        nonRecoverableInputTaxCents: 0,
        inputTaxRecoverability: 'UNSPECIFIED',
      };
    }

    let recoverableCents = 0;
    let nonRecoverableCents = 0;
    if (inputTaxRecoverability === 'RECOVERABLE') {
      recoverableCents = inputTaxCents;
      nonRecoverableCents = 0;
    } else if (inputTaxRecoverability === 'NON_RECOVERABLE' || inputTaxRecoverability === 'UNSPECIFIED') {
      recoverableCents = 0;
      nonRecoverableCents = inputTaxCents;
    } else if (inputTaxRecoverability === 'PARTIAL') {
      recoverableCents = Math.max(0, Math.round(explicitRecoverableInputTaxCents ?? 0));
      nonRecoverableCents =
        explicitNonRecoverableInputTaxCents !== undefined
          ? Math.max(0, Math.round(explicitNonRecoverableInputTaxCents))
          : Math.max(0, inputTaxCents - recoverableCents);
      if (recoverableCents + nonRecoverableCents !== inputTaxCents) {
        return {
          valid: false,
          errorMessageAr:
            'توزيع ضريبة المدخلات الجزئية (PARTIAL) غير متوازن: يجب أن يساوي المسترد + غير المسترد إجمالي ضريبة المدخلات بالضبط.',
          snapshot: {
            capturedAt,
            currency,
            subtotalCommercialAmount: fromTaxCents(subtotalCommercialCents),
            discountAmount: fromTaxCents(discountCents),
            netTaxableCommercialRevenueAmount: 0,
            brokerFeeRevenueAmount: 0,
            passThroughTaxesAndFeesAmount: 0,
            governmentPassThroughAmount: 0,
            supplierPassThroughAmount: 0,
            otherPassThroughAmount: 0,
            outputTaxAmount: 0,
            totalTaxesAndFeesAmount: 0,
            totalInvoiceAmount: fromTaxCents(totalInvoiceCents),
            taxLines: [],
          },
          netTaxableCommercialRevenueCents: 0,
          brokerFeeRevenueCents: 0,
          passThroughTaxesAndFeesCents: 0,
          outputTaxCents: 0,
          inputTaxCents: 0,
          recoverableInputTaxCents: 0,
          nonRecoverableInputTaxCents: 0,
          inputTaxRecoverability: 'UNSPECIFIED',
        };
      }
    }

    const netSupplyCostCents = Math.max(0, totalInvoiceCents - inputTaxCents);
    const snapshot: InvoiceTaxSummarySnapshot = {
      capturedAt,
      currency,
      subtotalCommercialAmount: fromTaxCents(subtotalCommercialCents),
      discountAmount: fromTaxCents(discountCents),
      netTaxableCommercialRevenueAmount: fromTaxCents(netSupplyCostCents),
      brokerFeeRevenueAmount: 0,
      passThroughTaxesAndFeesAmount: 0,
      governmentPassThroughAmount: 0,
      supplierPassThroughAmount: 0,
      otherPassThroughAmount: 0,
      outputTaxAmount: 0,
      totalTaxesAndFeesAmount: fromTaxCents(inputTaxCents),
      totalInvoiceAmount: fromTaxCents(totalInvoiceCents),
      taxLines: aggregatedTaxLines,
      inputTaxRecoverability,
      inputTaxAmount: fromTaxCents(inputTaxCents),
      recoverableInputTaxAmount: fromTaxCents(recoverableCents),
      nonRecoverableInputTaxAmount: fromTaxCents(nonRecoverableCents),
      notesAr,
    };

    return {
      valid: true,
      snapshot,
      netTaxableCommercialRevenueCents: netSupplyCostCents,
      brokerFeeRevenueCents: 0,
      passThroughTaxesAndFeesCents: 0,
      outputTaxCents: 0,
      inputTaxCents,
      recoverableInputTaxCents: recoverableCents,
      nonRecoverableInputTaxCents: nonRecoverableCents,
      inputTaxRecoverability,
    };
  }

  // CUSTOMER INVOICE decomposition
  // Separate outputTaxLiability lines cleanly so Output Tax is NEVER double-counted into Pass-Through Taxes.
  const outputTaggedAggLines = aggregatedTaxLines.filter(
    (tl) => tl.kind === 'TAX' && tl.ruleSnapshot?.outputTaxLiability === true
  );
  const nonOutputAggLines = aggregatedTaxLines.filter(
    (tl) => !(tl.kind === 'TAX' && tl.ruleSnapshot?.outputTaxLiability === true)
  );
  const passThroughInfo = computePassThroughTotalsPure(nonOutputAggLines);

  let brokerFeeCents = 0;
  let passThroughCents = 0;
  let outputTaxCents = 0;
  let govPassCents = passThroughInfo.governmentPassThroughCents;
  let supPassCents = passThroughInfo.supplierPassThroughCents;
  let otherPassCents = passThroughInfo.otherPassThroughCents;

  const lineOutputSumCents = lineItems.reduce(
    (sum, li) => sum + Math.max(0, toTaxCents(li.outputTaxAmount ?? 0)),
    0
  );
  const ruleOutputSumCents = outputTaggedAggLines.reduce(
    (sum, tl) => sum + Math.max(0, toTaxCents(tl.computedAmount)),
    0
  );
  const hasExplicitLineBreakdown = lineItems.some(
    (li) =>
      li.brokerFeeRevenueAmount !== undefined ||
      li.passThroughTaxesAndFeesAmount !== undefined ||
      li.outputTaxAmount !== undefined
  );

  if (explicitBrokerFeeCents !== undefined) {
    brokerFeeCents = Math.max(0, Math.round(explicitBrokerFeeCents));
  } else if (hasExplicitLineBreakdown) {
    brokerFeeCents = lineItems.reduce(
      (sum, li) => sum + Math.max(0, toTaxCents(li.brokerFeeRevenueAmount ?? 0)),
      0
    );
  } else {
    brokerFeeCents = passThroughInfo.brokerFeeRevenueCents;
  }

  if (explicitOutputTaxCents !== undefined) {
    outputTaxCents = Math.max(0, Math.round(explicitOutputTaxCents));
  } else if (hasExplicitLineBreakdown && lineOutputSumCents > 0) {
    outputTaxCents = lineOutputSumCents;
  } else {
    outputTaxCents = ruleOutputSumCents;
  }

  if (explicitPassThroughCents !== undefined) {
    passThroughCents = Math.max(0, Math.round(explicitPassThroughCents));
  } else if (hasExplicitLineBreakdown) {
    passThroughCents = lineItems.reduce((sum, li) => {
      const hasExplicitPass = li.passThroughTaxesAndFeesAmount !== undefined;
      const lineOut = Math.max(0, toTaxCents(li.outputTaxAmount ?? 0));
      const lineFee = Math.max(0, toTaxCents(li.brokerFeeRevenueAmount ?? 0));
      const lineTax = Math.max(0, toTaxCents(li.taxAmount ?? li.taxAndFeesAmount ?? 0));
      const linePass = hasExplicitPass
        ? Math.max(0, toTaxCents(li.passThroughTaxesAndFeesAmount!))
        : Math.max(0, lineTax - lineOut - lineFee);
      return sum + linePass;
    }, 0);
  } else if (nonOutputAggLines.length > 0) {
    passThroughCents = passThroughInfo.totalPassThroughCents;
  } else {
    const rawLineTaxesCents = lineItems.reduce(
      (sum, li) => sum + Math.max(0, toTaxCents(li.taxAmount ?? li.taxAndFeesAmount ?? 0)),
      0
    );
    passThroughCents = Math.max(0, rawLineTaxesCents - outputTaxCents - brokerFeeCents);
    otherPassCents = passThroughCents;
  }

  if (nonOutputAggLines.length === 0) {
    govPassCents = 0;
    supPassCents = 0;
    otherPassCents = passThroughCents;
  }

  const totalCombinedTaxesAndFees = brokerFeeCents + passThroughCents + outputTaxCents;
  if (totalCombinedTaxesAndFees > totalInvoiceCents) {
    return {
      valid: false,
      errorMessageAr: `مجموع الضرائب والرسوم ورسوم الوسيط (${fromTaxCents(totalCombinedTaxesAndFees).toFixed(2)}) يتجاوز إجمالي الفاتورة (${fromTaxCents(totalInvoiceCents).toFixed(2)}).`,
      snapshot: {
        capturedAt,
        currency,
        subtotalCommercialAmount: fromTaxCents(subtotalCommercialCents),
        discountAmount: fromTaxCents(discountCents),
        netTaxableCommercialRevenueAmount: 0,
        brokerFeeRevenueAmount: 0,
        passThroughTaxesAndFeesAmount: 0,
        governmentPassThroughAmount: 0,
        supplierPassThroughAmount: 0,
        otherPassThroughAmount: 0,
        outputTaxAmount: 0,
        totalTaxesAndFeesAmount: 0,
        totalInvoiceAmount: fromTaxCents(totalInvoiceCents),
        taxLines: [],
      },
      netTaxableCommercialRevenueCents: 0,
      brokerFeeRevenueCents: 0,
      passThroughTaxesAndFeesCents: 0,
      outputTaxCents: 0,
      inputTaxCents: 0,
      recoverableInputTaxCents: 0,
      nonRecoverableInputTaxCents: 0,
      inputTaxRecoverability: 'UNSPECIFIED',
    };
  }

  const netTaxableCommercialRevenueCents = totalInvoiceCents - totalCombinedTaxesAndFees;
  const snapshot: InvoiceTaxSummarySnapshot = {
    capturedAt,
    currency,
    subtotalCommercialAmount: fromTaxCents(subtotalCommercialCents),
    discountAmount: fromTaxCents(discountCents),
    netTaxableCommercialRevenueAmount: fromTaxCents(netTaxableCommercialRevenueCents),
    brokerFeeRevenueAmount: fromTaxCents(brokerFeeCents),
    passThroughTaxesAndFeesAmount: fromTaxCents(passThroughCents),
    governmentPassThroughAmount: fromTaxCents(govPassCents),
    supplierPassThroughAmount: fromTaxCents(supPassCents),
    otherPassThroughAmount: fromTaxCents(otherPassCents),
    outputTaxAmount: fromTaxCents(outputTaxCents),
    totalTaxesAndFeesAmount: fromTaxCents(totalCombinedTaxesAndFees),
    totalInvoiceAmount: fromTaxCents(totalInvoiceCents),
    taxLines: aggregatedTaxLines,
    notesAr,
  };

  return {
    valid: true,
    snapshot,
    netTaxableCommercialRevenueCents,
    brokerFeeRevenueCents: brokerFeeCents,
    passThroughTaxesAndFeesCents: passThroughCents,
    outputTaxCents,
    inputTaxCents: 0,
    recoverableInputTaxCents: 0,
    nonRecoverableInputTaxCents: 0,
    inputTaxRecoverability: 'UNSPECIFIED',
  };
}

/**
 * COMMAND 37.2 (P0-05): Allocates a customer payment tranche across remaining unpaid components
 * (netCommercial, brokerFee, passThroughTax, outputTax) in exact integer cents so cumulative paid
 * components never exceed billed components and always sum strictly to `allocatedCents`.
 */
export function allocatePaymentAcrossCustomerInvoiceComponentsCentsPure(params: {
  invoiceTotalNetCents: number;
  invoiceTotalBrokerFeeCents: number;
  invoiceTotalPassThroughCents: number;
  invoiceTotalOutputTaxCents: number;
  alreadyPaidNetCents: number;
  alreadyPaidBrokerFeeCents: number;
  alreadyPaidPassThroughCents: number;
  alreadyPaidOutputTaxCents: number;
  allocatedCents: number;
}): PaymentComponentAllocationBreakdown {
  const remNet = Math.max(0, Math.round(params.invoiceTotalNetCents - params.alreadyPaidNetCents));
  const remFee = Math.max(0, Math.round(params.invoiceTotalBrokerFeeCents - params.alreadyPaidBrokerFeeCents));
  const remPass = Math.max(0, Math.round(params.invoiceTotalPassThroughCents - params.alreadyPaidPassThroughCents));
  const remOut = Math.max(0, Math.round(params.invoiceTotalOutputTaxCents - params.alreadyPaidOutputTaxCents));
  const remWeights = [remNet, remFee, remPass, remOut];
  const allocTarget = Math.max(0, Math.round(params.allocatedCents || 0));

  const shares = distributeIntegerCentsProportionallyPure({
    totalTargetCents: allocTarget,
    weightsCents: remWeights,
  });

  // Strict cap guard per component
  let excess = 0;
  for (let i = 0; i < 4; i++) {
    if (shares[i] > remWeights[i]) {
      excess += shares[i] - remWeights[i];
      shares[i] = remWeights[i];
    }
  }
  for (let i = 0; i < 4 && excess > 0; i++) {
    const headroom = remWeights[i] - shares[i];
    if (headroom > 0) {
      const add = Math.min(headroom, excess);
      shares[i] += add;
      excess -= add;
    }
  }

  return {
    netCommercialAmount: fromTaxCents(shares[0]),
    brokerFeeRevenueAmount: fromTaxCents(shares[1]),
    passThroughTaxAmount: fromTaxCents(shares[2]),
    outputTaxAmount: fromTaxCents(shares[3]),
  };
}

/**
 * COMMAND 37.2 (P0-05): Allocates a supplier payment tranche across remaining unpaid net supply cost
 * and input VAT in exact integer cents.
 */
export function allocatePaymentAcrossSupplierInvoiceComponentsCentsPure(params: {
  invoiceTotalNetSupplyCents: number;
  invoiceTotalInputTaxCents: number;
  alreadyPaidNetSupplyCents: number;
  alreadyPaidInputTaxCents: number;
  allocatedCents: number;
}): PaymentComponentAllocationBreakdown {
  const remNet = Math.max(0, Math.round(params.invoiceTotalNetSupplyCents - params.alreadyPaidNetSupplyCents));
  const remIn = Math.max(0, Math.round(params.invoiceTotalInputTaxCents - params.alreadyPaidInputTaxCents));
  const remWeights = [remNet, remIn];
  const allocTarget = Math.max(0, Math.round(params.allocatedCents || 0));

  const shares = distributeIntegerCentsProportionallyPure({
    totalTargetCents: allocTarget,
    weightsCents: remWeights,
  });

  let excess = 0;
  for (let i = 0; i < 2; i++) {
    if (shares[i] > remWeights[i]) {
      excess += shares[i] - remWeights[i];
      shares[i] = remWeights[i];
    }
  }
  for (let i = 0; i < 2 && excess > 0; i++) {
    const headroom = remWeights[i] - shares[i];
    if (headroom > 0) {
      const add = Math.min(headroom, excess);
      shares[i] += add;
      excess -= add;
    }
  }

  return {
    netCommercialAmount: fromTaxCents(shares[0]),
    brokerFeeRevenueAmount: 0,
    passThroughTaxAmount: 0,
    outputTaxAmount: 0,
    inputTaxAmount: fromTaxCents(shares[1]),
  };
}

/**
 * COMMAND 37.2 (P0-05): Reverses an exact or proportional component breakdown on refund or allocation reversal.
 */
export function reversePaymentComponentAllocationCentsPure(params: {
  originalBreakdown?: PaymentComponentAllocationBreakdown | null;
  reverseAmountCents: number;
  originalAllocatedCents: number;
}): PaymentComponentAllocationBreakdown {
  const target = Math.max(0, Math.round(params.reverseAmountCents || 0));
  const origTotal = Math.max(0, Math.round(params.originalAllocatedCents || 0));
  if (!params.originalBreakdown) {
    return {
      netCommercialAmount: fromTaxCents(target),
      brokerFeeRevenueAmount: 0,
      passThroughTaxAmount: 0,
      outputTaxAmount: 0,
      inputTaxAmount: 0,
    };
  }
  if (target >= origTotal && origTotal > 0) {
    return { ...params.originalBreakdown };
  }
  const weights = [
    toTaxCents(params.originalBreakdown.netCommercialAmount),
    toTaxCents(params.originalBreakdown.brokerFeeRevenueAmount),
    toTaxCents(params.originalBreakdown.passThroughTaxAmount),
    toTaxCents(params.originalBreakdown.outputTaxAmount),
    toTaxCents(params.originalBreakdown.inputTaxAmount ?? 0),
  ];
  const shares = distributeIntegerCentsProportionallyPure({
    totalTargetCents: target,
    weightsCents: weights,
  });
  return {
    netCommercialAmount: fromTaxCents(shares[0]),
    brokerFeeRevenueAmount: fromTaxCents(shares[1]),
    passThroughTaxAmount: fromTaxCents(shares[2]),
    outputTaxAmount: fromTaxCents(shares[3]),
    inputTaxAmount: fromTaxCents(shares[4]),
  };
}

/**
 * COMMAND 37.2 (P0-04): Computes Credit Note / Debit Note tax breakdown (proportional or explicit),
 * strictly guarding against over-reduction or component sum mismatch.
 */
export function computeCreditOrDebitNoteTaxBreakdownPure(params: {
  noteKind: 'CREDIT_NOTE' | 'DEBIT_NOTE';
  partyType: InvoicePartyType;
  invoiceTotalCents: number;
  netCommercialCents: number;
  brokerFeeCents: number;
  passThroughCents: number;
  outputTaxCents: number;
  inputTaxCents: number;
  inputTaxRecoverability: InputTaxRecoverabilityClassification;
  recoverableInputTaxCents: number;
  nonRecoverableInputTaxCents: number;
  adjustmentAmountCents: number;
  explicitNetCents?: number;
  explicitTaxCents?: number;
  explicitPassThroughCents?: number;
  explicitBrokerFeeCents?: number;
  explicitOutputTaxCents?: number;
  explicitInputTaxCents?: number;
  requireExplicitTaxBreakdown?: boolean;
}): {
  valid: boolean;
  errorCode?: 'INVALID_AMOUNT' | 'EXCEEDS_INVOICE_TOTAL' | 'BREAKDOWN_MISMATCH' | 'MISSING_EXPLICIT_BREAKDOWN';
  errorMessageAr?: string;
  mode: 'PROPORTIONAL' | 'EXPLICIT' | 'UNTAXED_INVOICE';
  netDeltaCents: number;
  brokerFeeDeltaCents: number;
  passThroughDeltaCents: number;
  outputTaxDeltaCents: number;
  inputTaxDeltaCents: number;
  recoverableInputTaxDeltaCents: number;
  nonRecoverableInputTaxDeltaCents: number;
  totalTaxDeltaCents: number;
} {
  const {
    noteKind,
    partyType,
    invoiceTotalCents,
    netCommercialCents,
    brokerFeeCents,
    passThroughCents,
    outputTaxCents,
    inputTaxCents,
    inputTaxRecoverability,
    recoverableInputTaxCents,
    nonRecoverableInputTaxCents,
    adjustmentAmountCents,
    explicitNetCents,
    explicitTaxCents,
    explicitPassThroughCents,
    explicitBrokerFeeCents,
    explicitOutputTaxCents,
    explicitInputTaxCents,
    requireExplicitTaxBreakdown = false,
  } = params;

  const adjCents = Math.round(adjustmentAmountCents || 0);
  if (!Number.isFinite(adjCents) || adjCents <= 0) {
    return {
      valid: false,
      errorCode: 'INVALID_AMOUNT',
      errorMessageAr: 'مبلغ الإشعار الدائن/المدين يجب أن يكون أكبر من الصفر.',
      mode: 'PROPORTIONAL',
      netDeltaCents: 0,
      brokerFeeDeltaCents: 0,
      passThroughDeltaCents: 0,
      outputTaxDeltaCents: 0,
      inputTaxDeltaCents: 0,
      recoverableInputTaxDeltaCents: 0,
      nonRecoverableInputTaxDeltaCents: 0,
      totalTaxDeltaCents: 0,
    };
  }

  if (noteKind === 'CREDIT_NOTE' && adjCents > invoiceTotalCents) {
    return {
      valid: false,
      errorCode: 'EXCEEDS_INVOICE_TOTAL',
      errorMessageAr: `قيمة الإشعار الدائن (${fromTaxCents(adjCents).toFixed(2)}) تتجاوز إجمالي الفاتورة الحالي (${fromTaxCents(invoiceTotalCents).toFixed(2)}).`,
      mode: 'PROPORTIONAL',
      netDeltaCents: 0,
      brokerFeeDeltaCents: 0,
      passThroughDeltaCents: 0,
      outputTaxDeltaCents: 0,
      inputTaxDeltaCents: 0,
      recoverableInputTaxDeltaCents: 0,
      nonRecoverableInputTaxDeltaCents: 0,
      totalTaxDeltaCents: 0,
    };
  }

  const hasExplicit =
    explicitNetCents !== undefined ||
    explicitTaxCents !== undefined ||
    explicitPassThroughCents !== undefined ||
    explicitBrokerFeeCents !== undefined ||
    explicitOutputTaxCents !== undefined ||
    explicitInputTaxCents !== undefined;

  if (requireExplicitTaxBreakdown && !hasExplicit) {
    return {
      valid: false,
      errorCode: 'MISSING_EXPLICIT_BREAKDOWN',
      errorMessageAr: 'يتطلب الإشعار تحديد تفصيل الصافي والضريبة صراحة عند تفعيل requireExplicitTaxBreakdown.',
      mode: 'EXPLICIT',
      netDeltaCents: 0,
      brokerFeeDeltaCents: 0,
      passThroughDeltaCents: 0,
      outputTaxDeltaCents: 0,
      inputTaxDeltaCents: 0,
      recoverableInputTaxDeltaCents: 0,
      nonRecoverableInputTaxDeltaCents: 0,
      totalTaxDeltaCents: 0,
    };
  }

  if (hasExplicit) {
    const netDelta = Math.max(0, Math.round(explicitNetCents ?? 0));
    const feeDelta = Math.max(0, Math.round(explicitBrokerFeeCents ?? 0));
    if (partyType === 'SUPPLIER') {
      const inDelta = Math.max(
        0,
        Math.round(explicitInputTaxCents ?? explicitTaxCents ?? 0)
      );
      if (netDelta + inDelta !== adjCents) {
        return {
          valid: false,
          errorCode: 'BREAKDOWN_MISMATCH',
          errorMessageAr: `عدم تطابق تفصيل الإشعار (${fromTaxCents(netDelta + inDelta).toFixed(2)}) مع مبلغ الإشعار الكلي (${fromTaxCents(adjCents).toFixed(2)}).`,
          mode: 'EXPLICIT',
          netDeltaCents: 0,
          brokerFeeDeltaCents: 0,
          passThroughDeltaCents: 0,
          outputTaxDeltaCents: 0,
          inputTaxDeltaCents: 0,
          recoverableInputTaxDeltaCents: 0,
          nonRecoverableInputTaxDeltaCents: 0,
          totalTaxDeltaCents: 0,
        };
      }
      if (noteKind === 'CREDIT_NOTE' && (netDelta > netCommercialCents || inDelta > inputTaxCents)) {
        return {
          valid: false,
          errorCode: 'EXCEEDS_INVOICE_TOTAL',
          errorMessageAr: 'تفصيل الإشعار الدائن يتجاوز الرصيد المتاح في صافي التوريد أو ضريبة المدخلات بالفاتورة.',
          mode: 'EXPLICIT',
          netDeltaCents: 0,
          brokerFeeDeltaCents: 0,
          passThroughDeltaCents: 0,
          outputTaxDeltaCents: 0,
          inputTaxDeltaCents: 0,
          recoverableInputTaxDeltaCents: 0,
          nonRecoverableInputTaxDeltaCents: 0,
          totalTaxDeltaCents: 0,
        };
      }
      const [recDelta, nonRecDelta] =
        inputTaxRecoverability === 'RECOVERABLE'
          ? [inDelta, 0]
          : inputTaxRecoverability === 'NON_RECOVERABLE' || inputTaxRecoverability === 'UNSPECIFIED'
            ? [0, inDelta]
            : distributeIntegerCentsProportionallyPure({
                totalTargetCents: inDelta,
                weightsCents: [recoverableInputTaxCents, nonRecoverableInputTaxCents],
              });
      return {
        valid: true,
        mode: 'EXPLICIT',
        netDeltaCents: netDelta,
        brokerFeeDeltaCents: 0,
        passThroughDeltaCents: 0,
        outputTaxDeltaCents: 0,
        inputTaxDeltaCents: inDelta,
        recoverableInputTaxDeltaCents: recDelta,
        nonRecoverableInputTaxDeltaCents: nonRecDelta,
        totalTaxDeltaCents: inDelta,
      };
    }

    // Customer Invoice explicit split
    const passDelta = Math.max(0, Math.round(explicitPassThroughCents ?? 0));
    const outDelta = Math.max(
      0,
      Math.round(
        explicitOutputTaxCents ??
          (explicitPassThroughCents === undefined ? explicitTaxCents ?? 0 : 0)
      )
    );
    const computedPassDelta =
      explicitPassThroughCents !== undefined
        ? passDelta
        : explicitOutputTaxCents !== undefined && explicitTaxCents !== undefined
          ? Math.max(0, Math.round(explicitTaxCents - outDelta))
          : passDelta;

    if (netDelta + feeDelta + computedPassDelta + outDelta !== adjCents) {
      return {
        valid: false,
        errorCode: 'BREAKDOWN_MISMATCH',
        errorMessageAr: `تفصيل الإشعار (${fromTaxCents(netDelta + feeDelta + computedPassDelta + outDelta).toFixed(2)}) لا يطابق قيمة الإشعار الإجمالية (${fromTaxCents(adjCents).toFixed(2)}).`,
        mode: 'EXPLICIT',
        netDeltaCents: 0,
        brokerFeeDeltaCents: 0,
        passThroughDeltaCents: 0,
        outputTaxDeltaCents: 0,
        inputTaxDeltaCents: 0,
        recoverableInputTaxDeltaCents: 0,
        nonRecoverableInputTaxDeltaCents: 0,
        totalTaxDeltaCents: 0,
      };
    }
    if (
      noteKind === 'CREDIT_NOTE' &&
      (netDelta > netCommercialCents ||
        feeDelta > brokerFeeCents ||
        computedPassDelta > passThroughCents ||
        outDelta > outputTaxCents)
    ) {
      return {
        valid: false,
        errorCode: 'EXCEEDS_INVOICE_TOTAL',
        errorMessageAr: 'تفصيل الإشعار الدائن يتجاوز أحد المكونات الأصلية للفاتورة (الصافي / رسوم الوسيط / الضرائب العابرة / ضريبة المخرجات).',
        mode: 'EXPLICIT',
        netDeltaCents: 0,
        brokerFeeDeltaCents: 0,
        passThroughDeltaCents: 0,
        outputTaxDeltaCents: 0,
        inputTaxDeltaCents: 0,
        recoverableInputTaxDeltaCents: 0,
        nonRecoverableInputTaxDeltaCents: 0,
        totalTaxDeltaCents: 0,
      };
    }
    return {
      valid: true,
      mode: 'EXPLICIT',
      netDeltaCents: netDelta,
      brokerFeeDeltaCents: feeDelta,
      passThroughDeltaCents: computedPassDelta,
      outputTaxDeltaCents: outDelta,
      inputTaxDeltaCents: 0,
      recoverableInputTaxDeltaCents: 0,
      nonRecoverableInputTaxDeltaCents: 0,
      totalTaxDeltaCents: computedPassDelta + outDelta,
    };
  }

  // Proportional mode
  if (partyType === 'SUPPLIER') {
    if (inputTaxCents === 0) {
      return {
        valid: true,
        mode: 'UNTAXED_INVOICE',
        netDeltaCents: adjCents,
        brokerFeeDeltaCents: 0,
        passThroughDeltaCents: 0,
        outputTaxDeltaCents: 0,
        inputTaxDeltaCents: 0,
        recoverableInputTaxDeltaCents: 0,
        nonRecoverableInputTaxDeltaCents: 0,
        totalTaxDeltaCents: 0,
      };
    }
    const [netDelta, inDelta] = distributeIntegerCentsProportionallyPure({
      totalTargetCents: adjCents,
      weightsCents: [netCommercialCents, inputTaxCents],
    });
    const [recDelta, nonRecDelta] =
      inputTaxRecoverability === 'RECOVERABLE'
        ? [inDelta, 0]
        : inputTaxRecoverability === 'NON_RECOVERABLE' || inputTaxRecoverability === 'UNSPECIFIED'
          ? [0, inDelta]
          : distributeIntegerCentsProportionallyPure({
              totalTargetCents: inDelta,
              weightsCents: [recoverableInputTaxCents, nonRecoverableInputTaxCents],
            });
    return {
      valid: true,
      mode: 'PROPORTIONAL',
      netDeltaCents: netDelta,
      brokerFeeDeltaCents: 0,
      passThroughDeltaCents: 0,
      outputTaxDeltaCents: 0,
      inputTaxDeltaCents: inDelta,
      recoverableInputTaxDeltaCents: recDelta,
      nonRecoverableInputTaxDeltaCents: nonRecDelta,
      totalTaxDeltaCents: inDelta,
    };
  }

  const totalTaxComponents = brokerFeeCents + passThroughCents + outputTaxCents;
  if (totalTaxComponents === 0) {
    return {
      valid: true,
      mode: 'UNTAXED_INVOICE',
      netDeltaCents: adjCents,
      brokerFeeDeltaCents: 0,
      passThroughDeltaCents: 0,
      outputTaxDeltaCents: 0,
      inputTaxDeltaCents: 0,
      recoverableInputTaxDeltaCents: 0,
      nonRecoverableInputTaxDeltaCents: 0,
      totalTaxDeltaCents: 0,
    };
  }

  const [netDelta, feeDelta, passDelta, outDelta] = distributeIntegerCentsProportionallyPure({
    totalTargetCents: adjCents,
    weightsCents: [netCommercialCents, brokerFeeCents, passThroughCents, outputTaxCents],
  });

  return {
    valid: true,
    mode: 'PROPORTIONAL',
    netDeltaCents: netDelta,
    brokerFeeDeltaCents: feeDelta,
    passThroughDeltaCents: passDelta,
    outputTaxDeltaCents: outDelta,
    inputTaxDeltaCents: 0,
    recoverableInputTaxDeltaCents: 0,
    nonRecoverableInputTaxDeltaCents: 0,
    totalTaxDeltaCents: passDelta + outDelta,
  };
}

/**
 * COMMAND 37.2 (P0-06): Computes exact tax adjustment & retained-penalty tax split on Cancellation or No-Show.
 * Never invents statutory VAT on cancellation penalties unless explicitly configured in reservation rule snapshots (`taxableOnPenalty`).
 */
export function computeCancellationAndNoShowTaxAdjustmentPure(params: {
  reservation: CustomerReservation;
  eventType: CancellationEventType;
  finalCustomerPenaltyCents: number;
  refundableToCustomerCents: number;
}): {
  originalGrossCents: number;
  cancelledGrossCents: number;
  retainedPenaltyGrossCents: number;
  retainedPenaltyNetCents: number;
  retainedPenaltyTaxCents: number;
  originalTaxAndFeesCents: number;
  adjustedTaxAndFeesCents: number;
  taxDeltaCents: number;
  passThroughTaxDeltaCents: number;
  brokerFeeDeltaCents: number;
  outputTaxDeltaCents: number;
  isTaxOnPenaltyConfigured: boolean;
  policyTreatmentNoteAr: string;
} {
  const { reservation, eventType, finalCustomerPenaltyCents } = params;
  const origDecomp = decomposeReservationSellAndProfitPure(reservation);
  const originalGrossCents = origDecomp.totalSellCents;
  const retainedGross = Math.min(originalGrossCents, Math.max(0, Math.round(finalCustomerPenaltyCents || 0)));
  const cancelledGross = Math.max(0, originalGrossCents - retainedGross);

  const lines = reservation.taxBreakdown?.lines ?? reservation.taxBreakdown?.taxLines ?? [];
  const originalOutputTaxCents = lines
    .filter((l) => l.kind === 'TAX' && l.ruleSnapshot?.outputTaxLiability === true)
    .reduce((sum, l) => sum + Math.max(0, toTaxCents(l.computedAmount)), 0);
  const originalPassThroughNonOutputCents = Math.max(
    0,
    origDecomp.passThroughTaxesAndFeesCents - originalOutputTaxCents
  );
  const originalTaxAndFeesCents =
    origDecomp.passThroughTaxesAndFeesCents + origDecomp.brokerFeeRevenueCents;

  // Check if any rule explicitly marks taxableOnPenalty or refundableOnCancellation === false
  const taxablePenaltyRules = lines.filter(
    (l) => l.ruleSnapshot?.taxableOnPenalty === true && (l.ratePercent ?? 0) > 0
  );
  const nonRefundableFeeLines = lines.filter(
    (l) => l.ruleSnapshot?.refundableOnCancellation === false
  );
  const isTaxOnPenaltyConfigured = taxablePenaltyRules.length > 0;

  let retainedPenaltyTaxCents = 0;
  let retainedFeeNonRefundableCents = 0;
  let policyTreatmentNoteAr = '';

  if (retainedGross === 0) {
    retainedPenaltyTaxCents = 0;
    retainedFeeNonRefundableCents = 0;
    policyTreatmentNoteAr =
      eventType === 'NO_SHOW'
        ? 'عدم حضور مع إعفاء/غرامة صفرية: يتم عكس كامل الضرائب والرسوم الأصلية دون فرض ضريبة غرامة.'
        : 'إلغاء مجاني ضمن المهلة أو مع إعفاء كامل: عكس كامل الضرائب والرسوم الأصلية (صافي الغرامة = 0.00).';
  } else if (isTaxOnPenaltyConfigured) {
    // Only extract tax from retained penalty using the explicitly configured taxableOnPenalty rate(s)
    const combinedRate = taxablePenaltyRules.reduce((s, r) => s + (r.ratePercent ?? 0), 0);
    retainedPenaltyTaxCents = extractInclusiveTaxPure({
      grossCents: retainedGross,
      ratePercent: combinedRate,
    }).taxCents;
    policyTreatmentNoteAr = `احتُسبت ضريبة على الغرامة المحتجزة بنسبة موثقة (${combinedRate}%) وفق قاعدة taxableOnPenalty، وعُكست بقية الضرائب على الجزء الملغى.`;
  } else if (nonRefundableFeeLines.length > 0) {
    const rawNonRefundCents = nonRefundableFeeLines.reduce(
      (s, l) => s + Math.max(0, toTaxCents(l.computedAmount)),
      0
    );
    retainedFeeNonRefundableCents = Math.min(retainedGross, rawNonRefundCents);
    retainedPenaltyTaxCents = 0;
    policyTreatmentNoteAr =
      'لا توجد ضريبة غرامة مُهيأة صراحة؛ احتُفظ فقط بالرسوم غير القابلة للاسترداد (refundableOnCancellation=false) وعُكست بقية الضرائب والرسوم.';
  } else {
    retainedPenaltyTaxCents = 0;
    retainedFeeNonRefundableCents = 0;
    policyTreatmentNoteAr =
      'لم تُهيأ قاعدة ضريبة على غرامات الإلغاء/عدم الحضور (isTaxOnPenaltyConfigured=false)؛ الغرامة المحتجزة مصنفة كتعويض صافٍ مع عكس كامل ضرائب الحجز الأصلية في انتظار المراجعة الضريبية.';
  }

  const adjustedTaxAndFeesCents = retainedPenaltyTaxCents + retainedFeeNonRefundableCents;
  const retainedPenaltyNetCents = Math.max(0, retainedGross - adjustedTaxAndFeesCents);
  const taxDeltaCents = adjustedTaxAndFeesCents - originalTaxAndFeesCents;
  const outputTaxDeltaCents = -originalOutputTaxCents + (isTaxOnPenaltyConfigured ? retainedPenaltyTaxCents : 0);
  const passThroughTaxDeltaCents = -originalPassThroughNonOutputCents;
  const brokerFeeDeltaCents = -origDecomp.brokerFeeRevenueCents + retainedFeeNonRefundableCents;

  return {
    originalGrossCents,
    cancelledGrossCents: cancelledGross,
    retainedPenaltyGrossCents: retainedGross,
    retainedPenaltyNetCents,
    retainedPenaltyTaxCents,
    originalTaxAndFeesCents,
    adjustedTaxAndFeesCents,
    taxDeltaCents,
    passThroughTaxDeltaCents,
    brokerFeeDeltaCents,
    outputTaxDeltaCents,
    isTaxOnPenaltyConfigured,
    policyTreatmentNoteAr,
  };
}

/**
 * COMMAND 37.2 (P0-07): Pure tax line accounting classifier.
 */
export function classifyTaxAccountingCategoryPure(
  line: Pick<TaxAndFeeLineItem, 'kind' | 'beneficiaryClassification' | 'ruleSnapshot'>
): TaxAccountingCategory {
  if (line.beneficiaryClassification === 'BROKER_REVENUE') {
    return 'BROKER_FEE_REVENUE';
  }
  if (line.kind === 'TAX' && line.ruleSnapshot?.outputTaxLiability === true) {
    return 'OUTPUT_TAX';
  }
  if (line.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH') {
    return 'GOVERNMENT_PASS_THROUGH';
  }
  if (line.beneficiaryClassification === 'SUPPLIER_PASS_THROUGH') {
    return 'SUPPLIER_PASS_THROUGH';
  }
  return 'OTHER_PASS_THROUGH';
}

function createEmptyTaxCurrencySummary(currency: CurrencyCode): TaxClassificationCurrencySummary {
  return {
    currency,
    netTaxableCommercialRevenue: 0,
    brokerFeeRevenue: 0,
    outputTaxTotal: 0,
    passThroughGovernmentTaxesAndFees: 0,
    passThroughSupplierTaxesAndFees: 0,
    passThroughOtherFees: 0,
    passThroughTotal: 0,
    totalCollectedOutputTax: 0,
    totalCollectedPassThrough: 0,
    totalCollectedBrokerFees: 0,
    totalCollectedNetCommercial: 0,
    supplierNetSupplyCostExcludingTax: 0,
    supplierInputTaxTotal: 0,
    recoverableInputTax: 0,
    nonRecoverableInputTax: 0,
    unspecifiedRecoverabilityInputTax: 0,
    totalPaidInputTax: 0,
    creditNotesTaxReductionTotal: 0,
    debitNotesTaxIncreaseTotal: 0,
    cancellationTaxReversedTotal: 0,
    retainedPenaltyTaxTotal: 0,
    customerInvoicesCount: 0,
    supplierInvoicesCount: 0,
    activeTaxAdjustmentsCount: 0,
  };
}

/**
 * COMMAND 37.2 (P0-07): Aggregates Output Tax, Pass-Through Taxes/Fees, Broker Fee Revenue,
 * Supplier Recoverable/Non-Recoverable Input Tax, Collected Tax Components, and Tax Adjustments
 * strictly separated by currency (SAR vs MAD) without double-counting invoiced reservations.
 */
export function summarizeTaxClassificationsByCurrencyPure(params: {
  reservations: CustomerReservation[];
  customerInvoices: CustomerInvoice[];
  supplierInvoices: SupplierInvoice[];
  taxAdjustments?: TaxAdjustmentRecord[];
}): Record<CurrencyCode, TaxClassificationCurrencySummary> {
  const result: Record<CurrencyCode, TaxClassificationCurrencySummary> = {
    SAR: createEmptyTaxCurrencySummary('SAR'),
    MAD: createEmptyTaxCurrencySummary('MAD'),
  };

  const invoicedReservationIds = new Set<string>();

  for (const inv of params.customerInvoices ?? []) {
    if (inv.status === 'VOID') continue;
    const cur: CurrencyCode = inv.currency === 'MAD' ? 'MAD' : 'SAR';
    const bucket = result[cur];
    bucket.customerInvoicesCount += 1;
    for (const rid of inv.linkedReservationIds ?? []) {
      invoicedReservationIds.add(rid);
    }

    const snap = inv.taxSummarySnapshot;
    const netC =
      inv.netTaxableRevenueAmount ??
      snap?.netTaxableCommercialRevenueAmount ??
      Math.max(0, inv.totalAmount - (inv.taxesAndFeesAmount ?? inv.taxAmount ?? 0));
    const feeC = inv.brokerFeeRevenueAmount ?? snap?.brokerFeeRevenueAmount ?? 0;
    const outTaxC = inv.outputTaxAmount ?? snap?.outputTaxAmount ?? 0;
    const passC =
      inv.passThroughTaxesAndFeesAmount ??
      snap?.passThroughTaxesAndFeesAmount ??
      Math.max(0, (inv.taxesAndFeesAmount ?? inv.taxAmount ?? 0) - feeC - outTaxC);

    bucket.netTaxableCommercialRevenue = fromTaxCents(
      toTaxCents(bucket.netTaxableCommercialRevenue) + toTaxCents(netC)
    );
    bucket.brokerFeeRevenue = fromTaxCents(
      toTaxCents(bucket.brokerFeeRevenue) + toTaxCents(feeC)
    );
    bucket.outputTaxTotal = fromTaxCents(
      toTaxCents(bucket.outputTaxTotal) + toTaxCents(outTaxC)
    );
    bucket.passThroughTotal = fromTaxCents(
      toTaxCents(bucket.passThroughTotal) + toTaxCents(passC)
    );

    if (snap) {
      bucket.passThroughGovernmentTaxesAndFees = fromTaxCents(
        toTaxCents(bucket.passThroughGovernmentTaxesAndFees) + toTaxCents(snap.governmentPassThroughAmount)
      );
      bucket.passThroughSupplierTaxesAndFees = fromTaxCents(
        toTaxCents(bucket.passThroughSupplierTaxesAndFees) + toTaxCents(snap.supplierPassThroughAmount)
      );
      bucket.passThroughOtherFees = fromTaxCents(
        toTaxCents(bucket.passThroughOtherFees) + toTaxCents(snap.otherPassThroughAmount)
      );
    } else {
      bucket.passThroughOtherFees = fromTaxCents(
        toTaxCents(bucket.passThroughOtherFees) + toTaxCents(passC)
      );
    }

    bucket.totalCollectedNetCommercial = fromTaxCents(
      toTaxCents(bucket.totalCollectedNetCommercial) + toTaxCents(inv.paidNetCommercialAmount ?? 0)
    );
    bucket.totalCollectedBrokerFees = fromTaxCents(
      toTaxCents(bucket.totalCollectedBrokerFees) + toTaxCents(inv.paidBrokerFeeAmount ?? 0)
    );
    bucket.totalCollectedPassThrough = fromTaxCents(
      toTaxCents(bucket.totalCollectedPassThrough) + toTaxCents(inv.paidPassThroughTaxAmount ?? 0)
    );
    bucket.totalCollectedOutputTax = fromTaxCents(
      toTaxCents(bucket.totalCollectedOutputTax) + toTaxCents(inv.paidOutputTaxAmount ?? 0)
    );
  }

  // Include active un-invoiced reservations so tax reporting never double-counts invoiced ones
  for (const res of params.reservations ?? []) {
    if (res.status === 'CANCELLED' || res.status === 'NO_SHOW') continue;
    if (invoicedReservationIds.has(res.id)) continue;
    const cur: CurrencyCode = res.currency === 'MAD' ? 'MAD' : 'SAR';
    const bucket = result[cur];
    const decomp = decomposeReservationSellAndProfitPure(res);
    const outTaxCents = (res.taxBreakdown?.lines ?? [])
      .filter((l) => l.kind === 'TAX' && l.ruleSnapshot?.outputTaxLiability === true)
      .reduce((s, l) => s + Math.max(0, toTaxCents(l.computedAmount)), 0);
    const nonOutPassCents = Math.max(0, decomp.passThroughTaxesAndFeesCents - outTaxCents);

    bucket.netTaxableCommercialRevenue = fromTaxCents(
      toTaxCents(bucket.netTaxableCommercialRevenue) + decomp.netCommercialSellCents
    );
    bucket.brokerFeeRevenue = fromTaxCents(
      toTaxCents(bucket.brokerFeeRevenue) + decomp.brokerFeeRevenueCents
    );
    bucket.outputTaxTotal = fromTaxCents(toTaxCents(bucket.outputTaxTotal) + outTaxCents);
    bucket.passThroughTotal = fromTaxCents(toTaxCents(bucket.passThroughTotal) + nonOutPassCents);
    bucket.passThroughGovernmentTaxesAndFees = fromTaxCents(
      toTaxCents(bucket.passThroughGovernmentTaxesAndFees) +
        toTaxCents(res.taxBreakdown?.governmentPassThroughAmount ?? 0) -
        outTaxCents
    );
    bucket.passThroughSupplierTaxesAndFees = fromTaxCents(
      toTaxCents(bucket.passThroughSupplierTaxesAndFees) +
        toTaxCents(res.taxBreakdown?.supplierPassThroughAmount ?? 0)
    );
    bucket.passThroughOtherFees = fromTaxCents(
      toTaxCents(bucket.passThroughOtherFees) +
        toTaxCents(res.taxBreakdown?.otherPassThroughAmount ?? 0)
    );
  }

  for (const sinv of params.supplierInvoices ?? []) {
    if (sinv.status === 'VOID') continue;
    const cur: CurrencyCode = sinv.currency === 'MAD' ? 'MAD' : 'SAR';
    const bucket = result[cur];
    bucket.supplierInvoicesCount += 1;

    const inputTaxCents = toTaxCents(sinv.inputTaxAmount ?? sinv.taxAmount ?? 0);
    const netSupplyCents = toTaxCents(
      sinv.netSupplyCostExcludingTax ?? Math.max(0, sinv.totalAmount - fromTaxCents(inputTaxCents))
    );
    const recoverability = sinv.inputTaxRecoverability ?? 'UNSPECIFIED';
    const recCents = toTaxCents(sinv.recoverableInputTaxAmount ?? 0);
    const nonRecCents = toTaxCents(
      sinv.nonRecoverableInputTaxAmount ?? (recoverability === 'RECOVERABLE' ? 0 : fromTaxCents(inputTaxCents))
    );

    bucket.supplierNetSupplyCostExcludingTax = fromTaxCents(
      toTaxCents(bucket.supplierNetSupplyCostExcludingTax) + netSupplyCents
    );
    bucket.supplierInputTaxTotal = fromTaxCents(
      toTaxCents(bucket.supplierInputTaxTotal) + inputTaxCents
    );
    bucket.recoverableInputTax = fromTaxCents(toTaxCents(bucket.recoverableInputTax) + recCents);
    if (recoverability === 'UNSPECIFIED') {
      bucket.unspecifiedRecoverabilityInputTax = fromTaxCents(
        toTaxCents(bucket.unspecifiedRecoverabilityInputTax) + inputTaxCents
      );
    } else {
      bucket.nonRecoverableInputTax = fromTaxCents(
        toTaxCents(bucket.nonRecoverableInputTax) + nonRecCents
      );
    }
    bucket.totalPaidInputTax = fromTaxCents(
      toTaxCents(bucket.totalPaidInputTax) + toTaxCents(sinv.paidInputTaxAmount ?? 0)
    );
  }

  for (const adj of params.taxAdjustments ?? []) {
    if (adj.status !== 'ACTIVE') continue;
    const cur: CurrencyCode = adj.currency === 'MAD' ? 'MAD' : 'SAR';
    const bucket = result[cur];
    bucket.activeTaxAdjustmentsCount += 1;

    if (adj.sourceType === 'CREDIT_NOTE') {
      bucket.creditNotesTaxReductionTotal = fromTaxCents(
        toTaxCents(bucket.creditNotesTaxReductionTotal) + Math.abs(toTaxCents(adj.taxDeltaAmount))
      );
    } else if (adj.sourceType === 'DEBIT_NOTE') {
      bucket.debitNotesTaxIncreaseTotal = fromTaxCents(
        toTaxCents(bucket.debitNotesTaxIncreaseTotal) + Math.abs(toTaxCents(adj.taxDeltaAmount))
      );
    } else if (
      adj.sourceType === 'CANCELLATION' ||
      adj.sourceType === 'NO_SHOW' ||
      adj.sourceType === 'PENALTY_WAIVER'
    ) {
      bucket.cancellationTaxReversedTotal = fromTaxCents(
        toTaxCents(bucket.cancellationTaxReversedTotal) + Math.abs(toTaxCents(adj.taxDeltaAmount))
      );
      bucket.retainedPenaltyTaxTotal = fromTaxCents(
        toTaxCents(bucket.retainedPenaltyTaxTotal) + toTaxCents(adj.retainedPenaltyTaxAmount)
      );
    }
  }

  return result;
}

/**
 * COMMAND 37.2 (P0-08): Resolves night-by-night ContractRate tax metadata into frozen rate/tax snapshots
 * and weighted contract tax percent, strictly avoiding double-applying tax when contract.taxIncluded === true.
 */
export function resolveContractStayRateTaxSnapshotPure(params: {
  contract: Contract;
  roomTypeId: string;
  nightDates: string[];
  explicitContractTaxPercent?: number;
}): {
  snapshots: ContractRateNightTaxSnapshot[];
  weightedContractTaxPercent: number;
  allNightsTaxIncluded: boolean;
  anyNightExcludesTax: boolean;
  hasExplicitSeasonalTax: boolean;
} {
  const { contract, roomTypeId, nightDates, explicitContractTaxPercent } = params;
  const snapshots: ContractRateNightTaxSnapshot[] = [];

  if (!nightDates || nightDates.length === 0) {
    const pct = Math.max(0, Number(explicitContractTaxPercent ?? contract.taxPercent ?? 0) || 0);
    return {
      snapshots: [],
      weightedContractTaxPercent: pct,
      allNightsTaxIncluded: Boolean(contract.taxIncluded),
      anyNightExcludesTax: !contract.taxIncluded,
      hasExplicitSeasonalTax: false,
    };
  }

  const roomRates = (contract.seasonalRates ?? []).filter((r) => r.roomTypeId === roomTypeId);
  let totalPct = 0;
  let allIncluded = true;
  let anyExcludes = false;
  let hasSeasonal = false;

  for (const nightDate of nightDates) {
    const matched = roomRates.find(
      (r) => nightDate >= r.startDate && nightDate <= r.endDate
    );
    if (matched && matched.taxPercent !== undefined) {
      hasSeasonal = true;
    }
    const taxIncluded = Boolean(contract.taxIncluded);
    const configuredPct = Math.max(
      0,
      Number(matched?.taxPercent ?? contract.taxPercent ?? explicitContractTaxPercent ?? 0) || 0
    );
    const appliedPct = taxIncluded ? 0 : configuredPct;

    if (!taxIncluded) allIncluded = false;
    else allIncluded = allIncluded && true;
    if (!taxIncluded) anyExcludes = true;

    totalPct += configuredPct;
    snapshots.push({
      nightDate,
      contractRateId: matched?.id ?? null,
      seasonNameAr: matched?.seasonName ?? 'السعر التعاقدي الافتراضي',
      taxIncluded,
      configuredTaxPercent: configuredPct,
      appliedTaxPercent: appliedPct,
      source:
        matched && matched.taxPercent !== undefined
          ? 'CONTRACT_RATE'
          : contract.taxPercent !== undefined
            ? 'CONTRACT_DEFAULT'
            : 'EXPLICIT_OVERRIDE',
    });
  }

  const weighted = Math.round((totalPct / nightDates.length) * 100) / 100;
  return {
    snapshots,
    weightedContractTaxPercent: weighted,
    allNightsTaxIncluded: allIncluded,
    anyNightExcludesTax: anyExcludes,
    hasExplicitSeasonalTax: hasSeasonal,
  };
}

// ============================================================================
// COMMAND 37.3 (P0-09..P0-14) — PURE TAX LEDGER, WITHHOLDING & PERIOD GOVERNANCE
// ============================================================================

export function isPassThroughLiabilityCategory(category: TaxLiabilityEntryCategory): boolean {
  return (
    category === 'PASS_THROUGH_GOVERNMENT' ||
    category === 'PASS_THROUGH_SUPPLIER' ||
    category === 'PASS_THROUGH_OTHER'
  );
}

export function isRemittableTaxLiabilityCategory(category: TaxLiabilityEntryCategory): boolean {
  return (
    category === 'OUTPUT_TAX' ||
    category === 'WITHHOLDING_TAX_PAYABLE' ||
    isPassThroughLiabilityCategory(category)
  );
}

export function buildTaxLiabilityDedupeKeyPure(params: {
  sourceType: TaxLiabilitySourceType;
  sourceId: string;
  category: TaxLiabilityEntryCategory;
  entryKind: 'ORIGINAL' | 'REVERSAL' | 'ADJUSTMENT';
  suffix?: string;
}): string {
  const base = `${params.sourceType}:${params.sourceId}:${params.category}:${params.entryKind}`;
  return params.suffix ? `${base}:${params.suffix}` : base;
}

export interface TaxLiabilityCandidate {
  category: TaxLiabilityEntryCategory;
  isPassThrough: boolean;
  isRemittableObligation: boolean;
  isRecoverableInputCredit: boolean;
  amount: number;
  signedImpactAmount: number;
  dedupeKey: string;
  partyType: 'CUSTOMER' | 'SUPPLIER' | 'AUTHORITY' | 'BENEFICIARY' | null;
  partyId: string | null;
  partyName: string | null;
  reservationId: string | null;
  invoiceId: string | null;
  taxSnapshot: Record<string, unknown>;
  policyNoteAr: string;
}

export function buildTaxLiabilityCandidatesFromCustomerInvoicePure(params: {
  invoice: CustomerInvoice;
  recognitionPolicy: TaxLiabilityRecognitionPolicy;
  explicitPolicyOverrideReason?: string;
}): {
  valid: boolean;
  errorCode?: string;
  errorMessageAr?: string;
  candidates: TaxLiabilityCandidate[];
} {
  const { invoice, recognitionPolicy, explicitPolicyOverrideReason } = params;
  if (invoice.status === 'DRAFT' || invoice.status === 'VOID') {
    return {
      valid: false,
      errorCode: 'INELIGIBLE_INVOICE_STATUS',
      errorMessageAr: `لا يمكن إثبات التزام ضريبي لفاتورة العميل (${invoice.invoiceNumber}) لأن حالتها (${invoice.status}).`,
      candidates: [],
    };
  }

  const snap = invoice.taxSummarySnapshot;
  const isCashBasis = recognitionPolicy === 'ON_COLLECTION_OR_PAYMENT';
  const isExplicitOverride = recognitionPolicy === 'EXPLICIT_POLICY_OVERRIDE';
  if (isExplicitOverride && (!explicitPolicyOverrideReason || explicitPolicyOverrideReason.trim().length < 5)) {
    return {
      valid: false,
      errorCode: 'MISSING_POLICY_OVERRIDE_REASON',
      errorMessageAr: 'يرجى توثيق سبب الاستثناء التنظيمي للاعتراف بالالتزام الضريبي.',
      candidates: [],
    };
  }

  const outTaxCents = isCashBasis
    ? toTaxCents(invoice.paidOutputTaxAmount ?? 0)
    : toTaxCents(invoice.outputTaxAmount ?? snap?.outputTaxAmount ?? 0);

  const totalPassCents = isCashBasis
    ? toTaxCents(invoice.paidPassThroughTaxAmount ?? 0)
    : toTaxCents(invoice.passThroughTaxesAndFeesAmount ?? snap?.passThroughTaxesAndFeesAmount ?? 0);

  if (outTaxCents <= 0 && totalPassCents <= 0) {
    return {
      valid: false,
      errorCode: isCashBasis ? 'NO_COLLECTED_TAX_FOR_CASH_BASIS' : 'ZERO_ELIGIBLE_TAX',
      errorMessageAr: isCashBasis
        ? `لا توجد ضرائب محصلة فعلياً على الفاتورة (${invoice.invoiceNumber}) وفق سياسة الاستحقاق عند التحصيل.`
        : `لا توجد مبالغ ضرائب مخرجات أو ضرائب عابرة مستحقة للتسجيل على الفاتورة (${invoice.invoiceNumber}).`,
      candidates: [],
    };
  }

  const candidates: TaxLiabilityCandidate[] = [];
  const frozenSnap: Record<string, unknown> = snap
    ? structuredClone(snap) as unknown as Record<string, unknown>
    : {
        source: 'CUSTOMER_INVOICE_LEGACY',
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        currency: invoice.currency,
        totalAmount: invoice.totalAmount,
        outputTaxAmount: fromTaxCents(outTaxCents),
        passThroughTaxesAndFeesAmount: fromTaxCents(totalPassCents),
      };

  if (outTaxCents > 0) {
    candidates.push({
      category: 'OUTPUT_TAX',
      isPassThrough: false,
      isRemittableObligation: true,
      isRecoverableInputCredit: false,
      amount: fromTaxCents(outTaxCents),
      signedImpactAmount: fromTaxCents(outTaxCents),
      dedupeKey: buildTaxLiabilityDedupeKeyPure({
        sourceType: 'CUSTOMER_INVOICE',
        sourceId: invoice.id,
        category: 'OUTPUT_TAX',
        entryKind: 'ORIGINAL',
      }),
      partyType: 'CUSTOMER',
      partyId: invoice.customerId,
      partyName: invoice.customerName,
      reservationId: invoice.linkedReservationIds[0] ?? null,
      invoiceId: invoice.id,
      taxSnapshot: frozenSnap,
      policyNoteAr: `ضريبة مخرجات ناتجة عن فاتورة العميل (${invoice.invoiceNumber}) وفق سياسة (${recognitionPolicy})`,
    });
  }

  if (totalPassCents > 0) {
    // Preserve pass-through sub-breakdown proportionally when on cash basis or directly from snapshot
    const fullGovCents = toTaxCents(snap?.governmentPassThroughAmount ?? 0);
    const fullSupCents = toTaxCents(snap?.supplierPassThroughAmount ?? 0);
    const fullOtherCents = toTaxCents(snap?.otherPassThroughAmount ?? 0);
    const fullTotalPassCents = fullGovCents + fullSupCents + fullOtherCents;

    const pushPass = (cat: TaxLiabilityEntryCategory, amtCents: number, label: string) => {
      if (amtCents <= 0) return;
      candidates.push({
        category: cat,
        isPassThrough: true,
        isRemittableObligation: true,
        isRecoverableInputCredit: false,
        amount: fromTaxCents(amtCents),
        signedImpactAmount: fromTaxCents(amtCents),
        dedupeKey: buildTaxLiabilityDedupeKeyPure({
          sourceType: 'CUSTOMER_INVOICE',
          sourceId: invoice.id,
          category: cat,
          entryKind: 'ORIGINAL',
        }),
        partyType: 'CUSTOMER',
        partyId: invoice.customerId,
        partyName: invoice.customerName,
        reservationId: invoice.linkedReservationIds[0] ?? null,
        invoiceId: invoice.id,
        taxSnapshot: frozenSnap,
        policyNoteAr: `ضريبة/رسوم عابرة (${label}) معزولة عن إيراد الوسيط وضريبة المخرجات من الفاتورة (${invoice.invoiceNumber})`,
      });
    };

    if (fullTotalPassCents > 0) {
      let govCents = isCashBasis
        ? Math.round((totalPassCents * fullGovCents) / fullTotalPassCents)
        : fullGovCents;
      let supCents = isCashBasis
        ? Math.round((totalPassCents * fullSupCents) / fullTotalPassCents)
        : fullSupCents;
      let otherCents = Math.max(0, totalPassCents - govCents - supCents);
      if (!isCashBasis && fullGovCents + fullSupCents + fullOtherCents === totalPassCents) {
        govCents = fullGovCents;
        supCents = fullSupCents;
        otherCents = fullOtherCents;
      }
      pushPass('PASS_THROUGH_GOVERNMENT', govCents, 'رسوم حكومية عابرة');
      pushPass('PASS_THROUGH_SUPPLIER', supCents, 'ضرائب/رسوم مورد عابرة');
      pushPass('PASS_THROUGH_OTHER', otherCents, 'رسوم عابرة أخرى');
    } else {
      pushPass('PASS_THROUGH_OTHER', totalPassCents, 'ضرائب/رسوم عابرة');
    }
  }

  return { valid: candidates.length > 0, candidates };
}

export function buildTaxLiabilityCandidatesFromSupplierInvoicePure(params: {
  invoice: SupplierInvoice;
  recognitionPolicy: TaxLiabilityRecognitionPolicy;
  explicitPolicyOverrideReason?: string;
}): {
  valid: boolean;
  errorCode?: string;
  errorMessageAr?: string;
  candidates: TaxLiabilityCandidate[];
} {
  const { invoice, recognitionPolicy, explicitPolicyOverrideReason } = params;
  if (invoice.status === 'DRAFT' || invoice.status === 'VOID') {
    return {
      valid: false,
      errorCode: 'INELIGIBLE_INVOICE_STATUS',
      errorMessageAr: `لا يمكن إثبات ضريبة مدخلات لفاتورة المورد (${invoice.invoiceNumber}) لأن حالتها (${invoice.status}).`,
      candidates: [],
    };
  }

  const isCashBasis = recognitionPolicy === 'ON_COLLECTION_OR_PAYMENT';
  const isExplicitOverride = recognitionPolicy === 'EXPLICIT_POLICY_OVERRIDE';
  if (isExplicitOverride && (!explicitPolicyOverrideReason || explicitPolicyOverrideReason.trim().length < 5)) {
    return {
      valid: false,
      errorCode: 'MISSING_POLICY_OVERRIDE_REASON',
      errorMessageAr: 'يرجى توثيق سبب الاستثناء التنظيمي لتسجيل ضريبة المدخلات.',
      candidates: [],
    };
  }

  const totalInputCents = isCashBasis
    ? toTaxCents(invoice.paidInputTaxAmount ?? 0)
    : toTaxCents(invoice.inputTaxAmount ?? invoice.taxAmount ?? 0);

  if (totalInputCents <= 0) {
    return {
      valid: false,
      errorCode: isCashBasis ? 'NO_PAID_INPUT_TAX' : 'ZERO_INPUT_TAX',
      errorMessageAr: `لا توجد ضريبة مدخلات مستحقة للتسجيل على فاتورة المورد (${invoice.invoiceNumber}).`,
      candidates: [],
    };
  }

  const recovMode = invoice.inputTaxRecoverability ?? 'UNSPECIFIED';
  if (recovMode === 'UNSPECIFIED' && !isExplicitOverride) {
    return {
      valid: false,
      errorCode: 'UNSPECIFIED_INPUT_TAX_RECOVERABILITY',
      errorMessageAr: `فاتورة المورد (${invoice.invoiceNumber}) لم يُحدد لها تصنيف استرداد ضريبة المدخلات (قابل للاسترداد / غير قابل للاسترداد / جزئي).`,
      candidates: [],
    };
  }

  const fullInputCents = toTaxCents(invoice.inputTaxAmount ?? invoice.taxAmount ?? 0);
  const fullRecCents = toTaxCents(invoice.recoverableInputTaxAmount ?? 0);
  const fullNonRecCents = toTaxCents(invoice.nonRecoverableInputTaxAmount ?? Math.max(0, fullInputCents - fullRecCents));

  let recCents = 0;
  let nonRecCents = 0;
  if (recovMode === 'UNSPECIFIED') {
    nonRecCents = totalInputCents;
  } else if (isCashBasis && fullInputCents > 0) {
    recCents = Math.round((totalInputCents * fullRecCents) / fullInputCents);
    nonRecCents = Math.max(0, totalInputCents - recCents);
  } else {
    recCents = fullRecCents;
    nonRecCents = fullNonRecCents;
  }

  const frozenSnap: Record<string, unknown> = invoice.taxSummarySnapshot
    ? structuredClone(invoice.taxSummarySnapshot) as unknown as Record<string, unknown>
    : {
        source: 'SUPPLIER_INVOICE',
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        currency: invoice.currency,
        inputTaxRecoverability: recovMode,
        inputTaxAmount: fromTaxCents(totalInputCents),
        recoverableInputTaxAmount: fromTaxCents(recCents),
        nonRecoverableInputTaxAmount: fromTaxCents(nonRecCents),
      };

  const candidates: TaxLiabilityCandidate[] = [];
  if (recCents > 0) {
    candidates.push({
      category: 'RECOVERABLE_INPUT_TAX',
      isPassThrough: false,
      isRemittableObligation: false,
      isRecoverableInputCredit: true,
      amount: fromTaxCents(recCents),
      signedImpactAmount: fromTaxCents(recCents),
      dedupeKey: buildTaxLiabilityDedupeKeyPure({
        sourceType: 'SUPPLIER_INVOICE',
        sourceId: invoice.id,
        category: 'RECOVERABLE_INPUT_TAX',
        entryKind: 'ORIGINAL',
      }),
      partyType: 'SUPPLIER',
      partyId: invoice.supplierId,
      partyName: invoice.supplierName,
      reservationId: invoice.linkedReservationIds[0] ?? null,
      invoiceId: invoice.id,
      taxSnapshot: frozenSnap,
      policyNoteAr: `ضريبة مدخلات قابلة للاسترداد من فاتورة المورد (${invoice.invoiceNumber})`,
    });
  }
  if (nonRecCents > 0) {
    candidates.push({
      category: 'NON_RECOVERABLE_INPUT_TAX',
      isPassThrough: false,
      isRemittableObligation: false,
      isRecoverableInputCredit: false,
      amount: fromTaxCents(nonRecCents),
      signedImpactAmount: fromTaxCents(nonRecCents),
      dedupeKey: buildTaxLiabilityDedupeKeyPure({
        sourceType: 'SUPPLIER_INVOICE',
        sourceId: invoice.id,
        category: 'NON_RECOVERABLE_INPUT_TAX',
        entryKind: 'ORIGINAL',
      }),
      partyType: 'SUPPLIER',
      partyId: invoice.supplierId,
      partyName: invoice.supplierName,
      reservationId: invoice.linkedReservationIds[0] ?? null,
      invoiceId: invoice.id,
      taxSnapshot: frozenSnap,
      policyNoteAr: `ضريبة مدخلات غير قابلة للاسترداد (جزء من التكلفة) من فاتورة المورد (${invoice.invoiceNumber})`,
    });
  }

  return { valid: candidates.length > 0, candidates };
}

export function buildTaxLiabilityCandidatesFromReservationPure(params: {
  reservation: CustomerReservation;
  recognitionPolicy: TaxLiabilityRecognitionPolicy;
  explicitPolicyOverrideReason?: string;
}): {
  valid: boolean;
  errorCode?: string;
  errorMessageAr?: string;
  candidates: TaxLiabilityCandidate[];
} {
  const { reservation, recognitionPolicy, explicitPolicyOverrideReason } = params;
  const isExplicitOverride = recognitionPolicy === 'EXPLICIT_POLICY_OVERRIDE';
  if (isExplicitOverride && (!explicitPolicyOverrideReason || explicitPolicyOverrideReason.trim().length < 5)) {
    return {
      valid: false,
      errorCode: 'MISSING_POLICY_OVERRIDE_REASON',
      errorMessageAr: 'يرجى توثيق سبب الاستثناء التنظيمي للاعتراف بالضريبة على الحجز.',
      candidates: [],
    };
  }

  if (
    reservation.status === 'CANCELLED' ||
    reservation.status === 'NO_SHOW' ||
    reservation.status === 'REJECTED' ||
    reservation.status === 'EXPIRED'
  ) {
    return {
      valid: false,
      errorCode: 'CANCELLED_OR_TERMINATED_RESERVATION',
      errorMessageAr: `لا يُنشأ التزام ضريبي عادي للحجز (${reservation.reservationNumber}) بحالته (${reservation.status}). إذا وُجدت غرامة خاضعة للضريبة يتم الإثبات من سجل التسوية الضريبية الموثق.`,
      candidates: [],
    };
  }

  if (
    recognitionPolicy === 'ON_CHECKOUT_COMPLETED' &&
    reservation.status !== 'COMPLETED' &&
    reservation.operationalStatus !== 'CHECKED_OUT' &&
    !isExplicitOverride
  ) {
    return {
      valid: false,
      errorCode: 'CHECKOUT_NOT_COMPLETED',
      errorMessageAr: `الحجز (${reservation.reservationNumber}) لم تكتمل مغادرته بعد وفق سياسة الاعتراف عند المغادرة.`,
      candidates: [],
    };
  }

  if (
    recognitionPolicy === 'ON_COLLECTION_OR_PAYMENT' &&
    toTaxCents(reservation.paidAmount) <= 0 &&
    !isExplicitOverride
  ) {
    return {
      valid: false,
      errorCode: 'UNCOLLECTED_RESERVATION',
      errorMessageAr: `لا توجد دفعات محصلة على الحجز (${reservation.reservationNumber}) وفق سياسة الاعتراف عند التحصيل.`,
      candidates: [],
    };
  }

  const lines = reservation.taxBreakdown?.lines ?? [];
  let outTaxCents = 0;
  let passGovCents = 0;
  let passSupCents = 0;
  let passOtherCents = 0;

  for (const line of lines) {
    const amt = Math.max(0, toTaxCents(line.computedAmount));
    if (amt <= 0) continue;
    if (line.kind === 'TAX' && line.ruleSnapshot?.outputTaxLiability === true) {
      outTaxCents += amt;
    } else if (line.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH') {
      passGovCents += amt;
    } else if (line.beneficiaryClassification === 'SUPPLIER_PASS_THROUGH') {
      passSupCents += amt;
    } else if (line.beneficiaryClassification === 'OTHER_PASS_THROUGH') {
      passOtherCents += amt;
    }
  }

  // Fallback only if legacy reservation had government/supplier pass-through summary without line-level ruleSnapshot flags
  if (
    lines.length === 0 &&
    reservation.taxBreakdown &&
    (toTaxCents(reservation.taxBreakdown.governmentPassThroughAmount ?? 0) > 0 ||
      toTaxCents(reservation.taxBreakdown.supplierPassThroughAmount ?? 0) > 0 ||
      toTaxCents(reservation.taxBreakdown.otherPassThroughAmount ?? 0) > 0)
  ) {
    passGovCents = toTaxCents(reservation.taxBreakdown.governmentPassThroughAmount ?? 0);
    passSupCents = toTaxCents(reservation.taxBreakdown.supplierPassThroughAmount ?? 0);
    passOtherCents = toTaxCents(reservation.taxBreakdown.otherPassThroughAmount ?? 0);
  }

  if (outTaxCents <= 0 && passGovCents <= 0 && passSupCents <= 0 && passOtherCents <= 0) {
    return {
      valid: false,
      errorCode: 'NO_TAX_ON_RESERVATION',
      errorMessageAr: `لا توجد ضرائب مخرجات أو ضرائب عابرة مصنفة على الحجز (${reservation.reservationNumber}).`,
      candidates: [],
    };
  }

  const frozenSnap: Record<string, unknown> = reservation.taxBreakdown
    ? structuredClone(reservation.taxBreakdown) as unknown as Record<string, unknown>
    : {
        source: 'RESERVATION',
        reservationId: reservation.id,
        reservationNumber: reservation.reservationNumber,
        currency: reservation.currency,
      };

  const candidates: TaxLiabilityCandidate[] = [];
  if (outTaxCents > 0) {
    candidates.push({
      category: 'OUTPUT_TAX',
      isPassThrough: false,
      isRemittableObligation: true,
      isRecoverableInputCredit: false,
      amount: fromTaxCents(outTaxCents),
      signedImpactAmount: fromTaxCents(outTaxCents),
      dedupeKey: buildTaxLiabilityDedupeKeyPure({
        sourceType: 'RESERVATION',
        sourceId: reservation.id,
        category: 'OUTPUT_TAX',
        entryKind: 'ORIGINAL',
      }),
      partyType: 'CUSTOMER',
      partyId: reservation.customerId,
      partyName: reservation.leadGuestName,
      reservationId: reservation.id,
      invoiceId: null,
      taxSnapshot: frozenSnap,
      policyNoteAr: `ضريبة مخرجات من الحجز (${reservation.reservationNumber})`,
    });
  }

  const pushPass = (cat: TaxLiabilityEntryCategory, amtCents: number, label: string) => {
    if (amtCents <= 0) return;
    candidates.push({
      category: cat,
      isPassThrough: true,
      isRemittableObligation: true,
      isRecoverableInputCredit: false,
      amount: fromTaxCents(amtCents),
      signedImpactAmount: fromTaxCents(amtCents),
      dedupeKey: buildTaxLiabilityDedupeKeyPure({
        sourceType: 'RESERVATION',
        sourceId: reservation.id,
        category: cat,
        entryKind: 'ORIGINAL',
      }),
      partyType: 'CUSTOMER',
      partyId: reservation.customerId,
      partyName: reservation.leadGuestName,
      reservationId: reservation.id,
      invoiceId: null,
      taxSnapshot: frozenSnap,
      policyNoteAr: `ضريبة/رسوم عابرة (${label}) معزولة عن إيراد الوسيط من الحجز (${reservation.reservationNumber})`,
    });
  };
  pushPass('PASS_THROUGH_GOVERNMENT', passGovCents, 'رسوم حكومية عابرة');
  pushPass('PASS_THROUGH_SUPPLIER', passSupCents, 'رسوم مورد عابرة');
  pushPass('PASS_THROUGH_OTHER', passOtherCents, 'رسوم عابرة أخرى');

  return { valid: candidates.length > 0, candidates };
}

export function validateCommercialAdjustmentTaxImpactPure(params: {
  amount: number;
  direction: 'REDUCE_PARTY_BALANCE' | 'INCREASE_PARTY_BALANCE';
  hasExplicitTaxBasis: boolean;
  taxBasisNoteAr?: string;
  netCommercialDelta?: number;
  outputTaxDelta?: number;
  recoverableInputTaxDelta?: number;
  nonRecoverableInputTaxDelta?: number;
  passThroughTaxDelta?: number;
  existingInvoiceOutputTaxAmount?: number;
  existingInvoicePassThroughAmount?: number;
  existingInvoiceRecoverableInputTaxAmount?: number;
}): {
  valid: boolean;
  errorMessageAr?: string;
  netCommercialDelta: number;
  taxDelta: number;
  outputTaxDelta: number;
  recoverableInputTaxDelta: number;
  nonRecoverableInputTaxDelta: number;
  passThroughTaxDelta: number;
} {
  const totalCents = toTaxCents(params.amount);
  if (!Number.isFinite(params.amount) || totalCents <= 0) {
    return {
      valid: false,
      errorMessageAr: 'قيمة التسوية التجارية أو شطب الدين يجب أن تكون أكبر من الصفر.',
      netCommercialDelta: 0,
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }

  if (!params.hasExplicitTaxBasis) {
    const anyTaxSupplied =
      toTaxCents(params.outputTaxDelta ?? 0) !== 0 ||
      toTaxCents(params.recoverableInputTaxDelta ?? 0) !== 0 ||
      toTaxCents(params.nonRecoverableInputTaxDelta ?? 0) !== 0 ||
      toTaxCents(params.passThroughTaxDelta ?? 0) !== 0;
    if (anyTaxSupplied) {
      return {
        valid: false,
        errorMessageAr:
          'لا يُسمح بتمرير فروق ضريبية عند شطب الدين أو التسوية التجارية بدون إقرار أساس ضريبي صريح وموثق.',
        netCommercialDelta: 0,
        taxDelta: 0,
        outputTaxDelta: 0,
        recoverableInputTaxDelta: 0,
        nonRecoverableInputTaxDelta: 0,
        passThroughTaxDelta: 0,
      };
    }
    return {
      valid: true,
      netCommercialDelta: fromTaxCents(totalCents),
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }

  if (!params.taxBasisNoteAr || params.taxBasisNoteAr.trim().length < 5) {
    return {
      valid: false,
      errorMessageAr: 'عند تفعيل الأثر الضريبي الصريح للتسوية التجارية يجب توثيق السند والسبب الضريبي (5 أحرف فأكثر).',
      netCommercialDelta: 0,
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }

  const outC = Math.max(0, toTaxCents(params.outputTaxDelta ?? 0));
  const recInC = Math.max(0, toTaxCents(params.recoverableInputTaxDelta ?? 0));
  const nonRecInC = Math.max(0, toTaxCents(params.nonRecoverableInputTaxDelta ?? 0));
  const passC = Math.max(0, toTaxCents(params.passThroughTaxDelta ?? 0));
  const taxSumCents = outC + recInC + nonRecInC + passC;
  const netCents =
    params.netCommercialDelta !== undefined
      ? toTaxCents(params.netCommercialDelta)
      : totalCents - taxSumCents;

  if (netCents < 0 || taxSumCents <= 0) {
    return {
      valid: false,
      errorMessageAr: 'عند تفعيل الأثر الضريبي الصريح يجب أن يكون الأثر الضريبي أكبر من الصفر وصافي التسوية التجارية غير سالب.',
      netCommercialDelta: 0,
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }

  if (netCents + taxSumCents !== totalCents) {
    return {
      valid: false,
      errorMessageAr: `عدم توازن مكونات التسوية الضريبية: الصافي (${fromTaxCents(netCents)}) + الضرائب (${fromTaxCents(taxSumCents)}) لا يطابق الإجمالي (${fromTaxCents(totalCents)}).`,
      netCommercialDelta: 0,
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }

  if (
    params.direction === 'REDUCE_PARTY_BALANCE' &&
    params.existingInvoiceOutputTaxAmount !== undefined &&
    outC > toTaxCents(params.existingInvoiceOutputTaxAmount)
  ) {
    return {
      valid: false,
      errorMessageAr: 'تخفيض ضريبة المخرجات يتجاوز ضريبة المخرجات الأصلية المسجلة على الفاتورة.',
      netCommercialDelta: 0,
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }
  if (
    params.direction === 'REDUCE_PARTY_BALANCE' &&
    params.existingInvoicePassThroughAmount !== undefined &&
    passC > toTaxCents(params.existingInvoicePassThroughAmount)
  ) {
    return {
      valid: false,
      errorMessageAr: 'تخفيض الضرائب العابرة يتجاوز المبلغ الأصلي للضرائب العابرة على الفاتورة.',
      netCommercialDelta: 0,
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }
  if (
    params.direction === 'REDUCE_PARTY_BALANCE' &&
    params.existingInvoiceRecoverableInputTaxAmount !== undefined &&
    recInC > toTaxCents(params.existingInvoiceRecoverableInputTaxAmount)
  ) {
    return {
      valid: false,
      errorMessageAr: 'تخفيض ضريبة المدخلات القابلة للاسترداد يتجاوز قيمتها الأصلية على الفاتورة.',
      netCommercialDelta: 0,
      taxDelta: 0,
      outputTaxDelta: 0,
      recoverableInputTaxDelta: 0,
      nonRecoverableInputTaxDelta: 0,
      passThroughTaxDelta: 0,
    };
  }

  return {
    valid: true,
    netCommercialDelta: fromTaxCents(netCents),
    taxDelta: fromTaxCents(taxSumCents),
    outputTaxDelta: fromTaxCents(outC),
    recoverableInputTaxDelta: fromTaxCents(recInC),
    nonRecoverableInputTaxDelta: fromTaxCents(nonRecInC),
    passThroughTaxDelta: fromTaxCents(passC),
  };
}

export function calculateWithholdingTaxPure(params: {
  config: WithholdingTaxConfig | null | undefined;
  sourceType: WithholdingTaxSourceType;
  currency: CurrencyCode;
  originalGrossAmount: number;
  netExcludingTaxAmount?: number;
  commissionAmount?: number;
  bearerPartyOverride?: WithholdingTaxBearerParty;
}): {
  valid: boolean;
  errorCode?: string;
  errorMessageAr?: string;
  calculationBaseAmount: number;
  calculationMode: WithholdingTaxCalculationMode;
  appliedRatePercent: number;
  withheldAmount: number;
  netPayableAmount: number;
  bearerParty: WithholdingTaxBearerParty;
} {
  const { config, sourceType, currency, originalGrossAmount } = params;
  if (!config) {
    return {
      valid: false,
      errorCode: 'WITHHOLDING_CONFIG_NOT_FOUND',
      errorMessageAr: 'إعداد الاستقطاع من المنبع غير موجود. هذه الميزة غير مفعّلة افتراضياً ويجب تهيئتها صراحة أولاً.',
      calculationBaseAmount: 0,
      calculationMode: 'PERCENTAGE',
      appliedRatePercent: 0,
      withheldAmount: 0,
      netPayableAmount: 0,
      bearerParty: 'SUPPLIER',
    };
  }
  if (!config.enabled) {
    return {
      valid: false,
      errorCode: 'WITHHOLDING_DISABLED',
      errorMessageAr: `قاعدة الاستقطاع (${config.code}) معطلة حالياً. لا يُفرض استقطاع تلقائي بدون تفعيل صريح.`,
      calculationBaseAmount: 0,
      calculationMode: config.calculationMode,
      appliedRatePercent: 0,
      withheldAmount: 0,
      netPayableAmount: 0,
      bearerParty: config.bearerParty,
    };
  }
  if (config.currency !== currency) {
    return {
      valid: false,
      errorCode: 'CURRENCY_MISMATCH',
      errorMessageAr: `تعارض عملة: قاعدة الاستقطاع (${config.code}) مضبوطة على (${config.currency}) وليس (${currency}).`,
      calculationBaseAmount: 0,
      calculationMode: config.calculationMode,
      appliedRatePercent: 0,
      withheldAmount: 0,
      netPayableAmount: 0,
      bearerParty: config.bearerParty,
    };
  }
  if (
    sourceType !== 'MANUAL' &&
    config.applicableSourceTypes.length > 0 &&
    !config.applicableSourceTypes.includes(sourceType)
  ) {
    return {
      valid: false,
      errorCode: 'SOURCE_TYPE_NOT_APPLICABLE',
      errorMessageAr: `قاعدة الاستقطاع (${config.code}) لا تشمل نوع المستند (${sourceType}).`,
      calculationBaseAmount: 0,
      calculationMode: config.calculationMode,
      appliedRatePercent: 0,
      withheldAmount: 0,
      netPayableAmount: 0,
      bearerParty: config.bearerParty,
    };
  }

  const grossCents = toTaxCents(originalGrossAmount);
  if (!Number.isFinite(originalGrossAmount) || grossCents <= 0) {
    return {
      valid: false,
      errorCode: 'INVALID_GROSS_AMOUNT',
      errorMessageAr: 'المبلغ الإجمالي للوثيقة يجب أن يكون أكبر من الصفر لاحتساب الاستقطاع.',
      calculationBaseAmount: 0,
      calculationMode: config.calculationMode,
      appliedRatePercent: 0,
      withheldAmount: 0,
      netPayableAmount: 0,
      bearerParty: config.bearerParty,
    };
  }

  let baseCents = grossCents;
  if (config.calculationBase === 'NET_EXCLUDING_TAX') {
    baseCents = toTaxCents(params.netExcludingTaxAmount ?? originalGrossAmount);
  } else if (config.calculationBase === 'COMMISSION_AMOUNT') {
    baseCents = toTaxCents(params.commissionAmount ?? originalGrossAmount);
  }
  if (baseCents <= 0) {
    return {
      valid: false,
      errorCode: 'INVALID_CALCULATION_BASE',
      errorMessageAr: 'وعاء احتساب الاستقطاع يجب أن يكون أكبر من الصفر.',
      calculationBaseAmount: 0,
      calculationMode: config.calculationMode,
      appliedRatePercent: 0,
      withheldAmount: 0,
      netPayableAmount: 0,
      bearerParty: config.bearerParty,
    };
  }

  let withheldCents = 0;
  let appliedRatePercent = 0;
  if (config.calculationMode === 'PERCENTAGE') {
    const rate = Number(config.ratePercent);
    if (!Number.isFinite(rate) || rate <= 0 || rate > 100) {
      return {
        valid: false,
        errorCode: 'INVALID_WITHHOLDING_RATE',
        errorMessageAr: 'نسبة الاستقطاع المحددة في الإعداد غير صالحة (يجب أن تكون بين 0 و100).',
        calculationBaseAmount: fromTaxCents(baseCents),
        calculationMode: 'PERCENTAGE',
        appliedRatePercent: 0,
        withheldAmount: 0,
        netPayableAmount: 0,
        bearerParty: config.bearerParty,
      };
    }
    appliedRatePercent = rate;
    withheldCents = roundTaxPercentageOfCents(baseCents, rate);
  } else {
    withheldCents = toTaxCents(config.fixedAmount);
    appliedRatePercent = baseCents > 0 ? Math.round((withheldCents / baseCents) * 10000) / 100 : 0;
  }

  if (withheldCents <= 0 || withheldCents > grossCents) {
    return {
      valid: false,
      errorCode: 'INVALID_WITHHELD_AMOUNT',
      errorMessageAr: 'مبلغ الاستقطاع المحسوب يجب أن يكون موجباً ولا يتجاوز إجمالي المستند.',
      calculationBaseAmount: fromTaxCents(baseCents),
      calculationMode: config.calculationMode,
      appliedRatePercent,
      withheldAmount: 0,
      netPayableAmount: 0,
      bearerParty: config.bearerParty,
    };
  }

  const bearerParty = params.bearerPartyOverride ?? config.bearerParty;
  // If BROKER bears the tax, supplier/beneficiary still receives full grossAmount; otherwise withheld is deducted from netPayable
  const netPayableCents =
    bearerParty === 'BROKER' ? grossCents : Math.max(0, grossCents - withheldCents);

  return {
    valid: true,
    calculationBaseAmount: fromTaxCents(baseCents),
    calculationMode: config.calculationMode,
    appliedRatePercent,
    withheldAmount: fromTaxCents(withheldCents),
    netPayableAmount: fromTaxCents(netPayableCents),
    bearerParty,
  };
}

export function doTaxPeriodCurrencyScopesOverlap(
  a: 'BOTH' | CurrencyCode,
  b: 'BOTH' | CurrencyCode
): boolean {
  return a === 'BOTH' || b === 'BOTH' || a === b;
}

export function assertDateNotInLockedTaxPeriodPure(params: {
  taxPeriods?: TaxPeriodRecord[];
  effectiveDateIso: string;
  currency: CurrencyCode;
  operationLabelAr: string;
  hasOverridePermission?: boolean;
  overrideReason?: string;
}): {
  allowed: boolean;
  blockedByLock: boolean;
  usedOverride: boolean;
  lockingPeriod: TaxPeriodRecord | null;
  reasonAr?: string;
} {
  const periods = params.taxPeriods ?? [];
  if (periods.length === 0) {
    return { allowed: true, blockedByLock: false, usedOverride: false, lockingPeriod: null };
  }
  const dateIso = (params.effectiveDateIso || '').trim().slice(0, 10);
  if (!dateIso) {
    return { allowed: true, blockedByLock: false, usedOverride: false, lockingPeriod: null };
  }

  const lockingPeriod = periods.find(
    (p) =>
      p.status === 'LOCKED' &&
      dateIso >= p.startDate &&
      dateIso <= p.endDate &&
      (p.currencyScope === 'BOTH' || p.currencyScope === params.currency)
  );

  if (!lockingPeriod) {
    return { allowed: true, blockedByLock: false, usedOverride: false, lockingPeriod: null };
  }

  const cleanOverrideReason = (params.overrideReason ?? '').trim();
  if (params.hasOverridePermission && cleanOverrideReason.length >= 5) {
    return {
      allowed: true,
      blockedByLock: false,
      usedOverride: true,
      lockingPeriod,
    };
  }

  return {
    allowed: false,
    blockedByLock: true,
    usedOverride: false,
    lockingPeriod,
    reasonAr: params.hasOverridePermission
      ? `الفترة الضريبية (${lockingPeriod.periodCode}: ${lockingPeriod.startDate} إلى ${lockingPeriod.endDate}) مقفلة لعملة (${lockingPeriod.currencyScope}). لإجراء (${params.operationLabelAr}) ضمن فترة مقفلة يلزم توثيق سبب استثناء أعلى صلاحية.`
      : `مرفوض: الفترة الضريبية (${lockingPeriod.periodCode}: ${lockingPeriod.startDate} إلى ${lockingPeriod.endDate}) مقفلة لعملة (${lockingPeriod.currencyScope})، ولا يُسمح بتنفيذ (${params.operationLabelAr}) عليها دون صلاحية استثناء فترة مقفلة.`,
  };
}

function createEmptyTaxPeriodCurrencySummary(currency: CurrencyCode): TaxPeriodCurrencySummary {
  return {
    currency,
    customerInvoicesCount: 0,
    supplierInvoicesCount: 0,
    outputTaxRecognized: 0,
    recoverableInputTaxRecognized: 0,
    nonRecoverableInputTaxRecognized: 0,
    netBrokerVatPosition: 0,
    passThroughObligationsRecognized: 0,
    withholdingTaxRecognized: 0,
    taxAdjustmentsNetDelta: 0,
    taxRemittancesPosted: 0,
    openTaxLiabilityBalance: 0,
    commercialAdjustmentsTotal: 0,
    clientSupplierOffsetsTotal: 0,
  };
}

export function buildTaxPeriodPreviewSummaryPure(params: {
  period: Pick<TaxPeriodRecord, 'id' | 'periodCode' | 'startDate' | 'endDate' | 'currencyScope'>;
  customerInvoices?: CustomerInvoice[];
  supplierInvoices?: SupplierInvoice[];
  taxAdjustments?: TaxAdjustmentRecord[];
  taxLiabilityEntries?: TaxLiabilityEntry[];
  taxRemittances?: TaxRemittanceRecord[];
  commercialAdjustments?: CommercialAdjustmentRecord[];
  clientSupplierOffsets?: ClientSupplierOffsetRecord[];
  nowIso?: string;
}): TaxPeriodSummarySnapshot {
  const { period, nowIso = new Date().toISOString() } = params;
  const inWindow = (d: string) => d >= period.startDate && d <= period.endDate;
  const inScope = (cur: CurrencyCode) => period.currencyScope === 'BOTH' || period.currencyScope === cur;

  const byCurrency: Record<CurrencyCode, TaxPeriodCurrencySummary> = {
    SAR: createEmptyTaxPeriodCurrencySummary('SAR'),
    MAD: createEmptyTaxPeriodCurrencySummary('MAD'),
  };

  let openDraftInvoicesCount = 0;
  for (const inv of params.customerInvoices ?? []) {
    if (!inWindow(inv.issueDate) || !inScope(inv.currency)) continue;
    if (inv.status === 'DRAFT') {
      openDraftInvoicesCount += 1;
      continue;
    }
    if (inv.status === 'VOID') continue;
    byCurrency[inv.currency].customerInvoicesCount += 1;
  }
  for (const sinv of params.supplierInvoices ?? []) {
    if (!inWindow(sinv.issueDate) || !inScope(sinv.currency)) continue;
    if (sinv.status === 'DRAFT') {
      openDraftInvoicesCount += 1;
      continue;
    }
    if (sinv.status === 'VOID') continue;
    byCurrency[sinv.currency].supplierInvoicesCount += 1;
  }

  for (const entry of params.taxLiabilityEntries ?? []) {
    if (!inWindow(entry.recognitionDate) || !inScope(entry.currency)) continue;
    const b = byCurrency[entry.currency];
    const signedCents = toTaxCents(entry.signedImpactAmount);
    if (entry.category === 'OUTPUT_TAX') {
      b.outputTaxRecognized = fromTaxCents(toTaxCents(b.outputTaxRecognized) + signedCents);
    } else if (entry.category === 'RECOVERABLE_INPUT_TAX') {
      b.recoverableInputTaxRecognized = fromTaxCents(toTaxCents(b.recoverableInputTaxRecognized) + signedCents);
    } else if (entry.category === 'NON_RECOVERABLE_INPUT_TAX') {
      b.nonRecoverableInputTaxRecognized = fromTaxCents(toTaxCents(b.nonRecoverableInputTaxRecognized) + signedCents);
    } else if (isPassThroughLiabilityCategory(entry.category)) {
      b.passThroughObligationsRecognized = fromTaxCents(toTaxCents(b.passThroughObligationsRecognized) + signedCents);
    } else if (entry.category === 'WITHHOLDING_TAX_PAYABLE') {
      b.withholdingTaxRecognized = fromTaxCents(toTaxCents(b.withholdingTaxRecognized) + signedCents);
    }
    if (entry.isRemittableObligation && entry.entryKind !== 'REVERSAL' && toTaxCents(entry.remainingAmount) > 0) {
      b.openTaxLiabilityBalance = fromTaxCents(
        toTaxCents(b.openTaxLiabilityBalance) + toTaxCents(entry.remainingAmount)
      );
    }
  }

  for (const cur of ['SAR', 'MAD'] as CurrencyCode[]) {
    const b = byCurrency[cur];
    b.netBrokerVatPosition = fromTaxCents(
      toTaxCents(b.outputTaxRecognized) - toTaxCents(b.recoverableInputTaxRecognized)
    );
  }

  for (const adj of params.taxAdjustments ?? []) {
    if (adj.status !== 'ACTIVE') continue;
    const dateIso = adj.createdAt.slice(0, 10);
    if (!inWindow(dateIso) || !inScope(adj.currency)) continue;
    byCurrency[adj.currency].taxAdjustmentsNetDelta = fromTaxCents(
      toTaxCents(byCurrency[adj.currency].taxAdjustmentsNetDelta) + toTaxCents(adj.taxDeltaAmount)
    );
  }

  for (const rem of params.taxRemittances ?? []) {
    if (rem.status !== 'POSTED') continue;
    if (!inWindow(rem.remittanceDate) || !inScope(rem.currency)) continue;
    byCurrency[rem.currency].taxRemittancesPosted = fromTaxCents(
      toTaxCents(byCurrency[rem.currency].taxRemittancesPosted) + toTaxCents(rem.totalAmount)
    );
  }

  let pendingApprovalAdjustmentsCount = 0;
  for (const cadj of params.commercialAdjustments ?? []) {
    if (!inWindow(cadj.effectiveDate) || !inScope(cadj.currency)) continue;
    if (cadj.approvalStatus === 'PENDING_APPROVAL') {
      pendingApprovalAdjustmentsCount += 1;
      continue;
    }
    if (cadj.approvalStatus !== 'POSTED') continue;
    byCurrency[cadj.currency].commercialAdjustmentsTotal = fromTaxCents(
      toTaxCents(byCurrency[cadj.currency].commercialAdjustmentsTotal) + toTaxCents(cadj.amount)
    );
  }

  for (const off of params.clientSupplierOffsets ?? []) {
    if (!inWindow(off.offsetDate) || !inScope(off.currency)) continue;
    if (off.status === 'PENDING_APPROVAL') {
      pendingApprovalAdjustmentsCount += 1;
      continue;
    }
    if (off.status !== 'POSTED') continue;
    byCurrency[off.currency].clientSupplierOffsetsTotal = fromTaxCents(
      toTaxCents(byCurrency[off.currency].clientSupplierOffsetsTotal) + toTaxCents(off.amount)
    );
  }

  const warningsAr: string[] = [];
  if (openDraftInvoicesCount > 0) {
    warningsAr.push(`يوجد (${openDraftInvoicesCount}) فاتورة مسودة داخل نطاق الفترة الضريبية.`);
  }
  if (pendingApprovalAdjustmentsCount > 0) {
    warningsAr.push(`يوجد (${pendingApprovalAdjustmentsCount}) تسوية/مقاصة معلّقة الاعتماد داخل نطاق الفترة.`);
  }
  const openSar = byCurrency.SAR.openTaxLiabilityBalance;
  const openMad = byCurrency.MAD.openTaxLiabilityBalance;
  if (openSar > 0 || openMad > 0) {
    warningsAr.push(`لا تزال هناك التزامات ضريبية مفتوحة غير مسوّاة (SAR: ${openSar} | MAD: ${openMad}).`);
  }

  return {
    generatedAt: nowIso,
    periodId: period.id,
    periodCode: period.periodCode,
    startDate: period.startDate,
    endDate: period.endDate,
    currencyScope: period.currencyScope,
    byCurrency,
    openDraftInvoicesCount,
    pendingApprovalAdjustmentsCount,
    warningsAr,
  };
}

function createEmptyTaxGovernanceCurrencySummary(currency: CurrencyCode): TaxGovernanceCurrencySummary {
  return {
    currency,
    outputTaxLiabilityRecorded: 0,
    outputTaxLiabilitySettled: 0,
    outputTaxLiabilityOpen: 0,
    recoverableInputTaxRecorded: 0,
    nonRecoverableInputTaxRecorded: 0,
    netBrokerTaxPayablePosition: 0,
    passThroughLiabilityRecorded: 0,
    passThroughLiabilitySettled: 0,
    passThroughLiabilityOpen: 0,
    withholdingTaxPayableRecorded: 0,
    withholdingTaxPayableSettled: 0,
    withholdingTaxPayableOpen: 0,
    remittancesPostedTotal: 0,
    remittancesReversedTotal: 0,
    commercialAdjustmentsPostedTotal: 0,
    debtWriteOffsPostedTotal: 0,
    clientSupplierOffsetsPostedTotal: 0,
  };
}

export function buildTaxGovernanceCurrencySummaryPure(params: {
  taxLiabilityEntries?: TaxLiabilityEntry[];
  taxRemittances?: TaxRemittanceRecord[];
  commercialAdjustments?: CommercialAdjustmentRecord[];
  clientSupplierOffsets?: ClientSupplierOffsetRecord[];
}): Record<CurrencyCode, TaxGovernanceCurrencySummary> {
  const result: Record<CurrencyCode, TaxGovernanceCurrencySummary> = {
    SAR: createEmptyTaxGovernanceCurrencySummary('SAR'),
    MAD: createEmptyTaxGovernanceCurrencySummary('MAD'),
  };

  for (const entry of params.taxLiabilityEntries ?? []) {
    const cur: CurrencyCode = entry.currency === 'MAD' ? 'MAD' : 'SAR';
    const b = result[cur];
    const signedC = toTaxCents(entry.signedImpactAmount);
    const settledC = entry.entryKind === 'REVERSAL' ? 0 : toTaxCents(entry.settledAmount);
    const remC = entry.entryKind === 'REVERSAL' ? 0 : toTaxCents(entry.remainingAmount);

    if (entry.category === 'OUTPUT_TAX') {
      b.outputTaxLiabilityRecorded = fromTaxCents(toTaxCents(b.outputTaxLiabilityRecorded) + signedC);
      b.outputTaxLiabilitySettled = fromTaxCents(toTaxCents(b.outputTaxLiabilitySettled) + settledC);
      b.outputTaxLiabilityOpen = fromTaxCents(toTaxCents(b.outputTaxLiabilityOpen) + remC);
    } else if (entry.category === 'RECOVERABLE_INPUT_TAX') {
      b.recoverableInputTaxRecorded = fromTaxCents(toTaxCents(b.recoverableInputTaxRecorded) + signedC);
    } else if (entry.category === 'NON_RECOVERABLE_INPUT_TAX') {
      b.nonRecoverableInputTaxRecorded = fromTaxCents(toTaxCents(b.nonRecoverableInputTaxRecorded) + signedC);
    } else if (isPassThroughLiabilityCategory(entry.category)) {
      b.passThroughLiabilityRecorded = fromTaxCents(toTaxCents(b.passThroughLiabilityRecorded) + signedC);
      b.passThroughLiabilitySettled = fromTaxCents(toTaxCents(b.passThroughLiabilitySettled) + settledC);
      b.passThroughLiabilityOpen = fromTaxCents(toTaxCents(b.passThroughLiabilityOpen) + remC);
    } else if (entry.category === 'WITHHOLDING_TAX_PAYABLE') {
      b.withholdingTaxPayableRecorded = fromTaxCents(toTaxCents(b.withholdingTaxPayableRecorded) + signedC);
      b.withholdingTaxPayableSettled = fromTaxCents(toTaxCents(b.withholdingTaxPayableSettled) + settledC);
      b.withholdingTaxPayableOpen = fromTaxCents(toTaxCents(b.withholdingTaxPayableOpen) + remC);
    }
  }

  for (const cur of ['SAR', 'MAD'] as CurrencyCode[]) {
    const b = result[cur];
    b.netBrokerTaxPayablePosition = fromTaxCents(
      toTaxCents(b.outputTaxLiabilityRecorded) - toTaxCents(b.recoverableInputTaxRecorded)
    );
  }

  for (const rem of params.taxRemittances ?? []) {
    const cur: CurrencyCode = rem.currency === 'MAD' ? 'MAD' : 'SAR';
    const b = result[cur];
    if (rem.status === 'POSTED') {
      b.remittancesPostedTotal = fromTaxCents(toTaxCents(b.remittancesPostedTotal) + toTaxCents(rem.totalAmount));
    } else if (rem.status === 'REVERSED') {
      b.remittancesReversedTotal = fromTaxCents(toTaxCents(b.remittancesReversedTotal) + toTaxCents(rem.totalAmount));
    }
  }

  for (const cadj of params.commercialAdjustments ?? []) {
    if (cadj.approvalStatus !== 'POSTED') continue;
    const cur: CurrencyCode = cadj.currency === 'MAD' ? 'MAD' : 'SAR';
    const b = result[cur];
    if (cadj.adjustmentCategory === 'BAD_DEBT_WRITE_OFF' || cadj.adjustmentCategory === 'SMALL_BALANCE_WRITE_OFF') {
      b.debtWriteOffsPostedTotal = fromTaxCents(toTaxCents(b.debtWriteOffsPostedTotal) + toTaxCents(cadj.amount));
    } else {
      b.commercialAdjustmentsPostedTotal = fromTaxCents(
        toTaxCents(b.commercialAdjustmentsPostedTotal) + toTaxCents(cadj.amount)
      );
    }
  }

  for (const off of params.clientSupplierOffsets ?? []) {
    if (off.status !== 'POSTED') continue;
    const cur: CurrencyCode = off.currency === 'MAD' ? 'MAD' : 'SAR';
    result[cur].clientSupplierOffsetsPostedTotal = fromTaxCents(
      toTaxCents(result[cur].clientSupplierOffsetsPostedTotal) + toTaxCents(off.amount)
    );
  }

  return result;
}

export function getTaxGovernanceUserCapabilitiesPure(params: {
  users?: User[];
  roles?: Role[];
  activeUserId?: string | null;
}): TaxGovernanceUserCapabilities {
  const users = params.users ?? [];
  const roles = params.roles ?? [];
  const activeUser =
    users.find((u) => u.id === params.activeUserId && u.isActive) ??
    users.find((u) => u.isActive) ??
    users[0];
  const role = roles.find((r) => r.id === activeUser?.roleId);
  const perms = new Set(role?.permissions ?? []);
  const isAll = perms.has('ALL_MODULES');
  const hasAny = (codes: string[]) => isAll || codes.some((c) => perms.has(c));

  return {
    activeUserId: activeUser?.id ?? 'USR-01',
    activeUserName: activeUser?.fullName ?? 'المستخدم الحالي',
    canViewTaxCenter: hasAny([
      'VIEW_DASHBOARD',
      'MANAGE_FINANCE',
      'APPROVE_FINANCE',
      'VIEW_STATEMENTS',
      'TAX_LIABILITY_VIEW',
      'COMMISSION_VIEW',
    ]),
    canManageTaxRules: hasAny(['TAX_RULES_MANAGE', 'INVOICE_SETTINGS_MANAGE', 'MANAGE_SETTINGS', 'APPROVE_FINANCE']),
    canRecordTaxLiability: hasAny(['TAX_LIABILITY_RECORD', 'MANAGE_FINANCE', 'APPROVE_FINANCE']),
    canReverseTaxLiability: hasAny(['TAX_LIABILITY_REVERSE', 'APPROVE_FINANCE']),
    canCreateTaxRemittance: hasAny(['TAX_REMITTANCE_CREATE', 'MANAGE_FINANCE', 'APPROVE_FINANCE']),
    canReverseTaxRemittance: hasAny(['TAX_REMITTANCE_REVERSE', 'APPROVE_FINANCE']),
    canRequestCommercialAdjustment: hasAny(['COMMERCIAL_ADJUSTMENT_CREATE', 'MANAGE_FINANCE', 'APPROVE_FINANCE']),
    canApproveDebtWriteOff: hasAny(['DEBT_WRITEOFF_APPROVE', 'APPROVE_FINANCE']),
    canManagePartyRelationships: hasAny(['PARTY_RELATIONSHIP_MANAGE', 'APPROVE_FINANCE']),
    canRequestPartyOffset: hasAny(['PARTY_OFFSET_REQUEST', 'MANAGE_FINANCE', 'APPROVE_FINANCE']),
    canApprovePartyOffset: hasAny(['PARTY_OFFSET_APPROVE', 'APPROVE_FINANCE']),
    canManageWithholdingTax: hasAny(['WITHHOLDING_TAX_MANAGE', 'MANAGE_FINANCE', 'APPROVE_FINANCE']),
    canLockTaxPeriod: hasAny(['TAX_PERIOD_LOCK', 'APPROVE_FINANCE']),
    canReopenTaxPeriod: hasAny(['TAX_PERIOD_REOPEN']),
    canOverrideLockedPeriod: hasAny(['TAX_PERIOD_OVERRIDE_POST']),
    canExportTaxReports: hasAny(['EXPORT_REPORTS', 'MANAGE_FINANCE', 'APPROVE_FINANCE', 'TAX_LIABILITY_VIEW']),
  };
}

function createEmptyTaxAnalyticsCurrencyReport(currency: CurrencyCode): TaxAnalyticsCurrencyReport {
  return {
    currency,
    customerInvoicesCount: 0,
    supplierInvoicesCount: 0,
    outputTaxOriginal: 0,
    outputTaxAdjustmentsDelta: 0,
    outputTaxReversalsDelta: 0,
    outputTaxNet: 0,
    recoverableInputTaxOriginal: 0,
    recoverableInputTaxAdjustmentsDelta: 0,
    recoverableInputTaxNet: 0,
    nonRecoverableInputTaxOriginal: 0,
    nonRecoverableInputTaxAdjustmentsDelta: 0,
    nonRecoverableInputTaxNet: 0,
    netVatPosition: 0,
    passThroughGovernmentTotal: 0,
    passThroughSupplierTotal: 0,
    passThroughOtherTotal: 0,
    passThroughGrandTotal: 0,
    brokerFeeRevenueTotal: 0,
    liabilitiesRecognizedTotal: 0,
    liabilitiesSettledTotal: 0,
    liabilitiesReversedTotal: 0,
    liabilitiesOutstandingOpenTotal: 0,
    remittancesPostedTotal: 0,
    remittancesReversedTotal: 0,
    remittancesNetTotal: 0,
    withholdingRecordedTotal: 0,
    withholdingReversedTotal: 0,
    withholdingNetTotal: 0,
    commercialAdjustmentsTotal: 0,
    debtWriteOffsTotal: 0,
    clientSupplierOffsetsTotal: 0,
    taxAdjustmentsCount: 0,
    taxAdjustmentsNetDelta: 0,
    periodReconciliationSummary: {
      ledgerOutputNet: 0,
      invoicesOutputNet: 0,
      unrecognizedInvoiceOutputTaxDelta: 0,
      ledgerRecoverableInputNet: 0,
      invoicesRecoverableInputNet: 0,
      unrecognizedInvoiceInputTaxDelta: 0,
      openOutputAndPassThroughBalance: 0,
    },
    periodBreakdownRows: [],
    drilldownIds: {
      customerInvoiceIds: [],
      supplierInvoiceIds: [],
      liabilityEntryIds: [],
      openLiabilityEntryIds: [],
      remittanceIds: [],
      withholdingRecordIds: [],
      taxAdjustmentIds: [],
      commercialAdjustmentIds: [],
      offsetIds: [],
    },
  };
}

export function buildTaxAnalyticsReportPure(params: {
  customerInvoices?: CustomerInvoice[];
  supplierInvoices?: SupplierInvoice[];
  taxAdjustments?: TaxAdjustmentRecord[];
  taxLiabilityEntries?: TaxLiabilityEntry[];
  taxRemittances?: TaxRemittanceRecord[];
  commercialAdjustments?: CommercialAdjustmentRecord[];
  clientSupplierOffsets?: ClientSupplierOffsetRecord[];
  withholdingTaxRecords?: WithholdingTaxRecord[];
  taxPeriods?: TaxPeriodRecord[];
  filters?: {
    startDate?: string;
    endDate?: string;
    periodId?: string;
    category?: string;
    status?: string;
    currency?: 'ALL' | CurrencyCode;
  };
  nowIso?: string;
}): TaxAnalyticsReportResult {
  const filters = params.filters ?? {};
  const selectedPeriod = filters.periodId && filters.periodId !== 'ALL'
    ? (params.taxPeriods ?? []).find((p) => p.id === filters.periodId) ?? null
    : null;

  const effectiveStart = (filters.startDate || selectedPeriod?.startDate || '').trim();
  const effectiveEnd = (filters.endDate || selectedPeriod?.endDate || '').trim();
  const categoryFilter = (filters.category || 'ALL').trim();
  const statusFilter = (filters.status || 'ALL').trim();
  const currencyFilter: 'ALL' | CurrencyCode =
    filters.currency === 'SAR' || filters.currency === 'MAD' ? filters.currency : 'ALL';

  const inDateRange = (dateStr?: string | null): boolean => {
    const d = (dateStr || '').slice(0, 10);
    if (!d) return !effectiveStart && !effectiveEnd;
    if (effectiveStart && d < effectiveStart) return false;
    if (effectiveEnd && d > effectiveEnd) return false;
    return true;
  };

  const currencyAllowed = (c: CurrencyCode): boolean =>
    currencyFilter === 'ALL' || c === currencyFilter;

  const byCurrency: Record<CurrencyCode, TaxAnalyticsCurrencyReport> = {
    SAR: createEmptyTaxAnalyticsCurrencyReport('SAR'),
    MAD: createEmptyTaxAnalyticsCurrencyReport('MAD'),
  };

  const monthlyMap: Record<CurrencyCode, Map<string, TaxAnalyticsPeriodBreakdownRow>> = {
    SAR: new Map(),
    MAD: new Map(),
  };

  const getMonthBucket = (cur: CurrencyCode, dateStr: string): TaxAnalyticsPeriodBreakdownRow => {
    const key = /^\d{4}-\d{2}/.test(dateStr) ? dateStr.slice(0, 7) : 'UNKNOWN';
    let row = monthlyMap[cur].get(key);
    if (!row) {
      row = {
        periodKey: key,
        periodLabelAr: key === 'UNKNOWN' ? 'بدون تاريخ' : key,
        currency: cur,
        outputTaxTotal: 0,
        recoverableInputTaxTotal: 0,
        nonRecoverableInputTaxTotal: 0,
        netTaxPosition: 0,
        passThroughTotal: 0,
        brokerFeeRevenueTotal: 0,
        withholdingTaxTotal: 0,
        taxAdjustmentsNetDelta: 0,
        remittancesPostedTotal: 0,
        openLiabilityBalance: 0,
      };
      monthlyMap[cur].set(key, row);
    }
    return row;
  };

  // 1. Customer Invoices (Output Tax, Broker Fees, Pass-Through)
  for (const inv of params.customerInvoices ?? []) {
    if (inv.status === 'VOID' || inv.status === 'DRAFT') continue;
    const cur: CurrencyCode = inv.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(inv.issueDate)) continue;
    const rep = byCurrency[cur];
    rep.customerInvoicesCount += 1;
    rep.drilldownIds.customerInvoiceIds.push(inv.id);

    const earliestOrigSnap =
      [...(inv.adjustments ?? [])]
        .reverse()
        .find((a) => Boolean(a.originalTaxSnapshot))
        ?.originalTaxSnapshot ?? null;
    const baseSnap = earliestOrigSnap ?? inv.taxSummarySnapshot;

    const outOrigC = toTaxCents(
      earliestOrigSnap ? earliestOrigSnap.outputTaxAmount ?? 0 : (inv.outputTaxAmount ?? baseSnap?.outputTaxAmount ?? 0)
    );
    const brokerC = toTaxCents(
      earliestOrigSnap ? earliestOrigSnap.brokerFeeRevenueAmount ?? 0 : (inv.brokerFeeRevenueAmount ?? baseSnap?.brokerFeeRevenueAmount ?? 0)
    );
    const govPtC = toTaxCents(baseSnap?.governmentPassThroughAmount ?? 0);
    const supPtC = toTaxCents(baseSnap?.supplierPassThroughAmount ?? 0);
    const otherPtC = toTaxCents(baseSnap?.otherPassThroughAmount ?? 0);
    const ptFallbackC = toTaxCents(
      earliestOrigSnap
        ? earliestOrigSnap.passThroughTaxesAndFeesAmount ?? 0
        : (inv.passThroughTaxesAndFeesAmount ?? baseSnap?.passThroughTaxesAndFeesAmount ?? 0)
    );
    const ptSumPartsC = govPtC + supPtC + otherPtC;

    rep.outputTaxOriginal = fromTaxCents(toTaxCents(rep.outputTaxOriginal) + outOrigC);
    rep.brokerFeeRevenueTotal = fromTaxCents(toTaxCents(rep.brokerFeeRevenueTotal) + brokerC);
    if (ptSumPartsC > 0) {
      rep.passThroughGovernmentTotal = fromTaxCents(toTaxCents(rep.passThroughGovernmentTotal) + govPtC);
      rep.passThroughSupplierTotal = fromTaxCents(toTaxCents(rep.passThroughSupplierTotal) + supPtC);
      rep.passThroughOtherTotal = fromTaxCents(toTaxCents(rep.passThroughOtherTotal) + otherPtC);
    } else if (ptFallbackC > 0) {
      rep.passThroughOtherTotal = fromTaxCents(toTaxCents(rep.passThroughOtherTotal) + ptFallbackC);
    }

    const m = getMonthBucket(cur, inv.issueDate);
    m.outputTaxTotal = fromTaxCents(toTaxCents(m.outputTaxTotal) + outOrigC);
    m.brokerFeeRevenueTotal = fromTaxCents(toTaxCents(m.brokerFeeRevenueTotal) + brokerC);
    m.passThroughTotal = fromTaxCents(toTaxCents(m.passThroughTotal) + (ptSumPartsC > 0 ? ptSumPartsC : ptFallbackC));
  }

  // 2. Supplier Invoices (Recoverable & Non-Recoverable Input Tax)
  for (const sinv of params.supplierInvoices ?? []) {
    if (sinv.status === 'VOID' || sinv.status === 'DRAFT') continue;
    const cur: CurrencyCode = sinv.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(sinv.issueDate)) continue;
    const rep = byCurrency[cur];
    rep.supplierInvoicesCount += 1;
    rep.drilldownIds.supplierInvoiceIds.push(sinv.id);

    const earliestOrigSnap =
      [...(sinv.adjustments ?? [])]
        .reverse()
        .find((a) => Boolean(a.originalTaxSnapshot))
        ?.originalTaxSnapshot ?? null;
    const recC = toTaxCents(
      earliestOrigSnap
        ? earliestOrigSnap.recoverableInputTaxAmount ?? 0
        : (sinv.recoverableInputTaxAmount ?? sinv.taxSummarySnapshot?.recoverableInputTaxAmount ?? 0)
    );
    const nonRecC = toTaxCents(
      earliestOrigSnap
        ? earliestOrigSnap.nonRecoverableInputTaxAmount ?? 0
        : (sinv.nonRecoverableInputTaxAmount ?? sinv.taxSummarySnapshot?.nonRecoverableInputTaxAmount ?? 0)
    );
    rep.recoverableInputTaxOriginal = fromTaxCents(toTaxCents(rep.recoverableInputTaxOriginal) + recC);
    rep.nonRecoverableInputTaxOriginal = fromTaxCents(toTaxCents(rep.nonRecoverableInputTaxOriginal) + nonRecC);

    const m = getMonthBucket(cur, sinv.issueDate);
    m.recoverableInputTaxTotal = fromTaxCents(toTaxCents(m.recoverableInputTaxTotal) + recC);
    m.nonRecoverableInputTaxTotal = fromTaxCents(toTaxCents(m.nonRecoverableInputTaxTotal) + nonRecC);
  }

  // 3. Tax Adjustments (Credit/Debit notes, Cancellation/Waiver, Commercial Explicit Tax Deltas)
  for (const adj of params.taxAdjustments ?? []) {
    if (adj.status === 'SUPERSEDED') continue;
    const cur: CurrencyCode = adj.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(adj.createdAt)) continue;
    const rep = byCurrency[cur];
    rep.taxAdjustmentsCount += 1;
    rep.drilldownIds.taxAdjustmentIds.push(adj.id);

    const outDeltaC = toTaxCents(adj.outputTaxDeltaAmount ?? (adj.partyType === 'CUSTOMER' ? adj.taxDeltaAmount - adj.passThroughTaxDeltaAmount : 0));
    const recInDeltaC = toTaxCents(adj.recoverableInputTaxDeltaAmount ?? 0);
    const nonRecInDeltaC = toTaxCents(adj.nonRecoverableInputTaxDeltaAmount ?? 0);
    const ptDeltaC = toTaxCents(adj.passThroughTaxDeltaAmount);
    const totalAdjDeltaC = toTaxCents(adj.taxDeltaAmount);

    rep.outputTaxAdjustmentsDelta = fromTaxCents(toTaxCents(rep.outputTaxAdjustmentsDelta) + outDeltaC);
    rep.recoverableInputTaxAdjustmentsDelta = fromTaxCents(toTaxCents(rep.recoverableInputTaxAdjustmentsDelta) + recInDeltaC);
    rep.nonRecoverableInputTaxAdjustmentsDelta = fromTaxCents(toTaxCents(rep.nonRecoverableInputTaxAdjustmentsDelta) + nonRecInDeltaC);
    rep.passThroughOtherTotal = fromTaxCents(toTaxCents(rep.passThroughOtherTotal) + ptDeltaC);
    rep.taxAdjustmentsNetDelta = fromTaxCents(toTaxCents(rep.taxAdjustmentsNetDelta) + totalAdjDeltaC);

    const m = getMonthBucket(cur, adj.createdAt);
    m.taxAdjustmentsNetDelta = fromTaxCents(toTaxCents(m.taxAdjustmentsNetDelta) + totalAdjDeltaC);
    m.outputTaxTotal = fromTaxCents(toTaxCents(m.outputTaxTotal) + outDeltaC);
    m.recoverableInputTaxTotal = fromTaxCents(toTaxCents(m.recoverableInputTaxTotal) + recInDeltaC);
    m.nonRecoverableInputTaxTotal = fromTaxCents(toTaxCents(m.nonRecoverableInputTaxTotal) + nonRecInDeltaC);
  }

  // 4. Tax Liability Ledger
  for (const entry of params.taxLiabilityEntries ?? []) {
    const cur: CurrencyCode = entry.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(entry.recognitionDate)) continue;
    if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) continue;
    if (statusFilter !== 'ALL' && entry.status !== statusFilter) continue;

    const rep = byCurrency[cur];
    rep.drilldownIds.liabilityEntryIds.push(entry.id);
    const signedC = toTaxCents(entry.signedImpactAmount);

    if (entry.entryKind === 'REVERSAL') {
      rep.liabilitiesReversedTotal = fromTaxCents(toTaxCents(rep.liabilitiesReversedTotal) + Math.abs(signedC));
      if (entry.category === 'OUTPUT_TAX') {
        rep.outputTaxReversalsDelta = fromTaxCents(toTaxCents(rep.outputTaxReversalsDelta) + signedC);
      }
    } else {
      rep.liabilitiesRecognizedTotal = fromTaxCents(toTaxCents(rep.liabilitiesRecognizedTotal) + toTaxCents(entry.originalAmount));
      rep.liabilitiesSettledTotal = fromTaxCents(toTaxCents(rep.liabilitiesSettledTotal) + toTaxCents(entry.settledAmount));
      const remC = toTaxCents(entry.remainingAmount);
      if (remC > 0 && entry.status !== 'REVERSED') {
        rep.liabilitiesOutstandingOpenTotal = fromTaxCents(toTaxCents(rep.liabilitiesOutstandingOpenTotal) + remC);
        rep.drilldownIds.openLiabilityEntryIds.push(entry.id);
        if (entry.category === 'OUTPUT_TAX' || isPassThroughLiabilityCategory(entry.category)) {
          rep.periodReconciliationSummary.openOutputAndPassThroughBalance = fromTaxCents(
            toTaxCents(rep.periodReconciliationSummary.openOutputAndPassThroughBalance) + remC
          );
        }
        const m = getMonthBucket(cur, entry.recognitionDate);
        m.openLiabilityBalance = fromTaxCents(toTaxCents(m.openLiabilityBalance) + remC);
      }
    }

    if (entry.category === 'OUTPUT_TAX') {
      rep.periodReconciliationSummary.ledgerOutputNet = fromTaxCents(
        toTaxCents(rep.periodReconciliationSummary.ledgerOutputNet) + signedC
      );
    } else if (entry.category === 'RECOVERABLE_INPUT_TAX') {
      rep.periodReconciliationSummary.ledgerRecoverableInputNet = fromTaxCents(
        toTaxCents(rep.periodReconciliationSummary.ledgerRecoverableInputNet) + signedC
      );
    }
  }

  // 5. Tax Remittances
  for (const rem of params.taxRemittances ?? []) {
    const cur: CurrencyCode = rem.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(rem.remittanceDate)) continue;
    if (statusFilter !== 'ALL' && rem.status !== statusFilter) continue;

    const rep = byCurrency[cur];
    rep.drilldownIds.remittanceIds.push(rem.id);
    const amtC = toTaxCents(rem.totalAmount);
    if (rem.status === 'POSTED') {
      rep.remittancesPostedTotal = fromTaxCents(toTaxCents(rep.remittancesPostedTotal) + amtC);
      const m = getMonthBucket(cur, rem.remittanceDate);
      m.remittancesPostedTotal = fromTaxCents(toTaxCents(m.remittancesPostedTotal) + amtC);
    } else if (rem.status === 'REVERSED') {
      rep.remittancesReversedTotal = fromTaxCents(toTaxCents(rep.remittancesReversedTotal) + amtC);
    }
  }

  // 6. Withholding Tax
  for (const wht of params.withholdingTaxRecords ?? []) {
    const cur: CurrencyCode = wht.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(wht.effectiveDate)) continue;
    const rep = byCurrency[cur];
    rep.drilldownIds.withholdingRecordIds.push(wht.id);
    const amtC = toTaxCents(wht.withheldAmount);
    if (wht.status === 'REVERSED') {
      rep.withholdingReversedTotal = fromTaxCents(toTaxCents(rep.withholdingReversedTotal) + amtC);
    } else {
      rep.withholdingRecordedTotal = fromTaxCents(toTaxCents(rep.withholdingRecordedTotal) + amtC);
      const m = getMonthBucket(cur, wht.effectiveDate);
      m.withholdingTaxTotal = fromTaxCents(toTaxCents(m.withholdingTaxTotal) + amtC);
    }
  }

  // 7. Commercial Adjustments & Write-offs + Client/Supplier Offsets
  for (const cadj of params.commercialAdjustments ?? []) {
    if (cadj.approvalStatus !== 'POSTED') continue;
    const cur: CurrencyCode = cadj.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(cadj.effectiveDate)) continue;
    const rep = byCurrency[cur];
    rep.drilldownIds.commercialAdjustmentIds.push(cadj.id);
    if (
      cadj.adjustmentCategory === 'BAD_DEBT_WRITE_OFF' ||
      cadj.adjustmentCategory === 'SMALL_BALANCE_WRITE_OFF'
    ) {
      rep.debtWriteOffsTotal = fromTaxCents(toTaxCents(rep.debtWriteOffsTotal) + toTaxCents(cadj.amount));
    } else {
      rep.commercialAdjustmentsTotal = fromTaxCents(
        toTaxCents(rep.commercialAdjustmentsTotal) + toTaxCents(cadj.amount)
      );
    }
  }

  for (const off of params.clientSupplierOffsets ?? []) {
    if (off.status !== 'POSTED') continue;
    const cur: CurrencyCode = off.currency === 'MAD' ? 'MAD' : 'SAR';
    if (!currencyAllowed(cur) || !inDateRange(off.offsetDate)) continue;
    const rep = byCurrency[cur];
    rep.drilldownIds.offsetIds.push(off.id);
    rep.clientSupplierOffsetsTotal = fromTaxCents(
      toTaxCents(rep.clientSupplierOffsetsTotal) + toTaxCents(off.amount)
    );
  }

  // Finalize net calculations per currency (NEVER combine SAR and MAD!)
  for (const cur of ['SAR', 'MAD'] as CurrencyCode[]) {
    const rep = byCurrency[cur];
    rep.outputTaxNet = fromTaxCents(
      toTaxCents(rep.outputTaxOriginal) +
        toTaxCents(rep.outputTaxAdjustmentsDelta) +
        toTaxCents(rep.outputTaxReversalsDelta)
    );
    rep.recoverableInputTaxNet = fromTaxCents(
      toTaxCents(rep.recoverableInputTaxOriginal) + toTaxCents(rep.recoverableInputTaxAdjustmentsDelta)
    );
    rep.nonRecoverableInputTaxNet = fromTaxCents(
      toTaxCents(rep.nonRecoverableInputTaxOriginal) + toTaxCents(rep.nonRecoverableInputTaxAdjustmentsDelta)
    );
    rep.netVatPosition = fromTaxCents(
      toTaxCents(rep.outputTaxNet) - toTaxCents(rep.recoverableInputTaxNet)
    );
    rep.passThroughGrandTotal = fromTaxCents(
      toTaxCents(rep.passThroughGovernmentTotal) +
        toTaxCents(rep.passThroughSupplierTotal) +
        toTaxCents(rep.passThroughOtherTotal)
    );
    rep.remittancesNetTotal = fromTaxCents(
      toTaxCents(rep.remittancesPostedTotal) - toTaxCents(rep.remittancesReversedTotal)
    );
    rep.withholdingNetTotal = fromTaxCents(
      toTaxCents(rep.withholdingRecordedTotal) - toTaxCents(rep.withholdingReversedTotal)
    );

    rep.periodReconciliationSummary.invoicesOutputNet = fromTaxCents(
      toTaxCents(rep.outputTaxOriginal) + toTaxCents(rep.outputTaxAdjustmentsDelta)
    );
    rep.periodReconciliationSummary.unrecognizedInvoiceOutputTaxDelta = fromTaxCents(
      toTaxCents(rep.periodReconciliationSummary.invoicesOutputNet) -
        toTaxCents(rep.periodReconciliationSummary.ledgerOutputNet)
    );
    rep.periodReconciliationSummary.invoicesRecoverableInputNet = rep.recoverableInputTaxNet;
    rep.periodReconciliationSummary.unrecognizedInvoiceInputTaxDelta = fromTaxCents(
      toTaxCents(rep.periodReconciliationSummary.invoicesRecoverableInputNet) -
        toTaxCents(rep.periodReconciliationSummary.ledgerRecoverableInputNet)
    );

    const rows = Array.from(monthlyMap[cur].values()).sort((a, b) =>
      b.periodKey.localeCompare(a.periodKey)
    );
    for (const r of rows) {
      r.netTaxPosition = fromTaxCents(
        toTaxCents(r.outputTaxTotal) - toTaxCents(r.recoverableInputTaxTotal)
      );
    }
    rep.periodBreakdownRows = rows;
  }

  return {
    generatedAt: params.nowIso ?? new Date().toISOString(),
    appliedFilters: {
      startDate: effectiveStart,
      endDate: effectiveEnd,
      periodId: filters.periodId || 'ALL',
      category: categoryFilter,
      status: statusFilter,
      currency: currencyFilter,
    },
    byCurrency,
    operationalDisclaimerAr:
      'هذا التقرير مخصص للرقابة التشغيلية والمحاسبية الداخلية على مستوى SAR وMAD بشكل منفصل تماماً، ولا يمثل إقراراً ضريبياً قانونياً معتمداً أمام الجهات الرسمية.',
  };
}



