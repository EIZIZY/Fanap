import { CATEGORIES, type Category } from '../types';
import { formatCategory, formatPercent } from '../format';

interface Props {
  counts: Partial<Record<Category, number>>;
  total: number;
  onSelectCategory?: (category: Category) => void;
}

export default function CategoryBreakdown({ counts, total, onSelectCategory }: Props) {
  return (
    <section className="rail-section" aria-label="موضوع پیام‌ها">
      <div className="rail-head">
        <h2 className="rail-title">موضوع پیام‌ها</h2>
        {onSelectCategory && <span className="rail-note">فیلتر</span>}
      </div>

      <ul className="category-list" role="list">
        {CATEGORIES.map((cat) => {
          const count = counts[cat] ?? 0;
          const pctText = formatPercent(count, total);
          const pctWidth = total > 0 ? Math.min(100, Math.max(0, (count / total) * 100)) : 0;
          const content = (
            <>
              <div className="cat-row">
                <span className="cat-name">{formatCategory(cat)}</span>
                <span className="cat-nums">
                  <span className="cat-count">{count.toLocaleString('en-US')}</span>
                  <span className="cat-pct">{pctText}</span>
                </span>
              </div>
              <div className="cat-track" aria-hidden="true">
                <span className="cat-fill" style={{ width: `${pctWidth.toFixed(1)}%` }} />
              </div>
            </>
          );

          return (
            <li key={cat} className="category-item">
              {onSelectCategory ? (
                <button
                  type="button"
                  className="cat-button"
                  onClick={() => onSelectCategory(cat)}
                >
                  {content}
                </button>
              ) : (
                <div className="cat-static">{content}</div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
