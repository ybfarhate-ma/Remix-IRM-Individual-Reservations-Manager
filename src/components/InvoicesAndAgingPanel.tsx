import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  Eye,
  FileCheck,
  FilePlus,
  FileText,
  Filter,
  Layers,
  Plus,
  Printer,
  RotateCcw,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  AgingBucketKey,
  CurrencyCode,
  CustomerInvoice,
  InvoiceAdjustmentRecord,
  InvoiceAllocationItemInput,
  InvoiceLineItemInput,
  InvoicePartyType,
  InvoicePaymentTermCode,
  InvoiceStatus,
  PaymentMethod,
  SupplierInvoice,
  TransactionResult,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  buildInvoiceLineItemsFromReservationsPure,
  calculateInvoicePreviewTotalsPure,
  classifyAgingBucketPure,
  computeInvoiceDueDatePure,
  deriveInvoiceStatusPure,
  getAgingBucketLabelAr,
  getInvoiceStatusLabelAr,
  getPaymentAvailableUnallocatedAmountPure,
  getPaymentTermLabelAr,
} from '../services/irmEngine';
import { formatDate, formatMoney, fromCents, getCurrentLocalIsoDate, toCents } from '../utils/formatDate';
import { UnifiedModal } from '../utils/irmUiHelpers';
import type { PrintableDocumentPayload, PrintableTaxBreakdownLine } from './PrintableDocumentModal';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';
import { RecordArchiveActionButton } from './ArchiveCenterView';

export type InvoicesSubTab =
  | 'CUSTOMER_INVOICES'
  | 'SUPPLIER_INVOICES'
  | 'PAYMENT_ALLOCATION'
  | 'AR_AGING'
  | 'AP_AGING';

interface InvoicesAndAgingPanelProps {
  snapshot: IrmDatabaseSnapshot;
  initialSubTab?: InvoicesSubTab;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
}

const PAYMENT_TERMS_LIST: InvoicePaymentTermCode[] = [
  'IMMEDIATE',
  'NET_7',
  'NET_15',
  'NET_30',
  'NET_45',
  'NET_60',
  'CUSTOM',
];

const AGING_BUCKET_ORDER: AgingBucketKey[] = [
  'NOT_DUE',
  'DAYS_1_30',
  'DAYS_31_60',
  'DAYS_61_90',
  'OVER_90_DAYS',
];

