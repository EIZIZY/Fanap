import { toPersianDigits } from '../format';

interface Props {
  total: number;
  urgent: number;
  attentionCount?: number;
  duplicates?: number;
  answeredUnique?: number;
}

export default function SummaryTiles({
  total,
  urgent,
  attentionCount = 0,
  duplicates = 0,
  answeredUnique,
}: Props) {
  const upcomingCount = Math.max(0, attentionCount - urgent);
  const responseRate =
    answeredUnique !== undefined && total > 0
      ? Math.min(100, Math.round((answeredUnique / total) * 100))
      : null;

  return (
    <section className="metrics-strip" aria-label="خلاصه آمار پیام‌ها">
      <div className="metric-cell">
        <span className="metric-label">
          {urgent > 0 && <span className="dot dot-critical" aria-hidden="true" />}
          <span>فوری</span>
        </span>
        <div className="metric-val-row">
          <span
            className={`metric-num ${urgent > 0 ? 'is-urgent' : ''}`}
            data-testid="urgent-count"
          >
            {String(urgent)}
          </span>
          <span className="metric-meta">
            {urgent > 0 ? 'نقض مهلت ۲ ساعته' : 'بدون تأخیر'}
          </span>
        </div>
      </div>

      <div className="metric-cell">
        <span className="metric-label">نیازمند توجه</span>
        <div className="metric-val-row">
          <span className="metric-num" data-testid="attention-count">
            {String(attentionCount)}
          </span>
          <span className="metric-meta">
            {upcomingCount > 0 ? `${toPersianDigits(upcomingCount)} در مهلت` : 'بحرانی بی‌پاسخ'}
          </span>
        </div>
      </div>

      <div className="metric-cell">
        <span className="metric-label">پیام‌های یکتا</span>
        <div className="metric-val-row">
          <span className="metric-num" data-testid="total">
            {total.toLocaleString('en-US')}
          </span>
          {duplicates > 0 ? (
            <span className="metric-meta" data-testid="duplicates-count">
              {toPersianDigits(duplicates)} تکراری حذف شد
            </span>
          ) : (
            <span className="metric-meta">بدون تکرار</span>
          )}
        </div>
      </div>

      {responseRate !== null && answeredUnique !== undefined && (
        <div className="metric-cell">
          <span className="metric-label">پاسخ‌داده‌شده</span>
          <div className="metric-val-row">
            <span className="metric-num">{responseRate}%</span>
            <span className="metric-meta">
              {toPersianDigits(answeredUnique)} از {toPersianDigits(total)}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
