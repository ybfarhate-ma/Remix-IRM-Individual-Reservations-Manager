import { irmRepository } from '../repositories/irmRepository';
import { getCurrentLocalIsoDate } from '../utils/formatDate';

export interface CheckInMonitorStatus {
  isRunning: boolean;
  intervalSeconds: number;
  lastScanAt: string;
  lastCheckIso: string;
  totalScansCompleted: number;
  totalScansExecuted: number;
  activeScheduledCheckInCount: number;
  confirmedMonitoredCount: number;
  leadDaysWindow: number;
  messageAr: string;
}

/**
 * Local Offline-First Background Monitor Service for Upcoming Reservation Check-ins
 * Periodically inspects reservation check-in dates in the local SQLite repository
 * and automatically generates/synchronizes scheduled check-in notification entries
 * without blocking the UI thread (RULE 3.6).
 */
class CheckInMonitorService {
  private timerId: ReturnType<typeof setInterval> | null = null;
  private isScanning = false;
  private status: CheckInMonitorStatus = {
    isRunning: false,
    intervalSeconds: 30,
    lastScanAt: new Date().toISOString(),
    lastCheckIso: new Date().toISOString(),
    totalScansCompleted: 0,
    totalScansExecuted: 1,
    activeScheduledCheckInCount: 2,
    confirmedMonitoredCount: 2,
    leadDaysWindow: 7,
    messageAr: 'تم فحص الحجوزات المؤكدة وتحديث التنبيهات المجدولة بنجاح.',
  };
  private listeners: Array<(status: CheckInMonitorStatus) => void> = [];

  public start(intervalSeconds = 30): void {
    if (this.timerId) {
      return;
    }
    this.status.isRunning = true;
    this.status.intervalSeconds = intervalSeconds;
    this.notify();

    // Execute an immediate non-blocking background check on start
    void this.executeBackgroundCheck();

    if (typeof window !== 'undefined') {
      this.timerId = setInterval(() => {
        void this.executeBackgroundCheck();
      }, intervalSeconds * 1000);
    }
  }

  public stop(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.status.isRunning = false;
    this.notify();
  }

  public async executeBackgroundCheck(
    optionsOrLeadDays?: { reminderLeadDays?: number; referenceDateIso?: string } | number,
    overrideRefDate?: string
  ): Promise<CheckInMonitorStatus> {
    if (this.isScanning) {
      return this.getStatus();
    }
    this.isScanning = true;
    try {
      const snap = irmRepository.getSnapshot();
      const leadDays =
        typeof optionsOrLeadDays === 'number'
          ? optionsOrLeadDays
          : optionsOrLeadDays?.reminderLeadDays ??
            snap.scheduledNotificationConfig?.reminderLeadDays ??
            7;
      const todayIso = getCurrentLocalIsoDate();
      const refDate =
        typeof optionsOrLeadDays === 'object' && optionsOrLeadDays !== null
          ? optionsOrLeadDays.referenceDateIso ??
            snap.scheduledNotificationConfig?.referenceDateIso ??
            todayIso
          : overrideRefDate ??
            snap.scheduledNotificationConfig?.referenceDateIso ??
            todayIso;

      const scanRes = await irmRepository.runScheduledCheckInScan({
        reminderLeadDays: leadDays,
        referenceDateIso: refDate,
        enabled: true,
      });

      const updatedSnap = irmRepository.getSnapshot();
      const confirmedCount = updatedSnap.reservations.filter((r) => r.status === 'CONFIRMED').length;
      const nowIso = new Date().toISOString();
      const nextCount = this.status.totalScansCompleted + 1;

      this.status = {
        ...this.status,
        lastScanAt: nowIso,
        lastCheckIso: nowIso,
        totalScansCompleted: nextCount,
        totalScansExecuted: nextCount,
        activeScheduledCheckInCount: scanRes.scheduledCount,
        confirmedMonitoredCount: confirmedCount,
        leadDaysWindow: leadDays,
        messageAr: scanRes.messageAr,
      };
      this.notify();
      return this.getStatus();
    } finally {
      this.isScanning = false;
    }
  }

  public getStatus(): CheckInMonitorStatus {
    const snap = irmRepository.getSnapshot();
    const schedCount = snap.notifications.filter(
      (n) => n.isScheduled || n.type === 'UPCOMING_CHECKIN'
    ).length;
    const confirmedCount = snap.reservations.filter((r) => r.status === 'CONFIRMED').length;
    return {
      ...this.status,
      activeScheduledCheckInCount: schedCount,
      confirmedMonitoredCount: confirmedCount,
      leadDaysWindow: snap.scheduledNotificationConfig?.reminderLeadDays ?? this.status.leadDaysWindow,
    };
  }

