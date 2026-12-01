import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowUpLeft,
  CheckCircle2,
  CheckSquare,
  Filter,
  Info,
  Layers,
  Lock,
  RefreshCw,
  Search,
  ShieldCheck,
  Square,
  XCircle,
} from 'lucide-react';
import type {
  ArchivableEntityType,
  ArchiveEligibilityEvaluation,
  ArchiveRecord,
  ArchiveRecordStatus,
  BulkArchiveOutcome,
  BulkArchiveTarget,
  NavigationModuleId,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  ARCHIVABLE_ENTITY_LABELS_AR,
  evaluateArchiveEligibilityPure,
  filterArchiveRecordsPure,
  getArchiveEntityLabelAr,
  listArchivableCandidatesPure,
  previewBulkArchivePure,
} from '../services/archiveEngine';
import { formatDate } from '../utils/formatDate';
import { UnifiedModal, toastBus } from '../utils/irmUiHelpers';

const ALL_ENTITY_TYPES: ArchivableEntityType[] = [
  'RESERVATION',
  'CONTRACT',
  'SALES_QUOTATION',
  'SUPPLIER_REQUEST',
  'CUSTOMER_INVOICE',
  'SUPPLIER_INVOICE',
  'EXPENSE',
  'CUSTOMER',
  'SUPPLIER',
  'HOTEL',
  'COMMISSION_RECORD',
  'COMMISSION_PARTNER',
  'COMMISSION_RULE',
];

function mapEntityToNavigationModule(entityType: ArchivableEntityType): NavigationModuleId {
  switch (entityType) {
    case 'RESERVATION':
      return 'RESERVATIONS';
    case 'CONTRACT':
      return 'CONTRACTS';
    case 'SALES_QUOTATION':
      return 'QUOTATIONS';
    case 'SUPPLIER_REQUEST':
      return 'SUPPLIER_REQUESTS';
    case 'CUSTOMER_INVOICE':
    case 'SUPPLIER_INVOICE':
      return 'FINANCE';
    case 'EXPENSE':
      return 'CASH_BANKS';
    case 'CUSTOMER':
      return 'CUSTOMERS';
    case 'SUPPLIER':
      return 'SUPPLIERS';
    case 'HOTEL':
      return 'HOTELS';
    case 'COMMISSION_RECORD':
    case 'COMMISSION_PARTNER':
    case 'COMMISSION_RULE':
      return 'COMMISSIONS';
    default:
      return 'DASHBOARD';
  }
}

interface ArchiveCenterViewProps {
  snapshot: IrmDatabaseSnapshot;
  onNavigateToEntity: (module: NavigationModuleId, entityId?: string) => void;
}

