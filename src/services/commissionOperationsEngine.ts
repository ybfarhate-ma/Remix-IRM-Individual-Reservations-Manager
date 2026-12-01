import type {
  AuditLog,
  CashMovement,
  CommissionAdjustmentEntry,
  CommissionBeneficiaryType,
  CommissionCalculationBasis,
  CommissionClawbackCollectionRecord,
  CommissionClawbackOffsetAllocation,
  CommissionDirection,
  CommissionEligibilityTrigger,
  CommissionPartner,
  CommissionPayout,
  CommissionPayoutAllocation,
  CommissionRecord,
  CommissionRule,
  CommissionSellBaseMode,
  CommissionSettlementMode,
  ContractCommissionFormulaType,
  CurrencyCode,
  Customer,
  CustomerInvoice,
  CustomerReservation,
  CustomerType,
  FinancialAccount,
  IdempotencyRecord,
  PaymentMethod,
  Role,
  SimulatedFailureMode,
  TransactionResult,
  User,
} from '../types/irm';
import {
  calculateCommissionClawbackOffsetPure,
  createProjectedCommissionRecordPure,
  DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
  DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
  DEFAULT_COMMISSION_SELL_BASE_MODE,
  DEFAULT_COMMISSION_SETTLEMENT_MODE,
  evaluateCommissionApprovalGovernancePure,
  evaluateCommissionEligibilityPure,
  fromCommissionCents,
  previewCommissionAmendmentRecalculationPure,
  previewCommissionCancellationOrNoShowImpactPure,
  selectApplicableCommissionRulePure,
  toCommissionCents,
  validateCommissionBeneficiaryUniquenessPure,
  validateCommissionStatusTransitionPure,
} from './commissionEngine';
import {
  computeOperationFingerprint,
  executeTransactionalUnitOfWork,
  isValidPaymentMethod,
  verifyOptimisticConcurrencyVersion,
} from './irmEngine';

// ============================================================================
// COMMAND 36.2 (P2-E.2) — TRANSACTIONAL STATE CONTRACT & HELPERS
// ============================================================================

export interface CommissionTransactionalState {
  users: User[];
  roles: Role[];
  customers: Customer[];
  reservations: CustomerReservation[];
  customerInvoices?: CustomerInvoice[];
  financialAccounts: FinancialAccount[];
  cashMovements: CashMovement[];
  commissionPartners?: CommissionPartner[];
  commissionRules?: CommissionRule[];
  commissionRecords?: CommissionRecord[];
  commissionPayouts?: CommissionPayout[];
  commissionClawbackOffsets?: CommissionClawbackOffsetAllocation[];
  commissionClawbackCollections?: CommissionClawbackCollectionRecord[];
  auditLogs: AuditLog[];
  idempotencyRegistry: IdempotencyRecord[];
}

export type CommissionLifecycleSyncEvent =
  | 'RESERVATION_CREATED'
  | 'QUOTATION_CONVERTED'
  | 'SUPPLIER_STATUS_UPDATED'
  | 'SUPPLIER_OFFER_SELECTED'
  | 'PAYMENT_RECORDED'
  | 'CHECKOUT_COMPLETED'
  | 'RESERVATION_STATUS_UPDATED'
  | 'RESERVATION_AMENDED'
  | 'SUPPLY_COST_AMENDED'
  | 'RESERVATION_CANCELLED'
  | 'RESERVATION_NO_SHOW'
  | 'PENALTY_WAIVED';

export function ensureCommissionCollectionsInDraft<TState extends CommissionTransactionalState>(
  draft: TState
): void {
  if (!draft.commissionPartners) draft.commissionPartners = [];
  if (!draft.commissionRules) draft.commissionRules = [];
  if (!draft.commissionRecords) draft.commissionRecords = [];
  if (!draft.commissionPayouts) draft.commissionPayouts = [];
  if (!draft.commissionClawbackOffsets) draft.commissionClawbackOffsets = [];
  if (!draft.commissionClawbackCollections) draft.commissionClawbackCollections = [];
}

function nextSequentialCode(prefix: string, existingCodes: string[], width = 3): string {
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (!code.startsWith(prefix)) continue;
    const suffix = code.slice(prefix.length);
    const parsed = Number.parseInt(suffix, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(width, '0')}`;
}

/**
 * Deterministic 64-bit FNV-1a hex digest over the full payload fingerprint.
 * Prevents prefix collisions that occur when truncating raw sorted key:value fingerprints.
 */
function hashOperationFingerprint(fingerprint: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < fingerprint.length; i++) {
    const ch = fingerprint.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function appendCommissionAudit(params: {
  draft: CommissionTransactionalState;
  userId: string;
  userName: string;
  entityName: string;
  entityId: string;
  previousValue: string;
  newValue: string;
  reason: string;
  nowIso: string;
}): void {
  params.draft.auditLogs.unshift({
    id: `AUD-COM-${Date.now()}-${params.draft.auditLogs.length + 1}`,
    userId: params.userId,
    userName: params.userName,
    actionType: 'COMMISSION',
    entityName: params.entityName,
    entityId: params.entityId,
    previousValue: params.previousValue,
    newValue: params.newValue,
    reason: params.reason,
    timestamp: params.nowIso,
  });
}

// ============================================================================
// 1. COMMISSION PARTNERS (EXTERNAL BROKERS / MARKETERS / STRATEGIC PARTNERS)
// ============================================================================

export interface UpsertCommissionPartnerInput {
  id?: string;
  code?: string;
  fullName: string;
  tradeName?: string;
  partnerKind: CommissionPartner['partnerKind'];
  phone: string;
  email?: string;
  city?: string;
  country?: string;
  preferredCurrency: CurrencyCode;
  bankOrPayoutDetails?: string;
  linkedUserId?: string | null;
  isActive?: boolean;
  notes?: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function upsertCommissionPartnerTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: UpsertCommissionPartnerInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CommissionPartner>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const existingPartnerVer = input.id
    ? params.state.commissionPartners?.find((p) => p.id === input.id)?.version ?? 0
    : 0;
  const fingerprint = computeOperationFingerprint('UPSERT_COMMISSION_PARTNER', {
    id: input.id ?? 'NEW',
    ver: existingPartnerVer,
    code: input.code ?? '',
    fullName: input.fullName.trim(),
    partnerKind: input.partnerKind,
    phone: input.phone.trim(),
    preferredCurrency: input.preferredCurrency,
    isActive: input.isActive ?? true,
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-PARTNER-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<TState, CommissionPartner>({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'UPSERT_COMMISSION_PARTNER',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const partners = draft.commissionPartners!;
      const records = draft.commissionRecords!;

      const cleanName = input.fullName.trim();
      const cleanPhone = input.phone.trim();
      if (cleanName.length < 2) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: اسم الشريك أو المسوّق مطلوب (حرفان على الأقل).',
        };
      }
      if (cleanPhone.length < 5) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: رقم هاتف الشريك مطلوب وصالح.',
        };
      }

      if (input.id) {
        const idx = partners.findIndex((p) => p.id === input.id);
        if (idx < 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: الشريك (${input.id}) غير موجود.`,
          };
        }
        const existing = partners[idx];
        const occ = verifyOptimisticConcurrencyVersion({
          entityNameAr: 'شريك العمولة',
          entityId: existing.id,
          currentVersion: existing.version ?? 1,
          expectedVersion: input.expectedVersion,
        });
        if (!occ.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: occ.reasonAr || 'تعارض إصدار على سجل الشريك.',
          };
        }

        const nextIsActive = input.isActive ?? existing.isActive;
        if (existing.isActive && !nextIsActive) {
          const hasOpenObligations = records.some(
            (r) =>
              r.beneficiaryType === 'EXTERNAL_PARTNER' &&
              r.beneficiaryId === existing.id &&
              (toCommissionCents(r.remainingPayableAmount) > 0 ||
                toCommissionCents(r.clawbackDueAmount) > 0 ||
                r.status === 'PROJECTED' ||
                r.status === 'ELIGIBLE' ||
                r.status === 'APPROVED' ||
                r.status === 'PARTIALLY_PAID' ||
                r.status === 'CLAWBACK_DUE')
          );
          if (hasOpenObligations) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr: `لا يمكن تعطيل الشريك (${existing.fullName}) لوجود عمولات نشطة أو أرصدة مستحقة/استرداد مفتوحة مرتبطة به.`,
            };
          }
        }

        const prevSummary = `${existing.fullName} | active=${existing.isActive} | v${existing.version}`;
        const updated: CommissionPartner = {
          ...existing,
          code: input.code?.trim() || existing.code,
          fullName: cleanName,
          tradeName: input.tradeName?.trim() || existing.tradeName,
          partnerKind: input.partnerKind,
          phone: cleanPhone,
          email: input.email?.trim() ?? existing.email,
          city: input.city?.trim() ?? existing.city,
          country: input.country?.trim() ?? existing.country,
          preferredCurrency: input.preferredCurrency,
          bankOrPayoutDetails: input.bankOrPayoutDetails?.trim() ?? existing.bankOrPayoutDetails,
          linkedUserId:
            input.linkedUserId !== undefined ? input.linkedUserId : existing.linkedUserId ?? null,
          isActive: nextIsActive,
          notes: input.notes?.trim() ?? existing.notes,
          updatedAt: nowIso,
          version: (existing.version ?? 1) + 1,
        };
        partners[idx] = updated;

        return {
          outcomeStatus: 'COMPLETED',
          messageAr: `تم تحديث بيانات شريك العمولة (${updated.fullName}) بنجاح (v${updated.version}).`,
          entityId: updated.id,
          referenceNumber: updated.code,
          newVersion: updated.version,
          data: structuredClone(updated),
          auditEntry: {
            userId: params.performedByUserId,
            userName: params.performedBy,
            actionType: 'COMMISSION',
            entityName: 'CommissionPartner',
            entityId: updated.id,
            previousValue: prevSummary,
            newValue: `${updated.fullName} | active=${updated.isActive} | v${updated.version}`,
            reason: 'تحديث بيانات شريك أو مسوّق عمولات',
          },
        };
      }

      const code =
        input.code?.trim() ||
        nextSequentialCode(
          'CPT-',
          partners.map((p) => p.code),
          3
        );
      if (partners.some((p) => p.code.toLowerCase() === code.toLowerCase())) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: رمز الشريك (${code}) مستخدم مسبقاً.`,
        };
      }

      const partner: CommissionPartner = {
        id: `CPART-${Date.now()}-${partners.length + 1}`,
        code,
        fullName: cleanName,
        tradeName: input.tradeName?.trim() || undefined,
        partnerKind: input.partnerKind,
        phone: cleanPhone,
        email: input.email?.trim() || undefined,
        city: input.city?.trim() || undefined,
        country: input.country?.trim() || undefined,
        preferredCurrency: input.preferredCurrency,
        bankOrPayoutDetails: input.bankOrPayoutDetails?.trim() || undefined,
        linkedUserId: input.linkedUserId ?? null,
        isActive: input.isActive ?? true,
        notes: input.notes?.trim() || undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
        archivedAt: null,
        archiveReason: null,
        version: 1,
      };
      partners.unshift(partner);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم إنشاء شريك العمولة (${partner.fullName} — ${partner.code}) بنجاح.`,
        entityId: partner.id,
        referenceNumber: partner.code,
        newVersion: 1,
        data: structuredClone(partner),
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionPartner',
          entityId: partner.id,
          previousValue: 'NEW',
          newValue: `${partner.code} | ${partner.fullName} | ${partner.partnerKind} | ${partner.preferredCurrency}`,
          reason: 'إضافة شريك أو مسوّق عمولات جديد',
        },
      };
    },
  });
}

// ============================================================================
// 2. COMMISSION RULES CRUD (NEVER MUTATES HISTORICAL CALCULATION SNAPSHOTS)
// ============================================================================

