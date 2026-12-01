import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  FileText,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserX,
  ArrowUpRight,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  BookingStatus,
  ConflictManualResolutionAction,
  CurrencyCode,
  CustomerReservation,
  NavigationModuleId,
  PaymentStatus,
  SupplierBookingRequest,
  SupplierBookingStatus,
} from '../types/irm';
import { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  buildMultiSupplierComparisonMatrix,
  detectMultiSupplierSourcingConflicts,
  resolveDocumentedExchangeRatePure,
} from '../services/irmEngine';
import { addDaysToIsoDate, formatDate, formatDateTime, formatMoney, getCurrentLocalIsoDate, getNightsBetween } from '../utils/formatDate';
import {
  buildCustomerBookingSummaryText,
  buildSupplierRequestText,
  buildWhatsAppHref,
  CollapsibleSection,
  ContextualSideDrawer,
  copyTextWithFeedback,
  EmptyState,
  EnterpriseFilterBar,
  EnterpriseKpiCard,
  getBookingStatusSpec,
  getPaymentStatusSpec,
  getSupplierRequestStatusSpec,
  getSupplyTypeSpec,
  StatusBadge,
  toastBus,
  UnifiedModal,
  useUiDensity,
} from '../utils/irmUiHelpers';
import { PrintableDocumentPayload } from './PrintableDocumentModal';
import { QuickEntityModal } from './QuickEntityModal';
import {
  QuickCreateHotelModal,
  QuickRecordPaymentModal,
} from './QuickEntityModals';
import { AmendReservationModal } from './AmendReservationModal';
import { UpdateReservationGuestsModal } from './UpdateReservationGuestsModal';
import {
  CreateReservationWizardModal,
  type CreateReservationWizardPreset,
} from './CreateReservationWizardModal';
import {
  CancellationAndNoShowModal,
  type CancellationModalMode,
} from './CancellationAndNoShowModal';
import type { QuickAction } from '../App';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';
import { RecordArchiveActionButton } from './ArchiveCenterView';
import { ReservationCommissionCard } from './ReservationCommissionCard';
import {
  ActiveFilterChipItem,
  EnterprisePaginationBar,
  EnterpriseWorkspaceToolbar,
  SystemPresetViewSpec,
  usePersonalizedTableWorkspace,
} from './EnterpriseWorkspaceToolbar';
import {
  ExportDatasetScope,
  RelativeDatePresetId,
  TableColumnSchema,
  getLocalReferenceTodayIso,
  resolveExportDatasetPure,
  resolveRelativeDateFilterPure,
} from '../services/personalizedWorkspaceService';
import { roleHasSinglePermission } from '../services/permissionCatalog';

const RESERVATION_TABLE_SCHEMA: TableColumnSchema[] = [
  {
    key: 'reservationNumber',
    labelAr: 'رقم الحجز',
    required: true,
    defaultVisible: true,
    defaultOrder: 1,
    defaultWidthPx: 130,
    minWidthPx: 100,
    maxWidthPx: 240,
    sortable: true,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'guestAndCustomer',
    labelAr: 'النزيل الرئيسي / العميل',
    required: true,
    defaultVisible: true,
    defaultOrder: 2,
    defaultWidthPx: 210,
    minWidthPx: 150,
    maxWidthPx: 380,
    sortable: true,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'hotelAndRooms',
    labelAr: 'الفندق والغرف',
    required: false,
    defaultVisible: true,
    defaultOrder: 3,
    defaultWidthPx: 200,
    minWidthPx: 140,
    maxWidthPx: 360,
    sortable: true,
  },
  {
    key: 'stayDates',
    labelAr: 'الدخول — الخروج',
    required: true,
    defaultVisible: true,
    defaultOrder: 4,
    defaultWidthPx: 185,
    minWidthPx: 140,
    maxWidthPx: 300,
    sortable: true,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'supplyAndHcn',
    labelAr: 'التوريد / HCN',
    required: false,
    defaultVisible: true,
    defaultOrder: 5,
    defaultWidthPx: 145,
    minWidthPx: 110,
    maxWidthPx: 260,
  },
  {
    key: 'bookingStatus',
    labelAr: 'حالة الحجز والتنبيهات',
    required: true,
    defaultVisible: true,
    defaultOrder: 6,
    defaultWidthPx: 155,
    minWidthPx: 120,
    maxWidthPx: 260,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'paymentStatus',
    labelAr: 'حالة السداد',
    required: true,
    defaultVisible: true,
    defaultOrder: 7,
    defaultWidthPx: 135,
    minWidthPx: 105,
    maxWidthPx: 240,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'totalSellAmount',
    labelAr: 'إجمالي البيع',
    required: true,
    defaultVisible: true,
    defaultOrder: 8,
    defaultWidthPx: 140,
    minWidthPx: 110,
    maxWidthPx: 240,
    sortable: true,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'paidAmount',
    labelAr: 'المحصل',
    required: false,
    defaultVisible: false,
    defaultOrder: 9,
    defaultWidthPx: 130,
    minWidthPx: 100,
    maxWidthPx: 220,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'remainingBalance',
    labelAr: 'المتبقي',
    required: true,
    defaultVisible: true,
    defaultOrder: 10,
    defaultWidthPx: 140,
    minWidthPx: 110,
    maxWidthPx: 240,
    sortable: true,
    mandatoryForAccountingExport: true,
  },
  {
    key: 'expectedNetProfit',
    labelAr: 'صافي الربح المتوقع',
    required: false,
    defaultVisible: false,
    defaultOrder: 11,
    defaultWidthPx: 145,
    minWidthPx: 110,
    maxWidthPx: 240,
    requiredPermissions: ['FINANCE_VIEW'],
  },
  {
    key: 'actions',
    labelAr: 'إجراءات فورية',
    required: true,
    defaultVisible: true,
    defaultOrder: 12,
    defaultWidthPx: 170,
    minWidthPx: 140,
    maxWidthPx: 260,
  },
];

const RESERVATION_SYSTEM_PRESETS: SystemPresetViewSpec[] = [
  {
    id: 'ALL',
    name: 'جميع الحجوزات',
    descriptionAr: 'كافة حجوزات العملاء النشطة',
    filterParams: { statusFilter: 'ALL', paymentFilter: 'ALL', supplyFilter: 'ALL', balanceMode: 'ALL' },
    relativeDatePreset: 'ALL',
  },
  {
    id: 'UPCOMING_ARRIVALS',
    name: 'وصول قادم (7 أيام)',
    descriptionAr: 'الحجوزات المنتظر دخولها خلال 7 أيام قادمة',
    filterParams: { statusFilter: 'ALL', paymentFilter: 'ALL', supplyFilter: 'ALL', balanceMode: 'ALL' },
    relativeDatePreset: 'UPCOMING_ARRIVALS',
  },
  {
    id: 'DEPARTURES',
    name: 'مغادرات اليوم',
    descriptionAr: 'الحجوزات المقرر مغادرتها اليوم',
    filterParams: { statusFilter: 'ALL', paymentFilter: 'ALL', supplyFilter: 'ALL', balanceMode: 'ALL' },
    relativeDatePreset: 'TODAY_DEPARTURES',
  },
  {
    id: 'PENDING_RESERVATIONS',
    name: 'حجوزات معلقة / تحت المهلة',
    descriptionAr: 'الحجوزات المؤقتة أو بانتظار تأكيد المورد النهائي',
    filterParams: { statusFilter: 'TENTATIVE', paymentFilter: 'ALL', supplyFilter: 'ALL', balanceMode: 'ALL' },
    relativeDatePreset: 'ALL',
  },
  {
    id: 'FINANCIAL_FOLLOWUP',
    name: 'متابعة مالية (غير مسدد)',
    descriptionAr: 'الحجوزات غير المسددة بالكامل للمتابعة والتحصيل',
    filterParams: { statusFilter: 'ALL', paymentFilter: 'UNPAID', supplyFilter: 'ALL', balanceMode: 'OUTSTANDING' },
    relativeDatePreset: 'ALL',
  },
  {
    id: 'OUTSTANDING_BALANCES',
    name: 'أرصدة مستحقة',
    descriptionAr: 'كافة الحجوزات التي عليها رصيد متبقٍ أكبر من صفر',
    filterParams: { statusFilter: 'ALL', paymentFilter: 'ALL', supplyFilter: 'ALL', balanceMode: 'OUTSTANDING' },
    relativeDatePreset: 'ALL',
  },
];

const SUPPLIER_REQUESTS_TABLE_SCHEMA: TableColumnSchema[] = [
  {
    key: 'requestNumber',
    labelAr: 'رقم الطلب',
    required: true,
    defaultVisible: true,
    defaultOrder: 1,
    defaultWidthPx: 140,
    minWidthPx: 110,
    maxWidthPx: 240,
  },
  {
    key: 'supplierName',
    labelAr: 'المورد الفندقي',
    required: true,
    defaultVisible: true,
    defaultOrder: 2,
    defaultWidthPx: 190,
    minWidthPx: 140,
    maxWidthPx: 320,
  },
  {
    key: 'hotelAndReservation',
    labelAr: 'الفندق والحجز المرتبط',
    required: true,
    defaultVisible: true,
    defaultOrder: 3,
    defaultWidthPx: 210,
    minWidthPx: 150,
    maxWidthPx: 360,
  },
  {
    key: 'stayDates',
    labelAr: 'فترة الإقامة',
    required: false,
    defaultVisible: true,
    defaultOrder: 4,
    defaultWidthPx: 175,
    minWidthPx: 130,
    maxWidthPx: 280,
  },
  {
    key: 'quotedTotal',
    labelAr: 'عرض المورد / المستهدف',
    required: true,
    defaultVisible: true,
    defaultOrder: 5,
    defaultWidthPx: 165,
    minWidthPx: 130,
    maxWidthPx: 280,
  },
  {
    key: 'statusAndDeadline',
    labelAr: 'الحالة والمهلة',
    required: true,
    defaultVisible: true,
    defaultOrder: 6,
    defaultWidthPx: 155,
    minWidthPx: 120,
    maxWidthPx: 260,
  },
  {
    key: 'actions',
    labelAr: 'إجراءات',
    required: true,
    defaultVisible: true,
    defaultOrder: 7,
    defaultWidthPx: 140,
    minWidthPx: 110,
    maxWidthPx: 220,
  },
];

const SUPPLIER_REQUEST_SYSTEM_PRESETS: SystemPresetViewSpec[] = [
  {
    id: 'ALL',
    name: 'جميع طلبات الموردين',
    filterParams: { pendingOnly: false, status: 'ALL' },
  },
  {
    id: 'PENDING_ONLY',
    name: 'المعلقة وتحت المهلة',
    filterParams: { pendingOnly: true, status: 'PENDING' },
  },
  {
    id: 'CONFIRMED_OFFERS',
    name: 'العروض المؤكدة',
    filterParams: { pendingOnly: false, status: 'CONFIRMED' },
  },
  {
    id: 'SELECTED_OFFERS',
    name: 'العروض المعتمدة للحجوزات',
    filterParams: { pendingOnly: false, status: 'SELECTED' },
  },
];

interface ReservationsAndSupplierRequestsViewProps {
  mode: 'RESERVATIONS' | 'SUPPLIER_REQUESTS';
  snapshot: IrmDatabaseSnapshot;
  selectedEntityId: string | null;
  onSelectEntity: (id: string | null) => void;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onQuickAction?: (action: QuickAction) => void;
  quickAction?: QuickAction;
  onClearQuickAction?: () => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
}

