import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BellRing,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Clock,
  Hotel as HotelIcon,
  MessageCircle,
  Minimize2,
  X,
} from 'lucide-react';
import type { ProactiveCheckInAlert } from '../services/checkInMonitorService';
import { formatDate, formatMoney } from '../utils/formatDate';
import { buildWhatsAppHref } from '../utils/irmUiHelpers';

interface ProactiveCheckInPopupProps {
  alerts: ProactiveCheckInAlert[];
  isMinimized: boolean;
  onToggleMinimize: () => void;
  onDismissAlert: (reservationId: string) => void;
  onSnoozeAll: () => void;
  onOpenReservation: (reservationId: string) => void;
  onOpenOperations: () => void;
}

/**
 * Non-intrusive bottom-right floating notification card (z-[55], no backdrop block)
 * alerting staff about upcoming Check-ins within the next 24 hours with 1-click access
 * to reservation details, readiness warnings, and WhatsApp check-in reminders.
 */
export const ProactiveCheckInPopup: React.FC<ProactiveCheckInPopupProps> = ({
  alerts,
  isMinimized,
  onToggleMinimize,
  onDismissAlert,
  onSnoozeAll,
  onOpenReservation,
  onOpenOperations,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);

  if (alerts.length === 0) return null;

  const safeIndex = Math.min(activeIndex, alerts.length - 1);
  const current = alerts[safeIndex];

  const reminderMessage = [
    `السلام عليكم ورحمة الله،`,
    `تذكير ودي بقرب موعد تسجيل الدخول (Check-in) خلال 24 ساعة:`,
    `• رقم الحجز: ${current.reservationNumber}`,
    `• النزيل الرئيسي: ${current.leadGuestName}`,
    `• الفندق: ${current.hotelNameAr} (${current.city})`,
    `• تاريخ الدخول: ${formatDate(current.checkIn)} (الساعة ${current.checkInTime})`,
    `• تاريخ المغادرة: ${formatDate(current.checkOut)} (${current.nightsCount} ليالٍ · ${current.totalRoomsCount} غرف)`,
    current.supplierConfirmationNumber
      ? `• رقم تأكيد الفندق (HCN): ${current.supplierConfirmationNumber}`
      : '',
    `نتمنى لكم إقامة طيبة ومريحة.`,
  ]
    .filter(Boolean)
    .join('\n');

  // Compact Minimized Floating Pill (Completely non-intrusive, positioned opposite sidebar)
  if (isMinimized) {
    return (
      <div
        data-testid="proactive-checkin-minimized"
        className="fixed bottom-20 md:bottom-5 end-3 sm:end-5 z-40 pointer-events-auto"
      >
        <button
          type="button"
          onClick={onToggleMinimize}
          className="flex items-center gap-2 px-3.5 sm:px-4 py-2 sm:py-2.5 rounded-2xl bg-[#0F1D3A] hover:bg-[#1a2e56] text-white border-2 border-[#C9A84C] shadow-2xl text-xs font-bold transition-transform hover:scale-[1.02] cursor-pointer max-w-[calc(100vw-1.5rem)]"
        >
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#C9A84C] opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-[#C9A84C]" />
          </span>
          <CalendarClock className="w-4 h-4 text-[#C9A84C] shrink-0" />
          <span className="truncate">تنبيه دخول خلال 24 ساعة ({alerts.length})</span>
        </button>
      </div>
    );
  }

  return (
    <aside
      role="status"
      aria-live="polite"
      data-testid="proactive-checkin-popup"
      className="fixed bottom-20 md:bottom-5 end-3 sm:end-5 z-40 w-[calc(100vw-1.5rem)] sm:w-[390px] max-w-[390px] max-h-[75dvh] overflow-y-auto bg-white rounded-2xl border-2 border-[#C9A84C]/85 shadow-2xl pointer-events-auto"
    >
      {/* Top Royal Accent Header */}
      <div className="bg-[#0F1D3A] text-white px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-lg bg-[#6E1423] border border-[#C9A84C]/60 flex items-center justify-center shrink-0">
            <BellRing className="w-3.5 h-3.5 text-[#C9A84C]" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-bold text-white truncate">تنبيه استباقي — دخول خلال 24 ساعة</div>
            <div className="text-[10px] text-[#C9A84C] font-semibold flex items-center gap-1">
              <Clock className="w-3 h-3 shrink-0" />
              <span className="truncate">{current.urgencyLabelAr}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {alerts.length > 1 && (
            <div className="flex items-center gap-0.5 bg-white/10 rounded-lg px-1 py-0.5 text-[10px] font-mono">
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev - 1 + alerts.length) % alerts.length)}
                aria-label="التنبيه السابق"
                className="p-0.5 hover:text-[#C9A84C] cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <span className="px-1">
                {safeIndex + 1}/{alerts.length}
              </span>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % alerts.length)}
                aria-label="التنبيه التالي"
                className="p-0.5 hover:text-[#C9A84C] cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleMinimize}
            title="تصغير التنبيه"
            aria-label="تصغير نافذة التنبيه"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <Minimize2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDismissAlert(current.reservationId)}
            title="إخفاء هذا التنبيه"
            aria-label="إخفاء هذا التنبيه"
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3 text-xs">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="font-mono font-bold text-[#6E1423]">{current.reservationNumber}</span>
              <span className="text-slate-300">·</span>
              <span className="font-bold text-[#0F1D3A] truncate">{current.leadGuestName}</span>
            </div>
            <div className="text-[11px] text-slate-600 mt-1 flex items-center gap-1.5">
              <HotelIcon className="w-3.5 h-3.5 text-[#C9A84C] shrink-0" />
              <span className="truncate font-semibold">{current.hotelNameAr}</span>
            </div>
          </div>
          <div className="text-end shrink-0 bg-[#FAF8F5] border border-slate-200 rounded-lg px-2 py-1">
            <div className="text-[10px] text-slate-500">الدخول</div>
            <div className="font-mono font-bold text-[#0F1D3A] text-[11px]">{formatDate(current.checkIn)}</div>
            <div className="font-mono text-[10px] text-[#0D684E] font-bold">{current.checkInTime}</div>
          </div>
        </div>

        {/* Concise Operational Details */}
        <div className="grid grid-cols-2 gap-2 bg-[#FAF8F5] rounded-xl p-2.5 border border-slate-200/80 text-[11px]">
          <div className="truncate">
            <span className="text-slate-500 block text-[10px]">العميل / الوكالة</span>
            <span className="font-semibold text-[#0F1D3A] truncate block">{current.customerName}</span>
          </div>
          <div>
            <span className="text-slate-500 block text-[10px]">الغرف / المدة</span>
            <span className="font-mono font-bold text-[#0F1D3A]">
              {current.totalRoomsCount} غرف · {current.nightsCount} ليالٍ
            </span>
          </div>
        </div>

        {/* Readiness Warnings Strip */}
        {(current.hasBalanceWarning || current.missingHcnWarning || current.isTentativeWarning) && (
          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
            {current.isTentativeWarning && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-300">
                <AlertTriangle className="w-3 h-3" />
                حجز مؤقت يحتاج تأكيداً
              </span>
            )}
            {current.hasBalanceWarning && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-50 text-[#6E1423] border border-rose-200 font-mono">
                متبقي: {formatMoney(current.remainingBalance, current.currency)}
              </span>
            )}
            {current.missingHcnWarning && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200">
                بانتظار رقم تأكيد HCN
              </span>
            )}
          </div>
        )}

        {/* Quick Actions Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              data-testid="proactive-checkin-open-btn"
              onClick={() => onOpenReservation(current.reservationId)}
              className="px-3 py-1.5 rounded-lg bg-[#6E1423] hover:bg-rose-900 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <span>عرض بيانات الحجز</span>
              <ArrowUpRight className="w-3.5 h-3.5 text-[#C9A84C]" />
            </button>

            <a
              href={buildWhatsAppHref(current.customerPhone, reminderMessage)}
              target="_blank"
              rel="noopener noreferrer"
              title="إرسال تذكير Check-in عبر واتساب"
              className="px-2.5 py-1.5 rounded-lg bg-[#0D684E] hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>تذكير</span>
            </a>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={onOpenOperations}
              className="text-[#0F1D3A] hover:underline font-semibold cursor-pointer"
            >
              الحركة اليومية
            </button>
            <span className="text-slate-300">|</span>
            <button
              type="button"
              onClick={onSnoozeAll}
              className="text-slate-500 hover:text-slate-800 font-semibold cursor-pointer"
            >
              تذكير لاحقاً
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
};
