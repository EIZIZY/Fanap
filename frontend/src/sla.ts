import type { Message } from './types';

/**
 * Tehran support business-hours calendar (README.md):
 * - Timezone: Asia/Tehran (UTC+03:30 fixed since Iran abolished DST in 2022)
 * - Working days: Saturday to Wednesday (Thursday & Friday off)
 * - Working hours: 09:00 to 17:00 Tehran time
 * - Closed on all 26 official 1405 public holidays listed in README.md
 * - High-severity SLA promise: 2 business hours (120 business minutes);
 *   exactly 2 business hours (0 minutes left) already counts as urgent/overdue.
 */

export const TEHRAN_OFFSET_MINUTES = 210; // UTC+03:30
const TEHRAN_OFFSET_MS = TEHRAN_OFFSET_MINUTES * 60_000;
const MS_PER_MINUTE = 60_000;
const MS_PER_HOUR = 60 * MS_PER_MINUTE;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export const BUSINESS_START_HOUR = 9;
export const BUSINESS_END_HOUR = 17;
export const DEFAULT_SLA_BUSINESS_MINUTES = 120;

export const HOLIDAYS_1405_JALALI: readonly string[] = [
  '1405/01/01',
  '1405/01/02',
  '1405/01/03',
  '1405/01/04',
  '1405/01/12',
  '1405/01/13',
  '1405/01/25',
  '1405/03/07',
  '1405/03/14',
  '1405/03/15',
  '1405/04/05',
  '1405/04/06',
  '1405/05/15',
  '1405/05/23',
  '1405/05/25',
  '1405/06/01',
  '1405/06/10',
  '1405/08/24',
  '1405/10/03',
  '1405/10/17',
  '1405/11/05',
  '1405/11/22',
  '1405/12/10',
  '1405/12/20',
  '1405/12/21',
  '1405/12/29',
] as const;

/**
 * Converts a Jalali (Solar Hijri) date (jy, jm, jd) to Gregorian [gy, gm, gd].
 * Standard Kazimierz M. Borkowski / jalaali-js algorithm, exact for 1405 (2026-2027).
 */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  const jyAdj = jy - 979;
  const jmAdj = jm - 1;
  const jdAdj = jd - 1;

  let jDayNo =
    365 * jyAdj +
    Math.floor(jyAdj / 33) * 8 +
    Math.floor(((jyAdj % 33) + 3) / 4);
  for (let i = 0; i < jmAdj; i++) {
    jDayNo += i < 6 ? 31 : 30;
  }
  jDayNo += jdAdj;

  let gDayNo = jDayNo + 79;
  let gy = 1600 + 400 * Math.floor(gDayNo / 146097);
  gDayNo %= 146097;

  let leap = true;
  if (gDayNo >= 36525) {
    gDayNo--;
    gy += 100 * Math.floor(gDayNo / 36524);
    gDayNo %= 36524;
    if (gDayNo >= 365) {
      gDayNo++;
    } else {
      leap = false;
    }
  }

  gy += 4 * Math.floor(gDayNo / 1461);
  gDayNo %= 1461;

  if (gDayNo >= 366) {
    leap = false;
    gDayNo--;
    gy += Math.floor(gDayNo / 365);
    gDayNo %= 365;
  }

  const gDaysInMonth = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  while (gm < 12 && gDayNo >= gDaysInMonth[gm]) {
    gDayNo -= gDaysInMonth[gm];
    gm++;
  }

  return [gy, gm + 1, gDayNo + 1];
}

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function jalaliStringToGregorianIso(jalaliDate: string): string {
  const [jy, jm, jd] = jalaliDate.split('/').map(Number);
  const [gy, gm, gd] = jalaliToGregorian(jy, jm, jd);
  return `${gy}-${pad2(gm)}-${pad2(gd)}`;
}

export const HOLIDAYS_1405_GREGORIAN: ReadonlySet<string> = new Set(
  HOLIDAYS_1405_JALALI.map(jalaliStringToGregorianIso),
);

function formatTehranDateKey(tehranDayMidnightMs: number): string {
  const d = new Date(tehranDayMidnightMs);
  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
}

/**
 * Returns true if the Tehran calendar date (passed as UTC-midnight epoch of the Tehran date)
 * is a working day: Saturday (6), Sunday (0), Monday (1), Tuesday (2), Wednesday (3),
 * excluding Thursday (4), Friday (5), and all 26 official 1405 holidays.
 */
export function isTehranBusinessDayMs(tehranDayMidnightMs: number): boolean {
  const dow = new Date(tehranDayMidnightMs).getUTCDay();
  if (dow === 4 || dow === 5) return false; // Thursday & Friday off
  return !HOLIDAYS_1405_GREGORIAN.has(formatTehranDateKey(tehranDayMidnightMs));
}

export interface TehranOfficeStatus {
  isOpen: boolean;
  labelFa: string;
}

/**
 * Returns whether the Bazarcheh Tehran support desk is currently open
 * (Sat-Wed, 09:00-17:00 Asia/Tehran, excluding the 26 official 1405 holidays).
 */
