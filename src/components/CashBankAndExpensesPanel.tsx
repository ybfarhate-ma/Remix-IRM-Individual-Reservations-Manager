import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowUpRight,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FileText,
  Landmark,
  Lock,
  Paperclip,
  Plus,
  Power,
  Receipt,
  RotateCcw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  ExpenseScope,
  FinancialAccount,
  NavigationModuleId,
  TransactionResult,
} from '../types/irm';
import type { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  EXPENSE_CATEGORY_CATALOG,
  buildExpenseReportPure,
  buildFinancialAccountStatementPure,
  buildLiquidFundsSummaryPure,
  getCashMovementTypeLabelAr,
} from '../services/irmEngine';
import {
  formatDate,
  formatMoney,
  fromCents,
  getCurrentLocalIsoDate,
  toCents,
} from '../utils/formatDate';
import {
  EmptyState,
  FeedbackBanner,
  UnifiedModal,
  useUiDensity,
} from '../utils/irmUiHelpers';
import { exportToExcelSpreadsheet } from '../services/exportService';
import type { PrintableDocumentPayload } from './PrintableDocumentModal';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';

interface CashBankAndExpensesPanelProps {
  snapshot: IrmDatabaseSnapshot;
  onNavigate?: (module: NavigationModuleId, entityId?: string) => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
}

type CashSubTab = 'ACCOUNTS' | 'EXPENSES' | 'TRANSFERS' | 'STATEMENTS_REPORTS';

const OPERATIONAL_CATEGORIES = (
  Object.entries(EXPENSE_CATEGORY_CATALOG) as Array<
    [ExpenseCategory, { scope: ExpenseScope; labelAr: string }]
  >
).filter(([, meta]) => meta.scope === 'OPERATIONAL');

const RESERVATION_CATEGORIES = (
  Object.entries(EXPENSE_CATEGORY_CATALOG) as Array<
    [ExpenseCategory, { scope: ExpenseScope; labelAr: string }]
  >
).filter(([, meta]) => meta.scope === 'RESERVATION');

