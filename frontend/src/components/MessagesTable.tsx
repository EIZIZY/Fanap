import { useId, useMemo, useState } from 'react';
import { CATEGORIES, type Category, type Message } from '../types';
import { isAnsweredAt } from '../sla';
import { formatCategory, formatChannel, formatDate, toPersianDigits } from '../format';
import { renderHighlightedText } from '../highlight';
import { ChevronDownIcon, SearchIcon, XIcon } from './Icons';

const PAGE_STEP = 200;

type StatusFilter = 'all' | 'urgent' | 'unanswered' | 'answered' | 'duplicate';

interface Props {
  messages: Message[];
  overdueIds?: ReadonlySet<string>;
  nowMs?: number;
  categoryFilter?: 'all' | Category;
  onCategoryFilterChange?: (cat: 'all' | Category) => void;
}

function normalizeSearchDigits(value: string): string {
  return value
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660));
}

function formatSeverityFa(severity: string | null): string {
  switch ((severity || '').toLowerCase()) {
    case 'high':
      return 'بحرانی';
    case 'medium':
      return 'متوسط';
    case 'low':
      return 'عادی';
    default:
      return 'نامشخص';
  }
}

export default function MessagesTable({
  messages,
  overdueIds,
  nowMs,
  categoryFilter: controlledCategory,
  onCategoryFilterChange,
}: Props) {
  const searchId = useId();
  const catFilterId = useId();
  const channelFilterId = useId();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [channelFilter, setChannelFilter] = useState<string>('all');
  const [localCategory, setLocalCategory] = useState<'all' | Category>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(PAGE_STEP);

  const categoryFilter = controlledCategory ?? localCategory;
  const setCategoryFilter = onCategoryFilterChange ?? setLocalCategory;

  const isMsgAnswered = (m: Message): boolean =>
    nowMs !== undefined ? isAnsweredAt(m, nowMs) : Boolean(m.answered_at);

  const availableChannels = useMemo(() => {
    const set = new Set<string>();
    for (const m of messages) {
      const ch = (m.channel || '').trim().toLowerCase();
      if (ch) set.add(ch);
    }
    return Array.from(set).sort();
  }, [messages]);

  const statusCounts = useMemo(() => {
    let urgent = 0;
    let unanswered = 0;
    let answered = 0;
    let duplicate = 0;
    for (const m of messages) {
      const isDuplicate = m.duplicate_of !== null;
      const isOverdue = overdueIds ? overdueIds.has(m.message_id) : m.is_urgent;
      const msgAnswered = nowMs !== undefined ? isAnsweredAt(m, nowMs) : Boolean(m.answered_at);
      if (isDuplicate) {
        duplicate++;
      } else {
        if (isOverdue) urgent++;
        if (msgAnswered) answered++;
        else unanswered++;
      }
    }
    return {
      all: messages.length,
      urgent,
      unanswered,
      answered,
      duplicate,
    };
  }, [messages, overdueIds, nowMs]);

  const filtered = useMemo(() => {
    const q = normalizeSearchDigits(query.trim()).toLowerCase();
    return messages.filter((m) => {
      const isOverdue = overdueIds ? overdueIds.has(m.message_id) : m.is_urgent;
      const isDuplicate = m.duplicate_of !== null;
      const msgAnswered = nowMs !== undefined ? isAnsweredAt(m, nowMs) : Boolean(m.answered_at);

      if (statusFilter === 'urgent' && (!isOverdue || isDuplicate)) return false;
      if (statusFilter === 'unanswered' && (msgAnswered || isDuplicate)) return false;
      if (statusFilter === 'answered' && (!msgAnswered || isDuplicate)) return false;
      if (statusFilter === 'duplicate' && !isDuplicate) return false;
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (
        channelFilter !== 'all' &&
        (m.channel || '').trim().toLowerCase() !== channelFilter
      ) {
        return false;
      }

      if (q) {
        const hay = normalizeSearchDigits(
          `${m.message_id} ${m.order_ref ?? ''} ${m.customer_id} ${m.subject} ${m.body}`,
        ).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [messages, overdueIds, nowMs, query, statusFilter, categoryFilter, channelFilter]);

  const rows = filtered.slice(0, visibleLimit);
  const hasFilters =
    query.trim() !== '' ||
    statusFilter !== 'all' ||
    categoryFilter !== 'all' ||
    channelFilter !== 'all';

  return (
    <section className="messages-view" aria-label="فهرست همه پیام‌ها">
      <div className="toolbar">
        <div className="toolbar-row">
          <div className="search-field">
            <SearchIcon size={14} className="search-icon" />
            <label htmlFor={searchId} className="visually-hidden">
              جستجو در پیام‌ها
            </label>
            <input
              id={searchId}
              type="search"
              dir="auto"
              className="search-input"
              placeholder="جستجو در پیام، سفارش یا شناسه…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setVisibleLimit(PAGE_STEP);
              }}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                onClick={() => setQuery('')}
                aria-label="پاک کردن جستجو"
              >
                <XIcon size={12} />
              </button>
            )}
          </div>

          <div className="toolbar-selects">
            <label htmlFor={catFilterId} className="visually-hidden">
              فیلتر دسته‌بندی
            </label>
            <select
              id={catFilterId}
              className="select-input"
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value as 'all' | Category);
                setVisibleLimit(PAGE_STEP);
              }}
            >
              <option value="all">همه موضوع‌ها</option>
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategory(cat)}
                </option>
              ))}
            </select>

            {availableChannels.length > 1 && (
              <>
                <label htmlFor={channelFilterId} className="visually-hidden">
                  فیلتر کانال
                </label>
                <select
                  id={channelFilterId}
                  className="select-input"
                  value={channelFilter}
                  onChange={(e) => {
                    setChannelFilter(e.target.value);
                    setVisibleLimit(PAGE_STEP);
                  }}
                >
                  <option value="all">همه کانال‌ها</option>
                  {availableChannels.map((ch) => (
                    <option key={ch} value={ch}>
                      {formatChannel(ch)}
                    </option>
                  ))}
                </select>
              </>
            )}

            {hasFilters && (
              <button
                type="button"
                className="btn-reset"
                onClick={() => {
                  setQuery('');
                  setStatusFilter('all');
                  setCategoryFilter('all');
                  setChannelFilter('all');
                  setVisibleLimit(PAGE_STEP);
                }}
              >
                پاک کردن
              </button>
            )}
          </div>
        </div>

        <div className="filter-group" role="group" aria-label="فیلتر وضعیت">
          {(
            [
              ['all', 'همه', statusCounts.all],
              ['urgent', 'فوری', statusCounts.urgent],
              ['unanswered', 'بی‌پاسخ', statusCounts.unanswered],
              ['answered', 'پاسخ‌داده‌شده', statusCounts.answered],
              ['duplicate', 'تکراری', statusCounts.duplicate],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              className={`filter-pill ${statusFilter === key ? 'is-active' : ''}`}
              aria-pressed={statusFilter === key}
              onClick={() => {
                setStatusFilter(key);
                setVisibleLimit(PAGE_STEP);
              }}
            >
              <span>{label}</span>
              <span className="pill-count">{count.toLocaleString('en-US')}</span>
            </button>
          ))}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="surface-empty">
          <p className="surface-empty-title">پیامی مطابق این فیلتر پیدا نشد.</p>
          {hasFilters && (
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
                setCategoryFilter('all');
                setChannelFilter('all');
              }}
            >
              نمایش همه پیام‌ها
            </button>
          )}
        </div>
      ) : (
        <div className="table-sheet">
          <div className="table-wrap" tabIndex={0} role="region" aria-label="جدول پیام‌ها">
            <table className="data-table">
              <caption className="visually-hidden">جدول پیام‌های پشتیبانی مشتریان</caption>
              <thead>
                <tr>
                  <th scope="col">پیام</th>
                  <th scope="col">وضعیت</th>
                  <th scope="col">موضوع</th>
                  <th scope="col">کانال</th>
                  <th scope="col">دریافت</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const isOverdue = overdueIds ? overdueIds.has(m.message_id) : m.is_urgent;
                  const isDuplicate = m.duplicate_of !== null;
                  const msgAnswered = isMsgAnswered(m);
                  const isExpanded = expandedId === m.message_id;
                  const hasSubject = Boolean(m.subject && m.subject.trim());

                  return (
                    <tr
                      key={m.message_id}
                      className={`msg-row ${isDuplicate ? 'is-duplicate' : ''} ${isExpanded ? 'is-expanded' : ''}`}
                      onClick={() =>
                        setExpandedId((cur) => (cur === m.message_id ? null : m.message_id))
                      }
                    >
                      <td dir="auto" className="body-cell" data-label="پیام">
                        {hasSubject ? (
                          <>
                            <div className="msg-subject" dir="auto">
                              {renderHighlightedText(m.subject)}
                            </div>
                            <div
                              className={`msg-snippet ${isExpanded ? 'is-full' : ''}`}
                              dir="auto"
                            >
                              {renderHighlightedText(m.body)}
                            </div>
                          </>
                        ) : (
                          <div
                            className={`msg-lead-body ${isExpanded ? 'is-full' : ''}`}
                            dir="auto"
                          >
                            {renderHighlightedText(m.body)}
                          </div>
                        )}

                        {isExpanded && (
                          <div className="msg-expanded-meta" dir="rtl">
                            <span>
                              شناسه:{' '}
                              <code className="meta-mono" dir="ltr">
                                {m.message_id}
                              </code>
                            </span>
                            {m.order_ref && (
                              <span>
                                سفارش:{' '}
                                <code className="meta-mono" dir="ltr">
                                  {m.order_ref}
                                </code>
                              </span>
                            )}
                            <span>
                              مشتری:{' '}
                              <code className="meta-mono" dir="ltr">
                                {m.customer_id}
                              </code>
                            </span>
                            <span>شدت: {formatSeverityFa(m.severity)}</span>
                            {m.answered_at && (
                              <span>
                                پاسخ:{' '}
                                <code className="meta-mono" dir="ltr">
                                  {formatDate(m.answered_at)}
                                </code>
                              </span>
                            )}
                            {m.duplicate_of && (
                              <span>
                                تکرارِ:{' '}
                                <code className="meta-mono" dir="ltr">
                                  {m.duplicate_of}
                                </code>
                              </span>
                            )}
                          </div>
                        )}
                      </td>

                      <td className="col-nowrap" data-label="وضعیت">
                        {isDuplicate ? (
                          <span className="status-pill is-muted">تکراری</span>
                        ) : isOverdue ? (
                          <span className="status-pill is-critical">
                            <span className="dot dot-critical" aria-hidden="true" />
                            <span>فوری</span>
                          </span>
                        ) : msgAnswered ? (
                          <span className="status-pill is-positive">پاسخ‌داده‌شده</span>
                        ) : (
                          <span className="status-pill is-caution">بی‌پاسخ</span>
                        )}
                      </td>

                      <td className="col-muted col-nowrap" data-label="موضوع">
                        {formatCategory(m.category)}
                      </td>

                      <td className="col-muted col-nowrap" data-label="کانال">
                        {formatChannel(m.channel)}
                      </td>

                      <td dir="ltr" className="col-time col-nowrap" data-label="دریافت">
                        {formatDate(m.received_at)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="table-footer">
            <p className="table-footnote">
              نمایش {toPersianDigits(rows.length)} از {toPersianDigits(filtered.length)} پیام
            </p>
            {filtered.length > visibleLimit && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setVisibleLimit((v) => v + PAGE_STEP)}
              >
                <ChevronDownIcon size={13} />
                <span>نمایش {toPersianDigits(Math.min(PAGE_STEP, filtered.length - visibleLimit))} پیام بیشتر</span>
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
