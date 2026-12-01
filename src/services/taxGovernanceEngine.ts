import type {
  AuditLog,
  CashMovement,
  ClientSupplierOffsetAllocationItem,
  ClientSupplierOffsetRecord,
  CommercialAdjustmentCategory,
  CommercialAdjustmentRecord,
  CurrencyCode,
  Customer,
  CustomerAccountTransaction,
  CustomerInvoice,
  CustomerReservation,
  ExchangeRate,
  FinancialAccount,
  IdempotencyRecord,
  InvoicePartyType,
  PartyCommercialRelationship,
  PaymentMethod,
  Role,
  SimulatedFailureMode,
  Supplier,
  SupplierAccountTransaction,
  SupplierInvoice,
  TaxAdjustmentRecord,
  TaxAndFeeApplicableScope,
  TaxAndFeeBeneficiaryClassification,
  TaxAndFeeCalculationBase,
  TaxAndFeeCalculationMethod,
  TaxAndFeeKind,
  TaxAndFeeRule,
  TaxLiabilityEntry,
  TaxLiabilityEntryCategory,
  TaxLiabilityRecognitionPolicy,
  TaxLiabilitySourceType,
  TaxPeriodRecord,
  TaxPeriodSummarySnapshot,
  TaxRemittanceAllocation,
  TaxRemittanceRecord,
  TransactionResult,
  User,
  WithholdingTaxBearerParty,
  WithholdingTaxCalculationBase,
  WithholdingTaxCalculationMode,
  WithholdingTaxConfig,
  WithholdingTaxRecord,
  WithholdingTaxSourceType,
} from '../types/irm';
import {
  computeOperationFingerprint,
  deriveInvoiceStatusPure,
  enforceTaxPeriodUnlockedOnDraft,
  executeTransactionalUnitOfWork,
  isValidPaymentMethod,
  resolveDocumentedExchangeRatePure,
  verifyOptimisticConcurrencyVersion,
} from './irmEngine';
import {
  assertDateNotInLockedTaxPeriodPure,
  buildTaxLiabilityCandidatesFromCustomerInvoicePure,
  buildTaxLiabilityCandidatesFromReservationPure,
  buildTaxLiabilityCandidatesFromSupplierInvoicePure,
  buildTaxLiabilityDedupeKeyPure,
  buildTaxPeriodPreviewSummaryPure,
  calculateWithholdingTaxPure,
  doTaxPeriodCurrencyScopesOverlap,
  fromTaxCents,
  isPassThroughLiabilityCategory,
  isRemittableTaxLiabilityCategory,
  toTaxCents,
  validateCommercialAdjustmentTaxImpactPure,
  validateTaxAndFeeRulesPure,
  type TaxLiabilityCandidate,
} from './taxAndFeeEngine';

// ============================================================================
// COMMAND 37.3 (P0-09..P0-14) — TAX LIABILITY LEDGER, SETTLEMENT & GOVERNANCE
// Strictly Offline-First | Deterministic Integer-Cent | Dual Control & Audit
// ============================================================================

export interface TaxGovernanceTransactionalState {
  users?: User[];
  roles?: Role[];
  customers: Customer[];
  suppliers: Supplier[];
  reservations: CustomerReservation[];
  financialAccounts: FinancialAccount[];
  cashMovements: CashMovement[];
  customerTransactions: CustomerAccountTransaction[];
  supplierTransactions: SupplierAccountTransaction[];
  exchangeRates: ExchangeRate[];
  customerInvoices?: CustomerInvoice[];
  supplierInvoices?: SupplierInvoice[];
  taxAdjustments?: TaxAdjustmentRecord[];
  taxAndFeeRules?: TaxAndFeeRule[];
  taxLiabilityEntries?: TaxLiabilityEntry[];
  taxRemittances?: TaxRemittanceRecord[];
  commercialAdjustments?: CommercialAdjustmentRecord[];
  partyCommercialRelationships?: PartyCommercialRelationship[];
  clientSupplierOffsets?: ClientSupplierOffsetRecord[];
  withholdingTaxConfigs?: WithholdingTaxConfig[];
  withholdingTaxRecords?: WithholdingTaxRecord[];
  taxPeriods?: TaxPeriodRecord[];
  auditLogs: AuditLog[];
  idempotencyRegistry: IdempotencyRecord[];
}

export function ensureTaxGovernanceCollectionsInDraft<
  TState extends Partial<TaxGovernanceTransactionalState>,
>(draft: TState): void {
  if (!draft.customerInvoices) draft.customerInvoices = [];
  if (!draft.supplierInvoices) draft.supplierInvoices = [];
  if (!draft.taxAdjustments) draft.taxAdjustments = [];
  if (!draft.taxAndFeeRules) draft.taxAndFeeRules = [];
  if (!draft.taxLiabilityEntries) draft.taxLiabilityEntries = [];
  if (!draft.taxRemittances) draft.taxRemittances = [];
  if (!draft.commercialAdjustments) draft.commercialAdjustments = [];
  if (!draft.partyCommercialRelationships) draft.partyCommercialRelationships = [];
  if (!draft.clientSupplierOffsets) draft.clientSupplierOffsets = [];
  if (!draft.withholdingTaxConfigs) draft.withholdingTaxConfigs = [];
  if (!draft.withholdingTaxRecords) draft.withholdingTaxRecords = [];
  if (!draft.taxPeriods) draft.taxPeriods = [];
}

function nextSeqCode(prefix: string, existingCodes: string[], width = 3): string {
  let maxSeq = 0;
  for (const code of existingCodes) {
    if (!code || !code.startsWith(prefix)) continue;
    const tail = code.slice(prefix.length);
    const parsed = Number.parseInt(tail, 10);
    if (Number.isFinite(parsed) && parsed > maxSeq) {
      maxSeq = parsed;
    }
  }
  return `${prefix}${String(maxSeq + 1).padStart(width, '0')}`;
}

function resolveExchangeRateToSarSafely(params: {
  exchangeRates: ExchangeRate[];
  currency: CurrencyCode;
  asOfDateIso: string;
}): number {
  if (params.currency === 'SAR') return 1;
  const resolved = resolveDocumentedExchangeRatePure({
    exchangeRates: params.exchangeRates,
    fromCurrency: params.currency,
    toCurrency: 'SAR',
    asOfDateIso: params.asOfDateIso,
  });
  return resolved.found && resolved.rate ? resolved.rate : 0.3774;
}

function findMatchingTaxPeriodId(
  taxPeriods: TaxPeriodRecord[],
  dateIso: string,
  currency: CurrencyCode
): string | null {
  const cleanDate = (dateIso || '').slice(0, 10);
  if (!cleanDate) return null;
  const found = taxPeriods.find(
    (p) =>
      cleanDate >= p.startDate &&
      cleanDate <= p.endDate &&
      (p.currencyScope === 'BOTH' || p.currencyScope === currency)
  );
  return found ? found.id : null;
}

function resolveDualControlApproval(params: {
  users?: User[];
  roles?: Role[];
  requesterUserId: string;
  approverUserId: string;
  approverName: string;
  requiredPermissions: string[];
  allowSingleOwnerException?: boolean;
  singleOwnerExceptionReason?: string;
}): {
  allowed: boolean;
  usedSingleOwnerException: boolean;
  reasonAr?: string;
} {
  const {
    users = [],
    roles = [],
    requesterUserId,
    approverUserId,
    requiredPermissions,
    allowSingleOwnerException = false,
    singleOwnerExceptionReason = '',
  } = params;

  const hasAuthCatalog = users.length > 0 && roles.length > 0;
  const approverUser = hasAuthCatalog ? users.find((u) => u.id === approverUserId) : undefined;
  if (hasAuthCatalog) {
    if (!approverUser || !approverUser.isActive) {
      return {
        allowed: false,
        usedSingleOwnerException: false,
        reasonAr: 'فشل الاعتماد: حساب المعتمد غير موجود أو معطّل.',
      };
    }
    const role = roles.find((r) => r.id === approverUser.roleId);
    const hasPerm = Boolean(
      role &&
        (role.permissions.includes('ALL_MODULES') ||
          requiredPermissions.some((p) => role.permissions.includes(p as never)))
    );
    if (!hasPerm) {
      return {
        allowed: false,
        usedSingleOwnerException: false,
        reasonAr: 'مرفوض (RBAC): لا يملك المستخدم المعتمد الصلاحية اللازمة لتنفيذ هذا الاعتماد المالي.',
      };
    }
  }

  if (approverUserId !== requesterUserId) {
    return { allowed: true, usedSingleOwnerException: false };
  }

  // Self-approval attempt — check Single Owner Exception rules strictly
  if (!allowSingleOwnerException) {
    return {
      allowed: false,
      usedSingleOwnerException: false,
      reasonAr:
        'فصل الصلاحيات (Creator !== Approver): لا يُسمح لمنشئ الطلب باعتماده لنفسه. يلزم اعتماد من مستخدم مخوّل آخر.',
    };
  }

  if (singleOwnerExceptionReason.trim().length < 5) {
    return {
      allowed: false,
      usedSingleOwnerException: false,
      reasonAr:
        'استثناء المالك الوحيد يتطلب توثيق سبب واضح ومبرر (5 أحرف فأكثر).',
    };
  }

  if (hasAuthCatalog) {
    const otherActiveApproverExists = users.some((u) => {
      if (!u.isActive || u.id === approverUserId) return false;
      const role = roles.find((r) => r.id === u.roleId);
      if (!role) return false;
      return (
        role.permissions.includes('ALL_MODULES') ||
        requiredPermissions.some((p) => role.permissions.includes(p as never))
      );
    });
    if (otherActiveApproverExists) {
      return {
        allowed: false,
        usedSingleOwnerException: false,
        reasonAr:
          'مرفوض (Dual Control): يوجد مستخدم نشط آخر يملك صلاحية الاعتماد في النظام، لذا يُمنع استخدام استثناء المالك الوحيد.',
      };
    }
  }

  return { allowed: true, usedSingleOwnerException: true };
}

function computeCustomerOpenReceivableCents(params: {
  customerTransactions: CustomerAccountTransaction[];
  customerId: string;
  currency: CurrencyCode;
}): number {
  let netCents = 0;
  for (const tx of params.customerTransactions) {
    if (tx.customerId !== params.customerId || tx.currency !== params.currency) continue;
    netCents += toTaxCents(tx.debit || 0) - toTaxCents(tx.credit || 0);
  }
  return Math.max(0, netCents);
}

function computeSupplierOpenPayableCents(params: {
  supplierTransactions: SupplierAccountTransaction[];
  supplierId: string;
  currency: CurrencyCode;
}): number {
  let netCents = 0;
  for (const tx of params.supplierTransactions) {
    if (tx.supplierId !== params.supplierId || tx.currency !== params.currency) continue;
    netCents += toTaxCents(tx.credit || 0) - toTaxCents(tx.debit || 0);
  }
  return Math.max(0, netCents);
}

// ============================================================================
// P0-09: TAX LIABILITY LEDGER
// ============================================================================

export function recordTaxLiabilityEntriesFromSourceTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  sourceType: Extract<
    TaxLiabilitySourceType,
    'CUSTOMER_INVOICE' | 'SUPPLIER_INVOICE' | 'RESERVATION' | 'TAX_ADJUSTMENT'
  >;
  sourceId: string;
  recognitionPolicy: TaxLiabilityRecognitionPolicy;
  recognitionDate?: string;
  dueDate?: string | null;
  explicitPolicyOverrideReason?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<TaxLiabilityEntry[]>;
} {
  const {
    state,
    sourceType,
    sourceId,
    recognitionPolicy,
    recognitionDate,
    dueDate = null,
    explicitPolicyOverrideReason,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('RECORD_TAX_LIABILITY', {
    sourceType,
    sourceId,
    recognitionPolicy,
    recognitionDate: recognitionDate ?? null,
    dueDate,
    explicitPolicyOverrideReason: explicitPolicyOverrideReason?.trim() ?? null,
  });

  return executeTransactionalUnitOfWork<TState, TaxLiabilityEntry[]>({
    initialState: state,
    idempotencyKey,
    operationType: 'RECORD_TAX_LIABILITY',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      const entries = draft.taxLiabilityEntries!;

      let sourceRef = '';
      let currency: CurrencyCode = 'SAR';
      let defaultDate = nowIso.slice(0, 10);
      let defaultDueDate: string | null = dueDate ?? null;
      let candidates: TaxLiabilityCandidate[] = [];
      let entryKind: TaxLiabilityEntry['entryKind'] = 'ORIGINAL';

      if (sourceType === 'CUSTOMER_INVOICE') {
        const inv = draft.customerInvoices!.find((i) => i.id === sourceId);
        if (!inv) {
          return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: فاتورة العميل غير موجودة.' };
        }
        sourceRef = inv.invoiceNumber;
        currency = inv.currency;
        defaultDate = inv.issueDate;
        defaultDueDate = defaultDueDate ?? inv.dueDate;
        const built = buildTaxLiabilityCandidatesFromCustomerInvoicePure({
          invoice: inv,
          recognitionPolicy,
          explicitPolicyOverrideReason,
        });
        if (!built.valid) {
          return {
            outcomeStatus: built.errorCode === 'INELIGIBLE_INVOICE_STATUS' ? 'CONFLICT' : 'FAILED',
            messageAr: built.errorMessageAr!,
            entityId: inv.id,
          };
        }
        candidates = built.candidates;
      } else if (sourceType === 'SUPPLIER_INVOICE') {
        const sinv = draft.supplierInvoices!.find((i) => i.id === sourceId);
        if (!sinv) {
          return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: فاتورة المورد غير موجودة.' };
        }
        sourceRef = sinv.invoiceNumber;
        currency = sinv.currency;
        defaultDate = sinv.issueDate;
        defaultDueDate = defaultDueDate ?? sinv.dueDate;
        const built = buildTaxLiabilityCandidatesFromSupplierInvoicePure({
          invoice: sinv,
          recognitionPolicy,
          explicitPolicyOverrideReason,
        });
        if (!built.valid) {
          return {
            outcomeStatus: built.errorCode === 'INELIGIBLE_INVOICE_STATUS' ? 'CONFLICT' : 'FAILED',
            messageAr: built.errorMessageAr!,
            entityId: sinv.id,
          };
        }
        candidates = built.candidates;
      } else if (sourceType === 'RESERVATION') {
        const res = draft.reservations.find((r) => r.id === sourceId);
        if (!res) {
          return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: الحجز غير موجود.' };
        }
        sourceRef = res.reservationNumber;
        currency = res.currency;
        defaultDate = res.checkOut || nowIso.slice(0, 10);
        const built = buildTaxLiabilityCandidatesFromReservationPure({
          reservation: res,
          recognitionPolicy,
          explicitPolicyOverrideReason,
        });
        if (!built.valid) {
          return {
            outcomeStatus:
              built.errorCode === 'CANCELLED_OR_TERMINATED_RESERVATION' ||
              built.errorCode === 'CHECKOUT_NOT_COMPLETED'
                ? 'CONFLICT'
                : 'FAILED',
            messageAr: built.errorMessageAr!,
            entityId: res.id,
          };
        }
        candidates = built.candidates;
      } else if (sourceType === 'TAX_ADJUSTMENT') {
        const adj = draft.taxAdjustments!.find((a) => a.id === sourceId);
        if (!adj) {
          return { outcomeStatus: 'FAILED', messageAr: 'فشلت العملية: سجل التسوية الضريبية غير موجود.' };
        }
        if (adj.status !== 'ACTIVE') {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `لا يمكن ترحيل التزام ضريبي من تسوية غير نشطة (${adj.referenceNumber}).`,
            entityId: adj.id,
          };
        }
        sourceRef = adj.referenceNumber;
        currency = adj.currency;
        defaultDate = adj.createdAt.slice(0, 10);
        entryKind = 'ADJUSTMENT';
        const frozenSnap = structuredClone(adj) as unknown as Record<string, unknown>;
        const pushAdjCandidate = (
          cat: TaxLiabilityEntryCategory,
          signedAmt: number,
          isRemittable: boolean,
          isRecoverable: boolean,
          note: string
        ) => {
          const c = toTaxCents(signedAmt);
          if (c === 0) return;
          candidates.push({
            category: cat,
            isPassThrough: isPassThroughLiabilityCategory(cat),
            isRemittableObligation: c > 0 ? isRemittable : false,
            isRecoverableInputCredit: isRecoverable,
            amount: fromTaxCents(Math.abs(c)),
            signedImpactAmount: fromTaxCents(c),
            dedupeKey: buildTaxLiabilityDedupeKeyPure({
              sourceType: 'TAX_ADJUSTMENT',
              sourceId: adj.id,
              category: cat,
              entryKind: 'ADJUSTMENT',
            }),
            partyType: adj.partyType,
            partyId: adj.partyId,
            partyName: adj.partyId,
            reservationId: adj.reservationId,
            invoiceId: adj.invoiceId,
            taxSnapshot: frozenSnap,
            policyNoteAr: note,
          });
        };
        const outDelta = adj.outputTaxDeltaAmount ?? (adj.partyType === 'CUSTOMER' ? adj.taxDeltaAmount : 0);
        pushAdjCandidate('OUTPUT_TAX', outDelta, true, false, `تسوية ضريبة مخرجات (${adj.referenceNumber})`);
        pushAdjCandidate(
          'PASS_THROUGH_OTHER',
          adj.passThroughTaxDeltaAmount,
          true,
          false,
          `تسوية رسوم/ضرائب عابرة (${adj.referenceNumber})`
        );
        pushAdjCandidate(
          'RECOVERABLE_INPUT_TAX',
          adj.recoverableInputTaxDeltaAmount ?? 0,
          false,
          true,
          `تسوية ضريبة مدخلات قابلة للاسترداد (${adj.referenceNumber})`
        );
        pushAdjCandidate(
          'NON_RECOVERABLE_INPUT_TAX',
          adj.nonRecoverableInputTaxDeltaAmount ?? 0,
          false,
          false,
          `تسوية ضريبة مدخلات غير قابلة للاسترداد (${adj.referenceNumber})`
        );
        if (candidates.length === 0) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `التسوية الضريبية (${adj.referenceNumber}) لا تحمل أثراً ضريبياً لتسجيله في دفتر الالتزامات.`,
          };
        }
      }

      const effDate = (recognitionDate || defaultDate || nowIso.slice(0, 10)).trim().slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(effDate)) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'تاريخ الاعتراف الضريبي غير صالح (المطلوب YYYY-MM-DD).',
        };
      }

      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: effDate,
        currency,
        operationLabelAr: `إثبات التزام ضريبي (${sourceRef})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: lockCheck.reasonAr!,
          entityId: sourceId,
        };
      }

      for (const cand of candidates) {
        const dup = entries.find(
          (e) =>
            e.dedupeKey === cand.dedupeKey &&
            (e.status !== 'REVERSED' || recognitionPolicy !== 'EXPLICIT_POLICY_OVERRIDE')
        );
        if (dup) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `منع التكرار: تم تسجيل الالتزام الضريبي مسبقاً للمصدر (${sourceRef}) ضمن الفئة (${cand.category}) برقم (${dup.entryNumber}).`,
            entityId: dup.id,
            referenceNumber: dup.entryNumber,
          };
        }
      }

      const matchedPeriodId = findMatchingTaxPeriodId(draft.taxPeriods!, effDate, currency);
      const created: TaxLiabilityEntry[] = [];

      for (const cand of candidates) {
        const entryNum = nextSeqCode(
          'TXL-2026-',
          entries.map((e) => e.entryNumber),
          4
        );
        const signedCents = toTaxCents(cand.signedImpactAmount);
        const isNegativeAdjustment = signedCents < 0;

        let linkedTargetLiabilityId: string | null = null;
        if (
          sourceType === 'TAX_ADJUSTMENT' &&
          isNegativeAdjustment &&
          (cand.category === 'OUTPUT_TAX' || isPassThroughLiabilityCategory(cand.category))
        ) {
          const linkedInvoiceIds = new Set<string>();
          if (cand.invoiceId) {
            linkedInvoiceIds.add(cand.invoiceId);
          }
          if (cand.reservationId) {
            for (const cInv of draft.customerInvoices ?? []) {
              if (
                Array.isArray(cInv.linkedReservationIds) &&
                cInv.linkedReservationIds.includes(cand.reservationId)
              ) {
                linkedInvoiceIds.add(cInv.id);
              }
            }
          }

          const matchingTargets = entries
            .filter((target) => {
              if (target.entryKind === 'REVERSAL') return false;
              if (target.status === 'REVERSED' || target.status === 'SETTLED') return false;
              if (target.currency !== currency) return false;
              const categoryMatches =
                target.category === cand.category ||
                (cand.category === 'PASS_THROUGH_OTHER' &&
                  isPassThroughLiabilityCategory(target.category));
              if (!categoryMatches) return false;
              if (toTaxCents(target.remainingAmount) <= 0) return false;
              const invoiceMatch =
                (cand.invoiceId && target.invoiceId === cand.invoiceId) ||
                (target.invoiceId && linkedInvoiceIds.has(target.invoiceId));
              const resMatch =
                cand.reservationId && target.reservationId === cand.reservationId;
              return Boolean(invoiceMatch || resMatch);
            })
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

          let unappliedReductionCents = Math.abs(signedCents);
          for (const target of matchingTargets) {
            if (unappliedReductionCents <= 0) break;
            const availRemCents = toTaxCents(target.remainingAmount);
            const applyCents = Math.min(availRemCents, unappliedReductionCents);
            if (applyCents <= 0) continue;

            const nextRevCents = toTaxCents(target.reversedAmount) + applyCents;
            const nextRemCents = Math.max(0, availRemCents - applyCents);
            const settledCents = toTaxCents(target.settledAmount);

            target.reversedAmount = fromTaxCents(nextRevCents);
            target.remainingAmount = fromTaxCents(nextRemCents);
            if (nextRemCents === 0) {
              target.status = settledCents > 0 ? 'SETTLED' : 'REVERSED';
            } else {
              target.status = settledCents > 0 ? 'PARTIALLY_SETTLED' : 'OPEN';
            }
            target.updatedAt = nowIso;
            target.version += 1;
            unappliedReductionCents -= applyCents;
            if (!linkedTargetLiabilityId) {
              linkedTargetLiabilityId = target.id;
            }
          }
        }

        const entry: TaxLiabilityEntry = {
          id: `TXL-${sourceId}-${cand.category}-${entries.length + 1}`,
          entryNumber: entryNum,
          entryKind,
          parentLiabilityId: linkedTargetLiabilityId,
          category: cand.category,
          isPassThrough: cand.isPassThrough,
          isRemittableObligation: cand.isRemittableObligation,
          isRecoverableInputCredit: cand.isRecoverableInputCredit,
          sourceType,
          sourceId,
          sourceReferenceNumber: sourceRef,
          dedupeKey:
            recognitionPolicy === 'EXPLICIT_POLICY_OVERRIDE' &&
            entries.some((e) => e.dedupeKey === cand.dedupeKey && e.status === 'REVERSED')
              ? `${cand.dedupeKey}::REPOST-${entries.length + 1}`
              : cand.dedupeKey,
          partyType: cand.partyType,
          partyId: cand.partyId,
          partyName: cand.partyName,
          reservationId: cand.reservationId,
          invoiceId: cand.invoiceId,
          currency,
          originalAmount: cand.amount,
          signedImpactAmount: cand.signedImpactAmount,
          settledAmount: 0,
          reversedAmount: 0,
          remainingAmount: isNegativeAdjustment
            ? 0
            : cand.isRemittableObligation
              ? cand.amount
              : 0,
          recognitionPolicy,
          recognitionDate: effDate,
          dueDate: defaultDueDate,
          status: cand.isRemittableObligation && !isNegativeAdjustment ? 'OPEN' : 'INFORMATIONAL',
          taxSnapshot: cand.taxSnapshot,
          policyNoteAr: cand.policyNoteAr,
          reason: explicitPolicyOverrideReason?.trim() || undefined,
          taxPeriodId: matchedPeriodId,
          periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
          periodOverrideAuthorizedByUserId: lockCheck.usedOverride ? performedByUserId : null,
          idempotencyKey,
          createdByUserId: performedByUserId,
          createdBy: performedBy,
          createdAt: nowIso,
          updatedAt: nowIso,
          version: 1,
        };
        entries.unshift(entry);
        created.push(structuredClone(entry));
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تسجيل (${created.length}) قيد في دفتر الالتزامات الضريبية للمصدر (${sourceRef}) بعملة (${currency}).`,
        entityId: created[0].id,
        referenceNumber: created[0].entryNumber,
        data: created,
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'TaxLiabilityEntry',
          entityId: created.map((c) => c.entryNumber).join(','),
          previousValue: 'NONE',
          newValue: created
            .map((c) => `${c.entryNumber}:${c.category}=${c.signedImpactAmount} ${c.currency}`)
            .join(' | '),
          reason: `إثبات التزام ضريبي (${recognitionPolicy})`,
        },
      };
    },
  });
}

export function reverseTaxLiabilityEntryTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  liabilityId: string;
  reason: string;
  reversalDate?: string;
  expectedVersion?: number;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<{
    originalEntry: TaxLiabilityEntry;
    reversalEntry: TaxLiabilityEntry;
  }>;
} {
  const {
    state,
    liabilityId,
    reason,
    reversalDate,
    expectedVersion,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('REVERSE_TAX_LIABILITY', {
    liabilityId,
    reason: cleanReason,
    reversalDate: reversalDate ?? null,
  });

  return executeTransactionalUnitOfWork<
    TState,
    { originalEntry: TaxLiabilityEntry; reversalEntry: TaxLiabilityEntry }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'REVERSE_TAX_LIABILITY',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanReason.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'يرجى توثيق سبب عكس قيد الالتزام الضريبي (3 أحرف فأكثر).',
        };
      }
      const entries = draft.taxLiabilityEntries!;
      const target = entries.find((e) => e.id === liabilityId);
      if (!target) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'فشلت العملية: قيد الالتزام الضريبي غير موجود.',
        };
      }
      if (target.entryKind === 'REVERSAL' || target.status === 'REVERSED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `قيد الالتزام (${target.entryNumber}) معكوس بالفعل ولا يمكن عكسه مرة أخرى.`,
          entityId: target.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `قيد الالتزام الضريبي (${target.entryNumber})`,
        entityId: target.id,
        currentVersion: target.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: target.id };
      }
      if (toTaxCents(target.settledAmount) > 0) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن عكس قيد الالتزام (${target.entryNumber}) لوجود مبلغ مورد/مسوّى (${target.settledAmount} ${target.currency}). يجب عكس التوريد الضريبي المرتبط أولاً.`,
          entityId: target.id,
        };
      }

      const effDate = (reversalDate || nowIso.slice(0, 10)).trim().slice(0, 10);
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: effDate,
        currency: target.currency,
        operationLabelAr: `عكس قيد التزام ضريبي (${target.entryNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr!, entityId: target.id };
      }

      const reversalNum = nextSeqCode(
        'TXL-REV-',
        entries.map((e) => e.entryNumber),
        4
      );
      const reversalEntry: TaxLiabilityEntry = {
        id: `TXL-REV-${target.id}`,
        entryNumber: reversalNum,
        entryKind: 'REVERSAL',
        parentLiabilityId: target.id,
        category: target.category,
        isPassThrough: target.isPassThrough,
        isRemittableObligation: false,
        isRecoverableInputCredit: target.isRecoverableInputCredit,
        sourceType: target.sourceType,
        sourceId: target.sourceId,
        sourceReferenceNumber: target.sourceReferenceNumber,
        dedupeKey: `${target.dedupeKey}::REVERSAL::${target.id}`,
        partyType: target.partyType,
        partyId: target.partyId,
        partyName: target.partyName,
        reservationId: target.reservationId,
        invoiceId: target.invoiceId,
        currency: target.currency,
        originalAmount: target.originalAmount,
        signedImpactAmount: fromTaxCents(-toTaxCents(target.signedImpactAmount)),
        settledAmount: 0,
        reversedAmount: target.originalAmount,
        remainingAmount: 0,
        recognitionPolicy: target.recognitionPolicy,
        recognitionDate: effDate,
        dueDate: null,
        status: 'REVERSED',
        taxSnapshot: structuredClone(target.taxSnapshot),
        policyNoteAr: `عكس قيد الالتزام (${target.entryNumber}) دون حذف السجل الأصلي`,
        reason: cleanReason,
        taxPeriodId: findMatchingTaxPeriodId(draft.taxPeriods!, effDate, target.currency),
        periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
        periodOverrideAuthorizedByUserId: lockCheck.usedOverride ? performedByUserId : null,
        idempotencyKey,
        createdByUserId: performedByUserId,
        createdBy: performedBy,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
      };

      target.reversedAmount = target.originalAmount;
      target.remainingAmount = 0;
      target.status = 'REVERSED';
      target.updatedAt = nowIso;
      target.version += 1;

      entries.unshift(reversalEntry);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم عكس قيد الالتزام (${target.entryNumber}) بقيد عكسي (${reversalEntry.entryNumber}) مع حفظ السجل التاريخي بالكامل.`,
        entityId: reversalEntry.id,
        referenceNumber: reversalEntry.entryNumber,
        newVersion: target.version,
        data: {
          originalEntry: structuredClone(target),
          reversalEntry: structuredClone(reversalEntry),
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'TaxLiabilityEntry',
          entityId: target.id,
          previousValue: `${target.entryNumber} OPEN/Rem:${target.originalAmount} ${target.currency}`,
          newValue: `REVERSED via ${reversalEntry.entryNumber} | Signed:${reversalEntry.signedImpactAmount}`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// P0-10: TAX REMITTANCE & AUTHORITY SETTLEMENT
// ============================================================================

export function recordTaxRemittanceTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  currency: CurrencyCode;
  remittanceDate: string;
  totalAmount: number;
  financialAccountId: string;
  method: PaymentMethod;
  authorityOrRecipientName: string;
  referenceNote?: string;
  notes?: string;
  allocations: Array<{ liabilityId: string; amount: number }>;
  excessHandlingMode?: 'REJECT' | 'EXPLICIT_UNALLOCATED_ADVANCE';
  allowExcessTaxCredit?: boolean;
  excessReason?: string;
  expectedAccountVersion?: number;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<TaxRemittanceRecord>;
} {
  const {
    state,
    currency,
    remittanceDate,
    totalAmount,
    financialAccountId,
    method,
    authorityOrRecipientName,
    referenceNote = '',
    notes = '',
    allocations,
    excessHandlingMode = 'REJECT',
    allowExcessTaxCredit = false,
    excessReason = '',
    expectedAccountVersion,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanDate = (remittanceDate || '').trim().slice(0, 10);
  const cleanAuthority = (authorityOrRecipientName || '').trim();
  const totalCents = toTaxCents(totalAmount);

  const fingerprint = computeOperationFingerprint('CREATE_TAX_REMITTANCE', {
    currency,
    remittanceDate: cleanDate,
    totalCents,
    financialAccountId,
    method,
    authority: cleanAuthority,
    allocations: (allocations || []).map((a) => ({
      liabilityId: a.liabilityId,
      cents: toTaxCents(a.amount),
    })),
    excessHandlingMode,
    allowExcessTaxCredit,
  });

  return executeTransactionalUnitOfWork<TState, TaxRemittanceRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'CREATE_TAX_REMITTANCE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return { outcomeStatus: 'FAILED', messageAr: 'تاريخ التوريد الضريبي غير صالح (YYYY-MM-DD).' };
      }
      if (!isValidPaymentMethod(method)) {
        return { outcomeStatus: 'FAILED', messageAr: `طريقة الدفع (${String(method)}) غير معتمدة.` };
      }
      if (!Number.isFinite(totalAmount) || totalCents <= 0) {
        return { outcomeStatus: 'FAILED', messageAr: 'مبلغ التوريد الضريبي يجب أن يكون أكبر من الصفر.' };
      }
      if (cleanAuthority.length < 2) {
        return { outcomeStatus: 'FAILED', messageAr: 'يجب تحديد الجهة المستلمة / الهيئة الضريبية للتوريد.' };
      }

      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: cleanDate,
        currency,
        operationLabelAr: 'توريد/سداد التزام ضريبي',
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr! };
      }

      const account = draft.financialAccounts.find((a) => a.id === financialAccountId);
      if (!account) {
        return { outcomeStatus: 'FAILED', messageAr: 'الحساب المالي المختار للتوريد غير موجود.' };
      }
      if (!account.isActive) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `الحساب المالي (${account.nameAr}) معطّل حالياً ولا يقبل الصرف منه.`,
          entityId: account.id,
        };
      }
      if (account.currency !== currency) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `تعارض عملة: عملة الحساب (${account.currency}) لا تطابق عملة التوريد الضريبي (${currency}).`,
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
        return { outcomeStatus: 'CONFLICT', messageAr: accOcc.reasonAr!, entityId: account.id };
      }

      const balCents = toTaxCents(account.currentBalance);
      if (!account.allowOverdraft && balCents < totalCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `رصيد الحساب (${account.nameAr}: ${fromTaxCents(balCents)} ${currency}) غير كافٍ لتغطية التوريد الضريبي (${fromTaxCents(totalCents)} ${currency}).`,
          entityId: account.id,
        };
      }

      const entries = draft.taxLiabilityEntries!;
      const remAllocList: TaxRemittanceAllocation[] = [];
      const seenLiabilityIds = new Set<string>();
      let allocatedCents = 0;

      for (const item of allocations || []) {
        const lid = (item.liabilityId || '').trim();
        const allocCents = toTaxCents(item.amount);
        if (!lid || allocCents <= 0 || !Number.isFinite(item.amount)) {
          return {
            outcomeStatus: 'FAILED',
            messageAr: `بند التوزيع الضريبي (${lid || '?'}) غير صالح أو قيمته صفرية.`,
          };
        }
        if (seenLiabilityIds.has(lid)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تم تكرار نفس الالتزام الضريبي (${lid}) ضمن طلب التوريد الواحد.`,
          };
        }
        seenLiabilityIds.add(lid);

        const entry = entries.find((e) => e.id === lid);
        if (!entry) {
          return { outcomeStatus: 'FAILED', messageAr: `قيد الالتزام الضريبي (${lid}) غير موجود.` };
        }
        if (entry.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تعارض عملة: الالتزام (${entry.entryNumber}) بعملة (${entry.currency}) لا يطابق عملة التوريد (${currency}).`,
            entityId: entry.id,
          };
        }
        if (
          entry.entryKind === 'REVERSAL' ||
          !entry.isRemittableObligation ||
          !isRemittableTaxLiabilityCategory(entry.category)
        ) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `الالتزام (${entry.entryNumber}: ${entry.category}) غير قابل للتوريد النقدي المباشر.`,
            entityId: entry.id,
          };
        }
        if (entry.status === 'REVERSED' || entry.status === 'SETTLED') {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `الالتزام (${entry.entryNumber}) حالته (${entry.status}) ولا يقبل تسويات إضافية.`,
            entityId: entry.id,
          };
        }
        const remCents = toTaxCents(entry.remainingAmount);
        if (allocCents > remCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تجاوز التوريد (Over-settlement): المبلغ المخصص (${fromTaxCents(allocCents)} ${currency}) للالتزام (${entry.entryNumber}) يتجاوز المتبقي (${fromTaxCents(remCents)} ${currency}).`,
            entityId: entry.id,
          };
        }
        allocatedCents += allocCents;
        remAllocList.push({
          liabilityId: entry.id,
          liabilityNumber: entry.entryNumber,
          category: entry.category,
          allocatedAmount: fromTaxCents(allocCents),
          remainingBefore: fromTaxCents(remCents),
          remainingAfter: fromTaxCents(remCents - allocCents),
        });
      }

      if (allocatedCents > totalCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `مجموع المبالغ الموزعة على الالتزامات (${fromTaxCents(allocatedCents)} ${currency}) يتجاوز إجمالي الدفعة (${fromTaxCents(totalCents)} ${currency}).`,
        };
      }

      const excessCents = totalCents - allocatedCents;
      if (excessCents > 0) {
        const allowExplicitExcess =
          excessHandlingMode === 'EXPLICIT_UNALLOCATED_ADVANCE' &&
          allowExcessTaxCredit === true &&
          excessReason.trim().length >= 5;
        if (!allowExplicitExcess) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `رفض التوريد الزائد (Excess Settlement Guard): إجمالي الدفعة (${fromTaxCents(totalCents)}) يتجاوز إجمالي الالتزامات المخصصة (${fromTaxCents(allocatedCents)}) بفارق (${fromTaxCents(excessCents)} ${currency}). لا يُسمح بالدفع الزائد إلا بتفعيل وضع الرصيد الدائن الضريبي الموثق بالسبب.`,
          };
        }
      }
      if (remAllocList.length === 0 && excessCents === 0) {
        return { outcomeStatus: 'FAILED', messageAr: 'يجب تخصيص مبلغ التوريد على التزام ضريبي واحد على الأقل.' };
      }

      const allWht =
        remAllocList.length > 0 &&
        remAllocList.every((a) => a.category === 'WITHHOLDING_TAX_PAYABLE');
      const remittanceNumber = nextSeqCode(
        'TXR-2026-',
        draft.taxRemittances!.map((r) => r.remittanceNumber),
        4
      );
      const remittanceId = `TXR-${draft.taxRemittances!.length + 1}-${remittanceNumber}`;
      const newBalCents = balCents - totalCents;
      const moveId = `MOV-TAX-${remittanceId}`;

      let singleLinkedWhtId: string | null = null;
      for (const alloc of remAllocList) {
        const entry = entries.find((e) => e.id === alloc.liabilityId)!;
        const allocCents = toTaxCents(alloc.allocatedAmount);
        const newSettledCents = toTaxCents(entry.settledAmount) + allocCents;
        const newRemCents = Math.max(0, toTaxCents(entry.remainingAmount) - allocCents);
        entry.settledAmount = fromTaxCents(newSettledCents);
        entry.remainingAmount = fromTaxCents(newRemCents);
        entry.status = newRemCents === 0 ? 'SETTLED' : 'PARTIALLY_SETTLED';
        entry.updatedAt = nowIso;
        entry.version += 1;

        if (entry.sourceType === 'WITHHOLDING_TAX') {
          const wht = draft.withholdingTaxRecords!.find(
            (w) => w.id === entry.sourceId || w.linkedTaxLiabilityId === entry.id
          );
          if (wht) {
            singleLinkedWhtId = remAllocList.length === 1 ? wht.id : singleLinkedWhtId;
            if (newRemCents === 0 && wht.status !== 'REVERSED') {
              wht.status = 'SETTLED';
              wht.linkedTaxRemittanceId = remittanceId;
              wht.updatedAt = nowIso;
              wht.version += 1;
            }
          }
        }
      }

      account.currentBalance = fromTaxCents(newBalCents);
      account.version = (account.version ?? 1) + 1;
      account.updatedAt = nowIso;

      const movement: CashMovement = {
        id: moveId,
        referenceNumber: remittanceNumber,
        date: cleanDate,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: allWht ? 'WITHHOLDING_TAX_REMITTANCE_OUT' : 'TAX_REMITTANCE_OUT',
        amount: fromTaxCents(totalCents),
        currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedTaxRemittanceId: remittanceId,
        linkedWithholdingTaxId: allWht ? singleLinkedWhtId : null,
        balanceAfter: account.currentBalance,
        idempotencyKey,
        description: `توريد ضريبي إلى (${cleanAuthority}) — ${remittanceNumber} [${remAllocList.map((a) => a.liabilityNumber).join(', ') || 'رصيد ضريبي'}]`,
        performedBy,
      };
      draft.cashMovements.unshift(movement);

      const record: TaxRemittanceRecord = {
        id: remittanceId,
        remittanceNumber,
        currency,
        remittanceDate: cleanDate,
        totalAmount: fromTaxCents(totalCents),
        allocatedTotalAmount: fromTaxCents(allocatedCents),
        excessAmount: fromTaxCents(excessCents),
        excessHandlingMode: excessCents > 0 ? 'EXPLICIT_UNALLOCATED_ADVANCE' : excessHandlingMode,
        excessReason: excessCents > 0 ? excessReason.trim() : null,
        financialAccountId: account.id,
        financialAccountName: account.nameAr,
        method,
        cashMovementId: moveId,
        reversalCashMovementId: null,
        authorityOrRecipientName: cleanAuthority,
        referenceNote: referenceNote.trim(),
        allocations: remAllocList,
        status: 'POSTED',
        notes: notes.trim(),
        reversedAt: null,
        reversedByUserId: null,
        reversedBy: null,
        reversalReason: null,
        taxPeriodId: findMatchingTaxPeriodId(draft.taxPeriods!, cleanDate, currency),
        periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
        idempotencyKey,
        performedByUserId,
        performedBy,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
      };
      draft.taxRemittances!.unshift(record);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تنفيذ التوريد الضريبي (${remittanceNumber}) بمبلغ ${record.totalAmount} ${currency} إلى (${cleanAuthority}) وتحديث أرصدة الالتزامات والصندوق بدقة.`,
        entityId: record.id,
        referenceNumber: record.remittanceNumber,
        newVersion: record.version,
        data: structuredClone(record),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'TaxRemittanceRecord',
          entityId: record.id,
          previousValue: `AccBal:${fromTaxCents(balCents)} ${currency}`,
          newValue: `Rem:${record.totalAmount} ${currency} | Alloc:${remAllocList.length} | AccBal:${account.currentBalance}`,
          reason: `توريد التزامات ضريبية إلى ${cleanAuthority}`,
        },
      };
    },
  });
}

export function reverseTaxRemittanceTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  remittanceId: string;
  reason: string;
  reversalDate?: string;
  expectedVersion?: number;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<TaxRemittanceRecord>;
} {
  const {
    state,
    remittanceId,
    reason,
    reversalDate,
    expectedVersion,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('REVERSE_TAX_REMITTANCE', {
    remittanceId,
    reason: cleanReason,
    reversalDate: reversalDate ?? null,
  });

  return executeTransactionalUnitOfWork<TState, TaxRemittanceRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'REVERSE_TAX_REMITTANCE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanReason.length < 3) {
        return { outcomeStatus: 'FAILED', messageAr: 'يرجى إدخال سبب موثق لعكس التوريد الضريبي.' };
      }
      const rem = draft.taxRemittances!.find((r) => r.id === remittanceId);
      if (!rem) {
        return { outcomeStatus: 'FAILED', messageAr: 'سجل التوريد الضريبي غير موجود.' };
      }
      if (rem.status === 'REVERSED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `التوريد الضريبي (${rem.remittanceNumber}) معكوس مسبقاً.`,
          entityId: rem.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `التوريد الضريبي (${rem.remittanceNumber})`,
        entityId: rem.id,
        currentVersion: rem.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: rem.id };
      }

      const effDate = (reversalDate || nowIso.slice(0, 10)).trim().slice(0, 10);
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: effDate,
        currency: rem.currency,
        operationLabelAr: `عكس توريد ضريبي (${rem.remittanceNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr!, entityId: rem.id };
      }

      const account = draft.financialAccounts.find((a) => a.id === rem.financialAccountId);
      if (!account) {
        return { outcomeStatus: 'FAILED', messageAr: 'الحساب المالي المرتبط بالتوريد غير موجود.' };
      }

      const prevBalCents = toTaxCents(account.currentBalance);
      const refundCents = toTaxCents(rem.totalAmount);
      account.currentBalance = fromTaxCents(prevBalCents + refundCents);
      account.version = (account.version ?? 1) + 1;
      account.updatedAt = nowIso;

      const origMove = draft.cashMovements.find((m) => m.id === rem.cashMovementId);
      const isWht = origMove?.movementType === 'WITHHOLDING_TAX_REMITTANCE_OUT';
      const revMoveId = `MOV-TAXREV-${rem.id}`;
      const reversalMovement: CashMovement = {
        id: revMoveId,
        referenceNumber: `${rem.remittanceNumber}-REV`,
        date: effDate,
        accountId: account.id,
        accountName: account.nameAr,
        movementType: isWht ? 'WITHHOLDING_TAX_REMITTANCE_REVERSAL_IN' : 'TAX_REMITTANCE_REVERSAL_IN',
        amount: rem.totalAmount,
        currency: rem.currency,
        linkedTransferId: null,
        linkedPaymentId: null,
        linkedTaxRemittanceId: rem.id,
        linkedWithholdingTaxId: origMove?.linkedWithholdingTaxId ?? null,
        linkedReversalOfMovementId: rem.cashMovementId,
        balanceAfter: account.currentBalance,
        idempotencyKey,
        description: `عكس توريد ضريبي (${rem.remittanceNumber}) — ${cleanReason}`,
        performedBy,
      };
      draft.cashMovements.unshift(reversalMovement);

      for (const alloc of rem.allocations) {
        const entry = draft.taxLiabilityEntries!.find((e) => e.id === alloc.liabilityId);
        if (!entry) continue;
        const allocCents = toTaxCents(alloc.allocatedAmount);
        const nextSettledCents = Math.max(0, toTaxCents(entry.settledAmount) - allocCents);
        const maxRemittableCents = Math.max(
          0,
          toTaxCents(entry.originalAmount) - toTaxCents(entry.reversedAmount)
        );
        const nextRemCents = Math.min(
          maxRemittableCents,
          toTaxCents(entry.remainingAmount) + allocCents
        );
        entry.settledAmount = fromTaxCents(nextSettledCents);
        entry.remainingAmount = fromTaxCents(nextRemCents);
        entry.status =
          entry.status === 'REVERSED'
            ? 'REVERSED'
            : nextSettledCents === 0
              ? 'OPEN'
              : 'PARTIALLY_SETTLED';
        entry.updatedAt = nowIso;
        entry.version += 1;

        if (entry.sourceType === 'WITHHOLDING_TAX') {
          const wht = draft.withholdingTaxRecords!.find(
            (w) => w.id === entry.sourceId || w.linkedTaxLiabilityId === entry.id
          );
          if (wht && wht.status === 'SETTLED') {
            wht.status = 'RECORDED';
            wht.linkedTaxRemittanceId = null;
            wht.updatedAt = nowIso;
            wht.version += 1;
          }
        }
      }

      rem.status = 'REVERSED';
      rem.reversedAt = nowIso;
      rem.reversedByUserId = performedByUserId;
      rem.reversedBy = performedBy;
      rem.reversalReason = cleanReason;
      rem.reversalCashMovementId = revMoveId;
      rem.updatedAt = nowIso;
      rem.version += 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم عكس التوريد الضريبي (${rem.remittanceNumber}) وإعادة مبلغ ${rem.totalAmount} ${rem.currency} إلى الحساب وأرصدة الالتزامات.`,
        entityId: rem.id,
        referenceNumber: rem.remittanceNumber,
        newVersion: rem.version,
        data: structuredClone(rem),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'TaxRemittanceRecord',
          entityId: rem.id,
          previousValue: `POSTED ${rem.totalAmount} ${rem.currency} | Acc:${fromTaxCents(prevBalCents)}`,
          newValue: `REVERSED | RevMove:${revMoveId} | Acc:${account.currentBalance}`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// P0-11: COMMERCIAL ADJUSTMENTS & DEBT WRITE-OFFS
// ============================================================================

function executeCommercialAdjustmentPostingOnDraft(params: {
  draft: TaxGovernanceTransactionalState;
  record: CommercialAdjustmentRecord;
  approverUserId: string;
  approverName: string;
  nowIso: string;
  usedSingleOwnerException: boolean;
  singleOwnerExceptionReason?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
}): {
  valid: boolean;
  conflict?: boolean;
  reasonAr?: string;
} {
  const {
    draft,
    record,
    approverUserId,
    approverName,
    nowIso,
    usedSingleOwnerException,
    singleOwnerExceptionReason,
    periodOverrideReason,
    hasPeriodOverridePermission,
  } = params;

  const lockCheck = enforceTaxPeriodUnlockedOnDraft({
    draft,
    effectiveDateIso: record.effectiveDate,
    currency: record.currency,
    operationLabelAr: `اعتماد تسوية تجارية / شطب دين (${record.referenceNumber})`,
    performedByUserId: approverUserId,
    hasOverridePermission: hasPeriodOverridePermission,
    overrideReason: periodOverrideReason,
  });
  if (!lockCheck.allowed) {
    return { valid: false, conflict: true, reasonAr: lockCheck.reasonAr! };
  }

  let linkedInv: CustomerInvoice | SupplierInvoice | undefined;
  if (record.invoiceId) {
    linkedInv =
      record.partyType === 'CUSTOMER'
        ? draft.customerInvoices!.find((i) => i.id === record.invoiceId)
        : draft.supplierInvoices!.find((i) => i.id === record.invoiceId);
    if (!linkedInv) {
      return { valid: false, reasonAr: 'الفاتورة المرتبطة بالتسوية غير موجودة.' };
    }
    if (linkedInv.status === 'DRAFT' || linkedInv.status === 'VOID') {
      return {
        valid: false,
        conflict: true,
        reasonAr: `لا يمكن تنفيذ تسوية على فاتورة في حالة (${linkedInv.status}).`,
      };
    }
    if (
      record.direction === 'REDUCE_PARTY_BALANCE' &&
      toTaxCents(record.amount) > toTaxCents(linkedInv.outstandingBalance)
    ) {
      return {
        valid: false,
        conflict: true,
        reasonAr: `مبلغ التسوية (${record.amount} ${record.currency}) يتجاوز الرصيد المتبقي المفتوح للفاتورة (${linkedInv.outstandingBalance} ${record.currency}).`,
      };
    }

    if (record.hasExplicitTaxBasis) {
      const custOut =
        record.partyType === 'CUSTOMER' ? (linkedInv as CustomerInvoice).outputTaxAmount ?? 0 : undefined;
      const custPass =
        record.partyType === 'CUSTOMER'
          ? (linkedInv as CustomerInvoice).passThroughTaxesAndFeesAmount ?? 0
          : undefined;
      const supRecIn =
        record.partyType === 'SUPPLIER'
          ? (linkedInv as SupplierInvoice).recoverableInputTaxAmount ?? 0
          : undefined;
      const taxReval = validateCommercialAdjustmentTaxImpactPure({
        amount: record.amount,
        direction: record.direction,
        hasExplicitTaxBasis: record.hasExplicitTaxBasis,
        taxBasisNoteAr: record.taxBasisNoteAr,
        netCommercialDelta: record.netCommercialDelta,
        outputTaxDelta: record.outputTaxDelta,
        recoverableInputTaxDelta: record.recoverableInputTaxDelta,
        nonRecoverableInputTaxDelta: record.nonRecoverableInputTaxDelta,
        passThroughTaxDelta: record.passThroughTaxDelta,
        existingInvoiceOutputTaxAmount: custOut,
        existingInvoicePassThroughAmount: custPass,
        existingInvoiceRecoverableInputTaxAmount: supRecIn,
      });
      if (!taxReval.valid) {
        return { valid: false, conflict: true, reasonAr: taxReval.errorMessageAr! };
      }
    }
  }

  const rateToSar = resolveExchangeRateToSarSafely({
    exchangeRates: draft.exchangeRates,
    currency: record.currency,
    asOfDateIso: record.effectiveDate,
  });

  if (record.partyType === 'CUSTOMER') {
    const cust = draft.customers.find((c) => c.id === record.partyId);
    if (!cust) {
      return { valid: false, reasonAr: 'ملف العميل غير موجود.' };
    }
    const txId = `CTX-CADJ-${record.id}`;
    const isWriteOff =
      record.adjustmentCategory === 'BAD_DEBT_WRITE_OFF' ||
      record.adjustmentCategory === 'SMALL_BALANCE_WRITE_OFF';
    draft.customerTransactions.push({
      id: txId,
      customerId: record.partyId,
      date: record.effectiveDate,
      referenceNumber: record.referenceNumber,
      type: isWriteOff || record.adjustmentCategory === 'BANK_FEE_VARIANCE' ? 'ADJUSTMENT' : 'DISCOUNT',
      description: `${isWriteOff ? 'شطب دين معتمد' : 'تسوية تجارية معتمدة'} (${record.referenceNumber}): ${record.reason}`,
      debit: record.direction === 'INCREASE_PARTY_BALANCE' ? record.amount : 0,
      credit: record.direction === 'REDUCE_PARTY_BALANCE' ? record.amount : 0,
      currency: record.currency,
      exchangeRateToSAR: rateToSar,
      reservationId: record.reservationId ?? null,
    });
    record.linkedLedgerTransactionId = txId;
  } else {
    const sup = draft.suppliers.find((s) => s.id === record.partyId);
    if (!sup) {
      return { valid: false, reasonAr: 'ملف المورد غير موجود.' };
    }
    const txId = `STX-CADJ-${record.id}`;
    draft.supplierTransactions.push({
      id: txId,
      supplierId: record.partyId,
      date: record.effectiveDate,
      referenceNumber: record.referenceNumber,
      type: record.adjustmentCategory === 'SUPPLIER_VOLUME_REBATE' ? 'DISCOUNT' : 'ADJUSTMENT',
      description: `تسوية حساب مورد (${record.referenceNumber}): ${record.reason}`,
      debit: record.direction === 'REDUCE_PARTY_BALANCE' ? record.amount : 0,
      credit: record.direction === 'INCREASE_PARTY_BALANCE' ? record.amount : 0,
      currency: record.currency,
      exchangeRateToSAR: rateToSar,
      reservationId: record.reservationId ?? null,
    });
    record.linkedLedgerTransactionId = txId;
  }

  // Update linked invoice outstanding balance WITHOUT mutating original totalAmount, cash paidAmount, or taxSummarySnapshot
  if (linkedInv && record.direction === 'REDUCE_PARTY_BALANCE') {
    const prevOut = linkedInv.outstandingBalance;
    const prevNonCashCents = toTaxCents(linkedInv.nonCashSettledAmount ?? 0);
    const nextNonCash = fromTaxCents(prevNonCashCents + toTaxCents(record.amount));
    linkedInv.nonCashSettledAmount = nextNonCash;
    const derived = deriveInvoiceStatusPure({
      currentStatus: linkedInv.status,
      totalAmount: linkedInv.totalAmount,
      paidAmount: linkedInv.paidAmount,
      nonCashSettledAmount: nextNonCash,
      dueDate: linkedInv.dueDate,
      referenceDateIso: record.effectiveDate,
    });
    linkedInv.outstandingBalance = derived.outstandingBalance;
    linkedInv.status = derived.status;
    linkedInv.updatedAt = nowIso;
    linkedInv.version = (linkedInv.version ?? 1) + 1;
    linkedInv.adjustments = linkedInv.adjustments ?? [];
    linkedInv.adjustments.unshift({
      id: `IADJ-CADJ-${record.id}`,
      type:
        record.adjustmentCategory === 'BAD_DEBT_WRITE_OFF' ||
        record.adjustmentCategory === 'SMALL_BALANCE_WRITE_OFF'
          ? 'MANUAL_DISCOUNT'
          : 'MANUAL_DISCOUNT',
      referenceNumber: record.referenceNumber,
      date: record.effectiveDate,
      amount: record.amount,
      direction: 'REDUCE_TOTAL',
      reason: `تسوية تجارية / شطب دين (${record.adjustmentCategory}): ${record.reason}`,
      linkedReservationId: record.reservationId ?? null,
      performedBy: approverName,
      createdAt: nowIso,
    });
    linkedInv.auditHistory = linkedInv.auditHistory ?? [];
    linkedInv.auditHistory.unshift({
      id: `IAUD-CADJ-${record.id}`,
      action: 'CREDIT_NOTE_APPLIED',
      timestamp: nowIso,
      performedByUserId: approverUserId,
      performedByUserName: approverName,
      previousValue: `Out:${prevOut} | NonCash:${fromTaxCents(prevNonCashCents)}`,
      newValue: `Out:${linkedInv.outstandingBalance} | NonCash:${nextNonCash} (TaxSnapshot untouched)`,
      reason: record.reason,
    });
  }

  // ONLY create TaxAdjustmentRecord + TaxLiabilityEntry if explicitly justified by tax basis
  if (record.hasExplicitTaxBasis && toTaxCents(record.taxDelta) > 0) {
    const sign = record.direction === 'REDUCE_PARTY_BALANCE' ? -1 : 1;
    const taxAdjId = `TXADJ-CADJ-${record.id}`;
    const taxAdjNum = nextSeqCode(
      'TXADJ-2026-',
      draft.taxAdjustments!.map((a) => a.referenceNumber),
      4
    );
    const isWriteOff =
      record.adjustmentCategory === 'BAD_DEBT_WRITE_OFF' ||
      record.adjustmentCategory === 'SMALL_BALANCE_WRITE_OFF';

    const taxAdj: TaxAdjustmentRecord = {
      id: taxAdjId,
      referenceNumber: taxAdjNum,
      sourceType: isWriteOff ? 'DEBT_WRITEOFF' : 'COMMERCIAL_ADJUSTMENT',
      partyType: record.partyType,
      partyId: record.partyId,
      reservationId: record.reservationId ?? null,
      invoiceId: record.invoiceId ?? null,
      originalTaxSnapshotRef: record.invoiceNumber ?? null,
      currency: record.currency,
      originalGrossAmount: linkedInv ? linkedInv.totalAmount : record.amount,
      cancelledGrossAmount: record.amount,
      retainedPenaltyGrossAmount: 0,
      retainedPenaltyNetAmount: 0,
      retainedPenaltyTaxAmount: 0,
      originalTaxAmount: 0,
      adjustedTaxAmount: fromTaxCents(sign * toTaxCents(record.taxDelta)),
      netDeltaAmount: fromTaxCents(sign * toTaxCents(record.netCommercialDelta)),
      taxDeltaAmount: fromTaxCents(sign * toTaxCents(record.taxDelta)),
      passThroughTaxDeltaAmount: fromTaxCents(sign * toTaxCents(record.passThroughTaxDelta)),
      brokerFeeDeltaAmount: 0,
      outputTaxDeltaAmount: fromTaxCents(sign * toTaxCents(record.outputTaxDelta)),
      inputTaxDeltaAmount: fromTaxCents(
        sign * (toTaxCents(record.recoverableInputTaxDelta) + toTaxCents(record.nonRecoverableInputTaxDelta))
      ),
      recoverableInputTaxDeltaAmount: fromTaxCents(sign * toTaxCents(record.recoverableInputTaxDelta)),
      nonRecoverableInputTaxDeltaAmount: fromTaxCents(
        sign * toTaxCents(record.nonRecoverableInputTaxDelta)
      ),
      refundableAmount: 0,
      policyTreatmentNoteAr: record.taxBasisNoteAr,
      isTaxOnPenaltyConfigured: false,
      status: 'ACTIVE',
      idempotencyKey: record.idempotencyKey,
      createdAt: nowIso,
      performedBy: approverName,
      performedByUserId: approverUserId,
    };
    draft.taxAdjustments!.unshift(taxAdj);
    record.linkedTaxAdjustmentId = taxAdj.id;

    const liabIds: string[] = [];
    const appendTaxDeltaEntry = (
      cat: TaxLiabilityEntryCategory,
      rawDelta: number,
      isRecovCredit: boolean
    ) => {
      const c = toTaxCents(rawDelta);
      if (c === 0) return;
      const signed = sign * c;
      const entryNum = nextSeqCode(
        'TXL-2026-',
        draft.taxLiabilityEntries!.map((e) => e.entryNumber),
        4
      );
      const entry: TaxLiabilityEntry = {
        id: `TXL-CADJ-${record.id}-${cat}`,
        entryNumber: entryNum,
        entryKind: 'ADJUSTMENT',
        parentLiabilityId: null,
        category: cat,
        isPassThrough: isPassThroughLiabilityCategory(cat),
        isRemittableObligation: signed > 0 && (cat === 'OUTPUT_TAX' || isPassThroughLiabilityCategory(cat)),
        isRecoverableInputCredit: isRecovCredit,
        sourceType: isWriteOff ? 'DEBT_WRITEOFF' : 'COMMERCIAL_ADJUSTMENT',
        sourceId: record.id,
        sourceReferenceNumber: record.referenceNumber,
        dedupeKey: buildTaxLiabilityDedupeKeyPure({
          sourceType: isWriteOff ? 'DEBT_WRITEOFF' : 'COMMERCIAL_ADJUSTMENT',
          sourceId: record.id,
          category: cat,
          entryKind: 'ADJUSTMENT',
        }),
        partyType: record.partyType,
        partyId: record.partyId,
        partyName: record.partyName,
        reservationId: record.reservationId ?? null,
        invoiceId: record.invoiceId ?? null,
        currency: record.currency,
        originalAmount: fromTaxCents(c),
        signedImpactAmount: fromTaxCents(signed),
        settledAmount: 0,
        reversedAmount: 0,
        remainingAmount: signed > 0 && (cat === 'OUTPUT_TAX' || isPassThroughLiabilityCategory(cat)) ? fromTaxCents(c) : 0,
        recognitionPolicy: 'EXPLICIT_POLICY_OVERRIDE',
        recognitionDate: record.effectiveDate,
        dueDate: null,
        status:
          signed > 0 && (cat === 'OUTPUT_TAX' || isPassThroughLiabilityCategory(cat))
            ? 'OPEN'
            : 'INFORMATIONAL',
        taxSnapshot: record.originalTaxSnapshot
          ? structuredClone(record.originalTaxSnapshot)
          : { source: 'COMMERCIAL_ADJUSTMENT', referenceNumber: record.referenceNumber },
        policyNoteAr: record.taxBasisNoteAr,
        reason: record.reason,
        taxPeriodId: findMatchingTaxPeriodId(draft.taxPeriods!, record.effectiveDate, record.currency),
        periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
        periodOverrideAuthorizedByUserId: lockCheck.usedOverride ? approverUserId : null,
        idempotencyKey: record.idempotencyKey,
        createdByUserId: approverUserId,
        createdBy: approverName,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
      };
      draft.taxLiabilityEntries!.unshift(entry);
      liabIds.push(entry.id);
    };

    appendTaxDeltaEntry('OUTPUT_TAX', record.outputTaxDelta, false);
    appendTaxDeltaEntry('PASS_THROUGH_OTHER', record.passThroughTaxDelta, false);
    appendTaxDeltaEntry('RECOVERABLE_INPUT_TAX', record.recoverableInputTaxDelta, true);
    appendTaxDeltaEntry('NON_RECOVERABLE_INPUT_TAX', record.nonRecoverableInputTaxDelta, false);
    record.linkedTaxLiabilityEntryId = liabIds[0] ?? null;
  }

  record.approvalStatus = 'POSTED';
  record.approvedByUserId = approverUserId;
  record.approvedBy = approverName;
  record.approvedAt = nowIso;
  record.approvedViaSingleOwnerException = usedSingleOwnerException;
  record.singleOwnerExceptionReason = usedSingleOwnerException
    ? singleOwnerExceptionReason?.trim() || null
    : null;
  record.taxPeriodId = findMatchingTaxPeriodId(draft.taxPeriods!, record.effectiveDate, record.currency);
  record.periodOverrideReason = lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null;
  record.version += 1;

  return { valid: true };
}

export function requestCommercialAdjustmentOrWriteOffTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  adjustmentCategory: CommercialAdjustmentCategory;
  partyType: InvoicePartyType;
  partyId: string;
  invoiceId?: string | null;
  reservationId?: string | null;
  currency: CurrencyCode;
  effectiveDate: string;
  amount: number;
  direction?: 'REDUCE_PARTY_BALANCE' | 'INCREASE_PARTY_BALANCE';
  hasExplicitTaxBasis?: boolean;
  taxBasisNoteAr?: string;
  netCommercialDelta?: number;
  outputTaxDelta?: number;
  recoverableInputTaxDelta?: number;
  nonRecoverableInputTaxDelta?: number;
  passThroughTaxDelta?: number;
  reason: string;
  postImmediately?: boolean;
  requiresDualControl?: boolean;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CommercialAdjustmentRecord>;
} {
  const {
    state,
    adjustmentCategory,
    partyType,
    partyId,
    invoiceId = null,
    reservationId = null,
    currency,
    effectiveDate,
    amount,
    direction = 'REDUCE_PARTY_BALANCE',
    hasExplicitTaxBasis = false,
    taxBasisNoteAr = '',
    netCommercialDelta,
    outputTaxDelta,
    recoverableInputTaxDelta,
    nonRecoverableInputTaxDelta,
    passThroughTaxDelta,
    reason,
    postImmediately = false,
    requiresDualControl,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanDate = (effectiveDate || '').trim().slice(0, 10);
  const cleanReason = (reason || '').trim();
  const isWriteOffCategory =
    adjustmentCategory === 'BAD_DEBT_WRITE_OFF' || adjustmentCategory === 'SMALL_BALANCE_WRITE_OFF';
  const effectiveDualControl = isWriteOffCategory ? true : requiresDualControl ?? true;
  const shouldPostNow = !effectiveDualControl && postImmediately;

  const fingerprint = computeOperationFingerprint('REQUEST_COMMERCIAL_ADJUSTMENT', {
    adjustmentCategory,
    partyType,
    partyId,
    invoiceId,
    currency,
    effectiveDate: cleanDate,
    amountCents: toTaxCents(amount),
    direction,
    hasExplicitTaxBasis,
    reason: cleanReason,
    shouldPostNow,
  });

  return executeTransactionalUnitOfWork<TState, CommercialAdjustmentRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'REQUEST_COMMERCIAL_ADJUSTMENT',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return { outcomeStatus: 'FAILED', messageAr: 'تاريخ التسوية غير صالح (YYYY-MM-DD).' };
      }
      if (cleanReason.length < 3) {
        return { outcomeStatus: 'FAILED', messageAr: 'يجب توثيق سبب التسوية التجارية أو شطب الدين.' };
      }

      const party =
        partyType === 'CUSTOMER'
          ? draft.customers.find((c) => c.id === partyId)
          : draft.suppliers.find((s) => s.id === partyId);
      if (!party) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: partyType === 'CUSTOMER' ? 'العميل غير موجود.' : 'المورد غير موجود.',
        };
      }
      const partyName =
        partyType === 'CUSTOMER'
          ? (party as Customer).fullName || (party as Customer).tradeName
          : (party as Supplier).tradeName;

      let invNumber: string | null = null;
      let originalTaxSnapshot: Record<string, unknown> | null = null;
      let existingOut: number | undefined;
      let existingPass: number | undefined;
      let existingRecIn: number | undefined;
      let resolvedResId = reservationId ?? null;

      if (invoiceId) {
        const inv =
          partyType === 'CUSTOMER'
            ? draft.customerInvoices!.find((i) => i.id === invoiceId)
            : draft.supplierInvoices!.find((i) => i.id === invoiceId);
        if (!inv) {
          return { outcomeStatus: 'FAILED', messageAr: 'الفاتورة المحددة غير موجودة.' };
        }
        const invPartyId =
          partyType === 'CUSTOMER'
            ? (inv as CustomerInvoice).customerId
            : (inv as SupplierInvoice).supplierId;
        if (invPartyId !== partyId) {
          return { outcomeStatus: 'CONFLICT', messageAr: 'الفاتورة المحددة لا تتبع نفس الطرف.' };
        }
        if (inv.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تعارض عملة: الفاتورة بعملة (${inv.currency}) لا تطابق عملة التسوية (${currency}).`,
          };
        }
        if (inv.status === 'DRAFT' || inv.status === 'VOID') {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `لا يمكن تسوية فاتورة بحالة (${inv.status}).`,
          };
        }
        if (
          direction === 'REDUCE_PARTY_BALANCE' &&
          toTaxCents(amount) > toTaxCents(inv.outstandingBalance)
        ) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `المبلغ المطلوب (${amount} ${currency}) يتجاوز الرصيد المفتوح للفاتورة (${inv.outstandingBalance} ${currency}).`,
          };
        }
        invNumber = inv.invoiceNumber;
        resolvedResId = resolvedResId ?? inv.linkedReservationIds[0] ?? null;
        originalTaxSnapshot = inv.taxSummarySnapshot
          ? (structuredClone(inv.taxSummarySnapshot) as unknown as Record<string, unknown>)
          : null;
        if (partyType === 'CUSTOMER') {
          existingOut = (inv as CustomerInvoice).outputTaxAmount ?? 0;
          existingPass = (inv as CustomerInvoice).passThroughTaxesAndFeesAmount ?? 0;
        } else {
          existingRecIn = (inv as SupplierInvoice).recoverableInputTaxAmount ?? 0;
        }
      }

      const taxCheck = validateCommercialAdjustmentTaxImpactPure({
        amount,
        direction,
        hasExplicitTaxBasis,
        taxBasisNoteAr:
          hasExplicitTaxBasis
            ? taxBasisNoteAr
            : isWriteOffCategory
              ? 'شطب دين تجاري بدون أثر ضريبي تلقائي'
              : 'تسوية تجارية بحتة بدون أثر ضريبي',
        netCommercialDelta,
        outputTaxDelta,
        recoverableInputTaxDelta,
        nonRecoverableInputTaxDelta,
        passThroughTaxDelta,
        existingInvoiceOutputTaxAmount: existingOut,
        existingInvoicePassThroughAmount: existingPass,
        existingInvoiceRecoverableInputTaxAmount: existingRecIn,
      });
      if (!taxCheck.valid) {
        return { outcomeStatus: 'FAILED', messageAr: taxCheck.errorMessageAr! };
      }

      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: cleanDate,
        currency,
        operationLabelAr: `طلب تسوية تجارية / شطب دين (${adjustmentCategory})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr! };
      }

      const refNum = nextSeqCode(
        'CADJ-2026-',
        draft.commercialAdjustments!.map((c) => c.referenceNumber),
        4
      );
      const recordId = `CADJ-${draft.commercialAdjustments!.length + 1}-${refNum}`;
      const record: CommercialAdjustmentRecord = {
        id: recordId,
        referenceNumber: refNum,
        adjustmentCategory,
        partyType,
        partyId,
        partyName,
        invoiceId,
        invoiceNumber: invNumber,
        reservationId: resolvedResId,
        currency,
        effectiveDate: cleanDate,
        amount: fromTaxCents(toTaxCents(amount)),
        direction,
        hasExplicitTaxBasis,
        taxBasisNoteAr: hasExplicitTaxBasis
          ? taxBasisNoteAr.trim()
          : isWriteOffCategory
            ? 'شطب دين تجاري صافي بدون تخفيض ضريبي تلقائي'
            : 'تسوية تجارية صافية بدون تعديل ضريبي',
        netCommercialDelta: taxCheck.netCommercialDelta,
        taxDelta: taxCheck.taxDelta,
        outputTaxDelta: taxCheck.outputTaxDelta,
        recoverableInputTaxDelta: taxCheck.recoverableInputTaxDelta,
        nonRecoverableInputTaxDelta: taxCheck.nonRecoverableInputTaxDelta,
        passThroughTaxDelta: taxCheck.passThroughTaxDelta,
        linkedTaxAdjustmentId: null,
        linkedTaxLiabilityEntryId: null,
        linkedLedgerTransactionId: null,
        originalTaxSnapshot,
        approvalStatus: 'PENDING_APPROVAL',
        requiresDualControl: effectiveDualControl,
        reason: cleanReason,
        rejectionReason: null,
        requestedByUserId: performedByUserId,
        requestedBy: performedBy,
        requestedAt: nowIso,
        approvedByUserId: null,
        approvedBy: null,
        approvedAt: null,
        approvedViaSingleOwnerException: false,
        singleOwnerExceptionReason: null,
        taxPeriodId: findMatchingTaxPeriodId(draft.taxPeriods!, cleanDate, currency),
        periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
        idempotencyKey,
        version: 1,
      };

      if (shouldPostNow) {
        const postRes = executeCommercialAdjustmentPostingOnDraft({
          draft,
          record,
          approverUserId: performedByUserId,
          approverName: performedBy,
          nowIso,
          usedSingleOwnerException: false,
          periodOverrideReason,
          hasPeriodOverridePermission,
        });
        if (!postRes.valid) {
          return {
            outcomeStatus: postRes.conflict ? 'CONFLICT' : 'FAILED',
            messageAr: postRes.reasonAr!,
          };
        }
      }

      draft.commercialAdjustments!.unshift(record);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: shouldPostNow
          ? `تمت العملية: تم تنفيذ الترحيل المباشر للتسوية التجارية (${record.referenceNumber}) بمبلغ ${record.amount} ${currency}.`
          : `تمت العملية: تم إنشاء طلب التسوية/شطب الدين (${record.referenceNumber}) بمبلغ ${record.amount} ${currency} وبانتظار الاعتماد الرقابي المزدوج.`,
        entityId: record.id,
        referenceNumber: record.referenceNumber,
        newVersion: record.version,
        data: structuredClone(record),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'CommercialAdjustmentRecord',
          entityId: record.id,
          previousValue: 'NONE',
          newValue: `${record.referenceNumber} (${record.approvalStatus}) ${record.amount} ${currency} | TaxDelta:${record.taxDelta}`,
          reason: cleanReason,
        },
      };
    },
  });
}

export function approveOrRejectCommercialAdjustmentTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  adjustmentId: string;
  decision: 'APPROVE' | 'REJECT';
  reason?: string;
  allowSingleOwnerException?: boolean;
  singleOwnerExceptionReason?: string;
  expectedVersion?: number;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<CommercialAdjustmentRecord>;
} {
  const {
    state,
    adjustmentId,
    decision,
    reason = '',
    allowSingleOwnerException = false,
    singleOwnerExceptionReason = '',
    expectedVersion,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المعتمد المالي',
    performedByUserId = 'USR-FIN-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const opType =
    decision === 'APPROVE' ? 'APPROVE_COMMERCIAL_ADJUSTMENT' : 'REJECT_COMMERCIAL_ADJUSTMENT';
  const fingerprint = computeOperationFingerprint(opType, {
    adjustmentId,
    decision,
    reason: reason.trim(),
    allowSingleOwnerException,
    performedByUserId,
  });

  return executeTransactionalUnitOfWork<TState, CommercialAdjustmentRecord>({
    initialState: state,
    idempotencyKey,
    operationType: opType,
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      const record = draft.commercialAdjustments!.find((c) => c.id === adjustmentId);
      if (!record) {
        return { outcomeStatus: 'FAILED', messageAr: 'طلب التسوية التجارية غير موجود.' };
      }
      if (record.approvalStatus !== 'PENDING_APPROVAL') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `الطلب (${record.referenceNumber}) حالته الحالية (${record.approvalStatus}) ولا ينتظر الاعتماد.`,
          entityId: record.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `التسوية التجارية (${record.referenceNumber})`,
        entityId: record.id,
        currentVersion: record.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: record.id };
      }

      const isWriteOff =
        record.adjustmentCategory === 'BAD_DEBT_WRITE_OFF' ||
        record.adjustmentCategory === 'SMALL_BALANCE_WRITE_OFF';
      const reqPerms = isWriteOff
        ? ['DEBT_WRITEOFF_APPROVE', 'APPROVE_FINANCE']
        : ['COMMERCIAL_ADJUSTMENT_CREATE', 'APPROVE_FINANCE'];

      const dualCheck = resolveDualControlApproval({
        users: draft.users,
        roles: draft.roles,
        requesterUserId: record.requestedByUserId,
        approverUserId: performedByUserId,
        approverName: performedBy,
        requiredPermissions: reqPerms,
        allowSingleOwnerException,
        singleOwnerExceptionReason,
      });
      if (!dualCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: dualCheck.reasonAr!, entityId: record.id };
      }

      if (decision === 'REJECT') {
        const cleanReject = reason.trim();
        if (cleanReject.length < 3) {
          return { outcomeStatus: 'FAILED', messageAr: 'يرجى توثيق سبب رفض التسوية التجارية.' };
        }
        record.approvalStatus = 'REJECTED';
        record.rejectionReason = cleanReject;
        record.approvedByUserId = performedByUserId;
        record.approvedBy = performedBy;
        record.approvedAt = nowIso;
        record.version += 1;
        return {
          outcomeStatus: 'COMPLETED',
          messageAr: `تم رفض التسوية (${record.referenceNumber}) دون أي أثر مالي أو ضريبي.`,
          entityId: record.id,
          referenceNumber: record.referenceNumber,
          newVersion: record.version,
          data: structuredClone(record),
          auditEntry: {
            userId: performedByUserId,
            userName: performedBy,
            actionType: 'STATUS_CHANGE',
            entityName: 'CommercialAdjustmentRecord',
            entityId: record.id,
            previousValue: 'PENDING_APPROVAL',
            newValue: 'REJECTED',
            reason: cleanReject,
          },
        };
      }

      const postRes = executeCommercialAdjustmentPostingOnDraft({
        draft,
        record,
        approverUserId: performedByUserId,
        approverName: performedBy,
        nowIso,
        usedSingleOwnerException: dualCheck.usedSingleOwnerException,
        singleOwnerExceptionReason,
        periodOverrideReason,
        hasPeriodOverridePermission,
      });
      if (!postRes.valid) {
        return {
          outcomeStatus: postRes.conflict ? 'CONFLICT' : 'FAILED',
          messageAr: postRes.reasonAr!,
          entityId: record.id,
        };
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم اعتماد وترحيل (${record.referenceNumber}) بمبلغ ${record.amount} ${record.currency} (الأثر الضريبي: ${record.taxDelta} ${record.currency}).`,
        entityId: record.id,
        referenceNumber: record.referenceNumber,
        newVersion: record.version,
        data: structuredClone(record),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'APPROVE',
          entityName: 'CommercialAdjustmentRecord',
          entityId: record.id,
          previousValue: 'PENDING_APPROVAL',
          newValue: `POSTED | LedgerTx:${record.linkedLedgerTransactionId} | TaxDelta:${record.taxDelta}`,
          reason: reason.trim() || record.reason,
        },
      };
    },
  });
}

