import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bell,
  Building2,
  Calendar,
  ClipboardCheck,
  Download,
  FileBarChart,
  FileCheck2,
  FolderKanban,
  Hotel as HotelIcon,
  Landmark,
  LayoutDashboard,
  Lock,
  Menu,
  Search,
  Send,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
  X,
  ArrowUpRight,
  TrendingUp,
  Sliders,
  Keyboard,
  PanelRightClose,
  PanelRightOpen,
  Scale,
  ReceiptText,
  LogOut,
  RefreshCw,
  ShieldAlert,
  UserCheck,
  Activity,
  WifiOff,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { BookingStatus, NavigationModuleId, PaymentStatus } from './types/irm';
import { irmRepository } from './repositories/irmRepository';
import { IrmDatabaseSnapshot } from './repositories/seedData';
import {
  buildPartyStatementByCurrency,
  buildSixMonthProfitTrends,
  calculateNightlyInventoryCell,
} from './services/irmEngine';
import {
  analyzeUpcoming24hCheckIns,
  checkInMonitorService,
} from './services/checkInMonitorService';
import {
  addDaysToIsoDate,
  enumerateStayNights,
  formatDate,
  formatMoney,
  getCurrentLocalIsoDate,
  getCurrentLocalMonthKey,
} from './utils/formatDate';
import {
  CollapsibleSection,
  densityBus,
  DensityModeSwitcher,
  EnterpriseKpiCard,
  getBookingStatusSpec,
  getPaymentStatusSpec,
  getSupplyTypeSpec,
  toastBus,
  ToastContainer,
  UnifiedModal,
  useUiDensity,
} from './utils/irmUiHelpers';
import { usePWAInstall } from './hooks/usePWAInstall';
import { APP_BUILD_ID } from './services/pwaOfflineService';
import { PinLockScreen } from './components/PinLockScreen';
import { ProactiveCheckInPopup } from './components/ProactiveCheckInPopup';
import { PrintableDocumentModal, PrintableDocumentPayload } from './components/PrintableDocumentModal';
import { PersonalizedWorkspaceModal } from './components/PersonalizedWorkspaceModal';
import { PersonalizedWorkspaceService } from './services/personalizedWorkspaceService';
import { CommandPaletteModal } from './components/CommandPaletteModal';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { RecentItemsService } from './services/recentItemsService';
import { ContractsAndInventoryView } from './components/ContractsAndInventoryView';
import { ReservationsAndSupplierRequestsView } from './components/ReservationsAndSupplierRequestsView';
import { HotelsSuppliersCustomersView } from './components/HotelsSuppliersCustomersView';
import { FinanceStatementsAndCashView } from './components/FinanceStatementsAndCashView';
import { OperationsReportsAndSettingsView } from './components/OperationsReportsAndSettingsView';
import { SalesQuotationsPanel } from './components/SalesQuotationsPanel';
import { ArchiveCenterView } from './components/ArchiveCenterView';
import { CommissionsCenterView } from './components/CommissionsCenterView';
import { TaxCenterView } from './components/TaxCenterView';
import { SimulationCenterView } from './components/SimulationCenterView';

export type QuickAction =
  | {
      type: 'CREATE_RESERVATION';
      contractId?: string;
      customerId?: string;
      hotelId?: string;
      roomTypeId?: string;
      checkIn?: string;
      checkOut?: string;
      buyRate?: number;
    }
  | { type: 'CREATE_CONTRACT'; hotelId?: string; supplierId?: string }
  | {
      type: 'RECORD_PAYMENT';
      reservationId?: string;
      partyId?: string;
      direction?: 'INBOUND_FROM_CUSTOMER' | 'OUTBOUND_TO_SUPPLIER';
    }
  | { type: 'FILTER_HOTEL_INVENTORY'; hotelId: string }
  | { type: 'FILTER_RESERVATIONS'; status?: BookingStatus; paymentStatus?: PaymentStatus }
  | { type: 'FILTER_SUPPLIER_REQUESTS'; pendingOnly?: boolean }
  | { type: 'OPEN_COMMISSION'; commissionRecordId?: string }
  | null;

interface NavItem {
  id: NavigationModuleId;
  labelAr: string;
  groupAr: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'DASHBOARD', labelAr: 'لوحة التحكم', groupAr: 'القيادة والعمليات', icon: LayoutDashboard },
  { id: 'RESERVATIONS', labelAr: 'حجوزات العملاء', groupAr: 'القيادة والعمليات', icon: Calendar },
  { id: 'QUOTATIONS', labelAr: 'عروض الأسعار', groupAr: 'القيادة والعمليات', icon: FileBarChart },
  { id: 'SUPPLIER_REQUESTS', labelAr: 'طلبات الموردين', groupAr: 'القيادة والعمليات', icon: Send },
  { id: 'INVENTORY', labelAr: 'المخزون والغرف الشاغرة', groupAr: 'القيادة والعمليات', icon: ClipboardCheck },
  { id: 'CONTRACTS', labelAr: 'العقود والتوريد', groupAr: 'التوريد والشركاء', icon: FileCheck2 },
  { id: 'HOTELS', labelAr: 'الفنادق', groupAr: 'التوريد والشركاء', icon: HotelIcon },
  { id: 'SUPPLIERS', labelAr: 'الموردون', groupAr: 'التوريد والشركاء', icon: Building2 },
  { id: 'CUSTOMERS', labelAr: 'العملاء والوكالات', groupAr: 'التوريد والشركاء', icon: Users },
  { id: 'OPERATIONS', labelAr: 'الحركة الفندقية اليومية', groupAr: 'الإدارة المالية والتقارير', icon: ClipboardCheck },
  { id: 'FINANCE', labelAr: 'الحسابات وكشوف الحساب', groupAr: 'الإدارة المالية والتقارير', icon: Wallet },
  { id: 'CASH_BANKS', labelAr: 'الصندوق والبنوك', groupAr: 'الإدارة المالية والتقارير', icon: Landmark },
  { id: 'COMMISSIONS', labelAr: 'العمولات والشركاء', groupAr: 'الإدارة المالية والتقارير', icon: Scale },
  { id: 'TAX_CENTER', labelAr: 'مركز الضرائب والحوكمة', groupAr: 'الإدارة المالية والتقارير', icon: ReceiptText },
  { id: 'REPORTS', labelAr: 'مركز التقارير', groupAr: 'الإدارة المالية والتقارير', icon: FileBarChart },
  { id: 'DOCUMENTS', labelAr: 'المستندات والوثائق', groupAr: 'النظام والحوكمة', icon: FolderKanban },
  { id: 'ARCHIVE', labelAr: 'الأرشيف والسجلات التاريخية', groupAr: 'النظام والحوكمة', icon: Archive },
  { id: 'NOTIFICATIONS', labelAr: 'الإشعارات والتنبيهات', groupAr: 'النظام والحوكمة', icon: Bell },
  { id: 'SETTINGS', labelAr: 'الإعدادات والهوية المهنية', groupAr: 'النظام والحوكمة', icon: Settings },
  { id: 'AUDIT_USERS', labelAr: 'سجل التدقيق والصلاحيات', groupAr: 'النظام والحوكمة', icon: ShieldCheck },
  { id: 'SIMULATION_CENTER', labelAr: 'مركز المحاكاة والاختبارات', groupAr: 'النظام والحوكمة', icon: Activity },
];

