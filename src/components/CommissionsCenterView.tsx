import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowUpRight,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Eye,
  FileBarChart,
  Filter,
  History,
  Info,
  Landmark,
  Plus,
  RotateCcw,
  Scale,
  Search,
  ShieldCheck,
  Sliders,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  CommissionBeneficiaryType,
  CommissionEligibilityTrigger,
  CommissionRecord,
  CommissionRecordStatus,
  CurrencyCode,
  NavigationModuleId,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER,
  toCommissionCents,
} from '../services/commissionEngine';
import {
  COMMISSION_BENEFICIARY_TYPE_LABELS_AR,
  COMMISSION_CALCULATION_MODEL_LABELS_AR,
  COMMISSION_ELIGIBILITY_TRIGGER_LABELS_AR,
  type CommissionFilterCriteria,
  computeCommissionCenterMetricsPure,
  getCommissionRecordStatusDisplayPure,
  getCommissionUserCapabilitiesPure,
} from '../services/commissionReportingEngine';
import { formatDate, formatMoney } from '../utils/formatDate';
import {
  EmptyState,
  EnterpriseKpiCard,
  FeedbackBanner,
  UnifiedModal,
  toastBus,
  useUiDensity,
} from '../utils/irmUiHelpers';
import { CommissionsPartnersPanel } from './CommissionsPartnersPanel';
import { CommissionsRulesPanel } from './CommissionsRulesPanel';
import { CommissionsOperationsPanel } from './CommissionsOperationsPanel';
import { CommissionsReportsPanel } from './CommissionsReportsPanel';
import type { PrintableDocumentPayload } from './PrintableDocumentModal';
import type { TableColumnSchema } from '../services/personalizedWorkspaceService';
import {
  EnterpriseWorkspaceToolbar,
  usePersonalizedTableWorkspace,
  type SystemViewPreset,
} from './EnterpriseWorkspaceToolbar';

const COMMISSIONS_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'commissionNumber', labelAr: 'رقم العمولة', required: true, defaultVisible: true, defaultWidthPx: 135 },
  { id: 'reservationNumber', labelAr: 'الحجز', required: true, defaultVisible: true, defaultWidthPx: 130 },
  { id: 'beneficiary', labelAr: 'المستفيد', required: true, defaultVisible: true, defaultWidthPx: 190 },
  { id: 'ruleBasis', labelAr: 'الأساس / القاعدة', defaultVisible: false, defaultWidthPx: 155 },
  { id: 'approvedAmount', labelAr: 'المبلغ المعتمد', required: true, defaultVisible: true, defaultWidthPx: 145 },
  { id: 'paidAmount', labelAr: 'المدفوع', defaultVisible: true, defaultWidthPx: 135 },
  { id: 'remainingAmount', labelAr: 'المتبقي', required: true, defaultVisible: true, defaultWidthPx: 140 },
  { id: 'clawbackAmount', labelAr: 'Clawback', defaultVisible: true, defaultWidthPx: 120 },
  { id: 'status', labelAr: 'الحالة', required: true, defaultVisible: true, defaultWidthPx: 145 },
  { id: 'createdAt', labelAr: 'التاريخ', defaultVisible: false, defaultWidthPx: 120 },
  { id: 'actions', labelAr: 'إجراءات', required: true, defaultVisible: true, defaultWidthPx: 150 },
];

const COMMISSIONS_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كافة سجلات العمولات', filters: { status: 'ALL', currency: 'ALL' } },
  { id: 'ELIGIBLE', nameAr: 'بانتظار الاعتماد', filters: { status: 'ELIGIBLE', currency: 'ALL' } },
  { id: 'APPROVED', nameAr: 'معتمدة وجاهزة للصرف', filters: { status: 'APPROVED', currency: 'ALL' } },
  { id: 'CLAWBACK_DUE', nameAr: 'استرداد مستحق (Clawback)', filters: { status: 'CLAWBACK_DUE', currency: 'ALL' } },
  { id: 'SAR_ONLY', nameAr: 'عمولات الريال (SAR)', filters: { status: 'ALL', currency: 'SAR' } },
  { id: 'MAD_ONLY', nameAr: 'عمولات الدرهم (MAD)', filters: { status: 'ALL', currency: 'MAD' } },
];

export type CommissionCenterTab =
  | 'RECORDS'
  | 'APPROVALS'
  | 'PAYOUTS'
  | 'CLAWBACKS'
  | 'PARTNERS'
  | 'RULES'
  | 'REPORTS';

interface CommissionsCenterViewProps {
  snapshot: IrmDatabaseSnapshot;
  selectedEntityId?: string | null;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
  initialTab?: CommissionCenterTab;
}