// ============================================================================
// P0-12: CLIENT / SUPPLIER OFFSET (EXPLICIT DUAL-PARTY SETTLEMENT)
// ============================================================================

export function upsertPartyCommercialRelationshipTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  customerId: string;
  supplierId: string;
  relationshipStatus: 'APPROVED' | 'SUSPENDED';
  agreementReference: string;
  notes?: string;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<PartyCommercialRelationship>;
} {
  const {
    state,
    customerId,
    supplierId,
    relationshipStatus,
    agreementReference,
    notes = '',
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanRef = (agreementReference || '').trim();
  const fingerprint = computeOperationFingerprint('CREATE_PARTY_COMMERCIAL_RELATIONSHIP', {
    customerId,
    supplierId,
    relationshipStatus,
    agreementReference: cleanRef,
  });

  return executeTransactionalUnitOfWork<TState, PartyCommercialRelationship>({
    initialState: state,
    idempotencyKey,
    operationType: 'CREATE_PARTY_COMMERCIAL_RELATIONSHIP',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanRef.length < 3) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'يجب توثيق مرجع الاتفاق التجاري/القانوني لربط العميل والمورد للمقاصة.',
        };
      }
      const customer = draft.customers.find((c) => c.id === customerId);
      if (!customer) {
        return { outcomeStatus: 'FAILED', messageAr: 'العميل غير موجود.' };
      }
      const supplier = draft.suppliers.find((s) => s.id === supplierId);
      if (!supplier) {
        return { outcomeStatus: 'FAILED', messageAr: 'المورد غير موجود.' };
      }

      const rels = draft.partyCommercialRelationships!;
      let existing = rels.find((r) => r.customerId === customerId && r.supplierId === supplierId);
      const prevStatus = existing ? existing.relationshipStatus : 'NONE';

      if (existing) {
        existing.relationshipStatus = relationshipStatus;
        existing.agreementReference = cleanRef;
        existing.notes = notes.trim();
        existing.approvedByUserId = performedByUserId;
        existing.approvedBy = performedBy;
        existing.updatedAt = nowIso;
        existing.version += 1;
      } else {
        existing = {
          id: `PREL-${customerId}-${supplierId}`,
          customerId,
          customerName: customer.fullName || customer.tradeName,
          supplierId,
          supplierName: supplier.tradeName,
          relationshipStatus,
          agreementReference: cleanRef,
          notes: notes.trim(),
          approvedByUserId: performedByUserId,
          approvedBy: performedBy,
          approvedAt: nowIso,
          updatedAt: nowIso,
          version: 1,
        };
        rels.unshift(existing);
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم توثيق علاقة المقاصة التجارية (${existing.customerName} ⇄ ${existing.supplierName}) بحالة (${relationshipStatus}).`,
        entityId: existing.id,
        referenceNumber: cleanRef,
        newVersion: existing.version,
        data: structuredClone(existing),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: prevStatus === 'NONE' ? 'CREATE' : 'UPDATE',
          entityName: 'PartyCommercialRelationship',
          entityId: existing.id,
          previousValue: prevStatus,
          newValue: `${relationshipStatus} (${cleanRef})`,
          reason: notes.trim() || 'توثيق اتفاق المقاصة بين عميل ومورد',
        },
      };
    },
  });
}

export function requestClientSupplierOffsetTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  customerId: string;
  supplierId: string;
  currency: CurrencyCode;
  offsetDate: string;
  amount: number;
  reason: string;
  customerInvoiceAllocations?: Array<{ invoiceId: string; amount: number }>;
  supplierInvoiceAllocations?: Array<{ invoiceId: string; amount: number }>;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<ClientSupplierOffsetRecord>;
} {
  const {
    state,
    customerId,
    supplierId,
    currency,
    offsetDate,
    amount,
    reason,
    customerInvoiceAllocations = [],
    supplierInvoiceAllocations = [],
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المحاسب',
    performedByUserId = 'USR-FIN-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanDate = (offsetDate || '').trim().slice(0, 10);
  const cleanReason = (reason || '').trim();
  const amountCents = toTaxCents(amount);

  const fingerprint = computeOperationFingerprint('REQUEST_CLIENT_SUPPLIER_OFFSET', {
    customerId,
    supplierId,
    currency,
    offsetDate: cleanDate,
    amountCents,
    reason: cleanReason,
    custAllocs: customerInvoiceAllocations.map((a) => `${a.invoiceId}:${toTaxCents(a.amount)}`).join(','),
    supAllocs: supplierInvoiceAllocations.map((a) => `${a.invoiceId}:${toTaxCents(a.amount)}`).join(','),
  });

  return executeTransactionalUnitOfWork<TState, ClientSupplierOffsetRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'REQUEST_CLIENT_SUPPLIER_OFFSET',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return { outcomeStatus: 'FAILED', messageAr: 'تاريخ المقاصة غير صالح (YYYY-MM-DD).' };
      }
      if (!Number.isFinite(amount) || amountCents <= 0) {
        return { outcomeStatus: 'FAILED', messageAr: 'مبلغ المقاصة يجب أن يكون أكبر من الصفر.' };
      }
      if (cleanReason.length < 3) {
        return { outcomeStatus: 'FAILED', messageAr: 'يجب توثيق سبب ومبرر طلب المقاصة.' };
      }

      const rel = draft.partyCommercialRelationships!.find(
        (r) => r.customerId === customerId && r.supplierId === supplierId
      );
      if (!rel || rel.relationshipStatus !== 'APPROVED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr:
            'مرفوض (Relationship Guard): لا توجد علاقة تجارية/قانونية معتمدة بين العميل والمورد تجيز إجراء المقاصة الثنائية.',
        };
      }

      const custOpenCents = computeCustomerOpenReceivableCents({
        customerTransactions: draft.customerTransactions,
        customerId,
        currency,
      });
      const supOpenCents = computeSupplierOpenPayableCents({
        supplierTransactions: draft.supplierTransactions,
        supplierId,
        currency,
      });

      if (amountCents > custOpenCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `تجاوز رصيد العميل: مبلغ المقاصة (${fromTaxCents(amountCents)} ${currency}) يتجاوز الرصيد المدين المفتوح للعميل (${fromTaxCents(custOpenCents)} ${currency}).`,
        };
      }
      if (amountCents > supOpenCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `تجاوز رصيد المورد: مبلغ المقاصة (${fromTaxCents(amountCents)} ${currency}) يتجاوز الرصيد الدائن المفتوح للمورد (${fromTaxCents(supOpenCents)} ${currency}).`,
        };
      }

      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: cleanDate,
        currency,
        operationLabelAr: 'طلب مقاصة بين عميل ومورد',
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr! };
      }

      const custAllocItems: ClientSupplierOffsetAllocationItem[] = [];
      let custAllocSum = 0;
      for (const item of customerInvoiceAllocations) {
        const inv = draft.customerInvoices!.find(
          (i) => i.id === item.invoiceId && i.customerId === customerId
        );
        if (!inv) {
          return { outcomeStatus: 'FAILED', messageAr: `فاتورة العميل (${item.invoiceId}) غير موجودة.` };
        }
        if (inv.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تعارض عملة: فاتورة العميل (${inv.invoiceNumber}) بعملة (${inv.currency}) لا تطابق (${currency}).`,
          };
        }
        if (inv.status === 'DRAFT' || inv.status === 'VOID') {
          return { outcomeStatus: 'CONFLICT', messageAr: `الفاتورة (${inv.invoiceNumber}) بحالة (${inv.status}).` };
        }
        const aCents = toTaxCents(item.amount);
        const outCents = toTaxCents(inv.outstandingBalance);
        if (aCents <= 0 || aCents > outCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `مبلغ التوزيع على فاتورة العميل (${inv.invoiceNumber}) يتجاوز رصيدها المفتوح (${inv.outstandingBalance}).`,
          };
        }
        custAllocSum += aCents;
        custAllocItems.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          allocatedAmount: fromTaxCents(aCents),
          outstandingBefore: fromTaxCents(outCents),
          outstandingAfter: fromTaxCents(outCents - aCents),
        });
      }
      if (custAllocItems.length > 0 && custAllocSum !== amountCents) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `مجموع توزيع فواتير العميل (${fromTaxCents(custAllocSum)}) يجب أن يساوي مبلغ المقاصة (${fromTaxCents(amountCents)}).`,
        };
      }

      const supAllocItems: ClientSupplierOffsetAllocationItem[] = [];
      let supAllocSum = 0;
      for (const item of supplierInvoiceAllocations) {
        const sinv = draft.supplierInvoices!.find(
          (i) => i.id === item.invoiceId && i.supplierId === supplierId
        );
        if (!sinv) {
          return { outcomeStatus: 'FAILED', messageAr: `فاتورة المورد (${item.invoiceId}) غير موجودة.` };
        }
        if (sinv.currency !== currency) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تعارض عملة: فاتورة المورد (${sinv.invoiceNumber}) بعملة (${sinv.currency}) لا تطابق (${currency}).`,
          };
        }
        if (sinv.status === 'DRAFT' || sinv.status === 'VOID') {
          return { outcomeStatus: 'CONFLICT', messageAr: `فاتورة المورد (${sinv.invoiceNumber}) بحالة (${sinv.status}).` };
        }
        const aCents = toTaxCents(item.amount);
        const outCents = toTaxCents(sinv.outstandingBalance);
        if (aCents <= 0 || aCents > outCents) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `مبلغ التوزيع على فاتورة المورد (${sinv.invoiceNumber}) يتجاوز رصيدها المفتوح (${sinv.outstandingBalance}).`,
          };
        }
        supAllocSum += aCents;
        supAllocItems.push({
          invoiceId: sinv.id,
          invoiceNumber: sinv.invoiceNumber,
          allocatedAmount: fromTaxCents(aCents),
          outstandingBefore: fromTaxCents(outCents),
          outstandingAfter: fromTaxCents(outCents - aCents),
        });
      }
      if (supAllocItems.length > 0 && supAllocSum !== amountCents) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: `مجموع توزيع فواتير المورد (${fromTaxCents(supAllocSum)}) يجب أن يساوي مبلغ المقاصة (${fromTaxCents(amountCents)}).`,
        };
      }

      const offsetNumber = nextSeqCode(
        'OFF-2026-',
        draft.clientSupplierOffsets!.map((o) => o.offsetNumber),
        4
      );
      const record: ClientSupplierOffsetRecord = {
        id: `OFF-${draft.clientSupplierOffsets!.length + 1}-${offsetNumber}`,
        offsetNumber,
        relationshipId: rel.id,
        customerId,
        customerName: rel.customerName,
        supplierId,
        supplierName: rel.supplierName,
        currency,
        offsetDate: cleanDate,
        amount: fromTaxCents(amountCents),
        reason: cleanReason,
        status: 'PENDING_APPROVAL',
        customerInvoiceAllocations: custAllocItems,
        supplierInvoiceAllocations: supAllocItems,
        customerTransactionId: null,
        supplierTransactionId: null,
        reversalCustomerTransactionId: null,
        reversalSupplierTransactionId: null,
        requestedByUserId: performedByUserId,
        requestedBy: performedBy,
        requestedAt: nowIso,
        approvedByUserId: null,
        approvedBy: null,
        approvedAt: null,
        approvedViaSingleOwnerException: false,
        singleOwnerExceptionReason: null,
        reversedAt: null,
        reversedByUserId: null,
        reversedBy: null,
        reversalReason: null,
        taxPeriodId: findMatchingTaxPeriodId(draft.taxPeriods!, cleanDate, currency),
        periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
        idempotencyKey,
        version: 1,
      };
      draft.clientSupplierOffsets!.unshift(record);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إنشاء طلب المقاصة (${offsetNumber}) بين (${rel.customerName} ⇄ ${rel.supplierName}) بمبلغ ${record.amount} ${currency} وبانتظار الاعتماد المزدوج.`,
        entityId: record.id,
        referenceNumber: record.offsetNumber,
        newVersion: record.version,
        data: structuredClone(record),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'ClientSupplierOffsetRecord',
          entityId: record.id,
          previousValue: 'NONE',
          newValue: `PENDING_APPROVAL ${record.amount} ${currency} (${rel.agreementReference})`,
          reason: cleanReason,
        },
      };
    },
  });
}

export function approveOrRejectClientSupplierOffsetTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  offsetId: string;
  decision: 'APPROVE' | 'REJECT';
  reason?: string;
  allowSingleOwnerException?: boolean;
  singleOwnerExceptionReason?: string;
  expectedVersion?: number;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<ClientSupplierOffsetRecord>;
} {
  const {
    state,
    offsetId,
    decision,
    reason = '',
    allowSingleOwnerException = false,
    singleOwnerExceptionReason = '',
    expectedVersion,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المعتمد المالي',
    performedByUserId = 'USR-FIN-02',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('APPROVE_CLIENT_SUPPLIER_OFFSET', {
    offsetId,
    decision,
    reason: reason.trim(),
    allowSingleOwnerException,
    performedByUserId,
  });

  return executeTransactionalUnitOfWork<TState, ClientSupplierOffsetRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'APPROVE_CLIENT_SUPPLIER_OFFSET',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      const offset = draft.clientSupplierOffsets!.find((o) => o.id === offsetId);
      if (!offset) {
        return { outcomeStatus: 'FAILED', messageAr: 'طلب المقاصة غير موجود.' };
      }
      if (offset.status !== 'PENDING_APPROVAL') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `طلب المقاصة (${offset.offsetNumber}) بحالة (${offset.status}) ولا ينتظر الاعتماد.`,
          entityId: offset.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `طلب المقاصة (${offset.offsetNumber})`,
        entityId: offset.id,
        currentVersion: offset.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: offset.id };
      }

      const dualCheck = resolveDualControlApproval({
        users: draft.users,
        roles: draft.roles,
        requesterUserId: offset.requestedByUserId,
        approverUserId: performedByUserId,
        approverName: performedBy,
        requiredPermissions: ['PARTY_OFFSET_APPROVE', 'APPROVE_FINANCE'],
        allowSingleOwnerException,
        singleOwnerExceptionReason,
      });
      if (!dualCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: dualCheck.reasonAr!, entityId: offset.id };
      }

      if (decision === 'REJECT') {
        const cleanReject = reason.trim();
        if (cleanReject.length < 3) {
          return { outcomeStatus: 'FAILED', messageAr: 'يرجى توثيق سبب رفض المقاصة.' };
        }
        offset.status = 'REJECTED';
        offset.approvedByUserId = performedByUserId;
        offset.approvedBy = performedBy;
        offset.approvedAt = nowIso;
        offset.reversalReason = cleanReject;
        offset.version += 1;
        return {
          outcomeStatus: 'COMPLETED',
          messageAr: `تم رفض المقاصة (${offset.offsetNumber}) دون المساس بدفاتر الطرفين.`,
          entityId: offset.id,
          referenceNumber: offset.offsetNumber,
          newVersion: offset.version,
          data: structuredClone(offset),
          auditEntry: {
            userId: performedByUserId,
            userName: performedBy,
            actionType: 'STATUS_CHANGE',
            entityName: 'ClientSupplierOffsetRecord',
            entityId: offset.id,
            previousValue: 'PENDING_APPROVAL',
            newValue: 'REJECTED',
            reason: cleanReject,
          },
        };
      }

      const rel = draft.partyCommercialRelationships!.find((r) => r.id === offset.relationshipId);
      if (!rel || rel.relationshipStatus !== 'APPROVED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: 'العلاقة التجارية بين العميل والمورد لم تعد معتمدة.',
          entityId: offset.id,
        };
      }

      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: offset.offsetDate,
        currency: offset.currency,
        operationLabelAr: `اعتماد وترحيل مقاصة (${offset.offsetNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr!, entityId: offset.id };
      }

      const amountCents = toTaxCents(offset.amount);
      const custOpenCents = computeCustomerOpenReceivableCents({
        customerTransactions: draft.customerTransactions,
        customerId: offset.customerId,
        currency: offset.currency,
      });
      const supOpenCents = computeSupplierOpenPayableCents({
        supplierTransactions: draft.supplierTransactions,
        supplierId: offset.supplierId,
        currency: offset.currency,
      });
      if (amountCents > custOpenCents || amountCents > supOpenCents) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `تجاوز الأرصدة عند الاعتماد: العميل المفتوح (${fromTaxCents(custOpenCents)}) / المورد المفتوح (${fromTaxCents(supOpenCents)}) مقابل المقاصة (${offset.amount} ${offset.currency}).`,
          entityId: offset.id,
        };
      }

      const rateToSar = resolveExchangeRateToSarSafely({
        exchangeRates: draft.exchangeRates,
        currency: offset.currency,
        asOfDateIso: offset.offsetDate,
      });

      const ctxId = `CTX-OFF-${offset.id}`;
      const stxId = `STX-OFF-${offset.id}`;

      draft.customerTransactions.push({
        id: ctxId,
        customerId: offset.customerId,
        date: offset.offsetDate,
        referenceNumber: offset.offsetNumber,
        type: 'SETTLEMENT',
        description: `مقاصة غير نقدية معتمدة مع المورد (${offset.supplierName}) — ${offset.offsetNumber}`,
        debit: 0,
        credit: offset.amount,
        currency: offset.currency,
        exchangeRateToSAR: rateToSar,
        reservationId: null,
      });

      draft.supplierTransactions.push({
        id: stxId,
        supplierId: offset.supplierId,
        date: offset.offsetDate,
        referenceNumber: offset.offsetNumber,
        type: 'SETTLEMENT',
        description: `مقاصة غير نقدية معتمدة مع العميل (${offset.customerName}) — ${offset.offsetNumber}`,
        debit: offset.amount,
        credit: 0,
        currency: offset.currency,
        exchangeRateToSAR: rateToSar,
        reservationId: null,
      });

      // Update invoice open balances via nonCashSettledAmount (preserving original totals, tax snapshots, and cash paidAmount)
      for (const item of offset.customerInvoiceAllocations) {
        const inv = draft.customerInvoices!.find((i) => i.id === item.invoiceId);
        if (!inv) {
          return { outcomeStatus: 'FAILED', messageAr: `فاتورة العميل (${item.invoiceNumber}) غير موجودة.` };
        }
        const aCents = toTaxCents(item.allocatedAmount);
        if (aCents > toTaxCents(inv.outstandingBalance)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تجاوز رصيد فاتورة العميل (${inv.invoiceNumber}) عند الاعتماد.`,
          };
        }
        inv.nonCashSettledAmount = fromTaxCents(toTaxCents(inv.nonCashSettledAmount ?? 0) + aCents);
        const derived = deriveInvoiceStatusPure({
          currentStatus: inv.status,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          nonCashSettledAmount: inv.nonCashSettledAmount,
          dueDate: inv.dueDate,
          referenceDateIso: offset.offsetDate,
        });
        inv.outstandingBalance = derived.outstandingBalance;
        inv.status = derived.status;
        inv.updatedAt = nowIso;
        inv.version = (inv.version ?? 1) + 1;
        inv.auditHistory = inv.auditHistory ?? [];
        inv.auditHistory.unshift({
          id: `IAUD-OFF-${offset.id}-${inv.id}`,
          action: 'PAYMENT_ALLOCATED',
          timestamp: nowIso,
          performedByUserId,
          performedByUserName: performedBy,
          previousValue: `Out:${item.outstandingBefore} ${inv.currency}`,
          newValue: `Out:${inv.outstandingBalance} | NonCash:${inv.nonCashSettledAmount} via Offset ${offset.offsetNumber}`,
          reason: offset.reason,
        });
      }

      for (const item of offset.supplierInvoiceAllocations) {
        const sinv = draft.supplierInvoices!.find((i) => i.id === item.invoiceId);
        if (!sinv) {
          return { outcomeStatus: 'FAILED', messageAr: `فاتورة المورد (${item.invoiceNumber}) غير موجودة.` };
        }
        const aCents = toTaxCents(item.allocatedAmount);
        if (aCents > toTaxCents(sinv.outstandingBalance)) {
          return {
            outcomeStatus: 'CONFLICT',
            messageAr: `تجاوز رصيد فاتورة المورد (${sinv.invoiceNumber}) عند الاعتماد.`,
          };
        }
        sinv.nonCashSettledAmount = fromTaxCents(toTaxCents(sinv.nonCashSettledAmount ?? 0) + aCents);
        const derived = deriveInvoiceStatusPure({
          currentStatus: sinv.status,
          totalAmount: sinv.totalAmount,
          paidAmount: sinv.paidAmount,
          nonCashSettledAmount: sinv.nonCashSettledAmount,
          dueDate: sinv.dueDate,
          referenceDateIso: offset.offsetDate,
        });
        sinv.outstandingBalance = derived.outstandingBalance;
        sinv.status = derived.status;
        sinv.updatedAt = nowIso;
        sinv.version = (sinv.version ?? 1) + 1;
        sinv.auditHistory = sinv.auditHistory ?? [];
        sinv.auditHistory.unshift({
          id: `IAUD-OFF-${offset.id}-${sinv.id}`,
          action: 'PAYMENT_ALLOCATED',
          timestamp: nowIso,
          performedByUserId,
          performedByUserName: performedBy,
          previousValue: `Out:${item.outstandingBefore} ${sinv.currency}`,
          newValue: `Out:${sinv.outstandingBalance} | NonCash:${sinv.nonCashSettledAmount} via Offset ${offset.offsetNumber}`,
          reason: offset.reason,
        });
      }

      offset.status = 'POSTED';
      offset.customerTransactionId = ctxId;
      offset.supplierTransactionId = stxId;
      offset.approvedByUserId = performedByUserId;
      offset.approvedBy = performedBy;
      offset.approvedAt = nowIso;
      offset.approvedViaSingleOwnerException = dualCheck.usedSingleOwnerException;
      offset.singleOwnerExceptionReason = dualCheck.usedSingleOwnerException
        ? singleOwnerExceptionReason.trim()
        : null;
      offset.version += 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم اعتماد وتنفيذ المقاصة (${offset.offsetNumber}) بمبلغ ${offset.amount} ${offset.currency} على حسابَي العميل والمورد معاً دون أي حركة نقدية.`,
        entityId: offset.id,
        referenceNumber: offset.offsetNumber,
        newVersion: offset.version,
        data: structuredClone(offset),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'APPROVE',
          entityName: 'ClientSupplierOffsetRecord',
          entityId: offset.id,
          previousValue: 'PENDING_APPROVAL',
          newValue: `POSTED ${offset.amount} ${offset.currency} | CTX:${ctxId} | STX:${stxId}`,
          reason: reason.trim() || offset.reason,
        },
      };
    },
  });
}

export function reverseClientSupplierOffsetTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  offsetId: string;
  reason: string;
  reversalDate?: string;
  expectedVersion?: number;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<ClientSupplierOffsetRecord>;
} {
  const {
    state,
    offsetId,
    reason,
    reversalDate,
    expectedVersion,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('REVERSE_CLIENT_SUPPLIER_OFFSET', {
    offsetId,
    reason: cleanReason,
    reversalDate: reversalDate ?? null,
  });

  return executeTransactionalUnitOfWork<TState, ClientSupplierOffsetRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'REVERSE_CLIENT_SUPPLIER_OFFSET',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanReason.length < 3) {
        return { outcomeStatus: 'FAILED', messageAr: 'يرجى توثيق سبب عكس المقاصة.' };
      }
      const offset = draft.clientSupplierOffsets!.find((o) => o.id === offsetId);
      if (!offset) {
        return { outcomeStatus: 'FAILED', messageAr: 'سجل المقاصة غير موجود.' };
      }
      if (offset.status !== 'POSTED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `لا يمكن عكس المقاصة (${offset.offsetNumber}) لأن حالتها الحالية (${offset.status}).`,
          entityId: offset.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `سجل المقاصة (${offset.offsetNumber})`,
        entityId: offset.id,
        currentVersion: offset.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: offset.id };
      }

      const effDate = (reversalDate || nowIso.slice(0, 10)).trim().slice(0, 10);
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: effDate,
        currency: offset.currency,
        operationLabelAr: `عكس مقاصة (${offset.offsetNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr!, entityId: offset.id };
      }

      const rateToSar = resolveExchangeRateToSarSafely({
        exchangeRates: draft.exchangeRates,
        currency: offset.currency,
        asOfDateIso: effDate,
      });

      const revCtxId = `CTX-OFFREV-${offset.id}`;
      const revStxId = `STX-OFFREV-${offset.id}`;

      draft.customerTransactions.push({
        id: revCtxId,
        customerId: offset.customerId,
        date: effDate,
        referenceNumber: `${offset.offsetNumber}-REV`,
        type: 'REVERSAL',
        description: `عكس مقاصة (${offset.offsetNumber}): ${cleanReason}`,
        debit: offset.amount,
        credit: 0,
        currency: offset.currency,
        exchangeRateToSAR: rateToSar,
        reservationId: null,
      });

      draft.supplierTransactions.push({
        id: revStxId,
        supplierId: offset.supplierId,
        date: effDate,
        referenceNumber: `${offset.offsetNumber}-REV`,
        type: 'REVERSAL',
        description: `عكس مقاصة (${offset.offsetNumber}): ${cleanReason}`,
        debit: 0,
        credit: offset.amount,
        currency: offset.currency,
        exchangeRateToSAR: rateToSar,
        reservationId: null,
      });

      for (const item of offset.customerInvoiceAllocations) {
        const inv = draft.customerInvoices!.find((i) => i.id === item.invoiceId);
        if (!inv) continue;
        inv.nonCashSettledAmount = fromTaxCents(
          Math.max(0, toTaxCents(inv.nonCashSettledAmount ?? 0) - toTaxCents(item.allocatedAmount))
        );
        const derived = deriveInvoiceStatusPure({
          currentStatus: inv.status,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          nonCashSettledAmount: inv.nonCashSettledAmount,
          dueDate: inv.dueDate,
          referenceDateIso: effDate,
        });
        inv.outstandingBalance = derived.outstandingBalance;
        inv.status = derived.status;
        inv.updatedAt = nowIso;
        inv.version = (inv.version ?? 1) + 1;
      }

      for (const item of offset.supplierInvoiceAllocations) {
        const sinv = draft.supplierInvoices!.find((i) => i.id === item.invoiceId);
        if (!sinv) continue;
        sinv.nonCashSettledAmount = fromTaxCents(
          Math.max(0, toTaxCents(sinv.nonCashSettledAmount ?? 0) - toTaxCents(item.allocatedAmount))
        );
        const derived = deriveInvoiceStatusPure({
          currentStatus: sinv.status,
          totalAmount: sinv.totalAmount,
          paidAmount: sinv.paidAmount,
          nonCashSettledAmount: sinv.nonCashSettledAmount,
          dueDate: sinv.dueDate,
          referenceDateIso: effDate,
        });
        sinv.outstandingBalance = derived.outstandingBalance;
        sinv.status = derived.status;
        sinv.updatedAt = nowIso;
        sinv.version = (sinv.version ?? 1) + 1;
      }

      offset.status = 'REVERSED';
      offset.reversalCustomerTransactionId = revCtxId;
      offset.reversalSupplierTransactionId = revStxId;
      offset.reversedAt = nowIso;
      offset.reversedByUserId = performedByUserId;
      offset.reversedBy = performedBy;
      offset.reversalReason = cleanReason;
      offset.version += 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم عكس المقاصة (${offset.offsetNumber}) وإعادة أرصدة الطرفين والفواتير المرتبطة بالكامل.`,
        entityId: offset.id,
        referenceNumber: offset.offsetNumber,
        newVersion: offset.version,
        data: structuredClone(offset),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'ClientSupplierOffsetRecord',
          entityId: offset.id,
          previousValue: `POSTED ${offset.amount} ${offset.currency}`,
          newValue: `REVERSED | RevCTX:${revCtxId} | RevSTX:${revStxId}`,
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// P0-13: WITHHOLDING TAX (DISABLED BY DEFAULT, CONFIGURABLE ONLY)
// ============================================================================

export function upsertWithholdingTaxConfigTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  id?: string;
  code: string;
  nameAr: string;
  enabled: boolean;
  currency: CurrencyCode;
  calculationMode: WithholdingTaxCalculationMode;
  ratePercent: number;
  fixedAmount: number;
  calculationBase: WithholdingTaxCalculationBase;
  applicableSourceTypes: WithholdingTaxSourceType[];
  bearerParty: WithholdingTaxBearerParty;
  authorityOrRecipientName: string;
  autoCreateTaxLiabilityEntry?: boolean;
  notes?: string;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<WithholdingTaxConfig>;
} {
  const {
    state,
    id,
    code,
    nameAr,
    enabled,
    currency,
    calculationMode,
    ratePercent,
    fixedAmount,
    calculationBase,
    applicableSourceTypes,
    bearerParty,
    authorityOrRecipientName,
    autoCreateTaxLiabilityEntry = true,
    notes = '',
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanCode = (code || '').trim().toUpperCase();
  const cleanName = (nameAr || '').trim();
  const cleanAuth = (authorityOrRecipientName || '').trim();

  const fingerprint = computeOperationFingerprint('UPSERT_WITHHOLDING_TAX_CONFIG', {
    id: id ?? null,
    code: cleanCode,
    enabled,
    currency,
    calculationMode,
    ratePercent,
    fixedAmount,
    calculationBase,
    bearerParty,
  });

  return executeTransactionalUnitOfWork<TState, WithholdingTaxConfig>({
    initialState: state,
    idempotencyKey,
    operationType: 'UPSERT_WITHHOLDING_TAX_CONFIG',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanCode.length < 2 || cleanName.length < 2) {
        return { outcomeStatus: 'FAILED', messageAr: 'رمز قاعدة الاستقطاع والاسم إلزاميان.' };
      }
      if (cleanAuth.length < 2) {
        return { outcomeStatus: 'FAILED', messageAr: 'اسم الجهة/الهيئة الضريبية المستفيدة إلزامي.' };
      }
      if (calculationMode === 'PERCENTAGE' && (!Number.isFinite(ratePercent) || ratePercent <= 0 || ratePercent > 100)) {
        return { outcomeStatus: 'FAILED', messageAr: 'نسبة الاستقطاع يجب أن تكون بين 0 و100.' };
      }
      if (calculationMode === 'FIXED' && (!Number.isFinite(fixedAmount) || toTaxCents(fixedAmount) <= 0)) {
        return { outcomeStatus: 'FAILED', messageAr: 'مبلغ الاستقطاع الثابت يجب أن يكون أكبر من الصفر.' };
      }

      const configs = draft.withholdingTaxConfigs!;
      const dupCode = configs.find((c) => c.code === cleanCode && c.id !== id);
      if (dupCode) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد إعداد استقطاع مسجل بنفس الرمز (${cleanCode}).`,
        };
      }

      let cfg = id ? configs.find((c) => c.id === id) : configs.find((c) => c.code === cleanCode);
      if (cfg) {
        cfg.nameAr = cleanName;
        cfg.enabled = enabled;
        cfg.currency = currency;
        cfg.calculationMode = calculationMode;
        cfg.ratePercent = calculationMode === 'PERCENTAGE' ? ratePercent : 0;
        cfg.fixedAmount = calculationMode === 'FIXED' ? fromTaxCents(toTaxCents(fixedAmount)) : 0;
        cfg.calculationBase = calculationBase;
        cfg.applicableSourceTypes = [...applicableSourceTypes];
        cfg.bearerParty = bearerParty;
        cfg.authorityOrRecipientName = cleanAuth;
        cfg.autoCreateTaxLiabilityEntry = autoCreateTaxLiabilityEntry;
        cfg.notes = notes.trim();
        cfg.updatedAt = nowIso;
        cfg.version += 1;
      } else {
        cfg = {
          id: `WHTC-${configs.length + 1}-${cleanCode}`,
          code: cleanCode,
          nameAr: cleanName,
          enabled,
          currency,
          calculationMode,
          ratePercent: calculationMode === 'PERCENTAGE' ? ratePercent : 0,
          fixedAmount: calculationMode === 'FIXED' ? fromTaxCents(toTaxCents(fixedAmount)) : 0,
          calculationBase,
          applicableSourceTypes: [...applicableSourceTypes],
          bearerParty,
          authorityOrRecipientName: cleanAuth,
          autoCreateTaxLiabilityEntry,
          notes: notes.trim(),
          createdByUserId: performedByUserId,
          createdBy: performedBy,
          createdAt: nowIso,
          updatedAt: nowIso,
          version: 1,
        };
        configs.unshift(cfg);
      }

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم حفظ إعداد الاستقطاع (${cfg.code}) بحالة (${cfg.enabled ? 'مفعّل' : 'معطّل'}).`,
        entityId: cfg.id,
        referenceNumber: cfg.code,
        newVersion: cfg.version,
        data: structuredClone(cfg),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'WithholdingTaxConfig',
          entityId: cfg.id,
          previousValue: 'CONFIG_UPSERT',
          newValue: `${cfg.code} | enabled=${cfg.enabled} | ${cfg.calculationMode} (${cfg.ratePercent}% / ${cfg.fixedAmount})`,
          reason: notes.trim() || 'ضبط إعدادات الاستقطاع من المنبع',
        },
      };
    },
  });
}

export function recordWithholdingTaxTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  configId: string;
  sourceType: WithholdingTaxSourceType;
  sourceId: string;
  sourceReferenceNumber: string;
  currency: CurrencyCode;
  effectiveDate: string;
  originalGrossAmount: number;
  netExcludingTaxAmount?: number;
  commissionAmount?: number;
  beneficiaryPartyType?: 'CUSTOMER' | 'SUPPLIER' | 'COMMISSION_PARTNER' | 'BROKER' | null;
  beneficiaryPartyId?: string | null;
  beneficiaryName: string;
  bearerPartyOverride?: WithholdingTaxBearerParty;
  reason: string;
  notes?: string;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<{
    withholdingRecord: WithholdingTaxRecord;
    createdTaxLiabilityEntry: TaxLiabilityEntry | null;
  }>;
} {
  const {
    state,
    configId,
    sourceType,
    sourceId,
    sourceReferenceNumber,
    currency,
    effectiveDate,
    originalGrossAmount,
    netExcludingTaxAmount,
    commissionAmount,
    beneficiaryPartyType = null,
    beneficiaryPartyId = null,
    beneficiaryName,
    bearerPartyOverride,
    reason,
    notes = '',
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanDate = (effectiveDate || '').trim().slice(0, 10);
  const cleanReason = (reason || '').trim();

  const fingerprint = computeOperationFingerprint('RECORD_WITHHOLDING_TAX', {
    configId,
    sourceType,
    sourceId,
    currency,
    effectiveDate: cleanDate,
    grossCents: toTaxCents(originalGrossAmount),
    netExclCents: netExcludingTaxAmount !== undefined ? toTaxCents(netExcludingTaxAmount) : null,
    commCents: commissionAmount !== undefined ? toTaxCents(commissionAmount) : null,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<
    TState,
    { withholdingRecord: WithholdingTaxRecord; createdTaxLiabilityEntry: TaxLiabilityEntry | null }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'RECORD_WITHHOLDING_TAX',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
        return { outcomeStatus: 'FAILED', messageAr: 'تاريخ الاستقطاع غير صالح (YYYY-MM-DD).' };
      }
      if (cleanReason.length < 3) {
        return { outcomeStatus: 'FAILED', messageAr: 'يرجى توثيق سبب/مستند الاستقطاع من المنبع.' };
      }

      const cfg = draft.withholdingTaxConfigs!.find((c) => c.id === configId || c.code === configId);
      const calc = calculateWithholdingTaxPure({
        config: cfg,
        sourceType,
        currency,
        originalGrossAmount,
        netExcludingTaxAmount,
        commissionAmount,
        bearerPartyOverride,
      });
      if (!calc.valid || !cfg) {
        return {
          outcomeStatus: calc.errorCode === 'WITHHOLDING_DISABLED' || calc.errorCode === 'CURRENCY_MISMATCH' ? 'CONFLICT' : 'FAILED',
          messageAr: calc.errorMessageAr!,
        };
      }

      const dupWht = draft.withholdingTaxRecords!.find(
        (w) => w.sourceType === sourceType && w.sourceId === sourceId && w.status !== 'REVERSED'
      );
      if (dupWht) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد سجل استقطاع نشط بالفعل لنفس المستند (${sourceReferenceNumber}: ${dupWht.referenceNumber}).`,
          entityId: dupWht.id,
        };
      }

      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: cleanDate,
        currency,
        operationLabelAr: `تسجيل استقطاع من المنبع (${sourceReferenceNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr! };
      }

      const refNum = nextSeqCode(
        'WHT-2026-',
        draft.withholdingTaxRecords!.map((w) => w.referenceNumber),
        4
      );
      const whtId = `WHT-${draft.withholdingTaxRecords!.length + 1}-${refNum}`;
      const periodId = findMatchingTaxPeriodId(draft.taxPeriods!, cleanDate, currency);
      const frozenSnap: Record<string, unknown> = {
        configId: cfg.id,
        configCode: cfg.code,
        calculationMode: calc.calculationMode,
        calculationBase: cfg.calculationBase,
        appliedRatePercent: calc.appliedRatePercent,
        originalGrossAmount: fromTaxCents(toTaxCents(originalGrossAmount)),
        calculationBaseAmount: calc.calculationBaseAmount,
        withheldAmount: calc.withheldAmount,
        netPayableAmount: calc.netPayableAmount,
        bearerParty: calc.bearerParty,
      };

      let createdLiability: TaxLiabilityEntry | null = null;
      if (cfg.autoCreateTaxLiabilityEntry) {
        const liabNum = nextSeqCode(
          'TXL-2026-',
          draft.taxLiabilityEntries!.map((e) => e.entryNumber),
          4
        );
        createdLiability = {
          id: `TXL-WHT-${whtId}`,
          entryNumber: liabNum,
          entryKind: 'ORIGINAL',
          parentLiabilityId: null,
          category: 'WITHHOLDING_TAX_PAYABLE',
          isPassThrough: false,
          isRemittableObligation: true,
          isRecoverableInputCredit: false,
          sourceType: 'WITHHOLDING_TAX',
          sourceId: whtId,
          sourceReferenceNumber: refNum,
          dedupeKey: buildTaxLiabilityDedupeKeyPure({
            sourceType: 'WITHHOLDING_TAX',
            sourceId: whtId,
            category: 'WITHHOLDING_TAX_PAYABLE',
            entryKind: 'ORIGINAL',
          }),
          partyType: 'AUTHORITY',
          partyId: beneficiaryPartyId,
          partyName: cfg.authorityOrRecipientName,
          reservationId: null,
          invoiceId: sourceType === 'SUPPLIER_INVOICE' ? sourceId : null,
          currency,
          originalAmount: calc.withheldAmount,
          signedImpactAmount: calc.withheldAmount,
          settledAmount: 0,
          reversedAmount: 0,
          remainingAmount: calc.withheldAmount,
          recognitionPolicy: 'ON_INVOICE_ISSUED',
          recognitionDate: cleanDate,
          dueDate: null,
          status: 'OPEN',
          taxSnapshot: frozenSnap,
          policyNoteAr: `التزام ضريبة استقطاع من المنبع (${cfg.code}) على (${sourceReferenceNumber})`,
          reason: cleanReason,
          taxPeriodId: periodId,
          periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
          periodOverrideAuthorizedByUserId: lockCheck.usedOverride ? performedByUserId : null,
          idempotencyKey,
          createdByUserId: performedByUserId,
          createdBy: performedBy,
          createdAt: nowIso,
          updatedAt: nowIso,
          version: 1,
        };
        draft.taxLiabilityEntries!.unshift(createdLiability);
      }

      const record: WithholdingTaxRecord = {
        id: whtId,
        referenceNumber: refNum,
        configId: cfg.id,
        configCode: cfg.code,
        currency,
        effectiveDate: cleanDate,
        sourceType,
        sourceId,
        sourceReferenceNumber,
        bearerParty: calc.bearerParty,
        beneficiaryPartyType,
        beneficiaryPartyId,
        beneficiaryName: beneficiaryName.trim() || cfg.authorityOrRecipientName,
        authorityName: cfg.authorityOrRecipientName,
        originalGrossAmount: fromTaxCents(toTaxCents(originalGrossAmount)),
        calculationBaseAmount: calc.calculationBaseAmount,
        calculationMode: calc.calculationMode,
        appliedRatePercent: calc.appliedRatePercent,
        withheldAmount: calc.withheldAmount,
        netPayableAmount: calc.netPayableAmount,
        taxSnapshot: frozenSnap,
        status: 'RECORDED',
        linkedTaxLiabilityId: createdLiability?.id ?? null,
        linkedTaxRemittanceId: null,
        reason: cleanReason,
        notes: notes.trim(),
        reversedAt: null,
        reversedByUserId: null,
        reversedBy: null,
        reversalReason: null,
        taxPeriodId: periodId,
        periodOverrideReason: lockCheck.usedOverride ? periodOverrideReason?.trim() || null : null,
        idempotencyKey,
        performedByUserId,
        performedBy,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
      };
      draft.withholdingTaxRecords!.unshift(record);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم احتساب وتسجيل الاستقطاع من المنبع (${refNum}) بمبلغ ${record.withheldAmount} ${currency} (الصافي بعد الاستقطاع: ${record.netPayableAmount} ${currency}).`,
        entityId: record.id,
        referenceNumber: record.referenceNumber,
        newVersion: record.version,
        data: {
          withholdingRecord: structuredClone(record),
          createdTaxLiabilityEntry: createdLiability ? structuredClone(createdLiability) : null,
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'WithholdingTaxRecord',
          entityId: record.id,
          previousValue: 'NONE',
          newValue: `${refNum} (${cfg.code}) Withheld:${record.withheldAmount} ${currency} | NetPayable:${record.netPayableAmount}`,
          reason: cleanReason,
        },
      };
    },
  });
}

