import {
  HOLIDAYS_1405_GREGORIAN,
  HOLIDAYS_1405_JALALI,
  businessMinutesBetween,
  businessMinutesLeft,
  getAttentionItems,
  getTehranOfficeStatus,
  jalaliStringToGregorianIso,
} from './sla';
import type { Message } from './types';

function makeMsg(overrides: Partial<Message>): Message {
  return {
    message_id: 'M1',
    category: 'payment',
    is_urgent: false,
    order_ref: 'BZ-10001',
    duplicate_of: null,
    customer_id: 'C1',
    channel: 'app',
    received_at: '2026-08-24T05:30:00Z',
    answered_at: null,
    subject: 'Double charge',
    body: 'Charged twice for BZ-10001',
    severity: 'high',
    severity_hint: 'low',
    ...overrides,
  };
}

describe('1405 Jalali holiday calendar', () => {
  it('encodes all 26 official 1405 public holidays accurately', () => {
    expect(HOLIDAYS_1405_JALALI).toHaveLength(26);
    expect(HOLIDAYS_1405_GREGORIAN.size).toBe(26);

    const expectedKeyDates: Record<string, string> = {
      '1405/01/01': '2026-03-21',
      '1405/01/02': '2026-03-22',
      '1405/01/03': '2026-03-23',
      '1405/01/04': '2026-03-24',
      '1405/01/12': '2026-04-01',
      '1405/01/13': '2026-04-02',
      '1405/01/25': '2026-04-14',
      '1405/03/07': '2026-05-28',
      '1405/03/14': '2026-06-04',
      '1405/03/15': '2026-06-05',
      '1405/04/05': '2026-06-26',
      '1405/04/06': '2026-06-27',
      '1405/05/15': '2026-08-06',
      '1405/05/23': '2026-08-14',
      '1405/05/25': '2026-08-16',
      '1405/06/01': '2026-08-23',
      '1405/06/10': '2026-09-01',
      '1405/08/24': '2026-11-15',
      '1405/10/03': '2026-12-24',
      '1405/10/17': '2027-01-07',
      '1405/11/05': '2027-01-25',
      '1405/11/22': '2027-02-11',
      '1405/12/10': '2027-03-01',
      '1405/12/20': '2027-03-11',
      '1405/12/21': '2027-03-12',
      '1405/12/29': '2027-03-20',
    };

    for (const [jalali, gregorian] of Object.entries(expectedKeyDates)) {
      expect(jalaliStringToGregorianIso(jalali)).toBe(gregorian);
      expect(HOLIDAYS_1405_GREGORIAN.has(gregorian)).toBe(true);
    }
  });
});

describe('Tehran business-minutes SLA math', () => {
  it('counts within a single Tehran business day (09:00-17:00 UTC+03:30)', () => {
    // Monday 2026-10-26: 05:30Z = 09:00 Tehran, 07:30Z = 11:00 Tehran -> 120 min
    const start = Date.parse('2026-10-26T05:30:00Z');
    const end = Date.parse('2026-10-26T07:30:00Z');
    expect(businessMinutesBetween(start, end)).toBe(120);
    expect(businessMinutesLeft('2026-10-26T05:30:00Z', end)).toBe(0);
  });

  it('skips Thursday and Friday (Iranian weekend) and counts Saturday & Sunday', () => {
    // Wed 2026-10-21 16:00 Tehran (12:30Z) -> Sat 2026-10-24 10:00 Tehran (06:30Z)
    // 60 min on Wed + 0 Thu + 0 Fri + 60 min on Sat = 120 min -> 0 left (urgent)
    const start = Date.parse('2026-10-21T12:30:00Z');
    const end = Date.parse('2026-10-24T06:30:00Z');
    expect(businessMinutesBetween(start, end)).toBe(120);
    expect(businessMinutesLeft('2026-10-21T12:30:00Z', end)).toBe(0);

    // Fri 2026-10-23 16:00Z -> Mon 2026-10-26 10:00Z (13:30 Tehran):
    // Fri=0, Sat=480, Sun=480, Mon 09:00-13:30=270 => 1230 min (20.5h)
    expect(
      businessMinutesBetween(
        Date.parse('2026-10-23T16:00:00Z'),
        Date.parse('2026-10-26T10:00:00Z'),
      ),
    ).toBe(1230);
  });

  it('skips holiday 1405/06/01 (Sun 2026-08-23) before sample export time', () => {
    // Sun 2026-08-23 is 1405/06/01 holiday; Mon 2026-08-24T07:00:00Z = 10:30 Tehran (90 min)
    const now = Date.parse('2026-08-24T07:00:00Z');
    expect(businessMinutesLeft('2026-08-23T08:00:00Z', now)).toBe(30);
    // Sat 2026-08-22 16:00 Tehran (12:30Z) -> 60 min Sat + 0 Sun (holiday) + 90 min Mon = 150 min -> -30 left
    expect(businessMinutesLeft('2026-08-22T12:30:00Z', now)).toBe(-30);
  });

  it('skips holiday 1405/01/25 (Tue 2026-04-14) before eval export time', () => {
    // Tue 2026-04-14 is 1405/01/25 holiday; Wed 2026-04-15T07:00:00Z = 10:30 Tehran (90 min)
    const now = Date.parse('2026-04-15T07:00:00Z');
    expect(businessMinutesLeft('2026-04-14T10:00:00Z', now)).toBe(30);
    // Mon 2026-04-13 16:30 Tehran (13:00Z) -> 30 min Mon + 0 Tue (holiday) + 90 min Wed = 120 min -> 0 left
    expect(businessMinutesLeft('2026-04-13T13:00:00Z', now)).toBe(0);
  });

  it('preserves exact 2h urgency boundary even with sub-minute seconds', () => {
    // 119m 45s elapsed -> still > 0 (not yet urgent -> returns 1, NOT 0)
    const start = '2026-10-26T05:30:00Z';
    expect(businessMinutesLeft(start, Date.parse('2026-10-26T07:29:45Z'))).toBe(1);
    // 120m 00s elapsed -> exact boundary -> 0 (urgent)
    expect(businessMinutesLeft(start, Date.parse('2026-10-26T07:30:00Z'))).toBe(0);
    // 120m 20s elapsed -> overdue -> 0 (still <= 0, urgent)
    expect(businessMinutesLeft(start, Date.parse('2026-10-26T07:30:20Z'))).toBe(0);
    // 120m 40s elapsed -> -1
    expect(businessMinutesLeft(start, Date.parse('2026-10-26T07:30:40Z'))).toBe(-1);
  });
});

