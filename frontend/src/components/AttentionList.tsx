import { useEffect, useMemo, useState } from 'react';
import type { Message } from '../types';
import type { AttentionItem } from '../sla';
import { requestDraft } from '../api';
import {
  formatCategory,
  formatChannel,
  formatCountdownFa,
  formatDate,
  toPersianDigits,
} from '../format';
import { renderHighlightedText } from '../highlight';
import {
  AlertTriangleIcon,
  CheckIcon,
  ChevronDownIcon,
  CopyIcon,
  PenIcon,
  RefreshIcon,
  XIcon,
} from './Icons';

interface Props {
  items: AttentionItem[];
  resetKey?: number;
  onNotify?: (message: string) => void;
}

type QueueFilter = 'all' | 'overdue' | 'upcoming';

interface DraftState {
  text: string;
  language: string;
  blocked: boolean;
  warnings: string[];
  error?: string;
  copied?: boolean;
}

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea copy fallback
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    document.body.appendChild(el);
    el.select();
    const ok = typeof document.execCommand === 'function' && document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export default function AttentionList({ items, resetKey, onNotify }: Props) {
  const [drafts, setDrafts] = useState<Record<string, DraftState>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<QueueFilter>('all');
  const [expandedBodies, setExpandedBodies] = useState<Record<string, boolean>>({});
  const [copiedOrderId, setCopiedOrderId] = useState<string | null>(null);

  useEffect(() => {
    setDrafts({});
    setBusyId(null);
    setQueueFilter('all');
    setExpandedBodies({});
  }, [resetKey]);

  const counts = useMemo(() => {
    let overdue = 0;
    for (const item of items) {
      if (item.isOverdue) overdue++;
    }
    return {
      all: items.length,
      overdue,
      upcoming: items.length - overdue,
    };
  }, [items]);

  const visibleItems = useMemo(() => {
    if (queueFilter === 'overdue') return items.filter((i) => i.isOverdue);
    if (queueFilter === 'upcoming') return items.filter((i) => !i.isOverdue);
    return items;
  }, [items, queueFilter]);

  async function onDraft(m: Message) {
    setBusyId(m.message_id);
    try {
      const d = await requestDraft({
        message_id: m.message_id,
        customer_id: m.customer_id,
        subject: m.subject,
        body: m.body,
      });
      setDrafts((prev) => ({
        ...prev,
        [m.message_id]: {
          text: d.blocked ? '' : d.draft,
          language: d.language,
          blocked: d.blocked,
          warnings: Array.isArray(d.warnings) ? d.warnings : [],
          copied: false,
        },
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setDrafts((prev) => ({
        ...prev,
        [m.message_id]: {
          text: '',
          language: '',
          blocked: true,
          warnings: [],
          error: msg,
          copied: false,
        },
      }));
    } finally {
      setBusyId(null);
    }
  }

  function onEditDraft(messageId: string, nextText: string) {
    setDrafts((prev) => {
      const cur = prev[messageId];
      if (!cur) return prev;
      return {
        ...prev,
        [messageId]: { ...cur, text: nextText, copied: false },
      };
    });
  }

  async function onApprove(messageId: string) {
    const cur = drafts[messageId];
    if (!cur || cur.blocked) return;
    await copyToClipboard(cur.text);
    setDrafts((prev) => {
      const existing = prev[messageId];
      if (!existing) return prev;
      return {
        ...prev,
        [messageId]: { ...existing, copied: true },
      };
    });
    onNotify?.('متن پاسخ تأیید و در کلیپ‌بورد کپی شد');
  }

  function onDismissDraft(messageId: string) {
    setDrafts((prev) => {
      if (!(messageId in prev)) return prev;
      const next = { ...prev };
      delete next[messageId];
      return next;
    });
  }

  async function onCopyOrder(orderRef: string, key: string) {
    await copyToClipboard(orderRef);
    setCopiedOrderId(key);
    onNotify?.(`شماره سفارش ${orderRef} کپی شد`);
    window.setTimeout(() => {
      setCopiedOrderId((cur) => (cur === key ? null : cur));
    }, 1800);
  }

  return (
    <section className="attention-column" aria-label="پیام‌های نیازمند توجه">
      {items.length > 0 && (
        <div className="queue-bar">
          <div className="queue-heading-wrap">
            <h2 className="queue-title">صف نیازمند توجه</h2>
            <span className="queue-hint">بیشترین تأخیر در بالا</span>
          </div>

          <div className="seg-control" role="group" aria-label="فیلتر صف نیازمند توجه">
            {(
              [
                ['all', 'همه', counts.all],
                ['overdue', 'تأخیر', counts.overdue],
                ['upcoming', 'در مهلت', counts.upcoming],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                className={`seg-btn ${queueFilter === key ? 'is-active' : ''}`}
                aria-pressed={queueFilter === key}
                onClick={() => setQueueFilter(key)}
              >
                <span>{label}</span>
                <span className="seg-count">{toPersianDigits(count)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        <div className="surface-empty">
          <p className="surface-empty-title">همه پیام‌های بحرانی رسیدگی شده‌اند.</p>
          <p className="surface-empty-sub">در حال حاضر هیچ پیام بحرانی بی‌پاسخی در صف وجود ندارد.</p>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="surface-empty">
          <p className="surface-empty-title">پیامی در این فیلتر وجود ندارد.</p>
          <button
            type="button"
            className="btn-secondary"
            onClick={() => setQueueFilter('all')}
          >
            نمایش کل صف
          </button>
        </div>
      ) : (
        <ol className="inbox-sheet" role="list">
          {visibleItems.map(({ message: m, minutesLeft, isOverdue }) => {
            const draftState = drafts[m.message_id];
            const textareaId = `draft-textarea-${m.message_id}`;
            const hasSubject = Boolean(m.subject && m.subject.trim());
            const isLongBody = (m.body || '').length > 210;
            const isBodyExpanded = Boolean(expandedBodies[m.message_id]);
            const isApproaching = !isOverdue && minutesLeft <= 45;
            const orderCopyKey = `${m.message_id}:${m.order_ref ?? ''}`;

            return (
              <li
                key={m.message_id}
                className={`inbox-row ${isOverdue ? 'is-overdue' : ''}`}
                data-testid="attention-row"
                data-message-id={m.message_id}
                data-business-minutes-left={minutesLeft}
              >
                <div className="row-head">
                  <div className="row-copy">
                    {hasSubject ? (
                      <>
                        <h3 className="row-subject" dir="auto">
                          {renderHighlightedText(m.subject)}
                        </h3>
                        <p
                          className={`row-body ${isLongBody && !isBodyExpanded ? 'is-clamped' : ''}`}
                          dir="auto"
                        >
                          {renderHighlightedText(m.body)}
                        </p>
                      </>
                    ) : (
                      <p
                        className={`row-body is-lead ${isLongBody && !isBodyExpanded ? 'is-clamped' : ''}`}
                        dir="auto"
                      >
                        {renderHighlightedText(m.body)}
                      </p>
                    )}

                    {isLongBody && (
                      <button
                        type="button"
                        className="btn-expand"
                        aria-expanded={isBodyExpanded}
                        onClick={() =>
                          setExpandedBodies((prev) => ({
                            ...prev,
                            [m.message_id]: !prev[m.message_id],
                          }))
                        }
                      >
                        <span>{isBodyExpanded ? 'بستن متن' : 'متن کامل'}</span>
                        <ChevronDownIcon
                          size={12}
                          className={isBodyExpanded ? 'icon-rotated' : ''}
                        />
                      </button>
                    )}

                    <div className="row-meta">
                      <span>{formatCategory(m.category)}</span>
                      <span className="meta-sep" aria-hidden="true">·</span>
                      <span>{formatChannel(m.channel)}</span>
                      <span className="meta-sep" aria-hidden="true">·</span>
                      <span className="meta-mono" dir="ltr">
                        {formatDate(m.received_at)}
                      </span>
                      <span className="meta-sep" aria-hidden="true">·</span>
                      <span className="meta-mono" dir="ltr">
                        {m.message_id}
                      </span>
                      {m.order_ref && (
                        <>
                          <span className="meta-sep" aria-hidden="true">·</span>
                          <button
                            type="button"
                            className="order-copy-btn"
                            dir="ltr"
                            onClick={() => onCopyOrder(m.order_ref!, orderCopyKey)}
                            title="کپی شماره سفارش"
                          >
                            <span>{m.order_ref}</span>
                            <span className="icon-swap" aria-hidden="true">
                              {copiedOrderId === orderCopyKey ? (
                                <CheckIcon size={11} className="icon-ok" />
                              ) : (
                                <CopyIcon size={11} />
                              )}
                            </span>
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="row-controls">
                    <span
                      className={`sla-readout ${
                        isOverdue ? 'is-overdue' : isApproaching ? 'is-approaching' : 'is-normal'
                      }`}
                    >
                      <span
                        className={`dot ${
                          isOverdue
                            ? 'dot-critical'
                            : isApproaching
                              ? 'dot-caution'
                              : 'dot-neutral'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{formatCountdownFa(minutesLeft)}</span>
                    </span>

                    <button
                      type="button"
                      className="btn-secondary btn-draft-action"
                      data-testid="draft-button"
                      disabled={busyId === m.message_id}
                      onClick={() => onDraft(m)}
                    >
                      {busyId === m.message_id ? (
                        <>
                          <span className="spinner spinner-ink" aria-hidden="true" />
                          <span>در حال تولید…</span>
                        </>
                      ) : (
                        <>
                          <PenIcon size={12} />
                          <span>پیش‌نویس</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>

                {draftState && (
                  <div className="draft-panel">
                    {draftState.blocked || draftState.error ? (
                      <div
                        role="alert"
                        className="draft-warning-box"
                        data-testid="draft-warning"
                      >
                        <AlertTriangleIcon size={14} className="warning-icon" />
                        <div className="warning-body">
                          <div className="warning-head">
                            <strong>امکان تولید پیش‌نویس امن وجود نداشت</strong>
                            <div className="inline-actions">
                              <button
                                type="button"
                                className="btn-ghost-xs"
                                disabled={busyId === m.message_id}
                                onClick={() => onDraft(m)}
                              >
                                <RefreshIcon size={12} />
                                <span>تلاش مجدد</span>
                              </button>
                              <button
                                type="button"
                                className="btn-ghost-xs"
                                onClick={() => onDismissDraft(m.message_id)}
                              >
                                <XIcon size={12} />
                                <span>بستن</span>
                              </button>
                            </div>
                          </div>
                          {draftState.error && (
                            <p className="warning-msg" dir="auto">
                              {draftState.error}
                            </p>
                          )}
                          {draftState.warnings.length > 0 && (
                            <ul className="warning-list">
                              {draftState.warnings.map((w, idx) => (
                                <li key={idx} dir="auto">
                                  {w}
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div className="draft-composer">
                        {draftState.warnings.length > 0 && (
                          <div
                            role="status"
                            className="draft-warning-box"
                            data-testid="draft-warning"
                          >
                            <AlertTriangleIcon size={14} className="warning-icon" />
                            <div className="warning-body">
                              <strong>هشدار بررسی پیش‌نویس</strong>
                              <ul className="warning-list">
                                {draftState.warnings.map((w, idx) => (
                                  <li key={idx} dir="auto">
                                    {w}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        )}

                        <div className="composer-head">
                          <div className="composer-title-group">
                            <label htmlFor={textareaId} className="composer-label">
                              پیش‌نویس پاسخ
                            </label>
                            {draftState.language && (
                              <span className="tag-muted">
                                {draftState.language === 'fa'
                                  ? 'فارسی'
                                  : draftState.language === 'en'
                                    ? 'English'
                                    : draftState.language}
                              </span>
                            )}
                          </div>

                          <div className="inline-actions">
                            <button
                              type="button"
                              className="btn-ghost-xs"
                              disabled={busyId === m.message_id}
                              onClick={() => onDraft(m)}
                            >
                              <RefreshIcon size={12} />
                              <span>تولید مجدد</span>
                            </button>
                            <button
                              type="button"
                              className="btn-ghost-xs"
                              onClick={() => onDismissDraft(m.message_id)}
                            >
                              <XIcon size={12} />
                              <span>بستن</span>
                            </button>
                          </div>
                        </div>

                        <textarea
                          id={textareaId}
                          className="composer-textarea"
                          data-testid="draft-text"
                          dir="auto"
                          rows={4}
                          value={draftState.text}
                          onChange={(e) => onEditDraft(m.message_id, e.target.value)}
                        />

                        <div className="composer-foot">
                          <span className="composer-note">
                            بدون وعده مالی یا زمانی · ارسال خودکار انجام نمی‌شود
                          </span>

                          <div className="composer-actions">
                            <span
                              role="status"
                              className={`copied-feedback ${draftState.copied ? 'is-visible' : ''}`}
                            >
                              <CheckIcon size={12} />
                              <span>کپی شد</span>
                            </span>
                            <button
                              type="button"
                              className="btn-primary btn-sm btn-approve-fixed"
                              data-testid="draft-approve"
                              onClick={() => onApprove(m.message_id)}
                            >
                              <CopyIcon size={12} />
                              <span>تأیید و کپی</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
