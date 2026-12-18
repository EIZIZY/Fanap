import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { vi } from 'vitest';
import SummaryTiles from './components/SummaryTiles';
import CategoryBreakdown from './components/CategoryBreakdown';
import MessagesTable from './components/MessagesTable';
import AttentionList from './components/AttentionList';
import App from './App';
import { getAttentionItems } from './sla';
import type { AnalyzeResult, Message } from './types';

function makeMessage(overrides: Partial<Message> = {}): Message {
  return {
    message_id: 'M100',
    category: 'payment',
    is_urgent: true,
    order_ref: 'BZ-48219',
    duplicate_of: null,
    customer_id: 'C100',
    channel: 'app',
    received_at: '2026-08-24T05:30:00Z',
    answered_at: null,
    subject: 'Double charge on order',
    body: 'Amount deducted twice for BZ-48219.',
    severity: 'high',
    severity_hint: 'low',
    ...overrides,
  };
}

describe('SummaryTiles', () => {
  it('renders urgent-count, attention-count, total, and duplicates note', () => {
    render(<SummaryTiles total={1200} urgent={7} attentionCount={10} duplicates={12} />);
    expect(screen.getByTestId('urgent-count')).toHaveTextContent('7');
    expect(screen.getByTestId('attention-count')).toHaveTextContent('10');
    expect(screen.getByTestId('total')).toHaveTextContent('1,200');
    expect(screen.getByTestId('duplicates-count')).toHaveTextContent('۱۲');
  });
});

describe('CategoryBreakdown', () => {
  it('renders all six categories when all are present', () => {
    const counts = {
      delivery: 4,
      payment: 2,
      refund: 1,
      product_quality: 1,
      account: 1,
      other: 1,
    };
    render(<CategoryBreakdown counts={counts} total={10} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getByText('40.0%')).toBeInTheDocument();
  });

  it('does not crash when categories are missing or total is zero', () => {
    render(<CategoryBreakdown counts={{ delivery: 0 }} total={0} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(6);
    expect(screen.getAllByText('0.0%')).toHaveLength(6);
  });
});

describe('MessagesTable XSS & order highlighting', () => {
  it('renders HTML/XSS payloads safely as escaped text and highlights Latin, Persian, and Arabic-Indic order refs', () => {
    const xssMessages: Message[] = [
      makeMessage({
        message_id: 'MXSS1',
        subject: 'Strange cart text',
        body: 'Hi <img src=x onerror="window.__xss=1"> order BZ-48219 and BZ-۴۱۸۱۹۱ and BZ-٩٧١٩٢',
      }),
      makeMessage({
        message_id: 'MXSS2',
        subject: 'Invoice glitch',
        body: 'اسم من به شکل <script>window.__xss=1</script> نمایش داده می‌شود (bz-999)',
      }),
    ];

    const { container } = render(<MessagesTable messages={xssMessages} />);

    expect(container.querySelectorAll('img')).toHaveLength(0);
    expect(container.querySelectorAll('script')).toHaveLength(0);
    expect((window as unknown as Record<string, unknown>).__xss).toBeUndefined();

    expect(
      screen.getByText(/<img src=x onerror="window\.__xss=1">/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/<script>window\.__xss=1<\/script>/),
    ).toBeInTheDocument();

    const marks = Array.from(container.querySelectorAll('mark.order-ref')).map(
      (el) => el.textContent,
    );
    expect(marks).toEqual(['BZ-48219', 'BZ-۴۱۸۱۹۱', 'BZ-٩٧١٩٢', 'bz-999']);

    // Customer text cells must use dir="auto"
    const bodyCells = container.querySelectorAll('td.body-cell');
    bodyCells.forEach((cell) => {
      expect(cell).toHaveAttribute('dir', 'auto');
    });
  });

  it('filters messages by search query and status filter and expands row details on click', () => {
    const msgs: Message[] = [
      makeMessage({ message_id: 'M1', subject: '', body: 'Parcel never arrived', is_urgent: true }),
      makeMessage({ message_id: 'M2', subject: '', body: 'Duplicate resend', duplicate_of: 'M1', is_urgent: false }),
    ];
    render(<MessagesTable messages={msgs} overdueIds={new Set(['M1'])} />);

    expect(screen.getByText('Parcel never arrived')).toBeInTheDocument();
    expect(screen.getByText('Duplicate resend')).toBeInTheDocument();

    // Expand row to reveal message_id and order_ref metadata
    fireEvent.click(screen.getByText('Parcel never arrived'));
    expect(screen.getByText('M1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /تکراری/ }));
    expect(screen.queryByText('Parcel never arrived')).not.toBeInTheDocument();
    expect(screen.getByText('Duplicate resend')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /همه/ }));
    fireEvent.change(screen.getByLabelText('جستجو در پیام‌ها'), { target: { value: 'Parcel' } });
    expect(screen.getByText('Parcel never arrived')).toBeInTheDocument();
    expect(screen.queryByText('Duplicate resend')).not.toBeInTheDocument();
  });

  it('supports Persian-digit search and frozen-clock answered_at consistency', () => {
    const msgs: Message[] = [
      makeMessage({
        message_id: 'M_FUTURE_ANS',
        order_ref: 'BZ-418191',
        received_at: '2026-08-24T05:30:00Z',
        answered_at: '2026-08-24T09:00:00Z',
        body: 'Check order BZ-418191',
      }),
    ];
    // Frozen clock BEFORE answered_at -> must show as unanswered ("بی‌پاسخ")
    render(
      <MessagesTable
        messages={msgs}
        overdueIds={new Set()}
        nowMs={Date.parse('2026-08-24T07:00:00Z')}
      />,
    );
    expect(screen.getByText('بی‌پاسخ', { selector: 'span.status-pill' })).toBeInTheDocument();

    // Searching with Persian digits finds Latin order_ref
    fireEvent.change(screen.getByLabelText('جستجو در پیام‌ها'), { target: { value: '۴۱۸۱۹۱' } });
    expect(screen.getByText(/Check order/)).toBeInTheDocument();
  });
});

describe('AttentionList draft reply UX', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('generates editable draft on demand and copies edited text on approve', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message_id: 'M100',
          draft: 'Initial safe draft',
          language: 'en',
          blocked: false,
          warnings: [],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const now = Date.parse('2026-08-24T08:00:00Z'); // 11:30 Tehran -> 150 min elapsed -> -30 left
    const items = getAttentionItems([makeMessage()], now);

    render(<AttentionList items={items} />);

    const row = screen.getByTestId('attention-row');
    expect(row).toHaveAttribute('data-message-id', 'M100');
    expect(row).toHaveAttribute('data-business-minutes-left', '-30');
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('draft-button'));

    const textarea = await screen.findByTestId('draft-text');
    expect(textarea.tagName).toBe('TEXTAREA');
    expect(textarea).toHaveAttribute('dir', 'auto');
    expect(textarea).toHaveValue('Initial safe draft');

    fireEvent.change(textarea, { target: { value: 'Edited final reply by Sara' } });
    fireEvent.click(screen.getByTestId('draft-approve'));

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('Edited final reply by Sara');
    });
  });

  it('shows draft-warning and hides draft-text when draft is blocked', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          message_id: 'M100',
          draft: '',
          language: 'fa',
          blocked: true,
          warnings: ['LLM is not configured'],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const now = Date.parse('2026-08-24T08:00:00Z');
    const items = getAttentionItems([makeMessage()], now);
    render(<AttentionList items={items} />);

    fireEvent.click(screen.getByTestId('draft-button'));

    const warning = await screen.findByTestId('draft-warning');
    expect(warning).toHaveTextContent('LLM is not configured');
    expect(screen.queryByTestId('draft-text')).not.toBeInTheDocument();
    expect(screen.queryByTestId('draft-approve')).not.toBeInTheDocument();
  });

  it('shows draft-warning when draft request fails', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValueOnce(new Error('Network down'));

    const now = Date.parse('2026-08-24T08:00:00Z');
    const items = getAttentionItems([makeMessage()], now);
    render(<AttentionList items={items} />);

    fireEvent.click(screen.getByTestId('draft-button'));

    const warning = await screen.findByTestId('draft-warning');
    expect(warning).toHaveTextContent('Network down');
    expect(screen.queryByTestId('draft-text')).not.toBeInTheDocument();
  });
});

