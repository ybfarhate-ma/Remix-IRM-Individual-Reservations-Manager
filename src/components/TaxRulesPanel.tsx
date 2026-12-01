import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  History,
  Info,
  Plus,
  Power,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  CurrencyCode,
  TaxAndFeeApplicableScope,
  TaxAndFeeBeneficiaryClassification,
  TaxAndFeeCalculationBase,
  TaxAndFeeCalculationMethod,
  TaxAndFeeKind,
  TaxAndFeeRule,
  TaxGovernanceUserCapabilities,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { formatDate, formatDateTime, formatMoney } from '../utils/formatDate';
import { EmptyState, FeedbackBanner, UnifiedModal, toastBus } from '../utils/irmUiHelpers';

interface TaxRulesPanelProps {
  snapshot: IrmDatabaseSnapshot;
  capabilities: TaxGovernanceUserCapabilities;
}

const KIND_LABELS: Record<TaxAndFeeKind, string> = {
  TAX: 'ضريبة',
  FEE: 'رسم / بدل',
};

const METHOD_LABELS: Record<TaxAndFeeCalculationMethod, string> = {
  PERCENTAGE: 'نسبة مئوية (%)',
  FIXED: 'مبلغ مقطوع للحجز',
  PER_NIGHT: 'لكل ليلة',
  PER_ROOM_NIGHT: 'لكل غرفة × ليلة',
  PER_PERSON_NIGHT: 'لكل شخص × ليلة',
  PER_ROOM: 'لكل غرفة',
  PER_PERSON: 'لكل شخص',
};

const BENEFICIARY_LABELS: Record<TaxAndFeeBeneficiaryClassification, string> = {
  GOVERNMENT_PASS_THROUGH: 'عابرة للحكومة (جهة حكومية)',
  SUPPLIER_PASS_THROUGH: 'عابرة للمورد / الفندق',
  BROKER_REVENUE: 'إيراد خدمة للوسيط',
  OTHER_PASS_THROUGH: 'عابرة لجهة أخرى',
};

const BASE_LABELS: Record<TaxAndFeeCalculationBase, string> = {
  NET_BASE: 'الصافي التجاري (بعد الخصم)',
  PREVIOUS_SUBTOTAL_INCLUDING_PRIOR_RULES: 'التراكمي شاملة القواعد السابقة',
  ROOM_SUBTOTAL: 'إجمالي الغرف قبل الإضافات والخصم',
  NET_AFTER_DISCOUNT: 'صافي الإقامة بعد الخصم',
};

const SCOPE_LABELS: Record<TaxAndFeeApplicableScope, string> = {
  BOTH: 'البيع والتوريد معاً',
  SELL: 'فواتير وعروض البيع فقط',
  SUPPLY: 'فواتير وتكاليف الموردين فقط',
};