describe('getAttentionItems', () => {
  it('filters to unanswered non-duplicate high-severity messages and sorts most overdue first', () => {
    const now = Date.parse('2026-08-24T07:00:00Z'); // Mon 10:30 Tehran
    const msgs: Message[] = [
      // Not overdue yet (30 min left) - must still be included!
      makeMsg({ message_id: 'M_SOON', received_at: '2026-08-23T12:00:00Z' }),
      // Most overdue (-30 min left)
      makeMsg({ message_id: 'M_MOST_OVERDUE', received_at: '2026-08-22T12:30:00Z' }),
      // Exact 2h (0 min left)
      makeMsg({ message_id: 'M_EXACT', received_at: '2026-08-22T13:00:00Z' }),
      // Duplicate - excluded
      makeMsg({ message_id: 'M_DUP', received_at: '2026-08-22T10:00:00Z', duplicate_of: 'M_MOST_OVERDUE' }),
      // Answered - excluded
      makeMsg({ message_id: 'M_ANS', received_at: '2026-08-22T10:00:00Z', answered_at: '2026-08-24T06:00:00Z' }),
      // Low assessed severity despite high severity_hint - excluded
      makeMsg({ message_id: 'M_LOW', received_at: '2026-08-22T10:00:00Z', severity: 'low', severity_hint: 'high' }),
    ];

    const items = getAttentionItems(msgs, now);
    expect(items.map((i) => i.message.message_id)).toEqual([
      'M_MOST_OVERDUE',
      'M_EXACT',
      'M_SOON',
    ]);
    expect(items.map((i) => i.minutesLeft)).toEqual([-30, 0, 30]);
    expect(items.map((i) => i.isOverdue)).toEqual([true, true, false]);
  });
});

describe('getTehranOfficeStatus', () => {
  it('identifies open hours, after-hours, weekend, and 1405 holidays accurately', () => {
    // Mon 2026-08-24 10:30 Tehran -> open
    expect(getTehranOfficeStatus(Date.parse('2026-08-24T07:00:00Z')).isOpen).toBe(true);
    // Mon 2026-08-24 17:30 Tehran -> closed after hours
    expect(getTehranOfficeStatus(Date.parse('2026-08-24T14:00:00Z')).isOpen).toBe(false);
    // Sun 2026-08-23 11:00 Tehran (1405/06/01 holiday) -> closed holiday
    const hol = getTehranOfficeStatus(Date.parse('2026-08-23T07:30:00Z'));
    expect(hol.isOpen).toBe(false);
    expect(hol.labelFa).toContain('تعطیل');
    // Thu 2026-10-22 11:00 Tehran -> closed weekend
    const wknd = getTehranOfficeStatus(Date.parse('2026-10-22T07:30:00Z'));
    expect(wknd.isOpen).toBe(false);
    expect(wknd.labelFa).toContain('پایان هفته');
  });
});
