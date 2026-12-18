import type { ReactNode } from 'react';

const ORDER_REF_REGEX = /(BZ-[0-9۰-۹٠-٩]+)/gi;

/**
 * Safely renders untrusted text as React text nodes while highlighting Bazarcheh
 * order references (Latin, Persian, and Arabic-Indic digits) in <mark> elements.
 * Never uses innerHTML / dangerouslySetInnerHTML.
 */
export function renderHighlightedText(text: string): ReactNode {
  if (!text) return '';
  const parts = text.split(ORDER_REF_REGEX);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (idx % 2 === 1) {
      return (
        <mark key={idx} className="order-ref" dir="ltr">
          {part}
        </mark>
      );
    }
    return part;
  });
}
