import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { analyze } from './api';
import type { AnalyzeResult, Category } from './types';
import { getAttentionItems, getTehranOfficeStatus, isAnsweredAt } from './sla';
import { formatTehranClock, toPersianDigits } from './format';
import { AlertTriangleIcon, BrandMark } from './components/Icons';
import UploadForm from './components/UploadForm';
import SummaryTiles from './components/SummaryTiles';
import CategoryBreakdown from './components/CategoryBreakdown';
import ChannelBreakdown from './components/ChannelBreakdown';
import AttentionList from './components/AttentionList';
import MessagesTable from './components/MessagesTable';
import ThemeToggle from './components/ThemeToggle';
import Toast from './components/Toast';

const LIVE_TICK_MS = 15_000;

type ActiveTab = 'attention' | 'messages';

export default function App() {
  const [result, setResult] = useState<AnalyzeResult | null>(null);
  const [activeFileName, setActiveFileName] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [uploadSeq, setUploadSeq] = useState(0);
  const [activeTab, setActiveTab] = useState<ActiveTab>('attention');
  const [tableCategory, setTableCategory] = useState<'all' | Category>('all');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const attentionTabRef = useRef<HTMLButtonElement>(null);
  const messagesTabRef = useRef<HTMLButtonElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, LIVE_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const notify = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  async function handleSubmit(file: File) {
    setLoading(true);
    setError(null);
    const currentNow = Date.now();
    setNowMs(currentNow);
    try {
      const data = await analyze(file, new Date(currentNow).toISOString());
      setResult(data);
      setActiveFileName(file.name);
      setActiveTab('attention');
      setTableCategory('all');
      setUploadSeq((s) => s + 1);
      setNowMs(Date.now());
    } catch (e) {
      setResult(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  const officeStatus = useMemo(() => getTehranOfficeStatus(nowMs), [nowMs]);

  const attentionItems = useMemo(
    () => (result ? getAttentionItems(result.messages, nowMs) : []),
    [result, nowMs],
  );

  const overdueIds = useMemo(
    () =>
      new Set(
        attentionItems
          .filter((item) => item.isOverdue)
          .map((item) => item.message.message_id),
      ),
    [attentionItems],
  );

  const { duplicateCount, answeredUniqueCount } = useMemo(() => {
    if (!result) return { duplicateCount: 0, answeredUniqueCount: 0 };
    let dups = 0;
    let answered = 0;
    for (const m of result.messages) {
      if (m.duplicate_of !== null) {
        dups++;
      } else if (isAnsweredAt(m, nowMs)) {
        answered++;
      }
    }
    return { duplicateCount: dups, answeredUniqueCount: answered };
  }, [result, nowMs]);

  function handleSelectCategory(cat: Category) {
    setTableCategory(cat);
    setActiveTab('messages');
  }

  function handleTabKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const next: ActiveTab =
        e.key === 'Home'
          ? 'attention'
          : e.key === 'End'
            ? 'messages'
            : activeTab === 'attention'
              ? 'messages'
              : 'attention';
      setActiveTab(next);
      (next === 'attention' ? attentionTabRef : messagesTabRef).current?.focus();
    }
  }

  return (
    <div className="page-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        پرش به محتوای اصلی
      </a>

      <header className="topbar">
        <div className="wrap topbar-inner">
          <div className="topbar-start">
            <div className="brand">
              <BrandMark />
              <span className="brand-name">بازارچه</span>
              <span className="brand-slash" aria-hidden="true">/</span>
              <span className="brand-section">پشتیبانی</span>
            </div>

            <span
              className="clock-chip"
              title={officeStatus.labelFa}
              aria-live="off"
            >
              <span
                className={`dot ${officeStatus.isOpen ? 'dot-positive' : 'dot-neutral'}`}
                aria-hidden="true"
              />
              <span>تهران {formatTehranClock(nowMs)}</span>
            </span>
          </div>

          <div className="topbar-end">
            {result && (
              <UploadForm
                onSubmit={handleSubmit}
                loading={loading}
                inline={true}
                activeFileName={activeFileName}
              />
            )}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="wrap main-content">
        {error && (
          <div className="error-strip" role="alert">
            <AlertTriangleIcon size={15} />
            <span>{error}</span>
          </div>
        )}

        {!result ? (
          <UploadForm onSubmit={handleSubmit} loading={loading} inline={false} />
        ) : (
          <div className="workspace">
            <h1 className="visually-hidden">داشبورد پشتیبانی بازارچه</h1>

            <SummaryTiles
              total={result.total_unique_messages}
              urgent={overdueIds.size}
              attentionCount={attentionItems.length}
              duplicates={duplicateCount}
              answeredUnique={answeredUniqueCount}
            />

            <div className="tabs-header">
              <div
                className="tab-bar"
                role="tablist"
                aria-label="بخش‌های داشبورد"
                onKeyDown={handleTabKeyDown}
              >
                <button
                  ref={attentionTabRef}
                  id="tab-attention"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'attention'}
                  tabIndex={activeTab === 'attention' ? 0 : -1}
                  className={`tab-btn ${activeTab === 'attention' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('attention')}
                >
                  <span>نیازمند توجه</span>
                  <span className="tab-count">{toPersianDigits(attentionItems.length)}</span>
                </button>

                <button
                  ref={messagesTabRef}
                  id="tab-messages"
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'messages'}
                  tabIndex={activeTab === 'messages' ? 0 : -1}
                  className={`tab-btn ${activeTab === 'messages' ? 'is-active' : ''}`}
                  onClick={() => setActiveTab('messages')}
                >
                  <span>همه پیام‌ها</span>
                  <span className="tab-count">{toPersianDigits(result.messages.length)}</span>
                </button>
              </div>
            </div>

            {activeTab === 'attention' ? (
              <div
                role="tabpanel"
                aria-labelledby="tab-attention"
                className="attention-grid"
              >
                <AttentionList
                  items={attentionItems}
                  resetKey={uploadSeq}
                  onNotify={notify}
                />
                <aside className="side-rail" aria-label="خلاصه موضوع و کانال‌ها">
                  <CategoryBreakdown
                    counts={result.category_counts}
                    total={result.total_unique_messages}
                    onSelectCategory={handleSelectCategory}
                  />
                  <ChannelBreakdown messages={result.messages} />
                </aside>
              </div>
            ) : (
              <div role="tabpanel" aria-labelledby="tab-messages">
                <MessagesTable
                  messages={result.messages}
                  overdueIds={overdueIds}
                  nowMs={nowMs}
                  categoryFilter={tableCategory}
                  onCategoryFilterChange={setTableCategory}
                />
              </div>
            )}
          </div>
        )}
      </main>

      <Toast message={toastMsg} />
    </div>
  );
}
