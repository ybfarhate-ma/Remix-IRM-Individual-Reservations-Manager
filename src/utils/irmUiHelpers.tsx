import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Filter,
  Inbox,
  Info,
  Loader2,
  MoreHorizontal,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import type {
  BookingStatus,
  BusinessProfile,
  CurrencyCode,
  Customer,
  CustomerReservation,
  Hotel,
  PaymentStatus,
  Supplier,
  SupplierBookingRequest,
  SupplierBookingStatus,
  SupplySourceType,
} from '../types/irm';
import { formatDate, formatMoney } from './formatDate';
import { PersonalizedWorkspaceService } from '../services/personalizedWorkspaceService';

// ============================================================================
// 0. ENTERPRISE DESIGN TOKENS CATALOG (COMMAND 38)
// ============================================================================
export const IRM_DESIGN_TOKENS = {
  colors: {
    royalNavy: '#0F1D3A',
    royalNavyElevated: '#16284D',
    burgundy: '#6E1423',
    burgundyHover: '#58101C',
    hotelGold: '#C9A84C',
    emerald: '#0D684E',
    warmIvory: '#FAF8F5',
    softBackground: '#F1EFEA',
    surfaceCard: '#FFFFFF',
    borderSubtle: '#E2E0D8',
    borderHairline: '#E2E0D8',
  },
  typography: {
    fontSans: "'Cairo', 'Plus Jakarta Sans', sans-serif",
    fontMono: "'IBM Plex Mono', monospace",
    tabularClass: 'font-mono tabular-nums',
  },
  densityModes: ['COMFORTABLE', 'STANDARD', 'COMPACT'] as const,
} as const;

// ============================================================================
// 1. ARABIC STATUS LABELS & SEMANTIC STYLES (No raw English enum codes in UI)
// ============================================================================
export interface StatusBadgeSpec {
  labelAr: string;
  className: string;
}