export interface UpsertCommissionRuleInput {
  id?: string;
  code?: string;
  nameAr: string;
  isActive?: boolean;
  priority?: number;
  direction?: CommissionDirection;
  beneficiaryType: CommissionBeneficiaryType;
  specificBeneficiaryId?: string | null;
  scopeContractId?: string | null;
  scopeHotelId?: string | null;
  scopeCustomerType?: CustomerType | null;
  currency: CurrencyCode;
  calculationBasis: CommissionCalculationBasis;
  contractFormulaType?: ContractCommissionFormulaType;
  sellBaseMode?: CommissionSellBaseMode;
  ratePercent?: number | null;
  fixedAmount?: number | null;
  minCapAmount?: number | null;
  maxCapAmount?: number | null;
  eligibilityTrigger?: CommissionEligibilityTrigger;
  allowOnCancellationPenalty?: boolean;
  settlementMode?: CommissionSettlementMode;
  effectiveFrom: string;
  effectiveTo?: string | null;
  notes?: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function upsertCommissionRuleTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: UpsertCommissionRuleInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CommissionRule>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const existingRuleVer = input.id
    ? params.state.commissionRules?.find((r) => r.id === input.id)?.version ?? 0
    : 0;
  const fingerprint = computeOperationFingerprint('UPSERT_COMMISSION_RULE', {
    id: input.id ?? 'NEW',
    ver: existingRuleVer,
    code: input.code ?? '',
    nameAr: input.nameAr.trim(),
    beneficiaryType: input.beneficiaryType,
    specificBeneficiaryId: input.specificBeneficiaryId ?? null,
    scopeContractId: input.scopeContractId ?? null,
    scopeHotelId: input.scopeHotelId ?? null,
    currency: input.currency,
    calculationBasis: input.calculationBasis,
    ratePercent: input.ratePercent ?? null,
    fixedAmount: input.fixedAmount ?? null,
    eligibilityTrigger: input.eligibilityTrigger ?? DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
    allowOnCancellationPenalty:
      input.allowOnCancellationPenalty ?? DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
    effectiveFrom: input.effectiveFrom,
    effectiveTo: input.effectiveTo ?? null,
    isActive: input.isActive ?? true,
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-RULE-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<TState, CommissionRule>({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'UPSERT_COMMISSION_RULE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const rules = draft.commissionRules!;

      const cleanName = input.nameAr.trim();
      if (cleanName.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: اسم قاعدة العمولة مطلوب (3 أحرف على الأقل).',
        };
      }
      if (input.direction && input.direction !== 'PAYABLE_TO_BENEFICIARY') {
        return {
          outcomeStatus: 'FAILED',
          messageAr:
            'فشلت العملية: نطاق المرحلة الحالية يقتصر على العمولات المستحقة للمستفيدين (PAYABLE_TO_BENEFICIARY) فقط ولا يشمل عمولات تحصيل الموردين.',
        };
      }

      const effectiveFormula: ContractCommissionFormulaType | 'CUSTOM_MANUAL' =
        input.calculationBasis === 'CONTRACT_AGREEMENT_RATE'
          ? input.contractFormulaType ?? 'PERCENT_OF_SELL'
          : input.calculationBasis;

      if (
        effectiveFormula === 'PERCENT_OF_SELL' ||
        effectiveFormula === 'PERCENT_OF_GROSS_MARGIN'
      ) {
        const rate = input.ratePercent;
        if (rate === null || rate === undefined || !Number.isFinite(rate) || rate < 0 || rate > 100) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: نسبة العمولة يجب أن تكون رقماً صالحاً بين 0 و 100.',
          };
        }
      } else if (
        effectiveFormula === 'FIXED_PER_BOOKING' ||
        effectiveFormula === 'FIXED_PER_ROOM' ||
        effectiveFormula === 'FIXED_PER_ROOM_NIGHT'
      ) {
        const fixed = input.fixedAmount;
        if (fixed === null || fixed === undefined || !Number.isFinite(fixed) || fixed < 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: 'فشلت العملية: المبلغ الثابت للعمولة يجب أن يكون رقماً غير سالب.',
          };
        }
      }