export function App() {
  const [snapshot, setSnapshot] = useState<IrmDatabaseSnapshot>(() => irmRepository.getSnapshot());
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => irmRepository.hasValidAuthenticatedSession());
  const [authBootstrap, setAuthBootstrap] = useState(() => irmRepository.getAuthBootstrapStatus());
  const [activeModule, setActiveModule] = useState<NavigationModuleId>('DASHBOARD');
  const [selectedEntityId, setSelectedEntityId] = useState<string | null>(null);
  const [quickAction, setQuickAction] = useState<QuickAction>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  // Switch User Modal state (Top bar / Mobile drawer)
  const [isSwitchUserModalOpen, setIsSwitchUserModalOpen] = useState(false);
  const [switchTargetUserId, setSwitchTargetUserId] = useState<string>('');
  const [switchPinInput, setSwitchPinInput] = useState<string>('');
  const [switchError, setSwitchError] = useState<string | null>(null);
  const [isSwitchingUser, setIsSwitchingUser] = useState(false);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('irm_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const toggleSidebarCollapsed = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('irm_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // ignore storage restrictions
      }
      return next;
    });
  };
  const [printPayload, setPrintPayload] = useState<PrintableDocumentPayload | null>(null);
  const [isWorkspaceModalOpen, setIsWorkspaceModalOpen] = useState(false);
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);

  const activeUser = useMemo(
    () => (isUnlocked ? irmRepository.getActiveUser(snapshot) : null),
    [isUnlocked, snapshot]
  );
  const activeRole = useMemo(
    () => (isUnlocked ? irmRepository.getActiveRole(snapshot) : null),
    [isUnlocked, snapshot]
  );

  const authorizedNavItems = useMemo(() => {
    if (!isUnlocked || !activeUser) return [];
    return NAV_ITEMS.filter((item) => irmRepository.canAccessModule(item.id, snapshot));
  }, [isUnlocked, activeUser, snapshot]);

  const allowedModuleSet = useMemo(
    () => new Set<NavigationModuleId>(authorizedNavItems.map((n) => n.id)),
    [authorizedNavItems]
  );

  const canViewFinance = useMemo(
    () =>
      isUnlocked &&
      irmRepository.hasPermission(
        ['FINANCE_VIEW', 'MANAGE_FINANCE', 'APPROVE_FINANCE', 'VIEW_STATEMENTS', 'CASH_BANKS_MANAGE'],
        snapshot
      ),
    [isUnlocked, snapshot]
  );

  const canViewReports = useMemo(
    () =>
      isUnlocked &&
      irmRepository.hasPermission(['REPORTS_VIEW', 'EXPORT_REPORTS', 'MANAGE_FINANCE', 'APPROVE_FINANCE'], snapshot),
    [isUnlocked, snapshot]
  );

  const canCreateReservation = useMemo(
    () => isUnlocked && irmRepository.hasPermission(['RESERVATIONS_CREATE', 'MANAGE_RESERVATIONS'], snapshot),
    [isUnlocked, snapshot]
  );

  const [dashboardWidgets, setDashboardWidgets] = useState(() =>
    PersonalizedWorkspaceService.getDashboardWidgets(irmRepository.getActiveUser()?.id ?? null)
  );
  const handleRefreshWorkspace = () => {
    setDashboardWidgets(PersonalizedWorkspaceService.getDashboardWidgets(activeUser?.id ?? null));
  };
  const [chartType, setChartType] = useState<'BAR' | 'AREA'>('BAR');
  const [chartCurrency, setChartCurrency] = useState<'BOTH' | 'SAR' | 'MAD'>('BOTH');
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const uid = activeUser?.id ?? null;
    RecentItemsService.setActiveUserContext(uid);
    PersonalizedWorkspaceService.setActiveUserContext(uid);
    densityBus.syncForUser(uid);
    setDashboardWidgets(PersonalizedWorkspaceService.getDashboardWidgets(uid));
  }, [activeUser?.id]);

  useEffect(() => {
    if (!isUnlocked) return;
    if (!allowedModuleSet.has(activeModule) && authorizedNavItems.length > 0) {
      setActiveModule(authorizedNavItems[0].id);
      setSelectedEntityId(null);
      setQuickAction(null);
    }
  }, [isUnlocked, activeModule, allowedModuleSet, authorizedNavItems]);

  // Proactive 24-Hour Check-in Alert State (non-intrusive floating popup; auto-minimized on tablet/mobile <= 1024px)
  const [clockTick, setClockTick] = useState<number>(() => Date.now());
  const [isProactiveMinimized, setIsProactiveMinimized] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth <= 1024 : false
  );
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onResize = () => {
      if (window.innerWidth <= 1024) {
        setIsProactiveMinimized(true);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  const [snoozedUntilMs, setSnoozedUntilMs] = useState<number | null>(null);
  const [dismissedCheckInIds, setDismissedCheckInIds] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('irm_dismissed_proactive_checkins');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const { tokens: density } = useUiDensity();
  const { isInstallable, isInstalled, isOnline, install } = usePWAInstall();

  // Periodic 60-second clock tick so real-time 24h check-in thresholds trigger proactively without reload
  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockTick(Date.now());
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const allUpcoming24hAlerts = useMemo(
    () => analyzeUpcoming24hCheckIns(snapshot, new Date(clockTick)),
    [snapshot, clockTick]
  );

  const visibleProactiveAlerts = useMemo(() => {
    if (snoozedUntilMs && clockTick < snoozedUntilMs) return [];
    return allUpcoming24hAlerts.filter((a) => !dismissedCheckInIds.includes(a.reservationId));
  }, [allUpcoming24hAlerts, dismissedCheckInIds, snoozedUntilMs, clockTick]);

  const handleDismissProactiveAlert = (reservationId: string) => {
    setDismissedCheckInIds((prev) => {
      const next = prev.includes(reservationId) ? prev : [...prev, reservationId];
      try {
        sessionStorage.setItem('irm_dismissed_proactive_checkins', JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const handleSnoozeProactiveAlerts = () => {
    setSnoozedUntilMs(Date.now() + 30 * 60 * 1000);
    toastBus.show('تم تأجيل تنبيهات الدخول الاستباقية لمدة 30 دقيقة', 'info');
  };

  const handleRestoreProactiveAlerts = () => {
    if (allUpcoming24hAlerts.length === 0) {
      handleNavigate('NOTIFICATIONS');
      return;
    }
    setSnoozedUntilMs(null);
    setDismissedCheckInIds([]);
    setIsProactiveMinimized(false);
    try {
      sessionStorage.removeItem('irm_dismissed_proactive_checkins');
    } catch {
      // ignore storage errors
    }
  };

  // Global keyboard shortcuts (aligned with KeyboardShortcutsModal: Ctrl+K, /, Ctrl+Alt+N, Ctrl+Alt+B, Esc)
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const keyLower = typeof e.key === 'string' ? e.key.toLowerCase() : '';

      // Ctrl+K / Cmd+K -> Toggle Command Palette (authenticated only)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && keyLower === 'k') {
        if (!isUnlocked) return;
        e.preventDefault();
        setIsCommandPaletteOpen((prev) => !prev);
        return;
      }

      // Ctrl+Alt+N -> Quick Action: Create New Reservation (RBAC guarded)
      if ((e.ctrlKey || e.metaKey) && e.altKey && keyLower === 'n') {
        if (!isUnlocked || !canCreateReservation) return;
        e.preventDefault();
        setIsCommandPaletteOpen(false);
        setIsWorkspaceModalOpen(false);
        setIsShortcutsModalOpen(false);
        setMobileMenuOpen(false);
        setGlobalSearch('');
        setQuickAction({ type: 'CREATE_RESERVATION' });
        setActiveModule('RESERVATIONS');
        return;
      }

      // Ctrl+Alt+B -> Navigate to Backup & Settings (RBAC guarded)
      if ((e.ctrlKey || e.metaKey) && e.altKey && keyLower === 'b') {
        if (!isUnlocked || !allowedModuleSet.has('SETTINGS')) return;
        e.preventDefault();
        setIsCommandPaletteOpen(false);
        setIsWorkspaceModalOpen(false);
        setIsShortcutsModalOpen(false);
        setMobileMenuOpen(false);
        setGlobalSearch('');
        setQuickAction(null);
        setSelectedEntityId(null);
        setActiveModule('SETTINGS');
        return;
      }

      // "/" -> Focus Global Search (when not typing inside an input/textarea and no modal is open)
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !isTypingTarget(e.target) &&
        !isCommandPaletteOpen &&
        !isWorkspaceModalOpen &&
        !isShortcutsModalOpen &&
        !printPayload
      ) {
        e.preventDefault();
        if (searchInputRef.current && searchInputRef.current.offsetParent !== null) {
          searchInputRef.current.focus();
          searchInputRef.current.select();
        } else {
          setMobileSearchOpen(true);
        }
        return;
      }

      // Escape -> Dismiss topmost modal / drawer / search
      if (e.key === 'Escape') {
        if (isShortcutsModalOpen) {
          setIsShortcutsModalOpen(false);
        } else if (isWorkspaceModalOpen) {
          setIsWorkspaceModalOpen(false);
        } else if (printPayload) {
          setPrintPayload(null);
        } else if (isCommandPaletteOpen) {
          setIsCommandPaletteOpen(false);
        } else if (mobileMenuOpen) {
          setMobileMenuOpen(false);
        } else if (mobileSearchOpen) {
          setMobileSearchOpen(false);
          setGlobalSearch('');
        } else if (globalSearch) {
          setGlobalSearch('');
          searchInputRef.current?.blur();
        } else if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    allowedModuleSet,
    canCreateReservation,
    globalSearch,
    isCommandPaletteOpen,
    isShortcutsModalOpen,
    isUnlocked,
    isWorkspaceModalOpen,
    mobileMenuOpen,
    mobileSearchOpen,
    printPayload,
  ]);

  useEffect(() => {
    irmRepository
      .init()
      .then(() => {
        checkInMonitorService.start(60);
        setSnapshot({ ...irmRepository.getSnapshot() });
        setIsUnlocked(irmRepository.hasValidAuthenticatedSession());
        setAuthBootstrap(irmRepository.getAuthBootstrapStatus());
      })
      .catch(() => {
        setSnapshot({ ...irmRepository.getSnapshot() });
        setIsUnlocked(false);
        setAuthBootstrap(irmRepository.getAuthBootstrapStatus());
      });
    const unsub = irmRepository.subscribe(() => {
      setSnapshot({ ...irmRepository.getSnapshot() });
      setIsUnlocked(irmRepository.hasValidAuthenticatedSession());
      setAuthBootstrap(irmRepository.getAuthBootstrapStatus());
    });
    return () => {
      unsub();
      checkInMonitorService.stop();
    };
  }, []);

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
    setIsCommandPaletteOpen(false);
    setIsWorkspaceModalOpen(false);
    setIsShortcutsModalOpen(false);
    setIsSwitchUserModalOpen(false);
    setPrintPayload(null);
    setGlobalSearch('');
    setSelectedEntityId(null);
    setQuickAction(null);
    await irmRepository.logout('تسجيل خروج / قفل الشاشة من قبل المستخدم');
    RecentItemsService.setActiveUserContext(null);
    PersonalizedWorkspaceService.setActiveUserContext(null);
    densityBus.syncForUser(null);
    setActiveModule('DASHBOARD');
    setIsUnlocked(false);
  };

  const handleOpenSwitchUserModal = () => {
    const candidates = irmRepository
      .getLoginCandidates()
      .filter((c) => c.accountStatus === 'ACTIVE' && c.id !== activeUser?.id);
    setSwitchTargetUserId(candidates[0]?.id ?? '');
    setSwitchPinInput('');
    setSwitchError(null);
    setMobileMenuOpen(false);
    setIsSwitchUserModalOpen(true);
  };

  const handleSubmitSwitchUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!switchTargetUserId || isSwitchingUser) return;
    if (!switchPinInput.trim()) {
      setSwitchError('يرجى إدخال رمز الدخول السري (PIN) للحساب المستهدف.');
      return;
    }
    setIsSwitchingUser(true);
    setSwitchError(null);
    try {
      const res = await irmRepository.switchActiveUser(switchTargetUserId, switchPinInput.trim());
      setSwitchPinInput('');
      if (res.success) {
        setIsSwitchUserModalOpen(false);
        setSwitchError(null);
        setGlobalSearch('');
        setSelectedEntityId(null);
        setQuickAction(null);
        if (res.requiresPinChange) {
          toastBus.show('يلزم تغيير رمز PIN للحساب المختار قبل المتابعة.', 'info');
          setIsUnlocked(false);
          return;
        }
        const nextUid = irmRepository.getActiveUser()?.id ?? null;
        RecentItemsService.setActiveUserContext(nextUid);
        PersonalizedWorkspaceService.setActiveUserContext(nextUid);
        densityBus.syncForUser(nextUid);
        setDashboardWidgets(PersonalizedWorkspaceService.getDashboardWidgets(nextUid));
        toastBus.show(res.messageAr, 'success');
      } else {
        setSwitchError(res.messageAr);
      }
    } finally {
      setIsSwitchingUser(false);
    }
  };

  const handleNavigate = (module: NavigationModuleId, entityId?: string) => {
    if (!irmRepository.canAccessModule(module, snapshot)) {
      toastBus.show('ليس لديك صلاحية للوصول إلى هذه الوحدة.', 'warning');
      return;
    }
    setActiveModule(module);
    setSelectedEntityId(entityId ?? null);
    setQuickAction(null);
    setMobileMenuOpen(false);
    setMobileSearchOpen(false);
    setGlobalSearch('');

    if (entityId && activeUser?.id) {
      let title = `${module} — ${entityId}`;
      let subtitle = 'سجل تم الوصول إليه';
      if (module === 'RESERVATIONS') {
        const r = snapshot.reservations.find((res) => res.id === entityId);
        if (r) {
          title = `حجز: ${r.reservationNumber} — ${r.leadGuestName}`;
          subtitle = snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr ?? '';
        }
      } else if (module === 'CONTRACTS') {
        const c = snapshot.contracts.find((con) => con.id === entityId);
        if (c) {
          title = `عقد: ${c.contractNumber}`;
          subtitle = snapshot.hotels.find((h) => h.id === c.hotelId)?.nameAr ?? '';
        }
      } else if (module === 'CUSTOMERS') {
        const cust = snapshot.customers.find((cu) => cu.id === entityId);
        if (cust) {
          title = `عميل: ${cust.fullName}`;
          subtitle = cust.city;
        }
      } else if (module === 'SUPPLIERS') {
        const sup = snapshot.suppliers.find((su) => su.id === entityId);
        if (sup) {
          title = `مورد: ${sup.tradeName}`;
          subtitle = sup.phone;
        }
      } else if (module === 'HOTELS') {
        const h = snapshot.hotels.find((ho) => ho.id === entityId);
        if (h) {
          title = `فندق: ${h.nameAr}`;
          subtitle = h.city;
        }
      } else if (module === 'COMMISSIONS') {
        const rec = (snapshot.commissionRecords ?? []).find((cr) => cr.id === entityId);
        if (rec) {
          title = `عمولة: ${rec.commissionNumber} — ${rec.beneficiaryName}`;
          subtitle = `${formatMoney(rec.currentApprovedAmount, rec.currency)} · ${rec.reservationNumber}`;
        }
      }
      RecentItemsService.addRecentItem(
        {
          id: `${module}-${entityId}`,
          title,
          subtitle,
          module,
          recordId: entityId,
        },
        activeUser.id
      );
    }
  };

  const handleQuickAction = (action: QuickAction) => {
    if (!action) {
      setQuickAction(null);
      return;
    }
    const targetModule: NavigationModuleId =
      action.type === 'CREATE_RESERVATION' || action.type === 'FILTER_RESERVATIONS'
        ? 'RESERVATIONS'
        : action.type === 'CREATE_CONTRACT'
          ? 'CONTRACTS'
          : action.type === 'RECORD_PAYMENT'
            ? 'FINANCE'
            : action.type === 'FILTER_HOTEL_INVENTORY'
              ? 'INVENTORY'
              : action.type === 'FILTER_SUPPLIER_REQUESTS'
                ? 'SUPPLIER_REQUESTS'
                : 'COMMISSIONS';

    if (!irmRepository.canAccessModule(targetModule, snapshot)) {
      toastBus.show('ليس لديك صلاحية لتنفيذ هذا الإجراء السريع.', 'warning');
      return;
    }

    setMobileMenuOpen(false);
    setGlobalSearch('');
    setQuickAction(action);
    if (action.type === 'OPEN_COMMISSION') {
      setSelectedEntityId(action.commissionRecordId ?? null);
    }
    setActiveModule(targetModule);
  };

  // Real-time computed Dashboard KPIs from local SQLite repository (Section 14, Rule 21)
  const dashboardStats = useMemo(() => {
    const todayIso = getCurrentLocalIsoDate();
    const activeReservations = snapshot.reservations.filter(
      (r) => r.status !== 'CANCELLED' && r.status !== 'REJECTED' && r.status !== 'EXPIRED'
    );
    const confirmedCount = snapshot.reservations.filter((r) => r.status === 'CONFIRMED').length;
    const tentativeCount = snapshot.reservations.filter((r) => r.status === 'TENTATIVE').length;
    const pendingSupplierRequests = snapshot.supplierRequests.filter(
      (sr) => sr.status === 'REQUEST' || sr.status === 'TENTATIVE'
    ).length;
    const inHouseCount = activeReservations.filter(
      (r) => r.operationalStatus === 'IN_HOUSE' || (r.checkIn <= todayIso && r.checkOut > todayIso)
    ).length;
    const activeContractsCount = snapshot.contracts.filter((c) => c.status === 'ACTIVE').length;

    // Calculate remaining available room-nights across active contracts for the next 7 days
    const next7Nights = enumerateStayNights(todayIso, addDaysToIsoDate(todayIso, 7));
    let availableRoomNights7Days = 0;
    for (const contract of snapshot.contracts.filter((c) => c.status === 'ACTIVE')) {
      for (const alloc of contract.allocations) {
        for (const night of next7Nights) {
          const cell = calculateNightlyInventoryCell({
            contract,
            roomTypeId: alloc.roomTypeId,
            nightDate: night,
            reservations: snapshot.reservations,
            manualLedger: snapshot.inventoryLedger,
            referenceTodayIso: todayIso,
          });
          availableRoomNights7Days += cell.available;
        }
      }
    }

    // Customer Receivables & Supplier Payables in SAR and MAD
    const custSarStmt = buildPartyStatementByCurrency(snapshot.customerTransactions, 'SAR');
    const custMadStmt = buildPartyStatementByCurrency(snapshot.customerTransactions, 'MAD');
    const supSarStmt = buildPartyStatementByCurrency(snapshot.supplierTransactions, 'SAR');
    const supMadStmt = buildPartyStatementByCurrency(snapshot.supplierTransactions, 'MAD');

    const supplierPayableSAR = Math.max(0, supSarStmt.totalCredit - supSarStmt.totalDebit);
    const supplierPayableMAD = Math.max(0, supMadStmt.totalCredit - supMadStmt.totalDebit);

    const netProfitSAR = activeReservations
      .filter((r) => r.currency === 'SAR')
      .reduce((s, r) => s + r.expectedNetProfit, 0);
    const netProfitMAD = activeReservations
      .filter((r) => r.currency === 'MAD')
      .reduce((s, r) => s + r.expectedNetProfit, 0);

    const unreadNotificationsCount = snapshot.notifications.filter((n) => !n.isRead).length;

    return {
      totalReservations: snapshot.reservations.length,
      confirmedCount,
      tentativeCount,
      pendingSupplierRequests,
      inHouseCount,
      activeContractsCount,
      availableRoomNights7Days,
      unreadNotificationsCount,
      customerReceivableSAR: custSarStmt.closingBalance,
      customerReceivableMAD: custMadStmt.closingBalance,
      supplierPayableSAR,
      supplierPayableMAD,
      netProfitSAR,
      netProfitMAD,
    };
  }, [snapshot]);

  const sixMonthProfitTrends = useMemo(() => {
    return buildSixMonthProfitTrends({
      reservations: snapshot.reservations,
      referenceMonthKey: getCurrentLocalMonthKey(),
    });
  }, [snapshot.reservations]);

  const sixMonthTotals = useMemo(() => {
    return sixMonthProfitTrends.reduce(
      (acc, pt) => {
        acc.totalProfitSAR += pt.profitSAR;
        acc.totalProfitMAD += pt.profitMAD;
        acc.totalSalesSAR += pt.salesSAR;
        acc.totalSalesMAD += pt.salesMAD;
        acc.totalSupplySAR += pt.supplyCostSAR;
        acc.totalSupplyMAD += pt.supplyCostMAD;
        acc.totalRoomNightsSAR += pt.roomNightsSAR;
        acc.totalRoomNightsMAD += pt.roomNightsMAD;
        acc.totalBookings += pt.bookingsCount;
        return acc;
      },
      {
        totalProfitSAR: 0,
        totalProfitMAD: 0,
        totalSalesSAR: 0,
        totalSalesMAD: 0,
        totalSupplySAR: 0,
        totalSupplyMAD: 0,
        totalRoomNightsSAR: 0,
        totalRoomNightsMAD: 0,
        totalBookings: 0,
      }
    );
  }, [sixMonthProfitTrends]);

  // Global Search Results (Section 15, Rule 22)
  const globalSearchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      id: string;
      title: string;
      subtitle: string;
      module: NavigationModuleId;
    }> = [];

    for (const r of snapshot.reservations) {
      if (
        r.reservationNumber.toLowerCase().includes(q) ||
        r.leadGuestName.toLowerCase().includes(q) ||
        r.supplierConfirmationNumber.toLowerCase().includes(q)
      ) {
        results.push({
          id: r.id,
          title: `حجز: ${r.reservationNumber} — ${r.leadGuestName}`,
          subtitle: `${getBookingStatusSpec(r.status).labelAr} · ${getPaymentStatusSpec(r.paymentStatus).labelAr} · HCN: ${r.supplierConfirmationNumber || '—'}`,
          module: 'RESERVATIONS',
        });
      }
    }

    for (const sr of snapshot.supplierRequests) {
      if (
        sr.requestNumber.toLowerCase().includes(q) ||
        sr.reservationNumber.toLowerCase().includes(q) ||
        sr.supplierConfirmationNumber.toLowerCase().includes(q)
      ) {
        results.push({
          id: sr.id,
          title: `طلب مورد: ${sr.requestNumber} (${sr.reservationNumber})`,
          subtitle: `سعر المورد: ${formatMoney(sr.supplierQuotedTotal, sr.currency)}`,
          module: 'SUPPLIER_REQUESTS',
        });
      }
    }

    for (const c of snapshot.contracts) {
      if (c.contractNumber.toLowerCase().includes(q)) {
        results.push({
          id: c.id,
          title: `عقد توريد: ${c.contractNumber}`,
          subtitle: `${c.startDate} إلى ${c.endDate}`,
          module: 'CONTRACTS',
        });
      }
    }

    const canViewCustomersSearch = irmRepository.hasPermission(['CUSTOMERS_VIEW']);
    const canViewSuppliersSearch = irmRepository.hasPermission(['SUPPLIERS_VIEW']);

    if (canViewCustomersSearch) {
      for (const cust of snapshot.customers) {
        if (
          cust.fullName.toLowerCase().includes(q) ||
          cust.tradeName.toLowerCase().includes(q) ||
          cust.code.toLowerCase().includes(q) ||
          cust.phone.toLowerCase().includes(q)
        ) {
          const isDualRoleVisible =
            canViewSuppliersSearch && Boolean(cust.linkedSupplierId && cust.partnerRelationshipId);
          results.push({
            id: cust.id,
            title: `عميل/وكالة: ${cust.fullName}${isDualRoleVisible ? ' (عميل ومورد)' : ''}`,
            subtitle: [cust.city || cust.country, cust.phone].filter(Boolean).join(' · ') || cust.code,
            module: 'CUSTOMERS',
          });
        }
      }
    }

    if (canViewSuppliersSearch) {
      for (const sup of snapshot.suppliers) {
        if (
          sup.tradeName.toLowerCase().includes(q) ||
          sup.legalName.toLowerCase().includes(q) ||
          sup.code.toLowerCase().includes(q) ||
          sup.phone.toLowerCase().includes(q)
        ) {
          const isDualRoleVisible =
            canViewCustomersSearch && Boolean(sup.linkedCustomerId && sup.partnerRelationshipId);
          results.push({
            id: sup.id,
            title: `مورد: ${sup.tradeName}${isDualRoleVisible ? ' (عميل ومورد)' : ''}`,
            subtitle: [sup.contactPerson || sup.city || sup.country, sup.phone].filter(Boolean).join(' · ') || sup.code,
            module: 'SUPPLIERS',
          });
        }
      }
    }

    for (const h of snapshot.hotels) {
      if (
        h.nameAr.toLowerCase().includes(q) ||
        h.nameEn.toLowerCase().includes(q) ||
        h.phone.toLowerCase().includes(q)
      ) {
        results.push({
          id: h.id,
          title: `فندق: ${h.nameAr}`,
          subtitle: `${h.city} · ${h.phone}`,
          module: 'HOTELS',
        });
      }
    }

    for (const pay of snapshot.payments) {
      if (
        pay.referenceNumber.toLowerCase().includes(q) ||
        (pay.receiptNumber && pay.receiptNumber.toLowerCase().includes(q)) ||
        pay.partyName.toLowerCase().includes(q)
      ) {
        results.push({
          id: pay.partyId,
          title: `سند مالي: ${pay.referenceNumber} — ${pay.partyName}`,
          subtitle: `${formatMoney(pay.amount, pay.currency)} · ${pay.direction === 'INBOUND_FROM_CUSTOMER' ? 'تحصيل من عميل' : 'سداد لمورد'}`,
          module: 'FINANCE',
        });
      }
    }

    for (const com of snapshot.commissionRecords ?? []) {
      if (
        com.commissionNumber.toLowerCase().includes(q) ||
        com.reservationNumber.toLowerCase().includes(q) ||
        com.beneficiaryName.toLowerCase().includes(q)
      ) {
        results.push({
          id: com.id,
          title: `عمولة: ${com.commissionNumber} — ${com.beneficiaryName}`,
          subtitle: `${formatMoney(com.currentApprovedAmount, com.currency)} · حجز ${com.reservationNumber}`,
          module: 'COMMISSIONS',
        });
      }
    }

    for (const partner of snapshot.commissionPartners ?? []) {
      if (
        partner.fullName.toLowerCase().includes(q) ||
        partner.code.toLowerCase().includes(q) ||
        (partner.tradeName && partner.tradeName.toLowerCase().includes(q))
      ) {
        results.push({
          id: partner.id,
          title: `شريك عمولة: ${partner.fullName}`,
          subtitle: `${partner.code} · ${partner.preferredCurrency}`,
          module: 'COMMISSIONS',
        });
      }
    }

    return results.filter((item) => allowedModuleSet.has(item.module)).slice(0, 10);
  }, [globalSearch, snapshot, allowedModuleSet]);

  if (!isUnlocked || !activeUser) {
    const publicBranding = irmRepository.getPublicBrandingSummary();
    return (
      <PinLockScreen
        authBootstrap={authBootstrap}
        businessName={publicBranding.businessName}
        professionalName={publicBranding.professionalName}
        onUnlocked={() => {
          const nextSnap = { ...irmRepository.getSnapshot() };
          const unlocked = irmRepository.hasValidAuthenticatedSession();
          const nextUid = unlocked ? (irmRepository.getActiveUser(nextSnap)?.id ?? null) : null;
          RecentItemsService.setActiveUserContext(nextUid);
          PersonalizedWorkspaceService.setActiveUserContext(nextUid);
          densityBus.syncForUser(nextUid);
          setDashboardWidgets(PersonalizedWorkspaceService.getDashboardWidgets(nextUid));
          setSnapshot(nextSnap);
          setIsUnlocked(unlocked);
          setAuthBootstrap(irmRepository.getAuthBootstrapStatus());
        }}
      />
    );
  }

  return (
    <div
      data-density={density.mode}
      className="min-h-screen bg-[#F1EFEA] text-[#0F1D3A] flex flex-col xl:flex-row"
    >
      {/* Desktop Royal Enterprise Sidebar (Collapsible on xl >= 1280px; Slide-Over Drawer below xl) */}
      <aside
        className={`hidden xl:flex xl:flex-col bg-[#0F1D3A] text-[#FAF8F5] shrink-0 border-e border-white/10 transition-[width] duration-200 ${
          sidebarCollapsed ? 'xl:w-[72px]' : 'xl:w-64'
        }`}
      >
        {/* Brand Header & Collapse Toggle */}
        <div className={`border-b border-white/10 flex items-center ${sidebarCollapsed ? 'p-3 justify-center flex-col gap-2' : 'px-4 py-3.5 justify-between gap-2'}`}>
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg overflow-hidden border border-[#C9A84C]/60 shrink-0 shadow-xs">
              <img src="/Images/App_Icon.jpg" alt="IRM Pro" className="w-full h-full object-cover" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <div className="text-xs font-bold text-white leading-tight truncate">مدير الحجوزات الفردية</div>
                <div dir="ltr" className="text-[10px] text-[#C9A84C] font-mono truncate text-end">IRM Pro · Enterprise</div>
              </div>
            )}
          </div>
          <button
            type="button"
            data-testid="desktop-sidebar-collapse-btn"
            onClick={toggleSidebarCollapsed}
            title={sidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            aria-label={sidebarCollapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#C9A84C] transition-colors cursor-pointer shrink-0"
          >
            {sidebarCollapsed ? <PanelRightOpen className="w-4 h-4" /> : <PanelRightClose className="w-4 h-4" />}
          </button>
        </div>

        {/* Grouped Navigation (RBAC Filtered) */}
        <nav aria-label="القائمة الرئيسية" className={`flex-1 overflow-y-auto ${sidebarCollapsed ? 'p-2 space-y-2.5' : 'px-3 py-3 space-y-4'}`}>
          {['القيادة والعمليات', 'التوريد والشركاء', 'الإدارة المالية والتقارير', 'النظام والحوكمة'].map((group) => {
            const groupItems = authorizedNavItems.filter((item) => item.groupAr === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group}>
                {!sidebarCollapsed && (
                  <div className="px-2.5 mb-1 text-[10px] font-bold tracking-wide text-[#C9A84C]/85">{group}</div>
                )}
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeModule === item.id;
                    const badgeCount =
                      item.id === 'RESERVATIONS'
                        ? dashboardStats.tentativeCount
                        : item.id === 'SUPPLIER_REQUESTS'
                          ? dashboardStats.pendingSupplierRequests
                          : item.id === 'NOTIFICATIONS'
                            ? dashboardStats.unreadNotificationsCount
                            : 0;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`nav-${item.id}`}
                        title={item.labelAr}
                        onClick={() => handleNavigate(item.id)}
                        className={`relative w-full flex items-center ${
                          sidebarCollapsed ? 'justify-center px-2 py-2' : 'justify-between gap-2 px-2.5 py-2'
                        } rounded-lg text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                          active
                            ? 'bg-[#6E1423] text-white shadow-sm border-s-2 border-[#C9A84C]'
                            : 'text-slate-300 hover:bg-white/8 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C9A84C]' : 'text-slate-400'}`} />
                          {!sidebarCollapsed && <span className="truncate">{item.labelAr}</span>}
                        </span>
                        {badgeCount > 0 && (
                          <span
                            className={`${
                              sidebarCollapsed
                                ? 'absolute top-1 end-1 min-w-[16px] h-[16px] px-1 text-[9px] flex items-center justify-center rounded-full'
                                : 'px-1.5 py-0.5 rounded text-[10px] shrink-0'
                            } font-mono font-bold tabular-nums ${
                              active
                                ? 'bg-[#C9A84C] text-[#0F1D3A]'
                                : item.id === 'NOTIFICATIONS'
                                  ? 'bg-[#6E1423] text-white'
                                  : 'bg-white/15 text-[#C9A84C]'
                            }`}
                          >
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Bottom Lock / Logout & PWA Status */}
        <div className="p-3 border-t border-white/10 bg-[#0A1328] space-y-2">
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={install}
              title="تثبيت تطبيق IRM (PWA)"
              className="w-full py-2 px-2.5 rounded-lg bg-[#C9A84C] text-[#0F1D3A] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 shrink-0" />
              {!sidebarCollapsed && <span>تثبيت تطبيق IRM (PWA)</span>}
            </button>
          )}
          <button
            type="button"
            data-testid="sidebar-logout-btn"
            onClick={handleLogout}
            title="قفل الشاشة وتسجيل الخروج"
            className="w-full py-2 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5 text-[#C9A84C] shrink-0" />
            {!sidebarCollapsed && <span>قفل الشاشة / خروج</span>}
          </button>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Responsive Sticky Enterprise Top Bar */}
        <header className="bg-white/95 backdrop-blur-xs border-b border-[#E2E0D8] px-3 sm:px-5 py-2.5 sticky top-0 z-30 shadow-[0_1px_2px_rgba(15,29,58,0.03)]">
          <div className="flex items-center justify-between gap-2 sm:gap-3 min-w-0">
            {/* Zone 1: Tablet/Mobile Drawer Toggle & Active Module Breadcrumb/Title */}
            <div className="flex items-center gap-2 sm:gap-3 min-w-0">
              <button
                type="button"
                data-testid="mobile-menu-toggle-btn"
                onClick={() => setMobileMenuOpen((o) => !o)}
                aria-label="فتح القائمة الجانبية"
                aria-expanded={mobileMenuOpen}
                className="xl:hidden p-2 rounded-lg border border-[#E2E0D8] text-[#0F1D3A] hover:bg-[#FAF8F5] cursor-pointer shrink-0 min-w-[36px] min-h-[36px] flex items-center justify-center"
              >
                {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
              </button>
              <div className="min-w-0">
                <div className="hidden sm:flex items-center gap-1.5 text-[10px] font-semibold text-slate-400">
                  <span>{NAV_ITEMS.find((n) => n.id === activeModule)?.groupAr ?? 'القيادة والعمليات'}</span>
                  <span>/</span>
                </div>
                <span className="text-sm sm:text-base font-bold text-[#0F1D3A] truncate block leading-tight">
                  {NAV_ITEMS.find((n) => n.id === activeModule)?.labelAr ?? 'لوحة التحكم'}
                </span>
              </div>
            </div>

            {/* Zone 2: Global Search Input (Inline on md+, expandable row on mobile) */}
            <div className="hidden md:block relative flex-1 max-w-md min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="بحث شامل: حجز، عميل، هاتف، سند، عقد، HCN..."
                aria-label="البحث الشامل في النظام"
                className="irm-control w-full min-w-0 rounded-lg border border-[#E2E0D8] bg-[#FAF8F5] ps-9 pe-9 xl:pe-14 py-1.5 text-xs focus:bg-white focus:border-[#0F1D3A] focus:outline-none"
              />
              {globalSearch ? (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  aria-label="مسح البحث"
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span className="hidden xl:inline-block absolute end-2.5 top-1/2 -translate-y-1/2 text-[10px] font-mono text-slate-400 border border-[#E2E0D8] rounded px-1.5 py-0.5 bg-white pointer-events-none">
                  Ctrl+K
                </span>
              )}
              {globalSearchResults.length > 0 && (
                <div className="absolute inset-x-0 top-full mt-1.5 bg-white rounded-xl border border-[#E2E0D8] shadow-xl divide-y divide-slate-100 z-50 max-h-[60dvh] overflow-y-auto">
                  {globalSearchResults.map((res) => (
                    <button
                      key={`${res.module}-${res.id}`}
                      type="button"
                      onClick={() => handleNavigate(res.module, res.id)}
                      className="w-full text-start px-4 py-2.5 hover:bg-[#FAF8F5] flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F1D3A] truncate">{res.title}</div>
                        <div className="text-slate-500 text-[11px] truncate">{res.subtitle}</div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[#6E1423] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Zone 3: Responsive Controls & Primary Quick Action */}
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {/* Mobile Search Toggle */}
              <button
                type="button"
                data-testid="mobile-search-toggle-btn"
                onClick={() => setMobileSearchOpen((prev) => !prev)}
                aria-label="البحث الشامل"
                className={`md:hidden p-2 rounded-lg border transition-colors cursor-pointer min-w-[36px] min-h-[36px] flex items-center justify-center ${
                  mobileSearchOpen || globalSearch
                    ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                    : 'bg-[#FAF8F5] border-[#E2E0D8] text-[#0F1D3A]'
                }`}
              >
                <Search className="w-4 h-4" />
              </button>

              <div className="hidden lg:block">
                <DensityModeSwitcher />
              </div>

              {!isOnline && (
                <span
                  data-testid="offline-mode-indicator"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-bold shrink-0"
                  title="وضع العمل المحلي بدون إنترنت — جميع العمليات التجارية تعمل على قاعدة البيانات المحلية"
                >
                  <WifiOff className="w-3.5 h-3.5 text-amber-700" />
                  <span className="hidden sm:inline">وضع عدم الاتصال</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => setIsWorkspaceModalOpen(true)}
                className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-xs font-bold text-[#0F1D3A] items-center gap-1.5 cursor-pointer min-h-[34px]"
                title="تخصيص مساحة العمل ولوحة التحكم"
              >
                <Sliders className="w-3.5 h-3.5 text-[#C9A84C]" />
                <span className="hidden xl:inline">مساحة العمل</span>
              </button>

              <button
                type="button"
                onClick={() => setIsShortcutsModalOpen(true)}
                className="hidden lg:inline-flex p-2 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-slate-600 cursor-pointer items-center justify-center min-h-[34px]"
                title="اختصارات لوحة المفاتيح (Keyboard Shortcuts)"
                aria-label="اختصارات لوحة المفاتيح"
              >
                <Keyboard className="w-4 h-4 text-[#0F1D3A]" />
              </button>

              <button
                type="button"
                data-testid="proactive-checkin-bell-btn"
                onClick={handleRestoreProactiveAlerts}
                title={
                  allUpcoming24hAlerts.length > 0
                    ? `عرض تنبيهات الدخول خلال 24 ساعة (${allUpcoming24hAlerts.length})`
                    : 'مركز الإشعارات والتنبيهات'
                }
                aria-label="تنبيهات الدخول خلال 24 ساعة"
                className={`relative p-2 rounded-lg border transition-colors cursor-pointer min-w-[36px] min-h-[34px] flex items-center justify-center ${
                  allUpcoming24hAlerts.length > 0
                    ? 'bg-[#FBF7EC] border-[#C9A84C] text-[#0F1D3A] hover:bg-amber-100/70'
                    : 'bg-[#FAF8F5] border-[#E2E0D8] text-slate-600 hover:bg-slate-100'
                }`}
              >
                <Bell className="w-4 h-4" />
                {allUpcoming24hAlerts.length > 0 && (
                  <span className="absolute -top-1.5 -end-1.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#6E1423] text-white text-[10px] font-mono font-bold tabular-nums flex items-center justify-center shadow-xs">
                    {allUpcoming24hAlerts.length}
                  </span>
                )}
              </button>

              {/* Authenticated Active User Chip + Switch User + Logout */}
              <div
                data-testid="topbar-active-user-controls"
                className="hidden sm:flex items-center gap-1 ps-2 pe-1 py-1 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8]"
              >
                <div className="flex items-center gap-1.5 min-w-0 max-w-[160px]">
                  <UserCheck className="w-3.5 h-3.5 text-[#0D684E] shrink-0" />
                  <div className="min-w-0 leading-tight">
                    <div
                      data-testid="topbar-active-user-name"
                      className="text-[11px] font-bold text-[#0F1D3A] truncate"
                    >
                      {activeUser.fullName}
                    </div>
                    <div className="text-[9px] text-slate-500 truncate">
                      {activeRole?.nameAr ?? activeUser.roleId}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  data-testid="topbar-switch-user-btn"
                  onClick={handleOpenSwitchUserModal}
                  title="تبديل المستخدم (التحقق عبر PIN)"
                  aria-label="تبديل المستخدم"
                  className="p-1.5 rounded-md hover:bg-white text-[#0F1D3A] border border-transparent hover:border-[#E2E0D8] transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  data-testid="topbar-logout-btn"
                  onClick={handleLogout}
                  title="تسجيل الخروج وقفل الجلسة"
                  aria-label="تسجيل الخروج"
                  className="p-1.5 rounded-md hover:bg-rose-50 text-[#6E1423] border border-transparent hover:border-rose-200 transition-colors cursor-pointer shrink-0"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>

              {canCreateReservation && (
                <button
                  type="button"
                  onClick={() => handleQuickAction({ type: 'CREATE_RESERVATION' })}
                  className="px-2.5 sm:px-3.5 py-1.5 rounded-lg bg-[#6E1423] hover:bg-[#58101C] text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer shadow-xs transition-colors min-h-[36px]"
                >
                  <span className="sm:hidden">+ حجز</span>
                  <span className="hidden sm:inline">+ حجز جديد</span>
                </button>
              )}
            </div>
          </div>

          {/* Expandable Mobile Global Search Strip */}
          {mobileSearchOpen && (
            <div className="md:hidden pt-2.5 mt-2.5 border-t border-slate-100 relative">
              <Search className="w-4 h-4 text-slate-400 absolute start-3 top-[22px] pointer-events-none" />
              <input
                type="text"
                autoFocus
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="بحث شامل: حجز، عميل، هاتف، سند، عقد..."
                aria-label="البحث الشامل في النظام على الجوال"
                className="w-full rounded-xl border border-slate-200 bg-[#FAF8F5] ps-9 pe-9 py-2.5 text-xs focus:bg-white focus:border-[#0F1D3A] focus:outline-none"
              />
              {globalSearch && (
                <button
                  type="button"
                  onClick={() => setGlobalSearch('')}
                  aria-label="مسح البحث"
                  className="absolute end-2.5 top-[22px] text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              {globalSearchResults.length > 0 && (
                <div className="absolute inset-x-0 top-full mt-1.5 bg-white rounded-xl border border-slate-200 shadow-xl divide-y divide-slate-100 z-50 max-h-[55dvh] overflow-y-auto">
                  {globalSearchResults.map((res) => (
                    <button
                      key={`${res.module}-${res.id}`}
                      type="button"
                      onClick={() => handleNavigate(res.module, res.id)}
                      className="w-full text-start px-3.5 py-2.5 hover:bg-slate-50 flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-[#0F1D3A] truncate">{res.title}</div>
                        <div className="text-slate-500 text-[11px] truncate">{res.subtitle}</div>
                      </div>
                      <ArrowUpRight className="w-4 h-4 text-[#6E1423] shrink-0" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </header>

        {/* Tablet & Mobile Slide-Over Navigation Drawer (Full Grouped Navigation + Workspace Controls) */}
        {mobileMenuOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="قائمة التنقل الرئيسية"
            data-testid="mobile-nav-drawer"
            className="fixed inset-0 z-[65] xl:hidden bg-black/55 backdrop-blur-[1px] flex"
            onClick={(e) => {
              if (e.target === e.currentTarget) setMobileMenuOpen(false);
            }}
          >
            <div className="w-[85vw] max-w-[300px] bg-[#0F1D3A] text-white h-[100dvh] flex flex-col shadow-2xl border-e border-[#C9A84C]/30 overflow-hidden overscroll-contain">
              {/* Drawer Brand Header */}
              <div className="p-4 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl overflow-hidden border border-[#C9A84C]/60 shrink-0">
                    <img src="/Images/App_Icon.jpg" alt="IRM Pro" className="w-full h-full object-cover" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-white truncate">مدير الحجوزات الفردية</div>
                    <div className="text-[10px] text-[#C9A84C] font-mono truncate">IRM Pro Workspace</div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="إغلاق القائمة"
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Grouped Modules with Live Badges (RBAC Filtered) */}
              <nav aria-label="وحدات التطبيق" className="flex-1 overflow-y-auto overscroll-contain p-3 space-y-4">
                {['القيادة والعمليات', 'التوريد والشركاء', 'الإدارة المالية والتقارير', 'النظام والحوكمة'].map((group) => {
                  const groupItems = authorizedNavItems.filter((item) => item.groupAr === group);
                  if (groupItems.length === 0) return null;
                  return (
                    <div key={group}>
                      <div className="px-3 mb-1.5 text-[11px] font-semibold text-[#C9A84C]/85">{group}</div>
                      <div className="space-y-1">
                        {groupItems.map((item) => {
                          const Icon = item.icon;
                          const active = activeModule === item.id;
                          const badgeCount =
                            item.id === 'RESERVATIONS'
                              ? dashboardStats.tentativeCount
                              : item.id === 'SUPPLIER_REQUESTS'
                                ? dashboardStats.pendingSupplierRequests
                                : item.id === 'NOTIFICATIONS'
                                  ? dashboardStats.unreadNotificationsCount
                                  : 0;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              data-testid={`mobile-nav-${item.id}`}
                              onClick={() => handleNavigate(item.id)}
                              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#6E1423] text-white shadow-md'
                                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
                              }`}
                            >
                              <span className="flex items-center gap-2.5 min-w-0">
                                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#C9A84C]' : 'text-slate-400'}`} />
                                <span className="truncate">{item.labelAr}</span>
                              </span>
                              {badgeCount > 0 && (
                                <span
                                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-mono font-bold tabular-nums shrink-0 ${
                                    active ? 'bg-[#C9A84C] text-[#0F1D3A]' : 'bg-white/15 text-[#C9A84C]'
                                  }`}
                                >
                                  {badgeCount}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </nav>

              {/* Drawer Footer: Active User, Switch User, Density, Workspace, Logout */}
              <div className="p-3.5 border-t border-white/10 bg-[#0b152c] space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white/5 border border-white/10">
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{activeUser.fullName}</div>
                    <div className="text-[10px] text-[#C9A84C] truncate">{activeRole?.nameAr ?? activeUser.roleId}</div>
                  </div>
                  <button
                    type="button"
                    data-testid="mobile-switch-user-btn"
                    onClick={handleOpenSwitchUserModal}
                    className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-semibold text-white shrink-0 cursor-pointer"
                  >
                    تبديل
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300 font-semibold">كثافة العرض:</span>
                  <DensityModeSwitcher />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setIsWorkspaceModalOpen(true);
                    }}
                    className="py-2 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>مساحة العمل</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setIsCommandPaletteOpen(true);
                    }}
                    className="py-2 px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>لوحة الأوامر</span>
                  </button>
                </div>
                {!isInstalled && isInstallable && (
                  <button
                    type="button"
                    onClick={install}
                    className="w-full py-2 px-3 rounded-lg bg-[#C9A84C] text-[#0F1D3A] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>تثبيت تطبيق IRM (PWA)</span>
                  </button>
                )}
                <button
                  type="button"
                  data-testid="mobile-logout-btn"
                  onClick={handleLogout}
                  className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-slate-200 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5 text-[#C9A84C]" />
                  <span>قفل الشاشة وتسجيل الخروج</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Main Content Viewport (pb-20 on mobile to clear bottom quick-nav bar) */}
        <main className="flex-1 p-3 sm:p-5 lg:p-6 pb-20 md:pb-6 max-w-[1440px] w-full mx-auto space-y-5 sm:space-y-6 min-w-0">
          {activeModule === 'DASHBOARD' && (
            <div className="space-y-5 sm:space-y-6" data-testid="dashboard-module">
              {(() => {
                const visibleWidgets = [...dashboardWidgets]
                  .filter((w) => w.visible)
                  .sort((a, b) => a.order - b.order);

                if (visibleWidgets.length === 0) {
                  return (
                    <div
                      data-testid="dashboard-empty-workspace"
                      className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3 shadow-xs"
                    >
                      <h2 className="text-base font-bold text-[#0F1D3A]">
                        تم إخفاء جميع عناصر لوحة التحكم مؤقتاً
                      </h2>
                      <p className="text-xs text-slate-600">
                        يمكنك إعادة إظهار الأدوات التي تحتاجها من تخصيص مساحة العمل أو استعادة الإعداد الافتراضي فوراً.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                        <button
                          type="button"
                          onClick={() => setIsWorkspaceModalOpen(true)}
                          className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white text-xs font-bold cursor-pointer"
                        >
                          فتح تخصيص مساحة العمل
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            PersonalizedWorkspaceService.resetAllPreferences();
                            handleRefreshWorkspace();
                            toastBus.show('تمت استعادة عناصر لوحة التحكم الافتراضية', 'success');
                          }}
                          className="px-4 py-2 rounded-xl bg-[#FAF8F5] border border-slate-300 text-[#0F1D3A] text-xs font-semibold cursor-pointer"
                        >
                          استعادة الافتراضي
                        </button>
                      </div>
                    </div>
                  );
                }

                return visibleWidgets.map((widget) => {
                  if (widget.id === 'banner') {
                    return (
              /* Executive Royal Banner with Wide Header Banner */
              <div
                key={widget.id}
                data-testid="dashboard-banner"
                className="relative overflow-hidden text-[#FAF8F5] rounded-2xl p-4 sm:p-5 border border-[#C9A84C]/40 shadow-lg flex flex-wrap items-center justify-between gap-4"
                style={{
                  backgroundImage: `linear-gradient(to right, rgba(15, 29, 58, 0.96), rgba(15, 29, 58, 0.86)), url('/Images/App_Header_Banner.jpg')`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                <div className="relative z-10 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-[#C9A84C] font-bold">
                      {snapshot.businessProfile.tradeNameAr}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/10 border border-[#C9A84C]/30 text-[10px] font-mono text-[#FAF8F5]">
                      SQLite Offline-First · SAR / MAD · {APP_BUILD_ID}
                    </span>
                  </div>
                  <h1 className="text-lg sm:text-xl font-bold mt-1 leading-snug">
                    لوحة القيادة التشغيلية والمالية — IRM Pro
                  </h1>
                  <p className="text-xs text-slate-300 mt-0.5">
                    مؤشرات حية مفصولة حسب العملة وقابلة للنقر للانتقال الفوري إلى السجلات والعمليات اليومية
                  </p>
                </div>
                <div className="relative z-10 flex flex-wrap items-center gap-2 w-full sm:w-auto">
                  {allowedModuleSet.has('INVENTORY') && (
                    <button
                      type="button"
                      onClick={() => handleNavigate('INVENTORY')}
                      className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-[#C9A84C] hover:bg-[#b8963e] text-[#0F1D3A] text-xs font-bold cursor-pointer text-center transition-colors"
                    >
                      فحص المخزون الليلي
                    </button>
                  )}
                  {canViewFinance && allowedModuleSet.has('FINANCE') && (
                    <button
                      type="button"
                      onClick={() => handleNavigate('FINANCE')}
                      className="flex-1 sm:flex-initial px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-white/15 text-white text-xs font-semibold cursor-pointer text-center transition-colors"
                    >
                      كشوف الحسابات (SAR / MAD)
                    </button>
                  )}
                  <button
                    type="button"
                    data-testid="dashboard-banner-customize-btn"
                    onClick={() => setIsWorkspaceModalOpen(true)}
                    className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 border border-[#C9A84C]/30 text-[#C9A84C] text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5 transition-colors"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>تخصيص اللوحة</span>
                  </button>
                </div>
              </div>
                    );
                  }

                  if (widget.id === 'level1_kpis') {
                    return (
              /* المستوى الأول: المؤشرات السريعة (Level 1: Quick Operational & Financial KPIs via Unified EnterpriseKpiCard) */
              <div key={widget.id} className={density.sectionGap} data-testid="dashboard-level-1-kpis">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F1D3A]">
                    المستوى الأول: المؤشرات التشغيلية والمالية السريعة
                  </h2>
                  <span className="text-[11px] text-slate-500 font-semibold">
                    نقر مباشر للانتقال أو التصفية الفورية
                  </span>
                </div>

                {/* Clickable Operational KPIs Grid */}
                <div className={`grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 ${density.gridGap}`}>
                  <EnterpriseKpiCard
                    label="الحجوزات النشطة"
                    value={dashboardStats.totalReservations}
                    subtitle={`مؤكد: ${dashboardStats.confirmedCount}`}
                    tone="navy"
                    onClick={() => handleNavigate('RESERVATIONS')}
                  />
                  <EnterpriseKpiCard
                    label="حجوزات بانتظار متابعة (Tentative)"
                    value={dashboardStats.tentativeCount}
                    subtitle="تصفية فورية للمعلقة"
                    tone="amber"
                    onClick={() => handleQuickAction({ type: 'FILTER_RESERVATIONS', status: 'TENTATIVE' })}
                  />
                  <EnterpriseKpiCard
                    label="طلبات الموردين المعلقة"
                    value={dashboardStats.pendingSupplierRequests}
                    subtitle="تصفية فورية لطلبات الانتظار"
                    tone="burgundy"
                    onClick={() => handleQuickAction({ type: 'FILTER_SUPPLIER_REQUESTS', pendingOnly: true })}
                  />
                  <EnterpriseKpiCard
                    label="الدخول والمغادرة / المقيمون"
                    value={dashboardStats.inHouseCount}
                    subtitle="إقامة فعلية ومتابعة يومية"
                    tone="emerald"
                    onClick={() => handleNavigate('OPERATIONS')}
                  />
                  <EnterpriseKpiCard
                    label="العقود النشطة"
                    value={dashboardStats.activeContractsCount}
                    subtitle="مكة والمدينة ومراكش"
                    tone="navy"
                    onClick={() => handleNavigate('CONTRACTS')}
                  />
                  <EnterpriseKpiCard
                    label="الليالي المتاحة (7 أيام)"
                    value={dashboardStats.availableRoomNights7Days}
                    subtitle="غرفة/ليلة شاغرة"
                    tone="emerald"
                    onClick={() => handleNavigate('INVENTORY')}
                  />
                </div>

                {/* Dual-Currency Financial & Liquidity Summary Strip (Authorized Finance/Reports Users Only) */}
                {canViewFinance && (
                  <div
                    data-testid="dashboard-financial-kpis"
                    className={`grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 ${density.gridGap}`}
                  >
                    <EnterpriseKpiCard
                      label="مستحقاتنا لدى العملاء والوكالات"
                      value={formatMoney(dashboardStats.customerReceivableSAR, 'SAR')}
                      secondaryValue={
                        <span className="text-[#6E1423]">
                          {formatMoney(dashboardStats.customerReceivableMAD, 'MAD')}
                        </span>
                      }
                      tone="navy"
                      onClick={() => handleNavigate('FINANCE')}
                    />
                    <EnterpriseKpiCard
                      label="مستحقات الموردين الفندقيين علينا"
                      value={formatMoney(dashboardStats.supplierPayableSAR, 'SAR')}
                      secondaryValue={
                        <span className="text-[#6E1423]">
                          {formatMoney(dashboardStats.supplierPayableMAD, 'MAD')}
                        </span>
                      }
                      tone="burgundy"
                      onClick={() => handleNavigate('FINANCE')}
                    />
                    <EnterpriseKpiCard
                      label="السيولة المتاحة (الصناديق والبنوك)"
                      value={formatMoney(
                        snapshot.financialAccounts
                          .filter((a) => a.currency === 'SAR')
                          .reduce((s, a) => s + a.currentBalance, 0),
                        'SAR'
                      )}
                      secondaryValue={formatMoney(
                        snapshot.financialAccounts
                          .filter((a) => a.currency === 'MAD')
                          .reduce((s, a) => s + a.currentBalance, 0),
                        'MAD'
                      )}
                      tone="emerald"
                      onClick={() => handleNavigate('CASH_BANKS')}
                    />
                    {canViewReports && (
                      <EnterpriseKpiCard
                        label="صافي الأرباح المحققة حسب العملة"
                        value={formatMoney(dashboardStats.netProfitSAR, 'SAR')}
                        secondaryValue={
                          <span className="text-[#0D684E]">
                            {formatMoney(dashboardStats.netProfitMAD, 'MAD')}
                          </span>
                        }
                        tone="gold"
                        onClick={() => handleNavigate('REPORTS')}
                      />
                    )}
                  </div>
                )}
              </div>
                    );
                  }

                  if (widget.id === 'level2_followup') {
                    const uncollectedCount = snapshot.reservations.filter(
                      (r) => !r.archivedAt && r.status !== 'CANCELLED' && r.status !== 'NO_SHOW' && r.remainingBalance > 0
                    ).length;
                    const unreadNotifsCount = snapshot.notifications.filter((n) => !n.isRead).length;
                    return (
              /* المستوى الثاني: المتابعة اليومية (Level 2: Daily Follow-up & Direct Navigation) */
              <div key={widget.id} className="space-y-4" data-testid="dashboard-level-2-followup">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-[#0F1D3A]">
                    المستوى الثاني: المتابعة اليومية (أحدث الحجوزات · التنبيهات المهمة · نقص المخزون · الالتزامات المالية)
                  </h2>
                  <span className="text-[11px] text-slate-500 font-semibold">
                    جميع السجلات قابلة للنقر للانتقال المباشر
                  </span>
                </div>

                {/* Action-Required Strip: Highlights items needing immediate operational or financial follow-up */}
                <div
                  data-testid="dashboard-action-required-strip"
                  className="bg-white rounded-xl border border-[#E2E0D8] p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs"
                >
                  <div className="flex items-center gap-2 font-bold text-[#0F1D3A]">
                    <span className="w-2 h-2 rounded-full bg-[#6E1423]" />
                    <span>عمليات تتطلب إجراءً أو متابعة فورية:</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 font-mono">
                    <button
                      type="button"
                      onClick={() => handleQuickAction({ type: 'FILTER_RESERVATIONS', status: 'TENTATIVE' })}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-sans font-semibold cursor-pointer transition-colors"
                    >
                      حجوزات مؤقتة للتأكيد: <strong className="font-mono">{dashboardStats.tentativeCount}</strong>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickAction({ type: 'FILTER_SUPPLIER_REQUESTS', pendingOnly: true })}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[#6E1423] font-sans font-semibold cursor-pointer transition-colors"
                    >
                      طلبات موردين معلقة: <strong className="font-mono">{dashboardStats.pendingSupplierRequests}</strong>
                    </button>
                    {canViewFinance && (
                      <button
                        type="button"
                        data-testid="dashboard-action-uncollected-btn"
                        onClick={() => handleNavigate('FINANCE')}
                        className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-sans font-semibold cursor-pointer transition-colors"
                      >
                        حجوزات بذمم غير محصلة: <strong className="font-mono">{uncollectedCount}</strong>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleNavigate('NOTIFICATIONS')}
                      className="px-2.5 py-1 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-[#C9A84C] font-sans font-semibold cursor-pointer transition-colors"
                    >
                      تنبيهات غير مقروءة: <strong className="font-mono">{unreadNotifsCount}</strong>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
                  {/* Left Column: Critical Alerts + Low Inventory + Pending Payments/Obligations */}
                  <div className={`xl:col-span-5 bg-white rounded-xl border border-[#E2E0D8] ${density.cardPad} flex flex-col justify-between space-y-4 min-w-0`}>
                    <div className="space-y-4">
                      {/* Critical & Scheduled Alerts */}
                      <div>
                        <div className="flex items-center justify-between border-b border-[#E2E0D8] pb-2.5 mb-2.5">
                          <h3 className="text-xs font-bold text-[#0F1D3A]">
                            التنبيهات المجدولة للدخول والتنبيهات العاجلة
                          </h3>
                          <button
                            type="button"
                            onClick={() => handleNavigate('NOTIFICATIONS')}
                            className="text-xs font-mono text-[#6E1423] font-bold hover:underline cursor-pointer"
                          >
                            عرض الكل ({snapshot.notifications.length})
                          </button>
                        </div>
                        <div className="space-y-2 max-h-56 overflow-y-auto">
                          {snapshot.notifications.map((n) => (
                            <button
                              key={n.id}
                              type="button"
                              onClick={() => handleNavigate(n.targetModule, n.targetEntityId)}
                              className="w-full text-right p-3 rounded-xl bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] transition-colors cursor-pointer"
                            >
                              <div className="flex items-center justify-between text-xs gap-2">
                                <span className="font-bold text-[#6E1423]">{n.titleAr}</span>
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {n.isScheduled && (
                                    <span className="px-2 py-0.5 rounded bg-[#0F1D3A] text-[#C9A84C] text-[10px] font-bold">
                                      مجدول Check-in
                                    </span>
                                  )}
                                  <span className="font-mono text-[11px] text-slate-500">
                                    {formatDate(n.scheduledForDate || n.createdAt)}
                                  </span>
                                </div>
                              </div>
                              <p className="text-xs text-slate-600 mt-1">{n.messageAr}</p>
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Inventory Shortage / Low Availability & Pending Financial Follow-up */}
                      <div className={`grid grid-cols-1 ${canViewFinance ? 'sm:grid-cols-2' : ''} gap-2.5 pt-2 border-t border-[#E2E0D8]`}>
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/80 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-amber-900">مراقبة نقص المخزون</span>
                            <button
                              type="button"
                              onClick={() => handleNavigate('INVENTORY')}
                              className="text-[10px] font-bold text-[#6E1423] hover:underline cursor-pointer"
                            >
                              مصفوفة المخزون
                            </button>
                          </div>
                          {snapshot.contracts.slice(0, 2).map((c) => {
                            const hotelName = snapshot.hotels.find((h) => h.id === c.hotelId)?.nameAr ?? c.contractNumber;
                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => handleNavigate('INVENTORY', c.id)}
                                className="w-full text-right text-[11px] flex items-center justify-between py-1 px-2 rounded bg-white/90 hover:bg-white border border-amber-200/60 cursor-pointer"
                              >
                                <span className="font-semibold text-[#0F1D3A] truncate">{hotelName}</span>
                                <span className="font-mono font-bold text-amber-800 shrink-0">{c.contractNumber}</span>
                              </button>
                            );
                          })}
                        </div>

                        {canViewFinance && (
                          <div
                            data-testid="dashboard-pending-payments-card"
                            className="p-3 rounded-xl bg-rose-50/70 border border-rose-200/80 space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold text-[#6E1423]">دفعات والتزامات للمتابعة</span>
                              <button
                                type="button"
                                onClick={() => handleNavigate('FINANCE')}
                                className="text-[10px] font-bold text-[#0F1D3A] hover:underline cursor-pointer"
                              >
                                المالية
                              </button>
                            </div>
                            {snapshot.reservations
                              .filter((r) => r.remainingBalance > 0)
                              .slice(0, 2)
                              .map((r) => (
                                <button
                                  key={r.id}
                                  type="button"
                                  onClick={() => handleNavigate('RESERVATIONS', r.id)}
                                  className="w-full text-right text-[11px] flex items-center justify-between py-1 px-2 rounded bg-white/90 hover:bg-white border border-rose-200/60 cursor-pointer"
                                >
                                  <span className="font-mono font-bold text-[#6E1423]">{r.reservationNumber}</span>
                                  <span className="font-mono font-bold text-[#0F1D3A]">
                                    {formatMoney(r.remainingBalance, r.currency)}
                                  </span>
                                </button>
                              ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Recent Customer Reservations */}
                  <div className={`xl:col-span-7 bg-white rounded-xl border border-[#E2E0D8] ${density.cardPad} space-y-4 min-w-0`}>
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E0D8] pb-3">
                      <h3 className="text-sm font-bold text-[#0F1D3A]">أحدث حجوزات العملاء وحالاتها المستقلة</h3>
                      <button
                        type="button"
                        onClick={() => handleNavigate('RESERVATIONS')}
                        className="text-xs font-semibold text-[#6E1423] hover:underline cursor-pointer"
                      >
                        عرض جميع الحجوزات
                      </button>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-start text-xs">
                        <thead className="bg-[#FAF8F5] text-slate-600 border-b border-[#E2E0D8]">
                          <tr>
                            <th className="px-3 py-2">رقم الحجز</th>
                            <th className="px-3 py-2">النزيل / الفندق</th>
                            <th className="px-3 py-2">التوريد</th>
                            <th className="px-3 py-2">حالة الحجز</th>
                            <th className="px-3 py-2">الحالة المالية</th>
                            <th className="px-3 py-2">الإجمالي</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E2E0D8] font-mono tabular-nums">
                          {snapshot.reservations.map((r) => {
                            const supplySpec = getSupplyTypeSpec(r.supplyType);
                            const statusSpec = getBookingStatusSpec(r.status);
                            const paySpec = getPaymentStatusSpec(r.paymentStatus);
                            return (
                              <tr
                                key={r.id}
                                onClick={() => handleNavigate('RESERVATIONS', r.id)}
                                className="hover:bg-slate-50 cursor-pointer"
                              >
                                <td className={`px-3 ${density.tableCellPy} font-bold text-[#6E1423]`}>{r.reservationNumber}</td>
                                <td className={`px-3 ${density.tableCellPy} font-sans`}>
                                  <div className="font-bold text-[#0F1D3A]">{r.leadGuestName}</div>
                                  <div className="text-slate-500 text-[11px]">
                                    {snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr}
                                  </div>
                                </td>
                                <td className={`px-3 ${density.tableCellPy} font-sans`}>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${supplySpec.className}`}>
                                    {supplySpec.labelAr}
                                  </span>
                                </td>
                                <td className={`px-3 ${density.tableCellPy} font-sans`}>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${statusSpec.className}`}>
                                    {statusSpec.labelAr}
                                  </span>
                                </td>
                                <td className={`px-3 ${density.tableCellPy} font-sans`}>
                                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${paySpec.className}`}>
                                    {paySpec.labelAr}
                                  </span>
                                </td>
                                <td className={`px-3 ${density.tableCellPy} font-bold`}>
                                  {formatMoney(r.totalSellAmount, r.currency)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
                    );
                  }

                  if (widget.id === 'profit_trends') {
                    if (!canViewFinance || !canViewReports) return null;
                    return (
              /* المستوى الثالث: التحليلات (Level 3: Historical Analytics inside CollapsibleSection) */
              <div key={widget.id} data-testid="dashboard-profit-trends-chart" className="space-y-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-[#0F1D3A]">
                    المستوى الثالث: التحليلات التاريخية والرسوم البيانية
                  </h2>
                  <span className="text-[11px] text-slate-500">قابلة للطي حتى لا تزاحم المتابعة اليومية</span>
                </div>
                <CollapsibleSection
                  title="التحليل التاريخي التفصيلي للأرباح والمبيعات لآخر 6 أشهر (فصل صارم بين SAR وMAD)"
                  summary={`ملخص 6 أشهر — صافي ربح SAR: ${formatMoney(sixMonthTotals.totalProfitSAR, 'SAR')} · صافي ربح MAD: ${formatMoney(sixMonthTotals.totalProfitMAD, 'MAD')} (اضغط لعرض أو طيّ المخططات البيانية)`}
                  badge="تحليل 6 أشهر"
                  defaultOpen={false}
                  testId="dashboard-profit-trends-collapsible"
                >
                <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E0D8] pb-3">
                  <div className="flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#0D684E]" />
                    <p className="text-xs text-slate-500">
                      طبقتا عرض بياني مستقلتان تماماً للريال السعودي (SAR) والدرهم المغربي (MAD) تعرضان المبيعات وتكلفة التوريد وصافي الربح والليالي الفندقية دون خلط المحاور
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="inline-flex rounded-lg bg-[#FAF8F5] p-1 border border-[#E2E0D8]">
                      {(
                        [
                          { id: 'BOTH', label: 'لوحتا SAR وMAD المستقلتان' },
                          { id: 'SAR', label: 'طبقة SAR فقط' },
                          { id: 'MAD', label: 'طبقة MAD فقط' },
                        ] as const
                      ).map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setChartCurrency(c.id)}
                          className={`px-2.5 py-1 rounded-md font-bold font-mono transition-colors cursor-pointer ${
                            chartCurrency === c.id ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                          }`}
                        >
                          {c.label}
                        </button>
                      ))}
                    </div>

                    <div className="inline-flex rounded-lg bg-[#FAF8F5] p-1 border border-[#E2E0D8]">
                      <button
                        type="button"
                        onClick={() => setChartType('BAR')}
                        className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                          chartType === 'BAR' ? 'bg-[#6E1423] text-white' : 'text-slate-600'
                        }`}
                      >
                        مخطط أعمدة تفصيلي
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartType('AREA')}
                        className={`px-2.5 py-1 rounded-md font-bold transition-colors cursor-pointer ${
                          chartType === 'AREA' ? 'bg-[#6E1423] text-white' : 'text-slate-600'
                        }`}
                      >
                        مخطط مساحي
                      </button>
                    </div>
                  </div>
                </div>

                {/* Strictly Separated 6-Month Aggregate Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-[#FAF8F5] p-4 rounded-xl border border-emerald-200/80 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#0F1D3A]">
                        ملخص 6 أشهر — محفظة الريال السعودي (SAR) المستقلة
                      </span>
                      <span className="text-xs font-mono font-bold text-[#0D684E]">
                        {sixMonthTotals.totalRoomNightsSAR} غرفة/ليلة
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-xs tabular-nums">
                      <div>
                        <span className="text-[11px] text-slate-500 block font-sans">إجمالي المبيعات</span>
                        <span className="font-bold text-[#0F1D3A]">{formatMoney(sixMonthTotals.totalSalesSAR, 'SAR')}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block font-sans">تكلفة التوريد</span>
                        <span className="font-bold text-slate-700">{formatMoney(sixMonthTotals.totalSupplySAR, 'SAR')}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block font-sans">صافي الربح (SAR)</span>
                        <span className="font-bold text-[#0D684E]">{formatMoney(sixMonthTotals.totalProfitSAR, 'SAR')}</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-[#FAF8F5] p-4 rounded-xl border border-rose-200/80 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0F1D3A]">
                        ملخص 6 أشهر — محفظة الدرهم المغربي (MAD) المستقلة
                      </span>
                      <span className="text-xs font-mono font-bold text-[#6E1423]">
                        {sixMonthTotals.totalRoomNightsMAD} غرفة/ليلة
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 font-mono text-xs tabular-nums">
                      <div>
                        <span className="text-[11px] text-slate-500 block font-sans">إجمالي المبيعات</span>
                        <span className="font-bold text-[#0F1D3A]">{formatMoney(sixMonthTotals.totalSalesMAD, 'MAD')}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block font-sans">تكلفة التوريد</span>
                        <span className="font-bold text-slate-700">{formatMoney(sixMonthTotals.totalSupplyMAD, 'MAD')}</span>
                      </div>
                      <div>
                        <span className="text-[11px] text-slate-500 block font-sans">صافي الربح (MAD)</span>
                        <span className="font-bold text-[#6E1423]">{formatMoney(sixMonthTotals.totalProfitMAD, 'MAD')}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Strictly Separated Recharts Visualization Layers (SAR Layer vs MAD Layer) */}
                <div
                  className={`grid grid-cols-1 ${
                    chartCurrency === 'BOTH' ? 'lg:grid-cols-2' : 'lg:grid-cols-1'
                  } gap-5`}
                >
                  {(chartCurrency === 'BOTH' || chartCurrency === 'SAR') && (
                    <div
                      className="rounded-xl border border-[#E2E0D8] p-4 bg-[#FAF8F5]/40 space-y-3"
                      data-testid="recharts-sar-layer"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[#0F1D3A]">
                          طبقة البيانات المستقلة: الريال السعودي (SAR — المبيعات · التوريد · صافي الربح)
                        </h3>
                        <span className="text-[11px] font-mono font-bold text-[#0D684E]">وحدة المحور: SAR</span>
                      </div>
                      <div className="h-64 w-full" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                          {chartType === 'BAR' ? (
                            <BarChart data={sixMonthProfitTrends} margin={{ top: 10, right: 15, left: 5, bottom: 5 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                              <XAxis dataKey="monthLabelAr" tick={{ fill: '#0F1D3A', fontSize: 11, fontWeight: 600 }} />
                              <YAxis
                                tick={{ fill: '#0D684E', fontSize: 11 }}
                                tickFormatter={(v: number) => `${v.toLocaleString('en-US')}`}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0F1D3A',
                                  borderColor: '#C9A84C',
                                  borderRadius: '12px',
                                  color: '#FAF8F5',
                                  fontSize: '12px',
                                  direction: 'rtl',
                                  textAlign: 'right',
                                }}
                                formatter={(value, name) => {
                                  const num = typeof value === 'number' ? value : Number(value ?? 0);
                                  return [`${num.toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR`, String(name ?? '')];
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                              <Bar dataKey="salesSAR" name="المبيعات (SAR)" fill="#0F1D3A" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="supplyCostSAR" name="تكلفة التوريد (SAR)" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="profitSAR" name="صافي الربح (SAR)" fill="#0D684E" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          ) : (
                            <AreaChart data={sixMonthProfitTrends} margin={{ top: 10, right: 15, left: 5, bottom: 5 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                              <XAxis dataKey="monthLabelAr" tick={{ fill: '#0F1D3A', fontSize: 11, fontWeight: 600 }} />
                              <YAxis
                                tick={{ fill: '#0D684E', fontSize: 11 }}
                                tickFormatter={(v: number) => `${v.toLocaleString('en-US')}`}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0F1D3A',
                                  borderColor: '#C9A84C',
                                  borderRadius: '12px',
                                  color: '#FAF8F5',
                                  fontSize: '12px',
                                  direction: 'rtl',
                                  textAlign: 'right',
                                }}
                                formatter={(value, name) => {
                                  const num = typeof value === 'number' ? value : Number(value ?? 0);
                                  return [`${num.toLocaleString('en-US', { minimumFractionDigits: 2 })} SAR`, String(name ?? '')];
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                              <Area
                                type="monotone"
                                dataKey="salesSAR"
                                name="المبيعات (SAR)"
                                stroke="#0F1D3A"
                                fill="#0F1D3A"
                                fillOpacity={0.12}
                                strokeWidth={2}
                              />
                              <Area
                                type="monotone"
                                dataKey="profitSAR"
                                name="صافي الربح (SAR)"
                                stroke="#0D684E"
                                fill="#0D684E"
                                fillOpacity={0.25}
                                strokeWidth={2.5}
                              />
                            </AreaChart>
                          )}
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}

                  {(chartCurrency === 'BOTH' || chartCurrency === 'MAD') && (
                    <div
                      className="rounded-xl border border-[#E2E0D8] p-4 bg-[#FAF8F5]/40 space-y-3"
                      data-testid="recharts-mad-layer"
                    >
                      <div className="flex items-center justify-between">
                        <h3 className="text-xs font-bold text-[#0F1D3A]">
                          طبقة البيانات المستقلة: الدرهم المغربي (MAD — المبيعات · التوريد · صافي الربح)
                        </h3>
                        <span className="text-[11px] font-mono font-bold text-[#6E1423]">وحدة المحور: MAD</span>
                      </div>
                      <div className="h-64 w-full" dir="ltr">
                        <ResponsiveContainer width="100%" height="100%">
                          {chartType === 'BAR' ? (
                            <BarChart data={sixMonthProfitTrends} margin={{ top: 10, right: 15, left: 5, bottom: 5 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                              <XAxis dataKey="monthLabelAr" tick={{ fill: '#0F1D3A', fontSize: 11, fontWeight: 600 }} />
                              <YAxis
                                tick={{ fill: '#6E1423', fontSize: 11 }}
                                tickFormatter={(v: number) => `${v.toLocaleString('en-US')}`}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0F1D3A',
                                  borderColor: '#C9A84C',
                                  borderRadius: '12px',
                                  color: '#FAF8F5',
                                  fontSize: '12px',
                                  direction: 'rtl',
                                  textAlign: 'right',
                                }}
                                formatter={(value, name) => {
                                  const num = typeof value === 'number' ? value : Number(value ?? 0);
                                  return [`${num.toLocaleString('en-US', { minimumFractionDigits: 2 })} MAD`, String(name ?? '')];
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                              <Bar dataKey="salesMAD" name="المبيعات (MAD)" fill="#1E293B" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="supplyCostMAD" name="تكلفة التوريد (MAD)" fill="#C9A84C" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="profitMAD" name="صافي الربح (MAD)" fill="#6E1423" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          ) : (
                            <AreaChart data={sixMonthProfitTrends} margin={{ top: 10, right: 15, left: 5, bottom: 5 }}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                              <XAxis dataKey="monthLabelAr" tick={{ fill: '#0F1D3A', fontSize: 11, fontWeight: 600 }} />
                              <YAxis
                                tick={{ fill: '#6E1423', fontSize: 11 }}
                                tickFormatter={(v: number) => `${v.toLocaleString('en-US')}`}
                              />
                              <Tooltip
                                contentStyle={{
                                  backgroundColor: '#0F1D3A',
                                  borderColor: '#C9A84C',
                                  borderRadius: '12px',
                                  color: '#FAF8F5',
                                  fontSize: '12px',
                                  direction: 'rtl',
                                  textAlign: 'right',
                                }}
                                formatter={(value, name) => {
                                  const num = typeof value === 'number' ? value : Number(value ?? 0);
                                  return [`${num.toLocaleString('en-US', { minimumFractionDigits: 2 })} MAD`, String(name ?? '')];
                                }}
                              />
                              <Legend wrapperStyle={{ fontSize: '11px', paddingTop: '6px' }} />
                              <Area
                                type="monotone"
                                dataKey="salesMAD"
                                name="المبيعات (MAD)"
                                stroke="#1E293B"
                                fill="#1E293B"
                                fillOpacity={0.12}
                                strokeWidth={2}
                              />
                              <Area
                                type="monotone"
                                dataKey="profitMAD"
                                name="صافي الربح (MAD)"
                                stroke="#6E1423"
                                fill="#6E1423"
                                fillOpacity={0.25}
                                strokeWidth={2.5}
                              />
                            </AreaChart>
                          )}
                        </ResponsiveContainer>
                      </div>
                    </div>
                  )}
                </div>

                {/* Granular 6-Month Historical Breakdown Table (Strict SAR & MAD Separation) */}
                <div className="overflow-x-auto border border-[#E2E0D8] rounded-xl">
                  <table className="w-full text-right text-xs">
                    <thead className="bg-[#0F1D3A] text-white">
                      <tr>
                        <th className="px-3 py-2">الشهر</th>
                        <th className="px-3 py-2 border-r border-slate-700">ليالي SAR</th>
                        <th className="px-3 py-2">مبيعات SAR</th>
                        <th className="px-3 py-2">توريد SAR</th>
                        <th className="px-3 py-2">صافي ربح SAR</th>
                        <th className="px-3 py-2">هامش SAR</th>
                        <th className="px-3 py-2 border-r border-slate-700">ليالي MAD</th>
                        <th className="px-3 py-2">مبيعات MAD</th>
                        <th className="px-3 py-2">توريد MAD</th>
                        <th className="px-3 py-2">صافي ربح MAD</th>
                        <th className="px-3 py-2">هامش MAD</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E0D8] font-mono tabular-nums">
                      {sixMonthProfitTrends.map((pt) => (
                        <tr key={pt.monthKey} className="hover:bg-slate-50">
                          <td className="px-3 py-2 font-sans font-bold text-[#0F1D3A]">{pt.monthLabelAr}</td>
                          <td className="px-3 py-2 border-r border-[#E2E0D8]">{pt.roomNightsSAR}</td>
                          <td className="px-3 py-2">{formatMoney(pt.salesSAR, 'SAR')}</td>
                          <td className="px-3 py-2 text-slate-600">{formatMoney(pt.supplyCostSAR, 'SAR')}</td>
                          <td className="px-3 py-2 font-bold text-[#0D684E]">{formatMoney(pt.profitSAR, 'SAR')}</td>
                          <td className="px-3 py-2 text-[#0D684E]">{pt.marginPercentSAR}%</td>
                          <td className="px-3 py-2 border-r border-[#E2E0D8]">{pt.roomNightsMAD}</td>
                          <td className="px-3 py-2">{formatMoney(pt.salesMAD, 'MAD')}</td>
                          <td className="px-3 py-2 text-slate-600">{formatMoney(pt.supplyCostMAD, 'MAD')}</td>
                          <td className="px-3 py-2 font-bold text-[#6E1423]">{formatMoney(pt.profitMAD, 'MAD')}</td>
                          <td className="px-3 py-2 text-[#6E1423]">{pt.marginPercentMAD}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                </div>
                </CollapsibleSection>
              </div>
                    );
                  }

                  return null;
                });
              })()}
            </div>
          )}

          {allowedModuleSet.has(activeModule) && activeModule === 'QUOTATIONS' && (
            <SalesQuotationsPanel
              snapshot={snapshot}
              onRefresh={() => setSnapshot(irmRepository.getSnapshot())}
              quotations={irmRepository.getSalesQuotations()}
              customers={snapshot.customers}
              hotels={snapshot.hotels}
              suppliers={snapshot.suppliers}
            />
          )}

          {allowedModuleSet.has(activeModule) && (activeModule === 'CONTRACTS' || activeModule === 'INVENTORY') && (
            <ContractsAndInventoryView
              mode={activeModule}
              snapshot={snapshot}
              selectedContractId={selectedEntityId}
              onSelectContract={setSelectedEntityId}
              onNavigate={handleNavigate}
              onQuickAction={handleQuickAction}
              quickAction={quickAction}
              onClearQuickAction={() => setQuickAction(null)}
              onOpenPrintModal={setPrintPayload}
            />
          )}

          {allowedModuleSet.has(activeModule) &&
            (activeModule === 'RESERVATIONS' || activeModule === 'SUPPLIER_REQUESTS') && (
              <ReservationsAndSupplierRequestsView
                mode={activeModule}
                snapshot={snapshot}
                selectedEntityId={selectedEntityId}
                onSelectEntity={setSelectedEntityId}
                onNavigate={handleNavigate}
                onQuickAction={handleQuickAction}
                quickAction={quickAction}
                onClearQuickAction={() => setQuickAction(null)}
                onOpenPrintModal={setPrintPayload}
              />
            )}

          {allowedModuleSet.has(activeModule) &&
            (activeModule === 'HOTELS' || activeModule === 'SUPPLIERS' || activeModule === 'CUSTOMERS') && (
              <HotelsSuppliersCustomersView
                mode={activeModule}
                snapshot={snapshot}
                selectedEntityId={selectedEntityId}
                onClearSelection={() => setSelectedEntityId(null)}
                onNavigate={handleNavigate}
                onQuickAction={handleQuickAction}
              />
            )}

          {allowedModuleSet.has(activeModule) && (activeModule === 'FINANCE' || activeModule === 'CASH_BANKS') && (
            <FinanceStatementsAndCashView
              mode={activeModule}
              snapshot={snapshot}
              selectedPartyId={selectedEntityId}
              quickAction={quickAction}
              onClearQuickAction={() => setQuickAction(null)}
              onNavigate={handleNavigate}
              onOpenPrintModal={setPrintPayload}
            />
          )}

          {allowedModuleSet.has(activeModule) && activeModule === 'COMMISSIONS' && (
            <CommissionsCenterView
              snapshot={snapshot}
              selectedEntityId={selectedEntityId}
              onNavigate={handleNavigate}
              onOpenPrintModal={setPrintPayload}
            />
          )}

          {allowedModuleSet.has(activeModule) && activeModule === 'TAX_CENTER' && (
            <TaxCenterView
              snapshot={snapshot}
              onNavigate={handleNavigate}
              onOpenPrintModal={setPrintPayload}
            />
          )}

          {allowedModuleSet.has(activeModule) && activeModule === 'ARCHIVE' && (
            <ArchiveCenterView
              snapshot={snapshot}
              onNavigateToEntity={handleNavigate}
            />
          )}

          {allowedModuleSet.has(activeModule) && activeModule === 'SIMULATION_CENTER' && (
            <SimulationCenterView
              snapshot={snapshot}
              onRefresh={() => setSnapshot(irmRepository.getSnapshot())}
              onNavigate={handleNavigate}
            />
          )}

          {!allowedModuleSet.has(activeModule) && (
            <div
              data-testid="module-access-denied"
              className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3 shadow-xs max-w-lg mx-auto my-8"
            >
              <div className="w-12 h-12 rounded-xl bg-rose-50 text-[#6E1423] flex items-center justify-center mx-auto">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <h2 className="text-base font-bold text-[#0F1D3A]">الوصول مقيد حسب الصلاحيات</h2>
              <p className="text-xs text-slate-600">
                دورك الوظيفي الحالي ({activeRole?.nameAr ?? activeUser.roleId}) لا يملك صلاحية الوصول إلى هذه الوحدة.
              </p>
              {authorizedNavItems.length > 0 && (
                <button
                  type="button"
                  onClick={() => setActiveModule(authorizedNavItems[0].id)}
                  className="px-4 py-2 rounded-xl bg-[#0F1D3A] text-white text-xs font-bold cursor-pointer"
                >
                  العودة إلى {authorizedNavItems[0].labelAr}
                </button>
              )}
            </div>
          )}

          {allowedModuleSet.has(activeModule) &&
            (activeModule === 'OPERATIONS' ||
              activeModule === 'REPORTS' ||
              activeModule === 'DOCUMENTS' ||
              activeModule === 'NOTIFICATIONS' ||
              activeModule === 'SETTINGS' ||
              activeModule === 'AUDIT_USERS') && (
              <OperationsReportsAndSettingsView
                mode={activeModule}
                snapshot={snapshot}
                onNavigate={handleNavigate}
                onOpenPrintModal={setPrintPayload}
                onSessionInvalidated={handleLogout}
              />
            )}
        </main>

        {/* Mobile Bottom Quick Navigation Bar (< md, RBAC Filtered) */}
        <nav
          aria-label="التنقل السريع على الجوال"
          data-testid="mobile-bottom-nav"
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[#0F1D3A] text-white border-t border-[#C9A84C]/30 shadow-[0_-4px_20px_rgba(15,29,58,0.25)]"
        >
          <div className="flex items-stretch h-16">
            {[
              { id: 'DASHBOARD' as NavigationModuleId, label: 'الرئيسية', icon: LayoutDashboard },
              { id: 'RESERVATIONS' as NavigationModuleId, label: 'الحجوزات', icon: Calendar },
              { id: 'INVENTORY' as NavigationModuleId, label: 'المخزون', icon: ClipboardCheck },
              { id: 'FINANCE' as NavigationModuleId, label: 'المالية', icon: Wallet },
            ]
              .filter((tab) => allowedModuleSet.has(tab.id))
              .map((tab) => {
                const Icon = tab.icon;
                const isActive = activeModule === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    data-testid={`bottom-nav-${tab.id}`}
                    onClick={() => handleNavigate(tab.id)}
                    className={`flex-1 flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors cursor-pointer ${
                      isActive ? 'text-[#C9A84C] bg-white/10' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate max-w-full px-1">{tab.label}</span>
                  </button>
                );
              })}
            <button
              type="button"
              data-testid="bottom-nav-MORE"
              onClick={() => setMobileMenuOpen(true)}
              className={`flex-1 relative flex flex-col items-center justify-center gap-1 text-[10px] font-bold transition-colors cursor-pointer ${
                mobileMenuOpen ? 'text-[#C9A84C] bg-white/10' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Menu className="w-4 h-4 shrink-0" />
              <span>المزيد</span>
              {dashboardStats.unreadNotificationsCount > 0 && (
                <span className="absolute top-2 end-4 w-2 h-2 rounded-full bg-[#6E1423] ring-2 ring-[#C9A84C]" />
              )}
            </button>
          </div>
        </nav>
      </div>

      {/* Printable Document Modal (In-App Modal obeying Document Visibility Settings) */}
      <PrintableDocumentModal
        payload={printPayload}
        businessProfile={snapshot.businessProfile}
        onClose={() => setPrintPayload(null)}
      />

      {/* Non-Intrusive Proactive 24-Hour Check-in Floating Popup */}
      <ProactiveCheckInPopup
        alerts={visibleProactiveAlerts}
        isMinimized={isProactiveMinimized}
        onToggleMinimize={() => setIsProactiveMinimized((m) => !m)}
        onDismissAlert={handleDismissProactiveAlert}
        onSnoozeAll={handleSnoozeProactiveAlerts}
        onOpenReservation={(reservationId) => {
          handleNavigate('RESERVATIONS', reservationId);
          setIsProactiveMinimized(true);
        }}
        onOpenOperations={() => {
          handleNavigate('OPERATIONS');
          setIsProactiveMinimized(true);
        }}
      />

      {/* Personalized Workspace & Dashboard Customization Modal */}
      <PersonalizedWorkspaceModal
        isOpen={isWorkspaceModalOpen}
        onClose={() => setIsWorkspaceModalOpen(false)}
        onRefresh={handleRefreshWorkspace}
      />

      {/* Command Palette Modal (Ctrl+K) */}
      <CommandPaletteModal
        isOpen={isCommandPaletteOpen}
        onClose={() => setIsCommandPaletteOpen(false)}
        onNavigate={handleNavigate}
        onQuickAction={handleQuickAction}
      />

      {/* Keyboard Shortcuts Help Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsModalOpen}
        onClose={() => setIsShortcutsModalOpen(false)}
      />

      {/* In-App Switch User Modal (Unified Lockout + PIN Verification) */}
      <UnifiedModal
        open={isSwitchUserModalOpen}
        onClose={() => {
          setIsSwitchUserModalOpen(false);
          setSwitchPinInput('');
          setSwitchError(null);
        }}
        title="تبديل المستخدم النشط"
        subtitle={`الحساب الحالي: ${activeUser.fullName} (${activeRole?.nameAr ?? activeUser.roleId})`}
        maxWidth="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setIsSwitchUserModalOpen(false);
                setSwitchPinInput('');
                setSwitchError(null);
              }}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="topbar-switch-user-form"
              disabled={isSwitchingUser || !switchTargetUserId}
              data-testid="topbar-switch-user-submit-btn"
              className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {isSwitchingUser ? 'جاري التحقق...' : 'تحقق وتبديل الجلسة'}
            </button>
          </>
        }
      >
        <form
          id="topbar-switch-user-form"
          data-testid="topbar-switch-user-modal"
          onSubmit={handleSubmitSwitchUser}
          className="space-y-3.5 text-xs"
        >
          {(() => {
            const switchCandidates = irmRepository
              .getLoginCandidates()
              .filter((c) => c.accountStatus === 'ACTIVE' && c.id !== activeUser.id);
            if (switchCandidates.length === 0) {
              return (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900">
                  لا يوجد مستخدمون نشطون آخرون لتبديل الجلسة إليهم حالياً.
                </div>
              );
            }
            return (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">اختر الحساب المستهدف</label>
                  <select
                    data-testid="topbar-switch-user-select"
                    value={switchTargetUserId}
                    onChange={(e) => {
                      setSwitchTargetUserId(e.target.value);
                      setSwitchError(null);
                    }}
                    className="w-full rounded-lg border border-slate-300 bg-[#FAF8F5] px-3 py-2 text-xs font-bold text-[#0F1D3A]"
                  >
                    {switchCandidates.map((cand) => (
                      <option key={cand.id} value={cand.id}>
                        {cand.fullName} (@{cand.username}) — {cand.roleNameAr}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    رمز الدخول السري (PIN) للحساب المستهدف
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    autoFocus
                    required
                    data-testid="topbar-switch-user-pin-input"
                    value={switchPinInput}
                    onChange={(e) => {
                      setSwitchPinInput(e.target.value);
                      if (switchError) setSwitchError(null);
                    }}
                    placeholder="أدخل رمز PIN..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono tracking-widest text-sm focus:border-[#0F1D3A] focus:outline-none"
                  />
                </div>
                {switchError && (
                  <div
                    data-testid="topbar-switch-user-error"
                    className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold"
                  >
                    {switchError}
                  </div>
                )}
              </>
            );
          })()}
        </form>
      </UnifiedModal>

      {/* Global Toast Feedback Notifications */}
      <ToastContainer />
    </div>
  );
}

export default App;
