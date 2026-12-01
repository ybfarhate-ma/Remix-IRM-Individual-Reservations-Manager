import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Archive,
  ArrowUpRight,
  Ban,
  BedDouble,
  Calendar,
  CalendarPlus,
  Check,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  GitCompare,
  History,
  Layers,
  LayoutGrid,
  Loader2,
  PauseCircle,
  PlayCircle,
  Plus,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Table as TableIcon,
  Tag,
  Trash2,
} from 'lucide-react';
import type {
  CancellationPenaltyRuleType,
  Contract,
  ContractAllocationInput,
  ContractBlackoutDateInput,
  ContractDateRuleInput,
  ContractSeasonalRateInput,
  CurrencyCode,
  DailyInventoryCell,
  NavigationModuleId,
  StructuredCancellationPolicy,
} from '../types/irm';
import { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  buildContractInventorySummaryPure,
  calculateNightlyInventoryCell,
  compareHotelSupplierContractsPure,
  validateContractSeasonalRatesOverlapPure,
} from '../services/irmEngine';
import { enumerateStayNights, formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import {
  addDaysToIso,
  getRealTodayIso,
  toastBus,
  useUiDensity,
  CollapsibleSection,
  ContextualSideDrawer,
  EmptyState,
  EnterpriseFilterBar,
  EnterpriseKpiCard,
  EnterpriseSectionCard,
  UnifiedModal,
} from '../utils/irmUiHelpers';
import { exportToExcelSpreadsheet } from '../services/exportService';
import { PrintableDocumentPayload } from './PrintableDocumentModal';
import { InventoryCalendar } from './InventoryCalendar';
import { BulkInventoryAdjustmentModal } from './BulkInventoryAdjustmentModal';
import { QuickCreateHotelModal, QuickCreateSupplierModal } from './QuickEntityModals';
import type { QuickAction } from '../App';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';
import { RecordArchiveActionButton } from './ArchiveCenterView';
import {
  EnterpriseWorkspaceToolbar,
  SystemPresetViewSpec,
  usePersonalizedTableWorkspace,
} from './EnterpriseWorkspaceToolbar';
import { TableColumnSchema, getLocalReferenceTodayIso } from '../services/personalizedWorkspaceService';

const CONTRACTS_TABLE_SCHEMA: TableColumnSchema[] = [
  {
    key: 'contractNumber',
    labelAr: 'رقم العقد',
    required: true,
    defaultVisible: true,
    defaultOrder: 1,
    defaultWidthPx: 145,
    minWidthPx: 110,
    maxWidthPx: 250,
  },
  {
    key: 'hotelAndSupplier',
    labelAr: 'الفندق / المورد المتعاقد',
    required: true,
    defaultVisible: true,
    defaultOrder: 2,
    defaultWidthPx: 230,
    minWidthPx: 160,
    maxWidthPx: 400,
  },
  {
    key: 'validityPeriod',
    labelAr: 'فترة السريان',
    required: true,
    defaultVisible: true,
    defaultOrder: 3,
    defaultWidthPx: 185,
    minWidthPx: 140,
    maxWidthPx: 300,
  },
  {
    key: 'roomsAndSeasons',
    labelAr: 'الغرف المتعاقد عليها والمواسم',
    required: false,
    defaultVisible: true,
    defaultOrder: 4,
    defaultWidthPx: 175,
    minWidthPx: 130,
    maxWidthPx: 280,
  },
  {
    key: 'paymentAndCancelTerms',
    labelAr: 'شروط السداد والإلغاء',
    required: false,
    defaultVisible: false,
    defaultOrder: 5,
    defaultWidthPx: 220,
    minWidthPx: 150,
    maxWidthPx: 360,
  },
  {
    key: 'statusAndCurrency',
    labelAr: 'الحالة والعملة',
    required: true,
    defaultVisible: true,
    defaultOrder: 6,
    defaultWidthPx: 150,
    minWidthPx: 115,
    maxWidthPx: 250,
  },
  {
    key: 'actions',
    labelAr: 'إجراءات سريعة',
    required: true,
    defaultVisible: true,
    defaultOrder: 7,
    defaultWidthPx: 160,
    minWidthPx: 130,
    maxWidthPx: 250,
  },
];

const CONTRACTS_SYSTEM_PRESETS: SystemPresetViewSpec[] = [
  {
    id: 'ALL',
    name: 'جميع العقود',
    filterParams: { statusFilter: 'ALL', upcomingOnly: false },
  },
  {
    id: 'ACTIVE_CONTRACTS',
    name: 'العقود السارية (Active)',
    filterParams: { statusFilter: 'ACTIVE', upcomingOnly: false },
  },
  {
    id: 'UPCOMING_CONTRACTS',
    name: 'عقود قادمة (Upcoming)',
    filterParams: { statusFilter: 'ALL', upcomingOnly: true },
  },
  {
    id: 'SUSPENDED_CONTRACTS',
    name: 'العقود المعلقة (Suspended)',
    filterParams: { statusFilter: 'SUSPENDED', upcomingOnly: false },
  },
  {
    id: 'EXPIRED_CONTRACTS',
    name: 'العقود المنتهية (Expired)',
    filterParams: { statusFilter: 'EXPIRED', upcomingOnly: false },
  },
];

interface ContractsAndInventoryViewProps {
  mode: 'CONTRACTS' | 'INVENTORY';
  snapshot: IrmDatabaseSnapshot;
  selectedContractId: string | null;
  onSelectContract: (id: string | null) => void;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onQuickAction?: (action: QuickAction) => void;
  quickAction?: QuickAction;
  onClearQuickAction?: () => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
}

export type ContractDetailTabId = 'ALLOCATIONS' | 'TERMS' | 'HISTORY' | 'ATTACHMENTS' | 'ALL';

const MEAL_PLAN_CHOICES = [
  'RO - بدون وجبات',
  'BB - شامل الإفطار',
  'HB - نصف إقامة',
  'FB - إقامة كاملة',
  'AI - شامل كلياً',
];

function getContractStatusBadgeMeta(status: Contract['status']): {
  labelAr: string;
  badgeClass: string;
  textClass: string;
} {
  switch (status) {
    case 'ACTIVE':
      return {
        labelAr: 'ساري المفعول',
        badgeClass: 'bg-emerald-50 text-[#0D684E] border-emerald-200',
        textClass: 'text-[#0D684E]',
      };
    case 'SUSPENDED':
      return {
        labelAr: 'معلّق مؤقتاً',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
        textClass: 'text-amber-700',
      };
    case 'EXPIRED':
      return {
        labelAr: 'منتهي / مؤرشف',
        badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
        textClass: 'text-rose-700',
      };
    case 'DRAFT':
    default:
      return {
        labelAr: 'مسودة',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-300',
        textClass: 'text-slate-600',
      };
  }
}

export const ContractsAndInventoryView: React.FC<ContractsAndInventoryViewProps> = ({
  mode,
  snapshot,
  selectedContractId,
  onSelectContract,
  onNavigate,
  onQuickAction,
  quickAction,
  onClearQuickAction,
  onOpenPrintModal,
}) => {
  const { tokens: density } = useUiDensity();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | Contract['status']>('ALL');
  const [upcomingOnly, setUpcomingOnly] = useState<boolean>(false);
  const [hotelFilter, setHotelFilter] = useState<string>('ALL');
  const [supplierFilter, setSupplierFilter] = useState<string>('ALL');
  const [currencyFilter, setCurrencyFilter] = useState<'ALL' | CurrencyCode>('ALL');
  const [contractDetailTab, setContractDetailTab] = useState<ContractDetailTabId>('ALLOCATIONS');
  const [contractRoomFilterDraft, setContractRoomFilterDraft] = useState<string>('');
  const [contractTermsNoteDraft, setContractTermsNoteDraft] = useState<string>('');

  const contractsWorkspace = usePersonalizedTableWorkspace({
    module: 'CONTRACTS',
    tableId: 'contracts_main_table',
    schema: CONTRACTS_TABLE_SCHEMA,
    systemPresets: CONTRACTS_SYSTEM_PRESETS,
    defaultViewMode: 'SMART_TABLE',
    onApplySavedViewState: (view) => {
      const fp = view.filterParams || {};
      setStatusFilter(fp.statusFilter ?? 'ALL');
      setUpcomingOnly(Boolean(fp.upcomingOnly));
      setHotelFilter(fp.hotelFilter ?? 'ALL');
      setSupplierFilter(fp.supplierFilter ?? 'ALL');
      setCurrencyFilter(fp.currencyFilter ?? 'ALL');
      if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
    },
  });

  const contractListViewMode = contractsWorkspace.viewMode;
  const setContractListViewMode = contractsWorkspace.setViewMode;

  const [showNewContractModal, setShowNewContractModal] = useState(false);
  const [editingContractId, setEditingContractId] = useState<string | null>(null);
  const [editingExpectedVersion, setEditingExpectedVersion] = useState<number | undefined>(undefined);
  const [showQuickHotel, setShowQuickHotel] = useState(false);
  const [showQuickSupplier, setShowQuickSupplier] = useState(false);

  // Lifecycle transition & Supplier comparison modals
  const [lifecycleModalTarget, setLifecycleModalTarget] = useState<{
    contract: Contract;
    targetStatus: Contract['status'];
  } | null>(null);
  const [lifecycleReason, setLifecycleReason] = useState('');
  const [lifecycleError, setLifecycleError] = useState<string | null>(null);
  const [isTransitioningStatus, setIsTransitioningStatus] = useState(false);
  const [comparisonHotelId, setComparisonHotelId] = useState<string | null>(null);

  // Inventory Engine filters & Drawer state
  const [invHotelId, setInvHotelId] = useState<string>('ALL');
  const [invSupplierId, setInvSupplierId] = useState<string>('ALL');
  const [invContractId, setInvContractId] = useState<string>(selectedContractId || 'ALL');
  const [invRoomTypeId, setInvRoomTypeId] = useState<string>('ALL');
  const [invStartDate, setInvStartDate] = useState<string>(() => getCurrentLocalIsoDate());
  const [invEndDate, setInvEndDate] = useState<string>(() => addDaysToIso(getCurrentLocalIsoDate(), 9));
  const [selectedCell, setSelectedCell] = useState<DailyInventoryCell | null>(null);
  const [cellInspectorDrawerOpen, setCellInspectorDrawerOpen] = useState<boolean>(false);
  const [showBulkAdjustModal, setShowBulkAdjustModal] = useState<boolean>(false);
  const [bulkAdjustFeedback, setBulkAdjustFeedback] = useState<string | null>(null);
  const [adjustType, setAdjustType] = useState<
    'MANUAL_BLOCK' | 'MANUAL_RELEASE' | 'CONTRACT_QTY_ADJUST' | 'APPROVED_ERROR_CORRECTION'
  >('MANUAL_BLOCK');
  const [adjustQty, setAdjustQty] = useState<number>(1);
  const [adjustReason, setAdjustReason] = useState<string>('');
  const [adjustFeedback, setAdjustFeedback] = useState<string | null>(null);
  const [holdSweepFeedback, setHoldSweepFeedback] = useState<string | null>(null);

  // Contract Create / Edit Form State (P1-B Full Contract Lifecycle)
  const [newContractNumber, setNewContractNumber] = useState(`CNT-2026-0${snapshot.contracts.length + 1}`);
  const [newHotelId, setNewHotelId] = useState(snapshot.hotels[0]?.id ?? '');
  const [newSupplierId, setNewSupplierId] = useState(snapshot.suppliers[0]?.id ?? '');
  const [newStartDate, setNewStartDate] = useState(() => getCurrentLocalIsoDate());
  const [newEndDate, setNewEndDate] = useState(() => addDaysToIso(getCurrentLocalIsoDate(), 30));
  const [newCurrency, setNewCurrency] = useState<CurrencyCode>('SAR');
  const [newStatus, setNewStatus] = useState<Contract['status']>('ACTIVE');
  const [newTaxIncluded, setNewTaxIncluded] = useState<boolean>(true);
  const [newTaxPercent, setNewTaxPercent] = useState<number>(15);
  const [newEnforceReleaseCutoff, setNewEnforceReleaseCutoff] = useState<boolean>(false);
  const [newPaymentTerms, setNewPaymentTerms] = useState('50% مقدم و50% قبل الدخول بـ 7 أيام');
  const [newCancellationPolicy, setNewCancellationPolicy] = useState('إلغاء مجاني قبل 7 أيام من الوصول');
  const [newContractTerms, setNewContractTerms] = useState('عقد تخصيص غرف موثق وفق معايير IRM');
  const [newNotes, setNewNotes] = useState('');
  const [newEditReason, setNewEditReason] = useState('');
  const [allocationsDraft, setAllocationsDraft] = useState<ContractAllocationInput[]>([]);
  const [seasonalRatesDraft, setSeasonalRatesDraft] = useState<ContractSeasonalRateInput[]>([]);
  const [dateRulesDraft, setDateRulesDraft] = useState<ContractDateRuleInput[]>([]);
  const [blackoutDatesDraft, setBlackoutDatesDraft] = useState<ContractBlackoutDateInput[]>([]);

  // COMMAND 30: Configurable Structured Cancellation & No-Show Policy state
  const [enableStructuredPolicy, setEnableStructuredPolicy] = useState<boolean>(true);
  const [policyFreeCancelDays, setPolicyFreeCancelDays] = useState<number>(7);
  const [policyCutoffTime, setPolicyCutoffTime] = useState<string>('14:00');
  const [policyAfterCustType, setPolicyAfterCustType] = useState<CancellationPenaltyRuleType>('NIGHTS');
  const [policyAfterCustValue, setPolicyAfterCustValue] = useState<number>(1);
  const [policyAfterSupType, setPolicyAfterSupType] = useState<CancellationPenaltyRuleType>('NIGHTS');
  const [policyAfterSupValue, setPolicyAfterSupValue] = useState<number>(1);
  const [policyNoShowCustType, setPolicyNoShowCustType] = useState<CancellationPenaltyRuleType>('NIGHTS');
  const [policyNoShowCustValue, setPolicyNoShowCustValue] = useState<number>(2);
  const [policyNoShowSupType, setPolicyNoShowSupType] = useState<CancellationPenaltyRuleType>('NIGHTS');
  const [policyNoShowSupValue, setPolicyNoShowSupValue] = useState<number>(1);

  const [formMsg, setFormMsg] = useState<string | null>(null);
  const [isSubmittingContract, setIsSubmittingContract] = useState(false);
  const [contractFieldErrors, setContractFieldErrors] = useState<{ [field: string]: string }>({});

  const buildDefaultAllocationsForHotel = (hotelId: string): ContractAllocationInput[] => {
    const h = snapshot.hotels.find((item) => item.id === hotelId) ?? snapshot.hotels[0];
    if (!h || h.roomTypes.length === 0) {
      return [
        {
          roomTypeId: `RM-DBL-${Date.now()}`,
          roomTypeNameAr: 'غرفة مزدوجة (Double)',
          occupancy: 2,
          contractedRoomsCount: 10,
          baseBuyRatePerNight: 650,
          weekendBuyRatePerNight: 700,
          mealPlan: 'BB - شامل الإفطار',
          minStayNights: 1,
          releaseDaysBeforeArrival: 7,
        },
      ];
    }
    return h.roomTypes.slice(0, 2).map((rt, idx) => ({
      roomTypeId: rt.id,
      roomTypeNameAr: rt.nameAr,
      occupancy: rt.occupancy,
      contractedRoomsCount: idx === 0 ? 10 : 5,
      baseBuyRatePerNight: idx === 0 ? 650 : 800,
      weekendBuyRatePerNight: idx === 0 ? 700 : 860,
      mealPlan: rt.defaultMealPlan || 'BB - شامل الإفطار',
      minStayNights: 1,
      releaseDaysBeforeArrival: 7,
    }));
  };

  // Sync inventory filters or open New Contract prefilled from Hotel/Supplier cards
  useEffect(() => {
    if (mode === 'INVENTORY' && quickAction?.type === 'FILTER_HOTEL_INVENTORY') {
      setInvHotelId(quickAction.hotelId);
      setInvContractId('ALL');
      setInvRoomTypeId('ALL');
      onClearQuickAction?.();
    } else if (mode === 'CONTRACTS' && quickAction?.type === 'CREATE_CONTRACT') {
      openNewContractModal(quickAction.hotelId, quickAction.supplierId);
      onClearQuickAction?.();
    }
  }, [mode, quickAction]);

  useEffect(() => {
    if (mode !== 'INVENTORY') return;
    if (selectedContractId) {
      const matched = snapshot.contracts.find((c) => c.id === selectedContractId);
      if (matched) {
        setInvHotelId('ALL');
        setInvContractId(matched.id);
        setInvRoomTypeId('ALL');
      }
      return;
    }
    if (invContractId !== 'ALL' && !snapshot.contracts.some((c) => c.id === invContractId)) {
      setInvContractId('ALL');
    }
  }, [mode, selectedContractId, snapshot.contracts, invContractId]);

  const openNewContractModal = (presetHotelId?: string, presetSupplierId?: string) => {
    const nextNum = String(snapshot.contracts.length + 1).padStart(2, '0');
    setEditingContractId(null);
    setEditingExpectedVersion(undefined);
    setNewContractNumber(`CNT-2026-${nextNum}`);
    const validHotel =
      (presetHotelId ? snapshot.hotels.find((h) => h.id === presetHotelId) : null) ??
      snapshot.hotels[0];
    const resolvedHotelId = validHotel?.id ?? '';
    setNewHotelId(resolvedHotelId);
    const validSupplier =
      (presetSupplierId ? snapshot.suppliers.find((s) => s.id === presetSupplierId) : null) ??
      snapshot.suppliers[0];
    if (validSupplier) {
      setNewSupplierId(validSupplier.id);
      setNewCurrency(validSupplier.defaultCurrency);
    }
    const todayIso = getCurrentLocalIsoDate();
    setNewStartDate(todayIso);
    setNewEndDate(addDaysToIso(todayIso, 30));
    setNewStatus('ACTIVE');
    setNewTaxIncluded(true);
    setNewTaxPercent(15);
    setNewEnforceReleaseCutoff(false);
    setNewPaymentTerms(validSupplier?.paymentTerms || '50% مقدم و50% قبل الدخول بـ 7 أيام');
    setNewCancellationPolicy(validSupplier?.cancellationPolicy || 'إلغاء مجاني قبل 7 أيام من الوصول');
    setNewContractTerms('عقد تخصيص غرف موثق في نظام IRM');
    setNewNotes('');
    setNewEditReason('');
    setAllocationsDraft(buildDefaultAllocationsForHotel(resolvedHotelId));
    setSeasonalRatesDraft([]);
    setDateRulesDraft([]);
    setBlackoutDatesDraft([]);
    setEnableStructuredPolicy(true);
    setPolicyFreeCancelDays(7);
    setPolicyCutoffTime('14:00');
    setPolicyAfterCustType('NIGHTS');
    setPolicyAfterCustValue(1);
    setPolicyAfterSupType('NIGHTS');
    setPolicyAfterSupValue(1);
    setPolicyNoShowCustType('NIGHTS');
    setPolicyNoShowCustValue(2);
    setPolicyNoShowSupType('NIGHTS');
    setPolicyNoShowSupValue(1);
    setFormMsg(null);
    setContractFieldErrors({});
    setIsSubmittingContract(false);
    setShowNewContractModal(true);
  };

  const openEditContractModal = (contract: Contract) => {
    setEditingContractId(contract.id);
    setEditingExpectedVersion(contract.version ?? 1);
    setNewContractNumber(contract.contractNumber);
    setNewHotelId(contract.hotelId);
    setNewSupplierId(contract.supplierId);
    setNewStartDate(contract.startDate);
    setNewEndDate(contract.endDate);
    setNewCurrency(contract.currency);
    setNewStatus(contract.status);
    setNewTaxIncluded(contract.taxIncluded);
    setNewTaxPercent(contract.taxPercent);
    setNewEnforceReleaseCutoff(Boolean(contract.enforceReleaseCutoff));
    setNewPaymentTerms(contract.paymentTerms);
    setNewCancellationPolicy(contract.cancellationPolicy);
    setNewContractTerms(contract.contractTerms);
    setNewNotes(contract.notes || '');
    setNewEditReason('');
    setAllocationsDraft(
      contract.allocations.map((a) => ({
        id: a.id,
        roomTypeId: a.roomTypeId,
        roomTypeNameAr: a.roomTypeNameAr,
        occupancy: a.occupancy,
        contractedRoomsCount: a.contractedRoomsCount,
        baseBuyRatePerNight: a.baseBuyRatePerNight,
        weekendBuyRatePerNight: a.weekendBuyRatePerNight,
        mealPlan: a.mealPlan,
        minStayNights: a.minStayNights,
        releaseDaysBeforeArrival: a.releaseDaysBeforeArrival,
      }))
    );
    setSeasonalRatesDraft(
      contract.seasonalRates.map((s) => ({
        id: s.id,
        roomTypeId: s.roomTypeId,
        seasonName: s.seasonName,
        startDate: s.startDate,
        endDate: s.endDate,
        weekdayRate: s.weekdayRate,
        weekendRate: s.weekendRate,
        mealPlan: s.mealPlan,
        taxPercent: s.taxPercent,
      }))
    );
    setDateRulesDraft(
      contract.dateRules.map((r) => ({
        id: r.id,
        startDate: r.startDate,
        endDate: r.endDate,
        minStayNights: r.minStayNights,
        closedToArrival: r.closedToArrival,
        notes: r.notes,
      }))
    );
    setBlackoutDatesDraft(
      contract.blackoutDates.map((b) => ({
        id: b.id,
        roomTypeId: b.roomTypeId,
        startDate: b.startDate,
        endDate: b.endDate,
        blockedRoomsCount: b.blockedRoomsCount,
        reason: b.reason,
      }))
    );
    if (contract.structuredCancellationPolicy) {
      const sp = contract.structuredCancellationPolicy;
      setEnableStructuredPolicy(true);
      setPolicyFreeCancelDays(sp.freeCancellationDaysBeforeArrival ?? 0);
      setPolicyCutoffTime(sp.cutoffTimeLocal || '14:00');
      setPolicyAfterCustType(
        sp.afterDeadlineCustomerPenalty.ruleType ??
          sp.afterDeadlineCustomerPenalty.penaltyType ??
          'NIGHTS'
      );
      setPolicyAfterCustValue(sp.afterDeadlineCustomerPenalty.value);
      const afterSup = sp.afterDeadlineSupplierPenalty ?? sp.afterDeadlineCustomerPenalty;
      setPolicyAfterSupType(afterSup.ruleType ?? afterSup.penaltyType ?? 'NIGHTS');
      setPolicyAfterSupValue(afterSup.value);
      setPolicyNoShowCustType(
        sp.noShowCustomerPenalty.ruleType ??
          sp.noShowCustomerPenalty.penaltyType ??
          'NIGHTS'
      );
      setPolicyNoShowCustValue(sp.noShowCustomerPenalty.value);
      const noShowSup = sp.noShowSupplierPenalty ?? sp.noShowCustomerPenalty;
      setPolicyNoShowSupType(noShowSup.ruleType ?? noShowSup.penaltyType ?? 'NIGHTS');
      setPolicyNoShowSupValue(noShowSup.value);
    } else {
      setEnableStructuredPolicy(false);
    }
    setFormMsg(null);
    setContractFieldErrors({});
    setIsSubmittingContract(false);
    setShowNewContractModal(true);
  };

  const selectedHotelForNewContract = useMemo(
    () => snapshot.hotels.find((h) => h.id === newHotelId) ?? snapshot.hotels[0] ?? null,
    [snapshot.hotels, newHotelId]
  );

  const editingContractHasReservations = useMemo(() => {
    if (!editingContractId) return false;
    return snapshot.reservations.some(
      (r) => r.supplyType === 'CONTRACT' && r.contractId === editingContractId
    );
  }, [editingContractId, snapshot.reservations]);

  const liveSeasonalOverlapCheck = useMemo(() => {
    if (seasonalRatesDraft.length === 0) return { valid: true as const };
    return validateContractSeasonalRatesOverlapPure({
      seasonalRates: seasonalRatesDraft,
      contractStartDate: newStartDate,
      contractEndDate: newEndDate,
      validRoomTypeIds: new Set(allocationsDraft.map((a) => a.roomTypeId)),
    });
  }, [seasonalRatesDraft, newStartDate, newEndDate, allocationsDraft]);

  // Scoped contracts & deduplicated room types for Inventory filter bar
  const invScopedContracts = useMemo(() => {
    return snapshot.contracts.filter((c) => {
      if (invHotelId !== 'ALL' && c.hotelId !== invHotelId) return false;
      if (invSupplierId !== 'ALL' && c.supplierId !== invSupplierId) return false;
      return true;
    });
  }, [snapshot.contracts, invHotelId, invSupplierId]);

  const invUniqueRoomTypes = useMemo(() => {
    const seen = new Map<string, string>();
    const contractsPool =
      invContractId !== 'ALL'
        ? invScopedContracts.filter((c) => c.id === invContractId)
        : invScopedContracts;
    for (const c of contractsPool) {
      for (const a of c.allocations) {
        if (!seen.has(a.roomTypeId)) {
          seen.set(a.roomTypeId, a.roomTypeNameAr);
        }
      }
    }
    return Array.from(seen.entries()).map(([roomTypeId, roomTypeNameAr]) => ({
      roomTypeId,
      roomTypeNameAr,
    }));
  }, [invScopedContracts, invContractId]);

  const [showArchivedContracts, setShowArchivedContracts] = useState<boolean>(false);

  const filteredContracts = useMemo(() => {
    const todayIso = getLocalReferenceTodayIso();
    return snapshot.contracts.filter((c) => {
      if (!showArchivedContracts && c.archivedAt) return false;
      if (statusFilter !== 'ALL' && c.status !== statusFilter) return false;
      if (upcomingOnly && c.startDate <= todayIso) return false;
      if (hotelFilter !== 'ALL' && c.hotelId !== hotelFilter) return false;
      if (supplierFilter !== 'ALL' && c.supplierId !== supplierFilter) return false;
      if (currencyFilter !== 'ALL' && c.currency !== currencyFilter) return false;
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const hotel = snapshot.hotels.find((h) => h.id === c.hotelId);
      const supplier = snapshot.suppliers.find((s) => s.id === c.supplierId);
      return (
        c.contractNumber.toLowerCase().includes(q) ||
        (hotel?.nameAr.toLowerCase().includes(q) ?? false) ||
        (supplier?.tradeName.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    snapshot.contracts,
    snapshot.hotels,
    snapshot.suppliers,
    showArchivedContracts,
    statusFilter,
    upcomingOnly,
    hotelFilter,
    supplierFilter,
    currencyFilter,
    searchQuery,
  ]);

  const activeContractForDetail = useMemo(() => {
    const targetId = selectedContractId || filteredContracts[0]?.id;
    return snapshot.contracts.find((c) => c.id === targetId) ?? null;
  }, [selectedContractId, filteredContracts, snapshot.contracts]);

  const stayNightsList = useMemo(() => enumerateStayNights(invStartDate, invEndDate), [invStartDate, invEndDate]);

  // Compute daily inventory matrix cells
  const matrixCells = useMemo(() => {
    const nights = stayNightsList;
    const targetContracts = snapshot.contracts.filter((c) => {
      if (invHotelId !== 'ALL' && c.hotelId !== invHotelId) return false;
      if (invSupplierId !== 'ALL' && c.supplierId !== invSupplierId) return false;
      if (invContractId !== 'ALL' && c.id !== invContractId) return false;
      return true;
    });

    const cells: DailyInventoryCell[] = [];
    for (const contract of targetContracts) {
      const hotel = snapshot.hotels.find((h) => h.id === contract.hotelId);
      const supplier = snapshot.suppliers.find((s) => s.id === contract.supplierId);
      for (const alloc of contract.allocations) {
        if (invRoomTypeId !== 'ALL' && alloc.roomTypeId !== invRoomTypeId) continue;
        for (const night of nights) {
          cells.push(
            calculateNightlyInventoryCell({
              contract,
              hotel,
              supplier,
              roomTypeId: alloc.roomTypeId,
              nightDate: night,
              reservations: snapshot.reservations,
              manualLedger: snapshot.inventoryLedger,
              referenceTodayIso: getCurrentLocalIsoDate(),
            })
          );
        }
      }
    }
    return cells;
  }, [
    stayNightsList,
    invHotelId,
    invSupplierId,
    invContractId,
    invRoomTypeId,
    snapshot.contracts,
    snapshot.hotels,
    snapshot.suppliers,
    snapshot.reservations,
    snapshot.inventoryLedger,
  ]);

  const inventorySummary = useMemo(() => {
    let totalContractedNights = 0;
    let totalAllocatedNights = 0;
    let totalReservedNights = 0;
    let totalConfirmedNights = 0;
    let totalReleasedNights = 0;
    let totalBlockedNights = 0;
    let totalAvailableNights = 0;
    let lowStockCellsCount = 0;
    let zeroStockCellsCount = 0;

    for (const c of matrixCells) {
      totalContractedNights += c.totalContracted;
      totalAllocatedNights += c.allocated;
      totalReservedNights += c.reserved;
      totalConfirmedNights += c.confirmed;
      totalReleasedNights += c.released;
      totalBlockedNights += c.blocked;
      totalAvailableNights += c.available;
      if (c.available === 0) zeroStockCellsCount += 1;
      else if (c.available <= 2) lowStockCellsCount += 1;
    }

    const utilizationPct =
      totalContractedNights > 0
        ? Math.round((totalAllocatedNights / totalContractedNights) * 100)
        : 0;

    return {
      totalContractedNights,
      totalAllocatedNights,
      totalReservedNights,
      totalConfirmedNights,
      totalReleasedNights,
      totalBlockedNights,
      totalAvailableNights,
      utilizationPct,
      lowStockCellsCount,
      zeroStockCellsCount,
    };
  }, [matrixCells]);

  const filteredLedger = useMemo(() => {
    return snapshot.inventoryLedger.filter((entry) => {
      if (invHotelId !== 'ALL' && entry.hotelId !== invHotelId) return false;
      if (invSupplierId !== 'ALL') {
        const c = snapshot.contracts.find((ct) => ct.id === entry.contractId);
        if (!c || c.supplierId !== invSupplierId) return false;
      }
      if (invContractId !== 'ALL' && entry.contractId !== invContractId) return false;
      if (invRoomTypeId !== 'ALL' && entry.roomTypeId !== invRoomTypeId) return false;
      return true;
    });
  }, [snapshot.inventoryLedger, snapshot.contracts, invHotelId, invSupplierId, invContractId, invRoomTypeId]);

  const filteredBulkAdjustments = useMemo(() => {
    return (snapshot.inventoryAdjustments ?? []).filter((adj) => {
      if (invHotelId !== 'ALL' && adj.hotelId !== invHotelId) return false;
      if (invSupplierId !== 'ALL' && adj.supplierId !== invSupplierId) return false;
      if (invContractId !== 'ALL' && adj.contractId !== invContractId) return false;
      if (
        invRoomTypeId !== 'ALL' &&
        adj.roomTypeId !== invRoomTypeId &&
        !(adj.roomTypeIds ?? []).includes(invRoomTypeId)
      ) {
        return false;
      }
      return true;
    });
  }, [snapshot.inventoryAdjustments, invHotelId, invSupplierId, invContractId, invRoomTypeId]);

  const handleSaveContractSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingContract) return;

    const errors: { [field: string]: string } = {};
    if (!newContractNumber.trim()) {
      errors.contractNumber = 'رقم العقد مطلوب ولا يمكن تركه فارغاً';
    }
    if (!newHotelId) {
      errors.hotelId = 'يرجى اختيار الفندق المتعاقد معه';
    }
    if (!newSupplierId) {
      errors.supplierId = 'يرجى تحديد المورد أو إدارة الفندق';
    }
    if (!newStartDate) {
      errors.startDate = 'تاريخ بداية العقد مطلوب';
    }
    if (!newEndDate) {
      errors.endDate = 'تاريخ نهاية العقد مطلوب';
    }
    if (newStartDate && newEndDate && newEndDate < newStartDate) {
      errors.endDate = 'تاريخ نهاية العقد يجب أن يكون مساوياً أو لاحقاً لتاريخ البداية';
    }
    if (allocationsDraft.length === 0) {
      errors.allocations = 'يجب إضافة مخصص لغرفة واحدة على الأقل داخل العقد';
    }
    if (!liveSeasonalOverlapCheck.valid) {
      errors.seasonal = liveSeasonalOverlapCheck.reasonAr ?? 'تعارض في الأسعار الموسمية';
    }

    if (Object.keys(errors).length > 0) {
      setContractFieldErrors(errors);
      return;
    }

    setContractFieldErrors({});
    setIsSubmittingContract(true);

    try {
      const formatTermDesc = (ruleType: CancellationPenaltyRuleType, val: number) => {
        if (ruleType === 'FREE') return 'بدون غرامة (0)';
        if (ruleType === 'NON_REFUNDABLE') return 'غير قابل للاسترداد (100%)';
        if (ruleType === 'PERCENTAGE') return `${val}% من إجمالي الحجز`;
        if (ruleType === 'NIGHTS') return `غرامة ${val} ليلة`;
        return `غرامة ثابتة ${val} ${newCurrency}`;
      };

      const builtStructuredPolicy: StructuredCancellationPolicy | undefined = enableStructuredPolicy
        ? {
            id: `POL-${newContractNumber.trim() || Date.now()}`,
            titleAr: `سياسة إلغاء وعدم حضور العقد (${newContractNumber.trim()})`,
            freeCancellationDaysBeforeArrival:
              policyAfterCustType === 'NON_REFUNDABLE' ? null : Math.max(0, Number(policyFreeCancelDays) || 0),
            cutoffTimeLocal: policyCutoffTime || '14:00',
            afterDeadlineCustomerPenalty: {
              ruleType: policyAfterCustType,
              value: policyAfterCustType === 'NON_REFUNDABLE' ? 100 : policyAfterCustType === 'FREE' ? 0 : Math.max(0, Number(policyAfterCustValue) || 0),
              descriptionAr: `غرامة العميل بعد الموعد: ${formatTermDesc(policyAfterCustType, policyAfterCustValue)}`,
            },
            afterDeadlineSupplierPenalty: {
              ruleType: policyAfterSupType,
              value: policyAfterSupType === 'NON_REFUNDABLE' ? 100 : policyAfterSupType === 'FREE' ? 0 : Math.max(0, Number(policyAfterSupValue) || 0),
              descriptionAr: `التزام المورد بعد الموعد: ${formatTermDesc(policyAfterSupType, policyAfterSupValue)}`,
            },
            noShowCustomerPenalty: {
              ruleType: policyNoShowCustType,
              value: policyNoShowCustType === 'NON_REFUNDABLE' ? 100 : policyNoShowCustType === 'FREE' ? 0 : Math.max(0, Number(policyNoShowCustValue) || 0),
              descriptionAr: `غرامة عدم حضور العميل (No-Show): ${formatTermDesc(policyNoShowCustType, policyNoShowCustValue)}`,
            },
            noShowSupplierPenalty: {
              ruleType: policyNoShowSupType,
              value: policyNoShowSupType === 'NON_REFUNDABLE' ? 100 : policyNoShowSupType === 'FREE' ? 0 : Math.max(0, Number(policyNoShowSupValue) || 0),
              descriptionAr: `التزام المورد عند عدم الحضور: ${formatTermDesc(policyNoShowSupType, policyNoShowSupValue)}`,
            },
            releaseInventoryOnPreArrivalCancel: true,
            notesAr: newCancellationPolicy,
          }
        : undefined;

      const tx = await irmRepository.saveContractTransactional({
        id: editingContractId ?? undefined,
        contractNumber: newContractNumber.trim(),
        hotelId: newHotelId,
        supplierId: newSupplierId,
        startDate: newStartDate,
        endDate: newEndDate,
        currency: newCurrency,
        status: newStatus,
        paymentTerms: newPaymentTerms,
        cancellationPolicy: newCancellationPolicy,
        structuredCancellationPolicy: builtStructuredPolicy,
        contractTerms: newContractTerms,
        taxIncluded: newTaxIncluded,
        taxPercent: Number(newTaxPercent) || 0,
        enforceReleaseCutoff: newEnforceReleaseCutoff,
        notes: newNotes,
        reason: editingContractId ? newEditReason.trim() || undefined : undefined,
        allocations: allocationsDraft,
        seasonalRates: seasonalRatesDraft,
        dateRules: dateRulesDraft,
        blackoutDates: blackoutDatesDraft,
        expectedVersion: editingContractId ? editingExpectedVersion : undefined,
        idempotencyKey: `IDEM-UI-CON-${editingContractId ?? 'NEW'}-${Date.now()}`,
      });

      if (!tx.success || !tx.data) {
        setContractFieldErrors({ server: tx.messageAr });
        return;
      }

      onSelectContract(tx.data.id);
      setInvContractId(tx.data.id);
      toastBus.show(tx.messageAr, 'success');
      setShowNewContractModal(false);
      setFormMsg(null);
    } catch (err: any) {
      setContractFieldErrors({ server: err?.message || 'تعذر حفظ العقد' });
    } finally {
      setIsSubmittingContract(false);
    }
  };

  const handleConfirmLifecycleTransition = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lifecycleModalTarget || isTransitioningStatus) return;
    if (!lifecycleReason.trim()) {
      setLifecycleError('يجب إدخال سبب واضح لتغيير حالة العقد وتوثيقه في سجل التدقيق.');
      return;
    }

    setIsTransitioningStatus(true);
    setLifecycleError(null);
    try {
      const tx = await irmRepository.transitionContractStatus({
        contractId: lifecycleModalTarget.contract.id,
        targetStatus: lifecycleModalTarget.targetStatus,
        reason: lifecycleReason.trim(),
        expectedVersion: lifecycleModalTarget.contract.version ?? 1,
        idempotencyKey: `IDEM-UI-CON-ST-${lifecycleModalTarget.contract.id}-${lifecycleModalTarget.targetStatus}-${Date.now()}`,
      });
      if (!tx.success) {
        setLifecycleError(tx.messageAr);
        return;
      }
      toastBus.show(tx.messageAr, 'success');
      setLifecycleModalTarget(null);
      setLifecycleReason('');
    } finally {
      setIsTransitioningStatus(false);
    }
  };

  const activeCell = useMemo(() => {
    if (selectedCell) {
      const matched = matrixCells.find(
        (c) =>
          c.contractId === selectedCell.contractId &&
          c.roomTypeId === selectedCell.roomTypeId &&
          c.nightDate === selectedCell.nightDate
      );
      if (matched) return matched;
    }
    return matrixCells.find((c) => c.allocated > 0) ?? matrixCells[0] ?? null;
  }, [selectedCell, matrixCells]);

  const handleManualInventoryAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCell) return;
    const res = await irmRepository.adjustNightlyInventory({
      contractId: activeCell.contractId,
      roomTypeId: activeCell.roomTypeId,
      nightDate: activeCell.nightDate,
      movementType: adjustType,
      quantity: adjustQty,
      reason: adjustReason,
    });
    setAdjustFeedback(res.messageAr);
    if (res.success) {
      setAdjustReason('');
    }
  };

  const handleReleaseExpiredHolds = async () => {
    const res = await irmRepository.releaseExpiredTentativeHoldsNow();
    setHoldSweepFeedback(res.messageAr);
  };

  const handleExportInventoryExcel = () => {
    exportToExcelSpreadsheet({
      fileName: `IRM_Inventory_Matrix_${invStartDate}_${invEndDate}`,
      sheetName: 'مصفوفة المخزون',
      titleAr: 'تقرير المخزون الفندقي الليلي والغرف الشاغرة',
      subtitleAr: `الفترة من ${formatDate(invStartDate)} إلى ${formatDate(invEndDate)} — قاعدة [Check-in, Check-out)`,
      columns: [
        { key: 'nightDate', headerAr: 'تاريخ الليلة' },
        { key: 'contractNumber', headerAr: 'رقم العقد' },
        { key: 'hotelNameAr', headerAr: 'الفندق' },
        { key: 'roomTypeNameAr', headerAr: 'نوع الغرفة' },
        { key: 'totalContracted', headerAr: 'إجمالي الغرف المتعاقد عليها' },
        { key: 'allocated', headerAr: 'المستخدم (المخصص)' },
        { key: 'confirmed', headerAr: 'المؤكد (المباع)' },
        { key: 'reserved', headerAr: 'المحجوز مؤقتاً' },
        { key: 'released', headerAr: 'المحرر' },
        { key: 'blocked', headerAr: 'الموقوف' },
        { key: 'available', headerAr: 'المتاح للبيع' },
        { key: 'buyRate', headerAr: 'سعر الشراء لليلة' },
      ],
      rows: matrixCells.map((c) => ({
        nightDate: formatDate(c.nightDate),
        contractNumber: c.contractNumber,
        hotelNameAr: c.hotelNameAr,
        roomTypeNameAr: c.roomTypeNameAr,
        totalContracted: c.totalContracted,
        allocated: c.allocated,
        confirmed: c.confirmed,
        reserved: c.reserved,
        released: c.released,
        blocked: c.blocked,
        available: c.available,
        buyRate: formatMoney(c.buyRatePerNight, c.currency),
      })),
      businessProfile: snapshot.businessProfile,
      template: snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT'),
    });
  };

  const handlePrintInventoryPdf = () => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
      snapshot.documentTemplates[0];
    onOpenPrintModal({
      titleAr: 'تقرير المخزون الفندقي الليلي والغرف الشاغرة',
      subtitleAr: `الفترة من ${formatDate(invStartDate)} إلى ${formatDate(invEndDate)} — قاعدة [Check-in, Check-out)`,
      referenceCode: `INV-MAT-${invStartDate}`,
      issueDate: new Date().toISOString().slice(0, 10),
      template: tpl,
      metaPairs: [
        { label: 'إجمالي الليالي المتعاقد عليها', value: String(inventorySummary.totalContractedNights) },
        { label: 'إجمالي المستخدم (المخصص)', value: String(inventorySummary.totalAllocatedNights) },
        { label: 'الليالي المؤكدة (المباعة)', value: String(inventorySummary.totalConfirmedNights) },
        { label: 'الليالي المحجوزة مؤقتاً', value: String(inventorySummary.totalReservedNights) },
        { label: 'الليالي الشاغرة المتاحة', value: String(inventorySummary.totalAvailableNights) },
      ],
      columns: [
        { key: 'nightDate', headerAr: 'التاريخ' },
        { key: 'contractNumber', headerAr: 'العقد' },
        { key: 'hotelNameAr', headerAr: 'الفندق' },
        { key: 'roomTypeNameAr', headerAr: 'نوع الغرفة' },
        { key: 'totalContracted', headerAr: 'المتعاقد' },
        { key: 'allocated', headerAr: 'المستخدم' },
        { key: 'confirmed', headerAr: 'مؤكد' },
        { key: 'reserved', headerAr: 'مؤقت' },
        { key: 'available', headerAr: 'المتاح' },
      ],
      rows: matrixCells.map((c) => ({
        nightDate: formatDate(c.nightDate),
        contractNumber: c.contractNumber,
        hotelNameAr: c.hotelNameAr,
        roomTypeNameAr: c.roomTypeNameAr,
        totalContracted: c.totalContracted,
        allocated: c.allocated,
        confirmed: c.confirmed,
        reserved: c.reserved,
        available: c.available,
      })),
      summaryPairs: [
        { label: 'نسبة استغلال العقود', value: `${inventorySummary.utilizationPct}%` },
        { label: 'إجمالي الغرف/الليالي المتبقية', value: `${inventorySummary.totalAvailableNights} ليلة` },
      ],
    });
  };

  if (mode === 'CONTRACTS') {
    const activeContractLedgerEntries = activeContractForDetail
      ? snapshot.inventoryLedger.filter((e) => e.contractId === activeContractForDetail.id)
      : [];
    const activeContractAuditLogs = activeContractForDetail
      ? snapshot.auditLogs.filter(
          (l) =>
            l.entityId === activeContractForDetail.id ||
            l.reason.includes(activeContractForDetail.contractNumber) ||
            (l.newValue && l.newValue.includes(activeContractForDetail.contractNumber))
        )
      : [];
    const activeContractReservations = activeContractForDetail
      ? snapshot.reservations.filter((r) => r.contractId === activeContractForDetail.id)
      : [];

    const filteredContractAllocations = activeContractForDetail
      ? activeContractForDetail.allocations.filter((a) =>
          !contractRoomFilterDraft.trim()
            ? true
            : a.roomTypeNameAr.toLowerCase().includes(contractRoomFilterDraft.toLowerCase()) ||
              a.mealPlan.toLowerCase().includes(contractRoomFilterDraft.toLowerCase())
        )
      : [];

    const activeContractHotel = activeContractForDetail
      ? snapshot.hotels.find((h) => h.id === activeContractForDetail.hotelId)
      : undefined;
    const activeContractSupplier = activeContractForDetail
      ? snapshot.suppliers.find((s) => s.id === activeContractForDetail.supplierId)
      : undefined;
    const activeContractInventorySummary = activeContractForDetail
      ? buildContractInventorySummaryPure({
          contract: activeContractForDetail,
          hotel: activeContractHotel,
          supplier: activeContractSupplier,
          reservations: snapshot.reservations,
          inventoryLedger: snapshot.inventoryLedger,
          referenceTodayIso: getCurrentLocalIsoDate(),
          referenceNowIso: new Date().toISOString(),
        })
      : null;
    const activeHotelContractsCount = activeContractForDetail
      ? snapshot.contracts.filter((c) => c.hotelId === activeContractForDetail.hotelId).length
      : 0;
    const comparisonRows = comparisonHotelId
      ? compareHotelSupplierContractsPure({
          hotelId: comparisonHotelId,
          contracts: snapshot.contracts,
          suppliers: snapshot.suppliers,
          referenceDateIso: getCurrentLocalIsoDate(),
        })
      : [];
    const comparisonHotelObj = comparisonHotelId
      ? snapshot.hotels.find((h) => h.id === comparisonHotelId)
      : undefined;

    return (
      <div className={density.sectionGap}>
        {/* Header Bar */}
        <div className={`flex flex-wrap items-center justify-between gap-3 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}>
          <div>
            <h2 className="text-base font-bold text-[#0F1D3A]">إدارة العقود والتوريد الفندقي (Hotel Contracts)</h2>
            <p className="text-[11px] text-slate-600 mt-0.5">
              إدارة دورة حياة العقود المبرمة، مخصصات الغرف، أسعار المواسم، قيود الإقامة والإيقاف، ومقارنة الموردين
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onNavigate('INVENTORY')}
              className="px-3.5 py-1.5 rounded-lg bg-[#F1EFEA] hover:bg-slate-200 text-[#0F1D3A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Calendar className="w-4 h-4 text-[#6E1423]" />
              <span>مصفوفة المخزون الليلي</span>
            </button>
            <button
              type="button"
              data-testid="open-new-contract-modal-btn"
              onClick={() => openNewContractModal()}
              className="px-3.5 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#C9A84C]" />
              <span>إنشاء عقد توريد جديد</span>
            </button>
          </div>
        </div>

        {/* Enterprise Personalized Workspace Toolbar for Contracts */}
        <EnterpriseWorkspaceToolbar
          module="CONTRACTS"
          tableId="contracts_main_table"
          schema={CONTRACTS_TABLE_SCHEMA}
          columns={contractsWorkspace.columns}
          savedViews={contractsWorkspace.savedViews}
          systemPresets={CONTRACTS_SYSTEM_PRESETS}
          activeViewId={contractsWorkspace.activeViewId}
          onSelectSystemPreset={(preset) => {
            contractsWorkspace.setActiveViewId(preset.id);
            const fp = preset.filterParams || {};
            setStatusFilter(fp.statusFilter ?? 'ALL');
            setUpcomingOnly(Boolean(fp.upcomingOnly));
          }}
          onSelectSavedView={(view) => {
            contractsWorkspace.setActiveViewId(view.id);
            const fp = view.filterParams || {};
            setStatusFilter(fp.statusFilter ?? 'ALL');
            setUpcomingOnly(Boolean(fp.upcomingOnly));
            setHotelFilter(fp.hotelFilter ?? 'ALL');
            setSupplierFilter(fp.supplierFilter ?? 'ALL');
            setCurrencyFilter(fp.currencyFilter ?? 'ALL');
            if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
            if (view.viewMode) contractsWorkspace.setViewMode(view.viewMode);
          }}
          onSaveNewView={(name, isDefault) => {
            contractsWorkspace.createOrUpdateSavedView({
              name,
              isDefault,
              searchQuery,
              filterParams: {
                statusFilter,
                upcomingOnly,
                hotelFilter,
                supplierFilter,
                currencyFilter,
              },
            });
          }}
          onUpdateActiveView={(viewId) => {
            const existing = contractsWorkspace.savedViews.find((v) => v.id === viewId);
            if (!existing) return;
            contractsWorkspace.createOrUpdateSavedView({
              id: existing.id,
              name: existing.name,
              isDefault: existing.isDefault,
              searchQuery,
              filterParams: {
                statusFilter,
                upcomingOnly,
                hotelFilter,
                supplierFilter,
                currencyFilter,
              },
            });
          }}
          onRenameView={contractsWorkspace.renameSavedView}
          onDuplicateView={contractsWorkspace.duplicateSavedView}
          onDeleteView={contractsWorkspace.deleteSavedView}
          onToggleDefaultView={contractsWorkspace.toggleDefaultSavedView}
          onToggleColumnVisibility={contractsWorkspace.toggleColumnVisibility}
          onMoveColumnOrder={contractsWorkspace.moveColumnOrder}
          onSetColumnWidth={contractsWorkspace.setColumnWidth}
          onResetColumns={contractsWorkspace.resetColumnsToDefault}
          onResetWorkspace={() => {
            contractsWorkspace.resetEntireModuleWorkspace();
            setHotelFilter('ALL');
            setSupplierFilter('ALL');
            setCurrencyFilter('ALL');
            setStatusFilter('ALL');
            setUpcomingOnly(false);
            setSearchQuery('');
          }}
          viewMode={contractListViewMode}
          onViewModeChange={setContractListViewMode}
          showViewModeToggle={true}
          totalCount={snapshot.contracts.length}
          filteredCount={filteredContracts.length}
          activeFilterChips={[
            ...(searchQuery.trim()
              ? [
                  {
                    id: 'search',
                    labelAr: 'بحث',
                    valueAr: searchQuery,
                    onRemove: () => setSearchQuery(''),
                  },
                ]
              : []),
            ...(statusFilter !== 'ALL'
              ? [
                  {
                    id: 'status',
                    labelAr: 'الحالة',
                    valueAr: getContractStatusBadgeMeta(statusFilter).labelAr,
                    onRemove: () => setStatusFilter('ALL'),
                  },
                ]
              : []),
            ...(upcomingOnly
              ? [
                  {
                    id: 'upcoming',
                    labelAr: 'الفترة',
                    valueAr: 'عقود قادمة',
                    onRemove: () => setUpcomingOnly(false),
                  },
                ]
              : []),
            ...(currencyFilter !== 'ALL'
              ? [
                  {
                    id: 'currency',
                    labelAr: 'العملة',
                    valueAr: currencyFilter,
                    onRemove: () => setCurrencyFilter('ALL'),
                  },
                ]
              : []),
          ]}
          onClearAllFilters={() => {
            setHotelFilter('ALL');
            setSupplierFilter('ALL');
            setCurrencyFilter('ALL');
            setStatusFilter('ALL');
            setUpcomingOnly(false);
            setSearchQuery('');
            contractsWorkspace.setActiveViewId('ALL');
          }}
        />

        {/* Search, Multi-Criteria Filters & View Mode Toggle */}
        <EnterpriseFilterBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="ابحث برقم العقد، اسم الفندق، أو اسم المورد..."
          searchTestId="contracts-search-input"
          activeFiltersCount={
            (hotelFilter !== 'ALL' ? 1 : 0) +
            (supplierFilter !== 'ALL' ? 1 : 0) +
            (currencyFilter !== 'ALL' ? 1 : 0) +
            (statusFilter !== 'ALL' ? 1 : 0) +
            (upcomingOnly ? 1 : 0)
          }
          onResetFilters={() => {
            setHotelFilter('ALL');
            setSupplierFilter('ALL');
            setCurrencyFilter('ALL');
            setStatusFilter('ALL');
            setUpcomingOnly(false);
            setSearchQuery('');
            contractsWorkspace.setActiveViewId('ALL');
          }}
          testId="contracts-enterprise-filter-bar"
          primaryFilters={
            <div className="flex flex-wrap items-center gap-2">
              <div
                data-testid="contracts-view-mode-switcher"
                className="inline-flex items-center gap-1 p-1 bg-[#F1EFEA] rounded-lg border border-[#E2E0D8] text-xs"
              >
                <button
                  type="button"
                  data-testid="contracts-view-table"
                  onClick={() => setContractListViewMode('SMART_TABLE')}
                  className={`px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    contractListViewMode === 'SMART_TABLE'
                      ? 'bg-[#0F1D3A] text-white'
                      : 'text-slate-600 hover:text-[#0F1D3A]'
                  }`}
                >
                  <TableIcon className="w-3.5 h-3.5" />
                  <span>جدول ذكي</span>
                </button>
                <button
                  type="button"
                  data-testid="contracts-view-cards"
                  onClick={() => setContractListViewMode('CARDS')}
                  className={`px-2.5 py-1 rounded-md font-semibold inline-flex items-center gap-1 cursor-pointer ${
                    contractListViewMode === 'CARDS'
                      ? 'bg-[#0F1D3A] text-white'
                      : 'text-slate-600 hover:text-[#0F1D3A]'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  <span>بطاقات مدمجة</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F1EFEA] rounded-lg border border-[#E2E0D8]">
                {(
                  [
                    { id: 'ALL', label: 'الكل' },
                    { id: 'ACTIVE', label: 'النشطة' },
                    { id: 'SUSPENDED', label: 'المعلقة' },
                    { id: 'EXPIRED', label: 'المنتهية' },
                    { id: 'DRAFT', label: 'المسودات' },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    data-testid={`contracts-filter-status-${st.id.toLowerCase()}`}
                    onClick={() => {
                      setStatusFilter(st.id);
                      setUpcomingOnly(false);
                    }}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                      statusFilter === st.id && !upcomingOnly
                        ? 'bg-[#0F1D3A] text-white'
                        : 'text-slate-600 hover:text-[#0F1D3A]'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>

              <select
                data-testid="contracts-filter-hotel"
                value={hotelFilter}
                onChange={(e) => setHotelFilter(e.target.value)}
                className="rounded-lg border border-[#E2E0D8] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">كل الفنادق ({snapshot.hotels.length})</option>
                {snapshot.hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.nameAr}
                  </option>
                ))}
              </select>
              <select
                data-testid="contracts-filter-supplier"
                value={supplierFilter}
                onChange={(e) => setSupplierFilter(e.target.value)}
                className="rounded-lg border border-[#E2E0D8] bg-white px-2.5 py-1.5 text-xs"
              >
                <option value="ALL">كل الموردين ({snapshot.suppliers.length})</option>
                {snapshot.suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.tradeName}
                  </option>
                ))}
              </select>
              <select
                data-testid="contracts-filter-currency"
                value={currencyFilter}
                onChange={(e) => setCurrencyFilter(e.target.value as 'ALL' | CurrencyCode)}
                className="rounded-lg border border-[#E2E0D8] bg-white px-2.5 py-1.5 text-xs font-mono"
              >
                <option value="ALL">كل العملات (SAR / MAD)</option>
                <option value="SAR">SAR — ريال سعودي</option>
                <option value="MAD">MAD — درهم مغربي</option>
              </select>
            </div>
          }
        />

        {/* Full-Width Customizable Smart Table for Contracts when SMART_TABLE is active */}
        {contractListViewMode === 'SMART_TABLE' && filteredContracts.length > 0 && (
          <div
            data-testid="contracts-smart-table"
            className="bg-white rounded-xl border border-[#E2E0D8] overflow-hidden shadow-xs"
          >
            <div className="px-4 py-2.5 bg-[#FAF8F5] border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#0F1D3A]">
                الجدول التشغيلي لعقود التوريد الفندقي ({filteredContracts.length} عقد) — انقر على أي عقد لعرض المخصصات والمواسم أدناه
              </span>
              <button
                type="button"
                onClick={() => setShowArchivedContracts((v) => !v)}
                className="px-2.5 py-0.5 rounded border border-slate-300 bg-white text-[11px] font-bold text-slate-700 cursor-pointer"
              >
                {showArchivedContracts ? 'إخفاء العقود المؤرشفة' : 'إظهار العقود المؤرشفة'}
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs" data-testid="contracts-customizable-table">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    {contractsWorkspace.orderedVisibleColumns.map(({ pref, schema }) => (
                      <th
                        key={pref.columnKey}
                        data-testid={`contract-th-${pref.columnKey}`}
                        style={{
                          width: pref.widthPx ? `${pref.widthPx}px` : undefined,
                          minWidth: pref.widthPx ? `${pref.widthPx}px` : undefined,
                        }}
                        className={`${density.tableCellPad} whitespace-nowrap`}
                      >
                        {schema.labelAr}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8]">
                  {filteredContracts.map((contract) => {
                    const hotel = snapshot.hotels.find((h) => h.id === contract.hotelId);
                    const supplier = snapshot.suppliers.find((s) => s.id === contract.supplierId);
                    const isSelected = activeContractForDetail?.id === contract.id;
                    const totalRooms = contract.allocations.reduce(
                      (s, a) => s + a.contractedRoomsCount,
                      0
                    );
                    const badge = getContractStatusBadgeMeta(contract.status);
                    return (
                      <tr
                        key={contract.id}
                        data-testid={`contract-table-row-${contract.id}`}
                        onClick={() => onSelectContract(contract.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-amber-50/90 font-semibold' : 'hover:bg-slate-50'
                        }`}
                      >
                        {contractsWorkspace.orderedVisibleColumns.map(({ pref }) => {
                          const widthStyle = {
                            width: pref.widthPx ? `${pref.widthPx}px` : undefined,
                            minWidth: pref.widthPx ? `${pref.widthPx}px` : undefined,
                          };
                          switch (pref.columnKey) {
                            case 'contractNumber':
                              return (
                                <td
                                  key={pref.columnKey}
                                  style={widthStyle}
                                  className={`${density.tableCellPad} font-mono font-bold text-[#6E1423]`}
                                >
                                  {contract.contractNumber}
                                </td>
                              );
                            case 'hotelAndSupplier':
                              return (
                                <td key={pref.columnKey} style={widthStyle} className={density.tableCellPad}>
                                  <div className="font-bold text-[#0F1D3A] truncate max-w-[220px]">
                                    {hotel?.nameAr}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate max-w-[220px]">
                                    {supplier?.tradeName}
                                  </div>
                                </td>
                              );
                            case 'validityPeriod':
                              return (
                                <td
                                  key={pref.columnKey}
                                  style={widthStyle}
                                  className={`${density.tableCellPad} font-mono text-[11px] tabular-nums whitespace-nowrap`}
                                >
                                  {formatDate(contract.startDate)} — {formatDate(contract.endDate)}
                                </td>
                              );
                            case 'roomsAndSeasons':
                              return (
                                <td
                                  key={pref.columnKey}
                                  style={widthStyle}
                                  className={`${density.tableCellPad} font-mono font-bold text-[#0F1D3A] tabular-nums`}
                                >
                                  {totalRooms} غرفة/ليلة
                                  {contract.seasonalRates.length > 0 && (
                                    <span className="block text-[10px] font-sans text-slate-500">
                                      {contract.seasonalRates.length} تسعيرات موسمية
                                    </span>
                                  )}
                                </td>
                              );
                            case 'paymentAndCancelTerms':
                              return (
                                <td
                                  key={pref.columnKey}
                                  style={widthStyle}
                                  className={`${density.tableCellPad} text-[11px] text-slate-600`}
                                >
                                  <div className="truncate max-w-[220px]">{contract.paymentTerms}</div>
                                  <div className="truncate max-w-[220px] text-slate-400">
                                    {contract.cancellationPolicy}
                                  </div>
                                </td>
                              );
                            case 'statusAndCurrency':
                              return (
                                <td key={pref.columnKey} style={widthStyle} className={density.tableCellPad}>
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${badge.badgeClass}`}
                                  >
                                    {badge.labelAr} · {contract.currency}
                                  </span>
                                </td>
                              );
                            case 'actions':
                              return (
                                <td
                                  key={pref.columnKey}
                                  style={widthStyle}
                                  className={density.tableCellPad}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEditContractModal(contract)}
                                      className="px-2 py-1 rounded bg-[#0F1D3A] text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      تعديل
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setInvHotelId('ALL');
                                        setInvContractId(contract.id);
                                        setInvRoomTypeId('ALL');
                                        onNavigate('INVENTORY', contract.id);
                                      }}
                                      className="px-2 py-1 rounded bg-[#FAF8F5] border border-slate-300 text-[#6E1423] text-[11px] font-bold cursor-pointer"
                                    >
                                      المخزون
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
          </div>
        )}

        {/* Main Workspace Grid: Contract List + Contract Details */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Contracts List Pane (shown when CARDS mode or empty state) */}
          <div className={contractListViewMode === 'SMART_TABLE' && filteredContracts.length > 0 ? 'hidden' : 'lg:col-span-5'}>
            {filteredContracts.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="لا توجد عقود توريد مطابقة"
                description="لم يتم العثور على أي عقد يطابق معايير البحث أو التصفية الحالية. يمكنك تعديل البحث أو إنشاء عقد جديد."
                actionLabel="إبرام عقد جديد"
                onAction={() => openNewContractModal()}
              />
            ) : (
              <div className="space-y-2.5">
                {filteredContracts.map((contract) => {
                  const hotel = snapshot.hotels.find((h) => h.id === contract.hotelId);
                  const supplier = snapshot.suppliers.find((s) => s.id === contract.supplierId);
                  const isSelected = activeContractForDetail?.id === contract.id;
                  const totalRooms = contract.allocations.reduce((s, a) => s + a.contractedRoomsCount, 0);
                  const badge = getContractStatusBadgeMeta(contract.status);

                  return (
                    <button
                      key={contract.id}
                      type="button"
                      data-testid={`contract-card-${contract.id}`}
                      onClick={() => onSelectContract(contract.id)}
                      className={`w-full text-right ${density.listCardPadding} rounded-xl border transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-white border-[#0F1D3A] ring-1 ring-[#0F1D3A] shadow-xs'
                          : 'bg-white border-[#E2E0D8] hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono text-xs font-bold text-[#6E1423]">{contract.contractNumber}</span>
                          {contract.dataSource === 'PRODUCTION' ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                              تشغيلي حقيقي
                            </span>
                          ) : (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                              نموذجي أولي
                            </span>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${badge.badgeClass}`}>
                          {badge.labelAr} · {contract.currency}
                        </span>
                      </div>
                      <h3 className="text-sm font-bold text-[#0F1D3A] mt-1.5">{hotel?.nameAr}</h3>
                      <p className="text-xs text-slate-600 mt-0.5">المورد: {supplier?.tradeName}</p>
                      <div className="mt-2 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                        <span>
                          من {formatDate(contract.startDate)} إلى {formatDate(contract.endDate)}
                        </span>
                        <span className="font-semibold text-[#0F1D3A]">
                          {totalRooms} غرفة/ليلة
                          {contract.seasonalRates.length > 0 ? ` · ${contract.seasonalRates.length} مواسم` : ''}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Contract Detail Workspace (3 Specialized Tabs + All View with State Preservation) */}
          <div className={`${contractListViewMode === 'SMART_TABLE' && filteredContracts.length > 0 ? 'lg:col-span-12' : 'lg:col-span-7'} bg-white rounded-xl border border-[#E2E0D8] ${density.cardPad} space-y-4`}>
            {activeContractForDetail ? (
              <>
                {(() => {
                  const statusMeta = getContractStatusBadgeMeta(activeContractForDetail.status);
                  return (
                    <div className="space-y-3 border-b border-[#E2E0D8] pb-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                          <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold text-[#6E1423]">
                            <span>{activeContractForDetail.contractNumber}</span>
                            <span>·</span>
                            <span>{activeContractForDetail.currency}</span>
                            <span>·</span>
                            <span className={`px-2 py-0.5 rounded border text-[11px] font-sans ${statusMeta.badgeClass}`}>
                              {statusMeta.labelAr}
                            </span>
                            <span className="text-[11px] text-slate-500">v{activeContractForDetail.version ?? 1}</span>
                          </div>
                          <div className="mt-1">
                            <button
                              type="button"
                              onClick={() => onNavigate('HOTELS', activeContractForDetail.hotelId)}
                              className="text-base font-bold text-[#0F1D3A] hover:text-[#6E1423] hover:underline inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title="فتح ملف الفندق والمخزون"
                            >
                              <span>{activeContractHotel?.nameAr}</span>
                              <ArrowUpRight className="w-4 h-4 text-slate-400" />
                            </button>
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                            <span>المورد المتعاقد:</span>
                            <button
                              type="button"
                              onClick={() => onNavigate('SUPPLIERS', activeContractForDetail.supplierId)}
                              className="font-bold text-[#0F1D3A] hover:text-[#6E1423] hover:underline inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                              title="فتح ملف المورد"
                            >
                              <span>{activeContractSupplier?.tradeName}</span>
                              <ArrowUpRight className="w-3 h-3 text-slate-400" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate('FINANCE', activeContractForDetail.supplierId)}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-[#FAF8F5] hover:bg-slate-200 border border-[#E2E0D8] text-slate-700 font-semibold cursor-pointer"
                              title="كشف حساب المورد والمدفوعات"
                            >
                              كشف الحساب
                            </button>
                            <span>·</span>
                            <span>السريان:</span>
                            <span className="font-mono font-semibold text-[#0F1D3A]">
                              {formatDate(activeContractForDetail.startDate)} — {formatDate(activeContractForDetail.endDate)}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {onQuickAction && (
                            <button
                              type="button"
                              data-testid="contract-create-reservation-btn"
                              disabled={activeContractForDetail.status !== 'ACTIVE'}
                              onClick={() =>
                                onQuickAction({
                                  type: 'CREATE_RESERVATION',
                                  contractId: activeContractForDetail.id,
                                })
                              }
                              title={
                                activeContractForDetail.status !== 'ACTIVE'
                                  ? 'يجب أن يكون العقد نشطاً (ACTIVE) لإنشاء حجز جديد منه'
                                  : 'إنشاء حجز جديد من هذا العقد'
                              }
                              className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>حجز جديد</span>
                            </button>
                          )}
                          <button
                            type="button"
                            data-testid="edit-contract-btn"
                            onClick={() => openEditContractModal(activeContractForDetail)}
                            className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-[#C9A84C]" />
                            <span>تعديل العقد والمواسم</span>
                          </button>
                          <button
                            type="button"
                            data-testid="contract-inspect-inventory-btn"
                            onClick={() => {
                              setInvHotelId('ALL');
                              setInvContractId(activeContractForDetail.id);
                              setInvRoomTypeId('ALL');
                              onNavigate('INVENTORY', activeContractForDetail.id);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                            <span>المخزون الليلي</span>
                          </button>
                        </div>
                      </div>

                      {/* Lifecycle & Multi-Supplier Comparison Action Strip */}
                      <div
                        data-testid="contract-lifecycle-actions"
                        className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 text-xs"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-[11px] font-semibold text-slate-500 ml-1">دورة حياة العقد:</span>
                          {activeContractForDetail.status !== 'ACTIVE' && (
                            <button
                              type="button"
                              data-testid="contract-activate-btn"
                              onClick={() => {
                                setLifecycleError(null);
                                setLifecycleReason('');
                                setLifecycleModalTarget({ contract: activeContractForDetail, targetStatus: 'ACTIVE' });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#0D684E] border border-emerald-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <PlayCircle className="w-3.5 h-3.5" />
                              <span>تفعيل العقد</span>
                            </button>
                          )}
                          {activeContractForDetail.status === 'ACTIVE' && (
                            <button
                              type="button"
                              data-testid="contract-suspend-btn"
                              onClick={() => {
                                setLifecycleError(null);
                                setLifecycleReason('');
                                setLifecycleModalTarget({ contract: activeContractForDetail, targetStatus: 'SUSPENDED' });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                              <span>تعليق مؤقت</span>
                            </button>
                          )}
                          {activeContractForDetail.status !== 'EXPIRED' && (
                            <button
                              type="button"
                              data-testid="contract-archive-btn"
                              onClick={() => {
                                setLifecycleError(null);
                                setLifecycleReason('');
                                setLifecycleModalTarget({ contract: activeContractForDetail, targetStatus: 'EXPIRED' });
                              }}
                              className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Archive className="w-3.5 h-3.5" />
                              <span>إنهاء / أرشفة العقد</span>
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          data-testid="open-hotel-comparison-btn"
                          onClick={() => setComparisonHotelId(activeContractForDetail.hotelId)}
                          className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 text-[#0F1D3A] border border-[#E2E0D8] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <GitCompare className="w-3.5 h-3.5 text-[#6E1423]" />
                          <span>مقارنة عقود موردي الفندق ({activeHotelContractsCount})</span>
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* 3 Organized Contract Details Tabs + Comprehensive View */}
                <div
                  data-testid="contract-detail-tabs"
                  className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#FAF8F5] border border-[#E2E0D8] text-xs"
                >
                  <button
                    type="button"
                    data-testid="contract-tab-allocations"
                    onClick={() => setContractDetailTab('ALLOCATIONS')}
                    className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      contractDetailTab === 'ALLOCATIONS'
                        ? 'bg-[#0F1D3A] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <BedDouble className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>1. الغرف والحصص والمواسم ({activeContractForDetail.allocations.length})</span>
                  </button>
                  <button
                    type="button"
                    data-testid="contract-tab-terms"
                    onClick={() => setContractDetailTab('TERMS')}
                    className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      contractDetailTab === 'TERMS'
                        ? 'bg-[#0F1D3A] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>
                      2. الشروط وقيود التواريخ ({activeContractForDetail.dateRules.length + activeContractForDetail.blackoutDates.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="contract-tab-history"
                    onClick={() => setContractDetailTab('HISTORY')}
                    className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      contractDetailTab === 'HISTORY'
                        ? 'bg-[#0F1D3A] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <History className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>
                      3. السجل التاريخي والتعديلات ({activeContractLedgerEntries.length + activeContractAuditLogs.length})
                    </span>
                  </button>
                  <button
                    type="button"
                    data-testid="contract-tab-attachments"
                    onClick={() => setContractDetailTab('ATTACHMENTS')}
                    className={`px-3 py-1.5 rounded-lg font-bold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                      contractDetailTab === 'ATTACHMENTS'
                        ? 'bg-[#0F1D3A] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>4. الوثائق والمرفقات</span>
                  </button>
                  <button
                    type="button"
                    data-testid="contract-tab-all"
                    onClick={() => setContractDetailTab('ALL')}
                    className={`mr-auto px-2.5 py-1.5 rounded-lg font-semibold text-[11px] cursor-pointer transition-colors ${
                      contractDetailTab === 'ALL'
                        ? 'bg-[#6E1423] text-white'
                        : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    عرض شامل
                  </button>
                </div>

                {/* TAB 1: ROOMS, ALLOCATIONS, QUOTA SUMMARY & SEASONAL RATES */}
                <div
                  data-testid="contract-panel-allocations"
                  className={
                    contractDetailTab === 'ALLOCATIONS' || contractDetailTab === 'ALL'
                      ? 'space-y-4'
                      : 'hidden'
                  }
                >
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <h4 className="text-xs font-bold text-[#0F1D3A]">
                        مخصصات الغرف المتعاقد عليها وأسعار الشراء ({activeContractForDetail.allocations.length} فئات)
                      </h4>
                      <input
                        type="text"
                        data-testid="contract-room-filter-input"
                        value={contractRoomFilterDraft}
                        onChange={(e) => setContractRoomFilterDraft(e.target.value)}
                        placeholder="تصفية سريعة لفئة الغرفة أو الوجبات..."
                        className="rounded-lg border border-[#E2E0D8] px-3 py-1 text-xs bg-white w-56"
                      />
                    </div>
                    <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl">
                      <table className="w-full text-right text-xs">
                        <thead className="bg-[#FAF8F5] text-slate-700 border-b border-[#E2E0D8]">
                          <tr>
                            <th className={density.tableCellPad}>نوع الغرفة</th>
                            <th className={density.tableCellPad}>العدد</th>
                            <th className={density.tableCellPad}>الأسبوعي</th>
                            <th className={density.tableCellPad}>نهاية الأسبوع</th>
                            <th className={density.tableCellPad}>أدنى إقامة / Release</th>
                            <th className={density.tableCellPad}>الوجبات</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E0D8]">
                          {filteredContractAllocations.map((alloc) => (
                            <tr key={alloc.id}>
                              <td className={`${density.tableCellPad} font-semibold text-[#0F1D3A]`}>
                                <div>{alloc.roomTypeNameAr}</div>
                                <div className="text-[10px] text-slate-500">{alloc.occupancy} أفراد</div>
                              </td>
                              <td className={`${density.tableCellPad} font-mono font-bold text-[#6E1423] tabular-nums`}>
                                {alloc.contractedRoomsCount} غرف / ليلة
                              </td>
                              <td className={`${density.tableCellPad} font-mono tabular-nums`}>
                                {formatMoney(alloc.baseBuyRatePerNight, activeContractForDetail.currency)}
                              </td>
                              <td className={`${density.tableCellPad} font-mono tabular-nums`}>
                                {formatMoney(alloc.weekendBuyRatePerNight, activeContractForDetail.currency)}
                              </td>
                              <td className={`${density.tableCellPad} font-mono text-[11px] text-slate-700 tabular-nums`}>
                                {alloc.minStayNights} ليلة · {alloc.releaseDaysBeforeArrival} يوم
                              </td>
                              <td className={`${density.tableCellPad} text-slate-600`}>{alloc.mealPlan}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Contract Quota & Inventory Summary across entire validity */}
                  {activeContractInventorySummary && (
                    <div
                      data-testid="contract-quota-summary-card"
                      className="p-3.5 rounded-xl bg-[#FAF8F5] border border-[#E2E0D8] space-y-3 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-bold text-[#0F1D3A]">
                          ملخص حصص العقد والمخزون عبر كامل المدة ({activeContractInventorySummary.totalNightsInContract} ليالٍ)
                        </h4>
                        <span
                          data-testid="contract-onrequest-non-deduction-badge"
                          className="px-2 py-0.5 rounded bg-white border border-[#E2E0D8] text-[11px] font-semibold text-slate-700"
                        >
                          حجوزات عند الطلب (On-Request) لنفس الفندق: {activeContractInventorySummary.linkedOnRequestReservationsCount} (لا تخصم من العقد)
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                        <EnterpriseKpiCard
                          label="المتعاقد (غرفة×ليلة)"
                          value={activeContractInventorySummary.totalContractedRoomNights}
                          tone="navy"
                          compact
                        />
                        <EnterpriseKpiCard
                          label="المؤكد"
                          value={activeContractInventorySummary.totalConfirmedRoomNights}
                          tone="burgundy"
                          compact
                        />
                        <EnterpriseKpiCard
                          label="المؤقت"
                          value={activeContractInventorySummary.totalTentativeRoomNights}
                          tone="amber"
                          compact
                        />
                        <EnterpriseKpiCard
                          label="الموقوف / المحرر"
                          value={`${activeContractInventorySummary.totalBlockedRoomNights} / ${activeContractInventorySummary.totalReleasedRoomNights}`}
                          tone="slate"
                          compact
                        />
                        <EnterpriseKpiCard
                          label="المتاح الفعلي"
                          value={activeContractInventorySummary.totalAvailableRoomNights}
                          tone="emerald"
                          compact
                        />
                      </div>

                      <div className="overflow-x-auto bg-white rounded-lg border border-[#E2E0D8]">
                        <table className="w-full text-right text-[11px]">
                          <thead className="bg-slate-50 text-slate-600 border-b border-[#E2E0D8]">
                            <tr>
                              <th className="px-2.5 py-1.5">الفئة</th>
                              <th className="px-2.5 py-1.5">الحصة اليومية</th>
                              <th className="px-2.5 py-1.5">المؤكد</th>
                              <th className="px-2.5 py-1.5">المؤقت</th>
                              <th className="px-2.5 py-1.5">المتاح</th>
                              <th className="px-2.5 py-1.5">أدنى متاح بليلة</th>
                              <th className="px-2.5 py-1.5">حجوزات مرتبطة</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E0D8] font-mono">
                            {activeContractInventorySummary.roomTypeSummaries.map((rs) => (
                              <tr key={rs.roomTypeId}>
                                <td className="px-2.5 py-1.5 font-sans font-semibold text-[#0F1D3A]">{rs.roomTypeNameAr}</td>
                                <td className="px-2.5 py-1.5">{rs.contractedRoomsCount}</td>
                                <td className="px-2.5 py-1.5 text-[#6E1423]">{rs.confirmedRoomNights}</td>
                                <td className="px-2.5 py-1.5 text-amber-700">{rs.tentativeRoomNights}</td>
                                <td className="px-2.5 py-1.5 text-[#0D684E] font-bold">{rs.availableRoomNights}</td>
                                <td className="px-2.5 py-1.5">{rs.minAvailableNight} غرف</td>
                                <td className="px-2.5 py-1.5">{rs.linkedReservationsCount}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Seasonal Rates Table */}
                  <div data-testid="contract-seasonal-rates-section">
                    <h4 className="text-xs font-bold text-[#0F1D3A] mb-2 flex items-center gap-1.5">
                      <Tag className="w-3.5 h-3.5 text-[#C9A84C]" />
                      <span>الأسعار الموسمية المجدولة ({activeContractForDetail.seasonalRates.length})</span>
                    </h4>
                    {activeContractForDetail.seasonalRates.length > 0 ? (
                      <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl">
                        <table className="w-full text-right text-xs" data-testid="contract-seasonal-rates-table">
                          <thead className="bg-[#FAF8F5] text-slate-700 border-b border-[#E2E0D8]">
                            <tr>
                              <th className={density.tableCellPad}>الموسم</th>
                              <th className={density.tableCellPad}>نوع الغرفة</th>
                              <th className={density.tableCellPad}>الفترة</th>
                              <th className={density.tableCellPad}>الأسبوعي</th>
                              <th className={density.tableCellPad}>نهاية الأسبوع</th>
                              <th className={density.tableCellPad}>الوجبات / الضريبة</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E2E0D8]">
                            {activeContractForDetail.seasonalRates.map((sr) => {
                              const rt = activeContractForDetail.allocations.find(
                                (a) => a.roomTypeId === sr.roomTypeId
                              );
                              return (
                                <tr key={sr.id}>
                                  <td className={`${density.tableCellPad} font-bold text-[#0F1D3A]`}>{sr.seasonName}</td>
                                  <td className={density.tableCellPad}>{rt?.roomTypeNameAr ?? sr.roomTypeId}</td>
                                  <td className={`${density.tableCellPad} font-mono text-[11px]`}>
                                    {formatDate(sr.startDate)} → {formatDate(sr.endDate)}
                                  </td>
                                  <td className={`${density.tableCellPad} font-mono font-bold text-[#6E1423]`}>
                                    {formatMoney(sr.weekdayRate, activeContractForDetail.currency)}
                                  </td>
                                  <td className={`${density.tableCellPad} font-mono font-bold text-[#0F1D3A]`}>
                                    {formatMoney(sr.weekendRate, activeContractForDetail.currency)}
                                  </td>
                                  <td className={density.tableCellPad}>
                                    {sr.mealPlan} · {sr.taxPercent}%
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-slate-50 border border-[#E2E0D8] text-xs text-slate-500">
                        لا توجد أسعار موسمية مضافة؛ تطبق أسعار التخصيص الأساسية طوال فترة العقد.
                      </div>
                    )}
                  </div>

                  <CollapsibleSection
                    title={`الحجوزات المخصومة من هذا العقد (${activeContractReservations.length})`}
                    summary="قائمة الحجوزات الفعلية المرتبطة بحصص هذا العقد مع إمكانية الانتقال المباشر لتفاصيل كل حجز"
                    defaultOpen={activeContractReservations.length > 0 && activeContractReservations.length <= 4}
                    testId="contract-linked-reservations-collapsible"
                  >
                    <div className="space-y-1.5">
                      {activeContractReservations.length > 0 ? (
                        activeContractReservations.map((r) => (
                          <div
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8] text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#0F1D3A]">{r.reservationNumber}</span>
                              <span className="mx-2">·</span>
                              <span className="font-semibold">{r.leadGuestName}</span>
                              <span className="mx-2">·</span>
                              <span className="text-slate-600 tabular-nums">
                                {formatDate(r.checkIn)} إلى {formatDate(r.checkOut)} ({r.nightsCount} ليالٍ · {r.totalRoomsCount} غرف)
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => onNavigate('RESERVATIONS', r.id)}
                              className="text-[#6E1423] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <span>عرض الحجز</span>
                              <ArrowUpRight className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))
                      ) : (
                        <div className="p-3 rounded-lg bg-slate-50 border border-[#E2E0D8] text-xs text-slate-500">
                          لا توجد حجوزات مخصومة من هذا العقد حالياً.
                        </div>
                      )}
                    </div>
                  </CollapsibleSection>
                </div>

                {/* TAB 2: TERMS, DATE RULES & BLACKOUT DATES */}
                <div
                  data-testid="contract-panel-terms"
                  className={
                    contractDetailTab === 'TERMS' || contractDetailTab === 'ALL'
                      ? 'space-y-4'
                      : 'hidden'
                  }
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF8F5] p-4 rounded-xl border border-slate-200 text-xs">
                    <div>
                      <span className="text-slate-500 block">فترة سريان العقد</span>
                      <span className="font-bold text-[#0F1D3A] font-mono tabular-nums mt-0.5 block">
                        {formatDate(activeContractForDetail.startDate)} — {formatDate(activeContractForDetail.endDate)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">شروط الدفع</span>
                      <span className="font-semibold text-[#0F1D3A] mt-0.5 block">
                        {activeContractForDetail.paymentTerms}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">سياسة الإلغاء والاسترجاع</span>
                      <span className="font-semibold text-[#0F1D3A] mt-0.5 block">
                        {activeContractForDetail.cancellationPolicy}
                      </span>
                    </div>
                  </div>

                  {/* COMMAND 30: Structured Cancellation & No-Show Policy Details Card */}
                  <div
                    data-testid="contract-structured-cancellation-card"
                    className="p-3.5 rounded-xl border border-indigo-200 bg-indigo-50/40 text-xs space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-indigo-700" />
                        <span>قواعد الإلغاء، عدم الحضور (No-Show)، وفصل غرامة العميل عن التزام المورد</span>
                      </div>
                      <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold text-[11px]">
                        {activeContractForDetail.structuredCancellationPolicy ? 'سياسة مهيكلة موثقة' : 'تخضع للمراجعة اليدوية'}
                      </span>
                    </div>
                    {activeContractForDetail.structuredCancellationPolicy ? (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <div className="text-[11px] text-slate-500">مهلة الإلغاء المجاني</div>
                          <div className="font-bold text-emerald-800 mt-0.5">
                            {activeContractForDetail.structuredCancellationPolicy.freeCancellationDaysBeforeArrival !== null
                              ? `حتى ${activeContractForDetail.structuredCancellationPolicy.freeCancellationDaysBeforeArrival} أيام قبل الوصول (${activeContractForDetail.structuredCancellationPolicy.cutoffTimeLocal || '14:00'})`
                              : 'غير قابل للاسترداد (بدون فترة مجانية)'}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <div className="text-[11px] text-slate-500">غرامة الإلغاء المتأخر (بعد المهلة)</div>
                          <div className="font-bold text-rose-800 mt-0.5">
                            العميل: {activeContractForDetail.structuredCancellationPolicy.afterDeadlineCustomerPenalty.descriptionAr}
                          </div>
                          <div className="text-[11px] text-amber-800 mt-0.5">
                            المورد:{' '}
                            {(
                              activeContractForDetail.structuredCancellationPolicy.afterDeadlineSupplierPenalty ??
                              activeContractForDetail.structuredCancellationPolicy.afterDeadlineCustomerPenalty
                            ).descriptionAr}
                          </div>
                        </div>
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <div className="text-[11px] text-slate-500">غرامة عدم الحضور (No-Show)</div>
                          <div className="font-bold text-rose-900 mt-0.5">
                            العميل: {activeContractForDetail.structuredCancellationPolicy.noShowCustomerPenalty.descriptionAr}
                          </div>
                          <div className="text-[11px] text-amber-800 mt-0.5">
                            المورد:{' '}
                            {(
                              activeContractForDetail.structuredCancellationPolicy.noShowSupplierPenalty ??
                              activeContractForDetail.structuredCancellationPolicy.noShowCustomerPenalty
                            ).descriptionAr}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="text-slate-600 text-[11px]">
                        لا توجد قواعد غرامة رقمية مهيكلة على هذا العقد؛ أي إلغاء أو عدم حضور يتطلب مراجعة وتسوية يدوية معتمدة دون اختلاق نسب افتراضية.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
                      <div className="font-bold text-[#0F1D3A]">سياسة الضرائب والرسوم البلدية</div>
                      <div className="text-slate-600">
                        الضريبة مشمولة في سعر الشراء:{' '}
                        <span className="font-bold text-[#0D684E]">
                          {activeContractForDetail.taxIncluded ? 'نعم (شامل الضريبة)' : 'لا (يضاف على الصافي)'}
                        </span>
                      </div>
                      <div className="text-slate-600 font-mono">
                        نسبة الضريبة المعتمدة: {activeContractForDetail.taxPercent}%
                      </div>
                      <div className="text-slate-600 pt-1">
                        تطبيق مهلة التحرير (Release Cutoff) تلقائياً:{' '}
                        <span className="font-bold text-[#0F1D3A]">
                          {activeContractForDetail.enforceReleaseCutoff ? 'مفعّل على الحجوزات الجديدة' : 'غير مفعل (مرن)'}
                        </span>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5">
                      <div className="font-bold text-[#0F1D3A]">شروط التثبيت، التحرير (Release)، والحد الأدنى للإقامة</div>
                      {activeContractForDetail.allocations.map((alloc) => (
                        <div key={alloc.id} className="text-slate-600 flex items-center justify-between">
                          <span>{alloc.roomTypeNameAr}:</span>
                          <span className="font-mono font-semibold text-[#0F1D3A]">
                            حد أدنى {alloc.minStayNights} ليلة · Release قبل {alloc.releaseDaysBeforeArrival} أيام
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Date Rules & Blackout Dates */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                      <div className="font-bold text-[#0F1D3A]">
                        قيود التواريخ (Date Rules) ({activeContractForDetail.dateRules.length})
                      </div>
                      {activeContractForDetail.dateRules.length > 0 ? (
                        <div className="space-y-1.5">
                          {activeContractForDetail.dateRules.map((dr) => (
                            <div key={dr.id} className="p-2 rounded-lg bg-[#FAF8F5] border border-slate-200 space-y-0.5">
                              <div className="font-mono font-bold text-[#0F1D3A]">
                                {formatDate(dr.startDate)} → {formatDate(dr.endDate)}
                              </div>
                              <div className="text-slate-700">
                                حد أدنى: <b>{dr.minStayNights} ليالٍ</b>
                                {dr.closedToArrival && (
                                  <span className="mr-2 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 font-bold text-[10px]">
                                    مغلق للوصول (CTA)
                                  </span>
                                )}
                              </div>
                              {dr.notes && <div className="text-[11px] text-slate-500">{dr.notes}</div>}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-slate-500">لا توجد قيود تواريخ خاصة مضافة.</p>
                      )}
                    </div>

                    <div className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-2">
                      <div className="font-bold text-[#6E1423] flex items-center gap-1.5">
                        <Ban className="w-3.5 h-3.5" />
                        <span>فترات إيقاف البيع (Blackout Dates) ({activeContractForDetail.blackoutDates.length})</span>
                      </div>
                      {activeContractForDetail.blackoutDates.length > 0 ? (
                        <div className="space-y-1.5">
                          {activeContractForDetail.blackoutDates.map((bo) => {
                            const rt = bo.roomTypeId
                              ? activeContractForDetail.allocations.find((a) => a.roomTypeId === bo.roomTypeId)
                              : null;
                            return (
                              <div key={bo.id} className="p-2 rounded-lg bg-rose-50/70 border border-rose-200 space-y-0.5">
                                <div className="font-mono font-bold text-rose-900">
                                  {formatDate(bo.startDate)} → {formatDate(bo.endDate)} ({bo.blockedRoomsCount} غرف)
                                </div>
                                <div className="text-rose-800 font-semibold">
                                  {rt ? rt.roomTypeNameAr : 'جميع فئات الغرف'} — {bo.reason}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="text-slate-500">لا توجد فترات إيقاف بيع (Blackout) مسجلة.</p>
                      )}
                    </div>
                  </div>

                  {activeContractForDetail.statusReason && (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                      <b>آخر قرار لحالة العقد:</b> {activeContractForDetail.statusReason}
                      {activeContractForDetail.statusChangedAt && (
                        <span className="font-mono mr-2">
                          ({formatDate(activeContractForDetail.statusChangedAt)})
                        </span>
                      )}
                    </div>
                  )}

                  <div className="p-3.5 rounded-xl border border-slate-200 bg-[#FAF8F5] text-xs space-y-2">
                    <div className="font-bold text-[#0F1D3A]">الشروط التعاقدية والملاحظات التشغيلية</div>
                    <p className="text-slate-700 leading-relaxed">
                      {activeContractForDetail.contractTerms || 'عقد تخصيص غرف موثق وفق معايير IRM.'}
                    </p>
                    {activeContractForDetail.notes && (
                      <p className="text-slate-600 border-t border-slate-200 pt-2">
                        ملاحظات إضافية: {activeContractForDetail.notes}
                      </p>
                    )}
                    <div className="pt-2 border-t border-slate-200">
                      <label className="block font-semibold text-slate-600 mb-1">
                        مسودة مراجعة شروط العقد الحالية (تحفظ سياقك أثناء التنقل بين التبويبات):
                      </label>
                      <input
                        type="text"
                        data-testid="contract-terms-note-draft-input"
                        value={contractTermsNoteDraft}
                        onChange={(e) => setContractTermsNoteDraft(e.target.value)}
                        placeholder="دون ملاحظة مراجعة أو بند تفاوضي على العقد..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* TAB 3: HISTORICAL SNAPSHOT & AUDIT/LEDGER LOGS */}
                <div
                  data-testid="contract-panel-history"
                  className={
                    contractDetailTab === 'HISTORY' || contractDetailTab === 'ALL'
                      ? 'space-y-4'
                      : 'hidden'
                  }
                >
                  {activeContractForDetail.historicalSnapshot && (
                    <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 text-xs space-y-1">
                      <div className="font-bold text-[#0F1D3A]">
                        اللقطة التاريخية الموثقة عند إبرام العقد (Immutable Contract Snapshot)
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-slate-700 pt-1">
                        <div>الفندق وقت الإبرام: {activeContractForDetail.historicalSnapshot.hotelNameArAtContracting}</div>
                        <div>المورد وقت الإبرام: {activeContractForDetail.historicalSnapshot.supplierTradeNameAtContracting}</div>
                        <div className="font-mono">
                          العملة الأصلية: {activeContractForDetail.currency}
                        </div>
                      </div>
                    </div>
                  )}

                  <div>
                    <h4 className="text-xs font-bold text-[#0F1D3A] mb-2">
                      حركات المخزون والتعديلات المرتبطة بهذا العقد ({activeContractLedgerEntries.length})
                    </h4>
                    {activeContractLedgerEntries.length > 0 ? (
                      <div className="space-y-1.5 max-h-56 overflow-y-auto">
                        {activeContractLedgerEntries.map((entry) => (
                          <div
                            key={entry.id}
                            className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#0F1D3A]">ليلة {formatDate(entry.nightDate)}</span>
                              <span className="mx-1.5">·</span>
                              <span className="font-mono text-[11px] font-semibold text-[#6E1423]">{entry.movementType}</span>
                              <span className="mx-1.5">·</span>
                              <span className="text-slate-700">{entry.reason}</span>
                            </div>
                            <span
                              className={`font-mono font-bold ${
                                entry.quantityDelta >= 0 ? 'text-[#0D684E]' : 'text-[#6E1423]'
                              }`}
                            >
                              {entry.quantityDelta > 0 ? `+${entry.quantityDelta}` : entry.quantityDelta} غرف
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                        لا توجد حركات تعديل مخزنية مسجلة على هذا العقد.
                      </div>
                    )}
                  </div>

                  <div>
                    <h4 className="text-xs font-bold text-[#0F1D3A] mb-2">
                      سجل التدقيق الرقابي للعقد ({activeContractAuditLogs.length})
                    </h4>
                    {activeContractAuditLogs.length > 0 ? (
                      <div className="space-y-1.5 max-h-48 overflow-y-auto">
                        {activeContractAuditLogs.map((log) => (
                          <div
                            key={log.id}
                            className="p-2.5 rounded-lg bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs"
                          >
                            <div>
                              <span className="font-mono font-bold text-[#0F1D3A]">{log.actionType}</span>
                              <span className="mx-1.5">·</span>
                              <span className="text-slate-700">{log.reason}</span>
                            </div>
                            <span className="text-[11px] text-slate-500 font-mono">
                              {log.userName} · {formatDate(log.timestamp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-500">
                        لا توجد سجلات تدقيق إضافية على هذا العقد.
                      </div>
                    )}
                  </div>
                </div>

                {/* TAB 4: CONTRACT DOCUMENTS & ATTACHMENTS */}
                <div
                  data-testid="contract-panel-attachments"
                  className={
                    contractDetailTab === 'ATTACHMENTS' || contractDetailTab === 'ALL'
                      ? 'space-y-4'
                      : 'hidden'
                  }
                >
                  <EntityAttachmentsPanel
                    snapshot={snapshot}
                    entityType="CONTRACT"
                    entityId={activeContractForDetail.id}
                    referenceCode={activeContractForDetail.contractNumber}
                    entityDisplayName={`${activeContractForDetail.contractNumber}${activeContractHotel ? ` — ${activeContractHotel.nameAr}` : ''}`}
                    compact
                  />
                </div>

                {/* COMMAND 35: Contextual Contract Archiving */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <div className="flex items-center gap-2 text-[11px] text-slate-600">
                    <span>الأرشفة التنظيمية للعقد تحفظ كامل سجل المخزون والحجوزات التاريخية دون حذف.</span>
                    <button
                      type="button"
                      onClick={() => setShowArchivedContracts((v) => !v)}
                      data-testid="toggle-archived-contracts-btn"
                      className="underline font-bold text-[#0F1D3A] cursor-pointer"
                    >
                      {showArchivedContracts ? 'إخفاء العقود المؤرشفة بالقائمة' : 'إظهار العقود المؤرشفة بالقائمة'}
                    </button>
                  </div>
                  <RecordArchiveActionButton
                    snapshot={snapshot}
                    entityType="CONTRACT"
                    entityId={activeContractForDetail.id}
                    compact
                  />
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-xs text-slate-500">اختر عقداً لعرض تفاصيله ومخصصاته.</div>
            )}
          </div>
        </div>

        {/* FULL CONTRACT CREATE / EDIT UNIFIED MODAL */}
        <UnifiedModal
          open={showNewContractModal}
          onClose={() => {
            if (!isSubmittingContract) setShowNewContractModal(false);
          }}
          title={editingContractId ? `تعديل عقد التوريد (${newContractNumber})` : 'إبرام عقد توريد فندقي جديد'}
          subtitle={
            editingContractId
              ? 'تعديل الحصص، الأسعار الموسمية، قيود التواريخ وإيقاف البيع — التعديلات لا تغير تكلفة الحجوزات التاريخية السابقة'
              : 'تسجيل عقد توريد غرف متكامل مع الأسعار الموسمية والضرائب وقيود الإتاحة'
          }
          maxWidth="3xl"
          testId="contract-editor-modal"
          footer={
            <>
              <button
                type="button"
                disabled={isSubmittingContract}
                onClick={() => setShowNewContractModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="create-contract-form"
                data-testid="save-contract-submit-btn"
                disabled={isSubmittingContract}
                className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:bg-[#1a2f5e] transition-colors shadow-xs"
              >
                {isSubmittingContract && <Loader2 className="w-4 h-4 animate-spin text-[#C9A84C]" />}
                <span>
                  {isSubmittingContract
                    ? 'جاري حفظ العقد وتحديث المحرك...'
                    : editingContractId
                      ? 'حفظ تعديلات العقد'
                      : 'حفظ العقد وتفعيل المخزون'}
                </span>
              </button>
            </>
          }
        >
          {Object.keys(contractFieldErrors).length > 0 && (
            <div
              role="alert"
              data-testid="contract-form-error-banner"
              className="p-3 mb-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-start gap-2 text-xs"
            >
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">تعذر حفظ العقد:</span>
                <ul className="list-disc list-inside mt-1 space-y-0.5 text-[11px]">
                  {Object.values(contractFieldErrors).map((msg, i) => (
                    <li key={i}>{msg}</li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          <form id="create-contract-form" onSubmit={handleSaveContractSubmit} className="space-y-4 text-xs">
            {/* Core Identity & Parties */}
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  رقم العقد الفريد <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  data-testid="contract-number-input"
                  value={newContractNumber}
                  onChange={(e) => setNewContractNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    الفندق <span className="text-rose-500">*</span>
                  </label>
                  {!editingContractHasReservations && (
                    <button
                      type="button"
                      onClick={() => setShowQuickHotel(true)}
                      className="text-[11px] font-bold text-[#6E1423] hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>جديد</span>
                    </button>
                  )}
                </div>
                <select
                  data-testid="contract-hotel-select"
                  value={newHotelId}
                  disabled={editingContractHasReservations}
                  onChange={(e) => {
                    const nextHId = e.target.value;
                    setNewHotelId(nextHId);
                    setAllocationsDraft(buildDefaultAllocationsForHotel(nextHId));
                    setSeasonalRatesDraft([]);
                    setBlackoutDatesDraft([]);
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white disabled:bg-slate-100"
                >
                  {snapshot.hotels.map((h) => (
                    <option key={h.id} value={h.id}>
                      {h.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-semibold text-slate-700">
                    المورد <span className="text-rose-500">*</span>
                  </label>
                  {!editingContractHasReservations && (
                    <button
                      type="button"
                      onClick={() => setShowQuickSupplier(true)}
                      className="text-[11px] font-bold text-[#0D684E] hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>جديد</span>
                    </button>
                  )}
                </div>
                <select
                  data-testid="contract-supplier-select"
                  value={newSupplierId}
                  disabled={editingContractHasReservations}
                  onChange={(e) => {
                    const supId = e.target.value;
                    setNewSupplierId(supId);
                    const sup = snapshot.suppliers.find((s) => s.id === supId);
                    if (sup && !editingContractHasReservations) {
                      setNewCurrency(sup.defaultCurrency);
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white disabled:bg-slate-100"
                >
                  {snapshot.suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.tradeName} ({s.defaultCurrency})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">حالة العقد</label>
                <select
                  data-testid="contract-status-select"
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as Contract['status'])}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                >
                  <option value="ACTIVE">نشط (ACTIVE)</option>
                  <option value="DRAFT">مسودة (DRAFT)</option>
                  {editingContractId && <option value="SUSPENDED">معلّق (SUSPENDED)</option>}
                  {editingContractId && <option value="EXPIRED">منتهي / مؤرشف (EXPIRED)</option>}
                </select>
              </div>
            </div>

            {/* Dates, Currency & Tax Settings */}
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 bg-[#FAF8F5] p-3 rounded-xl border border-slate-200">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  بداية العقد <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  data-testid="contract-start-date-input"
                  value={newStartDate}
                  onChange={(e) => setNewStartDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  نهاية العقد <span className="text-rose-500">*</span>
                </label>
                <input
                  type="date"
                  required
                  data-testid="contract-end-date-input"
                  value={newEndDate}
                  onChange={(e) => setNewEndDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono bg-white"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">عملة العقد</label>
                <select
                  data-testid="contract-currency-select"
                  value={newCurrency}
                  disabled={editingContractHasReservations}
                  onChange={(e) => setNewCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-mono disabled:bg-slate-100"
                >
                  <option value="SAR">SAR</option>
                  <option value="MAD">MAD</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">نسبة الضريبة (%)</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  step="0.5"
                  data-testid="contract-tax-percent-input"
                  value={newTaxPercent}
                  onChange={(e) => setNewTaxPercent(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono bg-white"
                />
              </div>
              <div className="flex flex-col justify-center gap-1.5 pt-2">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    data-testid="contract-tax-included-checkbox"
                    checked={newTaxIncluded}
                    onChange={(e) => setNewTaxIncluded(e.target.checked)}
                  />
                  <span>الأسعار شاملة الضريبة</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    data-testid="contract-enforce-release-checkbox"
                    checked={newEnforceReleaseCutoff}
                    onChange={(e) => setNewEnforceReleaseCutoff(e.target.checked)}
                  />
                  <span>تفعيل قطع التحرير (Release)</span>
                </label>
              </div>
            </div>

            {/* Dynamic Room Allocations Builder */}
            <div className="bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F1D3A]">
                  1. مخصصات الغرف اليومية وأسعار الشراء الأساسية ({newCurrency})
                </span>
                <button
                  type="button"
                  data-testid="add-contract-alloc-btn"
                  onClick={() => {
                    const roomTypes = selectedHotelForNewContract?.roomTypes ?? [];
                    const usedIds = new Set(allocationsDraft.map((a) => a.roomTypeId));
                    const nextRt = roomTypes.find((rt) => !usedIds.has(rt.id)) ?? roomTypes[0];
                    setAllocationsDraft((prev) => [
                      ...prev,
                      {
                        roomTypeId: nextRt?.id ?? `RM-CUSTOM-${Date.now()}`,
                        roomTypeNameAr: nextRt?.nameAr ?? 'غرفة إضافية',
                        occupancy: nextRt?.occupancy ?? 2,
                        contractedRoomsCount: 5,
                        baseBuyRatePerNight: 650,
                        weekendBuyRatePerNight: 700,
                        mealPlan: nextRt?.defaultMealPlan ?? 'BB - شامل الإفطار',
                        minStayNights: 1,
                        releaseDaysBeforeArrival: 7,
                      },
                    ]);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] text-white font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-[#C9A84C]" />
                  <span>إضافة فئة غرفة</span>
                </button>
              </div>

              <div className="space-y-2">
                {allocationsDraft.map((alloc, idx) => (
                  <div
                    key={`${alloc.roomTypeId}-${idx}`}
                    className="grid grid-cols-2 sm:grid-cols-7 gap-2 p-2.5 rounded-lg bg-white border border-slate-200 items-end"
                  >
                    <div className="col-span-2 sm:col-span-2">
                      <label className="block text-[10px] text-slate-600 mb-0.5">نوع الغرفة</label>
                      <select
                        data-testid={`contract-alloc-roomtype-${idx}`}
                        value={alloc.roomTypeId}
                        onChange={(e) => {
                          const rtId = e.target.value;
                          const rt = selectedHotelForNewContract?.roomTypes.find((r) => r.id === rtId);
                          setAllocationsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? {
                                    ...item,
                                    roomTypeId: rtId,
                                    roomTypeNameAr: rt?.nameAr ?? item.roomTypeNameAr,
                                    occupancy: rt?.occupancy ?? item.occupancy,
                                    mealPlan: rt?.defaultMealPlan ?? item.mealPlan,
                                  }
                                : item
                            )
                          );
                        }}
                        className="w-full rounded border border-slate-300 px-2 py-1 bg-white text-[11px]"
                      >
                        {(selectedHotelForNewContract?.roomTypes ?? []).map((rt) => (
                          <option key={rt.id} value={rt.id}>
                            {rt.nameAr}
                          </option>
                        ))}
                        {!(selectedHotelForNewContract?.roomTypes ?? []).some((rt) => rt.id === alloc.roomTypeId) && (
                          <option value={alloc.roomTypeId}>{alloc.roomTypeNameAr}</option>
                        )}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-600 mb-0.5">الغرف/ليلة</label>
                      <input
                        type="number"
                        min={1}
                        data-testid={`contract-alloc-count-${idx}`}
                        value={alloc.contractedRoomsCount}
                        onChange={(e) =>
                          setAllocationsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, contractedRoomsCount: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-600 mb-0.5">الأسبوعي</label>
                      <input
                        type="number"
                        min={1}
                        data-testid={`contract-alloc-base-rate-${idx}`}
                        value={alloc.baseBuyRatePerNight}
                        onChange={(e) =>
                          setAllocationsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, baseBuyRatePerNight: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-600 mb-0.5">نهاية الأسبوع</label>
                      <input
                        type="number"
                        min={1}
                        data-testid={`contract-alloc-weekend-rate-${idx}`}
                        value={alloc.weekendBuyRatePerNight}
                        onChange={(e) =>
                          setAllocationsDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, weekendBuyRatePerNight: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-600 mb-0.5">أدنى ليالٍ / Release</label>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          min={1}
                          data-testid={`contract-alloc-minstay-${idx}`}
                          value={alloc.minStayNights}
                          title="الحد الأدنى لليالي"
                          onChange={(e) =>
                            setAllocationsDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, minStayNights: Number(e.target.value) } : item
                              )
                            )
                          }
                          className="w-1/2 rounded border border-slate-300 px-1.5 py-1 font-mono"
                        />
                        <input
                          type="number"
                          min={0}
                          data-testid={`contract-alloc-release-${idx}`}
                          value={alloc.releaseDaysBeforeArrival}
                          title="أيام التحرير قبل الوصول"
                          onChange={(e) =>
                            setAllocationsDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, releaseDaysBeforeArrival: Number(e.target.value) } : item
                              )
                            )
                          }
                          className="w-1/2 rounded border border-slate-300 px-1.5 py-1 font-mono"
                        />
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <select
                        value={alloc.mealPlan}
                        onChange={(e) =>
                          setAllocationsDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, mealPlan: e.target.value } : item))
                          )
                        }
                        className="w-full rounded border border-slate-300 px-1.5 py-1 text-[10px] bg-white"
                      >
                        {!MEAL_PLAN_CHOICES.includes(alloc.mealPlan) && (
                          <option value={alloc.mealPlan}>{alloc.mealPlan}</option>
                        )}
                        {MEAL_PLAN_CHOICES.map((mp) => (
                          <option key={mp} value={mp}>
                            {mp}
                          </option>
                        ))}
                      </select>
                      {allocationsDraft.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setAllocationsDraft((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-rose-600 hover:bg-rose-50 rounded cursor-pointer"
                          title="حذف الفئة"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Seasonal Rates Builder */}
            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-[#0F1D3A]">
                  2. الأسعار الموسمية والفترات الخاصة ({seasonalRatesDraft.length})
                </span>
                <button
                  type="button"
                  data-testid="add-seasonal-rate-btn"
                  onClick={() => {
                    const firstAlloc = allocationsDraft[0];
                    setSeasonalRatesDraft((prev) => [
                      ...prev,
                      {
                        roomTypeId: firstAlloc?.roomTypeId ?? '',
                        seasonName: 'موسم الذروة',
                        startDate: newStartDate,
                        endDate: newEndDate,
                        weekdayRate: (firstAlloc?.baseBuyRatePerNight ?? 650) + 150,
                        weekendRate: (firstAlloc?.weekendBuyRatePerNight ?? 700) + 200,
                        mealPlan: firstAlloc?.mealPlan ?? 'BB - شامل الإفطار',
                        taxPercent: newTaxPercent,
                      },
                    ]);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] font-semibold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3 text-[#6E1423]" />
                  <span>إضافة سعر موسمي</span>
                </button>
              </div>

              {!liveSeasonalOverlapCheck.valid && (
                <div
                  data-testid="seasonal-overlap-warning"
                  className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold"
                >
                  {liveSeasonalOverlapCheck.reasonAr}
                </div>
              )}

              {seasonalRatesDraft.map((sr, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-lg bg-[#FAF8F5] border border-slate-200 items-end"
                >
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">اسم الموسم</label>
                    <input
                      type="text"
                      data-testid={`seasonal-name-${idx}`}
                      value={sr.seasonName}
                      onChange={(e) =>
                        setSeasonalRatesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, seasonName: e.target.value } : item))
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">الغرفة</label>
                    <select
                      data-testid={`seasonal-roomtype-${idx}`}
                      value={sr.roomTypeId}
                      onChange={(e) =>
                        setSeasonalRatesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, roomTypeId: e.target.value } : item))
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                    >
                      {allocationsDraft.map((a) => (
                        <option key={a.roomTypeId} value={a.roomTypeId}>
                          {a.roomTypeNameAr}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">من</label>
                    <input
                      type="date"
                      data-testid={`seasonal-start-${idx}`}
                      value={sr.startDate}
                      onChange={(e) =>
                        setSeasonalRatesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, startDate: e.target.value } : item))
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">إلى</label>
                    <input
                      type="date"
                      data-testid={`seasonal-end-${idx}`}
                      value={sr.endDate}
                      onChange={(e) =>
                        setSeasonalRatesDraft((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, endDate: e.target.value } : item))
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-[11px]"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">السعر الأسبوعي</label>
                    <input
                      type="number"
                      min={1}
                      data-testid={`seasonal-weekday-${idx}`}
                      value={sr.weekdayRate}
                      onChange={(e) =>
                        setSeasonalRatesDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, weekdayRate: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-600 mb-0.5">نهاية الأسبوع</label>
                    <input
                      type="number"
                      min={1}
                      data-testid={`seasonal-weekend-${idx}`}
                      value={sr.weekendRate}
                      onChange={(e) =>
                        setSeasonalRatesDraft((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, weekendRate: Number(e.target.value) } : item
                          )
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </div>
                  <div className="col-span-2 flex items-end gap-2">
                    <div className="flex-1">
                      <label className="block text-[10px] text-slate-600 mb-0.5">خطة الوجبات</label>
                      <select
                        value={sr.mealPlan}
                        onChange={(e) =>
                          setSeasonalRatesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, mealPlan: e.target.value } : item))
                          )
                        }
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-[11px]"
                      >
                        {MEAL_PLAN_CHOICES.map((mp) => (
                          <option key={mp} value={mp}>
                            {mp}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSeasonalRatesDraft((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="p-2 text-rose-600 hover:bg-rose-50 rounded border border-rose-200 bg-white cursor-pointer"
                      aria-label="حذف السعر الموسمي"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Date Rules & Blackout Dates Builders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Date Rules */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F1D3A]">3. قواعد التواريخ (أدنى إقامة / CTA)</span>
                  <button
                    type="button"
                    data-testid="add-date-rule-btn"
                    onClick={() =>
                      setDateRulesDraft((prev) => [
                        ...prev,
                        {
                          startDate: newStartDate,
                          endDate: addDaysToIso(newStartDate, 2),
                          minStayNights: 2,
                          closedToArrival: false,
                          notes: 'قاعدة فترة ذروة',
                        },
                      ])
                    }
                    className="px-2 py-1 rounded bg-[#FAF8F5] border border-slate-300 text-[11px] font-semibold cursor-pointer"
                  >
                    + قاعدة تاريخ
                  </button>
                </div>
                {dateRulesDraft.map((dr, idx) => (
                  <div key={idx} className="p-2 rounded-lg bg-[#FAF8F5] border border-slate-200 space-y-1.5">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      <input
                        type="date"
                        data-testid={`daterule-start-${idx}`}
                        value={dr.startDate}
                        onChange={(e) =>
                          setDateRulesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, startDate: e.target.value } : item))
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="date"
                        data-testid={`daterule-end-${idx}`}
                        value={dr.endDate}
                        onChange={(e) =>
                          setDateRulesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, endDate: e.target.value } : item))
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="number"
                        min={1}
                        data-testid={`daterule-minstay-${idx}`}
                        value={dr.minStayNights}
                        title="الحد الأدنى للإقامة"
                        onChange={(e) =>
                          setDateRulesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, minStayNights: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer">
                        <input
                          type="checkbox"
                          data-testid={`daterule-cta-${idx}`}
                          checked={dr.closedToArrival}
                          onChange={(e) =>
                            setDateRulesDraft((prev) =>
                              prev.map((item, i) =>
                                i === idx ? { ...item, closedToArrival: e.target.checked } : item
                              )
                            )
                          }
                        />
                        <span>إغلاق الوصول (CTA)</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => setDateRulesDraft((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 text-[11px] font-semibold cursor-pointer"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Blackout Dates */}
              <div className="bg-white p-3 rounded-xl border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#6E1423]">4. فترات إيقاف البيع (Blackout Dates)</span>
                  <button
                    type="button"
                    data-testid="add-blackout-btn"
                    onClick={() =>
                      setBlackoutDatesDraft((prev) => [
                        ...prev,
                        {
                          roomTypeId: allocationsDraft[0]?.roomTypeId ?? null,
                          startDate: newStartDate,
                          endDate: newStartDate,
                          blockedRoomsCount: allocationsDraft[0]?.contractedRoomsCount ?? 10,
                          reason: 'إغلاق تعاقدي / صيانة',
                        },
                      ])
                    }
                    className="px-2 py-1 rounded bg-rose-50 border border-rose-200 text-[#6E1423] text-[11px] font-semibold cursor-pointer"
                  >
                    + فترة إيقاف بيع
                  </button>
                </div>
                {blackoutDatesDraft.map((bo, idx) => (
                  <div key={idx} className="p-2 rounded-lg bg-rose-50/50 border border-rose-200 space-y-1.5">
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        data-testid={`blackout-roomtype-${idx}`}
                        value={bo.roomTypeId ?? 'ALL'}
                        onChange={(e) =>
                          setBlackoutDatesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, roomTypeId: e.target.value === 'ALL' ? null : e.target.value }
                                : item
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      >
                        <option value="ALL">جميع فئات الغرف</option>
                        {allocationsDraft.map((a) => (
                          <option key={a.roomTypeId} value={a.roomTypeId}>
                            {a.roomTypeNameAr}
                          </option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        data-testid={`blackout-count-${idx}`}
                        value={bo.blockedRoomsCount}
                        title="عدد الغرف الموقوفة"
                        onChange={(e) =>
                          setBlackoutDatesDraft((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, blockedRoomsCount: Number(e.target.value) } : item
                            )
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-2 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="date"
                        data-testid={`blackout-start-${idx}`}
                        value={bo.startDate}
                        onChange={(e) =>
                          setBlackoutDatesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, startDate: e.target.value } : item))
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-[11px]"
                      />
                      <input
                        type="date"
                        data-testid={`blackout-end-${idx}`}
                        value={bo.endDate}
                        onChange={(e) =>
                          setBlackoutDatesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, endDate: e.target.value } : item))
                          )
                        }
                        className="rounded border border-slate-300 bg-white px-1.5 py-1 font-mono text-[11px]"
                      />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        data-testid={`blackout-reason-${idx}`}
                        value={bo.reason}
                        onChange={(e) =>
                          setBlackoutDatesDraft((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, reason: e.target.value } : item))
                          )
                        }
                        placeholder="سبب إيقاف البيع..."
                        className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-[11px]"
                      />
                      <button
                        type="button"
                        onClick={() => setBlackoutDatesDraft((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-rose-600 text-[11px] font-semibold cursor-pointer shrink-0"
                      >
                        حذف
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* COMMAND 30: Configurable Structured Cancellation & No-Show Policy Builder */}
            <div
              data-testid="contract-cancellation-policy-builder"
              className="bg-indigo-50/40 p-3.5 rounded-xl border border-indigo-200 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-bold text-[#0F1D3A] cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="contract-enable-structured-policy-checkbox"
                    checked={enableStructuredPolicy}
                    onChange={(e) => setEnableStructuredPolicy(e.target.checked)}
                  />
                  <span>5. سياسة الإلغاء وعدم الحضور المهيكلة (Customer vs Supplier Penalties)</span>
                </label>
                <span className="text-[11px] text-slate-500">
                  تُجمّد تلقائياً في الحجوزات الجديدة؛ تعديلها لاحقاً لا يغيّر الحجوزات السابقة
                </span>
              </div>

              {enableStructuredPolicy && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
                    <div className="font-bold text-slate-800">مهلة الإلغاء المجاني</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">أيام قبل الوصول</label>
                        <input
                          type="number"
                          min={0}
                          data-testid="policy-free-cancel-days-input"
                          value={policyFreeCancelDays}
                          onChange={(e) => setPolicyFreeCancelDays(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">ساعة القطع</label>
                        <input
                          type="time"
                          data-testid="policy-cutoff-time-input"
                          value={policyCutoffTime}
                          onChange={(e) => setPolicyCutoffTime(e.target.value)}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
                    <div className="font-bold text-rose-800">غرامة الإلغاء بعد المهلة</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">غرامة العميل</label>
                        <select
                          data-testid="policy-after-cust-type-select"
                          value={policyAfterCustType}
                          onChange={(e) => setPolicyAfterCustType(e.target.value as CancellationPenaltyRuleType)}
                          className="w-full rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                        >
                          <option value="NIGHTS">عدد ليالٍ (NIGHTS)</option>
                          <option value="PERCENTAGE">نسبة % (PERCENTAGE)</option>
                          <option value="FIXED_AMOUNT">مبلغ ثابت (FIXED)</option>
                          <option value="NON_REFUNDABLE">100% غير مسترد</option>
                          <option value="FREE">مجاني (0)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">قيمة غرامة العميل</label>
                        <input
                          type="number"
                          min={0}
                          data-testid="policy-after-cust-value-input"
                          value={policyAfterCustValue}
                          onChange={(e) => setPolicyAfterCustValue(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">التزام المورد</label>
                        <select
                          data-testid="policy-after-sup-type-select"
                          value={policyAfterSupType}
                          onChange={(e) => setPolicyAfterSupType(e.target.value as CancellationPenaltyRuleType)}
                          className="w-full rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                        >
                          <option value="NIGHTS">عدد ليالٍ (NIGHTS)</option>
                          <option value="PERCENTAGE">نسبة % (PERCENTAGE)</option>
                          <option value="FIXED_AMOUNT">مبلغ ثابت (FIXED)</option>
                          <option value="NON_REFUNDABLE">100% غير مسترد</option>
                          <option value="FREE">مجاني (0)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">قيمة التزام المورد</label>
                        <input
                          type="number"
                          min={0}
                          data-testid="policy-after-sup-value-input"
                          value={policyAfterSupValue}
                          onChange={(e) => setPolicyAfterSupValue(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-lg bg-white border border-slate-200 space-y-2">
                    <div className="font-bold text-amber-900">غرامة عدم الحضور (No-Show)</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">غرامة العميل</label>
                        <select
                          data-testid="policy-noshow-cust-type-select"
                          value={policyNoShowCustType}
                          onChange={(e) => setPolicyNoShowCustType(e.target.value as CancellationPenaltyRuleType)}
                          className="w-full rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                        >
                          <option value="NIGHTS">عدد ليالٍ (NIGHTS)</option>
                          <option value="PERCENTAGE">نسبة % (PERCENTAGE)</option>
                          <option value="FIXED_AMOUNT">مبلغ ثابت (FIXED)</option>
                          <option value="NON_REFUNDABLE">100% غير مسترد</option>
                          <option value="FREE">مجاني (0)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">قيمة غرامة العميل</label>
                        <input
                          type="number"
                          min={0}
                          data-testid="policy-noshow-cust-value-input"
                          value={policyNoShowCustValue}
                          onChange={(e) => setPolicyNoShowCustValue(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">التزام المورد</label>
                        <select
                          data-testid="policy-noshow-sup-type-select"
                          value={policyNoShowSupType}
                          onChange={(e) => setPolicyNoShowSupType(e.target.value as CancellationPenaltyRuleType)}
                          className="w-full rounded border border-slate-300 px-1.5 py-1 text-[11px]"
                        >
                          <option value="NIGHTS">عدد ليالٍ (NIGHTS)</option>
                          <option value="PERCENTAGE">نسبة % (PERCENTAGE)</option>
                          <option value="FIXED_AMOUNT">مبلغ ثابت (FIXED)</option>
                          <option value="NON_REFUNDABLE">100% غير مسترد</option>
                          <option value="FREE">مجاني (0)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-500 mb-0.5">قيمة التزام المورد</label>
                        <input
                          type="number"
                          min={0}
                          data-testid="policy-noshow-sup-value-input"
                          value={policyNoShowSupValue}
                          onChange={(e) => setPolicyNoShowSupValue(Math.max(0, Number(e.target.value) || 0))}
                          className="w-full rounded border border-slate-300 px-2 py-1 font-mono"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Terms & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">شروط الدفع</label>
                <input
                  type="text"
                  value={newPaymentTerms}
                  onChange={(e) => setNewPaymentTerms(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">سياسة الإلغاء</label>
                <input
                  type="text"
                  value={newCancellationPolicy}
                  onChange={(e) => setNewCancellationPolicy(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الشروط التعاقدية</label>
                <input
                  type="text"
                  value={newContractTerms}
                  onChange={(e) => setNewContractTerms(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {editingContractId ? 'سبب التعديل (يوثق في سجل التدقيق)' : 'ملاحظات إضافية'}
                </label>
                <input
                  type="text"
                  data-testid="contract-reason-input"
                  value={editingContractId ? newEditReason : newNotes}
                  onChange={(e) =>
                    editingContractId ? setNewEditReason(e.target.value) : setNewNotes(e.target.value)
                  }
                  placeholder={editingContractId ? 'مثال: تعديل أسعار ذروة أو إضافة فترة إيقاف بيع...' : 'ملاحظات اختيارية...'}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            {formMsg && (
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-800 font-semibold">{formMsg}</div>
            )}
          </form>
        </UnifiedModal>

        {/* CONTRACT LIFECYCLE TRANSITION MODAL (No browser prompt/confirm) */}
        <UnifiedModal
          open={Boolean(lifecycleModalTarget)}
          onClose={() => {
            if (!isTransitioningStatus) setLifecycleModalTarget(null);
          }}
          title={
            lifecycleModalTarget
              ? `تغيير حالة العقد (${lifecycleModalTarget.contract.contractNumber}) → ${getContractStatusBadgeMeta(lifecycleModalTarget.targetStatus).labelAr}`
              : 'تغيير حالة العقد'
          }
          subtitle="يحافظ النظام على 100% من الحجوزات التاريخية والقيود المالية السابقة دون مساس"
          maxWidth="md"
          testId="contract-status-modal"
          footer={
            <>
              <button
                type="button"
                disabled={isTransitioningStatus}
                onClick={() => setLifecycleModalTarget(null)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="contract-lifecycle-form"
                data-testid="confirm-contract-status-btn"
                disabled={isTransitioningStatus}
                className="px-4 py-2 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                {isTransitioningStatus ? 'جاري التحديث...' : 'تأكيد تغيير الحالة'}
              </button>
            </>
          }
        >
          <form id="contract-lifecycle-form" onSubmit={handleConfirmLifecycleTransition} className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900">
              {lifecycleModalTarget?.targetStatus === 'ACTIVE'
                ? 'سيتم تفعيل العقد لقبول حجوزات جديدة وفق الحصص والأسعار المحددة.'
                : 'سيتم منع إنشاء حجوزات جديدة على هذا العقد، مع بقاء الحجوزات القائمة والمدفوعات السابقة سليمة بالكامل.'}
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                سبب تغيير الحالة (إلزامي للتدقيق) <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                data-testid="contract-status-reason-input"
                value={lifecycleReason}
                onChange={(e) => setLifecycleReason(e.target.value)}
                placeholder="مثال: تعليق مؤقت لحين مراجعة أسعار رمضان مع المورد..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            {lifecycleError && (
              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
                {lifecycleError}
              </div>
            )}
          </form>
        </UnifiedModal>

        {/* HOTEL MULTI-SUPPLIER CONTRACT COMPARISON MODAL (Read-Only) */}
        <UnifiedModal
          open={Boolean(comparisonHotelId)}
          onClose={() => setComparisonHotelId(null)}
          title={
            comparisonHotelObj
              ? `مقارنة عقود الموردين لفندق: ${comparisonHotelObj.nameAr}`
              : 'مقارنة عقود الموردين'
          }
          subtitle="مقارنة تحليلية للقراءة فقط — لا تغير أي حجز قائم ولا تختار مورداً تلقائياً"
          maxWidth="3xl"
          testId="hotel-supplier-comparison-modal"
          footer={
            <button
              type="button"
              onClick={() => setComparisonHotelId(null)}
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold text-xs cursor-pointer"
            >
              إغلاق المقارنة
            </button>
          }
        >
          {comparisonRows.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-500">
              لا توجد عقود متعددة مسجلة لهذا الفندق حتى الآن.
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3 py-2">العقد</th>
                    <th className="px-3 py-2">المورد</th>
                    <th className="px-3 py-2">الحالة</th>
                    <th className="px-3 py-2">السريان</th>
                    <th className="px-3 py-2">العملة / الضريبة</th>
                    <th className="px-3 py-2">الحصة اليومية</th>
                    <th className="px-3 py-2">أقل – أعلى تكلفة/ليلة</th>
                    <th className="px-3 py-2">مواسم / قيود</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {comparisonRows.map((row) => {
                    const stMeta = getContractStatusBadgeMeta(row.status);
                    return (
                      <tr key={row.contractId} className="hover:bg-slate-50">
                        <td className="px-3 py-2 font-mono font-bold text-[#6E1423]">{row.contractNumber}</td>
                        <td className="px-3 py-2 font-semibold text-[#0F1D3A]">{row.supplierTradeName}</td>
                        <td className="px-3 py-2">
                          <span className={`px-2 py-0.5 rounded border text-[10px] font-bold ${stMeta.badgeClass}`}>
                            {stMeta.labelAr}
                          </span>
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {formatDate(row.startDate)} → {formatDate(row.endDate)}
                        </td>
                        <td className="px-3 py-2 font-mono">
                          {row.currency} · {row.taxIncluded ? 'شامل' : `+${row.taxPercent}%`}
                        </td>
                        <td className="px-3 py-2 font-mono font-bold">{row.totalDailyQuota} غرف</td>
                        <td className="px-3 py-2 font-mono font-bold text-[#0D684E]">
                          {formatMoney(row.minEffectiveNightlyRate, row.currency)} —{' '}
                          {formatMoney(row.maxEffectiveNightlyRate, row.currency)}
                        </td>
                        <td className="px-3 py-2 font-mono text-[11px]">
                          {row.seasonalRatesCount} مواسم · {row.dateRulesCount} قواعد · {row.blackoutDatesCount} إيقاف
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </UnifiedModal>

        <QuickCreateHotelModal
          open={showQuickHotel}
          snapshot={snapshot}
          onClose={() => setShowQuickHotel(false)}
          onCreated={(hotel) => {
            setNewHotelId(hotel.id);
            setAllocationsDraft(buildDefaultAllocationsForHotel(hotel.id));
          }}
        />

        <QuickCreateSupplierModal
          open={showQuickSupplier}
          snapshot={snapshot}
          onClose={() => setShowQuickSupplier(false)}
          onCreated={(supplier) => {
            setNewSupplierId(supplier.id);
            if (!editingContractHasReservations) {
              setNewCurrency(supplier.defaultCurrency);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className={density.sectionGap}>
      <div className={`flex flex-wrap items-center justify-between gap-3 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}>
        <div>
          <h2 className="text-base font-bold text-[#0F1D3A]">
            محرك إدارة المخزون الفندقي والغرف الشاغرة (Inventory Engine — الأمر 01)
          </h2>
          <p className="text-[11px] text-slate-600 mt-0.5">
            وحدة القياس الذرية: العقد + الفندق + نوع الغرفة + تاريخ الليلة وفق فترة إقامة نصف مفتوحة [Check-in, Check-out) مع منع الخصم المزدوج
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="open-bulk-inventory-adjust-btn"
            onClick={() => {
              setBulkAdjustFeedback(null);
              setShowBulkAdjustModal(true);
            }}
            className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-[#57101c] text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>تعديل مخزون جماعي (Bulk Adjust)</span>
          </button>
          <button
            type="button"
            onClick={handleReleaseExpiredHolds}
            className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 text-[#6E1423] border border-[#6E1423]/25 text-xs font-semibold cursor-pointer"
          >
            فحص وتحرير الحجوزات المؤقتة المنتهية المهلة
          </button>
          <button
            type="button"
            onClick={handleExportInventoryExcel}
            className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>تصدير Excel</span>
          </button>
          <button
            type="button"
            onClick={handlePrintInventoryPdf}
            className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
            <span>طباعة التقرير PDF</span>
          </button>
        </div>
      </div>

      {bulkAdjustFeedback && (
        <div
          data-testid="bulk-inventory-feedback-banner"
          className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold flex items-center justify-between gap-3"
        >
          <span>{bulkAdjustFeedback}</span>
          <button
            type="button"
            onClick={() => setBulkAdjustFeedback(null)}
            className="text-emerald-700 hover:underline text-[11px] shrink-0 cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      )}

      {holdSweepFeedback && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-semibold flex items-center justify-between">
          <span>{holdSweepFeedback}</span>
          <button
            type="button"
            onClick={() => setHoldSweepFeedback(null)}
            className="text-amber-700 hover:underline text-[11px]"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Compact Inventory Filter Bar */}
      <div className={`bg-white ${density.filterBarPad} rounded-xl border border-[#E2E0D8] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 text-xs`}>
        <div>
          <label htmlFor="inv-filter-hotel" className="block font-semibold text-slate-600 text-[11px] mb-1">الفندق</label>
          <select
            id="inv-filter-hotel"
            value={invHotelId}
            onChange={(e) => {
              const nextHotelId = e.target.value;
              setInvHotelId(nextHotelId);
              if (nextHotelId !== 'ALL') {
                const stillValid = snapshot.contracts.some(
                  (c) =>
                    c.id === invContractId &&
                    c.hotelId === nextHotelId &&
                    (invSupplierId === 'ALL' || c.supplierId === invSupplierId)
                );
                if (!stillValid) setInvContractId('ALL');
              }
              setInvRoomTypeId('ALL');
            }}
            className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">جميع الفنادق</option>
            {snapshot.hotels.map((h) => (
              <option key={h.id} value={h.id}>
                {h.nameAr}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inv-filter-supplier" className="block font-semibold text-slate-600 text-[11px] mb-1">المورد</label>
          <select
            id="inv-filter-supplier"
            data-testid="inv-filter-supplier"
            value={invSupplierId}
            onChange={(e) => {
              const nextSupplierId = e.target.value;
              setInvSupplierId(nextSupplierId);
              if (nextSupplierId !== 'ALL') {
                const stillValid = snapshot.contracts.some(
                  (c) =>
                    c.id === invContractId &&
                    c.supplierId === nextSupplierId &&
                    (invHotelId === 'ALL' || c.hotelId === invHotelId)
                );
                if (!stillValid) setInvContractId('ALL');
              }
              setInvRoomTypeId('ALL');
            }}
            className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">جميع الموردين</option>
            {snapshot.suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.tradeName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inv-filter-contract" className="block font-semibold text-slate-600 text-[11px] mb-1">العقد</label>
          <select
            id="inv-filter-contract"
            value={invContractId}
            onChange={(e) => {
              setInvContractId(e.target.value);
              setInvRoomTypeId('ALL');
            }}
            className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 bg-white font-mono"
          >
            <option value="ALL">جميع العقود ({invScopedContracts.length})</option>
            {invScopedContracts.map((c) => (
              <option key={c.id} value={c.id}>
                {c.contractNumber}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inv-filter-roomtype" className="block font-semibold text-slate-600 text-[11px] mb-1">نوع الغرفة</label>
          <select
            id="inv-filter-roomtype"
            value={invRoomTypeId}
            onChange={(e) => setInvRoomTypeId(e.target.value)}
            className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 bg-white"
          >
            <option value="ALL">جميع فئات الغرف</option>
            {invUniqueRoomTypes.map((rt) => (
              <option key={rt.roomTypeId} value={rt.roomTypeId}>
                {rt.roomTypeNameAr}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inv-filter-start" className="block font-semibold text-slate-600 text-[11px] mb-1">من تاريخ (Check-in)</label>
          <input
            id="inv-filter-start"
            type="date"
            value={invStartDate}
            onChange={(e) => setInvStartDate(e.target.value)}
            className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 font-mono"
          />
        </div>
        <div>
          <label htmlFor="inv-filter-end" className="block font-semibold text-slate-600 text-[11px] mb-1">إلى تاريخ (Check-out)</label>
          <input
            id="inv-filter-end"
            type="date"
            value={invEndDate}
            onChange={(e) => setInvEndDate(e.target.value)}
            className="w-full rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 font-mono"
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-6 flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
          <span className="text-[11px] font-semibold text-slate-500">نطاقات تاريخ سريعة:</span>
          <button
            type="button"
            onClick={() => {
              const today = getRealTodayIso();
              setInvStartDate(today);
              setInvEndDate(addDaysToIso(today, 7));
            }}
            className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-semibold text-[11px] cursor-pointer"
          >
            اليوم الفعلي (+7 ليالٍ)
          </button>
          <button
            type="button"
            onClick={() => {
              const today = getRealTodayIso();
              setInvStartDate(addDaysToIso(today, 1));
              setInvEndDate(addDaysToIso(today, 8));
            }}
            className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-semibold text-[11px] cursor-pointer"
          >
            ابتداءً من غدٍ (+7 ليالٍ)
          </button>
          <button
            type="button"
            onClick={() => {
              setInvEndDate(addDaysToIso(invStartDate, 14));
            }}
            className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-semibold text-[11px] cursor-pointer"
          >
            توسيع +14 ليلة
          </button>
          <button
            type="button"
            onClick={() => {
              setInvEndDate(addDaysToIso(invStartDate, 30));
            }}
            className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-semibold text-[11px] cursor-pointer"
          >
            شهر كامل (+30 ليلة)
          </button>
          <button
            type="button"
            onClick={() => {
              const today = getCurrentLocalIsoDate();
              setInvStartDate(today);
              setInvEndDate(addDaysToIso(today, 9));
            }}
            className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold text-[11px] cursor-pointer"
          >
            نطاق اليوم (+9 ليالٍ)
          </button>
        </div>
      </div>

      {/* 7 Compact KPI Cards Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-7 gap-2.5">
        <EnterpriseKpiCard
          label="إجمالي المتعاقد عليه"
          value={inventorySummary.totalContractedNights}
          subtitle="غرفة × ليلة (Room Nights)"
          tone="navy"
          compact
        />
        <EnterpriseKpiCard
          label="المستخدم (المخصص)"
          value={inventorySummary.totalAllocatedNights}
          subtitle="مؤكد + محجوز مؤقتاً"
          tone="burgundy"
          compact
        />
        <EnterpriseKpiCard
          label="المؤكد (Confirmed)"
          value={inventorySummary.totalConfirmedNights}
          subtitle="غرفة مباعة مؤكدة"
          tone="navy"
          compact
        />
        <EnterpriseKpiCard
          label="مؤقت (Reserved)"
          value={inventorySummary.totalReservedNights}
          subtitle="تحت المهلة"
          tone="amber"
          compact
        />
        <EnterpriseKpiCard
          label="المتاح (Available)"
          value={inventorySummary.totalAvailableNights}
          subtitle="شاغر وقابل للحجز"
          tone="emerald"
          compact
        />
        <EnterpriseKpiCard
          label="المحرر / الموقوف"
          value={`${inventorySummary.totalReleasedNights} / ${inventorySummary.totalBlockedNights}`}
          subtitle="محرر ملغى / موقوف"
          tone="slate"
          compact
        />
        <EnterpriseKpiCard
          label="نسبة استغلال العقود"
          value={`${inventorySummary.utilizationPct}%`}
          subtitle={
            inventorySummary.zeroStockCellsCount > 0
              ? `${inventorySummary.zeroStockCellsCount} ليلة ممتلئة`
              : 'توفر مستقر'
          }
          tone="gold"
          compact
        />
      </div>

      {/* Active Cell Compact Bar (Opens Contextual Side Drawer for full Cell Inspector) */}
      {activeCell && (
        <div
          data-testid="active-inventory-cell-bar"
          className="bg-[#FAF8F5] border border-[#C9A84C]/60 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] text-[#C9A84C] font-mono font-bold">
              الخلية المحددة: {formatDate(activeCell.nightDate)}
            </span>
            <span className="font-mono font-bold text-[#6E1423]">{activeCell.contractNumber}</span>
            <span className="font-bold text-[#0F1D3A]">{activeCell.hotelNameAr}</span>
            <span className="text-slate-600">({activeCell.roomTypeNameAr})</span>
            <span className="font-mono text-slate-700">
              المتعاقد: <b>{activeCell.totalContracted}</b> | المستخدم: <b className="text-[#6E1423]">{activeCell.allocated}</b> | المتاح:{' '}
              <b className="text-[#0D684E]">{activeCell.available} غرف</b>
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onQuickAction && activeCell.available > 0 && (
              <button
                type="button"
                data-testid="direct-book-from-cell-bar-btn"
                onClick={() => {
                  toastBus.show(
                    `تمت تعبئة نموذج الحجز تلقائياً لليلة ${formatDate(activeCell.nightDate)}`,
                    'info'
                  );
                  onQuickAction({
                    type: 'CREATE_RESERVATION',
                    contractId: activeCell.contractId,
                    hotelId: activeCell.hotelId,
                    roomTypeId: activeCell.roomTypeId,
                    checkIn: activeCell.nightDate,
                    checkOut: addDaysToIso(activeCell.nightDate, 2),
                    buyRate: activeCell.buyRatePerNight,
                  });
                }}
                className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-[#C9A84C]" />
                <span>حجز مباشر ({activeCell.available} متاح)</span>
              </button>
            )}
            <button
              type="button"
              data-testid="open-cell-inspector-drawer-btn"
              onClick={() => setCellInspectorDrawerOpen(true)}
              className="px-3.5 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>فحص الخلية وتعديل المخزون (Inspector)</span>
            </button>
          </div>
        </div>
      )}

      {/* Visual Daily Calendar Matrix Grid (Dedicated InventoryCalendar Component — Order 01 & 02) */}
      <InventoryCalendar
        stayNightsList={stayNightsList}
        matrixCells={matrixCells}
        activeCell={activeCell}
        invStartDate={invStartDate}
        invEndDate={invEndDate}
        onSelectCell={(cell) => {
          setSelectedCell(cell);
          setAdjustFeedback(null);
          setCellInspectorDrawerOpen(true);
        }}
      />

      {/* Full-Width Daily Inventory Table (No longer squeezed by permanent right inspector pane) */}
      <div className="bg-white rounded-xl border border-[#E2E0D8] overflow-hidden">
        <div className="px-4 py-3 border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-[#0F1D3A]">
              جدول المخزون التفصيلي اليومي (وحدة الغرف × الليالي وفق قاعدة [Check-in, Check-out))
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              انقر على أي صف لفتح فاحص خلية المخزون الجانبي (Contextual Inspector Drawer) ومعاينة الحجوزات أو تعديل الكمية
            </p>
          </div>
          <span className="text-xs text-slate-500 font-mono">{matrixCells.length} سجل ليلي</span>
        </div>
        <div className="overflow-x-auto max-h-[540px]">
          <table className="w-full text-right text-xs">
            <thead className="bg-[#0F1D3A] text-white sticky top-0">
              <tr>
                <th className={density.tableCellPad}>التاريخ</th>
                <th className={density.tableCellPad}>العقد / الفندق</th>
                <th className={density.tableCellPad}>نوع الغرفة</th>
                <th className={density.tableCellPad}>إجمالي الغرف</th>
                <th className={density.tableCellPad}>المستخدم</th>
                <th className={density.tableCellPad}>المؤكد</th>
                <th className={density.tableCellPad}>المحجوز مؤقتاً</th>
                <th className={density.tableCellPad}>المحرر</th>
                <th className={density.tableCellPad}>المتاح</th>
                <th className={density.tableCellPad}>سعر الليلة</th>
                <th className={density.tableCellPad}>فحص</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {matrixCells.length === 0 ? (
                <tr data-testid="inventory-empty-state-row">
                  <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                    {snapshot.contracts.length === 0
                      ? 'لا توجد عقود توريد مسجلة بعد لعرض مصفوفة المخزون الليلي.'
                      : 'لا توجد خلايا مخزون مطابقة للفلاتر أو نطاق التواريخ المحدد.'}
                  </td>
                </tr>
              ) : null}
              {matrixCells.map((cell, idx) => {
                const isSelected =
                  activeCell?.contractId === cell.contractId &&
                  activeCell?.roomTypeId === cell.roomTypeId &&
                  activeCell?.nightDate === cell.nightDate;
                const isShortage = cell.available === 0;
                const isLowStock = cell.available > 0 && cell.available <= 2;

                return (
                  <tr
                    key={`${cell.contractId}-${cell.roomTypeId}-${cell.nightDate}-${idx}`}
                    data-testid={`inventory-table-row-${idx}`}
                    onClick={() => {
                      setSelectedCell(cell);
                      setAdjustFeedback(null);
                      setCellInspectorDrawerOpen(true);
                    }}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-amber-50/80 font-semibold' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className={`${density.tableCellPad} font-mono tabular-nums font-bold text-[#0F1D3A]`}>
                      {formatDate(cell.nightDate)}
                    </td>
                    <td className={density.tableCellPad}>
                      <div className="font-mono text-[11px] text-[#6E1423]">{cell.contractNumber}</div>
                      <div className="text-slate-700 truncate max-w-[200px]">{cell.hotelNameAr}</div>
                    </td>
                    <td className={`${density.tableCellPad} text-slate-800`}>{cell.roomTypeNameAr}</td>
                    <td className={`${density.tableCellPad} font-mono tabular-nums`}>{cell.totalContracted}</td>
                    <td className={`${density.tableCellPad} font-mono tabular-nums font-bold text-[#6E1423]`}>
                      {cell.allocated}
                    </td>
                    <td className={`${density.tableCellPad} font-mono tabular-nums text-[#0F1D3A] font-semibold`}>
                      {cell.confirmed}
                    </td>
                    <td className={`${density.tableCellPad} font-mono tabular-nums text-amber-700`}>{cell.reserved}</td>
                    <td className={`${density.tableCellPad} font-mono tabular-nums text-slate-600`}>{cell.released}</td>
                    <td className={`${density.tableCellPad} font-mono tabular-nums font-bold`}>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md ${
                          isShortage
                            ? 'bg-rose-50 text-[#6E1423] border border-rose-200'
                            : isLowStock
                              ? 'bg-amber-50 text-amber-900 border border-amber-200'
                              : 'text-[#0D684E]'
                        }`}
                      >
                        {(isShortage || isLowStock) && <AlertTriangle className="w-3 h-3" />}
                        <span>{cell.available} غرف</span>
                      </span>
                    </td>
                    <td className={`${density.tableCellPad} font-mono tabular-nums`}>
                      {formatMoney(cell.buyRatePerNight, cell.currency)}
                    </td>
                    <td className={density.tableCellPad}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCell(cell);
                          setAdjustFeedback(null);
                          setCellInspectorDrawerOpen(true);
                        }}
                        className="px-2 py-1 rounded bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] font-semibold text-[11px] cursor-pointer"
                      >
                        معاينة
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* COMMAND 33: Bulk Inventory Adjustments Audit History */}
      <CollapsibleSection
        title="سجل التعديلات الجماعية الآمنة للمخزون (Bulk Inventory Adjustments — COMMAND 33)"
        summary="يوثق جميع عمليات الزيادة والخفض وتعيين الحصص والإيقاف الإداري الجماعي مع عدد الليالي المتأثرة وصافي الأثر والسبب والمستخدم"
        badge={
          <span
            data-testid="bulk-adjustments-count-badge"
            className="px-2 py-0.5 rounded-md bg-[#6E1423]/10 text-[#6E1423] font-mono text-[11px] font-bold"
          >
            {filteredBulkAdjustments.length} تعديل جماعي
          </span>
        }
        defaultOpen={filteredBulkAdjustments.length > 0}
        testId="collapsible-bulk-inventory-adjustments"
      >
        {filteredBulkAdjustments.length === 0 ? (
          <div className="p-5 text-center text-xs text-slate-500">
            لم تُسجّل أي عمليات تعديل جماعي للمخزون ضمن النطاق المحدد بعد. استخدم زر «تعديل مخزون جماعي (Bulk Adjust)» أعلاه لإجراء تعديل متعدد التواريخ مع معاينة الأثر.
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[340px]">
            <table className="w-full text-right text-xs" data-testid="bulk-adjustments-history-table">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 sticky top-0">
                <tr>
                  <th className={density.tableCellPad}>رقم العملية</th>
                  <th className={density.tableCellPad}>العقد / الفندق / المورد</th>
                  <th className={density.tableCellPad}>فئات الغرف</th>
                  <th className={density.tableCellPad}>نوع العملية</th>
                  <th className={density.tableCellPad}>النطاق الزمني</th>
                  <th className={density.tableCellPad}>الخلايا المتأثرة</th>
                  <th className={density.tableCellPad}>صافي أثر المتاح</th>
                  <th className={density.tableCellPad}>السبب الموثق</th>
                  <th className={density.tableCellPad}>المنفّذ / التاريخ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredBulkAdjustments.map((adj) => {
                  const typeLabels: Record<string, string> = {
                    INCREASE: 'زيادة سعة (+)',
                    DECREASE: 'خفض سعة (-)',
                    SET_QUOTA: 'تعيين حصة محددة',
                    ADMIN_BLOCK: 'إيقاف إداري',
                    ADMIN_UNBLOCK: 'فك إيقاف إداري',
                  };
                  return (
                    <tr key={adj.id} className="hover:bg-slate-50">
                      <td className={`${density.tableCellPad} font-mono font-bold text-[#6E1423]`}>
                        {adj.adjustmentNumber}
                      </td>
                      <td className={density.tableCellPad}>
                        <div className="font-mono text-[11px] font-bold text-[#0F1D3A]">
                          {adj.contractNumber}
                        </div>
                        <div className="text-slate-700">{adj.hotelNameAr}</div>
                        <div className="text-[10px] text-slate-500">{adj.supplierName}</div>
                      </td>
                      <td className={`${density.tableCellPad} text-slate-800`}>{adj.roomTypeNameAr}</td>
                      <td className={`${density.tableCellPad} font-semibold text-[#0F1D3A]`}>
                        {typeLabels[adj.adjustmentType] || adj.adjustmentType}
                      </td>
                      <td className={`${density.tableCellPad} font-mono text-[11px]`}>
                        {formatDate(adj.startDate)} ➔ {formatDate(adj.endDate)}
                        <div className="text-[10px] text-slate-500">({adj.affectedDates.length} ليلة)</div>
                      </td>
                      <td className={`${density.tableCellPad} font-mono tabular-nums font-bold text-[#0F1D3A]`}>
                        {adj.affectedCellsCount} خلية
                      </td>
                      <td
                        className={`${density.tableCellPad} font-mono font-bold tabular-nums ${
                          adj.totalAvailableDelta >= 0 ? 'text-[#0D684E]' : 'text-[#6E1423]'
                        }`}
                      >
                        {adj.totalAvailableDelta > 0
                          ? `+${adj.totalAvailableDelta}`
                          : adj.totalAvailableDelta}{' '}
                        غرفة×ليلة
                      </td>
                      <td className={`${density.tableCellPad} text-slate-700 max-w-[240px]`}>{adj.reason}</td>
                      <td className={density.tableCellPad}>
                        <div className="text-slate-700 font-medium">{adj.performedBy}</div>
                        <div className="font-mono text-[10px] text-slate-500">
                          {formatDate(adj.createdAt)}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CollapsibleSection>

      {/* Section 3.D: Collapsible Inventory Ledger (Closed by Default with Summary Badge) */}
      <CollapsibleSection
        title="سجل حركة المخزون الفندقي الموثق (Inventory Ledger — الأمر 01 القسم 6)"
        summary="يوثق كل حركة مخزنية (تخصيص مؤقت، تأكيد حجز، تحرير إلغاء، انتهاء مهلة، تعديل كمية عقد، تصحيح خطأ معتمد)"
        badge={
          <span className="px-2 py-0.5 rounded-md bg-[#0F1D3A]/10 text-[#0F1D3A] font-mono text-[11px] font-bold">
            {filteredLedger.length} حركة مسجلة
          </span>
        }
        defaultOpen={false}
        testId="collapsible-inventory-ledger"
      >
        <div className="overflow-x-auto max-h-[340px]">
          <table className="w-full text-right text-xs">
            <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 sticky top-0">
              <tr>
                <th className={density.tableCellPad}>معرف الحركة</th>
                <th className={density.tableCellPad}>تاريخ الليلة</th>
                <th className={density.tableCellPad}>العقد / الفندق</th>
                <th className={density.tableCellPad}>نوع الحركة</th>
                <th className={density.tableCellPad}>الأثر الكمي</th>
                <th className={density.tableCellPad}>مرجع العملية</th>
                <th className={density.tableCellPad}>السبب الموثق</th>
                <th className={density.tableCellPad}>المستخدم</th>
                <th className={density.tableCellPad}>تاريخ التسجيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredLedger.map((entry) => {
                const contract = snapshot.contracts.find((c) => c.id === entry.contractId);
                const hotel = snapshot.hotels.find((h) => h.id === entry.hotelId);
                return (
                  <tr key={entry.id} className="hover:bg-slate-50">
                    <td className={`${density.tableCellPad} font-mono text-[11px] text-slate-600`}>{entry.id}</td>
                    <td className={`${density.tableCellPad} font-mono font-bold text-[#0F1D3A]`}>
                      {formatDate(entry.nightDate)}
                    </td>
                    <td className={density.tableCellPad}>
                      <span className="font-mono text-[11px] text-[#6E1423]">
                        {contract?.contractNumber ?? entry.contractId}
                      </span>
                      <span className="mx-1">·</span>
                      <span className="text-slate-700">{hotel?.nameAr ?? entry.hotelId}</span>
                    </td>
                    <td className={`${density.tableCellPad} font-mono text-[11px] font-semibold text-[#0F1D3A]`}>
                      {entry.movementType}
                    </td>
                    <td
                      className={`${density.tableCellPad} font-mono font-bold tabular-nums ${
                        entry.quantityDelta >= 0 ? 'text-[#0D684E]' : 'text-[#6E1423]'
                      }`}
                    >
                      {entry.quantityDelta > 0 ? `+${entry.quantityDelta}` : entry.quantityDelta} غرف
                    </td>
                    <td className={`${density.tableCellPad} font-mono text-[11px]`}>
                      {entry.referenceReservationId ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('RESERVATIONS', entry.referenceReservationId!)}
                          className="text-[#6E1423] font-semibold hover:underline cursor-pointer"
                        >
                          {entry.referenceReservationId}
                        </button>
                      ) : (
                        'حركة عقد / يدوية'
                      )}
                    </td>
                    <td className={`${density.tableCellPad} text-slate-700`}>{entry.reason}</td>
                    <td className={`${density.tableCellPad} text-slate-600`}>{entry.performedBy}</td>
                    <td className={`${density.tableCellPad} font-mono text-[11px] text-slate-500`}>
                      {formatDate(entry.createdAt)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CollapsibleSection>

      {/* Section 3.C: Inventory Cell Inspector inside ContextualSideDrawer (keeps form state mounted) */}
      <ContextualSideDrawer
        open={cellInspectorDrawerOpen}
        onClose={() => setCellInspectorDrawerOpen(false)}
        title={
          activeCell
            ? `فاحص خلية المخزون الليلي — ${formatDate(activeCell.nightDate)}`
            : 'فاحص خلية المخزون الليلي'
        }
        subtitle={
          activeCell
            ? `${activeCell.contractNumber} · ${activeCell.hotelNameAr} · ${activeCell.roomTypeNameAr}`
            : undefined
        }
        testId="inventory-cell-inspector-drawer"
      >
        {activeCell ? (
          <div className="space-y-5">
            <div className="border-b border-slate-200 pb-3">
              <div className="text-xs font-mono font-bold text-[#6E1423]">
                ليلة {formatDate(activeCell.nightDate)} · {activeCell.contractNumber}
              </div>
              <h4 className="text-sm font-bold text-[#0F1D3A] mt-1">{activeCell.roomTypeNameAr}</h4>
              <p className="text-xs text-slate-600">{activeCell.hotelNameAr}</p>
            </div>

            <div className="grid grid-cols-2 gap-2.5 bg-[#FAF8F5] p-3.5 rounded-xl border border-slate-200 text-xs font-mono">
              <div>إجمالي الغرف: {activeCell.totalContracted}</div>
              <div className="text-[#0D684E] font-bold">المتاح الفعلي: {activeCell.available}</div>
              <div className="text-[#6E1423] font-bold">المستخدم (المخصص): {activeCell.allocated}</div>
              <div>المؤكد (المباع): {activeCell.confirmed}</div>
              <div className="text-amber-700">المحجوز مؤقتاً: {activeCell.reserved}</div>
              <div>
                المحرر / الموقوف: {activeCell.released} / {activeCell.blocked}
              </div>
            </div>

            {onQuickAction && activeCell.available > 0 && (
              <button
                type="button"
                onClick={() => {
                  setCellInspectorDrawerOpen(false);
                  toastBus.show(
                    `تمت تعبئة نموذج الحجز تلقائياً لليلة ${formatDate(activeCell.nightDate)}`,
                    'info'
                  );
                  onQuickAction({
                    type: 'CREATE_RESERVATION',
                    contractId: activeCell.contractId,
                    hotelId: activeCell.hotelId,
                    roomTypeId: activeCell.roomTypeId,
                    checkIn: activeCell.nightDate,
                    checkOut: addDaysToIso(activeCell.nightDate, 2),
                    buyRate: activeCell.buyRatePerNight,
                  });
                }}
                className="w-full py-2.5 px-3.5 rounded-xl bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                <CalendarPlus className="w-4 h-4 text-[#C9A84C]" />
                <span>حجز مباشر من هذه الخلية ({activeCell.available} غرف متاحة)</span>
              </button>
            )}

            <div>
              <h5 className="text-xs font-bold text-[#0F1D3A] mb-2">
                الحجوزات التي استهلكت مخزون هذه الليلة ({activeCell.consumingReservationIds.length})
              </h5>
              {activeCell.consumingReservationIds.length > 0 ? (
                <div className="space-y-2">
                  {activeCell.consumingReservationIds.map((resId) => {
                    const res = snapshot.reservations.find((r) => r.id === resId);
                    if (!res) return null;
                    const roomLine = res.rooms.find((rm) => rm.roomTypeId === activeCell.roomTypeId);
                    return (
                      <div
                        key={res.id}
                        className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <div>
                            <span className="font-mono font-bold text-[#0F1D3A]">{res.reservationNumber}</span>
                            <span className="mx-1.5">·</span>
                            <span className="font-semibold text-slate-800">{res.leadGuestName}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setCellInspectorDrawerOpen(false);
                              onNavigate('RESERVATIONS', res.id);
                            }}
                            className="text-[#6E1423] font-semibold hover:underline cursor-pointer flex items-center gap-0.5"
                          >
                            <span>فتح الحجز</span>
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2 font-mono">
                          <span>
                            الإقامة: [{formatDate(res.checkIn)}, {formatDate(res.checkOut)}) · {res.nightsCount} ليالٍ
                          </span>
                          <span className="font-bold text-[#0F1D3A]">
                            {roomLine?.roomsCount ?? res.totalRoomsCount} غرف ({res.status})
                          </span>
                        </div>
                        {res.status === 'TENTATIVE' && res.tentativeExpiresAt && (
                          <div className="text-[11px] text-amber-800 bg-amber-50 px-2 py-1 rounded border border-amber-200">
                            مهلة الحجز المؤقت: {formatDate(res.tentativeExpiresAt)} · السبب:{' '}
                            {res.notes || 'بانتظار تثبيت العميل'}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-500">لا توجد حجوزات مخصومة في هذه الليلة لهذه الغرفة.</p>
              )}
            </div>

            <form
              onSubmit={handleManualInventoryAdjust}
              className="border-t border-slate-200 pt-4 space-y-3 text-xs"
            >
              <div className="font-bold text-[#0F1D3A] flex items-center gap-1.5">
                <SlidersHorizontal className="w-4 h-4 text-[#6E1423]" />
                <span>تعديل المخزون الموثق في سجل الحركات (Inventory Ledger)</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-slate-600 mb-1">نوع الحركة</label>
                  <select
                    value={adjustType}
                    onChange={(e) =>
                      setAdjustType(
                        e.target.value as
                          | 'MANUAL_BLOCK'
                          | 'MANUAL_RELEASE'
                          | 'CONTRACT_QTY_ADJUST'
                          | 'APPROVED_ERROR_CORRECTION'
                      )
                    }
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                  >
                    <option value="MANUAL_BLOCK">إيقاف / حجب غرف (MANUAL_BLOCK)</option>
                    <option value="MANUAL_RELEASE">تحرير غرف موقوفة (MANUAL_RELEASE)</option>
                    <option value="CONTRACT_QTY_ADJUST">تعديل كمية العقد (CONTRACT_QTY_ADJUST)</option>
                    <option value="APPROVED_ERROR_CORRECTION">تصحيح خطأ معتمد (APPROVED_ERROR_CORRECTION)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">الكمية (+ أو -)</label>
                  <input
                    type="number"
                    data-testid="inventory-adjust-qty-input"
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
                  />
                </div>
              </div>
              <div>
                <label className="block text-slate-600 mb-1">سبب الحركة (إلزامي لسجل حركات المخزون)</label>
                <input
                  type="text"
                  required
                  data-testid="inventory-adjust-reason-input"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
                  placeholder="مثال: زيادة تعاقدية +2 غرف أو تصحيح خطأ معتمد..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                />
              </div>
              {adjustFeedback && (
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800 font-medium">{adjustFeedback}</div>
              )}
              <button
                type="submit"
                data-testid="submit-inventory-adjust-btn"
                className="w-full py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white font-semibold cursor-pointer"
              >
                تنفيذ وتوثيق حركة المخزون
              </button>
            </form>
          </div>
        ) : (
          <div className="text-center py-10 text-xs text-slate-500">
            انقر على أي صف في جدول المخزون اليومي لمعاينة الحجوزات المرتبطة أو إجراء تعديل مخزني موثق.
          </div>
        )}
      </ContextualSideDrawer>

      {/* COMMAND 33: Bulk Inventory Adjustment Modal */}
      <BulkInventoryAdjustmentModal
        open={showBulkAdjustModal}
        onClose={() => setShowBulkAdjustModal(false)}
        snapshot={snapshot}
        defaultContractId={invContractId}
        defaultRoomTypeId={invRoomTypeId}
        defaultStartDate={invStartDate}
        defaultEndDate={invEndDate}
        onSuccess={(msg) => setBulkAdjustFeedback(msg)}
      />
    </div>
  );
};
