import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Calendar,
  CheckCircle2,
  Layers,
  Loader2,
  MinusCircle,
  PlusCircle,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import type {
  BulkInventoryAdjustmentInput,
  BulkInventoryAdjustmentType,
  BulkInventoryDateRangeMode,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { previewBulkInventoryAdjustmentPure } from '../services/irmEngine';
import { formatDate, getCurrentLocalIsoDate } from '../utils/formatDate';
import { toastBus, UnifiedModal } from '../utils/irmUiHelpers';

interface BulkInventoryAdjustmentModalProps {
  open: boolean;
  onClose: () => void;
  snapshot: IrmDatabaseSnapshot;
  defaultContractId?: string;
  defaultRoomTypeId?: string;
  defaultStartDate: string;
  defaultEndDate: string;
  onSuccess?: (messageAr: string) => void;
}

const WEEKDAY_OPTIONS: Array<{ day: number; labelAr: string }> = [
  { day: 0, labelAr: 'الأحد' },
  { day: 1, labelAr: 'الإثنين' },
  { day: 2, labelAr: 'الثلاثاء' },
  { day: 3, labelAr: 'الأربعاء' },
  { day: 4, labelAr: 'الخميس' },
  { day: 5, labelAr: 'الجمعة' },
  { day: 6, labelAr: 'السبت' },
];

const OPERATION_OPTIONS: Array<{
  type: BulkInventoryAdjustmentType;
  labelAr: string;
  hintAr: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    type: 'INCREASE',
    labelAr: 'زيادة السعة (+)',
    hintAr: 'إضافة غرف يومياً للنطاق',
    icon: PlusCircle,
  },
  {
    type: 'DECREASE',
    labelAr: 'خفض السعة (-)',
    hintAr: 'تقليص آمن مع حماية الحجوزات',
    icon: MinusCircle,
  },
  {
    type: 'SET_QUOTA',
    labelAr: 'تعيين حصة محددة',
    hintAr: 'ضبط السعة اليومية لقيمة دقيقة',
    icon: SlidersHorizontal,
  },
  {
    type: 'ADMIN_BLOCK',
    labelAr: 'حجب / إيقاف إداري',
    hintAr: 'تجميد غرف متاحة مؤقتاً',
    icon: Ban,
  },
  {
    type: 'ADMIN_UNBLOCK',
    labelAr: 'فك إيقاف إداري',
    hintAr: 'إعادة طرح غرف موقوفة يدوياً',
    icon: Unlock,
  },
];

const QUICK_REASON_PRESETS = [
  'تعديل حصة متفق عليه مع المورد',
  'زيادة استيعاب موسمية معتمدة',
  'حجب إداري مؤقت للتنسيق التشغيلي',
  'فك إيقاف غرف وإعادة طرحها للبيع',
];

