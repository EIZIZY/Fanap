"""Business-hours arithmetic for the Bazarcheh support SLA.

Support works Saturday to Wednesday, 09:00-17:00 Asia/Tehran.
Thursday, Friday, and the 26 official 1405 Iranian public holidays are closed.
"""
from __future__ import annotations

import math
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from .text_utils import jalali_to_gregorian

TEHRAN_TZ = ZoneInfo("Asia/Tehran")
BUSINESS_START = time(9, 0)
BUSINESS_END = time(17, 0)
# Python weekday(): Mon=0, Tue=1, Wed=2, Thu=3, Fri=4, Sat=5, Sun=6
BUSINESS_WEEKDAYS = frozenset({5, 6, 0, 1, 2})

HOLIDAYS_1405_JALALI: tuple[tuple[int, int, int], ...] = (
    (1405, 1, 1),
    (1405, 1, 2),
    (1405, 1, 3),
    (1405, 1, 4),
    (1405, 1, 12),
    (1405, 1, 13),
    (1405, 1, 25),
    (1405, 3, 7),
    (1405, 3, 14),
    (1405, 3, 15),
    (1405, 4, 5),
    (1405, 4, 6),
    (1405, 5, 15),
    (1405, 5, 23),
    (1405, 5, 25),
    (1405, 6, 1),
    (1405, 6, 10),
    (1405, 8, 24),
    (1405, 10, 3),
    (1405, 10, 17),
    (1405, 11, 5),
    (1405, 11, 22),
    (1405, 12, 10),
    (1405, 12, 20),
    (1405, 12, 21),
    (1405, 12, 29),
)

PUBLIC_HOLIDAYS: frozenset[date] = frozenset(
    date(*jalali_to_gregorian(jy, jm, jd)) for jy, jm, jd in HOLIDAYS_1405_JALALI
)


def is_business_day(day: datetime | date) -> bool:
    """Return True if ``day`` (converted to Tehran local date if datetime) is a workday."""
    if isinstance(day, datetime):
        local_date = day.astimezone(TEHRAN_TZ).date() if day.tzinfo else day.date()
    else:
        local_date = day
    return local_date.weekday() in BUSINESS_WEEKDAYS and local_date not in PUBLIC_HOLIDAYS


def business_hours_between(start: datetime, end: datetime) -> float:
    """Number of Tehran business hours in the half-open interval ``[start, end)``."""
    if end <= start:
        return 0.0

    start_ir = start.astimezone(TEHRAN_TZ)
    end_ir = end.astimezone(TEHRAN_TZ)

    total = timedelta(0)
    current_date = start_ir.date()
    end_date = end_ir.date()

    while current_date <= end_date:
        if is_business_day(current_date):
            opens = datetime.combine(current_date, BUSINESS_START, tzinfo=TEHRAN_TZ)
            closes = datetime.combine(current_date, BUSINESS_END, tzinfo=TEHRAN_TZ)
            lo = max(opens, start_ir)
            hi = min(closes, end_ir)
            if hi > lo:
                total += hi - lo
        current_date += timedelta(days=1)

    return total.total_seconds() / 3600.0


def business_minutes_left(
    received_at: datetime,
    now: datetime,
    sla_hours: float = 2.0,
) -> int:
    """Integer business minutes remaining until ``sla_hours`` elapse.

    Returns ``0`` at the exact SLA boundary and negative integers when overdue.
    Always returns ``>= 1`` while strictly within the SLA so ``<= 0`` matches
    the urgency condition ``business_hours_between(received_at, now) >= sla_hours``.
    """
    elapsed_hours = business_hours_between(received_at, now)
    remaining_minutes = (sla_hours - elapsed_hours) * 60.0
    if elapsed_hours >= sla_hours - 1e-9:
        return int(math.floor(remaining_minutes + 1e-9))
    return max(1, int(math.ceil(remaining_minutes - 1e-9)))
