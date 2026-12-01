import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  Copy,
  Edit3,
  FilePlus2,
  Link2,
  MessageCircle,
  Plus,
  Search,
  Power,
  ArrowUpRight,
  Wallet,
  X,
  LayoutGrid,
  Table as TableIcon,
  Eye,
  Repeat2,
} from 'lucide-react';
import type {
  CurrencyCode,
  Customer,
  CustomerType,
  DualRolePartnerRelationship,
  Hotel,
  NavigationModuleId,
  PartnerDuplicateCandidate,
  Supplier,
} from '../types/irm';
import { IrmDatabaseSnapshot } from '../repositories/seedData';
import { irmRepository } from '../repositories/irmRepository';
import {
  buildPartyStatementByCurrency,
  calculateCustomerCreditExposureForCurrencyPure,
  calculateCustomerCreditSummaryPure,
  compareHotelSupplierContractsPure,
  getCreditStatusLabelAr,
} from '../services/irmEngine';
import { formatDate, formatMoney, getCurrentLocalIsoDate } from '../utils/formatDate';
import {
  buildPaymentReminderText,
  buildWhatsAppHref,
  copyTextWithFeedback,
  EnterpriseFilterBar,
  EnterpriseKpiCard,
  toastBus,
  useUiDensity,
  ContextualSideDrawer,
  EmptyState,
  UnifiedModal,
} from '../utils/irmUiHelpers';
import type { QuickAction } from '../App';
import { EntityAttachmentsPanel } from './EntityAttachmentsPanel';
import type { TableColumnSchema } from '../services/personalizedWorkspaceService';
import {
  EnterpriseWorkspaceToolbar,
  usePersonalizedTableWorkspace,
  type SystemViewPreset,
} from './EnterpriseWorkspaceToolbar';

const HOTELS_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'codeStars', labelAr: 'الكود / النجوم', required: true, defaultVisible: true, defaultWidthPx: 140 },
  { id: 'hotelName', labelAr: 'اسم الفندق', required: true, defaultVisible: true, defaultWidthPx: 220 },
  { id: 'cityDistrict', labelAr: 'المدينة / المنطقة', defaultVisible: true, defaultWidthPx: 180 },
  { id: 'roomTypes', labelAr: 'فئات الغرف', defaultVisible: true, defaultWidthPx: 120 },
  { id: 'contractsBookings', labelAr: 'العقود / الحجوزات', defaultVisible: false, defaultWidthPx: 150 },
  { id: 'status', labelAr: 'الحالة', required: true, defaultVisible: true, defaultWidthPx: 110 },
  { id: 'actions', labelAr: 'إجراءات سريعة', required: true, defaultVisible: true, defaultWidthPx: 210 },
];

const SUPPLIERS_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'codeCurrency', labelAr: 'الكود / العملة', required: true, defaultVisible: true, defaultWidthPx: 145 },
  { id: 'supplierName', labelAr: 'المورد الفندقي', required: true, defaultVisible: true, defaultWidthPx: 230 },
  { id: 'contactPhone', labelAr: 'المسؤول / الهاتف', defaultVisible: true, defaultWidthPx: 180 },
  { id: 'totalSupply', labelAr: 'إجمالي التوريد', defaultVisible: false, defaultWidthPx: 150 },
  { id: 'totalPaid', labelAr: 'المدفوع للمورد', defaultVisible: false, defaultWidthPx: 150 },
  { id: 'payableBalance', labelAr: 'الرصيد المستحق', required: true, defaultVisible: true, defaultWidthPx: 165 },
  { id: 'actions', labelAr: 'إجراءات سريعة', required: true, defaultVisible: true, defaultWidthPx: 240 },
];

const CUSTOMERS_TABLE_SCHEMA: TableColumnSchema[] = [
  { id: 'codeType', labelAr: 'الكود / النوع', required: true, defaultVisible: true, defaultWidthPx: 155 },
  { id: 'customerName', labelAr: 'العميل / الوكالة', required: true, defaultVisible: true, defaultWidthPx: 220 },
  { id: 'cityPhone', labelAr: 'المدينة / الهاتف', defaultVisible: true, defaultWidthPx: 175 },
  { id: 'totalBookingsValue', labelAr: 'قيمة الحجوزات', defaultVisible: false, defaultWidthPx: 150 },
  { id: 'totalCollected', labelAr: 'المحصّل', defaultVisible: false, defaultWidthPx: 150 },
  { id: 'receivableBalance', labelAr: 'الرصيد المدين', required: true, defaultVisible: true, defaultWidthPx: 160 },
  { id: 'creditExposure', labelAr: 'الائتمان / المتاح', required: true, defaultVisible: true, defaultWidthPx: 195 },
  { id: 'actions', labelAr: 'إجراءات سريعة', required: true, defaultVisible: true, defaultWidthPx: 250 },
];

const HOTELS_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كافة الفنادق', filters: { preset: 'ALL' } },
  { id: 'ACTIVE_ONLY', nameAr: 'الفنادق النشطة', filters: { preset: 'ACTIVE_ONLY' } },
  { id: 'WITH_CONTRACTS', nameAr: 'مرتبطة بعقود', filters: { preset: 'WITH_CONTRACTS' } },
];

const SUPPLIERS_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كافة الموردين', filters: { preset: 'ALL' } },
  { id: 'DUAL_ROLE', nameAr: 'شركاء مزدوجو الدور', filters: { preset: 'DUAL_ROLE' } },
  { id: 'PAYABLE_BALANCES', nameAr: 'أرصدة مستحقة للموردين', filters: { preset: 'PAYABLE_BALANCES' } },
  { id: 'SAR_SUPPLIERS', nameAr: 'موردون بالريال (SAR)', filters: { preset: 'SAR_SUPPLIERS' } },
  { id: 'MAD_SUPPLIERS', nameAr: 'موردون بالدرهم (MAD)', filters: { preset: 'MAD_SUPPLIERS' } },
];

const CUSTOMERS_PRESETS: SystemViewPreset[] = [
  { id: 'ALL', nameAr: 'كافة العملاء والوكالات', filters: { preset: 'ALL' } },
  { id: 'INDIVIDUALS', nameAr: 'العملاء الأفراد', filters: { preset: 'INDIVIDUALS' } },
  { id: 'AGENCIES', nameAr: 'وكالات الأسفار', filters: { preset: 'AGENCIES' } },
  { id: 'DUAL_ROLE', nameAr: 'شركاء مزدوجو الدور', filters: { preset: 'DUAL_ROLE' } },
  { id: 'CREDIT_EXPOSURE', nameAr: 'التعرض الائتماني والأرصدة المدينة', filters: { preset: 'CREDIT_EXPOSURE' } },
];

interface HotelsSuppliersCustomersViewProps {
  mode: 'HOTELS' | 'SUPPLIERS' | 'CUSTOMERS';
  snapshot: IrmDatabaseSnapshot;
  selectedEntityId?: string | null;
  onClearSelection?: () => void;
  onNavigate: (module: NavigationModuleId, entityId?: string) => void;
  onQuickAction?: (action: QuickAction) => void;
}

type EntityListViewMode = 'CARDS' | 'SMART_TABLE';
type HotelDrawerTabId = 'BASIC' | 'CONTRACTS' | 'BOOKINGS' | 'HISTORY' | 'ATTACHMENTS';
type SupplierDrawerTabId = 'BASIC' | 'CONTRACTS' | 'BOOKINGS' | 'FINANCE' | 'HISTORY' | 'ATTACHMENTS';
type CustomerDrawerTabId = 'BASIC' | 'BOOKINGS' | 'STATEMENT' | 'PAYMENTS' | 'HISTORY' | 'ATTACHMENTS';

