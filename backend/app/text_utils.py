"""Shared Unicode, Persian/Arabic, digit, and Jalali calendar utilities."""
from __future__ import annotations

import re
import unicodedata
from datetime import date

_DIGIT_TABLE = str.maketrans(
    "۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩",
    "01234567890123456789",
)

_PERSIAN_CHAR_TABLE = str.maketrans(
    {
        "\u064a": "\u06cc",  # Arabic Yeh (ي) -> Persian Yeh (ی)
        "\u0649": "\u06cc",  # Alef Maksura (ى) -> Persian Yeh (ی)
        "\u0643": "\u06a9",  # Arabic Kaf (ك) -> Persian Kaf (ک)
        "\u0629": "\u0647",  # Teh Marbuta (ة) -> Heh (ه)
    }
)

# Zero-width & formatting characters that must be removed (not turned into spaces)
_INVISIBLE_RE = re.compile(r"[\u200c\u200d\u200e\u200f\ufeff\u00ad\u0640]")


def normalize_digits(text: str | None) -> str:
    """Convert Persian (۰-۹) and Arabic-Indic (٠-٩) digits to ASCII 0-9."""
    if not text:
        return ""
    return text.translate(_DIGIT_TABLE)


def strip_invisible(text: str | None) -> str:
    """Remove ZWNJ, ZWJ, directional marks, BOM, and tatweel."""
    if not text:
        return ""
    return _INVISIBLE_RE.sub("", text)


def normalize_persian_text(text: str | None, *, remove_invisible: bool = True) -> str:
    """Normalize Unicode NFC, Arabic/Persian letter variants, and digits."""
    if not text:
        return ""
    out = unicodedata.normalize("NFC", text)
    if remove_invisible:
        out = _INVISIBLE_RE.sub("", out)
    out = out.translate(_PERSIAN_CHAR_TABLE)
    out = out.translate(_DIGIT_TABLE)
    return out


def jalali_to_gregorian(jy: int, jm: int, jd: int) -> tuple[int, int, int]:
    """Convert a Jalali (Solar Hijri) date (jy, jm, jd) to Gregorian (gy, gm, gd).

    Uses the standard 33-year astronomical/Borkowski JDF algorithm, exact across
    1244-1472 SH (1865-2093 CE).
    """
    if not (1 <= jm <= 12):
        raise ValueError(f"invalid Jalali month: {jm}")
    max_day = 31 if jm <= 6 else 30
    if not (1 <= jd <= max_day):
        raise ValueError(f"invalid Jalali day {jd} for month {jm}")

    jy_adj = jy + 1595
    days = (
        -355668
        + (365 * jy_adj)
        + ((jy_adj // 33) * 8)
        + (((jy_adj % 33) + 3) // 4)
        + jd
    )
    if jm < 7:
        days += (jm - 1) * 31
    else:
        days += ((jm - 7) * 30) + 186

    gy = 400 * (days // 146097)
    days %= 146097
    if days > 36524:
        days -= 1
        gy += 100 * (days // 36524)
        days %= 36524
        if days >= 365:
            days += 1
    gy += 4 * (days // 1461)
    days %= 1461
    if days > 365:
        gy += (days - 1) // 365
        days = (days - 1) % 365
    gd = days + 1

    is_leap = (gy % 4 == 0 and gy % 100 != 0) or (gy % 400 == 0)
    month_days = [0, 31, 29 if is_leap else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
    gm = 1
    while gm <= 12 and gd > month_days[gm]:
        gd -= month_days[gm]
        gm += 1

    # Sanity-check resulting Gregorian date
    date(gy, gm, gd)
    return gy, gm, gd