describe('App live clock & zero extra API/LLM calls', () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('updates urgent-count and attention-row countdown live without re-calling /api/analyze', async () => {
    vi.useFakeTimers();
    // Mon 2026-08-24 10:30 Tehran (07:00Z) — Sun 2026-08-23 was holiday 1405/06/01
    vi.setSystemTime(new Date('2026-08-24T07:00:00Z'));

    const analyzePayload: AnalyzeResult = {
      total_unique_messages: 2,
      category_counts: {
        delivery: 1,
        payment: 1,
        refund: 0,
        product_quality: 0,
        account: 0,
        other: 0,
      },
      urgent_message_ids: ['M_OVERDUE'],
      messages: [
        // Sat 16:00 Tehran -> 60m Sat + 0 Sun (holiday) + 90m Mon = 150m -> -30 left
        makeMessage({
          message_id: 'M_OVERDUE',
          received_at: '2026-08-22T12:30:00Z',
          is_urgent: true,
        }),
        // Sun (holiday) -> 0m Sun + 90m Mon = 90m -> +30 left initially, becomes -5 after 35 min!
        makeMessage({
          message_id: 'M_SOON',
          category: 'delivery',
          received_at: '2026-08-23T11:00:00Z',
          is_urgent: false,
        }),
      ],
    };

    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify(analyzePayload), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    render(<App />);

    const file = new File(['message_id\nM1'], 'sample.csv', { type: 'text/csv' });
    fireEvent.change(screen.getByTestId('upload-input'), {
      target: { files: [file] },
    });

    await act(async () => {
      fireEvent.click(screen.getByTestId('analyze-button'));
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(screen.getByTestId('urgent-count')).toHaveTextContent('1');
    const initialRows = screen.getAllByTestId('attention-row');
    expect(initialRows).toHaveLength(2);
    expect(initialRows[0]).toHaveAttribute('data-message-id', 'M_OVERDUE');
    expect(initialRows[0]).toHaveAttribute('data-business-minutes-left', '-30');
    expect(initialRows[1]).toHaveAttribute('data-message-id', 'M_SOON');
    expect(initialRows[1]).toHaveAttribute('data-business-minutes-left', '30');

    // Advance browser clock by 35 minutes (Mon 10:30 -> 11:05 Tehran)
    await act(async () => {
      vi.advanceTimersByTime(35 * 60_000);
    });

    expect(screen.getByTestId('urgent-count')).toHaveTextContent('2');
    const updatedRows = screen.getAllByTestId('attention-row');
    expect(updatedRows[0]).toHaveAttribute('data-business-minutes-left', '-65');
    expect(updatedRows[1]).toHaveAttribute('data-business-minutes-left', '-5');

    // Zero additional API calls during live ticking!
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/analyze');
  });
});
