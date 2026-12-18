import {
  formatCategory,
  formatChannel,
  formatCountdownFa,
  formatDate,
  formatPercent,
} from './format';

describe('format helpers', () => {
  it('formats percentages safely including zero total', () => {
    expect(formatPercent(1, 4)).toBe('25.0%');
    expect(formatPercent(0, 0)).toBe('0.0%');
  });

  it('formats category labels in Persian', () => {
    expect(formatCategory('delivery')).toBe('ارسال و تحویل');
    expect(formatCategory('payment')).toBe('پرداخت');
    expect(formatCategory('refund')).toBe('بازگشت وجه');
    expect(formatCategory('product_quality')).toBe('کیفیت محصول');
    expect(formatCategory('account')).toBe('حساب کاربری');
    expect(formatCategory('other')).toBe('سایر');
  });

  it('formats ISO timestamps in Asia/Tehran time (UTC+03:30)', () => {
    expect(formatDate('2026-08-24T07:00:00Z')).toBe('2026-08-24 10:30');
    expect(formatDate(null)).toBe('—');
  });

  it('formats Persian SLA countdown strings', () => {
    expect(formatCountdownFa(45)).toContain('باقی‌مانده');
    expect(formatCountdownFa(0)).toContain('فوری');
    expect(formatCountdownFa(-75)).toContain('تأخیر');
  });

  it('formats channels including web_form and empty values', () => {
    expect(formatChannel('web_form')).toBe('فرم وب');
    expect(formatChannel('telegram')).toBe('تلگرام');
    expect(formatChannel('')).toBe('—');
  });
});
