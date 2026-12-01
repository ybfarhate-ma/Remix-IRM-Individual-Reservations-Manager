import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Database,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  HardDriveDownload,
  KeyRound,
  LayoutGrid,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  Upload,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type {
  Attachment,
  AuditLog,
  BackupManifest,
  BookingStatus,
  CurrencyCode,
  DocumentFieldVisibility,
  DocumentType,
  NavigationModuleId,
  OperationalStatus,
  User,
} from '../types/irm';
import { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  buildRoomingListRowsPure,
  filterReservationsForFinancialReportPure,
} from '../services/irmEngine';
import { checkInMonitorService, CheckInMonitorStatus } from '../services/checkInMonitorService';
import { googleDriveAuthService } from '../services/googleDriveAuthService';
import { formatDate, formatDateTime, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import {
  addDaysToIso,
  CollapsibleSection,
  ContextualSideDrawer,
  EmptyState,
  EnterpriseKpiCard,
  getBookingStatusSpec,
  getOperationalStatusSpec,
  getPaymentStatusSpec,
  getRealTodayIso,
  StatusBadge,
  toastBus,
  UnifiedModal,
  useUiDensity,
} from '../utils/irmUiHelpers';
import { exportToExcelSpreadsheet, triggerBlobDownload } from '../services/exportService';
import { PrintableDocumentPayload } from './PrintableDocumentModal';
import { BackupSettingsSection } from './BackupSettingsSection';
import { QuickRecordPaymentModal } from './QuickEntityModals';
import { CancellationAndNoShowModal } from './CancellationAndNoShowModal';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';
import { TaxAnalyticsReportsPanel } from './TaxAnalyticsReportsPanel';
import { UserAndRoleManagementPanel } from './UserAndRoleManagementPanel';

interface OperationsReportsAndSettingsViewProps {
  mode: 'OPERATIONS' | 'REPORTS' | 'DOCUMENTS' | 'NOTIFICATIONS' | 'SETTINGS' | 'AUDIT_USERS';
  snapshot: IrmDatabaseSnapshot;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onOpenPrintModal: (payload: PrintableDocumentPayload) => void;
  onSessionInvalidated?: () => void;
}

export const OperationsReportsAndSettingsView: React.FC<OperationsReportsAndSettingsViewProps> = ({
  mode,
  snapshot,
  onNavigate,
  onOpenPrintModal,
  onSessionInvalidated,
}) => {
  const { tokens: density } = useUiDensity();

  // ============================================================================
  // 1. OPERATIONS STATE (Section 3)
  // ============================================================================
  const [opsTab, setOpsTab] = useState<
    | 'CHECK_IN'
    | 'CHECK_OUT'
    | 'IN_HOUSE'
    | 'ARRIVALS'
    | 'DEPARTURES'
    | 'NEEDS_CONFIRMATION'
    | 'DELAYED_ISSUES'
    | 'NO_SHOW'
    | 'ROOMING_LIST'
  >('IN_HOUSE');
  const [opsDate, setOpsDate] = useState<string>(() => getCurrentLocalIsoDate());
  const [opsHotelId, setOpsHotelId] = useState<string>('ALL');
  const [opsSearchQuery, setOpsSearchQuery] = useState<string>('');
  const [opsQuickPayResId, setOpsQuickPayResId] = useState<string | null>(null);
  const [opsNoShowResId, setOpsNoShowResId] = useState<string | null>(null);
  const [opsInspectedResId, setOpsInspectedResId] = useState<string | null>(null);

  const opsQuickPayRes = useMemo(
    () => snapshot.reservations.find((r) => r.id === opsQuickPayResId) ?? null,
    [snapshot.reservations, opsQuickPayResId]
  );

  const opsNoShowRes = useMemo(
    () => snapshot.reservations.find((r) => r.id === opsNoShowResId) ?? null,
    [snapshot.reservations, opsNoShowResId]
  );

  const opsInspectedRes = useMemo(
    () => snapshot.reservations.find((r) => r.id === opsInspectedResId) ?? null,
    [snapshot.reservations, opsInspectedResId]
  );

  // ============================================================================
  // 2. REPORTS CENTER STATE (Section 6)
  // ============================================================================
  const [reportCategory, setReportCategory] = useState<
    | 'RESERVATIONS'
    | 'HOTELS_SUPPLIERS'
    | 'CONTRACTS'
    | 'FINANCIAL'
    | 'CUSTOMERS_AGENCIES'
    | 'OPERATIONAL'
    | 'AUDIT'
    | 'TAX_REPORTS'
  >('RESERVATIONS');
  const [rptStartDate, setRptStartDate] = useState<string>('');
  const [rptEndDate, setRptEndDate] = useState<string>('');
  const [rptHotelId, setRptHotelId] = useState<string>('ALL');
  const [rptSupplierId, setRptSupplierId] = useState<string>('ALL');
  const [rptCustomerId, setRptCustomerId] = useState<string>('ALL');
  const [rptCurrency, setRptCurrency] = useState<'ALL' | 'SAR' | 'MAD'>('ALL');
  const [rptStatus, setRptStatus] = useState<string>('ALL');

  // ============================================================================
  // 3. DOCUMENT CENTER (COMMAND 34 — Managed via EntityAttachmentsPanel)
  // ============================================================================

  // ============================================================================
  // 4. NOTIFICATIONS STATE (Section 5)
  // ============================================================================
  const [notifFilter, setNotifFilter] = useState<'ALL' | 'SCHEDULED_CHECKIN' | 'OPERATIONAL' | 'UNREAD'>('ALL');
  const [notifSeverityFilter, setNotifSeverityFilter] = useState<'ALL' | 'CRITICAL' | 'WARNING' | 'INFO'>('ALL');
  const [schedLeadDays, setSchedLeadDays] = useState<number>(
    snapshot.scheduledNotificationConfig?.reminderLeadDays ?? 7
  );
  const [schedRefDate, setSchedRefDate] = useState<string>(
    () => snapshot.scheduledNotificationConfig?.referenceDateIso ?? getCurrentLocalIsoDate()
  );
  const [schedScanFeedback, setSchedScanFeedback] = useState<string | null>(null);
  const [monitorStatus, setMonitorStatus] = useState<CheckInMonitorStatus>(() =>
    checkInMonitorService.getStatus()
  );

  // ============================================================================
  // 5. SETTINGS STATE (Section 7)
  // ============================================================================
  const [settingsTab, setSettingsTab] = useState<
    'IDENTITY_TEMPLATES' | 'BACKUP_RESTORE' | 'SECURITY' | 'DATA_ENVIRONMENT'
  >('IDENTITY_TEMPLATES');
  const [profileDraft, setProfileDraft] = useState(snapshot.businessProfile);
  const [selectedDocType, setSelectedDocType] = useState<DocumentType>('BOOKING_CONFIRMATION');
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null);
  const [lastBackup, setLastBackup] = useState<BackupManifest | null>(null);
  const [backupBusy, setBackupBusy] = useState(false);

  // Google Drive & Backup Retention State
  const [driveEmailInput] = useState(
    snapshot.googleDriveConfig?.connectedEmail || 'ybfarhate@gmail.com'
  );
  const [, setOauthBusy] = useState(false);
  const [, setRestoreBusy] = useState(false);

  // PIN change & One-Time Recovery Key in settings
  const [currPin, setCurrPin] = useState('');
  const [nextPin, setNextPin] = useState('');
  const [recoveryReauthPin, setRecoveryReauthPin] = useState('');
  const [generatedRecoveryKey, setGeneratedRecoveryKey] = useState<string | null>(null);

  // Confirmation gate for dangerous data management actions
  const [confirmSeedResetType, setConfirmSeedResetType] = useState<
    'CLEAR_SEED_KEEP_PROD' | null
  >(null);

  useEffect(() => {
    setProfileDraft(snapshot.businessProfile);
  }, [snapshot.businessProfile]);

  useEffect(() => {
    return checkInMonitorService.subscribe((nextStatus) => {
      setMonitorStatus(nextStatus);
    });
  }, []);

  // ============================================================================
  // OPERATIONS LOGIC & FILTERING (Section 3)
  // ============================================================================
  const opsReservations = useMemo(() => {
    const query = opsSearchQuery.trim().toLowerCase();
    return snapshot.reservations.filter((r) => {
      if (opsHotelId !== 'ALL' && r.hotelId !== opsHotelId) return false;
      if (r.status === 'CANCELLED' || r.status === 'REJECTED') return false;

      if (query) {
        const custName = snapshot.customers.find((c) => c.id === r.customerId)?.fullName?.toLowerCase() ?? '';
        const hotelName = snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr?.toLowerCase() ?? '';
        const matchesQuery =
          r.reservationNumber.toLowerCase().includes(query) ||
          r.leadGuestName.toLowerCase().includes(query) ||
          (r.supplierConfirmationNumber ?? '').toLowerCase().includes(query) ||
          custName.includes(query) ||
          hotelName.includes(query);
        if (!matchesQuery) return false;
      }

      switch (opsTab) {
        case 'CHECK_IN':
          return r.checkIn === opsDate;
        case 'CHECK_OUT':
          return r.checkOut === opsDate;
        case 'IN_HOUSE':
          return (r.checkIn <= opsDate && r.checkOut > opsDate) || r.operationalStatus === 'IN_HOUSE';
        case 'ARRIVALS':
          return r.checkIn >= opsDate;
        case 'DEPARTURES':
          return r.checkOut >= opsDate;
        case 'NEEDS_CONFIRMATION':
          return r.status !== 'CONFIRMED' || !r.supplierConfirmationNumber;
        case 'DELAYED_ISSUES':
          return (
            r.operationalStatus === 'NO_SHOW' ||
            r.status === 'NO_SHOW' ||
            (r.checkIn <= opsDate && !r.supplierConfirmationNumber) ||
            (r.checkIn <= opsDate && r.remainingBalance > 0)
          );
        case 'NO_SHOW':
          return r.operationalStatus === 'NO_SHOW' || r.status === 'NO_SHOW';
        case 'ROOMING_LIST':
          return true;
      }
    });
  }, [snapshot.reservations, snapshot.customers, snapshot.hotels, opsHotelId, opsTab, opsDate, opsSearchQuery]);

  const roomingListSummary = useMemo(() => {
    const base = buildRoomingListRowsPure({
      reservations: snapshot.reservations,
      hotels: snapshot.hotels,
      customers: snapshot.customers,
      hotelIdFilter: opsHotelId,
    });
    const query = opsSearchQuery.trim().toLowerCase();
    if (!query) return base;
    const filteredRows = base.rows.filter(
      (row) =>
        row.reservationNumber.toLowerCase().includes(query) ||
        row.leadGuestName.toLowerCase().includes(query) ||
        row.customerName.toLowerCase().includes(query) ||
        row.hotelNameAr.toLowerCase().includes(query) ||
        row.allGuestNamesText.toLowerCase().includes(query) ||
        (row.supplierConfirmationNumber ?? '').toLowerCase().includes(query)
    );
    return {
      ...base,
      rows: filteredRows,
    };
  }, [snapshot.reservations, snapshot.hotels, snapshot.customers, opsHotelId, opsSearchQuery]);

  const opsSummaryMetrics = useMemo(() => {
    const activeList = snapshot.reservations.filter(
      (r) => r.status !== 'CANCELLED' && r.status !== 'REJECTED' && (opsHotelId === 'ALL' || r.hotelId === opsHotelId)
    );
    const checkInTodayCount = activeList.filter((r) => r.checkIn === opsDate).length;
    const checkOutTodayCount = activeList.filter((r) => r.checkOut === opsDate).length;
    const inHouseCount = activeList.filter(
      (r) => (r.checkIn <= opsDate && r.checkOut > opsDate) || r.operationalStatus === 'IN_HOUSE'
    ).length;
    const needsHcnOrConfirmCount = activeList.filter(
      (r) => r.status !== 'CONFIRMED' || !r.supplierConfirmationNumber
    ).length;
    const totalRoomsInView = opsReservations.reduce((s, r) => s + r.totalRoomsCount, 0);
    const totalRoomNightsInView = opsReservations.reduce((s, r) => s + r.totalRoomsCount * r.nightsCount, 0);

    return {
      checkInTodayCount,
      checkOutTodayCount,
      inHouseCount,
      needsHcnOrConfirmCount,
      totalRoomsInView,
      totalRoomNightsInView,
    };
  }, [snapshot.reservations, opsHotelId, opsDate, opsReservations]);

  const handlePrintRoomingList = () => {
    const tpl =
      snapshot.documentTemplates.find((t) => t.documentType === 'OPERATIONAL_REPORT') ??
      snapshot.documentTemplates[0];

    if (opsTab === 'ROOMING_LIST') {
      onOpenPrintModal({
        titleAr: 'قائمة التسكين الفندقي الشاملة (Rooming List)',
        subtitleAr: `التاريخ التشغيلي المرجعي: ${formatDate(opsDate)}`,
        referenceCode: `ROOMING-${opsDate}`,
        issueDate: new Date().toISOString().slice(0, 10),
        template: tpl,
        metaPairs: [
          { label: 'عدد الحجوزات الفعلية', value: String(roomingListSummary.reservationsCount) },
          { label: 'إجمالي الغرف', value: String(roomingListSummary.totalRoomsCount) },
          {
            label: 'النزلاء المسمّون / الإشغال',
            value: `${roomingListSummary.totalNamedGuestsCount} مسمّى | ${roomingListSummary.totalGuestsCount} إجمالي (${roomingListSummary.totalAdultsCount} بالغ + ${roomingListSummary.totalChildrenCount} طفل)`,
          },
          {
            label: 'حالة استكمال الأسماء',
            value: `${roomingListSummary.completeRoomLinesCount} مكتمل · ${roomingListSummary.partialRoomLinesCount} جزئي · ${roomingListSummary.pendingRoomLinesCount} بانتظار الأسماء`,
          },
        ],
        columns: [
          { key: 'reservationNumber', headerAr: 'رقم الحجز' },
          { key: 'hotelNameAr', headerAr: 'الفندق' },
          { key: 'roomTypeAndMeal', headerAr: 'نوع الغرفة والوجبات' },
          { key: 'roomsAndOccupancy', headerAr: 'الغرف والإشغال' },
          { key: 'allGuests', headerAr: 'النزلاء المعينون / الحالة' },
          { key: 'stayDates', headerAr: 'الدخول — الخروج' },
          { key: 'hcn', headerAr: 'HCN' },
        ],
        rows: roomingListSummary.rows.map((row) => ({
          reservationNumber: row.reservationNumber,
          hotelNameAr: row.hotelNameAr,
          roomTypeAndMeal: `${row.roomTypeNameAr} (${row.mealPlan})`,
          roomsAndOccupancy: `${row.roomsCount} غرف | ${row.adultsCount} بالغ + ${row.childrenCount} طفل`,
          allGuests: row.allGuestNamesText,
          stayDates: `${formatDate(row.checkIn)} — ${formatDate(row.checkOut)}`,
          hcn: row.supplierConfirmationNumber || 'قيد الإصدار',
        })),
      });
      return;
    }

    onOpenPrintModal({
      titleAr: `التقرير التشغيلي وقائمة التسكين الفندقي (${opsTab})`,
      subtitleAr: `التاريخ التشغيلي المرجعي: ${formatDate(opsDate)}`,
      referenceCode: `OPS-${opsTab}-${opsDate}`,
      issueDate: new Date().toISOString().slice(0, 10),
      template: tpl,
      metaPairs: [
        { label: 'نوع البيان التشغيلي', value: opsTab },
        { label: 'التاريخ الفعلي للإقامة', value: formatDate(opsDate) },
        { label: 'عدد الحجوزات المطابقة', value: String(opsReservations.length) },
        {
          label: 'إجمالي الغرف',
          value: String(opsReservations.reduce((s, r) => s + r.totalRoomsCount, 0)),
        },
      ],
      columns: [
        { key: 'reservationNumber', headerAr: 'رقم الحجز' },
        { key: 'leadGuestName', headerAr: 'اسم النزيل الرئيسي' },
        { key: 'hotelName', headerAr: 'الفندق' },
        { key: 'roomsDesc', headerAr: 'تخصيص الغرف' },
        { key: 'checkIn', headerAr: 'تاريخ الدخول' },
        { key: 'checkOut', headerAr: 'تاريخ الخروج' },
        { key: 'hcn', headerAr: 'تأكيد الفندق HCN' },
      ],
      rows: opsReservations.map((r) => ({
        reservationNumber: r.reservationNumber,
        leadGuestName: r.leadGuestName,
        hotelName: snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr ?? '',
        roomsDesc: r.rooms.map((rm) => `${rm.roomsCount}× ${rm.roomTypeNameAr}`).join(' + '),
        checkIn: formatDate(r.checkIn),
        checkOut: formatDate(r.checkOut),
        hcn: r.supplierConfirmationNumber || 'قيد الإصدار',
      })),
    });
  };

  const handleRunScheduledScan = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await checkInMonitorService.executeBackgroundCheck({
      reminderLeadDays: schedLeadDays,
      referenceDateIso: schedRefDate,
    });
    setSchedScanFeedback(res.messageAr);
  };

  const handleToggleBackgroundMonitor = () => {
    if (monitorStatus.isRunning) {
      checkInMonitorService.stop();
    } else {
      checkInMonitorService.start(60000);
    }
  };

  // ============================================================================
  // VIEW 1: OPERATIONS — الحركة الفندقية اليومية (Section 3)
  // ============================================================================
  if (mode === 'OPERATIONS') {
    const inspectedHotel = opsInspectedRes
      ? snapshot.hotels.find((h) => h.id === opsInspectedRes.hotelId)
      : null;
    const inspectedCustomer = opsInspectedRes
      ? snapshot.customers.find((c) => c.id === opsInspectedRes.customerId)
      : null;
    const inspectedAuditLogs = opsInspectedRes
      ? snapshot.auditLogs
          .filter((log) => log.entityId === opsInspectedRes.id)
          .slice(0, 6)
      : [];

    return (
      <div className="space-y-3.5" data-testid="operations-module">
        <div className={`flex flex-wrap items-center justify-between gap-3 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8] shadow-2xs`}>
          <div>
            <h2 className="text-base font-bold text-[#0F1D3A]">
              إدارة العمليات الفندقية اليومية وقوائم التسكين (Daily Hotel Operations)
            </h2>
            <p className="text-[11px] text-slate-600 mt-0.5">
              تعتمد تقارير الدخول والمغادرة والإقامة على تواريخ الإقامة الفعلية (Check-in / Check-out) وحساب الغرف×الليالي الفعلي
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintRoomingList}
              className="px-3.5 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#16284d] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>طباعة التقرير / Rooming List</span>
            </button>
          </div>
        </div>

        {/* Daily Operational Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-2.5">
          <div onClick={() => setOpsTab('CHECK_IN')} className="cursor-pointer">
            <EnterpriseKpiCard
              label="دخول اليوم (Check-in)"
              value={opsSummaryMetrics.checkInTodayCount}
              tone={opsTab === 'CHECK_IN' ? 'navy' : 'slate'}
              testId="ops-kpi-checkin"
            />
          </div>
          <div onClick={() => setOpsTab('CHECK_OUT')} className="cursor-pointer">
            <EnterpriseKpiCard
              label="مغادرة اليوم (Check-out)"
              value={opsSummaryMetrics.checkOutTodayCount}
              tone={opsTab === 'CHECK_OUT' ? 'burgundy' : 'slate'}
              testId="ops-kpi-checkout"
            />
          </div>
          <div onClick={() => setOpsTab('IN_HOUSE')} className="cursor-pointer">
            <EnterpriseKpiCard
              label="المقيمون حالياً (In-House)"
              value={opsSummaryMetrics.inHouseCount}
              tone={opsTab === 'IN_HOUSE' ? 'emerald' : 'slate'}
              testId="ops-kpi-inhouse"
            />
          </div>
          <div onClick={() => setOpsTab('NEEDS_CONFIRMATION')} className="cursor-pointer">
            <EnterpriseKpiCard
              label="تحتاج تأكيد فندق / HCN"
              value={opsSummaryMetrics.needsHcnOrConfirmCount}
              tone={opsTab === 'NEEDS_CONFIRMATION' ? 'amber' : 'slate'}
              testId="ops-kpi-needs-confirm"
            />
          </div>
          <EnterpriseKpiCard
            label="إجمالي الغرف في العرض"
            value={`${opsSummaryMetrics.totalRoomsInView} غرفة`}
            tone="navy"
            testId="ops-kpi-total-rooms"
          />
          <EnterpriseKpiCard
            label="الغرف × الليالي (Room-Nights)"
            value={`${opsSummaryMetrics.totalRoomNightsInView} ليلة`}
            tone="emerald"
            testId="ops-kpi-room-nights"
          />
        </div>

        {/* Operational Filter Bar & Tabs */}
        <div className={`bg-white ${density.filterBarPad} rounded-xl border border-[#E2E0D8] shadow-2xs space-y-2.5`}>
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {/* Search Box */}
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={opsSearchQuery}
                onChange={(e) => setOpsSearchQuery(e.target.value)}
                data-testid="operations-search-input"
                placeholder="بحث برقم الحجز، النزيل، العميل، الفندق، أو HCN..."
                className="w-full rounded-lg border border-[#E2E0D8] bg-[#FAF8F5] focus:bg-white pr-8 pl-3 py-1.5 text-xs text-[#0F1D3A] focus:outline-none focus:border-[#0F1D3A]"
              />
            </div>

            {/* Date & Hotel Controls */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setOpsDate(getRealTodayIso())}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-semibold cursor-pointer"
                >
                  اليوم الفعلي
                </button>
                <button
                  type="button"
                  onClick={() => setOpsDate(addDaysToIso(getRealTodayIso(), 1))}
                  className="px-2.5 py-1.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-semibold cursor-pointer"
                >
                  غداً
                </button>
                <button
                  type="button"
                  onClick={() => setOpsDate(addDaysToIso(getRealTodayIso(), 7))}
                  className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 font-semibold cursor-pointer"
                >
                  الأسبوع القادم (+7 أيام)
                </button>
              </div>
              <input
                type="date"
                value={opsDate}
                onChange={(e) => setOpsDate(e.target.value)}
                aria-label="تاريخ الحركة الفندقية"
                className="rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 font-mono bg-white"
              />
              <select
                value={opsHotelId}
                onChange={(e) => setOpsHotelId(e.target.value)}
                aria-label="الفندق"
                className="rounded-lg border border-[#E2E0D8] px-2.5 py-1.5 bg-white font-semibold"
              >
                <option value="ALL">جميع الفنادق</option>
                {snapshot.hotels.map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.nameAr}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Operational Mode Tabs */}
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#FAF8F5] rounded-lg border border-[#E2E0D8]">
            {(
              [
                { id: 'IN_HOUSE', label: 'In-House المقيمون' },
                { id: 'CHECK_IN', label: 'Check-in دخول اليوم' },
                { id: 'CHECK_OUT', label: 'Check-out مغادرة اليوم' },
                { id: 'ARRIVALS', label: 'Arrivals الوصولات القادمة' },
                { id: 'DEPARTURES', label: 'Departures المغادرات' },
                { id: 'NEEDS_CONFIRMATION', label: 'بانتظار تأكيد / HCN' },
                { id: 'DELAYED_ISSUES', label: 'حالات متأخرة / متعثرة' },
                { id: 'NO_SHOW', label: 'No-Show عدم حضور' },
                { id: 'ROOMING_LIST', label: 'Rooming List الشاملة' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                data-testid={`ops-tab-${t.id.toLowerCase()}`}
                onClick={() => setOpsTab(t.id)}
                className={`px-2.5 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                  opsTab === t.id ? 'bg-[#0F1D3A] text-white shadow-2xs' : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {/* Operational Table OR Detailed Multi-Room/Multi-Guest Rooming List */}
        {opsTab === 'ROOMING_LIST' ? (
          <div className="bg-white rounded-xl border border-[#E2E0D8] overflow-hidden shadow-2xs" data-testid="rooming-list-panel">
            <div className="p-3 bg-[#FAF8F5] border-b border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="font-bold text-[#0F1D3A]">
                قائمة التسكين التفصيلية حسب الغرف والنزلاء (Rooming List)
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E0D8]" data-testid="rooming-list-reservations-count">
                  عدد الحجوزات الفعلية: <strong>{roomingListSummary.reservationsCount}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-white border border-[#E2E0D8]" data-testid="rooming-list-rooms-count">
                  إجمالي الغرف: <strong>{roomingListSummary.totalRoomsCount}</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-[#0D684E]" data-testid="rooming-list-guests-count">
                  النزلاء المسمّون: <strong>{roomingListSummary.totalNamedGuestsCount}</strong> / الإشغال: <strong>{roomingListSummary.totalGuestsCount}</strong> ({roomingListSummary.totalAdultsCount} بالغ + {roomingListSummary.totalChildrenCount} طفل)
                </span>
                {roomingListSummary.pendingRoomLinesCount + roomingListSummary.partialRoomLinesCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900" data-testid="rooming-list-pending-count">
                    بانتظار استكمال الأسماء: <strong>{roomingListSummary.pendingRoomLinesCount + roomingListSummary.partialRoomLinesCount}</strong> سطر
                  </span>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs" data-testid="rooming-list-table">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3.5 py-2.5">رقم الحجز</th>
                    <th className="px-3.5 py-2.5">الفندق والعميل</th>
                    <th className="px-3.5 py-2.5">الغرفة والوجبات</th>
                    <th className="px-3.5 py-2.5">الغرف والإشغال</th>
                    <th className="px-3.5 py-2.5">النزلاء المعينون وحالة التسكين</th>
                    <th className="px-3.5 py-2.5">الدخول — الخروج</th>
                    <th className="px-3.5 py-2.5">HCN</th>
                    <th className="px-3.5 py-2.5">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8]">
                  {roomingListSummary.rows.map((row) => (
                    <tr key={row.rowKey} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className={`px-3.5 ${density.tableCellPy} font-mono font-bold text-[#6E1423]`}>
                        <button
                          type="button"
                          onClick={() => setOpsInspectedResId(row.reservationId)}
                          className="hover:underline cursor-pointer"
                        >
                          {row.reservationNumber}
                        </button>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <div className="font-bold text-[#0F1D3A]">{row.hotelNameAr}</div>
                        <div className="text-[11px] text-slate-500">{row.customerName}</div>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <div className="font-semibold text-[#0F1D3A]">{row.roomTypeNameAr}</div>
                        <div className="text-[11px] text-slate-500">{row.mealPlan}</div>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-mono tabular-nums`}>
                        <div className="font-bold text-[#0F1D3A]">{row.roomsCount} غرفة</div>
                        <div className="font-sans text-[11px] text-slate-500">
                          {row.adultsCount} بالغ{row.childrenCount > 0 ? ` + ${row.childrenCount} طفل` : ''}
                        </div>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <div className="flex flex-wrap items-center gap-1">
                          {row.guests.length > 0 ? (
                            row.guests.map((g) => (
                              <span
                                key={g.id}
                                className={`px-2 py-0.5 rounded-md text-[11px] border ${
                                  g.isLeadGuest
                                    ? 'bg-emerald-50 text-[#0D684E] border-emerald-200 font-bold'
                                    : g.guestType === 'CHILD'
                                      ? 'bg-amber-50 text-amber-900 border-amber-200'
                                      : 'bg-slate-50 text-slate-700 border-[#E2E0D8]'
                                }`}
                              >
                                {g.fullName}
                                {g.isLeadGuest ? ' (رئيسي)' : ''}
                                {g.guestType === 'CHILD' ? ' [طفل]' : ''}
                                {g.documentNumber ? ` · ${g.documentNumber}` : ''}
                              </span>
                            ))
                          ) : (
                            <span className="px-2 py-0.5 rounded-md text-[11px] bg-amber-50 text-amber-900 border border-amber-200 font-semibold">
                              بانتظار استكمال أسماء النزلاء (النزيل الرئيسي: {row.leadGuestName})
                            </span>
                          )}
                          {row.roomingStatus === 'PARTIAL' && (
                            <span className="px-2 py-0.5 rounded-md text-[10px] bg-amber-50 text-amber-800 border border-amber-200">
                              جزئي ({row.namedGuestsCount}/{row.roomsCount} غرف)
                            </span>
                          )}
                        </div>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-mono tabular-nums font-semibold`}>
                        {formatDate(row.checkIn)} — {formatDate(row.checkOut)}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-mono font-bold`}>
                        {row.supplierConfirmationNumber ? (
                          <span className="text-[#0D684E]">{row.supplierConfirmationNumber}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-sans">
                            بانتظار HCN
                          </span>
                        )}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <button
                          type="button"
                          onClick={() => setOpsInspectedResId(row.reservationId)}
                          className="px-2 py-1 rounded bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3 h-3" />
                          <span>معاينة</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-xl border border-[#E2E0D8] overflow-hidden shadow-2xs">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs" data-testid="operations-daily-table">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    <th className="px-3.5 py-2.5">رقم الحجز</th>
                    <th className="px-3.5 py-2.5">النزيل الرئيسي والغرف</th>
                    <th className="px-3.5 py-2.5">الفندق</th>
                    <th className="px-3.5 py-2.5">الغرف × الليالي</th>
                    <th className="px-3.5 py-2.5">تاريخ الدخول</th>
                    <th className="px-3.5 py-2.5">تاريخ الخروج</th>
                    <th className="px-3.5 py-2.5">رقم التأكيد HCN</th>
                    <th className="px-3.5 py-2.5">التحصيل المالي</th>
                    <th className="px-3.5 py-2.5">حالة الإقامة الفعلية</th>
                    <th className="px-3.5 py-2.5">تفاصيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E0D8]">
                  {opsReservations.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className={`px-3.5 ${density.tableCellPy} font-mono font-bold text-[#6E1423]`}>
                        <button
                          type="button"
                          onClick={() => onNavigate('RESERVATIONS', r.id)}
                          className="hover:underline cursor-pointer"
                        >
                          {r.reservationNumber}
                        </button>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <div className="font-bold text-[#0F1D3A]">{r.leadGuestName}</div>
                        <div className="text-[11px] text-slate-500">
                          {r.rooms.map((rm) => `${rm.roomsCount}× ${rm.roomTypeNameAr}`).join(' ، ')}
                        </div>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <button
                          type="button"
                          onClick={() => onNavigate('HOTELS', r.hotelId)}
                          className="hover:text-[#6E1423] hover:underline cursor-pointer font-medium text-right inline-flex items-center gap-1 transition-colors"
                          title="فتح ملف الفندق"
                        >
                          <span>{snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr}</span>
                          <ArrowUpRight className="w-3 h-3 text-slate-400" />
                        </button>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-mono tabular-nums`}>
                        <span className="font-bold text-[#0F1D3A]">
                          {r.totalRoomsCount}×{r.nightsCount}
                        </span>{' '}
                        <span className="text-slate-500">({r.totalRoomsCount * r.nightsCount} ليلة)</span>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-mono tabular-nums font-semibold`}>
                        {formatDate(r.checkIn)}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-mono tabular-nums font-semibold`}>
                        {formatDate(r.checkOut)}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-mono font-bold`}>
                        {r.supplierConfirmationNumber ? (
                          <span className="text-[#0D684E]">{r.supplierConfirmationNumber}</span>
                        ) : (
                          <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-sans">
                            بانتظار HCN
                          </span>
                        )}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        {r.remainingBalance <= 0 ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-[#0D684E] font-bold text-[11px] border border-emerald-200">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>مسدد بالكامل</span>
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setOpsQuickPayResId(r.id)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold text-[11px] transition-colors cursor-pointer"
                            title="تحصيل المبلغ المتبقي فوراً دون مغادرة شاشة العمليات"
                          >
                            <Wallet className="w-3.5 h-3.5 text-[#C9A84C]" />
                            <span className="font-mono tabular-nums">
                              تحصيل {formatMoney(r.remainingBalance, r.currency)}
                            </span>
                          </button>
                        )}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <select
                          value={r.operationalStatus}
                          data-testid={`ops-status-select-${r.reservationNumber}`}
                          onChange={(e) => {
                            const targetVal = e.target.value as OperationalStatus;
                            if (targetVal === 'NO_SHOW') {
                              setOpsNoShowResId(r.id);
                              return;
                            }
                            irmRepository.updateOperationalStatus(r.id, targetVal);
                          }}
                          aria-label={`تحديث حالة الإقامة للحجز ${r.reservationNumber}`}
                          className="rounded-lg border border-[#E2E0D8] px-2 py-1 bg-white font-semibold text-xs"
                        >
                          <option value="EXPECTED_ARRIVAL">منتظر الوصول (Arrival)</option>
                          <option value="CHECKED_IN">تم الدخول (Checked-In)</option>
                          <option value="IN_HOUSE">مقيم حالياً (In-House)</option>
                          <option value="CHECKED_OUT">غادر الفندق (Checked-Out)</option>
                          <option value="NO_SHOW">لم يحضر (No-Show) — توثيق</option>
                        </select>
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>
                        <button
                          type="button"
                          data-testid={`ops-inspect-drawer-btn-${r.id}`}
                          onClick={() => setOpsInspectedResId(r.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-bold text-[11px] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#C9A84C]" />
                          <span>معاينة</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Progressive Disclosure: Check-in Monitor Config & Advanced Operational Settings */}
        <CollapsibleSection
          title="إعدادات مراقب الدخول الآلي (Check-in Monitor Config) والتفاصيل التشغيلية المتقدمة"
          summary={`حالة المراقب الخلفي: ${monitorStatus.isRunning ? 'نشط (ACTIVE)' : 'متوقف (PAUSED)'} · نافذة التذكير: قبل ${schedLeadDays} أيام من الدخول`}
          badge="إعدادات المراقبة"
          defaultOpen={false}
          testId="collapsible-checkin-monitor-config"
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
              <span className="text-slate-600">
                حالة الخدمة الخلفية:{' '}
                <strong className={monitorStatus.isRunning ? 'text-[#0D684E]' : 'text-[#6E1423]'}>
                  {monitorStatus.isRunning ? 'تعمل تلقائياً (ACTIVE)' : 'متوقفة مؤقتاً (PAUSED)'}
                </strong>
              </span>
              <span className="text-slate-500">الدورات المنفذة: {monitorStatus.totalScansExecuted}</span>
              <button
                type="button"
                onClick={handleToggleBackgroundMonitor}
                className="px-2.5 py-1 rounded bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] font-sans font-semibold cursor-pointer"
              >
                {monitorStatus.isRunning ? 'إيقاف المراقبة الخلفية' : 'تفعيل المراقبة الخلفية'}
              </button>
            </div>

            <form onSubmit={handleRunScheduledScan} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  نافذة التذكير قبل تاريخ الدخول (Check-in)
                </label>
                <select
                  value={schedLeadDays}
                  onChange={(e) => setSchedLeadDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 bg-white font-semibold"
                >
                  <option value={1}>قبل يوم واحد (24 ساعة)</option>
                  <option value={3}>قبل 3 أيام من الدخول</option>
                  <option value={7}>قبل 7 أيام من الدخول (افتراضي)</option>
                  <option value={14}>قبل 14 يوماً من الدخول</option>
                  <option value={30}>قبل 30 يوماً من الدخول</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  تاريخ الفحص المرجعي (Reference Date)
                </label>
                <input
                  type="date"
                  value={schedRefDate}
                  onChange={(e) => setSchedRefDate(e.target.value)}
                  className="w-full rounded-lg border border-[#E2E0D8] px-3 py-2 font-mono"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#0D684E] hover:bg-[#09503b] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>فحص وتوليد تنبيهات الدخول الآن</span>
                </button>
              </div>
            </form>
            {schedScanFeedback && (
              <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                {schedScanFeedback}
              </div>
            )}
          </div>
        </CollapsibleSection>

        {/* Contextual Side Drawer for In-Place Operational Reservation Inspection */}
        <ContextualSideDrawer
          open={Boolean(opsInspectedRes)}
          onClose={() => setOpsInspectedResId(null)}
          title={
            opsInspectedRes
              ? `معاينة تشغيلية للحجز ${opsInspectedRes.reservationNumber}`
              : 'معاينة الحجز'
          }
          subtitle={
            opsInspectedRes
              ? `${opsInspectedRes.leadGuestName} · ${inspectedHotel?.nameAr ?? ''}`
              : undefined
          }
          widthClassName="max-w-xl"
          testId="ops-reservation-detail-drawer"
          footer={
            opsInspectedRes ? (
              <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                <div className="flex flex-wrap items-center gap-1.5">
                  {opsInspectedRes.remainingBalance > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const id = opsInspectedRes.id;
                        setOpsInspectedResId(null);
                        setOpsQuickPayResId(id);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Wallet className="w-3.5 h-3.5 text-[#C9A84C]" />
                      <span>تحصيل {formatMoney(opsInspectedRes.remainingBalance, opsInspectedRes.currency)}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const id = opsInspectedRes.id;
                      setOpsInspectedResId(null);
                      onNavigate('RESERVATIONS', id);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>فتح ملف الحجز الكامل</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setOpsInspectedResId(null)}
                  className="px-3 py-1.5 rounded-lg border border-[#E2E0D8] bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            ) : undefined
          }
        >
          {opsInspectedRes && (
            <div className="space-y-4 text-xs">
              {/* Status Badges Row */}
              <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-[#FAF8F5] border border-[#E2E0D8]">
                <StatusBadge spec={getBookingStatusSpec(opsInspectedRes.status)} />
                <StatusBadge spec={getOperationalStatusSpec(opsInspectedRes.operationalStatus)} />
                <StatusBadge spec={getPaymentStatusSpec(opsInspectedRes.paymentStatus)} />
                <span className="font-mono font-bold text-[#0F1D3A] mr-auto">
                  HCN: {opsInspectedRes.supplierConfirmationNumber || 'بانتظار الإصدار'}
                </span>
              </div>

              {/* Stay & Party Summary */}
              <div className="grid grid-cols-2 gap-2.5 bg-white p-3.5 rounded-xl border border-[#E2E0D8]">
                <div>
                  <div className="text-[11px] text-slate-500">النزيل الرئيسي</div>
                  <div className="font-bold text-[#0F1D3A] mt-0.5">{opsInspectedRes.leadGuestName}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">العميل / الوكالة</div>
                  <div className="font-bold text-[#0F1D3A] mt-0.5">{inspectedCustomer?.fullName ?? '—'}</div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">تاريخ الدخول — الخروج</div>
                  <div className="font-mono font-bold text-[#0F1D3A] mt-0.5">
                    {formatDate(opsInspectedRes.checkIn)} — {formatDate(opsInspectedRes.checkOut)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-slate-500">إجمالي الغرف × الليالي</div>
                  <div className="font-mono font-bold text-[#0D684E] mt-0.5">
                    {opsInspectedRes.totalRoomsCount} غرف × {opsInspectedRes.nightsCount} ليالٍ (
                    {opsInspectedRes.totalRoomsCount * opsInspectedRes.nightsCount} ليلة)
                  </div>
                </div>
              </div>

              {/* Rooms Breakdown */}
              <div className="bg-white p-3.5 rounded-xl border border-[#E2E0D8] space-y-2">
                <div className="font-bold text-[#0F1D3A]">تفاصيل الغرف والوجبات والتسكين</div>
                <div className="divide-y divide-[#E2E0D8]">
                  {opsInspectedRes.rooms.map((rm) => (
                    <div key={rm.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-[#0F1D3A]">
                          {rm.roomsCount}× {rm.roomTypeNameAr}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          الوجبات: {rm.mealPlan} · الإشغال: {rm.adultsCount} بالغ
                          {rm.childrenCount > 0 ? ` + ${rm.childrenCount} طفل` : ''}
                        </div>
                      </div>
                      <div className="font-mono font-bold text-[#0F1D3A]">
                        {formatMoney(rm.sellRatePerNight, opsInspectedRes.currency)} / ليلة
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Financial Summary */}
              <div className="grid grid-cols-3 gap-2 font-mono tabular-nums">
                <div className="p-2.5 rounded-xl bg-[#FAF8F5] border border-[#E2E0D8]">
                  <div className="font-sans text-[11px] text-slate-500">إجمالي البيع</div>
                  <div className="font-bold text-[#0F1D3A] mt-0.5">
                    {formatMoney(opsInspectedRes.totalSellAmount, opsInspectedRes.currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                  <div className="font-sans text-[11px] text-emerald-800">المدفوع</div>
                  <div className="font-bold text-[#0D684E] mt-0.5">
                    {formatMoney(opsInspectedRes.paidAmount, opsInspectedRes.currency)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-rose-50/70 border border-rose-200">
                  <div className="font-sans text-[11px] text-rose-800">المتبقي للتحصيل</div>
                  <div className="font-bold text-[#6E1423] mt-0.5">
                    {formatMoney(opsInspectedRes.remainingBalance, opsInspectedRes.currency)}
                  </div>
                </div>
              </div>

              {/* Recent Operational Audit Trail */}
              {inspectedAuditLogs.length > 0 && (
                <div className="bg-white p-3.5 rounded-xl border border-[#E2E0D8] space-y-2">
                  <div className="font-bold text-[#0F1D3A]">سجل الحركات والتعديلات الأخيرة</div>
                  <div className="space-y-1.5">
                    {inspectedAuditLogs.map((log) => (
                      <div
                        key={log.id}
                        className="p-2 rounded-lg bg-[#FAF8F5] border border-[#E2E0D8] flex items-center justify-between gap-2 text-[11px]"
                      >
                        <span className="font-semibold text-slate-700">
                          {log.actionType} — {log.reason || log.newValue}
                        </span>
                        <span className="font-mono text-slate-500 shrink-0">
                          {formatDateTime(log.timestamp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </ContextualSideDrawer>

        <QuickRecordPaymentModal
          open={Boolean(opsQuickPayRes)}
          snapshot={snapshot}
          reservation={opsQuickPayRes}
          defaultDirection="INBOUND_FROM_CUSTOMER"
          onClose={() => setOpsQuickPayResId(null)}
        />
        {opsNoShowRes && (
          <CancellationAndNoShowModal
            isOpen={Boolean(opsNoShowRes)}
            onClose={() => setOpsNoShowResId(null)}
            reservation={opsNoShowRes}
            snapshot={snapshot}
            mode="NO_SHOW"
            onSuccess={(msg) => {
              toastBus.show(msg, 'success');
              setOpsNoShowResId(null);
            }}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW 2: REPORTS — مركز التقارير (Section 6)
  // ============================================================================
  if (mode === 'REPORTS') {
    const reportAggregation = filterReservationsForFinancialReportPure({
      reservations: snapshot.reservations,
      startDate: rptStartDate || undefined,
      endDate: rptEndDate || undefined,
      hotelId: rptHotelId,
      supplierId: rptSupplierId,
      customerId: rptCustomerId,
      currency: rptCurrency,
      status: rptStatus as 'ALL' | BookingStatus,
    });
    const filteredReportReservations = reportAggregation.displayedReservations;
    const isCancelledOnlyReport = rptStatus === 'CANCELLED' || rptStatus === 'NO_SHOW';

    const totalSalesSAR = reportAggregation.totalsByCurrency.SAR.totalSales;
    const totalProfitSAR = reportAggregation.totalsByCurrency.SAR.totalNetProfit;
    const totalSalesMAD = reportAggregation.totalsByCurrency.MAD.totalSales;
    const totalProfitMAD = reportAggregation.totalsByCurrency.MAD.totalNetProfit;

    const cancellationAndNoShowSummary = irmRepository.getCancellationAndNoShowReport({
      startDate: rptStartDate || undefined,
      endDate: rptEndDate || undefined,
      hotelId: rptHotelId,
      supplierId: rptSupplierId,
      customerId: rptCustomerId,
      currency: rptCurrency,
    });

    const reportConfig = (() => {
      if (reportCategory === 'HOTELS_SUPPLIERS') {
        const currenciesToInspect: CurrencyCode[] =
          rptCurrency === 'ALL' ? ['SAR', 'MAD'] : [rptCurrency];
        const rows: Array<{
          id: string;
          col1: string;
          col2: string;
          col3: string;
          col4: string;
          col5: string;
          col6: string;
          col7: string;
          col8: string;
        }> = [];
        for (const sup of snapshot.suppliers.filter(
          (s) => rptSupplierId === 'ALL' || s.id === rptSupplierId
        )) {
          const activeContracts = snapshot.contracts.filter((c) => c.supplierId === sup.id).length;
          const supAllBookings = filteredReportReservations.filter((r) => r.supplierId === sup.id);
          const presentCurrencies = currenciesToInspect.filter((cur) =>
            supAllBookings.some((r) => r.currency === cur)
          );
          const rowCurrencies: CurrencyCode[] =
            presentCurrencies.length > 0
              ? presentCurrencies
              : currenciesToInspect.includes(sup.defaultCurrency)
              ? [sup.defaultCurrency]
              : [];

          for (const rowCur of rowCurrencies) {
            const linkedBookings = supAllBookings.filter((r) => r.currency === rowCur);
            const totalSupply = linkedBookings.reduce((acc, r) => acc + r.totalSupplyCost, 0);
            rows.push({
              id: `${sup.id}-${rowCur}`,
              col1: sup.code,
              col2: sup.tradeName,
              col3: sup.contactPerson,
              col4: rowCur,
              col5: `${activeContracts} عقد`,
              col6: `${linkedBookings.length} حجز`,
              col7: formatMoney(totalSupply, rowCur),
              col8: sup.country,
            });
          }
        }
        return {
          titleAr: 'تقرير الفنادق والموردين وحجم التوريد المالي (بفصل صارم للعملات)',
          columns: [
            { key: 'col1', headerAr: 'رمز المورد' },
            { key: 'col2', headerAr: 'الاسم التجاري للمورد' },
            { key: 'col3', headerAr: 'مسؤول التواصل' },
            { key: 'col4', headerAr: 'العملة' },
            { key: 'col5', headerAr: 'العقود المرتبطة' },
            { key: 'col6', headerAr: 'الحجوزات المطابقة' },
            { key: 'col7', headerAr: 'إجمالي التوريد' },
            { key: 'col8', headerAr: 'الدولة' },
          ],
          rows,
        };
      }
      if (reportCategory === 'CONTRACTS') {
        const rows = snapshot.contracts
          .filter((c) => rptHotelId === 'ALL' || c.hotelId === rptHotelId)
          .filter((c) => rptSupplierId === 'ALL' || c.supplierId === rptSupplierId)
          .filter((c) => rptCurrency === 'ALL' || c.currency === rptCurrency)
          .map((c) => {
            const hotel = snapshot.hotels.find((h) => h.id === c.hotelId)?.nameAr ?? '';
            const supplier = snapshot.suppliers.find((s) => s.id === c.supplierId)?.tradeName ?? '';
            const contractedRooms = c.allocations.reduce((s, a) => s + a.contractedRoomsCount, 0);
            const linkedBookings = filteredReportReservations.filter((r) => r.contractId === c.id).length;
            return {
              id: c.id,
              col1: c.contractNumber,
              col2: hotel,
              col3: supplier,
              col4: `${formatDate(c.startDate)} — ${formatDate(c.endDate)}`,
              col5: `${contractedRooms} غرفة/ليلة`,
              col6: `${linkedBookings} حجز`,
              col7: c.currency,
              col8: c.status === 'ACTIVE' ? 'ساري المفعول' : c.status,
            };
          });
        return {
          titleAr: 'تقرير العقود والمخزون والإشغال الفندقي',
          columns: [
            { key: 'col1', headerAr: 'رقم العقد' },
            { key: 'col2', headerAr: 'الفندق' },
            { key: 'col3', headerAr: 'المورد' },
            { key: 'col4', headerAr: 'فترة السريان' },
            { key: 'col5', headerAr: 'المخصص اليومي' },
            { key: 'col6', headerAr: 'الحجوزات المرتبطة' },
            { key: 'col7', headerAr: 'العملة' },
            { key: 'col8', headerAr: 'الحالة' },
          ],
          rows,
        };
      }
      if (reportCategory === 'CUSTOMERS_AGENCIES') {
        const currenciesToInspect: CurrencyCode[] =
          rptCurrency === 'ALL' ? ['SAR', 'MAD'] : [rptCurrency];
        const rows: Array<{
          id: string;
          col1: string;
          col2: string;
          col3: string;
          col4: string;
          col5: string;
          col6: string;
          col7: string;
          col8: string;
        }> = [];
        for (const cust of snapshot.customers.filter(
          (c) => rptCustomerId === 'ALL' || c.id === rptCustomerId
        )) {
          const custAllBookings = filteredReportReservations.filter((r) => r.customerId === cust.id);
          const presentCurrencies = currenciesToInspect.filter((cur) =>
            custAllBookings.some((r) => r.currency === cur)
          );
          const rowCurrencies: CurrencyCode[] =
            presentCurrencies.length > 0
              ? presentCurrencies
              : currenciesToInspect.includes(cust.preferredCurrency)
              ? [cust.preferredCurrency]
              : [];

          for (const rowCur of rowCurrencies) {
            const custBookings = custAllBookings.filter((r) => r.currency === rowCur);
            const totalSales = custBookings.reduce((s, r) => s + r.totalSellAmount, 0);
            const totalPaid = custBookings.reduce((s, r) => s + r.paidAmount, 0);
            const totalRemaining = custBookings.reduce((s, r) => s + r.remainingBalance, 0);
            rows.push({
              id: `${cust.id}-${rowCur}`,
              col1: cust.code,
              col2: cust.fullName,
              col3: cust.type === 'TRAVEL_AGENCY' ? 'وكالة سياحية B2B' : 'عميل فردي',
              col4: rowCur,
              col5: `${custBookings.length} حجز`,
              col6: formatMoney(totalSales, rowCur),
              col7: formatMoney(totalPaid, rowCur),
              col8: formatMoney(totalRemaining, rowCur),
            });
          }
        }
        return {
          titleAr: 'تقرير العملاء والوكالات السياحية والذمم المدينة (بفصل صارم للعملات)',
          columns: [
            { key: 'col1', headerAr: 'رمز العميل' },
            { key: 'col2', headerAr: 'اسم العميل / الوكالة' },
            { key: 'col3', headerAr: 'التصنيف' },
            { key: 'col4', headerAr: 'العملة' },
            { key: 'col5', headerAr: 'عدد الحجوزات' },
            { key: 'col6', headerAr: 'إجمالي المبيعات' },
            { key: 'col7', headerAr: 'المحصل' },
            { key: 'col8', headerAr: 'الرصيد المتبقي' },
          ],
          rows,
        };
      }
      if (reportCategory === 'OPERATIONAL') {
        const rows = filteredReportReservations.map((r) => ({
          id: r.id,
          col1: r.reservationNumber,
          col2: r.leadGuestName,
          col3: snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr ?? '',
          col4: `${formatDate(r.checkIn)} — ${formatDate(r.checkOut)}`,
          col5: `${r.totalRoomsCount} غرف · ${r.nightsCount} ليالٍ`,
          col6: r.supplierConfirmationNumber || 'قيد الإصدار',
          col7: r.status,
          col8: r.operationalStatus,
        }));
        return {
          titleAr: 'تقرير الحركة اليومية وحالات الإقامة والتسكين',
          columns: [
            { key: 'col1', headerAr: 'رقم الحجز' },
            { key: 'col2', headerAr: 'النزيل الرئيسي' },
            { key: 'col3', headerAr: 'الفندق' },
            { key: 'col4', headerAr: 'الدخول — الخروج' },
            { key: 'col5', headerAr: 'الغرف والليالي' },
            { key: 'col6', headerAr: 'تأكيد الفندق HCN' },
            { key: 'col7', headerAr: 'حالة الحجز' },
            { key: 'col8', headerAr: 'حالة الإقامة' },
          ],
          rows,
        };
      }
      if (reportCategory === 'FINANCIAL') {
        const rows = snapshot.financialAccounts
          .filter((acc) => rptCurrency === 'ALL' || acc.currency === rptCurrency)
          .map((acc) => {
            const inflow = snapshot.payments
              .filter((p) => p.financialAccountId === acc.id && p.direction === 'INBOUND_FROM_CUSTOMER')
              .reduce((s, p) => s + p.amount, 0);
            const outflow = snapshot.payments
              .filter((p) => p.financialAccountId === acc.id && p.direction === 'OUTBOUND_TO_SUPPLIER')
              .reduce((s, p) => s + p.amount, 0);
            return {
              id: acc.id,
              col1: acc.code,
              col2: acc.nameAr,
              col3: acc.accountType === 'BANK' ? 'حساب بنكي' : 'صندوق نقدي',
              col4: acc.currency,
              col5: formatMoney(acc.openingBalance, acc.currency),
              col6: formatMoney(inflow, acc.currency),
              col7: formatMoney(outflow, acc.currency),
              col8: formatMoney(acc.currentBalance, acc.currency),
            };
          });
        return {
          titleAr: 'التقرير المالي وأرصدة الصناديق والبنوك (SAR / MAD)',
          columns: [
            { key: 'col1', headerAr: 'الرمز' },
            { key: 'col2', headerAr: 'الحساب المالي' },
            { key: 'col3', headerAr: 'النوع' },
            { key: 'col4', headerAr: 'العملة' },
            { key: 'col5', headerAr: 'الرصيد الافتتاحي' },
            { key: 'col6', headerAr: 'إجمالي التحصيلات' },
            { key: 'col7', headerAr: 'إجمالي المدفوعات' },
            { key: 'col8', headerAr: 'الرصيد الحالي' },
          ],
          rows,
        };
      }
      if (reportCategory === 'AUDIT') {
        const rows = snapshot.auditLogs.map((log) => ({
          id: log.id,
          col1: formatDateTime(log.timestamp),
          col2: log.userName,
          col3: log.actionType,
          col4: log.entityName,
          col5: log.entityId,
          col6: log.previousValue.slice(0, 32),
          col7: log.newValue.slice(0, 32),
          col8: log.reason,
        }));
        return {
          titleAr: 'تقرير سجل التدقيق الأمني والعمليات الموثقة',
          columns: [
            { key: 'col1', headerAr: 'التاريخ والوقت' },
            { key: 'col2', headerAr: 'المستخدم' },
            { key: 'col3', headerAr: 'نوع العملية' },
            { key: 'col4', headerAr: 'الكيان' },
            { key: 'col5', headerAr: 'المعرف' },
            { key: 'col6', headerAr: 'القيمة السابقة' },
            { key: 'col7', headerAr: 'القيمة الجديدة' },
            { key: 'col8', headerAr: 'السبب الموثق' },
          ],
          rows,
        };
      }
      // Default: RESERVATIONS
      const rows = filteredReportReservations.map((r) => ({
        id: r.id,
        col1: r.reservationNumber,
        col2: snapshot.customers.find((c) => c.id === r.customerId)?.fullName ?? r.leadGuestName,
        col3: snapshot.hotels.find((h) => h.id === r.hotelId)?.nameAr ?? '',
        col4: r.supplyType,
        col5: `${formatDate(r.checkIn)} — ${formatDate(r.checkOut)}`,
        col6: formatMoney(r.totalSellAmount, r.currency),
        col7: formatMoney(r.totalSupplyCost, r.currency),
        col8: formatMoney(r.expectedNetProfit, r.currency),
      }));
      return {
        titleAr: 'تقرير الحجوزات والربحية الشامل',
        columns: [
          { key: 'col1', headerAr: 'رقم الحجز' },
          { key: 'col2', headerAr: 'العميل / الوكالة' },
          { key: 'col3', headerAr: 'الفندق' },
          { key: 'col4', headerAr: 'التوريد' },
          { key: 'col5', headerAr: 'الدخول — الخروج' },
          { key: 'col6', headerAr: 'إجمالي البيع' },
          { key: 'col7', headerAr: 'تكلفة التوريد' },
          { key: 'col8', headerAr: 'صافي الربح' },
        ],
        rows,
      };
    })();

    const canExportReports = irmRepository.hasPermission(
      ['EXPORT_REPORTS', 'MANAGE_FINANCE', 'APPROVE_FINANCE'],
      snapshot
    );
    const canViewTaxReports = irmRepository.canAccessModule('TAX_CENTER', snapshot);
    const canViewCommissionsReports = irmRepository.canAccessModule('COMMISSIONS', snapshot);

    const handleExportComprehensiveExcel = () => {
      if (!canExportReports) {
        toastBus.show('ليس لديك صلاحية تصدير التقارير المالية (EXPORT_REPORTS).', 'warning');
        return;
      }
      exportToExcelSpreadsheet({
        fileName: `IRM_Master_Report_${reportCategory}`,
        sheetName: reportCategory,
        titleAr: reportConfig.titleAr,
        columns: reportConfig.columns,
        rows: reportConfig.rows,
        businessProfile: snapshot.businessProfile,
      });
    };

    const handlePrintActiveReportPdf = () => {
      if (!canExportReports) {
        toastBus.show('ليس لديك صلاحية طباعة أو تصدير التقارير (EXPORT_REPORTS).', 'warning');
        return;
      }
      const tpl =
        snapshot.documentTemplates.find(
          (t) =>
            t.documentType ===
            (reportCategory === 'FINANCIAL' ? 'PDF_EXPORT' : 'OPERATIONAL_REPORT')
        ) ?? snapshot.documentTemplates[0];
      onOpenPrintModal({
        titleAr: reportConfig.titleAr,
        subtitleAr: `فصل صارم للعملات (SAR / MAD) — إجمالي السجلات: ${reportConfig.rows.length}`,
        referenceCode: `RPT-${reportCategory}-${new Date().toISOString().slice(0, 10)}`,
        issueDate: new Date().toISOString().slice(0, 10),
        template: tpl,
        metaPairs: [
          { label: 'فئة التقرير', value: reportConfig.titleAr },
          { label: 'إجمالي المبيعات (SAR)', value: formatMoney(totalSalesSAR, 'SAR') },
          { label: 'صافي الربح (SAR)', value: formatMoney(totalProfitSAR, 'SAR') },
          { label: 'إجمالي المبيعات (MAD)', value: formatMoney(totalSalesMAD, 'MAD') },
          { label: 'صافي الربح (MAD)', value: formatMoney(totalProfitMAD, 'MAD') },
        ],
        columns: reportConfig.columns,
        rows: reportConfig.rows,
      });
    };

    return (
      <div className="space-y-5" data-testid="reports-module">
        <div className={`flex flex-wrap items-center justify-between gap-4 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}>
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A]">مركز التقارير الشامل (Reports Center)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              8 مجموعات تقارير متخصصة مع فلاتر موحدة وتصدير مباشر إلى PDF وExcel وفصل صارم للعملات (SAR / MAD)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {canViewTaxReports && (
              <button
                type="button"
                onClick={() => onNavigate('TAX_CENTER')}
                className="px-3.5 py-2 rounded-lg bg-[#0F1D3A] text-[#C9A84C] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <span>مركز الضرائب والحوكمة</span>
              </button>
            )}
            {canViewCommissionsReports && (
              <button
                type="button"
                onClick={() => onNavigate('COMMISSIONS')}
                className="px-3.5 py-2 rounded-lg bg-[#6E1423] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <span>تقارير العمولات والربحية</span>
              </button>
            )}
            {canExportReports && (
              <>
                <button
                  type="button"
                  onClick={handleExportComprehensiveExcel}
                  className="px-4 py-2 rounded-lg bg-[#0D684E] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>تصدير التقرير الشامل Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintActiveReportPdf}
                  className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <FileText className="w-4 h-4 text-[#C9A84C]" />
                  <span>طباعة التقرير PDF</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Report Categories Switcher (Section 6 + P0-19 Tax Reports) */}
        <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#F1EFEA] rounded-xl border border-[#E2E0D8]">
          {(
            [
              { id: 'RESERVATIONS', label: '1. تقارير الحجوزات' },
              { id: 'HOTELS_SUPPLIERS', label: '2. تقارير الفنادق والموردين' },
              { id: 'CONTRACTS', label: '3. تقارير المخزون والإشغال' },
              { id: 'FINANCIAL', label: '4. التقارير المالية' },
              { id: 'CUSTOMERS_AGENCIES', label: '5. تقارير العملاء والوكالات' },
              { id: 'OPERATIONAL', label: '6. تقارير الحركة اليومية' },
              { id: 'AUDIT', label: '7. تقارير التدقيق' },
              { id: 'TAX_REPORTS', label: '8. تقارير الضرائب والرسوم (P0-19)' },
            ] as const
          ).map((c) => (
            <button
              key={c.id}
              type="button"
              data-testid={`report-cat-${c.id}`}
              onClick={() => setReportCategory(c.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                reportCategory === c.id ? 'bg-[#0F1D3A] text-white' : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        {reportCategory === 'TAX_REPORTS' ? (
          <TaxAnalyticsReportsPanel
            snapshot={snapshot}
            capabilities={irmRepository.getTaxGovernanceUserCapabilities()}
            onOpenPrintModal={onOpenPrintModal}
          />
        ) : (
          <>

        {/* Organized Report Filters Bar (Period, Hotel, Supplier, Customer, Currency, Status) */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E0D8] grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-2.5 text-xs items-end">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">من تاريخ</label>
            <input
              type="date"
              value={rptStartDate}
              onChange={(e) => setRptStartDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">إلى تاريخ</label>
            <input
              type="date"
              value={rptEndDate}
              onChange={(e) => setRptEndDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">الفندق</label>
            <select
              value={rptHotelId}
              onChange={(e) => setRptHotelId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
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
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">المورد</label>
            <select
              value={rptSupplierId}
              onChange={(e) => setRptSupplierId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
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
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">العميل / الوكالة</label>
            <select
              value={rptCustomerId}
              onChange={(e) => setRptCustomerId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
            >
              <option value="ALL">جميع العملاء</option>
              {snapshot.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">العملة</label>
            <select
              value={rptCurrency}
              onChange={(e) => setRptCurrency(e.target.value as 'ALL' | 'SAR' | 'MAD')}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
            >
              <option value="ALL">كل العملات (SAR/MAD)</option>
              <option value="SAR">SAR فقط</option>
              <option value="MAD">MAD فقط</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1">
              <label className="block text-[11px] font-semibold text-slate-600 mb-1">حالة الحجز</label>
              <select
                value={rptStatus}
                onChange={(e) => setRptStatus(e.target.value)}
                data-testid="report-status-filter"
                className="w-full rounded-lg border border-slate-300 px-2 py-1.5 bg-white"
              >
                <option value="ALL">النشطة (باستثناء الملغاة)</option>
                <option value="CONFIRMED">مؤكد (CONFIRMED)</option>
                <option value="TENTATIVE">مؤقت (TENTATIVE)</option>
                <option value="REQUEST">طلب (REQUEST)</option>
                <option value="COMPLETED">مكتمل (COMPLETED)</option>
                <option value="CANCELLED">ملغى — تقرير مستقل (CANCELLED)</option>
                <option value="NO_SHOW">عدم حضور — تقرير مستقل (NO_SHOW)</option>
              </select>
            </div>
            {(rptStartDate ||
              rptEndDate ||
              rptHotelId !== 'ALL' ||
              rptSupplierId !== 'ALL' ||
              rptCustomerId !== 'ALL' ||
              rptCurrency !== 'ALL' ||
              rptStatus !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setRptStartDate('');
                  setRptEndDate('');
                  setRptHotelId('ALL');
                  setRptSupplierId('ALL');
                  setRptCustomerId('ALL');
                  setRptCurrency('ALL');
                  setRptStatus('ALL');
                }}
                className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer mt-4"
              >
                مسح
              </button>
            )}
          </div>
        </div>

        {/* Financial KPIs by Currency via Unified EnterpriseKpiCard */}
        <div
          data-testid="reports-kpi-strip"
          className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 ${density.gridGap}`}
        >
          <EnterpriseKpiCard
            label="إجمالي المبيعات الفعلية (SAR)"
            value={formatMoney(totalSalesSAR, 'SAR')}
            subtext={`حجوزات نشطة مطابقة: ${reportAggregation.totalsByCurrency.SAR.bookingsCount}`}
            tone="navy"
          />
          <EnterpriseKpiCard
            label="صافي الأرباح الفعلية (SAR)"
            value={formatMoney(totalProfitSAR, 'SAR')}
            subtext="بعد خصم تكلفة التوريد والضرائب غير المستردة"
            tone="emerald"
          />
          <EnterpriseKpiCard
            label="إجمالي المبيعات الفعلية (MAD)"
            value={formatMoney(totalSalesMAD, 'MAD')}
            subtext={`حجوزات نشطة مطابقة: ${reportAggregation.totalsByCurrency.MAD.bookingsCount}`}
            tone="navy"
          />
          <EnterpriseKpiCard
            label="صافي الأرباح الفعلية (MAD)"
            value={formatMoney(totalProfitMAD, 'MAD')}
            subtext="بعد خصم تكلفة التوريد والضرائب غير المستردة"
            tone="emerald"
          />
        </div>

        {isCancelledOnlyReport && (
          <div
            data-testid="cancelled-report-banner"
            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-900 text-xs flex flex-wrap items-center justify-between gap-2"
          >
            <span className="font-bold">
              تقرير الحجوزات الملغاة وعدم الحضور المستقل: لا تُحتسب ضمن المبيعات أو الأرباح التشغيلية للحجوزات النشطة (تظل 0.00).
            </span>
            <span className="font-mono text-[11px]">
              حجم الملغى — SAR: {formatMoney(reportAggregation.totalsByCurrency.SAR.cancelledVolume, 'SAR')} (
              {reportAggregation.totalsByCurrency.SAR.cancelledCount}) · MAD:{' '}
              {formatMoney(reportAggregation.totalsByCurrency.MAD.cancelledVolume, 'MAD')} (
              {reportAggregation.totalsByCurrency.MAD.cancelledCount})
            </span>
          </div>
        )}

        {/* COMMAND 30 (P1-E): Separated Cancellation, No-Show & Penalties Financial Summary inside CollapsibleSection */}
        <CollapsibleSection
          title="ملخص الإلغاء وعدم الحضور والغرامات والمبالغ المستردة (مفصول بالكامل عن مبيعات الحجوزات النشطة وبفصل صارم للعملات)"
          summary={`إجمالي الحالات المسجلة: ${cancellationAndNoShowSummary.rows.length} · صافي أثر الإلغاء SAR: ${formatMoney(cancellationAndNoShowSummary.byCurrency.SAR.netCancellationProfitImpact, 'SAR')} · MAD: ${formatMoney(cancellationAndNoShowSummary.byCurrency.MAD.netCancellationProfitImpact, 'MAD')}`}
          badge="تسويات الإلغاء"
          defaultOpen={true}
          testId="reports-cancellation-collapsible"
        >
        <div
          data-testid="reports-cancellation-noshow-summary"
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 font-mono tabular-nums">
            {(['SAR', 'MAD'] as const)
              .filter((cur) => rptCurrency === 'ALL' || rptCurrency === cur)
              .map((cur) => {
                const m = cancellationAndNoShowSummary.byCurrency[cur];
                return (
                  <div
                    key={cur}
                    data-testid={`reports-cxl-summary-${cur}`}
                    className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E2E0D8] space-y-2"
                  >
                    <div className="flex items-center justify-between font-sans font-bold text-[#0F1D3A]">
                      <span>محفظة تسويات الإلغاء وعدم الحضور ({cur})</span>
                      <span className="font-mono text-[11px] text-slate-600">
                        ملغى: {m.cancelledBookingsCount} | No-Show: {m.noShowBookingsCount}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px]">
                      <div className="p-2 rounded bg-white border border-[#E2E0D8]">
                        <span className="font-sans text-slate-500 block">حجم الملغى / No-Show</span>
                        <strong className="text-slate-800">
                          {formatMoney(m.cancelledBookingsOriginalVolume + m.noShowBookingsOriginalVolume, cur)}
                        </strong>
                      </div>
                      <div className="p-2 rounded bg-white border border-rose-200">
                        <span className="font-sans text-rose-700 block">غرامات العملاء</span>
                        <strong className="text-rose-900" data-testid={`rpt-cust-penalties-${cur}`}>
                          {formatMoney(m.totalCustomerPenalties, cur)}
                        </strong>
                      </div>
                      <div className="p-2 rounded bg-white border border-amber-200">
                        <span className="font-sans text-amber-800 block">غرامات الموردين</span>
                        <strong className="text-amber-950" data-testid={`rpt-sup-penalties-${cur}`}>
                          {formatMoney(m.totalSupplierPenalties, cur)}
                        </strong>
                      </div>
                      <div className="p-2 rounded bg-white border border-emerald-200">
                        <span className="font-sans text-emerald-700 block">المسترد للعملاء</span>
                        <strong className="text-emerald-900" data-testid={`rpt-refunded-${cur}`}>
                          {formatMoney(m.totalRefundedToCustomers, cur)}
                        </strong>
                      </div>
                      <div className="p-2 rounded bg-white border border-[#E2E0D8]">
                        <span className="font-sans text-slate-500 block">المحتجز من المدفوع</span>
                        <strong className="text-slate-900" data-testid={`rpt-retained-${cur}`}>
                          {formatMoney(m.totalRetainedFromCustomers, cur)}
                        </strong>
                      </div>
                      <div className="p-2 rounded bg-white border border-indigo-200">
                        <span className="font-sans text-indigo-700 block">صافي أثر الإلغاء</span>
                        <strong
                          className={m.netCancellationProfitImpact >= 0 ? 'text-emerald-800' : 'text-rose-800'}
                          data-testid={`rpt-net-cxl-impact-${cur}`}
                        >
                          {formatMoney(m.netCancellationProfitImpact, cur)}
                        </strong>
                      </div>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
        </CollapsibleSection>

        {/* Detailed Report Table (Dynamic per active reportCategory) */}
        <div className="bg-white rounded-xl border border-[#E2E0D8] overflow-hidden">
          <div className="px-4 py-3 border-b border-[#E2E0D8] flex items-center justify-between bg-[#FAF8F5]">
            <h3 className="text-xs font-bold text-[#0F1D3A]">{reportConfig.titleAr}</h3>
            <span className="text-xs font-mono font-bold text-slate-600">
              عدد السجلات المطابقة: {reportConfig.rows.length}
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#0F1D3A] text-white">
                <tr>
                  {reportConfig.columns.map((col) => (
                    <th key={col.key} className="px-3.5 py-2.5">
                      {col.headerAr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E0D8] font-mono tabular-nums">
                {reportConfig.rows.map((row) => {
                  const isRes = reportCategory === 'RESERVATIONS' || reportCategory === 'OPERATIONAL';
                  const isContract = reportCategory === 'CONTRACTS';
                  const isCust = reportCategory === 'CUSTOMERS_AGENCIES';
                  const isFin = reportCategory === 'FINANCIAL';

                  return (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className={`px-3.5 ${density.tableCellPy} font-bold text-[#6E1423]`}>
                        {isRes ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('RESERVATIONS', row.id)}
                            className="hover:underline inline-flex items-center gap-1 cursor-pointer transition-colors"
                            title="الانتقال إلى تفاصيل الحجز"
                          >
                            <span>{row.col1}</span>
                            <ArrowUpRight className="w-3 h-3 text-slate-400" />
                          </button>
                        ) : isContract ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('CONTRACTS', row.id)}
                            className="hover:underline inline-flex items-center gap-1 cursor-pointer transition-colors"
                            title="الانتقال إلى تفاصيل العقد"
                          >
                            <span>{row.col1}</span>
                            <ArrowUpRight className="w-3 h-3 text-slate-400" />
                          </button>
                        ) : isCust ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('CUSTOMERS', row.id)}
                            className="hover:underline inline-flex items-center gap-1 cursor-pointer transition-colors"
                            title="الانتقال إلى ملف العميل"
                          >
                            <span>{row.col1}</span>
                            <ArrowUpRight className="w-3 h-3 text-slate-400" />
                          </button>
                        ) : isFin ? (
                          <button
                            type="button"
                            onClick={() => onNavigate('CASH_BANKS')}
                            className="hover:underline inline-flex items-center gap-1 cursor-pointer transition-colors"
                            title="الانتقال إلى حركة الخزينة والبنوك"
                          >
                            <span>{row.col1}</span>
                            <ArrowUpRight className="w-3 h-3 text-slate-400" />
                          </button>
                        ) : (
                          row.col1
                        )}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-sans font-semibold text-[#0F1D3A]`}>
                        {isCust ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onNavigate('CUSTOMERS', row.id)}
                              className="hover:text-[#6E1423] hover:underline cursor-pointer"
                              title="الانتقال إلى ملف العميل"
                            >
                              {row.col2}
                            </button>
                            <button
                              type="button"
                              onClick={() => onNavigate('FINANCE', row.id)}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-sans cursor-pointer font-normal"
                              title="كشف حساب العميل"
                            >
                              كشف الحساب
                            </button>
                          </div>
                        ) : (
                          row.col2
                        )}
                      </td>
                      <td className={`px-3.5 ${density.tableCellPy} font-sans`}>{row.col3}</td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>{row.col4}</td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>{row.col5}</td>
                      <td className={`px-3.5 ${density.tableCellPy} font-bold`}>{row.col6}</td>
                      <td className={`px-3.5 ${density.tableCellPy}`}>{row.col7}</td>
                      <td className={`px-3.5 ${density.tableCellPy} font-bold text-[#0D684E]`}>{row.col8}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
          </>
        )}
      </div>
    );
  }

  // ============================================================================
  // ============================================================================
  // VIEW 3: DOCUMENTS — مركز الوثائق والمرفقات الموحد (COMMAND 34)
  // ============================================================================
  if (mode === 'DOCUMENTS') {
    const handleQuickGeneratePrintDoc = (type: 'VOUCHER' | 'INVOICE' | 'STATEMENT') => {
      const firstRes = snapshot.reservations[0];
      if (!firstRes) return;
      const hotel = snapshot.hotels.find((h) => h.id === firstRes.hotelId);
      const customer = snapshot.customers.find((c) => c.id === firstRes.customerId);
      const tpl =
        snapshot.documentTemplates.find(
          (t) =>
            t.documentType ===
            (type === 'VOUCHER'
              ? 'BOOKING_CONFIRMATION'
              : type === 'INVOICE'
                ? 'INVOICE'
                : 'CUSTOMER_STATEMENT')
        ) ?? snapshot.documentTemplates[0];

      onOpenPrintModal({
        titleAr:
          type === 'VOUCHER'
            ? `قسيمة تأكيد حجز فندقي (Hotel Booking Voucher)`
            : type === 'INVOICE'
              ? `فاتورة عميل رسمية (Customer Tax Invoice)`
              : `كشف حساب عميل موثق (Account Statement)`,
        subtitleAr: `${firstRes.reservationNumber} — ${hotel?.nameAr ?? ''}`,
        referenceCode: `${type}-${firstRes.reservationNumber}`,
        issueDate: new Date().toISOString().slice(0, 10),
        template: tpl,
        metaPairs: [
          { label: 'رقم الحجز المرجعي', value: firstRes.reservationNumber },
          { label: 'اسم النزيل / العميل', value: customer?.fullName ?? firstRes.leadGuestName },
          { label: 'الفندق', value: hotel?.nameAr ?? '' },
          { label: 'تاريخ الدخول — الخروج', value: `${formatDate(firstRes.checkIn)} — ${formatDate(firstRes.checkOut)}` },
          { label: 'رقم تأكيد الفندق HCN', value: firstRes.supplierConfirmationNumber || 'قيد الإصدار' },
          { label: 'الإجمالي المالي', value: formatMoney(firstRes.totalSellAmount, firstRes.currency) },
        ],
        columns: [
          { key: 'desc', headerAr: 'البيان / نوع الغرفة' },
          { key: 'qty', headerAr: 'العدد × الليالي' },
          { key: 'price', headerAr: 'سعر الليلة' },
          { key: 'total', headerAr: 'الإجمالي' },
        ],
        rows: firstRes.rooms.map((rm) => ({
          desc: `${rm.roomTypeNameAr} (${rm.mealPlan})`,
          qty: `${rm.roomsCount} غرف × ${firstRes.nightsCount} ليالٍ`,
          price: formatMoney(rm.sellRatePerNight, firstRes.currency),
          total: formatMoney(rm.roomsCount * firstRes.nightsCount * rm.sellRatePerNight, firstRes.currency),
        })),
      });
    };

    const handleJumpToAttachmentEntity = (
      entityType: import('../types/irm').AttachmentEntityType,
      entityId: string
    ) => {
      switch (entityType) {
        case 'RESERVATION':
          onNavigate('RESERVATIONS', entityId);
          break;
        case 'CONTRACT':
          onNavigate('CONTRACTS', entityId);
          break;
        case 'CUSTOMER':
          onNavigate('CUSTOMERS', entityId);
          break;
        case 'SUPPLIER':
          onNavigate('SUPPLIERS', entityId);
          break;
        case 'HOTEL':
          onNavigate('HOTELS', entityId);
          break;
        case 'CUSTOMER_INVOICE':
        case 'SUPPLIER_INVOICE':
        case 'PAYMENT':
          onNavigate('FINANCE', entityId);
          break;
        case 'EXPENSE':
          onNavigate('CASH_BANKS', entityId);
          break;
        case 'SALES_QUOTATION':
          onNavigate('QUOTATIONS', entityId);
          break;
        case 'SUPPLIER_REQUEST':
          onNavigate('SUPPLIER_REQUESTS', entityId);
          break;
      }
    };

    const activeAttachments = snapshot.attachments.filter((a) => a.status !== 'ARCHIVED');
    const contractAndResAttachmentsCount = activeAttachments.filter(
      (a) => a.category === 'BOOKING_CONFIRMATION' || a.category === 'SUPPLIER_CONTRACT' || a.category === 'QUOTATION_DOC'
    ).length;
    const financeAttachmentsCount = activeAttachments.filter(
      (a) =>
        a.category === 'INVOICE' ||
        a.category === 'PAYMENT_PROOF' ||
        a.category === 'RECEIPT' ||
        a.category === 'STATEMENT' ||
        a.category === 'EXPENSE_RECEIPT'
    ).length;

    return (
      <div className="space-y-5" data-testid="documents-module">
        <div className={`flex flex-wrap items-center justify-between gap-4 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}>
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A]">مركز المستندات والوثائق الموحد (Document Center)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              إدارة محلية آمنة (Offline-First) للمرفقات المرتبطة بجميع كيانات النظام مع فحص البصمة الثنائية وتوقيع SHA-256، إضافة إلى قوالب الطباعة الفورية
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleQuickGeneratePrintDoc('VOUCHER')}
              className="px-3 py-2 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] text-xs font-semibold cursor-pointer"
            >
              معاينة قالب قسيمة Voucher
            </button>
            {irmRepository.hasPermission(
              ['PRINT_FINANCIAL_DOCS', 'MANAGE_FINANCE', 'APPROVE_FINANCE', 'VIEW_STATEMENTS'],
              snapshot
            ) && (
              <>
                <button
                  type="button"
                  onClick={() => handleQuickGeneratePrintDoc('INVOICE')}
                  className="px-3 py-2 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] text-xs font-semibold cursor-pointer"
                >
                  معاينة قالب فاتورة
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickGeneratePrintDoc('STATEMENT')}
                  className="px-3 py-2 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-[#E2E0D8] text-[#0F1D3A] text-xs font-semibold cursor-pointer"
                >
                  معاينة كشف حساب
                </button>
              </>
            )}
          </div>
        </div>

        {/* Documents & Templates Enterprise KPI Strip */}
        <div
          data-testid="documents-kpi-strip"
          className={`grid grid-cols-2 lg:grid-cols-4 ${density.gridGap}`}
        >
          <EnterpriseKpiCard
            label="إجمالي المرفقات النشطة (SHA-256)"
            value={activeAttachments.length}
            subtext={`مؤرشف: ${snapshot.attachments.length - activeAttachments.length}`}
            tone="navy"
          />
          <EnterpriseKpiCard
            label="قوالب المستندات الرسمية المعتمدة"
            value={snapshot.documentTemplates.length}
            subtext="تدعم العربية والإنجليزية والفرنسية"
            tone="gold"
          />
          <EnterpriseKpiCard
            label="مرفقات العقود والحجوزات"
            value={contractAndResAttachmentsCount}
            subtext="مرتبطة مباشرة بسجلات الإقامة"
            tone="emerald"
          />
          <EnterpriseKpiCard
            label="مرفقات الفواتير والسندات المالية"
            value={financeAttachmentsCount}
            subtext="مرتبطة بكشوف الحسابات والخزينة"
            tone="burgundy"
          />
        </div>

        <EntityAttachmentsPanel
          snapshot={snapshot}
          onJumpToEntity={handleJumpToAttachmentEntity}
        />
      </div>
    );
  }

  // ============================================================================
  // VIEW 4: NOTIFICATIONS — التنبيهات والإشعارات (Section 5)
  // ============================================================================
  if (mode === 'NOTIFICATIONS') {
    const scheduledNotifications = snapshot.notifications.filter(
      (n) => n.isScheduled || n.type === 'UPCOMING_CHECKIN'
    );
    const unreadCount = snapshot.notifications.filter((n) => !n.isRead).length;

    const severityRank: Record<string, number> = {
      CRITICAL: 0,
      WARNING: 1,
      INFO: 2,
    };

    const filteredNotifications = [...snapshot.notifications]
      .filter((n) => {
        if (notifFilter === 'SCHEDULED_CHECKIN') {
          return Boolean(n.isScheduled || n.type === 'UPCOMING_CHECKIN');
        }
        if (notifFilter === 'OPERATIONAL') {
          return !n.isScheduled;
        }
        if (notifFilter === 'UNREAD') {
          return !n.isRead;
        }
        return true;
      })
      .filter((n) => {
        if (notifSeverityFilter !== 'ALL' && n.severity !== notifSeverityFilter) return false;
        return true;
      })
      .sort((a, b) => (severityRank[a.severity] ?? 9) - (severityRank[b.severity] ?? 9));

    const criticalCount = snapshot.notifications.filter((n) => n.severity === 'CRITICAL').length;

    return (
      <div className="space-y-5" data-testid="notifications-module">
        {/* Header & Summary */}
        <div className={`bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8] flex flex-wrap items-center justify-between gap-4`}>
          <div>
            <div className="flex items-center gap-2">
              <BellRing className="w-5 h-5 text-[#6E1423]" />
              <h2 className="text-lg font-bold text-[#0F1D3A]">
                مركز الإشعارات والتنبيهات المجدولة (Scheduled & Operational Notifications)
              </h2>
            </div>
            <p className="text-xs text-slate-600 mt-1">
              مرتبة حسب الأولوية (الحرجة والمهمة أولاً) مع ربط مباشر بالسجل المتأثر وحفظ كامل لخدمة المراقبة الخلفية
            </p>
          </div>
          <div className="flex items-center gap-2.5 text-xs font-mono">
            <span className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-[#C9A84C] font-bold">
              مجدولة للدخول: {scheduledNotifications.length}
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 font-bold">
              غير مقروءة: {unreadCount}
            </span>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => irmRepository.markAllNotificationsRead()}
                className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-sans font-semibold cursor-pointer"
              >
                تحديد الكل كمقروء
              </button>
            )}
          </div>
        </div>

        {/* Notifications Enterprise KPI Strip */}
        <div
          data-testid="notifications-kpi-strip"
          className={`grid grid-cols-2 lg:grid-cols-4 ${density.gridGap}`}
        >
          <EnterpriseKpiCard
            label="تنبيهات حرجة وعاجلة (CRITICAL)"
            value={criticalCount}
            subtext="تتطلب إجراءً فورياً"
            tone="burgundy"
            onClick={() => setNotifSeverityFilter('CRITICAL')}
          />
          <EnterpriseKpiCard
            label="إشعارات غير مقروءة"
            value={unreadCount}
            subtext={`من أصل ${snapshot.notifications.length} إشعار`}
            tone="amber"
            onClick={() => setNotifFilter('UNREAD')}
          />
          <EnterpriseKpiCard
            label="تذكيرات الدخول المجدولة (Check-in)"
            value={scheduledNotifications.length}
            subtext={`نافذة التذكير: قبل ${schedLeadDays} أيام`}
            tone="navy"
            onClick={() => setNotifFilter('SCHEDULED_CHECKIN')}
          />
          <EnterpriseKpiCard
            label="محرك المراقبة الخلفية الآلي"
            value={monitorStatus.isRunning ? 'نشط (ACTIVE)' : 'متوقف (PAUSED)'}
            subtext={`الدورات المنفذة: ${monitorStatus.totalScansExecuted}`}
            tone="emerald"
          />
        </div>

        {/* Filter Tabs by Type & Priority */}
        <div className="bg-white p-4 rounded-xl border border-[#E2E0D8] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'ALL', label: `جميع الإشعارات (${snapshot.notifications.length})` },
                {
                  id: 'SCHEDULED_CHECKIN',
                  label: `التنبيهات المجدولة للدخول Check-in (${scheduledNotifications.length})`,
                },
                {
                  id: 'OPERATIONAL',
                  label: `تنبيهات العقود والمالية (${snapshot.notifications.length - scheduledNotifications.length})`,
                },
                { id: 'UNREAD', label: `غير المقروءة (${unreadCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setNotifFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                  notifFilter === tab.id
                    ? 'bg-[#0F1D3A] text-white'
                    : 'bg-[#FAF8F5] text-slate-700 border border-[#E2E0D8] hover:bg-slate-100'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500 font-semibold">الأولوية:</span>
            {(
              [
                { id: 'ALL', label: 'الكل' },
                { id: 'CRITICAL', label: 'حرجة CRITICAL' },
                { id: 'WARNING', label: 'تحذيرية WARNING' },
                { id: 'INFO', label: 'معلوماتية INFO' },
              ] as const
            ).map((sev) => (
              <button
                key={sev.id}
                type="button"
                onClick={() => setNotifSeverityFilter(sev.id)}
                className={`px-2.5 py-1 rounded-md font-semibold cursor-pointer ${
                  notifSeverityFilter === sev.id
                    ? 'bg-[#6E1423] text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {sev.label}
              </button>
            ))}
          </div>
        </div>

        {/* Notifications List (Critical & Important First) */}
        <div className="space-y-3">
          {filteredNotifications.map((n) => {
            const isSched = Boolean(n.isScheduled || n.type === 'UPCOMING_CHECKIN');
            return (
              <div
                key={n.id}
                data-testid={`notification-card-${n.id}`}
                className={`bg-white rounded-xl border ${density.listCardPadding} flex flex-wrap items-center justify-between gap-4 transition-colors ${
                  isSched ? 'border-[#C9A84C]/70 bg-[#FAF8F5]/60' : 'border-[#E2E0D8]'
                }`}
              >
                <div className="space-y-1.5 max-w-3xl">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        n.severity === 'CRITICAL'
                          ? 'bg-rose-100 text-rose-800'
                          : n.severity === 'WARNING'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {n.severity}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                      {n.type}
                    </span>
                    {isSched && (
                      <span className="px-2.5 py-0.5 rounded bg-[#0F1D3A] text-[#C9A84C] font-sans font-bold">
                        تذكير مجدول آلياً · Check-in
                      </span>
                    )}
                    {n.scheduledForDate && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[#0F1D3A] font-bold">
                        تاريخ الدخول: {formatDate(n.scheduledForDate)}
                      </span>
                    )}
                    {typeof n.daysUntilCheckIn === 'number' && (
                      <span className="text-[#6E1423] font-bold">
                        {n.daysUntilCheckIn === 0
                          ? 'يدخل اليوم'
                          : n.daysUntilCheckIn === 1
                            ? 'يدخل غداً'
                            : `متبقي ${n.daysUntilCheckIn} أيام`}
                      </span>
                    )}
                    <span className="text-slate-500">{formatDateTime(n.createdAt)}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-sans text-[11px] font-bold ${
                        n.isRead ? 'bg-slate-100 text-slate-500' : 'bg-amber-50 text-amber-900 border border-amber-200'
                      }`}
                    >
                      {n.isRead ? 'مقروء' : 'غير مقروء'}
                    </span>
                  </div>

                  <h3 className="text-sm font-bold text-[#0F1D3A]">{n.titleAr}</h3>
                  <p className="text-xs text-slate-600 leading-relaxed">{n.messageAr}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate(n.targetModule, n.targetEntityId)}
                    className="px-3.5 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white text-xs font-semibold cursor-pointer"
                  >
                    {isSched ? 'فتح الحجز المؤكد' : 'معالجة الآن'}
                  </button>
                  {isSched && (
                    <button
                      type="button"
                      onClick={() => onNavigate('OPERATIONS', n.targetEntityId)}
                      className="px-3 py-2 rounded-lg bg-[#6E1423] hover:bg-[#550f1b] text-white text-xs font-semibold cursor-pointer"
                    >
                      متابعة الدخول (Check-in)
                    </button>
                  )}
                  {!n.isRead && (
                    <button
                      type="button"
                      onClick={() => irmRepository.markNotificationRead(n.id)}
                      className="px-3 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium cursor-pointer"
                    >
                      تمت القراءة
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Secondary Info & Scheduled Check-in Engine Config in CollapsibleSection (Section 5) */}
        <CollapsibleSection
          title="محرك المراقبة الخلفية وتوليد تذكيرات الدخول الآلية (Background Check-in Monitor Engine)"
          summary={`الحالة: ${monitorStatus.isRunning ? 'تعمل تلقائياً (ACTIVE)' : 'متوقفة مؤقتاً (PAUSED)'} · الدورات المنفذة: ${monitorStatus.totalScansExecuted} · نافذة التذكير: قبل ${schedLeadDays} أيام`}
          badge="محرك التنبيهات"
          defaultOpen={false}
          testId="collapsible-notifications-engine"
        >
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#0D684E]" />
                <h3 className="text-sm font-bold text-[#0F1D3A]">
                  خدمة المراقبة الخلفية وتذكيرات الدخول (Background Check-in Monitor Service)
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono">
                <span className="text-slate-600">
                  حالة الخدمة الخلفية:{' '}
                  <strong className={monitorStatus.isRunning ? 'text-[#0D684E]' : 'text-[#6E1423]'}>
                    {monitorStatus.isRunning ? 'تعمل تلقائياً (ACTIVE)' : 'متوقفة مؤقتاً (PAUSED)'}
                  </strong>
                </span>
                <span className="text-slate-500">الدورات المنفذة: {monitorStatus.totalScansExecuted}</span>
                <span className="text-slate-500">
                  آخر فحص آلي:{' '}
                  {formatDateTime(
                    monitorStatus.lastCheckIso ??
                      snapshot.scheduledNotificationConfig?.lastEvaluatedAt ??
                      new Date().toISOString()
                  )}
                </span>
                <button
                  type="button"
                  onClick={handleToggleBackgroundMonitor}
                  className="px-2.5 py-1 rounded bg-[#FAF8F5] hover:bg-slate-100 border border-slate-300 text-[#0F1D3A] font-sans font-semibold cursor-pointer"
                >
                  {monitorStatus.isRunning ? 'إيقاف المراقبة الخلفية' : 'تفعيل المراقبة الخلفية'}
                </button>
              </div>
            </div>

            <form onSubmit={handleRunScheduledScan} className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  نافذة التذكير قبل تاريخ الدخول (Check-in)
                </label>
                <select
                  aria-label="نافذة التذكير قبل تاريخ الدخول"
                  value={schedLeadDays}
                  onChange={(e) => setSchedLeadDays(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-semibold"
                >
                  <option value={1}>قبل يوم واحد (24 ساعة)</option>
                  <option value={3}>قبل 3 أيام من الدخول</option>
                  <option value={7}>قبل 7 أيام من الدخول (افتراضي)</option>
                  <option value={14}>قبل 14 يوماً من الدخول</option>
                  <option value={30}>قبل 30 يوماً من الدخول</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  تاريخ الفحص المرجعي (Reference Date)
                </label>
                <input
                  type="date"
                  aria-label="تاريخ الفحص المرجعي"
                  value={schedRefDate}
                  onChange={(e) => setSchedRefDate(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-2">
                <button
                  type="submit"
                  data-testid="run-scheduled-scan-btn"
                  className="px-4 py-2.5 rounded-lg bg-[#0D684E] hover:bg-[#09503b] text-white font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>فحص وتوليد التنبيهات المجدولة الآن</span>
                </button>
                <span className="text-[11px] text-slate-500">
                  يفحص الحجوزات المؤكدة (CONFIRMED) فقط ويمنع تكرار التذكيرات.
                </span>
              </div>
            </form>

            {schedScanFeedback && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                {schedScanFeedback}
              </div>
            )}
          </div>
        </CollapsibleSection>
      </div>
    );
  }

  // ============================================================================
  // VIEW 5: SETTINGS — الإعدادات والهوية المهنية (Section 7)
  // ============================================================================
  if (mode === 'SETTINGS') {
    const activeTpl =
      snapshot.documentTemplates.find((t) => t.documentType === selectedDocType) ??
      snapshot.documentTemplates[0];

    const handleToggleVisibilityField = async (field: keyof DocumentFieldVisibility) => {
      const nextVis: DocumentFieldVisibility = {
        ...activeTpl.visibility,
        [field]: !activeTpl.visibility[field],
      };
      await irmRepository.updateDocumentTemplateVisibility(
        activeTpl.documentType,
        nextVis,
        activeTpl.customHeaderNote,
        activeTpl.customFooterNote
      );
      setSettingsMsg(`تم حفظ إعدادات ظهور الحقول لمستند (${activeTpl.titleAr}) بشكل مستقل.`);
    };

    const handleSaveProfile = async (e: React.FormEvent) => {
      e.preventDefault();
      await irmRepository.saveBusinessProfile(profileDraft);
      setSettingsMsg('تم حفظ الملف المهني والإعدادات التجارية بنجاح.');
    };

    const handlePinChange = async (e: React.FormEvent) => {
      e.preventDefault();
      const res = await irmRepository.updatePinFromSettings(currPin, nextPin);
      setSettingsMsg(res.messageAr);
      if (res.success) {
        setCurrPin('');
        setNextPin('');
      }
    };

    const handleGenerateOneTimeRecoveryKey = async () => {
      try {
        if (!recoveryReauthPin.trim()) {
          setSettingsMsg('يلزم إدخال الرقم السري الحالي لتأكيد الهوية قبل توليد أو استبدال مفتاح الاستعادة.');
          return;
        }
        const res = await irmRepository.generateOneTimeRecoveryKey(recoveryReauthPin.trim());
        setRecoveryReauthPin('');
        if (res.success) {
          setGeneratedRecoveryKey(res.recoveryKey ?? '');
        }
        setSettingsMsg(res.messageAr);
      } catch (err: any) {
        setSettingsMsg(err.message || 'تعذر توليد مفتاح الاستعادة.');
      }
    };

    void lastBackup;
    void setLastBackup;
    void backupBusy;
    void setBackupBusy;
    void driveEmailInput;
    void setOauthBusy;
    void setRestoreBusy;
    void googleDriveAuthService;

    const prodReservationsCount = snapshot.reservations.filter((r) => r.dataSource === 'PRODUCTION').length;
    const seedReservationsCount = snapshot.reservations.filter((r) => r.dataSource !== 'PRODUCTION').length;

    return (
      <div className="space-y-5" data-testid="settings-module">
        <div className={`bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8] flex flex-wrap items-center justify-between gap-4`}>
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A]">
              الملف المهني والإعدادات التجارية ومحرك النسخ الاحتياطي (Business Profile & Settings)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              مقسم إلى 4 مجموعات واضحة مع حفظ حالة النماذج عند التنقل بين التبويبات (State Preservation)
            </p>
          </div>
        </div>

        {/* Settings Overview Enterprise KPI Strip */}
        <div
          data-testid="settings-kpi-strip"
          className={`grid grid-cols-2 lg:grid-cols-4 ${density.gridGap}`}
        >
          <EnterpriseKpiCard
            label="الهوية المهنية المعتمدة"
            value={snapshot.businessProfile.tradeNameAr}
            subtext={snapshot.businessProfile.taxNumber ? `الرقم الضريبي: ${snapshot.businessProfile.taxNumber}` : 'ملف تجاري محلي'}
            tone="navy"
            onClick={() => setSettingsTab('IDENTITY_TEMPLATES')}
          />
          <EnterpriseKpiCard
            label="قوالب الطباعة المخصصة"
            value={`${snapshot.documentTemplates.length} قوالب`}
            subtext={`القالب النشط: ${activeTpl.titleAr}`}
            tone="gold"
            onClick={() => setSettingsTab('IDENTITY_TEMPLATES')}
          />
          <EnterpriseKpiCard
            label="حماية الدخول ومفتاح الطوارئ"
            value={irmRepository.hasConfiguredRecoveryKey() ? 'مُفعّل (PBKDF2)' : 'PIN فقط'}
            subtext="تشفير محلي Salted SHA-256"
            tone="emerald"
            onClick={() => setSettingsTab('SECURITY')}
          />
          <EnterpriseKpiCard
            label="بيئة التشغيل والبيانات"
            value={`${prodReservationsCount} حقيقي`}
            subtext={`بيانات نموذجية (Seed): ${seedReservationsCount}`}
            tone="burgundy"
            onClick={() => setSettingsTab('DATA_ENVIRONMENT')}
          />
        </div>

        {/* 4 Clear Settings Groups Switcher (Section 7: A, B, C, D) */}
        <div className="flex flex-wrap items-center gap-2 p-1.5 bg-[#F1EFEA] rounded-xl border border-[#E2E0D8]">
          {(
            [
              { id: 'IDENTITY_TEMPLATES', label: 'A. الهوية المهنية وقوالب الطباعة' },
              { id: 'BACKUP_RESTORE', label: 'B. النسخ الاحتياطي والاستعادة (Local & Google Drive)' },
              { id: 'SECURITY', label: 'C. الأمان وحماية الدخول (PIN)' },
              { id: 'DATA_ENVIRONMENT', label: 'D. إدارة البيانات والبيئة التشغيلية' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`settings-tab-${t.id}`}
              onClick={() => setSettingsTab(t.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                settingsTab === t.id ? 'bg-[#0F1D3A] text-white' : 'text-slate-700 hover:bg-white/60'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {settingsMsg && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-900">
            {settingsMsg}
          </div>
        )}

        {/* GROUP A: الهوية والتخصيص (Kept mounted via hidden class for State Preservation) */}
        <div
          data-testid="settings-panel-IDENTITY_TEMPLATES"
          className={settingsTab === 'IDENTITY_TEMPLATES' ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start' : 'hidden'}
        >
          {/* Business Identity Form */}
          <form
            onSubmit={handleSaveProfile}
            className="lg:col-span-6 bg-white rounded-xl border border-[#E2E0D8] p-6 space-y-4 text-xs"
          >
            <h3 className="text-sm font-bold text-[#0F1D3A] border-b border-[#E2E0D8] pb-2.5">
              1. البيانات التجارية والمهنية الأساسية
            </h3>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الاسم التجاري (بالعربية)</label>
              <input
                type="text"
                data-testid="settings-trade-name-input"
                value={profileDraft.tradeNameAr ?? ''}
                onChange={(e) => setProfileDraft({ ...profileDraft, tradeNameAr: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الاسم الشخصي أو المهني</label>
              <input
                type="text"
                value={profileDraft.professionalName ?? ''}
                onChange={(e) => setProfileDraft({ ...profileDraft, professionalName: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">رقم الهاتف الرسمي</label>
                <input
                  type="text"
                  value={profileDraft.phone ?? ''}
                  onChange={(e) => setProfileDraft({ ...profileDraft, phone: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني</label>
                <input
                  type="email"
                  value={profileDraft.email ?? ''}
                  onChange={(e) => setProfileDraft({ ...profileDraft, email: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الرقم الضريبي / التعريفي</label>
                <input
                  type="text"
                  value={profileDraft.taxNumber ?? ''}
                  onChange={(e) => setProfileDraft({ ...profileDraft, taxNumber: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الموقع الإلكتروني</label>
                <input
                  type="text"
                  value={profileDraft.website ?? ''}
                  onChange={(e) => setProfileDraft({ ...profileDraft, website: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العنوان الكامل</label>
              <input
                type="text"
                value={profileDraft.address ?? ''}
                onChange={(e) => setProfileDraft({ ...profileDraft, address: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">نص التوقيع والختم المعتمد</label>
              <input
                type="text"
                value={profileDraft.stampSignatureText ?? ''}
                onChange={(e) => setProfileDraft({ ...profileDraft, stampSignatureText: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-lg bg-[#0F1D3A] text-white font-semibold cursor-pointer"
            >
              حفظ بيانات الهوية المهنية
            </button>
          </form>

          {/* Per-Document Visibility Matrix */}
          <div className="lg:col-span-6 bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
            <h3 className="text-sm font-bold text-[#0F1D3A] border-b border-slate-200 pb-2.5">
              2. التحكم المستقل في ظهور البيانات حسب نوع المستند (Section 4, Rule 6)
            </h3>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">اختر المستند لتخصيص الحقول الظاهرة فيه:</label>
              <select
                value={selectedDocType}
                onChange={(e) => setSelectedDocType(e.target.value as DocumentType)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-[#FAF8F5] font-bold text-[#0F1D3A]"
              >
                {snapshot.documentTemplates.map((t) => (
                  <option key={t.id} value={t.documentType}>
                    {t.titleAr}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-1">
              {(
                [
                  { key: 'showLogo', label: 'إظهار شعار IRM' },
                  { key: 'showBrandHeaderBanner', label: 'إظهار خلفية الترويسة الأيقونية' },
                  { key: 'showTradeName', label: 'إظهار الاسم التجاري' },
                  { key: 'showPersonalName', label: 'إظهار الاسم الشخصي/المهني' },
                  { key: 'showAddress', label: 'إظهار العنوان' },
                  { key: 'showPhone', label: 'إظهار رقم الهاتف' },
                  { key: 'showEmail', label: 'إظهار البريد الإلكتروني' },
                  { key: 'showWebsite', label: 'إظهار الموقع الإلكتروني' },
                  { key: 'showTaxNumber', label: 'إظهار الرقم الضريبي' },
                  { key: 'showStampAndSignature', label: 'إظهار التوقيع والختم' },
                  { key: 'showFooterNotes', label: 'إظهار ملاحظات التذييل' },
                ] as Array<{ key: keyof DocumentFieldVisibility; label: string }>
              ).map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-2 p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={activeTpl.visibility[item.key]}
                    onChange={() => handleToggleVisibilityField(item.key)}
                  />
                  <span className="font-medium text-[#0F1D3A]">{item.label}</span>
                </label>
              ))}
            </div>
          </div>
        </div>

        {/* GROUP B: النسخ الاحتياطي والاستعادة الموحد (.irmbak Local & Google Drive) */}
        <div
          data-testid="settings-panel-BACKUP_RESTORE"
          className={settingsTab === 'BACKUP_RESTORE' ? 'space-y-6' : 'hidden'}
        >
          <BackupSettingsSection />
        </div>

        {/* GROUP C: الأمان (Kept mounted via hidden class) */}
        <div
          data-testid="settings-panel-SECURITY"
          className={settingsTab === 'SECURITY' ? 'space-y-6' : 'hidden'}
        >
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5 text-xs max-w-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <div className="font-bold text-sm text-[#0F1D3A] flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#6E1423]" />
                <span>إعدادات رمز الدخول الأمني (PIN) وحماية الوصول المحلي</span>
              </div>
              <span className="font-mono text-[11px] text-[#0D684E] font-bold">PBKDF2-HMAC-SHA256 / Salted</span>
            </div>

            <form onSubmit={handlePinChange} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الرقم السري الحالي</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder="الرقم السري الحالي"
                    value={currPin}
                    onChange={(e) => setCurrPin(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0F1D3A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">الرقم السري الجديد (4-8 أرقام)</label>
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder="الرقم السري الجديد (4-8 أرقام)"
                    value={nextPin}
                    onChange={(e) => setNextPin(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0F1D3A] focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end pt-1">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-[#0F1D3A] hover:bg-slate-800 text-white font-semibold text-xs transition cursor-pointer shadow"
                >
                  تحديث الرقم السري PIN
                </button>
              </div>
            </form>

            {/* One-Time Unique Recovery Key Generator */}
            <div className="pt-4 border-t border-slate-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="font-bold text-[#0F1D3A]">مفتاح الاستعادة الفريد للطوارئ (One-Time Recovery Key)</h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    يُستخدم لإعادة تعيين الرقم السري عند نسيانه دون الحاجة إلى اتصال بالإنترنت. يتم تخزين بصمته المشفرة (PBKDF2) فقط.
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold ${
                    irmRepository.hasConfiguredRecoveryKey()
                      ? 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                      : 'bg-amber-50 text-amber-800 border border-amber-200'
                  }`}
                >
                  {irmRepository.hasConfiguredRecoveryKey() ? 'مفتاح استعادة مُفعّل' : 'لم يتم توليد مفتاح بعد'}
                </span>
              </div>

              <div className="flex flex-wrap items-end gap-2.5">
                <div className="flex-1 min-w-[200px]">
                  <label className="block font-semibold text-slate-700 mb-1">
                    إعادة تأكيد الرقم السري الحالي (PIN)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="off"
                    placeholder="أدخل الرقم السري الحالي للتأكيد..."
                    value={recoveryReauthPin}
                    onChange={(e) => setRecoveryReauthPin(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm focus:border-[#0F1D3A] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  data-testid="generate-recovery-key-btn"
                  onClick={handleGenerateOneTimeRecoveryKey}
                  className="px-4 py-2 rounded-xl bg-[#6E1423] hover:bg-rose-900 text-white font-bold text-xs transition cursor-pointer"
                >
                  {irmRepository.hasConfiguredRecoveryKey()
                    ? 'توليد مفتاح استعادة جديد (يلغي المفتاح السابق)'
                    : 'توليد مفتاح استعادة فريد لمرة واحدة'}
                </button>
              </div>

              {generatedRecoveryKey && (
                <div
                  data-testid="generated-recovery-key-box"
                  className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-2"
                >
                  <div className="font-bold text-amber-950 text-xs">
                    ⚠️ احفظ مفتاح الاستعادة الفريد الآن في مكان آمن (لن يُعرض مرة أخرى بعد إغلاق هذه الرسالة):
                  </div>
                  <div className="p-2.5 rounded-lg bg-white border border-amber-300 font-mono text-sm font-bold text-[#6E1423] select-all text-center tracking-wider">
                    {generatedRecoveryKey}
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => setGeneratedRecoveryKey(null)}
                      className="px-3 py-1 rounded-lg bg-amber-900 text-white text-[11px] font-semibold cursor-pointer"
                    >
                      لقد قمت بحفظ المفتاح — إخفاء الآن
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* GROUP D: إدارة البيانات والبيئة (Kept mounted via hidden class, with protected confirmation gate) */}
        <div
          data-testid="settings-panel-DATA_ENVIRONMENT"
          className={settingsTab === 'DATA_ENVIRONMENT' ? 'space-y-6' : 'hidden'}
        >
          <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
              <h3 className="text-sm font-bold text-[#0F1D3A] flex items-center gap-2">
                <Database className="w-4 h-4 text-[#0D684E]" />
                <span>التمييز بين بيانات الإعداد والبيانات الحقيقية (Seed vs Live Production)</span>
              </h3>
              <span className="font-mono text-[11px] text-slate-500 font-semibold">Order 06 Verified</span>
            </div>
            <p className="text-slate-600">
              يفصل النظام تماماً بين البيانات الأولية النموذجية (Seed) المستخدمة للتدريب والاطلاع، وبين البيانات التشغيلية الحقيقية (Production) التي يتم إدخالها واعتمادها أثناء العمل الفعلي.
            </p>

            {/* Counts Breakdown Matrix */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {[
                {
                  label: 'الفنادق',
                  prod: snapshot.hotels.filter((h) => h.dataSource === 'PRODUCTION').length,
                  seed: snapshot.hotels.filter((h) => h.dataSource !== 'PRODUCTION').length,
                },
                {
                  label: 'الموردون',
                  prod: snapshot.suppliers.filter((s) => s.dataSource === 'PRODUCTION').length,
                  seed: snapshot.suppliers.filter((s) => s.dataSource !== 'PRODUCTION').length,
                },
                {
                  label: 'العقود',
                  prod: snapshot.contracts.filter((c) => c.dataSource === 'PRODUCTION').length,
                  seed: snapshot.contracts.filter((c) => c.dataSource !== 'PRODUCTION').length,
                },
                {
                  label: 'العملاء',
                  prod: snapshot.customers.filter((c) => c.dataSource === 'PRODUCTION').length,
                  seed: snapshot.customers.filter((c) => c.dataSource !== 'PRODUCTION').length,
                },
                {
                  label: 'حجوزات العملاء',
                  prod: snapshot.reservations.filter((r) => r.dataSource === 'PRODUCTION').length,
                  seed: snapshot.reservations.filter((r) => r.dataSource !== 'PRODUCTION').length,
                },
                {
                  label: 'محاولات التوريد',
                  prod: snapshot.supplierRequests.filter((r) => r.dataSource === 'PRODUCTION').length,
                  seed: snapshot.supplierRequests.filter((r) => r.dataSource !== 'PRODUCTION').length,
                },
              ].map((item, idx) => (
                <div key={idx} className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200">
                  <div className="font-bold text-[#0F1D3A] text-xs">{item.label}</div>
                  <div className="flex items-center gap-2 mt-1 text-[11px]">
                    <span className="font-bold text-[#0D684E]">{item.prod} حقيقي</span>
                    <span className="text-slate-400">|</span>
                    <span className="text-amber-700 font-medium">{item.seed} أولي</span>
                  </div>
                </div>
              ))}
            </div>

            {/* Production Switch Actions Protected by In-App Confirmation Gate */}
            <div className="pt-3 border-t border-slate-200 space-y-3">
              {!confirmSeedResetType ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setConfirmSeedResetType('CLEAR_SEED_KEEP_PROD')}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#C9A84C]" />
                    <span>بدء التشغيل الحقيقي (تفريغ البيانات النموذجية والاحتفاظ بالبيانات المدخلة الحقيقية فقط)</span>
                  </button>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-amber-50 border border-amber-300 space-y-3">
                  <div className="font-bold text-amber-950">
                    تأكيد أمني: هل أنت متأكد من حذف البيانات النموذجية الأولية والإبقاء على السجلات الحقيقية فقط؟
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await irmRepository.clearSeedDataKeepProduction();
                        setSettingsMsg(res.messageAr);
                        setConfirmSeedResetType(null);
                      }}
                      className="px-4 py-2 rounded-lg bg-[#6E1423] text-white font-bold cursor-pointer"
                    >
                      نعم، تأكيد التنفيذ
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSeedResetType(null)}
                      className="px-4 py-2 rounded-lg bg-white border border-slate-300 text-slate-700 font-semibold cursor-pointer"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // VIEW 6: AUDIT & USERS — إدارة المستخدمين والصلاحيات والجلسات وسجل التدقيق (COMMAND 42)
  // ============================================================================
  return (
    <div data-testid="audit-users-module">
      <UserAndRoleManagementPanel
        snapshot={snapshot}
        onSessionInvalidated={onSessionInvalidated}
      />
    </div>
  );
};
