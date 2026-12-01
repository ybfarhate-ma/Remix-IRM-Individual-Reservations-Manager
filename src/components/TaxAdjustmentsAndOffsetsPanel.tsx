import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  Info,
  Plus,
  RotateCcw,
  Scale,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type {
  ClientSupplierOffsetRecord,
  CommercialAdjustmentCategory,
  CommercialAdjustmentRecord,
  CurrencyCode,
  InvoicePartyType,
  TaxGovernanceUserCapabilities,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import { formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import { EmptyState, FeedbackBanner, UnifiedModal, toastBus } from '../utils/irmUiHelpers';

interface TaxAdjustmentsAndOffsetsPanelProps {
  snapshot: IrmDatabaseSnapshot;
  capabilities: TaxGovernanceUserCapabilities;
}

const ADJ_CATEGORY_LABELS: Record<CommercialAdjustmentCategory, string> = {
  BANK_FEE_VARIANCE: 'فرق رسوم بنكية / تحويل',
  SMALL_BALANCE_WRITE_OFF: 'تسوية فروقات / شطب رصيد بسيط',
  BAD_DEBT_WRITE_OFF: 'شطب ديون معدومة',
  SUPPLIER_VOLUME_REBATE: 'خصم حجم / حافز مورد',
  COMMERCIAL_GOODWILL_CREDIT: 'رصيد ترضية تجاري',
  DISPUTE_SETTLEMENT: 'تسوية نزاع تجاري',
};

export const TaxAdjustmentsAndOffsetsPanel: React.FC<TaxAdjustmentsAndOffsetsPanelProps> = ({
  snapshot,
  capabilities,
}) => {
  const commercialAdjustments = snapshot.commercialAdjustments ?? [];
  const relationships = snapshot.partyCommercialRelationships ?? [];
  const offsets = snapshot.clientSupplierOffsets ?? [];
  const customers = snapshot.customers ?? [];
  const suppliers = snapshot.suppliers ?? [];
  const customerInvoices = snapshot.customerInvoices ?? [];
  const supplierInvoices = snapshot.supplierInvoices ?? [];

  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error' | 'info'; message: string } | null>(null);

  // Commercial Adjustment Request Modal
  const [isAdjModalOpen, setIsAdjModalOpen] = useState(false);
  const [adjCategory, setAdjCategory] = useState<CommercialAdjustmentCategory>('BAD_DEBT_WRITE_OFF');
  const [adjPartyType, setAdjPartyType] = useState<InvoicePartyType>('CUSTOMER');
  const [adjPartyId, setAdjPartyId] = useState('');
  const [adjInvoiceId, setAdjInvoiceId] = useState('');
  const [adjCurrency, setAdjCurrency] = useState<CurrencyCode>('SAR');
  const [adjDate, setAdjDate] = useState(getCurrentLocalIsoDate());
  const [adjAmount, setAdjAmount] = useState('');
  const [adjDirection, setAdjDirection] = useState<'REDUCE_PARTY_BALANCE' | 'INCREASE_PARTY_BALANCE'>('REDUCE_PARTY_BALANCE');
  const [adjHasTaxBasis, setAdjHasTaxBasis] = useState(false);
  const [adjTaxBasisNote, setAdjTaxBasisNote] = useState('');
  const [adjOutputTaxDelta, setAdjOutputTaxDelta] = useState('0');
  const [adjReason, setAdjReason] = useState('');
  const [isSavingAdj, setIsSavingAdj] = useState(false);

  // Decision Modal (Dual Control Approve / Reject for Adjustment or Offset)
  const [decisionTarget, setDecisionTarget] = useState<{
    kind: 'ADJUSTMENT' | 'OFFSET';
    record: CommercialAdjustmentRecord | ClientSupplierOffsetRecord;
    decision: 'APPROVE' | 'REJECT';
  } | null>(null);
  const [decisionReason, setDecisionReason] = useState('');
  const [singleOwnerException, setSingleOwnerException] = useState(false);
  const [singleOwnerReason, setSingleOwnerReason] = useState('');
  const [isProcessingDecision, setIsProcessingDecision] = useState(false);

  // Party Commercial Relationship Modal
  const [isRelModalOpen, setIsRelModalOpen] = useState(false);
  const [relCustomerId, setRelCustomerId] = useState('');
  const [relSupplierId, setRelSupplierId] = useState('');
  const [relStatus, setRelStatus] = useState<'APPROVED' | 'SUSPENDED'>('APPROVED');
  const [relAgreementRef, setRelAgreementRef] = useState('');
  const [relNotes, setRelNotes] = useState('');
  const [isSavingRel, setIsSavingRel] = useState(false);

  // Offset Request Modal
  const [isOffsetModalOpen, setIsOffsetModalOpen] = useState(false);
  const [offCustomerId, setOffCustomerId] = useState('');
  const [offSupplierId, setOffSupplierId] = useState('');
  const [offCurrency, setOffCurrency] = useState<CurrencyCode>('SAR');
  const [offDate, setOffDate] = useState(getCurrentLocalIsoDate());
  const [offAmount, setOffAmount] = useState('');
  const [offCustInvoiceId, setOffCustInvoiceId] = useState('');
  const [offSupInvoiceId, setOffSupInvoiceId] = useState('');
  const [offReason, setOffReason] = useState('');
  const [isSavingOffset, setIsSavingOffset] = useState(false);

  // Reverse Offset Modal
  const [reverseOffsetTarget, setReverseOffsetTarget] = useState<ClientSupplierOffsetRecord | null>(null);
  const [reverseOffsetReason, setReverseOffsetReason] = useState('');
  const [isReversingOffset, setIsReversingOffset] = useState(false);

  const partyInvoices = useMemo(() => {
    if (!adjPartyId) return [];
    if (adjPartyType === 'CUSTOMER') {
      return customerInvoices.filter((i) => i.customerId === adjPartyId && i.currency === adjCurrency && i.status !== 'DRAFT' && i.status !== 'VOID');
    }
    return supplierInvoices.filter((i) => i.supplierId === adjPartyId && i.currency === adjCurrency && i.status !== 'DRAFT' && i.status !== 'VOID');
  }, [adjPartyType, adjPartyId, adjCurrency, customerInvoices, supplierInvoices]);

  const offsetCustomerInvoices = useMemo(
    () =>
      customerInvoices.filter(
        (i) => i.customerId === offCustomerId && i.currency === offCurrency && i.outstandingBalance > 0 && i.status !== 'DRAFT' && i.status !== 'VOID'
      ),
    [customerInvoices, offCustomerId, offCurrency]
  );

  const offsetSupplierInvoices = useMemo(
    () =>
      supplierInvoices.filter(
        (i) => i.supplierId === offSupplierId && i.currency === offCurrency && i.outstandingBalance > 0 && i.status !== 'DRAFT' && i.status !== 'VOID'
      ),
    [supplierInvoices, offSupplierId, offCurrency]
  );

  const handleAdjSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(adjAmount);
    if (!adjPartyId || !Number.isFinite(amt) || amt <= 0) {
      setFeedback({ tone: 'error', message: 'يرجى تحديد الطرف وإدخال مبلغ موجب صحيح.' });
      return;
    }
    setIsSavingAdj(true);
    try {
      const res = await irmRepository.requestCommercialAdjustmentOrWriteOff({
        adjustmentCategory: adjCategory,
        partyType: adjPartyType,
        partyId: adjPartyId,
        invoiceId: adjInvoiceId || null,
        currency: adjCurrency,
        effectiveDate: adjDate,
        amount: amt,
        direction: adjDirection,
        hasExplicitTaxBasis: adjHasTaxBasis,
        taxBasisNoteAr: adjHasTaxBasis ? adjTaxBasisNote.trim() : undefined,
        outputTaxDelta: adjHasTaxBasis ? Number(adjOutputTaxDelta) || 0 : 0,
        reason: adjReason.trim(),
        requiresDualControl: true,
        postImmediately: false,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsAdjModalOpen(false);
    } finally {
      setIsSavingAdj(false);
    }
  };

  const handleDecisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!decisionTarget) return;
    setIsProcessingDecision(true);
    try {
      const res =
        decisionTarget.kind === 'ADJUSTMENT'
          ? await irmRepository.approveOrRejectCommercialAdjustment({
              adjustmentId: decisionTarget.record.id,
              decision: decisionTarget.decision,
              reason: decisionReason.trim() || undefined,
              allowSingleOwnerException: singleOwnerException,
              singleOwnerExceptionReason: singleOwnerException ? singleOwnerReason.trim() : undefined,
              expectedVersion: decisionTarget.record.version,
            })
          : await irmRepository.approveOrRejectClientSupplierOffset({
              offsetId: decisionTarget.record.id,
              decision: decisionTarget.decision,
              reason: decisionReason.trim() || undefined,
              allowSingleOwnerException: singleOwnerException,
              singleOwnerExceptionReason: singleOwnerException ? singleOwnerReason.trim() : undefined,
              expectedVersion: decisionTarget.record.version,
            });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setDecisionTarget(null);
      setDecisionReason('');
      setSingleOwnerException(false);
      setSingleOwnerReason('');
    } finally {
      setIsProcessingDecision(false);
    }
  };

  const handleRelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!relCustomerId || !relSupplierId || !relAgreementRef.trim()) {
      setFeedback({ tone: 'error', message: 'يرجى تحديد العميل والمورد ومرجع اتفاقية المقاصة.' });
      return;
    }
    setIsSavingRel(true);
    try {
      const res = await irmRepository.upsertPartyCommercialRelationship({
        customerId: relCustomerId,
        supplierId: relSupplierId,
        relationshipStatus: relStatus,
        agreementReference: relAgreementRef.trim(),
        notes: relNotes.trim() || undefined,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsRelModalOpen(false);
    } finally {
      setIsSavingRel(false);
    }
  };

  const handleOffsetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(offAmount);
    if (!offCustomerId || !offSupplierId || !Number.isFinite(amt) || amt <= 0) {
      setFeedback({ tone: 'error', message: 'يرجى تحديد العميل والمورد ومبلغ المقاصة الموجب.' });
      return;
    }
    setIsSavingOffset(true);
    try {
      const res = await irmRepository.requestClientSupplierOffset({
        customerId: offCustomerId,
        supplierId: offSupplierId,
        currency: offCurrency,
        offsetDate: offDate,
        amount: amt,
        reason: offReason.trim(),
        customerInvoiceAllocations: offCustInvoiceId ? [{ invoiceId: offCustInvoiceId, amount: amt }] : undefined,
        supplierInvoiceAllocations: offSupInvoiceId ? [{ invoiceId: offSupInvoiceId, amount: amt }] : undefined,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setIsOffsetModalOpen(false);
    } finally {
      setIsSavingOffset(false);
    }
  };

  const handleReverseOffsetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseOffsetTarget || !reverseOffsetReason.trim()) return;
    setIsReversingOffset(true);
    try {
      const res = await irmRepository.reverseClientSupplierOffset({
        offsetId: reverseOffsetTarget.id,
        reason: reverseOffsetReason.trim(),
        expectedVersion: reverseOffsetTarget.version,
      });
      if (!res.success) {
        setFeedback({ tone: 'error', message: res.messageAr });
        toastBus.show(res.messageAr, 'warning');
        return;
      }
      setFeedback({ tone: 'success', message: res.messageAr });
      toastBus.show(res.messageAr, 'success');
      setReverseOffsetTarget(null);
      setReverseOffsetReason('');
    } finally {
      setIsReversingOffset(false);
    }
  };

  return (
    <div className="space-y-5" data-testid="tax-adjustments-offsets-panel">
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#0F1D3A] mt-0.5 shrink-0" />
        <div className="text-xs text-slate-700 leading-relaxed">
          <span className="font-bold text-[#0F1D3A]">الرقابة الثنائية وعزل الأثر الضريبي (Dual Control & Tax Isolation): </span>
          شطب الديون والتسويات التجارية لا يُنشئ تخفيضاً ضريبياً تلقائياً ما لم يُوثَّق بأساس ضريبي صريح. كما تتطلب الموافقات شخصاً مختلفاً عن منشئ الطلب (مع السماح باستثناء المالك الوحيد الموثَّق فقط).
        </div>
      </div>

      {feedback && (
        <FeedbackBanner
          tone={feedback.tone}
          message={feedback.message}
          onClose={() => setFeedback(null)}
        />
      )}

      {/* Section 1: Commercial Adjustments & Debt Write-Offs */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
            <Scale className="w-4 h-4 text-[#6E1423]" />
            <span>التسويات التجارية وشطب الديون ({commercialAdjustments.length})</span>
          </h3>
          <button
            type="button"
            onClick={() => {
              setAdjPartyId(customers[0]?.id ?? '');
              setAdjPartyType('CUSTOMER');
              setAdjInvoiceId('');
              setAdjAmount('');
              setAdjHasTaxBasis(false);
              setAdjTaxBasisNote('');
              setAdjOutputTaxDelta('0');
              setAdjReason('');
              setIsAdjModalOpen(true);
            }}
            disabled={!capabilities.canRequestCommercialAdjustment}
            data-testid="request-commercial-adjustment-btn"
            className="px-3.5 py-2 rounded-xl bg-[#0F1D3A] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
          >
            <Plus className="w-4 h-4" />
            <span>طلب تسوية تجارية / شطب دين</span>
          </button>
        </div>

        {commercialAdjustments.length === 0 ? (
          <EmptyState
            title="لا توجد طلبات تسوية تجارية أو شطب ديون"
            description="يمكن إنشاء تسويات الفروقات البنكية أو شطب الديون المعدومة ورفعها للاعتماد بالرقابة الثنائية."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2.5 px-3">المرجع والتاريخ</th>
                  <th className="py-2.5 px-3">التصنيف والطرف</th>
                  <th className="py-2.5 px-3">المبلغ</th>
                  <th className="py-2.5 px-3">الأثر الضريبي</th>
                  <th className="py-2.5 px-3">الرقابة الثنائية والحالة</th>
                  <th className="py-2.5 px-3 text-left">إجراء الاعتماد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commercialAdjustments.map((adj) => (
                  <tr key={adj.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-mono font-bold text-[#0F1D3A]">{adj.referenceNumber}</div>
                      <div className="font-mono text-[11px] text-slate-500">{formatDate(adj.effectiveDate)}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-bold text-slate-800">{ADJ_CATEGORY_LABELS[adj.adjustmentCategory]}</div>
                      <div className="text-[11px] text-slate-600">
                        {adj.partyName} {adj.invoiceNumber ? `(${adj.invoiceNumber})` : ''}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono font-bold tabular-nums text-[#6E1423]">
                      {formatMoney(adj.amount, adj.currency)}
                    </td>
                    <td className="py-2.5 px-3 align-top text-[11px]">
                      {adj.hasExplicitTaxBasis ? (
                        <div className="text-emerald-800 font-semibold">
                          أساس ضريبي صريح: {formatMoney(adj.taxDelta, adj.currency)}
                        </div>
                      ) : (
                        <div className="text-slate-600">معزول عن الضريبة (0.00 {adj.currency})</div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 align-top text-[11px]">
                      <div className="font-bold text-slate-800">{adj.approvalStatus}</div>
                      <div className="text-slate-500">مقدّم الطلب: {adj.requestedBy}</div>
                      {adj.approvedBy && <div className="text-[#0D684E]">المعتمد: {adj.approvedBy}</div>}
                    </td>
                    <td className="py-2.5 px-3 align-top text-left">
                      {adj.approvalStatus === 'PENDING_APPROVAL' && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionTarget({ kind: 'ADJUSTMENT', record: adj, decision: 'APPROVE' });
                              setDecisionReason('');
                              setSingleOwnerException(adj.requestedByUserId === capabilities.activeUserId);
                              setSingleOwnerReason('');
                            }}
                            disabled={!capabilities.canApproveDebtWriteOff}
                            className="px-2.5 py-1 rounded-lg bg-[#0D684E] text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                          >
                            اعتماد
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionTarget({ kind: 'ADJUSTMENT', record: adj, decision: 'REJECT' });
                              setDecisionReason('');
                              setSingleOwnerException(false);
                              setSingleOwnerReason('');
                            }}
                            disabled={!capabilities.canApproveDebtWriteOff}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-800 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                          >
                            رفض
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Section 2: Client/Supplier Relationships & Offsets */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#0D684E]" />
              <span>علاقات ومقاصات العميل/المورد (Client/Supplier Offsets)</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              العلاقات المعتمدة: {relationships.filter((r) => r.relationshipStatus === 'APPROVED').length} | عمليات المقاصة: {offsets.length}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setRelCustomerId(customers[0]?.id ?? '');
                setRelSupplierId(suppliers[0]?.id ?? '');
                setRelStatus('APPROVED');
                setRelAgreementRef('');
                setRelNotes('');
                setIsRelModalOpen(true);
              }}
              disabled={!capabilities.canManagePartyRelationships}
              data-testid="upsert-party-relationship-btn"
              className="px-3 py-2 rounded-xl border border-[#0F1D3A] text-[#0F1D3A] text-xs font-bold cursor-pointer disabled:opacity-40"
            >
              توثيق علاقة مقاصة
            </button>
            <button
              type="button"
              onClick={() => {
                const approvedRel = relationships.find((r) => r.relationshipStatus === 'APPROVED');
                setOffCustomerId(approvedRel?.customerId ?? customers[0]?.id ?? '');
                setOffSupplierId(approvedRel?.supplierId ?? suppliers[0]?.id ?? '');
                setOffCurrency('SAR');
                setOffDate(getCurrentLocalIsoDate());
                setOffAmount('');
                setOffCustInvoiceId('');
                setOffSupInvoiceId('');
                setOffReason('');
                setIsOffsetModalOpen(true);
              }}
              disabled={!capabilities.canRequestPartyOffset}
              data-testid="request-party-offset-btn"
              className="px-3.5 py-2 rounded-xl bg-[#0D684E] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <Plus className="w-4 h-4" />
              <span>طلب مقاصة عميل/مورد</span>
            </button>
          </div>
        </div>

        {/* Approved Relationships Strip */}
        {relationships.length > 0 && (
          <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap gap-2 text-[11px]">
            {relationships.map((rel) => (
              <div
                key={rel.id}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700"
              >
                <span className="font-bold text-[#0F1D3A]">{rel.customerName}</span> ⇄{' '}
                <span className="font-bold text-[#6E1423]">{rel.supplierName}</span> —{' '}
                <span className="font-mono">{rel.agreementReference}</span> ({rel.relationshipStatus})
              </div>
            ))}
          </div>
        )}

        {offsets.length === 0 ? (
          <EmptyState
            title="لا توجد عمليات مقاصة بين عميل ومورد"
            description="يجب توثيق العلاقة التجارية المعتمدة أولاً ثم طلب المقاصة بنفس العملة وضمن حدود الذمم والفواتير."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold">
                  <th className="py-2.5 px-3">رقم المقاصة والتاريخ</th>
                  <th className="py-2.5 px-3">العميل ⇄ المورد</th>
                  <th className="py-2.5 px-3">المبلغ والعملة</th>
                  <th className="py-2.5 px-3">الحالة والاعتماد</th>
                  <th className="py-2.5 px-3 text-left">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {offsets.map((off) => (
                  <tr key={off.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-mono font-bold text-[#0F1D3A]">{off.offsetNumber}</div>
                      <div className="font-mono text-[11px] text-slate-500">{formatDate(off.offsetDate)}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top">
                      <div className="font-bold text-slate-800">{off.customerName}</div>
                      <div className="text-[11px] text-slate-600">⇄ {off.supplierName}</div>
                    </td>
                    <td className="py-2.5 px-3 align-top font-mono font-bold tabular-nums text-[#0F1D3A]">
                      {formatMoney(off.amount, off.currency)}
                    </td>
                    <td className="py-2.5 px-3 align-top text-[11px]">
                      <div className="font-bold text-slate-800">{off.status}</div>
                      <div className="text-slate-500">الطلب: {off.requestedBy}</div>
                      {off.approvedBy && <div className="text-[#0D684E]">الاعتماد: {off.approvedBy}</div>}
                    </td>
                    <td className="py-2.5 px-3 align-top text-left">
                      {off.status === 'PENDING_APPROVAL' && (
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionTarget({ kind: 'OFFSET', record: off, decision: 'APPROVE' });
                              setDecisionReason('');
                              setSingleOwnerException(off.requestedByUserId === capabilities.activeUserId);
                              setSingleOwnerReason('');
                            }}
                            disabled={!capabilities.canApprovePartyOffset}
                            className="px-2.5 py-1 rounded-lg bg-[#0D684E] text-white text-[11px] font-bold cursor-pointer disabled:opacity-40"
                          >
                            اعتماد
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setDecisionTarget({ kind: 'OFFSET', record: off, decision: 'REJECT' });
                              setDecisionReason('');
                              setSingleOwnerException(false);
                              setSingleOwnerReason('');
                            }}
                            disabled={!capabilities.canApprovePartyOffset}
                            className="px-2.5 py-1 rounded-lg border border-rose-200 text-rose-800 text-[11px] font-bold cursor-pointer disabled:opacity-40"
                          >
                            رفض
                          </button>
                        </div>
                      )}
                      {off.status === 'POSTED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setReverseOffsetTarget(off);
                            setReverseOffsetReason('');
                          }}
                          disabled={!capabilities.canApprovePartyOffset}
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

      {/* Commercial Adjustment Modal */}
      <UnifiedModal
        open={isAdjModalOpen}
        onClose={() => !isSavingAdj && setIsAdjModalOpen(false)}
        title="طلب تسوية تجارية أو شطب دين"
        maxWidth="lg"
      >
        <form onSubmit={handleAdjSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">تصنيف التسوية</label>
              <select
                value={adjCategory}
                onChange={(e) => setAdjCategory(e.target.value as CommercialAdjustmentCategory)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                {Object.entries(ADJ_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>{label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">نوع الطرف</label>
              <select
                value={adjPartyType}
                onChange={(e) => {
                  const pt = e.target.value as InvoicePartyType;
                  setAdjPartyType(pt);
                  setAdjPartyId(pt === 'CUSTOMER' ? customers[0]?.id ?? '' : suppliers[0]?.id ?? '');
                  setAdjInvoiceId('');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="CUSTOMER">عميل</option>
                <option value="SUPPLIER">مورد</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الطرف *</label>
              <select
                value={adjPartyId}
                onChange={(e) => {
                  setAdjPartyId(e.target.value);
                  setAdjInvoiceId('');
                }}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                {(adjPartyType === 'CUSTOMER' ? customers : suppliers).map((p) => (
                  <option key={p.id} value={p.id}>{'fullName' in p ? (p.fullName || p.tradeName) : p.tradeName}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">العملة</label>
              <select
                value={adjCurrency}
                onChange={(e) => setAdjCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono"
              >
                <option value="SAR">SAR</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">الفاتورة (اختياري)</label>
              <select
                value={adjInvoiceId}
                onChange={(e) => setAdjInvoiceId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="">بدون ربط بفاتورة محددة</option>
                {partyInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} ({formatMoney(inv.outstandingBalance, inv.currency)})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">المبلغ *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={adjAmount}
                onChange={(e) => setAdjAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">التاريخ</label>
              <input
                type="date"
                value={adjDate}
                onChange={(e) => setAdjDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
            <label className="flex items-center gap-2 font-bold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={adjHasTaxBasis}
                onChange={(e) => setAdjHasTaxBasis(e.target.checked)}
              />
              <span>يوجد أساس ضريبي موثَّق لهذه التسوية (غير معزولة عن الضريبة)</span>
            </label>
            {adjHasTaxBasis && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">المرجع / الأساس النظامي الموثق *</label>
                  <input
                    type="text"
                    value={adjTaxBasisNote}
                    onChange={(e) => setAdjTaxBasisNote(e.target.value)}
                    required
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">أثر ضريبة المخرجات (Delta)</label>
                  <input
                    type="number"
                    step="0.01"
                    value={adjOutputTaxDelta}
                    onChange={(e) => setAdjOutputTaxDelta(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">السبب الموثّق *</label>
            <input
              type="text"
              value={adjReason}
              onChange={(e) => setAdjReason(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsAdjModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
              إلغاء
            </button>
            <button type="submit" disabled={isSavingAdj} className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold cursor-pointer disabled:opacity-50">
              {isSavingAdj ? 'جاري التقديم...' : 'تقديم للاعتماد (رقابة ثنائية)'}
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Dual Control Approve / Reject Modal */}
      <UnifiedModal
        open={Boolean(decisionTarget)}
        onClose={() => !isProcessingDecision && setDecisionTarget(null)}
        title={decisionTarget?.decision === 'APPROVE' ? 'اعتماد بالرقابة الثنائية' : 'رفض الطلب'}
        maxWidth="md"
      >
        {decisionTarget && (
          <form onSubmit={handleDecisionSubmit} className="space-y-4 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1">
              <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#0D684E]" />
                <span>التحقق من فصل المهام (Dual Control)</span>
              </div>
              <div className="text-slate-600">
                منشئ الطلب: <span className="font-bold">{decisionTarget.record.requestedBy}</span> | المعتمد الحالي:{' '}
                <span className="font-bold">{capabilities.activeUserName}</span>
              </div>
            </div>

            {decisionTarget.decision === 'APPROVE' &&
              decisionTarget.record.requestedByUserId === capabilities.activeUserId && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
                  <label className="flex items-center gap-2 font-bold text-amber-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={singleOwnerException}
                      onChange={(e) => setSingleOwnerException(e.target.checked)}
                    />
                    <span>تفعيل استثناء المالك الوحيد (عند عدم وجود مستخدم معتمد آخر فقط)</span>
                  </label>
                  {singleOwnerException && (
                    <input
                      type="text"
                      value={singleOwnerReason}
                      onChange={(e) => setSingleOwnerReason(e.target.value)}
                      placeholder="سبب موثق لاستخدام استثناء المالك الوحيد *"
                      required
                      className="w-full px-3 py-2 border border-amber-300 rounded-xl bg-white"
                    />
                  )}
                </div>
              )}

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {decisionTarget.decision === 'REJECT' ? 'سبب الرفض *' : 'ملاحظات الاعتماد'}
              </label>
              <input
                type="text"
                value={decisionReason}
                onChange={(e) => setDecisionReason(e.target.value)}
                required={decisionTarget.decision === 'REJECT'}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setDecisionTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
                إلغاء
              </button>
              <button
                type="submit"
                disabled={isProcessingDecision}
                className={`px-4 py-2 rounded-xl text-white font-bold flex items-center gap-1 cursor-pointer disabled:opacity-50 ${
                  decisionTarget.decision === 'APPROVE' ? 'bg-[#0D684E]' : 'bg-rose-700'
                }`}
              >
                {decisionTarget.decision === 'APPROVE' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                <span>{decisionTarget.decision === 'APPROVE' ? 'اعتماد وترحيل' : 'تأكيد الرفض'}</span>
              </button>
            </div>
          </form>
        )}
      </UnifiedModal>

      {/* Upsert Party Relationship Modal */}
      <UnifiedModal
        open={isRelModalOpen}
        onClose={() => !isSavingRel && setIsRelModalOpen(false)}
        title="توثيق واعتماد علاقة مقاصة بين عميل ومورد"
        maxWidth="md"
      >
        <form onSubmit={handleRelSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">العميل *</label>
              <select
                value={relCustomerId}
                onChange={(e) => setRelCustomerId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullName || c.tradeName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">المورد *</label>
              <select
                value={relSupplierId}
                onChange={(e) => setRelSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.tradeName}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">الحالة</label>
              <select
                value={relStatus}
                onChange={(e) => setRelStatus(e.target.value as 'APPROVED' | 'SUSPENDED')}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="APPROVED">معتمدة للمقاصة</option>
                <option value="SUSPENDED">موقوفة</option>
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">مرجع الاتفاقية الخطية *</label>
              <input
                type="text"
                value={relAgreementRef}
                onChange={(e) => setRelAgreementRef(e.target.value)}
                placeholder="مثال: AGR-OFFSET-2026-01"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">ملاحظات</label>
            <input
              type="text"
              value={relNotes}
              onChange={(e) => setRelNotes(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsRelModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
              إلغاء
            </button>
            <button type="submit" disabled={isSavingRel} className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white font-bold cursor-pointer disabled:opacity-50">
              {isSavingRel ? 'جاري الحفظ...' : 'حفظ العلاقة'}
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Request Offset Modal */}
      <UnifiedModal
        open={isOffsetModalOpen}
        onClose={() => !isSavingOffset && setIsOffsetModalOpen(false)}
        title="طلب مقاصة عميل/مورد بنفس العملة"
        maxWidth="lg"
      >
        <form onSubmit={handleOffsetSubmit} className="space-y-4 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">العميل *</label>
              <select
                value={offCustomerId}
                onChange={(e) => setOffCustomerId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>{c.fullName || c.tradeName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">المورد *</label>
              <select
                value={offSupplierId}
                onChange={(e) => setOffSupplierId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                required
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.tradeName}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">العملة</label>
              <select
                value={offCurrency}
                onChange={(e) => setOffCurrency(e.target.value as CurrencyCode)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white font-mono"
              >
                <option value="SAR">SAR</option>
                <option value="MAD">MAD</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">تاريخ المقاصة</label>
              <input
                type="date"
                value={offDate}
                onChange={(e) => setOffDate(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">مبلغ المقاصة *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                value={offAmount}
                onChange={(e) => setOffAmount(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl font-mono"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-bold text-slate-700 mb-1">فاتورة العميل (اختياري)</label>
              <select
                value={offCustInvoiceId}
                onChange={(e) => setOffCustInvoiceId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="">مقاصة على مستوى الرصيد العام للعميل</option>
                {offsetCustomerInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} — متبقي: {formatMoney(inv.outstandingBalance, inv.currency)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-700 mb-1">فاتورة المورد (اختياري)</label>
              <select
                value={offSupInvoiceId}
                onChange={(e) => setOffSupInvoiceId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
              >
                <option value="">مقاصة على مستوى الرصيد العام للمورد</option>
                {offsetSupplierInvoices.map((inv) => (
                  <option key={inv.id} value={inv.id}>
                    {inv.invoiceNumber} — متبقي: {formatMoney(inv.outstandingBalance, inv.currency)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block font-bold text-slate-700 mb-1">سبب المقاصة *</label>
            <input
              type="text"
              value={offReason}
              onChange={(e) => setOffReason(e.target.value)}
              required
              className="w-full px-3 py-2 border border-slate-200 rounded-xl"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button type="button" onClick={() => setIsOffsetModalOpen(false)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
              إلغاء
            </button>
            <button type="submit" disabled={isSavingOffset} className="px-4 py-2 rounded-xl bg-[#0D684E] text-white font-bold cursor-pointer disabled:opacity-50">
              {isSavingOffset ? 'جاري التقديم...' : 'تقديم طلب المقاصة'}
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* Reverse Offset Modal */}
      <UnifiedModal
        open={Boolean(reverseOffsetTarget)}
        onClose={() => !isReversingOffset && setReverseOffsetTarget(null)}
        title="عكس عملية مقاصة"
        maxWidth="md"
      >
        {reverseOffsetTarget && (
          <form onSubmit={handleReverseOffsetSubmit} className="space-y-4 text-xs">
            <p className="text-slate-700">
              عكس المقاصة رقم <span className="font-mono font-bold">{reverseOffsetTarget.offsetNumber}</span> بمبلغ{' '}
              <span className="font-mono font-bold">{formatMoney(reverseOffsetTarget.amount, reverseOffsetTarget.currency)}</span>.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">سبب العكس الإلزامي *</label>
              <input
                type="text"
                value={reverseOffsetReason}
                onChange={(e) => setReverseOffsetReason(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button type="button" onClick={() => setReverseOffsetTarget(null)} className="px-4 py-2 rounded-xl border border-slate-200 font-bold cursor-pointer">
                إلغاء
              </button>
              <button type="submit" disabled={isReversingOffset} className="px-4 py-2 rounded-xl bg-rose-700 text-white font-bold cursor-pointer disabled:opacity-50">
                تأكيد العكس
              </button>
            </div>
          </form>
        )}
      </UnifiedModal>
    </div>
  );
};
