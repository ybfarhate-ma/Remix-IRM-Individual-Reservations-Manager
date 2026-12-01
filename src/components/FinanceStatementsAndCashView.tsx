import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Eye,
  FileSpreadsheet,
  FileText,
  HelpCircle,
  Layers,
  Loader2,
  Paperclip,
  Percent,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  RotateCcw,
  Scale,
  ShieldCheck,
  Sliders,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type {
  CostAmendmentRecord,
  CurrencyCode,
  CustomerReservation,
  FinancialCorrectionType,
  FinancialReconciliationSummary,
  MultiInvoicePaymentAllocationRequest,
  NavigationModuleId,
  Payment,
  PaymentMethod,
  ReservationProfitabilityDetail,
  TransactionResult,
} from '../types/irm';
import { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  buildPartyStatementByCurrency,
  calculateCustomerCreditExposureForCurrencyPure,
  getCreditStatusLabelAr,
  resolveDocumentedExchangeRatePure,
  summarizeProfitabilityByCurrencyPure,
} from '../services/irmEngine';
import { formatDate, formatMoney } from '../utils/formatDate';
import {
  useUiDensity,
  CollapsibleSection,
  ContextualSideDrawer,
  EmptyState,
  EnterpriseKpiCard,
  EnterpriseSectionCard,
  UnifiedModal,
  FeedbackBanner,
} from '../utils/irmUiHelpers';
import { exportToExcelSpreadsheet } from '../services/exportService';
import { PrintableDocumentPayload } from './PrintableDocumentModal';
import { QuickEntityModal } from './QuickEntityModal';
import { CashBankAndExpensesPanel } from './CashBankAndExpensesPanel';
import { InvoicesAndAgingPanel } from './InvoicesAndAgingPanel';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';
import type { QuickAction } from '../App';
import {
  resolveExportDatasetPure,
  type ExportDatasetScope,
  type TableColumnSchema,
} from '../services/personalizedWorkspaceService';
import {
  EnterpriseWorkspaceToolbar,
  usePersonalizedTableWorkspace,
  type SystemViewPreset,
} from './EnterpriseWorkspaceToolbar';

const STATEMENT_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'date', labelAr: 'التاريخ', required: true, defaultVisible: true, defaultWidthPx: 115, mandatoryForAccountingExport: true },
  { id: 'referenceNumber', labelAr: 'رقم العملية', required: true, defaultVisible: true, defaultWidthPx: 135, mandatoryForAccountingExport: true },
  { id: 'typeLabelAr', labelAr: 'نوع الحركة', defaultVisible: true, defaultWidthPx: 135, mandatoryForAccountingExport: true },
  { id: 'description', labelAr: 'الوصف والبيان', defaultVisible: true, defaultWidthPx: 230 },
  { id: 'debit', labelAr: 'مدين (Debit)', required: true, defaultVisible: true, defaultWidthPx: 140, mandatoryForAccountingExport: true },
  { id: 'credit', labelAr: 'دائن (Credit)', required: true, defaultVisible: true, defaultWidthPx: 140, mandatoryForAccountingExport: true },
  { id: 'runningBalance', labelAr: 'الرصيد المتحرك', required: true, defaultVisible: true, defaultWidthPx: 155, mandatoryForAccountingExport: true },
  { id: 'equivalentSAR', labelAr: 'المعادل الموثق (SAR)', defaultVisible: false, defaultWidthPx: 150 },
];

const STATEMENT_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كامل كشف الحساب', filters: { lineFilter: 'ALL' } },
  { id: 'DEBITS_ONLY', nameAr: 'حركات مدينة فقط (فواتير/رسوم)', filters: { lineFilter: 'DEBITS_ONLY' } },
  { id: 'CREDITS_ONLY', nameAr: 'حركات دائنة فقط (دفعات/تحصيل)', filters: { lineFilter: 'CREDITS_ONLY' } },
];

const PAYMENTS_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'referenceNumber', labelAr: 'رقم السند', required: true, defaultVisible: true, defaultWidthPx: 135 },
  { id: 'date', labelAr: 'التاريخ', required: true, defaultVisible: true, defaultWidthPx: 115 },
  { id: 'partyName', labelAr: 'الطرف / الحجز', required: true, defaultVisible: true, defaultWidthPx: 195 },
  { id: 'direction', labelAr: 'الاتجاه', required: true, defaultVisible: true, defaultWidthPx: 130 },
  { id: 'amount', labelAr: 'المبلغ الأصلي', required: true, defaultVisible: true, defaultWidthPx: 145 },
  { id: 'refunded', labelAr: 'المسترد', defaultVisible: true, defaultWidthPx: 120 },
  { id: 'occVersion', labelAr: 'إصدار السجل (OCC)', defaultVisible: false, defaultWidthPx: 120 },
  { id: 'idempotencyKey', labelAr: 'مفتاح عدم التكرار', defaultVisible: false, defaultWidthPx: 175 },
  { id: 'receipt', labelAr: 'الإيصال الرسمي (1:1)', required: true, defaultVisible: true, defaultWidthPx: 185 },
  { id: 'refundAction', labelAr: 'رد الأموال', defaultVisible: true, defaultWidthPx: 125 },
  { id: 'correctionAction', labelAr: 'المرفقات والتصحيح الموثق', required: true, defaultVisible: true, defaultWidthPx: 215 },
];

const PAYMENTS_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كافة السندات المالية', filters: { direction: 'ALL', currency: 'ALL' } },
  { id: 'INBOUND', nameAr: 'تحصيلات العملاء فقط', filters: { direction: 'INBOUND_FROM_CUSTOMER', currency: 'ALL' } },
  { id: 'OUTBOUND', nameAr: 'سداد الموردين فقط', filters: { direction: 'OUTBOUND_TO_SUPPLIER', currency: 'ALL' } },
  { id: 'SAR_ONLY', nameAr: 'سندات الريال (SAR)', filters: { direction: 'ALL', currency: 'SAR' } },
  { id: 'MAD_ONLY', nameAr: 'سندات الدرهم (MAD)', filters: { direction: 'ALL', currency: 'MAD' } },
];

interface FinanceStatementsAndCashViewProps {
  mode: 'FINANCE' | 'CASH_BANKS';
  snapshot: IrmDatabaseSnapshot;
  selectedPartyId: string | null;
  quickAction?: QuickAction;
  onClearQuickAction?: () => void;
  onNavigate?: (module: NavigationModuleId, entityId?: string) => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
}

