import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BedDouble,
  Calendar,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  ShieldCheck,
  Trash2,
  Wallet,
} from 'lucide-react';
import type {
  CustomerReservation,
  ReservationAmendmentInput,
  ReservationAmendmentPreview,
  TaxAndFeeBeneficiaryClassification,
  TaxAndFeeRule,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  getCreditStatusLabelAr,
  previewCustomerReservationAmendmentPure,
} from '../services/irmEngine';
import { formatDate, formatMoney, getNightsBetween } from '../utils/formatDate';
import { toastBus, UnifiedModal } from '../utils/irmUiHelpers';

interface EditableRoomLine {
  id?: string;
  roomTypeId: string;
  roomTypeNameAr: string;
  roomsCount: number;
  adultsCount: number;
  childrenCount: number;
  guestNamesText: string;
  mealPlan: string;
  sellRatePerNight: number;
  buyRatePerNight: number;
}

interface AmendReservationModalProps {
  open: boolean;
  onClose: () => void;
  reservation: CustomerReservation | null;
  snapshot: IrmDatabaseSnapshot;
  onAmended?: (updatedReservation: CustomerReservation, messageAr: string) => void;
}

const MEAL_PLAN_PRESETS = [
  'RO - بدون وجبات',
  'BB - شامل الإفطار',
  'HB - نصف إقامة (إفطار وعشاء)',
  'FB - إقامة كاملة',
  'AI - شامل كلياً',
];

const REASON_PRESETS = [
  'تمديد أو تعديل تواريخ إقامة العميل',
  'تعديل عدد الغرف أو فئة الغرفة بطلب العميل',
  'تحديث بيانات النزيل الرئيسي أو المرافقين',
  'تعديل سعر البيع أو منح خصم تجاري معتمد',
];

