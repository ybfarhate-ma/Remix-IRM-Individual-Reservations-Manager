import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarRange,
  Eye,
  Info,
  Lock,
  Plus,
  RotateCcw,
  ShieldAlert,
  Unlock,
} from 'lucide-react';
import type {
  CurrencyCode,
  TaxGovernanceUserCapabilities,
  TaxPeriodRecord,
  TaxPeriodSummarySnapshot,
  WithholdingTaxBearerParty,
  WithholdingTaxCalculationBase,
  WithholdingTaxCalculationMode,
  WithholdingTaxRecord,
  WithholdingTaxSourceType,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { formatDate, formatDateTime, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import { EmptyState, FeedbackBanner, UnifiedModal, toastBus } from '../utils/irmUiHelpers';

interface TaxWithholdingAndPeriodsPanelProps {
  snapshot: IrmDatabaseSnapshot;
  capabilities: TaxGovernanceUserCapabilities;
}

const SOURCE_LABELS: Record<WithholdingTaxSourceType, string> = {
  SUPPLIER_INVOICE: 'فاتورة مورد',
  COMMISSION_PAYOUT: 'صرف عمولة شريك',
  COMMERCIAL_ADJUSTMENT: 'تسوية تجارية',
  MANUAL: 'مرجع يدوي موثق',
};

const BEARER_LABELS: Record<WithholdingTaxBearerParty, string> = {
  SUPPLIER: 'يتحملها المورد',
  BROKER: 'يتحملها الوسيط',
  CUSTOMER: 'يتحملها العميل',
  COMMISSION_BENEFICIARY: 'يتحملها مستفيد العمولة',
};

const PERIOD_STATUS_LABELS: Record<TaxPeriodRecord['status'], string> = {
  OPEN: 'مفتوحة',
  LOCKED: 'مقفلة',
  REOPENED: 'أُعيد فتحها',
};

export const TaxWithholdingAndPeriodsPanel: React.FC<TaxWithholdingAndPeriodsPanelProps> = ({
  snapshot,
  capabilities,
}) => {
  const configs = snapshot.withholdingTaxConfigs ?? [];
  const records = snapshot.withholdingTaxRecords ?? [];
  const periods = snapshot.taxPeriods ?? [];
  const overrideLogs = useMemo(
    () =>
      (snapshot.auditLogs ?? [])
        .filter((l) => l.reason?.includes('OVERRIDE') || l.newValue?.includes('periodOverride') || l.entityName === 'TaxPeriod')
        .sort((a, b) => (a.timestamp < b.timestamp ? 1 : -1))
        .slice(0, 20),
    [snapshot.auditLogs]
  );

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Withholding Config Modal
  const [isCfgModalOpen, setIsCfgModalOpen] = useState(false);
  const [cfgCode, setCfgCode] = useState('');
  const [cfgNameAr, setCfgNameAr] = useState('');
  const [cfgEnabled, setCfgEnabled] = useState(true);
  const [cfgCurrency, setCfgCurrency] = useState<CurrencyCode>('SAR');
  const [cfgMode, setCfgMode] = useState<WithholdingTaxCalculationMode>('PERCENTAGE');
  const [cfgRate, setCfgRate] = useState('0');
  const [cfgFixed, setCfgFixed] = useState('0');
  const [cfgBase, setCfgBase] = useState<WithholdingTaxCalculationBase>('NET_EXCLUDING_TAX');
  const [cfgBearer, setCfgBearer] = useState<WithholdingTaxBearerParty>('SUPPLIER');
  const [cfgAuthority, setCfgAuthority] = useState('');
  const [cfgAutoLiability, setCfgAutoLiability] = useState(true);
  const [isSavingCfg, setIsSavingCfg] = useState(false);

  // Record Withholding Modal
  const [isRecWhtOpen, setIsRecWhtOpen] = useState(false);
  const [recConfigId, setRecConfigId] = useState('');
  const [recSourceType, setRecSourceType] = useState<WithholdingTaxSourceType>('SUPPLIER_INVOICE');
  const [recSourceId, setRecSourceId] = useState('');
  const [recSourceRef, setRecSourceRef] = useState('');
  const [recCurrency, setRecCurrency] = useState<CurrencyCode>('SAR');
  const [recDate, setRecDate] = useState(getCurrentLocalIsoDate());
  const [recGross, setRecGross] = useState('');
  const [recNet, setRecNet] = useState('');
  const [recBeneficiaryName, setRecBeneficiaryName] = useState('');
  const [recReason, setRecReason] = useState('');
  const [isSavingRecWht, setIsSavingRecWht] = useState(false);

  // Reverse Withholding Modal
  const [revWhtTarget, setRevWhtTarget] = useState<WithholdingTaxRecord | null>(null);
  const [revWhtReason, setRevWhtReason] = useState('');
  const [isReversingWht, setIsReversingWht] = useState(false);

  // Tax Period Create Modal
  const [isPeriodOpen, setIsPeriodOpen] = useState(false);
  const [pCode, setPCode] = useState('');
  const [pLabelAr, setPLabelAr] = useState('');
  const [pStart, setPStart] = useState(getCurrentLocalIsoDate());
  const [pEnd, setPEnd] = useState(getCurrentLocalIsoDate());
  const [pScope, setPScope] = useState<'BOTH' | CurrencyCode>('BOTH');
  const [pNotes, setPNotes] = useState('');
  const [isSavingPeriod, setIsSavingPeriod] = useState(false);

  // Period Preview / Lock / Reopen Modals
  const [previewData, setPreviewData] = useState<TaxPeriodSummarySnapshot | null>(null);
  const [lockTarget, setLockTarget] = useState<TaxPeriodRecord | null>(null);
  const [lockReason, setLockReason] = useState('');
  const [reopenTarget, setReopenTarget] = useState<TaxPeriodRecord | null>(null);
  const [reopenReason, setReopenReason] = useState('');
  const [isPeriodActioning, setIsPeriodActioning] = useState(false);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfgCode.trim() || !cfgNameAr.trim() || !cfgAuthority.trim()) {
      setFeedback({ tone: 'error', message: 'يرجى إدخال الرمز والاسم والجهة المستلمة للاستقطاع.' });
      return;
    }
    setIsSavingCfg(true);
    try {
      const res = await irmRepository.upsertWithholdingTaxConfig({
        code: cfgCode.trim(),
        nameAr: cfgNameAr.trim(),
        enabled: cfgEnabled,
        currency: cfgCurrency,
        calculationMode: cfgMode,
        ratePercent: cfgMode === 'PERCENTAGE' ? Number(cfgRate) || 0 : 0,
        fixedAmount: cfgMode === 'FIXED' ? Number(cfgFixed) || 0 : 0,
        calculationBase: cfgBase,
        applicableSourceTypes: ['SUPPLIER_INVOICE', 'COMMISSION_PAYOUT', 'COMMERCIAL_ADJUSTMENT', 'MANUAL'],
        bearerParty: cfgBearer,
        authorityOrRecipientName: cfgAuthority.trim(),
        autoCreateTaxLiabilityEntry: cfgAutoLiability,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsCfgModalOpen(false);
    } finally {
      setIsSavingCfg(false);
    }
  };

  const handleRecordWhtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const gross = Number(recGross);
    if (!recConfigId || !recSourceRef.trim() || !recBeneficiaryName.trim() || !Number.isFinite(gross) || gross <= 0) {
      setFeedback({ tone: 'error', message: 'يرجى استكمال إعداد الاستقطاع والمصدر والمستفيد والمبلغ.' });
      return;
    }
    setIsSavingRecWht(true);
    try {
      const res = await irmRepository.recordWithholdingTax({
        configId: recConfigId,
        sourceType: recSourceType,
        sourceId: recSourceId.trim() || `SRC-${Date.now()}`,
        sourceReferenceNumber: recSourceRef.trim(),
        currency: recCurrency,
        effectiveDate: recDate,
        originalGrossAmount: gross,
        netExcludingTaxAmount: recNet.trim() ? Number(recNet) : gross,
        beneficiaryName: recBeneficiaryName.trim(),
        reason: recReason.trim(),
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsRecWhtOpen(false);
    } finally {
      setIsSavingRecWht(false);
    }
  };

  const handleReverseWhtSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revWhtTarget || !revWhtReason.trim()) return;
    setIsReversingWht(true);
    try {
      const res = await irmRepository.reverseWithholdingTax({
        withholdingId: revWhtTarget.id,
        reason: revWhtReason.trim(),
        expectedVersion: revWhtTarget.version,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setRevWhtTarget(null);
      setRevWhtReason('');
    } finally {
      setIsReversingWht(false);
    }
  };

  const handleCreatePeriod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pCode.trim() || !pLabelAr.trim()) return;
    setIsSavingPeriod(true);
    try {
      const res = await irmRepository.createTaxPeriod({
        periodCode: pCode.trim(),
        labelAr: pLabelAr.trim(),
        startDate: pStart,
        endDate: pEnd,
        currencyScope: pScope,
        notes: pNotes.trim() || undefined,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsPeriodOpen(false);
    } finally {
      setIsSavingPeriod(false);
    }
  };

  const handleLockConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lockTarget) return;
    setIsPeriodActioning(true);
    try {
      const res = await irmRepository.lockTaxPeriod({
        periodId: lockTarget.id,
        reason: lockReason.trim() || undefined,
        expectedVersion: lockTarget.version,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setLockTarget(null);
      setLockReason('');
    } finally {
      setIsPeriodActioning(false);
    }
  };

  const handleReopenConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reopenTarget || !reopenReason.trim()) return;
    setIsPeriodActioning(true);
    try {
      const res = await irmRepository.reopenTaxPeriod({
        periodId: reopenTarget.id,
        reason: reopenReason.trim(),
        expectedVersion: reopenTarget.version,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setReopenTarget(null);
      setReopenReason('');
    } finally {
      setIsPeriodActioning(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="tax-withholding-periods-panel">
      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Section 1: Withholding Tax (Disabled by Default — Zero Hardcoded Statutory Rates) */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A]">الاستقطاع الضريبي من المنبع (Withholding Tax)</h3>
            <p className="text-[11px] text-slate-600">
              معطّل افتراضياً ولا يحتوي على أي نسب قانونية مفروضة مسبقاً — يُفعّل صراحة فقط عند وجود حاجة تشغيلية موثقة.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCfgCode('');
                setCfgNameAr('');
                setCfgEnabled(true);
                setCfgCurrency('SAR');
                setCfgMode('PERCENTAGE');
                setCfgRate('0');
                setCfgFixed('0');
                setCfgBase('NET_EXCLUDING_TAX');
                setCfgBearer('SUPPLIER');
                setCfgAuthority('');
                setCfgAutoLiability(true);
                setIsCfgModalOpen(true);
              }}
              disabled={!capabilities.canManageWithholdingTax}
              className="px-3 py-2 rounded-xl border border-[#0F1D3A] text-[#0F1D3A] text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              إعداد قاعدة استقطاع
            </button>
            <button
              type="button"
              onClick={() => {
                const enabledCfg = configs.find((c) => c.enabled);
                setRecConfigId(enabledCfg?.id ?? '');
                setRecCurrency(enabledCfg?.currency ?? 'SAR');
                setRecSourceType('SUPPLIER_INVOICE');
                setRecSourceId('');
                setRecSourceRef('');
                setRecDate(getCurrentLocalIsoDate());
                setRecGross('');
                setRecNet('');
                setRecBeneficiaryName('');
                setRecReason('');
                setIsRecWhtOpen(true);
              }}
              disabled={!capabilities.canManageWithholdingTax || configs.filter((c) => c.enabled).length === 0}
              className="px-3.5 py-2 rounded-xl bg-[#0F1D3A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              <span>تسجيل استقطاع</span>
            </button>
          </div>
        </div>

        {configs.length === 0 ? (
          <div className="p-4 flex items-start gap-2.5 bg-slate-50 text-xs text-slate-700" data-testid="withholding-disabled-default-notice">
            <Info className="w-4 h-4 text-[#0F1D3A] shrink-0 mt-0.5" />
            <span>
              الاستقطاع من المنبع غير مفعّل حالياً (لا توجد قواعد استقطاع معرّفة). عند الحاجة فقط يمكن لمن لديه صلاحية <span className="font-mono">WITHHOLDING_TAX_MANAGE</span> تعريف قاعدة صريحة دون نسب مفروضة مسبقاً.
            </span>
          </div>
        ) : (
          <div className="p-3 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2 text-xs">
            {configs.map((cfg) => (
              <div key={cfg.id} className="px-3 py-1.5 rounded-xl bg-white border border-slate-200">
                <span className="font-mono font-bold text-[#0F1D3A]">{cfg.code}</span> — {cfg.nameAr}{' '}
                <span className="font-mono text-[#6E1423]">
                  ({cfg.calculationMode === 'PERCENTAGE' ? `${cfg.ratePercent}%` : formatMoney(cfg.fixedAmount, cfg.currency)})
                </span>{' '}
                • <span className={cfg.enabled ? 'text-[#0D684E] font-bold' : 'text-slate-500'}>{cfg.enabled ? 'مفعّل' : 'معطّل'}</span>
              </div>
            ))}
          </div>
        )}

        {records.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2.5 px-3">المرجع والتاريخ</th>
                  <th className="py-2.5 px-3">المصدر والمستفيد</th>
                  <th className="py-2.5 px-3">المبلغ المستقطع</th>
                  <th className="py-2.5 px-3">الصافي المستحق</th>
                  <th className="py-2.5 px-3">الحالة</th>
                  <th className="py-2.5 px-3 text-left">عكس</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {records.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold text-[#0F1D3A]">{rec.referenceNumber}</div>
                      <div className="font-mono text-[11px] text-slate-500">{formatDate(rec.effectiveDate)}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-800">{rec.beneficiaryName}</div>
                      <div className="text-[11px] text-slate-500">
                        {SOURCE_LABELS[rec.sourceType]} ({rec.sourceReferenceNumber}) • {BEARER_LABELS[rec.bearerParty]}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono font-bold tabular-nums text-[#6E1423]">
                      {formatMoney(rec.withheldAmount, rec.currency)}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-slate-800">
                      {formatMoney(rec.netPayableAmount, rec.currency)}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-800">{rec.status}</td>
                    <td className="py-2.5 px-3 text-left">
                      {rec.status === 'RECORDED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setRevWhtTarget(rec);
                            setRevWhtReason('');
                          }}
                          disabled={!capabilities.canReverseTaxLiability}
                          className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-800 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>عكس</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2: Tax Periods & Period Locking Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
              <CalendarRange className="w-4 h-4 text-[#6E1423]" />
              <span>الفترات الضريبية وضوابط الإقفال (Tax Periods & Locking)</span>
            </h3>
            <p className="text-[11px] text-slate-600">
              إقفال الفترة يمنع أي ترحيل ضريبي جديد ضمن نطاقها إلا بصلاحية تجاوز صريحة (<span className="font-mono">TAX_PERIOD_OVERRIDE_POST</span>) مسجلة بالتدقيق.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setPCode('');
              setPLabelAr('');
              setPStart(getCurrentLocalIsoDate());
              setPEnd(getCurrentLocalIsoDate());
              setPScope('BOTH');
              setPNotes('');
              setIsPeriodOpen(true);
            }}
            disabled={!capabilities.canLockTaxPeriod}
            data-testid="create-tax-period-btn"
            className="px-3.5 py-2 rounded-xl bg-[#0F1D3A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-4 h-4" />
            <span>إنشاء فترة ضريبية</span>
          </button>
        </div>

        {periods.length === 0 ? (
          <EmptyState
            title="لا توجد فترات ضريبية معرّفة"
            description="أنشئ فترة ضريبية (شهرية أو ربع سنوية) لمعاينة ملخصها المالي وإقفالها عند الجاهزية."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2.5 px-3">رمز الفترة والاسم</th>
                  <th className="py-2.5 px-3">النطاق الزمني</th>
                  <th className="py-2.5 px-3">نطاق العملة</th>
                  <th className="py-2.5 px-3">الحالة</th>
                  <th className="py-2.5 px-3">بيانات الإقفال / إعادة الفتح</th>
                  <th className="py-2.5 px-3 text-left">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {periods.map((period) => (
                  <tr
                    key={period.id}
                    className={period.status === 'LOCKED' ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}
                    data-testid={`tax-period-row-${period.periodCode}`}
                  >
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-mono font-bold text-[#0F1D3A]">{period.periodCode}</div>
                      <div className="font-semibold text-slate-800">{period.labelAr}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono text-slate-700">
                      {formatDate(period.startDate)} ← {formatDate(period.endDate)}
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono font-bold">
                      {period.currencyScope === 'BOTH' ? 'SAR & MAD' : period.currencyScope}
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <span
                        className={`inline-flex items-center gap-1 font-bold ${
                          period.status === 'LOCKED'
                            ? 'text-rose-700'
                            : period.status === 'REOPENED'
                              ? 'text-amber-700'
                              : 'text-[#0D684E]'
                        }`}
                      >
                        {period.status === 'LOCKED' ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                        <span>{PERIOD_STATUS_LABELS[period.status]}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-3 align-top text-[11px] text-slate-600">
                      {period.lockedAt && (
                        <div>
                          أُقفلت: {formatDateTime(period.lockedAt)} ({period.lockedBy})
                        </div>
                      )}
                      {period.reopenedAt && (
                        <div className="text-amber-800">
                          أُعيد فتحها: {formatDateTime(period.reopenedAt)} — {period.reopenReason}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top text-left whitespace-nowrap">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewData(irmRepository.previewTaxPeriodSummary(period.id))}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-100 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>معاينة</span>
                        </button>
                        {period.status !== 'LOCKED' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setLockTarget(period);
                              setLockReason('');
                            }}
                            disabled={!capabilities.canLockTaxPeriod}
                            data-testid={`lock-period-${period.periodCode}`}
                            className="px-2.5 py-1.5 rounded-lg bg-[#6E1423] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Lock className="w-3.5 h-3.5" />
                            <span>إقفال</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setReopenTarget(period);
                              setReopenReason('');
                            }}
                            disabled={!capabilities.canReopenTaxPeriod}
                            data-testid={`reopen-period-${period.periodCode}`}
                            className="px-2.5 py-1.5 rounded-lg border border-amber-300 text-amber-900 hover:bg-amber-50 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                          >
                            <Unlock className="w-3.5 h-3.5" />
                            <span>إعادة فتح</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Period Override & Lock Audit Log */}
      {overrideLogs.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <h4 className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5 mb-2">
            <ShieldAlert className="w-4 h-4 text-amber-700" />
            <span>سجل عمليات الفترات الضريبية وتجاوزات الإقفال (Period Lock & Override Audit)</span>
          </h4>
          <div className="space-y-1.5 max-h-44 overflow-y-auto text-xs">
            {overrideLogs.map((log) => (
              <div key={log.id} className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                <div>
                  <span className="font-bold">{log.userName}</span> — {log.newValue}
                  {log.reason && <span className="text-slate-600"> ({log.reason})</span>}
                </div>
                <span className="font-mono text-[11px] text-slate-500">{formatDateTime(log.timestamp)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Withholding Config Modal */}
      <UnifiedModal
        open={isCfgModalOpen}
        onClose={() => !isSavingCfg && setIsCfgModalOpen(false)}
        title="ضبط قاعدة الاستقطاع الضريبي من المنبع"
        maxWidth="lg"
      >
        <form onSubmit={handleSaveConfig} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">الرمز *</label>
              <input type="text" value={cfgCode} onChange={(e) => setCfgCode(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الاسم بالعربية *</label>
              <input type="text" value={cfgNameAr} onChange={(e) => setCfgNameAr(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">العملة</label>
              <select value={cfgCurrency} onChange={(e) => setCfgCurrency(e.target.value as CurrencyCode)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono">
                <option value="SAR">SAR</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">الطريقة</label>
              <select value={cfgMode} onChange={(e) => setCfgMode(e.target.value as WithholdingTaxCalculationMode)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="PERCENTAGE">نسبة (%)</option>
                <option value="FIXED">مبلغ ثابت</option>
              </select>
            </div>
            {cfgMode === 'PERCENTAGE' ? (
              <div>
                <label className="block font-bold text-slate-700 mb-1">النسبة المحددة (%)</label>
                <input type="number" step="0.01" min="0" value={cfgRate} onChange={(e) => setCfgRate(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
              </div>
            ) : (
              <div>
                <label className="block font-bold text-slate-700 mb-1">المبلغ المقطوع</label>
                <input type="number" step="0.01" min="0" value={cfgFixed} onChange={(e) => setCfgFixed(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
              </div>
            )}
            <div>
              <label className="block font-bold text-slate-700 mb-1">أساس الاحتساب</label>
              <select value={cfgBase} onChange={(e) => setCfgBase(e.target.value as WithholdingTaxCalculationBase)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                <option value="NET_EXCLUDING_TAX">الصافي دون ضريبة</option>
                <option value="GROSS_INCLUDING_TAX">الإجمالي شاملاً الضريبة</option>
                <option value="COMMISSION_AMOUNT">مبلغ العمولة</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الطرف المتحمل للعبء</label>
              <select value={cfgBearer} onChange={(e) => setCfgBearer(e.target.value as WithholdingTaxBearerParty)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                {Object.entries(BEARER_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">الجهة المستلمة للتوريد *</label>
              <input type="text" value={cfgAuthority} onChange={(e) => setCfgAuthority(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex items-end gap-4 pb-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={cfgEnabled} onChange={(e) => setCfgEnabled(e.target.checked)} />
                <span>تفعيل القاعدة</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={cfgAutoLiability} onChange={(e) => setCfgAutoLiability(e.target.checked)} />
                <span>إنشاء التزام ضريبي آلياً</span>
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsCfgModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">إلغاء</button>
            <button type="submit" disabled={isSavingCfg} className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold cursor-pointer disabled:opacity-50">حفظ الإعداد</button>
          </div>
        </form>
      </UnifiedModal>

      {/* Record Withholding Modal */}
      <UnifiedModal
        open={isRecWhtOpen}
        onClose={() => !isSavingRecWht && setIsRecWhtOpen(false)}
        title="تسجيل استقطاع ضريبي من المنبع"
        maxWidth="lg"
      >
        <form onSubmit={handleRecordWhtSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">قاعدة الاستقطاع *</label>
              <select
                value={recConfigId}
                onChange={(e) => {
                  const cfg = configs.find((c) => c.id === e.target.value);
                  setRecConfigId(e.target.value);
                  if (cfg) setRecCurrency(cfg.currency);
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                {configs.filter((c) => c.enabled).map((c) => (
                  <option key={c.id} value={c.id}>{c.nameAr} ({c.currency})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع المصدر</label>
              <select value={recSourceType} onChange={(e) => setRecSourceType(e.target.value as WithholdingTaxSourceType)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white">
                {Object.entries(SOURCE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">مرجع المستند المصدر *</label>
              <input type="text" value={recSourceRef} onChange={(e) => setRecSourceRef(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">المستفيد *</label>
              <input type="text" value={recBeneficiaryName} onChange={(e) => setRecBeneficiaryName(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">إجمالي المبلغ *</label>
              <input type="number" step="0.01" min="0.01" value={recGross} onChange={(e) => setRecGross(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الصافي دون ضريبة</label>
              <input type="number" step="0.01" min="0" value={recNet} onChange={(e) => setRecNet(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">التاريخ</label>
              <input type="date" value={recDate} onChange={(e) => setRecDate(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">سبب الاستقطاع الموثق *</label>
            <input type="text" value={recReason} onChange={(e) => setRecReason(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsRecWhtOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">إلغاء</button>
            <button type="submit" disabled={isSavingRecWht} className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold cursor-pointer disabled:opacity-50">تسجيل الاستقطاع</button>
          </div>
        </form>
      </UnifiedModal>

      {/* Reverse Withholding Modal */}
      <UnifiedModal
        open={Boolean(revWhtTarget)}
        onClose={() => !isReversingWht && setRevWhtTarget(null)}
        title="عكس سجل استقطاع ضريبي"
        maxWidth="md"
      >
        {revWhtTarget && (
          <form onSubmit={handleReverseWhtSubmit} className="space-y-4 text-xs">
            <p className="text-slate-700">
              عكس السجل <span className="font-mono font-bold">{revWhtTarget.referenceNumber}</span> بمبلغ{' '}
              <span className="font-mono font-bold">{formatMoney(revWhtTarget.withheldAmount, revWhtTarget.currency)}</span>.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب العكس الإلزامي *</label>
              <input type="text" value={revWhtReason} onChange={(e) => setRevWhtReason(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setRevWhtTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">إلغاء</button>
              <button type="submit" disabled={isReversingWht} className="px-4 py-2 rounded-xl bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50">تأكيد العكس</button>
            </div>
          </form>
        )}
      </UnifiedModal>

      {/* Create Tax Period Modal */}
      <UnifiedModal
        open={isPeriodOpen}
        onClose={() => !isSavingPeriod && setIsPeriodOpen(false)}
        title="إنشاء فترة ضريبية جديدة"
        maxWidth="md"
      >
        <form onSubmit={handleCreatePeriod} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">رمز الفترة *</label>
              <input type="text" value={pCode} onChange={(e) => setPCode(e.target.value)} placeholder="2026-Q4" required className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الاسم بالعربية *</label>
              <input type="text" value={pLabelAr} onChange={(e) => setPLabelAr(e.target.value)} placeholder="الربع الرابع 2026" required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">من تاريخ *</label>
              <input type="date" value={pStart} onChange={(e) => setPStart(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">إلى تاريخ *</label>
              <input type="date" value={pEnd} onChange={(e) => setPEnd(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono" />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نطاق العملة</label>
              <select value={pScope} onChange={(e) => setPScope(e.target.value as 'BOTH' | CurrencyCode)} className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono">
                <option value="BOTH">كلتا العملتين</option>
                <option value="SAR">SAR فقط</option>
                <option value="MAD">MAD فقط</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">ملاحظات</label>
            <input type="text" value={pNotes} onChange={(e) => setPNotes(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
          </div>
          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsPeriodOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">إلغاء</button>
            <button type="submit" disabled={isSavingPeriod} className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold cursor-pointer disabled:opacity-50">إنشاء الفترة</button>
          </div>
        </form>
      </UnifiedModal>

      {/* Period Summary Preview Modal */}
      <UnifiedModal
        open={Boolean(previewData)}
        onClose={() => setPreviewData(null)}
        title={previewData ? `معاينة ملخص الفترة الضريبية (${previewData.periodCode})` : ''}
        maxWidth="2xl"
      >
        {previewData && (
          <div className="space-y-4 text-xs">
            <div className="text-slate-600">
              النطاق: <span className="font-mono font-bold">{formatDate(previewData.startDate)} ← {formatDate(previewData.endDate)}</span>
            </div>
            {previewData.warningsAr.length > 0 && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1 text-amber-900">
                <div className="font-bold flex items-center gap-1.5"><AlertTriangle className="w-4 h-4" /> تحذيرات قبل الإقفال</div>
                {previewData.warningsAr.map((w, i) => <div key={i}>• {w}</div>)}
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['SAR', 'MAD'] as CurrencyCode[]).map((cur) => {
                const s = previewData.byCurrency[cur];
                return (
                  <div key={cur} className="rounded-xl border border-slate-200 p-3.5 space-y-2 bg-slate-50">
                    <div className="font-mono font-bold text-sm text-[#0F1D3A]">ملخص عملة {cur}</div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>ضريبة المخرجات:</div><div className="font-mono font-bold text-left">{formatMoney(s.outputTaxRecognized, cur)}</div>
                      <div>المدخلات القابلة للاسترداد:</div><div className="font-mono font-bold text-left">{formatMoney(s.recoverableInputTaxRecognized, cur)}</div>
                      <div>المدخلات غير المستردة:</div><div className="font-mono font-bold text-left">{formatMoney(s.nonRecoverableInputTaxRecognized, cur)}</div>
                      <div>صافي المركز الضريبي:</div><div className="font-mono font-bold text-[#6E1423] text-left">{formatMoney(s.netBrokerVatPosition, cur)}</div>
                      <div>الالتزامات العابرة:</div><div className="font-mono text-left">{formatMoney(s.passThroughObligationsRecognized, cur)}</div>
                      <div>التوريدات المسددة:</div><div className="font-mono text-[#0D684E] text-left">{formatMoney(s.taxRemittancesPosted, cur)}</div>
                      <div>المتبقي المفتوح:</div><div className="font-mono font-bold text-left">{formatMoney(s.openTaxLiabilityBalance, cur)}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </UnifiedModal>

      {/* Lock Period Modal */}
      <UnifiedModal
        open={Boolean(lockTarget)}
        onClose={() => !isPeriodActioning && setLockTarget(null)}
        title="تأكيد إقفال الفترة الضريبية"
        maxWidth="md"
      >
        {lockTarget && (
          <form onSubmit={handleLockConfirm} className="space-y-4 text-xs">
            <p className="text-slate-700">
              عند إقفال الفترة <span className="font-mono font-bold">{lockTarget.periodCode}</span> ({lockTarget.labelAr}) سيتم تجميد لقطة الفترة ومنع الترحيل ضمن نطاقها التاريخي.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب / ملاحظة الإقفال</label>
              <input type="text" value={lockReason} onChange={(e) => setLockReason(e.target.value)} className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setLockTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">إلغاء</button>
              <button type="submit" disabled={isPeriodActioning} className="px-4 py-2 rounded-xl bg-[#6E1423] text-white font-bold cursor-pointer disabled:opacity-50">تأكيد الإقفال</button>
            </div>
          </form>
        )}
      </UnifiedModal>

      {/* Reopen Period Modal */}
      <UnifiedModal
        open={Boolean(reopenTarget)}
        onClose={() => !isPeriodActioning && setReopenTarget(null)}
        title="إعادة فتح فترة ضريبية مقفلة"
        maxWidth="md"
      >
        {reopenTarget && (
          <form onSubmit={handleReopenConfirm} className="space-y-4 text-xs">
            <p className="text-slate-700">
              إعادة فتح الفترة المقفلة <span className="font-mono font-bold">{reopenTarget.periodCode}</span> يتطلب سبباً واضحاً ويُسجل في سجل التدقيق.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب إعادة الفتح الإلزامي *</label>
              <input type="text" value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} required className="w-full px-3 py-2 border border-slate-200 rounded-xl" />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setReopenTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">إلغاء</button>
              <button type="submit" disabled={isPeriodActioning} className="px-4 py-2 rounded-xl bg-amber-700 text-white font-bold cursor-pointer disabled:opacity-50">تأكيد إعادة الفتح</button>
            </div>
          </form>
        )}
      </UnifiedModal>
    </div>
  );
};