      if (
        input.minCapAmount !== null &&
        input.minCapAmount !== undefined &&
        input.maxCapAmount !== null &&
        input.maxCapAmount !== undefined &&
        input.minCapAmount > input.maxCapAmount
      ) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: الحد الأدنى للعمولة لا يجوز أن يتجاوز الحد الأقصى.',
        };
      }

      if (input.effectiveTo && input.effectiveTo < input.effectiveFrom) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: تاريخ انتهاء القاعدة يجب أن يكون لاحقاً لتاريخ السريان.',
        };
      }

      if (input.id) {
        const idx = rules.findIndex((r) => r.id === input.id);
        if (idx < 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: قاعدة العمولة (${input.id}) غير موجودة.`,
          };
        }
        const existing = rules[idx];
        const occ = verifyOptimisticConcurrencyVersion({
          entityNameAr: 'قاعدة العمولة',
          entityId: existing.id,
          currentVersion: existing.version ?? 1,
          expectedVersion: input.expectedVersion,
        });
        if (!occ.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: occ.reasonAr || 'تعارض إصدار على قاعدة العمولة.',
          };
        }

        const prevSummary = `${existing.code} | ${existing.calculationBasis} | rate=${existing.ratePercent ?? '-'} | fixed=${existing.fixedAmount ?? '-'} | active=${existing.isActive} | v${existing.version}`;
        const updated: CommissionRule = {
          ...existing,
          code: input.code?.trim() || existing.code,
          nameAr: cleanName,
          isActive: input.isActive ?? existing.isActive,
          priority: input.priority ?? existing.priority,
          direction: 'PAYABLE_TO_BENEFICIARY',
          beneficiaryType: input.beneficiaryType,
          specificBeneficiaryId:
            input.specificBeneficiaryId !== undefined
              ? input.specificBeneficiaryId
              : existing.specificBeneficiaryId ?? null,
          scopeContractId:
            input.scopeContractId !== undefined
              ? input.scopeContractId
              : existing.scopeContractId ?? null,
          scopeHotelId:
            input.scopeHotelId !== undefined ? input.scopeHotelId : existing.scopeHotelId ?? null,
          scopeCustomerType:
            input.scopeCustomerType !== undefined
              ? input.scopeCustomerType
              : existing.scopeCustomerType ?? null,
          currency: input.currency,
          calculationBasis: input.calculationBasis,
          contractFormulaType: input.contractFormulaType ?? existing.contractFormulaType,
          sellBaseMode: input.sellBaseMode ?? existing.sellBaseMode ?? DEFAULT_COMMISSION_SELL_BASE_MODE,
          ratePercent: input.ratePercent !== undefined ? input.ratePercent : existing.ratePercent,
          fixedAmount: input.fixedAmount !== undefined ? input.fixedAmount : existing.fixedAmount,
          minCapAmount: input.minCapAmount !== undefined ? input.minCapAmount : existing.minCapAmount,
          maxCapAmount: input.maxCapAmount !== undefined ? input.maxCapAmount : existing.maxCapAmount,
          eligibilityTrigger:
            input.eligibilityTrigger ?? existing.eligibilityTrigger ?? DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
          allowOnCancellationPenalty:
            input.allowOnCancellationPenalty ??
            existing.allowOnCancellationPenalty ??
            DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
          settlementMode:
            input.settlementMode ?? existing.settlementMode ?? DEFAULT_COMMISSION_SETTLEMENT_MODE,
          effectiveFrom: input.effectiveFrom,
          effectiveTo: input.effectiveTo !== undefined ? input.effectiveTo : existing.effectiveTo ?? null,
          notes: input.notes?.trim() ?? existing.notes,
          updatedAt: nowIso,
          version: (existing.version ?? 1) + 1,
        };
        // CRITICAL: Never mutate historical CommissionRecord.calculationSnapshot!
        rules[idx] = updated;

        return {
          outcomeStatus: 'COMPLETED',
          messageAr: `تم تحديث قاعدة العمولة (${updated.nameAr} — v${updated.version}) بنجاح دون تعديل أي لقطات احتساب تاريخية سابقة.`,
          entityId: updated.id,
          referenceNumber: updated.code,
          newVersion: updated.version,
          data: structuredClone(updated),
          auditEntry: {
            userId: params.performedByUserId,
            userName: params.performedBy,
            actionType: 'COMMISSION',
            entityName: 'CommissionRule',
            entityId: updated.id,
            previousValue: prevSummary,
            newValue: `${updated.code} | ${updated.calculationBasis} | rate=${updated.ratePercent ?? '-'} | fixed=${updated.fixedAmount ?? '-'} | active=${updated.isActive} | v${updated.version}`,
            reason: 'تعديل قاعدة عمولة (يسري مستقبلاً فقط دون تعديل اللقطات التاريخية)',
          },
        };
      }

      const code =
        input.code?.trim() ||
        nextSequentialCode(
          'CRUL-',
          rules.map((r) => r.code),
          3
        );
      if (rules.some((r) => r.code.toLowerCase() === code.toLowerCase())) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: رمز قاعدة العمولة (${code}) مستخدم مسبقاً.`,
        };
      }

      const created: CommissionRule = {
        id: `CRULE-${Date.now()}-${rules.length + 1}`,
        code,
        nameAr: cleanName,
        isActive: input.isActive ?? true,
        priority: input.priority ?? 10,
        direction: 'PAYABLE_TO_BENEFICIARY',
        beneficiaryType: input.beneficiaryType,
        specificBeneficiaryId: input.specificBeneficiaryId ?? null,
        scopeContractId: input.scopeContractId ?? null,
        scopeHotelId: input.scopeHotelId ?? null,
        scopeCustomerType: input.scopeCustomerType ?? null,
        currency: input.currency,
        calculationBasis: input.calculationBasis,
        contractFormulaType: input.contractFormulaType,
        sellBaseMode: input.sellBaseMode ?? DEFAULT_COMMISSION_SELL_BASE_MODE,
        ratePercent: input.ratePercent ?? null,
        fixedAmount: input.fixedAmount ?? null,
        minCapAmount: input.minCapAmount ?? null,
        maxCapAmount: input.maxCapAmount ?? null,
        eligibilityTrigger: input.eligibilityTrigger ?? DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
        allowOnCancellationPenalty:
          input.allowOnCancellationPenalty ?? DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
        settlementMode: input.settlementMode ?? DEFAULT_COMMISSION_SETTLEMENT_MODE,
        effectiveFrom: input.effectiveFrom,
        effectiveTo: input.effectiveTo ?? null,
        notes: input.notes?.trim() || undefined,
        createdByUserId: params.performedByUserId,
        createdBy: params.performedBy,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
      };
      rules.unshift(created);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم إنشاء قاعدة العمولة (${created.nameAr} — ${created.code}) بنجاح.`,
        entityId: created.id,
        referenceNumber: created.code,
        newVersion: 1,
        data: structuredClone(created),
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionRule',
          entityId: created.id,
          previousValue: 'NEW',
          newValue: `${created.code} | ${created.beneficiaryType} | ${created.calculationBasis} | trigger=${created.eligibilityTrigger} | ${created.currency}`,
          reason: 'إنشاء قاعدة عمولة جديدة',
        },
      };
    },
  });
}

// ============================================================================
// 3. RESERVATION LIFECYCLE SYNCHRONIZER (IDEMPOTENT & ATOMIC INSIDE DRAFT)
// ============================================================================

interface CandidateBeneficiary {
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName: string;
  beneficiaryUserId: string | null;
}

function discoverCandidateBeneficiariesForReservation(
  draft: CommissionTransactionalState,
  reservation: CustomerReservation
): CandidateBeneficiary[] {
  const candidates: CandidateBeneficiary[] = [];

  if (reservation.salesOwnerUserId) {
    const ownerUser = draft.users.find((u) => u.id === reservation.salesOwnerUserId);
    candidates.push({
      beneficiaryType: 'EMPLOYEE',
      beneficiaryId: reservation.salesOwnerUserId,
      beneficiaryName: reservation.salesOwnerName || ownerUser?.fullName || reservation.salesOwnerUserId,
      beneficiaryUserId: reservation.salesOwnerUserId,
    });
  }

  if (reservation.customerType === 'TRAVEL_AGENCY') {
    const agency = draft.customers.find((c) => c.id === reservation.customerId);
    if (agency) {
      candidates.push({
        beneficiaryType: 'TRAVEL_AGENCY',
        beneficiaryId: agency.id,
        beneficiaryName: agency.tradeName || agency.fullName,
        beneficiaryUserId: null,
      });
    }
  }

  if (reservation.referringPartnerId) {
    const partner = (draft.commissionPartners ?? []).find(
      (p) => p.id === reservation.referringPartnerId && p.isActive && !p.archivedAt
    );
    if (partner) {
      candidates.push({
        beneficiaryType: 'EXTERNAL_PARTNER',
        beneficiaryId: partner.id,
        beneficiaryName: partner.tradeName || partner.fullName,
        beneficiaryUserId: partner.linkedUserId ?? null,
      });
    }
  }

  return candidates;
}

/**
 * Idempotent reservation-lifecycle commission synchronizer invoked inside the SAME
 * commit draft as reservation creation, supplier offer selection, payment collection,
 * check-out completion, amendment, supply cost amendment, cancellation, and No-Show.
 *
 * Guarantees:
 * - Zero overhead and zero side effects when no active rules or linked commission records exist.
 * - Never duplicates commission records on replay or repeat sync.
 * - Respects frozen `calculationSnapshot` on recalculations.
 * - Default trigger (`ON_CHECK_OUT_COMPLETED_AND_PAID`) requires BOTH check-out AND full customer payment.
 * - Never prematurely transitions to ELIGIBLE on supplier confirmation alone.
 */
export function syncReservationCommissionsInDraftPure(params: {
  draft: CommissionTransactionalState;
  reservationId: string;
  event: CommissionLifecycleSyncEvent;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  createdRecordIds: string[];
  updatedRecordIds: string[];
} {
  const { draft, reservationId, event, performedByUserId, performedBy } = params;
  const nowIso = params.nowIso ?? new Date().toISOString();
  const createdRecordIds: string[] = [];
  const updatedRecordIds: string[] = [];

  ensureCommissionCollectionsInDraft(draft);

  const reservation = draft.reservations.find((r) => r.id === reservationId);
  if (!reservation) {
    return { createdRecordIds, updatedRecordIds };
  }

  const activeRules = (draft.commissionRules ?? []).filter(
    (r) => r.isActive && !r.archivedAt && r.direction === 'PAYABLE_TO_BENEFICIARY'
  );
  const existingForRes = (draft.commissionRecords ?? []).filter(
    (rec) => rec.reservationId === reservationId
  );

  // Fast exit: no active rules AND no existing commission records for this reservation -> zero side effects
  if (activeRules.length === 0 && existingForRes.length === 0) {
    return { createdRecordIds, updatedRecordIds };
  }

  const records = draft.commissionRecords!;
  const isTerminalNonRevenue =
    reservation.status === 'CANCELLED' ||
    reservation.status === 'NO_SHOW' ||
    reservation.status === 'REJECTED' ||
    reservation.status === 'EXPIRED';

  // Step A: Generate missing PROJECTED commission records from matching active rules (non-terminal only)
  if (
    !isTerminalNonRevenue &&
    activeRules.length > 0 &&
    (event === 'RESERVATION_CREATED' ||
      event === 'QUOTATION_CONVERTED' ||
      event === 'SUPPLIER_OFFER_SELECTED' ||
      event === 'SUPPLIER_STATUS_UPDATED' ||
      event === 'RESERVATION_AMENDED' ||
      event === 'RESERVATION_STATUS_UPDATED')
  ) {
    const candidates = discoverCandidateBeneficiariesForReservation(draft, reservation);
    for (const cand of candidates) {
      const uniqueCheck = validateCommissionBeneficiaryUniquenessPure({
        existingRecords: records,
        reservationId: reservation.id,
        beneficiaryType: cand.beneficiaryType,
        beneficiaryId: cand.beneficiaryId,
      });
      if (!uniqueCheck.allowed) {
        continue;
      }

      const selection = selectApplicableCommissionRulePure({
        rules: activeRules,
        reservation,
        beneficiaryType: cand.beneficiaryType,
        beneficiaryId: cand.beneficiaryId,
        evaluationDateYmd: reservation.createdAt.slice(0, 10),
      });
      if (!selection.matched || !selection.selectedRule) {
        continue;
      }

      const commissionNumber = nextSequentialCode(
        `COM-${nowIso.slice(0, 4)}-`,
        records.map((r) => r.commissionNumber),
        3
      );
      const recordId = `COMREC-${Date.now()}-${records.length + 1}`;
      const built = createProjectedCommissionRecordPure({
        id: recordId,
        commissionNumber,
        reservation,
        beneficiaryType: cand.beneficiaryType,
        beneficiaryId: cand.beneficiaryId,
        beneficiaryName: cand.beneficiaryName,
        beneficiaryUserId: cand.beneficiaryUserId,
        rule: selection.selectedRule,
        existingRecords: records,
        createdByUserId: performedByUserId,
        createdBy: performedBy,
        nowIso,
      });

      if (built.success && built.record) {
        records.unshift(built.record);
        createdRecordIds.push(built.record.id);
        appendCommissionAudit({
          draft,
          userId: performedByUserId,
          userName: performedBy,
          entityName: 'CommissionRecord',
          entityId: built.record.id,
          previousValue: 'NONE',
          newValue: `${built.record.commissionNumber} | PROJECTED | ${built.record.currentApprovedAmount} ${built.record.currency} | rule=${selection.selectedRule.code}`,
          reason: `توليد تلقائي لعمولة متوقعة (${event}) للحجز ${reservation.reservationNumber}`,
          nowIso,
        });
      }
    }
  }

  // Step B: Reconcile all non-terminal commission records for this reservation
  const targetRecords = records.filter(
    (rec) =>
      rec.reservationId === reservation.id &&
      rec.status !== 'CANCELLED' &&
      rec.status !== 'REVERSED'
  );

  for (const rec of targetRecords) {
    // Case 1: Reservation Cancelled / No-Show / Rejected / Expired
    if (isTerminalNonRevenue) {
      const eventType: 'CANCELLATION' | 'NO_SHOW' =
        reservation.status === 'NO_SHOW' ? 'NO_SHOW' : 'CANCELLATION';
      const preview = previewCommissionCancellationOrNoShowImpactPure({
        record: rec,
        reservation,
        eventType,
        nowIso,
      });

      const prevAmount = rec.currentApprovedAmount;
      const prevStatus = rec.status;
      const newEntitledCents = toCommissionCents(preview.recalculatedAmount);
      const paidCents = toCommissionCents(rec.paidAmount);
      const offsetAppliedCents = toCommissionCents(rec.clawbackOffsetAppliedAmount ?? 0);
      const clawbackSettledCents = toCommissionCents(rec.clawbackSettledAmount ?? 0);

      let nextStatus = rec.status;
      let nextRemainingCents = 0;
      let nextClawbackDueCents = 0;

      if (paidCents > newEntitledCents) {
        const openClawbackCents = Math.max(0, paidCents - newEntitledCents - clawbackSettledCents);
        nextClawbackDueCents = openClawbackCents;
        nextRemainingCents = 0;
        nextStatus =
          openClawbackCents > 0
            ? 'CLAWBACK_DUE'
            : newEntitledCents > 0
              ? 'PAID'
              : 'CANCELLED';
      } else if (newEntitledCents === 0) {
        nextStatus = 'CANCELLED';
        nextRemainingCents = 0;
        nextClawbackDueCents = 0;
      } else {
        // Custom rule allowOnCancellationPenalty = true with actually collected penalty > 0
        nextClawbackDueCents = 0;
        const openPayableCents = Math.max(0, newEntitledCents - paidCents - offsetAppliedCents);
        if (prevStatus === 'APPROVED' || prevStatus === 'PARTIALLY_PAID' || prevStatus === 'PAID') {
          if (openPayableCents === 0) {
            nextStatus = 'PAID';
            nextRemainingCents = 0;
          } else if (paidCents > 0) {
            nextStatus = 'PARTIALLY_PAID';
            nextRemainingCents = openPayableCents;
          } else {
            nextStatus = 'APPROVED';
            nextRemainingCents = openPayableCents;
          }
        } else {
          nextStatus = 'ELIGIBLE';
          nextRemainingCents = 0;
        }
      }

      const amountChanged = toCommissionCents(prevAmount) !== newEntitledCents;
      const statusChanged = prevStatus !== nextStatus;
      const clawbackChanged = toCommissionCents(rec.clawbackDueAmount) !== nextClawbackDueCents;

      if (amountChanged || statusChanged || clawbackChanged) {
        rec.currentApprovedAmount = fromCommissionCents(newEntitledCents);
        rec.remainingPayableAmount = fromCommissionCents(nextRemainingCents);
        rec.clawbackDueAmount = fromCommissionCents(nextClawbackDueCents);
        rec.status = nextStatus;
        rec.requiresReapproval = false;
        if (preview.updatedSnapshot) {
          rec.calculationSnapshot = preview.updatedSnapshot;
        }
        if (nextStatus === 'ELIGIBLE' && !rec.eligibleAt) {
          rec.eligibleAt = nowIso;
        }
        if (nextStatus === 'CANCELLED') {
          rec.cancelledAt = nowIso;
          rec.cancelledBy = performedBy;
          rec.cancelledByUserId = performedByUserId;
          rec.cancellationReason = preview.summaryAr;
        }
        if (amountChanged) {
          rec.adjustments.push({
            id: `CADJ-${Date.now()}-${rec.adjustments.length + 1}`,
            timestamp: nowIso,
            reasonType: preview.adjustmentReasonType,
            previousAmount: prevAmount,
            newAmount: rec.currentApprovedAmount,
            deltaAmount: fromCommissionCents(newEntitledCents - toCommissionCents(prevAmount)),
            linkedEventId: reservation.id,
            reason: preview.summaryAr,
            performedByUserId,
            performedBy,
          });
        }
        rec.version = (rec.version ?? 1) + 1;
        rec.updatedAt = nowIso;
        updatedRecordIds.push(rec.id);

        appendCommissionAudit({
          draft,
          userId: performedByUserId,
          userName: performedBy,
          entityName: 'CommissionRecord',
          entityId: rec.id,
          previousValue: `${prevStatus} | entitled=${prevAmount} | clawback=${rec.clawbackDueAmount}`,
          newValue: `${rec.status} | entitled=${rec.currentApprovedAmount} | clawback=${rec.clawbackDueAmount}`,
          reason: preview.summaryAr,
          nowIso,
        });
      }
      continue;
    }

    // Case 2: Reservation Amendment / Supply-Cost Confirmation / Cost Amendment
    if (
      event === 'RESERVATION_AMENDED' ||
      event === 'SUPPLY_COST_AMENDED' ||
      event === 'SUPPLIER_OFFER_SELECTED' ||
      event === 'SUPPLIER_STATUS_UPDATED'
    ) {
      const reasonType =
        event === 'RESERVATION_AMENDED' ? 'RESERVATION_AMENDMENT' : 'SUPPLY_COST_AMENDMENT';
      const recalc = previewCommissionAmendmentRecalculationPure({
        record: rec,
        amendedReservation: reservation,
        reasonType,
        nowIso,
      });

      if (recalc.valid && recalc.updatedSnapshot) {
        const prevAmount = rec.currentApprovedAmount;
        const prevStatus = rec.status;
        const newEntitledCents = toCommissionCents(recalc.recalculatedAmount);
        const paidCents = toCommissionCents(rec.paidAmount);
        const offsetAppliedCents = toCommissionCents(rec.clawbackOffsetAppliedAmount ?? 0);
        const clawbackSettledCents = toCommissionCents(rec.clawbackSettledAmount ?? 0);

        const snapshotFinalizationChanged =
          recalc.updatedSnapshot.isSupplyCostFinalized !==
          rec.calculationSnapshot.isSupplyCostFinalized;
        const amountChanged = toCommissionCents(prevAmount) !== newEntitledCents;

        if (amountChanged || snapshotFinalizationChanged || recalc.recommendedStatus !== prevStatus) {
          rec.currentApprovedAmount = fromCommissionCents(newEntitledCents);
          rec.calculationSnapshot = recalc.updatedSnapshot;

          if (paidCents > newEntitledCents) {
            const openClawbackCents = Math.max(
              0,
              paidCents - newEntitledCents - clawbackSettledCents
            );
            rec.clawbackDueAmount = fromCommissionCents(openClawbackCents);
            rec.remainingPayableAmount = 0;
            rec.status =
              openClawbackCents > 0
                ? 'CLAWBACK_DUE'
                : newEntitledCents > 0
                  ? 'PAID'
                  : 'CANCELLED';
            rec.requiresReapproval = false;
          } else {
            rec.clawbackDueAmount = 0;
            rec.requiresReapproval = recalc.requiresReapproval;
            if (recalc.requiresReapproval) {
              // Upward increase after prior approval MUST return to ELIGIBLE for formal re-approval
              rec.status = 'ELIGIBLE';
              rec.remainingPayableAmount = 0;
              rec.eligibleAt = rec.eligibleAt ?? nowIso;
            } else if (
              recalc.recommendedStatus === 'APPROVED' ||
              recalc.recommendedStatus === 'PARTIALLY_PAID'
            ) {
              const remCents = Math.max(0, newEntitledCents - paidCents - offsetAppliedCents);
              rec.remainingPayableAmount = fromCommissionCents(remCents);
              rec.status =
                remCents === 0 && paidCents + offsetAppliedCents > 0
                  ? 'PAID'
                  : paidCents > 0
                    ? 'PARTIALLY_PAID'
                    : 'APPROVED';
            } else {
              rec.status = recalc.recommendedStatus;
              rec.remainingPayableAmount = 0;
            }
          }

          if (amountChanged) {
            rec.adjustments.push({
              id: `CADJ-${Date.now()}-${rec.adjustments.length + 1}`,
              timestamp: nowIso,
              reasonType,
              previousAmount: prevAmount,
              newAmount: rec.currentApprovedAmount,
              deltaAmount: fromCommissionCents(newEntitledCents - toCommissionCents(prevAmount)),
              linkedEventId: reservation.id,
              reason: recalc.summaryAr,
              performedByUserId,
              performedBy,
            });
          }

          rec.version = (rec.version ?? 1) + 1;
          rec.updatedAt = nowIso;
          updatedRecordIds.push(rec.id);

          appendCommissionAudit({
            draft,
            userId: performedByUserId,
            userName: performedBy,
            entityName: 'CommissionRecord',
            entityId: rec.id,
            previousValue: `${prevStatus} | entitled=${prevAmount}`,
            newValue: `${rec.status} | entitled=${rec.currentApprovedAmount} | reapproval=${Boolean(rec.requiresReapproval)} | clawback=${rec.clawbackDueAmount}`,
            reason: recalc.summaryAr,
            nowIso,
          });
        }
      }
    }

    // Case 3: Eligibility Transition Check (PROJECTED <-> ELIGIBLE)
    if (rec.status === 'PROJECTED' || (rec.status === 'ELIGIBLE' && !rec.requiresReapproval)) {
      const eligibility = evaluateCommissionEligibilityPure({
        record: rec,
        reservation,
        linkedCustomerInvoices: draft.customerInvoices ?? [],
        nowIso,
      });

      if (rec.status === 'PROJECTED' && eligibility.eligible) {
        rec.status = 'ELIGIBLE';
        rec.eligibleAt = nowIso;
        rec.version = (rec.version ?? 1) + 1;
        rec.updatedAt = nowIso;
        if (!updatedRecordIds.includes(rec.id)) updatedRecordIds.push(rec.id);

        appendCommissionAudit({
          draft,
          userId: performedByUserId,
          userName: performedBy,
          entityName: 'CommissionRecord',
          entityId: rec.id,
          previousValue: 'PROJECTED',
          newValue: `ELIGIBLE | ${rec.currentApprovedAmount} ${rec.currency}`,
          reason: `${eligibility.reasonAr} (${event})`,
          nowIso,
        });
      } else if (
        rec.status === 'ELIGIBLE' &&
        !rec.requiresReapproval &&
        !eligibility.eligible &&
        eligibility.blockingCode !== 'ALREADY_TERMINAL'
      ) {
        rec.status = 'PROJECTED';
        rec.eligibleAt = null;
        rec.version = (rec.version ?? 1) + 1;
        rec.updatedAt = nowIso;
        if (!updatedRecordIds.includes(rec.id)) updatedRecordIds.push(rec.id);

        appendCommissionAudit({
          draft,
          userId: performedByUserId,
          userName: performedBy,
          entityName: 'CommissionRecord',
          entityId: rec.id,
          previousValue: 'ELIGIBLE',
          newValue: 'PROJECTED',
          reason: `تراجع حالة الاستحقاق بعد (${event}): ${eligibility.reasonAr}`,
          nowIso,
        });
      }
    }
  }

  return { createdRecordIds, updatedRecordIds };
}

// ============================================================================
// 4. MANUAL / EXPLICIT COMMISSION RECORD CREATION & DOCUMENTED ADJUSTMENT
// ============================================================================

export interface CreateCommissionRecordInput {
  reservationId: string;
  beneficiaryType: CommissionBeneficiaryType;
  beneficiaryId: string;
  beneficiaryName?: string;
  beneficiaryUserId?: string | null;
  ruleId?: string | null;
  manualOverride?: {
    amount: number;
    reason: string;
    eligibilityTrigger?: CommissionEligibilityTrigger;
    allowOnCancellationPenalty?: boolean;
  };
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function createCommissionRecordTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: CreateCommissionRecordInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CommissionRecord>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const fingerprint = computeOperationFingerprint('CREATE_COMMISSION_RECORD', {
    reservationId: input.reservationId,
    beneficiaryType: input.beneficiaryType,
    beneficiaryId: input.beneficiaryId,
    ruleId: input.ruleId ?? null,
    manualAmount: input.manualOverride?.amount ?? null,
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-CREATE-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<TState, CommissionRecord>({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'CREATE_COMMISSION_RECORD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const reservation = draft.reservations.find((r) => r.id === input.reservationId);
      if (!reservation) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: الحجز (${input.reservationId}) غير موجود.`,
        };
      }

      if (
        reservation.status === 'CANCELLED' ||
        reservation.status === 'NO_SHOW' ||
        reservation.status === 'REJECTED' ||
        reservation.status === 'EXPIRED'
      ) {
        const allowPen = Boolean(input.manualOverride?.allowOnCancellationPenalty);
        if (!allowPen) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `لا يمكن إنشاء عمولة جديدة على حجز حالته (${reservation.status}) وفق القواعد المعتمدة.`,
          };
        }
      }

      // Resolve beneficiary name & linked user id cleanly
      let resolvedName = input.beneficiaryName?.trim() || '';
      let resolvedUserId: string | null = input.beneficiaryUserId ?? null;

      if (input.beneficiaryType === 'EMPLOYEE') {
        const user = draft.users.find((u) => u.id === input.beneficiaryId);
        if (!user) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: الموظف المستفيد (${input.beneficiaryId}) غير موجود.`,
          };
        }
        resolvedName = resolvedName || user.fullName;
        resolvedUserId = user.id;
      } else if (input.beneficiaryType === 'TRAVEL_AGENCY') {
        const cust = draft.customers.find((c) => c.id === input.beneficiaryId);
        if (!cust || cust.type !== 'TRAVEL_AGENCY') {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: وكالة السفر المستفيدة (${input.beneficiaryId}) غير موجودة أو ليست من نوع وكالة سفر.`,
          };
        }
        resolvedName = resolvedName || cust.tradeName || cust.fullName;
        resolvedUserId = null;
      } else {
        const partner = (draft.commissionPartners ?? []).find((p) => p.id === input.beneficiaryId);
        if (!partner || !partner.isActive) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: الشريك الخارجي (${input.beneficiaryId}) غير موجود أو غير نشط.`,
          };
        }
        resolvedName = resolvedName || partner.tradeName || partner.fullName;
        resolvedUserId = partner.linkedUserId ?? null;
      }

      let selectedRule: CommissionRule | null = null;
      if (!input.manualOverride) {
        if (input.ruleId) {
          selectedRule =
            (draft.commissionRules ?? []).find((r) => r.id === input.ruleId && r.isActive) ?? null;
          if (!selectedRule) {
            return {
              outcomeStatus: 'FAILED',
              messageAr: `فشلت العملية: قاعدة العمولة المحددة (${input.ruleId}) غير موجودة أو غير نشطة.`,
            };
          }
          if (selectedRule.currency !== reservation.currency) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr: `تعارض عملة: عملة القاعدة (${selectedRule.currency}) لا تطابق عملة الحجز (${reservation.currency}).`,
            };
          }
        } else {
          const selection = selectApplicableCommissionRulePure({
            rules: draft.commissionRules ?? [],
            reservation,
            beneficiaryType: input.beneficiaryType,
            beneficiaryId: input.beneficiaryId,
            evaluationDateYmd: reservation.createdAt.slice(0, 10),
          });
          if (!selection.matched || !selection.selectedRule) {
            return {
              outcomeStatus: 'FAILED',
              messageAr: selection.selectionReasonAr,
            };
          }
          selectedRule = selection.selectedRule;
        }
      }

      const records = draft.commissionRecords!;
      const commissionNumber = nextSequentialCode(
        `COM-${nowIso.slice(0, 4)}-`,
        records.map((r) => r.commissionNumber),
        3
      );
      const recordId = `COMREC-${Date.now()}-${records.length + 1}`;

      const built = createProjectedCommissionRecordPure({
        id: recordId,
        commissionNumber,
        reservation,
        beneficiaryType: input.beneficiaryType,
        beneficiaryId: input.beneficiaryId,
        beneficiaryName: resolvedName,
        beneficiaryUserId: resolvedUserId,
        rule: selectedRule,
        manualOverride: input.manualOverride
          ? {
              currency: reservation.currency,
              manualAmount: input.manualOverride.amount,
              reason: input.manualOverride.reason,
            }
          : undefined,
        existingRecords: records,
        createdByUserId: params.performedByUserId,
        createdBy: params.performedBy,
        nowIso,
        idempotencyKey: idemKey,
      });

      if (!built.success || !built.record) {
        return {
          outcomeStatus: built.errorCode === 'DUPLICATE_BENEFICIARY_COMMISSION' ? 'CONFLICT' : 'FAILED',
          messageAr: built.errorMessageAr || 'فشل إنشاء سجل العمولة.',
        };
      }

      if (input.manualOverride?.eligibilityTrigger) {
        built.record.eligibilityTrigger = input.manualOverride.eligibilityTrigger;
      }
      if (input.manualOverride?.allowOnCancellationPenalty !== undefined) {
        built.record.allowOnCancellationPenalty = input.manualOverride.allowOnCancellationPenalty;
      }

      // Immediately evaluate eligibility ONLY if reservation already meets ALL trigger conditions
      const eligibility = evaluateCommissionEligibilityPure({
        record: built.record,
        reservation,
        linkedCustomerInvoices: draft.customerInvoices ?? [],
        nowIso,
      });
      if (eligibility.eligible) {
        built.record.status = 'ELIGIBLE';
        built.record.eligibleAt = nowIso;
      }

      records.unshift(built.record);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تسجيل العمولة (${built.record.commissionNumber}) بحالة (${built.record.status}) بمبلغ ${built.record.currentApprovedAmount} ${built.record.currency}.`,
        entityId: built.record.id,
        referenceNumber: built.record.commissionNumber,
        newVersion: built.record.version,
        data: structuredClone(built.record),
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionRecord',
          entityId: built.record.id,
          previousValue: 'NONE',
          newValue: `${built.record.commissionNumber} | ${built.record.status} | ${built.record.currentApprovedAmount} ${built.record.currency} | beneficiary=${built.record.beneficiaryName}`,
          reason: input.manualOverride?.reason || `تسجيل عمولة للحجز ${reservation.reservationNumber}`,
        },
      };
    },
  });
}