export const AmendReservationModal: React.FC<AmendReservationModalProps> = ({
  open,
  onClose,
  reservation,
  snapshot,
  onAmended,
}) => {
  const [step, setStep] = useState<'EDIT' | 'CONFIRM'>('EDIT');
  const [checkIn, setCheckIn] = useState('');
  const [checkOut, setCheckOut] = useState('');
  const [leadGuestName, setLeadGuestName] = useState('');
  const [rooms, setRooms] = useState<EditableRoomLine[]>([]);
  const [discountAmount, setDiscountAmount] = useState(0);
  const [extraServicesAmount, setExtraServicesAmount] = useState(0);
  const [taxesAndFeesAmount, setTaxesAndFeesAmount] = useState(0);
  const [sellPricesIncludeTax, setSellPricesIncludeTax] = useState(true);
  const [appliedSellTaxPercent, setAppliedSellTaxPercent] = useState(0);
  const [additionalFeesAmount, setAdditionalFeesAmount] = useState(0);
  const [additionalFeesClassification, setAdditionalFeesClassification] =
    useState<TaxAndFeeBeneficiaryClassification>('OTHER_PASS_THROUGH');
  const [selectedTaxRuleIds, setSelectedTaxRuleIds] = useState<string[]>([]);
  const [supplierConfirmationNumber, setSupplierConfirmationNumber] = useState('');
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [creditOverrideApprovalId, setCreditOverrideApprovalId] = useState('');
  const [overrideReasonDraft, setOverrideReasonDraft] = useState('');
  const [overrideFeedback, setOverrideFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Stable idempotency key per confirmation attempt (prevents double-click duplicate commits)
  const attemptIdempotencyKeyRef = useRef<string>('');
  const expectedVersionRef = useRef<number>(1);

  useEffect(() => {
    if (!open || !reservation) return;
    setStep('EDIT');
    setCheckIn(reservation.checkIn);
    setCheckOut(reservation.checkOut);
    setLeadGuestName(reservation.leadGuestName);
    setRooms(
      reservation.rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomTypeNameAr: rm.roomTypeNameAr,
        roomsCount: rm.roomsCount,
        adultsCount: rm.adultsCount,
        childrenCount: rm.childrenCount,
        guestNamesText: (rm.guestNames ?? []).join('، '),
        mealPlan: rm.mealPlan,
        sellRatePerNight: rm.sellRatePerNight,
        buyRatePerNight: rm.buyRatePerNight,
      }))
    );
    setDiscountAmount(reservation.discountAmount);
    setExtraServicesAmount(reservation.extraServicesAmount);
    setTaxesAndFeesAmount(reservation.taxesAndFeesAmount);
    setSellPricesIncludeTax(reservation.taxBreakdown?.sellPricesIncludeTax ?? true);
    setAppliedSellTaxPercent(reservation.taxBreakdown?.appliedSellTaxPercent ?? 0);
    setAdditionalFeesAmount(reservation.taxBreakdown?.additionalFeesAmount ?? 0);
    const scalarFeeLine = reservation.taxBreakdown?.lines?.find(
      (l) => l.ruleId === 'RULE-ADDITIONAL-FEE-SCALAR'
    );
    setAdditionalFeesClassification(scalarFeeLine?.beneficiaryClassification ?? 'OTHER_PASS_THROUGH');
    const activeRuleIdSet = new Set(
      (snapshot.taxAndFeeRules ?? []).filter((r) => r.isActive).map((r) => r.id)
    );
    setSelectedTaxRuleIds(
      (reservation.taxBreakdown?.lines ?? [])
        .map((l) => l.ruleId)
        .filter((rid): rid is string => Boolean(rid && activeRuleIdSet.has(rid)))
    );
    setSupplierConfirmationNumber(reservation.supplierConfirmationNumber);
    setNotes(reservation.notes || '');
    setReason('');
    setCreditOverrideApprovalId('');
    setOverrideReasonDraft('');
    setOverrideFeedback(null);
    setSubmitError(null);
    setIsSubmitting(false);
    expectedVersionRef.current = reservation.version ?? 1;
    attemptIdempotencyKeyRef.current = '';
  }, [open, reservation?.id, reservation?.version]);

  const hotel = useMemo(
    () => (reservation ? snapshot.hotels.find((h) => h.id === reservation.hotelId) ?? null : null),
    [reservation, snapshot.hotels]
  );

  const contract = useMemo(
    () =>
      reservation && reservation.supplyType === 'CONTRACT' && reservation.contractId
        ? snapshot.contracts.find((c) => c.id === reservation.contractId) ?? null
        : null,
    [reservation, snapshot.contracts]
  );

  const supplier = useMemo(
    () => (reservation ? snapshot.suppliers.find((s) => s.id === reservation.supplierId) ?? null : null),
    [reservation, snapshot.suppliers]
  );

  const availableRoomTypeOptions = useMemo(() => {
    if (reservation?.supplyType === 'CONTRACT' && contract) {
      return contract.allocations.map((a) => ({
        roomTypeId: a.roomTypeId,
        nameAr: a.roomTypeNameAr,
        defaultMealPlan: a.mealPlan,
        contractedRoomsCount: a.contractedRoomsCount,
      }));
    }
    if (hotel && hotel.roomTypes.length > 0) {
      return hotel.roomTypes.map((rt) => ({
        roomTypeId: rt.id,
        nameAr: rt.nameAr,
        defaultMealPlan: rt.defaultMealPlan,
        contractedRoomsCount: undefined as number | undefined,
      }));
    }
    return (reservation?.rooms ?? []).map((rm) => ({
      roomTypeId: rm.roomTypeId,
      nameAr: rm.roomTypeNameAr,
      defaultMealPlan: rm.mealPlan,
      contractedRoomsCount: undefined as number | undefined,
    }));
  }, [reservation, contract, hotel]);

  const amendmentInput: ReservationAmendmentInput | null = useMemo(() => {
    if (!reservation) return null;
    const selectedRules: TaxAndFeeRule[] = (snapshot.taxAndFeeRules ?? []).filter(
      (r) =>
        selectedTaxRuleIds.includes(r.id) &&
        r.isActive &&
        r.currency === reservation.currency &&
        r.applicableScope !== 'SUPPLY'
    );
    return {
      reservationId: reservation.id,
      checkIn,
      checkOut,
      leadGuestName,
      rooms: rooms.map((rm) => ({
        id: rm.id,
        roomTypeId: rm.roomTypeId,
        roomTypeNameAr: rm.roomTypeNameAr,
        roomsCount: Number(rm.roomsCount) || 0,
        adultsCount: Number(rm.adultsCount) || 0,
        childrenCount: Number(rm.childrenCount) || 0,
        guestNames: rm.guestNamesText
          .split(/[،,\n]+/)
          .map((g) => g.trim())
          .filter(Boolean),
        mealPlan: rm.mealPlan,
        sellRatePerNight: Number(rm.sellRatePerNight) || 0,
        buyRatePerNight: reservation.supplyType === 'ON_REQUEST' ? Number(rm.buyRatePerNight) || 0 : undefined,
      })),
      extraServicesAmount: Number(extraServicesAmount) || 0,
      taxesAndFeesAmount: Number(taxesAndFeesAmount) || 0,
      sellPricesIncludeTax,
      appliedSellTaxPercent: Number(appliedSellTaxPercent) || 0,
      additionalFeesAmount: Number(additionalFeesAmount) || 0,
      additionalFeesClassification,
      taxAndFeeRules: selectedRules.length > 0 ? selectedRules : undefined,
      discountAmount: Number(discountAmount) || 0,
      supplierConfirmationNumber,
      notes,
      reason,
      creditOverrideApprovalId: creditOverrideApprovalId || undefined,
      expectedReservationVersion: expectedVersionRef.current,
    };
  }, [
    reservation,
    checkIn,
    checkOut,
    leadGuestName,
    rooms,
    extraServicesAmount,
    taxesAndFeesAmount,
    sellPricesIncludeTax,
    appliedSellTaxPercent,
    additionalFeesAmount,
    additionalFeesClassification,
    selectedTaxRuleIds,
    snapshot.taxAndFeeRules,
    discountAmount,
    supplierConfirmationNumber,
    notes,
    reason,
    creditOverrideApprovalId,
  ]);

  const livePreview: ReservationAmendmentPreview | null = useMemo(() => {
    if (!amendmentInput) return null;
    return previewCustomerReservationAmendmentPure({
      state: snapshot,
      input: amendmentInput,
    });
  }, [snapshot, amendmentInput]);

  if (!open || !reservation) return null;

  const updateRoomLine = (index: number, patch: Partial<EditableRoomLine>) => {
    setRooms((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        const next = { ...item, ...patch };
        if (patch.roomTypeId) {
          const matchedOpt = availableRoomTypeOptions.find((o) => o.roomTypeId === patch.roomTypeId);
          if (matchedOpt) {
            next.roomTypeNameAr = matchedOpt.nameAr;
          }
        }
        return next;
      })
    );
    setSubmitError(null);
  };

  const addRoomLine = () => {
    const firstOpt = availableRoomTypeOptions[0];
    if (!firstOpt) return;
    setRooms((prev) => [
      ...prev,
      {
        roomTypeId: firstOpt.roomTypeId,
        roomTypeNameAr: firstOpt.nameAr,
        roomsCount: 1,
        adultsCount: 2,
        childrenCount: 0,
        guestNamesText: '',
        mealPlan: firstOpt.defaultMealPlan || 'BB - شامل الإفطار',
        sellRatePerNight: prev[0]?.sellRatePerNight ?? 800,
        buyRatePerNight: prev[0]?.buyRatePerNight ?? 600,
      },
    ]);
    setSubmitError(null);
  };

  const removeRoomLine = (index: number) => {
    if (rooms.length <= 1) return;
    setRooms((prev) => prev.filter((_, idx) => idx !== index));
    setSubmitError(null);
  };

  const handleProceedToConfirm = () => {
    setSubmitError(null);
    if (!livePreview) return;
    if (!livePreview.valid) {
      setSubmitError(livePreview.errorMessageAr || 'يرجى تصحيح بيانات التعديل قبل المتابعة.');
      return;
    }
    if (!livePreview.hasChanges) {
      setSubmitError('لم يتم تعديل أي حقل بعد. عدّل حقلاً واحداً على الأقل للمتابعة.');
      return;
    }
    if (!reason.trim()) {
      setSubmitError('يرجى إدخال سبب التعديل الموثق قبل مراجعة التأكيد النهائي.');
      return;
    }
    attemptIdempotencyKeyRef.current = `IDEMP-UI-AMEND-${reservation.id}-v${expectedVersionRef.current}-${Date.now()}`;
    setStep('CONFIRM');
  };

  const handleConfirmSubmit = async () => {
    if (!amendmentInput || isSubmitting) return;
    setSubmitError(null);
    setIsSubmitting(true);
    try {
      const outcome = await irmRepository.amendCustomerReservation({
        ...amendmentInput,
        idempotencyKey:
          attemptIdempotencyKeyRef.current ||
          `IDEMP-UI-AMEND-${reservation.id}-v${expectedVersionRef.current}-${Date.now()}`,
      });

      if (!outcome.success) {
        setSubmitError(outcome.messageAr);
        if (outcome.outcomeStatus === 'CONFLICT') {
          toastBus.show(outcome.messageAr, 'warning');
        }
        return;
      }

      toastBus.show(
        `تم تعديل الحجز ${reservation.reservationNumber} بنجاح (v${outcome.newVersion ?? (reservation.version ?? 1) + 1})`,
        'success'
      );
      if (outcome.reservation) {
        onAmended?.(outcome.reservation, outcome.messageAr);
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const nightsCount = Math.max(0, getNightsBetween(checkIn, checkOut));

  const formatSignedDelta = (delta: number, suffix: string) => {
    if (delta === 0) return `0 ${suffix}`;
    return `${delta > 0 ? '+' : ''}${delta} ${suffix}`;
  };

  return (
    <UnifiedModal
      open={open}
      onClose={isSubmitting ? () => undefined : onClose}
      title={`تعديل الحجز الموثق — ${reservation.reservationNumber}`}
      subtitle={`${hotel?.nameAr ?? reservation.city} · ${
        reservation.supplyType === 'CONTRACT'
          ? `مخزون عقد (${contract?.contractNumber ?? ''})`
          : `عند الطلب — المورد: ${supplier?.tradeName ?? reservation.supplierId}`
      } · العملة: ${reservation.currency} · الإصدار الحالي v${reservation.version ?? 1}`}
      maxWidth="4xl"
      testId="amend-reservation-modal"
      footer={
        <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2.5 w-full">
          <div className="text-[11px] text-slate-600">
            {step === 'EDIT'
              ? 'الخطوة 1 من 2: تعديل الحقول والتحقق الفوري من المخزون والأثر المالي'
              : 'الخطوة 2 من 2: مراجعة الفروقات قبل التنفيذ الذري النهائي'}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {step === 'CONFIRM' ? (
              <>
                <button
                  type="button"
                  data-testid="amend-back-to-edit-btn"
                  disabled={isSubmitting}
                  onClick={() => {
                    setSubmitError(null);
                    setStep('EDIT');
                  }}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>العودة لتعديل الحقول</span>
                </button>
                <button
                  type="button"
                  data-testid="amend-confirm-submit-btn"
                  disabled={isSubmitting || !livePreview?.valid || !livePreview?.hasChanges}
                  onClick={handleConfirmSubmit}
                  className="px-4 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-[#C9A84C]" />
                  )}
                  <span>{isSubmitting ? 'جاري التنفيذ الذري...' : 'تأكيد وحفظ التعديل'}</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  data-testid="amend-cancel-btn"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  data-testid="amend-review-btn"
                  disabled={!livePreview?.valid || !livePreview?.hasChanges}
                  onClick={handleProceedToConfirm}
                  className="px-4 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span>مراجعة ملخص التعديل</span>
                  <ArrowLeft className="w-3.5 h-3.5 text-[#C9A84C]" />
                </button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-4">
        {/* Step Indicator */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div
            className={`px-3 py-2 rounded-lg border flex items-center gap-2 font-bold ${
              step === 'EDIT'
                ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                : 'bg-emerald-50 text-[#0D684E] border-emerald-200'
            }`}
          >
            <Edit3 className="w-3.5 h-3.5 shrink-0" />
            <span>1. تعديل بيانات الحجز</span>
          </div>
          <div
            className={`px-3 py-2 rounded-lg border flex items-center gap-2 font-bold ${
              step === 'CONFIRM'
                ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                : 'bg-[#FAF8F5] text-slate-600 border-slate-200'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
            <span>2. ملخص الفروقات والتأكيد النهائي</span>
          </div>
        </div>

        {/* Inline Error Banner (Validation / Overbooking / OCC / RBAC) */}
        {(submitError || (livePreview && !livePreview.valid)) && (
          <div
            role="alert"
            data-testid="amend-error-banner"
            className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 text-xs flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[#6E1423] shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">تعذّر اعتماد التعديل</div>
              <div>{submitError || livePreview?.errorMessageAr}</div>
            </div>
          </div>
        )}

        {/* Command 28 P1-C: Credit Exposure Check Banner for Amendments */}
        {livePreview?.creditCheck && (() => {
          const cc = livePreview.creditCheck;
          const matchingOverrides = (snapshot.creditOverrideApprovals ?? []).filter(
            (a) =>
              a.customerId === reservation.customerId &&
              a.currency === reservation.currency &&
              a.operationType === 'AMEND_RESERVATION' &&
              a.status === 'APPROVED' &&
              (!a.targetReservationId || a.targetReservationId === reservation.id)
          );
          if (livePreview.sellDelta <= 0 && cc.allowed && matchingOverrides.length === 0) {
            return null;
          }
          return (
            <div
              data-testid="amend-credit-exposure-banner"
              className={`p-3 rounded-xl border text-xs space-y-2 ${
                cc.allowed
                  ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
                  : 'bg-rose-50 border-rose-300 text-rose-950'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                <span>فحص الحد الائتماني للتعديل ({reservation.currency})</span>
                <span className="px-2 py-0.5 rounded-full bg-white border border-slate-300 text-[11px]">
                  {getCreditStatusLabelAr(cc.statusAfter)}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
                <div>الحد: {formatMoney(cc.creditLimit, reservation.currency)}</div>
                <div>المكشوف الحالي: {formatMoney(cc.currentUsedCredit, reservation.currency)}</div>
                <div>زيادة الالتزام: {formatMoney(cc.additionalObligationAmount, reservation.currency)}</div>
                <div>
                  المتاح بعد التعديل:{' '}
                  {formatMoney(cc.remainingCreditAfter, reservation.currency)}
                </div>
              </div>
              <div className="text-[11px] font-semibold">{cc.messageAr}</div>
              {matchingOverrides.length > 0 && (
                <div>
                  <label className="block text-[11px] font-bold mb-1">موافقة تجاوز ائتماني معتمدة للتعديل:</label>
                  <select
                    data-testid="amend-credit-override-select"
                    value={creditOverrideApprovalId}
                    onChange={(e) => setCreditOverrideApprovalId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">بدون موافقة تجاوز</option>
                    {matchingOverrides.map((ov) => (
                      <option key={ov.id} value={ov.id}>
                        {ov.referenceNumber || ov.id} — يغطي زيادة حتى {formatMoney(ov.requestedObligationAmount, ov.currency)}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {!cc.allowed && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <input
                    type="text"
                    data-testid="amend-override-reason-input"
                    value={overrideReasonDraft}
                    onChange={(e) => setOverrideReasonDraft(e.target.value)}
                    placeholder="سبب طلب الموافقة الائتمانية..."
                    className="flex-1 min-w-[180px] rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    data-testid="amend-request-override-btn"
                    onClick={async () => {
                      setOverrideFeedback(null);
                      const reqReason = overrideReasonDraft.trim() || reason.trim();
                      if (!reqReason) {
                        setOverrideFeedback({ ok: false, text: 'يرجى إدخال سبب التعديل أو طلب التجاوز أولاً.' });
                        return;
                      }
                      const res = await irmRepository.requestCreditOverride({
                        customerId: reservation.customerId,
                        currency: reservation.currency,
                        operationType: 'AMEND_RESERVATION',
                        targetReservationId: reservation.id,
                        requestedObligationAmount: cc.additionalObligationAmount,
                        reason: reqReason,
                        idempotencyKey: `IDEM-UI-AMEND-OV-${reservation.id}-${Date.now()}`,
                      });
                      setOverrideFeedback({ ok: res.success, text: res.messageAr });
                      if (res.success) {
                        setOverrideReasonDraft('');
                        toastBus.show(res.messageAr, 'success');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold text-xs cursor-pointer"
                  >
                    طلب موافقة تجاوز ائتماني
                  </button>
                </div>
              )}
              {overrideFeedback && (
                <div className="p-2 rounded bg-white border border-slate-200 text-[11px] font-semibold">
                  {overrideFeedback.text}
                </div>
              )}
            </div>
          );
        })()}

        {step === 'EDIT' ? (
          <div className="space-y-4">
            {/* Protected Immutable Identity Strip */}
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#0F1D3A]">ثوابت محمية أثناء التعديل:</span>
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px]">
                  العملة: {reservation.currency}
                </span>
                <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px]">
                  المورد المختار: {supplier?.tradeName ?? reservation.supplierId}
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono text-[11px]">
                  المدفوع المحفوظ: {formatMoney(reservation.paidAmount, reservation.currency)}
                </span>
              </div>
              <span className="text-[11px] text-slate-500">
                قاعدة الليالي: [Check-In, Check-Out)
              </span>
            </div>

            {/* Section 1: Stay Dates & Lead Guest */}
            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-[#6E1423]" />
                <span>تواريخ الإقامة والنزيل الرئيسي</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 block">تاريخ الدخول (Check-In)</span>
                  <input
                    type="date"
                    data-testid="amend-checkin-input"
                    value={checkIn}
                    onChange={(e) => {
                      setCheckIn(e.target.value);
                      setSubmitError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 block">تاريخ المغادرة (Check-Out)</span>
                  <input
                    type="date"
                    data-testid="amend-checkout-input"
                    value={checkOut}
                    onChange={(e) => {
                      setCheckOut(e.target.value);
                      setSubmitError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                  />
                </label>
                <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex flex-col justify-center">
                  <span className="text-[11px] text-slate-500">عدد الليالي المحسوب</span>
                  <div className="font-mono font-bold text-sm text-[#0F1D3A] mt-0.5 flex items-center gap-2">
                    <span>{nightsCount} ليالٍ</span>
                    {nightsCount !== reservation.nightsCount && (
                      <span className="text-[11px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-900">
                        {formatSignedDelta(nightsCount - reservation.nightsCount, 'ليلة')}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pt-1">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 block">اسم النزيل الرئيسي (Lead Guest)</span>
                  <input
                    type="text"
                    data-testid="amend-lead-guest-input"
                    value={leadGuestName}
                    onChange={(e) => {
                      setLeadGuestName(e.target.value);
                      setSubmitError(null);
                    }}
                    placeholder="الاسم الكامل للنزيل الرئيسي"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#0F1D3A] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 block">رقم تأكيد المورد / الفندق (HCN)</span>
                  <input
                    type="text"
                    data-testid="amend-hcn-input"
                    value={supplierConfirmationNumber}
                    onChange={(e) => {
                      setSupplierConfirmationNumber(e.target.value);
                      setSubmitError(null);
                    }}
                    placeholder="مثال: HCN-2026-901"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            {/* Section 2: Rooms, Room Types, Guests, Meal Plan & Nightly Sell Rate */}
            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <BedDouble className="w-3.5 h-3.5 text-[#6E1423]" />
                  <span>الغرف والفئات والنزلاء وخطة الوجبات ({rooms.length} سطر)</span>
                </h4>
                <button
                  type="button"
                  data-testid="amend-add-room-line-btn"
                  onClick={addRoomLine}
                  className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-[#0D684E]" />
                  <span>إضافة فئة غرفة أخرى</span>
                </button>
              </div>

              <div className="space-y-3">
                {rooms.map((rm, idx) => (
                  <div
                    key={rm.id || `line-${idx}`}
                    data-testid={`amend-room-line-${idx}`}
                    className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0F1D3A]">سطر الغرفة #{idx + 1}</span>
                      {rooms.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeRoomLine(idx)}
                          aria-label={`حذف سطر الغرفة ${idx + 1}`}
                          className="text-rose-700 hover:text-rose-900 inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>حذف السطر</span>
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <label className="space-y-1 sm:col-span-2">
                        <span className="font-semibold text-slate-700 block">فئة / نوع الغرفة</span>
                        <select
                          data-testid={`amend-room-type-select-${idx}`}
                          value={rm.roomTypeId}
                          onChange={(e) => updateRoomLine(idx, { roomTypeId: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#0F1D3A] focus:outline-none"
                        >
                          {availableRoomTypeOptions.map((opt) => (
                            <option key={opt.roomTypeId} value={opt.roomTypeId}>
                              {opt.nameAr}
                              {opt.contractedRoomsCount !== undefined
                                ? ` (حصّة العقد: ${opt.contractedRoomsCount})`
                                : ''}
                            </option>
                          ))}
                        </select>
                      </label>

                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700 block">عدد الغرف</span>
                        <input
                          type="number"
                          min={1}
                          step={1}
                          data-testid={`amend-rooms-count-input-${idx}`}
                          value={rm.roomsCount}
                          onChange={(e) =>
                            updateRoomLine(idx, { roomsCount: Math.max(1, parseInt(e.target.value || '1', 10)) })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700 block">
                          سعر البيع / ليلة ({reservation.currency})
                        </span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          data-testid={`amend-sell-rate-input-${idx}`}
                          value={rm.sellRatePerNight}
                          onChange={(e) =>
                            updateRoomLine(idx, { sellRatePerNight: parseFloat(e.target.value || '0') })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                        />
                      </label>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700 block">البالغون (Adults)</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          data-testid={`amend-adults-input-${idx}`}
                          value={rm.adultsCount}
                          onChange={(e) =>
                            updateRoomLine(idx, { adultsCount: Math.max(0, parseInt(e.target.value || '0', 10)) })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1">
                        <span className="font-semibold text-slate-700 block">الأطفال (Children)</span>
                        <input
                          type="number"
                          min={0}
                          step={1}
                          data-testid={`amend-children-input-${idx}`}
                          value={rm.childrenCount}
                          onChange={(e) =>
                            updateRoomLine(idx, { childrenCount: Math.max(0, parseInt(e.target.value || '0', 10)) })
                          }
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                        />
                      </label>

                      <label className="space-y-1 col-span-2">
                        <span className="font-semibold text-slate-700 block">خطة الوجبات (Meal Plan)</span>
                        <input
                          type="text"
                          list={`meal-plans-list-${idx}`}
                          data-testid={`amend-meal-plan-input-${idx}`}
                          value={rm.mealPlan}
                          onChange={(e) => updateRoomLine(idx, { mealPlan: e.target.value })}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#0F1D3A] focus:outline-none"
                        />
                        <datalist id={`meal-plans-list-${idx}`}>
                          {MEAL_PLAN_PRESETS.map((mp) => (
                            <option key={mp} value={mp} />
                          ))}
                        </datalist>
                      </label>
                    </div>

                    <label className="space-y-1 block">
                      <span className="font-semibold text-slate-700 block">
                        أسماء النزلاء في هذه الغرفة (مفصولة بفاصلة)
                      </span>
                      <input
                        type="text"
                        data-testid={`amend-guest-names-input-${idx}`}
                        value={rm.guestNamesText}
                        onChange={(e) => updateRoomLine(idx, { guestNamesText: e.target.value })}
                        placeholder="مثال: أحمد السعيد، سارة السعيد"
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#0F1D3A] focus:outline-none"
                      />
                    </label>
                  </div>
                ))}
              </div>
            </div>

            {/* Section 3: Pricing Adjustments & Notes */}
            <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
              <h4 className="text-xs font-bold text-[#0F1D3A] flex items-center gap-1.5">
                <Wallet className="w-3.5 h-3.5 text-[#0D684E]" />
                <span>الخصم والخدمات الإضافية والملاحظات ({reservation.currency})</span>
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 block">
                    الخصم ({reservation.currency})
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    data-testid="amend-discount-input"
                    value={discountAmount}
                    onChange={(e) => {
                      setDiscountAmount(parseFloat(e.target.value || '0'));
                      setSubmitError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-semibold text-slate-700 block">
                    الخدمات الإضافية ({reservation.currency})
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    data-testid="amend-extra-services-input"
                    value={extraServicesAmount}
                    onChange={(e) => {
                      setExtraServicesAmount(parseFloat(e.target.value || '0'));
                      setSubmitError(null);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs focus:border-[#0F1D3A] focus:outline-none"
                  />
                </label>
              </div>
              {/* Structured Tax Policy Controls in Amendment */}
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold text-[#0F1D3A]">إعدادات الضريبة والرسوم عند التعديل</span>
                  <span className="text-[11px] text-slate-600 font-mono">
                    الضرائب المحسوبة: {formatMoney(livePreview?.newTaxesAndFeesAmount ?? taxesAndFeesAmount, reservation.currency)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">السياسة الضريبية</label>
                    <select
                      disabled={selectedTaxRuleIds.length > 0}
                      value={sellPricesIncludeTax ? 'INCLUSIVE' : 'EXCLUSIVE'}
                      onChange={(e) => {
                        setSellPricesIncludeTax(e.target.value === 'INCLUSIVE');
                        setSubmitError(null);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                    >
                      <option value="INCLUSIVE">مضمنة في سعر البيع (استخراج عكسي)</option>
                      <option value="EXCLUSIVE">مضافة فوق سعر البيع (حصرية)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">نسبة الضريبة (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      step="0.1"
                      disabled={selectedTaxRuleIds.length > 0}
                      data-testid="amend-sell-tax-percent-input"
                      value={appliedSellTaxPercent}
                      onChange={(e) => {
                        setAppliedSellTaxPercent(Math.max(0, Number(e.target.value) || 0));
                        setSubmitError(null);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">رسوم إضافية ({reservation.currency})</label>
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      disabled={selectedTaxRuleIds.length > 0}
                      value={additionalFeesAmount}
                      onChange={(e) => {
                        setAdditionalFeesAmount(Math.max(0, Number(e.target.value) || 0));
                        setSubmitError(null);
                      }}
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">تصنيف الرسوم</label>
                    <select
                      disabled={selectedTaxRuleIds.length > 0}
                      value={additionalFeesClassification}
                      onChange={(e) =>
                        setAdditionalFeesClassification(e.target.value as TaxAndFeeBeneficiaryClassification)
                      }
                      className="w-full px-2.5 py-2 rounded-lg border border-slate-300 bg-white text-[11px]"
                    >
                      <option value="OTHER_PASS_THROUGH">رسوم عابرة</option>
                      <option value="GOVERNMENT_PASS_THROUGH">عابرة للحكومة</option>
                      <option value="SUPPLIER_PASS_THROUGH">عابرة للمورد</option>
                      <option value="BROKER_REVENUE">إيراد وسيط</option>
                    </select>
                  </div>
                </div>
                {(snapshot.taxAndFeeRules ?? []).some(
                  (r) => r.isActive && r.currency === reservation.currency && r.applicableScope !== 'SUPPLY'
                ) && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {(snapshot.taxAndFeeRules ?? [])
                      .filter((r) => r.isActive && r.currency === reservation.currency && r.applicableScope !== 'SUPPLY')
                      .map((rule) => {
                        const checked = selectedTaxRuleIds.includes(rule.id);
                        return (
                          <label
                            key={rule.id}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] inline-flex items-center gap-1.5 cursor-pointer ${
                              checked ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]' : 'bg-white text-slate-700 border-slate-200'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                setSelectedTaxRuleIds((prev) =>
                                  e.target.checked ? [...prev, rule.id] : prev.filter((id) => id !== rule.id)
                                );
                                setSubmitError(null);
                              }}
                            />
                            <span>{rule.nameAr}</span>
                          </label>
                        );
                      })}
                  </div>
                )}
              </div>

              <label className="space-y-1 block text-xs">
                <span className="font-semibold text-slate-700 block">ملاحظات الحجز</span>
                <textarea
                  rows={2}
                  data-testid="amend-notes-input"
                  value={notes}
                  onChange={(e) => {
                    setNotes(e.target.value);
                    setSubmitError(null);
                  }}
                  placeholder="ملاحظات تشغيلية أو طلبات خاصة للنزيل..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#0F1D3A] focus:outline-none"
                />
              </label>

              {/* Mandatory Reason for Audit Trail */}
              <div className="space-y-1.5 pt-1 border-t border-slate-100">
                <label className="block text-xs">
                  <span className="font-bold text-[#6E1423] block mb-1">
                    سبب التعديل الموثق (إلزامي لسجل التدقيق Audit Trail) *
                  </span>
                  <input
                    type="text"
                    data-testid="amend-reason-input"
                    value={reason}
                    onChange={(e) => {
                      setReason(e.target.value);
                      setSubmitError(null);
                    }}
                    placeholder="اذكر سبب التعديل التجاري بوضوح..."
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs focus:border-[#6E1423] focus:outline-none"
                  />
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {REASON_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setReason(preset);
                        setSubmitError(null);
                      }}
                      className="px-2 py-1 rounded bg-[#FAF8F5] hover:bg-slate-200 border border-slate-200 text-[11px] text-slate-700 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Live Quick Impact Bar while editing */}
            {livePreview && livePreview.valid && (
              <div
                data-testid="amend-live-impact-strip"
                className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 text-xs grid grid-cols-1 sm:grid-cols-3 gap-2.5 font-mono tabular-nums"
              >
                <div>
                  <span className="font-sans text-[11px] text-slate-600 block">إجمالي البيع الجديد</span>
                  <span className="font-bold text-[#0F1D3A]">
                    {formatMoney(livePreview.newTotalSell, livePreview.currency)}
                  </span>
                  <span
                    className={`ms-1.5 text-[11px] font-bold ${
                      livePreview.sellDelta > 0
                        ? 'text-[#0D684E]'
                        : livePreview.sellDelta < 0
                          ? 'text-[#6E1423]'
                          : 'text-slate-500'
                    }`}
                  >
                    ({livePreview.sellDelta >= 0 ? '+' : ''}
                    {formatMoney(livePreview.sellDelta, livePreview.currency)})
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-600 block">المتبقي الجديد على العميل</span>
                  <span className="font-bold text-[#6E1423]">
                    {formatMoney(livePreview.newRemainingBalance, livePreview.currency)}
                  </span>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-600 block">حالة المخزون</span>
                  <span className="font-sans font-bold text-[#0D684E]">
                    {livePreview.inventoryAffected
                      ? `متاح (تحرير ${livePreview.releasedRoomNights} / تخصيص ${livePreview.allocatedRoomNights})`
                      : 'لا تغيير مخزني'}
                  </span>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* STEP 2: PRE-SAVE COMPARISON SUMMARY & FINAL CONFIRMATION */
          livePreview && (
            <div data-testid="amend-preview-summary" className="space-y-4 text-xs">
              {/* Changed Fields Banner */}
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#C9A84C]/60 space-y-1.5">
                <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#0D684E]" />
                  <span>الحقول المعدّلة ({livePreview.changedFieldsAr.length}):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {livePreview.changedFieldsAr.map((field) => (
                    <span
                      key={field}
                      className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[#0F1D3A] font-semibold text-[11px]"
                    >
                      {field}
                    </span>
                  ))}
                </div>
                <div className="text-[11px] text-slate-600 pt-1">
                  <strong>سبب التعديل الموثق:</strong> {reason}
                </div>
              </div>

              {/* Old vs New Structured Comparison Table */}
              <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                <div className="px-3.5 py-2 bg-[#0F1D3A] text-white font-bold text-xs">
                  مقارنة القيم القديمة مقابل القيم الجديدة قبل الحفظ
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                      <tr>
                        <th className="px-3 py-2">البند</th>
                        <th className="px-3 py-2">القيمة الحالية (قبل)</th>
                        <th className="px-3 py-2">القيمة الجديدة (بعد)</th>
                        <th className="px-3 py-2">الفرق</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">تواريخ الإقامة والليالي</td>
                        <td className="px-3 py-2">
                          {formatDate(livePreview.previousCheckIn)} — {formatDate(livePreview.previousCheckOut)} ({livePreview.previousNightsCount} ليالٍ)
                        </td>
                        <td className="px-3 py-2 font-bold text-[#0F1D3A]">
                          {formatDate(livePreview.newCheckIn)} — {formatDate(livePreview.newCheckOut)} ({livePreview.newNightsCount} ليالٍ)
                        </td>
                        <td
                          className={`px-3 py-2 ${
                            livePreview.nightsDelta !== 0 ||
                            livePreview.previousCheckIn !== livePreview.newCheckIn ||
                            livePreview.previousCheckOut !== livePreview.newCheckOut
                              ? 'font-bold text-[#6E1423]'
                              : 'font-sans text-slate-400'
                          }`}
                        >
                          {livePreview.nightsDelta === 0 &&
                          livePreview.previousCheckIn === livePreview.newCheckIn &&
                          livePreview.previousCheckOut === livePreview.newCheckOut
                            ? 'بدون تغيير'
                            : formatSignedDelta(livePreview.nightsDelta, 'ليلة')}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">عدد الغرف والنزلاء</td>
                        <td className="px-3 py-2">
                          {livePreview.previousRoomsCount} غرف · {livePreview.previousGuestsCount} نزلاء
                        </td>
                        <td className="px-3 py-2 font-bold text-[#0F1D3A]">
                          {livePreview.newRoomsCount} غرف · {livePreview.newGuestsCount} نزلاء
                        </td>
                        <td
                          className={`px-3 py-2 ${
                            livePreview.roomsDelta !== 0 || livePreview.guestsDelta !== 0
                              ? 'font-bold text-[#6E1423]'
                              : 'font-sans text-slate-400'
                          }`}
                        >
                          {livePreview.roomsDelta === 0 && livePreview.guestsDelta === 0
                            ? 'بدون تغيير'
                            : `${formatSignedDelta(livePreview.roomsDelta, 'غرفة')} / ${formatSignedDelta(livePreview.guestsDelta, 'نزيل')}`}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">النزيل الرئيسي</td>
                        <td className="px-3 py-2 font-sans">{reservation.leadGuestName}</td>
                        <td className="px-3 py-2 font-sans font-bold text-[#0F1D3A]">{leadGuestName.trim()}</td>
                        <td className="px-3 py-2 font-sans text-slate-500">
                          {leadGuestName.trim() !== reservation.leadGuestName ? 'معدّل' : 'بدون تغيير'}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">
                          إجمالي البيع ({livePreview.currency})
                        </td>
                        <td className="px-3 py-2">
                          {formatMoney(livePreview.previousTotalSell, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 font-bold text-[#0F1D3A]">
                          {formatMoney(livePreview.newTotalSell, livePreview.currency)}
                        </td>
                        <td
                          className={`px-3 py-2 font-bold ${
                            livePreview.sellDelta > 0
                              ? 'text-[#0D684E]'
                              : livePreview.sellDelta < 0
                                ? 'text-[#6E1423]'
                                : 'text-slate-500'
                          }`}
                        >
                          {livePreview.sellDelta >= 0 ? '+' : ''}
                          {formatMoney(livePreview.sellDelta, livePreview.currency)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">
                          الضرائب والرسوم ({livePreview.currency})
                        </td>
                        <td className="px-3 py-2">
                          {formatMoney(livePreview.previousTaxesAndFeesAmount, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 font-bold text-[#0F1D3A]">
                          {formatMoney(livePreview.newTaxesAndFeesAmount, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {formatMoney(
                            livePreview.newTaxesAndFeesAmount - livePreview.previousTaxesAndFeesAmount,
                            livePreview.currency
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">
                          الخصم ({livePreview.currency})
                        </td>
                        <td className="px-3 py-2">
                          {formatMoney(livePreview.previousDiscountAmount, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 font-bold text-[#0F1D3A]">
                          {formatMoney(livePreview.newDiscountAmount, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 text-slate-600">
                          {formatMoney(
                            livePreview.newDiscountAmount - livePreview.previousDiscountAmount,
                            livePreview.currency
                          )}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">
                          تكلفة التوريد ({livePreview.currency})
                        </td>
                        <td className="px-3 py-2">
                          {formatMoney(livePreview.previousTotalSupplyCost, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 font-bold text-[#0F1D3A]">
                          {formatMoney(livePreview.newTotalSupplyCost, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 font-bold text-slate-700">
                          {livePreview.supplyCostDelta >= 0 ? '+' : ''}
                          {formatMoney(livePreview.supplyCostDelta, livePreview.currency)}
                        </td>
                      </tr>
                      <tr>
                        <td className="px-3 py-2 font-sans font-semibold text-slate-700">
                          المدفوع المحفوظ / المتبقي
                        </td>
                        <td className="px-3 py-2">
                          مدفوع: {formatMoney(livePreview.paidAmountPreserved, livePreview.currency)} · متبقي:{' '}
                          {formatMoney(livePreview.previousRemainingBalance, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 font-bold text-[#0D684E]">
                          مدفوع: {formatMoney(livePreview.paidAmountPreserved, livePreview.currency)} · متبقي:{' '}
                          {formatMoney(livePreview.newRemainingBalance, livePreview.currency)}
                        </td>
                        <td className="px-3 py-2 font-sans text-emerald-700 font-semibold">
                          الدفعات التاريخية محفوظة
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Inventory Impact & Financial Impact Side-by-Side Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div
                  data-testid="amend-inventory-impact"
                  className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2"
                >
                  <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                    <BedDouble className="w-4 h-4 text-[#6E1423]" />
                    <span>الأثر الذري على المخزون وتخصيص المورد</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{livePreview.inventorySummaryAr}</p>
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                      المورد: {livePreview.supplierTradeName}
                    </span>
                    {livePreview.inventoryAffected && (
                      <>
                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                          تحرير: +{livePreview.releasedRoomNights} ليلة-غرفة
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200">
                          تخصيص: -{livePreview.allocatedRoomNights} ليلة-غرفة
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div
                  data-testid="amend-financial-impact"
                  className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2"
                >
                  <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                    <Wallet className="w-4 h-4 text-[#0D684E]" />
                    <span>الأثر المالي والمحاسبي ({livePreview.currency})</span>
                  </div>
                  <p className="text-slate-700 leading-relaxed">{livePreview.financialSummaryAr}</p>
                  <div className="flex flex-wrap gap-2 text-[11px] font-mono">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                      قيد العميل: {livePreview.customerLedgerActionType}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800">
                      قيد المورد: {livePreview.supplierLedgerActionType}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                      صافي الربح الجديد: {formatMoney(livePreview.newNetProfit, livePreview.currency)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Warnings if any (Overpaid credit balance / On-Request reconfirmation) */}
              {livePreview.warningsAr.length > 0 && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-1.5">
                  {livePreview.warningsAr.map((w, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>{w}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </div>
    </UnifiedModal>
  );
};
