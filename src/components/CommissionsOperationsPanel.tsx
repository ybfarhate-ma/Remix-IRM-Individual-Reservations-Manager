import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  CheckCircle2,
  CreditCard,
  Eye,
  FileText,
  Info,
  Landmark,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldAlert,
  ShieldCheck,
  Wallet,
  XCircle,
} from 'lucide-react';
import type {
  CommissionPayout,
  CommissionRecord,
  CurrencyCode,
  NavigationModuleId,
  PaymentMethod,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  calculateCommissionClawbackOffsetPure,
  evaluateCommissionApprovalGovernancePure,
  evaluateCommissionEligibilityPure,
  fromCommissionCents,
  toCommissionCents,
} from '../services/commissionEngine';
import {
  COMMISSION_BENEFICIARY_TYPE_LABELS_AR,
  getCommissionRecordStatusDisplayPure,
  getCommissionUserCapabilitiesPure,
} from '../services/commissionReportingEngine';
import { formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import {
  EmptyState,
  FeedbackBanner,
  UnifiedModal,
  toastBus,
} from '../utils/irmUiHelpers';
import type { PrintableDocumentPayload } from './PrintableDocumentModal';

interface CommissionsOperationsPanelProps {
  mode: 'APPROVALS' | 'PAYOUTS' | 'CLAWBACKS';
  snapshot: IrmDatabaseSnapshot;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onOpenRecordDetail: (recordId: string) => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
  initialFocusRecordId?: string | null;
}

const PAYMENT_METHOD_LABELS_AR: Record<PaymentMethod, string> = {
  BANK_TRANSFER: 'تحويل بنكي',
  CASH: 'نقدي (صندوق)',
  CARD: 'بطاقة بنكية',
  DEPOSIT: 'إيداع بنكي',
  CHEQUE: 'شيك',
};

export const CommissionsOperationsPanel: React.FC<CommissionsOperationsPanelProps> = ({
  mode,
  snapshot,
  onNavigate,
  onOpenRecordDetail,
  onOpenPrintModal,
  initialFocusRecordId,
}) => {
  const caps = useMemo(() => getCommissionUserCapabilitiesPure(snapshot), [snapshot]);
  const records = snapshot.commissionRecords ?? [];
  const payouts = snapshot.commissionPayouts ?? [];
  const collections = snapshot.commissionClawbackCollections ?? [];
  const offsets = snapshot.commissionClawbackOffsets ?? [];
  const activeAccounts = useMemo(
    () => snapshot.financialAccounts.filter((a) => a.isActive),
    [snapshot.financialAccounts]
  );

  // Feedback Banner
  const [opBanner, setOpBanner] = useState<{
    tone: 'success' | 'error' | 'warning';
    title: string;
    message: string;
  } | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // ============================================================================
  // MODE 1: APPROVALS STATE
  // ============================================================================
  const approvalQueue = useMemo(
    () =>
      records.filter(
        (r) =>
          !r.archivedAt &&
          (r.status === 'ELIGIBLE' || r.requiresReapproval)
      ),
    [records]
  );
  const projectedWaitingCount = useMemo(
    () => records.filter((r) => !r.archivedAt && r.status === 'PROJECTED').length,
    [records]
  );

  const [selectedApprovalId, setSelectedApprovalId] = useState<string | null>(
    () => initialFocusRecordId ?? approvalQueue[0]?.id ?? null
  );
  const selectedApprovalRecord = useMemo(
    () => approvalQueue.find((r) => r.id === selectedApprovalId) ?? approvalQueue[0] ?? null,
    [approvalQueue, selectedApprovalId]
  );

  const [approvalNotes, setApprovalNotes] = useState('');
  const [singleOwnerReason, setSingleOwnerReason] = useState('');
  const [rejectModalRecord, setRejectModalRecord] = useState<CommissionRecord | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectCancelRecord, setRejectCancelRecord] = useState(false);
  const [rejectError, setRejectError] = useState<string | null>(null);

  const [cancelModalRecord, setCancelModalRecord] = useState<CommissionRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);

  const approvalInspection = useMemo(() => {
    if (!selectedApprovalRecord) return null;
    const reservation = snapshot.reservations.find((r) => r.id === selectedApprovalRecord.reservationId);
    const eligibility = reservation
      ? evaluateCommissionEligibilityPure({
          record: selectedApprovalRecord,
          reservation,
          linkedCustomerInvoices: snapshot.customerInvoices ?? [],
        })
      : null;
    const governance = evaluateCommissionApprovalGovernancePure({
      record: selectedApprovalRecord,
      approverUserId: caps.activeUser?.id ?? '',
      users: snapshot.users,
      roles: snapshot.roles,
      singleOwnerExceptionReason: singleOwnerReason,
    });
    return { reservation, eligibility, governance };
  }, [selectedApprovalRecord, snapshot.reservations, snapshot.customerInvoices, snapshot.users, snapshot.roles, caps.activeUser?.id, singleOwnerReason]);

  const handleApproveRecord = async () => {
    if (!selectedApprovalRecord || isSubmitting) return;
    setIsSubmitting(true);
    setOpBanner(null);
    try {
      const res = await irmRepository.approveCommissionRecord({
        commissionRecordId: selectedApprovalRecord.id,
        approvalNotes: approvalNotes.trim() || undefined,
        singleOwnerExceptionReason: singleOwnerReason.trim() || undefined,
        expectedVersion: selectedApprovalRecord.version,
      });
      if (!res.success) {
        setOpBanner({
          tone: 'error',
          title: 'تعذر اعتماد العمولة',
          message: res.messageAr,
        });
        toastBus.show(res.messageAr, 'warning');
      } else {
        setOpBanner({
          tone: 'success',
          title: 'تم اعتماد العمولة بنجاح',
          message: res.messageAr,
        });
        toastBus.show(res.messageAr, 'success');
        setApprovalNotes('');
        setSingleOwnerReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectModalRecord || isSubmitting) return;
    if (rejectReason.trim().length < 5) {
      setRejectError('يرجى تدوين سبب الرفض بوضوح (5 أحرف على الأقل).');
      return;
    }
    setIsSubmitting(true);
    setRejectError(null);
    try {
      const res = await irmRepository.rejectCommissionRecord({
        commissionRecordId: rejectModalRecord.id,
        reason: rejectReason.trim(),
        cancelRecord: rejectCancelRecord,
        expectedVersion: rejectModalRecord.version,
      });
      if (!res.success) {
        setRejectError(res.messageAr);
      } else {
        toastBus.show(res.messageAr, 'info');
        setOpBanner({
          tone: 'warning',
          title: 'تم رفض العمولة',
          message: res.messageAr,
        });
        setRejectModalRecord(null);
        setRejectReason('');
        setRejectCancelRecord(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelModalRecord || isSubmitting) return;
    if (cancelReason.trim().length < 5) {
      setCancelError('يرجى إدخال سبب الإلغاء (5 أحرف على الأقل).');
      return;
    }
    setIsSubmitting(true);
    setCancelError(null);
    try {
      const res = await irmRepository.cancelCommissionRecord({
        commissionRecordId: cancelModalRecord.id,
        reason: cancelReason.trim(),
        expectedVersion: cancelModalRecord.version,
      });
      if (!res.success) {
        setCancelError(res.messageAr);
      } else {
        toastBus.show(res.messageAr, 'info');
        setOpBanner({
          tone: 'warning',
          title: 'تم إلغاء سجل العمولة',
          message: res.messageAr,
        });
        setCancelModalRecord(null);
        setCancelReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // ============================================================================
  // MODE 2: PAYOUTS STATE
  // ============================================================================
  const payableRecords = useMemo(
    () =>
      records.filter(
        (r) =>
          !r.archivedAt &&
          (r.status === 'APPROVED' || r.status === 'PARTIALLY_PAID') &&
          toCommissionCents(r.remainingPayableAmount) > 0
      ),
    [records]
  );

  const payoutGroups = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        beneficiaryType: CommissionRecord['beneficiaryType'];
        beneficiaryId: string;
        beneficiaryName: string;
        currency: CurrencyCode;
        records: CommissionRecord[];
        totalRemaining: number;
      }
    >();
    for (const r of payableRecords) {
      const key = `${r.beneficiaryType}::${r.beneficiaryId}::${r.currency}`;
      const existing = map.get(key) ?? {
        key,
        beneficiaryType: r.beneficiaryType,
        beneficiaryId: r.beneficiaryId,
        beneficiaryName: r.beneficiaryName,
        currency: r.currency,
        records: [],
        totalRemaining: 0,
      };
      existing.records.push(r);
      existing.totalRemaining = fromCommissionCents(
        toCommissionCents(existing.totalRemaining) + toCommissionCents(r.remainingPayableAmount)
      );
      map.set(key, existing);
    }
    return [...map.values()];
  }, [payableRecords]);

  const [selectedGroupKey, setSelectedGroupKey] = useState<string>(() => {
    if (initialFocusRecordId) {
      const found = payableRecords.find((r) => r.id === initialFocusRecordId);
      if (found) return `${found.beneficiaryType}::${found.beneficiaryId}::${found.currency}`;
    }
    return payoutGroups[0]?.key ?? '';
  });

  const activePayoutGroup = useMemo(
    () => payoutGroups.find((g) => g.key === selectedGroupKey) ?? payoutGroups[0] ?? null,
    [payoutGroups, selectedGroupKey]
  );

  const [selectedPayoutAllocations, setSelectedPayoutAllocations] = useState<Record<string, string>>({});
  const [payoutAccountId, setPayoutAccountId] = useState<string>('');
  const [payoutMethod, setPayoutMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [payoutDate, setPayoutDate] = useState<string>(getCurrentLocalIsoDate());
  const [payoutNotes, setPayoutNotes] = useState('');

  const matchingCurrencyAccounts = useMemo(() => {
    if (!activePayoutGroup) return activeAccounts;
    return activeAccounts.filter((a) => a.currency === activePayoutGroup.currency);
  }, [activeAccounts, activePayoutGroup]);

  const effectivePayoutAccount = useMemo(
    () =>
      matchingCurrencyAccounts.find((a) => a.id === payoutAccountId) ??
      matchingCurrencyAccounts[0] ??
      null,
    [matchingCurrencyAccounts, payoutAccountId]
  );

  const toggleRecordForPayout = (rec: CommissionRecord) => {
    setSelectedPayoutAllocations((prev) => {
      const next = { ...prev };
      if (next[rec.id] !== undefined) {
        delete next[rec.id];
      } else {
        next[rec.id] = String(rec.remainingPayableAmount);
      }
      return next;
    });
  };

  const updateRecordPayoutAmount = (recId: string, value: string) => {
    setSelectedPayoutAllocations((prev) => ({
      ...prev,
      [recId]: value,
    }));
  };

  const payoutDraftSummary = useMemo(() => {
    if (!activePayoutGroup) return { items: [], totalCents: 0, errors: [] as string[] };
    const items: Array<{ record: CommissionRecord; amount: number }> = [];
    const errors: string[] = [];
    let totalCents = 0;

    for (const rec of activePayoutGroup.records) {
      const raw = selectedPayoutAllocations[rec.id];
      if (raw === undefined) continue;
      const amt = Number(raw);
      const cents = toCommissionCents(amt);
      const remCents = toCommissionCents(rec.remainingPayableAmount);
      if (!Number.isFinite(amt) || cents <= 0) {
        errors.push(`مبلغ الصرف للسجل ${rec.commissionNumber} يجب أن يكون أكبر من صفر.`);
        continue;
      }
      if (cents > remCents) {
        errors.push(
          `مبلغ الصرف للسجل ${rec.commissionNumber} (${amt}) يتجاوز المتبقي المستحق (${rec.remainingPayableAmount}).`
        );
        continue;
      }
      totalCents += cents;
      items.push({ record: rec, amount: fromCommissionCents(cents) });
    }

    if (effectivePayoutAccount) {
      const balCents = toCommissionCents(effectivePayoutAccount.currentBalance);
      if (!effectivePayoutAccount.allowOverdraft && totalCents > balCents) {
        errors.push(
          `رصيد الحساب المالي (${effectivePayoutAccount.nameAr}: ${formatMoney(effectivePayoutAccount.currentBalance, effectivePayoutAccount.currency)}) غير كافٍ لصرف ${formatMoney(fromCommissionCents(totalCents), activePayoutGroup.currency)}.`
        );
      }
    } else if (items.length > 0) {
      errors.push(`لا يوجد حساب مالي نشط بعملة ${activePayoutGroup.currency}.`);
    }

    return { items, totalCents, errors };
  }, [activePayoutGroup, selectedPayoutAllocations, effectivePayoutAccount]);

  const handleSubmitPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePayoutGroup || !effectivePayoutAccount || isSubmitting) return;
    if (payoutDraftSummary.items.length === 0) {
      setOpBanner({
        tone: 'error',
        title: 'بيانات غير مكتملة',
        message: 'اختر سجلاً واحداً على الأقل وحدد مبلغ الصرف.',
      });
      return;
    }
    if (payoutDraftSummary.errors.length > 0) {
      setOpBanner({
        tone: 'error',
        title: 'تحقق من قيود الصرف',
        message: payoutDraftSummary.errors[0],
      });
      return;
    }

    setIsSubmitting(true);
    setOpBanner(null);
    try {
      const res = await irmRepository.payCommissionRecords({
        allocations: payoutDraftSummary.items.map((item) => ({
          commissionRecordId: item.record.id,
          amount: item.amount,
          expectedRecordVersion: item.record.version,
        })),
        financialAccountId: effectivePayoutAccount.id,
        method: payoutMethod,
        date: payoutDate,
        notes: payoutNotes.trim() || undefined,
        expectedAccountVersion: effectivePayoutAccount.version,
      });

      if (!res.success) {
        setOpBanner({
          tone: 'error',
          title: 'تعذر تنفيذ صرف العمولة',
          message: res.messageAr,
        });
        toastBus.show(res.messageAr, 'warning');
      } else {
        setOpBanner({
          tone: 'success',
          title: 'تم صرف العمولة وتحديث الخزينة',
          message: res.messageAr,
        });
        toastBus.show(res.messageAr, 'success');
        setSelectedPayoutAllocations({});
        setPayoutNotes('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePrintPayoutVoucher = (payout: CommissionPayout) => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'PAYMENT_RECEIPT') ??
      snapshot.documentTemplates[0];
    onOpenPrintModal({
      titleAr: `سند صرف عمولة معتمدة (${payout.payoutNumber})`,
      subtitleAr: `المستفيد: ${payout.beneficiaryName} (${COMMISSION_BENEFICIARY_TYPE_LABELS_AR[payout.beneficiaryType]})`,
      referenceCode: payout.payoutNumber,
      issueDate: payout.date,
      template: tpl,
      metaPairs: [
        { label: 'رقم سند الصرف', value: payout.payoutNumber },
        { label: 'تاريخ الصرف', value: formatDate(payout.date) },
        { label: 'الحساب المالي', value: `${payout.financialAccountName} (${payout.currency})` },
        { label: 'وسيلة الدفع', value: PAYMENT_METHOD_LABELS_AR[payout.method] ?? payout.method },
        { label: 'حالة السند', value: payout.status === 'REVERSED' ? 'معكوس (REVERSED)' : 'مدفوع (PAID)' },
        { label: 'المسؤول عن الصرف', value: payout.performedBy },
      ],
      columns: [
        { key: 'commissionNumber', headerAr: 'رقم العمولة' },
        { key: 'reservationNumber', headerAr: 'رقم الحجز' },
        { key: 'paidBefore', headerAr: 'المدفوع سابقاً' },
        { key: 'allocatedAmount', headerAr: 'المصروف بهذه الدفعة' },
        { key: 'remainingAfter', headerAr: 'المتبقي بعد الصرف' },
      ],
      rows: payout.allocations.map((a) => ({
        commissionNumber: a.commissionNumber,
        reservationNumber: a.reservationNumber,
        paidBefore: formatMoney(a.paidBefore, payout.currency),
        allocatedAmount: formatMoney(a.allocatedAmount, payout.currency),
        remainingAfter: formatMoney(a.remainingAfter, payout.currency),
      })),
      summaryPairs: [
        { label: 'إجمالي مبلغ السند', value: formatMoney(payout.totalAmount, payout.currency) },
        { label: 'ملاحظات', value: payout.notes || 'تسوية عمولة معتمدة من الخزينة' },
      ],
    });
  };

  // ============================================================================
  // MODE 3: CLAWBACKS & REVERSALS STATE (3 STRICTLY DISTINCT FLOWS)
  // ============================================================================
  const [clawbackSubTab, setClawbackSubTab] = useState<'REVERSAL' | 'CASH_CLAWBACK' | 'NON_CASH_OFFSET'>('CASH_CLAWBACK');

  // 3A: Payout Reversal State
  const paidPayoutsForReversal = useMemo(
    () => payouts.filter((p) => p.status === 'PAID' && !p.reversalCashMovementId),
    [payouts]
  );
  const [reversePayoutId, setReversePayoutId] = useState<string>(() => paidPayoutsForReversal[0]?.id ?? '');
  const [reverseDate, setReverseDate] = useState<string>(getCurrentLocalIsoDate());
  const [reverseReason, setReverseReason] = useState('');

  // 3B: Cash Clawback Collection State
  const openClawbackRecords = useMemo(
    () =>
      records.filter(
        (r) => !r.archivedAt && r.status === 'CLAWBACK_DUE' && toCommissionCents(r.clawbackDueAmount) > 0
      ),
    [records]
  );
  const [collectRecordId, setCollectRecordId] = useState<string>(() => openClawbackRecords[0]?.id ?? '');
  const activeCollectRecord = useMemo(
    () => openClawbackRecords.find((r) => r.id === collectRecordId) ?? openClawbackRecords[0] ?? null,
    [openClawbackRecords, collectRecordId]
  );
  const [collectAmount, setCollectAmount] = useState<string>('');
  const [collectAccountId, setCollectAccountId] = useState<string>('');
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [collectDate, setCollectDate] = useState<string>(getCurrentLocalIsoDate());
  const [collectReason, setCollectReason] = useState('');

  const collectMatchingAccounts = useMemo(() => {
    if (!activeCollectRecord) return activeAccounts;
    return activeAccounts.filter((a) => a.currency === activeCollectRecord.currency);
  }, [activeAccounts, activeCollectRecord]);

  const effectiveCollectAccount = useMemo(
    () =>
      collectMatchingAccounts.find((a) => a.id === collectAccountId) ??
      collectMatchingAccounts[0] ??
      null,
    [collectMatchingAccounts, collectAccountId]
  );

  // 3C: Non-Cash Offset State
  const [offsetTargetId, setOffsetTargetId] = useState<string>(() => payableRecords[0]?.id ?? '');
  const activeOffsetTarget = useMemo(
    () => payableRecords.find((r) => r.id === offsetTargetId) ?? payableRecords[0] ?? null,
    [payableRecords, offsetTargetId]
  );
  const eligibleOffsetSources = useMemo(() => {
    if (!activeOffsetTarget) return [];
    return openClawbackRecords.filter(
      (src) =>
        src.id !== activeOffsetTarget.id &&
        src.beneficiaryType === activeOffsetTarget.beneficiaryType &&
        src.beneficiaryId === activeOffsetTarget.beneficiaryId &&
        src.currency === activeOffsetTarget.currency
    );
  }, [openClawbackRecords, activeOffsetTarget]);

  const [selectedOffsetSourceIds, setSelectedOffsetSourceIds] = useState<string[]>([]);
  const [offsetReason, setOffsetReason] = useState('');

  const offsetPreview = useMemo(() => {
    if (!activeOffsetTarget) return null;
    const sources = eligibleOffsetSources.filter((s) =>
      selectedOffsetSourceIds.length > 0 ? selectedOffsetSourceIds.includes(s.id) : true
    );
    if (sources.length === 0) return null;
    return calculateCommissionClawbackOffsetPure({
      sourceClawbackRecords: sources,
      targetCommissionRecord: activeOffsetTarget,
      reason: offsetReason.trim() || undefined,
    });
  }, [activeOffsetTarget, eligibleOffsetSources, selectedOffsetSourceIds, offsetReason]);

  const reversalMovements = useMemo(
    () => snapshot.cashMovements.filter((m) => m.movementType === 'COMMISSION_REVERSAL_IN'),
    [snapshot.cashMovements]
  );

  const handleReversePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetPayout = paidPayoutsForReversal.find((p) => p.id === reversePayoutId) ?? paidPayoutsForReversal[0];
    if (!targetPayout || isSubmitting) return;
    if (reverseReason.trim().length < 5) {
      setOpBanner({
        tone: 'error',
        title: 'سبب العكس مطلوب',
        message: 'يجب إدخال سبب واضح لعكس سند الصرف (5 أحرف على الأقل).',
      });
      return;
    }
    setIsSubmitting(true);
    setOpBanner(null);
    try {
      const res = await irmRepository.reverseCommissionPayout({
        payoutId: targetPayout.id,
        reason: reverseReason.trim(),
        date: reverseDate,
        expectedPayoutVersion: targetPayout.version,
      });
      if (!res.success) {
        setOpBanner({ tone: 'error', title: 'تعذر عكس الصرف', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
      } else {
        setOpBanner({ tone: 'success', title: 'تم عكس سند الصرف بنجاح', message: res.messageAr });
        toastBus.show(res.messageAr, 'success');
        setReverseReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCollectClawbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCollectRecord || !effectiveCollectAccount || isSubmitting) return;
    const amt = Number(collectAmount || activeCollectRecord.clawbackDueAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setOpBanner({
        tone: 'error',
        title: 'مبلغ غير صالح',
        message: 'أدخل مبلغ تحصيل استرداد أكبر من صفر ولا يتجاوز رصيد Clawback المفتوح.',
      });
      return;
    }
    if (collectReason.trim().length < 5) {
      setOpBanner({
        tone: 'error',
        title: 'سبب التحصيل مطلوب',
        message: 'يرجى تدوين سبب تحصيل الاسترداد (5 أحرف على الأقل).',
      });
      return;
    }
    setIsSubmitting(true);
    setOpBanner(null);
    try {
      const res = await irmRepository.collectCommissionClawback({
        commissionRecordId: activeCollectRecord.id,
        amount: amt,
        financialAccountId: effectiveCollectAccount.id,
        method: collectMethod,
        date: collectDate,
        reason: collectReason.trim(),
        expectedRecordVersion: activeCollectRecord.version,
        expectedAccountVersion: effectiveCollectAccount.version,
      });
      if (!res.success) {
        setOpBanner({ tone: 'error', title: 'تعذر تحصيل الاسترداد', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
      } else {
        setOpBanner({ tone: 'success', title: 'تم تحصيل الاسترداد (Clawback)', message: res.messageAr });
        toastBus.show(res.messageAr, 'success');
        setCollectAmount('');
        setCollectReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleApplyOffsetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeOffsetTarget || eligibleOffsetSources.length === 0 || isSubmitting) return;
    const chosenIds =
      selectedOffsetSourceIds.length > 0
        ? selectedOffsetSourceIds
        : eligibleOffsetSources.map((s) => s.id);
    setIsSubmitting(true);
    setOpBanner(null);
    try {
      const res = await irmRepository.applyCommissionClawbackOffset({
        sourceClawbackRecordIds: chosenIds,
        targetCommissionRecordId: activeOffsetTarget.id,
        reason: offsetReason.trim() || undefined,
        expectedTargetVersion: activeOffsetTarget.version,
      });
      if (!res.success) {
        setOpBanner({ tone: 'error', title: 'تعذر تنفيذ المقاصة', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
      } else {
        setOpBanner({ tone: 'success', title: 'تمت المقاصة غير النقدية بنجاح', message: res.messageAr });
        toastBus.show(res.messageAr, 'success');
        setSelectedOffsetSourceIds([]);
        setOffsetReason('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  // ============================================================================
  // RENDER BY MODE
  // ============================================================================
  if (mode === 'APPROVALS') {
    return (
      <div className="space-y-4" data-testid="commissions-approvals-panel">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#0D684E]" />
              <span>مركز مراجعة واعتماد العمولات (Maker-Checker Governance)</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              لا تُرحَّل العمولة كمصروف معتمد مستحق للصرف إلا بعد تحقق شروط الاستحقاق واجتياز الاعتماد الثنائي أو الاستثناء الموثّق للمدير العام.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 font-bold">
              بانتظار الاعتماد: {approvalQueue.length}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-600">
              متوقعة (غير مؤهلة بعد): {projectedWaitingCount}
            </span>
          </div>
        </div>

        {opBanner && (
          <FeedbackBanner
            tone={opBanner.tone}
            title={opBanner.title}
            message={opBanner.message}
            onClose={() => setOpBanner(null)}
          />
        )}

        {!caps.canApprove && !caps.canReject && (
          <FeedbackBanner
            tone="warning"
            title="وضع القراءة فقط"
            message={`المستخدم النشط (${caps.activeUser?.fullName ?? 'غير محدد'} — ${caps.activeRole?.nameAr ?? ''}) لا يملك صلاحية اعتماد أو رفض العمولات (COMMISSION_APPROVE / COMMISSION_REJECT).`}
          />
        )}

        {approvalQueue.length === 0 ? (
          <EmptyState
            icon={ShieldCheck}
            title="لا توجد عمولات مؤهلة بانتظار الاعتماد حالياً"
            description="تنتقل العمولات المتوقعة (PROJECTED) إلى قائمة الاعتماد تلقائياً عند تحقق شروط استحقاقها بالكامل (مثل إتمام المغادرة والتحصيل الكامل) أو عند زيادة مبلغ عمولة معتمدة مسبقاً."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Queue List */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 bg-[#FAF8F5] border-b border-slate-200 text-xs font-bold text-[#0F1D3A]">
                قائمة انتظار الاعتماد ({approvalQueue.length})
              </div>
              <div className="divide-y divide-slate-200 max-h-[540px] overflow-y-auto">
                {approvalQueue.map((rec) => {
                  const isSelected = selectedApprovalRecord?.id === rec.id;
                  const statusSpec = getCommissionRecordStatusDisplayPure(rec);
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      data-testid={`approval-queue-item-${rec.commissionNumber}`}
                      onClick={() => setSelectedApprovalId(rec.id)}
                      className={`w-full text-start p-3.5 transition-colors cursor-pointer space-y-1.5 ${
                        isSelected ? 'bg-[#0F1D3A]/5 border-s-4 border-[#6E1423]' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono font-bold text-xs text-[#0F1D3A]">
                          {rec.commissionNumber}
                        </span>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${statusSpec.badgeClass}`}>
                          {statusSpec.labelAr}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 truncate">{rec.beneficiaryName}</span>
                        <span className="font-mono font-bold text-[#0D684E] tabular-nums shrink-0">
                          {formatMoney(rec.currentApprovedAmount, rec.currency)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>حجز: {rec.reservationNumber}</span>
                        <span>أنشأها: {rec.createdBy}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Inspection & Governance Form */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
              {selectedApprovalRecord && approvalInspection && (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-base text-[#0F1D3A]">
                          {selectedApprovalRecord.commissionNumber}
                        </span>
                        {selectedApprovalRecord.requiresReapproval && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-bold">
                            يتطلب إعادة اعتماد بعد تعديل
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-600 mt-0.5">
                        المستفيد: <strong>{selectedApprovalRecord.beneficiaryName}</strong> ({COMMISSION_BENEFICIARY_TYPE_LABELS_AR[selectedApprovalRecord.beneficiaryType]})
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onOpenRecordDetail(selectedApprovalRecord.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-[#0F1D3A] hover:bg-slate-50 flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>لقطة الاحتساب</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('RESERVATIONS', selectedApprovalRecord.reservationId)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#0F1D3A]/5 text-xs font-semibold text-[#0F1D3A] hover:bg-[#0F1D3A]/10 flex items-center gap-1 cursor-pointer"
                      >
                        <span>الحجز ({selectedApprovalRecord.reservationNumber})</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Key Numbers & Snapshot Summary */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                    <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200">
                      <div className="text-[11px] text-slate-500">المبلغ المستحق للاعتماد</div>
                      <div className="font-mono font-bold text-sm text-[#0D684E] tabular-nums mt-0.5">
                        {formatMoney(selectedApprovalRecord.currentApprovedAmount, selectedApprovalRecord.currency)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200">
                      <div className="text-[11px] text-slate-500">أساس الاحتساب</div>
                      <div className="font-mono font-bold text-[#0F1D3A] mt-0.5 truncate" title={selectedApprovalRecord.calculationSnapshot.calculationBasis}>
                        {selectedApprovalRecord.calculationSnapshot.calculationBasis}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200">
                      <div className="text-[11px] text-slate-500">المنشئ</div>
                      <div className="font-semibold text-[#0F1D3A] mt-0.5 truncate">
                        {selectedApprovalRecord.createdBy}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-slate-200">
                      <div className="text-[11px] text-slate-500">نضج الحجز والتوريد</div>
                      <div className="font-semibold text-[#0F1D3A] mt-0.5">
                        {selectedApprovalRecord.calculationSnapshot.isSupplyCostFinalized
                          ? 'التكلفة نهائية'
                          : 'تقديري'}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                    <strong>شرح الاحتساب المجمد:</strong> {selectedApprovalRecord.calculationSnapshot.basisDescriptionAr}
                  </div>

                  {/* Live Eligibility Check */}
                  {approvalInspection.eligibility && (
                    <div
                      className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                        approvalInspection.eligibility.eligible
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                          : 'bg-rose-50 border-rose-200 text-rose-900'
                      }`}
                    >
                      {approvalInspection.eligibility.eligible ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#0D684E]" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" />
                      )}
                      <div>
                        <div className="font-bold">
                          التحقق الآلي من شروط الاستحقاق ({selectedApprovalRecord.eligibilityTrigger}):
                        </div>
                        <div className="mt-0.5">{approvalInspection.eligibility.reasonAr}</div>
                      </div>
                    </div>
                  )}

                  {/* Live Maker-Checker Governance Box */}
                  <div
                    data-testid="approval-governance-box"
                    className={`p-3.5 rounded-xl border text-xs space-y-2.5 ${
                      approvalInspection.governance.governanceMode === 'STANDARD_DUAL_CONTROL'
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                        : approvalInspection.governance.governanceMode === 'SINGLE_OWNER_EXCEPTION'
                          ? 'bg-amber-50 border-amber-300 text-amber-950'
                          : approvalInspection.governance.denialCode === 'SINGLE_OWNER_REASON_REQUIRED'
                            ? 'bg-amber-50 border-amber-300 text-amber-950'
                            : 'bg-rose-50 border-rose-200 text-rose-950'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>
                        تقييم حوكمة الاعتماد ({approvalInspection.governance.governanceMode}):
                      </span>
                    </div>
                    <p className="leading-relaxed">{approvalInspection.governance.messageAr}</p>

                    {(caps.activeUser?.id === selectedApprovalRecord.createdByUserId ||
                      approvalInspection.governance.denialCode === 'SINGLE_OWNER_REASON_REQUIRED' ||
                      approvalInspection.governance.governanceMode === 'SINGLE_OWNER_EXCEPTION') &&
                      approvalInspection.governance.denialCode !== 'SELF_BENEFICIARY_FORBIDDEN' &&
                      approvalInspection.governance.denialCode !== 'OTHER_APPROVER_AVAILABLE' &&
                      caps.activeRole?.id === 'ROLE-ADMIN' && (
                        <div className="pt-1">
                          <label className="block font-bold text-amber-950 mb-1">
                            سبب استثناء المستخدم الوحيد (مطلوب للتدقيق — 8 أحرف على الأقل):
                          </label>
                          <input
                            type="text"
                            data-testid="single-owner-exception-reason-input"
                            value={singleOwnerReason}
                            onChange={(e) => setSingleOwnerReason(e.target.value)}
                            placeholder="مثال: اعتماد المدير العام في منشأة المستخدم الوحيد دون معتمد ثانٍ نشط..."
                            className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-[#0F1D3A]"
                          />
                        </div>
                      )}
                  </div>

                  {/* Approval Notes & Action Buttons */}
                  <div className="space-y-3 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1">
                        ملاحظات الاعتماد (اختياري)
                      </label>
                      <input
                        type="text"
                        value={approvalNotes}
                        onChange={(e) => setApprovalNotes(e.target.value)}
                        placeholder="توثيق المراجعة والمطابقة قبل الإجازة للصرف..."
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        {caps.canReject && selectedApprovalRecord.status === 'ELIGIBLE' && (
                          <button
                            type="button"
                            data-testid="commission-reject-open-btn"
                            onClick={() => {
                              setRejectModalRecord(selectedApprovalRecord);
                              setRejectReason('');
                              setRejectCancelRecord(false);
                              setRejectError(null);
                            }}
                            className="px-3 py-2 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-900 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <XCircle className="w-4 h-4" />
                            <span>رفض / إرجاع</span>
                          </button>
                        )}
                        {caps.canReject && toCommissionCents(selectedApprovalRecord.paidAmount) === 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCancelModalRecord(selectedApprovalRecord);
                              setCancelReason('');
                              setCancelError(null);
                            }}
                            className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Ban className="w-4 h-4" />
                            <span>إلغاء السجل</span>
                          </button>
                        )}
                      </div>

                      {caps.canApprove && (
                        <button
                          type="button"
                          data-testid="commission-approve-submit-btn"
                          disabled={
                            isSubmitting ||
                            !approvalInspection.eligibility?.eligible ||
                            !approvalInspection.governance.allowed
                          }
                          onClick={handleApproveRecord}
                          className="px-4 py-2 rounded-xl bg-[#0D684E] hover:bg-emerald-800 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-xs"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>
                            {approvalInspection.governance.governanceMode === 'SINGLE_OWNER_EXCEPTION'
                              ? 'اعتماد باستثناء المستخدم الوحيد'
                              : 'اعتماد رسمي للعمولة'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Reject Commission Modal */}
        <UnifiedModal
          open={Boolean(rejectModalRecord)}
          onClose={() => setRejectModalRecord(null)}
          title="رفض اعتماد عمولة"
          subtitle={rejectModalRecord ? `${rejectModalRecord.commissionNumber} — ${rejectModalRecord.beneficiaryName}` : ''}
          maxWidth="md"
        >
          <form onSubmit={handleSubmitReject} className="space-y-3">
            {rejectError && <FeedbackBanner tone="error" message={rejectError} />}
            <div>
              <label className="block font-bold text-[#0F1D3A] mb-1">سبب الرفض (إلزامي)</label>
              <textarea
                rows={3}
                required
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="اذكر سبب رفض الاعتماد بالتفصيل..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
              <input
                type="checkbox"
                checked={rejectCancelRecord}
                onChange={(e) => setRejectCancelRecord(e.target.checked)}
              />
              <span>إلغاء السجل نهائياً (CANCELLED) بدلاً من إرجاعه إلى الحالة التقديرية (PROJECTED)</span>
            </label>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRejectModalRecord(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg bg-[#6E1423] text-white font-bold cursor-pointer"
              >
                تأكيد الرفض
              </button>
            </div>
          </form>
        </UnifiedModal>

        {/* Cancel Commission Modal */}
        <UnifiedModal
          open={Boolean(cancelModalRecord)}
          onClose={() => setCancelModalRecord(null)}
          title="إلغاء سجل عمولة"
          subtitle={cancelModalRecord?.commissionNumber}
          maxWidth="md"
        >
          <form onSubmit={handleSubmitCancel} className="space-y-3">
            {cancelError && <FeedbackBanner tone="error" message={cancelError} />}
            <p className="text-xs text-slate-600">
              سيُغلق سجل العمولة نهائياً بحالة <span className="font-mono font-bold">CANCELLED</span> ولن يُحتسب ضمن المصروف المعتمد أو الصرف.
            </p>
            <div>
              <label className="block font-bold text-[#0F1D3A] mb-1">سبب الإلغاء (إلزامي)</label>
              <textarea
                rows={3}
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="اذكر سبب الإلغاء..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCancelModalRecord(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-4 py-2 rounded-lg bg-[#6E1423] text-white font-bold cursor-pointer"
              >
                تأكيد الإلغاء
              </button>
            </div>
          </form>
        </UnifiedModal>
      </div>
    );
  }

  if (mode === 'PAYOUTS') {
    return (
      <div className="space-y-4" data-testid="commissions-payouts-panel">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
              <Wallet className="w-4 h-4 text-[#6E1423]" />
              <span>صرف العمولات المعتمدة (فردي أو دفعة مجمّعة — جزيئاً أو كلياً)</span>
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              يُمنع صرف أي عمولة غير معتمدة أو تجاوز المتبقي أو خلط العملات. الصرف ينشئ قيد خزينة <span className="font-mono">COMMISSION_PAYOUT</span> فقط دون إنشاء Expense مكرر.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-900 font-mono text-[11px] font-bold">
            سجلات جاهزة للصرف: {payableRecords.length}
          </span>
        </div>

        {opBanner && (
          <FeedbackBanner
            tone={opBanner.tone}
            title={opBanner.title}
            message={opBanner.message}
            onClose={() => setOpBanner(null)}
          />
        )}

        {!caps.canPayout && (
          <FeedbackBanner
            tone="warning"
            title="صلاحية الصرف مطلوبة"
            message={`المستخدم النشط (${caps.activeUser?.fullName ?? ''}) لا يملك صلاحية صرف العمولات (COMMISSION_PAYOUT).`}
          />
        )}

        {payoutGroups.length === 0 ? (
          <EmptyState
            icon={Wallet}
            title="لا توجد عمولات معتمدة بأرصدة مستحقة للصرف"
            description="يجب أولاً اعتماد العمولات المؤهلة من تبويب (الاعتماد والمراجعة) لتظهر هنا مع رصيدها المستحق للصرف."
          />
        ) : (
          <form onSubmit={handleSubmitPayout} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Step 1: Select Beneficiary + Currency Group & Records */}
            <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div>
                <label className="block text-xs font-bold text-[#0F1D3A] mb-1">
                  1. اختر المستفيد وعملة الصرف (فصل صارم بين SAR وMAD)
                </label>
                <select
                  data-testid="payout-group-select"
                  value={activePayoutGroup?.key ?? ''}
                  onChange={(e) => {
                    setSelectedGroupKey(e.target.value);
                    setSelectedPayoutAllocations({});
                    setPayoutAccountId('');
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white font-semibold"
                >
                  {payoutGroups.map((g) => (
                    <option key={g.key} value={g.key}>
                      {g.beneficiaryName} ({COMMISSION_BENEFICIARY_TYPE_LABELS_AR[g.beneficiaryType]}) — [{g.currency}] — المستحق: {formatMoney(g.totalRemaining, g.currency)} ({g.records.length} سجل)
                    </option>
                  ))}
                </select>
              </div>

              {activePayoutGroup && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#0F1D3A]">
                    <span>2. حدد العمولات والمبالغ المصروفة ({activePayoutGroup.records.length})</span>
                    <button
                      type="button"
                      onClick={() => {
                        const all: Record<string, string> = {};
                        for (const r of activePayoutGroup.records) {
                          all[r.id] = String(r.remainingPayableAmount);
                        }
                        setSelectedPayoutAllocations(all);
                      }}
                      className="text-[11px] text-[#6E1423] hover:underline cursor-pointer"
                    >
                      تحديد الكل بكامل المتبقي
                    </button>
                  </div>

                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-200 max-h-[340px] overflow-y-auto">
                    {activePayoutGroup.records.map((rec) => {
                      const checked = selectedPayoutAllocations[rec.id] !== undefined;
                      const st = getCommissionRecordStatusDisplayPure(rec);
                      return (
                        <div key={rec.id} className="p-3 flex flex-wrap items-center justify-between gap-3 text-xs hover:bg-slate-50">
                          <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                            <input
                              type="checkbox"
                              data-testid={`payout-record-checkbox-${rec.commissionNumber}`}
                              checked={checked}
                              onChange={() => toggleRecordForPayout(rec)}
                              className="mt-1 cursor-pointer"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono font-bold text-[#0F1D3A]">{rec.commissionNumber}</span>
                                <span className="text-slate-500">حجز {rec.reservationNumber}</span>
                                <span className={`px-1.5 py-0.5 rounded text-[10px] border ${st.badgeClass}`}>
                                  {st.labelAr}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                المعتمد: {formatMoney(rec.currentApprovedAmount, rec.currency)} · المدفوع: {formatMoney(rec.paidAmount, rec.currency)} · المتبقي: <strong className="text-[#0D684E]">{formatMoney(rec.remainingPayableAmount, rec.currency)}</strong>
                              </div>
                            </div>
                          </label>

                          {checked && (
                            <div className="w-36 shrink-0">
                              <label className="block text-[10px] text-slate-500 mb-0.5">
                                المبلغ المصروف ({rec.currency})
                              </label>
                              <input
                                type="number"
                                step="0.01"
                                min="0.01"
                                max={rec.remainingPayableAmount}
                                data-testid={`payout-amount-input-${rec.commissionNumber}`}
                                value={selectedPayoutAllocations[rec.id]}
                                onChange={(e) => updateRecordPayoutAmount(rec.id, e.target.value)}
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold text-xs text-[#0F1D3A]"
                              />
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Step 3: Financial Account & Preview */}
            <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h4 className="text-xs font-bold text-[#0F1D3A] border-b border-slate-200 pb-2">
                3. حساب الصرف والمعاينة المسبقة
              </h4>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  الحساب المالي ({activePayoutGroup?.currency ?? '—'})
                </label>
                <select
                  data-testid="payout-account-select"
                  value={effectivePayoutAccount?.id ?? ''}
                  onChange={(e) => setPayoutAccountId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs bg-white font-semibold"
                >
                  {matchingCurrencyAccounts.length === 0 ? (
                    <option value="">لا يوجد حساب نشط بعملة {activePayoutGroup?.currency}</option>
                  ) : (
                    matchingCurrencyAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.nameAr} ({acc.currency}) — الرصيد: {formatMoney(acc.currentBalance, acc.currency)}
                        {acc.allowOverdraft ? ' [يسمح بالسحب المكشوف]' : ''}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">وسيلة الصرف</label>
                  <select
                    value={payoutMethod}
                    onChange={(e) => setPayoutMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                  >
                    <option value="BANK_TRANSFER">تحويل بنكي</option>
                    <option value="CASH">نقدي (صندوق)</option>
                    <option value="DEPOSIT">إيداع بنكي</option>
                    <option value="CARD">بطاقة</option>
                    <option value="CHEQUE">شيك</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">تاريخ الصرف</label>
                  <input
                    type="date"
                    value={payoutDate}
                    onChange={(e) => setPayoutDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">البيان / المرجع</label>
                <input
                  type="text"
                  value={payoutNotes}
                  onChange={(e) => setPayoutNotes(e.target.value)}
                  placeholder="حوالة رقم / ملاحظة تسوية العمولة..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              {/* Pre-submit Accounting Preview */}
              {activePayoutGroup && (
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-1.5 text-xs font-mono tabular-nums">
                  <div className="font-sans font-bold text-[#0F1D3A]">ملخص الصرف قبل التنفيذ:</div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">عدد السجلات المحددة:</span>
                    <strong>{payoutDraftSummary.items.length}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span className="font-sans text-slate-600">إجمالي مبلغ الصرف:</span>
                    <strong className="text-[#6E1423]">
                      {formatMoney(fromCommissionCents(payoutDraftSummary.totalCents), activePayoutGroup.currency)}
                    </strong>
                  </div>
                  {effectivePayoutAccount && (
                    <div className="flex justify-between">
                      <span className="font-sans text-slate-600">رصيد الحساب بعد الصرف:</span>
                      <strong>
                        {formatMoney(
                          fromCommissionCents(
                            toCommissionCents(effectivePayoutAccount.currentBalance) -
                              payoutDraftSummary.totalCents
                          ),
                          effectivePayoutAccount.currency
                        )}
                      </strong>
                    </div>
                  )}
                </div>
              )}

              {payoutDraftSummary.errors.length > 0 && (
                <FeedbackBanner
                  tone="error"
                  message={payoutDraftSummary.errors.join(' ')}
                />
              )}

              <div className="p-2.5 rounded-lg bg-sky-50 border border-sky-200 text-[11px] text-sky-900 flex items-start gap-2">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  يسجّل الصرف حركة <span className="font-mono font-bold">COMMISSION_PAYOUT</span> فقط ولا ينشئ أي مصروف في دفتر المصاريف العامة لمنع الازدواج.
                </span>
              </div>

              {caps.canPayout && (
                <button
                  type="submit"
                  data-testid="payout-submit-btn"
                  disabled={
                    isSubmitting ||
                    payoutDraftSummary.items.length === 0 ||
                    payoutDraftSummary.errors.length > 0 ||
                    !effectivePayoutAccount
                  }
                  className="w-full py-2.5 rounded-xl bg-[#6E1423] hover:bg-[#58101c] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-xs"
                >
                  <Landmark className="w-4 h-4" />
                  <span>{isSubmitting ? 'جاري التنفيذ الذري...' : 'اعتماد وتنفيذ سند الصرف'}</span>
                </button>
              )}
            </div>
          </form>
        )}

        {/* Payouts History Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-[#FAF8F5] border-b border-slate-200 flex items-center justify-between">
            <h4 className="text-xs font-bold text-[#0F1D3A]">
              سجل سندات صرف العمولات ({payouts.length})
            </h4>
          </div>
          {payouts.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">لم يتم تنفيذ أي سندات صرف عمولات بعد.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3.5 py-2.5">رقم السند</th>
                    <th className="px-3.5 py-2.5">التاريخ</th>
                    <th className="px-3.5 py-2.5">المستفيد</th>
                    <th className="px-3.5 py-2.5">الحساب المالي</th>
                    <th className="px-3.5 py-2.5">المبلغ</th>
                    <th className="px-3.5 py-2.5">العمولات الموزعة</th>
                    <th className="px-3.5 py-2.5">الحالة</th>
                    <th className="px-3.5 py-2.5">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {payouts.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0F1D3A]">{p.payoutNumber}</td>
                      <td className="px-3.5 py-2.5 font-mono">{formatDate(p.date)}</td>
                      <td className="px-3.5 py-2.5 font-semibold">{p.beneficiaryName}</td>
                      <td className="px-3.5 py-2.5">{p.financialAccountName}</td>
                      <td className="px-3.5 py-2.5 font-mono font-bold text-[#0D684E] tabular-nums">
                        {formatMoney(p.totalAmount, p.currency)}
                      </td>
                      <td className="px-3.5 py-2.5 font-mono text-[11px]">
                        {p.allocations.map((a) => `${a.commissionNumber} (${formatMoney(a.allocatedAmount, p.currency)})`).join('، ')}
                      </td>
                      <td className="px-3.5 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                            p.status === 'REVERSED'
                              ? 'bg-rose-50 text-rose-800 border-rose-200'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          }`}
                        >
                          {p.status === 'REVERSED' ? 'معكوس (REVERSED)' : 'مدفوع (PAID)'}
                        </span>
                      </td>
                      <td className="px-3.5 py-2.5">
                        <button
                          type="button"
                          onClick={() => handlePrintPayoutVoucher(p)}
                          className="px-2.5 py-1 rounded-lg bg-[#0F1D3A]/5 hover:bg-[#0F1D3A]/10 text-[#0F1D3A] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          <span>طباعة</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  // MODE 3: CLAWBACKS & REVERSALS
  return (
    <div className="space-y-4" data-testid="commissions-clawbacks-panel">
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
            <RotateCcw className="w-4 h-4 text-[#6E1423]" />
            <span>الاستردادات (Clawback) والمقاصة غير النقدية وعكس الصرف الخاطئ</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            فصل محاسبي صارم بين: (1) عكس صرف خاطئ <span className="font-mono">COMMISSION_REVERSAL_IN</span>، و(2) تحصيل استرداد نقدي <span className="font-mono">COMMISSION_CLAWBACK_IN</span>، و(3) مقاصّة غير نقدية <span className="font-mono">COMMISSION_CLAWBACK_OFFSET_NON_CASH</span>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#F1EFEA] p-1 rounded-xl">
          {(
            [
              { id: 'CASH_CLAWBACK', label: `تحصيل استرداد نقدي (${openClawbackRecords.length})` },
              { id: 'NON_CASH_OFFSET', label: 'مقاصّة غير نقدية' },
              { id: 'REVERSAL', label: `عكس صرف خاطئ (${paidPayoutsForReversal.length})` },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`clawback-subtab-${t.id}`}
              onClick={() => setClawbackSubTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer ${
                clawbackSubTab === t.id ? 'bg-[#0F1D3A] text-white' : 'text-slate-700 hover:bg-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {opBanner && (
        <FeedbackBanner
          tone={opBanner.tone}
          title={opBanner.title}
          message={opBanner.message}
          onClose={() => setOpBanner(null)}
        />
      )}

      {/* SUB-TAB A: Payout Reversal */}
      {clawbackSubTab === 'REVERSAL' && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-xs text-amber-950 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>عكس الصرف التاريخي (<span className="font-mono">COMMISSION_REVERSAL_IN</span>):</strong> يُستخدم لتصحيح سند صرف خاطئ؛ يُبقي الحركة الأصلية سليمة، ويضيف حركة دخول عكسية للخزينة، ويعيد فتح الرصيد المستحق في سجل العمولة دون السماح بالعكس المزدوج.
            </span>
          </div>

          {!caps.canReverse && (
            <FeedbackBanner
              tone="warning"
              message="المستخدم النشط لا يملك صلاحية عكس صرف العمولات (COMMISSION_REVERSE)."
            />
          )}

          {paidPayoutsForReversal.length === 0 ? (
            <EmptyState
              icon={RotateCcw}
              title="لا توجد سندات صرف مدفوعة قابلة للعكس"
              description="تظهر هنا سندات صرف العمولات ذات الحالة (PAID) التي لم يتم عكسها مسبقاً."
            />
          ) : (
            <form onSubmit={handleReversePayoutSubmit} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">سند الصرف المراد عكسه</label>
                  <select
                    data-testid="reverse-payout-select"
                    value={reversePayoutId || paidPayoutsForReversal[0]?.id || ''}
                    onChange={(e) => setReversePayoutId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                  >
                    {paidPayoutsForReversal.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.payoutNumber} — {p.beneficiaryName} — {formatMoney(p.totalAmount, p.currency)} ({p.financialAccountName})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">تاريخ قيد العكس</label>
                  <input
                    type="date"
                    value={reverseDate}
                    onChange={(e) => setReverseDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">سبب عكس الصرف (إلزامي)</label>
                  <input
                    type="text"
                    data-testid="reverse-payout-reason-input"
                    required
                    value={reverseReason}
                    onChange={(e) => setReverseReason(e.target.value)}
                    placeholder="مثال: صرف مكرر أو لحساب خاطئ..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              {caps.canReverse && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    data-testid="reverse-payout-submit-btn"
                    disabled={isSubmitting}
                    className="px-4 py-2 rounded-xl bg-[#6E1423] text-white font-bold cursor-pointer"
                  >
                    تنفيذ عكس سند الصرف (COMMISSION_REVERSAL_IN)
                  </button>
                </div>
              )}
            </form>
          )}

          {reversalMovements.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-[#FAF8F5] border-b border-slate-200 text-xs font-bold text-[#0F1D3A]">
                حركات عكس الصرف المسجلة ({reversalMovements.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0F1D3A] text-white">
                    <tr>
                      <th className="px-3 py-2">المرجع</th>
                      <th className="px-3 py-2">التاريخ</th>
                      <th className="px-3 py-2">نوع الحركة</th>
                      <th className="px-3 py-2">الحساب</th>
                      <th className="px-3 py-2">المبلغ الوارد</th>
                      <th className="px-3 py-2">البيان</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {reversalMovements.map((m) => (
                      <tr key={m.id}>
                        <td className="px-3 py-2 font-mono font-bold">{m.referenceNumber}</td>
                        <td className="px-3 py-2 font-mono">{formatDate(m.date)}</td>
                        <td className="px-3 py-2 font-mono text-[#6E1423] font-bold">{m.movementType}</td>
                        <td className="px-3 py-2">{m.accountName}</td>
                        <td className="px-3 py-2 font-mono font-bold text-[#0D684E]">{formatMoney(m.amount, m.currency)}</td>
                        <td className="px-3 py-2 text-slate-600">{m.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB B: Cash Clawback Collection */}
      {clawbackSubTab === 'CASH_CLAWBACK' && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-950 flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>تحصيل استرداد نقدي/بنكي (<span className="font-mono">COMMISSION_CLAWBACK_IN</span>):</strong> لتحصيل المبالغ المستحقة على المستفيد بعد إلغاء أو تخفيض عمولة مصروفة سابقاً دون تعديل قيد الصرف التاريخي.
            </span>
          </div>

          {!caps.canManageClawback && (
            <FeedbackBanner
              tone="warning"
              message="المستخدم النشط لا يملك صلاحية تحصيل استرداد العمولات (COMMISSION_CLAWBACK_MANAGE)."
            />
          )}

          {openClawbackRecords.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="لا توجد أرصدة استرداد (Clawback) مفتوحة حالياً"
              description="تظهر السجلات هنا تلقائياً عند إلغاء أو تخفيض قيمة عمولة سبق صرف جزء أو كامل قيمتها نقداً."
            />
          ) : (
            <form onSubmit={handleCollectClawbackSubmit} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">سجل العمولة (CLAWBACK_DUE)</label>
                  <select
                    data-testid="clawback-record-select"
                    value={activeCollectRecord?.id ?? ''}
                    onChange={(e) => {
                      setCollectRecordId(e.target.value);
                      setCollectAmount('');
                      setCollectAccountId('');
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                  >
                    {openClawbackRecords.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.commissionNumber} — {r.beneficiaryName} — مفتوح: {formatMoney(r.clawbackDueAmount, r.currency)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">
                    المبلغ المحصّل ({activeCollectRecord?.currency ?? ''})
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    max={activeCollectRecord?.clawbackDueAmount}
                    data-testid="clawback-amount-input"
                    value={collectAmount || String(activeCollectRecord?.clawbackDueAmount ?? '')}
                    onChange={(e) => setCollectAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">الحساب المستلم ({activeCollectRecord?.currency})</label>
                  <select
                    data-testid="clawback-account-select"
                    value={effectiveCollectAccount?.id ?? ''}
                    onChange={(e) => setCollectAccountId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    {collectMatchingAccounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.nameAr} ({acc.currency}) — {formatMoney(acc.currentBalance, acc.currency)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">وسيلة التحصيل</label>
                  <select
                    value={collectMethod}
                    onChange={(e) => setCollectMethod(e.target.value as PaymentMethod)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="BANK_TRANSFER">تحويل بنكي</option>
                    <option value="CASH">نقدي (صندوق)</option>
                    <option value="DEPOSIT">إيداع بنكي</option>
                    <option value="CARD">بطاقة</option>
                    <option value="CHEQUE">شيك</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">تاريخ التحصيل</label>
                  <input
                    type="date"
                    value={collectDate}
                    onChange={(e) => setCollectDate(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">سبب ومستند التحصيل (إلزامي)</label>
                  <input
                    type="text"
                    data-testid="clawback-reason-input"
                    required
                    value={collectReason}
                    onChange={(e) => setCollectReason(e.target.value)}
                    placeholder="استرداد نقدي/حوالة بعد إلغاء الحجز..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {caps.canManageClawback && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    data-testid="clawback-collect-submit-btn"
                    disabled={isSubmitting || !effectiveCollectAccount}
                    className="px-4 py-2 rounded-xl bg-[#0D684E] text-white font-bold cursor-pointer"
                  >
                    تحصيل الاسترداد للخزينة (COMMISSION_CLAWBACK_IN)
                  </button>
                </div>
              )}
            </form>
          )}

          {collections.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-[#FAF8F5] border-b border-slate-200 text-xs font-bold text-[#0F1D3A]">
                سجل تحصيلات الاسترداد النقدي ({collections.length})
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0F1D3A] text-white">
                    <tr>
                      <th className="px-3 py-2">رقم التحصيل</th>
                      <th className="px-3 py-2">التاريخ</th>
                      <th className="px-3 py-2">العمولة</th>
                      <th className="px-3 py-2">المستفيد</th>
                      <th className="px-3 py-2">الحساب المالي</th>
                      <th className="px-3 py-2">المبلغ المحصل</th>
                      <th className="px-3 py-2">المتبقي بعده</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {collections.map((c) => (
                      <tr key={c.id}>
                        <td className="px-3 py-2 font-mono font-bold">{c.collectionNumber}</td>
                        <td className="px-3 py-2 font-mono">{formatDate(c.date)}</td>
                        <td className="px-3 py-2 font-mono">{c.commissionNumber}</td>
                        <td className="px-3 py-2">{c.beneficiaryName}</td>
                        <td className="px-3 py-2">{c.financialAccountName}</td>
                        <td className="px-3 py-2 font-mono font-bold text-[#0D684E]">{formatMoney(c.amount, c.currency)}</td>
                        <td className="px-3 py-2 font-mono">{formatMoney(c.clawbackDueAfter, c.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB C: Non-Cash Offset */}
      {clawbackSubTab === 'NON_CASH_OFFSET' && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-xs text-sky-950 flex items-start gap-2">
            <Scale className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>مقاصّة غير نقدية (<span className="font-mono">COMMISSION_CLAWBACK_OFFSET_NON_CASH</span>):</strong> تُسوى ضد عمولة لاحقة معتمدة لنفس المستفيد ونفس العملة حصراً، <strong>ولا تُنشئ أي حركة خزينة (<span className="font-mono">CashMovement = 0</span>)</strong>.
            </span>
          </div>

          {!caps.canOffsetClawback && (
            <FeedbackBanner
              tone="warning"
              message="المستخدم النشط لا يملك صلاحية تنفيذ مقاصّة الاسترداد (COMMISSION_CLAWBACK_OFFSET)."
            />
          )}

          {payableRecords.length === 0 || openClawbackRecords.length === 0 ? (
            <EmptyState
              icon={Scale}
              title="لا تتوفر أزواج مؤهلة للمقاصّة غير النقدية"
              description="تتطلب المقاصّة وجود سجل استرداد مفتوح (CLAWBACK_DUE) وسجل عمولة لاحقة معتمد للصرف (APPROVED / PARTIALLY_PAID) لنفس المستفيد وبنفس العملة."
            />
          ) : (
            <form onSubmit={handleApplyOffsetSubmit} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">العمولة اللاحقة المستهدفة (APPROVED / PARTIALLY_PAID)</label>
                  <select
                    data-testid="offset-target-select"
                    value={activeOffsetTarget?.id ?? ''}
                    onChange={(e) => {
                      setOffsetTargetId(e.target.value);
                      setSelectedOffsetSourceIds([]);
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                  >
                    {payableRecords.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.commissionNumber} — {r.beneficiaryName} — متبقي للصرف: {formatMoney(r.remainingPayableAmount, r.currency)}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-[#0F1D3A] mb-1">بيان وسبب المقاصّة</label>
                  <input
                    type="text"
                    value={offsetReason}
                    onChange={(e) => setOffsetReason(e.target.value)}
                    placeholder="مقاصة استرداد سابق من عمولة معتمدة لاحقة..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              {eligibleOffsetSources.length === 0 ? (
                <FeedbackBanner
                  tone="info"
                  message={`لا توجد سجلات CLAWBACK_DUE مطابقة لنفس المستفيد (${activeOffsetTarget?.beneficiaryName}) ونفس العملة (${activeOffsetTarget?.currency}).`}
                />
              ) : (
                <>
                  <div className="space-y-1.5">
                    <div className="font-bold text-[#0F1D3A]">
                      سجلات الاسترداد المطابقة لنفس المستفيد والعملة ({eligibleOffsetSources.length}):
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-200">
                      {eligibleOffsetSources.map((src) => {
                        const checked =
                          selectedOffsetSourceIds.length === 0 || selectedOffsetSourceIds.includes(src.id);
                        return (
                          <label key={src.id} className="p-2.5 flex items-center justify-between gap-2 cursor-pointer hover:bg-slate-50">
                            <span className="flex items-center gap-2">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  setSelectedOffsetSourceIds((prev) => {
                                    const base = prev.length === 0 ? eligibleOffsetSources.map((s) => s.id) : prev;
                                    return base.includes(src.id)
                                      ? base.filter((id) => id !== src.id)
                                      : [...base, src.id];
                                  });
                                }}
                              />
                              <span className="font-mono font-bold">{src.commissionNumber}</span>
                              <span className="text-slate-500">حجز {src.reservationNumber}</span>
                            </span>
                            <span className="font-mono font-bold text-rose-800">
                              رصيد Clawback: {formatMoney(src.clawbackDueAmount, src.currency)}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>

                  {offsetPreview && offsetPreview.valid && (
                    <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-1 font-mono text-xs">
                      <div className="font-sans font-bold text-[#0F1D3A]">معاينة أثر المقاصّة (حركة نقدية = 0):</div>
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600">إجمالي المقاصّة المطبّقة:</span>
                        <strong className="text-[#0D684E]">
                          {formatMoney(offsetPreview.totalOffsetAmount, activeOffsetTarget!.currency)}
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="font-sans text-slate-600">صافي المستحق للصرف بعد المقاصّة:</span>
                        <strong className="text-[#0F1D3A]">
                          {formatMoney(offsetPreview.targetNetPayableAfterOffset, activeOffsetTarget!.currency)}
                        </strong>
                      </div>
                    </div>
                  )}

                  {caps.canOffsetClawback && (
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        data-testid="offset-submit-btn"
                        disabled={isSubmitting || !offsetPreview?.valid}
                        className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold cursor-pointer"
                      >
                        تنفيذ المقاصّة غير النقدية (دون حركة خزينة)
                      </button>
                    </div>
                  )}
                </>
              )}
            </form>
          )}

          {offsets.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-2.5 bg-[#FAF8F5] border-b border-slate-200 text-xs font-bold text-[#0F1D3A]">
                سجل المقاصّات غير النقدية ({offsets.length}) — CashMovement = 0
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0F1D3A] text-white">
                    <tr>
                      <th className="px-3 py-2">من سجل Clawback</th>
                      <th className="px-3 py-2">إلى العمولة</th>
                      <th className="px-3 py-2">المبلغ المخصوم</th>
                      <th className="px-3 py-2">النوع المحاسبي</th>
                      <th className="px-3 py-2">التاريخ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {offsets.map((o) => (
                      <tr key={o.id}>
                        <td className="px-3 py-2 font-mono font-bold text-rose-800">{o.sourceClawbackCommissionNumber}</td>
                        <td className="px-3 py-2 font-mono font-bold text-[#0F1D3A]">{o.targetCommissionNumber}</td>
                        <td className="px-3 py-2 font-mono font-bold text-[#0D684E]">{formatMoney(o.offsetAmount, o.currency)}</td>
                        <td className="px-3 py-2 font-mono text-[10px]">COMMISSION_CLAWBACK_OFFSET_NON_CASH (لا حركة نقدية)</td>
                        <td className="px-3 py-2 font-mono">{formatDate(o.calculatedAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