export const ReservationsAndSupplierRequestsView: React.FC<ReservationsAndSupplierRequestsViewProps> = ({
  mode,
  snapshot,
  selectedEntityId,
  onSelectEntity,
  onNavigate,
  onQuickAction,
  quickAction,
  onClearQuickAction,
  onOpenPrintModal,
}) => {
  const { tokens: density } = useUiDensity();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [paymentFilter, setPaymentFilter] = useState<'ALL' | PaymentStatus>('ALL');
  const [supplyFilter, setSupplyFilter] = useState<'ALL' | 'CONTRACT' | 'ON_REQUEST'>('ALL');
  const [balanceMode, setBalanceMode] = useState<'ALL' | 'OUTSTANDING'>('ALL');
  const [supplierPendingOnly, setSupplierPendingOnly] = useState(false);
  const [supplierStatusFilter, setSupplierStatusFilter] = useState<string>('ALL');
  const [supplierSearchQuery, setSupplierSearchQuery] = useState('');
  const [showConflictPanel, setShowConflictPanel] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showAmendModal, setShowAmendModal] = useState(false);
  const [showUpdateGuestsModal, setShowUpdateGuestsModal] = useState(false);
  const [cancellationModalMode, setCancellationModalMode] = useState<CancellationModalMode | null>(null);

  // Active User RBAC Permissions for RBAC-safe column preferences (e.g., expectedNetProfit requires FINANCE_VIEW)
  const activeUserPermissions = useMemo(() => {
    const activeUser = snapshot.users.find((u) => u.id === snapshot.activeUserId);
    const activeRole = snapshot.roles.find((r) => r.id === activeUser?.roleId);
    const rawPerms = activeRole?.permissions ?? [];
    const expanded = new Set<string>(rawPerms);
    if (roleHasSinglePermission(rawPerms, 'VIEW_FINANCE')) {
      expanded.add('FINANCE_VIEW');
      expanded.add('VIEW_FINANCE');
    }
    return Array.from(expanded);
  }, [snapshot.users, snapshot.roles, snapshot.activeUserId]);

  const [reservationSortBy, setReservationSortBy] = useState<
    'DEFAULT' | 'CHECK_IN_ASC' | 'AMOUNT_DESC' | 'BALANCE_DESC'
  >('DEFAULT');
  const [activeDetailTab, setActiveDetailTab] = useState<
    'OVERVIEW' | 'FINANCIALS' | 'SOURCING' | 'HISTORY' | 'ALL'
  >('OVERVIEW');
  const [showMoreActionsMenu, setShowMoreActionsMenu] = useState<boolean>(false);
  const [showContextualDrawer, setShowContextualDrawer] = useState<boolean>(false);
  const [showInlineDetailWorkspace, setShowInlineDetailWorkspace] = useState<boolean>(() =>
    Boolean(selectedEntityId)
  );
  const [showAllComparisonColumns, setShowAllComparisonColumns] = useState<boolean>(false);
  const [showSourcingDropdown, setShowSourcingDropdown] = useState<boolean>(false);
  const [sourcingResSearchQuery, setSourcingResSearchQuery] = useState<string>('');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageSize, setPageSize] = useState<number>(25);
  const [exportScope, setExportScope] = useState<ExportDatasetScope>('FILTERED_DATASET');

  // Connect Reservations Personalized Workspace Service (Default: SMART_TABLE concise operational table)
  const reservationsWorkspace = usePersonalizedTableWorkspace({
    module: 'RESERVATIONS',
    tableId: 'reservations_main_table',
    schema: RESERVATION_TABLE_SCHEMA,
    systemPresets: RESERVATION_SYSTEM_PRESETS,
    allowedPermissions: activeUserPermissions,
    defaultViewMode: 'SMART_TABLE',
    onApplySavedViewState: (view) => {
      const fp = view.filterParams || {};
      setStatusFilter(fp.statusFilter ?? 'ALL');
      setPaymentFilter(fp.paymentFilter ?? 'ALL');
      setSupplyFilter(fp.supplyFilter ?? 'ALL');
      setBalanceMode(fp.balanceMode ?? 'ALL');
      if (typeof view.searchQuery === 'string') {
        setSearchQuery(view.searchQuery);
      } else if (view.isSystemPreset && view.id === 'ALL') {
        setSearchQuery('');
      }
      if (fp.reservationSortBy) {
        setReservationSortBy(fp.reservationSortBy);
      } else if (view.isSystemPreset && view.id === 'ALL') {
        setReservationSortBy('DEFAULT');
      }
    },
  });

  // Connect Supplier Requests Personalized Workspace Service
  const supplierRequestsWorkspace = usePersonalizedTableWorkspace({
    module: 'SUPPLIER_REQUESTS',
    tableId: 'supplier_requests_table',
    schema: SUPPLIER_REQUESTS_TABLE_SCHEMA,
    systemPresets: SUPPLIER_REQUEST_SYSTEM_PRESETS,
    allowedPermissions: activeUserPermissions,
    defaultViewMode: 'SMART_TABLE',
    onApplySavedViewState: (view) => {
      const fp = view.filterParams || {};
      setSupplierPendingOnly(Boolean(fp.pendingOnly));
      setSupplierStatusFilter(fp.status ?? 'ALL');
      if (typeof view.searchQuery === 'string') {
        setSupplierSearchQuery(view.searchQuery);
      } else if (view.isSystemPreset && view.id === 'ALL') {
        setSupplierSearchQuery('');
      }
    },
  });

  const reservationListViewMode = reservationsWorkspace.viewMode;
  const setReservationListViewMode = reservationsWorkspace.setViewMode;

  // Create Reservation 4-Step Wizard State
  const [createWizardPreset, setCreateWizardPreset] = useState<CreateReservationWizardPreset | null>(null);
  const [quickCreatedCustomerId, setQuickCreatedCustomerId] = useState<string | null>(null);
  const [quickCreatedHotelId, setQuickCreatedHotelId] = useState<string | null>(null);
  const [quickCreatedSupplierId, setQuickCreatedSupplierId] = useState<string | null>(null);
  const [isSubmittingSourcing, setIsSubmittingSourcing] = useState(false);
  const [sourcingFieldErrors, setSourcingFieldErrors] = useState<Record<string, string>>({});

  // Stacked Floating Quick-Create & In-Place Payment Modals (never close underlying screens/forms)
  const [showQuickCustomerModal, setShowQuickCustomerModal] = useState(false);
  const [showQuickHotelModal, setShowQuickHotelModal] = useState(false);
  const [showQuickSupplierModal, setShowQuickSupplierModal] = useState(false);
  const [quickSupplierTarget, setQuickSupplierTarget] = useState<'RESERVATION' | 'SOURCING'>('RESERVATION');
  const [quickPayTarget, setQuickPayTarget] = useState<{
    reservationId: string;
    direction: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER';
    overrideSupplierId?: string;
    overrideSupplierAmount?: number;
    overrideCurrency?: CurrencyCode;
  } | null>(null);

  const liveQuickPayReservation = useMemo(() => {
    if (!quickPayTarget) return null;
    return snapshot.reservations.find((r) => r.id === quickPayTarget.reservationId) ?? null;
  }, [quickPayTarget, snapshot.reservations]);

  // Status Transition Form State
  const [targetCustomerStatus, setTargetCustomerStatus] = useState<BookingStatus>('CONFIRMED');
  const [transitionReason, setTransitionReason] = useState('');
  const [transitionHcn, setTransitionHcn] = useState('');
  const [transitionFeedback, setTransitionFeedback] = useState<string | null>(null);

  // Supplier Request Update Form State
  const [supTargetStatus, setSupTargetStatus] = useState<SupplierBookingStatus>('CONFIRMED');
  const [supQuotedTotal, setSupQuotedTotal] = useState<number>(16800);
  const [supConfirmCode, setSupConfirmCode] = useState<string>('HCN-RAK-9902');
  const [supResponseNotes, setSupResponseNotes] = useState<string>('');
  const [syncCustomerFlag, setSyncCustomerFlag] = useState<boolean>(true);
  const [supFeedback, setSupFeedback] = useState<string | null>(null);

  // Order 02: Multi-Supplier Sourcing & Comparison State
  const [comparisonReservationId, setComparisonReservationId] = useState<string>('RES-2026-103');
  const [selectionReasonInput, setSelectionReasonInput] = useState<string>(
    'اختيار العرض الأنسب من حيث السعر الإجمالي الموثق وسياسة الإلغاء والتوفر'
  );
  const [sourcingActionFeedback, setSourcingActionFeedback] = useState<string | null>(null);
  const [showAddSourcingModal, setShowAddSourcingModal] = useState<boolean>(false);
  const [newAttemptSupplierId, setNewAttemptSupplierId] = useState<string>('SUP-01');
  const [newAttemptNightlyRate, setNewAttemptNightlyRate] = useState<number>(2050);
  const [newAttemptCurrency, setNewAttemptCurrency] = useState<CurrencyCode>('MAD');
  const [newAttemptMealPlan, setNewAttemptMealPlan] = useState<string>('BB - شامل الإفطار والضرائب');
  const [newAttemptPaymentTerms, setNewAttemptPaymentTerms] = useState<string>('تحويل بنكي قبل الدخول بـ 5 أيام');
  const [newAttemptCancelPolicy, setNewAttemptCancelPolicy] = useState<string>('إلغاء مجاني حتى 7 أيام قبل الوصول');
  const [newAttemptExpiresAt, setNewAttemptExpiresAt] = useState<string>(
    () => `${addDaysToIsoDate(getCurrentLocalIsoDate(), 3)}T18:00:00Z`
  );
  const [newAttemptConfirmNo, setNewAttemptConfirmNo] = useState<string>('OPT-NEW-701');
  const [newAttemptInitialStatus, setNewAttemptInitialStatus] = useState<SupplierBookingStatus>('TENTATIVE');
  const [newAttemptNotes, setNewAttemptNotes] = useState<string>('');

  // Order 04: Conflict Resolution UI State
  const [conflictResolutionReason, setConflictResolutionReason] = useState<string>(
    'معالجة يدوية موثقة لتعارض المخزون التعاقدي وفق الأمر 04'
  );
  const [conflictFallbackSupplierId, setConflictFallbackSupplierId] = useState<string>('SUP-02');
  const [conflictFeedback, setConflictFeedback] = useState<string | null>(null);

  const [showArchivedReservations, setShowArchivedReservations] = useState<boolean>(false);

  const filteredReservations = useMemo(() => {
    const todayIso = getLocalReferenceTodayIso();
    const relRange = resolveRelativeDateFilterPure(
      reservationsWorkspace.relativeDatePreset,
      todayIso
    );

    const matched = snapshot.reservations.filter((r) => {
      if (!showArchivedReservations && r.archivedAt) return false;
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (paymentFilter !== 'ALL' && r.paymentStatus !== paymentFilter) return false;
      if (supplyFilter !== 'ALL' && r.supplyType !== supplyFilter) return false;
      if (balanceMode === 'OUTSTANDING' && r.remainingBalance <= 0) return false;

      // Dynamic Relative Date Filtering
      if (reservationsWorkspace.relativeDatePreset === 'TODAY_DEPARTURES') {
        if (r.checkOut !== todayIso) return false;
      } else if (reservationsWorkspace.relativeDatePreset !== 'ALL') {
        if (relRange.startDateIso && r.checkIn < relRange.startDateIso) return false;
        if (relRange.endDateIso && r.checkIn > relRange.endDateIso) return false;
      }

      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      const cust = snapshot.customers.find((c) => c.id === r.customerId);
      const hotel = snapshot.hotels.find((h) => h.id === r.hotelId);
      return (
        r.reservationNumber.toLowerCase().includes(q) ||
        r.leadGuestName.toLowerCase().includes(q) ||
        r.supplierConfirmationNumber.toLowerCase().includes(q) ||
        (cust?.fullName.toLowerCase().includes(q) ?? false) ||
        (hotel?.nameAr.toLowerCase().includes(q) ?? false)
      );
    });
    if (reservationSortBy === 'CHECK_IN_ASC') {
      return [...matched].sort((a, b) => a.checkIn.localeCompare(b.checkIn));
    }
    if (reservationSortBy === 'AMOUNT_DESC') {
      return [...matched].sort((a, b) => b.totalSellAmount - a.totalSellAmount);
    }
    if (reservationSortBy === 'BALANCE_DESC') {
      return [...matched].sort((a, b) => b.remainingBalance - a.remainingBalance);
    }
    return matched;
  }, [
    snapshot.reservations,
    snapshot.customers,
    snapshot.hotels,
    showArchivedReservations,
    statusFilter,
    paymentFilter,
    supplyFilter,
    balanceMode,
    reservationsWorkspace.relativeDatePreset,
    searchQuery,
    reservationSortBy,
  ]);

  const paginatedReservations = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredReservations.slice(start, start + pageSize);
  }, [filteredReservations, currentPage, pageSize]);

  const activeReservation: CustomerReservation | null = useMemo(() => {
    const id = selectedEntityId || filteredReservations[0]?.id;
    return snapshot.reservations.find((r) => r.id === id) ?? filteredReservations[0] ?? null;
  }, [selectedEntityId, filteredReservations, snapshot.reservations]);

  const filteredSupplierRequests = useMemo(() => {
    return snapshot.supplierRequests.filter((sr) => {
      if (supplierPendingOnly && sr.status !== 'REQUEST' && sr.status !== 'TENTATIVE') return false;
      if (supplierStatusFilter === 'CONFIRMED' && sr.status !== 'CONFIRMED') return false;
      if (supplierStatusFilter === 'SELECTED' && !sr.isSelectedOffer) return false;
      if (supplierStatusFilter === 'PENDING' && sr.status !== 'REQUEST' && sr.status !== 'TENTATIVE')
        return false;
      if (!supplierSearchQuery.trim()) return true;
      const q = supplierSearchQuery.toLowerCase();
      const sup = snapshot.suppliers.find((s) => s.id === sr.supplierId);
      const hot = snapshot.hotels.find((h) => h.id === sr.hotelId);
      return (
        sr.requestNumber.toLowerCase().includes(q) ||
        sr.reservationNumber.toLowerCase().includes(q) ||
        (sup?.tradeName.toLowerCase().includes(q) ?? false) ||
        (hot?.nameAr.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    snapshot.supplierRequests,
    snapshot.suppliers,
    snapshot.hotels,
    supplierPendingOnly,
    supplierStatusFilter,
    supplierSearchQuery,
  ]);

  const activeSupplierRequest: SupplierBookingRequest | null = useMemo(() => {
    const id = selectedEntityId || filteredSupplierRequests[0]?.id;
    return (
      filteredSupplierRequests.find((r) => r.id === id) ??
      snapshot.supplierRequests.find((r) => r.id === id) ??
      filteredSupplierRequests[0] ??
      null
    );
  }, [selectedEntityId, filteredSupplierRequests, snapshot.supplierRequests]);

  // Escape closes parent modals when no child floating modal is open
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showQuickCustomerModal || showQuickHotelModal || showQuickSupplierModal || quickPayTarget) return;
      if (showCreateModal) setShowCreateModal(false);
      if (showAddSourcingModal) setShowAddSourcingModal(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showCreateModal, showAddSourcingModal, showQuickCustomerModal, showQuickHotelModal, showQuickSupplierModal, quickPayTarget]);

  // Helper to open 4-step Create Reservation Wizard with optional presets
  const openCreateReservationModal = (preset?: CreateReservationWizardPreset) => {
    setQuickCreatedCustomerId(null);
    setQuickCreatedHotelId(null);
    setQuickCreatedSupplierId(null);
    setCreateWizardPreset(preset ?? null);
    setShowCreateModal(true);
  };

  // Clone / Duplicate existing reservation (keeps Customer, Contract/Hotel/Supplier, Dates, Multi-Room lines & Rates; clears Lead Guest Name)
  const openCloneReservationModal = (source: CustomerReservation) => {
    setQuickCreatedCustomerId(null);
    setQuickCreatedHotelId(null);
    setQuickCreatedSupplierId(null);
    setCreateWizardPreset({ cloneSource: source });
    setShowCreateModal(true);
    toastBus.show(`تم نسخ بيانات الحجز ${source.reservationNumber} — أكمل توزيع النزلاء في المعالج`, 'info');
  };

  // Respond to cross-module QuickActions (Create Reservation, Filter Reservations, Filter Supplier Requests)
  useEffect(() => {
    if (mode === 'RESERVATIONS' && quickAction?.type === 'CREATE_RESERVATION') {
      openCreateReservationModal({
        contractId: quickAction.contractId,
        customerId: quickAction.customerId,
        hotelId: quickAction.hotelId,
        roomTypeId: quickAction.roomTypeId,
        checkIn: quickAction.checkIn,
        checkOut: quickAction.checkOut,
        buyRate: quickAction.buyRate,
      });
      onClearQuickAction?.();
    } else if (mode === 'RESERVATIONS' && quickAction?.type === 'FILTER_RESERVATIONS') {
      if (quickAction.status) setStatusFilter(quickAction.status);
      if (quickAction.paymentStatus) setPaymentFilter(quickAction.paymentStatus);
      onClearQuickAction?.();
    } else if (mode === 'SUPPLIER_REQUESTS' && quickAction?.type === 'FILTER_SUPPLIER_REQUESTS') {
      setSupplierPendingOnly(Boolean(quickAction.pendingOnly));
      onClearQuickAction?.();
    }
  }, [mode, quickAction]);

  // Sync transition HCN field when active reservation changes
  useEffect(() => {
    if (activeReservation) {
      setTransitionHcn(activeReservation.supplierConfirmationNumber || '');
    }
  }, [activeReservation?.id, activeReservation?.supplierConfirmationNumber]);

  // Sync Supplier Request Update form fields when active supplier request changes
  useEffect(() => {
    if (activeSupplierRequest) {
      setSupTargetStatus(
        activeSupplierRequest.status === 'REQUEST' || activeSupplierRequest.status === 'TENTATIVE'
          ? 'CONFIRMED'
          : activeSupplierRequest.status
      );
      setSupQuotedTotal(activeSupplierRequest.supplierQuotedTotal);
      setSupConfirmCode(activeSupplierRequest.supplierConfirmationNumber || '');
      setSupResponseNotes(activeSupplierRequest.supplierResponseNotes || '');
    }
  }, [activeSupplierRequest?.id]);

  // Legacy single-room creation helpers replaced by CreateReservationWizardModal (Command 26 P1-A)

  const handleTransitionReservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeReservation) return;
    if (targetCustomerStatus === 'CANCELLED') {
      setCancellationModalMode('CANCELLATION');
      return;
    }
    if (targetCustomerStatus === 'NO_SHOW') {
      setCancellationModalMode('NO_SHOW');
      return;
    }
    const res = await irmRepository.transitionCustomerReservationStatus({
      reservationId: activeReservation.id,
      newStatus: targetCustomerStatus,
      reason: transitionReason,
      supplierConfirmationNumber: transitionHcn,
    });
    setTransitionFeedback(res.messageAr);
    if (res.success) {
      setTransitionReason('');
      toastBus.show(`تم تحديث حالة الحجز إلى «${getBookingStatusSpec(targetCustomerStatus).labelAr}»`, 'success');
    }
  };

  const handleQuickStatusTransition = async (newStatus: BookingStatus, defaultReason: string) => {
    if (!activeReservation) return;
    const res = await irmRepository.transitionCustomerReservationStatus({
      reservationId: activeReservation.id,
      newStatus,
      reason: defaultReason,
      supplierConfirmationNumber: transitionHcn || activeReservation.supplierConfirmationNumber,
    });
    setTransitionFeedback(res.messageAr);
    if (res.success) {
      toastBus.show(`تم تحديث حالة الحجز إلى «${getBookingStatusSpec(newStatus).labelAr}»`, 'success');
    }
  };

  const activeInventoryConflictReport = useMemo(() => {
    if (!activeReservation) return null;
    return irmRepository.analyzeReservationInventoryConflict(activeReservation.id);
  }, [activeReservation, snapshot.reservations, snapshot.contracts, snapshot.inventoryLedger]);

  const handleResolveInventoryConflictManually = async (action: ConflictManualResolutionAction) => {
    if (!activeReservation) return;
    const outcome = await irmRepository.resolveReservationInventoryConflictManually({
      reservationId: activeReservation.id,
      action,
      fallbackSupplierId: conflictFallbackSupplierId,
      reason:
        conflictResolutionReason.trim() ||
        'معالجة يدوية لتعارض المخزون التعاقدي مع الاحتفاظ بالسجل التاريخي',
    });
    setConflictFeedback(outcome.messageAr);
  };

  const handlePrintVoucherOrInvoice = (res: CustomerReservation, docType: 'BOOKING_CONFIRMATION' | 'INVOICE') => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === docType) ?? snapshot.documentTemplates[0];
    const cust = snapshot.customers.find((c) => c.id === res.customerId);
    const hotel = snapshot.hotels.find((h) => h.id === res.hotelId);
    const snap = res.historicalSnapshot;

    onOpenPrintModal({
      titleAr: docType === 'BOOKING_CONFIRMATION' ? 'وثيقة تأكيد حجز فندقي (Hotel Voucher)' : 'فاتورة حجز فندقي',
      referenceCode: res.reservationNumber,
      issueDate: res.createdAt,
      template: tpl,
      metaPairs: [
        { label: 'اسم العميل / الوكالة (لقطة تاريخية)', value: snap?.customerNameAtBooking ?? cust?.fullName ?? '—' },
        { label: 'اسم النزيل الرئيسي', value: res.leadGuestName },
        { label: 'الفندق والمدينة (لقطة تاريخية)', value: `${snap?.hotelNameArAtBooking ?? hotel?.nameAr ?? ''} — ${res.city}` },
        { label: 'تاريخ الدخول والخروج', value: `${formatDate(res.checkIn)} إلى ${formatDate(res.checkOut)} (${res.nightsCount} ليالٍ)` },
        { label: 'حالة الحجز التشغيلية', value: res.status },
        { label: 'الحالة المالية المستقلة', value: res.paymentStatus },
        { label: 'رقم تأكيد المورد HCN', value: res.supplierConfirmationNumber || 'قيد الإصدار' },
        { label: 'نوع التوريد', value: res.supplyType === 'CONTRACT' ? `من عقد مسبق (${snap?.contractNumberAtBooking ?? ''})` : 'عند الطلب On-Request' },
      ],
      columns: [
        { key: 'roomTypeNameAr', headerAr: 'نوع الغرفة' },
        { key: 'mealPlan', headerAr: 'الوجبات' },
        { key: 'roomsCount', headerAr: 'عدد الغرف' },
        { key: 'nightsCount', headerAr: 'عدد الليالي' },
        { key: 'sellRate', headerAr: 'سعر الليلة' },
        { key: 'totalSell', headerAr: 'الإجمالي' },
      ],
      rows: res.rooms.map((rm) => ({
        roomTypeNameAr: rm.roomTypeNameAr,
        mealPlan: rm.mealPlan,
        roomsCount: rm.roomsCount,
        nightsCount: rm.nightsCount,
        sellRate: docType === 'BOOKING_CONFIRMATION' ? 'مدرج بالحجز' : formatMoney(rm.sellRatePerNight, res.currency),
        totalSell: docType === 'BOOKING_CONFIRMATION' ? 'مؤكد' : formatMoney(rm.totalSellAmount, res.currency),
      })),
      summaryPairs:
        docType === 'INVOICE'
          ? [
              { label: 'إجمالي الفاتورة', value: formatMoney(res.totalSellAmount, res.currency) },
              { label: 'المبلغ المدفوع', value: formatMoney(res.paidAmount, res.currency) },
              { label: 'الرصيد المتبقي', value: formatMoney(res.remainingBalance, res.currency) },
            ]
          : [
              { label: 'إجمالي الغرف', value: `${res.totalRoomsCount} غرف` },
              { label: 'إجمالي النزلاء', value: `${res.totalGuestsCount} نزلاء` },
            ],
    });
  };

  const handleUpdateSupplierRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSupplierRequest) return;
    const res = await irmRepository.updateSupplierRequestStatus({
      requestId: activeSupplierRequest.id,
      newStatus: supTargetStatus,
      supplierQuotedTotal: supQuotedTotal,
      supplierConfirmationNumber: supConfirmCode,
      supplierResponseNotes: supResponseNotes || 'تحديث حالة الطلب بعد رد المورد',
      syncCustomerToTentativeOrConfirmed: syncCustomerFlag,
    });
    setSupFeedback(res.messageAr);
  };

  // Build guaranteed non-empty list of reservations for Multi-Supplier Sourcing (recovers from any orphaned requests)
  const sourcingReservationsList: CustomerReservation[] = useMemo(() => {
    const map = new Map<string, CustomerReservation>();
    for (const r of snapshot.reservations) {
      map.set(r.id, r);
    }
    for (const sr of snapshot.supplierRequests) {
      if (!map.has(sr.customerReservationId)) {
        const nights = Math.max(1, sr.nightsCount || getNightsBetween(sr.checkIn, sr.checkOut));
        const firstRoom = sr.rooms[0];
        const rmsCount = firstRoom?.roomsCount ?? 2;
        const rmTypeId = firstRoom?.roomTypeId ?? 'RM-RAK-DBL';
        const rmTypeName = firstRoom?.roomTypeNameAr ?? 'غرفة ديلوكس أطلس (Double)';
        map.set(sr.customerReservationId, {
          id: sr.customerReservationId,
          reservationNumber: sr.reservationNumber || sr.customerReservationId,
          createdAt: sr.sentAt.slice(0, 10),
          customerId: snapshot.customers[0]?.id ?? 'CUST-AG-03',
          customerType: 'TRAVEL_AGENCY',
          hotelId: sr.hotelId,
          city: snapshot.hotels.find((h) => h.id === sr.hotelId)?.city ?? 'مراكش',
          supplyType: 'ON_REQUEST',
          contractId: null,
          supplierId: sr.supplierId,
          selectedSupplierRequestId: sr.isSelectedOffer ? sr.id : undefined,
          selectedSupplierQuotedTotal: sr.supplierQuotedTotal,
          actualSupplyCost: sr.supplierQuotedTotal,
          checkIn: sr.checkIn,
          checkOut: sr.checkOut,
          nightsCount: nights,
          rooms: [
            {
              id: `SYN-RM-${sr.id}`,
              reservationId: sr.customerReservationId,
              roomTypeId: rmTypeId,
              roomTypeNameAr: rmTypeName,
              roomsCount: rmsCount,
              adultsCount: rmsCount * 2,
              childrenCount: 0,
              guestNames: ['رشيد العلوي (حجز قيد التوريد)'],
              mealPlan: sr.mealPlanAndServices || firstRoom?.mealPlan || 'BB - شامل الإفطار',
              buyRatePerNight: Math.round(sr.customerTargetCost / Math.max(1, rmsCount * nights)),
              sellRatePerNight: Math.round((sr.customerTargetCost * 1.25) / Math.max(1, rmsCount * nights)),
              nightsCount: nights,
              totalBuyCost: sr.customerTargetCost,
              totalSellAmount: Math.round(sr.customerTargetCost * 1.25),
            },
          ],
          totalRoomsCount: rmsCount,
          totalGuestsCount: rmsCount * 2,
          leadGuestName: 'رشيد العلوي',
          currency: sr.currency,
          exchangeRateToSAR:
            sr.currency === 'SAR'
              ? 1
              : resolveDocumentedExchangeRatePure({
                  exchangeRates: snapshot.exchangeRates,
                  fromCurrency: sr.currency,
                  toCurrency: 'SAR',
                }).rate ?? 0,
          subtotalSellAmount: Math.round(sr.customerTargetCost * 1.25),
          extraServicesAmount: 0,
          taxesAndFeesAmount: 0,
          discountAmount: 0,
          totalSellAmount: Math.round(sr.customerTargetCost * 1.25),
          totalSupplyCost: sr.customerTargetCost,
          otherExpensesAmount: 0,
          expectedGrossProfit: Math.round(sr.customerTargetCost * 0.25),
          expectedNetProfit: Math.round(sr.customerTargetCost * 0.25),
          paidAmount: 0,
          remainingBalance: Math.round(sr.customerTargetCost * 1.25),
          status: 'TENTATIVE',
          paymentStatus: 'UNPAID',
          operationalStatus: 'EXPECTED_ARRIVAL',
          tentativeExpiresAt: sr.tentativeExpiresAt,
          supplierConfirmationNumber: sr.supplierConfirmationNumber,
          notes: sr.supplierResponseNotes,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => {
      const aOffers = snapshot.supplierRequests.filter((sr) => sr.customerReservationId === a.id).length;
      const bOffers = snapshot.supplierRequests.filter((sr) => sr.customerReservationId === b.id).length;
      if (aOffers !== bOffers) return bOffers - aOffers;
      if (a.supplyType !== b.supplyType) return a.supplyType === 'ON_REQUEST' ? -1 : 1;
      return a.reservationNumber.localeCompare(b.reservationNumber);
    });
  }, [snapshot.reservations, snapshot.supplierRequests, snapshot.customers, snapshot.hotels]);

  const activeComparisonReservation = useMemo(() => {
    return (
      sourcingReservationsList.find((r) => r.id === comparisonReservationId) ??
      sourcingReservationsList.find((r) => r.supplyType === 'ON_REQUEST') ??
      sourcingReservationsList[0] ??
      null
    );
  }, [comparisonReservationId, sourcingReservationsList]);

  const handleSelectSourcingReservation = (nextResId: string) => {
    setComparisonReservationId(nextResId);
    setSourcingActionFeedback(null);
    const matchingRequests = snapshot.supplierRequests.filter(
      (sr) => sr.customerReservationId === nextResId
    );
    const preferredReq =
      matchingRequests.find((sr) => sr.isSelectedOffer) ?? matchingRequests[0] ?? null;
    if (preferredReq) {
      onSelectEntity(preferredReq.id);
    }
  };

  const madToSarRate = useMemo(() => {
    return (
      resolveDocumentedExchangeRatePure({
        exchangeRates: snapshot.exchangeRates,
        fromCurrency: 'MAD',
        toCurrency: 'SAR',
      }).rate ?? 0
    );
  }, [snapshot.exchangeRates]);

  const comparisonRows = useMemo(() => {
    if (!activeComparisonReservation) return [];
    return buildMultiSupplierComparisonMatrix({
      reservation: activeComparisonReservation,
      supplierRequests: snapshot.supplierRequests,
      suppliers: snapshot.suppliers,
      hotels: snapshot.hotels,
      madToSarRate,
    });
  }, [activeComparisonReservation, snapshot.supplierRequests, snapshot.suppliers, snapshot.hotels, madToSarRate]);

  const conflictReport = useMemo(() => {
    if (!activeComparisonReservation) return null;
    return detectMultiSupplierSourcingConflicts({
      reservation: activeComparisonReservation,
      supplierRequests: snapshot.supplierRequests,
    });
  }, [activeComparisonReservation, snapshot.supplierRequests]);

  const handleSelectSupplierOffer = async (targetRequestId: string) => {
    if (!activeComparisonReservation) return;
    const res = await irmRepository.selectSupplierOffer({
      customerReservationId: activeComparisonReservation.id,
      targetRequestId,
      selectionReason:
        selectionReasonInput.trim() ||
        'اختيار العرض الأنسب بعد المقارنة العادلة للسعر وشروط الدفع والإلغاء',
    });
    setSourcingActionFeedback(res.messageAr);
  };

  const handleDeselectSupplierOffer = async (targetRequestId: string) => {
    if (!activeComparisonReservation) return;
    const res = await irmRepository.deselectSupplierOffer({
      customerReservationId: activeComparisonReservation.id,
      targetRequestId,
      deselectionReason:
        selectionReasonInput.trim() ||
        'إلغاء اختيار المورد الموثق للتحول إلى عرض مورد بديل',
    });
    setSourcingActionFeedback(res.messageAr);
  };

  const handleCreateSourcingAttemptSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeComparisonReservation || isSubmittingSourcing) return;

    const errors: Record<string, string> = {};
    if (Number(newAttemptNightlyRate) <= 0) {
      errors.newAttemptNightlyRate = 'سعر الليلة المعروض يجب أن يكون أكبر من 0';
    }
    if (!newAttemptConfirmNo.trim()) {
      errors.newAttemptConfirmNo = 'رقم التأكيد أو العرض المبدئي مطلوب';
    }

    if (Object.keys(errors).length > 0) {
      setSourcingFieldErrors(errors);
      return;
    }

    setSourcingFieldErrors({});
    setIsSubmittingSourcing(true);

    try {
      const res = await irmRepository.createSupplierSourcingAttempt({
        customerReservationId: activeComparisonReservation.id,
        supplierId: newAttemptSupplierId,
        quotedNightlyRate: Number(newAttemptNightlyRate) || 1000,
        currency: newAttemptCurrency,
        mealPlanAndServices: newAttemptMealPlan,
        paymentTerms: newAttemptPaymentTerms,
        cancellationPolicy: newAttemptCancelPolicy,
        tentativeExpiresAt: newAttemptExpiresAt || null,
        supplierConfirmationNumber: newAttemptConfirmNo.trim(),
        initialStatus: newAttemptInitialStatus,
        supplierResponseNotes: newAttemptNotes,
      });
      setSourcingActionFeedback(res.messageAr);
      if (res.success && res.request) {
        onSelectEntity(res.request.id);
        setShowAddSourcingModal(false);
        setNewAttemptNotes('');
        toastBus.show(`تمت إضافة محاولة التوريد برقم ${res.request.requestNumber} بنجاح`, 'success');
      }
    } finally {
      setIsSubmittingSourcing(false);
    }
  };

  if (mode === 'RESERVATIONS') {
    const confirmedCount = filteredReservations.filter(
      (r) => r.status === 'CONFIRMED' || r.status === 'COMPLETED'
    ).length;
    const tentativeOrRequestCount = filteredReservations.filter(
      (r) => r.status === 'TENTATIVE' || r.status === 'REQUEST'
    ).length;
    const remainingSar = filteredReservations
      .filter((r) => r.currency === 'SAR' && r.status !== 'CANCELLED' && r.status !== 'REJECTED')
      .reduce((acc, r) => acc + Math.max(0, r.remainingBalance), 0);
    const remainingMad = filteredReservations
      .filter((r) => r.currency === 'MAD' && r.status !== 'CANCELLED' && r.status !== 'REJECTED')
      .reduce((acc, r) => acc + Math.max(0, r.remainingBalance), 0);
    const activeResFiltersCount =
      (supplyFilter !== 'ALL' ? 1 : 0) +
      (statusFilter !== 'ALL' ? 1 : 0) +
      (paymentFilter !== 'ALL' ? 1 : 0) +
      (reservationSortBy !== 'DEFAULT' ? 1 : 0);

    return (
      <div className={density.sectionGap} data-testid="reservations-module">
        {/* Header Bar */}
        <div
          className={`flex flex-wrap items-center justify-between gap-4 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}
        >
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A]">وحدة حجوزات العملاء (Customer Reservations)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              دعم متكامل للحجز من المخزون المتعاقد عليه (Contract) أو التوريد عند الطلب (On Request) مع فصل حالة الحجز عن الحالة المالية
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="open-quick-entity-modal-btn"
              onClick={() => setShowQuickCustomerModal(true)}
              className="px-3.5 py-2 rounded-lg bg-white hover:bg-[#FAF8F5] border border-[#C9A84C]/80 text-[#0F1D3A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#0D684E]" />
              <span>إضافة عميل / مورد سريع</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('SUPPLIER_REQUESTS')}
              className="px-3.5 py-2 rounded-lg bg-[#F1EFEA] hover:bg-slate-200 text-[#0F1D3A] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#6E1423]" />
              <span>طلبات الموردين المرتبطة ({snapshot.supplierRequests.length})</span>
            </button>
            <button
              type="button"
              onClick={() => openCreateReservationModal()}
              className="px-4 py-2 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#C9A84C]" />
              <span>إنشاء حجز عميل جديد</span>
            </button>
          </div>
        </div>

        {/* Executive KPI Summary Strip */}
        <div
          data-testid="reservations-kpi-strip"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <EnterpriseKpiCard
            label="الحجوزات المعروضة"
            value={`${filteredReservations.length}`}
            subtext={`من أصل ${snapshot.reservations.length} حجز مسجل`}
            tone="navy"
            compact
          />
          <EnterpriseKpiCard
            label="مؤكدة ومكتملة"
            value={`${confirmedCount}`}
            subtext="حجوزات مؤكدة أو مكتملة الإقامة"
            tone="emerald"
            compact
          />
          <EnterpriseKpiCard
            label="تحت المهلة / طلبات"
            value={`${tentativeOrRequestCount}`}
            subtext="بانتظار تأكيد نهائي أو HCN"
            tone={tentativeOrRequestCount > 0 ? 'amber' : 'slate'}
            compact
          />
          <EnterpriseKpiCard
            label="المتبقي للتحصيل (SAR / MAD)"
            value={formatMoney(remainingSar, 'SAR')}
            secondaryValue={formatMoney(remainingMad, 'MAD')}
            subtext="أرصدة الحجوزات النشطة غير المسددة"
            tone={remainingSar > 0 || remainingMad > 0 ? 'burgundy' : 'emerald'}
            compact
          />
        </div>

        {/* Order 04: Conflict Resolution UI Panel (Slim & collapsed by default so Reservations Table is the primary focal point) */}
        <div
          data-testid="booking-conflict-resolution-panel"
          className={`rounded-xl border transition-all ${
            activeInventoryConflictReport?.hasConflict
              ? 'bg-amber-50/90 border-amber-400 px-4 py-2.5 space-y-3'
              : 'bg-white border-[#E2E0D8] px-4 py-2.5 space-y-3'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldAlert
                className={`w-4 h-4 shrink-0 ${
                  activeInventoryConflictReport?.hasConflict ? 'text-[#6E1423]' : 'text-[#0D684E]'
                }`}
              />
              <span className="text-xs font-bold text-[#0F1D3A]">
                {activeInventoryConflictReport?.hasConflict && activeReservation
                  ? `تنبيه تعارض مخزني للحجز ${activeReservation.reservationNumber} (${activeInventoryConflictReport.conflictNights.length} ليالٍ) — أقصى كمية متاحة للتأكيد الفوري: ${activeInventoryConflictReport.maxConfirmableRooms} غرف`
                  : 'فاحص التعارضات المخزنية: لا توجد تعارضات حالياً'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="toggle-conflict-resolution-panel-btn"
                onClick={() => setShowConflictPanel((prev) => !prev)}
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1 cursor-pointer ${
                  activeInventoryConflictReport?.hasConflict
                    ? 'bg-[#6E1423] text-white border-[#6E1423] hover:bg-rose-900'
                    : 'bg-[#FAF8F5] hover:bg-slate-100 border-[#E2E0D8] text-slate-600'
                }`}
              >
                <span>
                  {showConflictPanel
                    ? 'طيّ تفاصيل التعارض'
                    : activeInventoryConflictReport?.hasConflict
                      ? 'عرض تفاصيل التعارض وخيارات المعالجة'
                      : 'تفاصيل فاحص التعارضات'}
                </span>
                {showConflictPanel ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {conflictFeedback && (
            <div
              data-testid="conflict-resolution-feedback"
              className="p-2.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#0F1D3A]"
            >
              {conflictFeedback}
            </div>
          )}

          {showConflictPanel && activeInventoryConflictReport?.hasConflict && activeReservation && (
            <div
              data-testid="inventory-conflict-alert"
              className="bg-white rounded-xl border border-rose-300 p-4 space-y-3 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                <span className="font-bold text-[#6E1423]">
                  ⚠️ تنبيه تعارض مخزني للحجز {activeReservation.reservationNumber} ({activeReservation.leadGuestName})
                </span>
                <span className="font-mono text-[11px] px-2.5 py-0.5 rounded bg-rose-100 text-[#6E1423] font-bold">
                  أقصى كمية متاحة للتأكيد الفوري: {activeInventoryConflictReport.maxConfirmableRooms} غرف
                </span>
              </div>

              <p className="text-slate-700 leading-relaxed">{activeInventoryConflictReport.messageAr}</p>

              {activeInventoryConflictReport.conflictNights.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-right text-[11px]">
                    <thead className="bg-[#FAF8F5] border-b border-slate-200">
                      <tr>
                        <th className="px-2.5 py-1.5">تاريخ الليلة</th>
                        <th className="px-2.5 py-1.5">نوع الغرفة</th>
                        <th className="px-2.5 py-1.5">المطلوب</th>
                        <th className="px-2.5 py-1.5">المتاح بالعقد</th>
                        <th className="px-2.5 py-1.5">العجز</th>
                        <th className="px-2.5 py-1.5">الحجوزات المتنافسة على المخزون</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono">
                      {activeInventoryConflictReport.conflictNights.map((cn) => (
                        <tr key={`${cn.nightDate}-${cn.roomTypeId}`}>
                          <td className="px-2.5 py-1.5">{formatDate(cn.nightDate)}</td>
                          <td className="px-2.5 py-1.5 font-sans">{cn.roomTypeNameAr}</td>
                          <td className="px-2.5 py-1.5 font-bold text-[#0F1D3A]">{cn.requestedRooms}</td>
                          <td className="px-2.5 py-1.5 font-bold text-[#0D684E]">{cn.availableRooms}</td>
                          <td className="px-2.5 py-1.5 font-bold text-[#6E1423]">-{cn.shortageRooms}</td>
                          <td className="px-2.5 py-1.5 font-sans">
                            {cn.competingReservationNumbers.join(' ، ') || 'مخزون محجوز مسبقاً'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    سبب المعالجة اليدوية للتعارض (يُوثق في سجل التدقيق Audit Log)
                  </label>
                  <input
                    type="text"
                    value={conflictResolutionReason}
                    onChange={(e) => setConflictResolutionReason(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    المورد البديل عند التحويل إلى طلب (On-Request)
                  </label>
                  <select
                    value={conflictFallbackSupplierId}
                    onChange={(e) => setConflictFallbackSupplierId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-white"
                  >
                    {snapshot.suppliers.map((sup) => (
                      <option key={sup.id} value={sup.id}>
                        {sup.tradeName} ({sup.defaultCurrency})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <button
                  type="button"
                  data-testid="resolve-conflict-modify-btn"
                  onClick={() => handleResolveInventoryConflictManually('MODIFY_ROOMS_TO_AVAILABLE')}
                  className="px-3.5 py-2 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                >
                  1. تعديل الغرف للمتاح ({activeInventoryConflictReport.maxConfirmableRooms} غرف) وتأكيد الحجز
                </button>
                <button
                  type="button"
                  data-testid="resolve-conflict-supplier-btn"
                  onClick={() => handleResolveInventoryConflictManually('CONVERT_TO_ON_REQUEST_SUPPLIER')}
                  className="px-3.5 py-2 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                >
                  2. التواصل مع المورد وتحويله إلى طلب (On-Request)
                </button>
                <button
                  type="button"
                  data-testid="resolve-conflict-cancel-btn"
                  onClick={() => handleResolveInventoryConflictManually('CANCEL_CONFLICTING_BOOKING')}
                  className="px-3.5 py-2 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-semibold cursor-pointer"
                >
                  3. إلغاء الحجز المتعارض (مع حفظ التاريخ التجاري)
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Enterprise Personalized Workspace Toolbar (Saved Views, Presets, Column Customizer, Relative Dates, Export Scope) */}
        <EnterpriseWorkspaceToolbar
          module="RESERVATIONS"
          tableId="reservations_main_table"
          schema={RESERVATION_TABLE_SCHEMA}
          columns={reservationsWorkspace.columns}
          savedViews={reservationsWorkspace.savedViews}
          systemPresets={RESERVATION_SYSTEM_PRESETS}
          activeViewId={reservationsWorkspace.activeViewId}
          onSelectSystemPreset={(preset) => {
            reservationsWorkspace.setActiveSavedViewId(null);
            reservationsWorkspace.setActiveViewId(preset.id);
            const fp = preset.filterParams || {};
            setStatusFilter(fp.statusFilter ?? 'ALL');
            setPaymentFilter(fp.paymentFilter ?? 'ALL');
            setSupplyFilter(fp.supplyFilter ?? 'ALL');
            setBalanceMode(fp.balanceMode ?? 'ALL');
            if (preset.id === 'ALL') {
              setSearchQuery('');
              setReservationSortBy('DEFAULT');
            }
            reservationsWorkspace.setRelativeDatePreset(preset.relativeDatePreset ?? 'ALL');
            setCurrentPage(1);
          }}
          onSelectSavedView={(view) => {
            reservationsWorkspace.setActiveViewId(view.id);
            const fp = view.filterParams || {};
            setStatusFilter(fp.statusFilter ?? 'ALL');
            setPaymentFilter(fp.paymentFilter ?? 'ALL');
            setSupplyFilter(fp.supplyFilter ?? 'ALL');
            setBalanceMode(fp.balanceMode ?? 'ALL');
            if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
            if (fp.reservationSortBy) setReservationSortBy(fp.reservationSortBy);
            reservationsWorkspace.setRelativeDatePreset(view.relativeDatePreset ?? 'ALL');
            if (view.viewMode) reservationsWorkspace.setViewMode(view.viewMode);
            setCurrentPage(1);
          }}
          onSaveNewView={(name, isDefault) => {
            reservationsWorkspace.createOrUpdateSavedView({
              name,
              isDefault,
              searchQuery,
              filterParams: {
                statusFilter,
                paymentFilter,
                supplyFilter,
                balanceMode,
                reservationSortBy,
              },
            });
          }}
          onUpdateActiveView={(viewId) => {
            const existing = reservationsWorkspace.savedViews.find((v) => v.id === viewId);
            if (!existing) return;
            reservationsWorkspace.createOrUpdateSavedView({
              id: existing.id,
              name: existing.name,
              isDefault: existing.isDefault,
              searchQuery,
              filterParams: {
                statusFilter,
                paymentFilter,
                supplyFilter,
                balanceMode,
                reservationSortBy,
              },
            });
          }}
          onRenameView={reservationsWorkspace.renameSavedView}
          onDuplicateView={reservationsWorkspace.duplicateSavedView}
          onDeleteView={reservationsWorkspace.deleteSavedView}
          onToggleDefaultView={reservationsWorkspace.toggleDefaultSavedView}
          onToggleColumnVisibility={reservationsWorkspace.toggleColumnVisibility}
          onMoveColumnOrder={reservationsWorkspace.moveColumnOrder}
          onSetColumnWidth={reservationsWorkspace.setColumnWidth}
          onResetColumns={reservationsWorkspace.resetColumnsToDefault}
          onResetWorkspace={() => {
            reservationsWorkspace.resetEntireModuleWorkspace();
            setSupplyFilter('ALL');
            setStatusFilter('ALL');
            setPaymentFilter('ALL');
            setBalanceMode('ALL');
            setReservationSortBy('DEFAULT');
            setSearchQuery('');
            setCurrentPage(1);
          }}
          viewMode={reservationListViewMode}
          onViewModeChange={setReservationListViewMode}
          showViewModeToggle={true}
          relativeDatePreset={reservationsWorkspace.relativeDatePreset}
          onRelativeDatePresetChange={(preset) => {
            reservationsWorkspace.setRelativeDatePreset(preset);
            setCurrentPage(1);
          }}
          showRelativeDateFilter={true}
          totalCount={snapshot.reservations.length}
          filteredCount={filteredReservations.length}
          exportScope={exportScope}
          onExportScopeChange={setExportScope}
          onExecuteExport={(scope) => {
            const exportPayload = resolveExportDatasetPure({
              allRows: snapshot.reservations,
              filteredRows: filteredReservations,
              schema: RESERVATION_TABLE_SCHEMA,
              columnPreferences: reservationsWorkspace.columns,
              scope,
              enforceMandatoryAccountingColumns: false,
              allowedPermissions: activeUserPermissions,
            });
            const tpl = snapshot.documentTemplates[0];
            onOpenPrintModal({
              titleAr:
                scope === 'COMPLETE_DATASET'
                  ? 'تقرير حجوزات العملاء — كامل البيانات'
                  : scope === 'VISIBLE_COLUMNS_ONLY'
                    ? 'تقرير حجوزات العملاء — الأعمدة الظاهرة المخصصة'
                    : 'تقرير حجوزات العملاء — النتائج المصفاة',
              referenceCode: `RES-EXP-${exportPayload.rows.length}`,
              issueDate: getLocalReferenceTodayIso(),
              template: tpl,
              metaPairs: [
                { label: 'نطاق التصدير', value: scope },
                { label: 'عدد السجلات', value: `${exportPayload.rows.length} حجز` },
                { label: 'عدد الأعمدة المصدرة', value: `${exportPayload.columns.length} عمود` },
              ],
              columns: exportPayload.columns
                .filter((c) => c.key !== 'actions')
                .map((c) => ({ key: c.key, headerAr: c.labelAr })),
              rows: exportPayload.rows.map((r) => {
                const cust = snapshot.customers.find((c) => c.id === r.customerId);
                const hotel = snapshot.hotels.find((h) => h.id === r.hotelId);
                return {
                  reservationNumber: r.reservationNumber,
                  guestAndCustomer: `${r.leadGuestName} (${cust?.fullName ?? ''})`,
                  hotelAndRooms: `${hotel?.nameAr ?? r.city} (${r.totalRoomsCount} غرف)`,
                  stayDates: `${formatDate(r.checkIn)} - ${formatDate(r.checkOut)}`,
                  supplyAndHcn: `${getSupplyTypeSpec(r.supplyType).labelAr} / ${r.supplierConfirmationNumber || '—'}`,
                  bookingStatus: getBookingStatusSpec(r.status).labelAr,
                  paymentStatus: getPaymentStatusSpec(r.paymentStatus).labelAr,
                  totalSellAmount: formatMoney(r.totalSellAmount, r.currency),
                  paidAmount: formatMoney(r.paidAmount, r.currency),
                  remainingBalance: formatMoney(r.remainingBalance, r.currency),
                  expectedNetProfit: formatMoney(r.expectedNetProfit, r.currency),
                };
              }),
              summaryPairs: [
                { label: 'إجمالي السجلات المصدرة', value: `${exportPayload.rows.length}` },
              ],
            });
          }}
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
            ...(supplyFilter !== 'ALL'
              ? [
                  {
                    id: 'supply',
                    labelAr: 'التوريد',
                    valueAr: supplyFilter === 'CONTRACT' ? 'من عقد' : 'عند الطلب',
                    onRemove: () => setSupplyFilter('ALL'),
                  },
                ]
              : []),
            ...(statusFilter !== 'ALL'
              ? [
                  {
                    id: 'status',
                    labelAr: 'الحالة',
                    valueAr: getBookingStatusSpec(statusFilter as BookingStatus).labelAr,
                    onRemove: () => setStatusFilter('ALL'),
                  },
                ]
              : []),
            ...(paymentFilter !== 'ALL'
              ? [
                  {
                    id: 'payment',
                    labelAr: 'السداد',
                    valueAr: getPaymentStatusSpec(paymentFilter).labelAr,
                    onRemove: () => setPaymentFilter('ALL'),
                  },
                ]
              : []),
            ...(balanceMode === 'OUTSTANDING'
              ? [
                  {
                    id: 'balanceMode',
                    labelAr: 'الأرصدة',
                    valueAr: 'أرصدة متبقية فقط (> 0)',
                    onRemove: () => setBalanceMode('ALL'),
                  },
                ]
              : []),
          ]}
          onClearAllFilters={() => {
            setSupplyFilter('ALL');
            setStatusFilter('ALL');
            setPaymentFilter('ALL');
            setBalanceMode('ALL');
            setReservationSortBy('DEFAULT');
            setSearchQuery('');
            reservationsWorkspace.setRelativeDatePreset('ALL');
            reservationsWorkspace.setActiveViewId('ALL');
            setCurrentPage(1);
          }}
        />

        {/* Search & Filter Bar (EnterpriseFilterBar) */}
        <EnterpriseFilterBar
          searchValue={searchQuery}
          onSearchChange={(val) => {
            setSearchQuery(val);
            setCurrentPage(1);
          }}
          searchPlaceholder="ابحث برقم الحجز، اسم النزيل، اسم العميل/الوكالة، أو رقم تأكيد المورد..."
          activeFiltersCount={
            activeResFiltersCount +
            (balanceMode !== 'ALL' ? 1 : 0) +
            (reservationsWorkspace.relativeDatePreset !== 'ALL' ? 1 : 0)
          }
          onResetFilters={() => {
            setSupplyFilter('ALL');
            setStatusFilter('ALL');
            setPaymentFilter('ALL');
            setBalanceMode('ALL');
            setReservationSortBy('DEFAULT');
            setSearchQuery('');
            reservationsWorkspace.setRelativeDatePreset('ALL');
            reservationsWorkspace.setActiveViewId('ALL');
            setCurrentPage(1);
          }}
        >
          <div className="flex items-center gap-1 p-1 bg-[#F1EFEA] rounded-lg border border-[#E2E0D8]">
            {(['ALL', 'CONTRACT', 'ON_REQUEST'] as const).map((sp) => (
              <button
                key={sp}
                type="button"
                onClick={() => {
                  setSupplyFilter(sp);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  supplyFilter === sp ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                }`}
              >
                {sp === 'ALL' ? 'كل التوريد' : sp === 'CONTRACT' ? 'من عقد' : 'عند الطلب'}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="تصفية حسب حالة الحجز"
            className="rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-xs font-semibold text-[#0F1D3A]"
          >
            <option value="ALL">جميع حالات الحجز</option>
            <option value="REQUEST">طلب جديد</option>
            <option value="TENTATIVE">مؤقت (تحت المهلة)</option>
            <option value="CONFIRMED">مؤكد نهائياً</option>
            <option value="CANCELLED">ملغى</option>
            <option value="NO_SHOW">عدم حضور (No-Show)</option>
            <option value="COMPLETED">مكتمل الإقامة</option>
          </select>

          <select
            value={paymentFilter}
            onChange={(e) => {
              setPaymentFilter(e.target.value as 'ALL' | PaymentStatus);
              setCurrentPage(1);
            }}
            aria-label="تصفية حسب حالة التحصيل المالي"
            className="rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-xs font-semibold text-[#0F1D3A]"
          >
            <option value="ALL">كل حالات السداد</option>
            <option value="UNPAID">غير مسدد</option>
            <option value="PARTIALLY_PAID">مسدد جزئياً</option>
            <option value="PAID">مسدد بالكامل</option>
          </select>

          <select
            data-testid="reservations-sort-select"
            value={reservationSortBy}
            onChange={(e) =>
              setReservationSortBy(
                e.target.value as 'DEFAULT' | 'CHECK_IN_ASC' | 'AMOUNT_DESC' | 'BALANCE_DESC'
              )
            }
            aria-label="فرز الحجوزات"
            className="rounded-lg border border-[#E2E0D8] bg-white px-3 py-2 text-xs font-semibold text-[#0F1D3A]"
          >
            <option value="DEFAULT">الفرز: الترتيب الافتراضي</option>
            <option value="CHECK_IN_ASC">الفرز: تاريخ الدخول الأقرب</option>
            <option value="AMOUNT_DESC">الفرز: الأعلى قيمة بيع</option>
            <option value="BALANCE_DESC">الفرز: الأعلى رصيداً متبقياً</option>
          </select>
        </EnterpriseFilterBar>

        {/* Smart Operational Data Table View (Primary Default View — Level 1 Concise Operational Workspace) */}
        {reservationListViewMode === 'SMART_TABLE' && (
          <div
            data-testid="reservations-smart-table-container"
            className="bg-white rounded-xl border border-[#E2E0D8] overflow-hidden shadow-xs"
          >
            <div className="px-4 py-2.5 bg-[#FAF8F5] border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-bold text-[#0F1D3A]">
                  الجدول التشغيلي الذكي للحجوزات ({filteredReservations.length} حجز)
                </span>
                <button
                  type="button"
                  onClick={() => setShowArchivedReservations((v) => !v)}
                  data-testid="toggle-archived-reservations-btn"
                  className={`px-2.5 py-0.5 rounded text-[11px] font-bold border transition cursor-pointer ${
                    showArchivedReservations
                      ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                      : 'bg-white text-slate-600 border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {showArchivedReservations ? 'إخفاء المؤرشف' : 'إظهار المؤرشف'}
                </button>
              </div>
              <div className="flex items-center gap-2">
                {activeReservation && (
                  <button
                    type="button"
                    data-testid="toggle-inline-reservation-detail-btn"
                    onClick={() => setShowInlineDetailWorkspace((prev) => !prev)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                      showInlineDetailWorkspace
                        ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                        : 'bg-white text-[#0F1D3A] border-[#C9A84C]'
                    }`}
                  >
                    {showInlineDetailWorkspace
                      ? `إخفاء لوحة تفاصيل الحجز (${activeReservation.reservationNumber})`
                      : `عرض لوحة تفاصيل الحجز (${activeReservation.reservationNumber})`}
                  </button>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs" data-testid="reservations-customizable-table">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    {reservationsWorkspace.orderedVisibleColumns.map(({ pref, schema }) => (
                      <th
                        key={pref.columnKey}
                        data-testid={`res-th-${pref.columnKey}`}
                        style={{
                          width: pref.widthPx ? `${pref.widthPx}px` : undefined,
                          minWidth: pref.widthPx ? `${pref.widthPx}px` : undefined,
                        }}
                        className="px-3 py-2.5 whitespace-nowrap"
                      >
                        {schema.labelAr}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {paginatedReservations.length === 0 ? (
                    <tr>
                      <td
                        colSpan={Math.max(1, reservationsWorkspace.orderedVisibleColumns.length)}
                        className="py-8 text-center"
                      >
                        <div className="flex flex-col items-center justify-center text-slate-500 text-xs font-sans">
                          <p className="font-semibold text-slate-700 mb-1">لا توجد حجوزات مطابقة لمعايير البحث</p>
                          <p className="text-[11px] text-slate-400">جرّب مسح شريط البحث أو تغيير الفلاتر المحددة</p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    paginatedReservations.map((res) => {
                      const cust = snapshot.customers.find((c) => c.id === res.customerId);
                      const hotel = snapshot.hotels.find((h) => h.id === res.hotelId);
                      const isSelected = activeReservation?.id === res.id;
                      const statusSpec = getBookingStatusSpec(res.status);
                      const paySpec = getPaymentStatusSpec(res.paymentStatus);
                      const supplySpec = getSupplyTypeSpec(res.supplyType);
                      const creditExceeded =
                        cust &&
                        cust.creditLimit > 0 &&
                        res.remainingBalance > cust.creditLimit;

                      return (
                        <tr
                          key={res.id}
                          data-testid={`smart-table-row-${res.reservationNumber}`}
                          onClick={() => {
                            onSelectEntity(res.id);
                            setTransitionFeedback(null);
                            setShowInlineDetailWorkspace(true);
                          }}
                          className={`transition-colors cursor-pointer ${
                            isSelected ? 'bg-amber-50/70 font-semibold' : 'hover:bg-slate-50'
                          }`}
                        >
                          {reservationsWorkspace.orderedVisibleColumns.map(({ pref }) => {
                            const widthStyle = {
                              width: pref.widthPx ? `${pref.widthPx}px` : undefined,
                              minWidth: pref.widthPx ? `${pref.widthPx}px` : undefined,
                            };

                            switch (pref.columnKey) {
                              case 'reservationNumber':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-bold text-[#6E1423]`}
                                  >
                                    {res.reservationNumber}
                                  </td>
                                );
                              case 'guestAndCustomer':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-sans`}
                                  >
                                    <div className="font-bold text-[#0F1D3A]">{res.leadGuestName}</div>
                                    <div className="text-[11px] text-slate-500 truncate max-w-[200px]">
                                      {cust?.fullName}
                                    </div>
                                  </td>
                                );
                              case 'hotelAndRooms':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-sans`}
                                  >
                                    <div className="font-semibold text-slate-800 truncate max-w-[200px]">
                                      {hotel?.nameAr}
                                    </div>
                                    <div className="text-[11px] text-slate-500 font-mono">
                                      {res.totalRoomsCount} غرف × {res.nightsCount} ليالٍ
                                    </div>
                                  </td>
                                );
                              case 'stayDates':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} whitespace-nowrap text-slate-700`}
                                  >
                                    {formatDate(res.checkIn)} — {formatDate(res.checkOut)}
                                  </td>
                                );
                              case 'supplyAndHcn':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-sans`}
                                  >
                                    <span
                                      className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${supplySpec.className}`}
                                    >
                                      {supplySpec.labelAr}
                                    </span>
                                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                      {res.supplierConfirmationNumber || 'بدون HCN'}
                                    </div>
                                  </td>
                                );
                              case 'bookingStatus':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-sans`}
                                  >
                                    <div className="flex flex-wrap items-center gap-1">
                                      <span
                                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusSpec.className}`}
                                      >
                                        {statusSpec.labelAr}
                                      </span>
                                      {creditExceeded && (
                                        <span
                                          title="تنبيه ائتماني: العميل تجاوز الحد الائتماني"
                                          className="px-1.5 py-0.5 rounded bg-rose-100 text-[#6E1423] border border-rose-300 text-[10px] font-bold"
                                        >
                                          ائتمان!
                                        </span>
                                      )}
                                    </div>
                                  </td>
                                );
                              case 'paymentStatus':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-sans`}
                                  >
                                    <span
                                      className={`px-2 py-0.5 rounded text-[10px] font-bold ${paySpec.className}`}
                                    >
                                      {paySpec.labelAr}
                                    </span>
                                  </td>
                                );
                              case 'totalSellAmount':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-bold text-[#0F1D3A]`}
                                  >
                                    {formatMoney(res.totalSellAmount, res.currency)}
                                  </td>
                                );
                              case 'paidAmount':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-bold text-[#0D684E]`}
                                  >
                                    {formatMoney(res.paidAmount, res.currency)}
                                  </td>
                                );
                              case 'remainingBalance':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-bold ${
                                      res.remainingBalance > 0 ? 'text-[#6E1423]' : 'text-[#0D684E]'
                                    }`}
                                  >
                                    {formatMoney(res.remainingBalance, res.currency)}
                                  </td>
                                );
                              case 'expectedNetProfit':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-bold text-[#0D684E]`}
                                  >
                                    {formatMoney(res.expectedNetProfit, res.currency)}
                                  </td>
                                );
                              case 'actions':
                                return (
                                  <td
                                    key={pref.columnKey}
                                    style={widthStyle}
                                    className={`px-3 ${density.tableCellPy} font-sans whitespace-nowrap`}
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        data-testid={`open-drawer-btn-${res.reservationNumber}`}
                                        onClick={() => {
                                          onSelectEntity(res.id);
                                          setShowContextualDrawer(true);
                                        }}
                                        className="px-2 py-1 rounded bg-[#0F1D3A] hover:bg-slate-800 text-white text-[11px] font-bold cursor-pointer"
                                      >
                                        معاينة
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setQuickPayTarget({
                                            reservationId: res.id,
                                            direction: 'INBOUND_FROM_CUSTOMER',
                                          })
                                        }
                                        className="px-2 py-1 rounded bg-[#0D684E] hover:bg-emerald-800 text-white text-[11px] font-bold cursor-pointer"
                                      >
                                        + دفعة
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handlePrintVoucherOrInvoice(res, 'BOOKING_CONFIRMATION')
                                        }
                                        className="px-2 py-1 rounded bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] text-[11px] font-semibold cursor-pointer"
                                      >
                                        Voucher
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
                    })
                  )}
                </tbody>
              </table>
            </div>

            <EnterprisePaginationBar
              currentPage={currentPage}
              pageSize={pageSize}
              totalItems={filteredReservations.length}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              tableId="reservations_main_table"
            />
          </div>
        )}

        {/* Master-Detail Split / On-Demand Level 3 Detail Workspace */}
        <div
          className={
            reservationListViewMode === 'SMART_TABLE' && !showInlineDetailWorkspace
              ? 'hidden'
              : 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
          }
        >
          {/* Reservations List (Compact Scannable Cards — Level 1 when in CARDS mode) */}
          <div
            data-testid="reservations-cards-list"
            className={`${
              reservationListViewMode === 'SMART_TABLE' ? 'hidden' : 'lg:col-span-5'
            } ${density.sectionGap}`}
          >
            {filteredReservations.length === 0 ? (
              <EmptyState
                icon={FileText}
                title="لا توجد حجوزات مطابقة"
                description="لم يتم العثور على أي حجز يطابق معايير البحث أو التصفية الحالية. يمكنك تعديل البحث أو إنشاء حجز جديد."
                actionLabel="+ حجز فردي جديد"
                onAction={() => setShowCreateModal(true)}
              />
            ) : (
              filteredReservations.map((res) => {
                const cust = snapshot.customers.find((c) => c.id === res.customerId);
                const hotel = snapshot.hotels.find((h) => h.id === res.hotelId);
                const isSelected = activeReservation?.id === res.id;

                return (
                  <button
                    key={res.id}
                    type="button"
                    data-testid={`compact-card-${res.reservationNumber}`}
                    onClick={() => {
                      onSelectEntity(res.id);
                      setTransitionFeedback(null);
                      setShowInlineDetailWorkspace(true);
                    }}
                    className={`w-full text-right ${density.listCardPadding} rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-white border-[#0F1D3A] ring-1 ring-[#0F1D3A] shadow-xs'
                        : 'bg-white border-[#E2E0D8] hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-bold text-[#6E1423]">{res.reservationNumber}</span>
                        <span className="text-[10px] font-mono text-slate-500">
                          · {res.totalRoomsCount} غرف × {res.nightsCount} ليالٍ
                        </span>
                      </div>
                      <div className="flex items-center gap-1 text-[10px]">
                        <span className={`px-2 py-0.5 rounded font-bold ${getBookingStatusSpec(res.status).className}`}>
                          {getBookingStatusSpec(res.status).labelAr}
                        </span>
                        <span className={`px-2 py-0.5 rounded font-bold ${getPaymentStatusSpec(res.paymentStatus).className}`}>
                          {getPaymentStatusSpec(res.paymentStatus).labelAr}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between gap-2 mt-1.5">
                      <h3 className="text-sm font-bold text-[#0F1D3A] truncate">{res.leadGuestName}</h3>
                      {res.remainingBalance > 0 && (
                        <span className="text-[11px] font-mono font-bold text-[#6E1423] shrink-0">
                          متبقي: {formatMoney(res.remainingBalance, res.currency)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {hotel?.nameAr} · <span className="text-slate-500">{cust?.fullName}</span>
                    </p>

                    <div className="mt-2.5 pt-2 border-t border-[#E2E0D8]/60 flex items-center justify-between text-xs tabular-nums">
                      <span className="text-slate-500 font-mono text-[11px]">
                        {formatDate(res.checkIn)} — {formatDate(res.checkOut)}
                      </span>
                      <span className="font-mono font-bold text-[#0F1D3A]">
                        {formatMoney(res.totalSellAmount, res.currency)}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Reservation Detail Panel — 3-Level Information Architecture */}
          <div
            data-testid="reservation-level3-detail-workspace"
            className={`${
              reservationListViewMode === 'SMART_TABLE' ? 'lg:col-span-12' : 'lg:col-span-7'
            } bg-white rounded-xl border border-[#E2E0D8] ${density.cardPadding} space-y-4`}
          >
            {activeReservation ? (
              <>
                {/* ===================================================================== */}
                {/* LEVEL 1: QUICK OVERVIEW & PERMANENT 1-CLICK DAILY ACTIONS HEADER      */}
                {/* ===================================================================== */}
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E0D8] pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-bold text-[#6E1423]">
                      <span>{activeReservation.reservationNumber}</span>
                      <span>·</span>
                      {activeReservation.supplyType === 'CONTRACT' && activeReservation.contractId ? (
                        <button
                          type="button"
                          onClick={() => onNavigate('CONTRACTS', activeReservation.contractId ?? undefined)}
                          className="font-sans text-[11px] px-2 py-0.5 rounded bg-[#FAF8F5] border border-slate-200 text-[#0F1D3A] hover:border-[#6E1423] hover:text-[#6E1423] inline-flex items-center gap-1 cursor-pointer transition-colors"
                          title="فتح تفاصيل العقد والمخصصات"
                        >
                          <span>من عقد ({snapshot.contracts.find((c) => c.id === activeReservation.contractId)?.contractNumber ?? ''})</span>
                          <ArrowUpRight className="w-2.5 h-2.5 text-slate-400" />
                        </button>
                      ) : (
                        <span className="font-sans text-[11px] px-2 py-0.5 rounded bg-[#FAF8F5] border border-slate-200 text-[#0F1D3A]">
                          توريد عند الطلب (On Request)
                        </span>
                      )}
                      {activeReservation.dataSource === 'PRODUCTION' && (
                        <span className="font-sans px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          تشغيلي حقيقي
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-bold text-[#0F1D3A] mt-1">{activeReservation.leadGuestName}</h3>
                    <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <span>العميل:</span>
                      <button
                        type="button"
                        onClick={() => onNavigate('CUSTOMERS', activeReservation.customerId)}
                        className="font-bold text-[#0F1D3A] hover:text-[#6E1423] hover:underline inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                        title="فتح ملف العميل / الوكالة"
                      >
                        <span>{snapshot.customers.find((c) => c.id === activeReservation.customerId)?.fullName}</span>
                        <ArrowUpRight className="w-3 h-3 text-slate-400" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigate('FINANCE', activeReservation.customerId)}
                        className="text-[10px] px-1.5 py-0.5 rounded bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                        title="كشف حساب العميل والمدفوعات"
                      >
                        كشف الحساب
                      </button>
                      <span>·</span>
                      <span>الفندق:</span>
                      <button
                        type="button"
                        onClick={() => onNavigate('HOTELS', activeReservation.hotelId)}
                        className="font-bold text-[#0F1D3A] hover:text-[#6E1423] hover:underline inline-flex items-center gap-0.5 cursor-pointer transition-colors"
                        title="فتح ملف الفندق والمخزون"
                      >
                        <span>{snapshot.hotels.find((h) => h.id === activeReservation.hotelId)?.nameAr}</span>
                        <ArrowUpRight className="w-3 h-3 text-slate-400" />
                      </button>
                      <span>·</span>
                      <span className="font-mono">
                        {formatDate(activeReservation.checkIn)} — {formatDate(activeReservation.checkOut)} ({activeReservation.totalRoomsCount} غرف × {activeReservation.nightsCount} ليالٍ)
                      </span>
                    </p>
                  </div>

                  {/* Permanent 1-Click Daily Operations Bar with Visual Hierarchy & Organized Secondary Menu (2.E & 2.F) */}
                  <div className="flex flex-wrap items-center gap-1.5 relative">
                    {/* Primary Action #1: Add Payment */}
                    <button
                      type="button"
                      data-testid="add-reservation-payment-btn"
                      onClick={() =>
                        setQuickPayTarget({
                          reservationId: activeReservation.id,
                          direction: 'INBOUND_FROM_CUSTOMER',
                        })
                      }
                      className="px-3.5 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5 text-[#C9A84C]" />
                      <span>+ إضافة دفعة</span>
                    </button>

                    {/* Primary Action #1B: Safe Reservation Amendment (COMMAND 24 P0-B) */}
                    {(() => {
                      const canAmendStatus =
                        activeReservation.status === 'REQUEST' ||
                        activeReservation.status === 'TENTATIVE' ||
                        activeReservation.status === 'CONFIRMED';
                      return (
                        <button
                          type="button"
                          data-testid="open-amend-reservation-btn"
                          disabled={!canAmendStatus}
                          title={
                            canAmendStatus
                              ? 'تعديل بيانات الحجز بشكل آمن وذري مع مراجعة أثر المخزون والمالية'
                              : `لا يمكن تعديل الحجز في حالته النهائية (${activeReservation.status})`
                          }
                          onClick={() => {
                            if (!canAmendStatus) return;
                            setShowMoreActionsMenu(false);
                            setShowAmendModal(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Edit3 className="w-3.5 h-3.5 text-[#C9A84C]" />
                          <span>تعديل الحجز</span>
                        </button>
                      );
                    })()}

                    {/* Primary Action #1C: Manage / Complete Guest Roster (COMMAND 29 P1-D) */}
                    {(() => {
                      const canEditGuests =
                        activeReservation.status !== 'CANCELLED' &&
                        activeReservation.status !== 'REJECTED' &&
                        activeReservation.status !== 'EXPIRED';
                      return (
                        <button
                          type="button"
                          data-testid="open-update-guests-btn"
                          disabled={!canEditGuests}
                          title="إدارة أو استكمال أسماء النزلاء وتوزيعهم على الغرف دون تعديل الأسعار أو المخزون"
                          onClick={() => {
                            if (!canEditGuests) return;
                            setShowMoreActionsMenu(false);
                            setShowUpdateGuestsModal(true);
                          }}
                          className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          <Users className="w-3.5 h-3.5 text-[#0D684E]" />
                          <span>استكمال النزلاء</span>
                        </button>
                      );
                    })()}

                    {/* Primary Action #2: Quick Confirm / Complete */}
                    {(activeReservation.status === 'REQUEST' || activeReservation.status === 'TENTATIVE') && (
                      <button
                        type="button"
                        data-testid="quick-confirm-reservation-btn"
                        onClick={() =>
                          handleQuickStatusTransition('CONFIRMED', 'تأكيد نهائي سريع وموثق للحجز')
                        }
                        className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#C9A84C]" />
                        <span>تأكيد نهائي سريع</span>
                      </button>
                    )}

                    {/* Primary Action #2B: Cancellation & Penalty Settlement (COMMAND 30 P1-E) */}
                    {(activeReservation.status === 'REQUEST' ||
                      activeReservation.status === 'TENTATIVE' ||
                      activeReservation.status === 'CONFIRMED') && (
                      <button
                        type="button"
                        data-testid="open-cancel-reservation-modal-btn"
                        onClick={() => {
                          setShowMoreActionsMenu(false);
                          setCancellationModalMode('CANCELLATION');
                        }}
                        className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-300 text-rose-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5 text-rose-700" />
                        <span>إلغاء / تسوية غرامة</span>
                      </button>
                    )}

                    {/* Primary Action #2C: Record Documented No-Show (COMMAND 30 P1-E) */}
                    {(activeReservation.status === 'CONFIRMED' || activeReservation.status === 'TENTATIVE') &&
                      activeReservation.operationalStatus !== 'CHECKED_IN' &&
                      activeReservation.operationalStatus !== 'CHECKED_OUT' && (
                        <button
                          type="button"
                          data-testid="open-noshow-reservation-modal-btn"
                          onClick={() => {
                            setShowMoreActionsMenu(false);
                            setCancellationModalMode('NO_SHOW');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <UserX className="w-3.5 h-3.5 text-amber-700" />
                          <span>تسجيل عدم حضور (No-Show)</span>
                        </button>
                      )}

                    {/* Primary Action #2D: Waive / Reduce Penalty on Cancelled or No-Show Booking (COMMAND 30 P1-E) */}
                    {activeReservation.cancellationOutcome &&
                      activeReservation.cancellationOutcome.finalCustomerPenaltyAmount > 0 && (
                        <button
                          type="button"
                          data-testid="open-waive-penalty-modal-btn"
                          onClick={() => {
                            setShowMoreActionsMenu(false);
                            setCancellationModalMode('WAIVE_PENALTY');
                          }}
                          className="px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 border border-indigo-300 text-indigo-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5 text-indigo-700" />
                          <span>إعفاء / تخفيض غرامة</span>
                        </button>
                      )}

                    {/* Primary Action #3: Voucher */}
                    <button
                      type="button"
                      data-testid="print-voucher-btn"
                      onClick={() => handlePrintVoucherOrInvoice(activeReservation, 'BOOKING_CONFIRMATION')}
                      className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-[#0F1D3A] text-[#0F1D3A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#6E1423]" />
                      <span>قسيمة Voucher</span>
                    </button>

                    {/* Primary Action #4: Contextual Side Drawer (2.F) */}
                    <button
                      type="button"
                      data-testid="open-contextual-drawer-btn"
                      onClick={() => setShowContextualDrawer(true)}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-[#C9A84C] text-[#0F1D3A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <span>معاينة سياقية (Drawer)</span>
                    </button>

                    {/* Organized Secondary Actions Menu (2.E: Less frequent actions grouped cleanly) */}
                    <div className="relative">
                      <button
                        type="button"
                        data-testid="more-quick-actions-btn"
                        aria-expanded={showMoreActionsMenu}
                        onClick={() => setShowMoreActionsMenu((prev) => !prev)}
                        className="px-2.5 py-1.5 rounded-lg bg-[#F1EFEA] hover:bg-slate-200 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <span>إجراءات إضافية</span>
                        <ChevronDown className="w-3.5 h-3.5" />
                      </button>

                      {showMoreActionsMenu && (
                        <div
                          data-testid="more-quick-actions-menu"
                          className="absolute left-0 top-full mt-1.5 w-56 bg-white rounded-xl border border-slate-200 shadow-xl divide-y divide-slate-100 z-40 text-xs"
                        >
                          <button
                            type="button"
                            data-testid="action-print-invoice-btn"
                            onClick={() => {
                              setShowMoreActionsMenu(false);
                              handlePrintVoucherOrInvoice(activeReservation, 'INVOICE');
                            }}
                            className="w-full text-right px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-[#0F1D3A] font-semibold cursor-pointer"
                          >
                            <span>إصدار فاتورة العميل (Invoice)</span>
                            <FileText className="w-3.5 h-3.5 text-[#6E1423]" />
                          </button>
                          <button
                            type="button"
                            data-testid="action-clone-reservation-btn"
                            onClick={() => {
                              setShowMoreActionsMenu(false);
                              openCloneReservationModal(activeReservation);
                            }}
                            className="w-full text-right px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-[#0F1D3A] font-semibold cursor-pointer"
                          >
                            <span>تكرار / نسخ الحجز (Clone)</span>
                            <Copy className="w-3.5 h-3.5 text-[#0D684E]" />
                          </button>
                          <button
                            type="button"
                            data-testid="action-customer-statement-btn"
                            onClick={() => {
                              setShowMoreActionsMenu(false);
                              onNavigate('FINANCE', activeReservation.customerId);
                            }}
                            className="w-full text-right px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-[#0F1D3A] font-semibold cursor-pointer"
                          >
                            <span>كشف حساب العميل في المالية</span>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#0F1D3A]" />
                          </button>
                          <button
                            type="button"
                            data-testid="action-compare-suppliers-btn"
                            onClick={() => {
                              setShowMoreActionsMenu(false);
                              setComparisonReservationId(activeReservation.id);
                              onNavigate('SUPPLIER_REQUESTS');
                            }}
                            className="w-full text-right px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between text-[#6E1423] font-semibold cursor-pointer"
                          >
                            <span>شاشة مقارنة عروض الموردين</span>
                            <Send className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Level 1 Compact Status, Financial KPIs & 1-Click Broker Communication Bar */}
                {(() => {
                  const cust = snapshot.customers.find((c) => c.id === activeReservation.customerId);
                  const hotel = snapshot.hotels.find((h) => h.id === activeReservation.hotelId);
                  const summaryMsg = buildCustomerBookingSummaryText({
                    reservation: activeReservation,
                    hotel,
                    customer: cust,
                    businessProfile: snapshot.businessProfile,
                  });
                  return (
                    <div className="space-y-3">
                      {/* Concise 4-Box Operational & Financial Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#FAF8F5] p-3 rounded-xl border border-[#E2E0D8] text-xs">
                        <div>
                          <span className="text-slate-500 text-[11px] block">حالة الحجز والسداد</span>
                          <div className="flex flex-wrap items-center gap-1 mt-1">
                            <span
                              className={`inline-flex px-2 py-0.5 rounded font-bold text-[11px] ${
                                getBookingStatusSpec(activeReservation.status).className
                              }`}
                            >
                              {getBookingStatusSpec(activeReservation.status).labelAr}
                            </span>
                            <span
                              className={`inline-flex px-2 py-0.5 rounded font-bold text-[11px] ${
                                getPaymentStatusSpec(activeReservation.paymentStatus).className
                              }`}
                            >
                              {getPaymentStatusSpec(activeReservation.paymentStatus).labelAr}
                            </span>
                          </div>
                        </div>

                        <div className="font-mono tabular-nums">
                          <span className="text-slate-500 font-sans text-[11px] block">إجمالي البيع (ثابت)</span>
                          <span className="text-sm font-bold text-[#0F1D3A] mt-0.5 block">
                            {formatMoney(activeReservation.totalSellAmount, activeReservation.currency)}
                          </span>
                        </div>

                        <div className="font-mono tabular-nums">
                          <span className="text-slate-500 font-sans text-[11px] block">المتبقي على العميل</span>
                          <span
                            className={`text-sm font-bold mt-0.5 block ${
                              activeReservation.remainingBalance > 0 ? 'text-[#6E1423]' : 'text-[#0D684E]'
                            }`}
                          >
                            {formatMoney(activeReservation.remainingBalance, activeReservation.currency)}
                          </span>
                        </div>

                        <div className="font-mono tabular-nums">
                          <span className="text-slate-500 font-sans text-[11px] block">تأكيد المورد (HCN) والربح</span>
                          <div className="flex items-center justify-between gap-1 mt-0.5">
                            <span className="font-bold text-xs text-[#6E1423] truncate">
                              {activeReservation.supplierConfirmationNumber || 'بانتظار التأكيد'}
                            </span>
                            <span className="font-bold text-xs text-[#0D684E]">
                              +{formatMoney(activeReservation.expectedNetProfit, activeReservation.currency)}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* 1-Click Broker Communication Strip */}
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-emerald-50/40 border border-emerald-200/70 text-xs">
                        <span className="font-semibold text-[#0F1D3A]">
                          مشاركة فورية مع العميل / النزيل:
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <a
                            href={buildWhatsAppHref(cust?.phone, summaryMsg)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1.5"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>إرسال ملخص واتساب</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => copyTextWithFeedback(summaryMsg, 'تم نسخ ملخص تأكيد الحجز الجاهز للإرسال')}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-[#0F1D3A] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5 text-[#0D684E]" />
                            <span>نسخ ملخص الحجز</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              copyTextWithFeedback(
                                activeReservation.supplierConfirmationNumber || activeReservation.reservationNumber,
                                activeReservation.supplierConfirmationNumber
                                  ? `تم نسخ رقم التأكيد HCN: ${activeReservation.supplierConfirmationNumber}`
                                  : `تم نسخ رقم الحجز: ${activeReservation.reservationNumber}`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-[#6E1423] font-mono font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Copy className="w-3 h-3" />
                            <span>
                              {activeReservation.supplierConfirmationNumber
                                ? `نسخ HCN (${activeReservation.supplierConfirmationNumber})`
                                : `نسخ ${activeReservation.reservationNumber}`}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* ===================================================================== */}
                {/* LEVEL 2 & LEVEL 3: NESTED PROGRESSIVE DISCLOSURE TABS                 */}
                {/* ===================================================================== */}
                {(() => {
                  const linkedPayCount = snapshot.payments.filter(
                    (p) => p.reservationId === activeReservation.id
                  ).length;
                  const linkedSupReqCount = snapshot.supplierRequests.filter(
                    (r) => r.customerReservationId === activeReservation.id
                  ).length;
                  return (
                    <div
                      data-testid="reservation-detail-tabs"
                      role="tablist"
                      className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F1EFEA] border border-slate-200/80 text-xs"
                    >
                      {(
                        [
                          { id: 'OVERVIEW', label: '1. النظرة العامة والغرف' },
                          { id: 'FINANCIALS', label: `2. المالية والدفعات (${linkedPayCount})` },
                          { id: 'SOURCING', label: `3. التوريد والموردون (${linkedSupReqCount})` },
                          { id: 'HISTORY', label: '4. اللقطة التاريخية والتدقيق' },
                          { id: 'ALL', label: 'عرض شامل (الكل)' },
                        ] as const
                      ).map((tab) => (
                        <button
                          key={tab.id}
                          type="button"
                          role="tab"
                          aria-selected={activeDetailTab === tab.id}
                          data-testid={`res-detail-tab-${tab.id}`}
                          onClick={() => setActiveDetailTab(tab.id)}
                          className={`px-3 py-1.5 rounded-lg font-bold transition-colors cursor-pointer ${
                            activeDetailTab === tab.id
                              ? 'bg-[#0F1D3A] text-white shadow-xs'
                              : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white/60'
                          }`}
                        >
                          {tab.label}
                        </button>
                      ))}
                    </div>
                  );
                })()}

                {/* TAB 2 & 3: FINANCIALS & SOURCING — Independent Price Protection Breakdown (Order 02 Section 6) */}
                <div
                  className={
                    activeDetailTab === 'FINANCIALS' ||
                    activeDetailTab === 'SOURCING' ||
                    activeDetailTab === 'ALL'
                      ? 'bg-[#FAF8F5] p-4 rounded-xl border border-slate-200 space-y-3'
                      : 'hidden'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-[#0F1D3A]">
                      فصل وحماية الأسعار المستقلة (الأمر 02 القسم 6 — لا يُستبدل سعر البيع بسعر الشراء تلقائياً)
                    </h4>
                    <span className="text-[11px] font-mono text-slate-600">
                      عملة الحجز: {activeReservation.currency} · سعر الصرف الموثق للريال: {activeReservation.exchangeRateToSAR}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs font-mono tabular-nums">
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-slate-500 font-sans text-[11px]">1. سعر البيع للعميل (ثابت)</div>
                      <div className="text-sm font-bold text-[#0F1D3A] mt-0.5">
                        {formatMoney(activeReservation.totalSellAmount, activeReservation.currency)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-slate-500 font-sans text-[11px]">2. سعر المورد المختار</div>
                      <div className="text-sm font-bold text-[#6E1423] mt-0.5">
                        {formatMoney(
                          activeReservation.selectedSupplierQuotedTotal ?? activeReservation.totalSupplyCost,
                          activeReservation.currency
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                      <div className="text-slate-500 font-sans text-[11px]">3. تكلفة التوريد الفعلية</div>
                      <div className="text-sm font-bold text-slate-800 mt-0.5">
                        {formatMoney(
                          activeReservation.actualSupplyCost ?? activeReservation.totalSupplyCost,
                          activeReservation.currency
                        )}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-emerald-50/50 border border-emerald-200">
                      <div className="text-slate-600 font-sans text-[11px]">4. صافي الربح المحقق</div>
                      <div className="text-sm font-bold text-[#0D684E] mt-0.5">
                        {formatMoney(activeReservation.expectedNetProfit, activeReservation.currency)}
                      </div>
                    </div>
                    <div className="p-2.5 rounded-lg bg-rose-50/40 border border-rose-200">
                      <div className="text-slate-600 font-sans text-[11px]">5. المتبقي على العميل</div>
                      <div className="text-sm font-bold text-[#6E1423] mt-0.5">
                        {formatMoney(activeReservation.remainingBalance, activeReservation.currency)}
                      </div>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-700 bg-white px-3 py-2 rounded-lg border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      <strong>قرار اختيار المورد الموثق:</strong>{' '}
                      {activeReservation.sourcingSelectionReason || 'توريد مباشر حسب شروط الحجز المعتمدة'}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setComparisonReservationId(activeReservation.id);
                        onNavigate('SUPPLIER_REQUESTS');
                      }}
                      className="text-[#6E1423] font-bold hover:underline cursor-pointer"
                    >
                      فتح شاشة مقارنة عروض الموردين ({snapshot.supplierRequests.filter((r) => r.customerReservationId === activeReservation.id).length})
                    </button>
                  </div>
                </div>

                {/* TAB 4 (LEVEL 3): Immutable Historical Commercial Snapshot Card */}
                {activeReservation.historicalSnapshot && (
                  <div
                    data-testid="historical-snapshot-card"
                    className={
                      activeDetailTab === 'HISTORY' || activeDetailTab === 'ALL'
                        ? 'bg-[#FAF8F5] p-4 rounded-xl border border-amber-300/80 space-y-2.5 text-xs'
                        : 'hidden'
                    }
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-[#0F1D3A]">
                        اللقطة التجارية التاريخية المجمدة وقت الحجز (الأمر 04 القسم 2 — محمية ضد التعديل الرجعي)
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        تاريخ التجميد: {formatDateTime(activeReservation.historicalSnapshot.capturedAt)}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[11px]">
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="text-slate-500 block">اسم الفندق وقت الحجز:</span>
                        <span className="font-bold text-[#0F1D3A]">
                          {activeReservation.historicalSnapshot.hotelNameArAtBooking}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="text-slate-500 block">المورد وقت التعاقد/الحجز:</span>
                        <span className="font-bold text-[#0F1D3A]">
                          {activeReservation.historicalSnapshot.supplierTradeNameAtBooking}
                        </span>
                      </div>
                      <div className="p-2 rounded-lg bg-white border border-slate-200">
                        <span className="text-slate-500 block">العميل وشروط العقد وقت العملية:</span>
                        <span className="font-bold text-[#0F1D3A]">
                          {activeReservation.historicalSnapshot.customerNameAtBooking}
                        </span>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-600 pt-1">
                      <span>
                        سعر الشراء المجمد/ليلة:{' '}
                        <strong>
                          {formatMoney(
                            activeReservation.historicalSnapshot.buyRatePerNightAtBooking,
                            activeReservation.historicalSnapshot.currencyAtBooking
                          )}
                        </strong>
                      </span>
                      <span>
                        سعر البيع المجمد/ليلة:{' '}
                        <strong>
                          {formatMoney(
                            activeReservation.historicalSnapshot.sellRatePerNightAtBooking,
                            activeReservation.historicalSnapshot.currencyAtBooking
                          )}
                        </strong>
                      </span>
                      <span>
                        سعر الصرف وقت العملية: <strong>{activeReservation.historicalSnapshot.exchangeRateToSARAtBooking}</strong>
                      </span>
                    </div>
                  </div>
                )}

                {/* TAB 3 (LEVEL 2): Dedicated Sourcing & Linked Supplier Offers Summary */}
                {(() => {
                  const linkedRequests = snapshot.supplierRequests.filter(
                    (sr) => sr.customerReservationId === activeReservation.id
                  );
                  const contractObj = activeReservation.contractId
                    ? snapshot.contracts.find((c) => c.id === activeReservation.contractId)
                    : null;
                  const supplierObj = snapshot.suppliers.find(
                    (s) => s.id === (activeReservation.supplierId || contractObj?.supplierId)
                  );
                  return (
                    <div
                      data-testid="reservation-sourcing-panel"
                      className={
                        activeDetailTab === 'SOURCING' || activeDetailTab === 'ALL'
                          ? 'bg-white p-4 rounded-xl border border-slate-200 space-y-3 text-xs'
                          : 'hidden'
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div>
                          <h4 className="font-bold text-[#0F1D3A]">
                            تفاصيل التوريد والمورد المعتمد وعروض الموردين ({linkedRequests.length})
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            المورد الحالي: <strong className="text-[#0F1D3A]">{supplierObj?.tradeName ?? 'غير محدد'}</strong> · رقم تأكيد المورد (HCN):{' '}
                            <strong className="font-mono text-[#6E1423]">
                              {activeReservation.supplierConfirmationNumber || 'بانتظار التأكيد'}
                            </strong>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setComparisonReservationId(activeReservation.id);
                              setNewAttemptSupplierId(snapshot.suppliers[0]?.id ?? '');
                              setNewAttemptNightlyRate(activeReservation.rooms[0]?.buyRatePerNight || 1200);
                              setNewAttemptCurrency(activeReservation.currency);
                              setNewAttemptConfirmNo(`OPT-${activeReservation.reservationNumber.slice(-4)}-${Date.now().toString().slice(-3)}`);
                              setSourcingFieldErrors({});
                              setShowAddSourcingModal(true);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shadow-xs"
                          >
                            <Plus className="w-3.5 h-3.5 text-[#C9A84C]" />
                            <span>+ طلب تسعير / عرض جديد</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setComparisonReservationId(activeReservation.id);
                              onNavigate('SUPPLIER_REQUESTS');
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Send className="w-3.5 h-3.5 text-[#C9A84C]" />
                            <span>مصفوفة المقارنة</span>
                          </button>
                        </div>
                      </div>

                      {linkedRequests.length > 0 ? (
                        <div className="overflow-x-auto border border-slate-200 rounded-lg">
                          <table className="w-full text-right text-[11px]">
                            <thead className="bg-[#FAF8F5] border-b border-slate-200">
                              <tr>
                                <th className="px-2.5 py-1.5">رقم الطلب</th>
                                <th className="px-2.5 py-1.5">المورد</th>
                                <th className="px-2.5 py-1.5">حالة العرض</th>
                                <th className="px-2.5 py-1.5">إجمالي عرض المورد</th>
                                <th className="px-2.5 py-1.5">الاختيار</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {linkedRequests.map((sr) => {
                                const sup = snapshot.suppliers.find((s) => s.id === sr.supplierId);
                                const spec = getSupplierRequestStatusSpec(sr.status);
                                return (
                                  <tr key={sr.id} className={sr.isSelectedOffer ? 'bg-emerald-50/50 font-semibold' : ''}>
                                    <td className="px-2.5 py-1.5 font-mono font-bold text-[#6E1423]">{sr.requestNumber}</td>
                                    <td className="px-2.5 py-1.5">{sup?.tradeName}</td>
                                    <td className="px-2.5 py-1.5">
                                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${spec.className}`}>
                                        {spec.labelAr}
                                      </span>
                                    </td>
                                    <td className="px-2.5 py-1.5 font-mono font-bold">
                                      {formatMoney(sr.supplierQuotedTotal, sr.currency)}
                                    </td>
                                    <td className="px-2.5 py-1.5">
                                      {sr.isSelectedOffer ? (
                                        <span className="text-[#0D684E] font-bold">العرض المعتمد</span>
                                      ) : (
                                        <span className="text-slate-500">محفوظ في التاريخ</span>
                                      )}
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-600 bg-[#FAF8F5] p-3 rounded-lg border border-slate-200">
                          {contractObj
                            ? `هذا الحجز مخصص مباشرة من مخزون العقد (${contractObj.contractNumber}) مع المورد (${supplierObj?.tradeName ?? ''}).`
                            : 'لا توجد طلبات موردين مسجلة بعد لهذا الحجز.'}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* TAB 4 (LEVEL 3): Reservation Audit Log Records */}
                {(() => {
                  const resLogs = snapshot.auditLogs.filter(
                    (log) =>
                      log.entityId === activeReservation.id ||
                      log.reason.includes(activeReservation.reservationNumber) ||
                      log.newValue.includes(activeReservation.reservationNumber)
                  );
                  return (
                    <div
                      data-testid="reservation-audit-log-panel"
                      className={
                        activeDetailTab === 'HISTORY' || activeDetailTab === 'ALL'
                          ? 'bg-white p-4 rounded-xl border border-slate-200 space-y-2.5 text-xs'
                          : 'hidden'
                      }
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="font-bold text-[#0F1D3A]">
                          سجل التدقيق والعمليات التاريخية للحجز ({resLogs.length})
                        </h4>
                        <span className="text-[11px] text-slate-500">محمي ضد الحذف أو التعديل</span>
                      </div>
                      {resLogs.length > 0 ? (
                        <div className="space-y-1.5 max-h-48 overflow-y-auto">
                          {resLogs.map((log) => (
                            <div
                              key={log.id}
                              className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div>
                                <span className="font-mono font-bold text-[#6E1423]">{log.actionType}</span>
                                <span className="mx-1.5 text-slate-400">·</span>
                                <span className="text-slate-700">{log.reason || log.newValue}</span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-500">
                                {formatDateTime(log.timestamp)} — {log.userName}
                              </span>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-500">
                          لا توجد قيود تدقيق إضافية مسجلة بعد على هذا الحجز.
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* TAB 1 (LEVEL 2): Rooms, Guests & Tax Breakdown */}
                <div
                  className={
                    activeDetailTab === 'OVERVIEW' || activeDetailTab === 'ALL' ? 'space-y-3' : 'hidden'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-xs font-bold text-[#0F1D3A]">
                        تفاصيل الغرف والنزلاء والليالي ({activeReservation.totalRoomsCount} غرفة ·{' '}
                        {activeReservation.guests?.length ?? activeReservation.totalGuestsCount} نزيل مسمّى)
                      </h4>
                      {(() => {
                        const namedCnt =
                          activeReservation.guests && activeReservation.guests.length > 0
                            ? activeReservation.guests.length
                            : activeReservation.rooms.reduce((s, r) => s + (r.guestNames?.length ?? 0), 0);
                        const allLinesNamed = activeReservation.rooms.every(
                          (rm) =>
                            (activeReservation.guests ?? []).some((g) => g.roomLineId === rm.id) ||
                            (rm.guestNames?.length ?? 0) > 0
                        );
                        const isComplete = namedCnt >= activeReservation.totalRoomsCount && allLinesNamed;
                        const isLeadOnly = namedCnt <= 1 && activeReservation.totalRoomsCount > 1;
                        return (
                          <span
                            data-testid="reservation-guest-completeness-badge"
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              isComplete
                                ? 'bg-emerald-50 text-[#0D684E] border-emerald-200'
                                : 'bg-amber-50 text-amber-900 border-amber-200'
                            }`}
                          >
                            {isComplete
                              ? 'قائمة النزلاء مكتملة'
                              : isLeadOnly
                                ? 'نزيل رئيسي فقط — بانتظار استكمال الأسماء'
                                : 'قائمة نزلاء جزئية'}
                          </span>
                        );
                      })()}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {activeReservation.status !== 'CANCELLED' &&
                        activeReservation.status !== 'REJECTED' &&
                        activeReservation.status !== 'EXPIRED' && (
                          <button
                            type="button"
                            data-testid="rooms-card-update-guests-btn"
                            onClick={() => setShowUpdateGuestsModal(true)}
                            className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Users className="w-3 h-3 text-[#C9A84C]" />
                            <span>إدارة / استكمال النزلاء</span>
                          </button>
                        )}
                      {(activeReservation.taxesAndFeesAmount > 0 || activeReservation.taxBreakdown) && (
                        <span className="text-[11px] font-mono px-2.5 py-1 rounded-lg bg-[#FAF8F5] border border-slate-200 text-slate-700">
                          الضرائب والرسوم:{' '}
                          <strong>
                            {formatMoney(activeReservation.taxesAndFeesAmount, activeReservation.currency)}
                          </strong>
                          {activeReservation.taxBreakdown &&
                            ` (${activeReservation.taxBreakdown.sellPricesIncludeTax ? 'البيع شامل الضريبة' : `+${activeReservation.taxBreakdown.appliedSellTaxPercent}%`})`}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-right text-xs">
                      <thead className="bg-[#FAF8F5] border-b border-slate-200">
                        <tr>
                          <th className="px-3 py-2">نوع الغرفة والوجبات</th>
                          <th className="px-3 py-2">العدد والإشغال</th>
                          <th className="px-3 py-2">النزلاء المعينون</th>
                          <th className="px-3 py-2">الليالي</th>
                          <th className="px-3 py-2">الشراء/ليلة</th>
                          <th className="px-3 py-2">البيع/ليلة</th>
                          <th className="px-3 py-2">إجمالي البيع</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                        {activeReservation.rooms.map((rm) => {
                          const structuredRoomGuests = (activeReservation.guests ?? []).filter(
                            (g) => g.roomLineId === rm.id
                          );
                          return (
                            <tr key={rm.id}>
                              <td className={`px-3 ${density.tableCellPy} font-sans`}>
                                <div className="font-semibold text-[#0F1D3A]">{rm.roomTypeNameAr}</div>
                                <div className="text-[10px] text-slate-500">{rm.mealPlan}</div>
                              </td>
                              <td className={`px-3 ${density.tableCellPy}`}>
                                <div className="font-bold text-[#0F1D3A]">{rm.roomsCount} غرفة</div>
                                <div className="font-sans text-[10px] text-slate-500">
                                  {rm.adultsCount} بالغ{rm.childrenCount > 0 ? ` + ${rm.childrenCount} طفل` : ''}
                                </div>
                              </td>
                              <td className={`px-3 ${density.tableCellPy} font-sans`}>
                                {structuredRoomGuests.length > 0 ? (
                                  <div className="flex flex-wrap gap-1">
                                    {structuredRoomGuests.map((g) => (
                                      <span
                                        key={g.id}
                                        className={`px-2 py-0.5 rounded-full text-[10px] border ${
                                          g.isLeadGuest
                                            ? 'bg-emerald-50 text-[#0D684E] border-emerald-200 font-bold'
                                            : g.guestType === 'CHILD'
                                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                                              : 'bg-slate-50 text-slate-700 border-slate-200'
                                        }`}
                                      >
                                        {g.fullName}
                                        {g.isLeadGuest ? ' (رئيسي)' : ''}
                                        {g.guestType === 'CHILD' ? ' [طفل]' : ''}
                                      </span>
                                    ))}
                                  </div>
                                ) : rm.guestNames.length > 0 ? (
                                  <span className="text-[11px] text-slate-600">
                                    {rm.guestNames.join('، ')}
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full text-[10px] bg-amber-50 text-amber-800 border border-amber-200">
                                    بانتظار تعيين أسماء النزلاء
                                  </span>
                                )}
                              </td>
                              <td className={`px-3 ${density.tableCellPy}`}>{rm.nightsCount}</td>
                              <td className={`px-3 ${density.tableCellPy}`}>
                                {formatMoney(rm.buyRatePerNight, activeReservation.currency)}
                              </td>
                              <td className={`px-3 ${density.tableCellPy}`}>
                                {formatMoney(rm.sellRatePerNight, activeReservation.currency)}
                              </td>
                              <td className={`px-3 ${density.tableCellPy} font-bold`}>
                                {formatMoney(rm.totalSellAmount, activeReservation.currency)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* TAB 2 (LEVEL 2): Linked Payments Summary & Direct Add Payment Section */}
                {(() => {
                  const linkedPayments = snapshot.payments.filter(
                    (p) => p.reservationId === activeReservation.id
                  );
                  const contractForSupplier = activeReservation.contractId
                    ? snapshot.contracts.find((c) => c.id === activeReservation.contractId)
                    : null;
                  const resolvedSupplierId =
                    activeReservation.supplierId || contractForSupplier?.supplierId || null;

                  return (
                    <div
                      data-testid="reservation-payments-panel"
                      className={
                        activeDetailTab === 'FINANCIALS' ||
                        activeDetailTab === 'OVERVIEW' ||
                        activeDetailTab === 'ALL'
                          ? 'bg-emerald-50/40 p-4 rounded-xl border border-emerald-200/80 space-y-3 text-xs'
                          : 'hidden'
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Wallet className="w-4 h-4 text-[#0D684E]" />
                          <div>
                            <h4 className="font-bold text-[#0F1D3A]">
                              سجل دفعات الحجز والسداد المباشر ({linkedPayments.length})
                            </h4>
                            <p className="text-[11px] text-slate-600">
                              المحصل من العميل:{' '}
                              <strong className="font-mono text-[#0D684E]">
                                {formatMoney(activeReservation.paidAmount, activeReservation.currency)}
                              </strong>{' '}
                              · المتبقي:{' '}
                              <strong className="font-mono text-[#6E1423]">
                                {formatMoney(activeReservation.remainingBalance, activeReservation.currency)}
                              </strong>
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setQuickPayTarget({
                                reservationId: activeReservation.id,
                                direction: 'INBOUND_FROM_CUSTOMER',
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>إضافة دفعة</span>
                          </button>
                          {resolvedSupplierId && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuickPayTarget({
                                  reservationId: activeReservation.id,
                                  direction: 'OUTBOUND_TO_SUPPLIER',
                                  overrideSupplierId: resolvedSupplierId,
                                  overrideSupplierAmount:
                                    activeReservation.actualSupplyCost ?? activeReservation.totalSupplyCost,
                                  overrideCurrency: activeReservation.currency,
                                })
                              }
                              className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-[#0F1D3A] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <Wallet className="w-3.5 h-3.5 text-[#6E1423]" />
                              <span>سداد للمورد</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {linkedPayments.length > 0 ? (
                        <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                          <table className="w-full text-right text-[11px]">
                            <thead className="bg-[#FAF8F5] border-b border-slate-200 text-slate-600">
                              <tr>
                                <th className="px-2.5 py-1.5">رقم السند</th>
                                <th className="px-2.5 py-1.5">التاريخ</th>
                                <th className="px-2.5 py-1.5">الاتجاه</th>
                                <th className="px-2.5 py-1.5">المبلغ</th>
                                <th className="px-2.5 py-1.5">البيان</th>
                                <th className="px-2.5 py-1.5">إيصال</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {linkedPayments.map((pay) => (
                                <tr key={pay.id}>
                                  <td className="px-2.5 py-1.5 font-mono font-bold text-[#0F1D3A]">
                                    {pay.referenceNumber}
                                  </td>
                                  <td className="px-2.5 py-1.5 font-mono text-slate-600">
                                    {formatDate(pay.date)}
                                  </td>
                                  <td className="px-2.5 py-1.5">
                                    <span
                                      className={`px-2 py-0.5 rounded font-semibold ${
                                        pay.direction === 'INBOUND_FROM_CUSTOMER'
                                          ? 'bg-emerald-50 text-[#0D684E]'
                                          : 'bg-rose-50 text-[#6E1423]'
                                      }`}
                                    >
                                      {pay.direction === 'INBOUND_FROM_CUSTOMER' ? 'تحصيل من عميل' : 'سداد لمورد'}
                                    </span>
                                  </td>
                                  <td className="px-2.5 py-1.5 font-mono font-bold tabular-nums text-[#0F1D3A]">
                                    {formatMoney(pay.amount, pay.currency)}
                                  </td>
                                  <td className="px-2.5 py-1.5 text-slate-600 truncate max-w-[180px]">
                                    {pay.notes || '—'}
                                  </td>
                                  <td className="px-2.5 py-1.5">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const tpl =
                                          snapshot.documentTemplates.find(
                                            (t) => t.documentType === 'PAYMENT_RECEIPT'
                                          ) ?? snapshot.documentTemplates[0];
                                        onOpenPrintModal({
                                          titleAr:
                                            pay.direction === 'INBOUND_FROM_CUSTOMER'
                                              ? 'سند قبض مالي من عميل'
                                              : 'سند صرف مالي لمورد',
                                          subtitleAr: `حجز مرتبط: ${activeReservation.reservationNumber}`,
                                          referenceCode: pay.referenceNumber,
                                          issueDate: pay.date,
                                          template: tpl,
                                          metaPairs: [
                                            {
                                              label: pay.direction === 'INBOUND_FROM_CUSTOMER' ? 'العميل' : 'المورد',
                                              value: pay.partyName,
                                            },
                                            { label: 'رقم الحجز', value: activeReservation.reservationNumber },
                                            { label: 'العملة', value: pay.currency },
                                          ],
                                          columns: [
                                            { key: 'ref', headerAr: 'المرجع' },
                                            { key: 'date', headerAr: 'التاريخ' },
                                            { key: 'notes', headerAr: 'البيان' },
                                            { key: 'amount', headerAr: 'المبلغ' },
                                          ],
                                          rows: [
                                            {
                                              ref: pay.referenceNumber,
                                              date: formatDate(pay.date),
                                              notes: pay.notes || 'دفعة مالية على الحجز',
                                              amount: formatMoney(pay.amount, pay.currency),
                                            },
                                          ],
                                          summaryPairs: [
                                            { label: 'مبلغ السند', value: formatMoney(pay.amount, pay.currency) },
                                            {
                                              label: 'المتبقي على الحجز',
                                              value: formatMoney(
                                                activeReservation.remainingBalance,
                                                activeReservation.currency
                                              ),
                                            },
                                          ],
                                        });
                                      }}
                                      className="text-[#6E1423] hover:underline font-semibold cursor-pointer"
                                    >
                                      طباعة
                                    </button>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      ) : (
                        <div className="bg-white/80 rounded-lg border border-dashed border-emerald-300 px-3 py-2 text-[11px] text-slate-600">
                          لم يتم تقييد أي دفعات مالية لهذا الحجز بعد — اضغط <strong>«إضافة دفعة»</strong> لتقييد مبلغ مستلم فوراً دون مغادرة الحجز.
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* COMMAND 30 (P1-E): Cancellation Policy Snapshot & Penalty Settlement Card */}
                {(() => {
                  const previewCancel = irmRepository.previewReservationCancellationOrNoShow({
                    reservationId: activeReservation.id,
                    eventType: activeReservation.status === 'NO_SHOW' ? 'NO_SHOW' : 'CANCELLATION',
                  });
                  const snap = activeReservation.cancellationPolicySnapshot ?? previewCancel.policySnapshot;
                  const outcome = activeReservation.cancellationOutcome;
                  return (
                    <div
                      data-testid="reservation-cancellation-policy-card"
                      className={
                        activeDetailTab === 'OVERVIEW' ||
                        activeDetailTab === 'FINANCIALS' ||
                        activeDetailTab === 'HISTORY' ||
                        activeDetailTab === 'ALL'
                          ? 'bg-slate-50/90 p-4 rounded-xl border border-slate-200 space-y-3 text-xs'
                          : 'hidden'
                      }
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <ShieldCheck className="w-4 h-4 text-indigo-700" />
                          <span className="font-bold text-[#0F1D3A]">
                            سياسة الإلغاء وعدم الحضور والغرامات المطبقة على الحجز
                          </span>
                          <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-900 font-bold text-[10px]">
                            {snap.sourceLabelAr}
                          </span>
                        </div>
                        <span
                          data-testid="reservation-policy-window-badge"
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                            outcome
                              ? outcome.eventType === 'NO_SHOW'
                                ? 'bg-amber-100 text-amber-950 border-amber-300'
                                : 'bg-rose-100 text-rose-900 border-rose-300'
                              : previewCancel.windowStatus === 'WITHIN_FREE_WINDOW'
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : previewCancel.windowStatus === 'NEEDS_REVIEW'
                              ? 'bg-amber-50 text-amber-900 border-amber-300'
                              : 'bg-rose-50 text-rose-800 border-rose-200'
                          }`}
                        >
                          {outcome
                            ? outcome.eventType === 'NO_SHOW'
                              ? 'تم تسجيل عدم حضور موثق (No-Show)'
                              : 'تمت تسوية الإلغاء'
                            : previewCancel.windowStatusLabelAr}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <div className="text-[11px] text-slate-500">آخر موعد للإلغاء المجاني</div>
                          <div
                            className="font-mono font-bold text-[#0F1D3A] mt-0.5"
                            data-testid="res-card-free-cancel-deadline"
                          >
                            {snap.freeCancellationDeadlineIso
                              ? `${formatDate(snap.freeCancellationDeadlineIso.slice(0, 10))} (${snap.cutoffTimeLocal})`
                              : 'غير متاح / غير موثق'}
                          </div>
                        </div>

                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <div className="text-[11px] text-slate-500">
                            {outcome ? 'غرامة العميل الفعلية' : 'غرامة العميل المتوقعة'}
                          </div>
                          <div
                            className="font-mono font-bold text-rose-800 mt-0.5"
                            data-testid="res-card-customer-penalty"
                          >
                            {formatMoney(
                              outcome
                                ? outcome.finalCustomerPenaltyAmount
                                : previewCancel.effectiveCustomerPenaltyAmount,
                              activeReservation.currency
                            )}
                          </div>
                        </div>

                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <div className="text-[11px] text-slate-500">
                            {outcome ? 'التزام المورد الفعلي' : 'التزام المورد المتوقع'}
                          </div>
                          <div
                            className="font-mono font-bold text-amber-900 mt-0.5"
                            data-testid="res-card-supplier-penalty"
                          >
                            {formatMoney(
                              outcome
                                ? outcome.finalSupplierPenaltyAmount
                                : previewCancel.effectiveSupplierPenaltyAmount,
                              activeReservation.currency
                            )}
                          </div>
                        </div>

                        <div className="p-2.5 rounded-lg bg-white border border-slate-200">
                          <div className="text-[11px] text-slate-500">
                            {outcome ? 'المحتجز / المسترد للعميل' : 'المحتجز / القابل للاسترداد'}
                          </div>
                          <div
                            className="font-mono font-bold text-[#0D684E] mt-0.5"
                            data-testid="res-card-retained-refundable"
                          >
                            {formatMoney(
                              outcome
                                ? outcome.retainedFromCustomerAmount
                                : previewCancel.retainedFromCustomerAmount,
                              activeReservation.currency
                            )}{' '}
                            /{' '}
                            {formatMoney(
                              outcome
                                ? outcome.refundedToCustomerAmount || outcome.refundableToCustomerAmount
                                : previewCancel.refundableToCustomerAmount,
                              activeReservation.currency
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
                        <span>
                          <strong>الشروط المجمدة:</strong> {snap.termsSummaryAr}
                        </span>
                        {outcome && (
                          <span className="font-mono text-slate-700" data-testid="res-card-outcome-meta">
                            صافي أثر الوسيط: <strong>{formatMoney(outcome.netCancellationBrokerImpact, activeReservation.currency)}</strong>
                            {' · '}نفذ بواسطة: {outcome.recordedByUserName}
                            {outcome.penaltyOverrideApprovalId ? ` · موافقة: ${outcome.penaltyOverrideApprovalId}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {/* Controlled Status Transition Form + 1-Click Quick Status Actions (Visible in OVERVIEW & ALL tabs) */}
                <form
                  onSubmit={handleTransitionReservation}
                  className={
                    activeDetailTab === 'OVERVIEW' || activeDetailTab === 'ALL'
                      ? 'bg-[#FAF8F5] p-4 rounded-xl border border-slate-200 space-y-3 text-xs'
                      : 'hidden'
                  }
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold text-[#0F1D3A]">
                      تغيير حالة الحجز وفق دورة الحالات المنضبطة (مع التوثيق في السجل)
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(activeReservation.status === 'REQUEST' || activeReservation.status === 'TENTATIVE') && (
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickStatusTransition('CONFIRMED', 'تأكيد نهائي سريع وموثق للحجز')
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>تأكيد نهائي سريع</span>
                        </button>
                      )}
                      {activeReservation.status === 'CONFIRMED' && (
                        <button
                          type="button"
                          onClick={() =>
                            handleQuickStatusTransition('COMPLETED', 'اكتمال إقامة النزيل بنجاح')
                          }
                          className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#C9A84C]" />
                          <span>تحديد كمكتمل سريعاً</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-slate-600 mb-1">الحالة الجديدة</label>
                      <select
                        data-testid="status-transition-target-select"
                        value={targetCustomerStatus}
                        onChange={(e) => setTargetCustomerStatus(e.target.value as BookingStatus)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white font-mono"
                      >
                        <option value="TENTATIVE">TENTATIVE — موافقة مبدئية</option>
                        <option value="CONFIRMED">CONFIRMED — مؤكد نهائياً</option>
                        <option value="COMPLETED">COMPLETED — مكتمل الإقامة</option>
                        <option value="CANCELLED">CANCELLED — إلغاء الحجز (وفق السياسة)</option>
                        <option value="NO_SHOW">NO_SHOW — تسجيل عدم حضور موثق</option>
                        <option value="REJECTED">REJECTED — مرفوض</option>
                        <option value="EXPIRED">EXPIRED — منتهي المهلة</option>
                        <option value="REQUEST">REQUEST — إعادة فتح موثقة</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">رقم تأكيد المورد HCN (عند التأكيد)</label>
                      <input
                        type="text"
                        data-testid="status-transition-hcn-input"
                        value={transitionHcn}
                        onChange={(e) => setTransitionHcn(e.target.value)}
                        placeholder={activeReservation.supplierConfirmationNumber || 'HCN-9920'}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-600 mb-1">سبب تغيير الحالة</label>
                      <input
                        type="text"
                        data-testid="status-transition-reason-input"
                        required
                        value={transitionReason}
                        onChange={(e) => setTransitionReason(e.target.value)}
                        placeholder="سبب الانتقال أو الإلغاء..."
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                      />
                    </div>
                  </div>
                  {transitionFeedback && (
                    <div className="p-2 rounded-lg bg-white border border-slate-200 font-semibold text-[#6E1423]">
                      {transitionFeedback}
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    {activeReservation.contractId ? (
                      <button
                        type="button"
                        onClick={() => onNavigate('CONTRACTS', activeReservation.contractId ?? undefined)}
                        className="text-[#0F1D3A] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>الانتقال إلى العقد المخصص منه المخزون</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <span />
                    )}
                    <button
                      type="submit"
                      data-testid="status-transition-submit-btn"
                      className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold cursor-pointer"
                    >
                      اعتماد تغيير الحالة
                    </button>
                  </div>
                </form>

                {/* COMMAND 36.4: Reservation Commissions Summary Card */}
                <ReservationCommissionCard
                  snapshot={snapshot}
                  reservationId={activeReservation.id}
                  onNavigate={onNavigate}
                />

                {/* COMMAND 34: Reservation Documents & Attachments */}
                <EntityAttachmentsPanel
                  snapshot={snapshot}
                  entityType="RESERVATION"
                  entityId={activeReservation.id}
                  referenceCode={activeReservation.reservationNumber}
                  entityDisplayName={`${activeReservation.reservationNumber} — ${activeReservation.leadGuestName}`}
                  compact
                />

                {/* COMMAND 35: Contextual Reservation Archiving */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
                  <span className="text-[11px] text-slate-600">
                    الأرشفة التنظيمية للحجز تحفظ كافة القيود المالية وكشوف الحساب وحركات المخزون والمرفقات دون حذف.
                  </span>
                  <RecordArchiveActionButton
                    snapshot={snapshot}
                    entityType="RESERVATION"
                    entityId={activeReservation.id}
                    compact
                  />
                </div>
              </>
            ) : (
              <div className="text-center py-12 text-xs text-slate-500">اختر حجزاً لعرض تفاصيله.</div>
            )}
          </div>
        </div>

        {/* 4-Step Multi-Room & Multi-Guest Reservation Creation Wizard (Command 26 P1-A) */}
        <CreateReservationWizardModal
          open={showCreateModal}
          onClose={() => setShowCreateModal(false)}
          snapshot={snapshot}
          preset={createWizardPreset}
          quickCreatedCustomerId={quickCreatedCustomerId}
          quickCreatedHotelId={quickCreatedHotelId}
          quickCreatedSupplierId={quickCreatedSupplierId}
          onRequestQuickCustomer={() => setShowQuickCustomerModal(true)}
          onRequestQuickHotel={() => setShowQuickHotelModal(true)}
          onRequestQuickSupplier={() => {
            setQuickSupplierTarget('RESERVATION');
            setShowQuickSupplierModal(true);
          }}
          onCreated={(created) => {
            onSelectEntity(created.id);
          }}
        />

        {/* Stacked Floating Modals over Reservations View */}
        <QuickEntityModal
          open={showQuickCustomerModal || (showQuickSupplierModal && quickSupplierTarget === 'RESERVATION')}
          entityType={showQuickSupplierModal && quickSupplierTarget === 'RESERVATION' ? 'SUPPLIER' : 'CUSTOMER'}
          allowSwitch={true}
          snapshot={snapshot}
          onClose={() => {
            setShowQuickCustomerModal(false);
            setShowQuickSupplierModal(false);
          }}
          onCustomerCreated={(created) => {
            setQuickCreatedCustomerId(created.id);
          }}
          onSupplierCreated={(created) => {
            setQuickCreatedSupplierId(created.id);
          }}
        />
        <QuickCreateHotelModal
          open={showQuickHotelModal}
          snapshot={snapshot}
          onClose={() => setShowQuickHotelModal(false)}
          onCreated={(created) => {
            setQuickCreatedHotelId(created.id);
          }}
        />
        <AmendReservationModal
          open={showAmendModal}
          onClose={() => setShowAmendModal(false)}
          reservation={activeReservation}
          snapshot={snapshot}
          onAmended={(_, msg) => {
            setTransitionFeedback(msg);
          }}
        />
        <UpdateReservationGuestsModal
          open={showUpdateGuestsModal}
          onClose={() => setShowUpdateGuestsModal(false)}
          reservation={activeReservation}
          snapshot={snapshot}
          onUpdated={(_, msg) => {
            setTransitionFeedback(msg);
          }}
        />
        {activeReservation && cancellationModalMode && (
          <CancellationAndNoShowModal
            isOpen={Boolean(cancellationModalMode)}
            onClose={() => setCancellationModalMode(null)}
            reservation={activeReservation}
            snapshot={snapshot}
            mode={cancellationModalMode}
            onSuccess={(msg) => {
              setTransitionFeedback(msg);
              toastBus.show(msg, 'success');
            }}
          />
        )}
        <QuickRecordPaymentModal
          open={Boolean(quickPayTarget && liveQuickPayReservation)}
          snapshot={snapshot}
          reservation={liveQuickPayReservation}
          defaultDirection={quickPayTarget?.direction ?? 'INBOUND_FROM_CUSTOMER'}
          overrideSupplierId={quickPayTarget?.overrideSupplierId}
          overrideSupplierAmount={quickPayTarget?.overrideSupplierAmount}
          overrideCurrency={quickPayTarget?.overrideCurrency}
          onClose={() => setQuickPayTarget(null)}
          onPrintReceipt={(pay) => {
            const tpl =
              snapshot.documentTemplates.find((t) => t.documentType === 'PAYMENT_RECEIPT') ??
              snapshot.documentTemplates[0];
            const resNum = liveQuickPayReservation?.reservationNumber ?? '';
            setQuickPayTarget(null);
            onOpenPrintModal({
              titleAr:
                pay.direction === 'INBOUND_FROM_CUSTOMER'
                  ? 'سند قبض مالي من عميل'
                  : 'سند صرف مالي لمورد',
              subtitleAr: resNum ? `حجز مرتبط: ${resNum}` : undefined,
              referenceCode: pay.referenceNumber,
              issueDate: pay.date,
              template: tpl,
              metaPairs: [
                {
                  label: pay.direction === 'INBOUND_FROM_CUSTOMER' ? 'العميل' : 'المورد',
                  value: pay.partyName,
                },
                { label: 'رقم الحجز', value: resNum || '—' },
                { label: 'العملة', value: pay.currency },
              ],
              columns: [
                { key: 'ref', headerAr: 'المرجع' },
                { key: 'date', headerAr: 'التاريخ' },
                { key: 'notes', headerAr: 'البيان' },
                { key: 'amount', headerAr: 'المبلغ' },
              ],
              rows: [
                {
                  ref: pay.referenceNumber,
                  date: formatDate(pay.date),
                  notes: pay.notes || 'دفعة مالية على الحجز',
                  amount: formatMoney(pay.amount, pay.currency),
                },
              ],
              summaryPairs: [
                { label: 'مبلغ السند', value: formatMoney(pay.amount, pay.currency) },
              ],
            });
          }}
        />

        {/* Contextual Side Drawer (2.F: Desktop Side Drawer, Tablet Adaptive Drawer, Mobile Full-screen Drawer) */}
        <ContextualSideDrawer
          open={showContextualDrawer}
          title={
            activeReservation
              ? `معاينة سياقية شاملة — حجز ${activeReservation.reservationNumber}`
              : 'معاينة سياقية للحجز'
          }
          subtitle={
            activeReservation
              ? `${activeReservation.leadGuestName} · ${formatDate(activeReservation.checkIn)} — ${formatDate(activeReservation.checkOut)}`
              : undefined
          }
          onClose={() => setShowContextualDrawer(false)}
        >
          {activeReservation && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2">
                <div className="font-bold text-[#0F1D3A]">ملخص الذمة المالية وحماية السعر للحجز</div>
                <div className="grid grid-cols-2 gap-2 font-mono text-xs">
                  <div className="p-2 rounded bg-white border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">سعر البيع الثابت</span>
                    <strong className="text-[#0F1D3A]">
                      {formatMoney(activeReservation.totalSellAmount, activeReservation.currency)}
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-white border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">تكلفة التوريد الفعلية</span>
                    <strong className="text-[#6E1423]">
                      {formatMoney(
                        activeReservation.actualSupplyCost ?? activeReservation.totalSupplyCost,
                        activeReservation.currency
                      )}
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-white border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">المحصل من العميل</span>
                    <strong className="text-[#0D684E]">
                      {formatMoney(activeReservation.paidAmount, activeReservation.currency)}
                    </strong>
                  </div>
                  <div className="p-2 rounded bg-white border border-slate-200">
                    <span className="font-sans text-[11px] text-slate-500 block">الرصيد المتبقي</span>
                    <strong className="text-[#6E1423]">
                      {formatMoney(activeReservation.remainingBalance, activeReservation.currency)}
                    </strong>
                  </div>
                </div>
              </div>

              {activeReservation.historicalSnapshot && (
                <div className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200 space-y-1.5">
                  <div className="font-bold text-[#0F1D3A]">اللقطة التاريخية المجمدة وقت الإنشاء</div>
                  <div className="text-[11px] text-slate-700">
                    الفندق: <strong>{activeReservation.historicalSnapshot.hotelNameArAtBooking}</strong> · المورد:{' '}
                    <strong>{activeReservation.historicalSnapshot.supplierTradeNameAtBooking}</strong>
                  </div>
                  <div className="text-[11px] font-mono text-slate-600">
                    شراء مجمد/ليلة:{' '}
                    {formatMoney(
                      activeReservation.historicalSnapshot.buyRatePerNightAtBooking,
                      activeReservation.historicalSnapshot.currencyAtBooking
                    )}{' '}
                    · بيع مجمد/ليلة:{' '}
                    {formatMoney(
                      activeReservation.historicalSnapshot.sellRatePerNightAtBooking,
                      activeReservation.historicalSnapshot.currencyAtBooking
                    )}
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#0F1D3A]">عروض وطلبات الموردين المرتبطة</span>
                  <button
                    type="button"
                    onClick={() => {
                      setShowContextualDrawer(false);
                      setComparisonReservationId(activeReservation.id);
                      onNavigate('SUPPLIER_REQUESTS');
                    }}
                    className="text-[#6E1423] font-bold hover:underline cursor-pointer"
                  >
                    فتح جدول المقارنة الكامل
                  </button>
                </div>
                {snapshot.supplierRequests
                  .filter((sr) => sr.customerReservationId === activeReservation.id)
                  .map((sr) => {
                    const sup = snapshot.suppliers.find((s) => s.id === sr.supplierId);
                    return (
                      <div
                        key={sr.id}
                        className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between text-[11px]"
                      >
                        <div>
                          <span className="font-mono font-bold text-[#6E1423]">{sr.requestNumber}</span> ·{' '}
                          <span className="font-semibold">{sup?.tradeName}</span>
                        </div>
                        <span className="font-mono font-bold">
                          {formatMoney(sr.supplierQuotedTotal, sr.currency)}
                        </span>
                      </div>
                    );
                  })}
              </div>

              <EntityAttachmentsPanel
                snapshot={snapshot}
                entityType="RESERVATION"
                entityId={activeReservation.id}
                referenceCode={activeReservation.reservationNumber}
                entityDisplayName={`${activeReservation.reservationNumber} — ${activeReservation.leadGuestName}`}
                compact
              />
            </div>
          )}
        </ContextualSideDrawer>
      </div>
    );
  }

  // ============================================================================
  // SUPPLIER BOOKING REQUESTS & MULTI-SUPPLIER SOURCING COMPARISON MODULE (Order 02)
  // ============================================================================
  const lowestOfferCost =
    comparisonRows.length > 0
      ? Math.min(...comparisonRows.map((r) => r.normalizedCostInReservationCurrency))
      : 0;
  const selectedOfferRow = comparisonRows.find((r) => r.isSelectedOffer) ?? null;

  return (
    <div className={density.sectionGap} data-testid="multi-supplier-sourcing-view">
      {/* Header Bar with Prominent Sourcing Reservation Selector & Highlighted Context */}
      <div className={`bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8] space-y-4`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A]">
              إدارة التوريد من عدة موردين ومقارنة العروض العادلة (Multi-Supplier Sourcing — الأمر 02)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              فصل حجز العميل الواحد عن محاولات وعروض الموردين المتعددة، مقارنة عادلة مع تحويل موثق للعملات، واختيار المورد الأنسب مع الاحتفاظ بالتاريخ الكامل
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full xl:w-auto justify-end min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 text-xs w-full xl:w-auto relative min-w-0">
              <span
                className="font-bold text-[#0F1D3A] sm:whitespace-nowrap px-2.5 py-2 rounded-lg bg-[#FAF8F5] border border-[#C9A84C]/60 shrink-0"
              >
                حجز العميل قيد التوريد:
              </span>
              <div className="relative w-full sm:w-auto sm:min-w-[340px] lg:min-w-[400px] flex-1 min-w-0">
                <button
                  type="button"
                  data-testid="sourcing-res-dropdown-btn"
                  onClick={() => setShowSourcingDropdown((prev) => !prev)}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border-2 border-[#C9A84C] bg-white px-3 sm:px-3.5 py-2.5 text-xs font-bold text-[#0F1D3A] shadow-sm hover:border-[#0F1D3A] focus:outline-none cursor-pointer min-w-0"
                >
                  <div className="flex items-center gap-1.5 sm:gap-2 truncate min-w-0">
                    {activeComparisonReservation ? (
                      <>
                        <span className="font-mono text-[#6E1423] font-bold shrink-0">{activeComparisonReservation.reservationNumber}</span>
                        <span className="shrink-0">·</span>
                        <span className="truncate">{activeComparisonReservation.leadGuestName}</span>
                        <span className="hidden sm:inline text-slate-500 font-normal truncate">
                          ({snapshot.hotels.find((h) => h.id === activeComparisonReservation.hotelId)?.nameAr ?? activeComparisonReservation.city})
                        </span>
                      </>
                    ) : (
                      <span className="text-slate-400 truncate">اختر حجز العميل للمقارنة...</span>
                    )}
                  </div>
                  <ChevronDown className={`w-4 h-4 text-[#C9A84C] shrink-0 transition-transform ${showSourcingDropdown ? 'rotate-180' : ''}`} />
                </button>

                {showSourcingDropdown && (
                  <div className="absolute right-0 left-0 mt-1.5 z-50 bg-white rounded-xl border-2 border-[#C9A84C] shadow-2xl p-3 space-y-2 max-h-[380px] overflow-y-auto">
                    <div className="sticky top-0 bg-white pb-2 border-b border-slate-100">
                      <input
                        type="text"
                        placeholder="بحث برقم الحجز، اسم النزيل، الفندق..."
                        value={sourcingResSearchQuery}
                        onChange={(e) => setSourcingResSearchQuery(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs bg-[#FAF8F5] focus:outline-none focus:border-[#0F1D3A]"
                        autoFocus
                      />
                    </div>
                    <div className="space-y-1">
                      {sourcingReservationsList
                        .filter((r) => {
                          if (!sourcingResSearchQuery.trim()) return true;
                          const q = sourcingResSearchQuery.toLowerCase();
                          const hName = (snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr ?? r.city).toLowerCase();
                          return (
                            r.reservationNumber.toLowerCase().includes(q) ||
                            r.leadGuestName.toLowerCase().includes(q) ||
                            hName.includes(q)
                          );
                        })
                        .map((r) => {
                          const isSelected = activeComparisonReservation?.id === r.id;
                          const hName = snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr ?? r.city;
                          const offersCount = snapshot.supplierRequests.filter(
                            (sr) => sr.customerReservationId === r.id
                          ).length;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              onClick={() => {
                                handleSelectSourcingReservation(r.id);
                                setShowSourcingDropdown(false);
                                setSourcingResSearchQuery('');
                              }}
                              className={`w-full text-right p-2.5 rounded-lg border text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                isSelected
                                  ? 'bg-[#0F1D3A] text-white border-[#C9A84C] shadow-sm'
                                  : 'bg-[#FAF8F5] hover:bg-slate-100 text-[#0F1D3A] border-slate-200'
                              }`}
                            >
                              <div className="truncate">
                                <span className={`font-mono font-bold ${isSelected ? 'text-[#C9A84C]' : 'text-[#6E1423]'}`}>
                                  {r.reservationNumber}
                                </span>
                                <span className="font-bold mx-1.5">{r.leadGuestName}</span>
                                <span className={`text-[11px] ${isSelected ? 'text-slate-300' : 'text-slate-500'}`}>
                                  · {hName}
                                </span>
                              </div>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold shrink-0 ${
                                isSelected ? 'bg-[#C9A84C] text-[#0F1D3A]' : 'bg-slate-200 text-slate-700'
                              }`}>
                                {offersCount} عروض
                              </span>
                            </button>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAddSourcingModal(true)}
              className="px-4 py-2.5 rounded-xl bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
            >
              <Plus className="w-4 h-4 text-[#C9A84C]" />
              <span>+ إضافة محاولة توريد / عرض مورد جديد</span>
            </button>
          </div>
        </div>

        {/* Interactive Quick-Select Reservation Pills (1-Click Switching & Visual Clarity) */}
        {sourcingReservationsList.length > 0 && (
          <div className="pt-3 border-t border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500">
                التبديل السريع بين حجوزات العملاء ({sourcingReservationsList.length}):
              </span>
              {sourcingReservationsList.map((r) => {
                const isSelected = activeComparisonReservation?.id === r.id;
                const offersCount = snapshot.supplierRequests.filter(
                  (sr) => sr.customerReservationId === r.id
                ).length;
                const hotel = snapshot.hotels.find((h) => h.id === r.hotelId);
                return (
                  <button
                    key={r.id}
                    type="button"
                    data-testid={`quick-sourcing-res-pill-${r.id}`}
                    onClick={() => handleSelectSourcingReservation(r.id)}
                    className={`px-3 py-2 rounded-xl border text-xs transition-all flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-[#0F1D3A] text-white border-[#C9A84C] ring-2 ring-[#C9A84C]/40 shadow-sm'
                        : 'bg-[#FAF8F5] hover:bg-white text-[#0F1D3A] border-slate-200 hover:border-[#C9A84C]'
                    }`}
                  >
                    <span
                      className={`font-mono font-bold ${
                        isSelected ? 'text-[#C9A84C]' : 'text-[#6E1423]'
                      }`}
                    >
                      {r.reservationNumber}
                    </span>
                    <span className="font-bold truncate max-w-[160px]">{r.leadGuestName}</span>
                    {hotel && (
                      <span
                        className={`hidden md:inline text-[11px] truncate max-w-[150px] ${
                          isSelected ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        · {hotel.nameAr}
                      </span>
                    )}
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold ${
                        isSelected
                          ? 'bg-[#C9A84C] text-[#0F1D3A]'
                          : offersCount > 0
                            ? 'bg-emerald-100 text-[#0D684E]'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {offersCount} عروض
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Highlighted Selected Reservation Context Banner */}
            {activeComparisonReservation && (() => {
              const activeHotel = snapshot.hotels.find((h) => h.id === activeComparisonReservation.hotelId);
              const activeCustomer = snapshot.customers.find(
                (c) => c.id === activeComparisonReservation.customerId
              );
              const bookingStatusSpec = getBookingStatusSpec(activeComparisonReservation.status);
              const supplySpec = getSupplyTypeSpec(activeComparisonReservation.supplyType);
              return (
                <div
                  data-testid="active-sourcing-reservation-banner"
                  className="rounded-xl bg-[#FAF8F5] border-2 border-[#C9A84C]/70 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-mono font-bold text-xs flex items-center gap-1.5">
                      <span className="text-[#C9A84C]">{activeComparisonReservation.reservationNumber}</span>
                      <span>·</span>
                      <span className="font-sans">{activeComparisonReservation.leadGuestName}</span>
                    </div>
                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${bookingStatusSpec.className}`}>
                      {bookingStatusSpec.labelAr}
                    </span>
                    <span className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${supplySpec.className}`}>
                      {supplySpec.labelAr}
                    </span>
                    <div className="text-slate-700 font-semibold">
                      الفندق:{' '}
                      <strong className="text-[#0F1D3A]">
                        {activeHotel?.nameAr ?? activeComparisonReservation.city}
                      </strong>
                      {activeCustomer && (
                        <>
                          {' '}
                          · العميل: <strong className="text-[#0F1D3A]">{activeCustomer.fullName}</strong>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 font-mono text-[11px]">
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-slate-700">
                      الإقامة: {formatDate(activeComparisonReservation.checkIn)} —{' '}
                      {formatDate(activeComparisonReservation.checkOut)} (
                      {activeComparisonReservation.totalRoomsCount} غرف ×{' '}
                      {activeComparisonReservation.nightsCount} ليالٍ)
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[#0F1D3A] font-bold">
                      بيع العميل:{' '}
                      {formatMoney(
                        activeComparisonReservation.totalSellAmount,
                        activeComparisonReservation.currency
                      )}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[#6E1423] font-bold">
                      التكلفة المستهدفة:{' '}
                      {formatMoney(
                        activeComparisonReservation.totalSupplyCost,
                        activeComparisonReservation.currency
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('RESERVATIONS', activeComparisonReservation.id)}
                      className="font-sans px-3 py-1 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <span>فتح الحجز</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#C9A84C]" />
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}
      </div>

      {/* Conflict Alert Banner (Order 02 Section 5) */}
      {conflictReport && conflictReport.hasConflict && (
        <div
          role="alert"
          data-testid="multi-supplier-conflict-banner"
          className="p-4 rounded-xl bg-rose-50 border border-rose-300 text-xs text-rose-950 flex flex-wrap items-center justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-[#6E1423] shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-sm text-[#6E1423]">
                تنبيه تعارض توريد متعدد (الأمر 02 القسم 5 — يستوجب المعالجة الفورية)
              </div>
              <p className="mt-0.5">{conflictReport.conflictReasonAr}</p>
            </div>
          </div>
          {conflictReport.confirmedRequestIds.length > 1 && (
            <button
              type="button"
              onClick={() =>
                handleDeselectSupplierOffer(
                  conflictReport.confirmedRequestIds[conflictReport.confirmedRequestIds.length - 1]
                )
              }
              className="px-3.5 py-2 rounded-lg bg-[#6E1423] text-white font-semibold cursor-pointer whitespace-nowrap"
            >
              معالجة التعارض وإلغاء تأكيد المورد الإضافي
            </button>
          )}
        </div>
      )}

      {sourcingActionFeedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 font-semibold flex items-center justify-between">
          <span>{sourcingActionFeedback}</span>
          <button
            type="button"
            onClick={() => setSourcingActionFeedback(null)}
            className="text-emerald-700 hover:underline text-[11px]"
          >
            إغلاق
          </button>
        </div>
      )}

      {/* Sourcing Comparison Executive KPI Strip */}
      {activeComparisonReservation && (
        <div
          data-testid="supplier-requests-kpi-strip"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <EnterpriseKpiCard
            label="عروض الموردين للحجز"
            value={`${comparisonRows.length}`}
            subtext={`إجمالي الطلبات المسجلة: ${snapshot.supplierRequests.length}`}
            tone="navy"
            compact
          />
          <EnterpriseKpiCard
            label="سعر بيع العميل (ثابت)"
            value={formatMoney(activeComparisonReservation.totalSellAmount, activeComparisonReservation.currency)}
            subtext={`التكلفة المستهدفة: ${formatMoney(activeComparisonReservation.totalSupplyCost, activeComparisonReservation.currency)}`}
            tone="slate"
            compact
          />
          <EnterpriseKpiCard
            label="أفضل عرض توريد متاح"
            value={
              comparisonRows.length > 0
                ? formatMoney(lowestOfferCost, activeComparisonReservation.currency)
                : 'لا توجد عروض'
            }
            subtext="أقل تكلفة معادلة بعملة الحجز"
            tone="emerald"
            compact
          />
          <EnterpriseKpiCard
            label="العرض المعتمد / HCN"
            value={
              selectedOfferRow
                ? selectedOfferRow.supplierReferenceNumber || 'عرض معتمد'
                : 'لم يُعتمد بعد'
            }
            subtext={
              selectedOfferRow
                ? `${selectedOfferRow.supplierName} (${selectedOfferRow.availabilityStatusAr})`
                : 'اختر العرض الأنسب من جدول المقارنة'
            }
            tone={selectedOfferRow ? 'gold' : 'amber'}
            compact
          />
        </div>
      )}

      {/* Section 3 & 6: Fair Multi-Supplier Comparison Matrix (All 15 Mandatory Attributes + Price Independence) */}
      {activeComparisonReservation && (
        <div className={`bg-white rounded-xl border border-[#E2E0D8] overflow-hidden space-y-4 ${density.cardPad}`}>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E0D8] pb-3.5">
            <div>
              <h3 className="text-sm font-bold text-[#0F1D3A]">
                شاشة المقارنة العادلة لعروض الموردين المرتبطة بالحجز ({activeComparisonReservation.reservationNumber} — {activeComparisonReservation.leadGuestName})
              </h3>
              <p className="text-[11px] text-slate-600 mt-0.5">
                مقارنة موحدة لـ ({comparisonRows.length}) محاولات توريد لنفس حجز العميل دون تكرار الحجز · عملة الحجز: {activeComparisonReservation.currency} · سعر بيع العميل الثابت: {formatMoney(activeComparisonReservation.totalSellAmount, activeComparisonReservation.currency)}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                data-testid="toggle-comparison-columns-btn"
                onClick={() => setShowAllComparisonColumns((prev) => !prev)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                  showAllComparisonColumns
                    ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                    : 'bg-[#FAF8F5] hover:bg-slate-100 text-[#0F1D3A] border-[#C9A84C]'
                }`}
              >
                {showAllComparisonColumns
                  ? 'العرض التشغيلي المركز (7 أعمدة أساسية)'
                  : 'إظهار كافة الأعمدة التفصيلية (13 عموداً)'}
              </button>
              <label htmlFor="selection-reason-input" className="text-slate-600 font-semibold">
                سبب الاختيار / الاستبدال الموثق:
              </label>
              <input
                id="selection-reason-input"
                type="text"
                value={selectionReasonInput}
                onChange={(e) => setSelectionReasonInput(e.target.value)}
                placeholder="أدخل سبب اختيار العرض أو التحول للمورد البديل..."
                className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs min-w-[240px]"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-right text-xs border-collapse" data-testid="supplier-comparison-table">
              <thead className="bg-[#0F1D3A] text-white">
                <tr>
                  <th className="px-2.5 py-2.5"># / المرجع</th>
                  <th className="px-2.5 py-2.5">اسم المورد</th>
                  <th className={showAllComparisonColumns ? 'px-2.5 py-2.5' : 'hidden'}>الفندق / نوع الغرفة</th>
                  <th className={showAllComparisonColumns ? 'px-2.5 py-2.5' : 'hidden'}>فترة الإقامة</th>
                  <th className={showAllComparisonColumns ? 'px-2.5 py-2.5' : 'hidden'}>الغرف × الليالي</th>
                  <th className={showAllComparisonColumns ? 'px-2.5 py-2.5' : 'hidden'}>سعر الليلة</th>
                  <th className="px-2.5 py-2.5">إجمالي العرض والعملة</th>
                  <th className="px-2.5 py-2.5">المعادل بعملة الحجز ({activeComparisonReservation.currency})</th>
                  <th className="px-2.5 py-2.5">الربح المتوقع</th>
                  <th className={showAllComparisonColumns ? 'px-2.5 py-2.5' : 'hidden'}>الوجبات والخدمات</th>
                  <th className={showAllComparisonColumns ? 'px-2.5 py-2.5' : 'hidden'}>شروط الدفع والإلغاء</th>
                  <th className="px-2.5 py-2.5">حالة التوفر والمهلة</th>
                  <th className="px-2.5 py-2.5">قرار التوريد</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {comparisonRows.map((row) => {
                  const canBeSelected =
                    row.availabilityStatus !== 'REJECTED' &&
                    row.availabilityStatus !== 'CANCELLED' &&
                    row.availabilityStatus !== 'EXPIRED';

                  return (
                    <tr
                      key={row.requestId}
                      className={
                        row.isSelectedOffer
                          ? 'bg-emerald-50/60 font-semibold'
                          : row.availabilityStatus === 'REJECTED' || row.availabilityStatus === 'EXPIRED'
                            ? 'bg-slate-50/80 text-slate-500'
                            : 'hover:bg-slate-50'
                      }
                    >
                      <td className={`px-2.5 ${density.tableCellPy} font-mono`}>
                        <div className="font-bold text-[#6E1423]">
                          #{row.attemptOrder} · {row.requestNumber}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          مرجع المورد: {row.supplierReferenceNumber}
                        </div>
                      </td>
                      <td className={`px-2.5 ${density.tableCellPy}`}>
                        <div className="font-bold text-[#0F1D3A]">{row.supplierName}</div>
                        {row.isSelectedOffer && (
                          <div className="text-[10px] text-[#0D684E] font-bold flex items-center gap-1 mt-0.5">
                            <CheckCircle2 className="w-3 h-3" />
                            <span>العرض المختار حالياً</span>
                          </div>
                        )}
                        {!showAllComparisonColumns && (
                          <div className="text-[10px] text-slate-500 mt-0.5 truncate max-w-[210px]">
                            {row.roomsCount} غرف × {row.nightsCount} ليالٍ · {row.mealPlanAndServices}
                          </div>
                        )}
                      </td>
                      <td className={showAllComparisonColumns ? `px-2.5 ${density.tableCellPy}` : 'hidden'}>
                        <div className="font-semibold text-slate-800">{row.hotelNameAr}</div>
                        <div className="text-[11px] text-slate-600">{row.roomTypeNameAr}</div>
                      </td>
                      <td className={showAllComparisonColumns ? `px-2.5 ${density.tableCellPy} font-mono tabular-nums whitespace-nowrap` : 'hidden'}>
                        {row.stayPeriodFormatted}
                      </td>
                      <td className={showAllComparisonColumns ? `px-2.5 ${density.tableCellPy} font-mono tabular-nums text-center` : 'hidden'}>
                        {row.roomsCount} غرف × {row.nightsCount} ليالٍ
                        <div className="text-[10px] text-slate-500">({row.roomNightsCount} ليلة غرفة)</div>
                      </td>
                      <td className={showAllComparisonColumns ? `px-2.5 ${density.tableCellPy} font-mono tabular-nums whitespace-nowrap` : 'hidden'}>
                        {formatMoney(row.nightlyRate, row.offerCurrency)}
                      </td>
                      <td className={`px-2.5 ${density.tableCellPy} font-mono tabular-nums whitespace-nowrap font-bold text-[#0F1D3A]`}>
                        {formatMoney(row.totalOfferCost, row.offerCurrency)}
                        <div className="text-[10px] font-normal text-slate-500">العملة: {row.offerCurrency}</div>
                      </td>
                      <td className={`px-2.5 ${density.tableCellPy} font-mono tabular-nums whitespace-nowrap`}>
                        <div className="font-bold text-[#6E1423]">
                          {formatMoney(row.normalizedCostInReservationCurrency, row.reservationCurrency)}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          معامل التحويل: {row.documentedExchangeRate}
                        </div>
                      </td>
                      <td className={`px-2.5 ${density.tableCellPy} font-mono tabular-nums whitespace-nowrap`}>
                        <span
                          className={
                            row.projectedNetProfitInReservationCurrency >= 0
                              ? 'font-bold text-[#0D684E]'
                              : 'font-bold text-rose-700'
                          }
                        >
                          {formatMoney(row.projectedNetProfitInReservationCurrency, row.reservationCurrency)}
                        </span>
                      </td>
                      <td className={showAllComparisonColumns ? `px-2.5 ${density.tableCellPy} text-[11px] max-w-[160px]` : 'hidden'}>
                        {row.mealPlanAndServices}
                      </td>
                      <td className={showAllComparisonColumns ? `px-2.5 ${density.tableCellPy} text-[11px] max-w-[200px]` : 'hidden'}>
                        <div className="text-slate-800">الدفع: {row.paymentTerms}</div>
                        <div className="text-slate-500 mt-0.5">الإلغاء: {row.cancellationPolicy}</div>
                      </td>
                      <td className="px-2.5 py-2.5">
                        <div
                          className={`font-mono text-[11px] font-bold ${
                            row.availabilityStatus === 'CONFIRMED'
                              ? 'text-[#0D684E]'
                              : row.availabilityStatus === 'TENTATIVE'
                                ? 'text-amber-700'
                                : row.availabilityStatus === 'REJECTED' || row.availabilityStatus === 'EXPIRED'
                                  ? 'text-rose-700'
                                  : 'text-slate-700'
                          }`}
                        >
                          {row.availabilityStatus}
                        </div>
                        <div className="text-[10px] text-slate-600">{row.availabilityStatusAr}</div>
                        {row.offerValidityDeadline && (
                          <div className="text-[10px] font-mono text-amber-800 mt-0.5">
                            المهلة: {formatDate(row.offerValidityDeadline)}
                          </div>
                        )}
                      </td>
                      <td className="px-2.5 py-2.5 whitespace-nowrap">
                        {row.isSelectedOffer ? (
                          <div className="space-y-1">
                            <span className="block text-[11px] font-bold text-[#0D684E]">مرتبط بالحجز</span>
                            <button
                              type="button"
                              onClick={() => handleDeselectSupplierOffer(row.requestId)}
                              className="px-2.5 py-1 rounded bg-rose-50 hover:bg-rose-100 text-[#6E1423] border border-rose-200 text-[11px] font-semibold cursor-pointer"
                            >
                              إلغاء الاختيار (موثق)
                            </button>
                          </div>
                        ) : canBeSelected ? (
                          <button
                            type="button"
                            onClick={() => handleSelectSupplierOffer(row.requestId)}
                            className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-[11px] font-semibold cursor-pointer"
                          >
                            اعتماد واختيار العرض
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">محفوظ في السجل التاريخي</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {comparisonRows.length === 0 && (
                  <tr>
                    <td colSpan={13} className="px-4 py-6 text-center bg-[#FAF8F5]">
                      <div className="max-w-lg mx-auto space-y-2">
                        <div className="text-xs font-bold text-[#0F1D3A]">
                          لا توجد عروض موردين مسجلة حتى الآن للحجز ({activeComparisonReservation.reservationNumber} — {activeComparisonReservation.leadGuestName})
                        </div>
                        <p className="text-[11px] text-slate-600">
                          يمكنك إضافة عرض أو محاولة توريد جديدة لهذا الحجز لمقارنة أسعار الموردين وشروطهم بشكل عادل.
                        </p>
                        <button
                          type="button"
                          onClick={() => setShowAddSourcingModal(true)}
                          className="px-4 py-2 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5 text-[#C9A84C]" />
                          <span>+ إضافة أول عرض مورد لهذا الحجز</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Supplier Requests Personalized Workspace Toolbar & Customizable Operational Table */}
      <EnterpriseWorkspaceToolbar
        module="SUPPLIER_REQUESTS"
        tableId="supplier_requests_table"
        schema={SUPPLIER_REQUESTS_TABLE_SCHEMA}
        columns={supplierRequestsWorkspace.columns}
        savedViews={supplierRequestsWorkspace.savedViews}
        systemPresets={SUPPLIER_REQUEST_SYSTEM_PRESETS}
        activeViewId={supplierRequestsWorkspace.activeViewId}
        onSelectSystemPreset={(preset) => {
          supplierRequestsWorkspace.setActiveSavedViewId(null);
          supplierRequestsWorkspace.setActiveViewId(preset.id);
          const fp = preset.filterParams || {};
          setSupplierPendingOnly(Boolean(fp.pendingOnly));
          setSupplierStatusFilter(fp.status ?? 'ALL');
          if (preset.id === 'ALL') {
            setSupplierSearchQuery('');
          }
        }}
        onSelectSavedView={(view) => {
          supplierRequestsWorkspace.setActiveViewId(view.id);
          const fp = view.filterParams || {};
          setSupplierPendingOnly(Boolean(fp.pendingOnly));
          setSupplierStatusFilter(fp.status ?? 'ALL');
          if (typeof view.searchQuery === 'string') setSupplierSearchQuery(view.searchQuery);
          if (view.viewMode) supplierRequestsWorkspace.setViewMode(view.viewMode);
        }}
        onSaveNewView={(name, isDefault) => {
          supplierRequestsWorkspace.createOrUpdateSavedView({
            name,
            isDefault,
            searchQuery: supplierSearchQuery,
            filterParams: {
              pendingOnly: supplierPendingOnly,
              status: supplierStatusFilter,
            },
          });
        }}
        onUpdateActiveView={(viewId) => {
          const existing = supplierRequestsWorkspace.savedViews.find((v) => v.id === viewId);
          if (!existing) return;
          supplierRequestsWorkspace.createOrUpdateSavedView({
            id: existing.id,
            name: existing.name,
            isDefault: existing.isDefault,
            searchQuery: supplierSearchQuery,
            filterParams: {
              pendingOnly: supplierPendingOnly,
              status: supplierStatusFilter,
            },
          });
        }}
        onRenameView={supplierRequestsWorkspace.renameSavedView}
        onDuplicateView={supplierRequestsWorkspace.duplicateSavedView}
        onDeleteView={supplierRequestsWorkspace.deleteSavedView}
        onToggleDefaultView={supplierRequestsWorkspace.toggleDefaultSavedView}
        onToggleColumnVisibility={supplierRequestsWorkspace.toggleColumnVisibility}
        onMoveColumnOrder={supplierRequestsWorkspace.moveColumnOrder}
        onSetColumnWidth={supplierRequestsWorkspace.setColumnWidth}
        onResetColumns={supplierRequestsWorkspace.resetColumnsToDefault}
        onResetWorkspace={() => {
          supplierRequestsWorkspace.resetEntireModuleWorkspace();
          setSupplierPendingOnly(false);
          setSupplierStatusFilter('ALL');
          setSupplierSearchQuery('');
        }}
        viewMode={supplierRequestsWorkspace.viewMode}
        onViewModeChange={supplierRequestsWorkspace.setViewMode}
        showViewModeToggle={true}
        totalCount={snapshot.supplierRequests.length}
        filteredCount={filteredSupplierRequests.length}
        activeFilterChips={[
          ...(supplierSearchQuery.trim()
            ? [
                {
                  id: 'supSearch',
                  labelAr: 'بحث الطلبات',
                  valueAr: supplierSearchQuery,
                  onRemove: () => setSupplierSearchQuery(''),
                },
              ]
            : []),
          ...(supplierPendingOnly || supplierStatusFilter !== 'ALL'
            ? [
                {
                  id: 'supStatus',
                  labelAr: 'فلتر الطلبات',
                  valueAr: supplierPendingOnly ? 'المعلقة فقط' : supplierStatusFilter,
                  onRemove: () => {
                    setSupplierPendingOnly(false);
                    setSupplierStatusFilter('ALL');
                  },
                },
              ]
            : []),
        ]}
        onClearAllFilters={() => {
          setSupplierPendingOnly(false);
          setSupplierStatusFilter('ALL');
          setSupplierSearchQuery('');
          supplierRequestsWorkspace.setActiveViewId('ALL');
        }}
      />

      {supplierRequestsWorkspace.viewMode === 'SMART_TABLE' && (
        <div
          data-testid="supplier-requests-smart-table-container"
          className="bg-white rounded-xl border border-[#E2E0D8] overflow-hidden shadow-xs"
        >
          <div className="px-4 py-2.5 bg-[#FAF8F5] border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#0F1D3A]">
              الجدول التشغيلي لطلبات وعروض الموردين ({filteredSupplierRequests.length})
            </span>
            <input
              type="text"
              value={supplierSearchQuery}
              onChange={(e) => setSupplierSearchQuery(e.target.value)}
              placeholder="بحث برقم الطلب، المورد، الفندق أو رقم الحجز..."
              className="px-3 py-1 rounded-lg border border-[#E2E0D8] bg-white text-xs min-w-[240px]"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs" data-testid="supplier-requests-customizable-table">
              <thead className="bg-[#0F1D3A] text-white">
                <tr>
                  {supplierRequestsWorkspace.orderedVisibleColumns.map(({ pref, schema }) => (
                    <th
                      key={pref.columnKey}
                      style={{
                        width: pref.widthPx ? `${pref.widthPx}px` : undefined,
                        minWidth: pref.widthPx ? `${pref.widthPx}px` : undefined,
                      }}
                      className="px-3 py-2.5 whitespace-nowrap"
                    >
                      {schema.labelAr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredSupplierRequests.map((req) => {
                  const supplier = snapshot.suppliers.find((s) => s.id === req.supplierId);
                  const hotel = snapshot.hotels.find((h) => h.id === req.hotelId);
                  const isSelected = activeSupplierRequest?.id === req.id;
                  const reqStatusSpec = getSupplierRequestStatusSpec(req.status);
                  return (
                    <tr
                      key={req.id}
                      onClick={() => {
                        onSelectEntity(req.id);
                        setComparisonReservationId(req.customerReservationId);
                        setSupFeedback(null);
                      }}
                      className={`cursor-pointer transition-colors ${
                        isSelected ? 'bg-amber-50/70 font-semibold' : 'hover:bg-slate-50'
                      }`}
                    >
                      {supplierRequestsWorkspace.orderedVisibleColumns.map(({ pref }) => {
                        const widthStyle = {
                          width: pref.widthPx ? `${pref.widthPx}px` : undefined,
                          minWidth: pref.widthPx ? `${pref.widthPx}px` : undefined,
                        };
                        switch (pref.columnKey) {
                          case 'requestNumber':
                            return (
                              <td
                                key={pref.columnKey}
                                style={widthStyle}
                                className={`px-3 ${density.tableCellPy} font-mono font-bold text-[#6E1423]`}
                              >
                                {req.requestNumber}
                                {req.isSelectedOffer && (
                                  <span className="block text-[10px] font-sans text-[#0D684E]">
                                    العرض المعتمد
                                  </span>
                                )}
                              </td>
                            );
                          case 'supplierName':
                            return (
                              <td
                                key={pref.columnKey}
                                style={widthStyle}
                                className={`px-3 ${density.tableCellPy} font-bold text-[#0F1D3A]`}
                              >
                                {supplier?.tradeName}
                              </td>
                            );
                          case 'hotelAndReservation':
                            return (
                              <td
                                key={pref.columnKey}
                                style={widthStyle}
                                className={`px-3 ${density.tableCellPy}`}
                              >
                                <div className="font-semibold text-slate-800">{hotel?.nameAr}</div>
                                <div className="text-[11px] font-mono text-slate-500">
                                  حجز: {req.reservationNumber}
                                </div>
                              </td>
                            );
                          case 'stayDates':
                            return (
                              <td
                                key={pref.columnKey}
                                style={widthStyle}
                                className={`px-3 ${density.tableCellPy} font-mono whitespace-nowrap`}
                              >
                                {formatDate(req.checkIn)} — {formatDate(req.checkOut)}
                              </td>
                            );
                          case 'quotedTotal':
                            return (
                              <td
                                key={pref.columnKey}
                                style={widthStyle}
                                className={`px-3 ${density.tableCellPy} font-mono font-bold text-[#0F1D3A]`}
                              >
                                {formatMoney(req.supplierQuotedTotal, req.currency)}
                              </td>
                            );
                          case 'statusAndDeadline':
                            return (
                              <td
                                key={pref.columnKey}
                                style={widthStyle}
                                className={`px-3 ${density.tableCellPy}`}
                              >
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${reqStatusSpec.className}`}
                                >
                                  {reqStatusSpec.labelAr}
                                </span>
                              </td>
                            );
                          case 'actions':
                            return (
                              <td
                                key={pref.columnKey}
                                style={widthStyle}
                                className={`px-3 ${density.tableCellPy}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => onNavigate('RESERVATIONS', req.customerReservationId)}
                                  className="px-2 py-1 rounded bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] text-[11px] font-semibold cursor-pointer"
                                >
                                  فتح الحجز
                                </button>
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div
          className={`${
            supplierRequestsWorkspace.viewMode === 'SMART_TABLE' ? 'hidden' : 'lg:col-span-5'
          } space-y-3`}
        >
          <div className="flex items-center justify-between gap-2 bg-white px-3.5 py-2 rounded-xl border border-[#E2E0D8] text-xs">
            <span className="font-bold text-[#0F1D3A]">
              سجل طلبات الموردين ({filteredSupplierRequests.length})
            </span>
            <div className="flex items-center gap-1 p-0.5 bg-[#F1EFEA] rounded-lg">
              <button
                type="button"
                onClick={() => setSupplierPendingOnly(false)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  !supplierPendingOnly ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                }`}
              >
                الكل
              </button>
              <button
                type="button"
                onClick={() => setSupplierPendingOnly(true)}
                className={`px-2.5 py-1 rounded font-semibold cursor-pointer ${
                  supplierPendingOnly ? 'bg-[#6E1423] text-white' : 'text-slate-600'
                }`}
              >
                المعلقة فقط
              </button>
            </div>
          </div>

          {filteredSupplierRequests.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="لا توجد طلبات موردين مطابقة"
              description="لم يتم العثور على طلبات موردين تطابق معايير البحث أو التصفية الحالية."
            />
          ) : (
            filteredSupplierRequests.map((req) => {
              const supplier = snapshot.suppliers.find((s) => s.id === req.supplierId);
              const hotel = snapshot.hotels.find((h) => h.id === req.hotelId);
              const isSelected = activeSupplierRequest?.id === req.id;
              const reqStatusSpec = getSupplierRequestStatusSpec(req.status);

              return (
                <button
                  key={req.id}
                  type="button"
                  onClick={() => {
                    onSelectEntity(req.id);
                    setComparisonReservationId(req.customerReservationId);
                    setSupFeedback(null);
                  }}
                  className={`w-full text-right ${density.listCardPadding} rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white border-[#0F1D3A] ring-1 ring-[#0F1D3A]'
                      : 'bg-white border-[#E2E0D8] hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-mono font-bold text-[#6E1423]">
                      {req.requestNumber} {req.isSelectedOffer ? '· العرض المختار' : ''}
                    </span>
                    <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${reqStatusSpec.className}`}>
                      {reqStatusSpec.labelAr}
                    </span>
                  </div>
                  <h3 className="text-sm font-bold text-[#0F1D3A] mt-1">{supplier?.tradeName}</h3>
                  <p className="text-xs text-slate-600">
                    الفندق: {hotel?.nameAr} · مرتبط بالحجز: <span className="font-mono">{req.reservationNumber}</span>
                  </p>
                  <div className="mt-3 pt-2 border-t border-[#E2E0D8]/60 flex items-center justify-between text-xs font-mono tabular-nums">
                    <span>
                      {formatDate(req.checkIn)} — {formatDate(req.checkOut)}
                    </span>
                    <span className="font-bold text-[#0F1D3A]">
                      عرض المورد: {formatMoney(req.supplierQuotedTotal, req.currency)}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div
          className={`${
            supplierRequestsWorkspace.viewMode === 'SMART_TABLE' ? 'lg:col-span-12' : 'lg:col-span-7'
          } bg-white rounded-xl border border-[#E2E0D8] ${density.cardPadding} space-y-5`}
        >
          {activeSupplierRequest ? (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2E0D8] pb-4">
                <div>
                  <div className="text-xs font-mono font-bold text-[#6E1423]">
                    طلب المورد: {activeSupplierRequest.requestNumber} · مرتبط بحجز العميل:{' '}
                    {activeSupplierRequest.reservationNumber}
                  </div>
                  <h3 className="text-lg font-bold text-[#0F1D3A] mt-1">
                    {snapshot.suppliers.find((s) => s.id === activeSupplierRequest.supplierId)?.tradeName}
                  </h3>
                  <p className="text-xs text-slate-600">
                    تاريخ الإرسال: {formatDateTime(activeSupplierRequest.sentAt)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {(() => {
                    const linkedRes = snapshot.reservations.find(
                      (r) => r.id === activeSupplierRequest.customerReservationId
                    );
                    const supObj = snapshot.suppliers.find((s) => s.id === activeSupplierRequest.supplierId);
                    const hotelObj = snapshot.hotels.find((h) => h.id === activeSupplierRequest.hotelId);
                    const reqText = buildSupplierRequestText({
                      request: activeSupplierRequest,
                      reservation: linkedRes,
                      hotel: hotelObj,
                      supplier: supObj,
                      businessProfile: snapshot.businessProfile,
                    });
                    return (
                      <>
                        <a
                          href={buildWhatsAppHref(supObj?.phone, reqText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0D684E] text-xs font-semibold flex items-center gap-1.5"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>واتساب للمورد</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => copyTextWithFeedback(reqText, 'تم نسخ نص طلب التوفر للمورد')}
                          className="px-3 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-200 border border-slate-300 text-[#0F1D3A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>نسخ الطلب</span>
                        </button>
                        {linkedRes && (
                          <button
                            type="button"
                            onClick={() =>
                              setQuickPayTarget({
                                reservationId: linkedRes.id,
                                direction: 'OUTBOUND_TO_SUPPLIER',
                                overrideSupplierId: activeSupplierRequest.supplierId,
                                overrideSupplierAmount: activeSupplierRequest.supplierQuotedTotal,
                                overrideCurrency: activeSupplierRequest.currency,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>سداد دفعة للمورد</span>
                          </button>
                        )}
                      </>
                    );
                  })()}
                  <button
                    type="button"
                    onClick={() => onNavigate('RESERVATIONS', activeSupplierRequest.customerReservationId)}
                    className="px-3 py-1.5 rounded-lg bg-[#F1EFEA] text-[#0F1D3A] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <span>فتح حجز العميل المرتبط</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Price Comparison & Deadline */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#FAF8F5] p-4 rounded-xl border border-slate-200 text-xs font-mono">
                <div>
                  <span className="text-slate-500 font-sans block">التكلفة المستهدفة</span>
                  <span className="font-bold text-[#0F1D3A] mt-0.5 block">
                    {formatMoney(activeSupplierRequest.customerTargetCost, activeSupplierRequest.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-sans block">سعر رد المورد الفعلي</span>
                  <span className="font-bold text-[#6E1423] mt-0.5 block">
                    {formatMoney(activeSupplierRequest.supplierQuotedTotal, activeSupplierRequest.currency)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500 font-sans block">فرق السعر (Variance)</span>
                  <span className="font-bold text-amber-800 mt-0.5 block">
                    {formatMoney(activeSupplierRequest.priceVariance, activeSupplierRequest.currency)}
                  </span>
                </div>
              </div>

              {activeSupplierRequest.tentativeExpiresAt && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-2.5 text-xs text-amber-900">
                  <Clock className="w-4 h-4 shrink-0 text-amber-700" />
                  <div>
                    <span className="font-bold">تنبيه مهلة صلاحية الـ Tentative لدى المورد: </span>
                    <span className="font-mono">{formatDateTime(activeSupplierRequest.tentativeExpiresAt)}</span>
                  </div>
                </div>
              )}

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-bold text-[#0F1D3A]">ملاحظات وشروط رد المورد المسجل:</div>
                <p className="text-slate-700">{activeSupplierRequest.supplierResponseNotes}</p>
                {activeSupplierRequest.selectionReason && (
                  <p className="text-[#0D684E] font-semibold">
                    سبب الاختيار المسجل: {activeSupplierRequest.selectionReason}
                  </p>
                )}
                {activeSupplierRequest.deselectionReason && (
                  <p className="text-[#6E1423] font-semibold">
                    سبب إلغاء الاختيار المسجل: {activeSupplierRequest.deselectionReason}
                  </p>
                )}
              </div>

              {/* Form to record Supplier Response & Confirmation */}
              <form
                onSubmit={handleUpdateSupplierRequest}
                className="bg-[#FAF8F5] p-4 rounded-xl border border-slate-200 space-y-3 text-xs"
              >
                <div className="font-bold text-[#0F1D3A]">تسجيل رد المورد وتحديث حالة الطلب المستقلة</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 mb-1">حالة طلب المورد</label>
                    <select
                      value={supTargetStatus}
                      onChange={(e) => setSupTargetStatus(e.target.value as SupplierBookingStatus)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 bg-white font-mono"
                    >
                      <option value="TENTATIVE">TENTATIVE — موافقة مبدئية</option>
                      <option value="CONFIRMED">CONFIRMED — تأكيد نهائي</option>
                      <option value="REJECTED">REJECTED — اعتذار/رفض المورد</option>
                      <option value="CANCELLED">CANCELLED — ملغى</option>
                      <option value="EXPIRED">EXPIRED — انتهاء المهلة</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">السعر المرسل من المورد</label>
                    <input
                      type="number"
                      value={supQuotedTotal}
                      onChange={(e) => setSupQuotedTotal(Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 mb-1">رقم تأكيد المورد النهائي</label>
                    <input
                      type="text"
                      value={supConfirmCode}
                      onChange={(e) => setSupConfirmCode(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-slate-600 mb-1">تفاصيل رد المورد / الشروط</label>
                  <input
                    type="text"
                    value={supResponseNotes}
                    onChange={(e) => setSupResponseNotes(e.target.value)}
                    placeholder="أدخل نص رد المورد أو رقم المرجع..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                </div>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={syncCustomerFlag}
                    onChange={(e) => setSyncCustomerFlag(e.target.checked)}
                  />
                  <span className="font-medium text-slate-700">
                    اعتماد تحديث حالة وتكلفة التوريد لحجز العميل المرتبط ({activeSupplierRequest.reservationNumber}) مع الحفاظ التام على سعر البيع للعميل
                  </span>
                </label>
                {supFeedback && (
                  <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800 font-semibold">{supFeedback}</div>
                )}
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold cursor-pointer"
                  >
                    حفظ رد المورد
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="text-center py-12 text-xs text-slate-500">اختر طلب مورد لعرض تفاصيله.</div>
          )}
        </div>
      </div>

      {/* Add Supplier Sourcing Attempt Modal (Order 02 Section 1 & 2) */}
      <UnifiedModal
        open={showAddSourcingModal && Boolean(activeComparisonReservation)}
        onClose={() => setShowAddSourcingModal(false)}
        title={
          activeComparisonReservation
            ? `إضافة محاولة توريد / عرض مورد جديد للحجز (${activeComparisonReservation.reservationNumber})`
            : 'إضافة محاولة توريد'
        }
        subtitle="لا يتم إنشاء حجز عميل مكرر — تُربط هذه المحاولة بالحجز الأصلي للمقارنة العادلة"
        maxWidth="2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowAddSourcingModal(false)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="add-sourcing-form"
              className="px-5 py-2 rounded-lg bg-[#6E1423] hover:bg-[#520e1a] text-white font-semibold transition-colors cursor-pointer shadow-xs"
            >
              حفظ عرض المورد وإضافته للمقارنة
            </button>
          </>
        }
      >
        {activeComparisonReservation && (
          <form id="add-sourcing-form" onSubmit={handleCreateSourcingAttemptSubmit} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-semibold text-slate-700">المورد الفندقي</label>
                    <button
                      type="button"
                      onClick={() => {
                        setQuickSupplierTarget('SOURCING');
                        setShowQuickSupplierModal(true);
                      }}
                      className="text-[11px] font-bold text-[#0D684E] hover:underline flex items-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>مورد جديد</span>
                    </button>
                  </div>
                  <select
                    value={newAttemptSupplierId}
                    onChange={(e) => {
                      setNewAttemptSupplierId(e.target.value);
                      const sup = snapshot.suppliers.find((s) => s.id === e.target.value);
                      if (sup) {
                        setNewAttemptCurrency(sup.defaultCurrency);
                        setNewAttemptPaymentTerms(sup.paymentTerms);
                        setNewAttemptCancelPolicy(sup.cancellationPolicy);
                      }
                    }}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    {snapshot.suppliers.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.tradeName} ({s.defaultCurrency})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">سعر الليلة للغرفة الواحدة</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={newAttemptNightlyRate}
                    onChange={(e) => setNewAttemptNightlyRate(Number(e.target.value))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">عملة عرض المورد</label>
                  <select
                    value={newAttemptCurrency}
                    onChange={(e) => setNewAttemptCurrency(e.target.value as CurrencyCode)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
                  >
                    <option value="MAD">MAD — الدرهم المغربي</option>
                    <option value="SAR">SAR — الريال السعودي</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">حالة التوفر المبدئية</label>
                  <select
                    value={newAttemptInitialStatus}
                    onChange={(e) => setNewAttemptInitialStatus(e.target.value as SupplierBookingStatus)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
                  >
                    <option value="REQUEST">REQUEST — استفسار مرسل</option>
                    <option value="TENTATIVE">TENTATIVE — متاح تحت المهلة</option>
                    <option value="CONFIRMED">CONFIRMED — مؤكد من المورد</option>
                    <option value="REJECTED">REJECTED — اعتذار المورد</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">رقم مرجع المورد / العرض</label>
                  <input
                    type="text"
                    value={newAttemptConfirmNo}
                    onChange={(e) => setNewAttemptConfirmNo(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">مهلة صلاحية العرض</label>
                  <input
                    type="text"
                    value={newAttemptExpiresAt}
                    onChange={(e) => setNewAttemptExpiresAt(e.target.value)}
                    placeholder="YYYY-MM-DDTHH:mm:ssZ"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الوجبات والخدمات</label>
                  <input
                    type="text"
                    value={newAttemptMealPlan}
                    onChange={(e) => setNewAttemptMealPlan(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">شروط الدفع</label>
                  <input
                    type="text"
                    value={newAttemptPaymentTerms}
                    onChange={(e) => setNewAttemptPaymentTerms(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">سياسة الإلغاء</label>
                  <input
                    type="text"
                    value={newAttemptCancelPolicy}
                    onChange={(e) => setNewAttemptCancelPolicy(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">ملاحظات عرض المورد</label>
                <input
                  type="text"
                  value={newAttemptNotes}
                  onChange={(e) => setNewAttemptNotes(e.target.value)}
                  placeholder="تفاصيل العرض أو سبب اعتذار المورد..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                />
              </div>

            </form>
          )}
        </UnifiedModal>

      {/* Stacked Floating Modals over Supplier Requests View */}
      <QuickEntityModal
        open={showQuickSupplierModal && quickSupplierTarget === 'SOURCING'}
        entityType="SUPPLIER"
        allowSwitch={true}
        snapshot={snapshot}
        onClose={() => setShowQuickSupplierModal(false)}
        onSupplierCreated={(created) => {
          setNewAttemptSupplierId(created.id);
          setNewAttemptCurrency(created.defaultCurrency);
          setNewAttemptPaymentTerms(created.paymentTerms);
          setNewAttemptCancelPolicy(created.cancellationPolicy);
        }}
      />
      <QuickRecordPaymentModal
        open={Boolean(quickPayTarget && liveQuickPayReservation)}
        snapshot={snapshot}
        reservation={liveQuickPayReservation}
        defaultDirection={quickPayTarget?.direction ?? 'OUTBOUND_TO_SUPPLIER'}
        overrideSupplierId={quickPayTarget?.overrideSupplierId}
        overrideSupplierAmount={quickPayTarget?.overrideSupplierAmount}
        overrideCurrency={quickPayTarget?.overrideCurrency}
        onClose={() => setQuickPayTarget(null)}
      />
    </div>
  );
};