export interface AdjustCommissionRecordInput {
  commissionRecordId: string;
  newAmount: number;
  reason: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function adjustCommissionRecordTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: AdjustCommissionRecordInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CommissionRecord>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const existingRecVer =
    params.state.commissionRecords?.find((r) => r.id === input.commissionRecordId)?.version ?? 0;
  const fingerprint = computeOperationFingerprint('ADJUST_COMMISSION_RECORD', {
    commissionRecordId: input.commissionRecordId,
    ver: existingRecVer,
    newAmount: fromCommissionCents(toCommissionCents(input.newAmount)),
    reason: input.reason.trim(),
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-ADJ-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<TState, CommissionRecord>({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'ADJUST_COMMISSION_RECORD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const cleanReason = input.reason.trim();
      if (cleanReason.length < 5) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: لا يُسمح بأي تعديل على مبلغ العمولة دون سبب موثق (5 أحرف على الأقل).',
        };
      }
      if (!Number.isFinite(input.newAmount) || input.newAmount < 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: المبلغ الجديد للعمولة يجب أن يكون رقماً غير سالب.',
        };
      }

      const rec = draft.commissionRecords!.find((r) => r.id === input.commissionRecordId);
      if (!rec) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: سجل العمولة (${input.commissionRecordId}) غير موجود.`,
        };
      }
      if (rec.status === 'CANCELLED' || rec.status === 'REVERSED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن تعديل سجل عمولة نهائي بحالة (${rec.status}).`,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'سجل العمولة',
        entityId: rec.id,
        currentVersion: rec.version ?? 1,
        expectedVersion: input.expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr || 'تعارض إصدار على سجل العمولة.',
        };
      }

      const prevAmount = rec.currentApprovedAmount;
      const prevStatus = rec.status;
      const newCents = toCommissionCents(input.newAmount);
      const prevCents = toCommissionCents(prevAmount);
      const paidCents = toCommissionCents(rec.paidAmount);
      const offsetAppliedCents = toCommissionCents(rec.clawbackOffsetAppliedAmount ?? 0);
      const clawbackSettledCents = toCommissionCents(rec.clawbackSettledAmount ?? 0);

      if (newCents === prevCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'المبلغ الجديد مطابق للمبلغ الحالي للعمولة ولا يوجد تعديل فعلي.',
        };
      }

      rec.currentApprovedAmount = fromCommissionCents(newCents);

      if (paidCents > newCents) {
        const openClawbackCents = Math.max(0, paidCents - newCents - clawbackSettledCents);
        rec.clawbackDueAmount = fromCommissionCents(openClawbackCents);
        rec.remainingPayableAmount = 0;
        rec.status =
          openClawbackCents > 0 ? 'CLAWBACK_DUE' : newCents > 0 ? 'PAID' : 'CANCELLED';
        rec.requiresReapproval = false;
      } else if (
        newCents > prevCents &&
        (prevStatus === 'APPROVED' || prevStatus === 'PARTIALLY_PAID' || prevStatus === 'PAID')
      ) {
        // Increasing an already-approved commission MUST require re-approval (no silent increase!)
        rec.status = 'ELIGIBLE';
        rec.requiresReapproval = true;
        rec.remainingPayableAmount = 0;
        rec.clawbackDueAmount = 0;
      } else if (prevStatus === 'APPROVED' || prevStatus === 'PARTIALLY_PAID') {
        rec.clawbackDueAmount = 0;
        const remCents = Math.max(0, newCents - paidCents - offsetAppliedCents);
        rec.remainingPayableAmount = fromCommissionCents(remCents);
        rec.status =
          remCents === 0 && paidCents + offsetAppliedCents > 0
            ? 'PAID'
            : paidCents > 0
              ? 'PARTIALLY_PAID'
              : 'APPROVED';
      } else {
        rec.clawbackDueAmount = 0;
        rec.remainingPayableAmount = 0;
      }

      const adjEntry: CommissionAdjustmentEntry = {
        id: `CADJ-${Date.now()}-${rec.adjustments.length + 1}`,
        timestamp: nowIso,
        reasonType: 'MANUAL_CORRECTION',
        previousAmount: prevAmount,
        newAmount: rec.currentApprovedAmount,
        deltaAmount: fromCommissionCents(newCents - prevCents),
        reason: cleanReason,
        performedByUserId: params.performedByUserId,
        performedBy: params.performedBy,
      };
      rec.adjustments.push(adjEntry);
      rec.version = (rec.version ?? 1) + 1;
      rec.updatedAt = nowIso;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم توثيق تعديل العمولة (${rec.commissionNumber}) من ${prevAmount} إلى ${rec.currentApprovedAmount} ${rec.currency} (الحالة: ${rec.status}).`,
        entityId: rec.id,
        referenceNumber: rec.commissionNumber,
        newVersion: rec.version,
        data: structuredClone(rec),
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionRecord',
          entityId: rec.id,
          previousValue: `${prevStatus} | amount=${prevAmount}`,
          newValue: `${rec.status} | amount=${rec.currentApprovedAmount} | reapproval=${Boolean(rec.requiresReapproval)} | clawback=${rec.clawbackDueAmount}`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// 5. APPROVAL (MAKER-CHECKER + SINGLE-OWNER EXCEPTION), REJECTION & CANCELLATION
// ============================================================================

export interface ApproveCommissionRecordInput {
  commissionRecordId: string;
  approvalNotes?: string;
  singleOwnerExceptionReason?: string | null;
  expectedVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function approveCommissionRecordTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: ApproveCommissionRecordInput;
  approverUserId: string;
  approverName: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CommissionRecord>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const existingRec = params.state.commissionRecords?.find(
    (r) => r.id === input.commissionRecordId
  );
  const fingerprint = computeOperationFingerprint('APPROVE_COMMISSION_RECORD', {
    commissionRecordId: input.commissionRecordId,
    ver: existingRec?.version ?? 0,
    entitledAmount: existingRec?.currentApprovedAmount ?? 0,
    approverUserId: params.approverUserId,
    approvalNotes: (input.approvalNotes ?? '').trim(),
    singleOwnerExceptionReason: (input.singleOwnerExceptionReason ?? '').trim(),
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-APPROVE-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<TState, CommissionRecord>({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'APPROVE_COMMISSION_RECORD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const rec = draft.commissionRecords!.find((r) => r.id === input.commissionRecordId);
      if (!rec) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: سجل العمولة (${input.commissionRecordId}) غير موجود.`,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'سجل العمولة',
        entityId: rec.id,
        currentVersion: rec.version ?? 1,
        expectedVersion: input.expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr || 'تعارض إصدار أثناء اعتماد العمولة.',
        };
      }

      // Strict state machine guard: ONLY ELIGIBLE can be approved!
      const transition = validateCommissionStatusTransitionPure(rec.status, 'APPROVED');
      if (!transition.allowed || rec.status !== 'ELIGIBLE') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr:
            rec.status === 'PROJECTED'
              ? 'لا يمكن اعتماد عمولة بحالة (PROJECTED) قبل تحقق شروط الاستحقاق (ELIGIBLE).'
              : transition.reasonAr,
        };
      }

      const reservation = draft.reservations.find((r) => r.id === rec.reservationId);
      if (!reservation) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `تعذر العثور على الحجز المرتبط بالعمولة (${rec.reservationId}).`,
        };
      }

      const eligibility = evaluateCommissionEligibilityPure({
        record: rec,
        reservation,
        linkedCustomerInvoices: draft.customerInvoices ?? [],
        nowIso,
      });
      if (!eligibility.eligible) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن اعتماد العمولة لعدم استيفاء شرط الاستحقاق: ${eligibility.reasonAr}`,
        };
      }

      // Maker-Checker + Single-Owner Exception enforcement
      const governance = evaluateCommissionApprovalGovernancePure({
        record: rec,
        approverUserId: params.approverUserId,
        users: draft.users,
        roles: draft.roles,
        singleOwnerExceptionReason: input.singleOwnerExceptionReason,
      });
      if (!governance.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: governance.messageAr,
        };
      }

      const prevStatus = rec.status;
      const approvedCents = toCommissionCents(rec.currentApprovedAmount);
      const paidCents = toCommissionCents(rec.paidAmount);
      const offsetAppliedCents = toCommissionCents(rec.clawbackOffsetAppliedAmount ?? 0);
      const remCents = Math.max(0, approvedCents - paidCents - offsetAppliedCents);

      rec.remainingPayableAmount = fromCommissionCents(remCents);
      rec.status =
        remCents === 0 && paidCents + offsetAppliedCents > 0
          ? 'PAID'
          : paidCents > 0
            ? 'PARTIALLY_PAID'
            : 'APPROVED';
      rec.approvedByUserId = params.approverUserId;
      rec.approvedBy = params.approverName;
      rec.approvedAt = nowIso;
      rec.approvalNotes = input.approvalNotes?.trim() || null;
      rec.approvedViaSingleOwnerException = governance.governanceMode === 'SINGLE_OWNER_EXCEPTION';
      rec.singleOwnerExceptionReason =
        governance.governanceMode === 'SINGLE_OWNER_EXCEPTION'
          ? (input.singleOwnerExceptionReason ?? '').trim()
          : null;
      rec.requiresReapproval = false;
      rec.version = (rec.version ?? 1) + 1;
      rec.updatedAt = nowIso;

      const auditReason =
        governance.requiresAuditWarning && governance.auditWarningAr
          ? governance.auditWarningAr
          : input.approvalNotes?.trim() ||
            `اعتماد رسمي للعمولة ${rec.commissionNumber} وفق الرقابة الثنائية القياسية`;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم اعتماد العمولة (${rec.commissionNumber}) بمبلغ ${rec.currentApprovedAmount} ${rec.currency} (المتبقي للصرف: ${rec.remainingPayableAmount} ${rec.currency}).`,
        entityId: rec.id,
        referenceNumber: rec.commissionNumber,
        newVersion: rec.version,
        data: structuredClone(rec),
        auditEntry: {
          userId: params.approverUserId,
          userName: params.approverName,
          actionType: 'COMMISSION',
          entityName: 'CommissionRecord',
          entityId: rec.id,
          previousValue: `${prevStatus} | payable=0`,
          newValue: `${rec.status} | approved=${rec.currentApprovedAmount} ${rec.currency} | payable=${rec.remainingPayableAmount} | mode=${governance.governanceMode}`,
          reason: auditReason,
        },
      };
    },
  });
}

