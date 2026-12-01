import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CalendarX,
  CheckCircle2,
  Clock,
  DollarSign,
  FileWarning,
  RefreshCcw,
  ShieldAlert,
  ShieldCheck,
  UserX,
} from 'lucide-react';
import type {
  CancellationEventType,
  CustomerReservation,
  PaymentMethod,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { formatDate, formatMoney } from '../utils/formatDate';
import { UnifiedModal } from '../utils/irmUiHelpers';

export type CancellationModalMode = 'CANCELLATION' | 'NO_SHOW' | 'WAIVE_PENALTY';

interface CancellationAndNoShowModalProps {
  isOpen: boolean;
  onClose: () => void;
  reservation: CustomerReservation;
  snapshot: IrmDatabaseSnapshot;
  mode: CancellationModalMode;
  onSuccess: (messageAr: string) => void;
}

export const CancellationAndNoShowModal: React.FC<CancellationAndNoShowModalProps> = ({
  isOpen,
  onClose,
  reservation,
  snapshot,
  mode,
  onSuccess,
}) => {
  const eventType: CancellationEventType = mode === 'NO_SHOW' ? 'NO_SHOW' : 'CANCELLATION';

  const [eventTimestampLocal, setEventTimestampLocal] = useState<string>(() => {
    const now = new Date();
    const yyyy = now.getFullYear();
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const dd = String(now.getDate()).padStart(2, '0');
    const hh = String(now.getHours()).padStart(2, '0');
    const min = String(now.getMinutes()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
  });

  const [reason, setReason] = useState<string>('');
  const [useCustomPenalty, setUseCustomPenalty] = useState<boolean>(mode === 'WAIVE_PENALTY');
  const [customCustomerPenaltyInput, setCustomCustomerPenaltyInput] = useState<string>(() => {
    if (mode === 'WAIVE_PENALTY' && reservation.cancellationOutcome) {
      return '0';
    }
    return '';
  });
  const [customSupplierPenaltyInput, setCustomSupplierPenaltyInput] = useState<string>(() => {
    if (mode === 'WAIVE_PENALTY' && reservation.cancellationOutcome) {
      return String(reservation.cancellationOutcome.finalSupplierPenaltyAmount);
    }
    return '';
  });

  const [selectedApprovalId, setSelectedApprovalId] = useState<string>('');
  const [overrideRequestReason, setOverrideRequestReason] = useState<string>('');
  const [approvalDecisionNotes, setApprovalDecisionNotes] = useState<string>('اعتماد تسوية الغرامة الاستثنائية وفق الصلاحيات.');

  // Immediate Refund controls
  const [executeImmediateRefund, setExecuteImmediateRefund] = useState<boolean>(false);
  const [refundPaymentId, setRefundPaymentId] = useState<string>('');
  const [refundAccountId, setRefundAccountId] = useState<string>('');
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>('BANK_TRANSFER');

  const [localError, setLocalError] = useState<string | null>(null);
  const [localSuccess, setLocalSuccess] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const eventTimestampIso = useMemo(() => {
    if (!eventTimestampLocal) return new Date().toISOString();
    const parsed = new Date(eventTimestampLocal);
    return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
  }, [eventTimestampLocal]);

  const parsedCustomCustomer = useMemo(() => {
    if (!useCustomPenalty && mode !== 'WAIVE_PENALTY') return null;
    if (customCustomerPenaltyInput.trim() === '') return null;
    const val = Number(customCustomerPenaltyInput);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }, [useCustomPenalty, mode, customCustomerPenaltyInput]);

  const parsedCustomSupplier = useMemo(() => {
    if (!useCustomPenalty && mode !== 'WAIVE_PENALTY') return null;
    if (customSupplierPenaltyInput.trim() === '') return null;
    const val = Number(customSupplierPenaltyInput);
    return Number.isFinite(val) && val >= 0 ? val : null;
  }, [useCustomPenalty, mode, customSupplierPenaltyInput]);

  const preview = useMemo(() => {
    return irmRepository.previewReservationCancellationOrNoShow({
      reservationId: reservation.id,
      eventType,
      eventTimestampIso,
      customCustomerPenaltyAmount: parsedCustomCustomer,
      customSupplierPenaltyAmount: parsedCustomSupplier,
    });
  }, [reservation.id, eventType, eventTimestampIso, parsedCustomCustomer, parsedCustomSupplier, snapshot]);

  const matchingApprovals = useMemo(() => {
    return (snapshot.penaltyOverrideApprovals ?? []).filter(
      (a) => a.reservationId === reservation.id
    );
  }, [snapshot.penaltyOverrideApprovals, reservation.id]);

  const approvedOverrides = useMemo(() => {
    return matchingApprovals.filter((a) => a.status === 'APPROVED');
  }, [matchingApprovals]);

  const pendingOverrides = useMemo(() => {
    return matchingApprovals.filter((a) => a.status === 'PENDING');
  }, [matchingApprovals]);

  const inboundPaymentsForReservation = useMemo(() => {
    return snapshot.payments.filter(
      (p) =>
        p.reservationId === reservation.id &&
        p.direction === 'INBOUND_FROM_CUSTOMER' &&
        p.status !== 'REFUNDED' &&
        p.amount - (p.refundedAmount ?? 0) > 0
    );
  }, [snapshot.payments, reservation.id]);

  const matchingCurrencyAccounts = useMemo(() => {
    return snapshot.financialAccounts.filter(
      (a) => a.isActive && a.currency === reservation.currency
    );
  }, [snapshot.financialAccounts, reservation.currency]);

  const activeUser = useMemo(() => irmRepository.getActiveUser(snapshot), [snapshot]);
  const canApproveOverride = useMemo(
    () => irmRepository.hasPermission(['APPROVE_FINANCE', 'APPROVE_CREDIT_OVERRIDE'], snapshot),
    [snapshot]
  );
  const canManageFinance = useMemo(
    () => irmRepository.hasPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE'], snapshot),
    [snapshot]
  );

  const needsApproval =
    mode === 'WAIVE_PENALTY' ||
    preview.requiresManualReview ||
    preview.requiresPenaltyOverrideApproval;

  const effectiveSelectedApprovalId =
    selectedApprovalId || (approvedOverrides[0]?.id ?? '');

  const handleRequestOverride = async () => {
    setLocalError(null);
    setLocalSuccess(null);
    const reqReason = (overrideRequestReason.trim() || reason.trim());
    if (reqReason.length < 4) {
      setLocalError('يرجى إدخال مبرر طلب استثناء/تسوية الغرامة (4 أحرف على الأقل).');
      return;
    }
    const custAmt =
      parsedCustomCustomer !== null
        ? parsedCustomCustomer
        : preview.policyCustomerPenaltyAmount;
    const supAmt =
      parsedCustomSupplier !== null
        ? parsedCustomSupplier
        : preview.policySupplierPenaltyAmount;

    const opType = preview.requiresManualReview
      ? 'MANUAL_UNDOCUMENTED_POLICY_SETTLEMENT'
      : mode === 'WAIVE_PENALTY' || custAmt === 0
      ? 'WAIVE_CUSTOMER_PENALTY'
      : 'REDUCE_CUSTOMER_PENALTY';

    setIsSubmitting(true);
    try {
      const res = await irmRepository.requestPenaltyOverrideApproval({
        reservationId: reservation.id,
        operationType: opType,
        eventType,
        requestedCustomerPenaltyAmount: custAmt,
        requestedSupplierPenaltyAmount: supAmt,
        reason: reqReason,
      });
      if (!res.success) {
        setLocalError(res.messageAr);
      } else {
        setLocalSuccess(res.messageAr);
      }
    } catch (err: any) {
      setLocalError(err?.message || 'تعذر إنشاء طلب موافقة تسوية الغرامة.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApprovePending = async (approvalId: string) => {
    setLocalError(null);
    setLocalSuccess(null);
    setIsSubmitting(true);
    try {
      const res = await irmRepository.approvePenaltyOverrideApproval({
        approvalId,
        decisionNotes: approvalDecisionNotes.trim() || 'اعتماد تسوية الغرامة وفق الصلاحيات.',
      });
      if (!res.success) {
        setLocalError(res.messageAr);
      } else {
        setSelectedApprovalId(approvalId);
        setLocalSuccess(res.messageAr);
      }
    } catch (err: any) {
      setLocalError(err?.message || 'تعذر اعتماد طلب تسوية الغرامة.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleExecuteMainAction = async () => {
    setLocalError(null);
    setLocalSuccess(null);

    if (reason.trim().length < 4) {
      setLocalError('يرجى إدخال سبب موثق للعملية (4 أحرف على الأقل).');
      return;
    }

    if (needsApproval && !effectiveSelectedApprovalId) {
      setLocalError(
        'هذه العملية تتطلب موافقة موثقة ومعتمدة (Creator !== Approver) لتسوية الغرامة أو الإعفاء منها قبل التنفيذ.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === 'WAIVE_PENALTY') {
        const targetCustPenalty =
          parsedCustomCustomer !== null ? parsedCustomCustomer : 0;
        const targetSupPenalty =
          parsedCustomSupplier !== null
            ? parsedCustomSupplier
            : reservation.cancellationOutcome?.finalSupplierPenaltyAmount;

        const tx = await irmRepository.waiveOrReduceCancellationPenalty({
          reservationId: reservation.id,
          newCustomerPenaltyAmount: targetCustPenalty,
          newSupplierPenaltyAmount: targetSupPenalty,
          penaltyOverrideApprovalId: effectiveSelectedApprovalId,
          reason: reason.trim(),
          expectedReservationVersion: reservation.version,
        });
        if (!tx.success) {
          setLocalError(tx.messageAr);
        } else {
          onSuccess(tx.messageAr);
          onClose();
        }
        return;
      }

      let immediateRefundPayload: {
        paymentId: string;
        financialAccountId: string;
        refundAmount: number;
        paymentMethod: PaymentMethod;
      } | null = null;

      if (executeImmediateRefund && preview.refundableToCustomerAmount > 0) {
        const chosenPayId = refundPaymentId || inboundPaymentsForReservation[0]?.id;
        const chosenAccId = refundAccountId || matchingCurrencyAccounts[0]?.id;
        if (!chosenPayId || !chosenAccId) {
          setLocalError('لتنفيذ الاسترداد الفوري، يرجى تحديد دفعة العميل والحساب المالي المطابق للعملة.');
          setIsSubmitting(false);
          return;
        }
        const paymentObj = inboundPaymentsForReservation.find((p) => p.id === chosenPayId);
        const maxOnPayment = paymentObj ? paymentObj.amount - (paymentObj.refundedAmount ?? 0) : 0;
        const refundAmt = Math.min(preview.refundableToCustomerAmount, maxOnPayment);
        if (refundAmt <= 0) {
          setLocalError('الدفعة المحددة لا تحتوي على رصيد قابل للاسترداد.');
          setIsSubmitting(false);
          return;
        }
        immediateRefundPayload = {
          paymentId: chosenPayId,
          financialAccountId: chosenAccId,
          refundAmount: refundAmt,
          paymentMethod: refundMethod,
        };
      }

      const tx = await irmRepository.executeReservationCancellationOrNoShow({
        reservationId: reservation.id,
        eventType,
        eventTimestampIso,
        reason: reason.trim(),
        customCustomerPenaltyAmount: parsedCustomCustomer,
        customSupplierPenaltyAmount: parsedCustomSupplier,
        penaltyOverrideApprovalId: effectiveSelectedApprovalId || null,
        immediateRefund: immediateRefundPayload,
        expectedReservationVersion: reservation.version,
      });

      if (!tx.success) {
        setLocalError(tx.messageAr);
      } else {
        onSuccess(tx.messageAr);
        onClose();
      }
    } catch (err: any) {
      setLocalError(err?.message || 'حدث خطأ أثناء تنفيذ العملية.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalTitle =
    mode === 'NO_SHOW'
      ? `تسجيل عدم حضور موثق (No-Show) — ${reservation.reservationNumber}`
      : mode === 'WAIVE_PENALTY'
      ? `إعفاء / تخفيض غرامة الحجز — ${reservation.reservationNumber}`
      : `إلغاء الحجز وتسوية الغرامات — ${reservation.reservationNumber}`;

  const modalSubtitle =
    mode === 'NO_SHOW'
      ? 'توثيق واقعة عدم حضور النزيل مع احتساب غرامة العميل والتزام المورد وعدم تحرير المخزون المستهلك.'
      : mode === 'WAIVE_PENALTY'
      ? 'تعديل أو إعفاء غرامة الإلغاء/عدم الحضور بموجب موافقة إدارية موثقة (Creator !== Approver) وتحديث التعرض الائتماني.'
      : 'معاينة شروط السياسة المطبقة، موعد الإلغاء المجاني، غرامة العميل مقابل التزام المورد، والمبلغ المسترد أو المحتجز.';

  return (
    <UnifiedModal
      open={isOpen}
      onClose={onClose}
      title={modalTitle}
      subtitle={modalSubtitle}
      maxWidth="2xl"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100"
          >
            إغلاق
          </button>
          <button
            type="button"
            disabled={isSubmitting}
            data-testid="confirm-cancellation-noshow-btn"
            onClick={handleExecuteMainAction}
            className={`px-5 py-2.5 rounded-xl text-white text-xs font-black shadow-sm transition-all disabled:opacity-50 ${
              mode === 'NO_SHOW'
                ? 'bg-amber-600 hover:bg-amber-700'
                : mode === 'WAIVE_PENALTY'
                ? 'bg-indigo-600 hover:bg-indigo-700'
                : 'bg-rose-600 hover:bg-rose-700'
            }`}
          >
            {isSubmitting
              ? 'جاري التنفيذ الذري...'
              : mode === 'NO_SHOW'
              ? 'تأكيد تسجيل عدم الحضور (No-Show)'
              : mode === 'WAIVE_PENALTY'
              ? 'اعتماد وتنفيذ إعفاء / تخفيض الغرامة'
              : 'تأكيد إلغاء الحجز وتسوية الغرامة'}
          </button>
        </div>
      }
    >
      <div className="space-y-4 text-right" dir="rtl" data-testid="cancellation-noshow-modal">
        {localError && (
          <div
            data-testid="cancellation-modal-error"
            className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold flex items-start gap-2"
          >
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span>{localError}</span>
          </div>
        )}

        {localSuccess && (
          <div
            data-testid="cancellation-modal-success"
            className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-start gap-2"
          >
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{localSuccess}</span>
          </div>
        )}

        {/* Section 1: Applied Policy Snapshot Banner */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-black text-slate-900">
                السياسة المجمدة على الحجز: {preview.policySnapshot.policyTitleAr}
              </span>
              <span className="px-2 py-0.5 rounded-md bg-indigo-100 text-indigo-800 text-[11px] font-bold">
                المصدر: {preview.policySnapshot.sourceLabelAr}
              </span>
            </div>
            <span
              data-testid="cancellation-window-status-badge"
              className={`px-2.5 py-1 rounded-md text-[11px] font-black border ${
                preview.windowStatus === 'WITHIN_FREE_WINDOW'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : preview.windowStatus === 'NEEDS_REVIEW'
                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                  : 'bg-rose-50 text-rose-800 border-rose-200'
              }`}
            >
              {preview.windowStatusLabelAr}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs">
            <div className="p-2 rounded-lg bg-white border border-slate-200">
              <div className="text-[11px] text-slate-500">تاريخ الوصول المجدول</div>
              <div className="font-bold text-slate-800 font-mono">
                {formatDate(reservation.checkIn)} ({preview.hoursUntilCheckIn} ساعة متبقية)
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white border border-slate-200">
              <div className="text-[11px] text-slate-500">آخر موعد للإلغاء المجاني</div>
              <div className="font-bold text-slate-800 font-mono" data-testid="free-cancel-deadline-display">
                {preview.policySnapshot.freeCancellationDeadlineIso
                  ? `${formatDate(preview.policySnapshot.freeCancellationDeadlineIso.slice(0, 10))} (${preview.policySnapshot.cutoffTimeLocal})`
                  : 'غير موثق / غير متاح'}
              </div>
            </div>
            <div className="p-2 rounded-lg bg-white border border-slate-200">
              <div className="text-[11px] text-slate-500">أثر المخزون التعاقدي</div>
              <div className="font-bold text-slate-800" data-testid="inventory-release-mode-display">
                {preview.inventoryReleaseMode === 'FULL'
                  ? `تحرير كامل (${preview.nightsToRelease.length} ليالٍ)`
                  : preview.inventoryReleaseMode === 'FUTURE_NIGHTS_ONLY'
                  ? `تحرير الليالي المستقبلية فقط (${preview.nightsToRelease.length} ليالٍ)`
                  : 'لا يتم تحرير مخزون (No-Show / ليالٍ منقضية)'}
              </div>
            </div>
          </div>

          <p className="text-[11px] text-slate-600 leading-relaxed">
            <strong>ملخص الشروط:</strong> {preview.policySnapshot.termsSummaryAr}
          </p>
        </div>

        {/* Undocumented Policy Warning */}
        {preview.requiresManualReview && (
          <div
            data-testid="undocumented-policy-warning"
            className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 space-y-1.5"
          >
            <div className="flex items-center gap-2 font-black text-xs text-amber-900">
              <FileWarning className="w-4 h-4 text-amber-700" />
              <span>الحجز بدون سياسة إلغاء مهيكلة موثقة (يتطلب مراجعة وتسوية يدوية معتمدة)</span>
            </div>
            <p className="text-[11px] text-amber-800 leading-relaxed">
              عملاً بقاعدة عدم افتراض نسب غرامات وهمية، لم يقم النظام باختلاق غرامة تلقائية. يجب تحديد مبلغ غرامة العميل وغرامة المورد يدوياً واعتماد التسوية من مسؤول مفوض مختلف عن منشئ الطلب (Creator !== Approver).
            </p>
          </div>
        )}

        {/* Section 2: Financial Preview Grid (Customer vs Supplier vs Broker Impact) */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
            <div className="text-[11px] text-slate-500 font-bold">إجمالي البيع الأصلي</div>
            <div className="text-sm font-black text-slate-900 mt-0.5" data-testid="preview-original-sell">
              {formatMoney(preview.originalSellAmount, preview.currency)}
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              المدفوع فعلياً: {formatMoney(preview.paidByCustomerAmount, preview.currency)}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-200">
            <div className="text-[11px] text-rose-700 font-bold">غرامة العميل المطبقة</div>
            <div className="text-sm font-black text-rose-900 mt-0.5" data-testid="preview-customer-penalty">
              {formatMoney(preview.effectiveCustomerPenaltyAmount, preview.currency)}
            </div>
            <div className="text-[10px] text-rose-700 mt-0.5">
              {preview.policyCustomerPenaltyAmount !== preview.effectiveCustomerPenaltyAmount
                ? `وفق السياسة: ${formatMoney(preview.policyCustomerPenaltyAmount, preview.currency)}`
                : 'تحتسب في ذمة العميل'}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200">
            <div className="text-[11px] text-amber-800 font-bold">غرامة / التزام المورد</div>
            <div className="text-sm font-black text-amber-950 mt-0.5" data-testid="preview-supplier-penalty">
              {formatMoney(preview.effectiveSupplierPenaltyAmount, preview.currency)}
            </div>
            <div className="text-[10px] text-amber-700 mt-0.5">
              التكلفة الأصلية: {formatMoney(preview.originalSupplyCostAmount, preview.currency)}
            </div>
          </div>

          <div className="p-3 rounded-xl bg-indigo-50/70 border border-indigo-200">
            <div className="text-[11px] text-indigo-800 font-bold">صافي أثر الإلغاء للوسيط</div>
            <div
              className={`text-sm font-black mt-0.5 ${
                preview.netCancellationBrokerImpact >= 0 ? 'text-emerald-700' : 'text-rose-700'
              }`}
              data-testid="preview-net-broker-impact"
            >
              {formatMoney(preview.netCancellationBrokerImpact, preview.currency)}
            </div>
            <div className="text-[10px] text-indigo-700 mt-0.5">
              (غرامة العميل − غرامة المورد)
            </div>
          </div>
        </div>

        {/* Retention / Refund / Remaining Debt Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <div className="p-3 rounded-xl bg-white border border-slate-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-slate-500 font-bold">المبلغ المحتجز من المدفوع</div>
              <div className="text-xs font-black text-slate-900" data-testid="preview-retained-from-customer">
                {formatMoney(preview.retainedFromCustomerAmount, preview.currency)}
              </div>
            </div>
            <DollarSign className="w-4 h-4 text-slate-400" />
          </div>

          <div className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-emerald-700 font-bold">المبلغ القابل للاسترداد للعميل</div>
              <div className="text-xs font-black text-emerald-900" data-testid="preview-refundable-to-customer">
                {formatMoney(preview.refundableToCustomerAmount, preview.currency)}
              </div>
            </div>
            <RefreshCcw className="w-4 h-4 text-emerald-600" />
          </div>

          <div className="p-3 rounded-xl bg-amber-50/60 border border-amber-200 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-amber-800 font-bold">رصيد غرامة متبقٍ بذمة العميل</div>
              <div className="text-xs font-black text-amber-950" data-testid="preview-customer-still-owes">
                {formatMoney(preview.customerStillOwesPenaltyAmount, preview.currency)}
              </div>
            </div>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
        </div>

        {/* Section 3: Incident Timestamp & Reason */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl bg-white border border-slate-200">
          {mode !== 'WAIVE_PENALTY' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {mode === 'NO_SHOW' ? 'تاريخ ووقت واقعة عدم الحضور' : 'تاريخ ووقت طلب الإلغاء'}
              </label>
              <input
                type="datetime-local"
                data-testid="cancellation-event-timestamp-input"
                value={eventTimestampLocal}
                onChange={(e) => setEventTimestampLocal(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono focus:ring-2 focus:ring-indigo-500"
              />
            </div>
          )}

          <div className={mode === 'WAIVE_PENALTY' ? 'sm:col-span-2' : ''}>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              السبب الموثق والملاحظات الإلزامية <span className="text-rose-600">*</span>
            </label>
            <input
              type="text"
              data-testid="cancellation-reason-input"
              placeholder={
                mode === 'NO_SHOW'
                  ? 'مثال: عدم حضور النزيل حتى انتهاء مهلة تسجيل الدخول وإفادة الفندق الرسمية...'
                  : mode === 'WAIVE_PENALTY'
                  ? 'مثال: إعفاء استثنائي بموافقة الإدارة نظراً لظروف طبية موثقة...'
                  : 'مثال: طلب إلغاء خطي من العميل / الوكالة...'
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs focus:ring-2 focus:ring-indigo-500"
            />
          </div>
        </div>

        {/* Section 4: Custom Penalty / Waiver Toggle */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-2 text-xs font-black text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                data-testid="toggle-custom-penalty-checkbox"
                checked={useCustomPenalty || mode === 'WAIVE_PENALTY' || preview.requiresManualReview}
                disabled={mode === 'WAIVE_PENALTY' || preview.requiresManualReview}
                onChange={(e) => setUseCustomPenalty(e.target.checked)}
                className="rounded border-slate-300 text-indigo-600"
              />
              <span>
                {mode === 'WAIVE_PENALTY'
                  ? 'تحديد مبلغ الغرامة الجديد بعد الإعفاء / التخفيض'
                  : preview.requiresManualReview
                  ? 'إدخال تسوية الغرامة اليدوية (إلزامي لعدم وجود سياسة مهيكلة)'
                  : 'تعديل / تخفيض الغرامة استثنائياً عن السياسة القياسية (يتطلب موافقة)'}
              </span>
            </label>
            {mode !== 'WAIVE_PENALTY' && (useCustomPenalty || preview.requiresManualReview) && (
              <button
                type="button"
                onClick={() => {
                  setCustomCustomerPenaltyInput('0');
                }}
                data-testid="quick-zero-customer-penalty-btn"
                className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-bold hover:bg-indigo-100"
              >
                إعفاء غرامة العميل بالكامل (0)
              </button>
            )}
          </div>

          {(useCustomPenalty || mode === 'WAIVE_PENALTY' || preview.requiresManualReview) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  غرامة العميل المعتمدة ({preview.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  max={preview.originalSellAmount}
                  step="0.01"
                  data-testid="custom-customer-penalty-input"
                  value={customCustomerPenaltyInput}
                  onChange={(e) => setCustomCustomerPenaltyInput(e.target.value)}
                  placeholder={String(preview.policyCustomerPenaltyAmount)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  غرامة / التزام المورد المعتمد ({preview.currency})
                </label>
                <input
                  type="number"
                  min={0}
                  max={preview.originalSupplyCostAmount}
                  step="0.01"
                  data-testid="custom-supplier-penalty-input"
                  value={customSupplierPenaltyInput}
                  onChange={(e) => setCustomSupplierPenaltyInput(e.target.value)}
                  placeholder={String(preview.policySupplierPenaltyAmount)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs font-mono bg-white"
                />
              </div>
            </div>
          )}
        </div>

        {/* Section 5: Governance & Creator !== Approver Approval Workflow */}
        {needsApproval && (
          <div
            data-testid="penalty-override-approval-section"
            className="p-3.5 rounded-xl bg-indigo-50/70 border border-indigo-200 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-black text-indigo-950">
                <ShieldAlert className="w-4 h-4 text-indigo-700" />
                <span>حوكمة الموافقات الاستثنائية للغرامات (Creator !== Approver)</span>
              </div>
              <span className="text-[11px] text-indigo-700 font-bold">
                المستخدم النشط: {activeUser?.fullName}
              </span>
            </div>

            {approvedOverrides.length > 0 ? (
              <div className="space-y-1.5">
                <label className="block text-[11px] font-bold text-indigo-900">
                  الموافقة المعتمدة المتاحة للتنفيذ:
                </label>
                <select
                  data-testid="select-approved-penalty-override"
                  value={effectiveSelectedApprovalId}
                  onChange={(e) => setSelectedApprovalId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-indigo-300 bg-white text-xs font-bold text-slate-800"
                >
                  {approvedOverrides.map((app) => (
                    <option key={app.id} value={app.id}>
                      {app.id} — غرامة العميل: {formatMoney(app.requestedCustomerPenaltyAmount, app.currency)} | المورد:{' '}
                      {formatMoney(app.requestedSupplierPenaltyAmount, app.currency)} (اعتمدها: {app.reviewedByUserName})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="text-[11px] text-indigo-900 bg-white/80 p-2.5 rounded-lg border border-indigo-200">
                لا توجد موافقة معتمدة جاهزة لهذا الحجز حالياً. يمكنك رفع طلب موافقة أدناه ثم اعتماده من مستخدم مفوض آخر (مثل المدير المالي أو مدير النظام).
              </div>
            )}

            {/* Pending requests list with Approve button */}
            {pendingOverrides.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-black text-indigo-950">
                  طلبات الموافقة المعلقة ({pendingOverrides.length}):
                </div>
                {pendingOverrides.map((pend) => {
                  const isSelf = pend.requestedByUserId === activeUser?.id;
                  return (
                    <div
                      key={pend.id}
                      data-testid={`pending-penalty-override-${pend.id}`}
                      className="p-2.5 rounded-xl bg-white border border-indigo-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="font-bold text-slate-900">
                          طلب #{pend.id} — مقدم الطلب: {pend.requestedByUserName}
                        </div>
                        <div className="text-[11px] text-slate-600">
                          غرامة العميل المطلوبة: {formatMoney(pend.requestedCustomerPenaltyAmount, pend.currency)} | غرامة المورد:{' '}
                          {formatMoney(pend.requestedSupplierPenaltyAmount, pend.currency)} — السبب: {pend.reason}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {isSelf ? (
                          <span className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                            يتطلب اعتماد مستخدم آخر (Creator !== Approver)
                          </span>
                        ) : canApproveOverride ? (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            data-testid={`approve-penalty-override-btn-${pend.id}`}
                            onClick={() => handleApprovePending(pend.id)}
                            className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black"
                          >
                            اعتماد الطلب الآن
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-500">بانتظار مسؤول مفوض</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Request new override approval */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="text"
                data-testid="penalty-override-request-reason-input"
                value={overrideRequestReason}
                onChange={(e) => setOverrideRequestReason(e.target.value)}
                placeholder="مبرر طلب استثناء/تسوية الغرامة لرفعه للاعتماد..."
                className="flex-1 min-w-[200px] px-3 py-1.5 rounded-xl border border-indigo-300 bg-white text-xs"
              />
              <button
                type="button"
                disabled={isSubmitting}
                data-testid="request-penalty-override-btn"
                onClick={handleRequestOverride}
                className="px-3.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                رفع طلب موافقة تسوية الغرامة
              </button>
            </div>
          </div>
        )}

        {/* Section 6: Optional Immediate Refund Execution */}
        {mode !== 'WAIVE_PENALTY' && preview.refundableToCustomerAmount > 0 && canManageFinance && (
          <div
            data-testid="immediate-refund-section"
            className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-200 space-y-3"
          >
            <label className="flex items-center gap-2 text-xs font-black text-emerald-950 cursor-pointer">
              <input
                type="checkbox"
                data-testid="execute-immediate-refund-checkbox"
                checked={executeImmediateRefund}
                onChange={(e) => setExecuteImmediateRefund(e.target.checked)}
                className="rounded border-emerald-400 text-emerald-600"
              />
              <span>
                تنفيذ استرداد مالي فوري للعميل بمبلغ ({formatMoney(preview.refundableToCustomerAmount, preview.currency)}) ضمن نفس المعاملة الذرية
              </span>
            </label>

            {executeImmediateRefund && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                    الدفعة الأصلية المسترد منها
                  </label>
                  <select
                    data-testid="immediate-refund-payment-select"
                    value={refundPaymentId || inboundPaymentsForReservation[0]?.id || ''}
                    onChange={(e) => setRefundPaymentId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
                  >
                    {inboundPaymentsForReservation.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.id} — متاح: {formatMoney(p.amount - (p.refundedAmount ?? 0), p.currency)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                    الصندوق / الحساب البنكي ({reservation.currency})
                  </label>
                  <select
                    data-testid="immediate-refund-account-select"
                    value={refundAccountId || matchingCurrencyAccounts[0]?.id || ''}
                    onChange={(e) => setRefundAccountId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
                  >
                    {matchingCurrencyAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.nameAr} ({acc.currency})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-emerald-900 mb-1">
                    وسيلة الاسترداد
                  </label>
                  <select
                    data-testid="immediate-refund-method-select"
                    value={refundMethod}
                    onChange={(e) => setRefundMethod(e.target.value as PaymentMethod)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-300 bg-white text-xs"
                  >
                    <option value="BANK_TRANSFER">تحويل بنكي (BANK_TRANSFER)</option>
                    <option value="CASH">نقدي (CASH)</option>
                    <option value="CARD">بطاقة (CARD)</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </UnifiedModal>
  );
};
