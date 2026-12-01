import React, { useMemo, useState } from 'react';
import type {
  SalesQuotation,
  SalesQuotationStatus,
  CurrencyCode,
  SupplySourceType,
  Customer,
  Hotel,
  Supplier,
  BookingStatus,
  TaxAndFeeBeneficiaryClassification,
} from '../types/irm';
import { irmRepository } from '../repositories/irmRepository';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { buildReservationTaxSummaryPure } from '../services/taxAndFeeEngine';
import { addDaysToIsoDate, formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import { UnifiedModal, toastBus, useUiDensity } from '../utils/irmUiHelpers';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';
import { RecordArchiveActionButton } from './ArchiveCenterView';
import type { TableColumnSchema } from '../services/personalizedWorkspaceService';
import {
  EnterpriseWorkspaceToolbar,
  usePersonalizedTableWorkspace,
  type SystemViewPreset,
} from './EnterpriseWorkspaceToolbar';

const QUOTATIONS_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'quotationNumber', labelAr: 'رقم العرض', required: true, defaultVisible: true, defaultWidthPx: 145 },
  { id: 'customerName', labelAr: 'العميل / الوكالة', required: true, defaultVisible: true, defaultWidthPx: 200 },
  { id: 'hotelName', labelAr: 'الفندق', defaultVisible: true, defaultWidthPx: 200 },
  { id: 'supplierName', labelAr: 'المورد / المصدر', defaultVisible: false, defaultWidthPx: 170 },
  { id: 'stayDates', labelAr: 'تواريخ الإقامة', defaultVisible: true, defaultWidthPx: 195 },
  { id: 'totalAmount', labelAr: 'إجمالي المبلغ', required: true, defaultVisible: true, defaultWidthPx: 175 },
  { id: 'status', labelAr: 'الحالة', required: true, defaultVisible: true, defaultWidthPx: 140 },
  { id: 'actions', labelAr: 'الإجراءات', required: true, defaultVisible: true, defaultWidthPx: 230 },
];

const QUOTATIONS_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كافة عروض الأسعار', filters: { status: 'ALL' } },
  { id: 'DRAFT', nameAr: 'مسودات قيد الإعداد', filters: { status: 'DRAFT' } },
  { id: 'ISSUED', nameAr: 'عروض صادرة للمتابعة', filters: { status: 'ISSUED' } },
  { id: 'ACCEPTED', nameAr: 'عروض مقبولة للتحويل', filters: { status: 'ACCEPTED' } },
  { id: 'CONVERTED', nameAr: 'عروض محولة إلى حجوزات', filters: { status: 'CONVERTED' } },
];

interface SalesQuotationsPanelProps {
  snapshot?: IrmDatabaseSnapshot;
  onRefresh: () => void;
  quotations: SalesQuotation[];
  customers: Customer[];
  hotels: Hotel[];
  suppliers: Supplier[];
}