  public subscribe(listener: (status: CheckInMonitorStatus) => void): () => void {
    this.listeners.push(listener);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private notify(): void {
    const current = this.getStatus();
    for (const listener of this.listeners) {
      listener(current);
    }
  }
}

export interface ProactiveCheckInAlert {
  reservationId: string;
  reservationNumber: string;
  leadGuestName: string;
  hotelNameAr: string;
  city: string;
  customerName: string;
  customerPhone: string;
  checkIn: string;
  checkOut: string;
  checkInTime: string;
  nightsCount: number;
  totalRoomsCount: number;
  status: string;
  remainingBalance: number;
  currency: 'SAR' | 'MAD';
  supplierConfirmationNumber: string;
  hoursRemaining: number;
  urgencyLabelAr: string;
  hasBalanceWarning: boolean;
  missingHcnWarning: boolean;
  isTentativeWarning: boolean;
  triggerSource: 'REAL_TIME' | 'OPERATIONAL_DATE';
}

function parseLocalDateTimeMs(dateIso: string, timeHHmm = '15:00'): number {
  const [y, m, d] = dateIso.split('-').map(Number);
  const [hh, mm] = (timeHHmm || '15:00').split(':').map(Number);
  if (!y || !m || !d) return NaN;
  return new Date(y, m - 1, d, Number.isFinite(hh) ? hh : 15, Number.isFinite(mm) ? mm : 0, 0, 0).getTime();
}

function getIsoDateDiffDays(fromIso: string, toIso: string): number {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  if (!y1 || !m1 || !d1 || !y2 || !m2 || !d2) return Number.POSITIVE_INFINITY;
  const utc1 = Date.UTC(y1, m1 - 1, d1);
  const utc2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((utc2 - utc1) / (1000 * 60 * 60 * 24));
}

/**
 * Analyzes all active reservations and returns proactive alerts for every reservation
 * whose Check-in falls within the next 24 hours (evaluated against both real system time
 * and the configured operational reference date for seamless offline/seasonal operations).
 */
export function analyzeUpcoming24hCheckIns(
  snapshot: ReturnType<typeof irmRepository.getSnapshot>,
  now: Date = new Date()
): ProactiveCheckInAlert[] {
  const realNowMs = now.getTime();
  const refDateIso = snapshot.scheduledNotificationConfig?.referenceDateIso || getCurrentLocalIsoDate(now);
  const refNowMs = parseLocalDateTimeMs(refDateIso, '15:00');
  const results: ProactiveCheckInAlert[] = [];

  for (const res of snapshot.reservations) {
    if (
      res.status === 'CANCELLED' ||
      res.status === 'REJECTED' ||
      res.status === 'EXPIRED' ||
      res.status === 'COMPLETED'
    ) {
      continue;
    }
    if (
      res.operationalStatus === 'CHECKED_IN' ||
      res.operationalStatus === 'IN_HOUSE' ||
      res.operationalStatus === 'CHECKED_OUT' ||
      res.operationalStatus === 'NO_SHOW'
    ) {
      continue;
    }

    const hotel = snapshot.hotels.find((h) => h.id === res.hotelId);
    const customer = snapshot.customers.find((c) => c.id === res.customerId);
    const checkInTime = hotel?.defaultCheckInTime || '15:00';
    const checkInMs = parseLocalDateTimeMs(res.checkIn, checkInTime);
    if (!Number.isFinite(checkInMs)) continue;

    const hoursReal = (checkInMs - realNowMs) / (1000 * 60 * 60);
    const isRealTimeWithin24h = hoursReal > -2 && hoursReal <= 24;

    const daysFromRef = getIsoDateDiffDays(refDateIso, res.checkIn);
    const isRefWithin24h = daysFromRef >= 0 && daysFromRef <= 1;

    if (!isRealTimeWithin24h && !isRefWithin24h) continue;

    const triggerSource: 'REAL_TIME' | 'OPERATIONAL_DATE' = isRealTimeWithin24h
      ? 'REAL_TIME'
      : 'OPERATIONAL_DATE';

    const effectiveHours = isRealTimeWithin24h
      ? Math.max(0, Math.round(hoursReal))
      : Math.max(0, Math.round((checkInMs - refNowMs) / (1000 * 60 * 60)));

    let urgencyLabelAr = 'دخول خلال 24 ساعة';
    if (isRealTimeWithin24h) {
      if (effectiveHours <= 1) {
        urgencyLabelAr = 'موعد الدخول الآن / خلال ساعة';
      } else if (effectiveHours <= 6) {
        urgencyLabelAr = `عاجل — الدخول خلال ${effectiveHours} ساعات`;
      } else {
        urgencyLabelAr = `الدخول خلال ${effectiveHours} ساعة`;
      }
    } else {
      urgencyLabelAr = daysFromRef === 0 ? 'موعد الدخول اليوم' : 'الدخول غداً (خلال 24 ساعة)';
    }

    results.push({
      reservationId: res.id,
      reservationNumber: res.reservationNumber,
      leadGuestName: res.leadGuestName,
      hotelNameAr: hotel?.nameAr ?? res.hotelId,
      city: hotel?.city ?? res.city,
      customerName: customer?.fullName ?? res.customerId,
      customerPhone: customer?.phone ?? '',
      checkIn: res.checkIn,
      checkOut: res.checkOut,
      checkInTime,
      nightsCount: res.nightsCount,
      totalRoomsCount: res.totalRoomsCount,
      status: res.status,
      remainingBalance: res.remainingBalance,
      currency: res.currency,
      supplierConfirmationNumber: res.supplierConfirmationNumber,
      hoursRemaining: effectiveHours,
      urgencyLabelAr,
      hasBalanceWarning: res.remainingBalance > 0,
      missingHcnWarning: !res.supplierConfirmationNumber?.trim(),
      isTentativeWarning: res.status === 'TENTATIVE',
      triggerSource,
    });
  }

  return results.sort((a, b) => a.hoursRemaining - b.hoursRemaining);
}

export const checkInMonitorService = new CheckInMonitorService();