export const CashBankAndExpensesPanel: React.FC<CashBankAndExpensesPanelProps> = ({
  snapshot,
  onNavigate,
  onOpenPrintModal,
}) => {
  const { tokens: density } = useUiDensity();

  const canManageAccounts = irmRepository.hasPermission(['APPROVE_FINANCE', 'MANAGE_SETTINGS']);
  const canRecordExpense = irmRepository.hasPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);
  const canApproveReversal = irmRepository.hasPermission(['APPROVE_FINANCE']);
  const canTransfer = irmRepository.hasPermission(['MANAGE_FINANCE', 'APPROVE_FINANCE']);

  const [activeTab, setActiveTab] = useState<CashSubTab>('ACCOUNTS');
  const [globalFeedback, setGlobalFeedback] = useState<{
    tone: 'success' | 'warning' | 'error' | 'info';
    text: string;
  } | null>(null);
  const [attachmentsTargetExpense, setAttachmentsTargetExpense] = useState<Expense | null>(null);

  // ============================================================================
  // COMPUTED SUMMARIES (SINGLE LEDGER SOURCE OF TRUTH)
  // ============================================================================
  const liquidSummary = useMemo(
    () =>
      buildLiquidFundsSummaryPure({
        financialAccounts: snapshot.financialAccounts,
        cashMovements: snapshot.cashMovements,
      }),
    [snapshot.financialAccounts, snapshot.cashMovements]
  );

  const activeAccounts = useMemo(
    () => snapshot.financialAccounts.filter((a) => a.isActive),
    [snapshot.financialAccounts]
  );

  // ============================================================================
  // 1. ACCOUNT CREATE / EDIT / TOGGLE STATE
  // ============================================================================
  const [accountModalMode, setAccountModalMode] = useState<'CREATE' | 'EDIT' | null>(null);
  const [editingAccount, setEditingAccount] = useState<FinancialAccount | null>(null);
  const [accType, setAccType] = useState<'CASH' | 'BANK'>('CASH');
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accCurrency, setAccCurrency] = useState<CurrencyCode>('SAR');
  const [accBankName, setAccBankName] = useState('');
  const [accIbanRef, setAccIbanRef] = useState('');
  const [accCustodian, setAccCustodian] = useState('');
  const [accOpeningBalance, setAccOpeningBalance] = useState<string>('0');
  const [accAllowOverdraft, setAccAllowOverdraft] = useState<boolean>(false);
  const [accNotes, setAccNotes] = useState('');
  const [accIdemKey, setAccIdemKey] = useState('');
  const [accSubmitting, setAccSubmitting] = useState(false);
  const [accError, setAccError] = useState<string | null>(null);

  const [toggleTargetAccount, setToggleTargetAccount] = useState<FinancialAccount | null>(null);
  const [toggleReason, setToggleReason] = useState('');
  const [toggleSubmitting, setToggleSubmitting] = useState(false);
  const [toggleError, setToggleError] = useState<string | null>(null);

  const openCreateAccountModal = (defaultType: 'CASH' | 'BANK' = 'CASH') => {
    setEditingAccount(null);
    setAccountModalMode('CREATE');
    setAccType(defaultType);
    setAccCode(defaultType === 'CASH' ? `CSH-SAR-${Date.now().toString().slice(-3)}` : `BNK-SAR-${Date.now().toString().slice(-3)}`);
    setAccName('');
    setAccCurrency('SAR');
    setAccBankName(defaultType === 'CASH' ? 'خزينة المكتب' : '');
    setAccIbanRef('');
    setAccCustodian('');
    setAccOpeningBalance('0');
    setAccAllowOverdraft(false);
    setAccNotes('');
    setAccIdemKey(`IDEM-ACC-NEW-${Date.now()}`);
    setAccError(null);
  };

  const openEditAccountModal = (acc: FinancialAccount) => {
    setEditingAccount(acc);
    setAccountModalMode('EDIT');
    setAccType(acc.accountType);
    setAccCode(acc.code);
    setAccName(acc.nameAr);
    setAccCurrency(acc.currency);
    setAccBankName(acc.bankName);
    setAccIbanRef(acc.ibanOrAccountNumber);
    setAccCustodian(acc.custodianName || '');
    setAccOpeningBalance(String(acc.openingBalance));
    setAccAllowOverdraft(Boolean(acc.allowOverdraft));
    setAccNotes(acc.notes || '');
    setAccIdemKey(`IDEM-ACC-UPD-${acc.id}-${Date.now()}`);
    setAccError(null);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (accSubmitting) return;
    setAccError(null);
    setAccSubmitting(true);
    try {
      if (accountModalMode === 'CREATE') {
        const res = await irmRepository.createFinancialAccount({
          code: accCode,
          nameAr: accName,
          accountType: accType,
          currency: accCurrency,
          bankName: accBankName,
          ibanOrAccountNumber: accIbanRef,
          openingBalance: Number(accOpeningBalance || '0'),
          custodianName: accCustodian,
          allowOverdraft: accAllowOverdraft,
          notes: accNotes,
          idempotencyKey: accIdemKey,
        });
        if (!res.success && res.outcomeStatus !== 'ALREADY_PROCESSED') {
          setAccError(res.messageAr);
          return;
        }
        setGlobalFeedback({ tone: 'success', text: res.messageAr });
        setAccountModalMode(null);
      } else if (accountModalMode === 'EDIT' && editingAccount) {
        const res = await irmRepository.updateFinancialAccount({
          accountId: editingAccount.id,
          nameAr: accName,
          bankName: accBankName,
          ibanOrAccountNumber: accIbanRef,
          custodianName: accCustodian,
          allowOverdraft: accAllowOverdraft,
          notes: accNotes,
          expectedVersion: editingAccount.version ?? 1,
          idempotencyKey: accIdemKey,
        });
        if (!res.success && res.outcomeStatus !== 'ALREADY_PROCESSED') {
          setAccError(res.messageAr);
          return;
        }
        setGlobalFeedback({ tone: 'success', text: res.messageAr });
        setAccountModalMode(null);
      }
    } finally {
      setAccSubmitting(false);
    }
  };

  const handleConfirmToggleAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!toggleTargetAccount || toggleSubmitting) return;
    setToggleError(null);
    setToggleSubmitting(true);
    try {
      const res = await irmRepository.toggleFinancialAccountActive({
        accountId: toggleTargetAccount.id,
        isActive: !toggleTargetAccount.isActive,
        reason: toggleReason,
        expectedVersion: toggleTargetAccount.version ?? 1,
        idempotencyKey: `IDEM-ACC-TGL-${toggleTargetAccount.id}-${Date.now()}`,
      });
      if (!res.success) {
        setToggleError(res.messageAr);
        return;
      }
      setGlobalFeedback({ tone: 'success', text: res.messageAr });
      setToggleTargetAccount(null);
      setToggleReason('');
    } finally {
      setToggleSubmitting(false);
    }
  };

  // ============================================================================
  // 2. EXPENSES RECORDING / REVERSAL / CORRECTION STATE
  // ============================================================================
  const [expFilterScope, setExpFilterScope] = useState<'ALL' | ExpenseScope>('ALL');
  const [expFilterCategory, setExpFilterCategory] = useState<'ALL' | ExpenseCategory>('ALL');
  const [expFilterCurrency, setExpFilterCurrency] = useState<'ALL' | CurrencyCode>('ALL');
  const [expFilterAccountId, setExpFilterAccountId] = useState<'ALL' | string>('ALL');
  const [expFilterStart, setExpFilterStart] = useState<string>('');
  const [expFilterEnd, setExpFilterEnd] = useState<string>('');
  const [expIncludeReversed, setExpIncludeReversed] = useState<boolean>(true);

  const expenseReport = useMemo(
    () =>
      buildExpenseReportPure({
        expenses: snapshot.expenses || [],
        startDate: expFilterStart || null,
        endDate: expFilterEnd || null,
        scope: expFilterScope,
        category: expFilterCategory,
        accountId: expFilterAccountId,
        currency: expFilterCurrency,
        includeReversed: expIncludeReversed,
      }),
    [
      snapshot.expenses,
      expFilterStart,
      expFilterEnd,
      expFilterScope,
      expFilterCategory,
      expFilterAccountId,
      expFilterCurrency,
      expIncludeReversed,
    ]
  );

  // New Expense Modal (2-step: EDIT -> CONFIRM with balance impact preview)
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [expModalStep, setExpModalStep] = useState<'EDIT' | 'CONFIRM'>('EDIT');
  const [expScope, setExpScope] = useState<ExpenseScope>('OPERATIONAL');
  const [expCategory, setExpCategory] = useState<ExpenseCategory>('RENT');
  const [expDate, setExpDate] = useState<string>(() => getCurrentLocalIsoDate());
  const [expAccountId, setExpAccountId] = useState<string>('');
  const [expAmount, setExpAmount] = useState<string>('');
  const [expBeneficiary, setExpBeneficiary] = useState<string>('');
  const [expReservationId, setExpReservationId] = useState<string>('');
  const [expReceiptRef, setExpReceiptRef] = useState<string>('');
  const [expDescription, setExpDescription] = useState<string>('');
  const [expNotes, setExpNotes] = useState<string>('');
  const [expIdemKey, setExpIdemKey] = useState<string>('');
  const [expSubmitting, setExpSubmitting] = useState(false);
  const [expError, setExpError] = useState<string | null>(null);

  const selectedExpenseAccount = useMemo(
    () => activeAccounts.find((a) => a.id === expAccountId) || null,
    [activeAccounts, expAccountId]
  );

  const eligibleReservationsForExpense = useMemo(() => {
    const accCurrency = selectedExpenseAccount?.currency;
    return snapshot.reservations.filter(
      (r) =>
        r.status !== 'CANCELLED' &&
        r.status !== 'REJECTED' &&
        r.status !== 'EXPIRED' &&
        (!accCurrency || r.currency === accCurrency)
    );
  }, [snapshot.reservations, selectedExpenseAccount]);

  const parsedExpenseAmount = Number(expAmount || '0');
  const projectedExpenseAccountBalance = useMemo(() => {
    if (!selectedExpenseAccount || !Number.isFinite(parsedExpenseAmount)) return null;
    return fromCents(toCents(selectedExpenseAccount.currentBalance) - toCents(parsedExpenseAmount));
  }, [selectedExpenseAccount, parsedExpenseAmount]);

  const isExpenseOverdraftBlocked = useMemo(() => {
    if (!selectedExpenseAccount || !Number.isFinite(parsedExpenseAmount) || parsedExpenseAmount <= 0) {
      return false;
    }
    return (
      !selectedExpenseAccount.allowOverdraft &&
      toCents(selectedExpenseAccount.currentBalance) < toCents(parsedExpenseAmount)
    );
  }, [selectedExpenseAccount, parsedExpenseAmount]);

  const openNewExpenseModal = (initialScope: ExpenseScope = 'OPERATIONAL') => {
    const defaultAcc = activeAccounts[0] || null;
    setExpScope(initialScope);
    setExpCategory(initialScope === 'OPERATIONAL' ? 'RENT' : 'TRANSPORT');
    setExpDate(getCurrentLocalIsoDate());
    setExpAccountId(defaultAcc?.id || '');
    setExpAmount('');
    setExpBeneficiary('');
    const matchingRes = snapshot.reservations.find(
      (r) =>
        r.status !== 'CANCELLED' &&
        r.status !== 'REJECTED' &&
        r.status !== 'EXPIRED' &&
        (!defaultAcc || r.currency === defaultAcc.currency)
    );
    setExpReservationId(initialScope === 'RESERVATION' ? matchingRes?.id || '' : '');
    setExpReceiptRef('');
    setExpDescription('');
    setExpNotes('');
    setExpIdemKey(`IDEM-EXP-${Date.now()}`);
    setExpModalStep('EDIT');
    setExpError(null);
    setShowExpenseModal(true);
  };

  const handleProceedExpenseConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setExpError(null);
    if (!selectedExpenseAccount) {
      setExpError('يرجى اختيار صندوق نقدي أو حساب بنكي نشط للصرف منه.');
      return;
    }
    if (!Number.isFinite(parsedExpenseAmount) || parsedExpenseAmount <= 0) {
      setExpError('يجب إدخال مبلغ مصروف أكبر من صفر.');
      return;
    }
    if (isExpenseOverdraftBlocked) {
      setExpError(
        `رصيد الحساب (${formatMoney(selectedExpenseAccount.currentBalance, selectedExpenseAccount.currency)}) غير كافٍ والسحب على المكشوف غير مفعّل لهذا الحساب.`
      );
      return;
    }
    if (!expBeneficiary.trim()) {
      setExpError('يرجى إدخال اسم المستفيد أو الجهة المستلمة.');
      return;
    }
    if (!expDescription.trim()) {
      setExpError('يرجى إدخال وصف المصروف.');
      return;
    }
    if (expScope === 'RESERVATION' && !expReservationId) {
      setExpError('يرجى اختيار الحجز المرتبط بالمصروف.');
      return;
    }
    setExpModalStep('CONFIRM');
  };

  const handleSubmitExpenseConfirmed = async () => {
    if (!selectedExpenseAccount || expSubmitting) return;
    setExpSubmitting(true);
    setExpError(null);
    try {
      const res = await irmRepository.recordExpense({
        scope: expScope,
        category: expCategory,
        date: expDate,
        amount: parsedExpenseAmount,
        currency: selectedExpenseAccount.currency,
        accountId: selectedExpenseAccount.id,
        beneficiaryName: expBeneficiary,
        reservationId: expScope === 'RESERVATION' ? expReservationId : null,
        description: expDescription,
        notes: expNotes,
        receiptOrInvoiceRef: expReceiptRef,
        idempotencyKey: expIdemKey,
        expectedAccountVersion: selectedExpenseAccount.version ?? 1,
      });
      if (!res.success && res.outcomeStatus !== 'ALREADY_PROCESSED') {
        setExpError(res.messageAr);
        setExpModalStep('EDIT');
        return;
      }
      setGlobalFeedback({ tone: 'success', text: res.messageAr });
      setShowExpenseModal(false);
    } finally {
      setExpSubmitting(false);
    }
  };

  // Reverse / Correct Expense Modal
  const [reverseTargetExpense, setReverseTargetExpense] = useState<Expense | null>(null);
  const [reverseMode, setReverseMode] = useState<'REVERSE' | 'CORRECT'>('REVERSE');
  const [reverseReason, setReverseReason] = useState('');
  const [correctNewAmount, setCorrectNewAmount] = useState('');
  const [correctNewBeneficiary, setCorrectNewBeneficiary] = useState('');
  const [correctNewDesc, setCorrectNewDesc] = useState('');
  const [reverseIdemKey, setReverseIdemKey] = useState('');
  const [reverseSubmitting, setReverseSubmitting] = useState(false);
  const [reverseError, setReverseError] = useState<string | null>(null);

  const openReverseOrCorrectModal = (exp: Expense, mode: 'REVERSE' | 'CORRECT') => {
    setReverseTargetExpense(exp);
    setReverseMode(mode);
    setReverseReason('');
    setCorrectNewAmount(String(exp.amount));
    setCorrectNewBeneficiary(exp.beneficiaryName);
    setCorrectNewDesc(exp.description);
    setReverseIdemKey(`IDEM-${mode}-EXP-${exp.id}-${Date.now()}`);
    setReverseError(null);
  };

  const handleSubmitReverseOrCorrect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reverseTargetExpense || reverseSubmitting) return;
    setReverseError(null);
    setReverseSubmitting(true);
    try {
      if (reverseMode === 'REVERSE') {
        const res = await irmRepository.reverseExpense({
          expenseId: reverseTargetExpense.id,
          reason: reverseReason,
          expectedExpenseVersion: reverseTargetExpense.version ?? 1,
          idempotencyKey: reverseIdemKey,
        });
        if (!res.success) {
          setReverseError(res.messageAr);
          return;
        }
        setGlobalFeedback({ tone: 'success', text: res.messageAr });
        setReverseTargetExpense(null);
      } else {
        const res = await irmRepository.correctExpense({
          originalExpenseId: reverseTargetExpense.id,
          newAmount: Number(correctNewAmount || '0'),
          newBeneficiaryName: correctNewBeneficiary,
          newDescription: correctNewDesc,
          correctionReason: reverseReason,
          expectedExpenseVersion: reverseTargetExpense.version ?? 1,
          idempotencyKey: reverseIdemKey,
        });
        if (!res.success) {
          setReverseError(res.messageAr);
          return;
        }
        setGlobalFeedback({ tone: 'success', text: res.messageAr });
        setReverseTargetExpense(null);
      }
    } finally {
      setReverseSubmitting(false);
    }
  };

  // ============================================================================
  // 3. PAIRED TRANSFER STATE (WITH PRE-CONFIRMATION BALANCE IMPACT)
  // ============================================================================
  const [trfFromId, setTrfFromId] = useState<string>(() => activeAccounts[0]?.id || '');
  const [trfToId, setTrfToId] = useState<string>(() => {
    const first = activeAccounts[0];
    if (!first) return '';
    return activeAccounts.find((a) => a.currency === first.currency && a.id !== first.id)?.id || '';
  });
  const [trfAmount, setTrfAmount] = useState<string>('1000');
  const [trfDesc, setTrfDesc] = useState<string>('تغذية الصندوق النقدي');
  const [trfIdemKey, setTrfIdemKey] = useState<string>(() => `IDEM-TRF-${Date.now()}`);
  const [trfConfirmOpen, setTrfConfirmOpen] = useState(false);
  const [trfSubmitting, setTrfSubmitting] = useState(false);
  const [trfResult, setTrfResult] = useState<TransactionResult | null>(null);
  const [movementsFilterMode, setMovementsFilterMode] = useState<'ALL' | 'TRANSFERS' | 'EXPENSES'>('ALL');

  const trfSourceAccount = useMemo(
    () => activeAccounts.find((a) => a.id === trfFromId) || null,
    [activeAccounts, trfFromId]
  );

  const eligibleTransferTargets = useMemo(() => {
    if (!trfSourceAccount) return [];
    return activeAccounts.filter(
      (a) => a.currency === trfSourceAccount.currency && a.id !== trfSourceAccount.id
    );
  }, [activeAccounts, trfSourceAccount]);

  const trfTargetAccount = useMemo(
    () => eligibleTransferTargets.find((a) => a.id === trfToId) || null,
    [eligibleTransferTargets, trfToId]
  );

  useEffect(() => {
    if (!trfSourceAccount && activeAccounts.length > 0) {
      setTrfFromId(activeAccounts[0].id);
      return;
    }
    if (trfSourceAccount && !eligibleTransferTargets.some((a) => a.id === trfToId)) {
      setTrfToId(eligibleTransferTargets[0]?.id || '');
    }
  }, [activeAccounts, trfSourceAccount, eligibleTransferTargets, trfToId]);

  const parsedTrfAmount = Number(trfAmount || '0');

  const handleOpenTransferConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setTrfResult(null);
    if (!trfSourceAccount || !trfTargetAccount) {
      setTrfResult({
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: 'يرجى اختيار حساب مصدر وحساب وجهة نشطين بنفس العملة.',
        idempotencyKey: trfIdemKey,
      });
      return;
    }
    if (!Number.isFinite(parsedTrfAmount) || parsedTrfAmount <= 0) {
      setTrfResult({
        success: false,
        outcomeStatus: 'FAILED',
        outcomeLabelAr: 'فشلت العملية',
        messageAr: 'يجب أن يكون مبلغ التحويل أكبر من صفر.',
        idempotencyKey: trfIdemKey,
      });
      return;
    }
    setTrfConfirmOpen(true);
  };

  const handleExecuteTransfer = async () => {
    if (!trfSourceAccount || !trfTargetAccount || trfSubmitting) return;
    setTrfSubmitting(true);
    try {
      const res = await irmRepository.transferBetweenAccounts({
        fromAccountId: trfSourceAccount.id,
        toAccountId: trfTargetAccount.id,
        amount: parsedTrfAmount,
        description: trfDesc,
        idempotencyKey: trfIdemKey,
        expectedFromAccountVersion: trfSourceAccount.version ?? 1,
        expectedToAccountVersion: trfTargetAccount.version ?? 1,
      });
      setTrfResult(res);
      setTrfConfirmOpen(false);
      if (res.success) {
        setGlobalFeedback({ tone: 'success', text: res.messageAr });
        setTrfIdemKey(`IDEM-TRF-${Date.now()}`);
      }
    } finally {
      setTrfSubmitting(false);
    }
  };

  const filteredMovements = useMemo(() => {
    if (movementsFilterMode === 'TRANSFERS') {
      return snapshot.cashMovements.filter(
        (m) => m.movementType === 'TRANSFER_IN' || m.movementType === 'TRANSFER_OUT'
      );
    }
    if (movementsFilterMode === 'EXPENSES') {
      return snapshot.cashMovements.filter(
        (m) => m.movementType === 'EXPENSE_OUT' || m.movementType === 'EXPENSE_REVERSAL_IN'
      );
    }
    return snapshot.cashMovements;
  }, [snapshot.cashMovements, movementsFilterMode]);

  // ============================================================================
  // 4. STATEMENTS & REPORTS STATE
  // ============================================================================
  const [stmtAccountId, setStmtAccountId] = useState<string>(
    () => snapshot.financialAccounts[0]?.id || ''
  );
  const [stmtStartDate, setStmtStartDate] = useState<string>('');
  const [stmtEndDate, setStmtEndDate] = useState<string>('');

  const selectedStatementAccount = useMemo(
    () => snapshot.financialAccounts.find((a) => a.id === stmtAccountId) || snapshot.financialAccounts[0] || null,
    [snapshot.financialAccounts, stmtAccountId]
  );

  const accountStatement = useMemo(() => {
    if (!selectedStatementAccount) return null;
    return buildFinancialAccountStatementPure({
      account: selectedStatementAccount,
      cashMovements: snapshot.cashMovements,
      startDate: stmtStartDate || null,
      endDate: stmtEndDate || null,
    });
  }, [selectedStatementAccount, snapshot.cashMovements, stmtStartDate, stmtEndDate]);

  const handlePrintAccountStatement = () => {
    if (!accountStatement) return;
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
      snapshot.documentTemplates[0];
    onOpenPrintModal({
      titleAr: `كشف حساب ${accountStatement.account.accountType === 'CASH' ? 'صندوق نقدي' : 'حساب بنكي'} (${accountStatement.account.currency})`,
      subtitleAr: `${accountStatement.account.nameAr} — الرمز: ${accountStatement.account.code}`,
      referenceCode: `ACC-STMT-${accountStatement.account.code}-${Date.now().toString().slice(-4)}`,
      issueDate: getCurrentLocalIsoDate(),
      template: tpl,
      metaPairs: [
        { label: 'اسم الحساب', value: accountStatement.account.nameAr },
        { label: 'النوع والعملة', value: `${accountStatement.account.accountType === 'CASH' ? 'صندوق نقدي' : 'حساب بنكي'} (${accountStatement.account.currency})` },
        { label: 'الرصيد الافتتاحي', value: formatMoney(accountStatement.openingBalanceForPeriod, accountStatement.account.currency) },
        { label: 'حالة المطابقة', value: accountStatement.isReconciled ? 'مطابق 100% مع دفتر الحركات (0.00)' : `فارق: ${accountStatement.variance}` },
      ],
      columns: [
        { key: 'date', headerAr: 'التاريخ' },
        { key: 'referenceNumber', headerAr: 'المرجع' },
        { key: 'typeLabelAr', headerAr: 'نوع الحركة' },
        { key: 'description', headerAr: 'البيان' },
        { key: 'debit', headerAr: 'صادر (-)' },
        { key: 'credit', headerAr: 'وارد (+)' },
        { key: 'runningBalance', headerAr: `الرصيد (${accountStatement.account.currency})` },
      ],
      rows: accountStatement.lines.map((l) => ({
        date: formatDate(l.date),
        referenceNumber: l.referenceNumber,
        typeLabelAr: l.typeLabelAr,
        description: l.description,
        debit: l.debit > 0 ? formatMoney(l.debit, l.currency) : '—',
        credit: l.credit > 0 ? formatMoney(l.credit, l.currency) : '—',
        runningBalance: formatMoney(l.runningBalance, l.currency),
      })),
      summaryPairs: [
        { label: 'إجمالي الوارد (+)', value: formatMoney(accountStatement.totalInflows, accountStatement.account.currency) },
        { label: 'إجمالي الصادر (-)', value: formatMoney(accountStatement.totalOutflows, accountStatement.account.currency) },
        { label: 'الرصيد الختامي', value: formatMoney(accountStatement.closingBalance, accountStatement.account.currency) },
      ],
    });
  };

  const handleExportAccountStatementExcel = () => {
    if (!accountStatement) return;
    exportToExcelSpreadsheet({
      fileName: `IRM_Account_Statement_${accountStatement.account.code}`,
      sheetName: `كشف ${accountStatement.account.code}`,
      titleAr: `كشف حساب ${accountStatement.account.nameAr} (${accountStatement.account.currency})`,
      columns: [
        { key: 'date', headerAr: 'التاريخ' },
        { key: 'referenceNumber', headerAr: 'المرجع' },
        { key: 'typeLabelAr', headerAr: 'نوع الحركة' },
        { key: 'description', headerAr: 'البيان' },
        { key: 'debit', headerAr: 'صادر (-)' },
        { key: 'credit', headerAr: 'وارد (+)' },
        { key: 'runningBalance', headerAr: `الرصيد المتحرك (${accountStatement.account.currency})` },
        { key: 'performedBy', headerAr: 'المنفذ' },
      ],
      rows: accountStatement.lines.map((l) => ({
        date: formatDate(l.date),
        referenceNumber: l.referenceNumber,
        typeLabelAr: l.typeLabelAr,
        description: l.description,
        debit: l.debit,
        credit: l.credit,
        runningBalance: l.runningBalance,
        performedBy: l.performedBy,
      })),
      businessProfile: snapshot.businessProfile,
    });
  };

  const handlePrintExpenseReport = () => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
      snapshot.documentTemplates[0];
    onOpenPrintModal({
      titleAr: 'تقرير المصروفات التشغيلية ومصروفات الحجوزات (SAR & MAD مستقلان)',
      subtitleAr: `عدد القيود المعروضة: ${expenseReport.rows.length} — عملتا SAR وMAD مفصولتان تماماً`,
      referenceCode: `EXP-RPT-${Date.now().toString().slice(-4)}`,
      issueDate: getCurrentLocalIsoDate(),
      template: tpl,
      metaPairs: [
        { label: 'إجمالي مصروفات SAR (الصافي)', value: formatMoney(expenseReport.totalsByCurrency.SAR.grandTotal, 'SAR') },
        { label: 'إجمالي مصروفات MAD (الصافي)', value: formatMoney(expenseReport.totalsByCurrency.MAD.grandTotal, 'MAD') },
        { label: 'تشغيلي SAR / حجوزات SAR', value: `${formatMoney(expenseReport.totalsByCurrency.SAR.operationalTotal, 'SAR')} / ${formatMoney(expenseReport.totalsByCurrency.SAR.reservationTotal, 'SAR')}` },
        { label: 'تشغيلي MAD / حجوزات MAD', value: `${formatMoney(expenseReport.totalsByCurrency.MAD.operationalTotal, 'MAD')} / ${formatMoney(expenseReport.totalsByCurrency.MAD.reservationTotal, 'MAD')}` },
      ],
      columns: [
        { key: 'date', headerAr: 'التاريخ' },
        { key: 'referenceNumber', headerAr: 'المرجع' },
        { key: 'scopeLabel', headerAr: 'النوع' },
        { key: 'categoryLabelAr', headerAr: 'التصنيف' },
        { key: 'beneficiaryName', headerAr: 'المستفيد' },
        { key: 'accountName', headerAr: 'الحساب' },
        { key: 'amount', headerAr: 'المبلغ' },
        { key: 'status', headerAr: 'الحالة' },
      ],
      rows: expenseReport.rows.map((e) => ({
        date: formatDate(e.date),
        referenceNumber: e.referenceNumber,
        scopeLabel: e.scope === 'OPERATIONAL' ? 'تشغيلي' : `حجز (${e.reservationNumber || e.reservationId})`,
        categoryLabelAr: e.categoryLabelAr,
        beneficiaryName: e.beneficiaryName,
        accountName: e.accountName,
        amount: formatMoney(e.amount, e.currency),
        status: e.status === 'PAID' ? 'مدفوع' : 'معكوس',
      })),
    });
  };

  const handleExportExpenseReportExcel = () => {
    exportToExcelSpreadsheet({
      fileName: `IRM_Expenses_Report_${getCurrentLocalIsoDate()}`,
      sheetName: 'تقرير المصروفات',
      titleAr: 'تقرير المصروفات التشغيلية ومصروفات الحجوزات (SAR / MAD منفصلان)',
      columns: [
        { key: 'date', headerAr: 'التاريخ' },
        { key: 'referenceNumber', headerAr: 'المرجع' },
        { key: 'scopeLabel', headerAr: 'النوع' },
        { key: 'categoryLabelAr', headerAr: 'التصنيف' },
        { key: 'beneficiaryName', headerAr: 'المستفيد' },
        { key: 'accountName', headerAr: 'الحساب المالي' },
        { key: 'reservationNumber', headerAr: 'رقم الحجز' },
        { key: 'amount', headerAr: 'المبلغ' },
        { key: 'currency', headerAr: 'العملة' },
        { key: 'status', headerAr: 'الحالة' },
        { key: 'description', headerAr: 'الوصف' },
      ],
      rows: expenseReport.rows.map((e) => ({
        date: formatDate(e.date),
        referenceNumber: e.referenceNumber,
        scopeLabel: e.scope === 'OPERATIONAL' ? 'تشغيلي' : 'حجز',
        categoryLabelAr: e.categoryLabelAr,
        beneficiaryName: e.beneficiaryName,
        accountName: e.accountName,
        reservationNumber: e.reservationNumber || '—',
        amount: e.amount,
        currency: e.currency,
        status: e.status === 'PAID' ? 'مدفوع' : 'معكوس',
        description: e.description,
      })),
      businessProfile: snapshot.businessProfile,
    });
  };

  return (
    <div className={`${density.sectionGap} pb-24`}>
      {/* Top Header & Separated Multi-Currency Liquid Summary */}
      <div className={`bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8] space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-[#0F1D3A]">
              إدارة الصناديق والبنوك والمصروفات (Cash, Banks & Expenses)
            </h2>
            <p className="text-[11px] text-slate-600 mt-0.5">
              إدارة الصناديق النقدية والحسابات البنكية، تسجيل المصروفات التشغيلية ومصروفات الحجوزات، التحويلات المزدوجة، وكشوف الحسابات المستقلة لعملتي SAR وMAD
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {canManageAccounts && (
              <button
                type="button"
                data-testid="open-create-account-btn"
                onClick={() => openCreateAccountModal('CASH')}
                className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-[#C9A84C]" />
                <span>إضافة صندوق / حساب بنكي</span>
              </button>
            )}
            {canRecordExpense && (
              <button
                type="button"
                data-testid="open-record-expense-btn"
                onClick={() => openNewExpenseModal('OPERATIONAL')}
                className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Receipt className="w-3.5 h-3.5 text-[#C9A84C]" />
                <span>تسجيل مصروف جديد</span>
              </button>
            )}
          </div>
        </div>

        {/* Separated SAR / MAD Liquid Funds KPI Strip */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 text-xs">
          <div
            data-testid="liquid-summary-sar"
            className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] text-[#C9A84C] font-mono font-bold">
                SAR
              </span>
              <div>
                <div className="font-bold text-[#0F1D3A]">السيولة بالريال السعودي</div>
                <div className="text-[11px] text-slate-600">
                  نشط: {liquidSummary.byCurrency.SAR.activeAccountsCount} · معطّل:{' '}
                  {liquidSummary.byCurrency.SAR.inactiveAccountsCount}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <div>
                <span className="font-sans text-[11px] text-slate-500 block">الصناديق</span>
                <strong className="text-[#0F1D3A]">
                  {formatMoney(liquidSummary.byCurrency.SAR.cashTotal, 'SAR')}
                </strong>
              </div>
              <div>
                <span className="font-sans text-[11px] text-slate-500 block">البنوك</span>
                <strong className="text-[#0F1D3A]">
                  {formatMoney(liquidSummary.byCurrency.SAR.bankTotal, 'SAR')}
                </strong>
              </div>
              <div>
                <span className="font-sans text-[11px] text-slate-500 block">الإجمالي</span>
                <strong className="text-[#0D684E] text-sm">
                  {formatMoney(liquidSummary.byCurrency.SAR.grandTotal, 'SAR')}
                </strong>
              </div>
            </div>
          </div>

          <div
            data-testid="liquid-summary-mad"
            className="p-3 rounded-xl bg-[#FAF8F5] border border-[#C9A84C]/60 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-1 rounded-lg bg-[#6E1423] text-white font-mono font-bold">
                MAD
              </span>
              <div>
                <div className="font-bold text-[#0F1D3A]">السيولة بالدرهم المغربي</div>
                <div className="text-[11px] text-slate-600">
                  نشط: {liquidSummary.byCurrency.MAD.activeAccountsCount} · معطّل:{' '}
                  {liquidSummary.byCurrency.MAD.inactiveAccountsCount}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
              <div>
                <span className="font-sans text-[11px] text-slate-500 block">الصناديق</span>
                <strong className="text-[#0F1D3A]">
                  {formatMoney(liquidSummary.byCurrency.MAD.cashTotal, 'MAD')}
                </strong>
              </div>
              <div>
                <span className="font-sans text-[11px] text-slate-500 block">البنوك</span>
                <strong className="text-[#0F1D3A]">
                  {formatMoney(liquidSummary.byCurrency.MAD.bankTotal, 'MAD')}
                </strong>
              </div>
              <div>
                <span className="font-sans text-[11px] text-slate-500 block">الإجمالي</span>
                <strong className="text-[#6E1423] text-sm">
                  {formatMoney(liquidSummary.byCurrency.MAD.grandTotal, 'MAD')}
                </strong>
              </div>
            </div>
          </div>
        </div>
      </div>

      {globalFeedback && (
        <FeedbackBanner
          tone={globalFeedback.tone}
          message={globalFeedback.text}
          onClose={() => setGlobalFeedback(null)}
        />
      )}

      {/* Sub-Tabs Navigation */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1EFEA] border border-[#E2E0D8] rounded-xl">
        {(
          [
            { id: 'ACCOUNTS', label: `1. الصناديق والبنوك (${snapshot.financialAccounts.length})` },
            { id: 'EXPENSES', label: `2. المصروفات (${(snapshot.expenses || []).length})` },
            { id: 'TRANSFERS', label: `3. التحويلات وحركات الخزينة (${snapshot.cashMovements.length})` },
            { id: 'STATEMENTS_REPORTS', label: '4. كشوف الحسابات وتقارير المصروفات' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            data-testid={`cash-tab-${tab.id.toLowerCase()}`}
            onClick={() => setActiveTab(tab.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              activeTab === tab.id ? 'bg-[#0F1D3A] text-white shadow-xs' : 'text-slate-700 hover:bg-white/70'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: ACCOUNTS MANAGEMENT                                           */}
      {/* ==================================================================== */}
      {activeTab === 'ACCOUNTS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {snapshot.financialAccounts.map((acc) => {
            const summary = liquidSummary.accounts.find((s) => s.accountId === acc.id);
            return (
              <div
                key={acc.id}
                data-testid={`financial-account-card-${acc.code}`}
                className={`bg-white rounded-xl border ${
                  acc.isActive ? 'border-[#E2E0D8]' : 'border-slate-300 bg-slate-50/70 opacity-85'
                } ${density.cardPad} flex flex-col justify-between gap-3`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono font-bold text-[#6E1423]">{acc.code}</span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          acc.isActive
                            ? 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                            : 'bg-slate-200 text-slate-700 border border-slate-300'
                        }`}
                      >
                        {acc.isActive ? 'نشط' : 'معطّل'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-mono text-[10px]">
                        v{acc.version ?? 1}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#0F1D3A] text-[#C9A84C] font-mono font-bold text-[11px]">
                        {acc.currency}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-start gap-2.5">
                    {acc.accountType === 'BANK' ? (
                      <Landmark className="w-5 h-5 text-[#0F1D3A] shrink-0 mt-0.5" />
                    ) : (
                      <Wallet className="w-5 h-5 text-[#C9A84C] shrink-0 mt-0.5" />
                    )}
                    <div className="min-w-0">
                      <h3 className="text-sm font-bold text-[#0F1D3A] leading-snug">{acc.nameAr}</h3>
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {acc.accountType === 'BANK' ? 'حساب بنكي' : 'صندوق نقدي'} · {acc.bankName}
                      </p>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-500 space-y-1">
                    <div className="font-mono truncate">{acc.ibanOrAccountNumber}</div>
                    {acc.custodianName && (
                      <div>
                        المسؤول: <strong className="text-slate-700">{acc.custodianName}</strong>
                      </div>
                    )}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-[#FAF8F5] border border-[#E2E0D8] text-[10px] text-slate-600">
                        {acc.allowOverdraft ? 'السحب على المكشوف: مسموح' : 'السحب على المكشوف: ممنوع'}
                      </span>
                      {summary && (
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold inline-flex items-center gap-1 ${
                            summary.isReconciled
                              ? 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                              : 'bg-rose-50 text-rose-800 border border-rose-200'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          <span>
                            {summary.isReconciled
                              ? `مطابق (${summary.movementsCount} حركة)`
                              : `فارق ${summary.variance}`}
                          </span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs text-slate-500">الرصيد الحالي الفعلي:</span>
                    <span className="text-base font-bold text-[#0F1D3A] font-mono tabular-nums">
                      {formatMoney(acc.currentBalance, acc.currency)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => {
                        setStmtAccountId(acc.id);
                        setActiveTab('STATEMENTS_REPORTS');
                      }}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-[#E2E0D8] text-[#0F1D3A] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>كشف الحساب</span>
                    </button>
                    {canManageAccounts && (
                      <>
                        <button
                          type="button"
                          data-testid={`edit-account-btn-${acc.code}`}
                          onClick={() => openEditAccountModal(acc)}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          data-testid={`toggle-account-btn-${acc.code}`}
                          onClick={() => {
                            setToggleTargetAccount(acc);
                            setToggleReason('');
                            setToggleError(null);
                          }}
                          className={`px-2.5 py-1.5 rounded-lg border font-semibold inline-flex items-center gap-1 cursor-pointer ${
                            acc.isActive
                              ? 'bg-amber-50 hover:bg-amber-100 border-amber-300 text-amber-900'
                              : 'bg-emerald-50 hover:bg-emerald-100 border-emerald-300 text-emerald-900'
                          }`}
                        >
                          <Power className="w-3.5 h-3.5" />
                          <span>{acc.isActive ? 'تعطيل' : 'تفعيل'}</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: OPERATIONAL & RESERVATION EXPENSES                            */}
      {/* ==================================================================== */}
      {activeTab === 'EXPENSES' && (
        <div className="space-y-4">
          {/* Separated SAR & MAD Expense Totals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-mono tabular-nums">
            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-sans font-bold text-[#0F1D3A]">ملخص المصروفات — الريال السعودي (SAR)</span>
                <span className="px-2 py-0.5 rounded bg-[#0F1D3A] text-[#C9A84C] font-bold">SAR</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">تشغيلية</span>
                  <strong className="text-[#0F1D3A]">
                    {formatMoney(expenseReport.totalsByCurrency.SAR.operationalTotal, 'SAR')}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">مرتبطة بحجوزات</span>
                  <strong className="text-[#0F1D3A]">
                    {formatMoney(expenseReport.totalsByCurrency.SAR.reservationTotal, 'SAR')}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">الصافي المدفوع</span>
                  <strong className="text-[#6E1423]">
                    {formatMoney(expenseReport.totalsByCurrency.SAR.grandTotal, 'SAR')}
                  </strong>
                </div>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-sans font-bold text-[#0F1D3A]">ملخص المصروفات — الدرهم المغربي (MAD)</span>
                <span className="px-2 py-0.5 rounded bg-[#6E1423] text-white font-bold">MAD</span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1">
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">تشغيلية</span>
                  <strong className="text-[#0F1D3A]">
                    {formatMoney(expenseReport.totalsByCurrency.MAD.operationalTotal, 'MAD')}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">مرتبطة بحجوزات</span>
                  <strong className="text-[#0F1D3A]">
                    {formatMoney(expenseReport.totalsByCurrency.MAD.reservationTotal, 'MAD')}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">الصافي المدفوع</span>
                  <strong className="text-[#6E1423]">
                    {formatMoney(expenseReport.totalsByCurrency.MAD.grandTotal, 'MAD')}
                  </strong>
                </div>
              </div>
            </div>
          </div>

          {/* Filters Bar */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs items-end">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">نوع المصروف</label>
              <select
                value={expFilterScope}
                onChange={(e) => {
                  setExpFilterScope(e.target.value as 'ALL' | ExpenseScope);
                  setExpFilterCategory('ALL');
                }}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value="ALL">جميع المصروفات</option>
                <option value="OPERATIONAL">مصروفات تشغيلية</option>
                <option value="RESERVATION">مصروفات الحجوزات</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">التصنيف</label>
              <select
                value={expFilterCategory}
                onChange={(e) => setExpFilterCategory(e.target.value as 'ALL' | ExpenseCategory)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value="ALL">جميع التصنيفات</option>
                {(expFilterScope === 'OPERATIONAL'
                  ? OPERATIONAL_CATEGORIES
                  : expFilterScope === 'RESERVATION'
                    ? RESERVATION_CATEGORIES
                    : [...OPERATIONAL_CATEGORIES, ...RESERVATION_CATEGORIES]
                ).map(([key, meta]) => (
                  <option key={key} value={key}>
                    {meta.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">العملة</label>
              <select
                value={expFilterCurrency}
                onChange={(e) => setExpFilterCurrency(e.target.value as 'ALL' | CurrencyCode)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
              >
                <option value="ALL">الكل (SAR/MAD)</option>
                <option value="SAR">SAR فقط</option>
                <option value="MAD">MAD فقط</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">الحساب المالي</label>
              <select
                value={expFilterAccountId}
                onChange={(e) => setExpFilterAccountId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
              >
                <option value="ALL">جميع الحسابات</option>
                {snapshot.financialAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nameAr} ({a.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">من تاريخ</label>
              <input
                type="date"
                value={expFilterStart}
                onChange={(e) => setExpFilterStart(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">إلى تاريخ</label>
              <input
                type="date"
                value={expFilterEnd}
                onChange={(e) => setExpFilterEnd(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
              />
            </div>
          </div>

          {/* Expenses Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F5]">
              <div className="flex items-center gap-3 text-xs">
                <h3 className="font-bold text-[#0F1D3A]">
                  سجل المصروفات الموثّقة ({expenseReport.rows.length})
                </h3>
                <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={expIncludeReversed}
                    onChange={(e) => setExpIncludeReversed(e.target.checked)}
                  />
                  <span>عرض المصروفات المعكوسة</span>
                </label>
              </div>
              <div className="flex items-center gap-2">
                {canRecordExpense && (
                  <button
                    type="button"
                    onClick={() => openNewExpenseModal('RESERVATION')}
                    className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] text-[11px] font-semibold cursor-pointer"
                  >
                    + مصروف حجز
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportExpenseReportExcel}
                  className="px-3 py-1.5 rounded-lg bg-[#0D684E] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintExpenseReport}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
                  <span>PDF</span>
                </button>
              </div>
            </div>

            {expenseReport.rows.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={Receipt}
                  title="لا توجد مصروفات مطابقة للمرشحات الحالية"
                  description="ابدأ بتسجيل مصروف تشغيلي (إيجار، رواتب، فواتير...) أو مصروف مرتبط بحجز محدد لخصمه ذرياً من الصندوق أو البنك."
                  action={
                    canRecordExpense
                      ? {
                          label: 'تسجيل أول مصروف',
                          onClick: () => openNewExpenseModal('OPERATIONAL'),
                          icon: Plus,
                        }
                      : undefined
                  }
                />
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs">
                  <thead className="bg-[#0F1D3A] text-white">
                    <tr>
                      <th className="px-3 py-2.5">التاريخ</th>
                      <th className="px-3 py-2.5">المرجع</th>
                      <th className="px-3 py-2.5">النوع والتصنيف</th>
                      <th className="px-3 py-2.5">المستفيد والوصف</th>
                      <th className="px-3 py-2.5">الحساب المالي</th>
                      <th className="px-3 py-2.5">المبلغ</th>
                      <th className="px-3 py-2.5">الحالة</th>
                      <th className="px-3 py-2.5">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {expenseReport.rows.map((exp) => (
                      <tr
                        key={exp.id}
                        data-testid={`expense-row-${exp.referenceNumber}`}
                        className={exp.status === 'REVERSED' ? 'bg-slate-50/80 text-slate-500' : 'hover:bg-slate-50'}
                      >
                        <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                          {formatDate(exp.date)}
                        </td>
                        <td className="px-3 py-2.5 font-mono font-bold text-[#6E1423] whitespace-nowrap">
                          {exp.referenceNumber}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-semibold text-[#0F1D3A]">{exp.categoryLabelAr}</div>
                          <div className="text-[11px] text-slate-500">
                            {exp.scope === 'OPERATIONAL' ? (
                              'تشغيلي'
                            ) : exp.reservationId && onNavigate ? (
                              <button
                                type="button"
                                onClick={() => onNavigate('RESERVATIONS', exp.reservationId!)}
                                className="text-[#6E1423] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <span>حجز {exp.reservationNumber || exp.reservationId}</span>
                                <ArrowUpRight className="w-3 h-3" />
                              </button>
                            ) : (
                              `حجز ${exp.reservationNumber || ''}`
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 max-w-[260px]">
                          <div className="font-semibold text-slate-800">{exp.beneficiaryName}</div>
                          <div className="text-[11px] text-slate-600 truncate" title={exp.description}>
                            {exp.description}
                          </div>
                          {exp.receiptOrInvoiceRef && (
                            <div className="text-[10px] font-mono text-slate-500">
                              مرجع: {exp.receiptOrInvoiceRef}
                            </div>
                          )}
                          {exp.reversalReason && (
                            <div className="text-[10px] text-rose-700 mt-0.5">
                              سبب العكس: {exp.reversalReason}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-slate-700">{exp.accountName}</td>
                        <td className="px-3 py-2.5 font-mono tabular-nums font-bold whitespace-nowrap">
                          {formatMoney(exp.amount, exp.currency)}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span
                            className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                              exp.status === 'PAID'
                                ? 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                                : 'bg-rose-50 text-rose-800 border border-rose-200'
                            }`}
                          >
                            {exp.status === 'PAID' ? 'مدفوع' : 'معكوس'}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              data-testid={`expense-attachments-btn-${exp.referenceNumber}`}
                              onClick={() => setAttachmentsTargetExpense(exp)}
                              className="px-2 py-1 rounded bg-white hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="مرفقات وإيصالات المصروف"
                            >
                              <Paperclip className="w-3 h-3 text-[#6E1423]" />
                              <span>مرفقات</span>
                            </button>
                            {exp.status === 'PAID' && canApproveReversal ? (
                              <>
                                <button
                                  type="button"
                                  data-testid={`reverse-expense-btn-${exp.referenceNumber}`}
                                  onClick={() => openReverseOrCorrectModal(exp, 'REVERSE')}
                                  className="px-2 py-1 rounded bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-800 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>عكس</span>
                                </button>
                                <button
                                  type="button"
                                  data-testid={`correct-expense-btn-${exp.referenceNumber}`}
                                  onClick={() => openReverseOrCorrectModal(exp, 'CORRECT')}
                                  className="px-2 py-1 rounded bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] text-[11px] font-semibold cursor-pointer"
                                >
                                  تصحيح
                                </button>
                              </>
                            ) : exp.status === 'PAID' ? (
                              <span className="text-[10px] text-slate-400 inline-flex items-center gap-1">
                                <Lock className="w-3 h-3" />
                                <span>يتطلب اعتماد مالي</span>
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-400">مغلق بقيد عكسي</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: PAIRED TRANSFERS & MOVEMENTS LEDGER                           */}
      {/* ==================================================================== */}
      {activeTab === 'TRANSFERS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <form
            onSubmit={handleOpenTransferConfirm}
            className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-5 space-y-3.5 text-xs"
          >
            <div className="font-bold text-sm text-[#0F1D3A] flex items-center gap-2">
              <ArrowLeftRight className="w-4 h-4 text-[#6E1423]" />
              <span>تحويل مالي ذري بين حسابين (نفس العملة)</span>
            </div>
            <p className="text-slate-600 text-[11px]">
              التحويل المباشر يتم حصراً بين حسابين نشطين بالعملة نفسها (SAR إلى SAR أو MAD إلى MAD) ولا يُحتسب كإيراد أو مصروف.
            </p>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">من الحساب (المصدر)</label>
              <select
                data-testid="transfer-from-select"
                value={trfFromId}
                onChange={(e) => setTrfFromId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {activeAccounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nameAr} ({formatMoney(a.currentBalance, a.currency)} — v{a.version ?? 1})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                إلى الحساب (الوجهة — نفس العملة {trfSourceAccount?.currency ?? ''})
              </label>
              <select
                data-testid="transfer-to-select"
                value={trfToId}
                onChange={(e) => setTrfToId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
              >
                {eligibleTransferTargets.length === 0 ? (
                  <option value="">لا يوجد حساب نشط آخر بنفس العملة</option>
                ) : (
                  eligibleTransferTargets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nameAr} ({formatMoney(a.currentBalance, a.currency)} — v{a.version ?? 1})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                المبلغ ({trfSourceAccount?.currency ?? 'SAR'})
              </label>
              <input
                type="number"
                min={0.01}
                step="0.01"
                data-testid="transfer-amount-input"
                value={trfAmount}
                onChange={(e) => setTrfAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">البيان والمرجع</label>
              <input
                type="text"
                data-testid="transfer-desc-input"
                value={trfDesc}
                onChange={(e) => setTrfDesc(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>

            {/* Live Pre-Save Balance Impact Preview */}
            {trfSourceAccount && trfTargetAccount && parsedTrfAmount > 0 && (
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#C9A84C]/60 space-y-1.5 text-[11px] font-mono tabular-nums">
                <div className="font-sans font-bold text-[#0F1D3A]">معاينة أثر التحويل قبل التأكيد:</div>
                <div className="flex justify-between gap-2">
                  <span className="font-sans text-slate-600 truncate">{trfSourceAccount.code} (مصدر):</span>
                  <span>
                    {formatMoney(trfSourceAccount.currentBalance, trfSourceAccount.currency)} ←{' '}
                    <strong className="text-[#6E1423]">
                      {formatMoney(
                        fromCents(toCents(trfSourceAccount.currentBalance) - toCents(parsedTrfAmount)),
                        trfSourceAccount.currency
                      )}
                    </strong>
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="font-sans text-slate-600 truncate">{trfTargetAccount.code} (وجهة):</span>
                  <span>
                    {formatMoney(trfTargetAccount.currentBalance, trfTargetAccount.currency)} ←{' '}
                    <strong className="text-[#0D684E]">
                      {formatMoney(
                        fromCents(toCents(trfTargetAccount.currentBalance) + toCents(parsedTrfAmount)),
                        trfTargetAccount.currency
                      )}
                    </strong>
                  </span>
                </div>
              </div>
            )}

            {trfResult && (
              <div
                className={`p-2.5 rounded-lg border text-[11px] ${
                  trfResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}
              >
                {trfResult.messageAr}
              </div>
            )}

            <button
              type="submit"
              data-testid="review-transfer-btn"
              disabled={!canTransfer || !trfSourceAccount || !trfTargetAccount || trfSubmitting}
              className="w-full py-2.5 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              مراجعة وتأكيد التحويل المزدوج
            </button>
          </form>

          <div className="lg:col-span-8 bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-[#FAF8F5]">
              <h3 className="text-xs font-bold text-[#0F1D3A]">
                دفتر حركات الصندوق والبنوك الموحّد ({filteredMovements.length})
              </h3>
              <div className="flex items-center gap-1 text-[11px]">
                {(
                  [
                    { id: 'ALL', label: 'الكل' },
                    { id: 'TRANSFERS', label: 'التحويلات' },
                    { id: 'EXPENSES', label: 'المصروفات وعكسها' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setMovementsFilterMode(f.id)}
                    className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                      movementsFilterMode === f.id
                        ? 'bg-[#0F1D3A] text-white'
                        : 'bg-white border border-slate-300 text-slate-700'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3 py-2.5">التاريخ</th>
                    <th className="px-3 py-2.5">المرجع</th>
                    <th className="px-3 py-2.5">الحساب المالي</th>
                    <th className="px-3 py-2.5">نوع الحركة</th>
                    <th className="px-3 py-2.5">المبلغ</th>
                    <th className="px-3 py-2.5">البيان</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMovements.map((m) => (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono tabular-nums whitespace-nowrap">
                        {formatDate(m.date)}
                      </td>
                      <td className="px-3 py-2.5 font-mono font-bold text-[#6E1423] whitespace-nowrap">
                        {m.referenceNumber}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-[#0F1D3A]">{m.accountName}</td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-semibold">
                          {getCashMovementTypeLabelAr(m.movementType)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono tabular-nums font-bold whitespace-nowrap">
                        {formatMoney(m.amount, m.currency)}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">{m.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: ACCOUNT STATEMENTS & EXPENSE REPORTS                          */}
      {/* ==================================================================== */}
      {activeTab === 'STATEMENTS_REPORTS' && (
        <div className="space-y-5">
          {/* Account Statement Box */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="p-4 border-b border-slate-200 bg-[#FAF8F5] flex flex-wrap items-end justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-end gap-2.5 flex-1">
                <div className="min-w-[220px] flex-1">
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    اختر الصندوق أو الحساب البنكي لكشف الحساب
                  </label>
                  <select
                    data-testid="statement-account-select"
                    value={selectedStatementAccount?.id || ''}
                    onChange={(e) => setStmtAccountId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                  >
                    {snapshot.financialAccounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.nameAr} — {a.code} ({a.currency}) {!a.isActive ? '[معطّل]' : ''}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">من تاريخ</label>
                  <input
                    type="date"
                    value={stmtStartDate}
                    onChange={(e) => setStmtStartDate(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono bg-white"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">إلى تاريخ</label>
                  <input
                    type="date"
                    value={stmtEndDate}
                    onChange={(e) => setStmtEndDate(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 font-mono bg-white"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportAccountStatementExcel}
                  disabled={!accountStatement}
                  className="px-3 py-2 rounded-lg bg-[#0D684E] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" />
                  <span>تصدير Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintAccountStatement}
                  disabled={!accountStatement}
                  className="px-3 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
                  <span>طباعة PDF</span>
                </button>
              </div>
            </div>

            {accountStatement && (
              <>
                <div className="p-4 grid grid-cols-2 lg:grid-cols-5 gap-3 border-b border-slate-200 text-xs font-mono tabular-nums">
                  <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">الرصيد الافتتاحي للفترة</span>
                    <strong className="text-[#0F1D3A]">
                      {formatMoney(accountStatement.openingBalanceForPeriod, accountStatement.account.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200">
                    <span className="font-sans text-[11px] text-slate-600 block">إجمالي الوارد (+)</span>
                    <strong className="text-[#0D684E]">
                      {formatMoney(accountStatement.totalInflows, accountStatement.account.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-200">
                    <span className="font-sans text-[11px] text-slate-600 block">إجمالي الصادر (-)</span>
                    <strong className="text-[#6E1423]">
                      {formatMoney(accountStatement.totalOutflows, accountStatement.account.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#C9A84C]/60">
                    <span className="font-sans text-[11px] text-slate-600 block">الرصيد الختامي</span>
                    <strong className="text-[#0F1D3A]">
                      {formatMoney(accountStatement.closingBalance, accountStatement.account.currency)}
                    </strong>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center gap-2">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        accountStatement.isReconciled ? 'text-[#0D684E]' : 'text-rose-700'
                      }`}
                    />
                    <div className="font-sans">
                      <span className="text-[11px] text-slate-500 block">مطابقة الدفتر</span>
                      <strong
                        className={
                          accountStatement.isReconciled ? 'text-[#0D684E]' : 'text-rose-700'
                        }
                      >
                        {accountStatement.isReconciled ? 'مطابق 100% (0.00)' : `فارق ${accountStatement.variance}`}
                      </strong>
                    </div>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#0F1D3A] text-white">
                      <tr>
                        <th className="px-3 py-2.5">التاريخ</th>
                        <th className="px-3 py-2.5">المرجع</th>
                        <th className="px-3 py-2.5">نوع الحركة</th>
                        <th className="px-3 py-2.5">البيان</th>
                        <th className="px-3 py-2.5">صادر (-)</th>
                        <th className="px-3 py-2.5">وارد (+)</th>
                        <th className="px-3 py-2.5">الرصيد المتحرك</th>
                        <th className="px-3 py-2.5">المنفذ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                      {accountStatement.lines.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="px-4 py-6 text-center font-sans text-slate-500">
                            لا توجد حركات مسجلة لهذا الحساب ضمن الفترة المحددة.
                          </td>
                        </tr>
                      ) : (
                        accountStatement.lines.map((line) => (
                          <tr key={line.id} className="hover:bg-slate-50">
                            <td className="px-3 py-2.5 whitespace-nowrap">{formatDate(line.date)}</td>
                            <td className="px-3 py-2.5 font-bold text-[#6E1423] whitespace-nowrap">
                              {line.referenceNumber}
                            </td>
                            <td className="px-3 py-2.5 font-sans font-semibold text-slate-700 whitespace-nowrap">
                              {line.typeLabelAr}
                            </td>
                            <td className="px-3 py-2.5 font-sans text-slate-700">{line.description}</td>
                            <td className="px-3 py-2.5 text-[#6E1423] whitespace-nowrap">
                              {line.debit > 0 ? formatMoney(line.debit, line.currency) : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-[#0D684E] whitespace-nowrap">
                              {line.credit > 0 ? formatMoney(line.credit, line.currency) : '—'}
                            </td>
                            <td className="px-3 py-2.5 font-bold text-[#0F1D3A] whitespace-nowrap">
                              {formatMoney(line.runningBalance, line.currency)}
                            </td>
                            <td className="px-3 py-2.5 font-sans text-slate-500 whitespace-nowrap">
                              {line.performedBy}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>

          {/* Expense Breakdown by Category (Strictly Separated SAR vs MAD) */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#0F1D3A]">
                تحليل المصروفات حسب التصنيف والعملة (SAR وMAD منفصلان)
              </h3>
              <div className="flex items-center gap-2 text-[11px]">
                <button
                  type="button"
                  onClick={handleExportExpenseReportExcel}
                  className="px-3 py-1.5 rounded-lg bg-[#0D684E] text-white font-semibold cursor-pointer"
                >
                  تصدير Excel
                </button>
                <button
                  type="button"
                  onClick={handlePrintExpenseReport}
                  className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold cursor-pointer"
                >
                  طباعة PDF
                </button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3.5 py-2.5">التصنيف</th>
                    <th className="px-3.5 py-2.5">النطاق</th>
                    <th className="px-3.5 py-2.5">إجمالي SAR</th>
                    <th className="px-3.5 py-2.5">عدد قيود SAR</th>
                    <th className="px-3.5 py-2.5">إجمالي MAD</th>
                    <th className="px-3.5 py-2.5">عدد قيود MAD</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {expenseReport.byCategory.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-6 text-center font-sans text-slate-500">
                        لا توجد مصروفات مدفوعة مسجلة بعد لعرض التوزيع حسب التصنيف.
                      </td>
                    </tr>
                  ) : (
                    expenseReport.byCategory.map((row) => (
                      <tr key={row.category} className="hover:bg-slate-50">
                        <td className="px-3.5 py-2.5 font-sans font-bold text-[#0F1D3A]">
                          {row.categoryLabelAr}
                        </td>
                        <td className="px-3.5 py-2.5 font-sans text-slate-600">
                          {row.scope === 'OPERATIONAL' ? 'مصروف تشغيلي' : 'مصروف حجز'}
                        </td>
                        <td className="px-3.5 py-2.5 font-bold text-[#0F1D3A]">
                          {formatMoney(row.totalSAR, 'SAR')}
                        </td>
                        <td className="px-3.5 py-2.5">{row.countSAR}</td>
                        <td className="px-3.5 py-2.5 font-bold text-[#6E1423]">
                          {formatMoney(row.totalMAD, 'MAD')}
                        </td>
                        <td className="px-3.5 py-2.5">{row.countMAD}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL 1: CREATE / EDIT CASH FUND OR BANK ACCOUNT                     */}
      {/* ==================================================================== */}
      <UnifiedModal
        open={accountModalMode !== null}
        onClose={() => !accSubmitting && setAccountModalMode(null)}
        title={
          accountModalMode === 'CREATE'
            ? 'إنشاء صندوق نقدي أو حساب بنكي جديد'
            : `تعديل بيانات الحساب — ${editingAccount?.code || ''}`
        }
        subtitle={
          accountModalMode === 'CREATE'
            ? 'يُنشأ الحساب بعملة أساسية ثابتة (SAR أو MAD) ولا يمكن تعديل الرصيد مباشرة بعد الإنشاء'
            : 'تعديل البيانات التعريفية فقط مع حماية العملة والرصيد التاريخي (OCC)'
        }
        maxWidth="xl"
        testId="account-form-modal"
      >
        <form onSubmit={handleSaveAccount} className="space-y-3.5 text-xs">
          {accError && (
            <div
              data-testid="account-form-error"
              className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{accError}</span>
            </div>
          )}

          {accountModalMode === 'CREATE' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">نوع الحساب</span>
                <select
                  data-testid="acc-type-select"
                  value={accType}
                  onChange={(e) => {
                    const next = e.target.value as 'CASH' | 'BANK';
                    setAccType(next);
                    if (next === 'CASH' && !accBankName) setAccBankName('خزينة المكتب');
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="CASH">صندوق نقدي (Cash Fund)</option>
                  <option value="BANK">حساب بنكي (Bank Account)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">العملة الأساسية الثابتة</span>
                <select
                  data-testid="acc-currency-select"
                  value={accCurrency}
                  onChange={(e) => setAccCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
                >
                  <option value="SAR">SAR — الريال السعودي</option>
                  <option value="MAD">MAD — الدرهم المغربي</option>
                </select>
              </label>
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                العملة الأساسية ({editingAccount?.currency}) والرصيد الافتتاحي والحالي (
                {editingAccount ? formatMoney(editingAccount.currentBalance, editingAccount.currency) : ''}) مقفلة
                لحماية سلامة الدفتر المالي ولا تُعدّل إلا عبر حركات مالية موثّقة.
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">الرمز المرجعي (Code)</span>
              <input
                type="text"
                data-testid="acc-code-input"
                value={accCode}
                disabled={accountModalMode === 'EDIT'}
                onChange={(e) => setAccCode(e.target.value)}
                placeholder="مثال: CSH-RYD-02 أو BNK-INMA-SAR"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
                required
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">اسم الصندوق / الحساب البنكي</span>
              <input
                type="text"
                data-testid="acc-name-input"
                value={accName}
                onChange={(e) => setAccName(e.target.value)}
                placeholder="مثال: صندوق مصروفات فرع الرياض"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">
                {accType === 'BANK' ? 'اسم البنك' : 'موقع الخزينة / الفرع'}
              </span>
              <input
                type="text"
                data-testid="acc-bank-input"
                value={accBankName}
                onChange={(e) => setAccBankName(e.target.value)}
                placeholder={accType === 'BANK' ? 'مثال: مصرف الإنماء / CIH Bank' : 'مثال: المقر الرئيسي — الرياض'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required={accType === 'BANK'}
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">
                {accType === 'BANK' ? 'رقم الحساب / IBAN' : 'الرقم المرجعي للصندوق'}
              </span>
              <input
                type="text"
                data-testid="acc-iban-input"
                value={accIbanRef}
                onChange={(e) => setAccIbanRef(e.target.value)}
                placeholder={accType === 'BANK' ? 'SA00 0000 ...' : 'CASH-BOX-02'}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                required={accType === 'BANK'}
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">المسؤول عن الصندوق / الحساب</span>
              <input
                type="text"
                data-testid="acc-custodian-input"
                value={accCustodian}
                onChange={(e) => setAccCustodian(e.target.value)}
                placeholder="اسم أمين الصندوق أو المسؤول (اختياري)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>

            <label className="space-y-1">
              <span className="font-semibold text-slate-700 block">
                الرصيد الافتتاحي ({accCurrency})
              </span>
              <input
                type="number"
                min={0}
                step="0.01"
                data-testid="acc-opening-balance-input"
                value={accOpeningBalance}
                disabled={accountModalMode === 'EDIT'}
                onChange={(e) => setAccOpeningBalance(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono disabled:bg-slate-100"
              />
            </label>
          </div>

          <label className="flex items-center gap-2 p-2.5 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer">
            <input
              type="checkbox"
              checked={accAllowOverdraft}
              onChange={(e) => setAccAllowOverdraft(e.target.checked)}
            />
            <span className="text-slate-700 font-medium">
              السماح بالسحب على المكشوف (افتراضياً ممنوع لحماية الرصيد المتاح)
            </span>
          </label>

          <label className="space-y-1 block">
            <span className="font-semibold text-slate-700 block">ملاحظات إضافية</span>
            <textarea
              rows={2}
              value={accNotes}
              onChange={(e) => setAccNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={() => setAccountModalMode(null)}
              disabled={accSubmitting}
              className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              data-testid="acc-submit-btn"
              disabled={accSubmitting}
              className="px-5 py-2 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
            >
              {accSubmitting ? 'جاري الحفظ...' : accountModalMode === 'CREATE' ? 'إنشاء الحساب' : 'حفظ التعديلات'}
            </button>
          </div>
        </form>
      </UnifiedModal>

      {/* ==================================================================== */}
      {/* MODAL 2: INTERNAL CONFIRMATION FOR TOGGLE ACTIVE / INACTIVE          */}
      {/* ==================================================================== */}
      <UnifiedModal
        open={toggleTargetAccount !== null}
        onClose={() => !toggleSubmitting && setToggleTargetAccount(null)}
        title={
          toggleTargetAccount?.isActive
            ? `تأكيد تعطيل الحساب — ${toggleTargetAccount.code}`
            : `تأكيد إعادة تفعيل الحساب — ${toggleTargetAccount?.code || ''}`
        }
        maxWidth="md"
        testId="toggle-account-modal"
      >
        {toggleTargetAccount && (
          <form onSubmit={handleConfirmToggleAccount} className="space-y-3.5 text-xs">
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-1">
              <div className="font-bold text-[#0F1D3A]">{toggleTargetAccount.nameAr}</div>
              <div className="text-slate-600">
                الرصيد الحالي المحفوظ:{' '}
                <strong className="font-mono">
                  {formatMoney(toggleTargetAccount.currentBalance, toggleTargetAccount.currency)}
                </strong>
              </div>
              <div className="text-[11px] text-slate-500">
                {toggleTargetAccount.isActive
                  ? 'تعطيل الحساب يمنع تسجيل حركات جديدة عليه مع الحفاظ الكامل على تاريخه وأرصدته وكشف حسابه.'
                  : 'إعادة تفعيل الحساب تتيح استخدامه مجدداً في التحصيل والسداد والمصروفات والتحويلات.'}
              </div>
            </div>

            {toggleError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
                {toggleError}
              </div>
            )}

            <label className="space-y-1 block">
              <span className="font-semibold text-slate-700 block">سبب تغيير الحالة (إلزامي للتدقيق)</span>
              <input
                type="text"
                data-testid="toggle-account-reason-input"
                value={toggleReason}
                onChange={(e) => setToggleReason(e.target.value)}
                placeholder="مثال: إغلاق الصندوق الفرعي بنهاية الموسم..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setToggleTargetAccount(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                data-testid="confirm-toggle-account-btn"
                disabled={toggleSubmitting}
                className="px-4 py-2 rounded-lg bg-[#6E1423] text-white font-semibold cursor-pointer"
              >
                {toggleTargetAccount.isActive ? 'تأكيد التعطيل' : 'تأكيد التفعيل'}
              </button>
            </div>
          </form>
        )}
      </UnifiedModal>

      {/* ==================================================================== */}
      {/* MODAL 3: RECORD EXPENSE (2-STEP WITH BALANCE IMPACT PREVIEW)         */}
      {/* ==================================================================== */}
      <UnifiedModal
        open={showExpenseModal}
        onClose={() => !expSubmitting && setShowExpenseModal(false)}
        title="تسجيل مصروف مالي موثّق (تشغيلي أو مرتبط بحجز)"
        subtitle="الخصم وتسجيل الحركة في دفتر الخزينة يتمان ضمن معاملة ذرية واحدة محمية بـ Idempotency وOCC"
        maxWidth="2xl"
        testId="record-expense-modal"
      >
        {expModalStep === 'EDIT' ? (
          <form onSubmit={handleProceedExpenseConfirm} className="space-y-3.5 text-xs">
            {expError && (
              <div
                data-testid="expense-error-banner"
                className="p-3 rounded-xl bg-rose-50 border border-rose-300 text-rose-900 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{expError}</span>
              </div>
            )}

            {/* Scope Switcher */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                data-testid="exp-scope-operational-btn"
                onClick={() => {
                  setExpScope('OPERATIONAL');
                  setExpCategory('RENT');
                  setExpReservationId('');
                }}
                className={`p-2.5 rounded-xl border font-bold text-center cursor-pointer ${
                  expScope === 'OPERATIONAL'
                    ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                مصروف تشغيلي (إيجار، رواتب، فواتير...)
              </button>
              <button
                type="button"
                data-testid="exp-scope-reservation-btn"
                onClick={() => {
                  setExpScope('RESERVATION');
                  setExpCategory('TRANSPORT');
                  if (!expReservationId && eligibleReservationsForExpense[0]) {
                    setExpReservationId(eligibleReservationsForExpense[0].id);
                  }
                }}
                className={`p-2.5 rounded-xl border font-bold text-center cursor-pointer ${
                  expScope === 'RESERVATION'
                    ? 'bg-[#6E1423] text-white border-[#6E1423]'
                    : 'bg-white text-slate-700 border-slate-300'
                }`}
              >
                مصروف مرتبط بحجز محدد
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">تصنيف المصروف</span>
                <select
                  data-testid="exp-category-select"
                  value={expCategory}
                  onChange={(e) => setExpCategory(e.target.value as ExpenseCategory)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                >
                  {(expScope === 'OPERATIONAL' ? OPERATIONAL_CATEGORIES : RESERVATION_CATEGORIES).map(
                    ([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.labelAr}
                      </option>
                    )
                  )}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">تاريخ المصروف</span>
                <input
                  type="date"
                  data-testid="exp-date-input"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  required
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">الحساب / الصندوق المدفوع منه</span>
                <select
                  data-testid="exp-account-select"
                  value={expAccountId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setExpAccountId(nextId);
                    const nextAcc = activeAccounts.find((a) => a.id === nextId);
                    if (expScope === 'RESERVATION' && nextAcc) {
                      const matchRes = snapshot.reservations.find(
                        (r) =>
                          r.currency === nextAcc.currency &&
                          r.status !== 'CANCELLED' &&
                          r.status !== 'REJECTED' &&
                          r.status !== 'EXPIRED'
                      );
                      setExpReservationId(matchRes?.id || '');
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  required
                >
                  {activeAccounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nameAr} — المتاح: {formatMoney(a.currentBalance, a.currency)}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">
                  المبلغ ({selectedExpenseAccount?.currency ?? 'SAR'})
                </span>
                <input
                  type="number"
                  min={0.01}
                  step="0.01"
                  data-testid="exp-amount-input"
                  value={expAmount}
                  onChange={(e) => setExpAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  required
                />
              </label>
            </div>

            {expScope === 'RESERVATION' && (
              <label className="space-y-1 block">
                <span className="font-semibold text-slate-700 block">
                  الحجز المرتبط (بنفس عملة الحساب: {selectedExpenseAccount?.currency ?? ''})
                </span>
                <select
                  data-testid="exp-reservation-select"
                  value={expReservationId}
                  onChange={(e) => setExpReservationId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  required
                >
                  {eligibleReservationsForExpense.length === 0 ? (
                    <option value="">لا توجد حجوزات نشطة مطابقة لعملة هذا الحساب</option>
                  ) : (
                    eligibleReservationsForExpense.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.reservationNumber} — {r.leadGuestName} ({r.currency})
                      </option>
                    ))
                  )}
                </select>
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">المستفيد / الجهة المستلمة</span>
                <input
                  type="text"
                  data-testid="exp-beneficiary-input"
                  value={expBeneficiary}
                  onChange={(e) => setExpBeneficiary(e.target.value)}
                  placeholder="مثال: شركة الكهرباء / شركة النقل..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  required
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold text-slate-700 block">مرجع الفاتورة أو الإيصال (اختياري)</span>
                <input
                  type="text"
                  data-testid="exp-receipt-ref-input"
                  value={expReceiptRef}
                  onChange={(e) => setExpReceiptRef(e.target.value)}
                  placeholder="مثال: INV-UTL-2026-88"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </label>
            </div>

            <label className="space-y-1 block">
              <span className="font-semibold text-slate-700 block">وصف المصروف</span>
              <input
                type="text"
                data-testid="exp-description-input"
                value={expDescription}
                onChange={(e) => setExpDescription(e.target.value)}
                placeholder="مثال: سداد فاتورة الإيجار لشهر نوفمبر 2026"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </label>

            <label className="space-y-1 block">
              <span className="font-semibold text-slate-700 block">ملاحظات إضافية</span>
              <textarea
                rows={2}
                value={expNotes}
                onChange={(e) => setExpNotes(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </label>

            {/* Live Pre-Save Balance Impact Card */}
            {selectedExpenseAccount && (
              <div
                data-testid="expense-balance-preview"
                className={`p-3 rounded-xl border text-xs font-mono tabular-nums space-y-1.5 ${
                  isExpenseOverdraftBlocked
                    ? 'bg-rose-50 border-rose-300 text-rose-900'
                    : 'bg-emerald-50/70 border-emerald-200 text-[#0F1D3A]'
                }`}
              >
                <div className="font-sans font-bold flex items-center gap-1.5">
                  {isExpenseOverdraftBlocked ? (
                    <AlertTriangle className="w-4 h-4 text-rose-700" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-[#0D684E]" />
                  )}
                  <span>معاينة الأثر المباشر على رصيد ({selectedExpenseAccount.nameAr}):</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <span className="font-sans text-[11px] text-slate-600 block">الرصيد الحالي</span>
                    <strong>{formatMoney(selectedExpenseAccount.currentBalance, selectedExpenseAccount.currency)}</strong>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-slate-600 block">قيمة المصروف</span>
                    <strong className="text-[#6E1423]">
                      - {formatMoney(Number.isFinite(parsedExpenseAmount) ? parsedExpenseAmount : 0, selectedExpenseAccount.currency)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-slate-600 block">الرصيد بعد الخصم</span>
                    <strong className={isExpenseOverdraftBlocked ? 'text-rose-800' : 'text-[#0D684E]'}>
                      {projectedExpenseAccountBalance !== null
                        ? formatMoney(projectedExpenseAccountBalance, selectedExpenseAccount.currency)
                        : '—'}
                    </strong>
                  </div>
                </div>
                {isExpenseOverdraftBlocked && (
                  <div className="font-sans text-[11px] font-semibold text-rose-800">
                    تنبيه: يتجاوز المبلغ الرصيد المتاح، وسياسة هذا الحساب تمنع السحب على المكشوف.
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setShowExpenseModal(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                data-testid="exp-review-btn"
                disabled={isExpenseOverdraftBlocked || !selectedExpenseAccount}
                className="px-5 py-2 rounded-lg bg-[#6E1423] hover:bg-rose-900 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                مراجعة الأثر والتأكيد النهائي
              </button>
            </div>
          </form>
        ) : (
          <div data-testid="expense-confirm-step" className="space-y-4 text-xs">
            <div className="p-4 rounded-xl bg-[#FAF8F5] border border-[#C9A84C]/60 space-y-2">
              <div className="font-bold text-[#0F1D3A] text-sm">ملخص التأكيد النهائي قبل الخصم الذري</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-slate-700">
                <div>
                  النوع والتصنيف:{' '}
                  <strong>
                    {expScope === 'OPERATIONAL' ? 'مصروف تشغيلي' : 'مصروف حجز'} —{' '}
                    {EXPENSE_CATEGORY_CATALOG[expCategory]?.labelAr}
                  </strong>
                </div>
                <div>
                  التاريخ: <strong className="font-mono">{formatDate(expDate)}</strong>
                </div>
                <div>
                  المستفيد: <strong>{expBeneficiary}</strong>
                </div>
                <div>
                  الحساب المالي: <strong>{selectedExpenseAccount?.nameAr}</strong>
                </div>
                <div className="sm:col-span-2">
                  الوصف: <strong>{expDescription}</strong>
                </div>
              </div>
            </div>

            {selectedExpenseAccount && projectedExpenseAccountBalance !== null && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div>
                  <span className="font-sans text-[11px] text-slate-600 block">الرصيد قبل</span>
                  <strong>{formatMoney(selectedExpenseAccount.currentBalance, selectedExpenseAccount.currency)}</strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-600 block">الخصم</span>
                  <strong className="text-[#6E1423]">
                    - {formatMoney(parsedExpenseAmount, selectedExpenseAccount.currency)}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-600 block">الرصيد بعد</span>
                  <strong className="text-[#0D684E]">
                    {formatMoney(projectedExpenseAccountBalance, selectedExpenseAccount.currency)}
                  </strong>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setExpModalStep('EDIT')}
                disabled={expSubmitting}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                العودة للتعديل
              </button>
              <button
                type="button"
                data-testid="exp-confirm-submit-btn"
                onClick={handleSubmitExpenseConfirmed}
                disabled={expSubmitting}
                className="px-5 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold cursor-pointer"
              >
                {expSubmitting ? 'جاري التنفيذ الذري...' : 'تأكيد وحفظ المصروف'}
              </button>
            </div>
          </div>
        )}
      </UnifiedModal>

      {/* ==================================================================== */}
      {/* MODAL 4: REVERSE OR CORRECT EXPENSE (WITHOUT DELETING ORIGINAL)      */}
      {/* ==================================================================== */}
      <UnifiedModal
        open={reverseTargetExpense !== null}
        onClose={() => !reverseSubmitting && setReverseTargetExpense(null)}
        title={
          reverseMode === 'REVERSE'
            ? `عكس مصروف مسجل — ${reverseTargetExpense?.referenceNumber || ''}`
            : `تصحيح مصروف مسجل — ${reverseTargetExpense?.referenceNumber || ''}`
        }
        subtitle="لا يتم حذف الحركة الأصلية؛ يُنشئ النظام قيداً عكسياً مرتبطاً (EXPENSE_REVERSAL_IN) للحفاظ على سجل التدقيق"
        maxWidth="lg"
        testId="reverse-correct-expense-modal"
      >
        {reverseTargetExpense && (
          <form onSubmit={handleSubmitReverseOrCorrect} className="space-y-3.5 text-xs">
            {reverseError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-300 text-rose-900">
                {reverseError}
              </div>
            )}

            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-1">
              <div className="font-bold text-[#0F1D3A]">
                المصروف الأصلي: {reverseTargetExpense.referenceNumber} ({reverseTargetExpense.categoryLabelAr})
              </div>
              <div className="font-mono text-[#6E1423] font-bold">
                المبلغ الأصلي: {formatMoney(reverseTargetExpense.amount, reverseTargetExpense.currency)}
              </div>
              <div className="text-slate-600">الحساب: {reverseTargetExpense.accountName}</div>
            </div>

            {reverseMode === 'CORRECT' && (
              <div className="space-y-2.5">
                <label className="space-y-1 block">
                  <span className="font-semibold text-slate-700 block">
                    المبلغ الصحيح الجديد ({reverseTargetExpense.currency})
                  </span>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    data-testid="correct-expense-amount-input"
                    value={correctNewAmount}
                    onChange={(e) => setCorrectNewAmount(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                    required
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-semibold text-slate-700 block">المستفيد</span>
                  <input
                    type="text"
                    value={correctNewBeneficiary}
                    onChange={(e) => setCorrectNewBeneficiary(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                </label>
                <label className="space-y-1 block">
                  <span className="font-semibold text-slate-700 block">الوصف المصحّح</span>
                  <input
                    type="text"
                    value={correctNewDesc}
                    onChange={(e) => setCorrectNewDesc(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    required
                  />
                </label>
              </div>
            )}

            <label className="space-y-1 block">
              <span className="font-semibold text-slate-700 block">
                سبب {reverseMode === 'REVERSE' ? 'العكس' : 'التصحيح'} (إلزامي لسجل التدقيق)
              </span>
              <input
                type="text"
                data-testid="reverse-expense-reason-input"
                value={reverseReason}
                onChange={(e) => setReverseReason(e.target.value)}
                placeholder="مثال: خطأ في المبلغ المدخل من الفاتورة الورقية..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
                required
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setReverseTargetExpense(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                data-testid="confirm-reverse-correct-btn"
                disabled={reverseSubmitting}
                className="px-4 py-2 rounded-lg bg-[#6E1423] text-white font-semibold cursor-pointer"
              >
                {reverseSubmitting
                  ? 'جاري التنفيذ...'
                  : reverseMode === 'REVERSE'
                    ? 'تأكيد عكس المصروف'
                    : 'تأكيد التصحيح الذري'}
              </button>
            </div>
          </form>
        )}
      </UnifiedModal>

      {/* ==================================================================== */}
      {/* MODAL 5: INTERNAL CONFIRMATION FOR PAIRED TRANSFER                   */}
      {/* ==================================================================== */}
      <UnifiedModal
        open={trfConfirmOpen}
        onClose={() => !trfSubmitting && setTrfConfirmOpen(false)}
        title="تأكيد تنفيذ التحويل المزدوج بين الحسابات"
        subtitle="سيتم الخصم من المصدر والإضافة إلى الوجهة داخل معاملة ذرية واحدة"
        maxWidth="md"
        testId="transfer-confirm-modal"
      >
        {trfSourceAccount && trfTargetAccount && (
          <div className="space-y-3.5 text-xs">
            <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#C9A84C]/60 space-y-2 font-mono tabular-nums">
              <div className="font-sans font-bold text-[#0F1D3A]">
                مبلغ التحويل: {formatMoney(parsedTrfAmount, trfSourceAccount.currency)}
              </div>
              <div>
                <span className="font-sans text-slate-600 block">من ({trfSourceAccount.nameAr}):</span>
                <strong>
                  {formatMoney(trfSourceAccount.currentBalance, trfSourceAccount.currency)} ←{' '}
                  {formatMoney(
                    fromCents(toCents(trfSourceAccount.currentBalance) - toCents(parsedTrfAmount)),
                    trfSourceAccount.currency
                  )}
                </strong>
              </div>
              <div>
                <span className="font-sans text-slate-600 block">إلى ({trfTargetAccount.nameAr}):</span>
                <strong className="text-[#0D684E]">
                  {formatMoney(trfTargetAccount.currentBalance, trfTargetAccount.currency)} ←{' '}
                  {formatMoney(
                    fromCents(toCents(trfTargetAccount.currentBalance) + toCents(parsedTrfAmount)),
                    trfTargetAccount.currency
                  )}
                </strong>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setTrfConfirmOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-slate-700 font-semibold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                data-testid="confirm-transfer-submit-btn"
                onClick={handleExecuteTransfer}
                disabled={trfSubmitting}
                className="px-5 py-2 rounded-lg bg-[#0D684E] text-white font-semibold cursor-pointer"
              >
                {trfSubmitting ? 'جاري التحويل...' : 'تأكيد التحويل الآن'}
              </button>
            </div>
          </div>
        )}
      </UnifiedModal>

      {/* COMMAND 34: Expense Receipt & Attachments Modal */}
      <UnifiedModal
        open={Boolean(attachmentsTargetExpense)}
        onClose={() => setAttachmentsTargetExpense(null)}
        title={
          attachmentsTargetExpense
            ? `وثائق وإيصالات المصروف (${attachmentsTargetExpense.referenceNumber})`
            : 'وثائق المصروف'
        }
        subtitle={
          attachmentsTargetExpense
            ? `${attachmentsTargetExpense.beneficiaryName} — ${formatMoney(attachmentsTargetExpense.amount, attachmentsTargetExpense.currency)}`
            : undefined
        }
        maxWidth="3xl"
        testId="expense-attachments-modal"
      >
        {attachmentsTargetExpense && (
          <EntityAttachmentsPanel
            snapshot={snapshot}
            entityType="EXPENSE"
            entityId={attachmentsTargetExpense.id}
            referenceCode={attachmentsTargetExpense.referenceNumber}
            entityDisplayName={`${attachmentsTargetExpense.referenceNumber} — ${attachmentsTargetExpense.beneficiaryName}`}
            compact
          />
        )}
      </UnifiedModal>
    </div>
  );
};