export const SalesQuotationsPanel: React.FC<SalesQuotationsPanelProps> = ({
  snapshot,
  onRefresh,
  quotations,
  customers,
  hotels,
  suppliers,
}) => {
  const effectiveSnapshot = snapshot ?? irmRepository.getSnapshot();
  const contracts = effectiveSnapshot.contracts ?? [];
  const activeTaxRules = useMemo(
    () => (effectiveSnapshot.taxAndFeeRules ?? []).filter((r) => r.isActive),
    [effectiveSnapshot.taxAndFeeRules]
  );

  const { mode: densityMode, setMode: setDensityMode } = useUiDensity();
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedQuotation, setSelectedQuotation] = useState<SalesQuotation | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [isConvertModalOpen, setIsConvertModalOpen] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const activeUser = irmRepository.getActiveUser();
  const currentUserId = activeUser?.id || 'USR-SUPER-ADMIN';
  const quotationsWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'quotations_table',
    module: 'QUOTATIONS',
    schema: QUOTATIONS_TABLE_SCHEMA,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: QUOTATIONS_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
      if (view.densityMode) setDensityMode(view.densityMode);
      const st = view.filters?.status;
      if (typeof st === 'string') setStatusFilter(st);
    },
  });

  // In-app Cancel Quotation Modal state (replaces window.prompt per SOUL.md)
  const [cancelTargetQuotation, setCancelTargetQuotation] = useState<SalesQuotation | null>(null);
  const [cancelReason, setCancelReason] = useState<string>('إلغاء بناءً على طلب العميل');
  const [isCancelling, setIsCancelling] = useState<boolean>(false);

  // Create Form State
  const [customerId, setCustomerId] = useState<string>(customers[0]?.id || '');
  const [supplyType, setSupplyType] = useState<SupplySourceType>('CONTRACT');
  const [contractId, setContractId] = useState<string>(contracts[0]?.id || '');
  const [hotelId, setHotelId] = useState<string>(contracts[0]?.hotelId || hotels[0]?.id || '');
  const [supplierId, setSupplierId] = useState<string>(contracts[0]?.supplierId || suppliers[0]?.id || '');
  const [currency, setCurrency] = useState<CurrencyCode>(contracts[0]?.currency || 'SAR');
  const [checkIn, setCheckIn] = useState<string>(() => addDaysToIsoDate(getCurrentLocalIsoDate(), 2));
  const [checkOut, setCheckOut] = useState<string>(() => addDaysToIsoDate(getCurrentLocalIsoDate(), 6));
  const [expiryDate, setExpiryDate] = useState<string>(() => addDaysToIsoDate(getCurrentLocalIsoDate(), 10));
  const [roomTypeId, setRoomTypeId] = useState<string>(
    hotels.find((h) => h.id === (contracts[0]?.hotelId || hotels[0]?.id))?.roomTypes[0]?.id ||
      hotels[0]?.roomTypes[0]?.id ||
      ''
  );
  const [roomsCount, setRoomsCount] = useState<number>(1);
  const [adultsCount, setAdultsCount] = useState<number>(2);
  const [unitSellRate, setUnitSellRate] = useState<number>(1000);
  const [mealPlan, setMealPlan] = useState<string>('فطور شامل (BB)');
  const [discountAmount, setDiscountAmount] = useState<number>(0);

  // COMMAND 37.4 (P0-16): Structured Tax & Fee State
  const [sellPricesIncludeTax, setSellPricesIncludeTax] = useState<boolean>(true);
  const [appliedSellTaxPercent, setAppliedSellTaxPercent] = useState<number>(0);
  const [additionalFeesAmount, setAdditionalFeesAmount] = useState<number>(0);
  const [additionalFeesClassification, setAdditionalFeesClassification] =
    useState<TaxAndFeeBeneficiaryClassification>('OTHER_PASS_THROUGH');
  const [selectedTaxRuleIds, setSelectedTaxRuleIds] = useState<string[]>([]);

  const [termsAndConditions, setTermsAndConditions] = useState<string>(
    'عرض السعر ساري لمدة 30 يوماً. الحجز يخضع لتوافر المخزون.'
  );
  const [notes, setNotes] = useState<string>('');
  const [issueImmediately, setIssueImmediately] = useState<boolean>(true);

  // Convert Form State
  const [leadGuestName, setLeadGuestName] = useState<string>('');
  const [leadGuestPhone, setLeadGuestPhone] = useState<string>('');
  const [convertStatus, setConvertStatus] = useState<BookingStatus>('CONFIRMED');

  const [showArchivedQuotations, setShowArchivedQuotations] = useState<boolean>(false);

  const selectedContract = useMemo(
    () =>
      supplyType === 'CONTRACT' && contractId
        ? contracts.find((c) => c.id === contractId) ?? null
        : null,
    [supplyType, contractId, contracts]
  );

  const eligibleTaxRules = useMemo(
    () =>
      activeTaxRules.filter(
        (r) => r.currency === currency && r.applicableScope !== 'SUPPLY'
      ),
    [activeTaxRules, currency]
  );

  const selectedTaxRules = useMemo(
    () => eligibleTaxRules.filter((r) => selectedTaxRuleIds.includes(r.id)),
    [eligibleTaxRules, selectedTaxRuleIds]
  );

  const nightsCountPreview = useMemo(() => {
    const start = new Date(`${checkIn}T00:00:00Z`).getTime();
    const end = new Date(`${checkOut}T00:00:00Z`).getTime();
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 1;
    return Math.max(1, Math.round((end - start) / 86_400_000));
  }, [checkIn, checkOut]);

  const liveTaxPreview = useMemo(() => {
    const subtotalSell = Math.max(0, roomsCount) * nightsCountPreview * Math.max(0, unitSellRate);
    const estimatedSupply = subtotalSell * 0.8;
    return buildReservationTaxSummaryPure({
      currency,
      subtotalSellAmount: subtotalSell,
      extraServicesAmount: 0,
      discountAmount: Math.max(0, discountAmount),
      totalSupplyCost: estimatedSupply,
      otherExpensesAmount: 0,
      nightsCount: nightsCountPreview,
      roomsCount: Math.max(1, roomsCount),
      guestsCount: Math.max(1, adultsCount),
      taxIncludedInContract: selectedContract ? selectedContract.taxIncluded : true,
      contractTaxPercent: selectedContract ? Math.max(0, selectedContract.taxPercent || 0) : 0,
      sellPricesIncludeTax,
      appliedSellTaxPercent,
      additionalFeesAmount: Math.max(0, additionalFeesAmount),
      additionalFeesClassification,
      taxAndFeeRules: selectedTaxRules.length > 0 ? selectedTaxRules : undefined,
      asOfDateIso: getCurrentLocalIsoDate(),
    });
  }, [
    roomsCount,
    nightsCountPreview,
    unitSellRate,
    currency,
    discountAmount,
    adultsCount,
    selectedContract,
    sellPricesIncludeTax,
    appliedSellTaxPercent,
    additionalFeesAmount,
    additionalFeesClassification,
    selectedTaxRules,
  ]);

  const handleContractChange = (nextContractId: string) => {
    setContractId(nextContractId);
    const c = contracts.find((item) => item.id === nextContractId);
    if (!c) return;
    setHotelId(c.hotelId);
    setSupplierId(c.supplierId);
    setCurrency(c.currency);
    const h = hotels.find((item) => item.id === c.hotelId);
    if (h?.roomTypes[0]) setRoomTypeId(h.roomTypes[0].id);
    setSelectedTaxRuleIds([]);
    if (c.taxIncluded) {
      setSellPricesIncludeTax(true);
      setAppliedSellTaxPercent(c.taxPercent > 0 ? c.taxPercent : 0);
    }
  };

  const filteredQuotations = quotations.filter((q) => {
    if (!showArchivedQuotations && q.archivedAt) return false;
    if (statusFilter === 'CONVERTED') {
      if (!q.convertedReservationId) return false;
    } else if (statusFilter !== 'ALL' && q.status !== statusFilter) {
      return false;
    }
    if (searchQuery.trim()) {
      const qNum = q.quotationNumber.toLowerCase();
      const cName = q.customerName.toLowerCase();
      const hName = q.hotelNameAr.toLowerCase();
      const query = searchQuery.toLowerCase();
      if (!qNum.includes(query) && !cName.includes(query) && !hName.includes(query)) {
        return false;
      }
    }
    return true;
  });

  const getStatusBadge = (status: SalesQuotationStatus) => {
    switch (status) {
      case 'DRAFT':
        return (
          <span className="px-2.5 py-1 bg-amber-100 text-amber-800 rounded-md text-xs font-medium">
            مسودة (Draft)
          </span>
        );
      case 'ISSUED':
        return (
          <span className="px-2.5 py-1 bg-blue-100 text-blue-800 rounded-md text-xs font-medium">
            صادر (Issued)
          </span>
        );
      case 'ACCEPTED':
        return (
          <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-md text-xs font-medium">
            مقبول (Accepted)
          </span>
        );
      case 'REJECTED':
        return (
          <span className="px-2.5 py-1 bg-rose-100 text-rose-800 rounded-md text-xs font-medium">
            مرفوض (Rejected)
          </span>
        );
      case 'EXPIRED':
        return (
          <span className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded-md text-xs font-medium">
            منتهي الصلاحية (Expired)
          </span>
        );
      case 'CANCELLED':
        return (
          <span className="px-2.5 py-1 bg-red-100 text-red-800 rounded-md text-xs font-medium">
            ملغي (Cancelled)
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded-md text-xs font-medium">
            {status}
          </span>
        );
    }
  };

  const handleCreateQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    setActionSuccess(null);

    if (!liveTaxPreview.valid) {
      setActionError(liveTaxPreview.errorMessageAr || 'تعذر احتساب الضرائب لعرض السعر.');
      return;
    }

    const res = await irmRepository.createSalesQuotation({
      customerId,
      hotelId,
      supplierId,
      supplyType,
      contractId: supplyType === 'CONTRACT' && contractId ? contractId : null,
      currency,
      issueDate: getCurrentLocalIsoDate(),
      expiryDate,
      checkIn,
      checkOut,
      discountAmount,
      taxesAndFeesAmount: liveTaxPreview.taxesAndFeesAmount,
      sellPricesIncludeTax,
      appliedSellTaxPercent,
      additionalFeesAmount,
      additionalFeesClassification,
      taxAndFeeRules: selectedTaxRules.length > 0 ? selectedTaxRules : undefined,
      termsAndConditions,
      notes,
      issueImmediately,
      lineItems: [
        {
          roomTypeId,
          roomsCount,
          adultsCount,
          childrenCount: 0,
          mealPlan,
          unitSellRatePerNight: unitSellRate,
          unitBuyRatePerNight: unitSellRate * 0.8,
        },
      ],
    });

    if (res.success) {
      setActionSuccess(res.messageAr || 'تم إنشاء عرض السعر بنجاح.');
      toastBus.show(res.messageAr || 'تم إنشاء عرض السعر بنجاح.', 'success');
      setIsCreateModalOpen(false);
      onRefresh();
    } else {
      setActionError(res.messageAr || 'فشل إنشاء عرض السعر.');
    }
  };

  const handleIssue = async (id: string) => {
    const res = await irmRepository.issueSalesQuotation(id);
    if (res.success) {
      setActionSuccess('تم إصدار عرض السعر وتثبيت الأسعار بنجاح.');
      onRefresh();
    } else {
      setActionError(res.messageAr || 'فشل إصدار عرض السعر.');
    }
  };

  const handleAccept = async (id: string) => {
    const res = await irmRepository.acceptOrRejectSalesQuotation(id, 'ACCEPTED', 'قبول العميل لعرض السعر');
    if (res.success) {
      setActionSuccess('تم تسجيل قبول عرض السعر.');
      onRefresh();
    } else {
      setActionError(res.messageAr || 'فشل قبول عرض السعر.');
    }
  };

  const handleReject = async (id: string) => {
    const res = await irmRepository.acceptOrRejectSalesQuotation(id, 'REJECTED', 'اعتذار العميل عن السعر');
    if (res.success) {
      setActionSuccess('تم تسجيل رفض عرض السعر.');
      onRefresh();
    } else {
      setActionError(res.messageAr || 'فشل رفض عرض السعر.');
    }
  };

  const handleConfirmCancelQuotation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTargetQuotation) return;
    const trimmedReason = cancelReason.trim();
    if (trimmedReason.length < 3) {
      setActionError('يرجى إدخال سبب واضح لإلغاء عرض السعر (3 أحرف على الأقل).');
      return;
    }
    setIsCancelling(true);
    try {
      const res = await irmRepository.cancelSalesQuotation(cancelTargetQuotation.id, trimmedReason);
      if (res.success) {
        setActionSuccess('تم إلغاء عرض السعر بنجاح.');
        toastBus.show('تم إلغاء عرض السعر بنجاح.', 'success');
        setCancelTargetQuotation(null);
        if (selectedQuotation?.id === cancelTargetQuotation.id) {
          setSelectedQuotation(res.data ?? null);
        }
        onRefresh();
      } else {
        setActionError(res.messageAr || 'فشل إلغاء عرض السعر.');
      }
    } finally {
      setIsCancelling(false);
    }
  };

  const handleConvertSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuotation) return;
    setActionError(null);
    setActionSuccess(null);

    const res = await irmRepository.convertQuotationToReservation({
      quotationId: selectedQuotation.id,
      leadGuestName: leadGuestName || selectedQuotation.customerName,
      leadGuestPhone: leadGuestPhone,
      status: convertStatus,
    });

    if (res.success && res.data) {
      setActionSuccess(
        `تم بنجاح تحويل عرض السعر إلى الحجز رقم (${res.data.reservation.reservationNumber})!`
      );
      toastBus.show(
        `تم تحويل عرض السعر إلى الحجز (${res.data.reservation.reservationNumber})`,
        'success'
      );
      setIsConvertModalOpen(false);
      setSelectedQuotation(null);
      onRefresh();
    } else {
      setActionError(res.messageAr || 'فشل تحويل عرض السعر إلى حجز.');
    }
  };

  return (
    <div className="space-y-6" data-testid="sales-quotations-panel">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-white p-6 rounded-2xl shadow-sm border border-slate-100">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">
            إدارة عروض الأسعار المستقلة (Sales Quotations)
          </h2>
          <p className="text-slate-500 text-sm mt-1">
            إعداد وإرسال عروض الأسعار للعملاء والوكالات قبل الحجز، مع تثبيت لقطة التسعير والضرائب والتحويل الآلي إلى حجوزات.
          </p>
        </div>
        <button
          type="button"
          data-testid="btn-open-create-quotation"
          onClick={() => setIsCreateModalOpen(true)}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium shadow-sm transition flex items-center gap-2 cursor-pointer"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 4v16m8-8H4" />
          </svg>
          إنشاء عرض سعر جديد
        </button>
      </div>

      {actionError && (
        <div className="p-4 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl flex items-center justify-between text-xs font-bold">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="text-rose-600 hover:text-rose-900 font-bold cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl flex items-center justify-between text-xs font-bold">
          <span>{actionSuccess}</span>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="text-emerald-600 hover:text-emerald-900 font-bold cursor-pointer"
          >
            ×
          </button>
        </div>
      )}

      <EnterpriseWorkspaceToolbar
        testIdPrefix="quotations-workspace"
        systemPresets={QUOTATIONS_PRESETS}
        activePresetId={statusFilter}
        onSelectPreset={(preset) => {
          setStatusFilter(preset.id);
          quotationsWorkspace.setActiveSavedViewId(null);
        }}
        savedViews={quotationsWorkspace.savedViews}
        activeSavedViewId={quotationsWorkspace.activeSavedViewId}
        onApplySavedView={(view) => quotationsWorkspace.applySavedView(view)}
        onSaveCurrentView={(nameAr, setAsDefault) =>
          quotationsWorkspace.handleSaveCurrentView({
            nameAr,
            filters: { status: statusFilter },
            searchQuery,
            setAsDefault,
          })
        }
        onRenameSavedView={quotationsWorkspace.handleRenameSavedView}
        onDuplicateSavedView={quotationsWorkspace.handleDuplicateSavedView}
        onSetDefaultSavedView={quotationsWorkspace.handleSetDefaultSavedView}
        onDeleteSavedView={quotationsWorkspace.handleDeleteSavedView}
        columns={quotationsWorkspace.columns}
        schemaById={quotationsWorkspace.schemaById}
        onToggleColumn={quotationsWorkspace.toggleColumnVisibility}
        onMoveColumn={quotationsWorkspace.moveColumn}
        onResizeColumn={quotationsWorkspace.resizeColumn}
        onResetColumns={quotationsWorkspace.resetColumnsToDefault}
        densityMode={densityMode}
        onDensityModeChange={setDensityMode}
        activeFilterChips={[
          ...(statusFilter !== 'ALL'
            ? [
                {
                  id: 'status',
                  labelAr: `الحالة: ${QUOTATIONS_PRESETS.find((p) => p.id === statusFilter)?.nameAr ?? statusFilter}`,
                  onRemove: () => setStatusFilter('ALL'),
                },
              ]
            : []),
          ...(searchQuery.trim()
            ? [
                {
                  id: 'search',
                  labelAr: `بحث: "${searchQuery}"`,
                  onRemove: () => setSearchQuery(''),
                },
              ]
            : []),
        ]}
        onClearAllFilters={() => {
          setStatusFilter('ALL');
          setSearchQuery('');
          quotationsWorkspace.setActiveSavedViewId(null);
        }}
      />

      {/* Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-white p-4 rounded-xl shadow-sm border border-slate-100">
        <div className="flex items-center gap-2 overflow-x-auto w-full sm:w-auto pb-2 sm:pb-0">
          {['ALL', 'DRAFT', 'ISSUED', 'ACCEPTED', 'REJECTED', 'CANCELLED'].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition whitespace-nowrap cursor-pointer ${
                statusFilter === st
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'ALL' && 'الكل'}
              {st === 'DRAFT' && 'مسودات'}
              {st === 'ISSUED' && 'صادرة'}
              {st === 'ACCEPTED' && 'مقبولة'}
              {st === 'REJECTED' && 'مرفوضة'}
              {st === 'CANCELLED' && 'ملغاة'}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowArchivedQuotations((v) => !v)}
            data-testid="toggle-archived-quotations-btn"
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap cursor-pointer ${
              showArchivedQuotations
                ? 'bg-[#0F1D3A] text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {showArchivedQuotations ? 'إخفاء المؤرشف' : 'إظهار المؤرشف'}
          </button>
        </div>
        <div className="w-full sm:w-72">
          <input
            type="text"
            placeholder="بحث برقم العرض أو اسم العميل..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full px-4 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
      </div>

      {/* Quotations Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-100 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-600 text-xs uppercase font-semibold border-b border-slate-100">
                {quotationsWorkspace.orderedVisibleColumns.map((col) => (
                  <th
                    key={col.columnId}
                    data-testid={`quotations-col-header-${col.columnId}`}
                    style={{
                      width: `${col.widthPx}px`,
                      minWidth: `${col.widthPx}px`,
                      maxWidth: `${col.widthPx}px`,
                    }}
                    className={`p-4 ${col.columnId === 'actions' ? 'text-center' : ''}`}
                  >
                    {col.schema.labelAr}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredQuotations.length === 0 ? (
                <tr>
                  <td colSpan={quotationsWorkspace.orderedVisibleColumns.length} className="p-8 text-center text-slate-400">
                    لا توجد عروض أسعار مطابقة للبحث أو الفلتر الحالي.
                  </td>
                </tr>
              ) : (
                filteredQuotations.map((q) => (
                  <tr key={q.id} className="hover:bg-slate-50/50 transition">
                    {quotationsWorkspace.orderedVisibleColumns.map((col) => {
                      const cellStyle = {
                        width: `${col.widthPx}px`,
                        minWidth: `${col.widthPx}px`,
                        maxWidth: `${col.widthPx}px`,
                      };
                      switch (col.columnId) {
                        case 'quotationNumber':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4 font-bold font-mono text-slate-800">
                              {q.quotationNumber}
                              {q.versionNumber > 1 && (
                                <span className="text-xs text-slate-400 mr-1">(v{q.versionNumber})</span>
                              )}
                            </td>
                          );
                        case 'customerName':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4 font-medium text-slate-700">
                              {q.customerName}
                            </td>
                          );
                        case 'hotelName':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4 text-slate-600">
                              {q.hotelNameAr}
                            </td>
                          );
                        case 'supplierName':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4 text-slate-600 text-xs">
                              {q.supplierName}
                            </td>
                          );
                        case 'stayDates':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4 text-slate-600 text-xs font-mono tabular-nums">
                              {formatDate(q.checkIn)} إلى {formatDate(q.checkOut)} ({q.nightsCount} ليالٍ)
                            </td>
                          );
                        case 'totalAmount':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4 font-bold font-mono tabular-nums text-blue-600">
                              <div>{formatMoney(q.totalAmount, q.currency)}</div>
                              {q.taxesAndFeesAmount > 0 && (
                                <div className="text-[11px] font-normal text-slate-500">
                                  شامل ضرائب/رسوم: {formatMoney(q.taxesAndFeesAmount, q.currency)}
                                </div>
                              )}
                            </td>
                          );
                        case 'status':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4">
                              {getStatusBadge(q.status)}
                            </td>
                          );
                        case 'actions':
                          return (
                            <td key={col.columnId} style={cellStyle} className="p-4 text-center">
                              <div className="flex flex-wrap items-center justify-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setSelectedQuotation(q)}
                                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-medium transition cursor-pointer"
                                >
                                  التفاصيل
                                </button>
                                {q.status === 'DRAFT' && (
                                  <button
                                    type="button"
                                    onClick={() => handleIssue(q.id)}
                                    className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-lg text-xs font-medium transition cursor-pointer"
                                  >
                                    إصدار
                                  </button>
                                )}
                                {q.status === 'ISSUED' && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleAccept(q.id)}
                                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg text-xs font-medium transition cursor-pointer"
                                    >
                                      قبول
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleReject(q.id)}
                                      className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded-lg text-xs font-medium transition cursor-pointer"
                                    >
                                      رفض
                                    </button>
                                  </>
                                )}
                                {(q.status === 'DRAFT' || q.status === 'ISSUED') && !q.convertedReservationId && (
                                  <button
                                    type="button"
                                    data-testid={`btn-cancel-quotation-${q.id}`}
                                    onClick={() => {
                                      setCancelTargetQuotation(q);
                                      setCancelReason('إلغاء بناءً على طلب العميل');
                                    }}
                                    className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs font-medium transition cursor-pointer"
                                  >
                                    إلغاء
                                  </button>
                                )}
                                {(q.status === 'ISSUED' || q.status === 'ACCEPTED') && !q.convertedReservationId && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedQuotation(q);
                                      setLeadGuestName(q.customerName);
                                      setIsConvertModalOpen(true);
                                    }}
                                    className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-medium transition shadow-sm cursor-pointer"
                                  >
                                    تحويل لحجز
                                  </button>
                                )}
                                {q.convertedReservationNumber && (
                                  <span className="text-xs bg-indigo-50 text-indigo-700 px-2 py-1 rounded-md font-medium font-mono">
                                    محول: {q.convertedReservationNumber}
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        default:
                          return null;
                      }
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quotation Details Modal */}
      {selectedQuotation && !isConvertModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-xl font-bold text-slate-800">
                  تفاصيل عرض السعر: {selectedQuotation.quotationNumber}
                </h3>
                <p className="text-slate-500 text-xs mt-0.5 font-mono">
                  تاريخ الإصدار: {formatDate(selectedQuotation.issueDate)} | الصلاحية حتى:{' '}
                  {formatDate(selectedQuotation.expiryDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedQuotation(null)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm bg-slate-50 p-4 rounded-xl border border-slate-100">
              <div>
                <span className="text-slate-500 block">العميل:</span>
                <strong className="text-slate-800">{selectedQuotation.customerName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">الفندق:</span>
                <strong className="text-slate-800">{selectedQuotation.hotelNameAr}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">المورد:</span>
                <strong className="text-slate-800">{selectedQuotation.supplierName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">الحالة:</span>
                {getStatusBadge(selectedQuotation.status)}
              </div>
            </div>

            {/* Line Items */}
            <div>
              <h4 className="font-bold text-slate-700 mb-3 text-sm">بنود الإقامة والغرف</h4>
              <table className="w-full text-right text-xs border border-slate-100 rounded-lg overflow-hidden">
                <thead className="bg-slate-100 text-slate-600">
                  <tr>
                    <th className="p-2.5">نوع الغرفة</th>
                    <th className="p-2.5">عدد الغرف</th>
                    <th className="p-2.5">الليالي</th>
                    <th className="p-2.5">السعر للوحدة/ليلة</th>
                    <th className="p-2.5">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {selectedQuotation.lineItems.map((l) => (
                    <tr key={l.id}>
                      <td className="p-2.5 font-sans font-medium">
                        {l.roomTypeNameAr} ({l.mealPlan})
                      </td>
                      <td className="p-2.5">{l.roomsCount}</td>
                      <td className="p-2.5">{l.nightsCount}</td>
                      <td className="p-2.5">{formatMoney(l.unitSellRatePerNight, selectedQuotation.currency)}</td>
                      <td className="p-2.5 font-bold">
                        {formatMoney(l.lineTotal, selectedQuotation.currency)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Structured Tax & Fee Breakdown (if present) */}
            {(selectedQuotation.taxBreakdown?.lines?.length ?? 0) > 0 && (
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2 text-xs">
                <div className="font-bold text-[#0F1D3A]">
                  التفصيل الضريبي وهيكل الرسوم المثبت في العرض (
                  {selectedQuotation.taxBreakdown?.sellPricesIncludeTax
                    ? 'السعر شامل للضريبة — استخراج عكسي'
                    : 'السعر قبل الضريبة'}
                  )
                </div>
                <div className="divide-y divide-slate-200 bg-white rounded-lg border border-slate-200">
                  {(selectedQuotation.taxBreakdown?.lines ?? []).map((line) => (
                    <div key={line.id} className="px-3 py-2 flex items-center justify-between gap-2">
                      <div>
                        <span className="font-semibold text-slate-800">{line.nameAr}</span>
                        <span className="text-[11px] text-slate-500 mr-2">
                          ({line.beneficiaryClassification === 'BROKER_REVENUE'
                            ? 'إيراد وسيط'
                            : line.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH'
                              ? 'حكومي عابر'
                              : 'عابر / مورد'}
                          {line.inclusive ? ' · مضمّن' : ' · مضاف'})
                        </span>
                      </div>
                      <span className="font-mono font-bold text-[#0F1D3A] tabular-nums">
                        {formatMoney(line.computedAmount, selectedQuotation.currency)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Totals */}
            <div className="bg-slate-50 p-4 rounded-xl space-y-2 text-sm border border-slate-100 font-mono tabular-nums">
              <div className="flex justify-between text-slate-600">
                <span className="font-sans">المجموع الفرعي:</span>
                <span>{formatMoney(selectedQuotation.subtotalAmount, selectedQuotation.currency)}</span>
              </div>
              {selectedQuotation.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span className="font-sans">الخصم الممنوح:</span>
                  <span>-{formatMoney(selectedQuotation.discountAmount, selectedQuotation.currency)}</span>
                </div>
              )}
              {selectedQuotation.netCommercialSellAmount !== undefined && (
                <div className="flex justify-between text-slate-700 text-xs">
                  <span className="font-sans">صافي الإيراد التجاري (بعد استبعاد الضرائب العابرة):</span>
                  <span>
                    {formatMoney(selectedQuotation.netCommercialSellAmount, selectedQuotation.currency)}
                  </span>
                </div>
              )}
              {(selectedQuotation.brokerFeeRevenueAmount ?? 0) > 0 && (
                <div className="flex justify-between text-slate-700 text-xs">
                  <span className="font-sans">رسوم خدمة الوسيط (تدخل في الإيراد):</span>
                  <span>
                    +{formatMoney(selectedQuotation.brokerFeeRevenueAmount ?? 0, selectedQuotation.currency)}
                  </span>
                </div>
              )}
              {selectedQuotation.taxesAndFeesAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span className="font-sans">إجمالي الضرائب والرسوم:</span>
                  <span>{formatMoney(selectedQuotation.taxesAndFeesAmount, selectedQuotation.currency)}</span>
                </div>
              )}
              {(selectedQuotation.passThroughTaxesAndFeesAmount ?? 0) > 0 && (
                <div className="flex justify-between text-amber-800 text-xs">
                  <span className="font-sans">منها ضرائب/رسوم عابرة (مستبعدة من ربح الوسيط):</span>
                  <span>
                    {formatMoney(selectedQuotation.passThroughTaxesAndFeesAmount ?? 0, selectedQuotation.currency)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-800 border-t border-slate-200 pt-2">
                <span className="font-sans">الإجمالي النهائي:</span>
                <span className="text-blue-600">
                  {formatMoney(selectedQuotation.totalAmount, selectedQuotation.currency)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-slate-500 pt-1">
                <span className="font-sans">الربح الإجمالي التقديري:</span>
                <span className="font-semibold text-emerald-700">
                  {formatMoney(selectedQuotation.estimatedGrossProfit, selectedQuotation.currency)} (هامش{' '}
                  {selectedQuotation.marginPercent}%)
                </span>
              </div>
            </div>

            {selectedQuotation.termsAndConditions && (
              <div className="text-xs text-slate-600 bg-amber-50/60 p-3 rounded-lg border border-amber-100">
                <strong>الشروط والأحكام:</strong> {selectedQuotation.termsAndConditions}
              </div>
            )}

            {/* COMMAND 34: Sales Quotation Documents & Attachments */}
            <EntityAttachmentsPanel
              snapshot={effectiveSnapshot}
              entityType="SALES_QUOTATION"
              entityId={selectedQuotation.id}
              referenceCode={selectedQuotation.quotationNumber}
              entityDisplayName={`${selectedQuotation.quotationNumber} — ${selectedQuotation.customerName}`}
              compact
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-slate-100">
              <RecordArchiveActionButton
                snapshot={effectiveSnapshot}
                entityType="SALES_QUOTATION"
                entityId={selectedQuotation.id}
              />
              <button
                type="button"
                onClick={() => setSelectedQuotation(null)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-medium transition cursor-pointer"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-App Cancel Quotation Modal (replaces browser window.prompt) */}
      <UnifiedModal
        open={Boolean(cancelTargetQuotation)}
        onClose={() => setCancelTargetQuotation(null)}
        title={
          cancelTargetQuotation
            ? `إلغاء عرض السعر (${cancelTargetQuotation.quotationNumber})`
            : 'إلغاء عرض السعر'
        }
        subtitle="أدخل سبب الإلغاء الموثق في سجل التدقيق"
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCancelTargetQuotation(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
            >
              تراجع
            </button>
            <button
              type="submit"
              form="cancel-quotation-form"
              disabled={isCancelling}
              data-testid="btn-confirm-cancel-quotation"
              className="px-4 py-2 rounded-lg bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {isCancelling ? 'جاري الإلغاء...' : 'تأكيد إلغاء العرض'}
            </button>
          </>
        }
      >
        <form id="cancel-quotation-form" onSubmit={handleConfirmCancelQuotation} className="space-y-3 text-xs">
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
            سيتم تحويل حالة العرض إلى ملغي (CANCELLED) مع الإبقاء على السجل في الأرشيف وسجل المراجعة.
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">سبب الإلغاء الموثق *</label>
            <textarea
              rows={3}
              required
              data-testid="input-cancel-quotation-reason"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              placeholder="مثال: إلغاء بناءً على طلب العميل أو انتهاء التفاوض"
            />
          </div>
        </form>
      </UnifiedModal>

      {/* Convert to Reservation Modal */}
      {isConvertModalOpen && selectedQuotation && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-6">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4">
              <h3 className="text-lg font-bold text-slate-800">تحويل عرض السعر إلى حجز مؤكد</h3>
              <button
                type="button"
                onClick={() => setIsConvertModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleConvertSubmit} className="space-y-4 text-sm">
              <div className="bg-blue-50 p-3 rounded-xl text-blue-800 text-xs">
                سيتم إنشاء حجز جديد بناءً على بنود عرض السعر{' '}
                <strong>{selectedQuotation.quotationNumber}</strong> بقيمة{' '}
                <strong>{formatMoney(selectedQuotation.totalAmount, selectedQuotation.currency)}</strong>{' '}
                مع نقل هيكل الضرائب والرسوم المعتمد دون أي تكرار أو تناقض مالي.
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  اسم النزيل الرئيسي (Lead Guest) *
                </label>
                <input
                  type="text"
                  required
                  value={leadGuestName}
                  onChange={(e) => setLeadGuestName(e.target.value)}
                  placeholder="مثال: أحمد محمد المنصوري"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">رقم هاتف النزيل</label>
                <input
                  type="text"
                  value={leadGuestPhone}
                  onChange={(e) => setLeadGuestPhone(e.target.value)}
                  placeholder="+966 50 000 0000"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">حالة الحجز الأولية</label>
                <select
                  value={convertStatus}
                  onChange={(e) => setConvertStatus(e.target.value as BookingStatus)}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="CONFIRMED">مؤكد (Confirmed)</option>
                  <option value="TENTATIVE">مبدئي (Tentative)</option>
                  <option value="REQUEST">طلب جديد (Request)</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsConvertModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium shadow-sm transition cursor-pointer"
                >
                  تأكيد التحويل وإنشاء الحجز
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Quotation Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center border-b border-slate-100 pb-4">
              <h3 className="text-xl font-bold text-slate-800">إنشاء عرض سعر مستقل جديد</h3>
              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 text-xl font-bold cursor-pointer"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleCreateQuotation} className="space-y-4 text-sm">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">العميل / الوكالة *</label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs"
                  >
                    {customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName || c.tradeName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">مصدر التوريد *</label>
                  <select
                    value={supplyType}
                    onChange={(e) => {
                      const nextSupply = e.target.value as SupplySourceType;
                      setSupplyType(nextSupply);
                      if (nextSupply === 'CONTRACT' && contracts[0]) {
                        handleContractChange(contractId || contracts[0].id);
                      }
                    }}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs"
                  >
                    <option value="CONTRACT">عقد فندقي نشط (CONTRACT)</option>
                    <option value="EXTERNAL_REQUEST">توريد خارجي / فوري (EXTERNAL)</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">العملة *</label>
                  <select
                    value={currency}
                    onChange={(e) => {
                      setCurrency(e.target.value as CurrencyCode);
                      setSelectedTaxRuleIds([]);
                    }}
                    disabled={supplyType === 'CONTRACT' && Boolean(selectedContract)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs disabled:bg-slate-100"
                  >
                    <option value="SAR">SAR (ريال سعودي)</option>
                    <option value="MAD">MAD (درهم مغربي)</option>
                  </select>
                </div>
              </div>

              {supplyType === 'CONTRACT' && contracts.length > 0 && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">العقد الفندقي المرجعي</label>
                  <select
                    value={contractId}
                    onChange={(e) => handleContractChange(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs"
                  >
                    {contracts.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.contractNumber} — {hotels.find((h) => h.id === c.hotelId)?.nameAr || c.hotelId} ({c.currency}
                        {c.taxIncluded ? ` · شامل الضريبة ${c.taxPercent}%` : ` · غير شامل ${c.taxPercent}%`})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">الفندق *</label>
                  <select
                    value={hotelId}
                    onChange={(e) => {
                      const h = hotels.find((x) => x.id === e.target.value);
                      setHotelId(e.target.value);
                      if (h && h.roomTypes[0]) setRoomTypeId(h.roomTypes[0].id);
                    }}
                    disabled={supplyType === 'CONTRACT' && Boolean(selectedContract)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs disabled:bg-slate-100"
                  >
                    {hotels.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">المورد *</label>
                  <select
                    value={supplierId}
                    onChange={(e) => setSupplierId(e.target.value)}
                    disabled={supplyType === 'CONTRACT' && Boolean(selectedContract)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs disabled:bg-slate-100"
                  >
                    {suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.tradeName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">تاريخ الوصول *</label>
                  <input
                    type="date"
                    required
                    value={checkIn}
                    onChange={(e) => setCheckIn(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">تاريخ المغادرة *</label>
                  <input
                    type="date"
                    required
                    value={checkOut}
                    onChange={(e) => setCheckOut(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">صلاحية العرض *</label>
                  <input
                    type="date"
                    required
                    value={expiryDate}
                    onChange={(e) => setExpiryDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                  />
                </div>
              </div>

              <div className="border-t border-slate-100 pt-4">
                <h4 className="font-bold text-slate-700 mb-2 text-xs">البند الرئيسي ({nightsCountPreview} ليالٍ)</h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">نوع الغرفة</label>
                    <select
                      value={roomTypeId}
                      onChange={(e) => setRoomTypeId(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white text-xs"
                    >
                      {hotels
                        .find((h) => h.id === hotelId)
                        ?.roomTypes.map((rt) => (
                          <option key={rt.id} value={rt.id}>
                            {rt.nameAr}
                          </option>
                        ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">عدد الغرف</label>
                    <input
                      type="number"
                      min={1}
                      value={roomsCount}
                      onChange={(e) => setRoomsCount(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">سعر البيع / ليلة</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={unitSellRate}
                      onChange={(e) => setUnitSellRate(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">الخصم الإجمالي</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={discountAmount}
                      onChange={(e) => setDiscountAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono"
                    />
                  </div>
                </div>
              </div>

              {/* Structured Tax & Fee Configuration (P0-16) */}
              <div className="border border-slate-200 rounded-xl p-3.5 bg-slate-50/70 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0F1D3A]">الضرائب والرسوم وهيكل التسعير (Tax Engine)</span>
                  <label className="inline-flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      data-testid="quotation-sell-includes-tax-checkbox"
                      checked={sellPricesIncludeTax}
                      onChange={(e) => setSellPricesIncludeTax(e.target.checked)}
                    />
                    <span>أسعار البيع المدخلة شاملة للضريبة (استخراج عكسي)</span>
                  </label>
                </div>

                {selectedContract?.taxIncluded && !sellPricesIncludeTax && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 font-semibold">
                    تحذير منع الازدواج الضريبي: العقد المحدد ({selectedContract.contractNumber}) مُعرّف على أنه شامل للضريبة ({selectedContract.taxPercent}%)؛ تأكد من عدم فرض نفس الضريبة مرتين.
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      نسبة الضريبة على البيع (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.01"
                      data-testid="quotation-applied-tax-percent"
                      value={appliedSellTaxPercent}
                      onChange={(e) => setAppliedSellTaxPercent(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">رسوم إضافية ({currency})</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={additionalFeesAmount}
                      onChange={(e) => setAdditionalFeesAmount(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">تصنيف الرسوم الإضافية</label>
                    <select
                      value={additionalFeesClassification}
                      onChange={(e) =>
                        setAdditionalFeesClassification(
                          e.target.value as TaxAndFeeBeneficiaryClassification
                        )
                      }
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                    >
                      <option value="OTHER_PASS_THROUGH">رسوم عابرة (مستبعدة من الربح)</option>
                      <option value="GOVERNMENT_PASS_THROUGH">رسوم حكومية/بلدية عابرة</option>
                      <option value="SUPPLIER_PASS_THROUGH">رسوم فندق/مورد عابرة</option>
                      <option value="BROKER_REVENUE">رسوم خدمة الوسيط (تدخل في الربح)</option>
                    </select>
                  </div>
                </div>

                {eligibleTaxRules.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="font-semibold text-slate-700">
                      قواعد الضرائب والرسوم النشطة المتوافقة ({currency}):
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {eligibleTaxRules.map((rule) => {
                        const checked = selectedTaxRuleIds.includes(rule.id);
                        return (
                          <label
                            key={rule.id}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                              checked
                                ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setSelectedTaxRuleIds((prev) => [...prev, rule.id]);
                                } else {
                                  setSelectedTaxRuleIds((prev) => prev.filter((id) => id !== rule.id));
                                }
                              }}
                            />
                            <span>
                              {rule.nameAr} (
                              {rule.calculationMethod === 'PERCENTAGE'
                                ? `${rule.ratePercent ?? 0}%`
                                : formatMoney(rule.fixedAmount ?? 0, rule.currency)}
                              )
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Live Tax Engine Preview */}
                <div className="bg-white rounded-xl border border-slate-200 p-3 space-y-1 font-mono tabular-nums">
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">صافي الإيراد التجاري:</span>
                    <span>{formatMoney(liveTaxPreview.netCommercialSellAmount, currency)}</span>
                  </div>
                  {liveTaxPreview.brokerFeeRevenueAmount > 0 && (
                    <div className="flex justify-between text-slate-600">
                      <span className="font-sans">رسوم الوسيط:</span>
                      <span>{formatMoney(liveTaxPreview.brokerFeeRevenueAmount, currency)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-slate-600">
                    <span className="font-sans">إجمالي الضرائب والرسوم المحسوبة:</span>
                    <span>{formatMoney(liveTaxPreview.taxesAndFeesAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-[#0F1D3A] border-t border-slate-100 pt-1">
                    <span className="font-sans">الإجمالي النهائي للعرض:</span>
                    <span>{formatMoney(liveTaxPreview.totalSellAmount, currency)}</span>
                  </div>
                  <div className="flex justify-between text-emerald-700 text-[11px]">
                    <span className="font-sans">صافي الربح التقديري (بعد عزل العابر):</span>
                    <span>{formatMoney(liveTaxPreview.expectedNetProfit, currency)}</span>
                  </div>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">الشروط والأحكام</label>
                <textarea
                  rows={2}
                  value={termsAndConditions}
                  onChange={(e) => setTermsAndConditions(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs"
                />
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="checkbox"
                  id="issueImmediately"
                  checked={issueImmediately}
                  onChange={(e) => setIssueImmediately(e.target.checked)}
                  className="rounded text-blue-600 focus:ring-blue-500 w-4 h-4"
                />
                <label htmlFor="issueImmediately" className="text-xs font-medium text-slate-700">
                  إصدار عرض السعر فوراً وتثبيت لقطة التسعير (Issue immediately)
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl font-medium transition cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  data-testid="btn-submit-create-quotation"
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium shadow-sm transition cursor-pointer"
                >
                  حفظ وإنشاء العرض
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