export function reverseWithholdingTaxTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  withholdingId: string;
  reason: string;
  reversalDate?: string;
  expectedVersion?: number;
  periodOverrideReason?: string;
  hasPeriodOverridePermission?: boolean;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<WithholdingTaxRecord>;
} {
  const {
    state,
    withholdingId,
    reason,
    reversalDate,
    expectedVersion,
    periodOverrideReason,
    hasPeriodOverridePermission,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('REVERSE_WITHHOLDING_TAX', {
    withholdingId,
    reason: cleanReason,
    reversalDate: reversalDate ?? null,
  });

  return executeTransactionalUnitOfWork<TState, WithholdingTaxRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'REVERSE_WITHHOLDING_TAX',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanReason.length < 3) {
        return { outcomeStatus: 'FAILED', messageAr: 'يرجى توثيق سبب عكس الاستقطاع.' };
      }
      const wht = draft.withholdingTaxRecords!.find((w) => w.id === withholdingId);
      if (!wht) {
        return { outcomeStatus: 'FAILED', messageAr: 'سجل الاستقطاع غير موجود.' };
      }
      if (wht.status === 'REVERSED') {
        return { outcomeStatus: 'CONFLICT', messageAr: `سجل الاستقطاع (${wht.referenceNumber}) معكوس مسبقاً.`, entityId: wht.id };
      }
      if (wht.status === 'SETTLED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `سجل الاستقطاع (${wht.referenceNumber}) تم توريده بالفعل؛ يجب عكس سجل التوريد أولاً قبل عكس الاستقطاع.`,
          entityId: wht.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `سجل الاستقطاع (${wht.referenceNumber})`,
        entityId: wht.id,
        currentVersion: wht.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: wht.id };
      }

      const effDate = (reversalDate || nowIso.slice(0, 10)).trim().slice(0, 10);
      const lockCheck = enforceTaxPeriodUnlockedOnDraft({
        draft,
        effectiveDateIso: effDate,
        currency: wht.currency,
        operationLabelAr: `عكس استقطاع من المنبع (${wht.referenceNumber})`,
        performedByUserId,
        hasOverridePermission: hasPeriodOverridePermission,
        overrideReason: periodOverrideReason,
      });
      if (!lockCheck.allowed) {
        return { outcomeStatus: 'CONFLICT', messageAr: lockCheck.reasonAr!, entityId: wht.id };
      }

      if (wht.linkedTaxLiabilityId) {
        const liab = draft.taxLiabilityEntries!.find((e) => e.id === wht.linkedTaxLiabilityId);
        if (liab && liab.status !== 'REVERSED') {
          if (toTaxCents(liab.settledAmount) > 0) {
            return {
              outcomeStatus: 'CONFLICT',
              messageAr: `الالتزام الضريبي المرتبط بالاستقطاع (${liab.entryNumber}) به مبلغ مورد؛ يجب عكس التوريد أولاً.`,
              entityId: wht.id,
            };
          }
          const revNum = nextSeqCode(
            'TXL-REV-',
            draft.taxLiabilityEntries!.map((e) => e.entryNumber),
            4
          );
          draft.taxLiabilityEntries!.unshift({
            ...structuredClone(liab),
            id: `TXL-REV-${liab.id}`,
            entryNumber: revNum,
            entryKind: 'REVERSAL',
            parentLiabilityId: liab.id,
            isRemittableObligation: false,
            dedupeKey: `${liab.dedupeKey}::REVERSAL::${liab.id}`,
            signedImpactAmount: fromTaxCents(-toTaxCents(liab.signedImpactAmount)),
            settledAmount: 0,
            reversedAmount: liab.originalAmount,
            remainingAmount: 0,
            status: 'REVERSED',
            reason: cleanReason,
            recognitionDate: effDate,
            createdByUserId: performedByUserId,
            createdBy: performedBy,
            createdAt: nowIso,
            updatedAt: nowIso,
            version: 1,
          });
          liab.reversedAmount = liab.originalAmount;
          liab.remainingAmount = 0;
          liab.status = 'REVERSED';
          liab.updatedAt = nowIso;
          liab.version += 1;
        }
      }

      wht.status = 'REVERSED';
      wht.reversedAt = nowIso;
      wht.reversedByUserId = performedByUserId;
      wht.reversedBy = performedBy;
      wht.reversalReason = cleanReason;
      wht.updatedAt = nowIso;
      wht.version += 1;

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم عكس سجل الاستقطاع (${wht.referenceNumber}) والالتزام المرتبط به.`,
        entityId: wht.id,
        referenceNumber: wht.referenceNumber,
        newVersion: wht.version,
        data: structuredClone(wht),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CANCEL',
          entityName: 'WithholdingTaxRecord',
          entityId: wht.id,
          previousValue: `RECORDED ${wht.withheldAmount} ${wht.currency}`,
          newValue: 'REVERSED',
          reason: cleanReason,
        },
      };
    },
  });
}

// ============================================================================
// P0-14: TAX PERIOD CLOSING & LOCKING CONTROLS
// ============================================================================

export function createTaxPeriodTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  periodCode: string;
  labelAr: string;
  startDate: string;
  endDate: string;
  currencyScope?: 'BOTH' | CurrencyCode;
  notes?: string;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<TaxPeriodRecord>;
} {
  const {
    state,
    periodCode,
    labelAr,
    startDate,
    endDate,
    currencyScope = 'BOTH',
    notes = '',
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanCode = (periodCode || '').trim().toUpperCase();
  const cleanLabel = (labelAr || '').trim();
  const cleanStart = (startDate || '').trim().slice(0, 10);
  const cleanEnd = (endDate || '').trim().slice(0, 10);

  const fingerprint = computeOperationFingerprint('CREATE_TAX_PERIOD', {
    periodCode: cleanCode,
    startDate: cleanStart,
    endDate: cleanEnd,
    currencyScope,
  });

  return executeTransactionalUnitOfWork<TState, TaxPeriodRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'CREATE_TAX_PERIOD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanCode.length < 2 || cleanLabel.length < 2) {
        return { outcomeStatus: 'FAILED', messageAr: 'رمز الفترة الضريبية ووصفها إلزاميان.' };
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanStart) || !/^\d{4}-\d{2}-\d{2}$/.test(cleanEnd)) {
        return { outcomeStatus: 'FAILED', messageAr: 'صيغة تاريخ بداية ونهاية الفترة الضريبية يجب أن تكون YYYY-MM-DD.' };
      }
      if (cleanStart > cleanEnd) {
        return { outcomeStatus: 'FAILED', messageAr: 'تاريخ بداية الفترة لا يمكن أن يكون بعد تاريخ نهايتها.' };
      }

      const periods = draft.taxPeriods!;
      const dupCode = periods.find((p) => p.periodCode === cleanCode);
      if (dupCode) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `توجد فترة ضريبية مسجلة مسبقاً بنفس الرمز (${cleanCode}).`,
          entityId: dupCode.id,
        };
      }

      const overlapping = periods.find(
        (p) =>
          doTaxPeriodCurrencyScopesOverlap(p.currencyScope, currencyScope) &&
          p.startDate <= cleanEnd &&
          cleanStart <= p.endDate
      );
      if (overlapping) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `منع التداخل: الفترة المقترحة (${cleanStart} إلى ${cleanEnd}) تتداخل مع الفترة (${overlapping.periodCode}: ${overlapping.startDate} إلى ${overlapping.endDate}) لعملة (${overlapping.currencyScope}).`,
          entityId: overlapping.id,
        };
      }

      const periodId = `TXP-${periods.length + 1}-${cleanCode}`;
      const period: TaxPeriodRecord = {
        id: periodId,
        periodCode: cleanCode,
        labelAr: cleanLabel,
        startDate: cleanStart,
        endDate: cleanEnd,
        currencyScope,
        status: 'OPEN',
        notes: notes.trim(),
        lockedAt: null,
        lockedByUserId: null,
        lockedBy: null,
        lockReason: null,
        lockedSummarySnapshot: null,
        reopenedAt: null,
        reopenedByUserId: null,
        reopenedBy: null,
        reopenReason: null,
        lockHistory: [
          {
            id: `TXPH-CRT-${periodId}`,
            action: 'CREATED',
            timestamp: nowIso,
            performedByUserId,
            performedBy,
            reason: notes.trim() || `إنشاء فترة ضريبية (${cleanCode})`,
            summarySnapshot: null,
          },
        ],
        createdByUserId: performedByUserId,
        createdBy: performedBy,
        createdAt: nowIso,
        updatedAt: nowIso,
        version: 1,
      };
      periods.unshift(period);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم تعريف الفترة الضريبية (${cleanCode}: ${cleanStart} إلى ${cleanEnd}) لنطاق (${currencyScope}).`,
        entityId: period.id,
        referenceNumber: period.periodCode,
        newVersion: period.version,
        data: structuredClone(period),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'CREATE',
          entityName: 'TaxPeriodRecord',
          entityId: period.id,
          previousValue: 'NONE',
          newValue: `${cleanCode} (${cleanStart}..${cleanEnd}) Scope:${currencyScope} OPEN`,
          reason: notes.trim() || 'تعريف فترة ضريبية',
        },
      };
    },
  });
}

