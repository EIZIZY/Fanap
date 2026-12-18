from __future__ import annotations

import io
from pathlib import Path

import pandas as pd

from app.ingest import load_messages


def test_loads_all_clean_rows(sample_csv: Path) -> None:
    df = load_messages(sample_csv)
    assert list(df["message_id"]) == ["M001", "M002", "M003", "M004"]
    assert "does not work" in df.loc[3, "body"]


def test_iso_timestamps_are_utc(sample_csv: Path) -> None:
    df = load_messages(sample_csv)
    assert df.loc[0, "received_at"] == pd.Timestamp("2026-10-26T08:00:00Z")
    assert str(df["received_at"].dt.tz) == "UTC"
    assert pd.isna(df.loc[1, "answered_at"])


def test_jalali_timestamps_latin_persian_and_arabic_digits() -> None:
    csv_text = """\
message_id,customer_id,channel,received_at,answered_at,subject,body,order_ref,severity_hint
M1,C1,app,1405/05/24 13:09,2026-08-15T10:00:00Z,s1,body1,,low
M2,C2,app,۱۴۰۵/۰۱/۲۵ ۱۴:۳۲,۱۴۰۵/۰۱/۲۵ ۱۵:۰۲,s2,body2,,medium
M3,C3,app,2026-08-15T12:00:00Z,1405/05/24 13:09,s3,resend with earlier answer,,high
   ,,,,,,,,
,,,,,,,,
M4,C4,app,١٤٠٥/٠٦/٠١ ٢٣:٢٠,,s4,arabic indic digits,,low
"""
    df = load_messages(io.StringIO(csv_text))
    assert list(df["message_id"]) == ["M1", "M2", "M3", "M4"]
    # 1405/05/24 13:09 Tehran (UTC+03:30) == 2026-08-15T09:39:00Z
    assert df.loc[0, "received_at"] == pd.Timestamp("2026-08-15T09:39:00Z")
    # 1405/01/25 14:32 Tehran == 2026-04-14T11:02:00Z; answered 15:02 == 11:32:00Z
    assert df.loc[1, "received_at"] == pd.Timestamp("2026-04-14T11:02:00Z")
    assert df.loc[1, "answered_at"] == pd.Timestamp("2026-04-14T11:32:00Z")
    # M3 has answered_at < received_at (resend carrying original answer time) -> must NOT be dropped
    assert df.loc[2, "answered_at"] == pd.Timestamp("2026-08-15T09:39:00Z")
    # 1405/06/01 23:20 Tehran == 2026-08-23T19:50:00Z
    assert df.loc[3, "received_at"] == pd.Timestamp("2026-08-23T19:50:00Z")
    assert pd.isna(df.loc[3, "answered_at"])
