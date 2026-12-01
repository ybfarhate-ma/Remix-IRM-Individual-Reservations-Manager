import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  Calculator,
  CheckCircle2,
  Edit3,
  Info,
  Plus,
  Power,
  Scale,
} from 'lucide-react';
import type {
  CommissionBeneficiaryType,
  CommissionCalculationBasis,
  CommissionEligibilityTrigger,
  CommissionRule,
  CommissionSellBaseMode,
  ContractCommissionFormulaType,
  CurrencyCode,
  CustomerReservation,
  CustomerType,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  calculateCommissionAmountPure,
  COMMISSION_CALCULATION_BASES,
  computeCommissionRuleSpecificityScore,
  DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY,
  DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
  DEFAULT_COMMISSION_SELL_BASE_MODE,
} from '../services/commissionEngine';
import {
  COMMISSION_BENEFICIARY_TYPE_LABELS_AR,
  COMMISSION_CALCULATION_MODEL_LABELS_AR,
  COMMISSION_ELIGIBILITY_TRIGGER_LABELS_AR,
  detectCommissionRuleConflictsPure,
  getCommissionUserCapabilitiesPure,
} from '../services/commissionReportingEngine';
import { formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import {
  EmptyState,
  FeedbackBanner,
  UnifiedModal,
  toastBus,
} from '../utils/irmUiHelpers';

interface CommissionsRulesPanelProps {
  snapshot: IrmDatabaseSnapshot;
}

export const CommissionsRulesPanel: React.FC<CommissionsRulesPanelProps> = ({ snapshot }) => {
  const caps = useMemo(() => getCommissionUserCapabilitiesPure(snapshot), [snapshot]);
  const rules = snapshot.commissionRules ?? [];
  const partners = snapshot.commissionPartners ?? [];

  const [statusFilter, setStatusFilter] = useState<'ACTIVE' | 'INACTIVE' | 'ARCHIVED' | 'ALL'>('ACTIVE');
  const [basisFilter, setBasisFilter] = useState<CommissionCalculationBasis | 'ALL'>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'ALL'>('ALL');

  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<CommissionRule | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error' | 'warning';
    title: string;
    message: string;
  } | null>(null);

  // Rule Form State
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [beneficiaryType, setBeneficiaryType] = useState<CommissionBeneficiaryType>('EXTERNAL_PARTNER');
  const [specificBeneficiaryId, setSpecificBeneficiaryId] = useState('');
  const [scopeContractId, setScopeContractId] = useState('');
  const [scopeHotelId, setScopeHotelId] = useState('');
  const [scopeCustomerType, setScopeCustomerType] = useState<CustomerType | ''>('');
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [calculationBasis, setCalculationBasis] = useState<CommissionCalculationBasis>('PERCENT_OF_SELL');
  const [contractFormulaType, setContractFormulaType] =
    useState<ContractCommissionFormulaType>('PERCENT_OF_SELL');
  const [sellBaseMode, setSellBaseMode] = useState<CommissionSellBaseMode>(
    DEFAULT_COMMISSION_SELL_BASE_MODE
  );
  const [ratePercent, setRatePercent] = useState('10');
  const [fixedAmount, setFixedAmount] = useState('100');
  const [minCapAmount, setMinCapAmount] = useState('');
  const [maxCapAmount, setMaxCapAmount] = useState('');
  const [priority, setPriority] = useState('10');
  const [eligibilityTrigger, setEligibilityTrigger] = useState<CommissionEligibilityTrigger>(
    DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER
  );
  const [allowOnCancellationPenalty, setAllowOnCancellationPenalty] = useState<boolean>(
    DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY
  );
  const [effectiveFrom, setEffectiveFrom] = useState(getCurrentLocalIsoDate());
  const [effectiveTo, setEffectiveTo] = useState('');
  const [notes, setNotes] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Archive Modal
  const [archiveTargetRule, setArchiveTargetRule] = useState<CommissionRule | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [archiveError, setArchiveError] = useState<string | null>(null);

  // Illustrative Calculator Preview State (Strictly using calculateCommissionAmountPure)
  const [previewRuleId, setPreviewRuleId] = useState<string>(rules[0]?.id ?? 'CURRENT_FORM');
  const [previewSellTotal, setPreviewSellTotal] = useState('5000');
  const [previewTaxes, setPreviewTaxes] = useState('500');
  const [previewSupplyCost, setPreviewSupplyCost] = useState('3400');
  const [previewRooms, setPreviewRooms] = useState('2');
  const [previewNights, setPreviewNights] = useState('3');
  const [previewCurrency, setPreviewCurrency] = useState<CurrencyCode>('SAR');
  const [previewManualReason, setPreviewManualReason] = useState('معاينة حسابية مخصصة');

  const filteredRules = useMemo(() => {
    return rules.filter((r) => {
      if (statusFilter === 'ACTIVE' && (!r.isActive || Boolean(r.archivedAt))) return false;
      if (statusFilter === 'INACTIVE' && (r.isActive || Boolean(r.archivedAt))) return false;
      if (statusFilter === 'ARCHIVED' && !r.archivedAt) return false;
      if (basisFilter !== 'ALL' && r.calculationBasis !== basisFilter) return false;
      if (currencyFilter !== 'ALL' && r.currency !== currencyFilter) return false;
      return true;
    });
  }, [rules, statusFilter, basisFilter, currencyFilter]);

  const effectiveFormulaForForm =
    calculationBasis === 'CONTRACT_AGREEMENT_RATE' ? contractFormulaType : calculationBasis;

  const conflictWarnings = useMemo(() => {
    if (!ruleModalOpen) return [];
    return detectCommissionRuleConflictsPure({
      rules,
      candidate: {
        id: editingRule?.id,
        isActive: editingRule ? editingRule.isActive : true,
        priority: Number(priority) || 10,
        beneficiaryType,
        specificBeneficiaryId: specificBeneficiaryId || null,
        scopeContractId: scopeContractId || null,
        scopeHotelId: scopeHotelId || null,
        scopeCustomerType: scopeCustomerType || null,
        currency,
        calculationBasis,
        effectiveFrom,
        effectiveTo: effectiveTo || null,
      },
    });
  }, [
    ruleModalOpen,
    rules,
    editingRule,
    priority,
    beneficiaryType,
    specificBeneficiaryId,
    scopeContractId,
    scopeHotelId,
    scopeCustomerType,
    currency,
    calculationBasis,
    effectiveFrom,
    effectiveTo,
  ]);

  const previewRuleObject = useMemo<CommissionRule | null>(() => {
    if (previewRuleId === 'CURRENT_FORM') {
      const r: CommissionRule = {
        id: 'PREVIEW-FORM-RULE',
        code: code || 'PREVIEW',
        nameAr: nameAr || 'قاعدة المعاينة الحالية',
        isActive: true,
        priority: Number(priority) || 10,
        direction: 'PAYABLE_TO_BENEFICIARY',
        beneficiaryType,
        specificBeneficiaryId: specificBeneficiaryId || null,
        scopeContractId: scopeContractId || null,
        scopeHotelId: scopeHotelId || null,
        scopeCustomerType: (scopeCustomerType || null) as CustomerType | null,
        currency,
        calculationBasis,
        contractFormulaType:
          calculationBasis === 'CONTRACT_AGREEMENT_RATE' ? contractFormulaType : undefined,
        sellBaseMode,
        ratePercent:
          effectiveFormulaForForm === 'PERCENT_OF_SELL' ||
          effectiveFormulaForForm === 'PERCENT_OF_GROSS_MARGIN'
            ? Number(ratePercent) || 0
            : null,
        fixedAmount:
          effectiveFormulaForForm === 'FIXED_PER_BOOKING' ||
          effectiveFormulaForForm === 'FIXED_PER_ROOM' ||
          effectiveFormulaForForm === 'FIXED_PER_ROOM_NIGHT' ||
          effectiveFormulaForForm === 'CUSTOM_MANUAL'
            ? Number(fixedAmount) || 0
            : null,
        minCapAmount: minCapAmount ? Number(minCapAmount) : null,
        maxCapAmount: maxCapAmount ? Number(maxCapAmount) : null,
        eligibilityTrigger,
        allowOnCancellationPenalty,
        effectiveFrom,
        effectiveTo: effectiveTo || null,
        notes: notes || previewManualReason,
        createdByUserId: 'PREVIEW',
        createdBy: 'PREVIEW',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        version: 1,
      };
      return r;
    }
    return rules.find((r) => r.id === previewRuleId) ?? rules[0] ?? null;
  }, [
    previewRuleId,
    rules,
    code,
    nameAr,
    priority,
    beneficiaryType,
    specificBeneficiaryId,
    scopeContractId,
    scopeHotelId,
    scopeCustomerType,
    currency,
    calculationBasis,
    contractFormulaType,
    sellBaseMode,
    effectiveFormulaForForm,
    ratePercent,
    fixedAmount,
    minCapAmount,
    maxCapAmount,
    eligibilityTrigger,
    allowOnCancellationPenalty,
    effectiveFrom,
    effectiveTo,
    notes,
    previewManualReason,
  ]);

  const previewResult = useMemo(() => {
    if (!previewRuleObject) return null;
    const roomsCount = Math.max(1, Number(previewRooms) || 1);
    const nightsCount = Math.max(1, Number(previewNights) || 1);
    const syntheticReservation: CustomerReservation = {
      id: 'PREVIEW-SYNTHETIC-RES',
      reservationNumber: 'PREVIEW-ONLY',
      createdAt: new Date().toISOString(),
      customerId: 'PREVIEW-CUST',
      customerType: 'INDIVIDUAL',
      hotelId: previewRuleObject.scopeHotelId || 'PREVIEW-HOTEL',
      city: 'مكة المكرمة',
      supplyType: 'CONTRACT',
      contractId: previewRuleObject.scopeContractId || 'PREVIEW-CON',
      supplierId: 'PREVIEW-SUP',
      checkIn: getCurrentLocalIsoDate(),
      checkOut: getCurrentLocalIsoDate(),
      nightsCount,
      rooms: [
        {
          id: 'PREVIEW-LINE-1',
          reservationId: 'PREVIEW-SYNTHETIC-RES',
          roomTypeId: 'PREVIEW-RM',
          roomTypeNameAr: 'غرفة قياسية',
          roomsCount,
          adultsCount: 2,
          childrenCount: 0,
          nightsCount,
          buyRatePerNight: 0,
          sellRatePerNight: 0,
          totalBuyCost: 0,
          totalSellAmount: Math.max(0, Number(previewSellTotal) || 0),
          mealPlan: 'إفطار',
          guestNames: ['معاينة'],
        },
      ],
      totalRoomsCount: roomsCount,
      totalGuestsCount: roomsCount * 2,
      leadGuestName: 'معاينة توضيحية',
      currency: previewRuleId === 'CURRENT_FORM' ? previewCurrency : previewRuleObject.currency,
      exchangeRateToSAR: 1,
      subtotalSellAmount: Math.max(0, Number(previewSellTotal) || 0),
      extraServicesAmount: 0,
      taxesAndFeesAmount: Math.max(0, Number(previewTaxes) || 0),
      discountAmount: 0,
      totalSellAmount: Math.max(0, Number(previewSellTotal) || 0),
      totalSupplyCost: Math.max(0, Number(previewSupplyCost) || 0),
      otherExpensesAmount: 0,
      expectedGrossProfit:
        Math.max(0, Number(previewSellTotal) || 0) - Math.max(0, Number(previewSupplyCost) || 0),
      expectedNetProfit:
        Math.max(0, Number(previewSellTotal) || 0) - Math.max(0, Number(previewSupplyCost) || 0),
      paidAmount: 0,
      remainingBalance: Math.max(0, Number(previewSellTotal) || 0),
      status: 'CONFIRMED',
      paymentStatus: 'UNPAID',
      operationalStatus: 'EXPECTED_ARRIVAL',
      tentativeExpiresAt: null,
      supplierConfirmationNumber: '',
      notes: '',
    };

    return calculateCommissionAmountPure({
      reservation: syntheticReservation,
      rule: previewRuleObject,
      manualOverride:
        previewRuleObject.calculationBasis === 'CUSTOM_MANUAL'
          ? {
              currency: syntheticReservation.currency,
              manualAmount: previewRuleObject.fixedAmount ?? (Number(fixedAmount) || 0),
              reason: previewManualReason || 'معاينة يدوية',
            }
          : null,
    });
  }, [
    previewRuleObject,
    previewRuleId,
    previewCurrency,
    previewSellTotal,
    previewTaxes,
    previewSupplyCost,
    previewRooms,
    previewNights,
    previewManualReason,
    fixedAmount,
  ]);

  const openCreateModal = () => {
    setEditingRule(null);
    setCode('');
    setNameAr('');
    setBeneficiaryType('EXTERNAL_PARTNER');
    setSpecificBeneficiaryId('');
    setScopeContractId('');
    setScopeHotelId('');
    setScopeCustomerType('');
    setCurrency('SAR');
    setCalculationBasis('PERCENT_OF_SELL');
    setContractFormulaType('PERCENT_OF_SELL');
    setSellBaseMode(DEFAULT_COMMISSION_SELL_BASE_MODE);
    setRatePercent('10');
    setFixedAmount('100');
    setMinCapAmount('');
    setMaxCapAmount('');
    setPriority('10');
    setEligibilityTrigger(DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER);
    setAllowOnCancellationPenalty(DEFAULT_ALLOW_COMMISSION_ON_CANCELLATION_PENALTY);
    setEffectiveFrom(getCurrentLocalIsoDate());
    setEffectiveTo('');
    setNotes('');
    setFormError(null);
    setRuleModalOpen(true);
  };

  const openEditModal = (r: CommissionRule) => {
    setEditingRule(r);
    setCode(r.code);
    setNameAr(r.nameAr);
    setBeneficiaryType(r.beneficiaryType);
    setSpecificBeneficiaryId(r.specificBeneficiaryId ?? '');
    setScopeContractId(r.scopeContractId ?? '');
    setScopeHotelId(r.scopeHotelId ?? '');
    setScopeCustomerType(r.scopeCustomerType ?? '');
    setCurrency(r.currency);
    setCalculationBasis(r.calculationBasis);
    setContractFormulaType(r.contractFormulaType ?? 'PERCENT_OF_SELL');
    setSellBaseMode(r.sellBaseMode ?? DEFAULT_COMMISSION_SELL_BASE_MODE);
    setRatePercent(r.ratePercent !== null && r.ratePercent !== undefined ? String(r.ratePercent) : '');
    setFixedAmount(r.fixedAmount !== null && r.fixedAmount !== undefined ? String(r.fixedAmount) : '');
    setMinCapAmount(r.minCapAmount !== null && r.minCapAmount !== undefined ? String(r.minCapAmount) : '');
    setMaxCapAmount(r.maxCapAmount !== null && r.maxCapAmount !== undefined ? String(r.maxCapAmount) : '');
    setPriority(String(r.priority));
    setEligibilityTrigger(r.eligibilityTrigger);
    setAllowOnCancellationPenalty(r.allowOnCancellationPenalty);
    setEffectiveFrom(r.effectiveFrom);
    setEffectiveTo(r.effectiveTo ?? '');
    setNotes(r.notes ?? '');
    setFormError(null);
    setRuleModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormError(null);
    setIsSubmitting(true);
    try {
      const isPercent =
        effectiveFormulaForForm === 'PERCENT_OF_SELL' ||
        effectiveFormulaForForm === 'PERCENT_OF_GROSS_MARGIN';
      const isFixed =
        effectiveFormulaForForm === 'FIXED_PER_BOOKING' ||
        effectiveFormulaForForm === 'FIXED_PER_ROOM' ||
        effectiveFormulaForForm === 'FIXED_PER_ROOM_NIGHT';

      const res = await irmRepository.upsertCommissionRule({
        id: editingRule?.id,
        code: code.trim() || undefined,
        nameAr: nameAr.trim(),
        isActive: editingRule ? editingRule.isActive : true,
        priority: Number(priority) || 10,
        direction: 'PAYABLE_TO_BENEFICIARY',
        beneficiaryType,
        specificBeneficiaryId: specificBeneficiaryId || null,
        scopeContractId: scopeContractId || null,
        scopeHotelId: scopeHotelId || null,
        scopeCustomerType: scopeCustomerType || null,
        currency,
        calculationBasis,
        contractFormulaType:
          calculationBasis === 'CONTRACT_AGREEMENT_RATE' ? contractFormulaType : undefined,
        sellBaseMode,
        ratePercent: isPercent ? Number(ratePercent) : calculationBasis === 'CUSTOM_MANUAL' && ratePercent ? Number(ratePercent) : null,
        fixedAmount: isFixed ? Number(fixedAmount) : calculationBasis === 'CUSTOM_MANUAL' && fixedAmount ? Number(fixedAmount) : null,
        minCapAmount: minCapAmount.trim() ? Number(minCapAmount) : null,
        maxCapAmount: maxCapAmount.trim() ? Number(maxCapAmount) : null,
        eligibilityTrigger,
        allowOnCancellationPenalty,
        effectiveFrom,
        effectiveTo: effectiveTo.trim() || null,
        notes: notes.trim() || undefined,
        expectedVersion: editingRule?.version,
      });

      if (!res.success || !res.data) {
        setFormError(res.messageAr);
        return;
      }

      setRuleModalOpen(false);
      setPreviewRuleId(res.data.id);
      setActionBanner({
        tone: 'success',
        title: editingRule ? 'تم تحديث القاعدة (يسري مستقبلاً فقط)' : 'تمت إضافة قاعدة العمولة',
        message: res.messageAr,
      });
      toastBus.show(res.messageAr, 'success');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleRuleActive = async (rule: CommissionRule) => {
    if (isSubmitting) return;
    setActionBanner(null);
    setIsSubmitting(true);
    try {
      const res = await irmRepository.upsertCommissionRule({
        id: rule.id,
        code: rule.code,
        nameAr: rule.nameAr,
        isActive: !rule.isActive,
        priority: rule.priority,
        direction: rule.direction,
        beneficiaryType: rule.beneficiaryType,
        specificBeneficiaryId: rule.specificBeneficiaryId ?? null,
        scopeContractId: rule.scopeContractId ?? null,
        scopeHotelId: rule.scopeHotelId ?? null,
        scopeCustomerType: rule.scopeCustomerType ?? null,
        currency: rule.currency,
        calculationBasis: rule.calculationBasis,
        contractFormulaType: rule.contractFormulaType,
        sellBaseMode: rule.sellBaseMode,
        ratePercent: rule.ratePercent,
        fixedAmount: rule.fixedAmount,
        minCapAmount: rule.minCapAmount,
        maxCapAmount: rule.maxCapAmount,
        eligibilityTrigger: rule.eligibilityTrigger,
        allowOnCancellationPenalty: rule.allowOnCancellationPenalty,
        effectiveFrom: rule.effectiveFrom,
        effectiveTo: rule.effectiveTo ?? null,
        notes: rule.notes,
        expectedVersion: rule.version,
      });
      if (!res.success) {
        setActionBanner({ tone: 'error', title: 'تعذّر تحديث حالة القاعدة', message: res.messageAr });
        return;
      }
      setActionBanner({ tone: 'success', title: 'تم تحديث حالة القاعدة', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmArchiveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveTargetRule || isSubmitting) return;
    setArchiveError(null);
    if (archiveReason.trim().length < 4) {
      setArchiveError('يرجى تدوين سبب الأرشفة (4 أحرف على الأقل).');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await irmRepository.archiveSingleRecord({
        entityType: 'COMMISSION_RULE',
        entityId: archiveTargetRule.id,
        reason: archiveReason.trim(),
      });
      if (!res.success) {
        setArchiveError(res.messageAr);
        return;
      }
      setArchiveTargetRule(null);
      setArchiveReason('');
      setActionBanner({ tone: 'success', title: 'تمت أرشفة قاعدة العمولة', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
    } finally {
      setIsSubmitting(false);
    }
  };

  const resolveSpecificBeneficiaryOptions = (bType: CommissionBeneficiaryType) => {
    if (bType === 'EMPLOYEE') {
      return snapshot.users.map((u) => ({ id: u.id, label: `${u.fullName} (${u.username})` }));
    }
    if (bType === 'TRAVEL_AGENCY') {
      return snapshot.customers
        .filter((c) => c.type === 'TRAVEL_AGENCY')
        .map((c) => ({ id: c.id, label: `${c.tradeName || c.fullName} (${c.code})` }));
    }
    return partners
      .filter((p) => !p.archivedAt)
      .map((p) => ({ id: p.id, label: `${p.tradeName || p.fullName} (${p.code} · ${p.preferredCurrency})` }));
  };

  return (
    <div className="space-y-4" data-testid="commission-rules-panel">
      {/* Header & Rule Governance Notice */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#0F1D3A]">
            إدارة قواعد العمولات ونماذج الاحتساب السبعة (Commission Rules Engine)
          </h3>
          <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
            <Scale className="w-3.5 h-3.5 text-[#C9A84C] shrink-0" />
            <span>
              يختار المحرك قاعدة واحدة فقط حسب درجة التخصص ثم الأولوية (لا يجمع القواعد المتعارضة)، وتعديل أي قاعدة لا يغيّر لقطات الحجوزات السابقة.
            </span>
          </p>
        </div>

        {caps.canManageRules && (
          <button
            type="button"
            data-testid="add-commission-rule-btn"
            onClick={openCreateModal}
            className="px-3.5 py-2 rounded-lg bg-[#6E1423] hover:bg-[#58101C] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة قاعدة عمولة</span>
          </button>
        )}
      </div>

      {actionBanner && (
        <FeedbackBanner
          tone={actionBanner.tone}
          title={actionBanner.title}
          message={actionBanner.message}
          onClose={() => setActionBanner(null)}
        />
      )}

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-3 flex flex-wrap items-center gap-2 text-xs">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
          aria-label="حالة القاعدة"
        >
          <option value="ACTIVE">القواعد النشطة</option>
          <option value="INACTIVE">القواعد المعطّلة</option>
          <option value="ARCHIVED">القواعد المؤرشفة</option>
          <option value="ALL">جميع القواعد</option>
        </select>

        <select
          value={basisFilter}
          onChange={(e) => setBasisFilter(e.target.value as any)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
          aria-label="نموذج الاحتساب"
        >
          <option value="ALL">جميع نماذج الاحتساب (7)</option>
          {COMMISSION_CALCULATION_BASES.map((b) => (
            <option key={b} value={b}>
              {COMMISSION_CALCULATION_MODEL_LABELS_AR[b]}
            </option>
          ))}
        </select>

        <select
          value={currencyFilter}
          onChange={(e) => setCurrencyFilter(e.target.value as any)}
          className="rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
          aria-label="عملة القاعدة"
        >
          <option value="ALL">SAR وMAD</option>
          <option value="SAR">SAR فقط</option>
          <option value="MAD">MAD فقط</option>
        </select>
      </div>

      {/* Rules Table */}
      {filteredRules.length === 0 ? (
        <EmptyState
          icon={Scale}
          title="لا توجد قواعد عمولات مطابقة"
          description="أنشئ قاعدة عمولة جديدة بتحديد المستفيد، نموذج الاحتساب، العملة، وفترة السريان."
          actionLabel={caps.canManageRules ? 'إضافة قاعدة عمولة' : undefined}
          onAction={caps.canManageRules ? openCreateModal : undefined}
        />
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#0F1D3A] text-white">
                <tr>
                  <th className="px-3 py-2.5">الرمز / القاعدة</th>
                  <th className="px-3 py-2.5">المستفيد والنطاق</th>
                  <th className="px-3 py-2.5">نموذج الاحتساب</th>
                  <th className="px-3 py-2.5">القيمة / العملة</th>
                  <th className="px-3 py-2.5">التخصص والأولوية</th>
                  <th className="px-3 py-2.5">السريان</th>
                  <th className="px-3 py-2.5">الحالة</th>
                  <th className="px-3 py-2.5">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredRules.map((r) => {
                  const score = computeCommissionRuleSpecificityScore(r);
                  const eff = r.calculationBasis === 'CONTRACT_AGREEMENT_RATE'
                    ? r.contractFormulaType ?? 'PERCENT_OF_SELL'
                    : r.calculationBasis;
                  const valueDisplay =
                    eff === 'PERCENT_OF_SELL' || eff === 'PERCENT_OF_GROSS_MARGIN'
                      ? `${r.ratePercent ?? 0}%`
                      : r.fixedAmount !== null && r.fixedAmount !== undefined
                        ? formatMoney(r.fixedAmount, r.currency)
                        : r.ratePercent !== null && r.ratePercent !== undefined
                          ? `${r.ratePercent}%`
                          : 'حسب الإدخال اليدوي';
                  return (
                    <tr key={r.id} data-testid={`rule-row-${r.code}`} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5">
                        <div className="font-bold text-[#0F1D3A]">{r.nameAr}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {r.code} · v{r.version}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-[#0F1D3A]">
                          {COMMISSION_BENEFICIARY_TYPE_LABELS_AR[r.beneficiaryType]}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {r.scopeContractId
                            ? `عقد: ${snapshot.contracts.find((c) => c.id === r.scopeContractId)?.contractNumber ?? r.scopeContractId}`
                            : r.scopeHotelId
                              ? `فندق: ${snapshot.hotels.find((h) => h.id === r.scopeHotelId)?.nameAr ?? r.scopeHotelId}`
                              : 'نطاق عام'}
                          {r.specificBeneficiaryId ? ` · مستفيد محدد` : ''}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-slate-800">
                          {COMMISSION_CALCULATION_MODEL_LABELS_AR[r.calculationBasis]}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          الاستحقاق: {COMMISSION_ELIGIBILITY_TRIGGER_LABELS_AR[r.eligibilityTrigger]}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums font-bold text-[#0F1D3A]">
                        <div>{valueDisplay}</div>
                        <div className="text-[11px] font-normal text-slate-500">{r.currency}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums">
                        <div>تخصص: {score}</div>
                        <div className="text-[11px] text-slate-500">أولوية: {r.priority}</div>
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[11px]">
                        <div>من: {formatDate(r.effectiveFrom)}</div>
                        <div>إلى: {r.effectiveTo ? formatDate(r.effectiveTo) : 'مفتوح'}</div>
                      </td>
                      <td className="px-3 py-2.5">
                        <span
                          className={`inline-block px-2 py-0.5 rounded border text-[11px] font-semibold ${
                            r.archivedAt
                              ? 'bg-slate-100 text-slate-600 border-slate-300'
                              : r.isActive
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {r.archivedAt ? 'مؤرشفة' : r.isActive ? 'نشطة' : 'معطّلة'}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setPreviewRuleId(r.id)}
                            title="معاينة حسابية على هذه القاعدة"
                            className="p-1.5 rounded-lg border border-slate-200 text-[#0F1D3A] hover:bg-slate-100 cursor-pointer"
                          >
                            <Calculator className="w-3.5 h-3.5" />
                          </button>
                          {caps.canManageRules && !r.archivedAt && (
                            <>
                              <button
                                type="button"
                                data-testid={`edit-rule-btn-${r.code}`}
                                onClick={() => openEditModal(r)}
                                title="تعديل القاعدة (يسري مستقبلاً)"
                                className="p-1.5 rounded-lg border border-slate-200 text-[#0F1D3A] hover:bg-slate-100 cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleRuleActive(r)}
                                title={r.isActive ? 'تعطيل القاعدة' : 'تفعيل القاعدة'}
                                className="p-1.5 rounded-lg border border-amber-200 text-amber-800 hover:bg-amber-50 cursor-pointer"
                              >
                                <Power className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          {caps.canArchive && !r.archivedAt && (
                            <button
                              type="button"
                              onClick={() => {
                                setArchiveTargetRule(r);
                                setArchiveReason('');
                                setArchiveError(null);
                              }}
                              title="أرشفة القاعدة"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Illustrative Live Preview Using Official commissionEngine */}
      <div
        className="bg-white rounded-xl border border-slate-200 p-4 space-y-3"
        data-testid="commission-rule-engine-preview"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
          <div className="flex items-center gap-2">
            <Calculator className="w-4 h-4 text-[#C9A84C]" />
            <h4 className="text-xs font-bold text-[#0F1D3A]">
              معاينة حسابية توضيحية عبر محرك commissionEngine الأصلي
            </h4>
          </div>
          <span className="px-2.5 py-1 rounded bg-amber-50 border border-amber-200 text-amber-950 text-[11px] font-semibold">
            معاينة توضيحية فقط — ليست عمولة فعلية مرتبطة بحجز ولا تنشئ أي التزام مالي
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
          <div className="col-span-2">
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">القاعدة المختارة للمعاينة</label>
            <select
              data-testid="preview-rule-select"
              value={previewRuleId}
              onChange={(e) => setPreviewRuleId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="CURRENT_FORM">القيم الحالية في النموذج ({COMMISSION_CALCULATION_MODEL_LABELS_AR[calculationBasis]})</option>
              {rules.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.code} — {r.nameAr} ({r.currency})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">إجمالي البيع</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={previewSellTotal}
              onChange={(e) => setPreviewSellTotal(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">الضرائب والرسوم</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={previewTaxes}
              onChange={(e) => setPreviewTaxes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">تكلفة التوريد</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={previewSupplyCost}
              onChange={(e) => setPreviewSupplyCost(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">الغرف × الليالي</label>
            <div className="flex gap-1">
              <input
                type="number"
                min="1"
                value={previewRooms}
                onChange={(e) => setPreviewRooms(e.target.value)}
                className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 font-mono"
                aria-label="عدد الغرف"
              />
              <input
                type="number"
                min="1"
                value={previewNights}
                onChange={(e) => setPreviewNights(e.target.value)}
                className="w-1/2 rounded-lg border border-slate-300 px-2 py-1.5 font-mono"
                aria-label="عدد الليالي"
              />
            </div>
          </div>
          {previewRuleId === 'CURRENT_FORM' && (
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">عملة المعاينة</label>
              <select
                value={previewCurrency}
                onChange={(e) => setPreviewCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white font-mono"
              >
                <option value="SAR">SAR</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
          )}
        </div>

        {previewResult && (
          <div className="p-3 rounded-lg bg-[#FAF8F5] border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            {previewResult.valid && previewResult.snapshot ? (
              <>
                <div className="space-y-0.5">
                  <div className="font-bold text-[#0F1D3A]">
                    {previewResult.snapshot.basisDescriptionAr}
                  </div>
                  <div className="text-[11px] text-slate-600 font-mono tabular-nums">
                    صافي البيع قبل الضريبة: {formatMoney(previewResult.snapshot.reservationNetSellExTax, previewResult.snapshot.currency)} · هامش الربح الإجمالي: {formatMoney(previewResult.snapshot.reservationGrossMargin, previewResult.snapshot.currency)} · {previewResult.snapshot.roomNightsCount} غرفة/ليلة
                  </div>
                </div>
                <div className="text-left font-mono tabular-nums">
                  <div className="text-[11px] text-slate-500">نتيجة المعاينة التوضيحية</div>
                  <div className="text-base font-bold text-[#0D684E]" data-testid="preview-calculated-amount">
                    {formatMoney(previewResult.amount, previewResult.snapshot.currency)}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-rose-800 font-semibold">{previewResult.errorMessageAr}</div>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Rule Modal */}
      <UnifiedModal
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title={editingRule ? `تعديل قاعدة العمولة (${editingRule.code})` : 'إنشاء قاعدة عمولة جديدة'}
        subtitle="التعديلات على القاعدة تسري على الحجوزات الجديدة فقط ولا تعدّل لقطات الاحتساب التاريخية."
        maxWidth="xl"
      >
        <form onSubmit={handleSaveRule} className="space-y-3.5 text-xs">
          {formError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold">
              {formError}
            </div>
          )}

          {conflictWarnings.length > 0 && (
            <div
              className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 space-y-1.5"
              data-testid="rule-conflict-warning"
            >
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>تحذير تعارض نطاق مع ({conflictWarnings.length}) قاعدة نشطة حالية</span>
              </div>
              {conflictWarnings.map((w) => (
                <div key={w.conflictingRuleId} className="text-[11px] leading-relaxed">
                  • <strong>{w.conflictingRuleCode}</strong> ({w.conflictingRuleNameAr}): {w.winnerAr}
                </div>
              ))}
              <div className="text-[11px] text-amber-900 font-semibold">
                ملاحظة حاسمة: محرك IRM لا يجمع القواعد المتعارضة تلقائياً، بل يطبّق قاعدة واحدة فقط بناءً على أعلى تخصص ثم أعلى أولوية.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">رمز القاعدة (اختياري)</label>
              <input
                type="text"
                data-testid="rule-form-code"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="مثال: CRUL-001"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">اسم القاعدة *</label>
              <input
                type="text"
                required
                data-testid="rule-form-name"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="مثال: عمولة الوسطاء الخارجيين 10% SAR"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">نوع المستفيد *</label>
              <select
                data-testid="rule-form-beneficiary-type"
                value={beneficiaryType}
                onChange={(e) => {
                  setBeneficiaryType(e.target.value as CommissionBeneficiaryType);
                  setSpecificBeneficiaryId('');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {(['EMPLOYEE', 'TRAVEL_AGENCY', 'EXTERNAL_PARTNER', 'SUPPLIER_PARTY'] as CommissionBeneficiaryType[]).map(
                  (bt) => (
                    <option key={bt} value={bt}>
                      {COMMISSION_BENEFICIARY_TYPE_LABELS_AR[bt]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">مستفيد محدد (اختياري)</label>
              <select
                data-testid="rule-form-specific-beneficiary"
                value={specificBeneficiaryId}
                onChange={(e) => setSpecificBeneficiaryId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">عام لجميع مستفيدي هذا النوع</option>
                {resolveSpecificBeneficiaryOptions(beneficiaryType).map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">العملة *</label>
              <select
                data-testid="rule-form-currency"
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
              >
                <option value="SAR">SAR — الريال السعودي</option>
                <option value="MAD">MAD — الدرهم المغربي</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">نموذج الاحتساب *</label>
              <select
                data-testid="rule-form-basis"
                value={calculationBasis}
                onChange={(e) => setCalculationBasis(e.target.value as CommissionCalculationBasis)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {COMMISSION_CALCULATION_BASES.map((b) => (
                  <option key={b} value={b}>
                    {COMMISSION_CALCULATION_MODEL_LABELS_AR[b]}
                  </option>
                ))}
              </select>
            </div>

            {calculationBasis === 'CONTRACT_AGREEMENT_RATE' ? (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">صيغة اتفاقية العقد</label>
                <select
                  data-testid="rule-form-contract-formula"
                  value={contractFormulaType}
                  onChange={(e) => setContractFormulaType(e.target.value as ContractCommissionFormulaType)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="PERCENT_OF_SELL">نسبة من البيع</option>
                  <option value="FIXED_PER_BOOKING">مبلغ ثابت لكل حجز</option>
                  <option value="FIXED_PER_ROOM">مبلغ ثابت لكل غرفة</option>
                  <option value="FIXED_PER_ROOM_NIGHT">مبلغ ثابت لكل ليلة فندقية</option>
                  <option value="PERCENT_OF_GROSS_MARGIN">نسبة من هامش الربح</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">أساس البيع</label>
                <select
                  value={sellBaseMode}
                  onChange={(e) => setSellBaseMode(e.target.value as CommissionSellBaseMode)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="NET_SELL_EXCLUDING_TAX">صافي البيع قبل الضرائب (المعتمد)</option>
                  <option value="GROSS_TOTAL_SELL">إجمالي البيع شامل الضرائب</option>
                </select>
              </div>
            )}

            {(effectiveFormulaForForm === 'PERCENT_OF_SELL' ||
              effectiveFormulaForForm === 'PERCENT_OF_GROSS_MARGIN' ||
              calculationBasis === 'CUSTOM_MANUAL') && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">النسبة (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  data-testid="rule-form-rate"
                  value={ratePercent}
                  onChange={(e) => setRatePercent(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
            )}

            {(effectiveFormulaForForm === 'FIXED_PER_BOOKING' ||
              effectiveFormulaForForm === 'FIXED_PER_ROOM' ||
              effectiveFormulaForForm === 'FIXED_PER_ROOM_NIGHT' ||
              calculationBasis === 'CUSTOM_MANUAL') && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المبلغ الثابت ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  data-testid="rule-form-fixed"
                  value={fixedAmount}
                  onChange={(e) => setFixedAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">الأولوية (Priority)</label>
              <input
                type="number"
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">نطاق الفندق (اختياري)</label>
              <select
                value={scopeHotelId}
                onChange={(e) => setScopeHotelId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">كل الفنادق</option>
                {snapshot.hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.nameAr}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                نطاق العقد {calculationBasis === 'CONTRACT_AGREEMENT_RATE' ? '*' : '(اختياري)'}
              </label>
              <select
                data-testid="rule-form-contract"
                required={calculationBasis === 'CONTRACT_AGREEMENT_RATE'}
                value={scopeContractId}
                onChange={(e) => setScopeContractId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">كل العقود</option>
                {snapshot.contracts.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.contractNumber} ({c.currency})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">نطاق نوع العميل (اختياري)</label>
              <select
                value={scopeCustomerType}
                onChange={(e) => setScopeCustomerType(e.target.value as CustomerType | '')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="">كل العملاء</option>
                <option value="INDIVIDUAL">عميل فردي مباشر</option>
                <option value="TRAVEL_AGENCY">وكالة سفر</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">تاريخ بداية السريان *</label>
              <input
                type="date"
                required
                data-testid="rule-form-effective-from"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">تاريخ انتهاء السريان (اختياري)</label>
              <input
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">الحد الأدنى / الأقصى للعمولة</label>
              <div className="flex gap-1.5">
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={minCapAmount}
                  onChange={(e) => setMinCapAmount(e.target.value)}
                  placeholder="أدنى"
                  className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={maxCapAmount}
                  onChange={(e) => setMaxCapAmount(e.target.value)}
                  placeholder="أقصى"
                  className="w-1/2 rounded-lg border border-slate-300 px-2.5 py-2 font-mono"
                />
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 mb-1">شرط الاستحقاق (Eligibility Trigger)</label>
              <select
                data-testid="rule-form-trigger"
                value={eligibilityTrigger}
                onChange={(e) => setEligibilityTrigger(e.target.value as CommissionEligibilityTrigger)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {(Object.keys(COMMISSION_ELIGIBILITY_TRIGGER_LABELS_AR) as CommissionEligibilityTrigger[]).map(
                  (tr) => (
                    <option key={tr} value={tr}>
                      {COMMISSION_ELIGIBILITY_TRIGGER_LABELS_AR[tr]}
                    </option>
                  )
                )}
              </select>
            </div>

            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowOnCancellationPenalty}
                  onChange={(e) => setAllowOnCancellationPenalty(e.target.checked)}
                />
                <span>تُحتسب على الغرامة المحصّلة عند الإلغاء</span>
              </label>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              ملاحظات {calculationBasis === 'CUSTOM_MANUAL' ? '(مطلوبة كمبرر عند CUSTOM_MANUAL)' : ''}
            </label>
            <textarea
              rows={2}
              required={calculationBasis === 'CUSTOM_MANUAL'}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>

          <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 text-[11px] text-slate-600 flex items-center gap-2">
            <Info className="w-4 h-4 text-[#0F1D3A] shrink-0" />
            <span>
              درجة التخصص المحسوبة لهذه القاعدة: <strong>{computeCommissionRuleSpecificityScore({ calculationBasis, scopeContractId: scopeContractId || null, specificBeneficiaryId: specificBeneficiaryId || null, scopeHotelId: scopeHotelId || null, scopeCustomerType: (scopeCustomerType || null) as any } as CommissionRule)}</strong> · القاعدة تُطبّق مستقبلاً دون مساس بلقطات الحجوزات التاريخية.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setRuleModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="rule-form-submit"
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#192f5c] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="w-4 h-4 text-[#C9A84C]" />
              <span>{isSubmitting ? 'جاري الحفظ...' : editingRule ? 'حفظ تعديل القاعدة' : 'حفظ القاعدة'}</span>
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Archive Rule Confirmation Modal */}
      <UnifiedModal
        open={Boolean(archiveTargetRule)}
        onClose={() => setArchiveTargetRule(null)}
        title={`أرشفة قاعدة العمولة (${archiveTargetRule?.code ?? ''})`}
        subtitle="تُسمح الأرشفة فقط للقاعدة المعطّلة وغير المرتبطة بعمولات أو حجوزات مفتوحة."
        maxWidth="md"
      >
        <form onSubmit={handleConfirmArchiveRule} className="space-y-3 text-xs">
          {archiveError && (
            <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900 font-semibold">
              {archiveError}
            </div>
          )}
          <div>
            <label className="block font-semibold text-slate-700 mb-1">سبب الأرشفة *</label>
            <input
              type="text"
              required
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setArchiveTargetRule(null)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-3.5 py-2 rounded-lg bg-[#6E1423] text-white font-semibold cursor-pointer disabled:opacity-60"
            >
              تأكيد الأرشفة
            </button>
          </div>
        </form>
      </UnifiedModal>
    </div>
  );
};
