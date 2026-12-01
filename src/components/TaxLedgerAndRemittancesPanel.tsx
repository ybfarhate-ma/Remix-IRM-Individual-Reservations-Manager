import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Info,
  Landmark,
  Plus,
  RotateCcw,
  Search,
  Send,
  ShieldAlert,
} from 'lucide-react';
import type {
  CurrencyCode,
  PaymentMethod,
  TaxGovernanceUserCapabilities,
  TaxLiabilityEntry,
  TaxLiabilityEntryCategory,
  TaxLiabilityEntryStatus,
  TaxLiabilityRecognitionPolicy,
  TaxLiabilitySourceType,
  TaxRemittanceRecord,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import { EmptyState, FeedbackBanner, UnifiedModal, toastBus, useUiDensity } from '../utils/irmUiHelpers';
import type { TableColumnSchema } from '../services/personalizedWorkspaceService';
import {
  EnterpriseWorkspaceToolbar,
  usePersonalizedTableWorkspace,
  type SystemViewPreset,
} from './EnterpriseWorkspaceToolbar';

const TAX_LIABILITIES_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'entryDate', labelAr: 'رقم القيد والتاريخ', required: true, defaultVisible: true, defaultWidthPx: 155 },
  { id: 'categoryKind', labelAr: 'التصنيف والنوع', required: true, defaultVisible: true, defaultWidthPx: 195 },
  { id: 'sourceParty', labelAr: 'المصدر والطرف', defaultVisible: true, defaultWidthPx: 185 },
  { id: 'signedImpact', labelAr: 'الأثر الأصلي', defaultVisible: true, defaultWidthPx: 145 },
  { id: 'settledAmount', labelAr: 'المسوّى', defaultVisible: false, defaultWidthPx: 140 },
  { id: 'remainingAmount', labelAr: 'المتبقي المفتوح', required: true, defaultVisible: true, defaultWidthPx: 155 },
  { id: 'policyStatus', labelAr: 'سياسة الاعتراف والحالة', defaultVisible: true, defaultWidthPx: 190 },
  { id: 'actions', labelAr: 'عكس القيد', required: true, defaultVisible: true, defaultWidthPx: 120 },
];

const TAX_LIABILITIES_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كافة قيود الالتزامات', filters: { status: 'ALL', currency: 'ALL' } },
  { id: 'OPEN_ONLY', nameAr: 'التزامات مفتوحة للتوريد', filters: { status: 'OPEN', currency: 'ALL' } },
  { id: 'SAR_ONLY', nameAr: 'التزامات الريال (SAR)', filters: { status: 'ALL', currency: 'SAR' } },
  { id: 'MAD_ONLY', nameAr: 'التزامات الدرهم (MAD)', filters: { status: 'ALL', currency: 'MAD' } },
];

interface TaxLedgerAndRemittancesPanelProps {
  snapshot: IrmDatabaseSnapshot;
  capabilities: TaxGovernanceUserCapabilities;
}

const CATEGORY_LABELS: Record<TaxLiabilityEntryCategory, string> = {
  OUTPUT_TAX: 'ضريبة مخرجات مستحقة',
  RECOVERABLE_INPUT_TAX: 'ضريبة مدخلات قابلة للاسترداد',
  NON_RECOVERABLE_INPUT_TAX: 'ضريبة مدخلات غير مستردة',
  PASS_THROUGH_GOVERNMENT: 'ضرائب/رسوم عابرة للحكومة',
  PASS_THROUGH_SUPPLIER: 'رسوم عابرة للمورد',
  PASS_THROUGH_OTHER: 'رسوم عابرة أخرى',
  WITHHOLDING_TAX_PAYABLE: 'استقطاع من المنبع مستحق التوريد',
  WITHHOLDING_TAX_RECEIVABLE: 'استقطاع من المنبع مستحق الاسترداد',
};

const LIABILITY_STATUS_LABELS: Record<TaxLiabilityEntryStatus, string> = {
  OPEN: 'مفتوح',
  PARTIALLY_SETTLED: 'مسوّى جزئياً',
  SETTLED: 'مسوّى بالكامل',
  REVERSED: 'معكوس بقيد عكسي',
  INFORMATIONAL: 'معلوماتي',
};

const RECOGNITION_POLICY_LABELS: Record<TaxLiabilityRecognitionPolicy, string> = {
  ON_INVOICE_ISSUED: 'عند إصدار الفاتورة (الاستحقاق)',
  ON_COLLECTION_OR_PAYMENT: 'عند تحصيل/سداد الدفعة النقدية',
  ON_CHECKOUT_COMPLETED: 'عند إتمام المغادرة (Check-Out)',
  EXPLICIT_POLICY_OVERRIDE: 'استثناء سياسة صريح موثّق',
};

