from __future__ import annotations

from datetime import date, datetime, timezone

from app.sla import (
    PUBLIC_HOLIDAYS,
    TEHRAN_TZ,
    business_hours_between,
    business_minutes_left,
    is_business_day,
)
from app.urgency import is_urgent


def _utc(*args: int) -> datetime:
    return datetime(*args, tzinfo=timezone.utc)


def _tehran(*args: int) -> datetime:
    return datetime(*args, tzinfo=TEHRAN_TZ)


def test_public_holiday_count_and_key_dates() -> None:
    assert len(PUBLIC_HOLIDAYS) == 26
    # 1405/01/01 = 2026-03-21 (Nowruz)
    assert date(2026, 3, 21) in PUBLIC_HOLIDAYS
    # 1405/01/25 = 2026-04-14 (eval_messages.csv export - 1 day)
    assert date(2026, 4, 14) in PUBLIC_HOLIDAYS
    # 1405/06/01 = 2026-08-23 (messages_sample.csv export - 1 day)
    assert date(2026, 8, 23) in PUBLIC_HOLIDAYS
    # 1405/12/29 = 2027-03-20
    assert date(2027, 3, 20) in PUBLIC_HOLIDAYS


def test_sat_to_wed_workweek_and_thu_fri_off() -> None:
    # 2026-10-22 Thu (off), 2026-10-23 Fri (off), 2026-10-24 Sat (work), 2026-10-25 Sun (work)
    assert not is_business_day(date(2026, 10, 22))
    assert not is_business_day(date(2026, 10, 23))
    assert is_business_day(date(2026, 10, 24))
    assert is_business_day(date(2026, 10, 25))
    assert is_business_day(date(2026, 10, 26))
    assert is_business_day(date(2026, 10, 27))
    assert is_business_day(date(2026, 10, 28))


def test_business_hours_within_one_day_tehran() -> None:
    # Monday 2026-10-26: 10:00 UTC = 13:30 Tehran, 13:30 UTC = 17:00 Tehran -> 3.5h
    assert business_hours_between(_utc(2026, 10, 26, 10, 0), _utc(2026, 10, 26, 13, 30)) == 3.5
    # 13:30 UTC = 17:00 Tehran (closing time) -> 16:00 UTC = 19:30 Tehran -> 0h
    assert business_hours_between(_utc(2026, 10, 26, 13, 30), _utc(2026, 10, 26, 16, 0)) == 0.0
    # 05:30 UTC = 09:00 Tehran (opening time) -> 07:30 UTC = 11:00 Tehran -> 2.0h
    assert business_hours_between(_utc(2026, 10, 26, 5, 30), _utc(2026, 10, 26, 7, 30)) == 2.0


def test_business_hours_skip_iranian_weekend() -> None:
    # Wed 2026-10-21 16:00 Tehran -> Sat 2026-10-24 10:00 Tehran: 1h Wed + 0h Thu/Fri + 1h Sat = 2.0h
    assert business_hours_between(_tehran(2026, 10, 21, 16, 0), _tehran(2026, 10, 24, 10, 0)) == 2.0
    # Fri 2026-10-23 16:00 UTC -> Mon 2026-10-26 10:00 UTC (13:30 Tehran):
    # Fri off (0h) + Sat 8h + Sun 8h + Mon 4.5h = 20.5h
    assert business_hours_between(_utc(2026, 10, 23, 16, 0), _utc(2026, 10, 26, 10, 0)) == 20.5


def test_holiday_1405_06_01_and_1405_01_25_excluded() -> None:
    # Sunday 2026-08-23 (1405/06/01) is a public holiday; Mon 2026-08-24 10:30 Tehran = 07:00 UTC
    assert not is_business_day(date(2026, 8, 23))
    assert business_hours_between(_tehran(2026, 8, 23, 10, 0), _utc(2026, 8, 24, 7, 0)) == 1.5
    assert not is_urgent("high", _tehran(2026, 8, 23, 10, 0), None, _utc(2026, 8, 24, 7, 0), 2.0)

    # Tuesday 2026-04-14 (1405/01/25) is a public holiday; Wed 2026-04-15 10:30 Tehran = 07:00 UTC
    assert not is_business_day(date(2026, 4, 14))
    assert business_hours_between(_tehran(2026, 4, 14, 14, 32), _utc(2026, 4, 15, 7, 0)) == 1.5
    assert not is_urgent("high", _tehran(2026, 4, 14, 14, 32), None, _utc(2026, 4, 15, 7, 0), 2.0)


def test_exact_two_hour_boundary_and_minutes_left() -> None:
    start = _tehran(2026, 10, 26, 9, 0)
    # 1h 59m elapsed -> 1 business minute left, not urgent
    assert business_minutes_left(start, _tehran(2026, 10, 26, 10, 59), 2.0) == 1
    assert not is_urgent("high", start, None, _tehran(2026, 10, 26, 10, 59), 2.0)

    # Exactly 2.0h elapsed -> 0 business minutes left, already urgent
    assert business_minutes_left(start, _tehran(2026, 10, 26, 11, 0), 2.0) == 0
    assert is_urgent("high", start, None, _tehran(2026, 10, 26, 11, 0), 2.0)

    # 2h 15m elapsed -> -15 business minutes left, urgent
    assert business_minutes_left(start, _tehran(2026, 10, 26, 11, 15), 2.0) == -15
    assert is_urgent("high", start, None, _tehran(2026, 10, 26, 11, 15), 2.0)

    # Once answered (even late), no longer urgent
    assert not is_urgent(
        "high",
        start,
        _tehran(2026, 10, 26, 11, 10),
        _tehran(2026, 10, 26, 11, 15),
        2.0,
    )


def test_business_hours_empty_interval() -> None:
    t = _utc(2026, 10, 26, 10, 0)
    assert business_hours_between(t, t) == 0.0
    assert business_hours_between(_utc(2026, 10, 26, 12, 0), t) == 0.0