export const ArchiveCenterView: React.FC<ArchiveCenterViewProps> = ({
  snapshot,
  onNavigateToEntity,
}) => {
  const [activeTab, setActiveTab] = useState<'HISTORY' | 'ELIGIBILITY'>('HISTORY');

  // History filters
  const [historyEntityFilter, setHistoryEntityFilter] = useState<ArchivableEntityType | 'ALL'>('ALL');
  const [historyStatusFilter, setHistoryStatusFilter] = useState<ArchiveRecordStatus | 'ALL'>('ALL');
  const [historyUserFilter, setHistoryUserFilter] = useState<string>('ALL');
  const [historyDateFrom, setHistoryDateFrom] = useState('');
  const [historyDateTo, setHistoryDateTo] = useState('');
  const [historySearch, setHistorySearch] = useState('');

  // Eligibility & Bulk filters
  const [candEntityFilter, setCandEntityFilter] = useState<ArchivableEntityType | 'ALL'>('ALL');
  const [candEligibilityFilter, setCandEligibilityFilter] = useState<'ALL' | 'ELIGIBLE' | 'INELIGIBLE'>('ALL');
  const [candSearch, setCandSearch] = useState('');
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);

  // Modals
  const [singleArchiveTarget, setSingleArchiveTarget] = useState<ArchiveEligibilityEvaluation | null>(null);
  const [singleArchiveReason, setSingleArchiveReason] = useState('');
  const [singleRetentionRef, setSingleRetentionRef] = useState('');
  const [singleActionError, setSingleActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkReason, setBulkReason] = useState('');
  const [bulkRetentionRef, setBulkRetentionRef] = useState('');
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResultModal, setBulkResultModal] = useState<BulkArchiveOutcome | null>(null);

  const [restoreTarget, setRestoreTarget] = useState<ArchiveRecord | null>(null);
  const [restoreReason, setRestoreReason] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);

  const canView = useMemo(
    () => irmRepository.canCurrentUserPerformArchiveAction('VIEW'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot.activeUserId, snapshot.roles, snapshot.users]
  );
  const canArchive = useMemo(
    () => irmRepository.canCurrentUserPerformArchiveAction('ARCHIVE'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot.activeUserId, snapshot.roles, snapshot.users]
  );
  const canBulkArchive = useMemo(
    () => irmRepository.canCurrentUserPerformArchiveAction('BULK_ARCHIVE'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot.activeUserId, snapshot.roles, snapshot.users]
  );
  const canRestore = useMemo(
    () => irmRepository.canCurrentUserPerformArchiveAction('RESTORE'),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [snapshot.activeUserId, snapshot.roles, snapshot.users]
  );

  const allArchiveRecords = snapshot.archiveRecords || [];
  const filteredArchiveRecords = useMemo(
    () =>
      filterArchiveRecordsPure(allArchiveRecords, {
        entityType: historyEntityFilter,
        archiveStatus: historyStatusFilter,
        userId: historyUserFilter,
        dateFrom: historyDateFrom || undefined,
        dateTo: historyDateTo || undefined,
        searchQuery: historySearch,
      }),
    [
      allArchiveRecords,
      historyEntityFilter,
      historyStatusFilter,
      historyUserFilter,
      historyDateFrom,
      historyDateTo,
      historySearch,
    ]
  );

  const allCandidates = useMemo(
    () => listArchivableCandidatesPure(snapshot, candEntityFilter),
    [snapshot, candEntityFilter]
  );

  const filteredCandidates = useMemo(() => {
    const q = candSearch.trim().toLowerCase();
    return allCandidates.filter((c) => {
      if (candEligibilityFilter === 'ELIGIBLE' && !c.eligibility.eligible) return false;
      if (candEligibilityFilter === 'INELIGIBLE' && c.eligibility.eligible) return false;
      if (q) {
        const hay = [
          c.originalReference,
          c.displayTitleAr,
          c.relatedPartyLabelAr,
          c.currentStatus,
          c.eligibility.reasonAr,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allCandidates, candEligibilityFilter, candSearch]);

  const activeArchivedCount = allArchiveRecords.filter((r) => r.archiveStatus === 'ARCHIVED').length;
  const restoredCount = allArchiveRecords.filter((r) => r.archiveStatus === 'RESTORED').length;
  const eligibleCandidatesCount = allCandidates.filter((c) => c.eligibility.eligible).length;
  const ineligibleCandidatesCount = allCandidates.length - eligibleCandidatesCount;

  const selectedTargets: BulkArchiveTarget[] = useMemo(
    () =>
      selectedKeys.map((k) => {
        const [entityType, ...rest] = k.split('::');
        return {
          entityType: entityType as ArchivableEntityType,
          entityId: rest.join('::'),
        };
      }),
    [selectedKeys]
  );

  const liveBulkPreview = useMemo(
    () => previewBulkArchivePure(snapshot, selectedTargets),
    [snapshot, selectedTargets]
  );

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key]
    );
  };

  const selectAllEligibleVisible = () => {
    const eligibleKeys = filteredCandidates
      .filter((c) => c.eligibility.eligible)
      .map((c) => `${c.entityType}::${c.entityId}`);
    setSelectedKeys(eligibleKeys);
  };

  const handleConfirmSingleArchive = async () => {
    if (!singleArchiveTarget) return;
    setSingleActionError(null);
    setIsSubmitting(true);
    try {
      const outcome = await irmRepository.archiveSingleRecord({
        entityType: singleArchiveTarget.entityType,
        entityId: singleArchiveTarget.entityId,
        reason: singleArchiveReason,
        retentionPolicyRef: singleRetentionRef || undefined,
        expectedEntityVersion: singleArchiveTarget.entityVersion,
        idempotencyKey: `UI-ARC-${singleArchiveTarget.entityType}-${singleArchiveTarget.entityId}-${Date.now()}`,
      });
      if (!outcome.success) {
        setSingleActionError(outcome.messageAr);
        return;
      }
      toastBus.show(outcome.messageAr, 'success');
      setSingleArchiveTarget(null);
      setSingleArchiveReason('');
      setSingleRetentionRef('');
      setSelectedKeys((prev) =>
        prev.filter((k) => k !== `${singleArchiveTarget.entityType}::${singleArchiveTarget.entityId}`)
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmBulkArchive = async () => {
    setBulkError(null);
    setIsSubmitting(true);
    try {
      const outcome = await irmRepository.bulkArchiveRecords({
        targets: selectedTargets,
        reason: bulkReason,
        retentionPolicyRef: bulkRetentionRef || undefined,
        idempotencyKey: `UI-BULK-ARC-${Date.now()}`,
      });
      if (outcome.batchStatus === 'REJECTED') {
        setBulkError(outcome.messageAr);
        return;
      }
      setBulkModalOpen(false);
      setBulkReason('');
      setBulkRetentionRef('');
      setSelectedKeys([]);
      setBulkResultModal(outcome);
      toastBus.show(
        outcome.messageAr,
        outcome.batchStatus === 'COMPLETED' ? 'success' : 'warning'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoreError(null);
    setIsSubmitting(true);
    try {
      const outcome = await irmRepository.restoreArchivedRecord({
        archiveRecordId: restoreTarget.id,
        reason: restoreReason,
        expectedArchiveVersion: restoreTarget.version,
        idempotencyKey: `UI-RESTORE-ARC-${restoreTarget.id}-${Date.now()}`,
      });
      if (!outcome.success) {
        setRestoreError(outcome.messageAr);
        return;
      }
      toastBus.show(outcome.messageAr, 'success');
      setRestoreTarget(null);
      setRestoreReason('');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!canView.allowed) {
    return (
      <div
        className="bg-white rounded-xl border border-rose-200 p-6 text-center space-y-2"
        data-testid="archive-access-denied"
      >
        <Lock className="w-8 h-8 text-rose-600 mx-auto" />
        <h2 className="text-base font-bold text-[#0F1D3A]">صلاحية الوصول إلى مركز الأرشيف مقيدة</h2>
        <p className="text-xs text-slate-600">{canView.reasonAr}</p>
      </div>
    );
  }

  return (
    <div className="space-y-5" data-testid="archive-center-module">
      {/* Header & Historical Accounting Guarantee Banner */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Archive className="w-5 h-5 text-[#6B1D2F]" />
              <h2 className="text-lg font-extrabold text-[#0F1D3A]">
                مركز الأرشيف والسجلات التاريخية (Archive Center)
              </h2>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              تنظيم وحفظ السجلات المكتملة والمنتهية محلياً مع الحفاظ الكامل على سلامة الدفاتر المالية والمخزون والمرفقات وسجل التدقيق.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('HISTORY')}
              data-testid="archive-tab-history"
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'HISTORY'
                  ? 'bg-[#0F1D3A] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              سجل الأرشيف التاريخي ({allArchiveRecords.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('ELIGIBILITY')}
              data-testid="archive-tab-eligibility"
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                activeTab === 'ELIGIBILITY'
                  ? 'bg-[#6B1D2F] text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              معاينة الأهلية والأرشفة الجماعية ({eligibleCandidatesCount} مؤهل)
            </button>
          </div>
        </div>

        <div
          className="flex items-start gap-2.5 bg-emerald-50/80 border border-emerald-200 rounded-lg px-3.5 py-2.5 text-xs text-emerald-950"
          data-testid="archive-integrity-banner"
        >
          <ShieldCheck className="w-4 h-4 text-[#0D684E] shrink-0 mt-0.5" />
          <p className="leading-relaxed">
            <strong>الأرشفة عملية تنظيمية وليست حذفاً:</strong> تبقى جميع السجلات المؤرشفة جزءاً أصيلاً من
            التاريخ المحاسبي وكشوف حساب العملاء والموردين وتقارير الأعمار والربحية وحركات المخزون والمرفقات،
            ولا تؤدي الاستعادة أبداً إلى تكرار أي قيد مالي أو حركة مخزنية.
          </p>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-lg border border-slate-200 bg-[#FAF8F4] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500">سجلات مؤرشفة حالياً</p>
            <p className="text-lg font-extrabold text-[#0F1D3A]" data-testid="kpi-archived-count">
              {activeArchivedCount}
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-[#FAF8F4] px-3.5 py-2.5">
            <p className="text-[11px] text-slate-500">سجلات تمت استعادتها</p>
            <p className="text-lg font-extrabold text-[#0D684E]" data-testid="kpi-restored-count">
              {restoredCount}
            </p>
          </div>
          <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 px-3.5 py-2.5">
            <p className="text-[11px] text-emerald-800">سجلات مؤهلة للأرشفة</p>
            <p className="text-lg font-extrabold text-[#0D684E]" data-testid="kpi-eligible-count">
              {eligibleCandidatesCount}
            </p>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50/50 px-3.5 py-2.5">
            <p className="text-[11px] text-amber-800">سجلات نشطة / غير مؤهلة</p>
            <p className="text-lg font-extrabold text-amber-900" data-testid="kpi-ineligible-count">
              {ineligibleCandidatesCount}
            </p>
          </div>
        </div>
      </div>

      {/* TAB 1: ARCHIVE HISTORY & RESTORATION */}
      {activeTab === 'HISTORY' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
          {/* Filter Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="بحث بالرقم المرجعي، العميل، المورد، الفندق أو السبب..."
                data-testid="archive-history-search"
                className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
              />
            </div>
            <select
              value={historyEntityFilter}
              onChange={(e) => setHistoryEntityFilter(e.target.value as ArchivableEntityType | 'ALL')}
              data-testid="archive-history-entity-filter"
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">جميع أنواع السجلات</option>
              {ALL_ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ARCHIVABLE_ENTITY_LABELS_AR[t]}
                </option>
              ))}
            </select>
            <select
              value={historyStatusFilter}
              onChange={(e) => setHistoryStatusFilter(e.target.value as ArchiveRecordStatus | 'ALL')}
              data-testid="archive-history-status-filter"
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">جميع حالات الأرشفة</option>
              <option value="ARCHIVED">مؤرشف حالياً</option>
              <option value="RESTORED">تمت استعادته</option>
            </select>
            <select
              value={historyUserFilter}
              onChange={(e) => setHistoryUserFilter(e.target.value)}
              data-testid="archive-history-user-filter"
              className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="ALL">جميع المستخدمين</option>
              {snapshot.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.fullName}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={historyDateFrom}
                onChange={(e) => setHistoryDateFrom(e.target.value)}
                title="من تاريخ"
                data-testid="archive-history-date-from"
                className="w-1/2 px-2 py-2 text-[11px] border border-slate-200 rounded-lg bg-white"
              />
              <input
                type="date"
                value={historyDateTo}
                onChange={(e) => setHistoryDateTo(e.target.value)}
                title="إلى تاريخ"
                data-testid="archive-history-date-to"
                className="w-1/2 px-2 py-2 text-[11px] border border-slate-200 rounded-lg bg-white"
              />
            </div>
          </div>

          {/* Records List */}
          {filteredArchiveRecords.length === 0 ? (
            <div
              className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-8 text-center space-y-2"
              data-testid="archive-history-empty"
            >
              <Archive className="w-8 h-8 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-700">لا توجد سجلات مؤرشفة مطابقة لمعايير البحث</p>
              <p className="text-xs text-slate-500">
                انتقل إلى تبويب «معاينة الأهلية والأرشفة الجماعية» لمراجعة السجلات المكتملة المؤهلة للأرشفة الآمنة.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5" data-testid="archive-history-list">
              {filteredArchiveRecords.map((rec) => (
                <div
                  key={rec.id}
                  data-testid={`archive-record-card-${rec.id}`}
                  className="rounded-xl border border-slate-200 bg-white hover:border-slate-300 p-3.5 transition"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-[#0F1D3A] text-white text-[11px] font-bold">
                          {getArchiveEntityLabelAr(rec.entityType)}
                        </span>
                        <span className="font-mono text-xs font-extrabold text-[#6B1D2F]">
                          {rec.originalReference}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            rec.archiveStatus === 'ARCHIVED'
                              ? 'bg-slate-100 text-slate-800 border border-slate-300'
                              : 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                          }`}
                        >
                          {rec.archiveStatus === 'ARCHIVED' ? 'مؤرشف (تاريخي)' : 'تمت استعادته'}
                        </span>
                        <span className="text-[11px] text-slate-500">
                          الحالة السابقة: <strong>{rec.previousStatus}</strong>
                        </span>
                        {rec.retentionPolicyRef && (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-semibold">
                            سياسة الاحتفاظ: {rec.retentionPolicyRef}
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-[#0F1D3A] truncate">{rec.displayTitleAr}</p>
                      {rec.relatedPartyLabelAr && (
                        <p className="text-xs text-slate-600">{rec.relatedPartyLabelAr}</p>
                      )}
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-500">
                        <span>تاريخ الأرشفة: {formatDate(rec.archivedAt)}</span>
                        <span>بواسطة: {rec.archivedByUserName}</span>
                        <span>السبب: {rec.archiveReason}</span>
                      </div>
                      {rec.archiveStatus === 'RESTORED' && rec.restoredAt && (
                        <div className="text-[11px] text-[#0D684E] bg-emerald-50/70 rounded px-2.5 py-1 inline-block">
                          تمت الاستعادة بتاريخ {formatDate(rec.restoredAt)} بواسطة {rec.restoredByUserName} — السبب:{' '}
                          {rec.restoreReason}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateToEntity(mapEntityToNavigationModule(rec.entityType), rec.entityId)
                        }
                        data-testid={`archive-jump-btn-${rec.id}`}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <ArrowUpLeft className="w-3.5 h-3.5" />
                        الانتقال للسجل
                      </button>
                      {rec.archiveStatus === 'ARCHIVED' && canRestore.allowed && (
                        <button
                          type="button"
                          onClick={() => {
                            setRestoreTarget(rec);
                            setRestoreReason('');
                            setRestoreError(null);
                          }}
                          data-testid={`archive-restore-btn-${rec.id}`}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D684E] text-white text-xs font-bold hover:bg-[#0A533E] cursor-pointer"
                        >
                          <ArchiveRestore className="w-3.5 h-3.5" />
                          استعادة السجل
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: ELIGIBILITY PREVIEW & BULK ARCHIVE */}
      {activeTab === 'ELIGIBILITY' && (
        <div className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 flex-1">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={candSearch}
                  onChange={(e) => setCandSearch(e.target.value)}
                  placeholder="بحث في السجلات المرشحة..."
                  data-testid="archive-candidates-search"
                  className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
                />
              </div>
              <select
                value={candEntityFilter}
                onChange={(e) => {
                  setCandEntityFilter(e.target.value as ArchivableEntityType | 'ALL');
                  setSelectedKeys([]);
                }}
                data-testid="archive-candidates-entity-filter"
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">جميع الكيانات ({allCandidates.length})</option>
                {ALL_ENTITY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {ARCHIVABLE_ENTITY_LABELS_AR[t]}
                  </option>
                ))}
              </select>
              <select
                value={candEligibilityFilter}
                onChange={(e) =>
                  setCandEligibilityFilter(e.target.value as 'ALL' | 'ELIGIBLE' | 'INELIGIBLE')
                }
                data-testid="archive-candidates-eligibility-filter"
                className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
              >
                <option value="ALL">جميع حالات الأهلية</option>
                <option value="ELIGIBLE">مؤهل للأرشفة فقط</option>
                <option value="INELIGIBLE">غير مؤهل (عرض الأسباب)</option>
              </select>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={selectAllEligibleVisible}
                data-testid="select-all-eligible-btn"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                <CheckSquare className="w-3.5 h-3.5 text-[#0D684E]" />
                تحديد كل المؤهل
              </button>
              {selectedKeys.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedKeys([])}
                  className="px-2.5 py-2 rounded-lg text-xs text-slate-500 hover:bg-slate-100 cursor-pointer"
                >
                  إلغاء التحديد ({selectedKeys.length})
                </button>
              )}
              {canBulkArchive.allowed && (
                <button
                  type="button"
                  disabled={selectedKeys.length === 0}
                  onClick={() => {
                    setBulkReason('');
                    setBulkRetentionRef('');
                    setBulkError(null);
                    setBulkModalOpen(true);
                  }}
                  data-testid="open-bulk-archive-modal-btn"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#6B1D2F] text-white text-xs font-bold hover:bg-[#571726] disabled:opacity-40 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  معاينة وأرشفة جماعية ({selectedKeys.length})
                </button>
              )}
            </div>
          </div>

          {/* Candidate List */}
          <div className="space-y-2" data-testid="archive-candidates-list">
            {filteredCandidates.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                لا توجد سجلات غير مؤرشفة مطابقة للتصفية الحالية.
              </div>
            ) : (
              filteredCandidates.map((cand) => {
                const key = `${cand.entityType}::${cand.entityId}`;
                const isSelected = selectedKeys.includes(key);
                const el = cand.eligibility;
                return (
                  <div
                    key={key}
                    data-testid={`archive-candidate-${cand.entityType}-${cand.entityId}`}
                    className={`rounded-xl border p-3.5 transition ${
                      el.eligible
                        ? 'border-emerald-200 bg-emerald-50/20 hover:border-emerald-300'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleSelectKey(key)}
                          data-testid={`select-candidate-${cand.entityType}-${cand.entityId}`}
                          className="mt-0.5 text-slate-500 hover:text-[#0F1D3A] cursor-pointer shrink-0"
                          aria-label={`تحديد ${cand.originalReference}`}
                        >
                          {isSelected ? (
                            <CheckSquare className="w-4 h-4 text-[#6B1D2F]" />
                          ) : (
                            <Square className="w-4 h-4" />
                          )}
                        </button>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[11px] font-bold">
                              {getArchiveEntityLabelAr(cand.entityType)}
                            </span>
                            <span className="font-mono text-xs font-extrabold text-[#0F1D3A]">
                              {cand.originalReference}
                            </span>
                            <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                              {cand.currentStatus}
                            </span>
                            {cand.recordDate && (
                              <span className="text-[11px] text-slate-500">
                                {formatDate(cand.recordDate)}
                              </span>
                            )}
                            {el.eligible ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 text-[#0D684E] text-[11px] font-bold">
                                <CheckCircle2 className="w-3 h-3" />
                                مؤهل للأرشفة
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[11px] font-bold">
                                <XCircle className="w-3 h-3" />
                                غير مؤهل حالياً
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-bold text-slate-900">{cand.displayTitleAr}</p>
                          <p
                            className={`text-[11px] leading-relaxed ${
                              el.eligible ? 'text-emerald-800' : 'text-rose-700'
                            }`}
                          >
                            {el.reasonAr}
                          </p>
                          {!el.eligible && el.requiredActionAr && (
                            <p className="text-[11px] text-slate-600 flex items-center gap-1">
                              <Info className="w-3 h-3 text-amber-600 shrink-0" />
                              <span>
                                <strong>الإجراء المطلوب:</strong> {el.requiredActionAr}
                              </span>
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateToEntity(
                              mapEntityToNavigationModule(cand.entityType),
                              cand.entityId
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-[11px] font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          معاينة السجل
                        </button>
                        {el.eligible && canArchive.allowed && (
                          <button
                            type="button"
                            onClick={() => {
                              setSingleArchiveTarget(el);
                              setSingleArchiveReason('');
                              setSingleRetentionRef('');
                              setSingleActionError(null);
                            }}
                            data-testid={`archive-single-btn-${cand.entityType}-${cand.entityId}`}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold hover:bg-[#192D55] cursor-pointer"
                          >
                            <Archive className="w-3.5 h-3.5" />
                            أرشفة
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Single Archive Modal */}
      <UnifiedModal
        open={Boolean(singleArchiveTarget)}
        onClose={() => setSingleArchiveTarget(null)}
        title="تأكيد أرشفة السجل التاريخي"
        subtitle={
          singleArchiveTarget
            ? `${getArchiveEntityLabelAr(singleArchiveTarget.entityType)} — ${singleArchiveTarget.originalReference}`
            : ''
        }
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setSingleArchiveTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isSubmitting || singleArchiveReason.trim().length < 5}
              onClick={handleConfirmSingleArchive}
              data-testid="confirm-single-archive-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6B1D2F] text-white text-xs font-bold hover:bg-[#571726] disabled:opacity-40 cursor-pointer"
            >
              <Archive className="w-3.5 h-3.5" />
              اعتماد الأرشفة الآمنة
            </button>
          </div>
        }
      >
        {singleArchiveTarget && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-emerald-950 space-y-1">
              <p className="font-bold">{singleArchiveTarget.displayTitleAr}</p>
              <p>{singleArchiveTarget.reasonAr}</p>
              <p className="text-[11px] text-emerald-800">
                تبقى القيود المالية وكشوف الحساب والمخزون والمرفقات محفوظة بالكامل دون حذف.
              </p>
            </div>
            {singleActionError && (
              <div
                className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-800 font-bold"
                data-testid="single-archive-error"
              >
                {singleActionError}
              </div>
            )}
            <div className="space-y-1">
              <label className="block font-bold text-[#0F1D3A]">
                سبب الأرشفة (إلزامي لسجل التدقيق — 5 أحرف على الأقل) *
              </label>
              <textarea
                rows={3}
                value={singleArchiveReason}
                onChange={(e) => setSingleArchiveReason(e.target.value)}
                placeholder="مثال: إغلاق مالي وتشغيلي كامل لموسم العمرة — نقل إلى السجل التاريخي"
                data-testid="single-archive-reason-input"
                className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
              />
            </div>
            <div className="space-y-1">
              <label className="block font-bold text-slate-700">
                مرجع سياسة الاحتفاظ (اختياري — دون حذف تلقائي)
              </label>
              <input
                type="text"
                value={singleRetentionRef}
                onChange={(e) => setSingleRetentionRef(e.target.value)}
                placeholder="مثال: FISCAL_7Y_READONLY"
                data-testid="single-archive-retention-input"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
              />
            </div>
          </div>
        )}
      </UnifiedModal>

      {/* Bulk Archive Preview & Confirm Modal */}
      <UnifiedModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        title="معاينة وتأكيد الأرشفة الجماعية الآمنة"
        subtitle={`إجمالي المحدد: ${liveBulkPreview.totalRequested} سجل — مؤهل: ${liveBulkPreview.eligibleCount} | سيتم تجاوزه: ${liveBulkPreview.ineligibleCount}`}
        maxWidth="2xl"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setBulkModalOpen(false)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isSubmitting || bulkReason.trim().length < 5 || liveBulkPreview.totalRequested === 0}
              onClick={handleConfirmBulkArchive}
              data-testid="confirm-bulk-archive-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#6B1D2F] text-white text-xs font-bold hover:bg-[#571726] disabled:opacity-40 cursor-pointer"
            >
              <Layers className="w-3.5 h-3.5" />
              تنفيذ الأرشفة الجماعية ({liveBulkPreview.eligibleCount} مؤهل)
            </button>
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          {bulkError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-800 font-bold">
              {bulkError}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3">
              <p className="text-[11px] text-emerald-800">سيتم أرشفتها بأمان</p>
              <p className="text-base font-extrabold text-[#0D684E]">{liveBulkPreview.eligibleCount}</p>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-200 p-3">
              <p className="text-[11px] text-amber-800">سيتم تجاوزها (غير مؤهلة)</p>
              <p className="text-base font-extrabold text-amber-900">{liveBulkPreview.ineligibleCount}</p>
            </div>
          </div>

          {liveBulkPreview.ineligibleItems.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-1.5 max-h-40 overflow-y-auto">
              <p className="font-bold text-amber-950">السجلات التي سيتم تجاوزها تلقائياً:</p>
              {liveBulkPreview.ineligibleItems.map((it) => (
                <div key={`${it.entityType}-${it.entityId}`} className="text-[11px] text-amber-900">
                  <strong>{it.originalReference}:</strong> {it.reasonAr}
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1">
            <label className="block font-bold text-[#0F1D3A]">
              سبب الأرشفة الجماعية (إلزامي — 5 أحرف على الأقل) *
            </label>
            <textarea
              rows={2}
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              placeholder="مثال: أرشفة جماعية لسجلات الربع المغلق بعد المراجعة المحاسبية"
              data-testid="bulk-archive-reason-input"
              className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
            />
          </div>

          <div className="space-y-1">
            <label className="block font-bold text-slate-700">مرجع سياسة الاحتفاظ (اختياري)</label>
            <input
              type="text"
              value={bulkRetentionRef}
              onChange={(e) => setBulkRetentionRef(e.target.value)}
              placeholder="مثال: FISCAL_7Y_READONLY"
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
            />
          </div>
        </div>
      </UnifiedModal>

      {/* Bulk Archive Result Report Modal */}
      <UnifiedModal
        open={Boolean(bulkResultModal)}
        onClose={() => setBulkResultModal(null)}
        title="تقرير نتائج الأرشفة الجماعية"
        subtitle={bulkResultModal?.messageAr || ''}
        maxWidth="2xl"
        footer={
          <button
            type="button"
            onClick={() => setBulkResultModal(null)}
            className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold cursor-pointer"
          >
            إغلاق التقرير
          </button>
        }
      >
        {bulkResultModal && (
          <div className="space-y-2 text-xs max-h-72 overflow-y-auto" data-testid="bulk-archive-result-report">
            {bulkResultModal.results.map((item) => (
              <div
                key={`${item.entityType}-${item.entityId}`}
                className={`rounded-lg border p-2.5 ${
                  item.status === 'ARCHIVED'
                    ? 'border-emerald-200 bg-emerald-50/50 text-emerald-950'
                    : 'border-amber-200 bg-amber-50/60 text-amber-950'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold font-mono">{item.originalReference}</span>
                  <span className="text-[11px] font-bold">
                    {item.status === 'ARCHIVED' ? 'تمت الأرشفة' : 'تم التجاوز'}
                  </span>
                </div>
                <p className="text-[11px] mt-0.5">{item.reasonAr}</p>
                {item.requiredActionAr && (
                  <p className="text-[11px] text-slate-700 mt-0.5">
                    <strong>الإجراء المطلوب:</strong> {item.requiredActionAr}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </UnifiedModal>

      {/* Restore Archived Record Modal */}
      <UnifiedModal
        open={Boolean(restoreTarget)}
        onClose={() => setRestoreTarget(null)}
        title="تأكيد استعادة سجل من الأرشيف"
        subtitle={
          restoreTarget
            ? `${getArchiveEntityLabelAr(restoreTarget.entityType)} — ${restoreTarget.originalReference}`
            : ''
        }
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setRestoreTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isSubmitting || restoreReason.trim().length < 5}
              onClick={handleConfirmRestore}
              data-testid="confirm-restore-archive-btn"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0D684E] text-white text-xs font-bold hover:bg-[#0A533E] disabled:opacity-40 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              تأكيد الاستعادة الآمنة
            </button>
          </div>
        }
      >
        {restoreTarget && (
          <div className="space-y-3 text-xs">
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-emerald-950 space-y-1">
              <p className="font-bold">{restoreTarget.displayTitleAr}</p>
              <p className="text-[11px]">
                ستعيد هذه العملية إظهار السجل في قوائم العمل النشطة مع الاحتفاظ الكامل بجميع قيوده
                السابقة دون إنشاء أو تكرار أي حركة مالية أو مخزنية.
              </p>
            </div>
            {restoreError && (
              <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-800 font-bold">
                {restoreError}
              </div>
            )}
            <div className="space-y-1">
              <label className="block font-bold text-[#0F1D3A]">
                سبب الاستعادة (إلزامي لسجل التدقيق — 5 أحرف على الأقل) *
              </label>
              <textarea
                rows={3}
                value={restoreReason}
                onChange={(e) => setRestoreReason(e.target.value)}
                placeholder="مثال: حاجة لإعادة مراجعة السجل ضمن ملف المتابعة الحالي"
                data-testid="restore-archive-reason-input"
                className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
              />
            </div>
          </div>
        )}
      </UnifiedModal>
    </div>
  );
};

// ============================================================================
// NON-INTRUSIVE CONTEXTUAL ARCHIVE ACTION BUTTON FOR EXISTING ENTITY VIEWS
// ============================================================================

interface RecordArchiveActionButtonProps {
  snapshot: IrmDatabaseSnapshot;
  entityType: ArchivableEntityType;
  entityId: string;
  compact?: boolean;
}

export const RecordArchiveActionButton: React.FC<RecordArchiveActionButtonProps> = ({
  snapshot,
  entityType,
  entityId,
  compact = false,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const activeArchiveRecord = useMemo(
    () =>
      (snapshot.archiveRecords || []).find(
        (r) => r.entityType === entityType && r.entityId === entityId && r.archiveStatus === 'ARCHIVED'
      ) || null,
    [snapshot.archiveRecords, entityType, entityId]
  );

  const eligibility = useMemo(
    () => evaluateArchiveEligibilityPure(snapshot, entityType, entityId),
    [snapshot, entityType, entityId]
  );

  const canArchive = irmRepository.canCurrentUserPerformArchiveAction('ARCHIVE').allowed;
  const canRestore = irmRepository.canCurrentUserPerformArchiveAction('RESTORE').allowed;

  if (!canArchive && !activeArchiveRecord) return null;

  const handleSubmit = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      if (activeArchiveRecord) {
        const res = await irmRepository.restoreArchivedRecord({
          archiveRecordId: activeArchiveRecord.id,
          reason,
          expectedArchiveVersion: activeArchiveRecord.version,
          idempotencyKey: `CTX-RESTORE-${activeArchiveRecord.id}-${Date.now()}`,
        });
        if (!res.success) {
          setErrorMsg(res.messageAr);
          return;
        }
        toastBus.show(res.messageAr, 'success');
      } else {
        const res = await irmRepository.archiveSingleRecord({
          entityType,
          entityId,
          reason,
          expectedEntityVersion: eligibility.entityVersion,
          idempotencyKey: `CTX-ARC-${entityType}-${entityId}-${Date.now()}`,
        });
        if (!res.success) {
          setErrorMsg(res.messageAr);
          return;
        }
        toastBus.show(res.messageAr, 'success');
      }
      setModalOpen(false);
      setReason('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setReason('');
          setErrorMsg(null);
          setModalOpen(true);
        }}
        data-testid={`record-archive-action-${entityType}-${entityId}`}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-bold transition cursor-pointer ${
          compact ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
        } ${
          activeArchiveRecord
            ? 'border-emerald-300 bg-emerald-50 text-[#0D684E] hover:bg-emerald-100'
            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
        }`}
      >
        {activeArchiveRecord ? (
          <>
            <ArchiveRestore className="w-3.5 h-3.5" />
            مؤرشف — استعادة
          </>
        ) : (
          <>
            <Archive className="w-3.5 h-3.5" />
            أرشفة السجل
          </>
        )}
      </button>

      <UnifiedModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={activeArchiveRecord ? 'استعادة سجل من الأرشيف' : 'أرشفة السجل التاريخي'}
        subtitle={`${getArchiveEntityLabelAr(entityType)} — ${eligibility.originalReference}`}
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600 cursor-pointer"
            >
              إغلاق
            </button>
            {activeArchiveRecord ? (
              canRestore && (
                <button
                  type="button"
                  disabled={busy || reason.trim().length < 5}
                  onClick={handleSubmit}
                  data-testid="ctx-confirm-restore-btn"
                  className="px-4 py-2 rounded-lg bg-[#0D684E] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  تأكيد الاستعادة
                </button>
              )
            ) : (
              eligibility.eligible && (
                <button
                  type="button"
                  disabled={busy || reason.trim().length < 5}
                  onClick={handleSubmit}
                  data-testid="ctx-confirm-archive-btn"
                  className="px-4 py-2 rounded-lg bg-[#6B1D2F] text-white text-xs font-bold disabled:opacity-40 cursor-pointer"
                >
                  تأكيد الأرشفة
                </button>
              )
            )}
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          {activeArchiveRecord ? (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-emerald-950 space-y-1">
              <p className="font-bold">هذا السجل مؤرشف منذ {formatDate(activeArchiveRecord.archivedAt)}</p>
              <p className="text-[11px]">سبب الأرشفة السابق: {activeArchiveRecord.archiveReason}</p>
            </div>
          ) : eligibility.eligible ? (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-emerald-950 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#0D684E]" />
                السجل مؤهل للأرشفة الآمنة
              </p>
              <p className="text-[11px]">{eligibility.reasonAr}</p>
            </div>
          ) : (
            <div
              className="rounded-lg bg-amber-50 border border-amber-200 p-3 text-amber-950 space-y-1.5"
              data-testid="ctx-archive-ineligible-box"
            >
              <p className="font-bold flex items-center gap-1.5 text-rose-700">
                <XCircle className="w-4 h-4" />
                السجل غير مؤهل للأرشفة حالياً
              </p>
              <p>{eligibility.reasonAr}</p>
              {eligibility.requiredActionAr && (
                <p className="text-[11px] text-slate-700">
                  <strong>الإجراء المطلوب:</strong> {eligibility.requiredActionAr}
                </p>
              )}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-2.5 text-rose-800 font-bold">
              {errorMsg}
            </div>
          )}

          {(activeArchiveRecord ? canRestore : eligibility.eligible) && (
            <div className="space-y-1">
              <label className="block font-bold text-[#0F1D3A]">
                {activeArchiveRecord ? 'سبب الاستعادة' : 'سبب الأرشفة'} (إلزامي — 5 أحرف على الأقل) *
              </label>
              <textarea
                rows={3}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="ctx-archive-reason-input"
                className="w-full p-2.5 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0F1D3A]"
              />
            </div>
          )}
        </div>
      </UnifiedModal>
    </>
  );
};