export function getBookingStatusSpec(status: BookingStatus): StatusBadgeSpec {
  switch (status) {
    case 'CONFIRMED':
      return {
        labelAr: 'مؤكد نهائياً',
        className: 'bg-emerald-50 text-[#0D684E] border border-emerald-200',
      };
    case 'TENTATIVE':
      return {
        labelAr: 'مؤقت (تحت المهلة)',
        className: 'bg-amber-50 text-amber-800 border border-amber-300',
      };
    case 'REQUEST':
      return {
        labelAr: 'طلب جديد',
        className: 'bg-sky-50 text-sky-900 border border-sky-200',
      };
    case 'COMPLETED':
      return {
        labelAr: 'مكتمل الإقامة',
        className: 'bg-[#0F1D3A]/10 text-[#0F1D3A] border border-[#0F1D3A]/20',
      };
    case 'CANCELLED':
      return {
        labelAr: 'ملغى',
        className: 'bg-rose-50 text-[#6E1423] border border-rose-200',
      };
    case 'REJECTED':
      return {
        labelAr: 'مرفوض',
        className: 'bg-rose-100 text-rose-900 border border-rose-300',
      };
    case 'EXPIRED':
      return {
        labelAr: 'منتهي المهلة',
        className: 'bg-slate-100 text-slate-600 border border-slate-300',
      };
    case 'NO_SHOW':
      return {
        labelAr: 'لم يحضر (No-Show)',
        className: 'bg-rose-950/10 text-[#6E1423] border border-[#6E1423]/30',
      };
    default:
      return {
        labelAr: status,
        className: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
  }
}

export function getOperationalStatusSpec(status: string): StatusBadgeSpec {
  switch (status) {
    case 'EXPECTED_ARRIVAL':
      return {
        labelAr: 'منتظر الوصول',
        className: 'bg-sky-50 text-sky-900 border border-sky-200',
      };
    case 'CHECKED_IN':
      return {
        labelAr: 'تم الدخول',
        className: 'bg-emerald-50 text-[#0D684E] border border-emerald-200',
      };
    case 'IN_HOUSE':
      return {
        labelAr: 'مقيم حالياً',
        className: 'bg-emerald-100 text-[#0D684E] border border-emerald-300',
      };
    case 'CHECKED_OUT':
      return {
        labelAr: 'غادر الفندق',
        className: 'bg-slate-100 text-slate-700 border border-slate-300',
      };
    case 'NO_SHOW':
      return {
        labelAr: 'لم يحضر (No-Show)',
        className: 'bg-rose-50 text-[#6E1423] border border-rose-300',
      };
    default:
      return {
        labelAr: status,
        className: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
  }
}

export function getPaymentStatusSpec(status: PaymentStatus): StatusBadgeSpec {
  switch (status) {
    case 'PAID':
      return {
        labelAr: 'مسدد بالكامل',
        className: 'bg-emerald-50 text-[#0D684E] border border-emerald-200',
      };
    case 'PARTIALLY_PAID':
      return {
        labelAr: 'مسدد جزئياً',
        className: 'bg-amber-50 text-amber-800 border border-amber-300',
      };
    case 'UNPAID':
      return {
        labelAr: 'غير مسدد',
        className: 'bg-rose-50 text-[#6E1423] border border-rose-200',
      };
    case 'OVERDUE':
      return {
        labelAr: 'متأخر السداد',
        className: 'bg-rose-100 text-rose-900 border border-rose-300',
      };
    case 'PARTIALLY_REFUNDED':
      return {
        labelAr: 'مسترد جزئياً',
        className: 'bg-amber-50 text-amber-900 border border-amber-200',
      };
    case 'REFUNDED':
      return {
        labelAr: 'مسترد بالكامل',
        className: 'bg-slate-100 text-slate-700 border border-slate-300',
      };
    default:
      return {
        labelAr: status,
        className: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
  }
}

export function getSupplyTypeSpec(supplyType: SupplySourceType): StatusBadgeSpec {
  return supplyType === 'CONTRACT'
    ? {
        labelAr: 'من عقد',
        className: 'bg-[#0F1D3A]/8 text-[#0F1D3A] border border-[#0F1D3A]/15',
      }
    : {
        labelAr: 'عند الطلب',
        className: 'bg-[#6E1423]/10 text-[#6E1423] border border-[#6E1423]/20',
      };
}

export function getSupplierRequestStatusSpec(status: SupplierBookingStatus): StatusBadgeSpec {
  switch (status) {
    case 'CONFIRMED':
      return {
        labelAr: 'مؤكد من المورد',
        className: 'bg-emerald-50 text-[#0D684E] border border-emerald-200',
      };
    case 'TENTATIVE':
      return {
        labelAr: 'عرض مؤقت',
        className: 'bg-amber-50 text-amber-800 border border-amber-300',
      };
    case 'REQUEST':
      return {
        labelAr: 'بانتظار رد المورد',
        className: 'bg-sky-50 text-sky-900 border border-sky-200',
      };
    case 'REJECTED':
      return {
        labelAr: 'معتذر / مرفوض',
        className: 'bg-rose-50 text-[#6E1423] border border-rose-200',
      };
    case 'CANCELLED':
      return {
        labelAr: 'ملغى',
        className: 'bg-slate-100 text-slate-600 border border-slate-300',
      };
    case 'EXPIRED':
      return {
        labelAr: 'منتهي المهلة',
        className: 'bg-slate-100 text-slate-600 border border-slate-300',
      };
    default:
      return {
        labelAr: status,
        className: 'bg-slate-100 text-slate-700 border border-slate-200',
      };
  }
}

export type SemanticStatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'navy' | 'gold';

export interface StatusBadgeProps {
  label?: string;
  tone?: SemanticStatusTone;
  spec?: StatusBadgeSpec;
  dot?: boolean;
  mono?: boolean;
  className?: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({
  label = '',
  tone = 'neutral',
  spec,
  dot = false,
  mono = false,
  className = '',
}) => {
  const toneClasses: Record<SemanticStatusTone, string> = {
    success: 'bg-emerald-50 text-[#0D684E] border-emerald-200',
    warning: 'bg-amber-50 text-amber-800 border-amber-300',
    danger: 'bg-rose-50 text-[#6E1423] border-rose-200',
    info: 'bg-sky-50 text-sky-900 border-sky-200',
    neutral: 'bg-slate-100 text-slate-700 border-slate-200',
    navy: 'bg-[#0F1D3A]/10 text-[#0F1D3A] border-[#0F1D3A]/20',
    gold: 'bg-[#FBF7EC] text-[#0F1D3A] border-[#C9A84C]/50',
  };

  const resolvedClass = spec ? spec.className : `border ${toneClasses[tone]}`;
  const resolvedLabel = spec ? spec.labelAr : label;

  return (
    <span
      className={`irm-badge inline-flex items-center gap-1.5 rounded-md text-[11px] font-bold leading-tight whitespace-nowrap ${
        mono ? 'font-mono tabular-nums' : ''
      } ${resolvedClass} ${className}`}
    >
      {dot && <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />}
      <span>{resolvedLabel}</span>
    </span>
  );
};

// ============================================================================
// 2. DATE PRESET HELPERS (Real Today + Offsets)
// ============================================================================
export function getRealTodayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToIso(baseIso: string, deltaDays: number): string {
  const [y, m, d] = baseIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, d || 1));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  const ny = dt.getUTCFullYear();
  const nm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const nd = String(dt.getUTCDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

// ============================================================================
// 3. WHATSAPP & CLIPBOARD MESSAGE BUILDERS FOR HOTEL BROKERS
// ============================================================================
export function sanitizePhoneForWhatsApp(phone?: string): string {
  if (!phone) return '';
  const digits = phone.replace(/[^\d]/g, '');
  if (digits.startsWith('00')) return digits.slice(2);
  return digits;
}

export function buildWhatsAppHref(phone: string | undefined, message: string): string {
  const cleaned = sanitizePhoneForWhatsApp(phone);
  const encoded = encodeURIComponent(message);
  return cleaned ? `https://wa.me/${cleaned}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildCustomerBookingSummaryText(params: {
  reservation: CustomerReservation;
  hotel?: Hotel;
  customer?: Customer;
  businessProfile?: BusinessProfile;
}): string {
  const { reservation, hotel, customer, businessProfile } = params;
  const roomsText = reservation.rooms
    .map((rm) => `• ${rm.roomsCount}× ${rm.roomTypeNameAr} (${rm.mealPlan})`)
    .join('\n');
  const statusAr = getBookingStatusSpec(reservation.status).labelAr;
  const payAr = getPaymentStatusSpec(reservation.paymentStatus).labelAr;

  return [
    `🏨 *تأكيد وملخص حجز فندقي — ${reservation.reservationNumber}*`,
    businessProfile?.tradeNameAr ? `${businessProfile.tradeNameAr}` : '',
    `——————————————`,
    `👤 *النزيل الرئيسي:* ${reservation.leadGuestName}`,
    customer ? `🏢 *العميل / الوكالة:* ${customer.fullName}` : '',
    `🕌 *الفندق:* ${hotel?.nameAr ?? reservation.historicalSnapshot?.hotelNameArAtBooking ?? '—'} (${reservation.city})`,
    `📅 *الدخول:* ${formatDate(reservation.checkIn)}`,
    `📅 *الخروج:* ${formatDate(reservation.checkOut)} (${reservation.nightsCount} ليالٍ)`,
    `🛏️ *الغرف:*\n${roomsText}`,
    `🔖 *رقم تأكيد الفندق (HCN):* ${reservation.supplierConfirmationNumber || 'قيد الإصدار'}`,
    `📌 *حالة الحجز:* ${statusAr} | *السداد:* ${payAr}`,
    `💰 *الإجمالي:* ${formatMoney(reservation.totalSellAmount, reservation.currency)}`,
    reservation.remainingBalance > 0
      ? `⏳ *الرصيد المتبقي:* ${formatMoney(reservation.remainingBalance, reservation.currency)}`
      : `✅ *مسدد بالكامل*`,
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildSupplierRequestText(params: {
  request: SupplierBookingRequest;
  reservation?: CustomerReservation;
  hotel?: Hotel;
  supplier?: Supplier;
  businessProfile?: BusinessProfile;
}): string {
  const { request, reservation, hotel, supplier, businessProfile } = params;
  const roomsText = reservation
    ? reservation.rooms
        .map((rm) => `• ${rm.roomsCount}× ${rm.roomTypeNameAr} (${rm.mealPlan})`)
        .join('\n')
    : `• الغرف المطلوبة حسب مرجع الحجز ${request.reservationNumber}`;

  return [
    `📩 *طلب توفر وتسعير فندقي — ${request.requestNumber}*`,
    supplier ? `السادة / ${supplier.tradeName} المحترمين` : 'تحية طيبة وبعد،',
    `نرجو إفادتنا بالتوفر وأفضل سعر صافٍ للحجز التالي:`,
    `——————————————`,
    `🏨 *الفندق:* ${hotel?.nameAr ?? '—'}`,
    reservation ? `📅 *الدخول:* ${formatDate(reservation.checkIn)} — *الخروج:* ${formatDate(reservation.checkOut)} (${reservation.nightsCount} ليالٍ)` : '',
    reservation ? `👤 *اسم النزيل:* ${reservation.leadGuestName}` : '',
    `🛏️ *تفاصيل الغرف:*\n${roomsText}`,
    request.mealPlanAndServices ? `🍽️ *الوجبات المطلوبة:* ${request.mealPlanAndServices}` : '',
    `🔖 *مرجعنا:* ${request.reservationNumber}`,
    businessProfile?.tradeNameAr ? `مع التحية — ${businessProfile.tradeNameAr}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function buildPaymentReminderText(params: {
  customer: Customer;
  balance: number;
  currency: CurrencyCode;
  businessProfile?: BusinessProfile;
}): string {
  const { customer, balance, currency, businessProfile } = params;
  return [
    `💳 *تذكير بكشف الحساب والرصيد المستحق*`,
    `السادة / ${customer.fullName} المحترمين،`,
    `تحية طيبة وبعد،`,
    `نحيطكم علماً بأن الرصيد القائم حالياً على حسابكم هو: *${formatMoney(balance, currency)}*.`,
    `نرجو التكرم بمراجعة كشف الحساب وتزويدنا بإشعار التحويل البنكي لتحديث رصيدكم فوراً.`,
    businessProfile?.tradeNameAr ? `مع خالص التقدير — ${businessProfile.tradeNameAr}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function copyTextWithFeedback(text: string, successLabel = 'تم النسخ إلى الحافظة'): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    toastBus.show(successLabel, 'success');
    return true;
  } catch {
    toastBus.show('تعذر النسخ التلقائي — يمكنك التحديد والنسخ يدوياً.', 'warning');
    return false;
  }
}

// ============================================================================
// 4. GLOBAL LIGHTWEIGHT TOAST SYSTEM
// ============================================================================
export type ToastTone = 'success' | 'info' | 'warning';

interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

type ToastListener = (items: ToastItem[]) => void;

class ToastBus {
  private items: ToastItem[] = [];
  private listeners = new Set<ToastListener>();

  subscribe(listener: ToastListener): () => void {
    this.listeners.add(listener);
    listener([...this.items]);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const copy = [...this.items];
    this.listeners.forEach((fn) => fn(copy));
  }

  show(message: string, tone: ToastTone = 'success', durationMs = 3400) {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.items = [...this.items.slice(-2), { id, message, tone }];
    this.emit();
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        this.dismiss(id);
      }, durationMs);
    }
  }

  dismiss(id: string) {
    this.items = this.items.filter((t) => t.id !== id);
    this.emit();
  }
}

export const toastBus = new ToastBus();

export const ToastContainer: React.FC = () => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  useEffect(() => {
    return toastBus.subscribe(setToasts);
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed bottom-20 md:bottom-5 start-3 sm:start-5 z-[80] flex flex-col gap-2 max-w-sm w-[calc(100vw-1.5rem)] sm:w-[calc(100vw-2.5rem)] pointer-events-none"
    >
      {toasts.map((t) => {
        const style =
          t.tone === 'success'
            ? 'bg-[#0F1D3A] text-white border-[#C9A84C]'
            : t.tone === 'warning'
              ? 'bg-amber-950 text-amber-50 border-amber-400'
              : 'bg-slate-900 text-white border-sky-400';

        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-center justify-between gap-3 px-4 py-3 rounded-xl border shadow-2xl text-xs font-semibold ${style}`}
          >
            <div className="flex items-center gap-2.5">
              {t.tone === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-[#C9A84C] shrink-0" />
              ) : t.tone === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
              ) : (
                <Info className="w-4 h-4 text-sky-300 shrink-0" />
              )}
              <span className="leading-snug">{t.message}</span>
            </div>
            <button
              type="button"
              onClick={() => toastBus.dismiss(t.id)}
              aria-label="إغلاق الإشعار"
              className="text-white/60 hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};

// ============================================================================
// 5. ADAPTIVE INFORMATION DENSITY SYSTEM (Comfortable | Standard | Compact)
// ============================================================================
export type UiDensityMode = 'COMFORTABLE' | 'STANDARD' | 'COMPACT';

export interface UiDensityTokens {
  mode: UiDensityMode;
  labelAr: string;
  descriptionAr: string;
  cardPad: string;
  cardPadding: string;
  filterBarPad: string;
  sectionGap: string;
  gridGap: string;
  tableCellPad: string;
  tableCellPy: string;
  tableFontSize: string;
  listRowPad: string;
  listCardPadding: string;
  buttonPad: string;
  controlHeight: string;
  kpiValueSize: string;
  headingSize: string;
}

export function getDensityTokens(mode: UiDensityMode): UiDensityTokens {
  switch (mode) {
    case 'COMFORTABLE':
      return {
        mode: 'COMFORTABLE',
        labelAr: 'مريح',
        descriptionAr: 'تباعد واسع ومريح للقراءة والمراجعة التفصيلية',
        cardPad: 'p-5 sm:p-6',
        cardPadding: 'p-5 sm:p-6',
        filterBarPad: 'p-4',
        sectionGap: 'space-y-5',
        gridGap: 'gap-3.5 sm:gap-4',
        tableCellPad: 'px-3.5 py-3',
        tableCellPy: 'py-3',
        tableFontSize: 'text-xs sm:text-[13px]',
        listRowPad: 'p-4',
        listCardPadding: 'p-4 sm:p-5',
        buttonPad: 'px-3.5 py-2',
        controlHeight: 'min-h-[40px]',
        kpiValueSize: 'text-xl sm:text-2xl',
        headingSize: 'text-sm sm:text-base',
      };
    case 'COMPACT':
      return {
        mode: 'COMPACT',
        labelAr: 'مدمج',
        descriptionAr: 'كثافة بيانات عالية لعرض أكبر عدد من السجلات والجداول',
        cardPad: 'p-3',
        cardPadding: 'p-3',
        filterBarPad: 'p-2.5',
        sectionGap: 'space-y-2.5',
        gridGap: 'gap-2',
        tableCellPad: 'px-2 py-1.5',
        tableCellPy: 'py-1.5',
        tableFontSize: 'text-[11px]',
        listRowPad: 'px-2.5 py-1.5',
        listCardPadding: 'px-3 py-2',
        buttonPad: 'px-2.5 py-1',
        controlHeight: 'min-h-[30px]',
        kpiValueSize: 'text-base sm:text-lg',
        headingSize: 'text-xs sm:text-sm',
      };
    case 'STANDARD':
    default:
      return {
        mode: 'STANDARD',
        labelAr: 'قياسي',
        descriptionAr: 'توازن مثالي بين كثافة البيانات والوضوح البصري',
        cardPad: 'p-4 sm:p-5',
        cardPadding: 'p-4 sm:p-5',
        filterBarPad: 'p-3.5',
        sectionGap: 'space-y-3.5',
        gridGap: 'gap-2.5 sm:gap-3',
        tableCellPad: 'px-2.5 py-2',
        tableCellPy: 'py-2',
        tableFontSize: 'text-xs',
        listRowPad: 'p-3',
        listCardPadding: 'p-3.5',
        buttonPad: 'px-3 py-1.5',
        controlHeight: 'min-h-[36px]',
        kpiValueSize: 'text-lg sm:text-xl',
        headingSize: 'text-sm',
      };
  }
}

class DensityBus {
  private mode: UiDensityMode = 'STANDARD';
  private listeners = new Set<(mode: UiDensityMode) => void>();

  constructor() {
    const uid = PersonalizedWorkspaceService.getActiveUserContext();
    if (uid) {
      const saved = PersonalizedWorkspaceService.getUserDensityPreference(uid);
      if (saved === 'COMFORTABLE' || saved === 'STANDARD' || saved === 'COMPACT') {
        this.mode = saved;
      }
    }
  }

  getMode(): UiDensityMode {
    return this.mode;
  }

  syncForUser(userId: string | null) {
    const saved = userId
      ? PersonalizedWorkspaceService.getUserDensityPreference(userId)
      : undefined;
    const next: UiDensityMode =
      saved === 'COMFORTABLE' || saved === 'STANDARD' || saved === 'COMPACT'
        ? saved
        : 'STANDARD';
    this.mode = next;
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-density', next);
    }
    this.listeners.forEach((fn) => fn(this.mode));
  }

  setMode(next: UiDensityMode) {
    this.mode = next;
    const uid = PersonalizedWorkspaceService.getActiveUserContext();
    if (uid) {
      PersonalizedWorkspaceService.setUserDensityPreference(next, uid);
    }
    if (typeof document !== 'undefined' && document.documentElement) {
      document.documentElement.setAttribute('data-density', next);
    }
    this.listeners.forEach((fn) => fn(this.mode));
  }

  subscribe(fn: (mode: UiDensityMode) => void): () => void {
    this.listeners.add(fn);
    fn(this.mode);
    return () => {
      this.listeners.delete(fn);
    };
  }
}

export const densityBus = new DensityBus();

export function useUiDensity() {
  const [mode, setModeState] = useState<UiDensityMode>(() => densityBus.getMode());

  useEffect(() => {
    return densityBus.subscribe(setModeState);
  }, []);

  return {
    mode,
    tokens: getDensityTokens(mode),
    setMode: (next: UiDensityMode) => densityBus.setMode(next),
  };
}

export const DensityModeSwitcher: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { mode, setMode } = useUiDensity();
  const options: Array<{ id: UiDensityMode; label: string }> = [
    { id: 'COMFORTABLE', label: 'مريح' },
    { id: 'STANDARD', label: 'قياسي' },
    { id: 'COMPACT', label: 'مدمج' },
  ];

  return (
    <div
      data-testid="ui-density-switcher"
      data-current-density={mode}
      title="تفضيل كثافة عرض المعلومات (يحفظ محلياً)"
      className={`inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#F1EFEA] border border-[#E2E0D8] text-[11px] ${className}`}
    >
      <span className="px-1.5 text-slate-600 flex items-center gap-1 font-medium">
        <SlidersHorizontal className="w-3 h-3 text-[#6E1423]" />
        <span className="hidden xl:inline">الكثافة:</span>
      </span>
      {options.map((opt) => (
        <button
          key={opt.id}
          type="button"
          data-testid={`density-mode-${opt.id.toLowerCase()}`}
          aria-pressed={mode === opt.id}
          onClick={() => setMode(opt.id)}
          className={`px-2 py-1 rounded-md font-bold transition-colors cursor-pointer ${
            mode === opt.id
              ? 'bg-[#0F1D3A] text-white shadow-xs'
              : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white/60'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
};

// ============================================================================
// 6. ENTERPRISE SHARED CARDS & KPI CARDS (Calm Surface, Progressive Disclosure)
// ============================================================================
export interface EnterpriseSectionCardProps {
  title: string;
  subtitle?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  collapsible?: boolean;
  defaultOpen?: boolean;
  noPadding?: boolean;
  className?: string;
  testId?: string;
  children: React.ReactNode;
}

export const EnterpriseSectionCard: React.FC<EnterpriseSectionCardProps> = ({
  title,
  subtitle,
  badge,
  actions,
  collapsible = false,
  defaultOpen = true,
  noPadding = false,
  className = '',
  testId,
  children,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen);
  const { tokens } = useUiDensity();

  return (
    <section
      data-testid={testId}
      className={`bg-white rounded-xl border border-[#E2E0D8] shadow-[0_1px_2px_rgba(15,29,58,0.04)] overflow-hidden ${className}`}
    >
      <div className="px-4 py-3 border-b border-[#ECEAE3] bg-[#FAF8F5]/70 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={`${tokens.headingSize} font-bold text-[#0F1D3A] leading-snug`}>{title}</h3>
              {badge}
            </div>
            {subtitle && <p className="text-[11px] text-slate-500 mt-0.5 truncate">{subtitle}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {actions}
          {collapsible && (
            <button
              type="button"
              onClick={() => setIsOpen((prev) => !prev)}
              className="px-2 py-1 rounded-md border border-[#E2E0D8] bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-600 inline-flex items-center gap-1 cursor-pointer"
            >
              <span>{isOpen ? 'طيّ' : 'عرض'}</span>
              {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </div>
      {(!collapsible || isOpen) && (
        <div className={noPadding ? '' : tokens.cardPadding}>{children}</div>
      )}
    </section>
  );
};

export interface EnterpriseKpiCardProps {
  label: string;
  value: React.ReactNode;
  secondaryValue?: React.ReactNode;
  subtitle?: React.ReactNode;
  subtext?: React.ReactNode;
  tone?: 'navy' | 'emerald' | 'burgundy' | 'amber' | 'gold' | 'slate';
  compact?: boolean;
  icon?: React.FC<{ className?: string }>;
  onClick?: () => void;
  testId?: string;
  className?: string;
}

export const EnterpriseKpiCard: React.FC<EnterpriseKpiCardProps> = ({
  label,
  value,
  secondaryValue,
  subtitle,
  subtext,
  tone = 'navy',
  compact = false,
  icon: Icon,
  onClick,
  testId,
  className = '',
}) => {
  const { tokens } = useUiDensity();
  const resolvedSubtitle = subtitle ?? subtext;

  const accentBorder: Record<NonNullable<EnterpriseKpiCardProps['tone']>, string> = {
    navy: 'border-s-[3px] border-s-[#0F1D3A]',
    emerald: 'border-s-[3px] border-s-[#0D684E]',
    burgundy: 'border-s-[3px] border-s-[#6E1423]',
    amber: 'border-s-[3px] border-s-amber-500',
    gold: 'border-s-[3px] border-s-[#C9A84C]',
    slate: 'border-s-[3px] border-s-slate-400',
  };

  const valueColor: Record<NonNullable<EnterpriseKpiCardProps['tone']>, string> = {
    navy: 'text-[#0F1D3A]',
    emerald: 'text-[#0D684E]',
    burgundy: 'text-[#6E1423]',
    amber: 'text-amber-700',
    gold: 'text-[#0F1D3A]',
    slate: 'text-slate-800',
  };

  const subtitleColor: Record<NonNullable<EnterpriseKpiCardProps['tone']>, string> = {
    navy: 'text-slate-500',
    emerald: 'text-[#0D684E]',
    burgundy: 'text-[#6E1423]',
    amber: 'text-amber-700',
    gold: 'text-slate-600',
    slate: 'text-slate-500',
  };

  const baseClass = `irm-kpi-surface bg-white rounded-xl border border-[#E2E0D8] ${accentBorder[tone]} text-start transition-all min-w-0 flex flex-col justify-between ${
    compact ? 'p-2.5 sm:p-3' : ''
  } ${
    onClick ? 'hover:border-[#0F1D3A] hover:shadow-sm cursor-pointer group' : ''
  } ${className}`;

  const content = (
    <>
      <div className="flex items-start justify-between gap-2 min-w-0">
        <span className="text-[11px] sm:text-xs font-semibold text-slate-600 truncate leading-snug">
          {label}
        </span>
        {Icon && (
          <Icon className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F1D3A] shrink-0 transition-colors" />
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1 min-w-0">
        <div className={`${tokens.kpiValueSize} font-bold font-mono tabular-nums tracking-tight ${valueColor[tone]}`}>
          {value}
        </div>
        {secondaryValue && (
          <div className="text-xs font-bold font-mono tabular-nums text-slate-700">
            {secondaryValue}
          </div>
        )}
      </div>

      {resolvedSubtitle && (
        <div className={`text-[11px] font-medium mt-1 truncate ${subtitleColor[tone]}`}>
          {resolvedSubtitle}
        </div>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" data-testid={testId} onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return (
    <div data-testid={testId} className={baseClass}>
      {content}
    </div>
  );
};

// ============================================================================
// 7. ENTERPRISE FILTER BAR & TABS (Progressive Disclosure for Filters)
// ============================================================================
export interface EnterpriseFilterBarProps {
  searchQuery?: string;
  searchValue?: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  searchTestId?: string;
  activeFilterCount?: number;
  activeFiltersCount?: number;
  onResetFilters?: () => void;
  primaryFilters?: React.ReactNode;
  advancedFilters?: React.ReactNode;
  actions?: React.ReactNode;
  children?: React.ReactNode;
  testId?: string;
  className?: string;
}

export const EnterpriseFilterBar: React.FC<EnterpriseFilterBarProps> = ({
  searchQuery,
  searchValue,
  onSearchChange,
  searchPlaceholder = 'بحث سريع...',
  searchTestId,
  activeFilterCount,
  activeFiltersCount,
  onResetFilters,
  primaryFilters,
  advancedFilters,
  actions,
  children,
  testId = 'enterprise-filter-bar',
  className = '',
}) => {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const resolvedSearch = searchQuery ?? searchValue ?? '';
  const resolvedFilterCount = activeFilterCount ?? activeFiltersCount ?? 0;

  return (
    <div
      data-testid={testId}
      className={`bg-white rounded-xl border border-[#E2E0D8] p-3 space-y-2.5 shadow-[0_1px_2px_rgba(15,29,58,0.03)] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Search Input + Primary Inline Filters */}
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-[200px] max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid={searchTestId}
              value={resolvedSearch}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="irm-control w-full rounded-lg border border-[#E2E0D8] bg-[#FAF8F5] ps-8 pe-8 py-1.5 text-xs focus:bg-white focus:border-[#0F1D3A] focus:outline-none"
            />
            {resolvedSearch && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="مسح البحث"
                className="absolute end-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          {primaryFilters}
          {children}
        </div>

        {/* Advanced Filter Toggle, Reset, & Contextual Actions */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {advancedFilters && (
            <button
              type="button"
              onClick={() => setShowAdvanced((prev) => !prev)}
              aria-expanded={showAdvanced}
              className={`irm-control px-2.5 py-1.5 rounded-lg border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                showAdvanced || resolvedFilterCount > 0
                  ? 'bg-[#0F1D3A] text-white border-[#0F1D3A]'
                  : 'bg-[#FAF8F5] text-[#0F1D3A] border-[#E2E0D8] hover:bg-slate-100'
              }`}
            >
              <Filter className="w-3.5 h-3.5 text-[#C9A84C]" />
              <span>فلاتر متقدمة</span>
              {resolvedFilterCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-[#C9A84C] text-[#0F1D3A] text-[10px] font-mono font-bold tabular-nums">
                  {resolvedFilterCount}
                </span>
              )}
            </button>
          )}

          {(resolvedFilterCount > 0 || resolvedSearch.trim().length > 0) && onResetFilters && (
            <button
              type="button"
              onClick={onResetFilters}
              className="irm-control px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-[#6E1423] text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>إعادة ضبط</span>
            </button>
          )}

          {actions}
        </div>
      </div>

      {advancedFilters && showAdvanced && (
        <div className="pt-2.5 border-t border-[#ECEAE3] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {advancedFilters}
        </div>
      )}
    </div>
  );
};

export interface EnterpriseTabItem<T extends string = string> {
  id: T;
  labelAr: string;
  count?: number;
  icon?: React.FC<{ className?: string }>;
  testId?: string;
}

export interface EnterpriseTabsProps<T extends string = string> {
  tabs: EnterpriseTabItem<T>[];
  activeTab: T;
  onChange: (tabId: T) => void;
  className?: string;
  testId?: string;
}

export function EnterpriseTabs<T extends string = string>({
  tabs,
  activeTab,
  onChange,
  className = '',
  testId = 'enterprise-tabs',
}: EnterpriseTabsProps<T>) {
  return (
    <div
      data-testid={testId}
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#F1EFEA] border border-[#E2E0D8] ${className}`}
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const active = activeTab === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            data-testid={tab.testId ?? `tab-${tab.id}`}
            onClick={() => onChange(tab.id)}
            className={`irm-control px-3 py-1.5 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
              active
                ? 'bg-[#0F1D3A] text-white shadow-xs'
                : 'text-slate-600 hover:text-[#0F1D3A] hover:bg-white/60'
            }`}
          >
            {Icon && <Icon className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-[#C9A84C]' : 'text-slate-400'}`} />}
            <span>{tab.labelAr}</span>
            {typeof tab.count === 'number' && (
              <span
                className={`px-1.5 py-0.2 rounded-md text-[10px] font-mono font-bold tabular-nums ${
                  active ? 'bg-[#C9A84C] text-[#0F1D3A]' : 'bg-white text-slate-600 border border-[#E2E0D8]'
                }`}
              >
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ============================================================================
// 8. CONTEXTUAL ACTION MENU (1 Primary Action + Overflow Menu for Secondary)
// ============================================================================
export interface SecondaryActionItem {
  id: string;
  labelAr: string;
  onClick: () => void;
  icon?: React.FC<{ className?: string }>;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  testId?: string;
}

export interface ContextualActionBarProps {
  primaryAction?: React.ReactNode;
  secondaryActions?: SecondaryActionItem[];
  menuLabelAr?: string;
}

export const ContextualActionBar: React.FC<ContextualActionBarProps> = ({
  primaryAction,
  secondaryActions = [],
  menuLabelAr = 'إجراءات إضافية',
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="inline-flex items-center gap-1.5 relative">
      {primaryAction}
      {secondaryActions.length > 0 && (
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={menuLabelAr}
            title={menuLabelAr}
            className="p-1.5 rounded-lg border border-[#E2E0D8] bg-[#FAF8F5] hover:bg-slate-100 text-[#0F1D3A] cursor-pointer"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>
          {open && (
            <div
              onMouseLeave={() => setOpen(false)}
              className="absolute end-0 top-full mt-1 w-48 rounded-xl bg-white border border-[#E2E0D8] shadow-xl py-1 z-40 divide-y divide-slate-100"
            >
              {secondaryActions.map((act) => {
                const Icon = act.icon;
                return (
                  <button
                    key={act.id}
                    type="button"
                    disabled={act.disabled}
                    data-testid={act.testId}
                    onClick={() => {
                      setOpen(false);
                      act.onClick();
                    }}
                    className={`w-full px-3 py-2 text-start text-xs font-semibold flex items-center gap-2 cursor-pointer disabled:opacity-40 ${
                      act.tone === 'danger'
                        ? 'text-[#6E1423] hover:bg-rose-50'
                        : 'text-[#0F1D3A] hover:bg-slate-50'
                    }`}
                  >
                    {Icon && <Icon className="w-3.5 h-3.5 shrink-0" />}
                    <span className="truncate">{act.labelAr}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 9. REUSABLE COLLAPSIBLE SECTION & CONTEXTUAL SIDE DRAWER (Progressive Disclosure)
// ============================================================================
export interface CollapsibleSectionProps {
  title: string;
  summary?: React.ReactNode;
  badge?: React.ReactNode;
  defaultOpen?: boolean;
  autoExpandCondition?: boolean;
  tone?: 'default' | 'warning' | 'emerald';
  testId?: string;
  children: React.ReactNode;
}

export const CollapsibleSection: React.FC<CollapsibleSectionProps> = ({
  title,
  summary,
  badge,
  defaultOpen = false,
  autoExpandCondition = false,
  tone = 'default',
  testId,
  children,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(defaultOpen || autoExpandCondition);

  useEffect(() => {
    if (autoExpandCondition) {
      setIsOpen(true);
    }
  }, [autoExpandCondition]);

  const borderStyle =
    tone === 'warning'
      ? 'border-amber-300 bg-amber-50/40'
      : tone === 'emerald'
        ? 'border-emerald-200 bg-emerald-50/30'
        : 'border-[#E2E0D8] bg-white';

  return (
    <div data-testid={testId} className={`rounded-xl border shadow-[0_1px_2px_rgba(15,29,58,0.03)] transition-all ${borderStyle}`}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full px-3.5 sm:px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-start cursor-pointer"
      >
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="text-xs font-bold text-[#0F1D3A]">{title}</span>
          {badge}
          {!isOpen && summary && (
            <span className="text-[11px] text-slate-500 truncate max-w-full sm:max-w-md">{summary}</span>
          )}
        </div>
        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-[#0F1D3A] shrink-0">
          <span>{isOpen ? 'طيّ التفاصيل' : 'عرض التفاصيل'}</span>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>
      {isOpen && <div className="px-3.5 sm:px-4 pb-4 pt-2 border-t border-[#ECEAE3]">{children}</div>}
    </div>
  );
};

export interface ContextualSideDrawerProps {
  open: boolean;
  title: string;
  subtitle?: string;
  widthClassName?: string;
  testId?: string;
  onClose: () => void;
  footer?: React.ReactNode;
  children: React.ReactNode;
}

export const ContextualSideDrawer: React.FC<ContextualSideDrawerProps> = ({
  open,
  title,
  subtitle,
  testId = 'contextual-side-drawer',
  onClose,
  footer,
  children,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <div
      data-testid={testId}
      aria-hidden={!open}
      className={
        open
          ? 'fixed inset-0 z-[58] bg-[#0F1D3A]/45 backdrop-blur-[1px] flex justify-end overflow-hidden'
          : 'hidden'
      }
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      {/* Responsive Adaptive Drawer: Mobile Full-Screen (w-full max-w-full), Tablet Adaptive (md:w-[480px]), Desktop Side Drawer (lg:w-[580px]) */}
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid="contextual-side-drawer-panel"
        className="w-full max-w-full sm:w-[92vw] md:w-[480px] lg:w-[580px] bg-white h-[100dvh] shadow-2xl border-s-2 border-[#C9A84C] flex flex-col overflow-hidden overscroll-contain"
      >
        <div className="px-4 sm:px-5 py-3.5 bg-[#0F1D3A] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm font-bold truncate">{title}</h3>
            {subtitle && <p className="text-[11px] text-[#C9A84C] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            data-testid="close-contextual-drawer-btn"
            onClick={onClose}
            aria-label="إغلاق اللوحة الجانبية"
            className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
            <span>إغلاق</span>
          </button>
        </div>
        <div className="flex-1 overflow-y-auto overscroll-contain p-3.5 sm:p-5 space-y-4 text-xs">{children}</div>
        {footer && (
          <div className="px-4 sm:px-5 py-3 bg-[#FAF8F5] border-t border-[#E2E0D8] flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 10. UNIFIED EMPTY STATE COMPONENT (Zero Mock, Helpful Guidance)
// ============================================================================
export interface EmptyStateProps {
  icon?: React.FC<{ className?: string }>;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
    icon?: React.FC<{ className?: string }>;
  };
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
  testId?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  description,
  action,
  actionLabel,
  onAction,
  className = '',
  testId = 'empty-state',
}) => {
  const effectiveAction =
    action ?? (actionLabel && onAction ? { label: actionLabel, onClick: onAction } : undefined);

  return (
    <div
      data-testid={testId}
      className={`text-center py-9 px-4 rounded-xl border border-dashed border-[#CBD5E1] bg-[#FAF8F5]/60 flex flex-col items-center justify-center space-y-2.5 ${className}`}
    >
      <div className="w-11 h-11 rounded-full bg-white border border-[#E2E0D8] flex items-center justify-center text-slate-400 shrink-0 shadow-2xs">
        {Icon ? <Icon className="w-5 h-5 text-slate-400" /> : <Inbox className="w-5 h-5 text-slate-400" />}
      </div>
      <div className="max-w-md space-y-1">
        <h4 className="text-xs sm:text-sm font-bold text-[#0F1D3A]">{title}</h4>
        {description && <p className="text-[11px] text-slate-500 leading-relaxed">{description}</p>}
      </div>
      {effectiveAction && (
        <button
          type="button"
          onClick={effectiveAction.onClick}
          className="mt-1 px-4 py-2 rounded-lg bg-[#0F1D3A] hover:bg-[#1a2f5e] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs transition-colors"
        >
          {effectiveAction.icon && React.createElement(effectiveAction.icon, { className: 'w-3.5 h-3.5 text-[#C9A84C]' })}
          <span>{effectiveAction.label}</span>
        </button>
      )}
    </div>
  );
};

// ============================================================================
// 11. UNIFIED FEEDBACK BANNER COMPONENT
// ============================================================================
export interface FeedbackBannerProps {
  tone: 'success' | 'error' | 'warning' | 'info';
  title?: string;
  message: string | React.ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
  onClose?: () => void;
  className?: string;
}

export const FeedbackBanner: React.FC<FeedbackBannerProps> = ({
  tone,
  title,
  message,
  action,
  onClose,
  className = '',
}) => {
  const styles = {
    success: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    error: 'bg-rose-50 border-rose-200 text-rose-900',
    warning: 'bg-amber-50 border-amber-300 text-amber-950',
    info: 'bg-sky-50 border-sky-200 text-sky-950',
  }[tone];

  const iconColor = {
    success: 'text-[#0D684E]',
    error: 'text-[#6E1423]',
    warning: 'text-amber-600',
    info: 'text-sky-600',
  }[tone];

  const IconComponent = {
    success: CheckCircle2,
    error: AlertCircle,
    warning: AlertTriangle,
    info: Info,
  }[tone];

  return (
    <div
      role="alert"
      className={`p-3.5 rounded-xl border flex items-start justify-between gap-3 text-xs ${styles} ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <IconComponent className={`w-4 h-4 shrink-0 mt-0.5 ${iconColor}`} />
        <div className="space-y-0.5">
          {title && <span className="font-bold block text-xs">{title}</span>}
          <div className="text-[11px] leading-relaxed opacity-95">{message}</div>
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="mt-1.5 font-bold underline hover:opacity-80 cursor-pointer block text-[11px]"
            >
              {action.label}
            </button>
          )}
        </div>
      </div>
      {onClose && (
        <button
          type="button"
          onClick={onClose}
          aria-label="إغلاق التنبيه"
          className="text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};

// ============================================================================
// 12. UNIFIED LOADING SPINNER COMPONENT
// ============================================================================
export interface LoadingSpinnerProps {
  message?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const LoadingSpinner: React.FC<LoadingSpinnerProps> = ({
  message = 'جاري التحميل...',
  size = 'md',
  className = '',
}) => {
  const sizeClasses = {
    sm: 'w-4 h-4',
    md: 'w-6 h-6',
    lg: 'w-8 h-8',
  }[size];

  return (
    <div className={`flex flex-col items-center justify-center p-8 space-y-2.5 text-slate-500 ${className}`}>
      <Loader2 className={`${sizeClasses} animate-spin text-[#C9A84C]`} />
      {message && <span className="text-xs font-semibold">{message}</span>}
    </div>
  );
};

// ============================================================================
// 13. UNIFIED MODAL DIALOG & DRAWER COMPONENT (Royal Theme, ESC Support, Responsive)
// ============================================================================
export interface UnifiedModalProps {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | '3xl' | '4xl';
  variant?: 'modal' | 'drawer';
  children: React.ReactNode;
  footer?: React.ReactNode;
  testId?: string;
}

export const UnifiedModal: React.FC<UnifiedModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'lg',
  variant = 'modal',
  children,
  footer,
  testId = 'unified-modal',
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  if (variant === 'drawer') {
    return (
      <ContextualSideDrawer
        open={open}
        onClose={onClose}
        title={title}
        subtitle={subtitle}
        testId={testId}
        footer={footer}
      >
        {children}
      </ContextualSideDrawer>
    );
  }

  const widthClass = {
    sm: 'max-w-sm',
    md: 'max-w-md',
    lg: 'max-w-lg',
    xl: 'max-w-xl',
    '2xl': 'max-w-2xl',
    '3xl': 'max-w-3xl',
    '4xl': 'max-w-4xl',
  }[maxWidth];

  return (
    <div
      data-testid={testId}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 bg-[#0F1D3A]/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-2 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`bg-white rounded-2xl w-full ${widthClass} border border-[#E2E0D8] shadow-[0_24px_48px_-12px_rgba(15,29,58,0.28)] overflow-hidden my-auto max-h-[92dvh] flex flex-col transition-all overscroll-contain`}
      >
        {/* Unified Royal Header */}
        <div className="px-4 sm:px-5 py-3.5 bg-[#0F1D3A] text-white border-b border-[#C9A84C]/30 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-sm sm:text-base font-bold truncate leading-tight">{title}</h3>
            {subtitle && <p className="text-[11px] text-[#C9A84C] mt-0.5 truncate">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق النافذة"
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white/80 hover:text-white transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="p-3.5 sm:p-5 overflow-y-auto overscroll-contain flex-1 space-y-4 text-xs">{children}</div>

        {/* Optional Footer */}
        {footer && (
          <div className="px-4 sm:px-5 py-3 bg-[#FAF8F5] border-t border-[#E2E0D8] flex flex-wrap items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

// ============================================================================
// 14. ENTERPRISE FORM FIELD GROUP HELPER (Organized Forms, Clear Validation)
// ============================================================================
export interface EnterpriseFormFieldProps {
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
}

export const EnterpriseFormField: React.FC<EnterpriseFormFieldProps> = ({
  label,
  required = false,
  hint,
  error,
  children,
  className = '',
}) => {
  return (
    <div className={`space-y-1 ${className}`}>
      <label className="block text-[11px] font-bold text-[#0F1D3A]">
        <span>{label}</span>
        {required && <span className="text-[#6E1423] ms-0.5">*</span>}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] font-semibold text-[#6E1423] flex items-center gap-1">
          <AlertCircle className="w-3 h-3 shrink-0" />
          <span>{error}</span>
        </p>
      ) : (
        hint && <p className="text-[10px] text-slate-500">{hint}</p>
      )}
    </div>
  );
};