export const InvoicesAndAgingPanel: React.FC<InvoicesAndAgingPanelProps> = ({
  snapshot,
  initialSubTab = 'CUSTOMER_INVOICES',
  onOpenPrintModal,
}) => {
  const [subTab, setSubTab] = useState<InvoicesSubTab>(initialSubTab);
  const [feedbackBanner, setFeedbackBanner] = useState<TransactionResult<unknown> | null>(null);

  // Filters for Customer / Supplier Invoices
  const [invCurrencyFilter, setInvCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');
  const [invStatusFilter, setInvStatusFilter] = useState<'ALL' | InvoiceStatus>('ALL');
  const [invPartyFilter, setInvPartyFilter] = useState<string>('ALL');
  const [referenceDateIso, setReferenceDateIso] = useState<string>(() => getCurrentLocalIsoDate());

  // Aging Filters
  const [agingCurrencyFilter, setAgingCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');
  const [agingPartyFilter, setAgingPartyFilter] = useState<string>('ALL');
  const [agingBucketFilter, setAgingBucketFilter] = useState<'ALL' | AgingBucketKey>('ALL');
  const [agingOnlyOverdue, setAgingOnlyOverdue] = useState<boolean>(false);

  // Create / Edit Invoice Modal State
  const [showCreateModal, setShowCreateModal] = useState<boolean>(false);
  const [editingDraftInvoice, setEditingDraftInvoice] = useState<
    CustomerInvoice | SupplierInvoice | null
  >(null);
  const [formPartyType, setFormPartyType] = useState<InvoicePartyType>('CUSTOMER');
  const [formPartyId, setFormPartyId] = useState<string>(snapshot.customers[0]?.id ?? '');
  const [formSupplierRef, setFormSupplierRef] = useState<string>('SUP-INV-2026-900');
  const [formCurrency, setFormCurrency] = useState<CurrencyCode>('SAR');
  const [formIssueDate, setFormIssueDate] = useState<string>(() => getCurrentLocalIsoDate());
  const [formTermCode, setFormTermCode] = useState<InvoicePaymentTermCode>('NET_15');
  const [formCustomDueDate, setFormCustomDueDate] = useState<string>(() => getCurrentLocalIsoDate());
  const [formSelectedResIds, setFormSelectedResIds] = useState<string[]>([]);
  const [formCustomLineItems, setFormCustomLineItems] = useState<InvoiceLineItemInput[]>([]);
  const [formUseCustomLines, setFormUseCustomLines] = useState<boolean>(false);
  const [formNotes, setFormNotes] = useState<string>('');
  const [formIssueImmediately, setFormIssueImmediately] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);

  // Inspected Invoice Drawer / Modal
  const [inspectedInvoice, setInspectedInvoice] = useState<
    CustomerInvoice | SupplierInvoice | null
  >(null);

  // Due Date Update Modal
  const [dueDateTarget, setDueDateTarget] = useState<CustomerInvoice | SupplierInvoice | null>(
    null
  );
  const [dueDateTermCode, setDueDateTermCode] = useState<InvoicePaymentTermCode>('NET_30');
  const [dueDateCustom, setDueDateCustom] = useState<string>('');
  const [dueDateReason, setDueDateReason] = useState<string>(
    'تمديد مهلة السداد بموجب اتفاق تجاري موثق'
  );

  // Void Invoice Modal
  const [voidTarget, setVoidTarget] = useState<CustomerInvoice | SupplierInvoice | null>(null);
  const [voidReason, setVoidReason] = useState<string>(
    'إلغاء فاتورة لإعادة إصدارها ببنود مصححة وموثقة'
  );

  // Credit Note / Adjustment Modal
  const [creditNoteTarget, setCreditNoteTarget] = useState<
    CustomerInvoice | SupplierInvoice | null
  >(null);
  const [creditNoteAmount, setCreditNoteAmount] = useState<number>(500);
  const [creditNoteDirection, setCreditNoteDirection] = useState<'REDUCE_TOTAL' | 'INCREASE_TOTAL'>(
    'REDUCE_TOTAL'
  );
  const [creditNoteBreakdownMode, setCreditNoteBreakdownMode] = useState<'PROPORTIONAL' | 'EXPLICIT'>(
    'PROPORTIONAL'
  );
  const [creditNoteExplicitNet, setCreditNoteExplicitNet] = useState<number>(500);
  const [creditNoteExplicitTax, setCreditNoteExplicitTax] = useState<number>(0);
  const [creditNoteExplicitPassThrough, setCreditNoteExplicitPassThrough] = useState<number>(0);
  const [creditNoteReason, setCreditNoteReason] = useState<string>(
    'إشعار دائن تسوية تجارية موثقة على الفاتورة'
  );

  // Payment Allocation State (Existing Payment or New Payment)
  const [allocMode, setAllocMode] = useState<'EXISTING_PAYMENT' | 'NEW_PAYMENT'>('EXISTING_PAYMENT');
  const [allocPartyType, setAllocPartyType] = useState<InvoicePartyType>('CUSTOMER');
  const [allocPartyId, setAllocPartyId] = useState<string>(snapshot.customers[0]?.id ?? '');
  const [allocCurrency, setAllocCurrency] = useState<CurrencyCode>('SAR');
  const [allocSelectedPaymentId, setAllocSelectedPaymentId] = useState<string>('');
  const [allocNewAmount, setAllocNewAmount] = useState<number>(4000);
  const [allocNewMethod, setAllocNewMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [allocNewAccountId, setAllocNewAccountId] = useState<string>('ACC-BANK-SAR');
  const [allocNotes, setAllocNotes] = useState<string>('');
  const [allocAmountsMap, setAllocAmountsMap] = useState<Record<string, number>>({});

  // Allocation Reversal Modal
  const [reverseAllocId, setReverseAllocId] = useState<string | null>(null);
  const [reverseAllocReason, setReverseAllocReason] = useState<string>(
    'فك تخصيص الدفعة لإعادة توزيعها على فاتورة أخرى'
  );

  const customerInvoices = snapshot.customerInvoices ?? [];
  const supplierInvoices = snapshot.supplierInvoices ?? [];
  const invoiceAllocations = snapshot.invoicePaymentAllocations ?? [];

  // Computed Due Date in Create/Edit Form
  const computedFormDueDate = useMemo(() => {
    return computeInvoiceDueDatePure({
      issueDate: formIssueDate,
      paymentTermCode: formTermCode,
      customDueDate: formCustomDueDate,
    });
  }, [formIssueDate, formTermCode, formCustomDueDate]);

  // Eligible uninvoiced reservations for the selected party & currency in Create Invoice modal
  const eligibleReservationsForCreate = useMemo(() => {
    const activeIds = new Set<string>();
    if (formPartyType === 'CUSTOMER') {
      for (const inv of customerInvoices) {
        if (inv.status !== 'VOID' && inv.id !== editingDraftInvoice?.id) {
          inv.linkedReservationIds.forEach((id) => activeIds.add(id));
        }
      }
      return snapshot.reservations.filter(
        (r) =>
          r.customerId === formPartyId &&
          r.currency === formCurrency &&
          !activeIds.has(r.id)
      );
    } else {
      for (const sinv of supplierInvoices) {
        if (sinv.status !== 'VOID' && sinv.id !== editingDraftInvoice?.id) {
          sinv.linkedReservationIds.forEach((id) => activeIds.add(id));
        }
      }
      return snapshot.reservations.filter(
        (r) =>
          r.supplierId === formPartyId &&
          r.currency === formCurrency &&
          !activeIds.has(r.id)
      );
    }
  }, [
    formPartyType,
    formPartyId,
    formCurrency,
    customerInvoices,
    supplierInvoices,
    snapshot.reservations,
    editingDraftInvoice,
  ]);

  // Preview line items for Create Invoice modal
  const previewLineItems = useMemo(() => {
    if (formUseCustomLines) {
      return formCustomLineItems;
    }
    const chosenRes = snapshot.reservations.filter((r) => formSelectedResIds.includes(r.id));
    return buildInvoiceLineItemsFromReservationsPure({
      partyType: formPartyType,
      reservations: chosenRes,
      hotels: snapshot.hotels,
    });
  }, [
    formUseCustomLines,
    formCustomLineItems,
    formSelectedResIds,
    formPartyType,
    snapshot.reservations,
    snapshot.hotels,
  ]);

  const previewTotalAmount = useMemo(() => {
    return calculateInvoicePreviewTotalsPure(previewLineItems).totalAmount;
  }, [previewLineItems]);

  // Filtered Customer Invoices
  const filteredCustomerInvoices = useMemo(() => {
    return customerInvoices.filter((inv) => {
      if (invCurrencyFilter !== 'ALL' && inv.currency !== invCurrencyFilter) return false;
      if (invPartyFilter !== 'ALL' && inv.customerId !== invPartyFilter) return false;
      const derived = deriveInvoiceStatusPure({
        currentStatus: inv.status,
        totalAmount: inv.totalAmount,
        paidAmount: inv.paidAmount,
        dueDate: inv.dueDate,
        referenceDateIso,
      });
      if (invStatusFilter !== 'ALL') {
        if (invStatusFilter === 'OVERDUE') {
          if (!derived.isOverdue || derived.outstandingBalance <= 0) return false;
        } else if (derived.status !== invStatusFilter) {
          return false;
        }
      }
      return true;
    });
  }, [customerInvoices, invCurrencyFilter, invPartyFilter, invStatusFilter, referenceDateIso]);

  // Filtered Supplier Invoices
  const filteredSupplierInvoices = useMemo(() => {
    return supplierInvoices.filter((sinv) => {
      if (invCurrencyFilter !== 'ALL' && sinv.currency !== invCurrencyFilter) return false;
      if (invPartyFilter !== 'ALL' && sinv.supplierId !== invPartyFilter) return false;
      const derived = deriveInvoiceStatusPure({
        currentStatus: sinv.status,
        totalAmount: sinv.totalAmount,
        paidAmount: sinv.paidAmount,
        dueDate: sinv.dueDate,
        referenceDateIso,
      });
      if (invStatusFilter !== 'ALL') {
        if (invStatusFilter === 'OVERDUE') {
          if (!derived.isOverdue || derived.outstandingBalance <= 0) return false;
        } else if (derived.status !== invStatusFilter) {
          return false;
        }
      }
      return true;
    });
  }, [supplierInvoices, invCurrencyFilter, invPartyFilter, invStatusFilter, referenceDateIso]);

  // AR & AP Aging Reports via RBAC-gated repository methods
  const arAgingResult = useMemo(() => {
    return irmRepository.getCustomerAgingReport({
      referenceDateIso,
      partyId: agingPartyFilter,
      currency: agingCurrencyFilter,
      agingBucket: agingBucketFilter,
      onlyOverdue: agingOnlyOverdue,
    });
  }, [
    snapshot.customerInvoices,
    snapshot.activeUserId,
    referenceDateIso,
    agingPartyFilter,
    agingCurrencyFilter,
    agingBucketFilter,
    agingOnlyOverdue,
  ]);

  const apAgingResult = useMemo(() => {
    return irmRepository.getSupplierAgingReport({
      referenceDateIso,
      partyId: agingPartyFilter,
      currency: agingCurrencyFilter,
      agingBucket: agingBucketFilter,
      onlyOverdue: agingOnlyOverdue,
    });
  }, [
    snapshot.supplierInvoices,
    snapshot.activeUserId,
    referenceDateIso,
    agingPartyFilter,
    agingCurrencyFilter,
    agingBucketFilter,
    agingOnlyOverdue,
  ]);

  // Eligible payments with unallocated balance for Payment Allocation tab
  const eligiblePaymentsForAlloc = useMemo(() => {
    return snapshot.payments
      .filter(
        (p) =>
          p.partyType === allocPartyType &&
          p.partyId === allocPartyId &&
          p.currency === allocCurrency &&
          p.status !== 'VOIDED' &&
          p.status !== 'REFUNDED'
      )
      .map((payment) => ({
        payment,
        availability: getPaymentAvailableUnallocatedAmountPure({
          payment,
          invoicePaymentAllocations: invoiceAllocations,
        }),
      }))
      .filter((item) => item.availability.availableToAllocateAmount > 0);
  }, [snapshot.payments, allocPartyType, allocPartyId, allocCurrency, invoiceAllocations]);

  // Open invoices for the selected party & currency in Payment Allocation tab
  const openInvoicesForAlloc = useMemo(() => {
    const list: Array<CustomerInvoice | SupplierInvoice> =
      allocPartyType === 'CUSTOMER'
        ? customerInvoices.filter((i) => i.customerId === allocPartyId && i.currency === allocCurrency)
        : supplierInvoices.filter((i) => i.supplierId === allocPartyId && i.currency === allocCurrency);

    return list.filter(
      (inv) =>
        inv.status !== 'DRAFT' &&
        inv.status !== 'VOID' &&
        toCents(inv.outstandingBalance) > 0
    );
  }, [allocPartyType, allocPartyId, allocCurrency, customerInvoices, supplierInvoices]);

  const selectedExistingPaymentInfo = useMemo(() => {
    return (
      eligiblePaymentsForAlloc.find((item) => item.payment.id === allocSelectedPaymentId) ??
      eligiblePaymentsForAlloc[0] ??
      null
    );
  }, [eligiblePaymentsForAlloc, allocSelectedPaymentId]);

  const availablePoolForAllocation = useMemo(() => {
    if (allocMode === 'EXISTING_PAYMENT') {
      return selectedExistingPaymentInfo?.availability.availableToAllocateAmount ?? 0;
    }
    return Math.max(0, Number(allocNewAmount) || 0);
  }, [allocMode, selectedExistingPaymentInfo, allocNewAmount]);

  const totalRequestedAllocation = useMemo(() => {
    let sumCents = 0;
    for (const inv of openInvoicesForAlloc) {
      const val = Number(allocAmountsMap[inv.id] || 0);
      if (Number.isFinite(val) && val > 0) {
        sumCents += toCents(val);
      }
    }
    return fromCents(sumCents);
  }, [openInvoicesForAlloc, allocAmountsMap]);

  const openCreateInvoiceModal = (partyType: InvoicePartyType) => {
    setEditingDraftInvoice(null);
    setFormPartyType(partyType);
    const defaultPartyId =
      partyType === 'CUSTOMER'
        ? (snapshot.customers.find((c) => c.id === 'CUST-IND-02')?.id ?? snapshot.customers[0]?.id ?? '')
        : (snapshot.suppliers[0]?.id ?? '');
    setFormPartyId(defaultPartyId);
    const defaultCurr: CurrencyCode =
      partyType === 'CUSTOMER'
        ? (snapshot.customers.find((c) => c.id === defaultPartyId)?.preferredCurrency ?? 'SAR')
        : (snapshot.suppliers.find((s) => s.id === defaultPartyId)?.defaultCurrency ?? 'SAR');
    setFormCurrency(defaultCurr);
    setFormIssueDate(getCurrentLocalIsoDate());
    setFormTermCode('NET_15');
    setFormCustomDueDate(getCurrentLocalIsoDate());
    setFormSupplierRef(`SUP-INV-${Date.now().toString().slice(-4)}`);

    // Pre-select first uninvoiced reservation for this party if available
    const activeIds = new Set<string>();
    const sourceInvs = partyType === 'CUSTOMER' ? customerInvoices : supplierInvoices;
    for (const inv of sourceInvs) {
      if (inv.status !== 'VOID') inv.linkedReservationIds.forEach((id) => activeIds.add(id));
    }
    const matchingRes = snapshot.reservations.filter(
      (r) =>
        (partyType === 'CUSTOMER' ? r.customerId === defaultPartyId : r.supplierId === defaultPartyId) &&
        r.currency === defaultCurr &&
        !activeIds.has(r.id)
    );
    setFormSelectedResIds(matchingRes.length > 0 ? [matchingRes[0].id] : []);
    setFormUseCustomLines(matchingRes.length === 0);
    setFormCustomLineItems([
      {
        description:
          partyType === 'CUSTOMER'
            ? 'خدمات إقامة وحجوزات فندقية موثقة'
            : 'توريد غرف وإقامة فندقية بموجب العقد',
        quantity: 1,
        unitPrice: 1500,
        taxAmount: 0,
        discountAmount: 0,
      },
    ]);
    setFormNotes('');
    setFormIssueImmediately(true);
    setFormError(null);
    setShowCreateModal(true);
  };

  const openEditDraftInvoiceModal = (inv: CustomerInvoice | SupplierInvoice) => {
    setEditingDraftInvoice(inv);
    setFormPartyType(inv.partyType);
    setFormPartyId(
      inv.partyType === 'CUSTOMER'
        ? (inv as CustomerInvoice).customerId
        : (inv as SupplierInvoice).supplierId
    );
    setFormSupplierRef(
      inv.partyType === 'SUPPLIER' ? ((inv as SupplierInvoice).supplierReferenceNumber ?? '') : ''
    );
    setFormCurrency(inv.currency);
    setFormIssueDate(inv.issueDate);
    setFormTermCode(inv.paymentTermCode);
    setFormCustomDueDate(inv.dueDate);
    setFormSelectedResIds([...inv.linkedReservationIds]);
    setFormUseCustomLines(true);
    setFormCustomLineItems(
      inv.lineItems.map((li) => ({
        id: li.id,
        reservationId: li.reservationId,
        reservationNumber: li.reservationNumber,
        description: li.description,
        quantity: li.quantity,
        unitPrice: li.unitPrice,
        taxAmount: li.taxAmount,
        discountAmount: li.discountAmount,
      }))
    );
    setFormNotes(inv.notes);
    setFormIssueImmediately(false);
    setFormError(null);
    setShowCreateModal(true);
  };

  const handleSaveOrCreateInvoice = async () => {
    setFormError(null);
    if (editingDraftInvoice) {
      const res = await irmRepository.updateDraftInvoice({
        partyType: editingDraftInvoice.partyType,
        invoiceId: editingDraftInvoice.id,
        issueDate: formIssueDate,
        paymentTermCode: formTermCode,
        customDueDate: formTermCode === 'CUSTOM' ? formCustomDueDate : undefined,
        supplierReferenceNumber:
          editingDraftInvoice.partyType === 'SUPPLIER' ? formSupplierRef : undefined,
        lineItems: formUseCustomLines ? formCustomLineItems : undefined,
        notes: formNotes,
        expectedVersion: editingDraftInvoice.version,
      });
      setFeedbackBanner(res);
      if (res.success) {
        setShowCreateModal(false);
        setEditingDraftInvoice(null);
      } else {
        setFormError(res.messageAr);
      }
      return;
    }

    if (!formUseCustomLines && formSelectedResIds.length === 0) {
      setFormError('يرجى اختيار حجز واحد على الأقل أو تفعيل إدخال بنود فاتورة مخصصة.');
      return;
    }

    if (formPartyType === 'CUSTOMER') {
      const res = await irmRepository.createCustomerInvoice({
        customerId: formPartyId,
        currency: formCurrency,
        issueDate: formIssueDate,
        paymentTermCode: formTermCode,
        customDueDate: formTermCode === 'CUSTOM' ? formCustomDueDate : undefined,
        linkedReservationIds: formUseCustomLines ? [] : formSelectedResIds,
        lineItems: formUseCustomLines ? formCustomLineItems : undefined,
        notes: formNotes,
        issueImmediately: formIssueImmediately,
        referenceDateIso,
      });
      setFeedbackBanner(res);
      if (res.success) {
        setShowCreateModal(false);
      } else {
        setFormError(res.messageAr);
      }
    } else {
      const res = await irmRepository.createSupplierInvoice({
        supplierId: formPartyId,
        supplierReferenceNumber: formSupplierRef,
        currency: formCurrency,
        issueDate: formIssueDate,
        paymentTermCode: formTermCode,
        customDueDate: formTermCode === 'CUSTOM' ? formCustomDueDate : undefined,
        linkedReservationIds: formUseCustomLines ? [] : formSelectedResIds,
        lineItems: formUseCustomLines ? formCustomLineItems : undefined,
        notes: formNotes,
        issueImmediately: formIssueImmediately,
        referenceDateIso,
      });
      setFeedbackBanner(res);
      if (res.success) {
        setShowCreateModal(false);
      } else {
        setFormError(res.messageAr);
      }
    }
  };

  const handleIssueDraftInvoice = async (inv: CustomerInvoice | SupplierInvoice) => {
    const res =
      inv.partyType === 'CUSTOMER'
        ? await irmRepository.issueCustomerInvoice({
            invoiceId: inv.id,
            expectedVersion: inv.version,
            referenceDateIso,
          })
        : await irmRepository.issueSupplierInvoice({
            invoiceId: inv.id,
            expectedVersion: inv.version,
            referenceDateIso,
          });
    setFeedbackBanner(res);
    if (res.success && res.data) {
      setInspectedInvoice(res.data);
    }
  };

  const handleConfirmDueDateUpdate = async () => {
    if (!dueDateTarget) return;
    const res = await irmRepository.updateInvoiceDueDate({
      partyType: dueDateTarget.partyType,
      invoiceId: dueDateTarget.id,
      paymentTermCode: dueDateTermCode,
      customDueDate: dueDateTermCode === 'CUSTOM' ? dueDateCustom : undefined,
      reason: dueDateReason,
      referenceDateIso,
      expectedVersion: dueDateTarget.version,
    });
    setFeedbackBanner(res);
    if (res.success) {
      setDueDateTarget(null);
      if (inspectedInvoice?.id === dueDateTarget.id && res.data) {
        setInspectedInvoice(res.data);
      }
    }
  };

  const handleConfirmVoidInvoice = async () => {
    if (!voidTarget) return;
    const res = await irmRepository.voidInvoice({
      partyType: voidTarget.partyType,
      invoiceId: voidTarget.id,
      reason: voidReason,
      expectedVersion: voidTarget.version,
    });
    setFeedbackBanner(res);
    if (res.success) {
      setVoidTarget(null);
      if (inspectedInvoice?.id === voidTarget.id && res.data) {
        setInspectedInvoice(res.data);
      }
    }
  };

  const handleConfirmCreditNote = async () => {
    if (!creditNoteTarget) return;
    const isExplicit = creditNoteBreakdownMode === 'EXPLICIT';
    const res = await irmRepository.applyInvoiceCreditNoteOrAdjustment({
      partyType: creditNoteTarget.partyType,
      invoiceId: creditNoteTarget.id,
      noteKind: creditNoteDirection === 'INCREASE_TOTAL' ? 'DEBIT_NOTE' : 'CREDIT_NOTE',
      amount: creditNoteAmount,
      direction: creditNoteDirection,
      explicitNetAmount: isExplicit ? creditNoteExplicitNet : undefined,
      explicitTaxAmount: isExplicit ? creditNoteExplicitTax : undefined,
      explicitPassThroughAmount:
        isExplicit && creditNoteTarget.partyType === 'CUSTOMER'
          ? creditNoteExplicitPassThrough
          : undefined,
      requireExplicitTaxBreakdown: isExplicit,
      reason: creditNoteReason,
      referenceDateIso,
      expectedVersion: creditNoteTarget.version,
    });
    setFeedbackBanner(res);
    if (res.success) {
      setCreditNoteTarget(null);
      if (inspectedInvoice?.id === creditNoteTarget.id && res.data) {
        setInspectedInvoice(res.data);
      }
    }
  };

  const handleAutoFifoAllocate = () => {
    let remainingCents = toCents(availablePoolForAllocation);
    const sorted = [...openInvoicesForAlloc].sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const nextMap: Record<string, number> = {};
    for (const inv of sorted) {
      if (remainingCents <= 0) break;
      const outCents = toCents(inv.outstandingBalance);
      if (outCents <= 0) continue;
      const applyCents = Math.min(outCents, remainingCents);
      nextMap[inv.id] = fromCents(applyCents);
      remainingCents -= applyCents;
    }
    setAllocAmountsMap(nextMap);
  };

  const handleExecuteAllocation = async () => {
    const items: InvoiceAllocationItemInput[] = openInvoicesForAlloc
      .map((inv) => ({
        invoiceId: inv.id,
        allocatedAmount: Number(allocAmountsMap[inv.id] || 0),
        expectedInvoiceVersion: inv.version,
      }))
      .filter((item) => Number.isFinite(item.allocatedAmount) && item.allocatedAmount > 0);

    if (items.length === 0) {
      setFeedbackBanner({
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: 'يرجى تحديد مبلغ تخصيص أكبر من الصفر لفاتورة واحدة على الأقل.',
        idempotencyKey: 'UI-VALIDATION',
      });
      return;
    }

    if (allocMode === 'EXISTING_PAYMENT') {
      const targetPay = selectedExistingPaymentInfo?.payment;
      if (!targetPay) {
        setFeedbackBanner({
          success: false,
          outcomeStatus: 'FAILED',
          outcomeLabelAr: 'فشلت العملية',
          messageAr: 'لا توجد دفعة متاحة غير مخصصة لهذا الطرف بهذه العملة.',
          idempotencyKey: 'UI-VALIDATION',
        });
        return;
      }
      const res = await irmRepository.allocateExistingPaymentToInvoices({
        paymentId: targetPay.id,
        allocations: items,
        notes: allocNotes,
        referenceDateIso,
        expectedPaymentVersion: targetPay.version,
      });
      setFeedbackBanner(res);
      if (res.success) {
        setAllocAmountsMap({});
      }
    } else {
      const res = await irmRepository.recordPaymentAndAllocateToInvoices({
        partyType: allocPartyType,
        partyId: allocPartyId,
        paymentAmount: allocNewAmount,
        currency: allocCurrency,
        method: allocNewMethod,
        financialAccountId: allocNewAccountId,
        allocations: items,
        notes: allocNotes,
        referenceDateIso,
      });
      setFeedbackBanner(res);
      if (res.success) {
        setAllocAmountsMap({});
      }
    }
  };

  const handleConfirmReverseAllocation = async () => {
    if (!reverseAllocId) return;
    const res = await irmRepository.reverseInvoicePaymentAllocation({
      allocationId: reverseAllocId,
      reason: reverseAllocReason,
      referenceDateIso,
    });
    setFeedbackBanner(res);
    if (res.success) {
      setReverseAllocId(null);
    }
  };

  const handlePrintInvoiceDocument = (inv: CustomerInvoice | SupplierInvoice) => {
    const template =
      snapshot.documentTemplates.find((t) => t.documentType === 'INVOICE') ??
      snapshot.documentTemplates[0];
    if (!template) return;
    const partyName =
      inv.partyType === 'CUSTOMER'
        ? (inv as CustomerInvoice).customerName
        : (inv as SupplierInvoice).supplierName;

    const taxLines = inv.taxSummarySnapshot?.taxLines ?? [];
    const taxBreakdownLines: PrintableTaxBreakdownLine[] =
      taxLines.length > 0
        ? taxLines.map((tl) => ({
            label: tl.nameAr,
            labelEn: tl.code,
            labelFr: tl.code,
            categoryAr:
              tl.beneficiaryClassification === 'BROKER_REVENUE'
                ? 'إيراد وسيط'
                : tl.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH'
                  ? 'حكومي عابر'
                  : tl.beneficiaryClassification === 'SUPPLIER_PASS_THROUGH'
                    ? 'مورد عابر'
                    : 'عابر',
            categoryEn:
              tl.beneficiaryClassification === 'BROKER_REVENUE'
                ? 'Broker Revenue'
                : tl.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH'
                  ? 'Government Pass-Through'
                  : tl.beneficiaryClassification === 'SUPPLIER_PASS_THROUGH'
                    ? 'Supplier Pass-Through'
                    : 'Pass-Through',
            categoryFr:
              tl.beneficiaryClassification === 'BROKER_REVENUE'
                ? 'Revenu courtier'
                : tl.beneficiaryClassification === 'GOVERNMENT_PASS_THROUGH'
                  ? 'Taxe publique (passage)'
                  : tl.beneficiaryClassification === 'SUPPLIER_PASS_THROUGH'
                    ? 'Frais fournisseur (passage)'
                    : 'Passage',
            treatmentAr: tl.inclusive ? 'مضمنة بالسعر' : 'مضافة على الأساس',
            treatmentEn: tl.inclusive ? 'Inclusive' : 'Exclusive',
            treatmentFr: tl.inclusive ? 'Incluse' : 'Ajoutée',
            amount: formatMoney(tl.computedAmount, inv.currency),
          }))
        : (() => {
            const fallbackLines: PrintableTaxBreakdownLine[] = [];
            const taxVal =
              (inv.partyType === 'CUSTOMER'
                ? ((inv as CustomerInvoice).outputTaxAmount ?? inv.taxAmount)
                : ((inv as SupplierInvoice).inputTaxAmount ?? inv.taxAmount)) ?? 0;
            if (taxVal > 0) {
              fallbackLines.push({
                label:
                  inv.partyType === 'CUSTOMER'
                    ? 'ضريبة المخرجات (VAT / TVA)'
                    : 'ضريبة المدخلات (Input VAT)',
                labelEn: inv.partyType === 'CUSTOMER' ? 'Output Tax (VAT)' : 'Input Tax (VAT)',
                labelFr:
                  inv.partyType === 'CUSTOMER' ? 'TVA collectée' : 'TVA déductible',
                categoryAr:
                  inv.partyType === 'CUSTOMER' ? 'التزام ضريبي' : 'ضريبة مدخلات',
                categoryEn: inv.partyType === 'CUSTOMER' ? 'Output Tax' : 'Input Tax',
                categoryFr:
                  inv.partyType === 'CUSTOMER' ? 'Taxe collectée' : 'Taxe déductible',
                treatmentAr: 'مسجل على الفاتورة',
                treatmentEn: 'Recorded on invoice',
                treatmentFr: 'Enregistrée sur facture',
                amount: formatMoney(taxVal, inv.currency),
              });
            }
            const passThroughVal =
              inv.partyType === 'CUSTOMER'
                ? ((inv as CustomerInvoice).passThroughTaxesAndFeesAmount ?? 0)
                : ((inv as SupplierInvoice).passThroughTaxesAndFeesAmount ?? 0);
            if (passThroughVal > 0) {
              fallbackLines.push({
                label: 'الضرائب والرسوم العابرة',
                labelEn: 'Pass-Through Taxes & Fees',
                labelFr: 'Taxes et frais de passage',
                categoryAr: 'رسوم عابرة',
                categoryEn: 'Pass-Through',
                categoryFr: 'Passage',
                treatmentAr: 'مسجل على الفاتورة',
                treatmentEn: 'Recorded on invoice',
                treatmentFr: 'Enregistrée sur facture',
                amount: formatMoney(passThroughVal, inv.currency),
              });
            }
            return fallbackLines;
          })();

    const summaryPairs: PrintableDocumentPayload['summaryPairs'] =
      inv.partyType === 'CUSTOMER'
        ? (() => {
            const cInv = inv as CustomerInvoice;
            const netComm =
              cInv.netTaxableRevenueAmount ??
              Math.max(0, cInv.subtotalAmount - cInv.discountAmount);
            return [
              { label: 'صافي الخدمة التجارية', value: formatMoney(netComm, inv.currency) },
              ...(cInv.discountAmount > 0
                ? [{ label: 'الخصم الممنوح', value: formatMoney(cInv.discountAmount, inv.currency) }]
                : []),
              ...((cInv.brokerFeeRevenueAmount ?? 0) > 0
                ? [
                    {
                      label: 'رسوم خدمة الوسيط',
                      value: formatMoney(cInv.brokerFeeRevenueAmount ?? 0, inv.currency),
                    },
                  ]
                : []),
              {
                label: 'ضريبة المخرجات',
                value: formatMoney(cInv.outputTaxAmount ?? 0, inv.currency),
              },
              {
                label: 'الضرائب والرسوم العابرة',
                value: formatMoney(cInv.passThroughTaxesAndFeesAmount ?? 0, inv.currency),
              },
              { label: 'الإجمالي الصافي', value: formatMoney(inv.totalAmount, inv.currency) },
              { label: 'المدفوع', value: formatMoney(inv.paidAmount, inv.currency) },
              ...((inv.nonCashSettledAmount ?? 0) > 0
                ? [
                    {
                      label: 'التسويات غير النقدية',
                      value: formatMoney(inv.nonCashSettledAmount ?? 0, inv.currency),
                    },
                  ]
                : []),
              {
                label: 'المتبقي المستحق',
                value: formatMoney(inv.outstandingBalance, inv.currency),
              },
            ];
          })()
        : (() => {
            const sInv = inv as SupplierInvoice;
            const netCost =
              sInv.netSupplyCostExcludingTax ??
              Math.max(0, sInv.subtotalAmount - sInv.discountAmount);
            return [
              { label: 'صافي التكلفة قبل الضريبة', value: formatMoney(netCost, inv.currency) },
              {
                label: 'ضريبة المدخلات القابلة للاسترداد',
                value: formatMoney(sInv.recoverableInputTaxAmount ?? 0, inv.currency),
              },
              {
                label: 'ضريبة المدخلات غير القابلة للاسترداد',
                value: formatMoney(sInv.nonRecoverableInputTaxAmount ?? 0, inv.currency),
              },
              { label: 'إجمالي مستحق المورد', value: formatMoney(inv.totalAmount, inv.currency) },
              { label: 'المدفوع', value: formatMoney(inv.paidAmount, inv.currency) },
              ...((inv.nonCashSettledAmount ?? 0) > 0
                ? [
                    {
                      label: 'التسويات غير النقدية',
                      value: formatMoney(inv.nonCashSettledAmount ?? 0, inv.currency),
                    },
                  ]
                : []),
              {
                label: 'المتبقي المستحق',
                value: formatMoney(inv.outstandingBalance, inv.currency),
              },
            ];
          })();

    onOpenPrintModal({
      titleAr:
        inv.partyType === 'CUSTOMER'
          ? `فاتورة عميل رسمية — ${inv.invoiceNumber}`
          : `فاتورة مورد / التزام — ${inv.invoiceNumber}`,
      titleEn:
        inv.partyType === 'CUSTOMER'
          ? `Customer Tax Invoice — ${inv.invoiceNumber}`
          : `Supplier Invoice — ${inv.invoiceNumber}`,
      titleFr:
        inv.partyType === 'CUSTOMER'
          ? `Facture Client — ${inv.invoiceNumber}`
          : `Facture Fournisseur — ${inv.invoiceNumber}`,
      subtitleAr: `${partyName} (${inv.currency})`,
      subtitleEn: `${partyName} (${inv.currency})`,
      subtitleFr: `${partyName} (${inv.currency})`,
      referenceCode: inv.invoiceNumber,
      issueDate: inv.issueDate,
      template,
      metaPairs: [
        { label: 'رقم الفاتورة', value: inv.invoiceNumber },
        { label: inv.partyType === 'CUSTOMER' ? 'العميل / الوكالة' : 'المورد', value: partyName },
        { label: 'تاريخ الإصدار', value: formatDate(inv.issueDate) },
        { label: 'تاريخ الاستحقاق', value: formatDate(inv.dueDate) },
        { label: 'شرط السداد', value: getPaymentTermLabelAr(inv.paymentTermCode) },
        { label: 'الحالة', value: getInvoiceStatusLabelAr(inv.status) },
      ],
      columns: [
        { key: 'description', headerAr: 'البيان' },
        { key: 'quantity', headerAr: 'الكمية' },
        { key: 'unitPrice', headerAr: 'سعر الوحدة' },
        { key: 'taxAmount', headerAr: 'الضريبة' },
        { key: 'discountAmount', headerAr: 'الخصم' },
        { key: 'totalAmount', headerAr: 'الإجمالي' },
      ],
      rows: inv.lineItems.map((li) => ({
        description: li.description,
        quantity: li.quantity,
        unitPrice: formatMoney(li.unitPrice, inv.currency),
        taxAmount: formatMoney(li.taxAmount ?? li.taxAndFeesAmount ?? 0, inv.currency),
        discountAmount: formatMoney(li.discountAmount, inv.currency),
        totalAmount: formatMoney(li.totalAmount ?? li.lineTotal ?? 0, inv.currency),
      })),
      taxBreakdownLines,
      summaryPairs,
    });
  };

  const handlePrintAdjustmentDocument = (
    inv: CustomerInvoice | SupplierInvoice,
    adj: InvoiceAdjustmentRecord
  ) => {
    const template =
      snapshot.documentTemplates.find((t) => t.documentType === 'INVOICE') ??
      snapshot.documentTemplates[0];
    if (!template) return;
    const partyName =
      inv.partyType === 'CUSTOMER'
        ? (inv as CustomerInvoice).customerName
        : (inv as SupplierInvoice).supplierName;
    const isDebit = adj.noteKind === 'DEBIT_NOTE' || adj.direction === 'INCREASE_TOTAL';
    const noteRef = adj.referenceNumber || adj.id;
    const noteAmt = adj.amount ?? Math.abs(adj.creditReductionAmount ?? 0);
    const issueIso = (adj.date || adj.createdAt || inv.issueDate).slice(0, 10);

    onOpenPrintModal({
      titleAr: isDebit ? `إشعار مدين — ${noteRef}` : `إشعار دائن — ${noteRef}`,
      titleEn: isDebit ? `Debit Note — ${noteRef}` : `Credit Note — ${noteRef}`,
      titleFr: isDebit ? `Note de débit — ${noteRef}` : `Avoir / Note de crédit — ${noteRef}`,
      subtitleAr: `مرتبط بالفاتورة الأصلية: ${inv.invoiceNumber} — ${partyName}`,
      subtitleEn: `Linked to Original Invoice: ${inv.invoiceNumber} — ${partyName}`,
      subtitleFr: `Lié à la facture originale : ${inv.invoiceNumber} — ${partyName}`,
      referenceCode: noteRef,
      issueDate: issueIso,
      template,
      metaPairs: [
        { label: 'رقم المرجع', value: noteRef },
        { label: 'مرجع الفاتورة الأصلية', value: inv.invoiceNumber },
        { label: inv.partyType === 'CUSTOMER' ? 'العميل / الوكالة' : 'المورد', value: partyName },
        { label: 'تاريخ الإصدار', value: formatDate(issueIso) },
      ],
      columns: [
        { key: 'description', headerAr: 'البيان' },
        { key: 'netDelta', headerAr: 'صافي التعديل', headerEn: 'Net Delta', headerFr: 'Montant net' },
        { key: 'taxDelta', headerAr: 'أثر الضريبة', headerEn: 'Tax Delta', headerFr: 'Impact taxe' },
        {
          key: 'passThroughDelta',
          headerAr: 'أثر العابر',
          headerEn: 'Pass-Through Delta',
          headerFr: 'Impact passage',
        },
        { key: 'total', headerAr: 'الإجمالي' },
      ],
      rows: [
        {
          description: adj.reason,
          netDelta: formatMoney(adj.netAdjustmentAmount ?? noteAmt, inv.currency),
          taxDelta: formatMoney(adj.taxAdjustmentAmount ?? 0, inv.currency),
          passThroughDelta: formatMoney(adj.passThroughTaxAdjustmentAmount ?? 0, inv.currency),
          total: formatMoney(noteAmt, inv.currency),
        },
      ],
      summaryPairs: [
        {
          label: 'إجمالي الفاتورة الأصلية (محفوظ)',
          labelEn: 'Original Invoice Total (Preserved)',
          labelFr: 'Total initial préservé',
          value: formatMoney(inv.originalTotalAmount ?? inv.totalAmount, inv.currency),
        },
        {
          label: isDebit ? 'قيمة الإشعار المدين' : 'قيمة الإشعار الدائن',
          labelEn: isDebit ? 'Debit Note Amount' : 'Credit Note Amount',
          labelFr: isDebit ? 'Montant note de débit' : "Montant de l'avoir",
          value: formatMoney(noteAmt, inv.currency),
        },
        {
          label: 'إجمالي الفاتورة المعدل',
          labelEn: 'Adjusted Invoice Total',
          labelFr: 'Total ajusté',
          value: formatMoney(inv.totalAmount, inv.currency),
        },
      ],
    });
  };

  const renderStatusBadge = (inv: CustomerInvoice | SupplierInvoice) => {
    const derived = deriveInvoiceStatusPure({
      currentStatus: inv.status,
      totalAmount: inv.totalAmount,
      paidAmount: inv.paidAmount,
      dueDate: inv.dueDate,
      referenceDateIso,
    });
    const badgeClass =
      derived.status === 'PAID'
        ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
        : derived.status === 'VOID'
          ? 'bg-slate-100 text-slate-600 border-slate-300'
          : derived.status === 'DRAFT'
            ? 'bg-amber-50 text-amber-800 border-amber-200'
            : derived.isOverdue
              ? 'bg-rose-50 text-rose-800 border-rose-200'
              : derived.status === 'PARTIALLY_PAID'
                ? 'bg-blue-50 text-blue-800 border-blue-200'
                : 'bg-indigo-50 text-indigo-800 border-indigo-200';

    return (
      <div className="flex flex-col items-start gap-1">
        <span className={`px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${badgeClass}`}>
          {getInvoiceStatusLabelAr(derived.status)}
        </span>
        {derived.isOverdue && derived.outstandingBalance > 0 && (
          <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
            متأخرة {derived.daysOverdue} يوم ({getAgingBucketLabelAr(derived.agingBucket)})
          </span>
        )}
      </div>
    );
  };

  // Summary metrics for Customer Invoices & Supplier Invoices
  const invoiceOverviewTotals = useMemo(() => {
    const computeSummary = (list: Array<CustomerInvoice | SupplierInvoice>, curr: CurrencyCode) => {
      let totalInvoicedCents = 0;
      let totalPaidCents = 0;
      let totalOutstandingCents = 0;
      let totalOverdueCents = 0;
      let activeCount = 0;
      let overdueCount = 0;

      for (const inv of list) {
        if (inv.currency !== curr || inv.status === 'DRAFT' || inv.status === 'VOID') continue;
        const derived = deriveInvoiceStatusPure({
          currentStatus: inv.status,
          totalAmount: inv.totalAmount,
          paidAmount: inv.paidAmount,
          dueDate: inv.dueDate,
          referenceDateIso,
        });
        activeCount += 1;
        totalInvoicedCents += toCents(inv.totalAmount);
        totalPaidCents += toCents(inv.paidAmount);
        totalOutstandingCents += toCents(derived.outstandingBalance);
        if (derived.isOverdue && toCents(derived.outstandingBalance) > 0) {
          overdueCount += 1;
          totalOverdueCents += toCents(derived.outstandingBalance);
        }
      }

      return {
        activeCount,
        overdueCount,
        totalInvoiced: fromCents(totalInvoicedCents),
        totalPaid: fromCents(totalPaidCents),
        totalOutstanding: fromCents(totalOutstandingCents),
        totalOverdue: fromCents(totalOverdueCents),
      };
    };

    return {
      arSAR: computeSummary(customerInvoices, 'SAR'),
      arMAD: computeSummary(customerInvoices, 'MAD'),
      apSAR: computeSummary(supplierInvoices, 'SAR'),
      apMAD: computeSummary(supplierInvoices, 'MAD'),
    };
  }, [customerInvoices, supplierInvoices, referenceDateIso]);

  return (
    <div className="space-y-4" data-testid="invoices-and-aging-panel">
      {/* Header & Reference Date Control */}
      <div className="bg-white rounded-xl border border-[#E2E0D8] p-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-[#C9A84C]" />
              <span>
                منظومة إدارة الفواتير وتخصيص المدفوعات وتواريخ الاستحقاق وأعمار الديون (COMMAND 31 — AR / AP)
              </span>
            </h3>
            <p className="text-[11px] text-slate-600 mt-0.5">
              إدارة متكاملة لفواتير العملاء (AR) وفواتير الموردين (AP) وتوزيع الدفعات الجزئية/الكلية وتقارير أعمار الديون مع فصل صارم بين SAR وMAD ومنع ازدواجية القيود
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 bg-[#FAF8F5] border border-[#E2E0D8] rounded-lg px-2.5 py-1">
              <Calendar className="w-3.5 h-3.5 text-[#0F1D3A]" />
              <span className="text-[11px] font-bold text-slate-700">تاريخ تقييم الاستحقاق:</span>
              <input
                type="date"
                data-testid="aging-reference-date-input"
                value={referenceDateIso}
                onChange={(e) => setReferenceDateIso(e.target.value || getCurrentLocalIsoDate())}
                className="text-xs font-mono font-bold text-[#0F1D3A] bg-white border border-[#E2E0D8] rounded px-2 py-0.5"
              />
            </div>
            <button
              type="button"
              data-testid="btn-open-create-customer-invoice"
              onClick={() => openCreateInvoiceModal('CUSTOMER')}
              className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>+ فاتورة عميل (AR)</span>
            </button>
            <button
              type="button"
              data-testid="btn-open-create-supplier-invoice"
              onClick={() => openCreateInvoiceModal('SUPPLIER')}
              className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-[#85192b] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <FilePlus className="w-3.5 h-3.5 text-[#E5C158]" />
              <span>+ فاتورة مورد (AP)</span>
            </button>
          </div>
        </div>

        {/* Sub-Tabs Navigation */}
        <div className="flex flex-wrap items-center gap-1.5 pt-3">
          <button
            type="button"
            data-testid="subtab-customer-invoices"
            onClick={() => setSubTab('CUSTOMER_INVOICES')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'CUSTOMER_INVOICES'
                ? 'bg-[#0F1D3A] text-white shadow-2xs'
                : 'bg-[#FAF8F5] text-slate-700 border border-[#E2E0D8] hover:bg-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>فواتير العملاء والوكالات (AR)</span>
            <span className="px-1.5 py-0.2 rounded bg-white/20 text-[10px] font-mono">
              {customerInvoices.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="subtab-supplier-invoices"
            onClick={() => setSubTab('SUPPLIER_INVOICES')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'SUPPLIER_INVOICES'
                ? 'bg-[#0F1D3A] text-white shadow-2xs'
                : 'bg-[#FAF8F5] text-slate-700 border border-[#E2E0D8] hover:bg-slate-100'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>فواتير الموردين والفنادق (AP)</span>
            <span className="px-1.5 py-0.2 rounded bg-white/20 text-[10px] font-mono">
              {supplierInvoices.length}
            </span>
          </button>

          <button
            type="button"
            data-testid="subtab-payment-allocation"
            onClick={() => setSubTab('PAYMENT_ALLOCATION')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'PAYMENT_ALLOCATION'
                ? 'bg-[#0F1D3A] text-white shadow-2xs'
                : 'bg-[#FAF8F5] text-slate-700 border border-[#E2E0D8] hover:bg-slate-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>تخصيص وتوزيع المدفوعات على الفواتير</span>
          </button>

          <button
            type="button"
            data-testid="subtab-ar-aging"
            onClick={() => setSubTab('AR_AGING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'AR_AGING'
                ? 'bg-[#0D684E] text-white shadow-2xs'
                : 'bg-emerald-50 text-emerald-900 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>تقرير أعمار ديون العملاء (AR Aging)</span>
          </button>

          <button
            type="button"
            data-testid="subtab-ap-aging"
            onClick={() => setSubTab('AP_AGING')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-all ${
              subTab === 'AP_AGING'
                ? 'bg-[#6E1423] text-white shadow-2xs'
                : 'bg-rose-50 text-rose-900 border border-rose-200 hover:bg-rose-100'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>تقرير أعمار مستحقات الموردين (AP Aging)</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          data-testid="invoice-operation-feedback-banner"
          className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs font-bold ${
            feedbackBanner.success
              ? 'bg-emerald-50 border-emerald-300 text-emerald-900'
              : 'bg-rose-50 border-rose-300 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {feedbackBanner.success ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-700 shrink-0" />
            )}
            <span>{feedbackBanner.messageAr}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-[11px] underline cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* KPI Summary Cards by Currency (SAR & MAD separated) */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white rounded-xl border border-[#E2E0D8] p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">
            ذمم فواتير العملاء القائمة (AR — SAR)
          </div>
          <div
            data-testid="kpi-ar-outstanding-sar"
            className="text-lg font-mono font-extrabold text-[#0F1D3A] mt-1 tabular-nums"
          >
            {invoiceOverviewTotals.arSAR.totalOutstanding.toLocaleString()} SAR
          </div>
          <div className="text-[11px] text-rose-700 font-bold mt-1">
            متأخر السداد: {invoiceOverviewTotals.arSAR.totalOverdue.toLocaleString()} SAR (
            {invoiceOverviewTotals.arSAR.overdueCount} فاتورة)
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E0D8] p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">
            ذمم فواتير العملاء القائمة (AR — MAD)
          </div>
          <div
            data-testid="kpi-ar-outstanding-mad"
            className="text-lg font-mono font-extrabold text-[#0F1D3A] mt-1 tabular-nums"
          >
            {invoiceOverviewTotals.arMAD.totalOutstanding.toLocaleString()} MAD
          </div>
          <div className="text-[11px] text-rose-700 font-bold mt-1">
            متأخر السداد: {invoiceOverviewTotals.arMAD.totalOverdue.toLocaleString()} MAD (
            {invoiceOverviewTotals.arMAD.overdueCount} فاتورة)
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E0D8] p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">
            التزامات فواتير الموردين (AP — SAR)
          </div>
          <div
            data-testid="kpi-ap-outstanding-sar"
            className="text-lg font-mono font-extrabold text-[#6E1423] mt-1 tabular-nums"
          >
            {invoiceOverviewTotals.apSAR.totalOutstanding.toLocaleString()} SAR
          </div>
          <div className="text-[11px] text-rose-700 font-bold mt-1">
            متأخر السداد: {invoiceOverviewTotals.apSAR.totalOverdue.toLocaleString()} SAR (
            {invoiceOverviewTotals.apSAR.overdueCount} فاتورة)
          </div>
        </div>

        <div className="bg-white rounded-xl border border-[#E2E0D8] p-3.5 shadow-2xs">
          <div className="text-[11px] font-bold text-slate-500">
            التزامات فواتير الموردين (AP — MAD)
          </div>
          <div
            data-testid="kpi-ap-outstanding-mad"
            className="text-lg font-mono font-extrabold text-[#6E1423] mt-1 tabular-nums"
          >
            {invoiceOverviewTotals.apMAD.totalOutstanding.toLocaleString()} MAD
          </div>
          <div className="text-[11px] text-rose-700 font-bold mt-1">
            متأخر السداد: {invoiceOverviewTotals.apMAD.totalOverdue.toLocaleString()} MAD (
            {invoiceOverviewTotals.apMAD.overdueCount} فاتورة)
          </div>
        </div>
      </div>

      {/* SUB-VIEW 1 & 2: CUSTOMER INVOICES / SUPPLIER INVOICES */}
      {(subTab === 'CUSTOMER_INVOICES' || subTab === 'SUPPLIER_INVOICES') && (
        <div className="bg-white rounded-xl border border-[#E2E0D8] p-4 space-y-3.5 shadow-2xs">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#0F1D3A]">
                {subTab === 'CUSTOMER_INVOICES'
                  ? 'سجل فواتير العملاء والوكالات السياحية (Customer Invoices — AR)'
                  : 'سجل فواتير الموردين والفنادق (Supplier Invoices — AP)'}
              </h4>
              <p className="text-[11px] text-slate-500">
                جميع التواريخ بصيغة DD/MM/YYYY — الفواتير في حالة المسودة (DRAFT) أو الملغاة (VOID) لا تضخم أرصدة الدفاتر
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                data-testid="filter-invoice-currency"
                value={invCurrencyFilter}
                onChange={(e) => setInvCurrencyFilter(e.target.value as 'ALL' | CurrencyCode)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
              >
                <option value="ALL">كل العملات (SAR + MAD)</option>
                <option value="SAR">الريال السعودي (SAR)</option>
                <option value="MAD">الدرهم المغربي (MAD)</option>
              </select>

              <select
                data-testid="filter-invoice-status"
                value={invStatusFilter}
                onChange={(e) => setInvStatusFilter(e.target.value as 'ALL' | InvoiceStatus)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
              >
                <option value="ALL">كل الحالات</option>
                <option value="DRAFT">مسودة (DRAFT)</option>
                <option value="ISSUED">صادرة (ISSUED)</option>
                <option value="PARTIALLY_PAID">مسددة جزئياً (PARTIALLY_PAID)</option>
                <option value="OVERDUE">متأخرة السداد (OVERDUE)</option>
                <option value="PAID">مسددة بالكامل (PAID)</option>
                <option value="VOID">ملغاة (VOID)</option>
              </select>

              <select
                data-testid="filter-invoice-party"
                value={invPartyFilter}
                onChange={(e) => setInvPartyFilter(e.target.value)}
                className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
              >
                <option value="ALL">
                  {subTab === 'CUSTOMER_INVOICES' ? 'كل العملاء والوكالات' : 'كل الموردين'}
                </option>
                {subTab === 'CUSTOMER_INVOICES'
                  ? snapshot.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.preferredCurrency})
                      </option>
                    ))
                  : snapshot.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.tradeName} ({s.defaultCurrency})
                      </option>
                    ))}
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-right border-collapse">
              <thead>
                <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                  <th className="py-2.5 px-3 font-bold">رقم الفاتورة</th>
                  <th className="py-2.5 px-3 font-bold">
                    {subTab === 'CUSTOMER_INVOICES' ? 'العميل / الوكالة' : 'المورد / المرجع'}
                  </th>
                  <th className="py-2.5 px-3 font-bold">الحجوزات المرتبطة</th>
                  <th className="py-2.5 px-3 font-bold">تاريخ الإصدار</th>
                  <th className="py-2.5 px-3 font-bold">تاريخ الاستحقاق</th>
                  <th className="py-2.5 px-3 font-bold">الإجمالي</th>
                  <th className="py-2.5 px-3 font-bold">المسدد</th>
                  <th className="py-2.5 px-3 font-bold">المتبقي</th>
                  <th className="py-2.5 px-3 font-bold">الحالة والاستحقاق</th>
                  <th className="py-2.5 px-3 font-bold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(subTab === 'CUSTOMER_INVOICES'
                  ? filteredCustomerInvoices
                  : filteredSupplierInvoices
                ).map((inv) => {
                  const derived = deriveInvoiceStatusPure({
                    currentStatus: inv.status,
                    totalAmount: inv.totalAmount,
                    paidAmount: inv.paidAmount,
                    dueDate: inv.dueDate,
                    referenceDateIso,
                  });
                  const partyName =
                    inv.partyType === 'CUSTOMER'
                      ? (inv as CustomerInvoice).customerName
                      : (inv as SupplierInvoice).supplierName;
                  const supRef =
                    inv.partyType === 'SUPPLIER'
                      ? (inv as SupplierInvoice).supplierReferenceNumber
                      : null;

                  return (
                    <tr
                      key={inv.id}
                      data-testid={`invoice-row-${inv.id}`}
                      className="hover:bg-slate-50/80"
                    >
                      <td className="py-2.5 px-3 font-mono font-bold text-[#0F1D3A]">
                        {inv.invoiceNumber}
                        <div className="text-[10px] text-slate-400">v{inv.version}</div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-bold text-slate-800">{partyName}</div>
                        {supRef && (
                          <div className="text-[10px] font-mono text-slate-500">
                            مرجع المورد: {supRef}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[11px]">
                        {inv.linkedReservationNumbers.length > 0
                          ? inv.linkedReservationNumbers.join('، ')
                          : 'فاتورة مستقلة'}
                      </td>
                      <td className="py-2.5 px-3 font-mono">{formatDate(inv.issueDate)}</td>
                      <td className="py-2.5 px-3 font-mono">
                        <div>{formatDate(inv.dueDate)}</div>
                        <div className="text-[10px] text-slate-500">
                          {getPaymentTermLabelAr(inv.paymentTermCode)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold">
                        {inv.totalAmount.toLocaleString()} {inv.currency}
                        {inv.creditNotesAndAdjustmentsAmount > 0 && (
                          <div className="text-[10px] text-amber-700">
                            خصم إشعار دائن: {inv.creditNotesAndAdjustmentsAmount.toLocaleString()}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-bold text-emerald-700">
                        {inv.paidAmount.toLocaleString()} {inv.currency}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-extrabold text-rose-700">
                        {derived.outstandingBalance.toLocaleString()} {inv.currency}
                      </td>
                      <td className="py-2.5 px-3">{renderStatusBadge(inv)}</td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1">
                          <button
                            type="button"
                            data-testid={`btn-inspect-invoice-${inv.id}`}
                            onClick={() => setInspectedInvoice(inv)}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Eye className="w-3 h-3" />
                            <span>تفاصيل</span>
                          </button>

                          {inv.status === 'DRAFT' && (
                            <>
                              <button
                                type="button"
                                data-testid={`btn-edit-draft-${inv.id}`}
                                onClick={() => openEditDraftInvoiceModal(inv)}
                                className="px-2 py-1 rounded bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-bold cursor-pointer"
                              >
                                تعديل مسودة
                              </button>
                              <button
                                type="button"
                                data-testid={`btn-issue-invoice-${inv.id}`}
                                onClick={() => handleIssueDraftInvoice(inv)}
                                className="px-2 py-1 rounded bg-[#0D684E] hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                              >
                                إصدار رسمي
                              </button>
                            </>
                          )}

                          {inv.status !== 'DRAFT' &&
                            inv.status !== 'VOID' &&
                            derived.outstandingBalance > 0 && (
                              <button
                                type="button"
                                data-testid={`btn-quick-allocate-${inv.id}`}
                                onClick={() => {
                                  setAllocPartyType(inv.partyType);
                                  setAllocPartyId(
                                    inv.partyType === 'CUSTOMER'
                                      ? (inv as CustomerInvoice).customerId
                                      : (inv as SupplierInvoice).supplierId
                                  );
                                  setAllocCurrency(inv.currency);
                                  setAllocAmountsMap({ [inv.id]: derived.outstandingBalance });
                                  setSubTab('PAYMENT_ALLOCATION');
                                }}
                                className="px-2 py-1 rounded bg-[#0F1D3A] hover:bg-[#1b315e] text-white text-[11px] font-bold cursor-pointer"
                              >
                                تخصيص دفعة
                              </button>
                            )}

                          {inv.status !== 'VOID' && (
                            <button
                              type="button"
                              data-testid={`btn-due-date-invoice-${inv.id}`}
                              onClick={() => {
                                setDueDateTarget(inv);
                                setDueDateTermCode(inv.paymentTermCode);
                                setDueDateCustom(inv.dueDate);
                                setDueDateReason('تحديث تاريخ الاستحقاق بموجب موافقة مالية موثقة');
                              }}
                              className="px-2 py-1 rounded bg-indigo-50 hover:bg-indigo-100 text-indigo-800 border border-indigo-200 text-[11px] font-bold cursor-pointer"
                            >
                              الاستحقاق
                            </button>
                          )}

                          <button
                            type="button"
                            data-testid={`btn-print-invoice-${inv.id}`}
                            onClick={() => handlePrintInvoiceDocument(inv)}
                            className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
                            title="طباعة الفاتورة"
                          >
                            <Printer className="w-3 h-3" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUB-VIEW 3: PAYMENT ALLOCATION */}
      {subTab === 'PAYMENT_ALLOCATION' && (
        <div
          className="bg-white rounded-xl border border-slate-200 p-5 space-y-5"
          data-testid="payment-allocation-view"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm font-bold text-[#0F1D3A]">
                محرك تخصيص وتوزيع المدفوعات على الفواتير (Invoice Payment Allocation Engine)
              </h4>
              <p className="text-[11px] text-slate-500">
                يدعم تخصيص دفعة مسجلة مسبقاً (دون تكرار قيد الدفعة أو حركة الصندوق) أو تسجيل دفعة جديدة وتوزيعها على فاتورة أو عدة فواتير
              </p>
            </div>

            <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs font-bold">
              <button
                type="button"
                data-testid="alloc-mode-existing"
                onClick={() => setAllocMode('EXISTING_PAYMENT')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  allocMode === 'EXISTING_PAYMENT'
                    ? 'bg-[#0F1D3A] text-white'
                    : 'text-slate-700'
                }`}
              >
                تخصيص دفعة مسجلة مسبقاً
              </button>
              <button
                type="button"
                data-testid="alloc-mode-new"
                onClick={() => setAllocMode('NEW_PAYMENT')}
                className={`px-3 py-1.5 rounded-md cursor-pointer ${
                  allocMode === 'NEW_PAYMENT'
                    ? 'bg-[#0D684E] text-white'
                    : 'text-slate-700'
                }`}
              >
                تسجيل دفعة جديدة وتخصيصها فوراً
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">نوع الطرف</label>
              <select
                data-testid="alloc-party-type"
                value={allocPartyType}
                onChange={(e) => {
                  const nextType = e.target.value as InvoicePartyType;
                  setAllocPartyType(nextType);
                  const firstId =
                    nextType === 'CUSTOMER'
                      ? (snapshot.customers[0]?.id ?? '')
                      : (snapshot.suppliers[0]?.id ?? '');
                  setAllocPartyId(firstId);
                  setAllocAmountsMap({});
                }}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold"
              >
                <option value="CUSTOMER">عميل / وكالة سياحية (AR)</option>
                <option value="SUPPLIER">مورد / فندق (AP)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                {allocPartyType === 'CUSTOMER' ? 'العميل / الوكالة' : 'المورد'}
              </label>
              <select
                data-testid="alloc-party-id"
                value={allocPartyId}
                onChange={(e) => {
                  const id = e.target.value;
                  setAllocPartyId(id);
                  if (allocPartyType === 'CUSTOMER') {
                    const c = snapshot.customers.find((item) => item.id === id);
                    if (c) setAllocCurrency(c.preferredCurrency);
                  } else {
                    const s = snapshot.suppliers.find((item) => item.id === id);
                    if (s) setAllocCurrency(s.defaultCurrency);
                  }
                  setAllocAmountsMap({});
                }}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold"
              >
                {allocPartyType === 'CUSTOMER'
                  ? snapshot.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.preferredCurrency})
                      </option>
                    ))
                  : snapshot.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.tradeName} ({s.defaultCurrency})
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 mb-1">العملة</label>
              <select
                data-testid="alloc-currency"
                value={allocCurrency}
                onChange={(e) => {
                  const curr = e.target.value as CurrencyCode;
                  setAllocCurrency(curr);
                  const matchingAcc = snapshot.financialAccounts.find(
                    (a) => a.currency === curr && a.isActive
                  );
                  if (matchingAcc) setAllocNewAccountId(matchingAcc.id);
                  setAllocAmountsMap({});
                }}
                className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold"
              >
                <option value="SAR">الريال السعودي (SAR)</option>
                <option value="MAD">الدرهم المغربي (MAD)</option>
              </select>
            </div>

            {allocMode === 'EXISTING_PAYMENT' ? (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  الدفعة المتاحة للتخصيص
                </label>
                <select
                  data-testid="alloc-existing-payment-select"
                  value={selectedExistingPaymentInfo?.payment.id ?? ''}
                  onChange={(e) => setAllocSelectedPaymentId(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white font-bold"
                >
                  {eligiblePaymentsForAlloc.length === 0 ? (
                    <option value="">لا توجد دفعة غير مخصصة لهذا الطرف</option>
                  ) : (
                    eligiblePaymentsForAlloc.map((item) => (
                      <option key={item.payment.id} value={item.payment.id}>
                        {item.payment.referenceNumber} — متاح:{' '}
                        {item.availability.availableToAllocateAmount.toLocaleString()}{' '}
                        {item.payment.currency}
                      </option>
                    ))
                  )}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  مبلغ الدفعة الجديدة ({allocCurrency})
                </label>
                <input
                  type="number"
                  data-testid="alloc-new-payment-amount"
                  min={1}
                  step="0.01"
                  value={allocNewAmount}
                  onChange={(e) => setAllocNewAmount(Number(e.target.value))}
                  className="w-full text-xs font-mono font-bold border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
                />
              </div>
            )}
          </div>

          {allocMode === 'NEW_PAYMENT' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 bg-emerald-50/50 p-3.5 rounded-xl border border-emerald-200">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  الحساب المالي / الصندوق ({allocCurrency})
                </label>
                <select
                  data-testid="alloc-new-payment-account"
                  value={allocNewAccountId}
                  onChange={(e) => setAllocNewAccountId(e.target.value)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
                >
                  {snapshot.financialAccounts
                    .filter((a) => a.currency === allocCurrency && a.isActive)
                    .map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.nameAr} (الرصيد: {acc.currentBalance.toLocaleString()} {acc.currency})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">طريقة الدفع</label>
                <select
                  data-testid="alloc-new-payment-method"
                  value={allocNewMethod}
                  onChange={(e) => setAllocNewMethod(e.target.value as PaymentMethod)}
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
                >
                  <option value="BANK_TRANSFER">تحويل بنكي (BANK_TRANSFER)</option>
                  <option value="CASH">نقدي (CASH)</option>
                  <option value="CARD">بطاقة مصرفية (CARD)</option>
                  <option value="CHECK">شيك مصدق (CHECK)</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  بيان / ملاحظات السند والتخصيص
                </label>
                <input
                  type="text"
                  data-testid="alloc-payment-notes"
                  value={allocNotes}
                  onChange={(e) => setAllocNotes(e.target.value)}
                  placeholder="ملاحظات تخصيص الدفعة..."
                  className="w-full text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white"
                />
              </div>
            </div>
          )}

          {/* Open Invoices Table for Allocation */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#0F1D3A]">
                الفواتير المفتوحة القابلة للتخصيص ({openInvoicesForAlloc.length} فاتورة) — الرصيد المتاح للتوزيع:{' '}
                <span className="font-mono text-emerald-700">
                  {availablePoolForAllocation.toLocaleString()} {allocCurrency}
                </span>{' '}
                | الموزع حالياً:{' '}
                <span
                  className={`font-mono ${
                    totalRequestedAllocation > availablePoolForAllocation
                      ? 'text-rose-700'
                      : 'text-[#0F1D3A]'
                  }`}
                >
                  {totalRequestedAllocation.toLocaleString()} {allocCurrency}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="btn-auto-fifo-allocate"
                  onClick={handleAutoFifoAllocate}
                  className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                >
                  توزيع تلقائي بالأقدم استحقاقاً (FIFO)
                </button>
                <button
                  type="button"
                  data-testid="btn-execute-invoice-allocation"
                  onClick={handleExecuteAllocation}
                  className="px-4 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-bold cursor-pointer"
                >
                  اعتماد وتوثيق التخصيص
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <th className="py-2 px-3">رقم الفاتورة</th>
                    <th className="py-2 px-3">تاريخ الإصدار</th>
                    <th className="py-2 px-3">تاريخ الاستحقاق</th>
                    <th className="py-2 px-3">إجمالي الفاتورة</th>
                    <th className="py-2 px-3">المسدد سابقاً</th>
                    <th className="py-2 px-3">الرصيد المتبقي</th>
                    <th className="py-2 px-3">المبلغ المراد تخصيصه</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {openInvoicesForAlloc.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        لا توجد فواتير مفتوحة برصيد متبقٍ لهذا الطرف بعملة {allocCurrency}.
                      </td>
                    </tr>
                  ) : (
                    openInvoicesForAlloc.map((inv) => (
                      <tr key={inv.id} data-testid={`alloc-invoice-row-${inv.id}`}>
                        <td className="py-2 px-3 font-mono font-bold text-[#0F1D3A]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-2 px-3 font-mono">{formatDate(inv.issueDate)}</td>
                        <td className="py-2 px-3 font-mono">{formatDate(inv.dueDate)}</td>
                        <td className="py-2 px-3 font-mono">
                          {inv.totalAmount.toLocaleString()} {inv.currency}
                        </td>
                        <td className="py-2 px-3 font-mono text-emerald-700">
                          {inv.paidAmount.toLocaleString()} {inv.currency}
                        </td>
                        <td className="py-2 px-3 font-mono font-bold text-rose-700">
                          {inv.outstandingBalance.toLocaleString()} {inv.currency}
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="number"
                              data-testid={`alloc-input-${inv.id}`}
                              min={0}
                              max={inv.outstandingBalance}
                              step="0.01"
                              value={allocAmountsMap[inv.id] ?? ''}
                              onChange={(e) =>
                                setAllocAmountsMap((prev) => ({
                                  ...prev,
                                  [inv.id]: Number(e.target.value),
                                }))
                              }
                              placeholder="0.00"
                              className="w-28 text-xs font-mono font-bold border border-slate-300 rounded px-2 py-1"
                            />
                            <button
                              type="button"
                              data-testid={`btn-fill-full-invoice-${inv.id}`}
                              onClick={() =>
                                setAllocAmountsMap((prev) => ({
                                  ...prev,
                                  [inv.id]: inv.outstandingBalance,
                                }))
                              }
                              className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-bold cursor-pointer"
                            >
                              كامل المتبقي
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Historical Invoice Allocations Table with Reversal Action */}
          <div className="pt-4 border-t border-slate-200 space-y-2">
            <h5 className="text-xs font-bold text-[#0F1D3A]">
              سجل عمليات تخصيص المدفوعات على الفواتير (Active & Reversed Allocations)
            </h5>
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-xs text-right border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-700 border-b border-slate-200">
                    <th className="py-2 px-3">مرجع التخصيص</th>
                    <th className="py-2 px-3">التاريخ</th>
                    <th className="py-2 px-3">الطرف</th>
                    <th className="py-2 px-3">رقم الفاتورة</th>
                    <th className="py-2 px-3">مرجع الدفعة</th>
                    <th className="py-2 px-3">المبلغ المخصص</th>
                    <th className="py-2 px-3">الحالة</th>
                    <th className="py-2 px-3">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {invoiceAllocations.map((alloc) => (
                    <tr key={alloc.id} data-testid={`allocation-history-row-${alloc.id}`}>
                      <td className="py-2 px-3 font-mono text-[11px]">{alloc.id}</td>
                      <td className="py-2 px-3 font-mono">{formatDate(alloc.allocationDate)}</td>
                      <td className="py-2 px-3 font-bold">{alloc.partyName}</td>
                      <td className="py-2 px-3 font-mono font-bold">{alloc.invoiceNumber}</td>
                      <td className="py-2 px-3 font-mono">{alloc.paymentReferenceNumber}</td>
                      <td className="py-2 px-3 font-mono font-bold text-emerald-800">
                        {alloc.allocatedAmount.toLocaleString()} {alloc.currency}
                      </td>
                      <td className="py-2 px-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            alloc.status === 'ACTIVE'
                              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                              : 'bg-slate-100 text-slate-500 border border-slate-300'
                          }`}
                        >
                          {alloc.status === 'ACTIVE' ? 'نشط (ACTIVE)' : 'معكوس (REVERSED)'}
                        </span>
                      </td>
                      <td className="py-2 px-3">
                        {alloc.status === 'ACTIVE' && (
                          <button
                            type="button"
                            data-testid={`btn-reverse-allocation-${alloc.id}`}
                            onClick={() => {
                              setReverseAllocId(alloc.id);
                              setReverseAllocReason(
                                'فك تخصيص الدفعة بموجب مراجعة محاسبية موثقة'
                              );
                            }}
                            className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold cursor-pointer"
                          >
                            عكس التخصيص
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUB-VIEW 4 & 5: AR AGING & AP AGING REPORTS */}
      {(subTab === 'AR_AGING' || subTab === 'AP_AGING') && (
        <div
          className="bg-white rounded-xl border border-slate-200 p-5 space-y-5"
          data-testid={subTab === 'AR_AGING' ? 'ar-aging-report-view' : 'ap-aging-report-view'}
        >
          {(() => {
            const activeAgingRes = subTab === 'AR_AGING' ? arAgingResult : apAgingResult;
            if (!activeAgingRes.allowed || !activeAgingRes.report) {
              return (
                <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs font-bold flex items-center gap-2">
                  <ShieldAlert className="w-5 h-5 text-rose-700" />
                  <span>{activeAgingRes.messageAr}</span>
                </div>
              );
            }

            const report = activeAgingRes.report;
            const currenciesToRender: CurrencyCode[] =
              agingCurrencyFilter === 'ALL' ? ['SAR', 'MAD'] : [agingCurrencyFilter];

            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <h4 className="text-sm font-bold text-[#0F1D3A]">
                      {subTab === 'AR_AGING'
                        ? 'تقرير أعمار ديون العملاء والوكالات السياحية (Accounts Receivable Aging Report)'
                        : 'تقرير أعمار مستحقات الموردين والفنادق (Accounts Payable Aging Report)'}
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      تاريخ التقييم المرجعي: {formatDate(report.referenceDateIso)} — تصنيف حتمي في 5 شرائح عمرية (Current, 1-30, 31-60, 61-90, +90)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      data-testid="aging-filter-currency"
                      value={agingCurrencyFilter}
                      onChange={(e) =>
                        setAgingCurrencyFilter(e.target.value as 'ALL' | CurrencyCode)
                      }
                      className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
                    >
                      <option value="ALL">كل العملات (SAR & MAD مستقلين)</option>
                      <option value="SAR">الريال السعودي (SAR)</option>
                      <option value="MAD">الدرهم المغربي (MAD)</option>
                    </select>

                    <select
                      data-testid="aging-filter-bucket"
                      value={agingBucketFilter}
                      onChange={(e) =>
                        setAgingBucketFilter(e.target.value as 'ALL' | AgingBucketKey)
                      }
                      className="text-xs border border-slate-300 rounded-lg px-2.5 py-1.5 bg-white font-bold"
                    >
                      <option value="ALL">كل شرائح الاستحقاق</option>
                      {AGING_BUCKET_ORDER.map((b) => (
                        <option key={b} value={b}>
                          {getAgingBucketLabelAr(b)}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        data-testid="aging-filter-only-overdue"
                        checked={agingOnlyOverdue}
                        onChange={(e) => setAgingOnlyOverdue(e.target.checked)}
                      />
                      <span>المتأخرة فقط (Overdue Only)</span>
                    </label>
                  </div>
                </div>

                {currenciesToRender.map((curr) => {
                  const currSummary = report.byCurrency[curr];
                  return (
                    <div
                      key={curr}
                      data-testid={`aging-currency-section-${curr}`}
                      className="border border-slate-200 rounded-xl p-4 space-y-4 bg-slate-50/40"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-2.5">
                        <div className="font-bold text-xs text-[#0F1D3A]">
                          محفظة العملة المستقلة: {curr === 'SAR' ? 'الريال السعودي (SAR)' : 'الدرهم المغربي (MAD)'}
                        </div>
                        <div className="flex flex-wrap items-center gap-4 text-xs font-mono">
                          <span>
                            إجمالي الرصيد القائم:{' '}
                            <strong
                              data-testid={`aging-total-outstanding-${curr}`}
                              className="text-[#0F1D3A]"
                            >
                              {(currSummary.totalOutstandingAmount ?? currSummary.totalOutstandingBalance ?? 0).toLocaleString()} {curr}
                            </strong>
                          </span>
                          <span>
                            إجمالي المتأخرات (Overdue):{' '}
                            <strong
                              data-testid={`aging-total-overdue-${curr}`}
                              className="text-rose-700"
                            >
                              {(currSummary.totalOverdueAmount ?? currSummary.totalOverdueBalance ?? 0).toLocaleString()} {curr}
                            </strong>
                          </span>
                          <span>
                            غير مستحق بعد (Not Due):{' '}
                            <strong
                              data-testid={`aging-total-notdue-${curr}`}
                              className="text-emerald-700"
                            >
                              {(currSummary.totalNotDueAmount ?? currSummary.totalNotDueBalance ?? 0).toLocaleString()} {curr}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* 5 Aging Buckets Cards */}
                      <div className="grid grid-cols-2 md:grid-cols-5 gap-2.5">
                        {AGING_BUCKET_ORDER.map((bKey) => {
                          const b = currSummary.buckets[bKey];
                          const bucketTotal = b.totalOutstanding ?? b.amount ?? 0;
                          const isOverdueBucket = bKey !== 'NOT_DUE';
                          return (
                            <div
                              key={bKey}
                              data-testid={`aging-bucket-card-${curr}-${bKey}`}
                              className={`p-3 rounded-lg border ${
                                isOverdueBucket && bucketTotal > 0
                                  ? 'bg-rose-50/70 border-rose-200'
                                  : 'bg-white border-slate-200'
                              }`}
                            >
                              <div className="text-[11px] font-bold text-slate-600">{b.labelAr}</div>
                              <div className="text-sm font-mono font-extrabold text-[#0F1D3A] mt-1">
                                {bucketTotal.toLocaleString()} {curr}
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5 flex items-center justify-between">
                                <span>{b.invoicesCount} فاتورة</span>
                                <span className="font-mono">{b.percentageOfTotal ?? b.percentOfOutstanding ?? 0}%</span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Per-Party Breakdown Table */}
                      {currSummary.partyBreakdowns.length > 0 && (
                        <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                          <table className="w-full text-xs text-right border-collapse">
                            <thead>
                              <tr className="bg-slate-100 text-slate-700 border-b border-slate-200">
                                <th className="py-2 px-3">
                                  {subTab === 'AR_AGING' ? 'العميل / الوكالة' : 'المورد / الفندق'}
                                </th>
                                <th className="py-2 px-3">الفواتير المفتوحة</th>
                                <th className="py-2 px-3">غير مستحقة</th>
                                <th className="py-2 px-3">1 - 30 يوم</th>
                                <th className="py-2 px-3">31 - 60 يوم</th>
                                <th className="py-2 px-3">61 - 90 يوم</th>
                                <th className="py-2 px-3">+90 يوم</th>
                                <th className="py-2 px-3">إجمالي المتأخر</th>
                                <th className="py-2 px-3">إجمالي القائم</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {currSummary.partyBreakdowns.map((p) => (
                                <tr key={p.partyId}>
                                  <td className="py-2 px-3 font-bold text-[#0F1D3A]">
                                    {p.partyName}
                                  </td>
                                  <td className="py-2 px-3 font-mono">{p.openInvoicesCount}</td>
                                  <td className="py-2 px-3 font-mono text-emerald-700">
                                    {p.notDueAmount.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-3 font-mono">
                                    {p.days1To30Amount.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-3 font-mono">
                                    {p.days31To60Amount.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-3 font-mono">
                                    {p.days61To90Amount.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-3 font-mono text-rose-800 font-bold">
                                    {p.over90DaysAmount.toLocaleString()}
                                  </td>
                                  <td className="py-2 px-3 font-mono font-bold text-rose-700">
                                    {p.totalOverdueBalance.toLocaleString()} {curr}
                                  </td>
                                  <td className="py-2 px-3 font-mono font-extrabold text-[#0F1D3A]">
                                    {p.totalOutstandingBalance.toLocaleString()} {curr}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  );
                })}
              </>
            );
          })()}
        </div>
      )}

      {/* MODAL 1: CREATE OR EDIT DRAFT INVOICE */}
      <UnifiedModal
        open={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setEditingDraftInvoice(null);
        }}
        title={
          editingDraftInvoice
            ? `تعديل مسودة الفاتورة (${editingDraftInvoice.invoiceNumber})`
            : formPartyType === 'CUSTOMER'
              ? 'إنشاء فاتورة عميل / وكالة جديدة (Customer Invoice — AR)'
              : 'إنشاء فاتورة مورد / فندق جديدة (Supplier Invoice — AP)'
        }
        subtitle="حساب آلي لتاريخ الاستحقاق ومنع ازدواجية القيود المحاسبية مع الحجوزات القائمة"
        maxWidth="xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setShowCreateModal(false);
                setEditingDraftInvoice(null);
              }}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              data-testid="btn-submit-create-invoice"
              onClick={handleSaveOrCreateInvoice}
              className="px-5 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-bold cursor-pointer"
            >
              {editingDraftInvoice
                ? 'حفظ تعديلات المسودة'
                : formIssueImmediately
                  ? 'إنشاء وإصدار الفاتورة رسمياً'
                  : 'حفظ كمسودة (DRAFT)'}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {formError && (
            <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs font-bold">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                {formPartyType === 'CUSTOMER' ? 'العميل / الوكالة السياحية' : 'المورد / الفندق'}
              </label>
              <select
                data-testid="form-invoice-party-select"
                disabled={Boolean(editingDraftInvoice)}
                value={formPartyId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setFormPartyId(nextId);
                  if (formPartyType === 'CUSTOMER') {
                    const c = snapshot.customers.find((item) => item.id === nextId);
                    if (c) setFormCurrency(c.preferredCurrency);
                  } else {
                    const s = snapshot.suppliers.find((item) => item.id === nextId);
                    if (s) setFormCurrency(s.defaultCurrency);
                  }
                  setFormSelectedResIds([]);
                }}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white font-bold"
              >
                {formPartyType === 'CUSTOMER'
                  ? snapshot.customers.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.fullName} ({c.preferredCurrency})
                      </option>
                    ))
                  : snapshot.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.tradeName} ({s.defaultCurrency})
                      </option>
                    ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">عملة الفاتورة</label>
              <select
                data-testid="form-invoice-currency-select"
                disabled={Boolean(editingDraftInvoice)}
                value={formCurrency}
                onChange={(e) => {
                  setFormCurrency(e.target.value as CurrencyCode);
                  setFormSelectedResIds([]);
                }}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white font-bold"
              >
                <option value="SAR">الريال السعودي (SAR)</option>
                <option value="MAD">الدرهم المغربي (MAD)</option>
              </select>
            </div>

            {formPartyType === 'SUPPLIER' && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  رقم مرجع فاتورة المورد (Supplier Ref)
                </label>
                <input
                  type="text"
                  data-testid="form-supplier-reference-input"
                  value={formSupplierRef}
                  onChange={(e) => setFormSupplierRef(e.target.value)}
                  className="w-full text-xs font-mono border border-slate-300 rounded-lg px-3 py-2"
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">تاريخ الإصدار</label>
              <input
                type="date"
                data-testid="form-invoice-issue-date"
                value={formIssueDate}
                onChange={(e) => setFormIssueDate(e.target.value)}
                className="w-full text-xs font-mono border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">شروط الدفع</label>
              <select
                data-testid="form-invoice-payment-term"
                value={formTermCode}
                onChange={(e) => setFormTermCode(e.target.value as InvoicePaymentTermCode)}
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2 bg-white font-bold"
              >
                {PAYMENT_TERMS_LIST.map((term) => (
                  <option key={term} value={term}>
                    {getPaymentTermLabelAr(term)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                تاريخ الاستحقاق ({formatDate(computedFormDueDate.dueDate)})
              </label>
              {formTermCode === 'CUSTOM' ? (
                <input
                  type="date"
                  data-testid="form-invoice-custom-due-date"
                  value={formCustomDueDate}
                  onChange={(e) => setFormCustomDueDate(e.target.value)}
                  className="w-full text-xs font-mono border border-slate-300 rounded-lg px-3 py-2"
                />
              ) : (
                <div className="w-full text-xs font-mono font-bold bg-slate-100 border border-slate-200 rounded-lg px-3 py-2 text-[#0F1D3A]">
                  {formatDate(computedFormDueDate.dueDate)} ({computedFormDueDate.dueDate})
                </div>
              )}
            </div>
          </div>

          {!editingDraftInvoice && (
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F1D3A]">
                  ربط بالحجوزات غير المفوترة ({eligibleReservationsForCreate.length} حجز متاح)
                </span>
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="form-use-custom-lines-toggle"
                    checked={formUseCustomLines}
                    onChange={(e) => setFormUseCustomLines(e.target.checked)}
                  />
                  <span>إدخال بنود فاتورة مخصصة / مستقلة</span>
                </label>
              </div>

              {!formUseCustomLines && (
                <div className="space-y-1.5">
                  {eligibleReservationsForCreate.length === 0 ? (
                    <div className="text-xs text-amber-800 bg-amber-50 p-2.5 rounded border border-amber-200">
                      جميع حجوزات هذا الطرف بعملة {formCurrency} مفوترة مسبقاً. يمكنك تفعيل خيار
                      (إدخال بنود فاتورة مخصصة) أعلاه.
                    </div>
                  ) : (
                    eligibleReservationsForCreate.map((res) => {
                      const checked = formSelectedResIds.includes(res.id);
                      const amt =
                        formPartyType === 'CUSTOMER'
                          ? res.totalSellAmount
                          : (res.actualSupplyCost ?? res.totalSupplyCost);
                      return (
                        <label
                          key={res.id}
                          data-testid={`form-select-res-${res.id}`}
                          className="flex items-center justify-between p-2 rounded-lg bg-white border border-slate-200 text-xs cursor-pointer"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setFormSelectedResIds((prev) => [...prev, res.id]);
                                } else {
                                  setFormSelectedResIds((prev) =>
                                    prev.filter((id) => id !== res.id)
                                  );
                                }
                              }}
                            />
                            <span className="font-mono font-bold text-[#0F1D3A]">
                              {res.reservationNumber}
                            </span>
                            <span>— {res.leadGuestName}</span>
                            <span className="text-slate-500">
                              ({formatDate(res.checkIn)} - {formatDate(res.checkOut)})
                            </span>
                          </div>
                          <span className="font-mono font-bold">
                            {amt.toLocaleString()} {res.currency}
                          </span>
                        </label>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          )}

          {formUseCustomLines && (
            <div className="space-y-2 border border-slate-200 rounded-xl p-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#0F1D3A]">بنود الفاتورة</span>
                <button
                  type="button"
                  onClick={() =>
                    setFormCustomLineItems((prev) => [
                      ...prev,
                      {
                        description: 'بند إقامة فندقية إضافي',
                        quantity: 1,
                        unitPrice: 1000,
                        taxAmount: 0,
                        discountAmount: 0,
                      },
                    ])
                  }
                  className="px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-xs font-bold cursor-pointer"
                >
                  + إضافة بند
                </button>
              </div>
              {formCustomLineItems.map((item, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-6 gap-2 items-center">
                  <input
                    type="text"
                    data-testid={`custom-line-desc-${idx}`}
                    value={item.description}
                    onChange={(e) =>
                      setFormCustomLineItems((prev) =>
                        prev.map((li, i) =>
                          i === idx ? { ...li, description: e.target.value } : li
                        )
                      )
                    }
                    placeholder="وصف البند"
                    className="md:col-span-2 text-xs border border-slate-300 rounded px-2 py-1.5"
                  />
                  <input
                    type="number"
                    data-testid={`custom-line-qty-${idx}`}
                    min={1}
                    value={item.quantity}
                    onChange={(e) =>
                      setFormCustomLineItems((prev) =>
                        prev.map((li, i) =>
                          i === idx ? { ...li, quantity: Number(e.target.value) } : li
                        )
                      )
                    }
                    placeholder="الكمية"
                    className="text-xs font-mono border border-slate-300 rounded px-2 py-1.5"
                  />
                  <input
                    type="number"
                    data-testid={`custom-line-price-${idx}`}
                    min={0}
                    value={item.unitPrice}
                    onChange={(e) =>
                      setFormCustomLineItems((prev) =>
                        prev.map((li, i) =>
                          i === idx ? { ...li, unitPrice: Number(e.target.value) } : li
                        )
                      )
                    }
                    placeholder="سعر الوحدة"
                    className="text-xs font-mono border border-slate-300 rounded px-2 py-1.5"
                  />
                  <input
                    type="number"
                    min={0}
                    value={item.taxAmount ?? 0}
                    onChange={(e) =>
                      setFormCustomLineItems((prev) =>
                        prev.map((li, i) =>
                          i === idx ? { ...li, taxAmount: Number(e.target.value) } : li
                        )
                      )
                    }
                    placeholder="الضريبة"
                    className="text-xs font-mono border border-slate-300 rounded px-2 py-1.5"
                  />
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min={0}
                      value={item.discountAmount ?? 0}
                      onChange={(e) =>
                        setFormCustomLineItems((prev) =>
                          prev.map((li, i) =>
                            i === idx ? { ...li, discountAmount: Number(e.target.value) } : li
                          )
                        )
                      }
                      placeholder="الخصم"
                      className="w-full text-xs font-mono border border-slate-300 rounded px-2 py-1.5"
                    />
                    {formCustomLineItems.length > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          setFormCustomLineItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="text-rose-600 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-center">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات الفاتورة</label>
              <input
                type="text"
                data-testid="form-invoice-notes"
                value={formNotes}
                onChange={(e) => setFormNotes(e.target.value)}
                placeholder="ملاحظات تجارية أو شروط دفع..."
                className="w-full text-xs border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>

            {!editingDraftInvoice && (
              <div className="pt-4">
                <label className="inline-flex items-center gap-2 text-xs font-bold text-[#0F1D3A] cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="form-issue-immediately-checkbox"
                    checked={formIssueImmediately}
                    onChange={(e) => setFormIssueImmediately(e.target.checked)}
                  />
                  <span>إصدار واعتماد الفاتورة فوراً (ISSUED)</span>
                </label>
              </div>
            )}
          </div>

          <div className="p-3 rounded-xl bg-[#0F1D3A] text-white flex items-center justify-between text-xs">
            <span>إجمالي الفاتورة الصافي:</span>
            <span className="text-base font-mono font-extrabold text-[#E5C158]">
              {previewTotalAmount.toLocaleString()} {formCurrency}
            </span>
          </div>
        </div>
      </UnifiedModal>

      {/* MODAL 2: INSPECT INVOICE DETAILS, CREDIT OVERVIEW & ACTIONS */}
      <UnifiedModal
        open={Boolean(inspectedInvoice)}
        onClose={() => setInspectedInvoice(null)}
        title={
          inspectedInvoice
            ? `تفاصيل الفاتورة (${inspectedInvoice.invoiceNumber}) — ${
                inspectedInvoice.partyType === 'CUSTOMER'
                  ? (inspectedInvoice as CustomerInvoice).customerName
                  : (inspectedInvoice as SupplierInvoice).supplierName
              }`
            : ''
        }
        subtitle="كشف تفصيلي لبنود الفاتورة والدفعات المخصصة والتسويات وسجل المراجعة"
        maxWidth="xl"
      >
        {inspectedInvoice && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
              <div>
                <div className="text-slate-500">تاريخ الإصدار / الاستحقاق</div>
                <div className="font-mono font-bold mt-0.5">
                  {formatDate(inspectedInvoice.issueDate)} ← {formatDate(inspectedInvoice.dueDate)}
                </div>
              </div>
              <div>
                <div className="text-slate-500">الإجمالي الصافي</div>
                <div className="font-mono font-bold text-[#0F1D3A] mt-0.5">
                  {inspectedInvoice.totalAmount.toLocaleString()} {inspectedInvoice.currency}
                </div>
              </div>
              <div>
                <div className="text-slate-500">المسدد المخصص</div>
                <div className="font-mono font-bold text-emerald-700 mt-0.5">
                  {inspectedInvoice.paidAmount.toLocaleString()} {inspectedInvoice.currency}
                </div>
              </div>
              <div>
                <div className="text-slate-500">الرصيد المتبقي</div>
                <div className="font-mono font-extrabold text-rose-700 mt-0.5">
                  {inspectedInvoice.outstandingBalance.toLocaleString()}{' '}
                  {inspectedInvoice.currency}
                </div>
              </div>
            </div>

            {/* Decomposed Tax & Financial Components Summary (P0-17) */}
            {inspectedInvoice.partyType === 'CUSTOMER' ? (
              (() => {
                const cInv = inspectedInvoice as CustomerInvoice;
                const netComm =
                  cInv.netTaxableRevenueAmount ??
                  Math.max(0, cInv.subtotalAmount - cInv.discountAmount);
                return (
                  <div
                    className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2"
                    data-testid="customer-invoice-tax-decomposition"
                  >
                    <div className="font-bold text-[#0F1D3A]">
                      التفصيل الضريبي والمالي لفاتورة العميل (Customer Invoice Decomposition)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 text-[11px] font-mono tabular-nums">
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">صافي الخدمة التجارية</span>
                        <strong className="text-[#0F1D3A]">
                          {formatMoney(netComm, cInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">الخصم</span>
                        <strong className="text-slate-700">
                          {formatMoney(cInv.discountAmount, cInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">الوعاء الخاضع للضريبة</span>
                        <strong className="text-[#0F1D3A]">
                          {formatMoney(netComm, cInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">ضرائب ورسوم الوسيط</span>
                        <strong className="text-emerald-800">
                          {formatMoney(cInv.brokerFeeRevenueAmount ?? 0, cInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">ضريبة المخرجات</span>
                        <strong className="text-[#6E1423]">
                          {formatMoney(cInv.outputTaxAmount ?? 0, cInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-amber-200">
                        <span className="font-sans text-amber-800 block">الضرائب العابرة</span>
                        <strong className="text-amber-900">
                          {formatMoney(cInv.passThroughTaxesAndFeesAmount ?? 0, cInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">الإجمالي</span>
                        <strong className="text-[#0F1D3A]">
                          {formatMoney(cInv.totalAmount, cInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">المدفوع نقداً</span>
                        <strong className="text-emerald-700">
                          {formatMoney(cInv.paidAmount, cInv.currency)}
                        </strong>
                      </div>
                      {(cInv.nonCashSettledAmount ?? 0) > 0 && (
                        <div className="p-2 rounded-lg bg-white border border-indigo-200">
                          <span className="font-sans text-indigo-700 block">التسويات غير النقدية</span>
                          <strong className="text-indigo-900">
                            {formatMoney(cInv.nonCashSettledAmount ?? 0, cInv.currency)}
                          </strong>
                        </div>
                      )}
                      <div className="p-2 rounded-lg bg-white border border-rose-200">
                        <span className="font-sans text-rose-700 block">المتبقي</span>
                        <strong className="text-rose-800">
                          {formatMoney(cInv.outstandingBalance, cInv.currency)}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              (() => {
                const sInv = inspectedInvoice as SupplierInvoice;
                const netSupply =
                  sInv.netSupplyCostExcludingTax ??
                  Math.max(0, sInv.subtotalAmount - sInv.discountAmount);
                const totalInputTax =
                  sInv.inputTaxAmount ?? sInv.taxesAndFeesAmount ?? sInv.taxAmount ?? 0;
                return (
                  <div
                    className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2"
                    data-testid="supplier-invoice-tax-decomposition"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0F1D3A]">
                        التفصيل الضريبي لفاتورة المورد (Supplier Invoice Decomposition)
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-white border border-slate-200">
                        {sInv.inputTaxRecoverability === 'RECOVERABLE'
                          ? 'مدخلات قابلة للاسترداد'
                          : sInv.inputTaxRecoverability === 'NON_RECOVERABLE'
                            ? 'مدخلات غير قابلة للاسترداد (تدخل بالتكلفة)'
                            : 'تصنيف ضريبة المدخلات: غير محدد'}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 text-[11px] font-mono tabular-nums">
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">صافي التكلفة</span>
                        <strong className="text-[#0F1D3A]">
                          {formatMoney(netSupply, sInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">الضرائب والرسوم</span>
                        <strong className="text-[#0F1D3A]">
                          {formatMoney(totalInputTax, sInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-emerald-200">
                        <span className="font-sans text-emerald-700 block">مدخلات قابلة للاسترداد</span>
                        <strong className="text-emerald-800">
                          {formatMoney(sInv.recoverableInputTaxAmount ?? 0, sInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-amber-200">
                        <span className="font-sans text-amber-800 block">مدخلات غير قابلة للاسترداد</span>
                        <strong className="text-amber-900">
                          {formatMoney(sInv.nonRecoverableInputTaxAmount ?? 0, sInv.currency)}
                        </strong>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="font-sans text-slate-500 block">إجمالي مستحق المورد</span>
                        <strong className="text-[#6E1423]">
                          {formatMoney(sInv.totalAmount, sInv.currency)}
                        </strong>
                      </div>
                      {(sInv.nonCashSettledAmount ?? 0) > 0 && (
                        <div className="p-2 rounded-lg bg-white border border-indigo-200">
                          <span className="font-sans text-indigo-700 block">التسويات غير النقدية</span>
                          <strong className="text-indigo-900">
                            {formatMoney(sInv.nonCashSettledAmount ?? 0, sInv.currency)}
                          </strong>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()
            )}

            {/* Snapshot Tax Lines Breakdown (if available) */}
            {inspectedInvoice.taxSummarySnapshot &&
              inspectedInvoice.taxSummarySnapshot.taxLines.length > 0 && (
                <div>
                  <h5 className="font-bold text-[#0F1D3A] mb-1.5">
                    تفاصيل سطور الضرائب والرسوم المثبتة في لقطة الفاتورة
                  </h5>
                  <table className="w-full text-xs text-right border border-slate-200 rounded-lg">
                    <thead>
                      <tr className="bg-slate-100">
                        <th className="py-1.5 px-2.5">البند</th>
                        <th className="py-1.5 px-2.5">التصنيف</th>
                        <th className="py-1.5 px-2.5">المعالجة</th>
                        <th className="py-1.5 px-2.5">المبلغ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {inspectedInvoice.taxSummarySnapshot.taxLines.map((tl) => (
                        <tr key={tl.id}>
                          <td className="py-1.5 px-2.5 font-semibold">{tl.nameAr}</td>
                          <td className="py-1.5 px-2.5 text-slate-600">
                            {tl.beneficiaryClassification}
                          </td>
                          <td className="py-1.5 px-2.5 text-slate-600">
                            {tl.inclusive ? 'مضمنة بالسعر' : 'مضافة'}
                          </td>
                          <td className="py-1.5 px-2.5 font-mono font-bold">
                            {formatMoney(tl.computedAmount, inspectedInvoice.currency)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

            {/* Customer Credit Control Overview (Section 7 Integration) */}
            {inspectedInvoice.partyType === 'CUSTOMER' &&
              (() => {
                const creditOverview = irmRepository.getCustomerInvoiceCreditOverview({
                  customerId: (inspectedInvoice as CustomerInvoice).customerId,
                  currency: inspectedInvoice.currency,
                  referenceDateIso,
                });
                if (!creditOverview) return null;
                return (
                  <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-1.5">
                    <div className="font-bold text-[#0F1D3A] flex items-center justify-between">
                      <span>
                        الرقابة الائتمانية للعميل ({creditOverview.customerName} —{' '}
                        {creditOverview.currency})
                      </span>
                      <span className="px-2 py-0.5 rounded bg-white border border-amber-300 text-[11px]">
                        {creditOverview.creditStatusLabelAr ?? creditOverview.statusLabelAr}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-[11px] font-mono">
                      <div>
                        حد الائتمان: <strong>{creditOverview.creditLimit.toLocaleString()}</strong>
                      </div>
                      <div>
                        الالتزام المعتمد (بدون ازدواج):{' '}
                        <strong>
                          {(
                            creditOverview.authoritativeTotalExposure ??
                            creditOverview.existingOutstandingExposure ??
                            0
                          ).toLocaleString()}
                        </strong>
                      </div>
                      <div>
                        فواتير قائمة:{' '}
                        <strong>
                          {(
                            creditOverview.openInvoicesOutstanding ??
                            creditOverview.invoiceOutstandingBalance ??
                            0
                          ).toLocaleString()}
                        </strong>
                      </div>
                      <div className="text-rose-700">
                        منها متأخر السداد:{' '}
                        <strong>
                          {(
                            creditOverview.overdueInvoicesAmount ??
                            creditOverview.overdueAmount ??
                            0
                          ).toLocaleString()}
                        </strong>{' '}
                        ({creditOverview.overdueInvoicesCount} فاتورة)
                      </div>
                    </div>
                  </div>
                );
              })()}

            {/* Action Toolbar inside Details Modal */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="btn-print-inspected-invoice"
                onClick={() => handlePrintInvoiceDocument(inspectedInvoice)}
                className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-[#C9A84C]" />
                <span>طباعة الفاتورة (AR / EN / FR)</span>
              </button>

              {inspectedInvoice.status !== 'DRAFT' && inspectedInvoice.status !== 'VOID' && (
                <button
                  type="button"
                  data-testid="btn-open-credit-note-modal"
                  onClick={() => {
                    const initialAmt = Math.min(500, inspectedInvoice.totalAmount);
                    setCreditNoteTarget(inspectedInvoice);
                    setCreditNoteAmount(initialAmt);
                    setCreditNoteDirection('REDUCE_TOTAL');
                    setCreditNoteBreakdownMode('PROPORTIONAL');
                    setCreditNoteExplicitNet(initialAmt);
                    setCreditNoteExplicitTax(0);
                    setCreditNoteExplicitPassThrough(0);
                    setCreditNoteReason('إشعار دائن تسوية تجارية موثقة على الفاتورة');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold cursor-pointer"
                >
                  + إشعار دائن / مدين على الفاتورة
                </button>
              )}

              {inspectedInvoice.status !== 'VOID' && inspectedInvoice.paidAmount === 0 && (
                <button
                  type="button"
                  data-testid="btn-open-void-invoice-modal"
                  onClick={() => {
                    setVoidTarget(inspectedInvoice);
                    setVoidReason('إلغاء فاتورة غير مسددة بموجب مراجعة محاسبية');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-700 hover:bg-rose-800 text-white font-bold cursor-pointer"
                >
                  إلغاء الفاتورة (VOID)
                </button>
              )}
            </div>

            {/* Line Items */}
            <div>
              <h5 className="font-bold text-[#0F1D3A] mb-1.5">بنود الفاتورة</h5>
              <table className="w-full text-xs text-right border border-slate-200 rounded-lg">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="py-1.5 px-2.5">البيان</th>
                    <th className="py-1.5 px-2.5">الكمية</th>
                    <th className="py-1.5 px-2.5">سعر الوحدة</th>
                    <th className="py-1.5 px-2.5">الضريبة</th>
                    <th className="py-1.5 px-2.5">الخصم</th>
                    <th className="py-1.5 px-2.5">الإجمالي</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspectedInvoice.lineItems.map((li) => (
                    <tr key={li.id}>
                      <td className="py-1.5 px-2.5">{li.description}</td>
                      <td className="py-1.5 px-2.5 font-mono">{li.quantity}</td>
                      <td className="py-1.5 px-2.5 font-mono">{li.unitPrice.toLocaleString()}</td>
                      <td className="py-1.5 px-2.5 font-mono">
                        {(li.taxAmount ?? li.taxAndFeesAmount ?? 0).toLocaleString()}
                      </td>
                      <td className="py-1.5 px-2.5 font-mono">
                        {li.discountAmount.toLocaleString()}
                      </td>
                      <td className="py-1.5 px-2.5 font-mono font-bold">
                        {(li.totalAmount ?? li.lineTotal ?? 0).toLocaleString()}{' '}
                        {inspectedInvoice.currency}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Credit Notes & Debit Notes Ledger (P0-17) */}
            <div data-testid="invoice-adjustments-ledger">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <h5 className="font-bold text-[#0F1D3A]">
                  الإشعارات الدائنة والمدينة المرتبطة (Credit & Debit Notes)
                </h5>
                <span className="text-[11px] font-mono text-slate-600">
                  الإجمالي الأصلي المحفوظ:{' '}
                  <strong>
                    {formatMoney(
                      inspectedInvoice.originalTotalAmount ?? inspectedInvoice.totalAmount,
                      inspectedInvoice.currency
                    )}
                  </strong>
                </span>
              </div>
              {inspectedInvoice.adjustments.length === 0 ? (
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-500 text-[11px]">
                  لا توجد إشعارات دائنة أو مدينة صادرة على هذه الفاتورة؛ لقطة الفاتورة الأصلية سليمة دون تعديل.
                </div>
              ) : (
                <div className="space-y-2">
                  {inspectedInvoice.adjustments.map((adj) => {
                    const isDebit =
                      adj.noteKind === 'DEBIT_NOTE' || adj.direction === 'INCREASE_TOTAL';
                    const noteAmt = adj.amount ?? Math.abs(adj.creditReductionAmount ?? 0);
                    return (
                      <div
                        key={adj.id}
                        data-testid={`invoice-adjustment-card-${adj.id}`}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded font-bold border ${
                                isDebit
                                  ? 'bg-indigo-50 text-indigo-900 border-indigo-200'
                                  : 'bg-amber-50 text-amber-900 border-amber-200'
                              }`}
                            >
                              {isDebit ? 'إشعار مدين (DEBIT_NOTE)' : 'إشعار دائن (CREDIT_NOTE)'}
                            </span>
                            <span className="font-mono font-bold text-[#0F1D3A]">
                              {adj.referenceNumber || adj.id}
                            </span>
                            <span className="text-slate-500">
                              الفاتورة الأصلية: {inspectedInvoice.invoiceNumber}
                            </span>
                            {adj.taxAdjustmentMode && (
                              <span className="px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-600">
                                {adj.taxAdjustmentMode === 'PROPORTIONAL'
                                  ? 'أثر ضريبي تناسبي'
                                  : adj.taxAdjustmentMode === 'EXPLICIT'
                                    ? 'أثر ضريبي صريح'
                                    : 'بدون ضريبة'}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono font-extrabold text-[#0F1D3A]">
                              {isDebit ? '+' : '-'}
                              {formatMoney(noteAmt, inspectedInvoice.currency)}
                            </span>
                            <button
                              type="button"
                              data-testid={`btn-print-adjustment-${adj.id}`}
                              onClick={() => handlePrintAdjustmentDocument(inspectedInvoice, adj)}
                              className="px-2 py-1 rounded bg-white hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] font-bold flex items-center gap-1 cursor-pointer"
                            >
                              <Printer className="w-3 h-3" />
                              <span>طباعة الإشعار</span>
                            </button>
                          </div>
                        </div>
                        <div className="text-slate-700">{adj.reason}</div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10px] text-slate-600 pt-1 border-t border-slate-200">
                          <div>
                            صافي التعديل: {formatMoney(adj.netAdjustmentAmount ?? noteAmt, inspectedInvoice.currency)}
                          </div>
                          <div>
                            أثر الضريبة: {formatMoney(adj.taxAdjustmentAmount ?? 0, inspectedInvoice.currency)}
                          </div>
                          <div>
                            ضريبة عابرة: {formatMoney(adj.passThroughTaxAdjustmentAmount ?? 0, inspectedInvoice.currency)}
                          </div>
                          <div>التاريخ: {formatDate(adj.date || adj.createdAt || inspectedInvoice.issueDate)}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Audit Trail */}
            <div>
              <h5 className="font-bold text-[#0F1D3A] mb-1.5">سجل المراجعة للفاتورة (Audit Trail)</h5>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {inspectedInvoice.auditHistory.map((aud) => (
                  <div
                    key={aud.id}
                    className="p-2 rounded bg-slate-50 border border-slate-200 flex items-center justify-between gap-2 text-[11px]"
                  >
                    <div>
                      <span className="font-bold text-[#0F1D3A]">{aud.action}</span> — {aud.reason}
                      <div className="text-slate-500 font-mono text-[10px]">
                        {aud.previousValue} ← {aud.newValue}
                      </div>
                    </div>
                    <div className="text-left text-[10px] text-slate-500">
                      <div>{aud.performedByUserName}</div>
                      <div className="font-mono">{formatDate(aud.timestamp)}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* COMMAND 34: Invoice Documents & Attachments */}
            <EntityAttachmentsPanel
              snapshot={snapshot}
              entityType={
                inspectedInvoice.partyType === 'CUSTOMER' ? 'CUSTOMER_INVOICE' : 'SUPPLIER_INVOICE'
              }
              entityId={inspectedInvoice.id}
              referenceCode={inspectedInvoice.invoiceNumber}
              entityDisplayName={
                inspectedInvoice.partyType === 'CUSTOMER'
                  ? `${inspectedInvoice.invoiceNumber} — ${(inspectedInvoice as CustomerInvoice).customerName}`
                  : `${inspectedInvoice.invoiceNumber} — ${(inspectedInvoice as SupplierInvoice).supplierName}`
              }
              compact
            />

            {/* COMMAND 35: Contextual Invoice Archiving */}
            <div className="flex items-center justify-between pt-2 border-t border-slate-100">
              <span className="text-[11px] text-slate-500">
                الأرشفة تنظيمية فقط وتبقي الفاتورة محفوظة ضمن التقارير المالية وأعمار الديون.
              </span>
              <RecordArchiveActionButton
                snapshot={snapshot}
                entityType={
                  inspectedInvoice.partyType === 'CUSTOMER' ? 'CUSTOMER_INVOICE' : 'SUPPLIER_INVOICE'
                }
                entityId={inspectedInvoice.id}
                compact
              />
            </div>
          </div>
        )}
      </UnifiedModal>

      {/* MODAL 3: UPDATE DUE DATE */}
      <UnifiedModal
        open={Boolean(dueDateTarget)}
        onClose={() => setDueDateTarget(null)}
        title={
          dueDateTarget
            ? `تحديث تاريخ الاستحقاق للفاتورة (${dueDateTarget.invoiceNumber})`
            : ''
        }
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setDueDateTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              data-testid="btn-confirm-due-date-update"
              onClick={handleConfirmDueDateUpdate}
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold cursor-pointer"
            >
              حفظ وتوثيق تاريخ الاستحقاق
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div>
            <label className="block font-bold mb-1">شرط الدفع الجديد</label>
            <select
              data-testid="modal-due-date-term-select"
              value={dueDateTermCode}
              onChange={(e) => setDueDateTermCode(e.target.value as InvoicePaymentTermCode)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white font-bold"
            >
              {PAYMENT_TERMS_LIST.map((t) => (
                <option key={t} value={t}>
                  {getPaymentTermLabelAr(t)}
                </option>
              ))}
            </select>
          </div>
          {dueDateTermCode === 'CUSTOM' && (
            <div>
              <label className="block font-bold mb-1">تاريخ الاستحقاق المخصص</label>
              <input
                type="date"
                data-testid="modal-due-date-custom-input"
                value={dueDateCustom}
                onChange={(e) => setDueDateCustom(e.target.value)}
                className="w-full font-mono border border-slate-300 rounded-lg px-3 py-2"
              />
            </div>
          )}
          <div>
            <label className="block font-bold mb-1">سبب تعديل تاريخ الاستحقاق (إلزامي)</label>
            <input
              type="text"
              data-testid="modal-due-date-reason-input"
              value={dueDateReason}
              onChange={(e) => setDueDateReason(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
        </div>
      </UnifiedModal>

      {/* MODAL 4: VOID INVOICE */}
      <UnifiedModal
        open={Boolean(voidTarget)}
        onClose={() => setVoidTarget(null)}
        title={voidTarget ? `إلغاء الفاتورة (${voidTarget.invoiceNumber}) — VOID` : ''}
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setVoidTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
            >
              تراجع
            </button>
            <button
              type="button"
              data-testid="btn-confirm-void-invoice"
              onClick={handleConfirmVoidInvoice}
              className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              تأكيد إلغاء الفاتورة (VOID)
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-600">
            إلغاء الفاتورة يحول حالتها إلى (VOID) ويجعل رصيدها القائم صفراً مع الاحتفاظ بسجلها التاريخي الكامل.
          </p>
          <div>
            <label className="block font-bold mb-1">سبب إلغاء الفاتورة (إلزامي)</label>
            <input
              type="text"
              data-testid="modal-void-reason-input"
              value={voidReason}
              onChange={(e) => setVoidReason(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
        </div>
      </UnifiedModal>

      {/* MODAL 5: CREDIT NOTE / ADJUSTMENT */}
      <UnifiedModal
        open={Boolean(creditNoteTarget)}
        onClose={() => setCreditNoteTarget(null)}
        title={
          creditNoteTarget
            ? `إشعار دائن / مدين على الفاتورة (${creditNoteTarget.invoiceNumber})`
            : ''
        }
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCreditNoteTarget(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              data-testid="btn-confirm-credit-note"
              onClick={handleConfirmCreditNote}
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-bold cursor-pointer"
            >
              تطبيق وتوثيق الإشعار
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-slate-600 text-[11px]">
            يُحفظ سجل الإشعار بشكل مستقل (Append-only) دون تعديل لقطة الفاتورة الأصلية.
          </div>
          <div>
            <label className="block font-bold mb-1">نوع الإشعار</label>
            <select
              value={creditNoteDirection}
              onChange={(e) =>
                setCreditNoteDirection(e.target.value as 'REDUCE_TOTAL' | 'INCREASE_TOTAL')
              }
              className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white font-bold"
            >
              <option value="REDUCE_TOTAL">إشعار دائن تخفيض قيمة الفاتورة (Credit Note)</option>
              <option value="INCREASE_TOTAL">إشعار مدين زيادة قيمة الفاتورة (Debit Note)</option>
            </select>
          </div>
          <div>
            <label className="block font-bold mb-1">
              المبلغ الإجمالي للإشعار ({creditNoteTarget?.currency})
            </label>
            <input
              type="number"
              data-testid="modal-credit-note-amount"
              min={1}
              step="0.01"
              value={creditNoteAmount}
              onChange={(e) => setCreditNoteAmount(Number(e.target.value))}
              className="w-full font-mono border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
          <div>
            <label className="block font-bold mb-1">أسلوب احتساب أثر الضريبة</label>
            <select
              value={creditNoteBreakdownMode}
              onChange={(e) =>
                setCreditNoteBreakdownMode(e.target.value as 'PROPORTIONAL' | 'EXPLICIT')
              }
              className="w-full border border-slate-300 rounded-lg px-3 py-2 bg-white font-bold"
            >
              <option value="PROPORTIONAL">توزيع تناسبي تلقائي من لقطة الفاتورة الأصلية</option>
              <option value="EXPLICIT">تفصيل صريح (تحديد الصافي والضريبة يدوياً)</option>
            </select>
          </div>
          {creditNoteBreakdownMode === 'EXPLICIT' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div>
                <label className="block text-[11px] font-bold mb-1">صافي التعديل</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={creditNoteExplicitNet}
                  onChange={(e) => setCreditNoteExplicitNet(Number(e.target.value))}
                  className="w-full font-mono border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">أثر الضريبة</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={creditNoteExplicitTax}
                  onChange={(e) => setCreditNoteExplicitTax(Number(e.target.value))}
                  className="w-full font-mono border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                />
              </div>
              {creditNoteTarget?.partyType === 'CUSTOMER' && (
                <div>
                  <label className="block text-[11px] font-bold mb-1">ضرائب عابرة</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={creditNoteExplicitPassThrough}
                    onChange={(e) => setCreditNoteExplicitPassThrough(Number(e.target.value))}
                    className="w-full font-mono border border-slate-300 rounded-lg px-2 py-1.5 bg-white"
                  />
                </div>
              )}
            </div>
          )}
          <div>
            <label className="block font-bold mb-1">السبب الموثق (إلزامي)</label>
            <input
              type="text"
              data-testid="modal-credit-note-reason"
              value={creditNoteReason}
              onChange={(e) => setCreditNoteReason(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
        </div>
      </UnifiedModal>

      {/* MODAL 6: REVERSE PAYMENT ALLOCATION */}
      <UnifiedModal
        open={Boolean(reverseAllocId)}
        onClose={() => setReverseAllocId(null)}
        title="عكس وفك تخصيص الدفعة عن الفاتورة"
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setReverseAllocId(null)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold cursor-pointer"
            >
              تراجع
            </button>
            <button
              type="button"
              data-testid="btn-confirm-reverse-allocation"
              onClick={handleConfirmReverseAllocation}
              className="px-4 py-2 rounded-lg bg-rose-700 text-white text-xs font-bold cursor-pointer"
            >
              تأكيد عكس التخصيص
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs">
          <p className="text-slate-600">
            سيتم فك ارتباط المبلغ المخصص من الفاتورة وإعادته إلى الرصيد المتاح للدفعة دون حذف سند الدفعة الأصلي.
          </p>
          <div>
            <label className="block font-bold mb-1">سبب عكس التخصيص (إلزامي)</label>
            <input
              type="text"
              data-testid="modal-reverse-alloc-reason"
              value={reverseAllocReason}
              onChange={(e) => setReverseAllocReason(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2"
            />
          </div>
        </div>
      </UnifiedModal>
    </div>
  );
};
