import { useMemo } from 'react';
import type { Message } from '../types';
import { formatChannel, formatPercent } from '../format';

interface Props {
  messages: Message[];
}

export default function ChannelBreakdown({ messages }: Props) {
  const { entries, total } = useMemo(() => {
    const map = new Map<string, number>();
    let uniqueCount = 0;
    for (const m of messages) {
      if (m.duplicate_of !== null) continue;
      uniqueCount++;
      const ch = (m.channel || 'other').trim().toLowerCase() || 'other';
      map.set(ch, (map.get(ch) ?? 0) + 1);
    }
    const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    return { entries: sorted, total: uniqueCount };
  }, [messages]);

  return (
    <>
      {entries.length > 0 && (
        <section className="rail-section rail-divider" aria-label="کانال‌های ورودی">
          <div className="rail-head">
            <h2 className="rail-title">کانال‌ها</h2>
            <span className="rail-note">یکتا</span>
          </div>
          <div className="channel-list">
            {entries.map(([channel, count]) => (
              <div key={channel} className="channel-row">
                <span className="channel-name">{formatChannel(channel)}</span>
                <span className="cat-nums">
                  <span className="cat-count">{count.toLocaleString('en-US')}</span>
                  <span className="cat-pct">{formatPercent(count, total)}</span>
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      <p className="rail-footnote">
        ساعات کاری: شنبه تا چهارشنبه ۰۹:۰۰–۱۷:۰۰ تهران · ۲۶ تعطیل رسمی ۱۴۰۵ لحاظ می‌شود.
      </p>
    </>
  );
}
