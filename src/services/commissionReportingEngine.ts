import type {
  CommissionBeneficiaryType,
  CommissionCalculationBasis,
  CommissionClawbackCollectionRecord,
  CommissionClawbackOffsetAllocation,
  CommissionEligibilityTrigger,
  CommissionPartner,
  CommissionPermissionCode,
  CommissionPayout,
  CommissionRecord,
  CommissionRecordStatus,
  CommissionRule,
  CurrencyCode,
  ProfitabilityAfterCommissionsReport,
  Role,
  User,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import {
  calculateProfitabilityAfterCommissionsPure,
  computeCommissionRuleSpecificityScore,
  fromCommissionCents,
  toCommissionCents,
} from './commissionEngine';

// ============================================================================
// LABELS & DISPLAY TAXONOMY (STRICT ARABIC + TECHNICAL STATUS PRESERVED)
// ============================================================================

export const COMMISSION_BENEFICIARY_TYPE_LABELS_AR: Record<CommissionBeneficiaryType, string> = {
  EMPLOYEE: 'موظف مبيعات / حجز',
  TRAVEL_AGENCY: 'وكالة سفر',
  EXTERNAL_PARTNER: 'شريك أو وسيط خارجي',
  SUPPLIER_PARTY: 'طرف مورد',
};

export const COMMISSION_PARTNER_KIND_LABELS_AR: Record<CommissionPartner['partnerKind'], string> = {
  EXTERNAL_BROKER: 'وسيط خارجي',
  MARKETER: 'مسوّق تجاري',
  STRATEGIC_PARTNER: 'شريك استراتيجي',
};

export const COMMISSION_CALCULATION_MODEL_LABELS_AR: Record<CommissionCalculationBasis, string> = {
  PERCENT_OF_SELL: 'نسبة من صافي البيع (PERCENT_OF_SELL)',
  FIXED_PER_BOOKING: 'مبلغ ثابت لكل حجز (FIXED_PER_BOOKING)',
  FIXED_PER_ROOM: 'مبلغ ثابت لكل غرفة (FIXED_PER_ROOM)',
  FIXED_PER_ROOM_NIGHT: 'مبلغ ثابت لكل ليلة فندقية (FIXED_PER_ROOM_NIGHT)',
  PERCENT_OF_GROSS_MARGIN: 'نسبة من هامش الربح الإجمالي (PERCENT_OF_GROSS_MARGIN)',
  CONTRACT_AGREEMENT_RATE: 'نسبة/مبلغ اتفاقية العقد (CONTRACT_AGREEMENT_RATE)',
  CUSTOM_MANUAL: 'مبلغ/نسبة مخصصة موثقة (CUSTOM_MANUAL)',
};

export const COMMISSION_ELIGIBILITY_TRIGGER_LABELS_AR: Record<CommissionEligibilityTrigger, string> = {
  ON_CHECK_OUT_COMPLETED_AND_PAID: 'عند إتمام المغادرة + السداد الكامل للعميل (الافتراضي)',
  ON_BOOKING_CONFIRMED: 'عند تأكيد الحجز نهائياً',
  ON_FULL_CUSTOMER_PAYMENT: 'عند التحصيل الكامل من العميل',
  ON_CHECK_IN: 'عند تسجيل الدخول (Check-in)',
  ON_CHECK_OUT_COMPLETED: 'عند إتمام المغادرة (Check-out)',
  ON_INVOICE_PAID: 'عند سداد فاتورة العميل',
};

export interface CommissionStatusDisplaySpec {
  technicalStatus: CommissionRecordStatus;
  labelAr: string;
  subLabelAr: string;
  badgeClass: string;
  accountingClass: 'FORECAST' | 'PENDING_ACTION' | 'ACCRUED_LIABILITY' | 'SETTLED_CASH' | 'CLAWBACK' | 'TERMINAL';
}

export function getCommissionRecordStatusDisplayPure(
  record: Pick<CommissionRecord, 'status' | 'requiresReapproval'>
): CommissionStatusDisplaySpec {
  if (record.requiresReapproval) {
    return {
      technicalStatus: record.status,
      labelAr: 'تحتاج إلى إعادة اعتماد',
      subLabelAr: `${record.status} · REAPPROVAL_REQUIRED`,
      badgeClass: 'bg-amber-100 text-amber-950 border-amber-300',
      accountingClass: 'PENDING_ACTION',
    };
  }
  switch (record.status) {
    case 'PROJECTED':
      return {
        technicalStatus: 'PROJECTED',
        labelAr: 'متوقعة (غير مستحقة بعد)',
        subLabelAr: 'PROJECTED',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        accountingClass: 'FORECAST',
      };
    case 'ELIGIBLE':
      return {
        technicalStatus: 'ELIGIBLE',
        labelAr: 'مؤهلة — بانتظار الاعتماد',
        subLabelAr: 'ELIGIBLE',
        badgeClass: 'bg-amber-50 text-amber-900 border-amber-300',
        accountingClass: 'PENDING_ACTION',
      };
    case 'APPROVED':
      return {
        technicalStatus: 'APPROVED',
        labelAr: 'معتمدة (مصروف مستحق)',
        subLabelAr: 'APPROVED',
        badgeClass: 'bg-sky-50 text-sky-900 border-sky-300',
        accountingClass: 'ACCRUED_LIABILITY',
      };
    case 'PARTIALLY_PAID':
      return {
        technicalStatus: 'PARTIALLY_PAID',
        labelAr: 'مدفوعة جزئياً',
        subLabelAr: 'PARTIALLY_PAID',
        badgeClass: 'bg-indigo-50 text-indigo-900 border-indigo-300',
        accountingClass: 'ACCRUED_LIABILITY',
      };
    case 'PAID':
      return {
        technicalStatus: 'PAID',
        labelAr: 'مدفوعة بالكامل',
        subLabelAr: 'PAID',
        badgeClass: 'bg-emerald-50 text-emerald-900 border-emerald-300',
        accountingClass: 'SETTLED_CASH',
      };
    case 'CLAWBACK_DUE':
      return {
        technicalStatus: 'CLAWBACK_DUE',
        labelAr: 'استرداد مستحق (Clawback)',
        subLabelAr: 'CLAWBACK_DUE',
        badgeClass: 'bg-rose-100 text-rose-950 border-rose-300',
        accountingClass: 'CLAWBACK',
      };
    case 'CANCELLED':
      return {
        technicalStatus: 'CANCELLED',
        labelAr: 'ملغاة',
        subLabelAr: 'CANCELLED',
        badgeClass: 'bg-slate-100 text-slate-500 border-slate-300',
        accountingClass: 'TERMINAL',
      };
    case 'REVERSED':
      return {
        technicalStatus: 'REVERSED',
        labelAr: 'معكوسة',
        subLabelAr: 'REVERSED',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        accountingClass: 'TERMINAL',
      };
  }
}

// ============================================================================
// RBAC UI CAPABILITIES HELPER (MIRRORS AUTHORITATIVE REPOSITORY RBAC)
// ============================================================================

export interface CommissionUserCapabilities {
  activeUser: User | null;
  activeRole: Role | null;
  canView: boolean;
  canManagePartners: boolean;
  canManageRules: boolean;
  canCreateRecord: boolean;
  canApprove: boolean;
  canReject: boolean;
  canPayout: boolean;
  canReverse: boolean;
  canManageClawback: boolean;
  canOffsetClawback: boolean;
  canArchive: boolean;
  canExportReports: boolean;
}

export function getCommissionUserCapabilitiesPure(snapshot: {
  users: User[];
  roles: Role[];
  activeUserId?: string;
  currentActiveUserId?: string;
}): CommissionUserCapabilities {
  const effectiveUserId = snapshot.activeUserId ?? snapshot.currentActiveUserId;
  const activeUser =
    snapshot.users.find((u) => u.id === effectiveUserId) ?? snapshot.users[0] ?? null;
  const activeRole = activeUser
    ? snapshot.roles.find((r) => r.id === activeUser.roleId) ?? null
    : null;
  const perms = new Set(activeRole?.permissions ?? []);
  const has = (code: CommissionPermissionCode | string) =>
    perms.has('ALL_MODULES') || perms.has(code);

  return {
    activeUser,
    activeRole,
    canView: has('COMMISSION_VIEW') || has('VIEW_STATEMENTS') || has('VIEW_DASHBOARD'),
    canManagePartners: has('COMMISSION_PARTNERS_MANAGE'),
    canManageRules: has('COMMISSION_RULES_MANAGE'),
    canCreateRecord: has('COMMISSION_RECORD_CREATE'),
    canApprove: has('COMMISSION_APPROVE'),
    canReject: has('COMMISSION_REJECT') || has('COMMISSION_APPROVE'),
    canPayout: has('COMMISSION_PAYOUT'),
    canReverse: has('COMMISSION_REVERSE'),
    canManageClawback: has('COMMISSION_CLAWBACK_MANAGE'),
    canOffsetClawback: has('COMMISSION_CLAWBACK_OFFSET'),
    canArchive: has('ARCHIVE_RECORD'),
    canExportReports: has('EXPORT_REPORTS') || has('VIEW_STATEMENTS'),
  };
}

// ============================================================================
// FILTERING & COMMISSION CENTER METRICS (STRICT SAR vs MAD SEPARATION)
// ============================================================================

export interface CommissionFilterCriteria {
  dateFrom?: string;
  dateTo?: string;
  status?: CommissionRecordStatus | 'REAPPROVAL_REQUIRED' | 'ALL';
  beneficiaryType?: CommissionBeneficiaryType | 'ALL';
  beneficiaryId?: string | 'ALL';
  currency?: CurrencyCode | 'ALL';
  searchQuery?: string;
  includeArchived?: boolean;
}

export function filterCommissionRecordsPure(
  records: CommissionRecord[],
  filters: CommissionFilterCriteria
): CommissionRecord[] {
  const q = (filters.searchQuery ?? '').trim().toLowerCase();
  return records.filter((rec) => {
    if (!filters.includeArchived && rec.archivedAt) return false;
    if (filters.currency && filters.currency !== 'ALL' && rec.currency !== filters.currency) {
      return false;
    }
    if (
      filters.beneficiaryType &&
      filters.beneficiaryType !== 'ALL' &&
      rec.beneficiaryType !== filters.beneficiaryType
    ) {
      return false;
    }
    if (filters.beneficiaryId && filters.beneficiaryId !== 'ALL' && rec.beneficiaryId !== filters.beneficiaryId) {
      return false;
    }
    if (filters.status && filters.status !== 'ALL') {
      if (filters.status === 'REAPPROVAL_REQUIRED') {
        if (!rec.requiresReapproval) return false;
      } else if (rec.status !== filters.status) {
        return false;
      }
    }
    const createdDay = (rec.createdAt || '').slice(0, 10);
    if (filters.dateFrom && createdDay && createdDay < filters.dateFrom) return false;
    if (filters.dateTo && createdDay && createdDay > filters.dateTo) return false;
    if (q) {
      const hay = `${rec.commissionNumber} ${rec.reservationNumber} ${rec.beneficiaryName} ${rec.calculationSnapshot.ruleCode ?? ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

export interface CurrencyCommissionMetrics {
  currency: CurrencyCode;
  totalRecordsCount: number;
  projectedAmount: number;
  projectedCount: number;
  eligibleAmount: number;
  eligibleCount: number;
  reapprovalAmount: number;
  reapprovalCount: number;
  approvedUnpaidStatusAmount: number;
  approvedUnpaidStatusCount: number;
  /** Total accrued commission expense (APPROVED + PARTIALLY_PAID + PAID + CLAWBACK_DUE) */
  totalAccruedApprovedExpense: number;
  partiallyPaidEntitledAmount: number;
  partiallyPaidCashOutAmount: number;
  partiallyPaidCount: number;
  paidFullAmount: number;
  paidFullCount: number;
  /** Actual cash paid out across commission records (Cash Flow only, never stacked onto accrued expense) */
  totalPaidCashOutflow: number;
  remainingPayableAmount: number;
  clawbackDueAmount: number;
  clawbackDueCount: number;
  clawbackCollectedCashAmount: number;
  clawbackOffsetSettledAmount: number;
  cancelledOrReversedAmount: number;
  cancelledOrReversedCount: number;
}

function createEmptyCurrencyMetrics(currency: CurrencyCode): CurrencyCommissionMetrics {
  return {
    currency,
    totalRecordsCount: 0,
    projectedAmount: 0,
    projectedCount: 0,
    eligibleAmount: 0,
    eligibleCount: 0,
    reapprovalAmount: 0,
    reapprovalCount: 0,
    approvedUnpaidStatusAmount: 0,
    approvedUnpaidStatusCount: 0,
    totalAccruedApprovedExpense: 0,
    partiallyPaidEntitledAmount: 0,
    partiallyPaidCashOutAmount: 0,
    partiallyPaidCount: 0,
    paidFullAmount: 0,
    paidFullCount: 0,
    totalPaidCashOutflow: 0,
    remainingPayableAmount: 0,
    clawbackDueAmount: 0,
    clawbackDueCount: 0,
    clawbackCollectedCashAmount: 0,
    clawbackOffsetSettledAmount: 0,
    cancelledOrReversedAmount: 0,
    cancelledOrReversedCount: 0,
  };
}

export function computeCommissionCenterMetricsPure(params: {
  records: CommissionRecord[];
  filters?: CommissionFilterCriteria;
}): {
  filteredRecords: CommissionRecord[];
  byCurrency: Record<CurrencyCode, CurrencyCommissionMetrics>;
} {
  const filteredRecords = filterCommissionRecordsPure(params.records, params.filters ?? {});
  const buckets: Record<CurrencyCode, {
    projectedCents: number;
    projectedCount: number;
    eligibleCents: number;
    eligibleCount: number;
    reapprovalCents: number;
    reapprovalCount: number;
    approvedUnpaidCents: number;
    approvedUnpaidCount: number;
    totalAccruedCents: number;
    partialEntitledCents: number;
    partialCashCents: number;
    partialCount: number;
    paidFullCents: number;
    paidFullCount: number;
    totalPaidCashCents: number;
    remainingPayableCents: number;
    clawbackDueCents: number;
    clawbackDueCount: number;
    clawbackCollectedCents: number;
    clawbackOffsetCents: number;
    cancelledReversedCents: number;
    cancelledReversedCount: number;
    totalCount: number;
  }> = {
    SAR: {
      projectedCents: 0,
      projectedCount: 0,
      eligibleCents: 0,
      eligibleCount: 0,
      reapprovalCents: 0,
      reapprovalCount: 0,
      approvedUnpaidCents: 0,
      approvedUnpaidCount: 0,
      totalAccruedCents: 0,
      partialEntitledCents: 0,
      partialCashCents: 0,
      partialCount: 0,
      paidFullCents: 0,
      paidFullCount: 0,
      totalPaidCashCents: 0,
      remainingPayableCents: 0,
      clawbackDueCents: 0,
      clawbackDueCount: 0,
      clawbackCollectedCents: 0,
      clawbackOffsetCents: 0,
      cancelledReversedCents: 0,
      cancelledReversedCount: 0,
      totalCount: 0,
    },
    MAD: {
      projectedCents: 0,
      projectedCount: 0,
      eligibleCents: 0,
      eligibleCount: 0,
      reapprovalCents: 0,
      reapprovalCount: 0,
      approvedUnpaidCents: 0,
      approvedUnpaidCount: 0,
      totalAccruedCents: 0,
      partialEntitledCents: 0,
      partialCashCents: 0,
      partialCount: 0,
      paidFullCents: 0,
      paidFullCount: 0,
      totalPaidCashCents: 0,
      remainingPayableCents: 0,
      clawbackDueCents: 0,
      clawbackDueCount: 0,
      clawbackCollectedCents: 0,
      clawbackOffsetCents: 0,
      cancelledReversedCents: 0,
      cancelledReversedCount: 0,
      totalCount: 0,
    },
  };

  for (const rec of filteredRecords) {
    const b = buckets[rec.currency];
    b.totalCount += 1;
    const entitledCents = toCommissionCents(rec.currentApprovedAmount);
    const paidCents = toCommissionCents(rec.paidAmount);
    const remCents = toCommissionCents(rec.remainingPayableAmount);
    const clawDueCents = toCommissionCents(rec.clawbackDueAmount);
    const clawCollectedCents = toCommissionCents(rec.clawbackCollectedAmount ?? 0);
    const clawOffsetCents = toCommissionCents(rec.clawbackOffsetSettledAmount ?? 0);

    b.clawbackCollectedCents += clawCollectedCents;
    b.clawbackOffsetCents += clawOffsetCents;

    if (rec.requiresReapproval) {
      b.reapprovalCents += entitledCents;
      b.reapprovalCount += 1;
    }

    switch (rec.status) {
      case 'PROJECTED':
        b.projectedCents += entitledCents;
        b.projectedCount += 1;
        break;
      case 'ELIGIBLE':
        b.eligibleCents += entitledCents;
        b.eligibleCount += 1;
        break;
      case 'APPROVED':
        b.approvedUnpaidCents += entitledCents;
        b.approvedUnpaidCount += 1;
        b.totalAccruedCents += entitledCents;
        b.remainingPayableCents += remCents;
        b.totalPaidCashCents += paidCents;
        break;
      case 'PARTIALLY_PAID':
        b.partialEntitledCents += entitledCents;
        b.partialCashCents += paidCents;
        b.partialCount += 1;
        b.totalAccruedCents += entitledCents;
        b.remainingPayableCents += remCents;
        b.totalPaidCashCents += paidCents;
        break;
      case 'PAID':
        b.paidFullCents += paidCents;
        b.paidFullCount += 1;
        b.totalAccruedCents += entitledCents;
        b.remainingPayableCents += remCents;
        b.totalPaidCashCents += paidCents;
        break;
      case 'CLAWBACK_DUE':
        b.clawbackDueCents += clawDueCents;
        b.clawbackDueCount += 1;
        b.totalAccruedCents += entitledCents;
        b.totalPaidCashCents += paidCents;
        break;
      case 'CANCELLED':
      case 'REVERSED':
        b.cancelledReversedCents += toCommissionCents(rec.originalCalculatedAmount);
        b.cancelledReversedCount += 1;
        break;
    }
  }

  const finalize = (cur: CurrencyCode): CurrencyCommissionMetrics => {
    const b = buckets[cur];
    if (b.totalCount === 0) return createEmptyCurrencyMetrics(cur);
    return {
      currency: cur,
      totalRecordsCount: b.totalCount,
      projectedAmount: fromCommissionCents(b.projectedCents),
      projectedCount: b.projectedCount,
      eligibleAmount: fromCommissionCents(b.eligibleCents),
      eligibleCount: b.eligibleCount,
      reapprovalAmount: fromCommissionCents(b.reapprovalCents),
      reapprovalCount: b.reapprovalCount,
      approvedUnpaidStatusAmount: fromCommissionCents(b.approvedUnpaidCents),
      approvedUnpaidStatusCount: b.approvedUnpaidCount,
      totalAccruedApprovedExpense: fromCommissionCents(b.totalAccruedCents),
      partiallyPaidEntitledAmount: fromCommissionCents(b.partialEntitledCents),
      partiallyPaidCashOutAmount: fromCommissionCents(b.partialCashCents),
      partiallyPaidCount: b.partialCount,
      paidFullAmount: fromCommissionCents(b.paidFullCents),
      paidFullCount: b.paidFullCount,
      totalPaidCashOutflow: fromCommissionCents(b.totalPaidCashCents),
      remainingPayableAmount: fromCommissionCents(b.remainingPayableCents),
      clawbackDueAmount: fromCommissionCents(b.clawbackDueCents),
      clawbackDueCount: b.clawbackDueCount,
      clawbackCollectedCashAmount: fromCommissionCents(b.clawbackCollectedCents),
      clawbackOffsetSettledAmount: fromCommissionCents(b.clawbackOffsetCents),
      cancelledOrReversedAmount: fromCommissionCents(b.cancelledReversedCents),
      cancelledOrReversedCount: b.cancelledReversedCount,
    };
  };

  return {
    filteredRecords,
    byCurrency: {
      SAR: finalize('SAR'),
      MAD: finalize('MAD'),
    },
  };
}

// ============================================================================
// PARTNER & BENEFICIARY SUMMARIES (STRICT SAR vs MAD SEPARATION)
// ============================================================================

export interface PartnerCommissionSummary {
  partner: CommissionPartner;
  recordsCount: number;
  openRecordsCount: number;
  sar: {
    entitled: number;
    paid: number;
    remaining: number;
    openClawback: number;
    projected: number;
  };
  mad: {
    entitled: number;
    paid: number;
    remaining: number;
    openClawback: number;
    projected: number;
  };
}

export function computePartnerSummaryRowsPure(params: {
  partners: CommissionPartner[];
  records: CommissionRecord[];
}): PartnerCommissionSummary[] {
  const accruedStatuses = new Set<CommissionRecordStatus>([
    'APPROVED',
    'PARTIALLY_PAID',
    'PAID',
    'CLAWBACK_DUE',
  ]);
  const openStatuses = new Set<CommissionRecordStatus>([
    'PROJECTED',
    'ELIGIBLE',
    'APPROVED',
    'PARTIALLY_PAID',
    'CLAWBACK_DUE',
  ]);

  return params.partners.map((partner) => {
    const linked = params.records.filter(
      (r) =>
        (r.beneficiaryType === 'EXTERNAL_PARTNER' || r.beneficiaryType === 'SUPPLIER_PARTY') &&
        r.beneficiaryId === partner.id
    );

    const calcCur = (cur: CurrencyCode) => {
      let entitled = 0;
      let paid = 0;
      let remaining = 0;
      let openClawback = 0;
      let projected = 0;
      for (const r of linked) {
        if (r.currency !== cur) continue;
        if (accruedStatuses.has(r.status)) {
          entitled += toCommissionCents(r.currentApprovedAmount);
        }
        if (r.status === 'PROJECTED' || r.status === 'ELIGIBLE') {
          projected += toCommissionCents(r.currentApprovedAmount);
        }
        paid += toCommissionCents(r.paidAmount);
        remaining += toCommissionCents(r.remainingPayableAmount);
        openClawback += toCommissionCents(r.clawbackDueAmount);
      }
      return {
        entitled: fromCommissionCents(entitled),
        paid: fromCommissionCents(paid),
        remaining: fromCommissionCents(remaining),
        openClawback: fromCommissionCents(openClawback),
        projected: fromCommissionCents(projected),
      };
    };

    return {
      partner,
      recordsCount: linked.length,
      openRecordsCount: linked.filter(
        (r) =>
          openStatuses.has(r.status) ||
          toCommissionCents(r.remainingPayableAmount) > 0 ||
          toCommissionCents(r.clawbackDueAmount) > 0
      ).length,
      sar: calcCur('SAR'),
      mad: calcCur('MAD'),
    };
  });
}

// ============================================================================
// RULE CONFLICT WARNING CHECKER (DOES NOT AUTO-SUM CONFLICTING RULES)
// ============================================================================

export interface RuleConflictWarning {
  conflictingRuleId: string;
  conflictingRuleCode: string;
  conflictingRuleNameAr: string;
  candidateSpecificity: number;
  existingSpecificity: number;
  winnerAr: string;
  explanationAr: string;
}

export function detectCommissionRuleConflictsPure(params: {
  rules: CommissionRule[];
  candidate: {
    id?: string;
    isActive: boolean;
    priority: number;
    beneficiaryType: CommissionBeneficiaryType;
    specificBeneficiaryId?: string | null;
    scopeContractId?: string | null;
    scopeHotelId?: string | null;
    scopeCustomerType?: string | null;
    currency: CurrencyCode;
    calculationBasis: CommissionCalculationBasis;
    effectiveFrom: string;
    effectiveTo?: string | null;
  };
}): RuleConflictWarning[] {
  const { rules, candidate } = params;
  if (!candidate.isActive) return [];

  const candScore = computeCommissionRuleSpecificityScore({
    calculationBasis: candidate.calculationBasis,
    scopeContractId: candidate.scopeContractId ?? null,
    specificBeneficiaryId: candidate.specificBeneficiaryId ?? null,
    scopeHotelId: candidate.scopeHotelId ?? null,
    scopeCustomerType: (candidate.scopeCustomerType as any) ?? null,
  } as CommissionRule);

  const warnings: RuleConflictWarning[] = [];
  for (const r of rules) {
    if (!r.isActive || r.archivedAt) continue;
    if (candidate.id && r.id === candidate.id) continue;
    if (r.currency !== candidate.currency) continue;
    if (r.beneficiaryType !== candidate.beneficiaryType) continue;

    // Check scope overlap (null = wildcard matches anything)
    const contractMatch =
      !r.scopeContractId ||
      !candidate.scopeContractId ||
      r.scopeContractId === candidate.scopeContractId;
    const hotelMatch =
      !r.scopeHotelId ||
      !candidate.scopeHotelId ||
      r.scopeHotelId === candidate.scopeHotelId;
    const benMatch =
      !r.specificBeneficiaryId ||
      !candidate.specificBeneficiaryId ||
      r.specificBeneficiaryId === candidate.specificBeneficiaryId;
    const custMatch =
      !r.scopeCustomerType ||
      !candidate.scopeCustomerType ||
      r.scopeCustomerType === candidate.scopeCustomerType;
    if (!contractMatch || !hotelMatch || !benMatch || !custMatch) continue;

    // Check date range overlap
    const startA = candidate.effectiveFrom || '0000-01-01';
    const endA = candidate.effectiveTo || '9999-12-31';
    const startB = r.effectiveFrom || '0000-01-01';
    const endB = r.effectiveTo || '9999-12-31';
    if (startA > endB || startB > endA) continue;

    const existingScore = computeCommissionRuleSpecificityScore(r);
    let winnerAr = '';
    if (candScore > existingScore) {
      winnerAr = 'القاعدة الجديدة ستغلب لأنها أكثر تخصصاً.';
    } else if (existingScore > candScore) {
      winnerAr = `القاعدة الحالية (${r.code}) ستغلب لأنها أكثر تخصصاً (${existingScore} مقابل ${candScore}).`;
    } else if (candidate.priority > r.priority) {
      winnerAr = 'القاعدة الجديدة ستغلب بسبب أولوية أعلى.';
    } else if (r.priority > candidate.priority) {
      winnerAr = `القاعدة الحالية (${r.code}) ستغلب بسبب أولوية أعلى (${r.priority} مقابل ${candidate.priority}).`;
    } else {
      winnerAr = 'التخصص والأولوية متطابقان تماماً — يُنصح بتغيير الأولوية أو النطاق لتفادي التعارض.';
    }

    warnings.push({
      conflictingRuleId: r.id,
      conflictingRuleCode: r.code,
      conflictingRuleNameAr: r.nameAr,
      candidateSpecificity: candScore,
      existingSpecificity: existingScore,
      winnerAr,
      explanationAr: `تداخل محتمل في النطاق والفترة مع القاعدة (${r.code} — ${r.nameAr}). محرك IRM لا يجمع القواعد المتعارضة، بل يختار قاعدة واحدة فقط بالأعلى تخصصاً ثم الأولوية.`,
    });
  }

  return warnings;
}

// ============================================================================
// 9 INTEGRATED COMMISSION & PROFITABILITY REPORTS SUITE
// ============================================================================

export interface CommissionPeriodReportRow {
  monthKey: string;
  currency: CurrencyCode;
  recordsCount: number;
  projectedAmount: number;
  approvedExpenseAmount: number;
  paidCashAmount: number;
  remainingPayableAmount: number;
  clawbackDueAmount: number;
}

export interface CommissionBeneficiaryReportRow {
  beneficiaryKey: string;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName: string;
  currency: CurrencyCode;
  recordsCount: number;
  projectedAmount: number;
  approvedExpenseAmount: number;
  paidCashAmount: number;
  remainingPayableAmount: number;
  clawbackDueAmount: number;
  clawbackCollectedCashAmount: number;
  clawbackOffsetSettledAmount: number;
}

export interface CommissionStatusReportRow {
  status: CommissionRecordStatus;
  labelAr: string;
  currency: CurrencyCode;
  recordsCount: number;
  totalAmount: number;
  paidAmount: number;
  remainingAmount: number;
  clawbackDueAmount: number;
}

export interface CommissionClawbackReportSummary {
  recordsWithClawbackHistory: CommissionRecord[];
  collections: CommissionClawbackCollectionRecord[];
  offsets: CommissionClawbackOffsetAllocation[];
  reversals: CommissionPayout[];
  totalsByCurrency: Record<
    CurrencyCode,
    {
      openClawbackDue: number;
      cashCollectedClawback: number;
      nonCashOffsetSettled: number;
      reversedPayoutsTotal: number;
    }
  >;
}

export interface CommissionReportsSuite {
  filteredRecords: CommissionRecord[];
  byPeriod: CommissionPeriodReportRow[];
  byBeneficiary: CommissionBeneficiaryReportRow[];
  byReservation: CommissionRecord[];
  byStatus: CommissionStatusReportRow[];
  payableReconciliation: Record<CurrencyCode, CurrencyCommissionMetrics>;
  clawbackSummary: CommissionClawbackReportSummary;
  employeeRows: CommissionBeneficiaryReportRow[];
  travelAgencyAndPartnerRows: CommissionBeneficiaryReportRow[];
  profitabilityAfterCommissions: ProfitabilityAfterCommissionsReport;
}

export function buildCommissionReportsSuitePure(params: {
  snapshot: IrmDatabaseSnapshot;
  filters?: CommissionFilterCriteria;
}): CommissionReportsSuite {
  const { snapshot, filters = {} } = params;
  const allRecords = snapshot.commissionRecords ?? [];
  const filteredRecords = filterCommissionRecordsPure(allRecords, filters);
  const accruedStatuses = new Set<CommissionRecordStatus>([
    'APPROVED',
    'PARTIALLY_PAID',
    'PAID',
    'CLAWBACK_DUE',
  ]);

  // 1. Report by Period (Month + Currency)
  const periodMap = new Map<string, CommissionPeriodReportRow>();
  for (const rec of filteredRecords) {
    const monthKey = (rec.createdAt || '').slice(0, 7) || 'غير محدد';
    const key = `${monthKey}::${rec.currency}`;
    const existing = periodMap.get(key) ?? {
      monthKey,
      currency: rec.currency,
      recordsCount: 0,
      projectedAmount: 0,
      approvedExpenseAmount: 0,
      paidCashAmount: 0,
      remainingPayableAmount: 0,
      clawbackDueAmount: 0,
    };
    existing.recordsCount += 1;
    if (rec.status === 'PROJECTED' || rec.status === 'ELIGIBLE') {
      existing.projectedAmount = fromCommissionCents(
        toCommissionCents(existing.projectedAmount) + toCommissionCents(rec.currentApprovedAmount)
      );
    }
    if (accruedStatuses.has(rec.status)) {
      existing.approvedExpenseAmount = fromCommissionCents(
        toCommissionCents(existing.approvedExpenseAmount) + toCommissionCents(rec.currentApprovedAmount)
      );
    }
    existing.paidCashAmount = fromCommissionCents(
      toCommissionCents(existing.paidCashAmount) + toCommissionCents(rec.paidAmount)
    );
    existing.remainingPayableAmount = fromCommissionCents(
      toCommissionCents(existing.remainingPayableAmount) + toCommissionCents(rec.remainingPayableAmount)
    );
    existing.clawbackDueAmount = fromCommissionCents(
      toCommissionCents(existing.clawbackDueAmount) + toCommissionCents(rec.clawbackDueAmount)
    );
    periodMap.set(key, existing);
  }
  const byPeriod = [...periodMap.values()].sort((a, b) => b.monthKey.localeCompare(a.monthKey));

  // 2. Report by Beneficiary (Beneficiary + Currency)
  const benMap = new Map<string, CommissionBeneficiaryReportRow>();
  for (const rec of filteredRecords) {
    const key = `${rec.beneficiaryType}::${rec.beneficiaryId}::${rec.currency}`;
    const existing = benMap.get(key) ?? {
      beneficiaryKey: key,
      beneficiaryType: rec.beneficiaryType,
      beneficiaryId: rec.beneficiaryId,
      beneficiaryName: rec.beneficiaryName,
      currency: rec.currency,
      recordsCount: 0,
      projectedAmount: 0,
      approvedExpenseAmount: 0,
      paidCashAmount: 0,
      remainingPayableAmount: 0,
      clawbackDueAmount: 0,
      clawbackCollectedCashAmount: 0,
      clawbackOffsetSettledAmount: 0,
    };
    existing.recordsCount += 1;
    if (rec.status === 'PROJECTED' || rec.status === 'ELIGIBLE') {
      existing.projectedAmount = fromCommissionCents(
        toCommissionCents(existing.projectedAmount) + toCommissionCents(rec.currentApprovedAmount)
      );
    }
    if (accruedStatuses.has(rec.status)) {
      existing.approvedExpenseAmount = fromCommissionCents(
        toCommissionCents(existing.approvedExpenseAmount) + toCommissionCents(rec.currentApprovedAmount)
      );
    }
    existing.paidCashAmount = fromCommissionCents(
      toCommissionCents(existing.paidCashAmount) + toCommissionCents(rec.paidAmount)
    );
    existing.remainingPayableAmount = fromCommissionCents(
      toCommissionCents(existing.remainingPayableAmount) + toCommissionCents(rec.remainingPayableAmount)
    );
    existing.clawbackDueAmount = fromCommissionCents(
      toCommissionCents(existing.clawbackDueAmount) + toCommissionCents(rec.clawbackDueAmount)
    );
    existing.clawbackCollectedCashAmount = fromCommissionCents(
      toCommissionCents(existing.clawbackCollectedCashAmount) +
        toCommissionCents(rec.clawbackCollectedAmount ?? 0)
    );
    existing.clawbackOffsetSettledAmount = fromCommissionCents(
      toCommissionCents(existing.clawbackOffsetSettledAmount) +
        toCommissionCents(rec.clawbackOffsetSettledAmount ?? 0)
    );
    benMap.set(key, existing);
  }
  const byBeneficiary = [...benMap.values()].sort(
    (a, b) => b.approvedExpenseAmount - a.approvedExpenseAmount
  );

  // 4. Report by Status (Status + Currency)
  const statusMap = new Map<string, CommissionStatusReportRow>();
  for (const rec of filteredRecords) {
    const key = `${rec.status}::${rec.currency}`;
    const spec = getCommissionRecordStatusDisplayPure({ status: rec.status, requiresReapproval: false });
    const existing = statusMap.get(key) ?? {
      status: rec.status,
      labelAr: spec.labelAr,
      currency: rec.currency,
      recordsCount: 0,
      totalAmount: 0,
      paidAmount: 0,
      remainingAmount: 0,
      clawbackDueAmount: 0,
    };
    existing.recordsCount += 1;
    existing.totalAmount = fromCommissionCents(
      toCommissionCents(existing.totalAmount) + toCommissionCents(rec.currentApprovedAmount)
    );
    existing.paidAmount = fromCommissionCents(
      toCommissionCents(existing.paidAmount) + toCommissionCents(rec.paidAmount)
    );
    existing.remainingAmount = fromCommissionCents(
      toCommissionCents(existing.remainingAmount) + toCommissionCents(rec.remainingPayableAmount)
    );
    existing.clawbackDueAmount = fromCommissionCents(
      toCommissionCents(existing.clawbackDueAmount) + toCommissionCents(rec.clawbackDueAmount)
    );
    statusMap.set(key, existing);
  }
  const byStatus = [...statusMap.values()];

  // 5. Approved, Paid & Remaining Metrics
  const { byCurrency: payableReconciliation } = computeCommissionCenterMetricsPure({
    records: filteredRecords,
  });

  // 6. Clawback, Collection, Offset & Reversal Summary
  const filteredIds = new Set(filteredRecords.map((r) => r.id));
  const collections = (snapshot.commissionClawbackCollections ?? []).filter((c) =>
    filteredIds.has(c.commissionRecordId)
  );
  const offsets = (snapshot.commissionClawbackOffsets ?? []).filter(
    (o) =>
      filteredIds.has(o.sourceClawbackRecordId) || filteredIds.has(o.targetCommissionRecordId)
  );
  const reversals = (snapshot.commissionPayouts ?? []).filter((p) => {
    if (p.status !== 'REVERSED') return false;
    if (filters.currency && filters.currency !== 'ALL' && p.currency !== filters.currency) return false;
    return true;
  });

  const clawSum = (cur: CurrencyCode) => ({
    openClawbackDue: fromCommissionCents(
      filteredRecords
        .filter((r) => r.currency === cur)
        .reduce((s, r) => s + toCommissionCents(r.clawbackDueAmount), 0)
    ),
    cashCollectedClawback: fromCommissionCents(
      collections
        .filter((c) => c.currency === cur)
        .reduce((s, c) => s + toCommissionCents(c.amount), 0)
    ),
    nonCashOffsetSettled: fromCommissionCents(
      offsets
        .filter((o) => o.currency === cur)
        .reduce((s, o) => s + toCommissionCents(o.offsetAmount), 0)
    ),
    reversedPayoutsTotal: fromCommissionCents(
      reversals
        .filter((p) => p.currency === cur)
        .reduce((s, p) => s + toCommissionCents(p.totalAmount), 0)
    ),
  });

  // 9. Profitability Report directly via approved commissionEngine pure calculation
  const filteredReservations = snapshot.reservations.filter((res) => {
    if (filters.currency && filters.currency !== 'ALL' && res.currency !== filters.currency) {
      return false;
    }
    const day = (res.checkIn || res.createdAt || '').slice(0, 10);
    if (filters.dateFrom && day && day < filters.dateFrom) return false;
    if (filters.dateTo && day && day > filters.dateTo) return false;
    return true;
  });
  const profitabilityAfterCommissions = calculateProfitabilityAfterCommissionsPure({
    reservations: filteredReservations,
    commissionRecords: allRecords,
  });

  return {
    filteredRecords,
    byPeriod,
    byBeneficiary,
    byReservation: [...filteredRecords].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    byStatus,
    payableReconciliation,
    clawbackSummary: {
      recordsWithClawbackHistory: filteredRecords.filter(
        (r) =>
          r.status === 'CLAWBACK_DUE' ||
          toCommissionCents(r.clawbackDueAmount) > 0 ||
          toCommissionCents(r.clawbackSettledAmount ?? 0) > 0
      ),
      collections,
      offsets,
      reversals,
      totalsByCurrency: {
        SAR: clawSum('SAR'),
        MAD: clawSum('MAD'),
      },
    },
    employeeRows: byBeneficiary.filter((row) => row.beneficiaryType === 'EMPLOYEE'),
    travelAgencyAndPartnerRows: byBeneficiary.filter(
      (row) =>
        row.beneficiaryType === 'TRAVEL_AGENCY' ||
        row.beneficiaryType === 'EXTERNAL_PARTNER' ||
        row.beneficiaryType === 'SUPPLIER_PARTY'
    ),
    profitabilityAfterCommissions,
  };
}