export const FinanceStatementsAndCashView: React.FC<FinanceStatementsAndCashViewProps> = ({
  mode,
  snapshot,
  selectedPartyId,
  quickAction,
  onClearQuickAction,
  onNavigate,
  onOpenPrintModal,
}) => {
  const { tokens: density, mode: densityMode, setMode: setDensityMode } = useUiDensity();

  const [stmtPartyType, setStmtPartyType] = useState<'CUSTOMER' | 'SUPPLIER'>('CUSTOMER');
  const [stmtPartyId, setStmtPartyId] = useState<string>(selectedPartyId || snapshot.customers[0]?.id || '');
  const [stmtCurrency, setStmtCurrency] = useState<CurrencyCode>('SAR');
  const [showEquivalentSAR, setShowEquivalentSAR] = useState<boolean>(true);
  const [stmtLineFilter, setStmtLineFilter] = useState<'ALL' | 'DEBITS_ONLY' | 'CREDITS_ONLY'>('ALL');
  const [stmtSearchQuery, setStmtSearchQuery] = useState<string>('');
  const [stmtExportScope, setStmtExportScope] = useState<ExportDatasetScope>('FILTERED_DATASET');
  const [paymentDirectionFilter, setPaymentDirectionFilter] = useState<'ALL' | 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER'>('ALL');
  const [paymentCurrencyFilter, setPaymentCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');
  const [paymentSearchQuery, setPaymentSearchQuery] = useState<string>('');
  const [inspectedStatementLineId, setInspectedStatementLineId] = useState<string | null>(null);
  const [statementLineDrawerOpen, setStatementLineDrawerOpen] = useState<boolean>(false);

  const activeUser = irmRepository.getActiveUser();
  const currentUserId = activeUser?.id || 'USR-SUPER-ADMIN';

  const statementWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'finance_statement_table',
    module: 'FINANCE',
    schema: STATEMENT_TABLE_SCHEMA,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: STATEMENT_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setStmtSearchQuery(view.searchQuery);
      if (view.densityMode) setDensityMode(view.densityMode);
      const lf = view.filters?.lineFilter;
      if (lf === 'ALL' || lf === 'DEBITS_ONLY' || lf === 'CREDITS_ONLY') {
        setStmtLineFilter(lf);
      }
      const cur = view.filters?.currency;
      if (cur === 'SAR' || cur === 'MAD') setStmtCurrency(cur);
    },
  });

  const paymentsWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'finance_payments_table',
    module: 'FINANCE',
    schema: PAYMENTS_TABLE_SCHEMA,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: PAYMENTS_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setPaymentSearchQuery(view.searchQuery);
      if (view.densityMode) setDensityMode(view.densityMode);
      const dir = view.filters?.direction;
      if (dir === 'ALL' || dir === 'INBOUND_FROM_CUSTOMER' || dir === 'OUTBOUND_TO_SUPPLIER') {
        setPaymentDirectionFilter(dir);
      }
      const cur = view.filters?.currency;
      if (cur === 'ALL' || cur === 'SAR' || cur === 'MAD') {
        setPaymentCurrencyFilter(cur);
      }
    },
  });

  // Record Payment Modal State + Order 03 Idempotency Key
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [payDirection, setPayDirection] = useState<'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER'>('INBOUND_FROM_CUSTOMER');
  const [payPartyId, setPayPartyId] = useState(snapshot.customers[0]?.id ?? '');
  const [payReservationId, setPayReservationId] = useState<string>(snapshot.reservations[0]?.id ?? '');
  const [payAmount, setPayAmount] = useState<number>(2000);
  const [payCurrency, setPayCurrency] = useState<CurrencyCode>('SAR');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [payAccountId, setPayAccountId] = useState<string>('ACC-BANK-SAR');
  const [payNotes, setPayNotes] = useState<string>('');
  const [payIdempotencyKey, setPayIdempotencyKey] = useState<string>(() => `IDEM-PAY-${Date.now()}`);
  const [payResult, setPayResult] = useState<TransactionResult | null>(null);
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);
  const [paymentFieldErrors, setPaymentFieldErrors] = useState<{ [field: string]: string }>({});

  // Stacked Floating Quick-Add Party Modals (never close or reset open payment forms)
  const [showQuickCustomer, setShowQuickCustomer] = useState(false);
  const [quickCustomerTarget, setQuickCustomerTarget] = useState<'PAYMENT' | 'MULTI'>('PAYMENT');
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);

  // Refund Modal State (Order 03 + Command 28 Credit Override)
  const [refundTargetPayment, setRefundTargetPayment] = useState<Payment | null>(null);
  const [refundAmount, setRefundAmount] = useState<number>(500);
  const [refundReason, setRefundReason] = useState<string>('استرداد فرق سعر متفق عليه وموثق');
  const [refundIdempotencyKey, setRefundIdempotencyKey] = useState<string>('');
  const [refundCreditOverrideId, setRefundCreditOverrideId] = useState<string>('');
  const [refundResult, setRefundResult] = useState<TransactionResult | null>(null);
  const [attachmentsTargetPayment, setAttachmentsTargetPayment] = useState<Payment | null>(null);

  // Receipt / Ledger Feedback Banner (Order 03)
  const [ledgerActionResult, setLedgerActionResult] = useState<TransactionResult | null>(null);

  // Order 04 Section 3: Documented Error Correction Modal State (Reversal / Credit Note / Adjustment)
  const [correctionTargetPayment, setCorrectionTargetPayment] = useState<Payment | null>(null);
  const [correctionType, setCorrectionType] = useState<FinancialCorrectionType>('REVERSAL');
  const [correctionDelta, setCorrectionDelta] = useState<number>(-500);
  const [correctionReason, setCorrectionReason] = useState<string>(
    'تصحيح خطأ إدخال محاسبي عبر قيد عكسي موثق دون حذف العملية الأصلية (الأمر 04)'
  );
  const [correctionIdempotencyKey, setCorrectionIdempotencyKey] = useState<string>('');
  const [correctionResult, setCorrectionResult] = useState<TransactionResult | null>(null);

  // Exchange Rate Form State
  const [newSarToMadRate, setNewSarToMadRate] = useState<number>(
    snapshot.exchangeRates.find((r) => r.fromCurrency === 'SAR')?.rate ?? 2.65
  );
  const [fxSource, setFxSource] = useState<string>('تحديث يومي موثق');

  // Order 05 + Command 31: Finance Sub-Tabs
  const [financeTab, setFinanceTab] = useState<
    | 'STATEMENTS'
    | 'INVOICES_AND_AGING'
    | 'PAYMENTS'
    | 'MULTI_ALLOCATION'
    | 'PROFITABILITY'
    | 'RECONCILIATION'
  >('STATEMENTS');

  // Order 05 Section 4: Multi-Invoice Payment Allocation State
  const [multiCustomerId, setMultiCustomerId] = useState<string>(snapshot.customers[0]?.id ?? '');
  const [multiAmount, setMultiAmount] = useState<number>(10000);
  const [multiCurrency, setMultiCurrency] = useState<CurrencyCode>('SAR');
  const [multiAccountId, setMultiAccountId] = useState<string>('ACC-BANK-SAR');
  const [multiMethod, setMultiMethod] = useState<PaymentMethod>('BANK_TRANSFER');
  const [multiNotes, setMultiNotes] = useState<string>('توزيع دفعة مجمعة على فواتير متعددة');
  const [multiAllocations, setMultiAllocations] = useState<Record<string, number>>({});
  const [multiIdempotencyKey, setMultiIdempotencyKey] = useState<string>(() => `IDEM-MULTI-${Date.now()}`);
  const [multiResult, setMultiResult] = useState<TransactionResult | null>(null);

  // Order 05 Section 5: Cost Amendment Modal State
  const [amendTargetRes, setAmendTargetRes] = useState<CustomerReservation | null>(null);
  const [amendNewCost, setAmendNewCost] = useState<number>(0);
  const [amendReason, setAmendReason] = useState<string>('تعديل تكلفة التوريد من المورد بعد تأكيد الغرف');
  const [amendResult, setAmendResult] = useState<string | null>(null);
  const [profitCurrencyFilter, setProfitCurrencyFilter] = useState<'ALL' | 'SAR' | 'MAD'>('ALL');

  // Order 05 Section 5 & 6 Data
  const profitabilityList = useMemo(() => {
    return irmRepository.getReservationProfitabilityDetails();
  }, [snapshot.reservations, snapshot.costAmendments, snapshot.hotels]);

  const profitabilitySummaryByCurrency = useMemo(() => {
    return summarizeProfitabilityByCurrencyPure(profitabilityList);
  }, [profitabilityList]);

  const filteredProfitabilityList = useMemo(() => {
    if (profitCurrencyFilter === 'ALL') return profitabilityList;
    return profitabilityList.filter((p) => p.currency === profitCurrencyFilter);
  }, [profitabilityList, profitCurrencyFilter]);

  const documentedMadToSarInfo = useMemo(() => {
    return resolveDocumentedExchangeRatePure({
      exchangeRates: snapshot.exchangeRates,
      fromCurrency: 'MAD',
      toCurrency: 'SAR',
    });
  }, [snapshot.exchangeRates]);

  const reconciliationReport = useMemo(() => {
    return irmRepository.getFinancialReconciliationReport(newSarToMadRate);
  }, [snapshot, newSarToMadRate]);

  // Section 5.A: Independent Multi-Currency Financial Summary (Strictly separated SAR vs MAD)
  const multiCurrencySummary = useMemo(() => {
    const sarCustTxs = snapshot.customerTransactions.filter((t) => t.currency === 'SAR');
    const madCustTxs = snapshot.customerTransactions.filter((t) => t.currency === 'MAD');
    const sarSupTxs = snapshot.supplierTransactions.filter((t) => t.currency === 'SAR');
    const madSupTxs = snapshot.supplierTransactions.filter((t) => t.currency === 'MAD');

    const sarReceivables = Math.max(
      0,
      sarCustTxs.reduce((s, t) => s + t.debit - t.credit, 0)
    );
    const madReceivables = Math.max(
      0,
      madCustTxs.reduce((s, t) => s + t.debit - t.credit, 0)
    );
    const sarPayables = Math.max(
      0,
      sarSupTxs.reduce((s, t) => s + t.credit - t.debit, 0)
    );
    const madPayables = Math.max(
      0,
      madSupTxs.reduce((s, t) => s + t.credit - t.debit, 0)
    );

    const sarLiquidFunds = snapshot.financialAccounts
      .filter((a) => a.currency === 'SAR')
      .reduce((s, a) => s + a.currentBalance, 0);
    const madLiquidFunds = snapshot.financialAccounts
      .filter((a) => a.currency === 'MAD')
      .reduce((s, a) => s + a.currentBalance, 0);

    return {
      sarReceivables,
      madReceivables,
      sarPayables,
      madPayables,
      sarLiquidFunds,
      madLiquidFunds,
    };
  }, [snapshot.customerTransactions, snapshot.supplierTransactions, snapshot.financialAccounts]);

  const customerReservationsForMulti = useMemo(() => {
    return snapshot.reservations.filter((r) => r.customerId === multiCustomerId);
  }, [snapshot.reservations, multiCustomerId]);

  const totalMultiAllocated = useMemo(() => {
    return Object.values(multiAllocations).reduce((acc, val) => acc + (Number(val) || 0), 0);
  }, [multiAllocations]);

  const isOverAllocated = totalMultiAllocated > Number(multiAmount);
  const unallocatedCredit = Math.max(0, Number(multiAmount) - totalMultiAllocated);

  const handleRecordMultiInvoicePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    const allocRequests: MultiInvoicePaymentAllocationRequest[] = Object.entries(multiAllocations)
      .filter(([_, amt]) => Number(amt) > 0)
      .map(([resId, amt]) => ({ reservationId: resId, allocatedAmount: Number(amt) }));

    const selectedAccount = snapshot.financialAccounts.find((a) => a.id === multiAccountId);
    const res = await irmRepository.recordMultiInvoicePayment({
      customerId: multiCustomerId,
      paymentAmount: Number(multiAmount),
      currency: multiCurrency,
      method: multiMethod,
      financialAccountId: multiAccountId,
      allocations: allocRequests,
      notes: multiNotes,
      idempotencyKey: multiIdempotencyKey,
      expectedAccountVersion: selectedAccount?.version,
    });
    setMultiResult(res);
  };

  const handleAmendCostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!amendTargetRes) return;
    const res = await irmRepository.amendReservationCost({
      reservationId: amendTargetRes.id,
      newSupplyCost: Number(amendNewCost),
      reason: amendReason,
    });
    setAmendResult(res.messageAr);
    if (res.success) {
      setTimeout(() => {
        setAmendTargetRes(null);
        setAmendResult(null);
      }, 1500);
    }
  };

  // Active Statement Calculation (Strictly separated by currency: SAR or MAD)
  const activeStatement = useMemo(() => {
    const rawTx =
      stmtPartyType === 'CUSTOMER'
        ? snapshot.customerTransactions.filter((t) => t.customerId === stmtPartyId)
        : snapshot.supplierTransactions.filter((t) => t.supplierId === stmtPartyId);

    return buildPartyStatementByCurrency(rawTx, stmtCurrency);
  }, [stmtPartyType, stmtPartyId, stmtCurrency, snapshot.customerTransactions, snapshot.supplierTransactions]);

  const activePartyName = useMemo(() => {
    if (stmtPartyType === 'CUSTOMER') {
      return snapshot.customers.find((c) => c.id === stmtPartyId)?.fullName ?? 'العميل';
    }
    return snapshot.suppliers.find((s) => s.id === stmtPartyId)?.tradeName ?? 'المورد';
  }, [stmtPartyType, stmtPartyId, snapshot.customers, snapshot.suppliers]);

  const pickAccountForCurrency = (cur: CurrencyCode): string => {
    const match = snapshot.financialAccounts.find((a) => a.currency === cur && a.isActive);
    return match?.id ?? (cur === 'SAR' ? 'ACC-BANK-SAR' : 'ACC-BANK-MAD');
  };

  // Sync Statement Party & Currency whenever user navigates from Customers, Suppliers, or Reservations
  useEffect(() => {
    if (!selectedPartyId) return;
    const matchedSupplier = snapshot.suppliers.find((s) => s.id === selectedPartyId);
    if (matchedSupplier) {
      setStmtPartyType('SUPPLIER');
      setStmtPartyId(matchedSupplier.id);
      setStmtCurrency(matchedSupplier.defaultCurrency);
      setFinanceTab('STATEMENTS');
      return;
    }
    const matchedCustomer = snapshot.customers.find((c) => c.id === selectedPartyId);
    if (matchedCustomer) {
      setStmtPartyType('CUSTOMER');
      setStmtPartyId(matchedCustomer.id);
      setStmtCurrency(matchedCustomer.preferredCurrency);
      setFinanceTab('STATEMENTS');
    }
  }, [selectedPartyId, snapshot.suppliers, snapshot.customers]);

  // Handle cross-module QuickAction: "تحصيل دفعة" / "سداد دفعة" from Reservations, Customers, or Suppliers
  useEffect(() => {
    if (mode === 'FINANCE' && quickAction?.type === 'RECORD_PAYMENT') {
      const targetRes = quickAction.reservationId
        ? snapshot.reservations.find((r) => r.id === quickAction.reservationId)
        : undefined;
      if (targetRes) {
        setFinanceTab('PAYMENTS');
        setPayDirection('INBOUND_FROM_CUSTOMER');
        setPayPartyId(targetRes.customerId);
        setPayReservationId(targetRes.id);
        setPayCurrency(targetRes.currency);
        setPayAccountId(pickAccountForCurrency(targetRes.currency));
        setPayAmount(
          targetRes.remainingBalance > 0 ? targetRes.remainingBalance : targetRes.totalSellAmount
        );
        setPayNotes(`تحصيل دفعة للحجز ${targetRes.reservationNumber} — ${targetRes.leadGuestName}`);
        setPayIdempotencyKey(`IDEM-PAY-${Date.now()}`);
        setPayResult(null);
        setShowPaymentModal(true);
      } else if (quickAction.partyId) {
        const dir = quickAction.direction ?? 'INBOUND_FROM_CUSTOMER';
        setFinanceTab('PAYMENTS');
        setPayDirection(dir);
        setPayPartyId(quickAction.partyId);
        setPayReservationId('');
        if (dir === 'INBOUND_FROM_CUSTOMER') {
          const cust = snapshot.customers.find((c) => c.id === quickAction.partyId);
          const cur = cust?.preferredCurrency ?? 'SAR';
          setPayCurrency(cur);
          setPayAccountId(pickAccountForCurrency(cur));
          const stmt = buildPartyStatementByCurrency(
            snapshot.customerTransactions.filter((t) => t.customerId === quickAction.partyId),
            cur
          );
          setPayAmount(stmt.closingBalance > 0 ? stmt.closingBalance : 1000);
          setPayNotes(cust ? `تحصيل دفعة من العميل ${cust.fullName}` : 'تحصيل دفعة من عميل');
        } else {
          const sup = snapshot.suppliers.find((s) => s.id === quickAction.partyId);
          const cur = sup?.defaultCurrency ?? 'SAR';
          setPayCurrency(cur);
          setPayAccountId(pickAccountForCurrency(cur));
          const stmt = buildPartyStatementByCurrency(
            snapshot.supplierTransactions.filter((t) => t.supplierId === quickAction.partyId),
            cur
          );
          const payable = Math.max(0, stmt.totalCredit - stmt.totalDebit);
          setPayAmount(payable > 0 ? payable : 1000);
          setPayNotes(sup ? `سداد دفعة للمورد ${sup.tradeName}` : 'سداد دفعة لمورد');
        }
        setPayIdempotencyKey(`IDEM-PAY-${Date.now()}`);
        setPayResult(null);
        setShowPaymentModal(true);
      }
      onClearQuickAction?.();
    }
  }, [mode, quickAction]);

  // Filter reservations in Record Payment modal to the selected Customer or Supplier
  const eligibleReservationsForPayment = useMemo(() => {
    if (payDirection === 'INBOUND_FROM_CUSTOMER') {
      return snapshot.reservations.filter((r) => r.customerId === payPartyId);
    }
    return snapshot.reservations.filter((r) => r.supplierId === payPartyId);
  }, [snapshot.reservations, payDirection, payPartyId]);

  const handleAutoDistributeFifo = () => {
    let remainingPool = Math.max(0, Number(multiAmount) || 0);
    const nextAlloc: Record<string, number> = {};
    const sorted = [...customerReservationsForMulti].sort((a, b) =>
      a.checkIn.localeCompare(b.checkIn)
    );
    for (const r of sorted) {
      if (remainingPool <= 0) break;
      const due = Math.max(0, r.totalSellAmount - r.paidAmount);
      if (due <= 0) continue;
      const alloc = Math.min(due, remainingPool);
      nextAlloc[r.id] = Number(alloc.toFixed(2));
      remainingPool = Number((remainingPool - alloc).toFixed(2));
    }
    setMultiAllocations(nextAlloc);
  };

  const applyReservationToPaymentForm = (
    resId: string,
    direction: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER' = payDirection
  ) => {
    setPayReservationId(resId);
    if (!resId) return;
    const res = snapshot.reservations.find((r) => r.id === resId);
    if (!res) return;
    setPayCurrency(res.currency);
    setPayAccountId(pickAccountForCurrency(res.currency));
    if (direction === 'INBOUND_FROM_CUSTOMER') {
      setPayAmount(res.remainingBalance > 0 ? res.remainingBalance : res.totalSellAmount);
      setPayNotes(`تحصيل دفعة للحجز ${res.reservationNumber} — ${res.leadGuestName}`);
    } else {
      setPayAmount(res.actualSupplyCost ?? res.totalSupplyCost);
      setPayNotes(`سداد مستحقات توريد للحجز ${res.reservationNumber}`);
    }
  };

  const openNewPaymentModal = () => {
    const validParty =
      payDirection === 'INBOUND_FROM_CUSTOMER'
        ? (snapshot.customers.find((c) => c.id === payPartyId) ?? snapshot.customers[0])
        : (snapshot.suppliers.find((s) => s.id === payPartyId) ?? snapshot.suppliers[0]);
    if (validParty) {
      setPayPartyId(validParty.id);
      const cur: CurrencyCode =
        'preferredCurrency' in validParty ? validParty.preferredCurrency : validParty.defaultCurrency;
      setPayCurrency(cur);
      setPayAccountId(pickAccountForCurrency(cur));
    }
    setPayIdempotencyKey(`IDEM-PAY-${Date.now()}`);
    setPayResult(null);
    setPaymentFieldErrors({});
    setIsSubmittingPayment(false);
    setShowPaymentModal(true);
  };

  const handleOpenPaymentForCurrentStatementParty = () => {
    const isCust = stmtPartyType === 'CUSTOMER';
    const nextDir = isCust ? 'INBOUND_FROM_CUSTOMER' : 'OUTBOUND_TO_SUPPLIER';
    setPayDirection(nextDir);
    setPayPartyId(stmtPartyId);
    setPayReservationId('');
    setPayCurrency(stmtCurrency);
    setPayAccountId(pickAccountForCurrency(stmtCurrency));
    const bal = activeStatement.closingBalance;
    if (isCust) {
      setPayAmount(bal > 0 ? bal : 1000);
      setPayNotes(`تحصيل دفعة من العميل ${activePartyName} حسب كشف الحساب`);
    } else {
      const payable = Math.max(0, activeStatement.totalCredit - activeStatement.totalDebit);
      setPayAmount(payable > 0 ? payable : 1000);
      setPayNotes(`سداد دفعة للمورد ${activePartyName} حسب كشف الحساب`);
    }
    setPayIdempotencyKey(`IDEM-PAY-${Date.now()}`);
    setPayResult(null);
    setPaymentFieldErrors({});
    setIsSubmittingPayment(false);
    setShowPaymentModal(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingPayment) return;

    const errors: { [field: string]: string } = {};
    if (!payPartyId) {
      errors.payPartyId = 'يرجى تحديد الطرف (العميل أو المورد)';
    }
    if (!payAmount || Number(payAmount) <= 0) {
      errors.payAmount = 'يرجى إدخال مبلغ دفع صالح أكبر من الصفر';
    }
    if (!payAccountId) {
      errors.payAccountId = 'يرجى اختيار الحساب المالي المسحوب منه أو المودع فيه';
    }

    if (Object.keys(errors).length > 0) {
      setPaymentFieldErrors(errors);
      return;
    }

    setPaymentFieldErrors({});
    setIsSubmittingPayment(true);

    try {
      const selectedAccount = snapshot.financialAccounts.find((a) => a.id === payAccountId);
      const res = await irmRepository.recordPayment({
        direction: payDirection,
        partyId: payPartyId,
        reservationId: payReservationId || null,
        amount: Number(payAmount),
        currency: payCurrency,
        method: payMethod,
        financialAccountId: payAccountId,
        notes: payNotes,
        idempotencyKey: payIdempotencyKey,
        expectedAccountVersion: selectedAccount?.version,
      });
      setPayResult(res);
      if (res.success) {
        setPayIdempotencyKey(`IDEM-PAY-${Date.now()}`);
      }
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const handleIssueReceipt = async (payment: Payment) => {
    const res = await irmRepository.issuePaymentReceipt({
      paymentId: payment.id,
      idempotencyKey: `IDEM-RCPT-${payment.id}`,
      notes: `إيصال رسمي للعملية ${payment.referenceNumber}`,
    });
    setLedgerActionResult(res);
  };

  const openRefundModal = (payment: Payment) => {
    const maxRefundable = Math.max(0, payment.amount - (payment.refundedAmount ?? 0));
    setRefundTargetPayment(payment);
    setRefundAmount(maxRefundable > 0 ? Math.min(500, maxRefundable) : 0);
    setRefundReason('استرداد فرق تسوية معتمد');
    setRefundIdempotencyKey(`IDEM-REF-${payment.id}-${Date.now()}`);
    setRefundCreditOverrideId('');
    setRefundResult(null);
  };

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refundTargetPayment) return;
    const res = await irmRepository.refundPayment({
      paymentId: refundTargetPayment.id,
      refundAmount: Number(refundAmount),
      reason: refundReason,
      idempotencyKey: refundIdempotencyKey,
      expectedPaymentVersion: refundTargetPayment.version,
      creditOverrideApprovalId: refundCreditOverrideId || undefined,
    });
    setRefundResult(res);
    setLedgerActionResult(res);
  };

  const openCorrectionModal = (payment: Payment) => {
    setCorrectionTargetPayment(payment);
    setCorrectionType('REVERSAL');
    setCorrectionDelta(-Math.min(500, payment.amount));
    setCorrectionReason(
      `تصحيح خطأ محاسبي للسند ${payment.referenceNumber} مع الاحتفاظ بالسجل الأصلي والتصحيحي (الأمر 04)`
    );
    setCorrectionIdempotencyKey(`IDEM-CORR-${payment.id}-${Date.now()}`);
    setCorrectionResult(null);
  };

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!correctionTargetPayment) return;
    const res = await irmRepository.reverseOrCorrectPayment({
      originalPaymentId: correctionTargetPayment.id,
      correctionType,
      adjustmentDelta: correctionType === 'ADJUSTMENT' ? Number(correctionDelta) : undefined,
      reason: correctionReason,
      idempotencyKey: correctionIdempotencyKey,
    });
    setCorrectionResult(res);
    setLedgerActionResult(res);
  };

  const renderOutcomeBadge = (res: TransactionResult | null) => {
    if (!res) return null;
    const isDuplicateOrConflict =
      res.outcomeStatus === 'ALREADY_PROCESSED' || res.outcomeStatus === 'CONFLICT';
    const badgeColors: Record<TransactionResult['outcomeStatus'], string> = {
      COMPLETED: 'bg-emerald-50 border-emerald-300 text-emerald-900',
      ALREADY_PROCESSED: 'bg-amber-50 border-amber-400 text-amber-950',
      CONFLICT: 'bg-rose-50 border-rose-400 text-rose-950',
      FAILED: 'bg-rose-50 border-rose-300 text-rose-900',
      NEEDS_REVIEW: 'bg-purple-50 border-purple-300 text-purple-900',
    };
    return (
      <div className="space-y-2">
        {isDuplicateOrConflict && (
          <div
            data-testid="duplicate-transaction-error-banner"
            className="p-3 rounded-xl border-2 border-[#6E1423] bg-rose-50 text-[#6E1423] text-xs font-bold space-y-1"
          >
            <div>
              ⛔ رسالة خطأ منع التكرار المحاسبي (Idempotency Protection): تم اكتشاف عملية مالية مكررة في السجل المالي بنفس المفتاح ({res.idempotencyKey})!
            </div>
            <div className="font-normal text-slate-800">
              تم رفض تسجيل قيد محاسبي مكرر وحماية أرصدة الصندوق وكشف الحساب من الازدواجية.
            </div>
          </div>
        )}
        <div
          data-testid="transaction-outcome-banner"
          className={`p-3 rounded-xl border text-xs space-y-1 ${badgeColors[res.outcomeStatus]}`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold">
              حالة العملية: {res.outcomeLabelAr} ({res.outcomeStatus})
            </span>
            <span className="font-mono text-[11px]">Key: {res.idempotencyKey}</span>
          </div>
          <div>{res.messageAr}</div>
        </div>
      </div>
    );
  };

  const handlePrintStatement = () => {
    const docType = stmtPartyType === 'CUSTOMER' ? 'CUSTOMER_STATEMENT' : 'SUPPLIER_STATEMENT';
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === docType) ?? snapshot.documentTemplates[0];

    onOpenPrintModal({
      titleAr: `كشف حساب ${stmtPartyType === 'CUSTOMER' ? 'عميل / وكالة أسفار' : 'مورد فندقي'} (${stmtCurrency})`,
      subtitleAr: `الطرف: ${activePartyName} — العملة المستقلة: ${stmtCurrency}`,
      referenceCode: `STMT-${stmtCurrency}-${Date.now().toString().slice(-4)}`,
      issueDate: new Date().toISOString().slice(0, 10),
      template: tpl,
      metaPairs: [
        { label: 'اسم الطرف', value: activePartyName },
        { label: 'العملة المحاسبية', value: `${stmtCurrency} (كشف مستقل دون خلط العملات)` },
        { label: 'إجمالي مدين (Debit)', value: formatMoney(activeStatement.totalDebit, stmtCurrency) },
        { label: 'إجمالي دائن (Credit)', value: formatMoney(activeStatement.totalCredit, stmtCurrency) },
      ],
      columns: [
        { key: 'date', headerAr: 'التاريخ' },
        { key: 'referenceNumber', headerAr: 'رقم العملية' },
        { key: 'typeLabelAr', headerAr: 'نوع الحركة' },
        { key: 'description', headerAr: 'البيان والوصف' },
        { key: 'debit', headerAr: 'مدين' },
        { key: 'credit', headerAr: 'دائن' },
        { key: 'runningBalance', headerAr: `الرصيد المتحرك (${stmtCurrency})` },
      ],
      rows: activeStatement.lines.map((l) => ({
        date: formatDate(l.date),
        referenceNumber: l.referenceNumber,
        typeLabelAr: l.typeLabelAr,
        description: l.description,
        debit: formatMoney(l.debit, l.currency),
        credit: formatMoney(l.credit, l.currency),
        runningBalance: formatMoney(l.runningBalance, l.currency),
      })),
      summaryPairs: [
        { label: 'الرصيد الافتتاحي', value: formatMoney(activeStatement.openingBalance, stmtCurrency) },
        { label: 'الرصيد الختامي النهائي', value: formatMoney(activeStatement.closingBalance, stmtCurrency) },
      ],
    });
  };

  const handlePrintPaymentReceipt = (payment: Payment) => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'PAYMENT_RECEIPT') ?? snapshot.documentTemplates[0];

    const isCustomer = payment.direction === 'INBOUND_FROM_CUSTOMER';
    const titleAr = isCustomer ? 'سند قبض رسمي (إيصال استلام نقدية / تحويل)' : 'سند صرف رسمي (إيصال سداد مورد)';

    onOpenPrintModal({
      titleAr,
      subtitleAr: `سند رقم: ${payment.receiptNumber || payment.referenceNumber} — الطرف: ${payment.partyName}`,
      referenceCode: payment.receiptNumber || payment.referenceNumber,
      issueDate: payment.date || new Date().toISOString().slice(0, 10),
      template: tpl,
      metaPairs: [
        { label: 'رقم الإيصال / السند', value: payment.receiptNumber || payment.referenceNumber },
        { label: 'اسم الطرف', value: payment.partyName },
        { label: 'نوع المعاملة', value: isCustomer ? 'قبض من عميل' : 'صرف لمورد' },
        {
          label: 'طريقة الدفع',
          value:
            payment.method === 'CASH'
              ? 'نقداً (خزينة)'
              : payment.method === 'BANK_TRANSFER'
              ? 'تحويل بنكي'
              : payment.method === 'DEPOSIT'
              ? 'إيداع بنكي مباشر'
              : payment.method === 'CHEQUE'
              ? 'شيك مصرفي'
              : 'بطاقة بنكية / إلكترونية',
        },
        { label: 'الحساب المالي المودع به/المسحوب منه', value: payment.financialAccountId },
        { label: 'المبلغ بالأرقام', value: formatMoney(payment.amount, payment.currency) },
        {
          label: 'الحجز المرتبط',
          value: payment.reservationId
            ? snapshot.reservations.find((r) => r.id === payment.reservationId)?.reservationNumber ||
              payment.reservationId
            : 'دفعة عامة على الحساب',
        },
        { label: 'مفتاح الحماية (Idempotency)', value: payment.idempotencyKey || 'IDEM-VERIFIED' },
      ],
      columns: [
        { key: 'item', headerAr: 'البند / البيان' },
        { key: 'details', headerAr: 'التفاصيل والوصف' },
        { key: 'amount', headerAr: 'المبلغ' },
      ],
      rows: [
        {
          item: isCustomer ? 'دفعة نقدية / تحويل عن حجز' : 'دفعة سداد مورد عن حجز',
          details: payment.notes || `دفعة مسجلة للطرف ${payment.partyName} برقم مرجعي ${payment.referenceNumber}`,
          amount: formatMoney(payment.amount, payment.currency),
        },
      ],
    });
  };

  const filteredStatementLines = useMemo(() => {
    const q = stmtSearchQuery.trim().toLowerCase();
    return activeStatement.lines.filter((line) => {
      if (stmtLineFilter === 'DEBITS_ONLY' && line.debit <= 0) return false;
      if (stmtLineFilter === 'CREDITS_ONLY' && line.credit <= 0) return false;
      if (!q) return true;
      return (
        line.referenceNumber.toLowerCase().includes(q) ||
        line.description.toLowerCase().includes(q) ||
        line.typeLabelAr.toLowerCase().includes(q)
      );
    });
  }, [activeStatement.lines, stmtLineFilter, stmtSearchQuery]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearchQuery.trim().toLowerCase();
    return snapshot.payments.filter((pay) => {
      if (paymentDirectionFilter !== 'ALL' && pay.direction !== paymentDirectionFilter) return false;
      if (paymentCurrencyFilter !== 'ALL' && pay.currency !== paymentCurrencyFilter) return false;
      if (!q) return true;
      return (
        pay.referenceNumber.toLowerCase().includes(q) ||
        pay.partyName.toLowerCase().includes(q) ||
        (pay.receiptNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [snapshot.payments, paymentDirectionFilter, paymentCurrencyFilter, paymentSearchQuery]);

  const handleExportStatementExcel = () => {
    const exportResolution = resolveExportDatasetPure({
      scope: stmtExportScope,
      completeRows: activeStatement.lines,
      filteredRows: filteredStatementLines,
      schema: STATEMENT_TABLE_SCHEMA,
      preferences: statementWorkspace.columns,
      enforceMandatoryAccountingColumns: true,
    });
    const exportColMap: Record<string, { key: string; headerAr: string }> = {
      date: { key: 'date', headerAr: 'التاريخ' },
      referenceNumber: { key: 'referenceNumber', headerAr: 'رقم المرجع' },
      typeLabelAr: { key: 'typeLabelAr', headerAr: 'نوع العملية' },
      description: { key: 'description', headerAr: 'البيان' },
      debit: { key: 'debit', headerAr: 'مدين' },
      credit: { key: 'credit', headerAr: 'دائن' },
      runningBalance: { key: 'runningBalance', headerAr: `الرصيد المتحرك (${stmtCurrency})` },
      equivalentSAR: { key: 'equivalentSAR', headerAr: 'المعادل الموثق (SAR)' },
    };
    const resolvedCols = exportResolution.columns
      .map((c) => exportColMap[c.id])
      .filter((c): c is { key: string; headerAr: string } => Boolean(c));

    exportToExcelSpreadsheet({
      fileName: `IRM_Statement_${stmtPartyId}_${stmtCurrency}_${stmtExportScope}`,
      sheetName: `كشف حساب ${stmtCurrency}`,
      titleAr: `كشف حساب ${activePartyName} (${stmtCurrency})`,
      columns: resolvedCols,
      rows: exportResolution.rows.map((l) => ({
        date: formatDate(l.date),
        referenceNumber: l.referenceNumber,
        typeLabelAr: l.typeLabelAr,
        description: l.description,
        debit: l.debit,
        credit: l.credit,
        runningBalance: l.runningBalance,
        equivalentSAR: l.equivalentBalanceSAR,
      })),
      businessProfile: snapshot.businessProfile,
    });
  };

  if (mode === 'CASH_BANKS') {
    return (
      <CashBankAndExpensesPanel
        snapshot={snapshot}
        onNavigate={onNavigate}
        onOpenPrintModal={onOpenPrintModal}
      />
    );
  }

  // ============================================================================
  // FINANCIAL ACCOUNTS, MULTI-CURRENCY & STATEMENTS OF ACCOUNT (Section 11 & 13 + Order 03)
  // ============================================================================
  return (
    <div className={density.sectionGap}>
      {/* Header Bar */}
      <div className={`flex flex-wrap items-center justify-between gap-3 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}>
        <div>
          <h2 className="text-base font-bold text-[#0F1D3A]">
            الإدارة المالية وكشوف الحسابات المستقلة (SAR & MAD Financial Center)
          </h2>
          <p className="text-[11px] text-slate-600 mt-0.5">
            تسجيل المدفوعات والتحصيلات، إصدار الإيصالات (1:1)، استرداد الأموال، أسعار الصرف التاريخية، واستخراج كشوف الحسابات بحماية ذرية ضد التكرار (الأمر 03)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {onNavigate && (
            <>
              <button
                type="button"
                data-testid="finance-quick-nav-cash-banks"
                onClick={() => onNavigate('CASH_BANKS')}
                className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Wallet className="w-3.5 h-3.5 text-[#0D684E]" />
                <span>الصندوق والبنوك</span>
              </button>
              <button
                type="button"
                data-testid="finance-quick-nav-tax-center"
                onClick={() => onNavigate('TAX_CENTER')}
                className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <Percent className="w-3.5 h-3.5 text-[#6E1423]" />
                <span>الضرائب والالتزامات</span>
              </button>
              <button
                type="button"
                data-testid="finance-quick-nav-commissions"
                onClick={() => onNavigate('COMMISSIONS')}
                className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
              >
                <TrendingUp className="w-3.5 h-3.5 text-[#C9A84C]" />
                <span>العمولات والشركاء</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={openNewPaymentModal}
            className="px-3.5 py-1.5 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>تسجيل دفعة / تحصيل مالي جديد</span>
          </button>
        </div>
      </div>

      {/* Section 5.A: Top Compact Multi-Currency Financial Summary Strip (SAR Strictly Separated from MAD) */}
      <div
        data-testid="multi-currency-financial-summary-strip"
        className="grid grid-cols-1 lg:grid-cols-2 gap-3"
      >
        {/* SAR Independent Balance Card */}
        <div className="bg-white rounded-xl border border-[#E2E0D8] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] text-[#C9A84C] font-mono font-bold">
              SAR — الريال السعودي
            </span>
            <span className="text-slate-500 text-[11px]">أرصدة مستقلة</span>
          </div>
          <div className="grid grid-cols-3 gap-4 font-mono tabular-nums flex-1 min-w-[260px]">
            <div>
              <span className="font-sans text-[11px] text-slate-500 block">ذمم العملاء (لنا)</span>
              <strong className="text-[#0F1D3A]">{formatMoney(multiCurrencySummary.sarReceivables, 'SAR')}</strong>
            </div>
            <div>
              <span className="font-sans text-[11px] text-slate-500 block">مستحقات الموردين (علينا)</span>
              <strong className="text-[#6E1423]">{formatMoney(multiCurrencySummary.sarPayables, 'SAR')}</strong>
            </div>
            <div>
              <span className="font-sans text-[11px] text-slate-500 block">سيولة الصندوق والبنك</span>
              <strong className="text-[#0D684E]">{formatMoney(multiCurrencySummary.sarLiquidFunds, 'SAR')}</strong>
            </div>
          </div>
        </div>

        {/* MAD Independent Balance Card */}
        <div className="bg-white rounded-xl border border-[#E2E0D8] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-1 rounded-lg bg-[#6E1423] text-white font-mono font-bold">
              MAD — الدرهم المغربي
            </span>
            <span className="text-slate-500 text-[11px]">أرصدة مستقلة</span>
          </div>
          <div className="grid grid-cols-3 gap-4 font-mono tabular-nums flex-1 min-w-[260px]">
            <div>
              <span className="font-sans text-[11px] text-slate-500 block">ذمم العملاء (لنا)</span>
              <strong className="text-[#0F1D3A]">{formatMoney(multiCurrencySummary.madReceivables, 'MAD')}</strong>
            </div>
            <div>
              <span className="font-sans text-[11px] text-slate-500 block">مستحقات الموردين (علينا)</span>
              <strong className="text-[#6E1423]">{formatMoney(multiCurrencySummary.madPayables, 'MAD')}</strong>
            </div>
            <div>
              <span className="font-sans text-[11px] text-slate-500 block">سيولة الصندوق والبنك</span>
              <strong className="text-[#0D684E]">{formatMoney(multiCurrencySummary.madLiquidFunds, 'MAD')}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Collapsible Regulatory Disclaimer & Collapsible Exchange Rate Tool (Section 5.E) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <CollapsibleSection
          title="سعر الصرف المعتمد للعمليات الجديدة وسجل العملات (Exchange Rates)"
          badge={
            <span className="px-2 py-0.5 rounded bg-[#0F1D3A] text-[#C9A84C] font-mono text-[11px] font-bold">
              1 SAR = {newSarToMadRate} MAD
            </span>
          }
          summary="يحتفظ النظام بسعر الصرف التاريخي لكل عملية قديمة ولا يغير المعاملات السابقة"
          defaultOpen={false}
          testId="collapsible-exchange-rate-tool"
        >
          <div className="space-y-3 text-xs">
            <p className="text-slate-600">
              يُطبق السعر الجديد حصراً على الحجوزات والمدفوعات المستقبلية؛ تظل المعاملات السابقة محفوظة بسعر صرفها التاريخي وقت الإثبات.
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                step="0.01"
                data-testid="exchange-rate-input"
                value={newSarToMadRate}
                onChange={(e) => setNewSarToMadRate(Number(e.target.value))}
                aria-label="سعر صرف الريال مقابل الدرهم"
                className="w-24 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-center"
              />
              <input
                type="text"
                data-testid="exchange-rate-source-input"
                value={fxSource}
                onChange={(e) => setFxSource(e.target.value)}
                placeholder="مصدر السعر..."
                className="flex-1 min-w-[140px] rounded-lg border border-slate-300 px-2.5 py-1.5"
              />
              <button
                type="button"
                onClick={() => irmRepository.updateExchangeRate(newSarToMadRate, fxSource)}
                className="px-3.5 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold cursor-pointer"
              >
                تحديث السعر المستقبلي
              </button>
            </div>
          </div>
        </CollapsibleSection>

        <CollapsibleSection
          title="تنبيه نظامي وحدود المسؤولية المحاسبية والضريبية (الأمر 05 — القسم 7)"
          summary="ضوابط TVA على الهامش في المغرب وضريبة القيمة المضافة ZATCA في السعودية"
          tone="warning"
          defaultOpen={false}
          testId="collapsible-tax-disclaimer"
        >
          <p className="text-xs text-slate-700 leading-relaxed">
            IRM هو نظام تجاري وتشغيلي متخصص لوساطة المخزون الفندقي، وليس برنامج محاسبة قانوني معتمد أو إقراراً ضريبياً نهائياً.
            يخضع احتساب هامش الربح والضريبة على القيمة المضافة (نظام TVA على الهامش في المملكة المغربية أو ضريبة القيمة المضافة ومتطلبات هيئة الزكاة والضريبة والجمارك ZATCA في المملكة العربية السعودية) لتدقيق محاسب قانوني معتمد وفق التشريعات السارية.
          </p>
        </CollapsibleSection>
      </div>

      {/* Section 5.B: Organized Finance Sub-Tabs + Quick Party Switchers */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E0D8] pb-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="tab-statements"
            onClick={() => setFinanceTab('STATEMENTS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              financeTab === 'STATEMENTS'
                ? 'bg-[#0F1D3A] text-white shadow-xs'
                : 'bg-white border border-[#E2E0D8] text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>كشوف الحسابات المستقلة (SAR / MAD)</span>
          </button>

          <button
            type="button"
            data-testid="tab-invoices-and-aging"
            onClick={() => setFinanceTab('INVOICES_AND_AGING')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              financeTab === 'INVOICES_AND_AGING'
                ? 'bg-[#0F1D3A] text-white shadow-xs'
                : 'bg-white border border-[#E2E0D8] text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>الفواتير والاستحقاق وأعمار الديون (AR / AP)</span>
          </button>

          <button
            type="button"
            data-testid="tab-payments"
            onClick={() => setFinanceTab('PAYMENTS')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              financeTab === 'PAYMENTS'
                ? 'bg-[#0F1D3A] text-white shadow-xs'
                : 'bg-white border border-[#E2E0D8] text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Receipt className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>سجل المدفوعات وسلامة المعاملات</span>
          </button>

          <button
            type="button"
            data-testid="tab-multi-allocation"
            onClick={() => setFinanceTab('MULTI_ALLOCATION')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              financeTab === 'MULTI_ALLOCATION'
                ? 'bg-[#0F1D3A] text-white shadow-xs'
                : 'bg-white border border-[#E2E0D8] text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Layers className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>توزيع دفعة على فواتير متعددة</span>
          </button>

          <button
            type="button"
            data-testid="tab-profitability"
            onClick={() => setFinanceTab('PROFITABILITY')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              financeTab === 'PROFITABILITY'
                ? 'bg-[#0F1D3A] text-white shadow-xs'
                : 'bg-white border border-[#E2E0D8] text-slate-700 hover:bg-slate-50'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>تحليل الربحية وتعديل التكاليف</span>
          </button>

          <button
            type="button"
            data-testid="tab-reconciliation"
            onClick={() => setFinanceTab('RECONCILIATION')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              financeTab === 'RECONCILIATION'
                ? 'bg-[#0F1D3A] text-white shadow-xs'
                : 'bg-white border border-[#E2E0D8] text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Scale className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>المطابقة المالية الشاملة (8 معايير)</span>
          </button>
        </div>

        {/* Direct Quick Shortcuts for Customer Accounts vs Supplier Accounts */}
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F1EFEA] border border-[#E2E0D8] text-[11px]">
          <button
            type="button"
            data-testid="quick-tab-customer-accounts"
            onClick={() => {
              setFinanceTab('STATEMENTS');
              setStmtPartyType('CUSTOMER');
              if (!snapshot.customers.some((c) => c.id === stmtPartyId)) {
                setStmtPartyId(snapshot.customers[0]?.id ?? '');
              }
            }}
            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
              financeTab === 'STATEMENTS' && stmtPartyType === 'CUSTOMER'
                ? 'bg-[#0D684E] text-white'
                : 'text-slate-700 hover:text-[#0F1D3A]'
            }`}
          >
            حسابات العملاء
          </button>
          <button
            type="button"
            data-testid="quick-tab-supplier-accounts"
            onClick={() => {
              setFinanceTab('STATEMENTS');
              setStmtPartyType('SUPPLIER');
              if (!snapshot.suppliers.some((s) => s.id === stmtPartyId)) {
                setStmtPartyId(snapshot.suppliers[0]?.id ?? '');
              }
            }}
            className={`px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
              financeTab === 'STATEMENTS' && stmtPartyType === 'SUPPLIER'
                ? 'bg-[#6E1423] text-white'
                : 'text-slate-700 hover:text-[#0F1D3A]'
            }`}
          >
            حسابات الموردين
          </button>
        </div>
      </div>

      {/* TAB 1: STATEMENTS (Kept mounted via hidden class for 100% State Preservation) */}
      <div className={financeTab === 'STATEMENTS' ? 'space-y-4' : 'hidden'}>

          {/* Statement of Account Generator (Section 13, Rule 20) */}
          <div className={`bg-white rounded-xl border border-[#E2E0D8] ${density.cardPad} space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3.5">
              <div>
                <h3 className="text-sm font-bold text-[#0F1D3A]">
                  كشف الحساب التفصيلي والرصيد المتحرك (Statement of Account)
                </h3>
                <p className="text-[11px] text-slate-600">
                  قاعدة محاسبية صارمة: لا يتم جمع أرصدة SAR وMAD في رقم واحد؛ يُعرض لكل عملة رصيدها المتحرك المستقل
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleOpenPaymentForCurrentStatementParty}
                  className="px-3 py-1.5 rounded-lg bg-[#6E1423] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer hover:bg-[#58101C] transition-colors shadow-xs"
                  title="تسجيل سند قبض أو صرف فوري للطرف الحالي مع تعبئة البيانات والرصيد تلقائياً"
                >
                  <Plus className="w-3.5 h-3.5 text-[#E8C547]" />
                  <Wallet className="w-3.5 h-3.5" />
                  <span>تسجيل سند للطرف الحالي</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportStatementExcel}
                  className="px-3 py-1.5 rounded-lg bg-[#0D684E] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>تصدير الكشف Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintStatement}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
                  <span>طباعة كشف الحساب PDF</span>
                </button>
              </div>
            </div>

        {/* Statement Selectors */}
        <div className={`grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs bg-[#FAF8F5] ${density.filterBarPad} rounded-xl border border-[#E2E0D8]`}>
          <div>
            <label className="block font-semibold text-slate-600 text-[11px] mb-1">نوع الطرف</label>
            <select
              value={stmtPartyType}
              onChange={(e) => {
                const nextType = e.target.value as 'CUSTOMER' | 'SUPPLIER';
                setStmtPartyType(nextType);
                setStmtPartyId(
                  nextType === 'CUSTOMER'
                    ? (snapshot.customers[0]?.id ?? '')
                    : (snapshot.suppliers[0]?.id ?? '')
                );
              }}
              className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 bg-white"
            >
              <option value="CUSTOMER">عميل / وكالة أسفار</option>
              <option value="SUPPLIER">مورد فندقي</option>
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block font-semibold text-slate-600 text-[11px]">اختر العميل أو المورد</label>
              {onNavigate && stmtPartyId && (
                <button
                  type="button"
                  onClick={() => onNavigate(stmtPartyType === 'CUSTOMER' ? 'CUSTOMERS' : 'SUPPLIERS', stmtPartyId)}
                  className="text-[11px] text-[#6E1423] hover:underline font-semibold inline-flex items-center gap-0.5 cursor-pointer"
                  title="فتح الملف التعريفي الكامل للطرف"
                >
                  <span>فتح الملف</span>
                  <ArrowUpRight className="w-3 h-3" />
                </button>
              )}
            </div>
            <select
              value={stmtPartyId}
              onChange={(e) => setStmtPartyId(e.target.value)}
              className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 bg-white"
            >
              {stmtPartyType === 'CUSTOMER'
                ? snapshot.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))
                : snapshot.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.tradeName}
                    </option>
                  ))}
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-600 text-[11px] mb-1">عملة كشف الحساب المستقلة</label>
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-lg border border-[#E2E0D8]">
              {(['SAR', 'MAD'] as const).map((cur) => (
                <button
                  key={cur}
                  type="button"
                  onClick={() => setStmtCurrency(cur)}
                  className={`py-1 rounded font-mono font-bold transition-colors cursor-pointer ${
                    stmtCurrency === cur ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                  }`}
                >
                  {cur}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-end pb-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showEquivalentSAR}
                onChange={(e) => setShowEquivalentSAR(e.target.checked)}
              />
              <span className="font-semibold text-slate-700">إظهار المعادل بالريال (SAR)</span>
            </label>
          </div>
        </div>

        {/* Command 28 P1-C: Customer Credit Limit & Exposure Control Strip (Per Currency) */}
        {stmtPartyType === 'CUSTOMER' && (() => {
          const stmtCustomer = snapshot.customers.find((c) => c.id === stmtPartyId);
          if (!stmtCustomer) return null;
          const exposure = calculateCustomerCreditExposureForCurrencyPure({
            customer: stmtCustomer,
            currency: stmtCurrency,
            customerTransactions: snapshot.customerTransactions,
            reservations: snapshot.reservations,
          });
          const statusStyle =
            exposure.status === 'OVER_LIMIT'
              ? 'bg-rose-100 text-rose-900 border-rose-300'
              : exposure.status === 'AT_LIMIT' || exposure.status === 'NEAR_LIMIT' || exposure.status === 'NO_LIMIT_DEFINED'
                ? 'bg-amber-100 text-amber-900 border-amber-300'
                : 'bg-emerald-100 text-emerald-900 border-emerald-300';
          const barColor =
            exposure.status === 'OVER_LIMIT'
              ? 'bg-rose-600'
              : exposure.status === 'AT_LIMIT' || exposure.status === 'NEAR_LIMIT'
                ? 'bg-amber-500'
                : 'bg-[#0D684E]';
          const pct = Math.min(100, Math.max(0, exposure.utilizationPercent));

          return (
            <div
              data-testid="statement-customer-credit-exposure"
              className="p-3 rounded-xl border border-[#E2E0D8] bg-white space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#0F1D3A]">
                  <ShieldCheck className="w-4 h-4 text-[#C9A84C]" />
                  <span>
                    الرقابة الائتمانية للعميل ({stmtCurrency}) — معزولة لكل عملة
                  </span>
                </div>
                <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${statusStyle}`}>
                  {getCreditStatusLabelAr(exposure.status)}
                  {exposure.creditLimit > 0 ? ` (${exposure.utilizationPercent.toFixed(1)}%)` : ''}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs font-mono tabular-nums">
                <div className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8]">
                  <span className="font-sans text-[11px] text-slate-500 block">الحد الائتماني ({stmtCurrency})</span>
                  <strong className="text-[#0F1D3A]">{formatMoney(exposure.creditLimit, stmtCurrency)}</strong>
                </div>
                <div className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8]">
                  <span className="font-sans text-[11px] text-slate-500 block">المكشوف المستخدم</span>
                  <strong className="text-[#6E1423]">{formatMoney(exposure.usedCredit, stmtCurrency)}</strong>
                </div>
                <div className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8]">
                  <span className="font-sans text-[11px] text-slate-500 block">المتاح الائتماني</span>
                  <strong className="text-[#0D684E]">{formatMoney(exposure.remainingCredit, stmtCurrency)}</strong>
                </div>
                <div className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8]">
                  <span className="font-sans text-[11px] text-slate-500 block">
                    {exposure.overLimitAmount > 0 ? 'تجاوز الحد' : 'رصيد دائن / مقدم'}
                  </span>
                  <strong className={exposure.overLimitAmount > 0 ? 'text-rose-700' : 'text-sky-700'}>
                    {exposure.overLimitAmount > 0
                      ? formatMoney(exposure.overLimitAmount, stmtCurrency)
                      : formatMoney(exposure.advanceCreditOnAccount, stmtCurrency)}
                  </strong>
                </div>
                <div className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8]">
                  <span className="font-sans text-[11px] text-slate-500 block">حجوزات مفتوحة غير مسددة</span>
                  <strong className="text-[#0F1D3A]">{exposure.activeUnpaidReservationsCount}</strong>
                </div>
              </div>

              {exposure.creditLimit > 0 && (
                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                  <div className={`h-full transition-all ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
              )}
            </div>
          );
        })()}

        {/* Statement Summary Strip using EnterpriseKpiCard */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <EnterpriseKpiCard
            label="الرصيد الافتتاحي"
            value={formatMoney(activeStatement.openingBalance, stmtCurrency)}
            tone="navy"
            compact
          />
          <EnterpriseKpiCard
            label="إجمالي المدين (Debit)"
            value={formatMoney(activeStatement.totalDebit, stmtCurrency)}
            tone="navy"
            compact
          />
          <EnterpriseKpiCard
            label="إجمالي الدائن (Credit)"
            value={formatMoney(activeStatement.totalCredit, stmtCurrency)}
            tone="emerald"
            compact
          />
          <EnterpriseKpiCard
            label={`الرصيد المتحرك الختامي (${stmtCurrency})`}
            value={formatMoney(activeStatement.closingBalance, stmtCurrency)}
            tone="burgundy"
            compact
          />
        </div>

        <EnterpriseWorkspaceToolbar
          testIdPrefix="finance-statement-workspace"
          systemPresets={STATEMENT_PRESETS}
          activePresetId={stmtLineFilter}
          onSelectPreset={(preset) => {
            setStmtLineFilter((preset.filters.lineFilter as any) || 'ALL');
            statementWorkspace.setActiveSavedViewId(null);
          }}
          savedViews={statementWorkspace.savedViews}
          activeSavedViewId={statementWorkspace.activeSavedViewId}
          onApplySavedView={(view) => statementWorkspace.applySavedView(view)}
          onSaveCurrentView={(nameAr, setAsDefault) =>
            statementWorkspace.handleSaveCurrentView({
              nameAr,
              filters: { lineFilter: stmtLineFilter, currency: stmtCurrency },
              searchQuery: stmtSearchQuery,
              setAsDefault,
            })
          }
          onRenameSavedView={statementWorkspace.handleRenameSavedView}
          onDuplicateSavedView={statementWorkspace.handleDuplicateSavedView}
          onSetDefaultSavedView={statementWorkspace.handleSetDefaultSavedView}
          onDeleteSavedView={statementWorkspace.handleDeleteSavedView}
          columns={statementWorkspace.columns}
          schemaById={statementWorkspace.schemaById}
          onToggleColumn={statementWorkspace.toggleColumnVisibility}
          onMoveColumn={statementWorkspace.moveColumn}
          onResizeColumn={statementWorkspace.resizeColumn}
          onResetColumns={statementWorkspace.resetColumnsToDefault}
          densityMode={densityMode}
          onDensityModeChange={setDensityMode}
          exportScope={stmtExportScope}
          onExportScopeChange={setStmtExportScope}
          activeFilterChips={[
            ...(stmtLineFilter !== 'ALL'
              ? [
                  {
                    id: 'lineFilter',
                    labelAr: `النوع: ${STATEMENT_PRESETS.find((p) => p.id === stmtLineFilter)?.nameAr ?? stmtLineFilter}`,
                    onRemove: () => setStmtLineFilter('ALL'),
                  },
                ]
              : []),
          ]}
          onClearAllFilters={() => {
            setStmtLineFilter('ALL');
            setStmtSearchQuery('');
            statementWorkspace.setActiveSavedViewId(null);
          }}
        />

        {/* Statement Table */}
        <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#0F1D3A] text-white">
              <tr>
                {statementWorkspace.orderedVisibleColumns.map((col) => {
                  if (col.columnId === 'equivalentSAR' && !showEquivalentSAR && !col.visible) return null;
                  return (
                    <th
                      key={col.columnId}
                      data-testid={`statement-col-header-${col.columnId}`}
                      style={{
                        width: `${col.widthPx}px`,
                        minWidth: `${col.widthPx}px`,
                        maxWidth: `${col.widthPx}px`,
                      }}
                      className="px-3.5 py-2.5"
                    >
                      {col.columnId === 'runningBalance'
                        ? `الرصيد المتحرك (${stmtCurrency})`
                        : col.schema.labelAr}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E0D8] font-mono tabular-nums">
              {filteredStatementLines.length > 0 ? (
                filteredStatementLines.map((line) => (
                  <tr
                    key={line.id}
                    data-testid={`statement-line-row-${line.id}`}
                    onClick={() => {
                      setInspectedStatementLineId(line.id);
                      setStatementLineDrawerOpen(true);
                    }}
                    className="hover:bg-amber-50/50 cursor-pointer transition-colors"
                  >
                    {statementWorkspace.orderedVisibleColumns.map((col) => {
                      const cellStyle = {
                        width: `${col.widthPx}px`,
                        minWidth: `${col.widthPx}px`,
                        maxWidth: `${col.widthPx}px`,
                      };
                      switch (col.columnId) {
                        case 'date':
                          return (
                            <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                              {formatDate(line.date)}
                            </td>
                          );
                        case 'referenceNumber':
                          return (
                            <td key={col.columnId} style={cellStyle} className={`${density.tableCellPad} font-bold text-[#6E1423]`}>
                              {line.referenceNumber}
                            </td>
                          );
                        case 'typeLabelAr':
                          return (
                            <td key={col.columnId} style={cellStyle} className={`${density.tableCellPad} font-sans`}>
                              <span
                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                  line.debit > 0
                                    ? 'bg-rose-50 text-[#6E1423] border border-rose-200'
                                    : 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                                }`}
                              >
                                {line.typeLabelAr}
                              </span>
                            </td>
                          );
                        case 'description':
                          return (
                            <td key={col.columnId} style={cellStyle} className={`${density.tableCellPad} font-sans text-slate-700`}>
                              {line.description}
                            </td>
                          );
                        case 'debit':
                          return (
                            <td key={col.columnId} style={cellStyle} className={`${density.tableCellPad} font-bold text-[#6E1423]`}>
                              {line.debit > 0 ? formatMoney(line.debit, line.currency) : '—'}
                            </td>
                          );
                        case 'credit':
                          return (
                            <td key={col.columnId} style={cellStyle} className={`${density.tableCellPad} font-bold text-[#0D684E]`}>
                              {line.credit > 0 ? formatMoney(line.credit, line.currency) : '—'}
                            </td>
                          );
                        case 'runningBalance':
                          return (
                            <td key={col.columnId} style={cellStyle} className={`${density.tableCellPad} font-bold text-[#0F1D3A]`}>
                              {formatMoney(line.runningBalance, line.currency)}
                            </td>
                          );
                        case 'equivalentSAR':
                          return (
                            <td key={col.columnId} style={cellStyle} className={`${density.tableCellPad} text-slate-500`}>
                              {formatMoney(line.equivalentBalanceSAR, 'SAR')}
                            </td>
                          );
                        default:
                          return null;
                      }
                    })}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={statementWorkspace.orderedVisibleColumns.length} className="px-4 py-8 text-center font-sans text-slate-500">
                    لا توجد حركات مسجلة لهذا الطرف بعملة {stmtCurrency}. غير العملة أعلاه لعرض حركات العملة الأخرى.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>

  {/* TAB 2: PAYMENTS & OCC & IDEMPOTENCY (Kept mounted via hidden class for State Preservation) */}
  <div
    data-testid="transaction-integrity-section"
    className={
      financeTab === 'PAYMENTS'
        ? `bg-white rounded-xl border border-[#E2E0D8] ${density.cardPad} space-y-4`
        : 'hidden'
    }
  >
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3.5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#0F1D3A] flex items-center justify-center text-[#C9A84C]">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F1D3A]">
                مركز سلامة المعاملات ومنع التكرار والإيصالات والاستردادات (الأمر 03 — Transaction Integrity & Idempotency)
              </h3>
              <p className="text-[11px] text-slate-600">
                حماية ذرية ضد النقرات المزدوجة وإعادة الإرسال (Idempotency Keys)، التحكم المتفائل بالتزامن (OCC Versions)، قيد إيصال وحيد (1:1) لكل دفعة، ومنع رد المبلغ مرتين
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-800 font-bold">
              المدفوعات: {snapshot.payments.length}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 font-bold">
              الإيصالات المصدرة: {(snapshot.issuedReceipts ?? []).length}
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-sky-50 text-sky-800 font-bold">
              مفاتيح Idempotency: {(snapshot.idempotencyRegistry ?? []).length}
            </span>
          </div>
        </div>

        {renderOutcomeBadge(ledgerActionResult)}

        <EnterpriseWorkspaceToolbar
          testIdPrefix="finance-payments-workspace"
          systemPresets={PAYMENTS_PRESETS}
          activePresetId={
            paymentDirectionFilter === 'INBOUND_FROM_CUSTOMER'
              ? 'INBOUND'
              : paymentDirectionFilter === 'OUTBOUND_TO_SUPPLIER'
                ? 'OUTBOUND'
                : paymentCurrencyFilter === 'SAR'
                  ? 'SAR_ONLY'
                  : paymentCurrencyFilter === 'MAD'
                    ? 'MAD_ONLY'
                    : 'ALL'
          }
          onSelectPreset={(preset) => {
            setPaymentDirectionFilter((preset.filters.direction as any) || 'ALL');
            setPaymentCurrencyFilter((preset.filters.currency as any) || 'ALL');
            paymentsWorkspace.setActiveSavedViewId(null);
          }}
          savedViews={paymentsWorkspace.savedViews}
          activeSavedViewId={paymentsWorkspace.activeSavedViewId}
          onApplySavedView={(view) => paymentsWorkspace.applySavedView(view)}
          onSaveCurrentView={(nameAr, setAsDefault) =>
            paymentsWorkspace.handleSaveCurrentView({
              nameAr,
              filters: { direction: paymentDirectionFilter, currency: paymentCurrencyFilter },
              searchQuery: paymentSearchQuery,
              setAsDefault,
            })
          }
          onRenameSavedView={paymentsWorkspace.handleRenameSavedView}
          onDuplicateSavedView={paymentsWorkspace.handleDuplicateSavedView}
          onSetDefaultSavedView={paymentsWorkspace.handleSetDefaultSavedView}
          onDeleteSavedView={paymentsWorkspace.handleDeleteSavedView}
          columns={paymentsWorkspace.columns}
          schemaById={paymentsWorkspace.schemaById}
          onToggleColumn={paymentsWorkspace.toggleColumnVisibility}
          onMoveColumn={paymentsWorkspace.moveColumn}
          onResizeColumn={paymentsWorkspace.resizeColumn}
          onResetColumns={paymentsWorkspace.resetColumnsToDefault}
          densityMode={densityMode}
          onDensityModeChange={setDensityMode}
          activeFilterChips={[
            ...(paymentCurrencyFilter !== 'ALL'
              ? [
                  {
                    id: 'currency',
                    labelAr: `العملة: ${paymentCurrencyFilter}`,
                    onRemove: () => setPaymentCurrencyFilter('ALL'),
                  },
                ]
              : []),
            ...(paymentDirectionFilter !== 'ALL'
              ? [
                  {
                    id: 'direction',
                    labelAr:
                      paymentDirectionFilter === 'INBOUND_FROM_CUSTOMER'
                        ? 'الاتجاه: تحصيلات العملاء'
                        : 'الاتجاه: سداد الموردين',
                    onRemove: () => setPaymentDirectionFilter('ALL'),
                  },
                ]
              : []),
          ]}
          onClearAllFilters={() => {
            setPaymentDirectionFilter('ALL');
            setPaymentCurrencyFilter('ALL');
            setPaymentSearchQuery('');
            paymentsWorkspace.setActiveSavedViewId(null);
          }}
        />

        {/* Payments, 1:1 Receipt Issuance & Refund Table */}
        <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#0F1D3A] text-white">
              <tr>
                {paymentsWorkspace.orderedVisibleColumns.map((col) => (
                  <th
                    key={col.columnId}
                    data-testid={`payments-col-header-${col.columnId}`}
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
              {filteredPayments.map((pay) => {
                const refunded = pay.refundedAmount ?? 0;
                const remainingRefundable = Math.max(0, pay.amount - refunded);
                return (
                  <tr key={pay.id} className="hover:bg-slate-50">
                    {paymentsWorkspace.orderedVisibleColumns.map((col) => {
                      const cellStyle = {
                        width: `${col.widthPx}px`,
                        minWidth: `${col.widthPx}px`,
                        maxWidth: `${col.widthPx}px`,
                      };
                      switch (col.columnId) {
                        case 'referenceNumber':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono font-bold text-[#6E1423]">
                              {pay.referenceNumber}
                            </td>
                          );
                        case 'date':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono tabular-nums">
                              {formatDate(pay.date)}
                            </td>
                          );
                        case 'partyName':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                              {onNavigate ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigate(pay.direction === 'INBOUND_FROM_CUSTOMER' ? 'CUSTOMERS' : 'SUPPLIERS', pay.partyId)
                                  }
                                  className="font-semibold text-[#0F1D3A] hover:text-[#6E1423] hover:underline inline-flex items-center gap-1 text-right cursor-pointer transition-colors"
                                  title="فتح الملف التعريفي للطرف"
                                >
                                  <span>{pay.partyName}</span>
                                  <ArrowUpRight className="w-3 h-3 text-slate-400 shrink-0" />
                                </button>
                              ) : (
                                <span className="font-semibold">{pay.partyName}</span>
                              )}
                              {pay.reservationId && onNavigate && (
                                <div className="mt-0.5">
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('RESERVATIONS', pay.reservationId ?? undefined)}
                                    className="text-[11px] font-mono text-blue-700 hover:text-blue-900 hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                                    title="الانتقال إلى الحجز المرتبط"
                                  >
                                    <span>
                                      حجز:{' '}
                                      {snapshot.reservations.find((r) => r.id === pay.reservationId)
                                        ?.reservationNumber || pay.reservationId}
                                    </span>
                                    <ArrowUpRight className="w-2.5 h-2.5 shrink-0" />
                                  </button>
                                </div>
                              )}
                            </td>
                          );
                        case 'direction':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                              <span
                                className={`px-2 py-0.5 rounded font-semibold ${
                                  pay.direction === 'INBOUND_FROM_CUSTOMER'
                                    ? 'bg-emerald-50 text-emerald-800'
                                    : 'bg-rose-50 text-rose-800'
                                }`}
                              >
                                {pay.direction === 'INBOUND_FROM_CUSTOMER' ? 'تحصيل من عميل' : 'سداد لمورد'}
                              </span>
                            </td>
                          );
                        case 'amount':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono tabular-nums font-bold">
                              {formatMoney(pay.amount, pay.currency)}
                            </td>
                          );
                        case 'refunded':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono tabular-nums text-amber-800">
                              {refunded > 0 ? formatMoney(refunded, pay.currency) : '—'}
                            </td>
                          );
                        case 'occVersion':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono">
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                                v{pay.version ?? 1}
                              </span>
                            </td>
                          );
                        case 'idempotencyKey':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5 font-mono text-[11px] text-slate-600">
                              {pay.idempotencyKey ?? `IDEM-LEGACY-${pay.id}`}
                            </td>
                          );
                        case 'receipt':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                              {pay.receiptNumber ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-800 font-mono font-bold">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {pay.receiptNumber}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handlePrintPaymentReceipt(pay)}
                                    title="طباعة / معاينة سند القبض/الصرف الرسمي"
                                    className="px-2.5 py-1 rounded bg-[#0F1D3A] text-[#C9A84C] hover:bg-slate-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-xs"
                                  >
                                    <Printer className="w-3 h-3" />
                                    <span>طباعة السند</span>
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleIssueReceipt(pay)}
                                  className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Receipt className="w-3.5 h-3.5 text-[#C9A84C]" />
                                  <span>إصدار إيصال رسمي</span>
                                </button>
                              )}
                            </td>
                          );
                        case 'refundAction':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                              {remainingRefundable > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => openRefundModal(pay)}
                                  className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>رد أموال</span>
                                </button>
                              ) : (
                                <span className="text-slate-400 font-semibold">مسترد بالكامل</span>
                              )}
                            </td>
                          );
                        case 'correctionAction':
                          return (
                            <td key={col.columnId} style={cellStyle} className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  data-testid={`open-payment-attachments-btn-${pay.id}`}
                                  onClick={() => setAttachmentsTargetPayment(pay)}
                                  className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  title="عرض وإرفاق إيصالات وتحويلات هذه الدفعة"
                                >
                                  <Paperclip className="w-3 h-3 text-[#6E1423]" />
                                  <span>المرفقات</span>
                                </button>
                                <button
                                  type="button"
                                  data-testid={`open-correction-modal-btn-${pay.id}`}
                                  onClick={() => openCorrectionModal(pay)}
                                  className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-[#E2E0D8] text-[#0F1D3A] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RefreshCw className="w-3 h-3 text-[#6E1423]" />
                                  <span>عكس / تصحيح محاسبي</span>
                                </button>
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

        {/* Idempotency Registry Table inside CollapsibleSection for Progressive Disclosure */}
        {(snapshot.idempotencyRegistry ?? []).length > 0 && (
          <CollapsibleSection
            title="سجل مفاتيح عدم التكرار والنتائج الصادقة (Idempotency & Replay Protection Registry)"
            summary="سجل الحماية الذرية من إعادة إرسال العمليات المالية المكررة"
            badge={
              <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-800 font-mono text-[11px] font-bold">
                {(snapshot.idempotencyRegistry ?? []).length} مفتاح موثق
              </span>
            }
            defaultOpen={false}
            testId="collapsible-idempotency-registry"
          >
            <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-100 text-slate-800">
                  <tr>
                    <th className="px-3 py-2">مفتاح عدم التكرار (Idempotency Key)</th>
                    <th className="px-3 py-2">نوع العملية الحساسة</th>
                    <th className="px-3 py-2">النتيجة المعتمدة</th>
                    <th className="px-3 py-2">المرجع</th>
                    <th className="px-3 py-2">مرات صدّ الإعادة (Replays Blocked)</th>
                    <th className="px-3 py-2">الرسالة التوضيحية</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8] font-mono">
                  {(snapshot.idempotencyRegistry ?? []).slice(0, 10).map((rec) => (
                    <tr key={rec.idempotencyKey} className="hover:bg-slate-50">
                      <td className="px-3 py-2 font-bold text-[#0F1D3A]">{rec.idempotencyKey}</td>
                      <td className="px-3 py-2">{rec.operationType}</td>
                      <td className="px-3 py-2 font-sans font-bold text-emerald-800">
                        {rec.outcomeLabelAr} ({rec.outcomeStatus})
                      </td>
                      <td className="px-3 py-2 text-[#6E1423] font-bold">{rec.referenceNumber ?? '—'}</td>
                      <td className="px-3 py-2 font-bold text-sky-800">{rec.replayedCount}</td>
                      <td className="px-3 py-2 font-sans text-slate-600">{rec.messageAr}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CollapsibleSection>
        )}
      </div>

    {/* TAB 3: MULTI-INVOICE PAYMENT ALLOCATION (Kept mounted via hidden class for State Preservation) */}
    <div
      className={
        financeTab === 'MULTI_ALLOCATION'
          ? `bg-white rounded-xl border border-slate-200 ${density.cardPad} space-y-6`
          : 'hidden'
      }
    >
        <div className="border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F1D3A] flex items-center justify-center text-[#C9A84C]">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F1D3A]">
                توزيع دفعة واحدة على فواتير / حجوزات متعددة (Multi-Invoice Payment Allocation)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                قاعدة حاسمة (الأمر 05): مجموع المبالغ الموزعة يجب ألا يتجاوز قيمة الدفعة (sum(allocations) ≤ paymentAmount). أي متبقٍ يُقيد كرصيد دفعة مقدمة على الحساب (Advance Credit).
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={handleRecordMultiInvoicePayment} className="space-y-5 text-xs">
          {/* Header Controls */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#FAF8F5] p-4 rounded-xl border border-slate-200">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold text-slate-700">العميل / وكالة الأسفار</label>
                <button
                  type="button"
                  onClick={() => {
                    setQuickCustomerTarget('MULTI');
                    setShowQuickCustomer(true);
                  }}
                  className="text-[11px] font-bold text-[#6E1423] hover:text-rose-900 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>عميل/وكالة جديد</span>
                </button>
              </div>
              <select
                value={multiCustomerId}
                onChange={(e) => {
                  const nextCustId = e.target.value;
                  setMultiCustomerId(nextCustId);
                  setMultiAllocations({});
                  const nextCust = snapshot.customers.find((c) => c.id === nextCustId);
                  if (nextCust) {
                    setMultiCurrency(nextCust.preferredCurrency);
                    setMultiAccountId(pickAccountForCurrency(nextCust.preferredCurrency));
                  }
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {snapshot.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">قيمة الدفعة الإجمالية المسددة</label>
              <input
                type="number"
                min={1}
                required
                value={multiAmount}
                onChange={(e) => setMultiAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">عملة السداد</label>
              <div className="grid grid-cols-2 gap-1.5 p-1 bg-white rounded-lg border border-slate-300">
                {(['SAR', 'MAD'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => {
                      setMultiCurrency(cur);
                      setMultiAccountId(cur === 'SAR' ? 'ACC-BANK-SAR' : 'ACC-BANK-MAD');
                    }}
                    className={`py-1.5 rounded font-mono font-bold transition-colors cursor-pointer ${
                      multiCurrency === cur ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                    }`}
                  >
                    {cur}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">الحساب المالي المستلم (بنك/صندوق)</label>
              <select
                value={multiAccountId}
                onChange={(e) => setMultiAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {snapshot.financialAccounts
                  .filter((a) => a.currency === multiCurrency && a.isActive)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nameAr} ({formatMoney(a.currentBalance, a.currency)})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">طريقة السداد</label>
              <select
                value={multiMethod}
                onChange={(e) => setMultiMethod(e.target.value as PaymentMethod)}
                data-testid="multi-payment-method-select"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                <option value="BANK_TRANSFER">حوالة بنكية (Bank Transfer)</option>
                <option value="CASH">نقداً في الصندوق (Cash)</option>
                <option value="DEPOSIT">إيداع بنكي مباشر (Deposit)</option>
                <option value="CHEQUE">شيك مصرفي (Cheque)</option>
                <option value="CARD">بطاقة بنكية / إلكترونية (Card)</option>
              </select>
              {documentedMadToSarInfo.found && documentedMadToSarInfo.rate ? (
                <p className="text-[10px] text-slate-500 mt-1 font-mono">
                  سعر الصرف الموثق (MAD→SAR): {documentedMadToSarInfo.rate}
                  {documentedMadToSarInfo.effectiveDate ? ` (${formatDate(documentedMadToSarInfo.effectiveDate)})` : ''}
                </p>
              ) : (
                <p className="text-[10px] text-amber-700 mt-1">
                  تنبيه: لا يوجد سعر صرف موثق لتحويل العملات المتقاطعة.
                </p>
              )}
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">بيان السداد / رقم الحوالة</label>
              <input
                type="text"
                value={multiNotes}
                onChange={(e) => setMultiNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              />
            </div>
          </div>

          {/* Idempotency Protection Row */}
          <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#C9A84C]" />
              <div>
                <span className="text-slate-500 block text-[11px]">مفتاح منع التكرار الذري (Idempotency Key):</span>
                <span className="font-mono font-bold text-[#0F1D3A]">{multiIdempotencyKey}</span>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setMultiIdempotencyKey(`IDEM-MULTI-${Date.now()}`);
                  setMultiResult(null);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                توليد مفتاح جديد
              </button>
            </div>
          </div>

          {/* Invoices / Bookings Table */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-slate-800">
                فواتير وحجوزات العميل المؤهلة للتخصيص ({customerReservationsForMulti.length} حجز)
              </h4>
              <div className="flex items-center gap-2">
                <span className="text-slate-500 text-[11px]">
                  حدد المبلغ المخصص لكل حجز أو وزّع تلقائياً:
                </span>
                <button
                  type="button"
                  onClick={handleAutoDistributeFifo}
                  className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                >
                  توزيع تلقائي ذكي (FIFO)
                </button>
              </div>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3 py-2.5">رقم الحجز</th>
                    <th className="px-3 py-2.5">النزيل</th>
                    <th className="px-3 py-2.5">الفندق</th>
                    <th className="px-3 py-2.5">الإقامة</th>
                    <th className="px-3 py-2.5">سعر الحجز</th>
                    <th className="px-3 py-2.5">المسدد سابقاً</th>
                    <th className="px-3 py-2.5">المتبقي المطلوب</th>
                    <th className="px-3 py-2.5">المبلغ المخصص من هذه الدفعة ({multiCurrency})</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {customerReservationsForMulti.length > 0 ? (
                    customerReservationsForMulti.map((r) => {
                      const remainingDue = Math.max(0, r.totalSellAmount - r.paidAmount);
                      const currentAlloc = multiAllocations[r.id] ?? 0;
                      const hotelName = snapshot.hotels?.find((h) => h.id === r.hotelId)?.nameAr || r.city || '—';
                      return (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2.5 font-mono font-bold text-[#6E1423]">
                            {r.reservationNumber}
                          </td>
                          <td className="px-3 py-2.5 font-semibold">{r.leadGuestName}</td>
                          <td className="px-3 py-2.5">{hotelName}</td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            {formatDate(r.checkIn)} → {formatDate(r.checkOut)}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums">
                            {formatMoney(r.totalSellAmount, r.currency)}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums text-emerald-800">
                            {formatMoney(r.paidAmount, r.currency)}
                          </td>
                          <td className="px-3 py-2.5 font-mono tabular-nums font-bold text-amber-800">
                            {formatMoney(remainingDue, r.currency)}
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={currentAlloc === 0 ? '' : currentAlloc}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setMultiAllocations((prev) => ({
                                    ...prev,
                                    [r.id]: val,
                                  }));
                                }}
                                placeholder="0.00"
                                className="w-32 rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono text-center font-bold"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  setMultiAllocations((prev) => ({
                                    ...prev,
                                    [r.id]: remainingDue,
                                  }));
                                }}
                                className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-semibold cursor-pointer shrink-0"
                              >
                                كامل المتبقي
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={8} className="px-4 py-6 text-center text-slate-500">
                        لا توجد حجوزات مسجلة لهذا العميل.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Allocation Calculation Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono tabular-nums">
            <div className="p-4 rounded-xl border border-slate-200 bg-[#FAF8F5]">
              <span className="font-sans text-xs text-slate-500 block">إجمالي مبلغ الدفعة:</span>
              <span className="text-lg font-bold text-[#0F1D3A] mt-1 block">
                {formatMoney(multiAmount, multiCurrency)}
              </span>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 bg-[#FAF8F5]">
              <span className="font-sans text-xs text-slate-500 block">إجمالي المخصص على الفواتير:</span>
              <span
                className={`text-lg font-bold mt-1 block ${
                  isOverAllocated ? 'text-red-700' : 'text-[#0D684E]'
                }`}
              >
                {formatMoney(totalMultiAllocated, multiCurrency)}
              </span>
            </div>
            <div className="p-4 rounded-xl border border-slate-200 bg-sky-50/50">
              <span className="font-sans text-xs text-slate-600 block">
                الفائض المقيد كدفعة مقدمة (على الحساب):
              </span>
              <span className="text-lg font-bold text-sky-900 mt-1 block">
                {formatMoney(unallocatedCredit, multiCurrency)}
              </span>
            </div>
          </div>

          {/* Over-Allocation Error Banner (Mandatory Rule) */}
          {isOverAllocated && (
            <div
              data-testid="multi-allocation-error-banner"
              className="p-4 bg-red-100 border border-red-300 rounded-xl text-red-900 font-bold flex items-center gap-3 text-xs"
            >
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0" />
              <span>
                خطأ محاسبي محظور (الأمر 05): إجمالي المبالغ المخصصة للفواتير ({totalMultiAllocated}{' '}
                {multiCurrency}) يتجاوز قيمة الدفعة الإجمالية ({multiAmount} {multiCurrency}) بمقدار (
                {totalMultiAllocated - multiAmount} {multiCurrency})! يجب ألا يتجاوز التخصيص قيمة الدفعة المسددة.
              </span>
            </div>
          )}

          {renderOutcomeBadge(multiResult)}

          {/* Submit Action */}
          <div className="flex items-center justify-between pt-2">
            <span className="text-slate-500 text-xs">
              {unallocatedCredit > 0
                ? `سيتم تسجيل ${formatMoney(unallocatedCredit, multiCurrency)} كرصيد دفعة مقدمة لصالح العميل.`
                : 'سيتم تخصيص كامل الدفعة بدقة 100% دون أي فائض غير مخصص.'}
            </span>
            <button
              type="submit"
              data-testid="submit-multi-allocation-btn"
              disabled={isOverAllocated || Number(multiAmount) <= 0}
              className={`px-6 py-2.5 rounded-xl font-bold text-white transition-colors flex items-center gap-2 cursor-pointer ${
                isOverAllocated || Number(multiAmount) <= 0
                  ? 'bg-slate-400 cursor-not-allowed'
                  : 'bg-[#0F1D3A] hover:bg-[#1a2d54]'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 text-[#C9A84C]" />
              <span>اعتماد السداد وتوزيع الحصص الموثق</span>
            </button>
          </div>
        </form>
      </div>

    {/* TAB 4: RESERVATION PROFITABILITY & COST AMENDMENTS (Kept mounted via hidden class) */}
    <div
      className={
        financeTab === 'PROFITABILITY'
          ? `bg-white rounded-xl border border-slate-200 ${density.cardPad} space-y-6`
          : 'hidden'
      }
    >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F1D3A] flex items-center justify-center text-[#C9A84C]">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F1D3A]">
                تحليل الربحية وتعديل تكاليف التوريد الموثق (Reservation Profitability & Cost Control)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                فصل محاسبي صارم بين عملتي الريال السعودي (SAR) والدرهم المغربي (MAD) مع استبعاد الحجوزات الملغاة من الإجماليات النشطة.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1.5 bg-[#F1EFEA] p-1 rounded-xl text-xs font-mono">
            {(['ALL', 'SAR', 'MAD'] as const).map((cur) => (
              <button
                key={cur}
                type="button"
                data-testid={`profitability-currency-filter-${cur}`}
                onClick={() => setProfitCurrencyFilter(cur)}
                className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                  profitCurrencyFilter === cur
                    ? 'bg-[#0F1D3A] text-white'
                    : 'text-slate-700 hover:bg-white/70'
                }`}
              >
                {cur === 'ALL' ? 'كل العملات (منفصلة)' : cur}
              </button>
            ))}
          </div>
        </div>

        {/* Strictly Separated Profitability Totals Cards by Currency (SAR & MAD — NEVER MIXED) */}
        <div className="space-y-3" data-testid="profitability-currency-summaries">
          {(profitCurrencyFilter === 'ALL' ? (['SAR', 'MAD'] as const) : ([profitCurrencyFilter] as const)).map(
            (cur) => {
              const summary = profitabilitySummaryByCurrency[cur];
              return (
                <div
                  key={cur}
                  data-testid={`profitability-summary-${cur}`}
                  className="p-3.5 rounded-xl border border-slate-200 bg-[#FAF8F5]/70 space-y-2.5"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[#0F1D3A] flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#0F1D3A] text-[#C9A84C] font-mono text-[11px]">
                        {cur}
                      </span>
                      <span>
                        ملخص ربحية {cur === 'SAR' ? 'الريال السعودي (SAR)' : 'الدرهم المغربي (MAD)'} —{' '}
                        {summary.activeBookingsCount} حجز نشط
                      </span>
                    </span>
                    {summary.cancelledBookingsCount > 0 && (
                      <span className="text-[11px] text-rose-700 font-semibold">
                        مستبعد: {summary.cancelledBookingsCount} حجز ملغى
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
                    <div className="p-3 rounded-xl border border-slate-200 bg-white">
                      <span className="font-sans text-slate-500">إجمالي إيرادات المبيعات ({cur})</span>
                      <div className="text-base font-bold text-[#0F1D3A] mt-1">
                        {formatMoney(summary.totalSellAmount, cur)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 bg-white">
                      <span className="font-sans text-slate-500">إجمالي تكلفة التوريد ({cur})</span>
                      <div className="text-base font-bold text-[#6E1423] mt-1">
                        {formatMoney(summary.totalSupplyCost, cur)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-slate-200 bg-white">
                      <span className="font-sans text-slate-500">الربح الإجمالي المتوقع ({cur})</span>
                      <div className="text-base font-bold text-[#0D684E] mt-1">
                        {formatMoney(summary.expectedGrossProfit, cur)}
                      </div>
                    </div>
                    <div className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/50">
                      <span className="font-sans text-emerald-900 font-bold">الربح المحقق المعتمد ({cur})</span>
                      <div className="text-base font-bold text-[#0D684E] mt-1">
                        {formatMoney(summary.realizedProfit, cur)}
                      </div>
                      <span className="text-[10px] font-sans text-slate-500 block mt-0.5">
                        حصراً للحجوزات النشطة ذات التكلفة المعتمدة
                      </span>
                    </div>
                  </div>
                </div>
              );
            }
          )}
        </div>

        {/* Profitability Table */}
        <div className="overflow-x-auto border border-slate-200 rounded-xl">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#0F1D3A] text-white">
              <tr>
                <th className="px-3.5 py-2.5">رقم الحجز</th>
                <th className="px-3.5 py-2.5">العملة</th>
                <th className="px-3.5 py-2.5">النزيل والعميل</th>
                <th className="px-3.5 py-2.5">الفندق</th>
                <th className="px-3.5 py-2.5">سعر البيع</th>
                <th className="px-3.5 py-2.5">تكلفة التوريد الحالية</th>
                <th className="px-3.5 py-2.5">الربح الإجمالي المتوقع</th>
                <th className="px-3.5 py-2.5">الهامش %</th>
                <th className="px-3.5 py-2.5">حالة التكلفة والاعتراف</th>
                <th className="px-3.5 py-2.5">الربح المحقق المعترف به</th>
                <th className="px-3.5 py-2.5">تعديل التكلفة الموثق</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredProfitabilityList.map((p) => {
                const targetRes = snapshot.reservations.find((r) => r.id === p.reservationId);
                return (
                  <tr
                    key={p.reservationId}
                    className={
                      p.profitRecognitionStatus === 'PROVISIONAL'
                        ? 'bg-rose-50/30 text-slate-500'
                        : 'hover:bg-slate-50'
                    }
                  >
                    <td className="px-3.5 py-2.5 font-mono font-bold text-[#6E1423]">
                      {p.reservationNumber}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono">
                      <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-bold text-[#0F1D3A] text-[11px]">
                        {p.currency}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="font-semibold text-slate-800">{p.customerName}</div>
                    </td>
                    <td className="px-3.5 py-2.5 text-slate-700">{p.hotelNameAr}</td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums font-bold">
                      {formatMoney(p.totalSellAmount, p.currency)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-[#6E1423]">
                      {formatMoney(p.totalSupplyCost, p.currency)}
                      {p.costAmendments.length > 0 && (
                        <span className="block text-[10px] text-amber-700 font-sans">
                          (عُدلت {p.costAmendments.length} مرة)
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums font-bold text-[#0D684E]">
                      {formatMoney(p.expectedGrossProfit, p.currency)}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums">
                      {p.marginPercent.toFixed(1)}%
                    </td>
                    <td className="px-3.5 py-2.5">
                      {p.profitRecognitionStatus === 'REALIZED' ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px] inline-flex items-center gap-1">
                          <Check className="w-3 h-3" />
                          نهائية — معتمد
                        </span>
                      ) : p.profitRecognitionStatus === 'UNCONFIRMED_SUPPLY_COST' ? (
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 font-bold text-[11px] inline-flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 text-amber-700" />
                          تكلفة غير نهائية (حظر الاعتراف)
                        </span>
                      ) : p.profitRecognitionStatus === 'PROVISIONAL' ? (
                        <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-bold text-[11px]">
                          ملغى (مستبعد من الإجماليات)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-[11px]">
                          تقديري مبدئي
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5 font-mono tabular-nums font-bold">
                      {p.profitRecognitionStatus === 'REALIZED' ? (
                        <span className="text-emerald-800">{formatMoney(p.realizedProfit, p.currency)}</span>
                      ) : (
                        <span className="text-slate-400 font-normal">
                          {formatMoney(0, p.currency)} (معلّق)
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-2.5">
                      {targetRes && (
                        <button
                          type="button"
                          data-testid={`open-amend-cost-modal-${p.reservationId}`}
                          onClick={() => {
                            setAmendTargetRes(targetRes);
                            setAmendNewCost(p.totalSupplyCost);
                            setAmendResult(null);
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Sliders className="w-3 h-3 text-[#6E1423]" />
                          <span>تعديل التكلفة</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

    {/* TAB 5: FINANCIAL RECONCILIATION AUDIT (Kept mounted via hidden class) */}
    <div
      className={
        financeTab === 'RECONCILIATION'
          ? `bg-white rounded-xl border border-slate-200 ${density.cardPad} space-y-6`
          : 'hidden'
      }
    >
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0F1D3A] flex items-center justify-center text-[#C9A84C]">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F1D3A]">
                المطابقة المالية الشاملة وتدقيق الأرصدة (8 معايير محاسبية رقابية)
              </h3>
              <p className="text-xs text-slate-600 mt-0.5">
                فحص آلي صارم للدفاتر، وفصل الحسابات الثمانية، وعزل العملات، ومطابقة الصندوق والبنوك، وسلامة الاستردادات وتوزيع الفواتير
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {reconciliationReport.isBalanced ? (
              <span className="px-3 py-1.5 rounded-xl bg-emerald-100 text-emerald-900 font-bold text-xs inline-flex items-center gap-1.5 border border-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                المطابقة متوازنة بنسبة 100% (Variance: 0.00 SAR)
              </span>
            ) : (
              <span className="px-3 py-1.5 rounded-xl bg-red-100 text-red-900 font-bold text-xs inline-flex items-center gap-1.5 border border-red-300">
                <AlertTriangle className="w-4 h-4 text-red-700" />
                يوجد فرق محاسبي يتطلب مراجعة
              </span>
            )}
          </div>
        </div>

        {/* Totals Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono tabular-nums">
          <div className="p-3.5 rounded-xl border border-slate-200 bg-[#FAF8F5]">
            <span className="font-sans text-slate-500">ذمم العملاء المدينة (SAR)</span>
            <div className="text-base font-bold text-[#0F1D3A] mt-1">
              {formatMoney(reconciliationReport.totalReceivablesSAR, 'SAR')}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-[#FAF8F5]">
            <span className="font-sans text-slate-500">مستحقات الموردين الدائنة (SAR)</span>
            <div className="text-base font-bold text-[#6E1423] mt-1">
              {formatMoney(reconciliationReport.totalPayablesSAR, 'SAR')}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-[#FAF8F5]">
            <span className="font-sans text-slate-500">إجمالي سيولة الصندوق والبنوك (SAR)</span>
            <div className="text-base font-bold text-[#0D684E] mt-1">
              {formatMoney(reconciliationReport.totalLiquidFundsSAR, 'SAR')}
            </div>
          </div>
          <div className="p-3.5 rounded-xl border border-slate-200 bg-emerald-50/50">
            <span className="font-sans text-emerald-900 font-bold">الأرباح المحققة المعترف بها (SAR)</span>
            <div className="text-base font-bold text-[#0D684E] mt-1">
              {formatMoney(reconciliationReport.totalRealizedProfitSAR, 'SAR')}
            </div>
          </div>
        </div>

        {/* 8 Audit Checks Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reconciliationReport.checks.map((chk) => (
            <div
              key={chk.checkId}
              className="p-4 rounded-xl border border-slate-200 bg-[#FAF8F5] space-y-2 text-xs"
            >
              <div className="flex items-center justify-between">
                <span className="font-bold text-sm text-[#0F1D3A]">{chk.titleAr}</span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold font-mono text-[11px] inline-flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  {chk.status}
                </span>
              </div>
              <p className="text-slate-600 leading-relaxed">{chk.detailsAr}</p>
              <div className="p-2 rounded-lg bg-white border border-slate-200 text-[11px] font-mono text-slate-700">
                <span className="font-sans text-slate-500 block mb-0.5">الدليل المحاسبي / المعادلة:</span>
                {chk.evidenceData ? JSON.stringify(chk.evidenceData) : 'معادلة متطابقة 100%'}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-200">
                <span>الفارق المحاسبي:</span>
                <span className="font-mono font-bold text-emerald-700">
                  {formatMoney(chk.varianceAmount, 'SAR')}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Disclaimer Notice Banner (Order 05 Section 7) */}
        <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl text-xs text-amber-950 space-y-1.5">
          <div className="font-bold flex items-center gap-2 text-sm text-[#0F1D3A]">
            <AlertTriangle className="w-4 h-4 text-amber-700" />
            <span>إشعار المسؤولية القانونية والمحاسبية والضريبية (Section 7)</span>
          </div>
          <p className="text-slate-700 leading-relaxed">{reconciliationReport.disclaimerAr}</p>
        </div>
      </div>

      {/* TAB 6 (COMMAND 31): INVOICES, PAYMENT ALLOCATION, DUE DATES & AR/AP AGING */}
      <div className={financeTab === 'INVOICES_AND_AGING' ? 'space-y-6' : 'hidden'}>
        <InvoicesAndAgingPanel snapshot={snapshot} onOpenPrintModal={onOpenPrintModal} />
      </div>

      {/* Section 5.C: Statement Line Detail Contextual Side Drawer */}
      <ContextualSideDrawer
        open={statementLineDrawerOpen}
        onClose={() => setStatementLineDrawerOpen(false)}
        title="معاينة تفاصيل الحركة المحاسبية في كشف الحساب"
        subtitle={`${activePartyName} · عملة الكشف: ${stmtCurrency}`}
        testId="statement-line-inspector-drawer"
      >
        {(() => {
          const inspectedLine =
            activeStatement.lines.find((l) => l.id === inspectedStatementLineId) ??
            activeStatement.lines[0] ??
            null;
          if (!inspectedLine) {
            return <p className="text-slate-500">اختر سطراً من كشف الحساب لعرض تفاصيله.</p>;
          }
          return (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#6E1423] text-sm">
                    {inspectedLine.referenceNumber}
                  </span>
                  <span className="font-mono text-xs text-slate-600">{formatDate(inspectedLine.date)}</span>
                </div>
                <div className="font-bold text-[#0F1D3A]">{inspectedLine.typeLabelAr}</div>
                <p className="text-slate-700 leading-relaxed">{inspectedLine.description}</p>
              </div>
              <div className="grid grid-cols-3 gap-2 font-mono text-xs">
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <span className="font-sans text-[11px] text-slate-500 block">مدين (Debit)</span>
                  <strong className="text-[#6E1423]">
                    {formatMoney(inspectedLine.debit, inspectedLine.currency)}
                  </strong>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <span className="font-sans text-[11px] text-slate-500 block">دائن (Credit)</span>
                  <strong className="text-[#0D684E]">
                    {formatMoney(inspectedLine.credit, inspectedLine.currency)}
                  </strong>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-[#FAF8F5]">
                  <span className="font-sans text-[11px] text-slate-500 block">الرصيد المتحرك</span>
                  <strong className="text-[#0F1D3A]">
                    {formatMoney(inspectedLine.runningBalance, inspectedLine.currency)}
                  </strong>
                </div>
              </div>
              <div className="p-3 rounded-xl border border-slate-200 bg-white text-xs font-mono flex items-center justify-between">
                <span className="font-sans text-slate-500">المعادل الموثق بالريال السعودي (SAR):</span>
                <strong className="text-[#0F1D3A]">
                  {formatMoney(inspectedLine.equivalentBalanceSAR, 'SAR')}
                </strong>
              </div>

              {/* Contextual Quick Actions */}
              {onNavigate && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setStatementLineDrawerOpen(false);
                      onNavigate(stmtPartyType === 'CUSTOMER' ? 'CUSTOMERS' : 'SUPPLIERS', stmtPartyId);
                    }}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>فتح ملف {stmtPartyType === 'CUSTOMER' ? 'العميل' : 'المورد'}</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-500" />
                  </button>
                  {(() => {
                    const matchedRes = snapshot.reservations.find(
                      (r) =>
                        r.reservationNumber === inspectedLine.referenceNumber ||
                        r.id === inspectedLine.referenceNumber ||
                        inspectedLine.description.includes(r.reservationNumber)
                    );
                    if (!matchedRes) return null;
                    return (
                      <button
                        type="button"
                        onClick={() => {
                          setStatementLineDrawerOpen(false);
                          onNavigate('RESERVATIONS', matchedRes.id);
                        }}
                        className="flex-1 px-3 py-2 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <span>فتح تفاصيل الحجز ({matchedRes.reservationNumber})</span>
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#C9A84C]" />
                      </button>
                    );
                  })()}
                </div>
              )}
            </div>
          );
        })()}
      </ContextualSideDrawer>

      {/* Record Payment Modal */}
      <UnifiedModal
        open={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        title="تسجيل عملية تحصيل من عميل أو سداد لمورد"
        subtitle="محمية بمفاتيح عدم التكرار والتحكم في تعارض التعديل المتزامن (Idempotency & OCC)"
        maxWidth="lg"
        testId="record-payment-modal"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowPaymentModal(false)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
            >
              إغلاق
            </button>
            <button
              type="submit"
              form="record-payment-form"
              data-testid="submit-payment-btn"
              disabled={isSubmittingPayment}
              className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#1a2f5e] transition-colors shadow-xs"
            >
              {isSubmittingPayment && <Loader2 className="w-4 h-4 animate-spin text-[#C9A84C]" />}
              <span>{isSubmittingPayment ? 'جاري الاعتماد والتسجيل...' : 'اعتماد وتسجيل الدفعة'}</span>
            </button>
          </>
        }
      >
        {Object.keys(paymentFieldErrors).length > 0 && (
          <div className="p-3 mb-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2 text-xs">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block">يرجى تصحيح أخطاء الإدخال التالية:</span>
              <ul className="list-disc list-inside mt-1 space-y-0.5 text-[11px]">
                {Object.values(paymentFieldErrors).map((msg, i) => (
                  <li key={i}>{msg}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        <form id="record-payment-form" onSubmit={handleRecordPayment} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#F1EFEA] rounded-xl">
            <button
              type="button"
              onClick={() => {
                setPayDirection('INBOUND_FROM_CUSTOMER');
                const firstCust = snapshot.customers[0];
                setPayPartyId(firstCust?.id ?? '');
                setPayReservationId('');
                if (firstCust) {
                  setPayCurrency(firstCust.preferredCurrency);
                  setPayAccountId(pickAccountForCurrency(firstCust.preferredCurrency));
                }
              }}
              className={`py-2 rounded-lg font-bold cursor-pointer transition-colors ${
                payDirection === 'INBOUND_FROM_CUSTOMER' ? 'bg-[#0D684E] text-white shadow-xs' : 'text-slate-700 hover:text-[#0F1D3A]'
              }`}
            >
              تحصيل وارد من عميل
            </button>
            <button
              type="button"
              onClick={() => {
                setPayDirection('OUTBOUND_TO_SUPPLIER');
                const firstSup = snapshot.suppliers[0];
                setPayPartyId(firstSup?.id ?? '');
                setPayReservationId('');
                if (firstSup) {
                  setPayCurrency(firstSup.defaultCurrency);
                  setPayAccountId(pickAccountForCurrency(firstSup.defaultCurrency));
                }
              }}
              className={`py-2 rounded-lg font-bold cursor-pointer transition-colors ${
                payDirection === 'OUTBOUND_TO_SUPPLIER' ? 'bg-[#6E1423] text-white shadow-xs' : 'text-slate-700 hover:text-[#0F1D3A]'
              }`}
            >
              سداد صادر لمورد
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="font-semibold text-slate-700">
                {payDirection === 'INBOUND_FROM_CUSTOMER' ? 'العميل / وكالة الأسفار' : 'المورد الفندقي'}{' '}
                <span className="text-rose-500">*</span>
              </label>
              {payDirection === 'INBOUND_FROM_CUSTOMER' ? (
                <button
                  type="button"
                  onClick={() => {
                    setQuickCustomerTarget('PAYMENT');
                    setShowQuickCustomer(true);
                  }}
                  className="text-[11px] font-bold text-[#6E1423] hover:text-rose-900 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>عميل/وكالة جديد</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowQuickSupplier(true)}
                  className="text-[11px] font-bold text-[#0D684E] hover:text-emerald-900 hover:underline flex items-center gap-0.5 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>مورد جديد</span>
                </button>
              )}
            </div>
            <select
              value={payPartyId}
              onChange={(e) => {
                const nextId = e.target.value;
                setPayPartyId(nextId);
                setPayReservationId('');
                if (payDirection === 'INBOUND_FROM_CUSTOMER') {
                  const c = snapshot.customers.find((x) => x.id === nextId);
                  if (c) {
                    setPayCurrency(c.preferredCurrency);
                    setPayAccountId(pickAccountForCurrency(c.preferredCurrency));
                  }
                } else {
                  const s = snapshot.suppliers.find((x) => x.id === nextId);
                  if (s) {
                    setPayCurrency(s.defaultCurrency);
                    setPayAccountId(pickAccountForCurrency(s.defaultCurrency));
                  }
                }
              }}
              className={`w-full rounded-lg border ${
                paymentFieldErrors.payPartyId ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
              } px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]`}
            >
              {payDirection === 'INBOUND_FROM_CUSTOMER'
                ? snapshot.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName}
                    </option>
                  ))
                : snapshot.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.tradeName}
                    </option>
                  ))}
            </select>
            {paymentFieldErrors.payPartyId && (
              <p className="text-[11px] text-rose-600 mt-1">{paymentFieldErrors.payPartyId}</p>
            )}
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              الحجز المرتبط (يملأ المبلغ والعملة تلقائياً عند الاختيار)
            </label>
            <select
              value={payReservationId}
              onChange={(e) => applyReservationToPaymentForm(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
            >
              <option value="">دفعة عامة على الحساب (غير مرتبطة بحجز محدد)</option>
              {eligibleReservationsForPayment.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reservationNumber} — {r.leadGuestName} (متبقي: {formatMoney(r.remainingBalance, r.currency)})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                المبلغ <span className="text-rose-500">*</span>
              </label>
              <input
                type="number"
                min={1}
                required
                value={payAmount}
                onChange={(e) => setPayAmount(Number(e.target.value))}
                className={`w-full rounded-lg border ${
                  paymentFieldErrors.payAmount ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                } px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]`}
              />
              {paymentFieldErrors.payAmount && (
                <p className="text-[11px] text-rose-600 mt-1">{paymentFieldErrors.payAmount}</p>
              )}
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العملة</label>
              <select
                value={payCurrency}
                onChange={(e) => {
                  const c = e.target.value as CurrencyCode;
                  setPayCurrency(c);
                  setPayAccountId(pickAccountForCurrency(c));
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              >
                <option value="SAR">SAR — الريال السعودي</option>
                <option value="MAD">MAD — الدرهم المغربي</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                الحساب المالي (البنك/الصندوق) <span className="text-rose-500">*</span>
              </label>
              <select
                value={payAccountId}
                onChange={(e) => setPayAccountId(e.target.value)}
                className={`w-full rounded-lg border ${
                  paymentFieldErrors.payAccountId ? 'border-rose-400 bg-rose-50/20' : 'border-slate-300'
                } px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]`}
              >
                {snapshot.financialAccounts
                  .filter((a) => a.currency === payCurrency && a.isActive)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nameAr} (v{a.version ?? 1})
                    </option>
                  ))}
              </select>
              {paymentFieldErrors.payAccountId && (
                <p className="text-[11px] text-rose-600 mt-1">{paymentFieldErrors.payAccountId}</p>
              )}
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">طريقة الدفع</label>
              <select
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
                data-testid="single-payment-method-select"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              >
                <option value="BANK_TRANSFER">حوالة بنكية (Bank Transfer)</option>
                <option value="CASH">نقداً في الصندوق (Cash)</option>
                <option value="DEPOSIT">إيداع بنكي مباشر (Deposit)</option>
                <option value="CHEQUE">شيك مصرفي (Cheque)</option>
                <option value="CARD">بطاقة بنكية / إلكترونية (Card)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">ملاحظات / رقم الحوالة البنكية</label>
            <input
              type="text"
              value={payNotes}
              onChange={(e) => setPayNotes(e.target.value)}
              placeholder="مثال: حوالة مصرف الراجحي رقم..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
            />
          </div>

          <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-200 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="truncate">
                <span className="text-slate-500 block text-[11px]">
                  مفتاح عدم التكرار للطلب (Idempotency Key):
                </span>
                <span className="font-mono font-bold text-[#0F1D3A]">{payIdempotencyKey}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setPayIdempotencyKey(`IDEM-PAY-${Date.now()}`);
                    setPayResult(null);
                  }}
                  className="px-2.5 py-1 rounded bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                >
                  مفتاح جديد
                </button>
              </div>
            </div>
          </div>

          {renderOutcomeBadge(payResult)}
        </form>
      </UnifiedModal>

      {/* Refund Modal (Order 03) */}
      <UnifiedModal
        open={Boolean(refundTargetPayment)}
        onClose={() => setRefundTargetPayment(null)}
        title="رد الأموال الموثق (Refund — الأمر 03)"
        subtitle={
          refundTargetPayment
            ? `الدفعة الأصلية: ${refundTargetPayment.referenceNumber} — المتاح: ${formatMoney(
                Math.max(0, refundTargetPayment.amount - (refundTargetPayment.refundedAmount ?? 0)),
                refundTargetPayment.currency
              )}`
            : undefined
        }
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRefundTargetPayment(null)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
            >
              إغلاق
            </button>
            <button
              type="submit"
              form="refund-payment-form"
              className="px-5 py-2 rounded-lg bg-[#6E1423] text-white font-semibold hover:bg-[#520e1a] transition-colors cursor-pointer shadow-xs"
            >
              تنفيذ رد الأموال
            </button>
          </>
        }
      >
        {refundTargetPayment && (
          <form id="refund-payment-form" onSubmit={handleRefundSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                مبلغ الاسترداد ({refundTargetPayment.currency})
              </label>
              <input
                type="number"
                min={1}
                required
                value={refundAmount}
                onChange={(e) => setRefundAmount(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">سبب رد الأموال (إلزامي)</label>
              <input
                type="text"
                required
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            {refundTargetPayment.direction === 'INBOUND_FROM_CUSTOMER' && (() => {
              const matchingOverrides = (snapshot.creditOverrideApprovals ?? []).filter(
                (a) =>
                  a.customerId === refundTargetPayment.partyId &&
                  a.currency === refundTargetPayment.currency &&
                  a.operationType === 'REFUND_CUSTOMER_PAYMENT' &&
                  a.status === 'APPROVED'
              );
              if (matchingOverrides.length === 0) return null;
              return (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    موافقة تجاوز ائتماني للاسترداد (اختياري عند تجاوز الحد)
                  </label>
                  <select
                    value={refundCreditOverrideId}
                    onChange={(e) => setRefundCreditOverrideId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white text-xs"
                  >
                    <option value="">بدون موافقة تجاوز</option>
                    {matchingOverrides.map((ov) => (
                      <option key={ov.id} value={ov.id}>
                        {ov.id} — حد الالتزام: {formatMoney(ov.requestedObligationAmount, ov.currency)} ({ov.reason})
                      </option>
                    ))}
                  </select>
                </div>
              );
            })()}
            <div className="bg-[#F1EFEA] p-2.5 rounded-lg border border-slate-200 flex items-center justify-between gap-2">
              <div className="truncate">
                <span className="text-slate-500 block text-[11px]">مفتاح عدم التكرار (Idempotency Key):</span>
                <span className="font-mono font-bold text-[#0F1D3A]">{refundIdempotencyKey}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setRefundIdempotencyKey(`IDEM-REF-${refundTargetPayment.id}-${Date.now()}`);
                  setRefundResult(null);
                }}
                className="px-2 py-1 rounded bg-white border border-slate-300 text-slate-700 font-semibold shrink-0 cursor-pointer hover:bg-slate-50"
              >
                مفتاح جديد
              </button>
            </div>
            {renderOutcomeBadge(refundResult)}
          </form>
        )}
      </UnifiedModal>

      {/* Order 04 Section 3: Documented Accounting Error Correction Modal */}
      <UnifiedModal
        open={Boolean(correctionTargetPayment)}
        onClose={() => setCorrectionTargetPayment(null)}
        title="تصحيح الأخطاء المحاسبية الموثق دون حذف الأصل (الأمر 04 القسم 3)"
        subtitle={
          correctionTargetPayment
            ? `العملية الأصلية المحفوظة: ${correctionTargetPayment.referenceNumber} — المبلغ: ${formatMoney(
                correctionTargetPayment.amount,
                correctionTargetPayment.currency
              )}`
            : undefined
        }
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setCorrectionTargetPayment(null)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
            >
              إغلاق
            </button>
            <button
              type="submit"
              form="correction-form"
              data-testid="submit-correction-btn"
              className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] transition-colors cursor-pointer shadow-xs"
            >
              اعتماد القيد التصحيحي الموثق
            </button>
          </>
        }
      >
        {correctionTargetPayment && (
          <form id="correction-form" onSubmit={handleCorrectionSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">نوع الإجراء التصحيحي الموثق</label>
              <select
                value={correctionType}
                onChange={(e) => setCorrectionType(e.target.value as FinancialCorrectionType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              >
                <option value="REVERSAL">REVERSAL — قيد عكسي كامل للسند الخاطئ</option>
                <option value="CREDIT_NOTE">CREDIT_NOTE — إشعار دائن / مدين تصحيحي</option>
                <option value="ADJUSTMENT">ADJUSTMENT — قيد تسوية جزئي لفرق المبلغ</option>
              </select>
            </div>

            {correctionType === 'ADJUSTMENT' && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  فرق التسوية ({correctionTargetPayment.currency}) — سالب للتخفيض أو موجب للزيادة
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={correctionDelta}
                  onChange={(e) => setCorrectionDelta(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-slate-700 mb-1">سبب التصحيح المحاسبي (إلزامي للتدقيق)</label>
              <input
                type="text"
                required
                value={correctionReason}
                onChange={(e) => setCorrectionReason(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>

            {renderOutcomeBadge(correctionResult)}
          </form>
        )}
      </UnifiedModal>

      {/* Order 05 Section 5: Documented Supply Cost Amendment Modal */}
      <UnifiedModal
        open={Boolean(amendTargetRes)}
        onClose={() => setAmendTargetRes(null)}
        title="تعديل تكلفة التوريد الموثق (الأمر 05 — القسم 5)"
        subtitle={
          amendTargetRes
            ? `الحجز: ${amendTargetRes.reservationNumber} — النزيل: ${amendTargetRes.leadGuestName} — التكلفة الحالية: ${formatMoney(
                amendTargetRes.totalSupplyCost,
                amendTargetRes.currency
              )}`
            : undefined
        }
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAmendTargetRes(null)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="amend-cost-form"
              data-testid="submit-cost-amendment-btn"
              className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] transition-colors cursor-pointer shadow-xs"
            >
              اعتماد تعديل التكلفة وإعادة احتساب الأرباح
            </button>
          </>
        }
      >
        {amendTargetRes && (
          <form id="amend-cost-form" onSubmit={handleAmendCostSubmit} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                تكلفة التوريد الجديدة المعتمدة ({amendTargetRes.currency})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                required
                value={amendNewCost}
                onChange={(e) => setAmendNewCost(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                سبب التعديل المحاسبي وتوثيق المورد (إلزامي للرقابة)
              </label>
              <input
                type="text"
                required
                value={amendReason}
                onChange={(e) => setAmendReason(e.target.value)}
                placeholder="مثال: فاتورة نهائية من فندق دار التوحيد بفرق السعر..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>

            <div className="p-3 bg-[#F1EFEA] rounded-xl border border-slate-200 space-y-1 font-mono text-[11px]">
              <div className="flex justify-between">
                <span className="font-sans text-slate-500">فرق التكلفة الناتج ({amendTargetRes.currency}):</span>
                <span className={amendNewCost - amendTargetRes.totalSupplyCost > 0 ? 'text-red-700 font-bold' : 'text-emerald-700 font-bold'}>
                  {formatMoney(amendNewCost - amendTargetRes.totalSupplyCost, amendTargetRes.currency)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="font-sans text-slate-500">الأثر على الربح الإجمالي ({amendTargetRes.currency}):</span>
                <span className="font-bold text-[#0F1D3A]">
                  {formatMoney(amendTargetRes.totalSellAmount - amendNewCost, amendTargetRes.currency)}
                </span>
              </div>
            </div>

            {amendResult && (
              <div className="p-3 rounded-lg bg-emerald-50 text-emerald-900 border border-emerald-200 text-xs font-semibold">
                {amendResult}
              </div>
            )}
          </form>
        )}
      </UnifiedModal>

      <QuickEntityModal
        open={showQuickCustomer || showQuickSupplier}
        entityType={showQuickSupplier ? 'SUPPLIER' : 'CUSTOMER'}
        allowSwitch={true}
        snapshot={snapshot}
        onClose={() => {
          setShowQuickCustomer(false);
          setShowQuickSupplier(false);
        }}
        onCustomerCreated={(customer) => {
          if (quickCustomerTarget === 'PAYMENT') {
            setPayDirection('INBOUND_FROM_CUSTOMER');
            setPayPartyId(customer.id);
            setPayReservationId('');
            setPayCurrency(customer.preferredCurrency);
            setPayAccountId(pickAccountForCurrency(customer.preferredCurrency));
          } else {
            setMultiCustomerId(customer.id);
            setMultiAllocations({});
            setMultiCurrency(customer.preferredCurrency);
            setMultiAccountId(pickAccountForCurrency(customer.preferredCurrency));
          }
        }}
        onSupplierCreated={(supplier) => {
          setPayDirection('OUTBOUND_TO_SUPPLIER');
          setPayPartyId(supplier.id);
          setPayReservationId('');
          setPayCurrency(supplier.defaultCurrency);
          setPayAccountId(pickAccountForCurrency(supplier.defaultCurrency));
        }}
      />

      {/* COMMAND 34: Payment & Receipt Attachments Modal */}
      <UnifiedModal
        open={Boolean(attachmentsTargetPayment)}
        onClose={() => setAttachmentsTargetPayment(null)}
        title={
          attachmentsTargetPayment
            ? `وثائق ومرفقات الدفعة (${attachmentsTargetPayment.referenceNumber})`
            : 'وثائق الدفعة'
        }
        subtitle={
          attachmentsTargetPayment
            ? `${attachmentsTargetPayment.partyName} — ${formatMoney(attachmentsTargetPayment.amount, attachmentsTargetPayment.currency)}`
            : undefined
        }
        maxWidth="3xl"
        testId="payment-attachments-modal"
      >
        {attachmentsTargetPayment && (
          <EntityAttachmentsPanel
            snapshot={snapshot}
            entityType="PAYMENT"
            entityId={attachmentsTargetPayment.id}
            referenceCode={attachmentsTargetPayment.referenceNumber}
            entityDisplayName={`${attachmentsTargetPayment.referenceNumber} — ${attachmentsTargetPayment.partyName}`}
            compact
          />
        )}
      </UnifiedModal>
    </div>
  );
};