export const TaxRulesPanel: React.FC<TaxRulesPanelProps> = ({ snapshot, capabilities }) => {
  const rules = snapshot.taxAndFeeRules ?? [];
  const ruleAudits = useMemo(
    () =>
      (snapshot.auditLogs ?? [])
        .filter((a) => a.entityName === 'TaxAndFeeRule')
        .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
        .slice(0, 25),
    [snapshot.auditLogs]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Modal state for Create / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<TaxAndFeeRule | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Form fields
  const [code, setCode] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [kind, setKind] = useState<TaxAndFeeKind>('TAX');
  const [calculationMethod, setCalculationMethod] = useState<TaxAndFeeCalculationMethod>('PERCENTAGE');
  const [ratePercent, setRatePercent] = useState<string>('15');
  const [fixedAmount, setFixedAmount] = useState<string>('0');
  const [currency, setCurrency] = useState<CurrencyCode>('SAR');
  const [calculationBase, setCalculationBase] = useState<TaxAndFeeCalculationBase>('NET_BASE');
  const [applyOrder, setApplyOrder] = useState<string>('1');
  const [applyOnPreviousRules, setApplyOnPreviousRules] = useState(false);
  const [inclusive, setInclusive] = useState(false);
  const [beneficiaryClassification, setBeneficiaryClassification] =
    useState<TaxAndFeeBeneficiaryClassification>('GOVERNMENT_PASS_THROUGH');
  const [applicableScope, setApplicableScope] = useState<TaxAndFeeApplicableScope>('SELL');
  const [outputTaxLiability, setOutputTaxLiability] = useState(true);
  const [allowDiscountReduction, setAllowDiscountReduction] = useState(true);
  const [refundableOnCancellation, setRefundableOnCancellation] = useState(true);
  const [taxableOnPenalty, setTaxableOnPenalty] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [effectiveFrom, setEffectiveFrom] = useState('');
  const [effectiveTo, setEffectiveTo] = useState('');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');

  // Toggle confirmation modal
  const [toggleTarget, setToggleTarget] = useState<TaxAndFeeRule | null>(null);
  const [toggleReason, setToggleReason] = useState('');
  const [isToggling, setIsToggling] = useState(false);

  const filteredRules = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rules
      .filter((r) => {
        if (currencyFilter !== 'ALL' && r.currency !== currencyFilter) return false;
        if (statusFilter === 'ACTIVE' && !r.isActive) return false;
        if (statusFilter === 'INACTIVE' && r.isActive) return false;
        if (!q) return true;
        return (
          r.code.toLowerCase().includes(q) ||
          r.nameAr.toLowerCase().includes(q) ||
          (r.nameEn ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.applyOrder - b.applyOrder || a.code.localeCompare(b.code));
  }, [rules, searchQuery, currencyFilter, statusFilter]);

  const openCreateModal = () => {
    setEditingRule(null);
    setCode('');
    setNameAr('');
    setNameEn('');
    setKind('TAX');
    setCalculationMethod('PERCENTAGE');
    setRatePercent('15');
    setFixedAmount('0');
    setCurrency('SAR');
    setCalculationBase('NET_BASE');
    setApplyOrder(String(rules.length + 1));
    setApplyOnPreviousRules(false);
    setInclusive(false);
    setBeneficiaryClassification('GOVERNMENT_PASS_THROUGH');
    setApplicableScope('SELL');
    setOutputTaxLiability(true);
    setAllowDiscountReduction(true);
    setRefundableOnCancellation(true);
    setTaxableOnPenalty(false);
    setIsActive(true);
    setEffectiveFrom('');
    setEffectiveTo('');
    setNotes('');
    setReason('');
    setIsFormOpen(true);
  };

  const openEditModal = (rule: TaxAndFeeRule) => {
    setEditingRule(rule);
    setCode(rule.code);
    setNameAr(rule.nameAr);
    setNameEn(rule.nameEn ?? '');
    setKind(rule.kind);
    setCalculationMethod(rule.calculationMethod);
    setRatePercent(rule.ratePercent != null ? String(rule.ratePercent) : '0');
    setFixedAmount(rule.fixedAmount != null ? String(rule.fixedAmount) : '0');
    setCurrency(rule.currency);
    setCalculationBase(rule.calculationBase);
    setApplyOrder(String(rule.applyOrder ?? 1));
    setApplyOnPreviousRules(Boolean(rule.applyOnPreviousRules));
    setInclusive(Boolean(rule.inclusive));
    setBeneficiaryClassification(rule.beneficiaryClassification);
    setApplicableScope(rule.applicableScope ?? 'BOTH');
    setOutputTaxLiability(rule.outputTaxLiability ?? false);
    setAllowDiscountReduction(rule.allowDiscountReduction ?? true);
    setRefundableOnCancellation(rule.refundableOnCancellation ?? true);
    setTaxableOnPenalty(rule.taxableOnPenalty ?? false);
    setIsActive(rule.isActive);
    setEffectiveFrom(rule.effectiveFrom ?? '');
    setEffectiveTo(rule.effectiveTo ?? '');
    setNotes(rule.notes ?? '');
    setReason('');
    setIsFormOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!code.trim() || !nameAr.trim()) {
      setFeedback({ tone: 'error', message: 'يرجى إدخال رمز القاعدة والاسم بالعربية.' });
      return;
    }
    setIsSaving(true);
    try {
      const res = await irmRepository.upsertTaxAndFeeRule({
        id: editingRule?.id,
        code: code.trim(),
        nameAr: nameAr.trim(),
        nameEn: nameEn.trim() || undefined,
        kind,
        calculationMethod,
        beneficiaryClassification,
        calculationBase,
        inclusive,
        ratePercent: calculationMethod === 'PERCENTAGE' ? Number(ratePercent) || 0 : 0,
        fixedAmount: calculationMethod === 'PERCENTAGE' ? 0 : Number(fixedAmount) || 0,
        currency,
        applyOrder: Math.max(1, Number(applyOrder) || 1),
        applyOnPreviousRules,
        applicableScope,
        outputTaxLiability,
        allowDiscountReduction,
        refundableOnCancellation,
        taxableOnPenalty,
        isActive,
        effectiveFrom: effectiveFrom.trim() || null,
        effectiveTo: effectiveTo.trim() || null,
        notes: notes.trim() || undefined,
        reason: reason.trim() || undefined,
        expectedVersion: editingRule?.version,
      });

      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }

      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsFormOpen(false);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmToggle = async () => {
    if (!toggleTarget) return;
    setIsToggling(true);
    try {
      const res = await irmRepository.toggleTaxAndFeeRuleStatus({
        ruleId: toggleTarget.id,
        isActive: !toggleTarget.isActive,
        reason: toggleReason.trim() || undefined,
        expectedVersion: toggleTarget.version,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setToggleTarget(null);
      setToggleReason('');
    } finally {
      setIsToggling(false);
    }
  };

  return (
    <div className="space-y-4" data-testid="tax-rules-panel">
      {/* Operational Snapshot Immutability Notice */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#0F1D3A] mt-0.5 shrink-0" />
        <div className="text-xs text-slate-700 leading-relaxed">
          <span className="font-bold text-[#0F1D3A]">سياسة اللقطة التاريخية الثابتة (Immutable Historical Snapshots): </span>
          تُطبق التعديلات أو تعطيل القواعد على الحجوزات والفواتير وعروض الأسعار الجديدة فقط. تبقى كافة الحجوزات والفواتير المعتمدة تاريخياً محتفظة بقيم ولقطات الضرائب المطبقة وقت إنشائها.
        </div>
      </div>

      {!capabilities.canManageTaxRules && (
        <div
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center gap-2 text-xs text-amber-900"
          data-testid="tax-rules-rbac-readonly"
        >
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
          <span>وضع القراءة فقط: لا يملك المستخدم الحالي صلاحية إدارة قواعد الضرائب والرسوم (`TAX_RULES_MANAGE`).</span>
        </div>
      )}

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Filters & Action Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث بالرمز أو اسم الضريبة/الرسم..."
              data-testid="tax-rules-search-input"
              className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:border-[#0F1D3A]"
            />
          </div>

          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as 'ALL' | CurrencyCode)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
            data-testid="tax-rules-currency-filter"
          >
            <option value="ALL">كل العملات (SAR / MAD)</option>
            <option value="SAR">الريال السعودي (SAR)</option>
            <option value="MAD">الدرهم المغربي (MAD)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
            data-testid="tax-rules-status-filter"
          >
            <option value="ALL">كل الحالات</option>
            <option value="ACTIVE">المفعّلة فقط</option>
            <option value="INACTIVE">المعطّلة فقط</option>
          </select>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          disabled={!capabilities.canManageTaxRules}
          data-testid="tax-rule-create-btn"
          className="px-4 py-2 rounded-xl bg-[#0F1D3A] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>إضافة قاعدة ضريبة / رسم</span>
        </button>
      </div>

      {/* Rules Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#6E1423]" />
            <span>دليل القواعد والرسوم الضريبية المهيأة ({filteredRules.length})</span>
          </h3>
          <span className="text-[11px] text-slate-500">
            بدون نسب تشريعية مفروضة مسبقاً — قابلة للتخصيص بالكامل حسب الدولة والعملة
          </span>
        </div>

        {filteredRules.length === 0 ? (
          <EmptyState
            title="لا توجد قواعد ضرائب أو رسوم مطابقة"
            description="أضف قواعد الضرائب (مثل VAT / TVA أو رسوم الإقامة البلدية أو رسوم الوساطة) ليتم احتسابها آلياً عبر محرك الضرائب الموحد."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2.5 px-3">الترتيب / الرمز</th>
                  <th className="py-2.5 px-3">الاسم والنوع</th>
                  <th className="py-2.5 px-3">طريقة الحساب والقيمة</th>
                  <th className="py-2.5 px-3">العملة والأساس</th>
                  <th className="py-2.5 px-3">الشمولية والتصنيف</th>
                  <th className="py-2.5 px-3">سلوك الإلغاء/الخصم</th>
                  <th className="py-2.5 px-3">الصلاحية والحالة</th>
                  <th className="py-2.5 px-3 text-left">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-slate-50/70" data-testid={`tax-rule-row-${rule.code}`}>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-mono font-bold text-[#0F1D3A]">#{rule.applyOrder} — {rule.code}</div>
                      <div className="text-[11px] text-slate-500 font-mono">v{rule.version ?? 1}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-bold text-slate-900">{rule.nameAr}</div>
                      {rule.nameEn && <div className="text-[11px] text-slate-500" dir="ltr">{rule.nameEn}</div>}
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        {KIND_LABELS[rule.kind]} • {SCOPE_LABELS[rule.applicableScope ?? 'BOTH']}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-semibold text-slate-800">{METHOD_LABELS[rule.calculationMethod]}</div>
                      <div className="font-mono font-bold text-[#6E1423] tabular-nums mt-0.5">
                        {rule.calculationMethod === 'PERCENTAGE'
                          ? `${Number(rule.ratePercent ?? 0).toFixed(2)}%`
                          : formatMoney(rule.fixedAmount ?? 0, rule.currency)}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-mono font-bold text-slate-800">{rule.currency}</div>
                      <div className="text-[11px] text-slate-600">{BASE_LABELS[rule.calculationBase]}</div>
                      {rule.applyOnPreviousRules && (
                        <div className="text-[11px] text-indigo-700 font-semibold">مركّب على القواعد السابقة</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-semibold text-slate-800">
                        {rule.inclusive ? 'مشمول بالسعر (استخراج عكسي)' : 'مضاف فوق السعر (حصري)'}
                      </div>
                      <div className="text-[11px] text-slate-600">{BENEFICIARY_LABELS[rule.beneficiaryClassification]}</div>
                      {rule.outputTaxLiability && (
                        <div className="text-[11px] text-emerald-700 font-semibold">ينشئ التزام مخرجات</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top text-[11px] text-slate-600 space-y-0.5">
                      <div>يتأثر بالخصم: {rule.allowDiscountReduction !== false ? 'نعم' : 'لا'}</div>
                      <div>قابل للاسترداد بالإلغاء: {rule.refundableOnCancellation !== false ? 'نعم' : 'لا'}</div>
                      <div>ضريبة على الغرامة: {rule.taxableOnPenalty ? 'نعم' : 'لا'}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className={`font-bold ${rule.isActive ? 'text-[#0D684E]' : 'text-slate-500'}`}>
                        {rule.isActive ? 'مفعّلة' : 'معطّلة'}
                      </div>
                      {(rule.effectiveFrom || rule.effectiveTo) && (
                        <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                          {rule.effectiveFrom ? formatDate(rule.effectiveFrom) : '—'} ←{' '}
                          {rule.effectiveTo ? formatDate(rule.effectiveTo) : 'مفتوح'}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top text-left whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditModal(rule)}
                          disabled={!capabilities.canManageTaxRules}
                          data-testid={`tax-rule-edit-${rule.code}`}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 disabled:opacity-40 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setToggleTarget(rule);
                            setToggleReason('');
                          }}
                          disabled={!capabilities.canManageTaxRules}
                          data-testid={`tax-rule-toggle-${rule.code}`}
                          className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold flex items-center gap-1 cursor-pointer disabled:opacity-40 ${
                            rule.isActive
                              ? 'border-amber-200 text-amber-800 hover:bg-amber-50'
                              : 'border-emerald-200 text-[#0D684E] hover:bg-emerald-50'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{rule.isActive ? 'تعطيل' : 'تفعيل'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Audit Log Trail for Tax Rules */}
      {ruleAudits.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h4 className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5 mb-2.5">
            <History className="w-4 h-4 text-slate-500" />
            <span>سجل التدقيق التاريخي لتعديلات القواعد الضريبية (Audit Trail)</span>
          </h4>
          <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
            {ruleAudits.map((log) => (
              <div
                key={log.id}
                className="flex flex-wrap items-center justify-between gap-2 py-1.5 px-2.5 rounded-lg bg-slate-50 border border-slate-100"
              >
                <div className="text-slate-800">
                  <span className="font-bold">{log.userName}</span> —{' '}
                  <span className="font-mono text-[11px] text-slate-600">{log.actionType}</span>:{' '}
                  <span>{log.newValue}</span>
                  {log.reason && <span className="text-slate-500"> ({log.reason})</span>}
                </div>
                <span className="font-mono text-[11px] text-slate-500">{formatDateTime(log.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Upsert Modal */}
      <UnifiedModal
        open={isFormOpen}
        onClose={() => !isSaving && setIsFormOpen(false)}
        title={editingRule ? `تعديل قاعدة ضريبية (${editingRule.code})` : 'إنشاء قاعدة ضريبة أو رسم جديد'}
        maxWidth="3xl"
      >
        <form onSubmit={handleSaveRule} className="space-y-4 text-xs" data-testid="tax-rule-form">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">الرمز الفريد (Code) *</label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="مثال: VAT_SAR_15"
                data-testid="tax-rule-code-input"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الاسم بالعربية *</label>
              <input
                type="text"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                placeholder="مثال: ضريبة القيمة المضافة 15%"
                data-testid="tax-rule-name-ar-input"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الاسم باللاتينية (اختياري)</label>
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                placeholder="VAT 15% / Taxe de séjour"
                dir="ltr"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">النوع</label>
              <select
                value={kind}
                onChange={(e) => setKind(e.target.value as TaxAndFeeKind)}
                data-testid="tax-rule-kind-select"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="TAX">ضريبة (TAX)</option>
                <option value="FEE">رسم (FEE)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">طريقة الحساب</label>
              <select
                value={calculationMethod}
                onChange={(e) => setCalculationMethod(e.target.value as TaxAndFeeCalculationMethod)}
                data-testid="tax-rule-method-select"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {Object.entries(METHOD_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            {calculationMethod === 'PERCENTAGE' ? (
              <div>
                <label className="block font-bold text-slate-700 mb-1">النسبة (%)</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="100"
                  value={ratePercent}
                  onChange={(e) => setRatePercent(e.target.value)}
                  data-testid="tax-rule-rate-input"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                />
              </div>
            ) : (
              <div>
                <label className="block font-bold text-slate-700 mb-1">المبلغ الثابت</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={fixedAmount}
                  onChange={(e) => setFixedAmount(e.target.value)}
                  data-testid="tax-rule-fixed-input"
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                />
              </div>
            )}
            <div>
              <label className="block font-bold text-slate-700 mb-1">العملة (فصل صارم)</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                data-testid="tax-rule-currency-select"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono"
              >
                <option value="SAR">SAR — ريال سعودي</option>
                <option value="MAD">MAD — درهم مغربي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">أساس الحساب</label>
              <select
                value={calculationBase}
                onChange={(e) => setCalculationBase(e.target.value as TaxAndFeeCalculationBase)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {Object.entries(BASE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تصنيف المستفيد</label>
              <select
                value={beneficiaryClassification}
                onChange={(e) =>
                  setBeneficiaryClassification(e.target.value as TaxAndFeeBeneficiaryClassification)
                }
                data-testid="tax-rule-beneficiary-select"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {Object.entries(BENEFICIARY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">النطاق التشغيلي</label>
              <select
                value={applicableScope}
                onChange={(e) => setApplicableScope(e.target.value as TaxAndFeeApplicableScope)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {Object.entries(SCOPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ترتيب التطبيق</label>
              <input
                type="number"
                min="1"
                value={applyOrder}
                onChange={(e) => setApplyOrder(e.target.value)}
                data-testid="tax-rule-order-input"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاريخ السريان من (اختياري)</label>
              <input
                type="date"
                value={effectiveFrom}
                onChange={(e) => setEffectiveFrom(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاريخ السريان إلى (اختياري)</label>
              <input
                type="date"
                value={effectiveTo}
                onChange={(e) => setEffectiveTo(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
              />
            </div>
          </div>

          {/* Behavioral Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={inclusive}
                onChange={(e) => setInclusive(e.target.checked)}
                data-testid="tax-rule-inclusive-checkbox"
              />
              <span>مضمنة في السعر (استخراج عكسي)</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={applyOnPreviousRules}
                onChange={(e) => setApplyOnPreviousRules(e.target.checked)}
              />
              <span>ضريبة مركّبة على قواعد سابقة</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={outputTaxLiability}
                onChange={(e) => setOutputTaxLiability(e.target.checked)}
              />
              <span>التزام ضريبة مخرجات</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={allowDiscountReduction}
                onChange={(e) => setAllowDiscountReduction(e.target.checked)}
              />
              <span>تتأثر بالخصم التجاري</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={refundableOnCancellation}
                onChange={(e) => setRefundableOnCancellation(e.target.checked)}
              />
              <span>تسترد عند الإلغاء الكامل</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={taxableOnPenalty}
                onChange={(e) => setTaxableOnPenalty(e.target.checked)}
              />
              <span>تُفرض ضريبة على غرامة الإلغاء</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
              />
              <span className="font-bold text-[#0D684E]">قاعدة نشطة ومتاحة للاختيار</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب الإنشاء / التعديل للتدقيق</label>
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="مثال: اعتماد قاعدة ضريبة جديدة للحجوزات المستقبلية"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ملاحظات داخلية</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setIsFormOpen(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSaving}
              data-testid="tax-rule-submit-btn"
              className="px-5 py-2 rounded-xl bg-[#0F1D3A] hover:bg-slate-800 text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSaving ? 'جاري الحفظ...' : editingRule ? 'حفظ التعديلات' : 'اعتماد القاعدة'}</span>
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Toggle Status Confirmation Modal */}
      <UnifiedModal
        open={Boolean(toggleTarget)}
        onClose={() => !isToggling && setToggleTarget(null)}
        title={toggleTarget?.isActive ? 'تأكيد تعطيل قاعدة ضريبية' : 'تأكيد تفعيل قاعدة ضريبية'}
        maxWidth="md"
      >
        {toggleTarget && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-700">
              أنت على وشك {toggleTarget.isActive ? 'تعطيل' : 'تفعيل'} القاعدة{' '}
              <span className="font-bold text-[#0F1D3A]">{toggleTarget.nameAr}</span> ({toggleTarget.code}). لن تتأثر الفواتير والحجوزات المسجلة مسبقاً.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب تغيير الحالة (للتدقيق)</label>
              <input
                type="text"
                value={toggleReason}
                onChange={(e) => setToggleReason(e.target.value)}
                placeholder="اختياري — يُسجل في سجل التدقيق"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setToggleTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                disabled={isToggling}
                onClick={handleConfirmToggle}
                className="px-4 py-2 rounded-xl bg-[#6E1423] text-white font-bold cursor-pointer disabled:opacity-50"
              >
                {isToggling ? 'جاري التنفيذ...' : 'تأكيد التنفيذ'}
              </button>
            </div>
          </div>
        )}
      </UnifiedModal>
    </div>
  );
};