export const CommissionsCenterView: React.FC<CommissionsCenterViewProps> = ({
  snapshot,
  selectedEntityId,
  onNavigate,
  onOpenPrintModal,
  initialTab = 'RECORDS',
}) => {
  const { tokens: density, mode: densityMode, setMode: setDensityMode } = useUiDensity();
  const caps = useMemo(() => getCommissionUserCapabilitiesPure(snapshot), [snapshot]);
  const allRecords = snapshot.commissionRecords ?? [];
  const allPartners = snapshot.commissionPartners ?? [];
  const allRules = snapshot.commissionRules ?? [];

  const [activeTab, setActiveTab] = useState<CommissionCenterTab>(initialTab);
  const [detailRecordId, setDetailRecordId] = useState<string | null>(null);
  const [focusOpRecordId, setFocusOpRecordId] = useState<string | null>(null);

  // Sync deep-link selection from ReservationCard / ArchiveCenter / Global Search
  useEffect(() => {
    if (!selectedEntityId) return;
    if (allRecords.some((r) => r.id === selectedEntityId)) {
      setActiveTab('RECORDS');
      setDetailRecordId(selectedEntityId);
    } else if (allPartners.some((p) => p.id === selectedEntityId)) {
      setActiveTab('PARTNERS');
    } else if (allRules.some((r) => r.id === selectedEntityId)) {
      setActiveTab('RULES');
    }
  }, [selectedEntityId, allRecords, allPartners, allRules]);

  // Filters & Sorting
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<CommissionRecordStatus | 'REAPPROVAL_REQUIRED' | 'ALL'>('ALL');
  const [beneficiaryTypeFilter, setBeneficiaryTypeFilter] = useState<CommissionBeneficiaryType | 'ALL'>('ALL');
  const [beneficiaryIdFilter, setBeneficiaryIdFilter] = useState<string>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<CurrencyCode | 'ALL'>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [includeArchived, setIncludeArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'DATE_DESC' | 'AMOUNT_DESC' | 'REMAINING_DESC'>('DATE_DESC');

  const currentUserId = caps.activeUser?.id || 'USR-SUPER-ADMIN';
  const commissionsWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'commissions_records_table',
    module: 'COMMISSIONS',
    schema: COMMISSIONS_TABLE_SCHEMA,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: COMMISSIONS_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
      if (view.densityMode) setDensityMode(view.densityMode);
      const st = view.filters?.status;
      if (typeof st === 'string') setStatusFilter(st as any);
      const cur = view.filters?.currency;
      if (typeof cur === 'string') setCurrencyFilter(cur as any);
    },
  });

  const filters: CommissionFilterCriteria = useMemo(
    () => ({
      searchQuery,
      status: statusFilter,
      beneficiaryType: beneficiaryTypeFilter,
      beneficiaryId: beneficiaryIdFilter,
      currency: currencyFilter,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      includeArchived,
    }),
    [searchQuery, statusFilter, beneficiaryTypeFilter, beneficiaryIdFilter, currencyFilter, dateFrom, dateTo, includeArchived]
  );

  const metricsData = useMemo(
    () => computeCommissionCenterMetricsPure({ records: allRecords, filters }),
    [allRecords, filters]
  );

  const sortedFilteredRecords = useMemo(() => {
    const list = [...metricsData.filteredRecords];
    if (sortBy === 'AMOUNT_DESC') {
      list.sort((a, b) => b.currentApprovedAmount - a.currentApprovedAmount);
    } else if (sortBy === 'REMAINING_DESC') {
      list.sort((a, b) => b.remainingPayableAmount - a.remainingPayableAmount);
    } else {
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    return list;
  }, [metricsData.filteredRecords, sortBy]);

  const distinctBeneficiaries = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of allRecords) {
      map.set(r.beneficiaryId, `${r.beneficiaryName} (${COMMISSION_BENEFICIARY_TYPE_LABELS_AR[r.beneficiaryType]})`);
    }
    return [...map.entries()].map(([id, label]) => ({ id, label }));
  }, [allRecords]);

  // Create Commission Record Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createReservationId, setCreateReservationId] = useState('');
  const [createBeneficiaryType, setCreateBeneficiaryType] = useState<CommissionBeneficiaryType>('EXTERNAL_PARTNER');
  const [createBeneficiaryId, setCreateBeneficiaryId] = useState('');
  const [createRuleMode, setCreateRuleMode] = useState<'AUTO' | 'RULE' | 'MANUAL'>('AUTO');
  const [createRuleId, setCreateRuleId] = useState('');
  const [createManualAmount, setCreateManualAmount] = useState('');
  const [createManualReason, setCreateManualReason] = useState('');
  const [createManualTrigger, setCreateManualTrigger] = useState<CommissionEligibilityTrigger>(
    DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER
  );
  const [createError, setCreateError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Adjust Commission Record Modal State
  const [adjustRecord, setAdjustRecord] = useState<CommissionRecord | null>(null);
  const [adjustNewAmount, setAdjustNewAmount] = useState('');
  const [adjustReason, setAdjustReason] = useState('');
  const [adjustError, setAdjustError] = useState<string | null>(null);

  // Archive Commission Record Modal State
  const [archiveTargetRecord, setArchiveTargetRecord] = useState<CommissionRecord | null>(null);
  const [archiveReason, setArchiveReason] = useState('');
  const [archiveError, setArchiveError] = useState<string | null>(null);

  const selectableReservations = useMemo(
    () =>
      snapshot.reservations.filter(
        (r) =>
          !r.archivedAt &&
          r.status !== 'CANCELLED' &&
          r.status !== 'NO_SHOW' &&
          r.status !== 'REJECTED' &&
          r.status !== 'EXPIRED'
      ),
    [snapshot.reservations]
  );

  const selectableBeneficiaries = useMemo(() => {
    if (createBeneficiaryType === 'EMPLOYEE') {
      return snapshot.users
        .filter((u) => u.isActive)
        .map((u) => ({ id: u.id, label: `${u.fullName} (${u.username})` }));
    }
    if (createBeneficiaryType === 'TRAVEL_AGENCY') {
      return snapshot.customers
        .filter((c) => c.type === 'TRAVEL_AGENCY' && !c.archivedAt)
        .map((c) => ({ id: c.id, label: `${c.tradeName || c.fullName} (${c.code})` }));
    }
    return allPartners
      .filter((p) => p.isActive && !p.archivedAt)
      .map((p) => ({ id: p.id, label: `${p.fullName} (${p.code})` }));
  }, [createBeneficiaryType, snapshot.users, snapshot.customers, allPartners]);

  const activeCreateReservation = useMemo(
    () =>
      selectableReservations.find((r) => r.id === createReservationId) ??
      selectableReservations[0] ??
      null,
    [selectableReservations, createReservationId]
  );

  const selectableRulesForCreate = useMemo(() => {
    if (!activeCreateReservation) return [];
    return allRules.filter(
      (r) =>
        r.isActive &&
        !r.archivedAt &&
        r.beneficiaryType === createBeneficiaryType &&
        r.currency === activeCreateReservation.currency
    );
  }, [allRules, activeCreateReservation, createBeneficiaryType]);

  const openCreateModal = () => {
    const defaultRes = selectableReservations[0];
    setCreateReservationId(defaultRes?.id ?? '');
    setCreateBeneficiaryType('EXTERNAL_PARTNER');
    const defaultPartner = allPartners.find((p) => p.isActive && !p.archivedAt);
    setCreateBeneficiaryId(defaultPartner?.id ?? '');
    setCreateRuleMode('AUTO');
    setCreateRuleId('');
    setCreateManualAmount('');
    setCreateManualReason('');
    setCreateManualTrigger(DEFAULT_COMMISSION_ELIGIBILITY_TRIGGER);
    setCreateError(null);
    setCreateModalOpen(true);
  };

  const handleCreateRecordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    const resId = createReservationId || selectableReservations[0]?.id;
    const benId = createBeneficiaryId || selectableBeneficiaries[0]?.id;
    if (!resId || !benId) {
      setCreateError('يرجى تحديد الحجز والمستفيد قبل التسجيل.');
      return;
    }

    if (createRuleMode === 'MANUAL') {
      const amt = Number(createManualAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        setCreateError('أدخل مبلغ عمولة مخصصاً أكبر من صفر.');
        return;
      }
      if (createManualReason.trim().length < 5) {
        setCreateError('يجب توثيق سبب التجاوز اليدوي (5 أحرف على الأقل).');
        return;
      }
    }

    setIsSubmitting(true);
    setCreateError(null);
    try {
      const res = await irmRepository.createCommissionRecord({
        reservationId: resId,
        beneficiaryType: createBeneficiaryType,
        beneficiaryId: benId,
        ruleId: createRuleMode === 'RULE' && createRuleId ? createRuleId : undefined,
        manualOverride:
          createRuleMode === 'MANUAL'
            ? {
                amount: Number(createManualAmount),
                reason: createManualReason.trim(),
                eligibilityTrigger: createManualTrigger,
              }
            : undefined,
      });
      if (!res.success) {
        setCreateError(res.messageAr);
      } else {
        toastBus.show(res.messageAr, 'success');
        setCreateModalOpen(false);
        if (res.data) setDetailRecordId(res.data.id);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustRecord || isSubmitting) return;
    const amt = Number(adjustNewAmount);
    if (!Number.isFinite(amt) || amt < 0) {
      setAdjustError('يرجى إدخال مبلغ عمولة صالح (غير سالب).');
      return;
    }
    if (adjustReason.trim().length < 5) {
      setAdjustError('يجب توثيق سبب التعديل (5 أحرف على الأقل).');
      return;
    }
    setIsSubmitting(true);
    setAdjustError(null);
    try {
      const res = await irmRepository.adjustCommissionRecord({
        commissionRecordId: adjustRecord.id,
        newAmount: amt,
        reason: adjustReason.trim(),
        expectedVersion: adjustRecord.version,
      });
      if (!res.success) {
        setAdjustError(res.messageAr);
      } else {
        toastBus.show(res.messageAr, 'success');
        setAdjustRecord(null);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleArchiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!archiveTargetRecord || isSubmitting) return;
    setIsSubmitting(true);
    setArchiveError(null);
    try {
      const res = await irmRepository.archiveSingleRecord({
        entityType: 'COMMISSION_RECORD',
        entityId: archiveTargetRecord.id,
        reason: archiveReason.trim(),
      });
      if (!res.success) {
        setArchiveError(res.messageAr);
      } else {
        toastBus.show(res.messageAr, 'success');
        setArchiveTargetRecord(null);
        setArchiveReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const detailRecord = useMemo(
    () => allRecords.find((r) => r.id === detailRecordId) ?? null,
    [allRecords, detailRecordId]
  );

  const detailLinkedLogs = useMemo(() => {
    if (!detailRecord) return [];
    return snapshot.auditLogs.filter((l) => l.entityId === detailRecord.id);
  }, [snapshot.auditLogs, detailRecord]);

  const detailLinkedPayouts = useMemo(() => {
    if (!detailRecord) return [];
    return (snapshot.commissionPayouts ?? []).filter((p) =>
      p.allocations.some((a) => a.commissionRecordId === detailRecord.id)
    );
  }, [snapshot.commissionPayouts, detailRecord]);

  const approvalPendingCount = useMemo(
    () => allRecords.filter((r) => !r.archivedAt && (r.status === 'ELIGIBLE' || r.requiresReapproval)).length,
    [allRecords]
  );
  const openClawbackCount = useMemo(
    () =>
      allRecords.filter(
        (r) => !r.archivedAt && r.status === 'CLAWBACK_DUE' && toCommissionCents(r.clawbackDueAmount) > 0
      ).length,
    [allRecords]
  );

  return (
    <div className="space-y-5" data-testid="commissions-center-view">
      {/* Top Hero Header & Navigation Sub-Tabs */}
      <div className="bg-white rounded-2xl border border-[#E2E0D8] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A] flex items-center gap-2">
              <Scale className="w-5 h-5 text-[#6E1423]" />
              <span>مركز إدارة العمولات التجارية والشركاء (Commission Management Center)</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              إدارة متكاملة للموظفين ووكالات السفر والشركاء والقواعد والاعتماد الثنائي والصرف والاسترداد والمقاصة والربحية (فصل صارم SAR / MAD).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8] text-[11px] font-semibold text-[#0F1D3A]">
              المستخدم: {caps.activeUser?.fullName ?? '—'} ({caps.activeRole?.nameAr ?? ''})
            </span>
            {caps.canCreateRecord && (
              <button
                type="button"
                data-testid="commission-create-record-btn"
                onClick={openCreateModal}
                className="px-3.5 py-2 rounded-xl bg-[#6E1423] hover:bg-[#58101c] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>تسجيل عمولة لحجز</span>
              </button>
            )}
          </div>
        </div>

        {/* Sub-Tabs */}
        <div className="flex flex-wrap items-center gap-1.5 bg-[#F1EFEA] p-1.5 rounded-xl border border-[#E2E0D8]">
          {(
            [
              { id: 'RECORDS', label: `سجل العمولات (${allRecords.filter((r) => !r.archivedAt).length})`, icon: ClipboardCheck },
              { id: 'APPROVALS', label: `الاعتماد والمراجعة (${approvalPendingCount})`, icon: ShieldCheck },
              { id: 'PAYOUTS', label: 'صرف العمولات', icon: Wallet },
              { id: 'CLAWBACKS', label: `الاسترداد والعكس (${openClawbackCount})`, icon: RotateCcw },
              { id: 'PARTNERS', label: `الشركاء والمستفيدون (${allPartners.length})`, icon: Users },
              { id: 'RULES', label: `قواعد العمولات (${allRules.length})`, icon: Sliders },
              { id: 'REPORTS', label: 'التقارير والربحية (9)', icon: FileBarChart },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`commissions-tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#0F1D3A] text-white shadow-xs'
                    : 'text-slate-700 hover:bg-white/80'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#C9A84C]' : ''}`} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action-Required & Financial Governance Enterprise KPI Strip */}
      <div
        data-testid="commissions-action-kpi-strip"
        className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${density.gridGap}`}
      >
        <EnterpriseKpiCard
          label="عمولات بانتظار المراجعة أو الاعتماد"
          value={approvalPendingCount}
          subtext="تتطلب اعتماداً قبل الصرف"
          tone="amber"
          onClick={() => setActiveTab('APPROVALS')}
        />
        <EnterpriseKpiCard
          label="المصروف المعتمد (Accrual Expense)"
          value={formatMoney(metricsData.byCurrency.SAR.totalAccruedApprovedExpense, 'SAR')}
          secondaryValue={formatMoney(metricsData.byCurrency.MAD.totalAccruedApprovedExpense, 'MAD')}
          subtext="مفصول صارماً حسب العملة"
          tone="navy"
          onClick={() => setActiveTab('RECORDS')}
        />
        <EnterpriseKpiCard
          label="المتبقي مستحق الصرف للشركاء"
          value={formatMoney(metricsData.byCurrency.SAR.remainingPayableAmount, 'SAR')}
          secondaryValue={formatMoney(metricsData.byCurrency.MAD.remainingPayableAmount, 'MAD')}
          subtext="عمولات معتمدة جاهزة للصرف"
          tone="emerald"
          onClick={() => setActiveTab('PAYOUTS')}
        />
        <EnterpriseKpiCard
          label="استردادات عمولات مفتوحة (Clawbacks)"
          value={openClawbackCount}
          subtext={`SAR: ${formatMoney(metricsData.byCurrency.SAR.clawbackDueAmount, 'SAR')} · MAD: ${formatMoney(metricsData.byCurrency.MAD.clawbackDueAmount, 'MAD')}`}
          tone="burgundy"
          onClick={() => setActiveTab('CLAWBACKS')}
        />
      </div>

      {/* Filters Bar (Shared on RECORDS and REPORTS so user filters affect KPIs + tables + reports) */}
      {(activeTab === 'RECORDS' || activeTab === 'REPORTS') && (
        <div className="bg-white rounded-2xl border border-[#E2E0D8] p-3.5 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
              <Filter className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>تصفية السجلات والمؤشرات (فترة / حالة / مستفيد / عملة)</span>
            </span>
            <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={includeArchived}
                onChange={(e) => setIncludeArchived(e.target.checked)}
              />
              <span>تضمين السجلات المؤرشفة</span>
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-2.5" />
              <input
                type="text"
                data-testid="commissions-search-input"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="بحث برقم العمولة، الحجز، المستفيد، القاعدة..."
                className="w-full rounded-lg border border-slate-300 ps-8 pe-3 py-1.5"
              />
            </div>
            <select
              data-testid="commissions-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="ALL">جميع الحالات</option>
              <option value="PROJECTED">متوقعة (PROJECTED)</option>
              <option value="ELIGIBLE">مؤهلة للاعتماد (ELIGIBLE)</option>
              <option value="REAPPROVAL_REQUIRED">تحتاج إعادة اعتماد</option>
              <option value="APPROVED">معتمدة (APPROVED)</option>
              <option value="PARTIALLY_PAID">مدفوعة جزئياً (PARTIALLY_PAID)</option>
              <option value="PAID">مدفوعة بالكامل (PAID)</option>
              <option value="CLAWBACK_DUE">استرداد مستحق (CLAWBACK_DUE)</option>
              <option value="CANCELLED">ملغاة (CANCELLED)</option>
              <option value="REVERSED">معكوسة (REVERSED)</option>
            </select>
            <select
              data-testid="commissions-beneficiary-type-filter"
              value={beneficiaryTypeFilter}
              onChange={(e) => setBeneficiaryTypeFilter(e.target.value as any)}
              className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="ALL">كل أنواع المستفيدين</option>
              <option value="EMPLOYEE">موظف مبيعات</option>
              <option value="TRAVEL_AGENCY">وكالة سفر</option>
              <option value="EXTERNAL_PARTNER">شريك خارجي</option>
              <option value="SUPPLIER_PARTY">طرف مورد</option>
            </select>
            <select
              data-testid="commissions-currency-filter"
              value={currencyFilter}
              onChange={(e) => setCurrencyFilter(e.target.value as any)}
              className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="ALL">العملات: SAR / MAD</option>
              <option value="SAR">SAR فقط</option>
              <option value="MAD">MAD فقط</option>
            </select>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="من تاريخ"
              className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
            />
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="إلى تاريخ"
              className="w-full min-w-0 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
            />
          </div>
          {(distinctBeneficiaries.length > 0 || searchQuery || statusFilter !== 'ALL' || currencyFilter !== 'ALL') && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={beneficiaryIdFilter}
                  onChange={(e) => setBeneficiaryIdFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 bg-white text-[11px]"
                >
                  <option value="ALL">جميع المستفيدين بالاسم</option>
                  {distinctBeneficiaries.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </select>
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as any)}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 bg-white text-[11px]"
                >
                  <option value="DATE_DESC">الأحدث أولاً</option>
                  <option value="AMOUNT_DESC">الأعلى مبلغاً</option>
                  <option value="REMAINING_DESC">الأعلى متبقي للصرف</option>
                </select>
              </div>
              {(searchQuery || statusFilter !== 'ALL' || beneficiaryTypeFilter !== 'ALL' || beneficiaryIdFilter !== 'ALL' || currencyFilter !== 'ALL' || dateFrom || dateTo) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('ALL');
                    setBeneficiaryTypeFilter('ALL');
                    setBeneficiaryIdFilter('ALL');
                    setCurrencyFilter('ALL');
                    setDateFrom('');
                    setDateTo('');
                  }}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer text-[11px]"
                >
                  إعادة ضبط الفلاتر
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 1: RECORDS + STRICT SAR/MAD KPIs */}
      {activeTab === 'RECORDS' && (
        <div className="space-y-4">
          {/* KPI Portfolios strictly separated SAR vs MAD */}
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            {(['SAR', 'MAD'] as const)
              .filter((cur) => currencyFilter === 'ALL' || currencyFilter === cur)
              .map((cur) => {
                const m = metricsData.byCurrency[cur];
                return (
                  <div
                    key={cur}
                    data-testid={`commissions-kpi-portfolio-${cur}`}
                    className="bg-white rounded-2xl border border-[#E2E0D8] p-4 space-y-3"
                  >
                    <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-2">
                      <span className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
                        <Landmark className="w-4 h-4 text-[#C9A84C]" />
                        <span>محفظة العمولات — {cur === 'SAR' ? 'الريال السعودي (SAR)' : 'الدرهم المغربي (MAD)'}</span>
                      </span>
                      <span className="font-mono text-xs text-slate-500">
                        إجمالي السجلات: {m.totalRecordsCount}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs font-mono tabular-nums">
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-[#E2E0D8]">
                        <span className="font-sans text-[11px] text-slate-500 block">
                          متوقعة (غير مستحقة) ({m.projectedCount})
                        </span>
                        <strong className="text-slate-800">{formatMoney(m.projectedAmount, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200">
                        <span className="font-sans text-[11px] text-amber-900 block">
                          مؤهلة للاعتماد ({m.eligibleCount})
                        </span>
                        <strong className="text-amber-950">{formatMoney(m.eligibleAmount, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200">
                        <span className="font-sans text-[11px] text-sky-900 block">
                          المصروف المعتمد (Accrual)
                        </span>
                        <strong className="text-sky-950">{formatMoney(m.totalAccruedApprovedExpense, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                        <span className="font-sans text-[11px] text-emerald-900 block">
                          المدفوع نقداً (Cash Out)
                        </span>
                        <strong className="text-[#0D684E]">{formatMoney(m.totalPaidCashOutflow, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                        <span className="font-sans text-[11px] text-indigo-900 block">
                          المتبقي مستحق الصرف
                        </span>
                        <strong className="text-indigo-950">{formatMoney(m.remainingPayableAmount, cur)}</strong>
                      </div>
                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                        <span className="font-sans text-[11px] text-rose-900 block">
                          Clawback مفتوح ({m.clawbackDueCount})
                        </span>
                        <strong className="text-rose-950">{formatMoney(m.clawbackDueAmount, cur)}</strong>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 font-mono bg-[#FAF8F5] px-3 py-2 rounded-xl border border-[#E2E0D8]">
                      <span>مدفوعة جزئياً: {m.partiallyPaidCount} ({formatMoney(m.partiallyPaidCashOutAmount, cur)})</span>
                      <span>إعادة اعتماد: {m.reapprovalCount}</span>
                      <span>محصّل/مقاصة استرداد: {formatMoney(m.clawbackCollectedCashAmount + m.clawbackOffsetSettledAmount, cur)}</span>
                      <span>ملغاة/معكوسة: {m.cancelledOrReversedCount}</span>
                    </div>
                  </div>
                );
              })}
          </div>

          <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-200 text-[11px] text-sky-900 flex items-center gap-2">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>
              <strong>وضوح محاسبي:</strong> المتوقعة (<span className="font-mono">PROJECTED</span>) تقديرية غير مخصومة من الربح؛ المصروف المعتمد (<span className="font-mono">Accrual Expense</span>) يمثّل إجمالي الاستحقاق المعتمد؛ والمدفوع نقداً (<span className="font-mono">Cash Outflow</span>) يمثّل ما خرج فعلياً من الخزينة دون تكرار خصمه من الربح.
            </span>
          </div>

          <EnterpriseWorkspaceToolbar
            testIdPrefix="commissions-workspace"
            systemPresets={COMMISSIONS_PRESETS}
            activePresetId={
              statusFilter === 'ELIGIBLE'
                ? 'ELIGIBLE'
                : statusFilter === 'APPROVED'
                  ? 'APPROVED'
                  : statusFilter === 'CLAWBACK_DUE'
                    ? 'CLAWBACK_DUE'
                    : currencyFilter === 'SAR'
                      ? 'SAR_ONLY'
                      : currencyFilter === 'MAD'
                        ? 'MAD_ONLY'
                        : 'ALL'
            }
            onSelectPreset={(preset) => {
              setStatusFilter((preset.filters.status as any) || 'ALL');
              setCurrencyFilter((preset.filters.currency as any) || 'ALL');
              commissionsWorkspace.setActiveSavedViewId(null);
            }}
            savedViews={commissionsWorkspace.savedViews}
            activeSavedViewId={commissionsWorkspace.activeSavedViewId}
            onApplySavedView={(view) => commissionsWorkspace.applySavedView(view)}
            onSaveCurrentView={(nameAr, setAsDefault) =>
              commissionsWorkspace.handleSaveCurrentView({
                nameAr,
                filters: { status: statusFilter, currency: currencyFilter, beneficiaryType: beneficiaryTypeFilter },
                searchQuery,
                setAsDefault,
              })
            }
            onRenameSavedView={commissionsWorkspace.handleRenameSavedView}
            onDuplicateSavedView={commissionsWorkspace.handleDuplicateSavedView}
            onSetDefaultSavedView={commissionsWorkspace.handleSetDefaultSavedView}
            onDeleteSavedView={commissionsWorkspace.handleDeleteSavedView}
            columns={commissionsWorkspace.columns}
            schemaById={commissionsWorkspace.schemaById}
            onToggleColumn={commissionsWorkspace.toggleColumnVisibility}
            onMoveColumn={commissionsWorkspace.moveColumn}
            onResizeColumn={commissionsWorkspace.resizeColumn}
            onResetColumns={commissionsWorkspace.resetColumnsToDefault}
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
                      labelAr: `الحالة: ${statusFilter}`,
                      onRemove: () => setStatusFilter('ALL'),
                    },
                  ]
                : []),
            ]}
            onClearAllFilters={() => {
              setSearchQuery('');
              setStatusFilter('ALL');
              setBeneficiaryTypeFilter('ALL');
              setBeneficiaryIdFilter('ALL');
              setCurrencyFilter('ALL');
              setDateFrom('');
              setDateTo('');
              commissionsWorkspace.setActiveSavedViewId(null);
            }}
          />

          {/* Central Commission Records Table */}
          <div className="bg-white rounded-2xl border border-[#E2E0D8] overflow-hidden">
            <div className="px-4 py-3 bg-[#FAF8F5] border-b border-[#E2E0D8] flex items-center justify-between">
              <h3 className="text-xs font-bold text-[#0F1D3A]">
                جدول سجلات العمولات ({sortedFilteredRecords.length})
              </h3>
            </div>

            {sortedFilteredRecords.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={ClipboardCheck}
                  title="لا توجد سجلات عمولات مطابقة"
                  description="يمكنك تسجيل عمولة جديدة لحجز أو تعديل معايير التصفية أو ضبط قواعد العمولات التلقائية."
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs" data-testid="commissions-records-table">
                  <thead className="bg-[#0F1D3A] text-white">
                    <tr>
                      {commissionsWorkspace.orderedVisibleColumns.map((col) => (
                        <th
                          key={col.columnId}
                          data-testid={`commissions-col-header-${col.columnId}`}
                          style={{
                            width: `${col.widthPx}px`,
                            minWidth: `${col.widthPx}px`,
                            maxWidth: `${col.widthPx}px`,
                          }}
                          className="px-3 py-2.5"
                        >
                          {col.schema.labelAr}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E0D8]">
                    {sortedFilteredRecords.map((rec) => {
                      const st = getCommissionRecordStatusDisplayPure(rec);
                      return (
                        <tr
                          key={rec.id}
                          data-testid={`commission-row-${rec.commissionNumber}`}
                          className="hover:bg-slate-50"
                        >
                          {commissionsWorkspace.orderedVisibleColumns.map((col) => {
                            const cellStyle = {
                              width: `${col.widthPx}px`,
                              minWidth: `${col.widthPx}px`,
                              maxWidth: `${col.widthPx}px`,
                            };
                            switch (col.columnId) {
                              case 'commissionNumber':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono font-bold text-[#0F1D3A]">
                                    <button
                                      type="button"
                                      onClick={() => setDetailRecordId(rec.id)}
                                      className="hover:underline text-[#6E1423] cursor-pointer"
                                    >
                                      {rec.commissionNumber}
                                    </button>
                                  </td>
                                );
                              case 'reservationNumber':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono">
                                    <button
                                      type="button"
                                      onClick={() => onNavigate('RESERVATIONS', rec.reservationId)}
                                      className="text-[#0F1D3A] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                    >
                                      <span>{rec.reservationNumber}</span>
                                      <ArrowUpRight className="w-3 h-3" />
                                    </button>
                                  </td>
                                );
                              case 'beneficiary':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                                    <div className="font-semibold text-[#0F1D3A]">{rec.beneficiaryName}</div>
                                    <div className="text-[10px] text-slate-500">
                                      {COMMISSION_BENEFICIARY_TYPE_LABELS_AR[rec.beneficiaryType]}
                                    </div>
                                  </td>
                                );
                              case 'ruleBasis':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 text-[11px]">
                                    <div className="font-mono text-slate-700">{rec.calculationSnapshot.ruleCode || 'MANUAL'}</div>
                                    <div className="text-[10px] text-slate-500">{rec.calculationSnapshot.calculationBasis}</div>
                                  </td>
                                );
                              case 'approvedAmount':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono font-bold text-[#0F1D3A] tabular-nums">
                                    {formatMoney(rec.currentApprovedAmount, rec.currency)}
                                  </td>
                                );
                              case 'paidAmount':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono text-[#0D684E] tabular-nums">
                                    {formatMoney(rec.paidAmount, rec.currency)}
                                  </td>
                                );
                              case 'remainingAmount':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono font-semibold text-indigo-900 tabular-nums">
                                    {formatMoney(rec.remainingPayableAmount, rec.currency)}
                                  </td>
                                );
                              case 'clawbackAmount':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono text-rose-800 tabular-nums">
                                    {toCommissionCents(rec.clawbackDueAmount) > 0
                                      ? formatMoney(rec.clawbackDueAmount, rec.currency)
                                      : '—'}
                                  </td>
                                );
                              case 'status':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                                    <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold border ${st.badgeClass}`}>
                                      {st.labelAr}
                                    </span>
                                    <div className="text-[9px] font-mono text-slate-400 mt-0.5">{st.subLabelAr}</div>
                                  </td>
                                );
                              case 'createdAt':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                                    {formatDate(rec.createdAt)}
                                  </td>
                                );
                              case 'actions':
                                return (
                                  <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        data-testid={`inspect-commission-${rec.commissionNumber}`}
                                        onClick={() => setDetailRecordId(rec.id)}
                                        title="تفاصيل ولقطة الاحتساب"
                                        className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#0F1D3A] cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5" />
                                      </button>
                                      {(caps.canManageRules || caps.canApprove) &&
                                        rec.status !== 'CANCELLED' &&
                                        rec.status !== 'REVERSED' &&
                                        !rec.archivedAt && (
                                          <button
                                            type="button"
                                            data-testid={`adjust-commission-${rec.commissionNumber}`}
                                            onClick={() => {
                                              setAdjustRecord(rec);
                                              setAdjustNewAmount(String(rec.currentApprovedAmount));
                                              setAdjustReason('');
                                              setAdjustError(null);
                                            }}
                                            title="تعديل موثق لمبلغ العمولة"
                                            className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 cursor-pointer"
                                          >
                                            <Edit3 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      {(rec.status === 'ELIGIBLE' || rec.requiresReapproval) && caps.canApprove && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setFocusOpRecordId(rec.id);
                                            setActiveTab('APPROVALS');
                                          }}
                                          title="انتقال للاعتماد"
                                          className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0D684E] cursor-pointer"
                                        >
                                          <ShieldCheck className="w-3.5 h-3.5" />
                                        </button>
                                      )}
                                      {(rec.status === 'APPROVED' || rec.status === 'PARTIALLY_PAID') &&
                                        toCommissionCents(rec.remainingPayableAmount) > 0 &&
                                        caps.canPayout && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setFocusOpRecordId(rec.id);
                                              setActiveTab('PAYOUTS');
                                            }}
                                            title="انتقال للصرف"
                                            className="p-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-900 cursor-pointer"
                                          >
                                            <Wallet className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      {caps.canArchive &&
                                        !rec.archivedAt &&
                                        (rec.status === 'PAID' || rec.status === 'CANCELLED' || rec.status === 'REVERSED') && (
                                          <button
                                            type="button"
                                            onClick={() => {
                                              setArchiveTargetRecord(rec);
                                              setArchiveReason('');
                                              setArchiveError(null);
                                            }}
                                            title="أرشفة السجل المكتمل/الملغى"
                                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 cursor-pointer"
                                          >
                                            <Archive className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                    </div>
                                  </td>
                                );
                              default:
                                return null;
                            }
                          })}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2, 3, 4: APPROVALS / PAYOUTS / CLAWBACKS */}
      {(activeTab === 'APPROVALS' || activeTab === 'PAYOUTS' || activeTab === 'CLAWBACKS') && (
        <CommissionsOperationsPanel
          mode={activeTab}
          snapshot={snapshot}
          onNavigate={onNavigate}
          onOpenRecordDetail={(recId) => setDetailRecordId(recId)}
          onOpenPrintModal={onOpenPrintModal}
          initialFocusRecordId={focusOpRecordId}
        />
      )}

      {/* TAB 5: PARTNERS */}
      {activeTab === 'PARTNERS' && (
        <CommissionsPartnersPanel
          snapshot={snapshot}
          onNavigate={onNavigate}
          onOpenRecordDetail={(recId) => setDetailRecordId(recId)}
        />
      )}

      {/* TAB 6: RULES */}
      {activeTab === 'RULES' && <CommissionsRulesPanel snapshot={snapshot} />}

      {/* TAB 7: 9 REPORTS */}
      {activeTab === 'REPORTS' && (
        <CommissionsReportsPanel
          snapshot={snapshot}
          filters={filters}
          onOpenRecordDetail={(recId) => setDetailRecordId(recId)}
          onNavigate={onNavigate}
          onOpenPrintModal={onOpenPrintModal}
        />
      )}

      {/* MODAL: Create Commission Record */}
      <UnifiedModal
        open={createModalOpen}
        onClose={() => setCreateModalOpen(false)}
        title="تسجيل عمولة جديدة لحجز"
        subtitle="تعتمد القيمة على القاعدة المطبّقة أو التجاوز اليدوي الموثق مع التقييم الآلي للاستحقاق"
        maxWidth="lg"
      >
        <form onSubmit={handleCreateRecordSubmit} className="space-y-3">
          {createError && <FeedbackBanner tone="error" message={createError} />}

          <div>
            <label className="block font-bold text-[#0F1D3A] mb-1">الحجز المرتبط *</label>
            <select
              data-testid="create-commission-reservation-select"
              value={createReservationId}
              onChange={(e) => setCreateReservationId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white text-xs font-semibold"
            >
              {selectableReservations.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reservationNumber} — {r.leadGuestName} — {formatMoney(r.totalSellAmount, r.currency)} ({r.status})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-[#0F1D3A] mb-1">نوع المستفيد *</label>
              <select
                data-testid="create-commission-bentype-select"
                value={createBeneficiaryType}
                onChange={(e) => {
                  const nextType = e.target.value as CommissionBeneficiaryType;
                  setCreateBeneficiaryType(nextType);
                  setCreateBeneficiaryId('');
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white text-xs"
              >
                <option value="EXTERNAL_PARTNER">شريك أو وسيط خارجي</option>
                <option value="EMPLOYEE">موظف مبيعات / حجز</option>
                <option value="TRAVEL_AGENCY">وكالة سفر</option>
                <option value="SUPPLIER_PARTY">طرف مورد</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-[#0F1D3A] mb-1">المستفيد *</label>
              <select
                data-testid="create-commission-ben-select"
                value={createBeneficiaryId || selectableBeneficiaries[0]?.id || ''}
                onChange={(e) => setCreateBeneficiaryId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white text-xs"
              >
                {selectableBeneficiaries.length === 0 ? (
                  <option value="">لا يوجد مستفيد نشط من هذا النوع</option>
                ) : (
                  selectableBeneficiaries.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          <div className="space-y-2 p-3 rounded-xl bg-[#FAF8F5] border border-slate-200">
            <div className="font-bold text-[#0F1D3A]">طريقة الاحتساب:</div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'AUTO', label: 'اختيار القاعدة تلقائياً بالأولوية والتخصص' },
                  { id: 'RULE', label: 'تحديد قاعدة محددة' },
                  { id: 'MANUAL', label: 'تجاوز يدوي موثق' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-testid={`create-commission-rule-mode-${m.id}`}
                  onClick={() => setCreateRuleMode(m.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                    createRuleMode === m.id
                      ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {createRuleMode === 'RULE' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  اختر القاعدة المطابقة ({activeCreateReservation?.currency ?? '—'})
                </label>
                <select
                  value={createRuleId}
                  onChange={(e) => setCreateRuleId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white text-xs"
                >
                  <option value="">-- اختر قاعدة --</option>
                  {selectableRulesForCreate.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.code} — {r.nameAr} ({COMMISSION_CALCULATION_MODEL_LABELS_AR[r.calculationBasis]})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {createRuleMode === 'MANUAL' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    المبلغ المخصص ({activeCreateReservation?.currency ?? ''}) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    data-testid="create-commission-manual-amount"
                    value={createManualAmount}
                    onChange={(e) => setCreateManualAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 font-mono text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">شرط الاستحقاق</label>
                  <select
                    data-testid="create-commission-manual-trigger"
                    value={createManualTrigger}
                    onChange={(e) => setCreateManualTrigger(e.target.value as CommissionEligibilityTrigger)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white text-xs"
                  >
                    {Object.entries(COMMISSION_ELIGIBILITY_TRIGGER_LABELS_AR).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">سبب المبلغ اليدوي (إلزامي) *</label>
                  <input
                    type="text"
                    data-testid="create-commission-manual-reason"
                    value={createManualReason}
                    onChange={(e) => setCreateManualReason(e.target.value)}
                    placeholder="اتفاق استثنائي موثق على هذا الحجز..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              data-testid="create-commission-submit-btn"
              disabled={isSubmitting || selectableBeneficiaries.length === 0}
              className="px-4 py-2 rounded-lg bg-[#6E1423] text-white font-bold cursor-pointer"
            >
              {isSubmitting ? 'جاري التسجيل...' : 'تسجيل العمولة'}
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* MODAL: Adjust Commission Amount */}
      <UnifiedModal
        open={Boolean(adjustRecord)}
        onClose={() => setAdjustRecord(null)}
        title="تعديل موثق لمبلغ العمولة"
        subtitle={adjustRecord ? `${adjustRecord.commissionNumber} — ${adjustRecord.beneficiaryName}` : ''}
        maxWidth="md"
      >
        <form onSubmit={handleAdjustSubmit} className="space-y-3">
          {adjustError && <FeedbackBanner tone="error" message={adjustError} />}
          {adjustRecord && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
              المبلغ الحالي: <strong>{formatMoney(adjustRecord.currentApprovedAmount, adjustRecord.currency)}</strong> · المدفوع: <strong>{formatMoney(adjustRecord.paidAmount, adjustRecord.currency)}</strong>. عند زيادة مبلغ عمولة معتمدة ستنتقل تلقائياً لحالة إعادة الاعتماد (<span className="font-mono">requiresReapproval</span>)، وعند تخفيضها لأقل من المدفوع يتولد <span className="font-mono">CLAWBACK_DUE</span>.
            </div>
          )}
          <div>
            <label className="block font-bold text-[#0F1D3A] mb-1">المبلغ الجديد ({adjustRecord?.currency})</label>
            <input
              type="number"
              step="0.01"
              min="0"
              data-testid="adjust-commission-amount-input"
              required
              value={adjustNewAmount}
              onChange={(e) => setAdjustNewAmount(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-xs"
            />
          </div>
          <div>
            <label className="block font-bold text-[#0F1D3A] mb-1">سبب التعديل الموثق (5 أحرف على الأقل)</label>
            <textarea
              rows={3}
              data-testid="adjust-commission-reason-input"
              required
              value={adjustReason}
              onChange={(e) => setAdjustReason(e.target.value)}
              placeholder="مراجعة اتفاقية أو تعديل فرق تكلفة..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdjustRecord(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              data-testid="adjust-commission-submit-btn"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white font-bold cursor-pointer"
            >
              اعتماد التعديل وتوثيقه
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* MODAL: Calculation Snapshot, Adjustments & Audit Trail Detail Drawer */}
      <UnifiedModal
        open={Boolean(detailRecord)}
        onClose={() => setDetailRecordId(null)}
        title={detailRecord ? `بطاقة سجل العمولة: ${detailRecord.commissionNumber}` : ''}
        subtitle={detailRecord ? `${detailRecord.beneficiaryName} · الحجز ${detailRecord.reservationNumber}` : ''}
        maxWidth="3xl"
        testId="commission-detail-modal"
      >
        {detailRecord && (
          <div className="space-y-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200">
              <div className="flex items-center gap-2">
                <span className={`px-2.5 py-1 rounded-md text-xs font-bold border ${getCommissionRecordStatusDisplayPure(detailRecord).badgeClass}`}>
                  {getCommissionRecordStatusDisplayPure(detailRecord).labelAr} ({getCommissionRecordStatusDisplayPure(detailRecord).subLabelAr})
                </span>
                {detailRecord.approvedViaSingleOwnerException && (
                  <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-bold">
                    اعتماد استثناء المستخدم الوحيد
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetailRecordId(null);
                  onNavigate('RESERVATIONS', detailRecord.reservationId);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold flex items-center gap-1 cursor-pointer"
              >
                <span>فتح الحجز ({detailRecord.reservationNumber})</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Financial Numbers Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono tabular-nums">
              <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200">
                <span className="font-sans text-[11px] text-slate-500 block">الأصلي عند الإنشاء</span>
                <strong>{formatMoney(detailRecord.originalCalculatedAmount, detailRecord.currency)}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200">
                <span className="font-sans text-[11px] text-slate-500 block">المبلغ الحالي المعتمد/المستحق</span>
                <strong className="text-[#0F1D3A]">{formatMoney(detailRecord.currentApprovedAmount, detailRecord.currency)}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                <span className="font-sans text-[11px] text-emerald-800 block">المدفوع نقداً</span>
                <strong className="text-[#0D684E]">{formatMoney(detailRecord.paidAmount, detailRecord.currency)}</strong>
              </div>
              <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                <span className="font-sans text-[11px] text-indigo-800 block">المتبقي للصرف / Clawback</span>
                <strong>
                  {toCommissionCents(detailRecord.clawbackDueAmount) > 0
                    ? `Clawback ${formatMoney(detailRecord.clawbackDueAmount, detailRecord.currency)}`
                    : formatMoney(detailRecord.remainingPayableAmount, detailRecord.currency)}
                </strong>
              </div>
            </div>

            {/* Frozen Calculation Snapshot */}
            <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2">
              <div className="font-bold text-[#0F1D3A]">لقطة الاحتساب المجمدة (Calculation Snapshot)</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                <div><strong>القاعدة:</strong> <span className="font-mono">{detailRecord.calculationSnapshot.ruleCode || 'MANUAL'}</span></div>
                <div><strong>نموذج الاحتساب:</strong> <span className="font-mono">{detailRecord.calculationSnapshot.calculationBasis}</span></div>
                <div><strong>وعاء البيع:</strong> <span className="font-mono">{detailRecord.calculationSnapshot.sellBaseMode}</span></div>
                <div><strong>وعاء الحساب:</strong> <span className="font-mono">{formatMoney(detailRecord.calculationSnapshot.computedBaseAmount, detailRecord.currency)}</span></div>
                <div><strong>النسبة / الثابت:</strong> <span className="font-mono">{detailRecord.calculationSnapshot.appliedRatePercent !== null ? `${detailRecord.calculationSnapshot.appliedRatePercent}%` : detailRecord.calculationSnapshot.appliedFixedAmount !== null ? formatMoney(detailRecord.calculationSnapshot.appliedFixedAmount, detailRecord.currency) : 'يدوي'}</span></div>
                <div><strong>نضج التوريد:</strong> {detailRecord.calculationSnapshot.isSupplyCostFinalized ? 'نهائي' : 'غير نهائي'}</div>
              </div>
              <div className="text-[11px] text-slate-700 pt-1 border-t border-slate-200">
                <strong>البيان:</strong> {detailRecord.calculationSnapshot.basisDescriptionAr}
              </div>
              <div className="text-[11px] text-slate-600 grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1">
                <span><strong>الإنشاء:</strong> {detailRecord.createdBy} ({formatDate(detailRecord.createdAt)})</span>
                <span><strong>الاعتماد:</strong> {detailRecord.approvedBy ? `${detailRecord.approvedBy} (${formatDate(detailRecord.approvedAt ?? '')})` : 'لم تُعتمد بعد'}</span>
              </div>
              {detailRecord.singleOwnerExceptionReason && (
                <div className="p-2 rounded bg-amber-50 border border-amber-200 text-amber-950 text-[11px]">
                  <strong>سبب استثناء المستخدم الوحيد:</strong> {detailRecord.singleOwnerExceptionReason}
                </div>
              )}
            </div>

            {/* Adjustments History */}
            <div className="space-y-1.5">
              <div className="font-bold text-[#0F1D3A]">سجل التعديلات والتسويات ({detailRecord.adjustments.length})</div>
              {detailRecord.adjustments.length === 0 ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-500">لا توجد تعديلات بعد الإنشاء.</div>
              ) : (
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200">
                  {detailRecord.adjustments.map((adj) => (
                    <div key={adj.id} className="p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div>
                        <span className="font-mono font-bold text-[#0F1D3A]">{adj.reasonType}</span>
                        <span className="mx-1.5 text-slate-400">·</span>
                        <span>{adj.reason}</span>
                        <div className="text-slate-500 mt-0.5">بواسطة {adj.performedBy} — {formatDate(adj.timestamp)}</div>
                      </div>
                      <div className="font-mono font-bold text-[#6E1423]">
                        {formatMoney(adj.previousAmount, detailRecord.currency)} → {formatMoney(adj.newAmount, detailRecord.currency)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Linked Payouts */}
            {detailLinkedPayouts.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-bold text-[#0F1D3A]">سندات الصرف المرتبطة ({detailLinkedPayouts.length})</div>
                <div className="border border-slate-200 rounded-xl divide-y divide-slate-200">
                  {detailLinkedPayouts.map((p) => (
                    <div key={p.id} className="p-2.5 flex items-center justify-between text-[11px]">
                      <span className="font-mono font-bold">{p.payoutNumber} ({formatDate(p.date)}) — {p.financialAccountName}</span>
                      <span className="font-mono font-bold text-[#0D684E]">{formatMoney(p.totalAmount, p.currency)} ({p.status})</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Audit Trail */}
            <div className="space-y-1.5">
              <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                <History className="w-3.5 h-3.5 text-[#C9A84C]" />
                <span>سجل التدقيق المرتبط ({detailLinkedLogs.length})</span>
              </div>
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-44 overflow-y-auto">
                {detailLinkedLogs.length === 0 ? (
                  <div className="p-3 text-slate-500">لا توجد سجلات تدقيق إضافية.</div>
                ) : (
                  detailLinkedLogs.map((l) => (
                    <div key={l.id} className="p-2.5 text-[11px]">
                      <div className="flex justify-between font-bold text-[#0F1D3A]">
                        <span>{l.userName}</span>
                        <span className="font-mono text-slate-500">{formatDate(l.timestamp)}</span>
                      </div>
                      <div className="text-slate-600 mt-0.5 break-words">{l.reason}</div>
                      <div className="font-mono text-[10px] text-slate-500 mt-0.5 break-all">{l.previousValue} → {l.newValue}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}
      </UnifiedModal>

      {/* MODAL: Archive Commission Record */}
      <UnifiedModal
        open={Boolean(archiveTargetRecord)}
        onClose={() => setArchiveTargetRecord(null)}
        title="أرشفة سجل عمولة"
        subtitle={archiveTargetRecord?.commissionNumber}
        maxWidth="md"
      >
        <form onSubmit={handleArchiveSubmit} className="space-y-3">
          {archiveError && <FeedbackBanner tone="error" message={archiveError} />}
          <p className="text-xs text-slate-600">
            الأرشفة عملية تنظيمية تحفظ كافة قيود العمولة والربحية وسجل التدقيق دون أي حذف.
          </p>
          <div>
            <label className="block font-bold text-[#0F1D3A] mb-1">سبب الأرشفة (إلزامي)</label>
            <textarea
              rows={3}
              required
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              placeholder="مثال: إغلاق فترة محاسبية بعد السداد الكامل..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setArchiveTargetRecord(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white font-bold cursor-pointer"
            >
              تأكيد الأرشفة
            </button>
          </div>
        </form>
      </UnifiedModal>
    </div>
  );
};
