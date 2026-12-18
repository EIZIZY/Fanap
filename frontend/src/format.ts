import { TEHRAN_OFFSET_MINUTES } from './sla';

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

const CATEGORY_LABELS_FA: Record<string, string> = {
  delivery: 'ارسال و تحویل',
  payment: 'پرداخت',
  refund: 'بازگشت وجه',
  product_quality: 'کیفیت محصول',
  account: 'حساب کاربری',
  other: 'سایر',
};

const CHANNEL_LABELS_FA: Record<string, string> = {
  app: 'اپلیکیشن',
  web: 'وب‌سایت',
  website: 'وب‌سایت',
  web_form: 'فرم وب',
  form: 'فرم وب',
  email: 'ایمیل',
  telegram: 'تلگرام',
  instagram: 'اینستاگرام',
};

export function toPersianDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
}

export function formatPercent(part: number, total: number): string {
  if (!total || total <= 0 || !Number.isFinite(part)) return '0.0%';
  return `${((part / total) * 100).toFixed(1)}%`;
}

export function formatCategory(cat: string): string {
  if (CATEGORY_LABELS_FA[cat]) {
    return CATEGORY_LABELS_FA[cat];
  }
  const label = cat.replace(/_/g, ' ');
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function formatChannel(channel: string): string {
  const key = (channel || '').trim().toLowerCase();
  if (!key) return '—';
  return CHANNEL_LABELS_FA[key] ?? channel;
}

/**
 * Formats an ISO-8601 timestamp in Asia/Tehran time (UTC+03:30) as YYYY-MM-DD HH:mm.
 */
export function formatDate(iso: string | null): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const tehran = new Date(ms + TEHRAN_OFFSET_MINUTES * 60_000);
  const yyyy = tehran.getUTCFullYear();
  const mm = String(tehran.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(tehran.getUTCDate()).padStart(2, '0');
  const hh = String(tehran.getUTCHours()).padStart(2, '0');
  const mi = String(tehran.getUTCMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${mi}`;
}

export function formatTehranClock(nowMs: number): string {
  const tehran = new Date(nowMs + TEHRAN_OFFSET_MINUTES * 60_000);
  const hh = String(tehran.getUTCHours()).padStart(2, '0');
  const mi = String(tehran.getUTCMinutes()).padStart(2, '0');
  return toPersianDigits(`${hh}:${mi}`);
}

export function formatBusinessDurationFa(totalMinutes: number): string {
  const abs = Math.abs(Math.round(totalMinutes));
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  if (hours > 0 && minutes > 0) {
    return `${toPersianDigits(hours)} ساعت و ${toPersianDigits(minutes)} دقیقه`;
  }
  if (hours > 0) {
    return `${toPersianDigits(hours)} ساعت`;
  }
  return `${toPersianDigits(minutes)} دقیقه`;
}

export function formatCountdownFa(minutesLeft: number): string {
  if (minutesLeft > 0) {
    return `${formatBusinessDurationFa(minutesLeft)} باقی‌مانده`;
  }
  if (minutesLeft === 0) {
    return 'پایان مهلت ۲ ساعته (فوری)';
  }
  return `${formatBusinessDurationFa(minutesLeft)} تأخیر`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${toPersianDigits(bytes)} بایت`;
  if (bytes < 1024 * 1024) return `${toPersianDigits((bytes / 1024).toFixed(1))} کیلوبایت`;
  return `${toPersianDigits((bytes / (1024 * 1024)).toFixed(1))} مگابایت`;
}
