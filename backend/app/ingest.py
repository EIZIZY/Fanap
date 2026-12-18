"""Loading the support-system CSV export into a DataFrame."""
from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path
from typing import IO
from zoneinfo import ZoneInfo

import pandas as pd

from .text_utils import jalali_to_gregorian, normalize_digits

TEHRAN_TZ = ZoneInfo("Asia/Tehran")

# Matches Jalali/Shamsi timestamps like "1405/06/01 23:20" or "۱۴۰۵/۰۵/۲۳ ۰۶:۵۴:۰۰"
_JALALI_TS_RE = re.compile(
    r"^(\d{4})[/-](\d{1,2})[/-](\d{1,2})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$"
)

COLUMNS: list[str] = [
    "message_id",
    "customer_id",
    "channel",
    "received_at",
    "answered_at",
    "subject",
    "body",
    "order_ref",
    "severity_hint",
]


def parse_single_timestamp(raw: str | None) -> pd.Timestamp | pd.NaT:
    """Parse an ISO-8601 timestamp or a Jalali Tehran-time timestamp into UTC."""
    text = normalize_digits(str(raw or "")).strip()
    if not text:
        return pd.NaT

    match = _JALALI_TS_RE.match(text)
    if match is not None:
        year, month, day, hour, minute, sec_str = match.groups()
        jy = int(year)
        if 1300 <= jy <= 1500:
            try:
                gy, gm, gd = jalali_to_gregorian(jy, int(month), int(day))
                dt_tehran = datetime(
                    gy,
                    gm,
                    gd,
                    int(hour),
                    int(minute),
                    int(sec_str) if sec_str is not None else 0,
                    tzinfo=TEHRAN_TZ,
                )
                return pd.Timestamp(dt_tehran.astimezone(timezone.utc))
            except ValueError:
                return pd.NaT

    try:
        ts = pd.Timestamp(text)
    except (ValueError, TypeError):
        return pd.NaT
    if pd.isna(ts):
        return pd.NaT
    if ts.tzinfo is None:
        ts = ts.tz_localize("UTC")
    else:
        ts = ts.tz_convert("UTC")
    return ts


def parse_timestamps(values: pd.Series) -> pd.Series:
    """Parse export timestamps (ISO-8601 UTC or Jalali Asia/Tehran) into tz-aware UTC."""
    parsed = [parse_single_timestamp(v) for v in values]
    return pd.Series(pd.to_datetime(parsed, utc=True), index=values.index)


def load_messages(source: str | Path | IO[bytes] | IO[str]) -> pd.DataFrame:
    """Read a support export and return one row per valid message, in file order."""
    df = pd.read_csv(source, dtype=str, keep_default_na=False)

    missing = [c for c in COLUMNS if c not in df.columns]
    if missing:
        raise ValueError(f"export is missing columns: {', '.join(missing)}")

    df = df[COLUMNS].fillna("")
    for col in ("message_id", "customer_id", "channel", "order_ref", "severity_hint"):
        df[col] = df[col].str.strip()
    df["severity_hint"] = df["severity_hint"].str.lower()

    df = df[df["message_id"] != ""]

    df["received_at"] = parse_timestamps(df["received_at"])
    df["answered_at"] = parse_timestamps(df["answered_at"])

    # Discard rows whose received_at is missing or truly unparseable
    df = df.dropna(subset=["received_at"])

    return df.reset_index(drop=True)