export const BulkInventoryAdjustmentModal: React.FC<BulkInventoryAdjustmentModalProps> = ({
  open,
  onClose,
  snapshot,
  defaultContractId,
  defaultRoomTypeId,
  defaultStartDate,
  defaultEndDate,
  onSuccess,
}) => {
  const activeContracts = useMemo(
    () => snapshot.contracts.filter((c) => c.status === 'ACTIVE'),
    [snapshot.contracts]
  );

  const initialContractId = useMemo(() => {
    if (defaultContractId && defaultContractId !== 'ALL') {
      const match = activeContracts.find((c) => c.id === defaultContractId);
      if (match) return match.id;
    }
    return activeContracts[0]?.id ?? '';
  }, [activeContracts, defaultContractId]);

  const [contractId, setContractId] = useState<string>(initialContractId);
  const [selectedRoomTypeIds, setSelectedRoomTypeIds] = useState<string[]>([]);
  const [adjustmentType, setAdjustmentType] = useState<BulkInventoryAdjustmentType>('INCREASE');
  const [startDate, setStartDate] = useState<string>(defaultStartDate);
  const [endDate, setEndDate] = useState<string>(defaultEndDate);
  const [dateRangeMode, setDateRangeMode] = useState<BulkInventoryDateRangeMode>('NIGHTS_HALF_OPEN');
  const [selectedDaysOfWeek, setSelectedDaysOfWeek] = useState<number[]>([]);
  const [numericValue, setNumericValue] = useState<number>(2);
  const [reason, setReason] = useState<string>('');
  const [highImpactConfirmed, setHighImpactConfirmed] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const selectedContract = useMemo(
    () => activeContracts.find((c) => c.id === contractId) ?? activeContracts[0] ?? null,
    [activeContracts, contractId]
  );

  // Sync defaults when modal opens
  useEffect(() => {
    if (!open) return;
    const nextContractId =
      defaultContractId && defaultContractId !== 'ALL' && activeContracts.some((c) => c.id === defaultContractId)
        ? defaultContractId
        : activeContracts[0]?.id ?? '';
    setContractId(nextContractId);

    const targetContract = activeContracts.find((c) => c.id === nextContractId);
    if (targetContract) {
      if (
        defaultRoomTypeId &&
        defaultRoomTypeId !== 'ALL' &&
        targetContract.allocations.some((a) => a.roomTypeId === defaultRoomTypeId)
      ) {
        setSelectedRoomTypeIds([defaultRoomTypeId]);
      } else if (targetContract.allocations.length > 0) {
        setSelectedRoomTypeIds([targetContract.allocations[0].roomTypeId]);
      } else {
        setSelectedRoomTypeIds([]);
      }
      // Clamp default dates within contract bounds if needed
      const clampedStart =
        defaultStartDate >= targetContract.startDate && defaultStartDate <= targetContract.endDate
          ? defaultStartDate
          : targetContract.startDate;
      const clampedEnd =
        defaultEndDate > clampedStart && defaultEndDate <= targetContract.endDate
          ? defaultEndDate
          : targetContract.endDate;
      setStartDate(clampedStart);
      setEndDate(clampedEnd);
    } else {
      setSelectedRoomTypeIds([]);
      setStartDate(defaultStartDate);
      setEndDate(defaultEndDate);
    }

    setAdjustmentType('INCREASE');
    setDateRangeMode('NIGHTS_HALF_OPEN');
    setSelectedDaysOfWeek([]);
    setNumericValue(2);
    setReason('');
    setHighImpactConfirmed(false);
    setSubmitError(null);
  }, [open, defaultContractId, defaultRoomTypeId, defaultStartDate, defaultEndDate, activeContracts]);

  // When user switches contract inside the modal, reset selected room types to its first allocation
  const handleContractChange = (nextId: string) => {
    setContractId(nextId);
    setSubmitError(null);
    setHighImpactConfirmed(false);
    const c = activeContracts.find((item) => item.id === nextId);
    if (c && c.allocations.length > 0) {
      setSelectedRoomTypeIds([c.allocations[0].roomTypeId]);
      if (startDate < c.startDate || startDate > c.endDate) {
        setStartDate(c.startDate);
      }
      if (endDate <= c.startDate || endDate > c.endDate) {
        setEndDate(c.endDate);
      }
    } else {
      setSelectedRoomTypeIds([]);
    }
  };

  const toggleRoomType = (rtId: string) => {
    setSubmitError(null);
    setHighImpactConfirmed(false);
    setSelectedRoomTypeIds((prev) =>
      prev.includes(rtId) ? prev.filter((id) => id !== rtId) : [...prev, rtId]
    );
  };

  const toggleDayOfWeek = (day: number) => {
    setSubmitError(null);
    setHighImpactConfirmed(false);
    setSelectedDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const draftInput = useMemo<BulkInventoryAdjustmentInput>(
    () => ({
      contractId: selectedContract?.id ?? '',
      roomTypeId: selectedRoomTypeIds[0] ?? '',
      roomTypeIds: selectedRoomTypeIds,
      adjustmentType,
      startDate,
      endDate,
      dateRangeMode,
      daysOfWeek: selectedDaysOfWeek.length > 0 ? selectedDaysOfWeek : undefined,
      deltaCount: adjustmentType === 'SET_QUOTA' ? undefined : numericValue,
      targetQuotaValue: adjustmentType === 'SET_QUOTA' ? numericValue : undefined,
      reason,
      expectedContractVersion: selectedContract?.version ?? 1,
    }),
    [
      selectedContract,
      selectedRoomTypeIds,
      adjustmentType,
      startDate,
      endDate,
      dateRangeMode,
      selectedDaysOfWeek,
      numericValue,
      reason,
    ]
  );

  const livePreview = useMemo(
    () =>
      previewBulkInventoryAdjustmentPure({
        state: snapshot,
        input: draftInput,
        referenceTodayIso: getCurrentLocalIsoDate(),
      }),
    [snapshot, draftInput]
  );

  const canSubmit =
    !isSubmitting &&
    livePreview.canApply &&
    reason.trim().length >= 3 &&
    (!livePreview.summary.isHighImpact || highImpactConfirmed);

  const handleConfirmBulkAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedContract) return;

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const uniqueIdemKey = `UI-BULK-INV-${selectedContract.id}-v${selectedContract.version ?? 1}-${Date.now()}`;
      const res = await irmRepository.bulkAdjustContractInventory({
        ...draftInput,
        idempotencyKey: uniqueIdemKey,
      });

      if (res.success) {
        toastBus.show(res.messageAr, 'success');
        onSuccess?.(res.messageAr);
        onClose();
      } else {
        setSubmitError(res.messageAr || res.errorMessageAr || 'تعذر تنفيذ تعديل المخزون الجماعي.');
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء تعديل المخزون.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <UnifiedModal
      open={open}
      onClose={onClose}
      title="تعديل المخزون الفندقي الجماعي الآمن (Bulk Inventory Adjustment)"
      subtitle="معاينة فورية للأثر قبل وبعد التعديل مع حماية ذرية كاملة للحجوزات المؤكدة والمؤقتة ومنع أي تعديل جزئي عند التعارض"
      maxWidth="4xl"
      testId="bulk-inventory-adjustment-modal"
    >
      {activeContracts.length === 0 ? (
        <div className="p-6 text-center text-xs text-slate-600 bg-[#FAF8F5] rounded-xl border border-slate-200">
          لا توجد عقود فندقية نشطة (ACTIVE) متاحة حالياً لإجراء تعديل مخزون جماعي. يرجى تفعيل عقد أولاً من قسم العقود.
        </div>
      ) : (
        <form onSubmit={handleConfirmBulkAdjust} className="space-y-4 text-xs">
          {/* Row 1: Contract & Dates */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200">
            <div className="md:col-span-5">
              <label
                htmlFor="bulk-inv-contract-select"
                className="block font-bold text-[#0F1D3A] mb-1"
              >
                العقد النشط (فندق + مورد) *
              </label>
              <select
                id="bulk-inv-contract-select"
                data-testid="bulk-inv-contract-select"
                value={selectedContract?.id ?? ''}
                onChange={(e) => handleContractChange(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold text-[#0F1D3A]"
              >
                {activeContracts.map((c) => {
                  const hotel = snapshot.hotels.find((h) => h.id === c.hotelId);
                  const supplier = snapshot.suppliers.find((s) => s.id === c.supplierId);
                  return (
                    <option key={c.id} value={c.id}>
                      {c.contractNumber} — {hotel?.nameAr ?? c.hotelId} ({supplier?.tradeName ?? c.supplierId}) [v{c.version ?? 1}]
                    </option>
                  );
                })}
              </select>
              {selectedContract && (
                <div className="text-[11px] text-slate-500 mt-1 font-mono">
                  سريان العقد: {formatDate(selectedContract.startDate)} ➔ {formatDate(selectedContract.endDate)}
                </div>
              )}
            </div>

            <div className="md:col-span-2">
              <label htmlFor="bulk-inv-start-date" className="block font-bold text-[#0F1D3A] mb-1">
                من تاريخ *
              </label>
              <input
                id="bulk-inv-start-date"
                data-testid="bulk-inv-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  setSubmitError(null);
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white font-mono"
                required
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="bulk-inv-end-date" className="block font-bold text-[#0F1D3A] mb-1">
                إلى تاريخ *
              </label>
              <input
                id="bulk-inv-end-date"
                data-testid="bulk-inv-end-date"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value);
                  setSubmitError(null);
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white font-mono"
                required
              />
            </div>

            <div className="md:col-span-3">
              <label htmlFor="bulk-inv-range-mode" className="block font-bold text-[#0F1D3A] mb-1">
                نمط احتساب النطاق
              </label>
              <select
                id="bulk-inv-range-mode"
                data-testid="bulk-inv-range-mode"
                value={dateRangeMode}
                onChange={(e) => setDateRangeMode(e.target.value as BulkInventoryDateRangeMode)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-2 bg-white"
              >
                <option value="NIGHTS_HALF_OPEN">ليالي إقامة [من، إلى) (تاريخ النهاية غير مشمول)</option>
                <option value="INCLUSIVE">نطاق شامل [من .. إلى] (يشمل تاريخ النهاية)</option>
              </select>
            </div>

            {/* Room Types Multi-Select */}
            {selectedContract && (
              <div className="md:col-span-12 pt-2 border-t border-slate-200/80">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <span className="font-bold text-[#0F1D3A]">
                    فئات الغرف المستهدفة ({selectedRoomTypeIds.length} / {selectedContract.allocations.length}) *
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = selectedContract.allocations.map((a) => a.roomTypeId);
                      setSelectedRoomTypeIds(
                        selectedRoomTypeIds.length === allIds.length ? [allIds[0]] : allIds
                      );
                    }}
                    className="text-[11px] font-bold text-[#6E1423] hover:underline cursor-pointer"
                  >
                    {selectedRoomTypeIds.length === selectedContract.allocations.length
                      ? 'الاكتفاء بالفئة الأولى'
                      : 'تحديد جميع فئات العقد'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {selectedContract.allocations.map((alloc) => {
                    const checked = selectedRoomTypeIds.includes(alloc.roomTypeId);
                    return (
                      <button
                        key={alloc.roomTypeId}
                        type="button"
                        data-testid={`bulk-roomtype-toggle-${alloc.roomTypeId}`}
                        onClick={() => toggleRoomType(alloc.roomTypeId)}
                        className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition-colors cursor-pointer flex items-center gap-1.5 ${
                          checked
                            ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-[#0F1D3A]'
                        }`}
                      >
                        <span>{alloc.roomTypeNameAr}</span>
                        <span
                          className={`font-mono text-[10px] px-1.5 py-0.5 rounded ${
                            checked ? 'bg-white/15 text-[#C9A84C]' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          حصة أساس: {alloc.contractedRoomsCount}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Optional Day of Week Filter */}
            <div className="md:col-span-12 pt-2 border-t border-slate-200/80 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-600 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-[#6E1423]" />
                <span>تصفية أيام الأسبوع (اختياري):</span>
              </span>
              <button
                type="button"
                onClick={() => setSelectedDaysOfWeek([])}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                  selectedDaysOfWeek.length === 0
                    ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                    : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                كل الأيام
              </button>
              <button
                type="button"
                onClick={() => setSelectedDaysOfWeek([4, 5])}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                  selectedDaysOfWeek.length === 2 &&
                  selectedDaysOfWeek.includes(4) &&
                  selectedDaysOfWeek.includes(5)
                    ? 'bg-[#6E1423] text-white border-[#6E1423]'
                    : 'bg-white text-slate-600 border-slate-300'
                }`}
              >
                نهاية الأسبوع (خميس/جمعة)
              </button>
              <div className="flex flex-wrap gap-1">
                {WEEKDAY_OPTIONS.map((w) => {
                  const active = selectedDaysOfWeek.includes(w.day);
                  return (
                    <button
                      key={w.day}
                      type="button"
                      onClick={() => toggleDayOfWeek(w.day)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer ${
                        active
                          ? 'bg-amber-600 text-white border-amber-600'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {w.labelAr}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Row 2: Operation Type Selector + Numeric Input + Reason */}
          <div className="space-y-3">
            <div>
              <div className="font-bold text-[#0F1D3A] mb-1.5">نوع التعديل الجماعي *</div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                {OPERATION_OPTIONS.map((op) => {
                  const Icon = op.icon;
                  const active = adjustmentType === op.type;
                  return (
                    <button
                      key={op.type}
                      type="button"
                      data-testid={`bulk-op-${op.type}`}
                      onClick={() => {
                        setAdjustmentType(op.type);
                        setSubmitError(null);
                        setHighImpactConfirmed(false);
                        if (op.type === 'SET_QUOTA' && selectedContract) {
                          const firstAlloc = selectedContract.allocations.find(
                            (a) => a.roomTypeId === selectedRoomTypeIds[0]
                          );
                          setNumericValue(firstAlloc?.contractedRoomsCount ?? 10);
                        } else if (numericValue <= 0) {
                          setNumericValue(1);
                        }
                      }}
                      className={`p-2.5 rounded-xl border text-start transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0F1D3A] text-white border-[#0F1D3A] shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-[#0F1D3A]/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 font-bold">
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C9A84C]' : 'text-[#6E1423]'}`} />
                        <span>{op.labelAr}</span>
                      </div>
                      <div className={`text-[10px] mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                        {op.hintAr}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-3">
                <label htmlFor="bulk-inv-qty-input" className="block font-bold text-[#0F1D3A] mb-1">
                  {adjustmentType === 'SET_QUOTA'
                    ? 'الحصة اليومية المستهدفة (غرفة/ليلة) *'
                    : adjustmentType === 'INCREASE'
                      ? 'عدد الغرف المضافة لكل ليلة *'
                      : adjustmentType === 'DECREASE'
                        ? 'عدد الغرف المخفّضة لكل ليلة *'
                        : adjustmentType === 'ADMIN_BLOCK'
                          ? 'عدد الغرف المحجوبة لكل ليلة *'
                          : 'عدد الغرف المفكوك إيقافها *'}
                </label>
                <input
                  id="bulk-inv-qty-input"
                  data-testid="bulk-inv-qty-input"
                  type="number"
                  min={adjustmentType === 'SET_QUOTA' ? 0 : 1}
                  step={1}
                  value={numericValue}
                  onChange={(e) => {
                    setNumericValue(Math.floor(Number(e.target.value)));
                    setSubmitError(null);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold text-sm text-[#0F1D3A]"
                  required
                />
              </div>

              <div className="md:col-span-9">
                <label htmlFor="bulk-inv-reason-input" className="block font-bold text-[#0F1D3A] mb-1">
                  السبب الموثق للتعديل (إلزامي لسجل التدقيق وحركة المخزون) *
                </label>
                <input
                  id="bulk-inv-reason-input"
                  data-testid="bulk-inv-reason-input"
                  type="text"
                  value={reason}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setSubmitError(null);
                  }}
                  placeholder="مثال: موافقة المورد على إضافة 3 غرف يومياً خلال ذروة الأسبوع..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
                <div className="flex flex-wrap gap-1.5 mt-1.5">
                  {QUICK_REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setReason(preset)}
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-medium cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Row 3: Live Impact Summary KPIs */}
          <div
            data-testid="bulk-inv-preview-summary"
            className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200"
          >
            <div className="bg-white p-2.5 rounded-lg border border-slate-200">
              <div className="text-[10px] text-slate-500">الخلايا المشمولة</div>
              <div className="font-mono font-bold text-sm text-[#0F1D3A] tabular-nums mt-0.5">
                {livePreview.summary.totalCellsAffected} خلية
              </div>
              <div className="text-[10px] text-slate-500">
                {livePreview.summary.totalNights} ليلة × {livePreview.summary.totalRoomTypes} فئة
              </div>
            </div>

            <div className="bg-white p-2.5 rounded-lg border border-slate-200">
              <div className="text-[10px] text-slate-500">صافي أثر السعة</div>
              <div
                className={`font-mono font-bold text-sm tabular-nums mt-0.5 ${
                  livePreview.summary.totalCapacityDelta > 0
                    ? 'text-[#0D684E]'
                    : livePreview.summary.totalCapacityDelta < 0
                      ? 'text-[#6E1423]'
                      : 'text-slate-600'
                }`}
              >
                {livePreview.summary.totalCapacityDelta > 0
                  ? `+${livePreview.summary.totalCapacityDelta}`
                  : livePreview.summary.totalCapacityDelta}{' '}
                غرفة×ليلة
              </div>
            </div>

            <div className="bg-white p-2.5 rounded-lg border border-slate-200">
              <div className="text-[10px] text-slate-500">صافي أثر الإيقاف</div>
              <div className="font-mono font-bold text-sm text-amber-700 tabular-nums mt-0.5">
                {livePreview.summary.totalBlockedDelta > 0
                  ? `+${livePreview.summary.totalBlockedDelta}`
                  : livePreview.summary.totalBlockedDelta}{' '}
                غرفة×ليلة
              </div>
            </div>

            <div className="bg-white p-2.5 rounded-lg border border-slate-200">
              <div className="text-[10px] text-slate-500">صافي أثر المتاح للبيع</div>
              <div
                className={`font-mono font-bold text-sm tabular-nums mt-0.5 ${
                  livePreview.summary.totalAvailableDelta > 0
                    ? 'text-[#0D684E]'
                    : livePreview.summary.totalAvailableDelta < 0
                      ? 'text-[#6E1423]'
                      : 'text-slate-600'
                }`}
              >
                {livePreview.summary.totalAvailableDelta > 0
                  ? `+${livePreview.summary.totalAvailableDelta}`
                  : livePreview.summary.totalAvailableDelta}{' '}
                غرفة×ليلة
              </div>
            </div>

            <div className="bg-white p-2.5 rounded-lg border border-slate-200">
              <div className="text-[10px] text-slate-500">حالة السلامة والتعارض</div>
              <div className="mt-0.5 flex items-center gap-1 font-bold text-xs">
                {livePreview.conflicts.length > 0 || livePreview.validationErrorsAr.length > 0 ? (
                  <span className="text-[#6E1423] flex items-center gap-1">
                    <ShieldAlert className="w-4 h-4 shrink-0" />
                    <span>
                      {livePreview.conflicts.length > 0
                        ? `${livePreview.conflicts.length} تعارض`
                        : 'بيانات غير مكتملة'}
                    </span>
                  </span>
                ) : (
                  <span className="text-[#0D684E] flex items-center gap-1">
                    <ShieldCheck className="w-4 h-4 shrink-0" />
                    <span>آمن للتنفيذ الذري</span>
                  </span>
                )}
              </div>
              <div className="text-[10px] text-slate-500">
                حجوزات قائمة محمية: {livePreview.summary.activeConsumingReservationsCount}
              </div>
            </div>
          </div>

          {/* Validation Errors or Conflict Warnings */}
          {livePreview.validationErrorsAr.length > 0 && (
            <div
              data-testid="bulk-inv-validation-errors"
              className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 space-y-1"
            >
              <div className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>تنبيه تحقق النطاق والمدخلات:</span>
              </div>
              {livePreview.validationErrorsAr.map((err, idx) => (
                <div key={idx} className="text-[11px]">
                  • {err}
                </div>
              ))}
            </div>
          )}

          {livePreview.conflicts.length > 0 && (
            <div
              data-testid="bulk-inv-conflict-alert"
              className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-[#6E1423] space-y-1.5"
            >
              <div className="font-bold flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>
                  تم إيقاف التنفيذ لحماية الحجوزات القائمة ({livePreview.conflicts.length} تعارض مخزني — لن يُنفذ أي تعديل جزئي):
                </span>
              </div>
              <div className="max-h-28 overflow-y-auto space-y-1">
                {livePreview.conflicts.map((c, idx) => (
                  <div key={`${c.roomTypeId}-${c.nightDate}-${idx}`} className="text-[11px] font-medium">
                    • {c.reasonAr}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* High-Impact Safeguard */}
          {livePreview.canApply && livePreview.summary.isHighImpact && (
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50/90 border border-amber-300 text-amber-950 cursor-pointer">
              <input
                type="checkbox"
                data-testid="bulk-inv-high-impact-checkbox"
                checked={highImpactConfirmed}
                onChange={(e) => setHighImpactConfirmed(e.target.checked)}
                className="mt-0.5 rounded border-amber-400"
              />
              <span className="text-[11px] leading-relaxed">
                <strong className="font-bold">تنبيه تعديل واسع النطاق:</strong> هذا الإجراء يعدّل{' '}
                <span className="font-mono font-bold">{livePreview.summary.totalCellsAffected}</span> خلية ليلية بصافي أثر{' '}
                <span className="font-mono font-bold">{livePreview.summary.totalAvailableDelta}</span> غرفة×ليلة. أؤكد مراجعتي لجدول المعاينة أدناه والموافقة على التنفيذ الذري.
              </span>
            </label>
          )}

          {/* Before vs After Preview Table */}
          {livePreview.rows.length > 0 && (
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-3.5 py-2 bg-[#0F1D3A] text-white flex items-center justify-between">
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <Layers className="w-4 h-4 text-[#C9A84C]" />
                  <span>جدول معاينة الأثر قبل وبعد التعديل (Before vs After Impact Preview)</span>
                </div>
                <span className="font-mono text-[11px] text-[#C9A84C]">
                  {livePreview.rows.length} صف ليلي
                </span>
              </div>
              <div className="overflow-x-auto max-h-60">
                <table className="w-full text-right text-[11px]" data-testid="bulk-inv-preview-table">
                  <thead className="bg-slate-100 text-slate-700 sticky top-0 border-b border-slate-200">
                    <tr>
                      <th className="px-2.5 py-2">التاريخ</th>
                      <th className="px-2.5 py-2">فئة الغرفة</th>
                      <th className="px-2.5 py-2">السعة (قبل ➔ بعد)</th>
                      <th className="px-2.5 py-2">المحجوز القائم</th>
                      <th className="px-2.5 py-2">الموقوف (قبل ➔ بعد)</th>
                      <th className="px-2.5 py-2">المتاح (قبل ➔ بعد)</th>
                      <th className="px-2.5 py-2">الحالة</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 bg-white">
                    {livePreview.rows.map((row) => (
                      <tr
                        key={`${row.roomTypeId}-${row.nightDate}`}
                        className={row.hasConflict ? 'bg-rose-50/90' : 'hover:bg-slate-50'}
                      >
                        <td className="px-2.5 py-1.5 font-mono font-bold text-[#0F1D3A]">
                          {formatDate(row.nightDate)}
                        </td>
                        <td className="px-2.5 py-1.5 text-slate-700">{row.roomTypeNameAr}</td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">
                          <span>{row.beforeTotalContracted}</span>
                          <span className="mx-1 text-slate-400">➔</span>
                          <span
                            className={`font-bold ${
                              row.capacityDelta > 0
                                ? 'text-[#0D684E]'
                                : row.capacityDelta < 0
                                  ? 'text-[#6E1423]'
                                  : 'text-slate-700'
                            }`}
                          >
                            {row.afterTotalContracted}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums text-slate-700">
                          {row.allocated}{' '}
                          <span className="text-[10px] text-slate-400">
                            (مؤكد {row.confirmed} / مؤقت {row.reserved})
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">
                          <span>{row.beforeBlocked}</span>
                          <span className="mx-1 text-slate-400">➔</span>
                          <span className={row.blockedDelta !== 0 ? 'font-bold text-amber-700' : 'text-slate-600'}>
                            {row.afterBlocked}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5 font-mono tabular-nums">
                          <span>{row.beforeAvailable}</span>
                          <span className="mx-1 text-slate-400">➔</span>
                          <span
                            className={`font-bold ${
                              row.hasConflict
                                ? 'text-[#6E1423]'
                                : row.afterAvailable > row.beforeAvailable
                                  ? 'text-[#0D684E]'
                                  : row.afterAvailable < row.beforeAvailable
                                    ? 'text-amber-700'
                                    : 'text-slate-700'
                            }`}
                          >
                            {row.afterAvailable}
                          </span>
                        </td>
                        <td className="px-2.5 py-1.5">
                          {row.hasConflict ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-100 text-[#6E1423] font-bold">
                              <AlertTriangle className="w-3 h-3" />
                              <span>تعارض</span>
                            </span>
                          ) : row.capacityDelta === 0 && row.blockedDelta === 0 ? (
                            <span className="text-slate-400">دون تغيير</span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-[#0D684E] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              <span>آمن</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {submitError && (
            <div
              data-testid="bulk-inv-submit-error"
              className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-[#6E1423] font-semibold flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Footer Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء وإغلاق
            </button>
            <button
              type="submit"
              data-testid="confirm-bulk-inv-adjust-btn"
              disabled={!canSubmit}
              className={`px-5 py-2 rounded-lg font-bold text-white inline-flex items-center gap-2 transition-colors ${
                canSubmit
                  ? 'bg-[#6E1423] hover:bg-[#57101c] cursor-pointer shadow-sm'
                  : 'bg-slate-300 text-slate-500 cursor-not-allowed'
              }`}
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>جارٍ التنفيذ الذري...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4 text-[#C9A84C]" />
                  <span>تأكيد وتنفيذ التعديل الجماعي الآمن</span>
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </UnifiedModal>
  );
};