export interface RejectCommissionRecordInput {
  commissionRecordId: string;
  reason: string;
  cancelRecord?: boolean;
  expectedVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function rejectCommissionRecordTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: RejectCommissionRecordInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CommissionRecord>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const existingRecVer =
    params.state.commissionRecords?.find((r) => r.id === input.commissionRecordId)?.version ?? 0;
  const fingerprint = computeOperationFingerprint('REJECT_COMMISSION_RECORD', {
    commissionRecordId: input.commissionRecordId,
    ver: existingRecVer,
    reason: input.reason.trim(),
    cancelRecord: Boolean(input.cancelRecord),
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-REJECT-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<TState, CommissionRecord>({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'REJECT_COMMISSION_RECORD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const cleanReason = input.reason.trim();
      if (cleanReason.length < 5) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب تدوين سبب رفض العمولة (5 أحرف على الأقل).',
        };
      }

      const rec = draft.commissionRecords!.find((r) => r.id === input.commissionRecordId);
      if (!rec) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: سجل العمولة (${input.commissionRecordId}) غير موجود.`,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'سجل العمولة',
        entityId: rec.id,
        currentVersion: rec.version ?? 1,
        expectedVersion: input.expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr || 'تعارض إصدار أثناء رفض العمولة.',
        };
      }

      if (rec.status !== 'ELIGIBLE') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن رفض اعتماد العمولة إلا وهي بحالة (ELIGIBLE)، والحالة الحالية هي (${rec.status}).`,
        };
      }
      if (toCommissionCents(rec.paidAmount) > 0) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'لا يمكن رفض عمولة سبق صرف جزء منها نقداً.',
        };
      }

      const prevStatus = rec.status;
      const nextStatus = input.cancelRecord ? 'CANCELLED' : 'PROJECTED';
      rec.status = nextStatus;
      rec.remainingPayableAmount = 0;
      rec.rejectedByUserId = params.performedByUserId;
      rec.rejectedBy = params.performedBy;
      rec.rejectedAt = nowIso;
      rec.rejectionReason = cleanReason;
      if (nextStatus === 'CANCELLED') {
        rec.cancelledByUserId = params.performedByUserId;
        rec.cancelledBy = params.performedBy;
        rec.cancelledAt = nowIso;
        rec.cancellationReason = cleanReason;
      }
      rec.version = (rec.version ?? 1) + 1;
      rec.updatedAt = nowIso;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم رفض اعتماد العمولة (${rec.commissionNumber}) وتحديث حالتها إلى (${nextStatus}).`,
        entityId: rec.id,
        referenceNumber: rec.commissionNumber,
        newVersion: rec.version,
        data: structuredClone(rec),
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionRecord',
          entityId: rec.id,
          previousValue: prevStatus,
          newValue: `${nextStatus} | rejectedBy=${params.performedBy}`,
          reason: cleanReason,
        },
      };
    },
  });
}

export interface CancelCommissionRecordInput {
  commissionRecordId: string;
  reason: string;
  expectedVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function cancelCommissionRecordTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: CancelCommissionRecordInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<CommissionRecord>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const fingerprint = computeOperationFingerprint('CANCEL_COMMISSION_RECORD', {
    commissionRecordId: input.commissionRecordId,
    reason: input.reason.trim(),
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-CANCEL-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<TState, CommissionRecord>({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'CANCEL_COMMISSION_RECORD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const cleanReason = input.reason.trim();
      if (cleanReason.length < 5) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: سبب إلغاء العمولة مطلوب (5 أحرف على الأقل).',
        };
      }

      const rec = draft.commissionRecords!.find((r) => r.id === input.commissionRecordId);
      if (!rec) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: سجل العمولة (${input.commissionRecordId}) غير موجود.`,
        };
      }

      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'سجل العمولة',
        entityId: rec.id,
        currentVersion: rec.version ?? 1,
        expectedVersion: input.expectedVersion,
      });
      if (!occ.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: occ.reasonAr || 'تعارض إصدار أثناء إلغاء العمولة.',
        };
      }

      const transition = validateCommissionStatusTransitionPure(rec.status, 'CANCELLED');
      if (!transition.allowed || toCommissionCents(rec.paidAmount) > 0) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr:
            toCommissionCents(rec.paidAmount) > 0
              ? 'لا يمكن إلغاء عمولة سبق صرف مبلغ منها نقداً؛ استخدم عكس الصرف أو تحصيل الاسترداد (Clawback).'
              : transition.reasonAr,
        };
      }

      const prevStatus = rec.status;
      rec.status = 'CANCELLED';
      rec.remainingPayableAmount = 0;
      rec.cancelledByUserId = params.performedByUserId;
      rec.cancelledBy = params.performedBy;
      rec.cancelledAt = nowIso;
      rec.cancellationReason = cleanReason;
      rec.version = (rec.version ?? 1) + 1;
      rec.updatedAt = nowIso;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم إلغاء سجل العمولة (${rec.commissionNumber}) بنجاح.`,
        entityId: rec.id,
        referenceNumber: rec.commissionNumber,
        newVersion: rec.version,
        data: structuredClone(rec),
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionRecord',
          entityId: rec.id,
          previousValue: prevStatus,
          newValue: 'CANCELLED',
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// 6. ATOMIC COMMISSION PAYOUTS (SINGLE OR BATCH, PARTIAL OR FULL, ZERO EXPENSES[])
// ============================================================================

export interface CommissionPayoutItemInput {
  commissionRecordId: string;
  amount: number;
  expectedRecordVersion?: number;
}

export interface PayCommissionRecordsInput {
  allocations: CommissionPayoutItemInput[];
  financialAccountId: string;
  method: PaymentMethod;
  date?: string;
  notes?: string;
  expectedAccountVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function payCommissionRecordsTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: PayCommissionRecordsInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<{
    payout: CommissionPayout;
    cashMovement: CashMovement;
    updatedRecords: CommissionRecord[];
  }>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const normalizedAllocs = [...(input.allocations ?? [])]
    .map((a) => ({
      commissionRecordId: a.commissionRecordId.trim(),
      amount: fromCommissionCents(toCommissionCents(a.amount)),
    }))
    .sort((a, b) => a.commissionRecordId.localeCompare(b.commissionRecordId));

  const fingerprint = computeOperationFingerprint('PAY_COMMISSION_RECORDS', {
    allocations: normalizedAllocs,
    financialAccountId: input.financialAccountId,
    method: input.method,
    date: input.date ?? nowIso.slice(0, 10),
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-PAY-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<
    TState,
    {
      payout: CommissionPayout;
      cashMovement: CashMovement;
      updatedRecords: CommissionRecord[];
    }
  >({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'PAY_COMMISSION_RECORDS',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);

      if (!input.allocations || input.allocations.length === 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب تحديد عمولة واحدة على الأقل للصرف.',
        };
      }
      if (!isValidPaymentMethod(input.method)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: طريقة الدفع (${String(input.method)}) غير معتمدة.`,
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === input.financialAccountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: الحساب المالي (${input.financialAccountId}) غير موجود.`,
        };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل حالياً ولا يقبل الصرف.`,
        };
      }

      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'الحساب المالي',
        entityId: account.id,
        currentVersion: account.version ?? 1,
        expectedVersion: input.expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr || 'تعارض إصدار على الحساب المالي.',
        };
      }

      const seenRecordIds = new Set<string>();
      let batchBeneficiaryType: CommissionBeneficiaryType | null = null;
      let batchBeneficiaryId: string | null = null;
      let batchBeneficiaryName = '';
      let batchCurrency: CurrencyCode | null = null;
      let totalPayoutCents = 0;

      const resolvedItems: Array<{
        rec: CommissionRecord;
        allocCents: number;
      }> = [];

      for (const item of input.allocations) {
        const cleanRecId = item.commissionRecordId.trim();
        if (seenRecordIds.has(cleanRecId)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يوجد تعارض: تم تكرار سجل العمولة (${cleanRecId}) داخل نفس دفعة الصرف.`,
          };
        }
        seenRecordIds.add(cleanRecId);

        const rec = draft.commissionRecords!.find((r) => r.id === cleanRecId);
        if (!rec) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: سجل العمولة (${cleanRecId}) غير موجود.`,
          };
        }

        const recOcc = verifyOptimisticConcurrencyVersion({
          entityNameAr: 'سجل العمولة',
          entityId: rec.id,
          currentVersion: rec.version ?? 1,
          expectedVersion: item.expectedRecordVersion,
        });
        if (!recOcc.valid) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: recOcc.reasonAr || `تعارض إصدار على العمولة (${rec.commissionNumber}).`,
          };
        }

        // Strict approval gate: CANNOT pay before APPROVED / PARTIALLY_PAID
        if (rec.status !== 'APPROVED' && rec.status !== 'PARTIALLY_PAID') {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `يُمنع صرف العمولة (${rec.commissionNumber}) قبل اعتمادها رسمياً — الحالة الحالية (${rec.status}).`,
          };
        }

        if (batchBeneficiaryType === null) {
          batchBeneficiaryType = rec.beneficiaryType;
          batchBeneficiaryId = rec.beneficiaryId;
          batchBeneficiaryName = rec.beneficiaryName;
          batchCurrency = rec.currency;
        } else {
          if (
            rec.beneficiaryType !== batchBeneficiaryType ||
            rec.beneficiaryId !== batchBeneficiaryId
          ) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr:
                'يُمنع صرف دفعة مجمّعة لعدة مستفيدين مختلفين؛ يجب أن تكون جميع العمولات في الدفعة لنفس المستفيد.',
            };
          }
          if (rec.currency !== batchCurrency) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr: `تعارض عملة داخل الدفعة المجمّعة: لا يجوز خلط (${rec.currency}) مع (${batchCurrency}).`,
            };
          }
        }

        if (account.currency !== rec.currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تعارض عملة صارم: عملة الحساب المالي (${account.currency}) لا تطابق عملة العمولة (${rec.currency}).`,
          };
        }

        if (!Number.isFinite(item.amount) || toCommissionCents(item.amount) <= 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: مبلغ الصرف للعمولة (${rec.commissionNumber}) يجب أن يكون أكبر من صفر.`,
          };
        }

        const allocCents = toCommissionCents(item.amount);
        const remainingCents = toCommissionCents(rec.remainingPayableAmount);
        if (remainingCents <= 0) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `لا يوجد رصيد متبقٍ مستحق للصرف على العمولة (${rec.commissionNumber}).`,
          };
        }
        if (allocCents > remainingCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `مبلغ الصرف المطلوب (${fromCommissionCents(allocCents)} ${rec.currency}) يتجاوز الرصيد المستحق المتبقي (${fromCommissionCents(remainingCents)} ${rec.currency}) للعمولة (${rec.commissionNumber}).`,
          };
        }

        totalPayoutCents += allocCents;
        resolvedItems.push({ rec, allocCents });
      }

      // Overdraft protection check
      const accountBalanceBeforeCents = toCommissionCents(account.currentBalance);
      if (!account.allowOverdraft && totalPayoutCents > accountBalanceBeforeCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `رصيد الحساب المالي (${account.nameAr}) غير كافٍ لصرف ${fromCommissionCents(totalPayoutCents)} ${account.currency} (الرصيد المتاح: ${account.currentBalance} ${account.currency}).`,
        };
      }

      const payoutDate = input.date || nowIso.slice(0, 10);
      const payoutNumber = nextSequentialCode(
        `CMP-${payoutDate.slice(0, 4)}-`,
        draft.commissionPayouts!.map((p) => p.payoutNumber),
        3
      );
      const payoutId = `CPAY-${Date.now()}-${draft.commissionPayouts!.length + 1}`;
      const cashMovementId = `CMOV-CMP-${Date.now()}-${draft.cashMovements.length + 1}`;

      const accountBalanceAfterCents = accountBalanceBeforeCents - totalPayoutCents;
      account.currentBalance = fromCommissionCents(accountBalanceAfterCents);
      account.version = (account.version ?? 1) + 1;

      const payoutAllocations: CommissionPayoutAllocation[] = [];
      const updatedRecords: CommissionRecord[] = [];

      for (const { rec, allocCents } of resolvedItems) {
        const paidBeforeCents = toCommissionCents(rec.paidAmount);
        const remBeforeCents = toCommissionCents(rec.remainingPayableAmount);
        const paidAfterCents = paidBeforeCents + allocCents;
        const remAfterCents = Math.max(0, remBeforeCents - allocCents);

        rec.paidAmount = fromCommissionCents(paidAfterCents);
        rec.remainingPayableAmount = fromCommissionCents(remAfterCents);
        rec.status = remAfterCents === 0 ? 'PAID' : 'PARTIALLY_PAID';
        rec.version = (rec.version ?? 1) + 1;
        rec.updatedAt = nowIso;

        payoutAllocations.push({
          commissionRecordId: rec.id,
          commissionNumber: rec.commissionNumber,
          reservationId: rec.reservationId,
          reservationNumber: rec.reservationNumber,
          allocatedAmount: fromCommissionCents(allocCents),
          paidBefore: fromCommissionCents(paidBeforeCents),
          paidAfter: fromCommissionCents(paidAfterCents),
          remainingBefore: fromCommissionCents(remBeforeCents),
          remainingAfter: fromCommissionCents(remAfterCents),
        });
        updatedRecords.push(structuredClone(rec));
      }

      const totalPayoutAmount = fromCommissionCents(totalPayoutCents);
      const cashMovement: CashMovement = {
        id: cashMovementId,
        referenceNumber: payoutNumber,
        date: payoutDate,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'COMMISSION_PAYOUT',
        amount: totalPayoutAmount,
        currency: batchCurrency!,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedExpenseId: null,
        linkedCommissionPayoutId: payoutId,
        linkedCommissionRecordId:
          payoutAllocations.length === 1 ? payoutAllocations[0].commissionRecordId : null,
        linkedReversalOfMovementId: null,
        balanceAfter: account.currentBalance,
        idempotencyKey: idemKey,
        description:
          input.notes?.trim() ||
          `صرف عمولة (${payoutNumber}) للمستفيد ${batchBeneficiaryName} (${payoutAllocations.map((a) => a.commissionNumber).join('، ')})`,
        performedBy: params.performedBy,
        dataSource: 'PRODUCTION',
      };
      // CRITICAL: NEVER insert into draft.expenses and NEVER mutate reservation.otherExpensesAmount!
      draft.cashMovements.unshift(cashMovement);

      const payout: CommissionPayout = {
        id: payoutId,
        payoutNumber,
        date: payoutDate,
        beneficiaryType: batchBeneficiaryType!,
        beneficiaryId: batchBeneficiaryId!,
        beneficiaryName: batchBeneficiaryName,
        currency: batchCurrency!,
        totalAmount: totalPayoutAmount,
        financialAccountId: account.id,
        financialAccountName: account.nameAr,
        method: input.method,
        cashMovementId,
        allocations: payoutAllocations,
        status: 'PAID',
        notes: input.notes?.trim() || undefined,
        performedByUserId: params.performedByUserId,
        performedBy: params.performedBy,
        createdAt: nowIso,
        updatedAt: nowIso,
        reversedAt: null,
        reversedByUserId: null,
        reversedBy: null,
        reversalReason: null,
        reversalCashMovementId: null,
        idempotencyKey: idemKey,
        version: 1,
      };
      draft.commissionPayouts!.unshift(payout);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم صرف العمولة (${payoutNumber}) بمبلغ ${totalPayoutAmount} ${batchCurrency!} من (${account.nameAr}) بنجاح.`,
        entityId: payout.id,
        referenceNumber: payout.payoutNumber,
        newVersion: account.version,
        data: {
          payout: structuredClone(payout),
          cashMovement: structuredClone(cashMovement),
          updatedRecords,
        },
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionPayout',
          entityId: payout.id,
          previousValue: `accountBalance=${fromCommissionCents(accountBalanceBeforeCents)} ${account.currency}`,
          newValue: `${payoutNumber} | paid=${totalPayoutAmount} ${account.currency} | accountBalance=${account.currentBalance} | records=${payoutAllocations.map((a) => `${a.commissionNumber}:${a.allocatedAmount}`).join(',')}`,
          reason: input.notes?.trim() || `صرف عمولة معتمدة للمستفيد ${batchBeneficiaryName}`,
        },
      };
    },
  });
}

// ============================================================================
// 7. COMMISSION PAYOUT REVERSAL (COMMISSION_REVERSAL_IN, NO DELETION, NO DOUBLE REVERSAL)
// ============================================================================

export interface ReverseCommissionPayoutInput {
  payoutId: string;
  reason: string;
  date?: string;
  expectedPayoutVersion?: number;
  expectedAccountVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function reverseCommissionPayoutTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: ReverseCommissionPayoutInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<{
    payout: CommissionPayout;
    reversalCashMovement: CashMovement;
    updatedRecords: CommissionRecord[];
  }>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const fingerprint = computeOperationFingerprint('REVERSE_COMMISSION_PAYOUT', {
    payoutId: input.payoutId,
    reason: input.reason.trim(),
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-REV-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<
    TState,
    {
      payout: CommissionPayout;
      reversalCashMovement: CashMovement;
      updatedRecords: CommissionRecord[];
    }
  >({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'REVERSE_COMMISSION_PAYOUT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const cleanReason = input.reason.trim();
      if (cleanReason.length < 5) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: سبب عكس صرف العمولة مطلوب (5 أحرف على الأقل).',
        };
      }

      const payout = draft.commissionPayouts!.find((p) => p.id === input.payoutId);
      if (!payout) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: سند صرف العمولة (${input.payoutId}) غير موجود.`,
        };
      }

      if (payout.status === 'REVERSED' || payout.reversalCashMovementId) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يُمنع العكس المكرر: سند صرف العمولة (${payout.payoutNumber}) تم عكسه مسبقاً.`,
        };
      }

      const alreadyReversedMov = draft.cashMovements.some(
        (m) => m.linkedReversalOfMovementId === payout.cashMovementId
      );
      if (alreadyReversedMov) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يُمنع العكس المكرر: الحركة النقدية الأصلية (${payout.cashMovementId}) معكوسة مسبقاً.`,
        };
      }

      const payoutOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'سند صرف العمولة',
        entityId: payout.id,
        currentVersion: payout.version ?? 1,
        expectedVersion: input.expectedPayoutVersion,
      });
      if (!payoutOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: payoutOcc.reasonAr || 'تعارض إصدار على سند الصرف.',
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === payout.financialAccountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: الحساب المالي (${payout.financialAccountId}) غير موجود.`,
        };
      }
      if (account.currency !== payout.currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `تعارض عملة: عملة الحساب (${account.currency}) لا تطابق عملة الصرف (${payout.currency}).`,
        };
      }

      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'الحساب المالي',
        entityId: account.id,
        currentVersion: account.version ?? 1,
        expectedVersion: input.expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr || 'تعارض إصدار على الحساب المالي.',
        };
      }

      const accountBalanceBeforeCents = toCommissionCents(account.currentBalance);
      const payoutCents = toCommissionCents(payout.totalAmount);
      account.currentBalance = fromCommissionCents(accountBalanceBeforeCents + payoutCents);
      account.version = (account.version ?? 1) + 1;

      const revDate = input.date || nowIso.slice(0, 10);
      const reversalCashMovementId = `CMOV-CMR-${Date.now()}-${draft.cashMovements.length + 1}`;
      const reversalCashMovement: CashMovement = {
        id: reversalCashMovementId,
        referenceNumber: `REV-${payout.payoutNumber}`,
        date: revDate,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'COMMISSION_REVERSAL_IN',
        amount: payout.totalAmount,
        currency: payout.currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedExpenseId: null,
        linkedCommissionPayoutId: payout.id,
        linkedCommissionRecordId:
          payout.allocations.length === 1 ? payout.allocations[0].commissionRecordId : null,
        linkedReversalOfMovementId: payout.cashMovementId,
        balanceAfter: account.currentBalance,
        idempotencyKey: idemKey,
        description: `عكس صرف عمولة (${payout.payoutNumber}) للمستفيد ${payout.beneficiaryName}: ${cleanReason}`,
        performedBy: params.performedBy,
        dataSource: 'PRODUCTION',
      };
      // Original CashMovement is strictly preserved untouched; reversal is appended as an immutable inflow!
      draft.cashMovements.unshift(reversalCashMovement);

      payout.status = 'REVERSED';
      payout.reversedAt = nowIso;
      payout.reversedByUserId = params.performedByUserId;
      payout.reversedBy = params.performedBy;
      payout.reversalReason = cleanReason;
      payout.reversalCashMovementId = reversalCashMovementId;
      payout.version = (payout.version ?? 1) + 1;
      payout.updatedAt = nowIso;

      const updatedRecords: CommissionRecord[] = [];
      for (const alloc of payout.allocations) {
        const rec = draft.commissionRecords!.find((r) => r.id === alloc.commissionRecordId);
        if (!rec) continue;

        const prevPaidCents = toCommissionCents(rec.paidAmount);
        const reversedCents = toCommissionCents(alloc.allocatedAmount);
        const newPaidCents = Math.max(0, prevPaidCents - reversedCents);
        const entitledCents = toCommissionCents(rec.currentApprovedAmount);
        const offsetAppliedCents = toCommissionCents(rec.clawbackOffsetAppliedAmount ?? 0);
        const clawbackSettledCents = toCommissionCents(rec.clawbackSettledAmount ?? 0);

        rec.paidAmount = fromCommissionCents(newPaidCents);

        if (newPaidCents > entitledCents) {
          const openClawbackCents = Math.max(
            0,
            newPaidCents - entitledCents - clawbackSettledCents
          );
          rec.clawbackDueAmount = fromCommissionCents(openClawbackCents);
          rec.remainingPayableAmount = 0;
          rec.status =
            openClawbackCents > 0 ? 'CLAWBACK_DUE' : entitledCents > 0 ? 'PAID' : 'CANCELLED';
        } else {
          rec.clawbackDueAmount = 0;
          if (entitledCents === 0) {
            rec.remainingPayableAmount = 0;
            rec.status = 'CANCELLED';
          } else if (rec.requiresReapproval) {
            rec.remainingPayableAmount = 0;
            rec.status = 'ELIGIBLE';
          } else {
            const remCents = Math.max(0, entitledCents - newPaidCents - offsetAppliedCents);
            rec.remainingPayableAmount = fromCommissionCents(remCents);
            rec.status =
              remCents === 0 && newPaidCents + offsetAppliedCents > 0
                ? 'PAID'
                : newPaidCents > 0
                  ? 'PARTIALLY_PAID'
                  : 'APPROVED';
          }
        }

        rec.adjustments.push({
          id: `CADJ-REV-${Date.now()}-${rec.adjustments.length + 1}`,
          timestamp: nowIso,
          reasonType: 'PAYOUT_REVERSAL',
          previousAmount: fromCommissionCents(prevPaidCents),
          newAmount: fromCommissionCents(newPaidCents),
          deltaAmount: fromCommissionCents(newPaidCents - prevPaidCents),
          linkedEventId: payout.id,
          reason: `عكس سند الصرف ${payout.payoutNumber}: ${cleanReason}`,
          performedByUserId: params.performedByUserId,
          performedBy: params.performedBy,
        });
        rec.version = (rec.version ?? 1) + 1;
        rec.updatedAt = nowIso;
        updatedRecords.push(structuredClone(rec));
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم عكس سند صرف العمولة (${payout.payoutNumber}) وردّ مبلغ ${payout.totalAmount} ${payout.currency} إلى (${account.nameAr}) بقيد عكس مستقل دون حذف القيد الأصلي.`,
        entityId: payout.id,
        referenceNumber: `REV-${payout.payoutNumber}`,
        newVersion: payout.version,
        data: {
          payout: structuredClone(payout),
          reversalCashMovement: structuredClone(reversalCashMovement),
          updatedRecords,
        },
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionPayoutReversal',
          entityId: payout.id,
          previousValue: `PAID | movement=${payout.cashMovementId} | accountBalance=${fromCommissionCents(accountBalanceBeforeCents)}`,
          newValue: `REVERSED | reversalMovement=${reversalCashMovementId} | accountBalance=${account.currentBalance}`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// 8. CASH CLAWBACK COLLECTION (COMMISSION_CLAWBACK_IN — DISTINCT FROM REVERSAL!)
// ============================================================================

export interface CollectCommissionClawbackInput {
  commissionRecordId: string;
  amount: number;
  financialAccountId: string;
  method: PaymentMethod;
  reason: string;
  date?: string;
  expectedRecordVersion?: number;
  expectedAccountVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function collectCommissionClawbackTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: CollectCommissionClawbackInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<{
    collection: CommissionClawbackCollectionRecord;
    cashMovement: CashMovement;
    updatedRecord: CommissionRecord;
  }>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const fingerprint = computeOperationFingerprint('COLLECT_COMMISSION_CLAWBACK', {
    commissionRecordId: input.commissionRecordId,
    amount: fromCommissionCents(toCommissionCents(input.amount)),
    financialAccountId: input.financialAccountId,
    method: input.method,
    date: input.date ?? nowIso.slice(0, 10),
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-CLB-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<
    TState,
    {
      collection: CommissionClawbackCollectionRecord;
      cashMovement: CashMovement;
      updatedRecord: CommissionRecord;
    }
  >({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'COLLECT_COMMISSION_CLAWBACK',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      const cleanReason = input.reason.trim();
      if (cleanReason.length < 5) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: سبب تحصيل استرداد العمولة (Clawback) مطلوب (5 أحرف على الأقل).',
        };
      }
      if (!isValidPaymentMethod(input.method)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: طريقة التحصيل (${String(input.method)}) غير معتمدة.`,
        };
      }

      const rec = draft.commissionRecords!.find((r) => r.id === input.commissionRecordId);
      if (!rec) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: سجل العمولة (${input.commissionRecordId}) غير موجود.`,
        };
      }

      const recOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'سجل العمولة',
        entityId: rec.id,
        currentVersion: rec.version ?? 1,
        expectedVersion: input.expectedRecordVersion,
      });
      if (!recOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: recOcc.reasonAr || 'تعارض إصدار على سجل العمولة.',
        };
      }

      const openClawbackCents = toCommissionCents(rec.clawbackDueAmount);
      if (rec.status !== 'CLAWBACK_DUE' || openClawbackCents <= 0) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يوجد رصيد استرداد (Clawback) مفتوح للتحصيل على العمولة (${rec.commissionNumber}).`,
        };
      }

      const collectCents = toCommissionCents(input.amount);
      if (!Number.isFinite(input.amount) || collectCents <= 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: مبلغ التحصيل يجب أن يكون أكبر من صفر.',
        };
      }
      if (collectCents > openClawbackCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `مبلغ تحصيل الاسترداد (${fromCommissionCents(collectCents)} ${rec.currency}) يتجاوز رصيد Clawback المفتوح (${fromCommissionCents(openClawbackCents)} ${rec.currency}).`,
        };
      }

      const account = draft.financialAccounts.find((a) => a.id === input.financialAccountId);
      if (!account) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: الحساب المالي (${input.financialAccountId}) غير موجود.`,
        };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد تعارض: الحساب المالي (${account.nameAr}) معطّل حالياً.`,
        };
      }
      if (account.currency !== rec.currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `تعارض عملة صارم: عملة الحساب المالي (${account.currency}) لا تطابق عملة العمولة (${rec.currency}).`,
        };
      }

      const accOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'الحساب المالي',
        entityId: account.id,
        currentVersion: account.version ?? 1,
        expectedVersion: input.expectedAccountVersion,
      });
      if (!accOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: accOcc.reasonAr || 'تعارض إصدار على الحساب المالي.',
        };
      }

      const colDate = input.date || nowIso.slice(0, 10);
      const collectionNumber = nextSequentialCode(
        `CLB-${colDate.slice(0, 4)}-`,
        draft.commissionClawbackCollections!.map((c) => c.collectionNumber),
        3
      );
      const collectionId = `CCLBC-${Date.now()}-${draft.commissionClawbackCollections!.length + 1}`;
      const cashMovementId = `CMOV-CMC-${Date.now()}-${draft.cashMovements.length + 1}`;

      const accountBalanceBeforeCents = toCommissionCents(account.currentBalance);
      account.currentBalance = fromCommissionCents(accountBalanceBeforeCents + collectCents);
      account.version = (account.version ?? 1) + 1;

      const collectAmount = fromCommissionCents(collectCents);
      const clawbackDueAfterCents = Math.max(0, openClawbackCents - collectCents);
      const prevCollectedCents = toCommissionCents(rec.clawbackCollectedAmount ?? 0);
      const offsetSettledCents = toCommissionCents(rec.clawbackOffsetSettledAmount ?? 0);
      const newCollectedCents = prevCollectedCents + collectCents;
      const newTotalSettledCents = newCollectedCents + offsetSettledCents;

      rec.clawbackCollectedAmount = fromCommissionCents(newCollectedCents);
      rec.clawbackSettledAmount = fromCommissionCents(newTotalSettledCents);
      rec.clawbackDueAmount = fromCommissionCents(clawbackDueAfterCents);
      if (clawbackDueAfterCents === 0) {
        rec.status = toCommissionCents(rec.currentApprovedAmount) > 0 ? 'PAID' : 'CANCELLED';
      }
      rec.adjustments.push({
        id: `CADJ-CLB-${Date.now()}-${rec.adjustments.length + 1}`,
        timestamp: nowIso,
        reasonType: 'REFUND_CLAWBACK',
        previousAmount: fromCommissionCents(openClawbackCents),
        newAmount: fromCommissionCents(clawbackDueAfterCents),
        deltaAmount: fromCommissionCents(-collectCents),
        linkedEventId: collectionId,
        reason: `تحصيل نقدي لاسترداد عمولة (${collectionNumber}): ${cleanReason}`,
        performedByUserId: params.performedByUserId,
        performedBy: params.performedBy,
      });
      rec.version = (rec.version ?? 1) + 1;
      rec.updatedAt = nowIso;

      // Distinct inflow movement (NOT a historical reversal of the original payout!)
      const cashMovement: CashMovement = {
        id: cashMovementId,
        referenceNumber: collectionNumber,
        date: colDate,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: 'COMMISSION_CLAWBACK_IN',
        amount: collectAmount,
        currency: rec.currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedExpenseId: null,
        linkedCommissionPayoutId: null,
        linkedCommissionRecordId: rec.id,
        linkedReversalOfMovementId: null,
        balanceAfter: account.currentBalance,
        idempotencyKey: idemKey,
        description: `تحصيل استرداد عمولة (Clawback — ${collectionNumber}) للعمولة ${rec.commissionNumber} من ${rec.beneficiaryName}: ${cleanReason}`,
        performedBy: params.performedBy,
        dataSource: 'PRODUCTION',
      };
      draft.cashMovements.unshift(cashMovement);

      const collection: CommissionClawbackCollectionRecord = {
        id: collectionId,
        collectionNumber,
        date: colDate,
        commissionRecordId: rec.id,
        commissionNumber: rec.commissionNumber,
        reservationId: rec.reservationId,
        reservationNumber: rec.reservationNumber,
        beneficiaryType: rec.beneficiaryType,
        beneficiaryId: rec.beneficiaryId,
        beneficiaryName: rec.beneficiaryName,
        currency: rec.currency,
        amount: collectAmount,
        financialAccountId: account.id,
        financialAccountName: account.nameAr,
        method: input.method,
        cashMovementId,
        clawbackDueBefore: fromCommissionCents(openClawbackCents),
        clawbackDueAfter: fromCommissionCents(clawbackDueAfterCents),
        reason: cleanReason,
        performedByUserId: params.performedByUserId,
        performedBy: params.performedBy,
        createdAt: nowIso,
        idempotencyKey: idemKey,
      };
      draft.commissionClawbackCollections!.unshift(collection);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تحصيل استرداد العمولة (${collectionNumber}) بمبلغ ${collectAmount} ${rec.currency} إلى (${account.nameAr}) — المتبقي للاسترداد: ${rec.clawbackDueAmount} ${rec.currency}.`,
        entityId: collection.id,
        referenceNumber: collectionNumber,
        newVersion: rec.version,
        data: {
          collection: structuredClone(collection),
          cashMovement: structuredClone(cashMovement),
          updatedRecord: structuredClone(rec),
        },
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionClawbackCollection',
          entityId: rec.id,
          previousValue: `clawbackDue=${fromCommissionCents(openClawbackCents)} | accountBalance=${fromCommissionCents(accountBalanceBeforeCents)}`,
          newValue: `${collectionNumber} | collected=${collectAmount} ${rec.currency} | clawbackDue=${rec.clawbackDueAmount} | status=${rec.status} | accountBalance=${account.currentBalance}`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// 9. NON-CASH CLAWBACK OFFSET (ZERO CASH MOVEMENTS CREATED)