export function getTehranOfficeStatus(nowMs: number): TehranOfficeStatus {
  const tehranMs = nowMs + TEHRAN_OFFSET_MS;
  const dayStart = Math.floor(tehranMs / MS_PER_DAY) * MS_PER_DAY;
  const d = new Date(tehranMs);
  const dow = d.getUTCDay();
  const isHoliday = HOLIDAYS_1405_GREGORIAN.has(formatTehranDateKey(dayStart));

  if (isHoliday) {
    return { isOpen: false, labelFa: 'تعطیل رسمی · شمارش SLA متوقف' };
  }
  if (dow === 4 || dow === 5) {
    return { isOpen: false, labelFa: 'پایان هفته · شمارش SLA متوقف' };
  }
  const hour = d.getUTCHours();
  if (hour >= BUSINESS_START_HOUR && hour < BUSINESS_END_HOUR) {
    return { isOpen: true, labelFa: 'در ساعات کاری (۹ تا ۱۷)' };
  }
  return { isOpen: false, labelFa: 'خارج از ساعت کاری · SLA متوقف' };
}

/**
 * Exact business minutes elapsed between two UTC epoch timestamps (ms)
 * under the Asia/Tehran Sat-Wed 09:00-17:00 + 1405 holiday calendar.
 */
export function businessMinutesBetween(startMs: number, endMs: number): number {
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) {
    return 0;
  }

  const startTehran = startMs + TEHRAN_OFFSET_MS;
  const endTehran = endMs + TEHRAN_OFFSET_MS;

  let dayStart = Math.floor(startTehran / MS_PER_DAY) * MS_PER_DAY;
  const lastDayStart = Math.floor(endTehran / MS_PER_DAY) * MS_PER_DAY;

  let totalMs = 0;
  while (dayStart <= lastDayStart) {
    if (isTehranBusinessDayMs(dayStart)) {
      const workStart = dayStart + BUSINESS_START_HOUR * MS_PER_HOUR;
      const workEnd = dayStart + BUSINESS_END_HOUR * MS_PER_HOUR;
      const overlapStart = Math.max(startTehran, workStart);
      const overlapEnd = Math.min(endTehran, workEnd);
      if (overlapEnd > overlapStart) {
        totalMs += overlapEnd - overlapStart;
      }
    }
    dayStart += MS_PER_DAY;
  }

  return totalMs / MS_PER_MINUTE;
}

/**
 * Exact (floating-point) business minutes remaining until the SLA breaches.
 * > 0: not yet overdue; <= 0: overdue (0 = breached right at 2h).
 */
export function exactBusinessMinutesLeft(
  receivedAtIso: string,
  nowMs: number,
  slaMinutes: number = DEFAULT_SLA_BUSINESS_MINUTES,
): number {
  const receivedMs = Date.parse(receivedAtIso);
  if (Number.isNaN(receivedMs)) return 0;
  const elapsed = businessMinutesBetween(receivedMs, nowMs);
  return slaMinutes - elapsed;
}

/**
 * Integer business minutes until the 2h SLA promise breaks.
 * Guarantees exact parity with the SLA threshold:
 *   left <= 0  <=>  elapsed >= slaMinutes (overdue / urgent)
 *   left >  0  <=>  elapsed <  slaMinutes (time remaining)
 */
export function businessMinutesLeft(
  receivedAtIso: string,
  nowMs: number,
  slaMinutes: number = DEFAULT_SLA_BUSINESS_MINUTES,
): number {
  const remaining = exactBusinessMinutesLeft(receivedAtIso, nowMs, slaMinutes);
  if (remaining > 0) {
    return Math.max(1, Math.round(remaining));
  }
  const rounded = Math.round(remaining);
  return rounded === 0 ? 0 : rounded;
}

export function isAnsweredAt(m: Message, nowMs: number): boolean {
  if (!m.answered_at) return false;
  const answeredMs = Date.parse(m.answered_at);
  return !Number.isNaN(answeredMs) && answeredMs <= nowMs;
}

/**
 * True if a message belongs in Sara's "needs attention" list at `nowMs`:
 * - Not a resend (duplicate_of === null)
 * - Assessed as high severity (never falling back to untrusted severity_hint)
 * - Not yet answered at `nowMs`
 */
export function isNeedsAttention(m: Message, nowMs: number): boolean {
  if (m.duplicate_of !== null) return false;
  if (isAnsweredAt(m, nowMs)) return false;
  if (m.severity !== null && m.severity !== undefined) {
    return m.severity === 'high';
  }
  return Boolean(m.is_urgent);
}

export interface AttentionItem {
  message: Message;
  minutesLeft: number;
  exactMinutesLeft: number;
  isOverdue: boolean;
}

/**
 * Builds the sorted needs-attention list for `nowMs`:
 * most overdue first (most negative minutesLeft), then 0, then closest to breaching.
 */
export function getAttentionItems(
  messages: Message[],
  nowMs: number,
  slaMinutes: number = DEFAULT_SLA_BUSINESS_MINUTES,
): AttentionItem[] {
  const items: AttentionItem[] = [];
  for (const message of messages) {
    if (!isNeedsAttention(message, nowMs)) continue;
    const exactLeft = exactBusinessMinutesLeft(message.received_at, nowMs, slaMinutes);
    const left = exactLeft > 0 ? Math.max(1, Math.round(exactLeft)) : Math.round(exactLeft) || 0;
    items.push({
      message,
      minutesLeft: left,
      exactMinutesLeft: exactLeft,
      isOverdue: left <= 0,
    });
  }

  items.sort((a, b) => {
    if (a.exactMinutesLeft !== b.exactMinutesLeft) {
      return a.exactMinutesLeft - b.exactMinutesLeft;
    }
    const ra = Date.parse(a.message.received_at);
    const rb = Date.parse(b.message.received_at);
    if (!Number.isNaN(ra) && !Number.isNaN(rb) && ra !== rb) {
      return ra - rb;
    }
    return a.message.message_id.localeCompare(b.message.message_id);
  });

  return items;
}