export function lockTaxPeriodTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  periodId: string;
  reason?: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<{
    period: TaxPeriodRecord;
    frozenSummary: TaxPeriodSummarySnapshot;
  }>;
} {
  const {
    state,
    periodId,
    reason = 'إقفال الفترة الضريبية واعتماد ملخصها النهائي',
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('LOCK_TAX_PERIOD', {
    periodId,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<
    TState,
    { period: TaxPeriodRecord; frozenSummary: TaxPeriodSummarySnapshot }
  >({
    initialState: state,
    idempotencyKey,
    operationType: 'LOCK_TAX_PERIOD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      const period = draft.taxPeriods!.find((p) => p.id === periodId);
      if (!period) {
        return { outcomeStatus: 'FAILED', messageAr: 'الفترة الضريبية غير موجودة.' };
      }
      if (period.status === 'LOCKED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `الفترة الضريبية (${period.periodCode}) مقفلة بالفعل.`,
          entityId: period.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الفترة الضريبية (${period.periodCode})`,
        entityId: period.id,
        currentVersion: period.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: period.id };
      }

      const frozenSummary = buildTaxPeriodPreviewSummaryPure({
        period,
        customerInvoices: draft.customerInvoices,
        supplierInvoices: draft.supplierInvoices,
        taxAdjustments: draft.taxAdjustments,
        taxLiabilityEntries: draft.taxLiabilityEntries,
        taxRemittances: draft.taxRemittances,
        commercialAdjustments: draft.commercialAdjustments,
        clientSupplierOffsets: draft.clientSupplierOffsets,
        nowIso,
      });

      period.status = 'LOCKED';
      period.lockedAt = nowIso;
      period.lockedByUserId = performedByUserId;
      period.lockedBy = performedBy;
      period.lockReason = cleanReason || 'إقفال الفترة الضريبية';
      period.lockedSummarySnapshot = structuredClone(frozenSummary);
      period.updatedAt = nowIso;
      period.version += 1;
      period.lockHistory.unshift({
        id: `TXPH-LCK-${period.id}-v${period.version}`,
        action: 'LOCKED',
        timestamp: nowIso,
        performedByUserId,
        performedBy,
        reason: period.lockReason,
        summarySnapshot: structuredClone(frozenSummary),
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إقفال الفترة الضريبية (${period.periodCode}) وتثبيت ملخصها التاريخي وحظر التعديل بأثر رجعي.`,
        entityId: period.id,
        referenceNumber: period.periodCode,
        newVersion: period.version,
        data: {
          period: structuredClone(period),
          frozenSummary: structuredClone(frozenSummary),
        },
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'APPROVE',
          entityName: 'TaxPeriodRecord',
          entityId: period.id,
          previousValue: `OPEN/REOPENED (v${period.version - 1})`,
          newValue: `LOCKED | SAR VAT Pos:${frozenSummary.byCurrency.SAR.netBrokerVatPosition} | MAD VAT Pos:${frozenSummary.byCurrency.MAD.netBrokerVatPosition}`,
          reason: period.lockReason,
        },
      };
    },
  });
}

export function reopenTaxPeriodTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  periodId: string;
  reason: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<TaxPeriodRecord>;
} {
  const {
    state,
    periodId,
    reason,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanReason = (reason || '').trim();
  const fingerprint = computeOperationFingerprint('REOPEN_TAX_PERIOD', {
    periodId,
    reason: cleanReason,
  });

  return executeTransactionalUnitOfWork<TState, TaxPeriodRecord>({
    initialState: state,
    idempotencyKey,
    operationType: 'REOPEN_TAX_PERIOD',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      if (cleanReason.length < 5) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'إعادة فتح فترة ضريبية مقفلة تتطلب سبباً موثقاً لا يقل عن 5 أحرف.',
        };
      }
      const period = draft.taxPeriods!.find((p) => p.id === periodId);
      if (!period) {
        return { outcomeStatus: 'FAILED', messageAr: 'الفترة الضريبية غير موجودة.' };
      }
      if (period.status !== 'LOCKED') {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `الفترة الضريبية (${period.periodCode}) ليست مقفلة حالياً (${period.status}).`,
          entityId: period.id,
        };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `الفترة الضريبية (${period.periodCode})`,
        entityId: period.id,
        currentVersion: period.version,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: period.id };
      }

      // Preserve historical lockedSummarySnapshot & financial records untouched
      period.status = 'REOPENED';
      period.reopenedAt = nowIso;
      period.reopenedByUserId = performedByUserId;
      period.reopenedBy = performedBy;
      period.reopenReason = cleanReason;
      period.updatedAt = nowIso;
      period.version += 1;
      period.lockHistory.unshift({
        id: `TXPH-REOPEN-${period.id}-v${period.version}`,
        action: 'REOPENED',
        timestamp: nowIso,
        performedByUserId,
        performedBy,
        reason: cleanReason,
        summarySnapshot: null,
      });

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: `تمت العملية: تم إعادة فتح الفترة الضريبية (${period.periodCode}) بموجب صلاحية استثنائية مع الإبقاء التام على السجلات التاريخية دون تغيير.`,
        entityId: period.id,
        referenceNumber: period.periodCode,
        newVersion: period.version,
        data: structuredClone(period),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'UPDATE',
          entityName: 'TaxPeriodRecord',
          entityId: period.id,
          previousValue: `LOCKED (LockedAt:${period.lockedAt})`,
          newValue: `REOPENED (History Preserved | v${period.version})`,
          reason: cleanReason,
        },
      };
    },
  });
}

export function upsertTaxAndFeeRuleTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  id?: string;
  code: string;
  nameAr: string;
  nameEn?: string;
  kind: TaxAndFeeKind;
  calculationMethod: TaxAndFeeCalculationMethod;
  beneficiaryClassification: TaxAndFeeBeneficiaryClassification;
  calculationBase: TaxAndFeeCalculationBase;
  inclusive: boolean;
  ratePercent?: number | null;
  fixedAmount?: number | null;
  currency: CurrencyCode;
  applyOrder: number;
  applyOnPreviousRules?: boolean;
  applicableScope?: TaxAndFeeApplicableScope;
  outputTaxLiability?: boolean;
  allowDiscountReduction?: boolean;
  refundableOnCancellation?: boolean;
  taxableOnPenalty?: boolean;
  isActive: boolean;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  notes?: string;
  reason?: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<TaxAndFeeRule>;
} {
  const {
    state,
    id,
    code,
    nameAr,
    nameEn,
    kind,
    calculationMethod,
    beneficiaryClassification,
    calculationBase,
    inclusive,
    ratePercent = null,
    fixedAmount = null,
    currency,
    applyOrder,
    applyOnPreviousRules = false,
    applicableScope = 'BOTH',
    outputTaxLiability = false,
    allowDiscountReduction = true,
    refundableOnCancellation = true,
    taxableOnPenalty = false,
    isActive,
    effectiveFrom = null,
    effectiveTo = null,
    notes = '',
    reason,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const cleanCode = (code || '').trim().toUpperCase();
  const cleanName = (nameAr || '').trim();

  const fingerprint = computeOperationFingerprint('UPSERT_TAX_RULE', {
    id: id ?? '',
    code: cleanCode,
    nameAr: cleanName,
    kind,
    calculationMethod,
    beneficiaryClassification,
    calculationBase,
    inclusive,
    ratePercent: ratePercent ?? null,
    fixedAmount: fixedAmount ?? null,
    currency,
    applyOrder,
    applyOnPreviousRules,
    applicableScope,
    outputTaxLiability,
    allowDiscountReduction,
    refundableOnCancellation,
    taxableOnPenalty,
    isActive,
    effectiveFrom: effectiveFrom ?? '',
    effectiveTo: effectiveTo ?? '',
  });

  return executeTransactionalUnitOfWork<TState, TaxAndFeeRule>({
    initialState: state,
    idempotencyKey,
    operationType: 'UPSERT_TAX_RULE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);

      if (!cleanCode || cleanCode.length < 2) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'كود القاعدة الضريبية مطلوب ويجب ألا يقل عن حرفين.',
        };
      }
      if (!cleanName || cleanName.length < 2) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'اسم الضريبة أو الرسم بالعربية مطلوب.',
        };
      }
      if (currency !== 'SAR' && currency !== 'MAD') {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'العملة غير صالحة؛ يُسمح فقط بـ SAR أو MAD.',
        };
      }
      if (effectiveFrom && effectiveTo && effectiveFrom > effectiveTo) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'تاريخ بداية السريان يجب أن يكون قبل أو مساوياً لتاريخ الانتهاء.',
        };
      }

      const existing = id ? draft.taxAndFeeRules!.find((r) => r.id === id) : undefined;
      if (id && !existing) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: 'القاعدة الضريبية المطلوب تعديلها غير موجودة.',
        };
      }
      if (existing) {
        const occ = verifyOptimisticConcurrencyVersion({
          entityNameAr: `القاعدة الضريبية (${existing.code})`,
          entityId: existing.id,
          currentVersion: existing.version ?? 1,
          expectedVersion,
        });
        if (!occ.valid) {
          return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: existing.id };
        }
      }

      const duplicateCode = draft.taxAndFeeRules!.find(
        (r) =>
          r.id !== existing?.id &&
          r.currency === currency &&
          r.code.trim().toUpperCase() === cleanCode
      );
      if (duplicateCode) {
        return {
          outcomeStatus: 'CONFLICT',
          messageAr: `يوجد قاعدة أخرى بنفس الكود (${cleanCode}) لعملة (${currency}). يمنع تكرار الأكواد لتفادي التضارب.`,
          entityId: duplicateCode.id,
        };
      }

      const nextRule: TaxAndFeeRule = {
        id: existing ? existing.id : `TAXRULE-${currency}-${cleanCode}-${Date.now()}`,
        code: cleanCode,
        nameAr: cleanName,
        nameEn: nameEn?.trim() || undefined,
        kind,
        calculationMethod,
        beneficiaryClassification,
        calculationBase,
        inclusive: Boolean(inclusive),
        ratePercent: calculationMethod === 'PERCENTAGE' ? Number(ratePercent ?? 0) : null,
        fixedAmount: calculationMethod !== 'PERCENTAGE' ? Number(fixedAmount ?? 0) : null,
        currency,
        applyOrder: Math.max(1, Math.floor(Number(applyOrder) || 1)),
        applyOnPreviousRules:
          calculationBase === 'PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES' || Boolean(applyOnPreviousRules),
        applicableScope,
        outputTaxLiability: Boolean(outputTaxLiability),
        allowDiscountReduction: Boolean(allowDiscountReduction),
        refundableOnCancellation: Boolean(refundableOnCancellation),
        taxableOnPenalty: Boolean(taxableOnPenalty),
        isActive: Boolean(isActive),
        effectiveFrom: effectiveFrom || null,
        effectiveTo: effectiveTo || null,
        notes: notes.trim() || undefined,
        version: existing ? (existing.version ?? 1) + 1 : 1,
      };

      // Validate the rule standalone (and against active peer rules of same currency if active)
      const rulesToValidate = nextRule.isActive
        ? [
            ...draft.taxAndFeeRules!.filter(
              (r) => r.id !== nextRule.id && r.currency === currency && r.isActive
            ),
            nextRule,
          ]
        : [nextRule];
      const validation = validateTaxAndFeeRulesPure({
        rules: rulesToValidate,
        currency,
      });
      if (!validation.valid) {
        return {
          outcomeStatus: 'FAILED',
          messageAr: validation.errorMessageAr || 'فشل التحقق من صحة القاعدة الضريبية.',
        };
      }

      if (existing) {
        const idx = draft.taxAndFeeRules!.findIndex((r) => r.id === existing.id);
        draft.taxAndFeeRules![idx] = nextRule;
      } else {
        draft.taxAndFeeRules!.push(nextRule);
      }

      const auditReason =
        (reason || '').trim() ||
        (existing
          ? `تحديث قاعدة الضريبة/الرسم (${nextRule.code}) دون المساس باللقطات التاريخية للحجوزات والفواتير`
          : `إنشاء قاعدة ضريبة/رسم جديدة (${nextRule.code})`);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: existing
          ? `تم تحديث القاعدة الضريبية (${nextRule.nameAr}) بنجاح دون تعديل أي لقطات تاريخية.`
          : `تم إنشاء القاعدة الضريبية (${nextRule.nameAr}) وحفظها بنجاح.`,
        entityId: nextRule.id,
        referenceNumber: nextRule.code,
        newVersion: nextRule.version,
        data: structuredClone(nextRule),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: existing ? 'UPDATE' : 'CREATE',
          entityName: 'TaxAndFeeRule',
          entityId: nextRule.id,
          previousValue: existing
            ? `${existing.code} | ${existing.calculationMethod} | ${existing.ratePercent ?? existing.fixedAmount ?? 0} | active:${existing.isActive}`
            : 'NONE',
          newValue: `${nextRule.code} | ${nextRule.calculationMethod} | ${nextRule.ratePercent ?? nextRule.fixedAmount ?? 0} | active:${nextRule.isActive} | v${nextRule.version}`,
          reason: auditReason,
        },
      };
    },
  });
}

