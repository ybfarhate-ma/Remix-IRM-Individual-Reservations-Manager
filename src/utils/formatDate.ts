import type { CurrencyCode } from '../types/irm';

/**
 * RULE 8.1 — UNIFIED DATE FORMATTING
 * All dates across the application MUST be formatted locally using the DD/MM/YYYY format strictly.
 */
export function formatDate(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '—';
  if (typeof dateInput === 'string') {
    const clean = dateInput.trim();
    // Match YYYY-MM-DD or ISO string starting with YYYY-MM-DD
    const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(clean);
    if (isoMatch) {
      const [, year, month, day] = isoMatch;
      return `${day}/${month}/${year}`;
    }
    // Already DD/MM/YYYY
    if (/^\d{2}\/\d{2}\/\d{4}$/.test(clean)) {
      return clean;
    }
  }
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return String(dateInput);
  const day = String(parsed.getUTCDate()).padStart(2, '0');
  const month = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const year = String(parsed.getUTCFullYear());
  return `${day}/${month}/${year}`;
}

export function formatDateTime(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return '—';
  const datePart = formatDate(dateInput);
  const parsed = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(parsed.getTime())) return datePart;
  const hours = String(parsed.getHours()).padStart(2, '0');
  const minutes = String(parsed.getMinutes()).padStart(2, '0');
  return `${datePart} ${hours}:${minutes}`;
}

/**
 * Compute exact number of nights between checkIn (YYYY-MM-DD) and checkOut (YYYY-MM-DD).
 */
export function getNightsBetween(checkIn: string, checkOut: string): number {
  const start = parseIsoDateUtc(checkIn);
  const end = parseIsoDateUtc(checkOut);
  if (!start || !end) return 0;
  const diffMs = end.getTime() - start.getTime();
  const nights = Math.round(diffMs / (1000 * 60 * 60 * 24));
  return Math.max(0, nights);
}

/**
 * Enumerates each stay night [checkIn, checkOut - 1 day] as YYYY-MM-DD strings.
 */
export function enumerateStayNights(checkIn: string, checkOut: string): string[] {
  const nightsCount = getNightsBetween(checkIn, checkOut);
  if (nightsCount <= 0) return [];
  const start = parseIsoDateUtc(checkIn);
  if (!start) return [];
  const result: string[] = [];
  for (let i = 0; i < nightsCount; i++) {
    const d = new Date(start.getTime() + i * 24 * 60 * 60 * 1000);
    const yyyy = d.getUTCFullYear();
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(d.getUTCDate()).padStart(2, '0');
    result.push(`${yyyy}-${mm}-${dd}`);
  }
  return result;
}

export function isWeekendInRegion(isoDate: string): boolean {
  const d = parseIsoDateUtc(isoDate);
  if (!d) return false;
  const dayOfWeek = d.getUTCDay(); // 4 = Thursday, 5 = Friday
  return dayOfWeek === 4 || dayOfWeek === 5;
}

function parseIsoDateUtc(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

/**
 * Exact integer-cent arithmetic helpers to avoid floating-point errors in financial calculations.
 */
export function toCents(amount: number): number {
  return Math.round((Number.isFinite(amount) ? amount : 0) * 100);
}

export function fromCents(cents: number): number {
  return Math.round(cents) / 100;
}

export function formatMoney(amount: number, currency: CurrencyCode = 'SAR'): string {
  const fixed = fromCents(toCents(amount)).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${fixed} ${currency}`;
}

/**
 * Returns the device's current local calendar date as YYYY-MM-DD.
 * Single unified source of operational "today" across Dashboard, Reports, Inventory, and Services.
 */
export function getCurrentLocalIsoDate(now: Date = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Returns the device's current local month key as YYYY-MM.
 */
export function getCurrentLocalMonthKey(now: Date = new Date()): string {
  return getCurrentLocalIsoDate(now).slice(0, 7);
}

/**
 * Pure date offset helper adding `days` (positive or negative) to a YYYY-MM-DD ISO date string.
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const parsed = parseIsoDateUtc(isoDate);
  if (!parsed) return isoDate;
  const shifted = new Date(parsed.getTime() + days * 24 * 60 * 60 * 1000);
  const yyyy = shifted.getUTCFullYear();
  const mm = String(shifted.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(shifted.getUTCDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