export const TaxLedgerAndRemittancesPanel: React.FC<TaxLedgerAndRemittancesPanelProps> = ({
  snapshot,
  capabilities,
}) => {
  const liabilities = snapshot.taxLiabilityEntries ?? [];
  const remittances = snapshot.taxRemittances ?? [];
  const financialAccounts = snapshot.financialAccounts ?? [];

  const { mode: densityMode, setMode: setDensityMode } = useUiDensity();
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | TaxLiabilityEntryCategory>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | TaxLiabilityEntryStatus>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);

  const activeUser = irmRepository.getActiveUser();
  const currentUserId = activeUser?.id || 'USR-SUPER-ADMIN';
  const taxWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'tax_liabilities_table',
    module: 'TAXES',
    schema: TAX_LIABILITIES_TABLE_SCHEMA,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: TAX_LIABILITIES_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
      if (view.densityMode) setDensityMode(view.densityMode);
      const st = view.filters?.status;
      if (typeof st === 'string') setStatusFilter(st as any);
      const cur = view.filters?.currency;
      if (typeof cur === 'string') setCurrencyFilter(cur as any);
    },
  });

  // Recognize Liability Modal State
  const [isRecognizeOpen, setIsRecognizeOpen] = useState(false);
  const [sourceType, setSourceType] = useState<'CUSTOMER_INVOICE' | 'SUPPLIER_INVOICE' | 'RESERVATION' | 'TAX_ADJUSTMENT'>('CUSTOMER_INVOICE');
  const [sourceId, setSourceId] = useState('');
  const [recognitionPolicy, setRecognitionPolicy] = useState<TaxLiabilityRecognitionPolicy>('ON_INVOICE_ISSUED');
  const [recognitionDate, setRecognitionDate] = useState(getCurrentLocalIsoDate());
  const [dueDate, setDueDate] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [periodOverrideReason, setPeriodOverrideReason] = useState('');
  const [isRecognizing, setIsRecognizing] = useState(false);

  // Reverse Liability Modal State
  const [reverseLiabilityTarget, setReverseLiabilityTarget] = useState<TaxLiabilityEntry | null>(null);
  const [reverseLiabilityReason, setReverseLiabilityReason] = useState('');
  const [reverseLiabilityPeriodOverride, setReverseLiabilityPeriodOverride] = useState('');
  const [isReversingLiability, setIsReversingLiability] = useState(false);

  // Create Remittance Modal State
  const [isRemitOpen, setIsRemitOpen] = useState(false);
  const [remitCurrency, setRemitCurrency] = useState<CurrencyCode>('SAR');
  const [remitDate, setRemitDate] = useState(getCurrentLocalIsoDate());
  const [remitAccountId, setRemitAccountId] = useState('');
  const [remitMethod, setRemitMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [authorityName, setAuthorityName] = useState('');
  const [referenceNote, setReferenceNote] = useState('');
  const [remitNotes, setRemitNotes] = useState('');
  const [remitPeriodOverride, setRemitPeriodOverride] = useState('');
  const [allocationMap, setAllocationMap] = useState<Record<string, string>>({});
  const [excessMode, setExcessMode] = useState<'REJECT' | 'EXPLICIT_UNALLOCATED_ADVANCE'>('REJECT');
  const [allowExcessCredit, setAllowExcessCredit] = useState(false);
  const [excessReason, setExcessReason] = useState('');
  const [totalAmountInput, setTotalAmountInput] = useState('');
  const [isSubmittingRemit, setIsSubmittingRemit] = useState(false);

  // Reverse Remittance Modal State
  const [reverseRemitTarget, setReverseRemitTarget] = useState<TaxRemittanceRecord | null>(null);
  const [reverseRemitReason, setReverseRemitReason] = useState('');
  const [reverseRemitPeriodOverride, setReverseRemitPeriodOverride] = useState('');
  const [isReversingRemit, setIsReversingRemit] = useState(false);

  const sourceOptions = useMemo(() => {
    if (sourceType === 'CUSTOMER_INVOICE') {
      return (snapshot.customerInvoices ?? [])
        .filter((inv) => inv.status !== 'DRAFT' && inv.status !== 'VOID')
        .map((inv) => ({
          id: inv.id,
          label: `${inv.invoiceNumber} — ${inv.customerName} (${formatMoney(inv.totalAmount, inv.currency)})`,
        }));
    }
    if (sourceType === 'SUPPLIER_INVOICE') {
      return (snapshot.supplierInvoices ?? [])
        .filter((inv) => inv.status !== 'DRAFT' && inv.status !== 'VOID')
        .map((inv) => ({
          id: inv.id,
          label: `${inv.invoiceNumber} — ${inv.supplierName} (${formatMoney(inv.totalAmount, inv.currency)})`,
        }));
    }
    if (sourceType === 'RESERVATION') {
      return (snapshot.reservations ?? []).map((r) => ({
        id: r.id,
        label: `${r.reservationNumber} — ${r.leadGuestName} (${formatMoney(r.totalSellAmount, r.currency)})`,
      }));
    }
    return (snapshot.taxAdjustments ?? [])
      .filter((a) => a.status === 'ACTIVE')
      .map((a) => ({
        id: a.id,
        label: `${a.referenceNumber} — ${a.sourceType} (${formatMoney(a.taxDeltaAmount, a.currency)})`,
      }));
  }, [sourceType, snapshot]);

  const filteredLiabilities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liabilities
      .filter((entry) => {
        if (currencyFilter !== 'ALL' && entry.currency !== currencyFilter) return false;
        if (categoryFilter !== 'ALL' && entry.category !== categoryFilter) return false;
        if (statusFilter !== 'ALL' && entry.status !== statusFilter) return false;
        if (!q) return true;
        return (
          entry.entryNumber.toLowerCase().includes(q) ||
          entry.sourceReferenceNumber.toLowerCase().includes(q) ||
          (entry.partyName ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }, [liabilities, currencyFilter, categoryFilter, statusFilter, searchQuery]);

  const remittableLiabilities = useMemo(
    () =>
      liabilities.filter(
        (entry) =>
          entry.currency === remitCurrency &&
          entry.entryKind !== 'REVERSAL' &&
          entry.isRemittableObligation &&
          !entry.isRecoverableInputCredit &&
          entry.status !== 'REVERSED' &&
          entry.status !== 'SETTLED' &&
          entry.remainingAmount > 0
      ),
    [liabilities, remitCurrency]
  );

  const currencyAccounts = useMemo(
    () => financialAccounts.filter((acc) => acc.isActive && acc.currency === remitCurrency),
    [financialAccounts, remitCurrency]
  );

  const computedAllocatedTotal = useMemo(() => {
    let sum = 0;
    for (const entry of remittableLiabilities) {
      const val = Number(allocationMap[entry.id] || 0);
      if (Number.isFinite(val) && val > 0) sum += val;
    }
    return Math.round(sum * 100) / 100;
  }, [remittableLiabilities, allocationMap]);

  const openRecognizeModal = () => {
    setSourceType('CUSTOMER_INVOICE');
    const first = (snapshot.customerInvoices ?? []).find((i) => i.status !== 'DRAFT' && i.status !== 'VOID');
    setSourceId(first?.id ?? '');
    setRecognitionPolicy('ON_INVOICE_ISSUED');
    setRecognitionDate(getCurrentLocalIsoDate());
    setDueDate('');
    setOverrideReason('');
    setPeriodOverrideReason('');
    setIsRecognizeOpen(true);
  };

  const handleRecognizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceId) {
      setFeedback({ tone: 'error', message: 'يرجى اختيار المستند المصدر لإثبات الالتزام.' });
      return;
    }
    setIsRecognizing(true);
    try {
      const res = await irmRepository.recordTaxLiabilityEntriesFromSource({
        sourceType: sourceType as Extract<
          TaxLiabilitySourceType,
          'CUSTOMER_INVOICE' | 'SUPPLIER_INVOICE' | 'RESERVATION' | 'TAX_ADJUSTMENT'
        >,
        sourceId,
        recognitionPolicy,
        recognitionDate,
        dueDate: dueDate || null,
        explicitPolicyOverrideReason: overrideReason.trim() || undefined,
        periodOverrideReason: periodOverrideReason.trim() || undefined,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsRecognizeOpen(false);
    } finally {
      setIsRecognizing(false);
    }
  };

  const handleReverseLiabilitySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseLiabilityTarget) return;
    if (!reverseLiabilityReason.trim()) {
      setFeedback({ tone: 'error', message: 'سبب العكس إلزامي.' });
      return;
    }
    setIsReversingLiability(true);
    try {
      const res = await irmRepository.reverseTaxLiabilityEntry({
        liabilityId: reverseLiabilityTarget.id,
        reason: reverseLiabilityReason.trim(),
        expectedVersion: reverseLiabilityTarget.version,
        periodOverrideReason: reverseLiabilityPeriodOverride.trim() || undefined,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setReverseLiabilityTarget(null);
      setReverseLiabilityReason('');
      setReverseLiabilityPeriodOverride('');
    } finally {
      setIsReversingLiability(false);
    }
  };

  const openRemitModal = (cur: CurrencyCode = 'SAR') => {
    setRemitCurrency(cur);
    setRemitDate(getCurrentLocalIsoDate());
    const firstAcc = financialAccounts.find((a) => a.isActive && a.currency === cur);
    setRemitAccountId(firstAcc?.id ?? '');
    setRemitMethod('BANK_TRANSFER');
    setAuthorityName(cur === 'SAR' ? 'هيئة الزكاة والضريبة والجمارك' : 'المديرية العامة للضرائب');
    setReferenceNote('');
    setRemitNotes('');
    setRemitPeriodOverride('');
    setAllocationMap({});
    setExcessMode('REJECT');
    setAllowExcessCredit(false);
    setExcessReason('');
    setTotalAmountInput('');
    setIsRemitOpen(true);
  };

  const handleRemitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const allocations = remittableLiabilities
      .map((entry) => ({
        liabilityId: entry.id,
        amount: Math.round((Number(allocationMap[entry.id] || 0) || 0) * 100) / 100,
      }))
      .filter((item) => item.amount > 0);

    const parsedTotal =
      totalAmountInput.trim() !== '' ? Number(totalAmountInput) : computedAllocatedTotal;

    if (!remitAccountId) {
      setFeedback({ tone: 'error', message: 'يرجى اختيار الحساب المالي المخصوم منه التوريد.' });
      return;
    }
    if (!Number.isFinite(parsedTotal) || parsedTotal <= 0) {
      setFeedback({ tone: 'error', message: 'يرجى إدخال مبالغ التوزيع أو مبلغ توريد موجب.' });
      return;
    }

    const selectedAcc = financialAccounts.find((a) => a.id === remitAccountId);
    setIsSubmittingRemit(true);
    try {
      const res = await irmRepository.recordTaxRemittance({
        currency: remitCurrency,
        remittanceDate: remitDate,
        totalAmount: parsedTotal,
        financialAccountId: remitAccountId,
        method: remitMethod,
        authorityOrRecipientName: authorityName.trim(),
        referenceNote: referenceNote.trim() || undefined,
        notes: remitNotes.trim() || undefined,
        allocations,
        excessHandlingMode: excessMode,
        allowExcessTaxCredit: allowExcessCredit,
        excessReason: excessReason.trim() || undefined,
        expectedAccountVersion: selectedAcc?.version,
        periodOverrideReason: remitPeriodOverride.trim() || undefined,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsRemitOpen(false);
    } finally {
      setIsSubmittingRemit(false);
    }
  };

  const handleReverseRemitSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseRemitTarget) return;
    if (!reverseRemitReason.trim()) {
      setFeedback({ tone: 'error', message: 'يرجى إدخال سبب عكس التوريد الضريبي.' });
      return;
    }
    setIsReversingRemit(true);
    try {
      const res = await irmRepository.reverseTaxRemittance({
        remittanceId: reverseRemitTarget.id,
        reason: reverseRemitReason.trim(),
        expectedVersion: reverseRemitTarget.version,
        periodOverrideReason: reverseRemitPeriodOverride.trim() || undefined,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setReverseRemitTarget(null);
      setReverseRemitReason('');
      setReverseRemitPeriodOverride('');
    } finally {
      setIsReversingRemit(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="tax-ledger-remittances-panel">
      {/* Architecture Guard Note */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#0F1D3A] mt-0.5 shrink-0" />
        <div className="text-xs text-slate-700 leading-relaxed">
          <span className="font-bold text-[#0F1D3A]">الربط المحاسبي الآمن (Zero Expense Duplication): </span>
          تسوية وتوريد الالتزامات الضريبية تُخصم من الحساب المالي وتسجَّل في <span className="font-mono font-semibold">CashMovement</span> بتصنيف توريد ضريبي مستقل دون إنشاء مصروف تشغيلي مكرر يؤثر على هامش الربح.
        </div>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      <EnterpriseWorkspaceToolbar
        testIdPrefix="tax-workspace"
        systemPresets={TAX_LIABILITIES_PRESETS}
        activePresetId={
          statusFilter === 'OPEN'
            ? 'OPEN_ONLY'
            : currencyFilter === 'SAR'
              ? 'SAR_ONLY'
              : currencyFilter === 'MAD'
                ? 'MAD_ONLY'
                : 'ALL'
        }
        onSelectPreset={(preset) => {
          setStatusFilter((preset.filters.status as any) || 'ALL');
          setCurrencyFilter((preset.filters.currency as any) || 'ALL');
          taxWorkspace.setActiveSavedViewId(null);
        }}
        savedViews={taxWorkspace.savedViews}
        activeSavedViewId={taxWorkspace.activeSavedViewId}
        onApplySavedView={(view) => taxWorkspace.applySavedView(view)}
        onSaveCurrentView={(nameAr, setAsDefault) =>
          taxWorkspace.handleSaveCurrentView({
            nameAr,
            filters: { status: statusFilter, currency: currencyFilter, category: categoryFilter },
            searchQuery,
            setAsDefault,
          })
        }
        onRenameSavedView={taxWorkspace.handleRenameSavedView}
        onDuplicateSavedView={taxWorkspace.handleDuplicateSavedView}
        onSetDefaultSavedView={taxWorkspace.handleSetDefaultSavedView}
        onDeleteSavedView={taxWorkspace.handleDeleteSavedView}
        columns={taxWorkspace.columns}
        schemaById={taxWorkspace.schemaById}
        onToggleColumn={taxWorkspace.toggleColumnVisibility}
        onMoveColumn={taxWorkspace.moveColumn}
        onResizeColumn={taxWorkspace.resizeColumn}
        onResetColumns={taxWorkspace.resetColumnsToDefault}
        densityMode={densityMode}
        onDensityModeChange={setDensityMode}
        activeFilterChips={[
          ...(currencyFilter !== 'ALL'
            ? [
                {
                  id: 'currency',
                  labelAr: `العملة: ${currencyFilter}`,
                  onRemove: () => setCurrencyFilter('ALL'),
                },
              ]
            : []),
          ...(statusFilter !== 'ALL'
            ? [
                {
                  id: 'status',
                  labelAr: `الحالة: ${LIABILITY_STATUS_LABELS[statusFilter]}`,
                  onRemove: () => setStatusFilter('ALL'),
                },
              ]
            : []),
        ]}
        onClearAllFilters={() => {
          setCurrencyFilter('ALL');
          setCategoryFilter('ALL');
          setStatusFilter('ALL');
          setSearchQuery('');
          taxWorkspace.setActiveSavedViewId(null);
        }}
      />

      {/* Action & Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[260px]">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="بحث برقم القيد أو المرجع أو الطرف..."
              className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-xl"
            />
          </div>
          <select
            value={currencyFilter}
            onChange={(e) => setCurrencyFilter(e.target.value as 'ALL' | CurrencyCode)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          >
            <option value="ALL">كل العملات</option>
            <option value="SAR">SAR</option>
            <option value="MAD">MAD</option>
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as 'ALL' | TaxLiabilityEntryCategory)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          >
            <option value="ALL">كل التصنيفات الضريبية</option>
            {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | TaxLiabilityEntryStatus)}
            className="px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
          >
            <option value="ALL">كل الحالات</option>
            {Object.entries(LIABILITY_STATUS_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openRecognizeModal}
            disabled={!capabilities.canRecordTaxLiability}
            data-testid="tax-recognize-liability-btn"
            className="px-3.5 py-2 rounded-xl border border-[#0F1D3A] text-[#0F1D3A] hover:bg-slate-50 disabled:opacity-40 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إثبات التزام من مستند</span>
          </button>
          <button
            type="button"
            onClick={() => openRemitModal(currencyFilter === 'MAD' ? 'MAD' : 'SAR')}
            disabled={!capabilities.canCreateTaxRemittance}
            data-testid="tax-create-remittance-btn"
            className="px-3.5 py-2 rounded-xl bg-[#0D684E] hover:bg-emerald-800 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>إنشاء توريد / تسوية ضريبية</span>
          </button>
        </div>
      </div>

      {/* Liability Ledger Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
            <Landmark className="w-4 h-4 text-[#6E1423]" />
            <span>دفتر الالتزامات والأرصدة الضريبية ({filteredLiabilities.length})</span>
          </h3>
          <span className="text-[11px] text-slate-500">دفتر غير قابل للحذف (Append-Only Ledger)</span>
        </div>

        {filteredLiabilities.length === 0 ? (
          <EmptyState
            title="لا توجد قيود التزامات ضريبية بعد"
            description="تُنشأ قيود الالتزامات عند إثبات الضريبة من فاتورة عميل/مورد أو عند إنشاء سجل استقطاع من المنبع."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  {taxWorkspace.orderedVisibleColumns.map((col) => (
                    <th
                      key={col.columnId}
                      data-testid={`tax-col-header-${col.columnId}`}
                      style={{
                        width: `${col.widthPx}px`,
                        minWidth: `${col.widthPx}px`,
                        maxWidth: `${col.widthPx}px`,
                      }}
                      className={`py-2.5 px-3 ${col.columnId === 'actions' ? 'text-left' : ''}`}
                    >
                      {col.schema.labelAr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLiabilities.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70" data-testid={`liability-row-${entry.entryNumber}`}>
                    {taxWorkspace.orderedVisibleColumns.map((col) => {
                      const cellStyle = {
                        width: `${col.widthPx}px`,
                        minWidth: `${col.widthPx}px`,
                        maxWidth: `${col.widthPx}px`,
                      };
                      switch (col.columnId) {
                        case 'entryDate':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top">
                              <div className="font-mono font-bold text-[#0F1D3A]">{entry.entryNumber}</div>
                              <div className="font-mono text-[11px] text-slate-500">{formatDate(entry.recognitionDate)}</div>
                            </td>
                          );
                        case 'categoryKind':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top">
                              <div className="font-bold text-slate-800">{CATEGORY_LABELS[entry.category]}</div>
                              <div className="text-[11px] text-slate-500">
                                {entry.entryKind === 'REVERSAL'
                                  ? 'قيد عكسي'
                                  : entry.isRecoverableInputCredit
                                    ? 'رصيد مدخلات قابل للاسترداد'
                                    : 'التزام مستحق'}
                              </div>
                            </td>
                          );
                        case 'sourceParty':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top">
                              <div className="font-mono font-semibold text-slate-800">{entry.sourceReferenceNumber}</div>
                              {entry.partyName && <div className="text-[11px] text-slate-600">{entry.partyName}</div>}
                            </td>
                          );
                        case 'signedImpact':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top font-mono font-bold tabular-nums text-slate-800">
                              {formatMoney(entry.signedImpactAmount, entry.currency)}
                            </td>
                          );
                        case 'settledAmount':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top font-mono tabular-nums text-[#0D684E]">
                              {formatMoney(entry.settledAmount, entry.currency)}
                            </td>
                          );
                        case 'remainingAmount':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top font-mono font-bold tabular-nums text-[#6E1423]">
                              {formatMoney(entry.remainingAmount, entry.currency)}
                            </td>
                          );
                        case 'policyStatus':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top">
                              <div className="font-bold text-slate-800">{LIABILITY_STATUS_LABELS[entry.status]}</div>
                              <div className="text-[11px] text-slate-500">{RECOGNITION_POLICY_LABELS[entry.recognitionPolicy]}</div>
                            </td>
                          );
                        case 'actions':
                          return (
                            <td key={col.columnId} style={cellStyle} className="py-2.5 px-3 align-top text-left">
                              {entry.entryKind !== 'REVERSAL' && entry.status !== 'REVERSED' && entry.settledAmount === 0 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReverseLiabilityTarget(entry);
                                    setReverseLiabilityReason('');
                                    setReverseLiabilityPeriodOverride('');
                                  }}
                                  disabled={!capabilities.canReverseTaxLiability}
                                  className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-800 hover:bg-rose-50 disabled:opacity-40 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>عكس</span>
                                </button>
                              )}
                            </td>
                          );
                        default:
                          return null;
                      }
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Remittances Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
            <Send className="w-4 h-4 text-[#0D684E]" />
            <span>سجل التوريدات والمدفوعات الضريبية ({remittances.length})</span>
          </h3>
          {!capabilities.canReverseTaxRemittance && (
            <span className="text-[11px] text-amber-700 flex items-center gap-1">
              <ShieldAlert className="w-3.5 h-3.5" /> عكس التوريد يتطلب صلاحية مالية معتمدة
            </span>
          )}
        </div>

        {remittances.length === 0 ? (
          <EmptyState
            title="لم يتم تسجيل توريدات ضريبية بعد"
            description="استخدم زر إنشاء توريد ضريبي لربط الدفعة بالحساب المالي وتوزيعها على الالتزامات المفتوحة."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2.5 px-3">رقم التوريد والتاريخ</th>
                  <th className="py-2.5 px-3">الجهة المستلمة والحساب</th>
                  <th className="py-2.5 px-3">إجمالي المبلغ</th>
                  <th className="py-2.5 px-3">الموزّع / الفائض</th>
                  <th className="py-2.5 px-3">حركة الخزينة المرتبطة</th>
                  <th className="py-2.5 px-3">الحالة</th>
                  <th className="py-2.5 px-3 text-left">عكس التوريد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {remittances
                  .slice()
                  .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
                  .map((rem) => (
                    <tr key={rem.id} className="hover:bg-slate-50/70" data-testid={`remittance-row-${rem.remittanceNumber}`}>
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-mono font-bold text-[#0F1D3A]">{rem.remittanceNumber}</div>
                        <div className="font-mono text-[11px] text-slate-500">{formatDate(rem.remittanceDate)}</div>
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <div className="font-bold text-slate-800">{rem.authorityOrRecipientName}</div>
                        <div className="text-[11px] text-slate-500">{rem.financialAccountName} ({rem.method})</div>
                      </td>
                      <td className="py-2.5 px-3 align-top font-mono font-bold tabular-nums text-[#0F1D3A]">
                        {formatMoney(rem.totalAmount, rem.currency)}
                      </td>
                      <td className="py-2.5 px-3 align-top text-[11px]">
                        <div className="font-mono text-slate-700">موزّع: {formatMoney(rem.allocatedTotalAmount, rem.currency)}</div>
                        {rem.excessAmount > 0 && (
                          <div className="font-mono text-amber-700">فائض دفعة مقدمة: {formatMoney(rem.excessAmount, rem.currency)}</div>
                        )}
                        <div className="text-slate-500">بنود مخصصة: {rem.allocations.length}</div>
                      </td>
                      <td className="py-2.5 px-3 align-top font-mono text-[11px] text-slate-600">
                        <div>صرف: {rem.cashMovementId}</div>
                        {rem.reversalCashMovementId && <div className="text-rose-700">عكس: {rem.reversalCashMovementId}</div>}
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <span className={`font-bold ${rem.status === 'POSTED' ? 'text-[#0D684E]' : 'text-rose-700'}`}>
                          {rem.status === 'POSTED' ? 'مرحل ومعتمد' : 'معكوس'}
                        </span>
                        {rem.reversalReason && <div className="text-[11px] text-slate-500">{rem.reversalReason}</div>}
                      </td>
                      <td className="py-2.5 px-3 align-top text-left">
                        {rem.status === 'POSTED' && (
                          <button
                            type="button"
                            onClick={() => {
                              setReverseRemitTarget(rem);
                              setReverseRemitReason('');
                              setReverseRemitPeriodOverride('');
                            }}
                            disabled={!capabilities.canReverseTaxRemittance}
                            className="px-2.5 py-1.5 rounded-lg border border-rose-200 text-rose-800 hover:bg-rose-50 disabled:opacity-40 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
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

      {/* Recognize Liability Modal */}
      <UnifiedModal
        open={isRecognizeOpen}
        onClose={() => !isRecognizing && setIsRecognizeOpen(false)}
        title="إثبات التزام أو رصيد ضريبي من مستند"
        maxWidth="lg"
      >
        <form onSubmit={handleRecognizeSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع المستند المصدر</label>
              <select
                value={sourceType}
                onChange={(e) => {
                  const next = e.target.value as 'CUSTOMER_INVOICE' | 'SUPPLIER_INVOICE' | 'RESERVATION' | 'TAX_ADJUSTMENT';
                  setSourceType(next);
                  setSourceId('');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="CUSTOMER_INVOICE">فاتورة عميل (ضريبة مخرجات / عابرة)</option>
                <option value="SUPPLIER_INVOICE">فاتورة مورد (ضريبة مدخلات)</option>
                <option value="RESERVATION">حجز عميل مؤكد</option>
                <option value="TAX_ADJUSTMENT">تسوية ضريبية (إشعار دائن/مدين/إلغاء)</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">المستند *</label>
              <select
                value={sourceId}
                onChange={(e) => setSourceId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                <option value="">-- اختر المستند --</option>
                {sourceOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>{opt.label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">سياسة الاعتراف بالالتزام</label>
              <select
                value={recognitionPolicy}
                onChange={(e) => setRecognitionPolicy(e.target.value as TaxLiabilityRecognitionPolicy)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {Object.entries(RECOGNITION_POLICY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاريخ الاعتراف</label>
              <input
                type="date"
                value={recognitionDate}
                onChange={(e) => setRecognitionDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاريخ الاستحقاق (اختياري)</label>
              <input
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
              />
            </div>
          </div>

          {recognitionPolicy === 'EXPLICIT_POLICY_OVERRIDE' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب استثناء السياسة الصريح *</label>
              <input
                type="text"
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
          )}

          {capabilities.canOverrideLockedPeriod && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب ترحيل لفترة مقفلة (إن لزم فقط)</label>
              <input
                type="text"
                value={periodOverrideReason}
                onChange={(e) => setPeriodOverrideReason(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsRecognizeOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
              إلغاء
            </button>
            <button type="submit" disabled={isRecognizing} className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold cursor-pointer disabled:opacity-50">
              {isRecognizing ? 'جاري الإثبات...' : 'إثبات القيود الضريبية'}
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Reverse Liability Modal */}
      <UnifiedModal
        open={Boolean(reverseLiabilityTarget)}
        onClose={() => !isReversingLiability && setReverseLiabilityTarget(null)}
        title="عكس قيد التزام ضريبي"
        maxWidth="md"
      >
        {reverseLiabilityTarget && (
          <form onSubmit={handleReverseLiabilitySubmit} className="space-y-4 text-xs">
            <p className="text-slate-700">
              سيتم إنشاء قيد عكسي للقيد <span className="font-mono font-bold">{reverseLiabilityTarget.entryNumber}</span> بمبلغ{' '}
              <span className="font-mono font-bold">{formatMoney(reverseLiabilityTarget.originalAmount, reverseLiabilityTarget.currency)}</span>.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب العكس الإلزامي *</label>
              <input
                type="text"
                value={reverseLiabilityReason}
                onChange={(e) => setReverseLiabilityReason(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
            {capabilities.canOverrideLockedPeriod && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">تجاوز فترة مقفلة (اختياري)</label>
                <input
                  type="text"
                  value={reverseLiabilityPeriodOverride}
                  onChange={(e) => setReverseLiabilityPeriodOverride(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setReverseLiabilityTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
                إلغاء
              </button>
              <button type="submit" disabled={isReversingLiability} className="px-4 py-2 rounded-xl bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50">
                {isReversingLiability ? 'جاري العكس...' : 'تأكيد العكس'}
              </button>
            </div>
          </form>
        )}
      </UnifiedModal>

      {/* Create Remittance Modal */}
      <UnifiedModal
        open={isRemitOpen}
        onClose={() => !isSubmittingRemit && setIsRemitOpen(false)}
        title="إنشاء توريد وتسوية التزامات ضريبية"
        maxWidth="2xl"
      >
        <form onSubmit={handleRemitSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">العملة (فصل صارم)</label>
              <select
                value={remitCurrency}
                onChange={(e) => {
                  const c = e.target.value as CurrencyCode;
                  setRemitCurrency(c);
                  setAllocationMap({});
                  const acc = financialAccounts.find((a) => a.isActive && a.currency === c);
                  setRemitAccountId(acc?.id ?? '');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono"
              >
                <option value="SAR">SAR</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الحساب المالي المخصوم *</label>
              <select
                value={remitAccountId}
                onChange={(e) => setRemitAccountId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                <option value="">-- اختر حساباً بعملة {remitCurrency} --</option>
                {currencyAccounts.map((acc) => (
                  <option key={acc.id} value={acc.id}>
                    {acc.nameAr} ({formatMoney(acc.currentBalance, acc.currency)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاريخ التوريد</label>
              <input
                type="date"
                value={remitDate}
                onChange={(e) => setRemitDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">طريقة الدفع</label>
              <select
                value={remitMethod}
                onChange={(e) => setRemitMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="BANK_TRANSFER">تحويل بنكي</option>
                <option value="CASH">نقدي</option>
                <option value="CHEQUE">شيك</option>
                <option value="CARD">بطاقة</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">الجهة المستلمة (هيئة/مصلحة/بلدية) *</label>
              <input
                type="text"
                value={authorityName}
                onChange={(e) => setAuthorityName(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">إجمالي المبلغ (يُحسب آلياً من التوزيع أو أدخل مبلغاً)</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={totalAmountInput}
                onChange={(e) => setTotalAmountInput(e.target.value)}
                placeholder={String(computedAllocatedTotal)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">رقم المرجع البنكي / السداد</label>
              <input
                type="text"
                value={referenceNote}
                onChange={(e) => setReferenceNote(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
              />
            </div>
          </div>

          {/* Open Liabilities Selection */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex items-center justify-between font-bold text-slate-700">
              <span>الالتزامات الضريبية المفتوحة بعملة {remitCurrency} ({remittableLiabilities.length})</span>
              <span className="font-mono text-[#0D684E]">إجمالي التوزيع المحدد: {formatMoney(computedAllocatedTotal, remitCurrency)}</span>
            </div>
            {remittableLiabilities.length === 0 ? (
              <div className="p-4 text-center text-slate-500">لا توجد التزامات مفتوحة قابلة للتوريد بعملة {remitCurrency}.</div>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                {remittableLiabilities.map((entry) => (
                  <div key={entry.id} className="px-3 py-2 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-slate-800">
                        <span className="font-mono">{entry.entryNumber}</span> — {CATEGORY_LABELS[entry.category]}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {entry.sourceReferenceNumber} • المتبقي: <span className="font-mono font-bold text-[#6E1423]">{formatMoney(entry.remainingAmount, entry.currency)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setAllocationMap((prev) => ({
                            ...prev,
                            [entry.id]: String(entry.remainingAmount),
                          }))
                        }
                        className="px-2 py-1 rounded-lg border border-slate-200 text-[11px] font-bold hover:bg-slate-100 cursor-pointer"
                      >
                        كامل المتبقي
                      </button>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max={entry.remainingAmount}
                        value={allocationMap[entry.id] ?? ''}
                        onChange={(e) =>
                          setAllocationMap((prev) => ({ ...prev, [entry.id]: e.target.value }))
                        }
                        placeholder="0.00"
                        className="w-28 px-2.5 py-1 border border-slate-200 rounded-lg font-mono text-left"
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">معالجة الفائض غير المخصص</label>
              <select
                value={excessMode}
                onChange={(e) => {
                  const m = e.target.value as 'REJECT' | 'EXPLICIT_UNALLOCATED_ADVANCE';
                  setExcessMode(m);
                  setAllowExcessCredit(m === 'EXPLICIT_UNALLOCATED_ADVANCE');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="REJECT">رفض أي فائض غير مخصص</option>
                <option value="EXPLICIT_UNALLOCATED_ADVANCE">قبول الفائض كدفعة ضريبية مقدمة موثقة</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">ملاحظات / سبب الفائض</label>
              <input
                type="text"
                value={excessMode === 'EXPLICIT_UNALLOCATED_ADVANCE' ? excessReason : remitNotes}
                onChange={(e) =>
                  excessMode === 'EXPLICIT_UNALLOCATED_ADVANCE'
                    ? setExcessReason(e.target.value)
                    : setRemitNotes(e.target.value)
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
          </div>

          {capabilities.canOverrideLockedPeriod && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">تجاوز فترة مقفلة (اختياري)</label>
              <input
                type="text"
                value={remitPeriodOverride}
                onChange={(e) => setRemitPeriodOverride(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsRemitOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
              إلغاء
            </button>
            <button type="submit" disabled={isSubmittingRemit} className="px-5 py-2 rounded-xl bg-[#0D684E] text-white font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50">
              <CheckCircle2 className="w-4 h-4" />
              <span>{isSubmittingRemit ? 'جاري الترحيل...' : 'ترحيل التوريد الضريبي'}</span>
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Reverse Remittance Modal */}
      <UnifiedModal
        open={Boolean(reverseRemitTarget)}
        onClose={() => !isReversingRemit && setReverseRemitTarget(null)}
        title="عكس توريد ضريبي معتمد"
        maxWidth="md"
      >
        {reverseRemitTarget && (
          <form onSubmit={handleReverseRemitSubmit} className="space-y-4 text-xs">
            <p className="text-slate-700">
              سيتم عكس التوريد <span className="font-mono font-bold">{reverseRemitTarget.remittanceNumber}</span> وإرجاع{' '}
              <span className="font-mono font-bold">{formatMoney(reverseRemitTarget.totalAmount, reverseRemitTarget.currency)}</span> للحساب المالي وإعادة فتح الالتزامات المرتبطة.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب العكس الإلزامي *</label>
              <input
                type="text"
                value={reverseRemitReason}
                onChange={(e) => setReverseRemitReason(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
            {capabilities.canOverrideLockedPeriod && (
              <div>
                <label className="block font-bold text-slate-700 mb-1">تجاوز فترة مقفلة (اختياري)</label>
                <input
                  type="text"
                  value={reverseRemitPeriodOverride}
                  onChange={(e) => setReverseRemitPeriodOverride(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl"
                />
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setReverseRemitTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
                إلغاء
              </button>
              <button type="submit" disabled={isReversingRemit} className="px-4 py-2 rounded-xl bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50">
                {isReversingRemit ? 'جاري العكس...' : 'تأكيد عكس التوريد'}
              </button>
            </div>
          </form>
        )}
      </UnifiedModal>
    </div>
  );
};