export function toggleTaxAndFeeRuleStatusTransactional<
  TState extends TaxGovernanceTransactionalState,
>(params: {
  state: TState;
  ruleId: string;
  isActive: boolean;
  reason?: string;
  expectedVersion?: number;
  performedBy?: string;
  performedByUserId?: string;
  idempotencyKey: string;
  nowIso?: string;
  simulatedFailure?: SimulatedFailureMode;
}): {
  committedState: TState;
  result: TransactionResult<TaxAndFeeRule>;
} {
  const {
    state,
    ruleId,
    isActive,
    reason,
    expectedVersion,
    performedBy = 'المدير العام',
    performedByUserId = 'USR-01',
    idempotencyKey,
    nowIso = new Date().toISOString(),
    simulatedFailure = 'NONE',
  } = params;

  const fingerprint = computeOperationFingerprint('TOGGLE_TAX_RULE', {
    ruleId,
    isActive,
    reason: (reason || '').trim(),
  });

  return executeTransactionalUnitOfWork<TState, TaxAndFeeRule>({
    initialState: state,
    idempotencyKey,
    operationType: 'TOGGLE_TAX_RULE',
    payloadFingerprint: fingerprint,
    nowIso,
    simulatedFailure,
    mutateDraft: (draft) => {
      ensureTaxGovernanceCollectionsInDraft(draft);
      const rule = draft.taxAndFeeRules!.find((r) => r.id === ruleId);
      if (!rule) {
        return { outcomeStatus: 'FAILED', messageAr: 'القاعدة الضريبية غير موجودة.' };
      }
      const occ = verifyOptimisticConcurrencyVersion({
        entityNameAr: `القاعدة الضريبية (${rule.code})`,
        entityId: rule.id,
        currentVersion: rule.version ?? 1,
        expectedVersion,
      });
      if (!occ.valid) {
        return { outcomeStatus: 'CONFLICT', messageAr: occ.reasonAr!, entityId: rule.id };
      }
      const prevActive = rule.isActive;
      rule.isActive = Boolean(isActive);
      rule.version = (rule.version ?? 1) + 1;
      const cleanReason =
        (reason || '').trim() ||
        (isActive
          ? `تفعيل القاعدة الضريبية (${rule.code})`
          : `تعطيل القاعدة الضريبية (${rule.code}) دون التأثير على الحجوزات التاريخية`);

      return {
        outcomeStatus: 'COMPLETED',
        messageAr: isActive
          ? `تم تفعيل القاعدة (${rule.nameAr}) بنجاح.`
          : `تم تعطيل القاعدة (${rule.nameAr}) بنجاح مع الحفاظ الكامل على اللقطات التاريخية.`,
        entityId: rule.id,
        referenceNumber: rule.code,
        newVersion: rule.version,
        data: structuredClone(rule),
        auditEntry: {
          userId: performedByUserId,
          userName: performedBy,
          actionType: 'STATUS_CHANGE',
          entityName: 'TaxAndFeeRule',
          entityId: rule.id,
          previousValue: `isActive=${prevActive}`,
          newValue: `isActive=${rule.isActive} | v${rule.version}`,
          reason: cleanReason,
        },
      };
    },
  });
}

export { assertDateNotInLockedTaxPeriodPure, buildTaxPeriodPreviewSummaryPure };