export const HotelsSuppliersCustomersView: React.FC<HotelsSuppliersCustomersViewProps> = ({
  mode,
  snapshot,
  selectedEntityId,
  onClearSelection,
  onNavigate,
  onQuickAction,
}) => {
  const { tokens: density, mode: densityMode, setMode: setDensityMode } = useUiDensity();

  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<EntityListViewMode>('SMART_TABLE');
  const [hotelPresetFilter, setHotelPresetFilter] = useState<string>('ALL');
  const [supplierPresetFilter, setSupplierPresetFilter] = useState<string>('ALL');
  const [customerPresetFilter, setCustomerPresetFilter] = useState<string>('ALL');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // Contextual Side Drawer States (Hotels / Suppliers / Customers)
  const [inspectedHotelId, setInspectedHotelId] = useState<string | null>(null);
  const [hotelDrawerOpen, setHotelDrawerOpen] = useState<boolean>(false);
  const [hotelDrawerTab, setHotelDrawerTab] = useState<HotelDrawerTabId>('BASIC');
  const [hotelNoteDraft, setHotelNoteDraft] = useState<string>('');
  const [hotelSupplierLinkError, setHotelSupplierLinkError] = useState<string | null>(null);

  const [inspectedSupplierId, setInspectedSupplierId] = useState<string | null>(null);
  const [supplierDrawerOpen, setSupplierDrawerOpen] = useState<boolean>(false);
  const [supplierDrawerTab, setSupplierDrawerTab] = useState<SupplierDrawerTabId>('BASIC');
  const [supplierNoteDraft, setSupplierNoteDraft] = useState<string>('');

  const [inspectedCustomerId, setInspectedCustomerId] = useState<string | null>(null);
  const [customerDrawerOpen, setCustomerDrawerOpen] = useState<boolean>(false);
  const [customerDrawerTab, setCustomerDrawerTab] = useState<CustomerDrawerTabId>('BASIC');
  const [customerNoteDraft, setCustomerNoteDraft] = useState<string>('');

  // Add Hotel Form State
  const [hotelNameAr, setHotelNameAr] = useState('');
  const [hotelNameEn, setHotelNameEn] = useState('');
  const [hotelCity, setHotelCity] = useState('مكة المكرمة');
  const [hotelCountry, setHotelCountry] = useState('المملكة العربية السعودية');
  const [hotelStars, setHotelStars] = useState(5);
  const [hotelPhone, setHotelPhone] = useState('+966 12 ');

  // Add Supplier Form State (No fabricated defaults — explicit independent country & optional email)
  const [supTradeName, setSupTradeName] = useState('');
  const [supLegalName, setSupLegalName] = useState('');
  const [supPerson, setSupPerson] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supEmail, setSupEmail] = useState('');
  const [supCountry, setSupCountry] = useState('المملكة العربية السعودية');
  const [supCity, setSupCity] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supRegistrationNumber, setSupRegistrationNumber] = useState('');
  const [supTaxId, setSupTaxId] = useState('');
  const [supWebsite, setSupWebsite] = useState('');
  const [supCurrency, setSupCurrency] = useState<CurrencyCode>('SAR');
  const [supPaymentTerms, setSupPaymentTerms] = useState('دفعة 50% عند التوقيع والباقي قبل الدخول');
  const [supIsSubmitting, setSupIsSubmitting] = useState(false);

  // RBAC permissions (COMMAND 42 + COMMAND 43 granular partner permissions)
  const canApproveCredit = irmRepository.hasPermission([
    'APPROVE_CREDIT_OVERRIDE',
    'APPROVE_FINANCE',
    'MANAGE_SETTINGS',
  ]);
  const canViewSuppliers = irmRepository.hasPermission(['SUPPLIERS_VIEW']);
  const canCreateSuppliers = irmRepository.hasPermission(['SUPPLIERS_CREATE']);
  const canEditSuppliers = irmRepository.hasPermission(['SUPPLIERS_EDIT']);
  const canViewCustomers = irmRepository.hasPermission(['CUSTOMERS_VIEW']);
  const canCreateCustomers = irmRepository.hasPermission(['CUSTOMERS_CREATE']);
  const canEditCustomers = irmRepository.hasPermission(['CUSTOMERS_EDIT']);
  const canManagePartnerLinks = irmRepository.hasPermission(['PARTNER_RELATIONSHIPS_MANAGE']);
  const canCreateDualRoleFromCustomer =
    canCreateCustomers && canCreateSuppliers && canManagePartnerLinks;
  const canActivateSupplierRole =
    canEditCustomers && canCreateSuppliers && canManagePartnerLinks;
  const canEditLinkedSharedIdentity =
    canEditCustomers && canEditSuppliers && canManagePartnerLinks;

  // Add Customer Form State (No fabricated defaults — explicit independent country & optional email/doc)
  const [custType, setCustType] = useState<CustomerType>('TRAVEL_AGENCY');
  const [custName, setCustName] = useState('');
  const [custLegalName, setCustLegalName] = useState('');
  const [custContactPerson, setCustContactPerson] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [custEmail, setCustEmail] = useState('');
  const [custCountry, setCustCountry] = useState('المملكة المغربية');
  const [custCity, setCustCity] = useState('');
  const [custAddress, setCustAddress] = useState('');
  const [custRegistrationNumber, setCustRegistrationNumber] = useState('');
  const [custTaxId, setCustTaxId] = useState('');
  const [custWebsite, setCustWebsite] = useState('');
  const [custIdDocumentNumber, setCustIdDocumentNumber] = useState('');
  const [custPaymentTerms, setCustPaymentTerms] = useState('سداد عند التأكيد');
  const [custCurrency, setCustCurrency] = useState<CurrencyCode>('SAR');
  const [custCreditLimit, setCustCreditLimit] = useState<string>('0');
  const [custAlsoSupplier, setCustAlsoSupplier] = useState<boolean>(false);
  const [custSupplierCurrency, setCustSupplierCurrency] = useState<CurrencyCode>('SAR');
  const [custSupplierPaymentTerms, setCustSupplierPaymentTerms] = useState<string>(
    'دفعة 50% عند التوقيع والباقي قبل الدخول'
  );
  const [custSubmissionKey, setCustSubmissionKey] = useState<string>('');
  const [custDuplicateCandidates, setCustDuplicateCandidates] = useState<PartnerDuplicateCandidate[]>([]);
  const [custSelectedDuplicateSupplierId, setCustSelectedDuplicateSupplierId] = useState<string>('');
  const [custIsSubmitting, setCustIsSubmitting] = useState<boolean>(false);

  // Activate Supplier Role / Link Existing Supplier Modal State (for existing unlinked TRAVEL_AGENCY)
  const [activateTargetCustomer, setActivateTargetCustomer] = useState<Customer | null>(null);
  const [activateMode, setActivateMode] = useState<'CREATE_NEW' | 'LINK_EXISTING'>('CREATE_NEW');
  const [activateSupplierCurrency, setActivateSupplierCurrency] = useState<CurrencyCode>('SAR');
  const [activateSupplierPaymentTerms, setActivateSupplierPaymentTerms] = useState<string>(
    'دفعة 50% عند التوقيع والباقي قبل الدخول'
  );
  const [activateCandidates, setActivateCandidates] = useState<PartnerDuplicateCandidate[]>([]);
  const [activateSelectedSupplierId, setActivateSelectedSupplierId] = useState<string>('');
  const [activateExplicitConfirm, setActivateExplicitConfirm] = useState<boolean>(false);
  const [activateError, setActivateError] = useState<string | null>(null);
  const [activateBusy, setActivateBusy] = useState<boolean>(false);
  const [activateIdempotencyKey, setActivateIdempotencyKey] = useState<string>('');

  const [dataSourceFilter, setDataSourceFilter] = useState<'ALL' | 'PRODUCTION' | 'SEED'>('ALL');
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'SINGLE_ROLE' | 'DUAL_ROLE'>('ALL');

  useEffect(() => {
    setRoleFilter('ALL');
  }, [mode]);

  // Command 28: Audited Credit Limit Update & Override Approval Review in Customer Drawer
  const [limitCurrency, setLimitCurrency] = useState<CurrencyCode>('SAR');
  const [limitDraft, setLimitDraft] = useState<string>('0');
  const [limitReason, setLimitReason] = useState<string>('');
  const [limitFeedback, setLimitFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [overrideFeedback, setOverrideFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const relationshipById = useMemo(() => {
    const map = new Map<string, DualRolePartnerRelationship>();
    for (const rel of snapshot.partnerRelationships ?? []) {
      map.set(rel.id, rel);
    }
    return map;
  }, [snapshot.partnerRelationships]);

  const isSupplierLinkedToCustomer = (sup: Supplier): boolean =>
    Boolean(
      canViewCustomers &&
        sup.linkedCustomerId &&
        snapshot.customers.some((c) => c.id === sup.linkedCustomerId)
    );

  const isCustomerLinkedToSupplier = (cust: Customer): boolean =>
    Boolean(
      canViewSuppliers &&
        cust.linkedSupplierId &&
        snapshot.suppliers.some((s) => s.id === cust.linkedSupplierId)
    );

  const getRelationshipStatusLabelAr = (status?: DualRolePartnerRelationship['status']): string => {
    if (status === 'CUSTOMER_ARCHIVED') return 'دور العميل مؤرشف · المورد نشط';
    if (status === 'SUPPLIER_ARCHIVED') return 'دور المورد مؤرشف · العميل نشط';
    if (status === 'BOTH_ARCHIVED') return 'كلا الدورين مؤرشف';
    return 'نشط في الدورين';
  };

  const activeAuthUser = irmRepository.getActiveUser();
  const currentUserId = activeAuthUser?.id || 'USR-SUPER-ADMIN';
  const allowedPermissions = useMemo(() => {
    const perms: string[] = [];
    if (irmRepository.hasPermission(['FINANCE_VIEW'])) perms.push('FINANCE_VIEW');
    if (irmRepository.hasPermission(['CUSTOMERS_VIEW'])) perms.push('CUSTOMERS_VIEW');
    if (irmRepository.hasPermission(['SUPPLIERS_VIEW'])) perms.push('SUPPLIERS_VIEW');
    return perms;
  }, [snapshot]);

  const hotelsWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'hotels_table',
    module: 'HOTELS',
    schema: HOTELS_TABLE_SCHEMA,
    allowedPermissions,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: HOTELS_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
      if (view.viewMode) setViewMode(view.viewMode);
      if (view.densityMode) setDensityMode(view.densityMode);
      const p = view.filters?.preset;
      if (typeof p === 'string') setHotelPresetFilter(p);
    },
  });

  const suppliersWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'suppliers_table',
    module: 'SUPPLIERS',
    schema: SUPPLIERS_TABLE_SCHEMA,
    allowedPermissions,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: SUPPLIERS_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
      if (view.viewMode) setViewMode(view.viewMode);
      if (view.densityMode) setDensityMode(view.densityMode);
      const p = view.filters?.preset;
      if (typeof p === 'string') {
        setSupplierPresetFilter(p);
        if (p === 'DUAL_ROLE') setRoleFilter('DUAL_ROLE');
        else if (p === 'ALL') setRoleFilter('ALL');
      }
    },
  });

  const customersWorkspace = usePersonalizedTableWorkspace({
    userId: currentUserId,
    tableId: 'customers_table',
    module: 'CUSTOMERS',
    schema: CUSTOMERS_TABLE_SCHEMA,
    allowedPermissions,
    defaultViewMode: 'SMART_TABLE',
    systemPresets: CUSTOMERS_PRESETS,
    onApplySavedViewState: (view) => {
      if (typeof view.searchQuery === 'string') setSearchQuery(view.searchQuery);
      if (view.viewMode) setViewMode(view.viewMode);
      if (view.densityMode) setDensityMode(view.densityMode);
      const p = view.filters?.preset;
      if (typeof p === 'string') {
        setCustomerPresetFilter(p);
        if (p === 'DUAL_ROLE') setRoleFilter('DUAL_ROLE');
        else if (p === 'ALL') setRoleFilter('ALL');
      }
    },
  });

  const filteredHotels = useMemo(() => {
    const list = snapshot.hotels.filter((h) => {
      if (dataSourceFilter !== 'ALL' && (h.dataSource || 'SEED') !== dataSourceFilter) return false;
      if (hotelPresetFilter === 'ACTIVE_ONLY' && !h.isActive) return false;
      if (
        hotelPresetFilter === 'WITH_CONTRACTS' &&
        !snapshot.contracts.some((c) => c.hotelId === h.id)
      ) {
        return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        h.nameAr.toLowerCase().includes(q) ||
        h.nameEn.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        h.phone.toLowerCase().includes(q)
      );
    });
    if (selectedEntityId) {
      return [...list].sort((a, b) => (a.id === selectedEntityId ? -1 : b.id === selectedEntityId ? 1 : 0));
    }
    return list;
  }, [snapshot.hotels, snapshot.contracts, hotelPresetFilter, searchQuery, dataSourceFilter, selectedEntityId]);

  const filteredSuppliers = useMemo(() => {
    const list = snapshot.suppliers.filter((s) => {
      if (dataSourceFilter !== 'ALL' && (s.dataSource || 'SEED') !== dataSourceFilter) return false;
      if (canViewCustomers && roleFilter !== 'ALL') {
        const dual = Boolean(
          s.linkedCustomerId && snapshot.customers.some((c) => c.id === s.linkedCustomerId)
        );
        if (roleFilter === 'DUAL_ROLE' && !dual) return false;
        if (roleFilter === 'SINGLE_ROLE' && dual) return false;
      }
      if (supplierPresetFilter === 'DUAL_ROLE') {
        const dual = Boolean(
          s.linkedCustomerId && snapshot.customers.some((c) => c.id === s.linkedCustomerId)
        );
        if (!dual) return false;
      } else if (supplierPresetFilter === 'SAR_SUPPLIERS' && s.defaultCurrency !== 'SAR') {
        return false;
      } else if (supplierPresetFilter === 'MAD_SUPPLIERS' && s.defaultCurrency !== 'MAD') {
        return false;
      } else if (supplierPresetFilter === 'PAYABLE_BALANCES') {
        const txs = snapshot.supplierTransactions.filter((t) => t.supplierId === s.id);
        const stmt = buildPartyStatementByCurrency(txs, s.defaultCurrency);
        if (Math.max(0, stmt.totalCredit - stmt.totalDebit) <= 0) return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        s.tradeName.toLowerCase().includes(q) ||
        s.legalName.toLowerCase().includes(q) ||
        s.contactPerson.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q) ||
        (s.city || '').toLowerCase().includes(q) ||
        (s.registrationNumber || '').toLowerCase().includes(q)
      );
    });
    if (selectedEntityId) {
      return [...list].sort((a, b) => (a.id === selectedEntityId ? -1 : b.id === selectedEntityId ? 1 : 0));
    }
    return list;
  }, [snapshot.suppliers, snapshot.customers, snapshot.supplierTransactions, supplierPresetFilter, canViewCustomers, roleFilter, searchQuery, dataSourceFilter, selectedEntityId]);

  const filteredCustomers = useMemo(() => {
    const list = snapshot.customers.filter((c) => {
      if (dataSourceFilter !== 'ALL' && (c.dataSource || 'SEED') !== dataSourceFilter) return false;
      if (canViewSuppliers && roleFilter !== 'ALL') {
        const dual = Boolean(
          c.linkedSupplierId && snapshot.suppliers.some((s) => s.id === c.linkedSupplierId)
        );
        if (roleFilter === 'DUAL_ROLE' && !dual) return false;
        if (roleFilter === 'SINGLE_ROLE' && dual) return false;
      }
      if (customerPresetFilter === 'INDIVIDUALS' && c.type === 'TRAVEL_AGENCY') return false;
      if (customerPresetFilter === 'AGENCIES' && c.type !== 'TRAVEL_AGENCY') return false;
      if (customerPresetFilter === 'DUAL_ROLE') {
        const dual = Boolean(
          c.linkedSupplierId && snapshot.suppliers.some((s) => s.id === c.linkedSupplierId)
        );
        if (!dual) return false;
      }
      if (customerPresetFilter === 'CREDIT_EXPOSURE') {
        const txs = snapshot.customerTransactions.filter((t) => t.customerId === c.id);
        const stmt = buildPartyStatementByCurrency(txs, c.preferredCurrency);
        const exp = calculateCustomerCreditExposureForCurrencyPure({
          customer: c,
          currency: c.preferredCurrency,
          customerTransactions: snapshot.customerTransactions,
          reservations: snapshot.reservations,
        });
        if (stmt.closingBalance <= 0 && exp.status === 'WITHIN_LIMIT') return false;
      }
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        c.fullName.toLowerCase().includes(q) ||
        (c.tradeName || '').toLowerCase().includes(q) ||
        (c.legalName || '').toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.registrationNumber || '').toLowerCase().includes(q)
      );
    });
    if (selectedEntityId) {
      return [...list].sort((a, b) => (a.id === selectedEntityId ? -1 : b.id === selectedEntityId ? 1 : 0));
    }
    return list;
  }, [snapshot.customers, snapshot.suppliers, snapshot.customerTransactions, snapshot.reservations, customerPresetFilter, canViewSuppliers, roleFilter, searchQuery, dataSourceFilter, selectedEntityId]);

  const openAddHotelModal = () => {
    setEditingId(null);
    setFormError(null);
    setHotelNameAr('');
    setHotelNameEn('');
    setHotelCity('مكة المكرمة');
    setHotelCountry('المملكة العربية السعودية');
    setHotelStars(5);
    setHotelPhone('+966 12 ');
    setShowAddModal(true);
  };

  const openEditHotelModal = (hotel: Hotel) => {
    setEditingId(hotel.id);
    setFormError(null);
    setHotelNameAr(hotel.nameAr);
    setHotelNameEn(hotel.nameEn);
    setHotelCity(hotel.city);
    setHotelCountry(hotel.country);
    setHotelStars(hotel.stars);
    setHotelPhone(hotel.phone);
    setShowAddModal(true);
  };

  const openAddSupplierModal = () => {
    setEditingId(null);
    setFormError(null);
    setSupTradeName('');
    setSupLegalName('');
    setSupPerson('');
    setSupPhone('');
    setSupEmail('');
    setSupCountry('المملكة العربية السعودية');
    setSupCity('');
    setSupAddress('');
    setSupRegistrationNumber('');
    setSupTaxId('');
    setSupWebsite('');
    setSupCurrency('SAR');
    setSupPaymentTerms('دفعة 50% عند التوقيع والباقي قبل الدخول');
    setSupIsSubmitting(false);
    setShowAddModal(true);
  };

  const openEditSupplierModal = (sup: Supplier) => {
    setEditingId(sup.id);
    setFormError(null);
    setSupTradeName(sup.tradeName);
    setSupLegalName(sup.legalName || sup.tradeName);
    setSupPerson(sup.contactPerson || '');
    setSupPhone(sup.phone || '');
    setSupEmail(sup.email || '');
    setSupCountry(sup.country || '');
    setSupCity(sup.city || '');
    setSupAddress(sup.address || '');
    setSupRegistrationNumber(sup.registrationNumber || '');
    setSupTaxId(sup.taxId || '');
    setSupWebsite(sup.website || '');
    setSupCurrency(sup.defaultCurrency);
    setSupPaymentTerms(sup.paymentTerms || '');
    setSupIsSubmitting(false);
    setShowAddModal(true);
  };

  const openAddCustomerModal = () => {
    setEditingId(null);
    setFormError(null);
    setCustType('TRAVEL_AGENCY');
    setCustName('');
    setCustLegalName('');
    setCustContactPerson('');
    setCustPhone('');
    setCustEmail('');
    setCustCountry('المملكة المغربية');
    setCustCity('الدار البيضاء');
    setCustAddress('');
    setCustRegistrationNumber('');
    setCustTaxId('');
    setCustWebsite('');
    setCustIdDocumentNumber('');
    setCustPaymentTerms('سداد عند التأكيد');
    setCustCurrency('SAR');
    setCustCreditLimit('0');
    setCustAlsoSupplier(false);
    setCustSupplierCurrency('SAR');
    setCustSupplierPaymentTerms('دفعة 50% عند التوقيع والباقي قبل الدخول');
    setCustSubmissionKey(`IDEM-UI-CUST-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
    setCustDuplicateCandidates([]);
    setCustSelectedDuplicateSupplierId('');
    setCustIsSubmitting(false);
    setShowAddModal(true);
  };

  const openEditCustomerModal = (cust: Customer) => {
    setEditingId(cust.id);
    setFormError(null);
    setCustType(cust.type);
    setCustName(cust.fullName);
    setCustLegalName(cust.legalName || cust.fullName);
    setCustContactPerson(cust.contactPerson || '');
    setCustPhone(cust.phone || '');
    setCustEmail(cust.email || '');
    setCustCountry(cust.country || '');
    setCustCity(cust.city || '');
    setCustAddress(cust.address || '');
    setCustRegistrationNumber(cust.registrationNumber || '');
    setCustTaxId(cust.taxId || '');
    setCustWebsite(cust.website || '');
    setCustIdDocumentNumber(cust.idDocumentNumber || '');
    setCustPaymentTerms(cust.paymentTerms || '');
    setCustCurrency(cust.preferredCurrency);
    setCustCreditLimit(String(cust.creditLimit ?? 0));
    setCustAlsoSupplier(false);
    setCustDuplicateCandidates([]);
    setCustSelectedDuplicateSupplierId('');
    setCustIsSubmitting(false);
    setShowAddModal(true);
  };

  const openActivateSupplierModal = (cust: Customer) => {
    const matchResult = irmRepository.findMatchingSuppliersForCustomerIdentity(
      {
        tradeName: cust.tradeName || cust.fullName,
        legalName: cust.legalName || cust.fullName,
        registrationNumber: cust.registrationNumber || '',
        taxId: cust.taxId || '',
        email: cust.email || '',
        phone: cust.phone || '',
        contactPerson: cust.contactPerson || '',
        country: cust.country || '',
        city: cust.city || '',
        address: cust.address || '',
        website: cust.website || '',
      },
      cust.id
    );
    const matches = matchResult.allowed ? matchResult.candidates : [];
    const firstUnlinked = matches.find((m) => !m.alreadyLinkedToCustomerId);
    setActivateTargetCustomer(cust);
    setActivateCandidates(matches);
    setActivateMode(firstUnlinked ? 'LINK_EXISTING' : 'CREATE_NEW');
    setActivateSelectedSupplierId(firstUnlinked?.supplierId || '');
    setActivateSupplierCurrency(cust.preferredCurrency);
    setActivateSupplierPaymentTerms('دفعة 50% عند التوقيع والباقي قبل الدخول');
    setActivateExplicitConfirm(false);
    setActivateError(null);
    setActivateBusy(false);
    setActivateIdempotencyKey(`IDEM-UI-ACT-SUP-${cust.id}-${Date.now()}`);
  };

  const handleAddHotel = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmedName = hotelNameAr.trim();
    if (!trimmedName) return;
    if (
      !editingId &&
      snapshot.hotels.some((h) => h.nameAr.trim().toLowerCase() === trimmedName.toLowerCase())
    ) {
      setFormError('يوجد فندق مسجل بنفس الاسم مسبقاً؛ يمكنك تعديله بدلاً من تكراره.');
      return;
    }
    const existing = editingId ? snapshot.hotels.find((h) => h.id === editingId) : null;
    await irmRepository.saveHotel({
      ...(existing ? { id: existing.id } : {}),
      code: existing?.code ?? `HTL-${snapshot.hotels.length + 10}`,
      nameAr: trimmedName,
      nameEn: hotelNameEn.trim() || trimmedName,
      city: hotelCity,
      country: hotelCountry,
      district: existing?.district ?? 'المنطقة المركزية',
      stars: Number(hotelStars) || 5,
      address: `${hotelCity} — ${hotelCountry}`,
      geoLocation: existing?.geoLocation ?? '',
      phone: hotelPhone,
      email: existing?.email ?? 'info@hotel-irm.pro',
      website: existing?.website ?? 'www.hotel-irm.pro',
      defaultCheckInTime: existing?.defaultCheckInTime ?? '16:00',
      defaultCheckOutTime: existing?.defaultCheckOutTime ?? '12:00',
      facilities: existing?.facilities ?? ['إفطار', 'واي فاي', 'استقبال 24 ساعة'],
      notes: existing?.notes ?? '',
      roomTypes: existing?.roomTypes ?? [
        {
          id: `RM-DBL-${Date.now()}`,
          hotelId: '',
          code: 'DBL',
          nameAr: 'غرفة مزدوجة ديلوكس (Double)',
          nameEn: 'Deluxe Double Room',
          occupancy: 2,
          extraBedAllowed: false,
          defaultMealPlan: 'BB - شامل الإفطار',
        },
        {
          id: `RM-TRP-${Date.now() + 1}`,
          hotelId: '',
          code: 'TRP',
          nameAr: 'غرفة ثلاثية (Triple)',
          nameEn: 'Triple Room',
          occupancy: 3,
          extraBedAllowed: true,
          defaultMealPlan: 'BB - شامل الإفطار',
        },
      ],
      supplierIds: existing?.supplierIds ?? [snapshot.suppliers[0]?.id ?? 'SUP-01'],
      isActive: existing?.isActive ?? true,
    });
    toastBus.show(
      editingId ? `تم تحديث بيانات الفندق «${trimmedName}»` : `تمت إضافة الفندق «${trimmedName}» بنجاح`,
      'success'
    );
    setEditingId(null);
    setHotelNameAr('');
    setShowAddModal(false);
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (supIsSubmitting) return;
    setFormError(null);
    const trimmedName = supTradeName.trim();
    if (!trimmedName) {
      setFormError('يرجى إدخال الاسم التجاري للمورد.');
      return;
    }
    if (
      !editingId &&
      snapshot.suppliers.some((s) => s.tradeName.trim().toLowerCase() === trimmedName.toLowerCase())
    ) {
      setFormError('يوجد مورد مسجل بنفس الاسم التجاري مسبقاً؛ يمكنك تعديله بدلاً من تكراره.');
      return;
    }
    const existing = editingId ? snapshot.suppliers.find((s) => s.id === editingId) : null;
    setSupIsSubmitting(true);
    try {
      await irmRepository.saveSupplier({
        ...(existing ? { id: existing.id } : {}),
        code: existing?.code ?? `SUP-${String(snapshot.suppliers.length + 1).padStart(3, '0')}`,
        tradeName: trimmedName,
        legalName: supLegalName.trim() || existing?.legalName || trimmedName,
        contactPerson: supPerson.trim(),
        phone: supPhone.trim(),
        email: supEmail.trim(),
        address: supAddress.trim() || supCity.trim(),
        city: supCity.trim(),
        country: supCountry.trim(),
        registrationNumber: supRegistrationNumber.trim(),
        taxId: supTaxId.trim(),
        website: supWebsite.trim(),
        defaultCurrency: supCurrency,
        paymentTerms: supPaymentTerms.trim(),
        cancellationPolicy: existing?.cancellationPolicy ?? 'إلغاء مجاني قبل 7 أيام من الوصول',
        requestMethod: existing?.requestMethod ?? 'WHATSAPP_EMAIL',
        notes: existing?.notes ?? '',
        hotelIds: existing?.hotelIds ?? [],
        isActive: existing?.isActive ?? true,
        version: existing?.version,
      });
      toastBus.show(
        editingId ? `تم تحديث بيانات المورد «${trimmedName}»` : `تمت إضافة المورد «${trimmedName}» بنجاح`,
        'success'
      );
      setEditingId(null);
      setSupTradeName('');
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات المورد.');
    } finally {
      setSupIsSubmitting(false);
    }
  };

  const executeCreateCustomerAtomic = async (options?: {
    duplicateResolutionMode?: 'ABORT_ON_DUPLICATE' | 'LINK_EXISTING_SUPPLIER' | 'CREATE_SEPARATE_SUPPLIER';
    linkToExistingSupplierId?: string;
    explicitLinkConfirmation?: boolean;
  }) => {
    if (custIsSubmitting) return;
    setFormError(null);
    const trimmedName = custName.trim();
    if (!trimmedName) {
      setFormError('يرجى إدخال الاسم الكامل أو الاسم التجاري.');
      return;
    }
    if (
      snapshot.customers.some((c) => c.fullName.trim().toLowerCase() === trimmedName.toLowerCase())
    ) {
      setFormError('يوجد عميل أو وكالة مسجلة بنفس الاسم مسبقاً؛ يمكنك تعديله بدلاً من تكراره.');
      return;
    }
    const numericLimit = Number(custCreditLimit);
    const sanitizedLimit =
      canApproveCredit && Number.isFinite(numericLimit) && numericLimit >= 0 ? numericLimit : 0;

    setCustIsSubmitting(true);
    try {
      const res = await irmRepository.createTravelAgencyAtomic({
        idempotencyKey:
          options?.duplicateResolutionMode && options.duplicateResolutionMode !== 'ABORT_ON_DUPLICATE'
            ? `${custSubmissionKey}-${options.duplicateResolutionMode}-${options.linkToExistingSupplierId || 'NEW'}`
            : custSubmissionKey || `IDEM-UI-CUST-${Date.now()}`,
        customer: {
          code: `CST-${String(snapshot.customers.length + 1).padStart(3, '0')}`,
          type: custType,
          fullName: trimmedName,
          tradeName: trimmedName,
          legalName: custLegalName.trim() || trimmedName,
          contactPerson: custContactPerson.trim() || trimmedName,
          phone: custPhone.trim(),
          email: custEmail.trim(),
          country: custCountry.trim(),
          city: custCity.trim(),
          address: custAddress.trim() || custCity.trim(),
          registrationNumber: custRegistrationNumber.trim(),
          taxId: custTaxId.trim(),
          website: custWebsite.trim(),
          idDocumentNumber: custIdDocumentNumber.trim(),
          preferredCurrency: custCurrency,
          paymentTerms: custPaymentTerms.trim() || 'سداد عند التأكيد',
          creditLimit: sanitizedLimit,
          creditLimitsByCurrency: { [custCurrency]: sanitizedLimit },
          notes: '',
          isActive: true,
        },
        alsoActAsSupplier:
          custType === 'TRAVEL_AGENCY' && canCreateDualRoleFromCustomer && custAlsoSupplier,
        supplierOverrides: {
          defaultCurrency: custSupplierCurrency,
          paymentTerms: custSupplierPaymentTerms.trim(),
        },
        linkExistingSupplierId:
          options?.duplicateResolutionMode === 'LINK_EXISTING_SUPPLIER'
            ? options.linkToExistingSupplierId
            : undefined,
        confirmLinkExistingSupplier:
          options?.duplicateResolutionMode === 'LINK_EXISTING_SUPPLIER'
            ? Boolean(options.explicitLinkConfirmation)
            : undefined,
        allowSeparateSupplierDespiteMatches:
          options?.duplicateResolutionMode === 'CREATE_SEPARATE_SUPPLIER',
      });

      if (res.requiresDuplicateResolution && res.duplicateCandidates?.length) {
        setCustDuplicateCandidates(res.duplicateCandidates);
        const firstUnlinked = res.duplicateCandidates.find((c) => !c.alreadyLinkedToCustomerId);
        setCustSelectedDuplicateSupplierId(firstUnlinked?.supplierId ?? '');
        setFormError(res.messageAr);
        return;
      }

      if (!res.success) {
        setFormError(res.messageAr);
        return;
      }

      toastBus.show(res.messageAr, 'success');
      setEditingId(null);
      setCustName('');
      setCustDuplicateCandidates([]);
      setCustSelectedDuplicateSupplierId('');
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات العميل.');
    } finally {
      setCustIsSubmitting(false);
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (custIsSubmitting) return;
    setFormError(null);
    const trimmedName = custName.trim();
    if (!trimmedName) {
      setFormError('يرجى إدخال الاسم الكامل أو الاسم التجاري.');
      return;
    }

    if (!editingId) {
      await executeCreateCustomerAtomic();
      return;
    }

    const existing = snapshot.customers.find((c) => c.id === editingId);
    if (!existing) {
      setFormError('تعذر العثور على سجل العميل المطلوب تعديله.');
      return;
    }
    const numericLimit = Number(custCreditLimit);
    const sanitizedLimit =
      canApproveCredit && Number.isFinite(numericLimit) && numericLimit >= 0
        ? numericLimit
        : existing.creditLimit;

    setCustIsSubmitting(true);
    try {
      await irmRepository.saveCustomer({
        id: existing.id,
        code: existing.code,
        type: custType,
        fullName: trimmedName,
        tradeName: trimmedName,
        legalName: custLegalName.trim() || trimmedName,
        contactPerson: custContactPerson.trim() || trimmedName,
        phone: custPhone.trim(),
        email: custEmail.trim(),
        country: custCountry.trim(),
        city: custCity.trim(),
        address: custAddress.trim() || custCity.trim(),
        registrationNumber: custRegistrationNumber.trim(),
        taxId: custTaxId.trim(),
        website: custWebsite.trim(),
        idDocumentNumber: custIdDocumentNumber.trim(),
        preferredCurrency: custCurrency,
        paymentTerms: custPaymentTerms.trim() || existing.paymentTerms,
        creditLimit: sanitizedLimit,
        creditLimitsByCurrency: {
          ...(existing.creditLimitsByCurrency ?? {}),
          ...(canApproveCredit ? { [custCurrency]: sanitizedLimit } : {}),
        },
        notes: existing.notes,
        isActive: existing.isActive,
        version: existing.version,
      });
      toastBus.show(`تم تحديث ملف العميل «${trimmedName}»`, 'success');
      setEditingId(null);
      setCustName('');
      setShowAddModal(false);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'تعذر حفظ بيانات العميل.');
    } finally {
      setCustIsSubmitting(false);
    }
  };

  const handleConfirmActivateSupplierRole = async (forceSeparate?: boolean) => {
    if (!activateTargetCustomer || activateBusy) return;
    setActivateError(null);
    setActivateBusy(true);
    try {
      if (activateMode === 'LINK_EXISTING' && !forceSeparate) {
        if (!activateSelectedSupplierId) {
          setActivateError('يرجى اختيار مورد قائم غير مرتبط لربطه بهذه الوكالة.');
          return;
        }
        if (!activateExplicitConfirm) {
          setActivateError('يرجى تأكيد أن العميل والمورد يمثلان نفس الوكالة القانونية قبل الربط.');
          return;
        }
        const res = await irmRepository.linkExistingSupplierToCustomer({
          customerId: activateTargetCustomer.id,
          supplierId: activateSelectedSupplierId,
          explicitConfirmation: true,
          idempotencyKey: `${activateIdempotencyKey}-LINK-${activateSelectedSupplierId}`,
        });
        if (!res.success) {
          setActivateError(res.messageAr);
          return;
        }
        toastBus.show(res.messageAr, 'success');
        setActivateTargetCustomer(null);
        return;
      }

      const res = await irmRepository.activateSupplierRoleForExistingCustomer({
        customerId: activateTargetCustomer.id,
        supplierOverrides: {
          defaultCurrency: activateSupplierCurrency,
          paymentTerms: activateSupplierPaymentTerms.trim(),
        },
        allowSeparateSupplierDespiteMatches: Boolean(forceSeparate),
        idempotencyKey: forceSeparate
          ? `${activateIdempotencyKey}-FORCE-NEW`
          : `${activateIdempotencyKey}-NEW`,
      });
      if (res.requiresDuplicateResolution && res.duplicateCandidates?.length) {
        setActivateCandidates(res.duplicateCandidates);
        const firstUnlinked = res.duplicateCandidates.find((c) => !c.alreadyLinkedToCustomerId);
        if (firstUnlinked) setActivateSelectedSupplierId(firstUnlinked.supplierId);
        setActivateError(res.messageAr);
        return;
      }
      if (!res.success) {
        setActivateError(res.messageAr);
        return;
      }
      toastBus.show(res.messageAr, 'success');
      setActivateTargetCustomer(null);
    } catch (err) {
      setActivateError(err instanceof Error ? err.message : 'تعذر تفعيل دور المورد.');
    } finally {
      setActivateBusy(false);
    }
  };

  const renderViewModeSwitcher = () => (
    <div
      data-testid="entity-view-mode-switcher"
      className="inline-flex items-center gap-1 p-1 bg-[#F1EFEA] rounded-xl border border-slate-200 text-xs"
    >
      <button
        type="button"
        data-testid="entity-view-cards"
        onClick={() => setViewMode('CARDS')}
        className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer ${
          viewMode === 'CARDS' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
        }`}
      >
        <LayoutGrid className="w-3.5 h-3.5" />
        <span>بطاقات مدمجة</span>
      </button>
      <button
        type="button"
        data-testid="entity-view-table"
        onClick={() => setViewMode('SMART_TABLE')}
        className={`px-2.5 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1 cursor-pointer ${
          viewMode === 'SMART_TABLE' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:text-[#0F1D3A]'
        }`}
      >
        <TableIcon className="w-3.5 h-3.5" />
        <span>جدول ذكي</span>
      </button>
    </div>
  );

  // ============================================================================
  // 1. HOTELS DIRECTORY (Section 4.A & 4.B)
  // ============================================================================
  if (mode === 'HOTELS') {
    const inspectedHotel =
      snapshot.hotels.find((h) => h.id === inspectedHotelId) ?? filteredHotels[0] ?? null;
    const inspectedHotelContracts = inspectedHotel
      ? snapshot.contracts.filter((c) => c.hotelId === inspectedHotel.id)
      : [];
    const inspectedHotelReservations = inspectedHotel
      ? snapshot.reservations.filter((r) => r.hotelId === inspectedHotel.id)
      : [];
    const inspectedHotelSuppliers = inspectedHotel
      ? snapshot.suppliers.filter(
          (s) =>
            inspectedHotel.supplierIds.includes(s.id) ||
            inspectedHotelContracts.some((c) => c.supplierId === s.id)
        )
      : [];
    const activeHotelsCount = filteredHotels.filter((h) => h.isActive).length;
    const totalRoomTypesCount = filteredHotels.reduce((acc, h) => acc + h.roomTypes.length, 0);
    const linkedHotelContractsCount = snapshot.contracts.filter((c) =>
      filteredHotels.some((h) => h.id === c.hotelId)
    ).length;

    return (
      <div className={density.sectionGap} data-testid="hotels-module">
        <div
          className={`flex flex-wrap items-center justify-between gap-4 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}
        >
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A]">قاعدة بيانات الفنادق (Hotels Directory)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              إدارة الفنادق، أنواع الغرف، الموردين المرتبطين، العقود، وإيقاف التعامل دون حذف السجل التاريخي
            </p>
          </div>
          <button
            type="button"
            onClick={openAddHotelModal}
            className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C9A84C]" />
            <span>إضافة فندق جديد</span>
          </button>
        </div>

        {/* Hotels Executive KPI Strip */}
        <div
          data-testid="hotels-kpi-strip"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <EnterpriseKpiCard
            label="الفنادق المعروضة"
            value={`${filteredHotels.length}`}
            subtext={`من أصل ${snapshot.hotels.length} فندق مسجل`}
            tone="navy"
            compact
          />
          <EnterpriseKpiCard
            label="الفنادق النشطة"
            value={`${activeHotelsCount}`}
            subtext="متاحة للتعاقد والحجز الفوري"
            tone="emerald"
            compact
          />
          <EnterpriseKpiCard
            label="فئات وأنواع الغرف"
            value={`${totalRoomTypesCount}`}
            subtext="إجمالي تصنيفات الغرف المعرفة"
            tone="gold"
            compact
          />
          <EnterpriseKpiCard
            label="العقود المرتبطة"
            value={`${linkedHotelContractsCount}`}
            subtext={`الحجوزات المرتبطة: ${snapshot.reservations.length}`}
            tone="slate"
            compact
          />
        </div>

        <EnterpriseWorkspaceToolbar
          testIdPrefix="hotels-workspace"
          systemPresets={HOTELS_PRESETS}
          activePresetId={hotelPresetFilter}
          onSelectPreset={(preset) => {
            setHotelPresetFilter(preset.id);
            hotelsWorkspace.setActiveSavedViewId(null);
          }}
          savedViews={hotelsWorkspace.savedViews}
          activeSavedViewId={hotelsWorkspace.activeSavedViewId}
          onApplySavedView={(view) => hotelsWorkspace.applySavedView(view)}
          onSaveCurrentView={(nameAr, setAsDefault) =>
            hotelsWorkspace.handleSaveCurrentView({
              nameAr,
              filters: { preset: hotelPresetFilter, dataSourceFilter },
              searchQuery,
              setAsDefault,
            })
          }
          onRenameSavedView={hotelsWorkspace.handleRenameSavedView}
          onDuplicateSavedView={hotelsWorkspace.handleDuplicateSavedView}
          onSetDefaultSavedView={hotelsWorkspace.handleSetDefaultSavedView}
          onDeleteSavedView={hotelsWorkspace.handleDeleteSavedView}
          columns={hotelsWorkspace.columns}
          schemaById={hotelsWorkspace.schemaById}
          onToggleColumn={hotelsWorkspace.toggleColumnVisibility}
          onMoveColumn={hotelsWorkspace.moveColumn}
          onResizeColumn={hotelsWorkspace.resizeColumn}
          onResetColumns={hotelsWorkspace.resetColumnsToDefault}
          viewMode={viewMode}
          onViewModeChange={(next) => {
            setViewMode(next);
            hotelsWorkspace.handleSetViewMode(next);
          }}
          densityMode={densityMode}
          onDensityModeChange={setDensityMode}
          activeFilterChips={[
            ...(hotelPresetFilter !== 'ALL'
              ? [
                  {
                    id: 'preset',
                    labelAr: `المنظور: ${HOTELS_PRESETS.find((p) => p.id === hotelPresetFilter)?.nameAr ?? hotelPresetFilter}`,
                    onRemove: () => setHotelPresetFilter('ALL'),
                  },
                ]
              : []),
            ...(searchQuery.trim()
              ? [
                  {
                    id: 'search',
                    labelAr: `بحث: "${searchQuery}"`,
                    onRemove: () => setSearchQuery(''),
                  },
                ]
              : []),
          ]}
          onClearAllFilters={() => {
            setHotelPresetFilter('ALL');
            setDataSourceFilter('ALL');
            setSearchQuery('');
            hotelsWorkspace.setActiveSavedViewId(null);
          }}
        />

        <EnterpriseFilterBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="ابحث باسم الفندق أو المدينة..."
          activeFiltersCount={(dataSourceFilter !== 'ALL' ? 1 : 0) + (hotelPresetFilter !== 'ALL' ? 1 : 0)}
          onResetFilters={() => {
            setHotelPresetFilter('ALL');
            setDataSourceFilter('ALL');
            setSearchQuery('');
          }}
          actions={renderViewModeSwitcher()}
        >
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-white rounded-xl border border-[#E2E0D8] text-xs">
            <button
              type="button"
              onClick={() => setDataSourceFilter('ALL')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                dataSourceFilter === 'ALL' ? 'bg-[#0F1D3A] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              الكل ({snapshot.hotels.length})
            </button>
            <button
              type="button"
              onClick={() => setDataSourceFilter('PRODUCTION')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                dataSourceFilter === 'PRODUCTION'
                  ? 'bg-[#0D684E] text-white font-bold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              تشغيلي حقيقي ({snapshot.hotels.filter((h) => h.dataSource === 'PRODUCTION').length})
            </button>
            <button
              type="button"
              onClick={() => setDataSourceFilter('SEED')}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                dataSourceFilter === 'SEED' ? 'bg-amber-700 text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              نموذجي أولي ({snapshot.hotels.filter((h) => h.dataSource !== 'PRODUCTION').length})
            </button>
          </div>
        </EnterpriseFilterBar>

        {selectedEntityId && snapshot.hotels.some((h) => h.id === selectedEntityId) && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-[#C9A84C]/60 text-xs text-[#0F1D3A] font-semibold">
            <span>
              نتيجة البحث المحددة: {snapshot.hotels.find((h) => h.id === selectedEntityId)?.nameAr}
            </span>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex items-center gap-1 text-[#6E1423] hover:underline cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء التمييز</span>
              </button>
            )}
          </div>
        )}

        {filteredHotels.length === 0 ? (
          <EmptyState
            icon={Search}
            title="لا توجد فنادق مطابقة للبحث أو التصفية"
            description={
              searchQuery
                ? `لم يتم العثور على أي فندق يطابق "${searchQuery}". جرّب مسح نص البحث أو إضافة فندق جديد.`
                : 'لم يتم تسجيل أي فنادق حتى الآن في قاعدة البيانات المحلية.'
            }
            action={
              searchQuery
                ? {
                    label: 'إلغاء البحث وعرض كل الفنادق',
                    onClick: () => setSearchQuery(''),
                  }
                : {
                    label: '+ إضافة فندق جديد',
                    onClick: openAddHotelModal,
                    icon: Plus,
                  }
            }
          />
        ) : viewMode === 'CARDS' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
            {filteredHotels.map((hotel) => {
              const hotelContracts = snapshot.contracts.filter((c) => c.hotelId === hotel.id);
              const hotelReservations = snapshot.reservations.filter((r) => r.hotelId === hotel.id);
              const isHighlighted = selectedEntityId === hotel.id;

              return (
                <div
                  key={hotel.id}
                  data-testid={`hotel-card-${hotel.id}`}
                  className={`bg-white rounded-xl ${density.cardPad} flex flex-col justify-between space-y-4 transition-all ${
                    isHighlighted
                      ? 'border-2 border-[#C9A84C] ring-2 ring-[#C9A84C]/30 shadow-md'
                      : 'border border-[#E2E0D8]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-[#6E1423]">
                          {hotel.code} · {'★'.repeat(hotel.stars)}
                        </span>
                        {hotel.dataSource === 'PRODUCTION' ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                            تشغيلي حقيقي
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                            نموذجي أولي
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => irmRepository.toggleHotelActive(hotel.id)}
                        className={`text-xs font-semibold flex items-center gap-1 cursor-pointer ${
                          hotel.isActive ? 'text-[#0D684E]' : 'text-rose-700'
                        }`}
                      >
                        <Power className="w-3.5 h-3.5" />
                        <span>{hotel.isActive ? 'نشط' : 'موقوف'}</span>
                      </button>
                    </div>

                    <h3 className="text-base font-bold text-[#0F1D3A] mt-1.5">{hotel.nameAr}</h3>
                    <p className="text-xs text-slate-500">{hotel.nameEn}</p>
                    <p className="text-xs text-slate-600 mt-1">
                      {hotel.city} — {hotel.district}
                    </p>

                    <div className="mt-3 pt-2.5 border-t border-[#E2E0D8]/60 text-xs flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F1D3A]">
                        فئات الغرف ({hotel.roomTypes.length}):
                      </span>
                      <span className="text-slate-600 truncate max-w-[180px]">
                        {hotel.roomTypes.map((rt) => rt.nameAr).join(' · ')}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E2E0D8] space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-600 tabular-nums">
                        العقود: <strong>{hotelContracts.length}</strong> · الحجوزات:{' '}
                        <strong>{hotelReservations.length}</strong>
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          data-testid={`open-hotel-drawer-${hotel.id}`}
                          onClick={() => {
                            setInspectedHotelId(hotel.id);
                            setHotelDrawerOpen(true);
                          }}
                          className="text-[#0F1D3A] hover:text-[#6E1423] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#6E1423]" />
                          <span>التفاصيل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditHotelModal(hotel)}
                          className="text-slate-600 hover:text-[#0F1D3A] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onQuickAction
                              ? onQuickAction({ type: 'FILTER_HOTEL_INVENTORY', hotelId: hotel.id })
                              : onNavigate('INVENTORY')
                          }
                          className="text-[#6E1423] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>المخزون</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {onQuickAction && (
                      <button
                        type="button"
                        onClick={() => onQuickAction({ type: 'CREATE_CONTRACT', hotelId: hotel.id })}
                        className="w-full py-1.5 px-3 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-slate-200 text-[#0F1D3A] font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FilePlus2 className="w-3.5 h-3.5 text-[#6E1423]" />
                        <span>+ إبرام عقد جديد لهذا الفندق</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div data-testid="hotels-smart-table" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    {hotelsWorkspace.orderedVisibleColumns.map((col) => (
                      <th
                        key={col.columnId}
                        data-testid={`hotels-col-header-${col.columnId}`}
                        style={{
                          width: `${col.widthPx}px`,
                          minWidth: `${col.widthPx}px`,
                          maxWidth: `${col.widthPx}px`,
                        }}
                        className={density.tableCellPad}
                      >
                        {col.schema.labelAr}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredHotels.map((hotel) => {
                    const hotelContracts = snapshot.contracts.filter((c) => c.hotelId === hotel.id);
                    const hotelReservations = snapshot.reservations.filter((r) => r.hotelId === hotel.id);
                    return (
                      <tr key={hotel.id} data-testid={`hotel-card-${hotel.id}`} className="hover:bg-slate-50">
                        {hotelsWorkspace.orderedVisibleColumns.map((col) => {
                          const cellStyle = {
                            width: `${col.widthPx}px`,
                            minWidth: `${col.widthPx}px`,
                            maxWidth: `${col.widthPx}px`,
                          };
                          switch (col.columnId) {
                            case 'codeStars':
                              return (
                                <td
                                  key={col.columnId}
                                  style={cellStyle}
                                  className={`${density.tableCellPad} font-mono font-bold text-[#6E1423]`}
                                >
                                  {hotel.code} · {'★'.repeat(hotel.stars)}
                                </td>
                              );
                            case 'hotelName':
                              return (
                                <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                  <div className="font-bold text-[#0F1D3A]">{hotel.nameAr}</div>
                                  <div className="text-[11px] text-slate-500">{hotel.nameEn}</div>
                                </td>
                              );
                            case 'cityDistrict':
                              return (
                                <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                  {hotel.city} — {hotel.district}
                                </td>
                              );
                            case 'roomTypes':
                              return (
                                <td
                                  key={col.columnId}
                                  style={cellStyle}
                                  className={`${density.tableCellPad} font-mono`}
                                >
                                  {hotel.roomTypes.length} فئات
                                </td>
                              );
                            case 'contractsBookings':
                              return (
                                <td
                                  key={col.columnId}
                                  style={cellStyle}
                                  className={`${density.tableCellPad} font-mono`}
                                >
                                  {hotelContracts.length} عقد · {hotelReservations.length} حجز
                                </td>
                              );
                            case 'status':
                              return (
                                <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                  <button
                                    type="button"
                                    onClick={() => irmRepository.toggleHotelActive(hotel.id)}
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer ${
                                      hotel.isActive
                                        ? 'bg-emerald-50 text-[#0D684E] border border-emerald-200'
                                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                                    }`}
                                  >
                                    {hotel.isActive ? 'نشط' : 'موقوف'}
                                  </button>
                                </td>
                              );
                            case 'actions':
                              return (
                                <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      data-testid={`open-hotel-drawer-${hotel.id}`}
                                      onClick={() => {
                                        setInspectedHotelId(hotel.id);
                                        setHotelDrawerOpen(true);
                                      }}
                                      className="px-2 py-1 rounded bg-[#0F1D3A] text-white font-semibold text-[11px] cursor-pointer"
                                    >
                                      التفاصيل
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditHotelModal(hotel)}
                                      className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                                    >
                                      تعديل
                                    </button>
                                    {onQuickAction && (
                                      <button
                                        type="button"
                                        onClick={() => onQuickAction({ type: 'CREATE_CONTRACT', hotelId: hotel.id })}
                                        className="px-2 py-1 rounded bg-[#FAF8F5] border border-slate-300 text-[#6E1423] font-semibold text-[11px] cursor-pointer"
                                      >
                                        + عقد
                                      </button>
                                    )}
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

        {/* Hotel Details Contextual Side Drawer */}
        <ContextualSideDrawer
          open={hotelDrawerOpen}
          onClose={() => setHotelDrawerOpen(false)}
          title={inspectedHotel ? `ملف الفندق: ${inspectedHotel.nameAr}` : 'تفاصيل الفندق'}
          subtitle={inspectedHotel ? `${inspectedHotel.code} · ${inspectedHotel.city} (${'★'.repeat(inspectedHotel.stars)})` : undefined}
          testId="hotel-details-drawer"
        >
          {inspectedHotel && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-1.5 p-1.5 bg-[#FAF8F5] rounded-xl border border-slate-200 text-xs">
                {(
                  [
                    { id: 'BASIC', label: '1. البيانات والغرف' },
                    { id: 'CONTRACTS', label: `2. العقود والموردون (${inspectedHotelContracts.length})` },
                    { id: 'BOOKINGS', label: `3. الحجوزات (${inspectedHotelReservations.length})` },
                    { id: 'HISTORY', label: '4. السجل والملاحظات' },
                    { id: 'ATTACHMENTS', label: '5. الوثائق والمرفقات' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`hotel-drawer-tab-${t.id.toLowerCase()}`}
                    onClick={() => setHotelDrawerTab(t.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      hotelDrawerTab === t.id ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className={hotelDrawerTab === 'BASIC' ? 'space-y-3' : 'hidden'}>
                <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-1.5">
                  <div>
                    <span className="text-slate-500">الاسم الرسمي:</span>{' '}
                    <strong className="text-[#0F1D3A]">{inspectedHotel.nameAr}</strong> ({inspectedHotel.nameEn})
                  </div>
                  <div>
                    <span className="text-slate-500">العنوان:</span> {inspectedHotel.address} ({inspectedHotel.district})
                  </div>
                  <div className="font-mono">
                    <span className="font-sans text-slate-500">الهاتف / البريد:</span> {inspectedHotel.phone} ·{' '}
                    {inspectedHotel.email}
                  </div>
                  <div className="font-mono">
                    <span className="font-sans text-slate-500">أوقات الدخول/الخروج:</span> Check-in{' '}
                    {inspectedHotel.defaultCheckInTime} | Check-out {inspectedHotel.defaultCheckOutTime}
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-[#0F1D3A] mb-2">
                    فئات الغرف المعرفة ({inspectedHotel.roomTypes.length})
                  </h4>
                  <div className="space-y-2">
                    {inspectedHotel.roomTypes.map((rt) => (
                      <div
                        key={rt.id}
                        className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between"
                      >
                        <div>
                          <div className="font-bold text-[#0F1D3A]">{rt.nameAr}</div>
                          <div className="text-[11px] text-slate-500">
                            {rt.nameEn} · {rt.defaultMealPlan}
                          </div>
                        </div>
                        <span className="font-mono font-bold text-[#6E1423]">{rt.occupancy} نزلاء</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className={hotelDrawerTab === 'CONTRACTS' ? 'space-y-4' : 'hidden'}>
                <div>
                  <h4 className="font-bold text-[#0F1D3A] mb-2">
                    الموردون المرتبطون بهذا الفندق ({inspectedHotelSuppliers.length})
                  </h4>
                  <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2">
                    <div className="text-[11px] text-slate-600">
                      يمكنك ربط أكثر من مورد لنفس الفندق ومقارنة عقودهم وأسعارهم:
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {snapshot.suppliers.map((sup) => {
                        const isLinked = inspectedHotel.supplierIds.includes(sup.id);
                        return (
                          <button
                            key={sup.id}
                            type="button"
                            data-testid={`toggle-hotel-supplier-${sup.id}`}
                            onClick={async () => {
                              setHotelSupplierLinkError(null);
                              const nextIds = isLinked
                                ? inspectedHotel.supplierIds.filter((id) => id !== sup.id)
                                : [...inspectedHotel.supplierIds, sup.id];
                              const tx = await irmRepository.linkHotelSuppliers({
                                hotelId: inspectedHotel.id,
                                supplierIds: nextIds,
                              });
                              if (!tx.success) {
                                setHotelSupplierLinkError(tx.messageAr);
                              } else {
                                toastBus.show(tx.messageAr, 'success');
                              }
                            }}
                            className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer transition-colors ${
                              isLinked
                                ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {isLinked ? '✓ ' : '+ '}
                            {sup.tradeName} ({sup.defaultCurrency})
                          </button>
                        );
                      })}
                    </div>
                    {hotelSupplierLinkError && (
                      <div className="p-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-semibold">
                        {hotelSupplierLinkError}
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <h4 className="font-bold text-[#0F1D3A] mb-2">
                    مقارنة العقود والموردين للفندق ({inspectedHotelContracts.length} عقود)
                  </h4>
                  {inspectedHotelContracts.length > 0 ? (
                    <div className="space-y-2">
                      {compareHotelSupplierContractsPure({
                        hotelId: inspectedHotel.id,
                        contracts: snapshot.contracts,
                        suppliers: snapshot.suppliers,
                        referenceDateIso: getCurrentLocalIsoDate(),
                      }).map((row) => (
                        <div
                          key={row.contractId}
                          className="p-3 rounded-lg bg-[#FAF8F5] border border-slate-200 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <div className="font-mono font-bold text-[#6E1423]">
                              {row.contractNumber} · {row.supplierTradeName}
                            </div>
                            <div className="text-[11px] text-slate-600 font-mono">
                              {formatDate(row.startDate)} → {formatDate(row.endDate)} · {row.totalDailyQuota} غرف ·{' '}
                              <span className="font-bold text-[#0D684E]">
                                {formatMoney(row.minEffectiveNightlyRate, row.currency)} –{' '}
                                {formatMoney(row.maxEffectiveNightlyRate, row.currency)}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setHotelDrawerOpen(false);
                              onNavigate('CONTRACTS', row.contractId);
                            }}
                            className="text-[#0F1D3A] font-bold hover:underline cursor-pointer"
                          >
                            فتح العقد
                          </button>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-slate-500 text-xs">لا توجد عقود مبرمة لهذا الفندق بعد.</p>
                  )}
                </div>
              </div>

              <div className={hotelDrawerTab === 'BOOKINGS' ? 'space-y-2' : 'hidden'}>
                <h4 className="font-bold text-[#0F1D3A]">
                  الحجوزات المسجلة في الفندق ({inspectedHotelReservations.length})
                </h4>
                {inspectedHotelReservations.map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#0F1D3A]">{r.reservationNumber}</span> ·{' '}
                      <span>{r.leadGuestName}</span>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {formatDate(r.checkIn)} — {formatDate(r.checkOut)} ({formatMoney(r.totalSellAmount, r.currency)})
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setHotelDrawerOpen(false);
                        onNavigate('RESERVATIONS', r.id);
                      }}
                      className="text-[#6E1423] font-bold hover:underline cursor-pointer"
                    >
                      عرض الحجز
                    </button>
                  </div>
                ))}
              </div>

              <div className={hotelDrawerTab === 'HISTORY' ? 'space-y-3' : 'hidden'}>
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2">
                  <div className="font-bold text-[#0F1D3A]">مرافق وملاحظات الفندق</div>
                  <p className="text-slate-600">المرافق: {inspectedHotel.facilities.join(' · ')}</p>
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      مسودة ملاحظة تشغيلية على الفندق (تحفظ أثناء التنقل بين التبويبات):
                    </label>
                    <input
                      type="text"
                      data-testid="hotel-drawer-note-draft-input"
                      value={hotelNoteDraft}
                      onChange={(e) => setHotelNoteDraft(e.target.value)}
                      placeholder="اكتب ملاحظة تشغيلية حول الفندق..."
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                    />
                  </div>
                </div>
              </div>

              <div className={hotelDrawerTab === 'ATTACHMENTS' ? 'space-y-3' : 'hidden'}>
                <EntityAttachmentsPanel
                  snapshot={snapshot}
                  entityType="HOTEL"
                  entityId={inspectedHotel.id}
                  referenceCode={inspectedHotel.code}
                  entityDisplayName={inspectedHotel.nameAr}
                  compact
                />
              </div>
            </div>
          )}
        </ContextualSideDrawer>

        <UnifiedModal
          open={showAddModal}
          onClose={() => setShowAddModal(false)}
          title={editingId ? 'تعديل بيانات الفندق' : 'إضافة فندق جديد إلى قاعدة البيانات'}
          subtitle="سجل الفنادق المحلية والبيانات التعريفية والتصنيف النجمي"
          maxWidth="lg"
          testId="hotel-form-modal"
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="hotel-form"
                className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] transition-colors cursor-pointer shadow-xs"
              >
                {editingId ? 'حفظ التعديلات' : 'حفظ الفندق'}
              </button>
            </>
          }
        >
          <form id="hotel-form" onSubmit={handleAddHotel} className="space-y-3.5 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                اسم الفندق بالعربية <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                value={hotelNameAr}
                onChange={(e) => setHotelNameAr(e.target.value)}
                placeholder="مثال: فندق رافلز قصر مكة"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">اسم الفندق بالإنجليزية</label>
              <input
                type="text"
                value={hotelNameEn}
                onChange={(e) => setHotelNameEn(e.target.value)}
                placeholder="Raffles Makkah Palace"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
                <input
                  type="text"
                  value={hotelCity}
                  onChange={(e) => setHotelCity(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">التصنيف (نجوم)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  value={hotelStars}
                  onChange={(e) => setHotelStars(Number(e.target.value))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">هاتف الفندق</label>
                <input
                  type="text"
                  value={hotelPhone}
                  onChange={(e) => setHotelPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
            </div>
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </form>
        </UnifiedModal>
      </div>
    );
  }

  // ============================================================================
  // 2. SUPPLIERS DIRECTORY (Section 4.A, 4.C & 4.E)
  // ============================================================================
  if (mode === 'SUPPLIERS') {
    const inspectedSupplier =
      snapshot.suppliers.find((s) => s.id === inspectedSupplierId) ?? filteredSuppliers[0] ?? null;
    const inspectedSupTxs = inspectedSupplier
      ? snapshot.supplierTransactions.filter((t) => t.supplierId === inspectedSupplier.id)
      : [];
    const inspectedSupStmt = inspectedSupplier
      ? buildPartyStatementByCurrency(inspectedSupTxs, inspectedSupplier.defaultCurrency)
      : null;
    const inspectedSupPayable = inspectedSupStmt
      ? Math.max(0, inspectedSupStmt.totalCredit - inspectedSupStmt.totalDebit)
      : 0;
    const inspectedSupContracts = inspectedSupplier
      ? snapshot.contracts.filter((c) => c.supplierId === inspectedSupplier.id)
      : [];
    const inspectedSupRequests = inspectedSupplier
      ? snapshot.supplierRequests.filter((r) => r.supplierId === inspectedSupplier.id)
      : [];
    const inspectedSupReservations = inspectedSupplier
      ? snapshot.reservations.filter((r) => r.supplierId === inspectedSupplier.id)
      : [];
    const inspectedSupPayments = inspectedSupplier
      ? snapshot.payments.filter((p) => p.partyId === inspectedSupplier.id)
      : [];

    const totalSupplierPayableSar = filteredSuppliers
      .filter((s) => s.defaultCurrency === 'SAR')
      .reduce((acc, s) => {
        const txs = snapshot.supplierTransactions.filter((t) => t.supplierId === s.id);
        const stmt = buildPartyStatementByCurrency(txs, 'SAR');
        return acc + Math.max(0, stmt.totalCredit - stmt.totalDebit);
      }, 0);
    const totalSupplierPayableMad = filteredSuppliers
      .filter((s) => s.defaultCurrency === 'MAD')
      .reduce((acc, s) => {
        const txs = snapshot.supplierTransactions.filter((t) => t.supplierId === s.id);
        const stmt = buildPartyStatementByCurrency(txs, 'MAD');
        return acc + Math.max(0, stmt.totalCredit - stmt.totalDebit);
      }, 0);

    return (
      <div className={density.sectionGap} data-testid="suppliers-module">
        <div
          className={`flex flex-wrap items-center justify-between gap-4 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}
        >
          <div>
            <h2 className="text-lg font-bold text-[#0F1D3A]">إدارة الموردين الفندقيين (Suppliers Directory)</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              ملف مستقل لكل مورد يتضمن ملخص الحساب المالي، إجمالي المشتريات، المدفوعات، العقود، والطلبات
            </p>
          </div>
          {canCreateSuppliers && (
            <button
              type="button"
              data-testid="add-supplier-btn"
              onClick={openAddSupplierModal}
              className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4 text-[#C9A84C]" />
              <span>إضافة مورد جديد</span>
            </button>
          )}
        </div>

        {/* Suppliers Executive KPI Strip */}
        <div
          data-testid="suppliers-kpi-strip"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          <EnterpriseKpiCard
            label="الموردون المعروضون"
            value={`${filteredSuppliers.length}`}
            subtext={`من أصل ${snapshot.suppliers.length} مورد مسجل`}
            tone="navy"
            compact
          />
          <EnterpriseKpiCard
            label="العقود الفندقية المبرمة"
            value={`${snapshot.contracts.length}`}
            subtext="عقود التخصيص والتوريد"
            tone="emerald"
            compact
          />
          <EnterpriseKpiCard
            label="طلبات وعروض التوريد"
            value={`${snapshot.supplierRequests.length}`}
            subtext="طلبات التوفر وعروض الأسعار"
            tone="gold"
            compact
          />
          <EnterpriseKpiCard
            label="المستحق للموردين (SAR / MAD)"
            value={formatMoney(totalSupplierPayableSar, 'SAR')}
            secondaryValue={formatMoney(totalSupplierPayableMad, 'MAD')}
            subtext="صافي الالتزامات القائمة"
            tone={totalSupplierPayableSar > 0 || totalSupplierPayableMad > 0 ? 'burgundy' : 'emerald'}
            compact
          />
        </div>

        <EnterpriseWorkspaceToolbar
          testIdPrefix="suppliers-workspace"
          systemPresets={SUPPLIERS_PRESETS}
          activePresetId={supplierPresetFilter}
          onSelectPreset={(preset) => {
            setSupplierPresetFilter(preset.id);
            if (preset.id === 'DUAL_ROLE') setRoleFilter('DUAL_ROLE');
            else if (preset.id === 'ALL') setRoleFilter('ALL');
            suppliersWorkspace.setActiveSavedViewId(null);
          }}
          savedViews={suppliersWorkspace.savedViews}
          activeSavedViewId={suppliersWorkspace.activeSavedViewId}
          onApplySavedView={(view) => suppliersWorkspace.applySavedView(view)}
          onSaveCurrentView={(nameAr, setAsDefault) =>
            suppliersWorkspace.handleSaveCurrentView({
              nameAr,
              filters: { preset: supplierPresetFilter, roleFilter, dataSourceFilter },
              searchQuery,
              setAsDefault,
            })
          }
          onRenameSavedView={suppliersWorkspace.handleRenameSavedView}
          onDuplicateSavedView={suppliersWorkspace.handleDuplicateSavedView}
          onSetDefaultSavedView={suppliersWorkspace.handleSetDefaultSavedView}
          onDeleteSavedView={suppliersWorkspace.handleDeleteSavedView}
          columns={suppliersWorkspace.columns}
          schemaById={suppliersWorkspace.schemaById}
          onToggleColumn={suppliersWorkspace.toggleColumnVisibility}
          onMoveColumn={suppliersWorkspace.moveColumn}
          onResizeColumn={suppliersWorkspace.resizeColumn}
          onResetColumns={suppliersWorkspace.resetColumnsToDefault}
          viewMode={viewMode}
          onViewModeChange={(next) => {
            setViewMode(next);
            suppliersWorkspace.handleSetViewMode(next);
          }}
          densityMode={densityMode}
          onDensityModeChange={setDensityMode}
          activeFilterChips={[
            ...(supplierPresetFilter !== 'ALL'
              ? [
                  {
                    id: 'preset',
                    labelAr: `المنظور: ${SUPPLIERS_PRESETS.find((p) => p.id === supplierPresetFilter)?.nameAr ?? supplierPresetFilter}`,
                    onRemove: () => {
                      setSupplierPresetFilter('ALL');
                      setRoleFilter('ALL');
                    },
                  },
                ]
              : []),
            ...(searchQuery.trim()
              ? [
                  {
                    id: 'search',
                    labelAr: `بحث: "${searchQuery}"`,
                    onRemove: () => setSearchQuery(''),
                  },
                ]
              : []),
          ]}
          onClearAllFilters={() => {
            setSupplierPresetFilter('ALL');
            setDataSourceFilter('ALL');
            setRoleFilter('ALL');
            setSearchQuery('');
            suppliersWorkspace.setActiveSavedViewId(null);
          }}
        />

        <EnterpriseFilterBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="ابحث باسم المورد أو المدينة أو مسؤول التواصل..."
          activeFiltersCount={(dataSourceFilter !== 'ALL' ? 1 : 0) + (roleFilter !== 'ALL' ? 1 : 0) + (supplierPresetFilter !== 'ALL' ? 1 : 0)}
          onResetFilters={() => {
            setSupplierPresetFilter('ALL');
            setDataSourceFilter('ALL');
            setRoleFilter('ALL');
            setSearchQuery('');
          }}
          actions={renderViewModeSwitcher()}
        >
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 p-1 bg-white rounded-xl border border-[#E2E0D8] text-xs">
              <button
                type="button"
                onClick={() => setDataSourceFilter('ALL')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  dataSourceFilter === 'ALL' ? 'bg-[#0F1D3A] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                الكل ({snapshot.suppliers.length})
              </button>
              <button
                type="button"
                onClick={() => setDataSourceFilter('PRODUCTION')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  dataSourceFilter === 'PRODUCTION'
                    ? 'bg-[#0D684E] text-white font-bold'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                تشغيلي حقيقي ({snapshot.suppliers.filter((s) => s.dataSource === 'PRODUCTION').length})
              </button>
              <button
                type="button"
                onClick={() => setDataSourceFilter('SEED')}
                className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                  dataSourceFilter === 'SEED' ? 'bg-amber-700 text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                نموذجي أولي ({snapshot.suppliers.filter((s) => s.dataSource !== 'PRODUCTION').length})
              </button>
            </div>
            {canViewCustomers && (
              <div
                data-testid="supplier-role-filter-group"
                className="flex items-center gap-1 p-1 bg-white rounded-xl border border-[#E2E0D8] text-xs"
              >
                <button
                  type="button"
                  data-testid="supplier-role-filter-all"
                  onClick={() => setRoleFilter('ALL')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                    roleFilter === 'ALL' ? 'bg-[#0F1D3A] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  جميع الأدوار
                </button>
                <button
                  type="button"
                  data-testid="supplier-role-filter-single"
                  onClick={() => setRoleFilter('SINGLE_ROLE')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                    roleFilter === 'SINGLE_ROLE' ? 'bg-[#0F1D3A] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  مورد فقط
                </button>
                <button
                  type="button"
                  data-testid="supplier-role-filter-dual"
                  onClick={() => setRoleFilter('DUAL_ROLE')}
                  className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                    roleFilter === 'DUAL_ROLE' ? 'bg-[#6E1423] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  شريك مزدوج (عميل ومورد)
                </button>
              </div>
            )}
          </div>
        </EnterpriseFilterBar>

        {selectedEntityId && snapshot.suppliers.some((s) => s.id === selectedEntityId) && (
          <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-[#C9A84C]/60 text-xs text-[#0F1D3A] font-semibold">
            <span>
              نتيجة البحث المحددة: {snapshot.suppliers.find((s) => s.id === selectedEntityId)?.tradeName}
            </span>
            {onClearSelection && (
              <button
                type="button"
                onClick={onClearSelection}
                className="inline-flex items-center gap-1 text-[#6E1423] hover:underline cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
                <span>إلغاء التمييز</span>
              </button>
            )}
          </div>
        )}

        {filteredSuppliers.length === 0 ? (
          <EmptyState
            icon={Search}
            title="لا يوجد موردون مطابقون للبحث أو التصفية"
            description={
              searchQuery
                ? `لم يتم العثور على أي مورد يطابق "${searchQuery}". جرّب مسح نص البحث أو إضافة مورد جديد.`
                : 'لم يتم تسجيل أي موردين فندقيين حتى الآن في قاعدة البيانات المحلية.'
            }
            action={
              searchQuery
                ? {
                    label: 'إلغاء البحث وعرض كل الموردين',
                    onClick: () => setSearchQuery(''),
                  }
                : {
                    label: '+ إضافة مورد جديد',
                    onClick: openAddSupplierModal,
                    icon: Plus,
                  }
            }
          />
        ) : viewMode === 'CARDS' ? (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {filteredSuppliers.map((sup) => {
              const supTxs = snapshot.supplierTransactions.filter((t) => t.supplierId === sup.id);
              const stmt = buildPartyStatementByCurrency(supTxs, sup.defaultCurrency);
              const payableBalance = Math.max(0, stmt.totalCredit - stmt.totalDebit);
              const supContracts = snapshot.contracts.filter((c) => c.supplierId === sup.id);
              const isHighlighted = selectedEntityId === sup.id;
              const isDualRole = isSupplierLinkedToCustomer(sup);

              return (
                <div
                  key={sup.id}
                  data-testid={`supplier-card-${sup.id}`}
                  className={`bg-white rounded-xl ${density.cardPad} flex flex-col justify-between space-y-4 transition-all ${
                    isHighlighted
                      ? 'border-2 border-[#C9A84C] ring-2 ring-[#C9A84C]/30 shadow-md'
                      : 'border border-[#E2E0D8]'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between text-xs font-mono">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-[#6E1423]">{sup.code}</span>
                        {sup.dataSource === 'PRODUCTION' ? (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200 font-sans">
                            تشغيلي حقيقي
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200 font-sans">
                            نموذجي أولي
                          </span>
                        )}
                        {isDualRole && (
                          <span
                            data-testid={`dual-role-badge-${sup.id}`}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#6E1423]/10 text-[#6E1423] border border-[#6E1423]/25 font-sans"
                          >
                            <Repeat2 className="w-3 h-3" />
                            <span>عميل ومورد</span>
                          </span>
                        )}
                      </div>
                      <span className="text-[#0D684E] font-bold">
                        {sup.isActive === false ? 'مؤرشف' : 'نشط'} · {sup.defaultCurrency}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#0F1D3A] mt-1.5">{sup.tradeName}</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {sup.contactPerson ? `المسؤول: ${sup.contactPerson} · ` : ''}
                      {sup.city ? `${sup.city} — ` : ''}
                      {sup.country}
                      {sup.phone ? (
                        <>
                          {' · '}هاتف: <span className="font-mono">{sup.phone}</span>
                        </>
                      ) : null}
                    </p>
                    <p className="text-xs text-slate-500 mt-1">شروط الدفع: {sup.paymentTerms}</p>

                    {/* Supplier Financial Summary */}
                    <div className="mt-4 grid grid-cols-3 gap-2 bg-[#FAF8F5] p-3 rounded-xl border border-[#E2E0D8] text-xs font-mono tabular-nums">
                      <div>
                        <span className="font-sans text-[11px] text-slate-500 block">إجمالي التوريد</span>
                        <span className="font-bold text-[#0F1D3A]">
                          {formatMoney(stmt.totalCredit, sup.defaultCurrency)}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[11px] text-slate-500 block">المدفوع للمورد</span>
                        <span className="font-bold text-[#0D684E]">
                          {formatMoney(stmt.totalDebit, sup.defaultCurrency)}
                        </span>
                      </div>
                      <div>
                        <span className="font-sans text-[11px] text-slate-500 block">الرصيد المستحق</span>
                        <span className="font-bold text-[#6E1423]">
                          {formatMoney(payableBalance, sup.defaultCurrency)}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E2E0D8] space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-slate-600">العقود المرتبطة: {supContracts.length}</span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          data-testid={`open-supplier-drawer-${sup.id}`}
                          onClick={() => {
                            setInspectedSupplierId(sup.id);
                            setSupplierDrawerOpen(true);
                          }}
                          className="text-[#0F1D3A] hover:text-[#6E1423] font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#6E1423]" />
                          <span>الملف الكامل</span>
                        </button>
                        {isDualRole && sup.linkedCustomerId && (
                          <button
                            type="button"
                            data-testid={`view-linked-customer-${sup.id}`}
                            onClick={() => onNavigate('CUSTOMERS', sup.linkedCustomerId || undefined)}
                            className="text-[#0D684E] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>عرض ملف العميل</span>
                          </button>
                        )}
                        {canEditSuppliers && (
                          <button
                            type="button"
                            data-testid={`edit-supplier-btn-${sup.id}`}
                            onClick={() => openEditSupplierModal(sup)}
                            className="text-slate-600 hover:text-[#0F1D3A] font-semibold flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>تعديل</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onNavigate('FINANCE', sup.id)}
                          className="text-[#6E1423] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                        >
                          <span>كشف الحساب</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {onQuickAction && (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => onQuickAction({ type: 'CREATE_CONTRACT', supplierId: sup.id })}
                          className="py-1.5 px-2.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-slate-200 text-[#0F1D3A] font-semibold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <FilePlus2 className="w-3.5 h-3.5 text-[#6E1423]" />
                          <span>+ عقد جديد</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            onQuickAction({
                              type: 'RECORD_PAYMENT',
                              partyId: sup.id,
                              direction: 'OUTBOUND_TO_SUPPLIER',
                            })
                          }
                          className="py-1.5 px-2.5 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Wallet className="w-3.5 h-3.5 text-[#C9A84C]" />
                          <span>سداد دفعة</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div data-testid="suppliers-smart-table" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs">
                <thead className="bg-[#0F1D3A] text-white">
                  <tr>
                    {suppliersWorkspace.orderedVisibleColumns.map((col) => (
                      <th
                        key={col.columnId}
                        data-testid={`suppliers-col-header-${col.columnId}`}
                        style={{
                          width: `${col.widthPx}px`,
                          minWidth: `${col.widthPx}px`,
                          maxWidth: `${col.widthPx}px`,
                        }}
                        className={density.tableCellPad}
                      >
                        {col.schema.labelAr}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredSuppliers.map((sup) => {
                    const supTxs = snapshot.supplierTransactions.filter((t) => t.supplierId === sup.id);
                    const stmt = buildPartyStatementByCurrency(supTxs, sup.defaultCurrency);
                    const payableBalance = Math.max(0, stmt.totalCredit - stmt.totalDebit);
                    const isDualRole = isSupplierLinkedToCustomer(sup);
                    return (
                      <tr key={sup.id} data-testid={`supplier-card-${sup.id}`} className="hover:bg-slate-50">
                        {suppliersWorkspace.orderedVisibleColumns.map((col) => {
                          const cellStyle = {
                            width: `${col.widthPx}px`,
                            minWidth: `${col.widthPx}px`,
                            maxWidth: `${col.widthPx}px`,
                          };
                          switch (col.columnId) {
                            case 'codeCurrency':
                              return (
                                <td
                                  key={col.columnId}
                                  style={cellStyle}
                                  className={`${density.tableCellPad} font-mono font-bold text-[#6E1423]`}
                                >
                                  <div>{sup.code} · {sup.defaultCurrency}</div>
                                  {isDualRole && (
                                    <span
                                      data-testid={`dual-role-badge-${sup.id}`}
                                      className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#6E1423]/10 text-[#6E1423] font-sans"
                                    >
                                      عميل ومورد
                                    </span>
                                  )}
                                </td>
                              );
                            case 'supplierName':
                              return (
                                <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                  <div className="font-bold text-[#0F1D3A]">{sup.tradeName}</div>
                                  <div className="text-[11px] text-slate-500">{sup.paymentTerms}</div>
                                </td>
                              );
                            case 'contactPhone':
                              return (
                                <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                  <div>{sup.contactPerson}</div>
                                  <div className="font-mono text-[11px] text-slate-500">{sup.phone}</div>
                                </td>
                              );
                            case 'totalSupply':
                              return (
                                <td
                                  key={col.columnId}
                                  style={cellStyle}
                                  className={`${density.tableCellPad} font-mono tabular-nums font-semibold`}
                                >
                                  {formatMoney(stmt.totalCredit, sup.defaultCurrency)}
                                </td>
                              );
                            case 'totalPaid':
                              return (
                                <td
                                  key={col.columnId}
                                  style={cellStyle}
                                  className={`${density.tableCellPad} font-mono tabular-nums text-[#0D684E] font-semibold`}
                                >
                                  {formatMoney(stmt.totalDebit, sup.defaultCurrency)}
                                </td>
                              );
                            case 'payableBalance':
                              return (
                                <td
                                  key={col.columnId}
                                  style={cellStyle}
                                  className={`${density.tableCellPad} font-mono tabular-nums text-[#6E1423] font-bold`}
                                >
                                  {formatMoney(payableBalance, sup.defaultCurrency)}
                                </td>
                              );
                            case 'actions':
                              return (
                                <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <button
                                      type="button"
                                      data-testid={`open-supplier-drawer-${sup.id}`}
                                      onClick={() => {
                                        setInspectedSupplierId(sup.id);
                                        setSupplierDrawerOpen(true);
                                      }}
                                      className="px-2 py-1 rounded bg-[#0F1D3A] text-white font-semibold text-[11px] cursor-pointer"
                                    >
                                      الملف الكامل
                                    </button>
                                    {isDualRole && sup.linkedCustomerId && (
                                      <button
                                        type="button"
                                        data-testid={`view-linked-customer-${sup.id}`}
                                        onClick={() => onNavigate('CUSTOMERS', sup.linkedCustomerId || undefined)}
                                        className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-[#0D684E] font-semibold text-[11px] cursor-pointer"
                                      >
                                        عرض ملف العميل
                                      </button>
                                    )}
                                    {canEditSuppliers && (
                                      <button
                                        type="button"
                                        data-testid={`edit-supplier-btn-${sup.id}`}
                                        onClick={() => openEditSupplierModal(sup)}
                                        className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                                      >
                                        تعديل
                                      </button>
                                    )}
                                    {onQuickAction && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onQuickAction({
                                            type: 'RECORD_PAYMENT',
                                            partyId: sup.id,
                                            direction: 'OUTBOUND_TO_SUPPLIER',
                                          })
                                        }
                                        className="px-2 py-1 rounded bg-[#6E1423] text-white font-semibold text-[11px] cursor-pointer"
                                      >
                                        سداد
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => onNavigate('FINANCE', sup.id)}
                                      className="px-2 py-1 rounded bg-[#FAF8F5] border border-slate-300 text-[#0F1D3A] font-semibold text-[11px] cursor-pointer"
                                    >
                                      كشف الحساب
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

        {/* Section 4.C: Supplier Full Profile Drawer with 5 Organized Tabs & State Preservation */}
        <ContextualSideDrawer
          open={supplierDrawerOpen}
          onClose={() => setSupplierDrawerOpen(false)}
          title={inspectedSupplier ? `ملف المورد: ${inspectedSupplier.tradeName}` : 'ملف المورد'}
          subtitle={
            inspectedSupplier
              ? `${inspectedSupplier.code} · العملة: ${inspectedSupplier.defaultCurrency} · المسؤول: ${inspectedSupplier.contactPerson}`
              : undefined
          }
          testId="supplier-details-drawer"
        >
          {inspectedSupplier && inspectedSupStmt && (
            <div className="space-y-4">
              {/* 5 Tabs as specified in Section 4.C */}
              <div className="flex flex-wrap items-center gap-1 p-1.5 bg-[#FAF8F5] rounded-xl border border-slate-200 text-xs">
                {(
                  [
                    { id: 'BASIC', label: '1. البيانات الأساسية' },
                    { id: 'CONTRACTS', label: `2. العقود والعروض (${inspectedSupContracts.length + inspectedSupRequests.length})` },
                    { id: 'BOOKINGS', label: `3. الحجوزات والتوريدات (${inspectedSupReservations.length})` },
                    { id: 'FINANCE', label: '4. الحسابات والرصيد' },
                    { id: 'HISTORY', label: `5. السجل التاريخي (${inspectedSupPayments.length})` },
                    { id: 'ATTACHMENTS', label: '6. الوثائق والمرفقات' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    data-testid={`supplier-drawer-tab-${t.id.toLowerCase()}`}
                    onClick={() => setSupplierDrawerTab(t.id)}
                    className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                      supplierDrawerTab === t.id ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:bg-white'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* 1. BASIC INFO */}
              <div className={supplierDrawerTab === 'BASIC' ? 'space-y-3' : 'hidden'}>
                {isSupplierLinkedToCustomer(inspectedSupplier) && inspectedSupplier.linkedCustomerId && (
                  <div
                    data-testid="supplier-drawer-dual-role-banner"
                    className="p-3 rounded-xl bg-[#6E1423]/5 border border-[#6E1423]/25 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-[#6E1423] flex items-center gap-1.5">
                        <Repeat2 className="w-3.5 h-3.5" />
                        <span>شريك تجاري مزدوج الدور (عميل ومورد)</span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        الحالة:{' '}
                        <strong>
                          {getRelationshipStatusLabelAr(
                            inspectedSupplier.partnerRelationshipId
                              ? relationshipById.get(inspectedSupplier.partnerRelationshipId)?.status
                              : undefined
                          )}
                        </strong>{' '}
                        · دفتر الذمم الدائنة مستقل كلياً عن ذمم العميل دون أي مقاصة تلقائية.
                      </p>
                    </div>
                    <button
                      type="button"
                      data-testid="drawer-view-linked-customer-btn"
                      onClick={() => {
                        const targetId = inspectedSupplier.linkedCustomerId;
                        setSupplierDrawerOpen(false);
                        if (targetId) onNavigate('CUSTOMERS', targetId);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Link2 className="w-3.5 h-3.5 text-[#C9A84C]" />
                      <span>عرض ملف العميل</span>
                    </button>
                  </div>
                )}
                <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-1.5">
                  <div>
                    <span className="text-slate-500">الاسم التجاري والقانوني:</span>{' '}
                    <strong className="text-[#0F1D3A]">{inspectedSupplier.tradeName}</strong> ({inspectedSupplier.legalName})
                  </div>
                  <div>
                    <span className="text-slate-500">مسؤول التواصل:</span> {inspectedSupplier.contactPerson || '—'} ·{' '}
                    <span className="font-mono">{inspectedSupplier.phone || '—'}</span>
                    {inspectedSupplier.email ? (
                      <>
                        {' · '}
                        <span className="font-mono">{inspectedSupplier.email}</span>
                      </>
                    ) : null}
                  </div>
                  <div>
                    <span className="text-slate-500">الدولة والمدينة والعنوان:</span>{' '}
                    {[inspectedSupplier.country, inspectedSupplier.city, inspectedSupplier.address]
                      .filter(Boolean)
                      .join(' — ') || '—'}
                  </div>
                  {(inspectedSupplier.registrationNumber || inspectedSupplier.taxId) && (
                    <div className="font-mono text-[11px]">
                      {inspectedSupplier.registrationNumber && (
                        <span>السجل التجاري: {inspectedSupplier.registrationNumber}</span>
                      )}
                      {inspectedSupplier.registrationNumber && inspectedSupplier.taxId ? ' · ' : ''}
                      {inspectedSupplier.taxId && <span>الرقم الضريبي: {inspectedSupplier.taxId}</span>}
                    </div>
                  )}
                  <div>
                    <span className="text-slate-500">شروط الدفع:</span> {inspectedSupplier.paymentTerms}
                  </div>
                  <div>
                    <span className="text-slate-500">سياسة الإلغاء:</span> {inspectedSupplier.cancellationPolicy}
                  </div>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-white">
                  <label className="block font-semibold text-slate-600 mb-1">
                    مسودة ملاحظة تفاوضية على المورد (تحفظ عند الانتقال بين التبويبات):
                  </label>
                  <input
                    type="text"
                    data-testid="supplier-drawer-note-draft-input"
                    value={supplierNoteDraft}
                    onChange={(e) => setSupplierNoteDraft(e.target.value)}
                    placeholder="سجل ملاحظة تفاوض أو متابعة مع المورد..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-1.5"
                  />
                </div>
              </div>

              {/* 2. CONTRACTS & OFFERS */}
              <div className={supplierDrawerTab === 'CONTRACTS' ? 'space-y-3' : 'hidden'}>
                <h4 className="font-bold text-[#0F1D3A]">العقود المبرمة ({inspectedSupContracts.length})</h4>
                {inspectedSupContracts.map((c) => (
                  <div
                    key={c.id}
                    className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#6E1423]">{c.contractNumber}</span> ·{' '}
                      <span>{formatDate(c.startDate)} إلى {formatDate(c.endDate)}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSupplierDrawerOpen(false);
                        onNavigate('CONTRACTS', c.id);
                      }}
                      className="text-[#0F1D3A] font-bold hover:underline cursor-pointer"
                    >
                      عرض العقد
                    </button>
                  </div>
                ))}
                <h4 className="font-bold text-[#0F1D3A] pt-2">
                  طلبات وعروض التوريد ({inspectedSupRequests.length})
                </h4>
                {inspectedSupRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-2.5 rounded-lg bg-white border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#0F1D3A]">{req.requestNumber}</span> · حجز:{' '}
                      <span className="font-mono">{req.reservationNumber}</span>
                    </div>
                    <span className="font-mono font-bold text-[#0D684E]">
                      {formatMoney(req.supplierQuotedTotal, req.currency)} ({req.status})
                    </span>
                  </div>
                ))}
              </div>

              {/* 3. BOOKINGS & SUPPLIES */}
              <div className={supplierDrawerTab === 'BOOKINGS' ? 'space-y-2' : 'hidden'}>
                <h4 className="font-bold text-[#0F1D3A]">
                  الحجوزات الموردة عبر هذا المورد ({inspectedSupReservations.length})
                </h4>
                {inspectedSupReservations.map((r) => (
                  <div
                    key={r.id}
                    className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#0F1D3A]">{r.reservationNumber}</span> ·{' '}
                      <span>{r.leadGuestName}</span>
                      <div className="text-[11px] text-slate-500 font-mono">
                        تكلفة التوريد: {formatMoney(r.totalSupplyCost, r.currency)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSupplierDrawerOpen(false);
                        onNavigate('RESERVATIONS', r.id);
                      }}
                      className="text-[#6E1423] font-bold hover:underline cursor-pointer"
                    >
                      فتح الحجز
                    </button>
                  </div>
                ))}
              </div>

              {/* 4. ACCOUNTS & BALANCE */}
              <div className={supplierDrawerTab === 'FINANCE' ? 'space-y-3' : 'hidden'}>
                <div className="grid grid-cols-3 gap-2 bg-[#FAF8F5] p-3 rounded-xl border border-slate-200 font-mono">
                  <div>
                    <span className="font-sans text-[11px] text-slate-500 block">إجمالي التوريد</span>
                    <strong className="text-[#0F1D3A]">
                      {formatMoney(inspectedSupStmt.totalCredit, inspectedSupplier.defaultCurrency)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-slate-500 block">المدفوع للمورد</span>
                    <strong className="text-[#0D684E]">
                      {formatMoney(inspectedSupStmt.totalDebit, inspectedSupplier.defaultCurrency)}
                    </strong>
                  </div>
                  <div>
                    <span className="font-sans text-[11px] text-slate-500 block">الرصيد المستحق</span>
                    <strong className="text-[#6E1423]">
                      {formatMoney(inspectedSupPayable, inspectedSupplier.defaultCurrency)}
                    </strong>
                  </div>
                </div>
                <div className="space-y-1.5 max-h-56 overflow-y-auto">
                  {inspectedSupStmt.lines.map((row) => (
                    <div
                      key={row.id}
                      className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between"
                    >
                      <div>
                        <div className="font-semibold text-[#0F1D3A]">{row.description}</div>
                        <div className="text-[11px] text-slate-500 font-mono">
                          {formatDate(row.date)} · {row.referenceNumber}
                        </div>
                      </div>
                      <div className="text-left font-mono">
                        <div className={row.credit > 0 ? 'text-[#6E1423] font-bold' : 'text-[#0D684E] font-bold'}>
                          {row.credit > 0
                            ? `+${formatMoney(row.credit, row.currency)}`
                            : `-${formatMoney(row.debit, row.currency)}`}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 5. HISTORICAL RECORD */}
              <div className={supplierDrawerTab === 'HISTORY' ? 'space-y-2' : 'hidden'}>
                <h4 className="font-bold text-[#0F1D3A]">
                  سندات السداد الصادرة للمورد ({inspectedSupPayments.length})
                </h4>
                {inspectedSupPayments.length > 0 ? (
                  inspectedSupPayments.map((p) => (
                    <div
                      key={p.id}
                      className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between font-mono"
                    >
                      <div>
                        <span className="font-bold text-[#0F1D3A]">{p.referenceNumber}</span> · {formatDate(p.date)}
                      </div>
                      <span className="font-bold text-[#0D684E]">{formatMoney(p.amount, p.currency)}</span>
                    </div>
                  ))
                ) : (
                  <p className="text-slate-500">لا توجد سندات سداد مسجلة لهذا المورد بعد.</p>
                )}
              </div>

              <div className={supplierDrawerTab === 'ATTACHMENTS' ? 'space-y-3' : 'hidden'}>
                <EntityAttachmentsPanel
                  snapshot={snapshot}
                  entityType="SUPPLIER"
                  entityId={inspectedSupplier.id}
                  referenceCode={inspectedSupplier.code}
                  entityDisplayName={inspectedSupplier.tradeName}
                  compact
                />
              </div>
            </div>
          )}
        </ContextualSideDrawer>

        <UnifiedModal
          open={showAddModal}
          onClose={() => setShowAddModal(false)}
          title={editingId ? 'تعديل بيانات المورد الفندقي' : 'إضافة مورد فندقي جديد'}
          subtitle="سجل شركات التوريد والوسطاء وشروط الدفع والتعامل المالي"
          maxWidth="lg"
          testId="supplier-form-modal"
          footer={
            <>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                form="supplier-form"
                disabled={supIsSubmitting}
                data-testid="supplier-form-submit-btn"
                className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] transition-colors cursor-pointer shadow-xs disabled:opacity-50"
              >
                {editingId ? 'حفظ التعديلات' : 'حفظ المورد'}
              </button>
            </>
          }
        >
          <form id="supplier-form" onSubmit={handleAddSupplier} className="space-y-3.5 text-xs">
            {editingId &&
              snapshot.suppliers.find((s) => s.id === editingId)?.linkedCustomerId && (
                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium">
                  هذا المورد مرتبط بوكالة أسفار مزدوجة الدور: تعديل حقول الهوية المشتركة (الاسم، السجل، الضريبي، الهاتف، البريد، الدولة، المدينة، العنوان، المسؤول، الموقع) يتزامن تلقائياً مع ملف العميل، بينما تبقى العملة وشروط الدفع مستقلة تماماً.
                  {!canEditLinkedSharedIdentity && (
                    <span className="block text-rose-700 font-bold mt-1">
                      ملاحظة: صلاحيتك الحالية لا تشمل تعديل الهوية المشتركة للدورين معاً.
                    </span>
                  )}
                </div>
              )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  الاسم التجاري للمورد <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  data-testid="supplier-form-tradename-input"
                  value={supTradeName}
                  onChange={(e) => setSupTradeName(e.target.value)}
                  placeholder="مثال: شركة طيبة للتوريد الفندقي"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الاسم القانوني (اختياري)</label>
                <input
                  type="text"
                  data-testid="supplier-form-legalname-input"
                  value={supLegalName}
                  onChange={(e) => setSupLegalName(e.target.value)}
                  placeholder="الاسم الرسمي في السجل التجاري"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الشخص المسؤول</label>
                <input
                  type="text"
                  data-testid="supplier-form-contact-input"
                  value={supPerson}
                  onChange={(e) => setSupPerson(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">العملة المعتمدة للمورد</label>
                <select
                  data-testid="supplier-form-currency-select"
                  value={supCurrency}
                  onChange={(e) => setSupCurrency(e.target.value as CurrencyCode)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                >
                  <option value="SAR">SAR — الريال السعودي</option>
                  <option value="MAD">MAD — الدرهم المغربي</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الدولة (مستقلة عن العملة)</label>
                <input
                  type="text"
                  data-testid="supplier-form-country-input"
                  value={supCountry}
                  onChange={(e) => setSupCountry(e.target.value)}
                  placeholder="مثال: المملكة المغربية أو المملكة العربية السعودية"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
                <input
                  type="text"
                  data-testid="supplier-form-city-input"
                  value={supCity}
                  onChange={(e) => setSupCity(e.target.value)}
                  placeholder="المدينة"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الهاتف / واتساب</label>
                <input
                  type="text"
                  data-testid="supplier-form-phone-input"
                  value={supPhone}
                  onChange={(e) => setSupPhone(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
                <input
                  type="email"
                  data-testid="supplier-form-email-input"
                  value={supEmail}
                  onChange={(e) => setSupEmail(e.target.value)}
                  placeholder="name@company.com"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">رقم السجل التجاري</label>
                <input
                  type="text"
                  data-testid="supplier-form-reg-input"
                  value={supRegistrationNumber}
                  onChange={(e) => setSupRegistrationNumber(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الرقم الضريبي</label>
                <input
                  type="text"
                  data-testid="supplier-form-tax-input"
                  value={supTaxId}
                  onChange={(e) => setSupTaxId(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">الموقع الإلكتروني</label>
                <input
                  type="text"
                  data-testid="supplier-form-website-input"
                  value={supWebsite}
                  onChange={(e) => setSupWebsite(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">العنوان</label>
                <input
                  type="text"
                  data-testid="supplier-form-address-input"
                  value={supAddress}
                  onChange={(e) => setSupAddress(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-700 mb-1">شروط الدفع للمورد</label>
                <input
                  type="text"
                  data-testid="supplier-form-payment-terms-input"
                  value={supPaymentTerms}
                  onChange={(e) => setSupPaymentTerms(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
                />
              </div>
            </div>
            {formError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{formError}</span>
              </div>
            )}
          </form>
        </UnifiedModal>
      </div>
    );
  }

  // ============================================================================
  // 3. CUSTOMERS & TRAVEL AGENCIES (Section 4.A, 4.D & 4.E)
  // ============================================================================
  const inspectedCustomer =
    snapshot.customers.find((c) => c.id === inspectedCustomerId) ?? filteredCustomers[0] ?? null;
  const inspectedCustTxs = inspectedCustomer
    ? snapshot.customerTransactions.filter((t) => t.customerId === inspectedCustomer.id)
    : [];
  const inspectedCustStmt = inspectedCustomer
    ? buildPartyStatementByCurrency(inspectedCustTxs, inspectedCustomer.preferredCurrency)
    : null;
  const inspectedCustCreditSummary = inspectedCustomer
    ? calculateCustomerCreditSummaryPure({
        customer: inspectedCustomer,
        customerTransactions: snapshot.customerTransactions,
        reservations: snapshot.reservations,
      })
    : null;
  const inspectedCustOverrides = inspectedCustomer
    ? (snapshot.creditOverrideApprovals ?? []).filter((a) => a.customerId === inspectedCustomer.id)
    : [];
  const inspectedCustBookings = inspectedCustomer
    ? snapshot.reservations.filter((r) => r.customerId === inspectedCustomer.id)
    : [];
  const inspectedCustPayments = inspectedCustomer
    ? snapshot.payments.filter((p) => p.partyId === inspectedCustomer.id)
    : [];
  const activeUser = irmRepository.getActiveUser();

  const agenciesCount = filteredCustomers.filter((c) => c.type === 'TRAVEL_AGENCY').length;
  const directIndividualsCount = filteredCustomers.filter((c) => c.type !== 'TRAVEL_AGENCY').length;
  const totalCustomerReceivableSar = filteredCustomers
    .filter((c) => c.preferredCurrency === 'SAR')
    .reduce((acc, c) => {
      const txs = snapshot.customerTransactions.filter((t) => t.customerId === c.id);
      const stmt = buildPartyStatementByCurrency(txs, 'SAR');
      return acc + Math.max(0, stmt.closingBalance);
    }, 0);
  const totalCustomerReceivableMad = filteredCustomers
    .filter((c) => c.preferredCurrency === 'MAD')
    .reduce((acc, c) => {
      const txs = snapshot.customerTransactions.filter((t) => t.customerId === c.id);
      const stmt = buildPartyStatementByCurrency(txs, 'MAD');
      return acc + Math.max(0, stmt.closingBalance);
    }, 0);

  return (
    <div className={density.sectionGap} data-testid="customers-module">
      <div
        className={`flex flex-wrap items-center justify-between gap-4 bg-white ${density.cardPad} rounded-xl border border-[#E2E0D8]`}
      >
        <div>
          <h2 className="text-lg font-bold text-[#0F1D3A]">
            إدارة العملاء ووكالات الأسفار (Customers & Travel Agencies)
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            سجل مستقل للعملاء الأفراد ووكالات الأسفار مع حسابات وأرصدة مشتقة آلياً من الحركات المالية المسجلة
          </p>
        </div>
        {canCreateCustomers && (
          <button
            type="button"
            data-testid="add-customer-btn"
            onClick={openAddCustomerModal}
            className="px-4 py-2 rounded-lg bg-[#0F1D3A] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#C9A84C]" />
            <span>إضافة عميل / وكالة جديدة</span>
          </button>
        )}
      </div>

      {/* Customers & Agencies Executive KPI Strip */}
      <div
        data-testid="customers-kpi-strip"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <EnterpriseKpiCard
          label="العملاء والوكالات"
          value={`${filteredCustomers.length}`}
          subtext={`من أصل ${snapshot.customers.length} حساب مسجل`}
          tone="navy"
          compact
        />
        <EnterpriseKpiCard
          label="وكالات الأسفار / الأفراد"
          value={`${agenciesCount} وكالة · ${directIndividualsCount} فرد`}
          subtext="تصنيف الحسابات التجارية"
          tone="emerald"
          compact
        />
        <EnterpriseKpiCard
          label="إجمالي الحجوزات المرتبطة"
          value={`${snapshot.reservations.length}`}
          subtext="حجوزات مرتبطة بملفات العملاء"
          tone="gold"
          compact
        />
        <EnterpriseKpiCard
          label="الأرصدة المدينة (SAR / MAD)"
          value={formatMoney(totalCustomerReceivableSar, 'SAR')}
          secondaryValue={formatMoney(totalCustomerReceivableMad, 'MAD')}
          subtext="الذمم المستحقة للتحصيل"
          tone={totalCustomerReceivableSar > 0 || totalCustomerReceivableMad > 0 ? 'burgundy' : 'emerald'}
          compact
        />
      </div>

      <EnterpriseWorkspaceToolbar
        testIdPrefix="customers-workspace"
        systemPresets={CUSTOMERS_PRESETS}
        activePresetId={customerPresetFilter}
        onSelectPreset={(preset) => {
          setCustomerPresetFilter(preset.id);
          if (preset.id === 'DUAL_ROLE') setRoleFilter('DUAL_ROLE');
          else if (preset.id === 'ALL') setRoleFilter('ALL');
          customersWorkspace.setActiveSavedViewId(null);
        }}
        savedViews={customersWorkspace.savedViews}
        activeSavedViewId={customersWorkspace.activeSavedViewId}
        onApplySavedView={(view) => customersWorkspace.applySavedView(view)}
        onSaveCurrentView={(nameAr, setAsDefault) =>
          customersWorkspace.handleSaveCurrentView({
            nameAr,
            filters: { preset: customerPresetFilter, roleFilter, dataSourceFilter },
            searchQuery,
            setAsDefault,
          })
        }
        onRenameSavedView={customersWorkspace.handleRenameSavedView}
        onDuplicateSavedView={customersWorkspace.handleDuplicateSavedView}
        onSetDefaultSavedView={customersWorkspace.handleSetDefaultSavedView}
        onDeleteSavedView={customersWorkspace.handleDeleteSavedView}
        columns={customersWorkspace.columns}
        schemaById={customersWorkspace.schemaById}
        onToggleColumn={customersWorkspace.toggleColumnVisibility}
        onMoveColumn={customersWorkspace.moveColumn}
        onResizeColumn={customersWorkspace.resizeColumn}
        onResetColumns={customersWorkspace.resetColumnsToDefault}
        viewMode={viewMode}
        onViewModeChange={(next) => {
          setViewMode(next);
          customersWorkspace.handleSetViewMode(next);
        }}
        densityMode={densityMode}
        onDensityModeChange={setDensityMode}
        activeFilterChips={[
          ...(customerPresetFilter !== 'ALL'
            ? [
                {
                  id: 'preset',
                  labelAr: `المنظور: ${CUSTOMERS_PRESETS.find((p) => p.id === customerPresetFilter)?.nameAr ?? customerPresetFilter}`,
                  onRemove: () => {
                    setCustomerPresetFilter('ALL');
                    setRoleFilter('ALL');
                  },
                },
              ]
            : []),
          ...(searchQuery.trim()
            ? [
                {
                  id: 'search',
                  labelAr: `بحث: "${searchQuery}"`,
                  onRemove: () => setSearchQuery(''),
                },
              ]
            : []),
        ]}
        onClearAllFilters={() => {
          setCustomerPresetFilter('ALL');
          setDataSourceFilter('ALL');
          setRoleFilter('ALL');
          setSearchQuery('');
          customersWorkspace.setActiveSavedViewId(null);
        }}
      />

      <EnterpriseFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="ابحث باسم العميل أو الوكالة أو المدينة..."
        activeFiltersCount={(dataSourceFilter !== 'ALL' ? 1 : 0) + (roleFilter !== 'ALL' ? 1 : 0) + (customerPresetFilter !== 'ALL' ? 1 : 0)}
        onResetFilters={() => {
          setCustomerPresetFilter('ALL');
          setDataSourceFilter('ALL');
          setRoleFilter('ALL');
          setSearchQuery('');
        }}
        actions={renderViewModeSwitcher()}
      >
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 p-1 bg-white rounded-xl border border-[#E2E0D8] text-xs">
            <button
              type="button"
              onClick={() => setDataSourceFilter('ALL')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                dataSourceFilter === 'ALL' ? 'bg-[#0F1D3A] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              الكل ({snapshot.customers.length})
            </button>
            <button
              type="button"
              onClick={() => setDataSourceFilter('PRODUCTION')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                dataSourceFilter === 'PRODUCTION'
                  ? 'bg-[#0D684E] text-white font-bold'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              تشغيلي حقيقي ({snapshot.customers.filter((c) => c.dataSource === 'PRODUCTION').length})
            </button>
            <button
              type="button"
              onClick={() => setDataSourceFilter('SEED')}
              className={`px-3 py-1.5 rounded-lg font-medium cursor-pointer ${
                dataSourceFilter === 'SEED' ? 'bg-amber-700 text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              نموذجي أولي ({snapshot.customers.filter((c) => c.dataSource !== 'PRODUCTION').length})
            </button>
          </div>
          {canViewSuppliers && (
            <div
              data-testid="customer-role-filter-group"
              className="flex items-center gap-1 p-1 bg-white rounded-xl border border-[#E2E0D8] text-xs"
            >
              <button
                type="button"
                data-testid="customer-role-filter-all"
                onClick={() => setRoleFilter('ALL')}
                className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                  roleFilter === 'ALL' ? 'bg-[#0F1D3A] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                جميع الأدوار
              </button>
              <button
                type="button"
                data-testid="customer-role-filter-single"
                onClick={() => setRoleFilter('SINGLE_ROLE')}
                className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                  roleFilter === 'SINGLE_ROLE' ? 'bg-[#0F1D3A] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                عميل فقط
              </button>
              <button
                type="button"
                data-testid="customer-role-filter-dual"
                onClick={() => setRoleFilter('DUAL_ROLE')}
                className={`px-2.5 py-1.5 rounded-lg font-medium cursor-pointer ${
                  roleFilter === 'DUAL_ROLE' ? 'bg-[#6E1423] text-white font-bold' : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                شريك مزدوج (عميل ومورد)
              </button>
            </div>
          )}
        </div>
      </EnterpriseFilterBar>

      {selectedEntityId && snapshot.customers.some((c) => c.id === selectedEntityId) && (
        <div className="flex items-center justify-between gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border border-[#C9A84C]/60 text-xs text-[#0F1D3A] font-semibold">
          <span>
            نتيجة البحث المحددة: {snapshot.customers.find((c) => c.id === selectedEntityId)?.fullName}
          </span>
          {onClearSelection && (
            <button
              type="button"
              onClick={onClearSelection}
              className="inline-flex items-center gap-1 text-[#6E1423] hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>إلغاء التمييز</span>
            </button>
          )}
        </div>
      )}

      {filteredCustomers.length === 0 ? (
        <EmptyState
          icon={Search}
          title="لا يوجد عملاء أو وكالات مطابقة للبحث أو التصفية"
          description={
            searchQuery
              ? `لم يتم العثور على أي عميل يطابق "${searchQuery}". جرّب مسح نص البحث أو إضافة عميل جديد.`
              : 'لم يتم تسجيل أي عملاء أو وكالات أسفار حتى الآن في قاعدة البيانات المحلية.'
          }
          action={
            searchQuery
              ? {
                  label: 'إلغاء البحث وعرض كل العملاء',
                  onClick: () => setSearchQuery(''),
                }
              : {
                  label: '+ إضافة عميل/وكالة جديدة',
                  onClick: openAddCustomerModal,
                  icon: Plus,
                }
          }
        />
      ) : viewMode === 'CARDS' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {filteredCustomers.map((cust) => {
            const custTxs = snapshot.customerTransactions.filter((t) => t.customerId === cust.id);
            const stmt = buildPartyStatementByCurrency(custTxs, cust.preferredCurrency);
            const custBookings = snapshot.reservations.filter((r) => r.customerId === cust.id);
            const isHighlighted = selectedEntityId === cust.id;
            const isDualRole = isCustomerLinkedToSupplier(cust);
            const exposure = calculateCustomerCreditExposureForCurrencyPure({
              customer: cust,
              currency: cust.preferredCurrency,
              customerTransactions: snapshot.customerTransactions,
              reservations: snapshot.reservations,
            });
            const creditBadgeClass =
              exposure.status === 'OVER_LIMIT'
                ? 'bg-rose-100 text-rose-900 border-rose-300'
                : exposure.status === 'AT_LIMIT' || exposure.status === 'NEAR_LIMIT' || exposure.status === 'NO_LIMIT_DEFINED'
                  ? 'bg-amber-100 text-amber-900 border-amber-300'
                  : 'bg-emerald-100 text-emerald-900 border-emerald-300';
            const creditBarClass =
              exposure.status === 'OVER_LIMIT'
                ? 'bg-rose-600'
                : exposure.status === 'AT_LIMIT' || exposure.status === 'NEAR_LIMIT'
                  ? 'bg-amber-500'
                  : 'bg-[#0D684E]';
            const reminderText =
              stmt.closingBalance > 0
                ? buildPaymentReminderText({
                    customer: cust,
                    balance: stmt.closingBalance,
                    currency: cust.preferredCurrency,
                    businessProfile: snapshot.businessProfile,
                  })
                : '';

            return (
              <div
                key={cust.id}
                data-testid={`customer-card-${cust.id}`}
                className={`bg-white rounded-xl ${density.cardPad} flex flex-col justify-between space-y-4 transition-all ${
                  isHighlighted
                    ? 'border-2 border-[#C9A84C] ring-2 ring-[#C9A84C]/30 shadow-md'
                    : 'border border-[#E2E0D8]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-xs gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-mono font-bold text-[#6E1423]">{cust.code}</span>
                      {cust.dataSource === 'PRODUCTION' ? (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          تشغيلي حقيقي
                        </span>
                      ) : (
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-amber-50 text-amber-800 border border-amber-200">
                          نموذجي أولي
                        </span>
                      )}
                      {isDualRole && (
                        <span
                          data-testid={`dual-role-badge-${cust.id}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#6E1423]/10 text-[#6E1423] border border-[#6E1423]/25"
                        >
                          <Repeat2 className="w-3 h-3" />
                          <span>عميل ومورد</span>
                        </span>
                      )}
                    </div>
                    <span className="font-semibold text-[#0F1D3A] shrink-0">
                      {cust.type === 'TRAVEL_AGENCY' ? 'وكالة أسفار شريكة' : 'عميل فردي'} · {cust.preferredCurrency}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-[#0F1D3A] mt-1.5">{cust.fullName}</h3>
                  <p className="text-xs text-slate-600 mt-0.5">
                    {[cust.city, cust.country].filter(Boolean).join(' — ')}
                    {cust.phone ? (
                      <>
                        {' · '}هاتف: <span className="font-mono">{cust.phone}</span>
                      </>
                    ) : null}
                  </p>

                  <div className="mt-4 grid grid-cols-3 gap-2 bg-[#FAF8F5] p-3 rounded-xl border border-[#E2E0D8] text-xs font-mono tabular-nums">
                    <div>
                      <span className="font-sans text-[11px] text-slate-500 block">قيمة الحجوزات</span>
                      <span className="font-bold text-[#0F1D3A]">
                        {formatMoney(stmt.totalDebit, cust.preferredCurrency)}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-[11px] text-slate-500 block">المحصّل</span>
                      <span className="font-bold text-[#0D684E]">
                        {formatMoney(stmt.totalCredit, cust.preferredCurrency)}
                      </span>
                    </div>
                    <div>
                      <span className="font-sans text-[11px] text-slate-500 block">الرصيد المدين</span>
                      <span className="font-bold text-[#6E1423]">
                        {formatMoney(stmt.closingBalance, cust.preferredCurrency)}
                      </span>
                    </div>
                  </div>

                  {/* Command 28 Credit Limit & Exposure Meter */}
                  <div
                    data-testid={`customer-credit-box-${cust.id}`}
                    className="mt-2.5 p-2.5 rounded-xl border border-[#E2E0D8] bg-white space-y-1.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#0F1D3A]">الرقابة الائتمانية ({cust.preferredCurrency})</span>
                      <span className={`px-2 py-0.5 rounded-full border font-bold text-[10px] ${creditBadgeClass}`}>
                        {getCreditStatusLabelAr(exposure.status)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums">
                      <div>
                        <span className="font-sans text-[10px] text-slate-500 block">الحد</span>
                        <strong className="text-[#0F1D3A]">{formatMoney(exposure.creditLimit, cust.preferredCurrency)}</strong>
                      </div>
                      <div>
                        <span className="font-sans text-[10px] text-slate-500 block">المكشوف</span>
                        <strong className="text-[#6E1423]">{formatMoney(exposure.usedCredit, cust.preferredCurrency)}</strong>
                      </div>
                      <div>
                        <span className="font-sans text-[10px] text-slate-500 block">
                          {exposure.overLimitAmount > 0 ? 'التجاوز' : 'المتاح'}
                        </span>
                        <strong className={exposure.overLimitAmount > 0 ? 'text-rose-700' : 'text-[#0D684E]'}>
                          {exposure.overLimitAmount > 0
                            ? formatMoney(exposure.overLimitAmount, cust.preferredCurrency)
                            : formatMoney(exposure.remainingCredit, cust.preferredCurrency)}
                        </strong>
                      </div>
                    </div>
                    {exposure.creditLimit > 0 && (
                      <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full ${creditBarClass}`}
                          style={{ width: `${Math.min(100, Math.max(0, exposure.utilizationPercent))}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E2E0D8] space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-600">إجمالي الحجوزات: {custBookings.length}</span>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        data-testid={`open-customer-drawer-${cust.id}`}
                        onClick={() => {
                          setInspectedCustomerId(cust.id);
                          setLimitCurrency(cust.preferredCurrency);
                          setLimitDraft(
                            String(
                              calculateCustomerCreditExposureForCurrencyPure({
                                customer: cust,
                                currency: cust.preferredCurrency,
                                customerTransactions: snapshot.customerTransactions,
                                reservations: snapshot.reservations,
                              }).creditLimit
                            )
                          );
                          setLimitReason('');
                          setLimitFeedback(null);
                          setOverrideFeedback(null);
                          setCustomerDrawerOpen(true);
                        }}
                        className="text-[#0F1D3A] hover:text-[#6E1423] font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#6E1423]" />
                        <span>الملف الكامل</span>
                      </button>
                      {isDualRole && cust.linkedSupplierId && (
                        <button
                          type="button"
                          data-testid={`view-linked-supplier-${cust.id}`}
                          onClick={() => onNavigate('SUPPLIERS', cust.linkedSupplierId || undefined)}
                          className="text-[#0D684E] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Link2 className="w-3.5 h-3.5" />
                          <span>عرض ملف المورد</span>
                        </button>
                      )}
                      {!cust.linkedSupplierId && cust.type === 'TRAVEL_AGENCY' && canActivateSupplierRole && (
                        <button
                          type="button"
                          data-testid={`activate-supplier-role-${cust.id}`}
                          onClick={() => openActivateSupplierModal(cust)}
                          className="text-[#6E1423] hover:underline font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Repeat2 className="w-3.5 h-3.5" />
                          <span>تفعيل كمورد</span>
                        </button>
                      )}
                      {canEditCustomers && (
                        <button
                          type="button"
                          data-testid={`edit-customer-btn-${cust.id}`}
                          onClick={() => openEditCustomerModal(cust)}
                          className="text-slate-600 hover:text-[#0F1D3A] font-semibold flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>تعديل</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onNavigate('FINANCE', cust.id)}
                        className="text-[#6E1423] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>كشف الحساب</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {onQuickAction && (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onQuickAction({ type: 'CREATE_RESERVATION', customerId: cust.id })}
                        className="py-1.5 px-2.5 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2e56] text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5 text-[#C9A84C]" />
                        <span>+ حجز جديد</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onQuickAction({
                            type: 'RECORD_PAYMENT',
                            partyId: cust.id,
                            direction: 'INBOUND_FROM_CUSTOMER',
                          })
                        }
                        className="py-1.5 px-2.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Wallet className="w-3.5 h-3.5 text-[#C9A84C]" />
                        <span>تحصيل دفعة</span>
                      </button>
                    </div>
                  )}
                  {stmt.closingBalance > 0 && (
                    <div className="flex items-center gap-2 pt-0.5">
                      <a
                        href={buildWhatsAppHref(cust.phone, reminderText)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 py-1.5 px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-[#0D684E] font-semibold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>تذكير سداد واتساب</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => copyTextWithFeedback(reminderText, 'تم نسخ رسالة التذكير بالسداد')}
                        title="نسخ رسالة التذكير بالسداد"
                        className="py-1.5 px-2.5 rounded-lg bg-[#FAF8F5] hover:bg-slate-100 border border-slate-200 text-slate-700 font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        <span>نسخ</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div data-testid="customers-smart-table" className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-right text-xs">
              <thead className="bg-[#0F1D3A] text-white">
                <tr>
                  {customersWorkspace.orderedVisibleColumns.map((col) => (
                    <th
                      key={col.columnId}
                      data-testid={`customers-col-header-${col.columnId}`}
                      style={{
                        width: `${col.widthPx}px`,
                        minWidth: `${col.widthPx}px`,
                        maxWidth: `${col.widthPx}px`,
                      }}
                      className={density.tableCellPad}
                    >
                      {col.schema.labelAr}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredCustomers.map((cust) => {
                  const custTxs = snapshot.customerTransactions.filter((t) => t.customerId === cust.id);
                  const stmt = buildPartyStatementByCurrency(custTxs, cust.preferredCurrency);
                  const exp = calculateCustomerCreditExposureForCurrencyPure({
                    customer: cust,
                    currency: cust.preferredCurrency,
                    customerTransactions: snapshot.customerTransactions,
                    reservations: snapshot.reservations,
                  });
                  const isDualRole = isCustomerLinkedToSupplier(cust);
                  return (
                    <tr key={cust.id} data-testid={`customer-card-${cust.id}`} className="hover:bg-slate-50">
                      {customersWorkspace.orderedVisibleColumns.map((col) => {
                        const cellStyle = {
                          width: `${col.widthPx}px`,
                          minWidth: `${col.widthPx}px`,
                          maxWidth: `${col.widthPx}px`,
                        };
                        switch (col.columnId) {
                          case 'codeType':
                            return (
                              <td
                                key={col.columnId}
                                style={cellStyle}
                                className={`${density.tableCellPad} font-mono font-bold text-[#6E1423]`}
                              >
                                <div>{cust.code}</div>
                                <div className="font-sans text-[10px] text-slate-500">
                                  {cust.type === 'TRAVEL_AGENCY' ? 'وكالة سفر' : 'عميل فردي'} ({cust.preferredCurrency})
                                </div>
                                {isDualRole && (
                                  <span
                                    data-testid={`dual-role-badge-${cust.id}`}
                                    className="inline-flex items-center gap-0.5 mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-[#6E1423]/10 text-[#6E1423] font-sans"
                                  >
                                    عميل ومورد
                                  </span>
                                )}
                              </td>
                            );
                          case 'customerName':
                            return (
                              <td
                                key={col.columnId}
                                style={cellStyle}
                                className={`${density.tableCellPad} font-bold text-[#0F1D3A]`}
                              >
                                {cust.fullName}
                              </td>
                            );
                          case 'cityPhone':
                            return (
                              <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                <div>{cust.city}</div>
                                <div className="font-mono text-[11px] text-slate-500">{cust.phone}</div>
                              </td>
                            );
                          case 'totalBookingsValue':
                            return (
                              <td
                                key={col.columnId}
                                style={cellStyle}
                                className={`${density.tableCellPad} font-mono tabular-nums font-semibold`}
                              >
                                {formatMoney(stmt.totalDebit, cust.preferredCurrency)}
                              </td>
                            );
                          case 'totalCollected':
                            return (
                              <td
                                key={col.columnId}
                                style={cellStyle}
                                className={`${density.tableCellPad} font-mono tabular-nums text-[#0D684E] font-semibold`}
                              >
                                {formatMoney(stmt.totalCredit, cust.preferredCurrency)}
                              </td>
                            );
                          case 'receivableBalance':
                            return (
                              <td
                                key={col.columnId}
                                style={cellStyle}
                                className={`${density.tableCellPad} font-mono tabular-nums text-[#6E1423] font-bold`}
                              >
                                {formatMoney(stmt.closingBalance, cust.preferredCurrency)}
                              </td>
                            );
                          case 'creditExposure':
                            return (
                              <td
                                key={col.columnId}
                                style={cellStyle}
                                data-testid={`customer-credit-box-${cust.id}`}
                                className={`${density.tableCellPad} font-mono tabular-nums`}
                              >
                                <div className="font-bold text-[#0F1D3A]">
                                  سقف: {formatMoney(exp.creditLimit, cust.preferredCurrency)}
                                </div>
                                <div className="text-[10px] font-sans">
                                  {getCreditStatusLabelAr(exp.status)} · متاح:{' '}
                                  <span className="font-mono">{formatMoney(exp.remainingCredit, cust.preferredCurrency)}</span>
                                </div>
                              </td>
                            );
                          case 'actions':
                            return (
                              <td key={col.columnId} style={cellStyle} className={density.tableCellPad}>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <button
                                    type="button"
                                    data-testid={`open-customer-drawer-${cust.id}`}
                                    onClick={() => {
                                      setInspectedCustomerId(cust.id);
                                      setLimitCurrency(cust.preferredCurrency);
                                      setLimitDraft(String(exp.creditLimit));
                                      setLimitReason('');
                                      setLimitFeedback(null);
                                      setOverrideFeedback(null);
                                      setCustomerDrawerOpen(true);
                                    }}
                                    className="px-2 py-1 rounded bg-[#0F1D3A] text-white font-semibold text-[11px] cursor-pointer"
                                  >
                                    الملف الكامل
                                  </button>
                                  {isDualRole && cust.linkedSupplierId && (
                                    <button
                                      type="button"
                                      data-testid={`view-linked-supplier-${cust.id}`}
                                      onClick={() => onNavigate('SUPPLIERS', cust.linkedSupplierId || undefined)}
                                      className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-[#0D684E] font-semibold text-[11px] cursor-pointer"
                                    >
                                      عرض ملف المورد
                                    </button>
                                  )}
                                  {!cust.linkedSupplierId &&
                                    cust.type === 'TRAVEL_AGENCY' &&
                                    canActivateSupplierRole && (
                                      <button
                                        type="button"
                                        data-testid={`activate-supplier-role-${cust.id}`}
                                        onClick={() => openActivateSupplierModal(cust)}
                                        className="px-2 py-1 rounded bg-[#6E1423]/10 border border-[#6E1423]/25 text-[#6E1423] font-semibold text-[11px] cursor-pointer"
                                      >
                                        تفعيل كمورد
                                      </button>
                                    )}
                                  {canEditCustomers && (
                                    <button
                                      type="button"
                                      data-testid={`edit-customer-btn-${cust.id}`}
                                      onClick={() => openEditCustomerModal(cust)}
                                      className="px-2 py-1 rounded bg-slate-100 text-slate-700 font-semibold text-[11px] cursor-pointer"
                                    >
                                      تعديل
                                    </button>
                                  )}
                                  {onQuickAction && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        onQuickAction({
                                          type: 'RECORD_PAYMENT',
                                          partyId: cust.id,
                                          direction: 'INBOUND_FROM_CUSTOMER',
                                        })
                                      }
                                      className="px-2 py-1 rounded bg-[#0D684E] text-white font-semibold text-[11px] cursor-pointer"
                                    >
                                      تحصيل
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onNavigate('FINANCE', cust.id)}
                                    className="px-2 py-1 rounded bg-[#FAF8F5] border border-slate-300 text-[#0F1D3A] font-semibold text-[11px] cursor-pointer"
                                  >
                                    كشف الحساب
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

      {/* Section 4.D: Customer Full Profile Drawer with 5 Organized Tabs & State Preservation */}
      <ContextualSideDrawer
        open={customerDrawerOpen}
        onClose={() => setCustomerDrawerOpen(false)}
        title={inspectedCustomer ? `ملف العميل: ${inspectedCustomer.fullName}` : 'ملف العميل'}
        subtitle={
          inspectedCustomer
            ? `${inspectedCustomer.code} · ${inspectedCustomer.type === 'TRAVEL_AGENCY' ? 'وكالة أسفار' : 'عميل فردي'} · العملة: ${inspectedCustomer.preferredCurrency}`
            : undefined
        }
        testId="customer-details-drawer"
      >
        {inspectedCustomer && inspectedCustStmt && (
          <div className="space-y-4">
            {/* 5 Tabs as specified in Section 4.D */}
            <div className="flex flex-wrap items-center gap-1 p-1.5 bg-[#FAF8F5] rounded-xl border border-slate-200 text-xs">
              {(
                [
                  { id: 'BASIC', label: '1. البيانات الأساسية' },
                  { id: 'BOOKINGS', label: `2. الحجوزات المرتبطة (${inspectedCustBookings.length})` },
                  { id: 'STATEMENT', label: '3. كشف الحساب' },
                  { id: 'PAYMENTS', label: `4. الدفعات والتحصيلات (${inspectedCustPayments.length})` },
                  { id: 'HISTORY', label: '5. الملاحظات والسجل التاريخي' },
                  { id: 'ATTACHMENTS', label: '6. الوثائق والمرفقات' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  data-testid={`customer-drawer-tab-${t.id.toLowerCase()}`}
                  onClick={() => setCustomerDrawerTab(t.id)}
                  className={`px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                    customerDrawerTab === t.id ? 'bg-[#0F1D3A] text-white' : 'text-slate-600 hover:bg-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* 1. BASIC INFO & MULTI-CURRENCY CREDIT CONTROL */}
            <div className={customerDrawerTab === 'BASIC' ? 'space-y-3' : 'hidden'}>
              {isCustomerLinkedToSupplier(inspectedCustomer) && inspectedCustomer.linkedSupplierId ? (
                <div
                  data-testid="customer-drawer-dual-role-banner"
                  className="p-3 rounded-xl bg-[#6E1423]/5 border border-[#6E1423]/25 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-[#6E1423] flex items-center gap-1.5">
                      <Repeat2 className="w-3.5 h-3.5" />
                      <span>شريك تجاري مزدوج الدور (عميل ومورد)</span>
                    </div>
                    <p className="text-[11px] text-slate-600">
                      الحالة:{' '}
                      <strong>
                        {getRelationshipStatusLabelAr(
                          inspectedCustomer.partnerRelationshipId
                            ? relationshipById.get(inspectedCustomer.partnerRelationshipId)?.status
                            : undefined
                        )}
                      </strong>{' '}
                      · دفتر الذمم المدينة مستقل كلياً عن ذمم المورد دون أي مقاصة تلقائية.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="drawer-view-linked-supplier-btn"
                    onClick={() => {
                      const targetId = inspectedCustomer.linkedSupplierId;
                      setCustomerDrawerOpen(false);
                      if (targetId) onNavigate('SUPPLIERS', targetId);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>عرض ملف المورد</span>
                  </button>
                </div>
              ) : inspectedCustomer.type === 'TRAVEL_AGENCY' &&
                !inspectedCustomer.linkedSupplierId &&
                canActivateSupplierRole ? (
                <div
                  data-testid="customer-drawer-activate-supplier-banner"
                  className="p-3 rounded-xl bg-[#FAF8F5] border border-[#E2E0D8] flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="font-bold text-[#0F1D3A]">وكالة أسفار (دور عميل فقط حالياً)</div>
                    <p className="text-[11px] text-slate-600">
                      يمكنك تفعيل دور المورد لهذه الوكالة أو ربطها بمورد قائم دون تكرار البيانات الأساسية.
                    </p>
                  </div>
                  <button
                    type="button"
                    data-testid="drawer-activate-supplier-role-btn"
                    onClick={() => openActivateSupplierModal(inspectedCustomer)}
                    className="px-3 py-1.5 rounded-lg bg-[#6E1423] text-white font-semibold hover:bg-rose-900 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Repeat2 className="w-3.5 h-3.5 text-[#C9A84C]" />
                    <span>تفعيل دور المورد / ربط بمورد</span>
                  </button>
                </div>
              ) : null}

              <div className="p-3.5 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-1.5">
                <div>
                  <span className="text-slate-500">الاسم الكامل / الوكالة:</span>{' '}
                  <strong className="text-[#0F1D3A]">{inspectedCustomer.fullName}</strong>
                  {inspectedCustomer.legalName && inspectedCustomer.legalName !== inspectedCustomer.fullName && (
                    <span className="text-slate-500"> ({inspectedCustomer.legalName})</span>
                  )}
                </div>
                <div>
                  <span className="text-slate-500">المدينة والدولة:</span>{' '}
                  {[inspectedCustomer.city, inspectedCustomer.country].filter(Boolean).join(' — ') || '—'}
                </div>
                <div className="font-mono">
                  <span className="font-sans text-slate-500">الهاتف / البريد:</span> {inspectedCustomer.phone || '—'}
                  {inspectedCustomer.email ? ` · ${inspectedCustomer.email}` : ''}
                </div>
                {(inspectedCustomer.registrationNumber || inspectedCustomer.taxId) && (
                  <div className="font-mono text-[11px]">
                    {inspectedCustomer.registrationNumber && (
                      <span>السجل التجاري: {inspectedCustomer.registrationNumber}</span>
                    )}
                    {inspectedCustomer.registrationNumber && inspectedCustomer.taxId ? ' · ' : ''}
                    {inspectedCustomer.taxId && <span>الرقم الضريبي: {inspectedCustomer.taxId}</span>}
                  </div>
                )}
                <div>
                  <span className="text-slate-500">شروط السداد:</span> {inspectedCustomer.paymentTerms}
                </div>
              </div>

              {/* Per-Currency Credit Summary (SAR & MAD strictly isolated) */}
              {inspectedCustCreditSummary && (
                <div
                  data-testid="customer-drawer-credit-summary"
                  className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5"
                >
                  <div className="font-bold text-[#0F1D3A] text-xs">
                    الملخص الائتماني متعدد العملات (SAR / MAD معزولان كلياً)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {(['SAR', 'MAD'] as const).map((cur) => {
                      const exp = inspectedCustCreditSummary.byCurrency[cur];
                      return (
                        <div key={cur} className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 space-y-1 text-[11px]">
                          <div className="flex items-center justify-between">
                            <span className="font-mono font-bold text-[#0F1D3A]">{cur}</span>
                            <span className="font-bold text-[#6E1423]">{getCreditStatusLabelAr(exp.status)}</span>
                          </div>
                          <div className="flex justify-between font-mono">
                            <span className="font-sans text-slate-500">الحد الائتماني:</span>
                            <strong>{formatMoney(exp.creditLimit, cur)}</strong>
                          </div>
                          <div className="flex justify-between font-mono">
                            <span className="font-sans text-slate-500">المكشوف المستخدم:</span>
                            <strong className="text-[#6E1423]">{formatMoney(exp.usedCredit, cur)}</strong>
                          </div>
                          <div className="flex justify-between font-mono">
                            <span className="font-sans text-slate-500">المتاح المتبقي:</span>
                            <strong className="text-[#0D684E]">{formatMoney(exp.remainingCredit, cur)}</strong>
                          </div>
                          {exp.overLimitAmount > 0 && (
                            <div className="flex justify-between font-mono text-rose-700 font-bold">
                              <span className="font-sans">التجاوز الحالي:</span>
                              <strong>{formatMoney(exp.overLimitAmount, cur)}</strong>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Audited Credit Limit Update Form */}
              <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5 text-xs">
                <div className="font-bold text-[#0F1D3A]">
                  تعديل حد الائتمان الموثق (يتطلب صلاحية اعتماد وسبباً موثقاً)
                </div>
                {canApproveCredit ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">العملة</label>
                        <select
                          data-testid="drawer-credit-limit-currency"
                          value={limitCurrency}
                          onChange={(e) => {
                            const nextCur = e.target.value as CurrencyCode;
                            setLimitCurrency(nextCur);
                            const exp = calculateCustomerCreditExposureForCurrencyPure({
                              customer: inspectedCustomer,
                              currency: nextCur,
                              customerTransactions: snapshot.customerTransactions,
                              reservations: snapshot.reservations,
                            });
                            setLimitDraft(String(exp.creditLimit));
                            setLimitFeedback(null);
                          }}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
                        >
                          <option value="SAR">SAR</option>
                          <option value="MAD">MAD</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          الحد الجديد ({limitCurrency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          data-testid="drawer-credit-limit-input"
                          value={limitDraft}
                          onChange={(e) => setLimitDraft(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 font-mono font-bold"
                        />
                      </div>
                    </div>
                    <input
                      type="text"
                      data-testid="drawer-credit-limit-reason"
                      value={limitReason}
                      onChange={(e) => setLimitReason(e.target.value)}
                      placeholder="سبب تعديل الحد الائتماني (إلزامي لسجل التدقيق)..."
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5"
                    />
                    <button
                      type="button"
                      data-testid="drawer-credit-limit-save-btn"
                      onClick={async () => {
                        setLimitFeedback(null);
                        const num = Number(limitDraft);
                        if (!Number.isFinite(num) || num < 0) {
                          setLimitFeedback({ ok: false, text: 'يرجى إدخال حد ائتماني صحيح أكبر من أو يساوي صفر.' });
                          return;
                        }
                        if (!limitReason.trim()) {
                          setLimitFeedback({ ok: false, text: 'يرجى كتابة سبب تعديل الحد الائتماني.' });
                          return;
                        }
                        const res = await irmRepository.updateCustomerCreditLimit({
                          customerId: inspectedCustomer.id,
                          currency: limitCurrency,
                          newCreditLimit: num,
                          reason: limitReason.trim(),
                          expectedCustomerVersion: inspectedCustomer.version,
                          idempotencyKey: `IDEM-UI-LIMIT-${inspectedCustomer.id}-${limitCurrency}-${Date.now()}`,
                        });
                        setLimitFeedback({ ok: res.success, text: res.messageAr });
                        if (res.success) {
                          setLimitReason('');
                          toastBus.show(res.messageAr, 'success');
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#0F1D3A] hover:bg-slate-800 text-white font-semibold cursor-pointer"
                    >
                      اعتماد تحديث الحد الائتماني
                    </button>
                    {limitFeedback && (
                      <div
                        className={`p-2 rounded-lg text-[11px] font-semibold ${
                          limitFeedback.ok
                            ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                            : 'bg-rose-50 text-rose-900 border border-rose-200'
                        }`}
                      >
                        {limitFeedback.text}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                    صلاحيتك الحالية لا تخول تعديل حدود الائتمان. هذا الإجراء مقيد بمسؤولي الاعتماد الائتماني والمالية.
                  </p>
                )}
              </div>

              {/* Credit Override Approvals Governance */}
              <div
                data-testid="customer-drawer-credit-overrides"
                className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2 text-xs"
              >
                <div className="font-bold text-[#0F1D3A]">
                  طلبات وموافقات تجاوز الحد الائتماني ({inspectedCustOverrides.length})
                </div>
                {overrideFeedback && (
                  <div
                    className={`p-2 rounded-lg text-[11px] font-semibold ${
                      overrideFeedback.ok
                        ? 'bg-emerald-50 text-emerald-900 border border-emerald-200'
                        : 'bg-rose-50 text-rose-900 border border-rose-200'
                    }`}
                  >
                    {overrideFeedback.text}
                  </div>
                )}
                {inspectedCustOverrides.length === 0 ? (
                  <p className="text-[11px] text-slate-500">لا توجد طلبات تجاوز ائتماني مسجلة لهذا العميل.</p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {inspectedCustOverrides.map((ov) => {
                      const isSelfRequest = ov.requestedByUserId === activeUser?.id;
                      return (
                        <div key={ov.id} className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 space-y-1 text-[11px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-bold text-[#0F1D3A]">{ov.id}</span>
                            <span className="px-2 py-0.5 rounded-full bg-white border border-slate-300 font-bold text-[10px]">
                              {ov.status}
                            </span>
                          </div>
                          <div className="font-mono">
                            الالتزام المطلوب: {formatMoney(ov.requestedObligationAmount, ov.currency)} · التجاوز:{' '}
                            {formatMoney(ov.projectedExcessAmount, ov.currency)}
                          </div>
                          <div className="text-slate-600">
                            مقدم الطلب: <strong>{ov.requestedByUserName}</strong> · السبب: {ov.reason}
                          </div>
                          {ov.status === 'PENDING' && canApproveCredit && (
                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              <button
                                type="button"
                                disabled={isSelfRequest}
                                data-testid={`approve-credit-override-${ov.id}`}
                                onClick={async () => {
                                  const res = await irmRepository.approveCreditOverride({
                                    approvalId: ov.id,
                                    decisionNotes: 'موافقة ائتمانية معتمدة من المراجع المختص',
                                    expectedVersion: ov.version,
                                    idempotencyKey: `IDEM-UI-OV-APP-${ov.id}`,
                                  });
                                  setOverrideFeedback({ ok: res.success, text: res.messageAr });
                                }}
                                className="px-2.5 py-1 rounded bg-[#0D684E] text-white font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                اعتماد التجاوز
                              </button>
                              <button
                                type="button"
                                disabled={isSelfRequest}
                                data-testid={`reject-credit-override-${ov.id}`}
                                onClick={async () => {
                                  const res = await irmRepository.rejectCreditOverride({
                                    approvalId: ov.id,
                                    decisionNotes: 'رفض طلب التجاوز الائتماني',
                                    expectedVersion: ov.version,
                                    idempotencyKey: `IDEM-UI-OV-REJ-${ov.id}`,
                                  });
                                  setOverrideFeedback({ ok: res.success, text: res.messageAr });
                                }}
                                className="px-2.5 py-1 rounded bg-rose-700 text-white font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                              >
                                رفض
                              </button>
                              {isSelfRequest && (
                                <span className="text-[10px] text-rose-700 font-semibold">
                                  فصل المهام: لا يمكن لمنشئ الطلب اعتماده لنفسه
                                </span>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* 2. LINKED BOOKINGS */}
            <div className={customerDrawerTab === 'BOOKINGS' ? 'space-y-2' : 'hidden'}>
              <h4 className="font-bold text-[#0F1D3A]">
                الحجوزات المرتبطة بالعميل ({inspectedCustBookings.length})
              </h4>
              {inspectedCustBookings.map((r) => (
                <div
                  key={r.id}
                  className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between"
                >
                  <div>
                    <span className="font-mono font-bold text-[#0F1D3A]">{r.reservationNumber}</span> ·{' '}
                    <span>{r.leadGuestName}</span>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {formatDate(r.checkIn)} — {formatDate(r.checkOut)} | الإجمالي:{' '}
                      {formatMoney(r.totalSellAmount, r.currency)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomerDrawerOpen(false);
                      onNavigate('RESERVATIONS', r.id);
                    }}
                    className="text-[#6E1423] font-bold hover:underline cursor-pointer"
                  >
                    فتح الحجز
                  </button>
                </div>
              ))}
            </div>

            {/* 3. STATEMENT OF ACCOUNT */}
            <div className={customerDrawerTab === 'STATEMENT' ? 'space-y-3' : 'hidden'}>
              <div className="grid grid-cols-3 gap-2 bg-[#FAF8F5] p-3 rounded-xl border border-slate-200 font-mono">
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">قيمة الحجوزات</span>
                  <strong className="text-[#0F1D3A]">
                    {formatMoney(inspectedCustStmt.totalDebit, inspectedCustomer.preferredCurrency)}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">المحصّل</span>
                  <strong className="text-[#0D684E]">
                    {formatMoney(inspectedCustStmt.totalCredit, inspectedCustomer.preferredCurrency)}
                  </strong>
                </div>
                <div>
                  <span className="font-sans text-[11px] text-slate-500 block">الرصيد المتبقي</span>
                  <strong className="text-[#6E1423]">
                    {formatMoney(inspectedCustStmt.closingBalance, inspectedCustomer.preferredCurrency)}
                  </strong>
                </div>
              </div>
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {inspectedCustStmt.lines.map((row) => (
                  <div
                    key={row.id}
                    className="p-2.5 rounded-lg border border-slate-200 bg-white flex items-center justify-between"
                  >
                    <div>
                      <div className="font-semibold text-[#0F1D3A]">{row.description}</div>
                      <div className="text-[11px] text-slate-500 font-mono">
                        {formatDate(row.date)} · {row.referenceNumber}
                      </div>
                    </div>
                    <div className="text-left font-mono">
                      <div className={row.debit > 0 ? 'text-[#6E1423] font-bold' : 'text-[#0D684E] font-bold'}>
                        {row.debit > 0
                          ? `+${formatMoney(row.debit, row.currency)}`
                          : `-${formatMoney(row.credit, row.currency)}`}
                      </div>
                      <div className="text-[10px] text-slate-500">
                        الرصيد: {formatMoney(row.runningBalance, row.currency)}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 4. PAYMENTS & COLLECTIONS */}
            <div className={customerDrawerTab === 'PAYMENTS' ? 'space-y-2' : 'hidden'}>
              <h4 className="font-bold text-[#0F1D3A]">
                سندات التحصيل الواردة من العميل ({inspectedCustPayments.length})
              </h4>
              {inspectedCustPayments.length > 0 ? (
                inspectedCustPayments.map((p) => (
                  <div
                    key={p.id}
                    className="p-2.5 rounded-lg bg-[#FAF8F5] border border-slate-200 flex items-center justify-between font-mono"
                  >
                    <div>
                      <span className="font-bold text-[#0F1D3A]">{p.referenceNumber}</span> · {formatDate(p.date)}
                    </div>
                    <span className="font-bold text-[#0D684E]">{formatMoney(p.amount, p.currency)}</span>
                  </div>
                ))
              ) : (
                <p className="text-slate-500">لا توجد سندات تحصيل مسجلة لهذا العميل بعد.</p>
              )}
            </div>

            {/* 5. NOTES & HISTORICAL RECORD */}
            <div className={customerDrawerTab === 'HISTORY' ? 'space-y-3' : 'hidden'}>
              <div className="p-3 rounded-xl bg-[#FAF8F5] border border-slate-200 space-y-2">
                <div className="font-bold text-[#0F1D3A]">ملاحظات وسجل العميل</div>
                <p className="text-slate-600">{inspectedCustomer.notes || 'لا توجد ملاحظات مسجلة مسبقاً.'}</p>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">
                    مسودة متابعة تحصيل العميل (تحفظ أثناء التنقل بين التبويبات):
                  </label>
                  <input
                    type="text"
                    data-testid="customer-drawer-note-draft-input"
                    value={customerNoteDraft}
                    onChange={(e) => setCustomerNoteDraft(e.target.value)}
                    placeholder="سجل ملاحظة متابعة مالية أو ائتمانية..."
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5"
                  />
                </div>
              </div>
            </div>

            {/* 6. CUSTOMER ATTACHMENTS */}
            <div className={customerDrawerTab === 'ATTACHMENTS' ? 'space-y-3' : 'hidden'}>
              <EntityAttachmentsPanel
                snapshot={snapshot}
                entityType="CUSTOMER"
                entityId={inspectedCustomer.id}
                referenceCode={inspectedCustomer.code}
                entityDisplayName={inspectedCustomer.fullName}
                compact
              />
            </div>
          </div>
        )}
      </ContextualSideDrawer>

      <UnifiedModal
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        title={editingId ? 'تعديل ملف العميل أو وكالة الأسفار' : 'إضافة عميل أو وكالة أسفار جديدة'}
        subtitle="سجل الوكالات السياحية والعملاء الأفراد والعملات المعتمدة وحدود الائتمان"
        maxWidth="lg"
        testId="customer-form-modal"
        footer={
          <>
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 transition-colors cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              form="customer-form"
              disabled={custIsSubmitting}
              data-testid="customer-form-submit-btn"
              className="px-5 py-2 rounded-lg bg-[#0F1D3A] text-white font-semibold hover:bg-[#1a2f5e] transition-colors cursor-pointer shadow-xs disabled:opacity-50"
            >
              {editingId ? 'حفظ التعديلات' : 'حفظ ملف العميل'}
            </button>
          </>
        }
      >
        <form id="customer-form" onSubmit={handleAddCustomer} className="space-y-3.5 text-xs">
          {editingId &&
            snapshot.customers.find((c) => c.id === editingId)?.linkedSupplierId && (
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-medium">
                هذه الوكالة شريك مزدوج الدور (عميل ومورد): تعديل حقول الهوية المشتركة يتزامن تلقائياً مع ملف المورد، بينما تبقى حدود الائتمان وشروط السداد والعملة مستقلة لكل دور.
                {!canEditLinkedSharedIdentity && (
                  <span className="block text-rose-700 font-bold mt-1">
                    ملاحظة: صلاحيتك الحالية لا تشمل تعديل الهوية المشتركة للدورين معاً.
                  </span>
                )}
              </div>
            )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">نوع العميل</label>
              <select
                data-testid="customer-form-type-select"
                value={custType}
                onChange={(e) => {
                  const nextType = e.target.value as CustomerType;
                  setCustType(nextType);
                  if (nextType !== 'TRAVEL_AGENCY') setCustAlsoSupplier(false);
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              >
                <option value="TRAVEL_AGENCY">وكالة سفر (Travel Agency)</option>
                <option value="INDIVIDUAL">فرد (Individual)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العملة المفضلة للعميل</label>
              <select
                data-testid="customer-form-currency-select"
                value={custCurrency}
                onChange={(e) => setCustCurrency(e.target.value as CurrencyCode)}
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
                الاسم الكامل / الاسم التجاري للوكالة <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                data-testid="customer-form-name-input"
                value={custName}
                onChange={(e) => setCustName(e.target.value)}
                placeholder="مثال: وكالة البوغاز للسياحة — طنجة"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الاسم القانوني (اختياري)</label>
              <input
                type="text"
                data-testid="customer-form-legalname-input"
                value={custLegalName}
                onChange={(e) => setCustLegalName(e.target.value)}
                placeholder="الاسم الرسمي في السجل التجاري"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الدولة (مستقلة عن العملة)</label>
              <input
                type="text"
                data-testid="customer-form-country-input"
                value={custCountry}
                onChange={(e) => setCustCountry(e.target.value)}
                placeholder="مثال: المملكة المغربية"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">المدينة</label>
              <input
                type="text"
                data-testid="customer-form-city-input"
                value={custCity}
                onChange={(e) => setCustCity(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الشخص المسؤول</label>
              <input
                type="text"
                data-testid="customer-form-contact-input"
                value={custContactPerson}
                onChange={(e) => setCustContactPerson(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الهاتف / واتساب</label>
              <input
                type="text"
                data-testid="customer-form-phone-input"
                value={custPhone}
                onChange={(e) => setCustPhone(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">البريد الإلكتروني (اختياري)</label>
              <input
                type="email"
                data-testid="customer-form-email-input"
                value={custEmail}
                onChange={(e) => setCustEmail(e.target.value)}
                placeholder="name@agency.com"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">السجل التجاري (اختياري)</label>
              <input
                type="text"
                data-testid="customer-form-reg-input"
                value={custRegistrationNumber}
                onChange={(e) => setCustRegistrationNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الرقم الضريبي (اختياري)</label>
              <input
                type="text"
                data-testid="customer-form-tax-input"
                value={custTaxId}
                onChange={(e) => setCustTaxId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">رقم الوثيقة / الرخصة (اختياري)</label>
              <input
                type="text"
                data-testid="customer-form-iddoc-input"
                value={custIdDocumentNumber}
                onChange={(e) => setCustIdDocumentNumber(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">العنوان (اختياري)</label>
              <input
                type="text"
                data-testid="customer-form-address-input"
                value={custAddress}
                onChange={(e) => setCustAddress(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">الموقع الإلكتروني (اختياري)</label>
              <input
                type="text"
                data-testid="customer-form-website-input"
                value={custWebsite}
                onChange={(e) => setCustWebsite(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">شروط السداد للعميل</label>
              <input
                type="text"
                data-testid="customer-form-payment-terms-input"
                value={custPaymentTerms}
                onChange={(e) => setCustPaymentTerms(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                حد الائتمان المعتمد ({custCurrency})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                disabled={!canApproveCredit}
                data-testid="customer-form-credit-limit-input"
                value={custCreditLimit}
                onChange={(e) => setCustCreditLimit(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 font-mono font-bold bg-white disabled:bg-slate-100 disabled:text-slate-500 focus:border-[#0F1D3A] focus:ring-1 focus:ring-[#0F1D3A]"
              />
              {!canApproveCredit && (
                <span className="block text-[10px] text-slate-500 mt-0.5">
                  الافتراضي 0 — تعديل سقف الائتمان يتطلب صلاحية اعتماد ائتماني أو مالي.
                </span>
              )}
            </div>
          </div>

          {/* COMMAND 43: Dual-Role Travel Agency Optional Activation (unchecked by default, RBAC-gated) */}
          {!editingId && custType === 'TRAVEL_AGENCY' && canCreateDualRoleFromCustomer && (
            <div className="p-3 rounded-xl bg-[#FAF8F5] border border-[#C9A84C]/50 space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="customer-form-dual-role-checkbox"
                  checked={custAlsoSupplier}
                  onChange={(e) => {
                    setCustAlsoSupplier(e.target.checked);
                    setCustDuplicateCandidates([]);
                    if (e.target.checked) setCustSupplierCurrency(custCurrency);
                  }}
                  className="mt-0.5 rounded border-slate-300 text-[#6E1423] focus:ring-[#6E1423]"
                />
                <span>
                  <strong className="block text-[#0F1D3A]">
                    هل يمكن التعامل مع هذه الوكالة كمورد أيضاً؟
                  </strong>
                  <span className="block text-[11px] text-slate-600 mt-0.5">
                    سيتم إنشاء سجل مورد مستقل مرتبط بهذه الوكالة بذمة مالية منفصلة تماماً دون تكرار إدخال بيانات التواصل.
                  </span>
                </span>
              </label>
              {custAlsoSupplier && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#E2E0D8]">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">العملة المعتمدة لدور المورد</label>
                    <select
                      data-testid="customer-form-supplier-currency-select"
                      value={custSupplierCurrency}
                      onChange={(e) => setCustSupplierCurrency(e.target.value as CurrencyCode)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white font-mono"
                    >
                      <option value="SAR">SAR — الريال السعودي</option>
                      <option value="MAD">MAD — الدرهم المغربي</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">شروط الدفع لدور المورد</label>
                    <input
                      type="text"
                      data-testid="customer-form-supplier-terms-input"
                      value={custSupplierPaymentTerms}
                      onChange={(e) => setCustSupplierPaymentTerms(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 bg-white"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* COMMAND 43: In-App Duplicate Supplier Candidate Resolution Panel */}
          {custDuplicateCandidates.length > 0 && (
            <div
              data-testid="customer-form-duplicate-resolution-panel"
              className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2.5"
            >
              <div className="font-bold text-amber-900">
                تم العثور على موردين محتملين مطابقين — اختر الإجراء المناسب دون دمج تلقائي:
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {custDuplicateCandidates.map((cand) => {
                  const locked = Boolean(cand.alreadyLinkedToCustomerId);
                  return (
                    <label
                      key={cand.supplierId}
                      className={`flex items-start gap-2 p-2 rounded-lg border text-[11px] ${
                        locked
                          ? 'bg-slate-100 border-slate-200 text-slate-500 cursor-not-allowed'
                          : 'bg-white border-amber-200 cursor-pointer'
                      }`}
                    >
                      <input
                        type="radio"
                        name="cust-dup-supplier"
                        disabled={locked}
                        checked={custSelectedDuplicateSupplierId === cand.supplierId}
                        onChange={() => setCustSelectedDuplicateSupplierId(cand.supplierId)}
                        className="mt-0.5"
                      />
                      <div className="flex-1">
                        <div className="font-bold text-[#0F1D3A]">
                          {cand.tradeName} ({cand.supplierCode})
                        </div>
                        <div className="text-slate-600">
                          أسباب التطابق: {cand.matchReasonsAr.join(' · ')}
                          {locked && ' — (مرتبط مسبقاً بعميل آخر ولا يمكن إعادة ربطه)'}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={!custSelectedDuplicateSupplierId || custIsSubmitting}
                  data-testid="customer-form-confirm-link-existing-btn"
                  onClick={() =>
                    executeCreateCustomerAtomic({
                      duplicateResolutionMode: 'LINK_EXISTING_SUPPLIER',
                      linkToExistingSupplierId: custSelectedDuplicateSupplierId,
                      explicitLinkConfirmation: true,
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#0D684E] text-white font-semibold disabled:opacity-45 cursor-pointer"
                >
                  ربط بالمورد المحدد وإنشاء العميل
                </button>
                <button
                  type="button"
                  disabled={custIsSubmitting}
                  data-testid="customer-form-confirm-create-separate-btn"
                  onClick={() =>
                    executeCreateCustomerAtomic({
                      duplicateResolutionMode: 'CREATE_SEPARATE_SUPPLIER',
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold disabled:opacity-45 cursor-pointer"
                >
                  إنشاء مورد مستقل جديد
                </button>
              </div>
            </div>
          )}

          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{formError}</span>
            </div>
          )}
        </form>
      </UnifiedModal>

      {/* COMMAND 43: Activate Supplier Role / Link Existing Supplier Modal for Existing TRAVEL_AGENCY */}
      <UnifiedModal
        open={Boolean(activateTargetCustomer)}
        onClose={() => setActivateTargetCustomer(null)}
        title="تفعيل دور المورد لوكالة الأسفار"
        subtitle={
          activateTargetCustomer
            ? `الوكالة: ${activateTargetCustomer.fullName} (${activateTargetCustomer.code}) — مع الحفاظ الكامل على استقلالية السجلات والذمم المالية`
            : undefined
        }
        maxWidth="lg"
        testId="activate-supplier-role-modal"
        footer={
          <>
            <button
              type="button"
              onClick={() => setActivateTargetCustomer(null)}
              className="px-4 py-2 rounded-lg bg-slate-100 text-slate-700 font-semibold hover:bg-slate-200 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={activateBusy}
              data-testid="activate-supplier-confirm-btn"
              onClick={() => handleConfirmActivateSupplierRole(false)}
              className="px-5 py-2 rounded-lg bg-[#6E1423] text-white font-semibold hover:bg-rose-900 cursor-pointer disabled:opacity-50"
            >
              {activateMode === 'LINK_EXISTING' ? 'تأكيد الربط بالمورد المحدد' : 'تفعيل وإنشاء ملف مورد مستقل'}
            </button>
          </>
        }
      >
        {activateTargetCustomer && (
          <div className="space-y-3.5 text-xs">
            <div className="flex items-center gap-2 p-1 bg-[#FAF8F5] rounded-xl border border-[#E2E0D8]">
              <button
                type="button"
                data-testid="activate-mode-create-new"
                onClick={() => {
                  setActivateMode('CREATE_NEW');
                  setActivateError(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg font-bold cursor-pointer ${
                  activateMode === 'CREATE_NEW' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                }`}
              >
                إنشاء ملف مورد مستقل جديد
              </button>
              <button
                type="button"
                data-testid="activate-mode-link-existing"
                onClick={() => {
                  setActivateMode('LINK_EXISTING');
                  setActivateError(null);
                }}
                className={`flex-1 py-2 px-3 rounded-lg font-bold cursor-pointer ${
                  activateMode === 'LINK_EXISTING' ? 'bg-[#0F1D3A] text-white' : 'text-slate-600'
                }`}
              >
                ربط بمورد قائم (بدون تكرار)
              </button>
            </div>

            {activateMode === 'CREATE_NEW' ? (
              <div className="space-y-3">
                <p className="text-slate-600">
                  سيتم إنشاء سجل مورد جديد مستقل بهوية التواصل المشتركة لهذه الوكالة دون المساس بمعرف العميل أو حجوزاته أو ذممه المدينة.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">عملة المورد المعتمدة</label>
                    <select
                      data-testid="activate-supplier-currency-select"
                      value={activateSupplierCurrency}
                      onChange={(e) => setActivateSupplierCurrency(e.target.value as CurrencyCode)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white font-mono"
                    >
                      <option value="SAR">SAR — الريال السعودي</option>
                      <option value="MAD">MAD — الدرهم المغربي</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">شروط الدفع للمورد</label>
                    <input
                      type="text"
                      data-testid="activate-supplier-terms-input"
                      value={activateSupplierPaymentTerms}
                      onChange={(e) => setActivateSupplierPaymentTerms(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                    />
                  </div>
                </div>
                {activateCandidates.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                    <div className="font-bold text-amber-900">
                      تنبيه: يوجد موردون قائمون مشابهون في السجل ({activateCandidates.length}):
                    </div>
                    <ul className="list-disc pr-5 text-[11px] text-amber-900 space-y-0.5">
                      {activateCandidates.map((c) => (
                        <li key={c.supplierId}>
                          {c.tradeName} ({c.supplierCode}) — {c.matchReasonsAr.join(' · ')}
                        </li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setActivateMode('LINK_EXISTING')}
                        className="px-3 py-1.5 rounded-lg bg-[#0D684E] text-white font-semibold cursor-pointer"
                      >
                        الانتقال للربط بمورد قائم
                      </button>
                      <button
                        type="button"
                        data-testid="activate-force-create-separate-btn"
                        disabled={activateBusy}
                        onClick={() => handleConfirmActivateSupplierRole(true)}
                        className="px-3 py-1.5 rounded-lg bg-[#0F1D3A] text-white font-semibold cursor-pointer"
                      >
                        متابعة إنشاء مورد مستقل رغم التشابه
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">اختر المورد القائم غير المرتبط</label>
                  <select
                    data-testid="activate-link-supplier-select"
                    value={activateSelectedSupplierId}
                    onChange={(e) => setActivateSelectedSupplierId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 bg-white"
                  >
                    <option value="">— اختر مورداً قائماً —</option>
                    {snapshot.suppliers
                      .filter((s) => !s.linkedCustomerId)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.tradeName} ({s.code}) — {s.defaultCurrency}
                          {s.phone ? ` · ${s.phone}` : ''}
                        </option>
                      ))}
                  </select>
                </div>
                <label className="flex items-start gap-2 p-2.5 rounded-lg bg-amber-50 border border-amber-200 cursor-pointer">
                  <input
                    type="checkbox"
                    data-testid="activate-link-explicit-confirm-checkbox"
                    checked={activateExplicitConfirm}
                    onChange={(e) => setActivateExplicitConfirm(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-[#6E1423]"
                  />
                  <span className="text-[11px] text-amber-950 font-semibold">
                    أؤكد صراحةً أن هذا العميل وهذا المورد يمثلان نفس الكيان التجاري، مع إبقاء المعرفات والذمم المالية منفصلة كلياً.
                  </span>
                </label>
              </div>
            )}

            {activateError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{activateError}</span>
              </div>
            )}
          </div>
        )}
      </UnifiedModal>
    </div>
  );
};