// ============================================================================

export interface ApplyCommissionClawbackOffsetInput {
  sourceClawbackRecordIds: string[];
  targetCommissionRecordId: string;
  reason?: string;
  expectedTargetVersion?: number;
  idempotencyKey?: string;
  simulatedFailure?: SimulatedFailureMode;
}

export function applyCommissionClawbackOffsetTransactional<
  TState extends CommissionTransactionalState,
>(params: {
  state: TState;
  input: ApplyCommissionClawbackOffsetInput;
  performedByUserId: string;
  performedBy: string;
  nowIso?: string;
}): {
  committedState: TState;
  result: TransactionResult<{
    allocations: CommissionClawbackOffsetAllocation[];
    updatedTargetRecord: CommissionRecord;
    updatedSourceRecords: CommissionRecord[];
    totalOffsetAmount: number;
  }>;
} {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const { input } = params;
  const cleanSourceIds = [...new Set(input.sourceClawbackRecordIds.map((id) => id.trim()).filter(Boolean))].sort();
  const cleanReason =
    (input.reason ?? '').trim() ||
    'مقاصّة استرداد عمولة (Clawback) من عمولة لاحقة معتمدة لنفس المستفيد والعملة دون حركة نقدية.';

  const fingerprint = computeOperationFingerprint('APPLY_COMMISSION_CLAWBACK_OFFSET', {
    sourceClawbackRecordIds: cleanSourceIds,
    targetCommissionRecordId: input.targetCommissionRecordId,
  });
  const idemKey =
    input.idempotencyKey?.trim() || `IDEMP-COM-OFFSET-${hashOperationFingerprint(fingerprint)}`;

  return executeTransactionalUnitOfWork<
    TState,
    {
      allocations: CommissionClawbackOffsetAllocation[];
      updatedTargetRecord: CommissionRecord;
      updatedSourceRecords: CommissionRecord[];
      totalOffsetAmount: number;
    }
  >({
    initialState: params.state,
    idempotencyKey: idemKey,
    operationType: 'APPLY_COMMISSION_CLAWBACK_OFFSET',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure: input.simulatedFailure,
    mutateDraft: (draft) => {
      ensureCommissionCollectionsInDraft(draft);
      if (cleanSourceIds.length === 0) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: يجب تحديد سجل Clawback واحد على الأقل لتنفيذ المقاصّة.',
        };
      }

      const target = draft.commissionRecords!.find((r) => r.id === input.targetCommissionRecordId);
      if (!target) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `فشلت العملية: العمولة المستهدفة (${input.targetCommissionRecordId}) غير موجودة.`,
        };
      }

      const targetOcc = verifyOptimisticConcurrencyVersion({
        entityNameAr: 'العمولة المستهدفة للمقاصّة',
        entityId: target.id,
        currentVersion: target.version ?? 1,
        expectedVersion: input.expectedTargetVersion,
      });
      if (!targetOcc.valid) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: targetOcc.reasonAr || 'تعارض إصدار على العمولة المستهدفة.',
        };
      }

      const sources: CommissionRecord[] = [];
      for (const sid of cleanSourceIds) {
        if (sid === target.id) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: 'لا يمكن مقاصّة العمولة مع نفسها.',
          };
        }
        const src = draft.commissionRecords!.find((r) => r.id === sid);
        if (!src) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `فشلت العملية: سجل الاسترداد (${sid}) غير موجود.`,
          };
        }
        sources.push(src);
      }

      const calc = calculateCommissionClawbackOffsetPure({
        sourceClawbackRecords: sources,
        targetCommissionRecord: target,
        reason: cleanReason,
        nowIso,
      });

      if (!calc.valid || calc.allocations.length === 0) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: calc.errorMessageAr || 'تعذر تنفيذ مقاصّة الاسترداد.',
        };
      }

      const updatedSources: CommissionRecord[] = [];
      const persistedAllocations: CommissionClawbackOffsetAllocation[] = [];

      for (const alloc of calc.allocations) {
        const src = sources.find((s) => s.id === alloc.sourceClawbackRecordId)!;
        const allocCents = toCommissionCents(alloc.offsetAmount);
        const prevDueCents = toCommissionCents(src.clawbackDueAmount);
        const newDueCents = Math.max(0, prevDueCents - allocCents);
        const prevOffsetSettledCents = toCommissionCents(src.clawbackOffsetSettledAmount ?? 0);
        const collectedCents = toCommissionCents(src.clawbackCollectedAmount ?? 0);
        const newOffsetSettledCents = prevOffsetSettledCents + allocCents;

        src.clawbackOffsetSettledAmount = fromCommissionCents(newOffsetSettledCents);
        src.clawbackSettledAmount = fromCommissionCents(collectedCents + newOffsetSettledCents);
        src.clawbackDueAmount = fromCommissionCents(newDueCents);
        if (newDueCents === 0) {
          src.status = toCommissionCents(src.currentApprovedAmount) > 0 ? 'PAID' : 'CANCELLED';
        }
        src.adjustments.push({
          id: `CADJ-OFF-SRC-${Date.now()}-${src.adjustments.length + 1}`,
          timestamp: nowIso,
          reasonType: 'CLAWBACK_OFFSET_APPLIED',
          previousAmount: fromCommissionCents(prevDueCents),
          newAmount: fromCommissionCents(newDueCents),
          deltaAmount: fromCommissionCents(-allocCents),
          linkedEventId: target.id,
          reason: `مقاصّة غير نقدية مقابل العمولة ${target.commissionNumber}: ${cleanReason}`,
          performedByUserId: params.performedByUserId,
          performedBy: params.performedBy,
        });
        src.version = (src.version ?? 1) + 1;
        src.updatedAt = nowIso;
        updatedSources.push(structuredClone(src));

        const persistedAlloc: CommissionClawbackOffsetAllocation = {
          ...alloc,
          id: `COFF-${Date.now()}-${draft.commissionClawbackOffsets!.length + persistedAllocations.length + 1}`,
        };
        draft.commissionClawbackOffsets!.unshift(persistedAlloc);
        persistedAllocations.push(structuredClone(persistedAlloc));
      }

      const totalOffsetCents = toCommissionCents(calc.totalOffsetAmount);
      const prevTargetAppliedCents = toCommissionCents(target.clawbackOffsetAppliedAmount ?? 0);
      const prevTargetRemCents = toCommissionCents(target.remainingPayableAmount);
      const newTargetRemCents = Math.max(0, prevTargetRemCents - totalOffsetCents);

      target.clawbackOffsetAppliedAmount = fromCommissionCents(
        prevTargetAppliedCents + totalOffsetCents
      );
      target.remainingPayableAmount = fromCommissionCents(newTargetRemCents);
      if (newTargetRemCents === 0) {
        target.status = 'PAID';
      }
      target.adjustments.push({
        id: `CADJ-OFF-TGT-${Date.now()}-${target.adjustments.length + 1}`,
        timestamp: nowIso,
        reasonType: 'CLAWBACK_OFFSET_APPLIED',
        previousAmount: fromCommissionCents(prevTargetRemCents),
        newAmount: fromCommissionCents(newTargetRemCents),
        deltaAmount: fromCommissionCents(-totalOffsetCents),
        linkedEventId: persistedAllocations[0]?.id ?? null,
        reason: `تطبيق مقاصّة غير نقدية بقيمة ${calc.totalOffsetAmount} ${target.currency} دون حركة نقدية: ${cleanReason}`,
        performedByUserId: params.performedByUserId,
        performedBy: params.performedBy,
      });
      target.version = (target.version ?? 1) + 1;
      target.updatedAt = nowIso;

      // STRICT INVARIANT: ZERO CashMovement created and ZERO FinancialAccount balance touched!
      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تم تنفيذ مقاصّة Clawback غير نقدية بقيمة ${calc.totalOffsetAmount} ${target.currency} مقابل (${target.commissionNumber}) — صافي المستحق للصرف الآن: ${target.remainingPayableAmount} ${target.currency} (دون أي حركة نقدية).`,
        entityId: target.id,
        referenceNumber: target.commissionNumber,
        newVersion: target.version,
        data: {
          allocations: persistedAllocations,
          updatedTargetRecord: structuredClone(target),
          updatedSourceRecords: updatedSources,
          totalOffsetAmount: calc.totalOffsetAmount,
        },
        auditEntry: {
          userId: params.performedByUserId,
          userName: params.performedBy,
          actionType: 'COMMISSION',
          entityName: 'CommissionClawbackOffset',
          entityId: target.id,
          previousValue: `targetPayable=${fromCommissionCents(prevTargetRemCents)} ${target.currency}`,
          newValue: `offset=${calc.totalOffsetAmount} ${target.currency} | targetPayable=${target.remainingPayableAmount} | targetStatus=${target.status} | cashMovementsCreated=0`,
          reason: cleanReason,
        },
      };
    },
  });
}
