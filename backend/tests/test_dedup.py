from __future__ import annotations

from pathlib import Path

import pandas as pd

from app.dedup import mark_duplicates, normalize_body
from app.ingest import load_messages


def test_normalize_body_whitespace_and_case() -> None:
    assert normalize_body("  Hello   THERE\n friend ") == "hello there friend"


def test_normalize_body_persian_arabic_zwnj_and_digits() -> None:
    # Arabic Yeh/Kaf vs Persian Yeh/Kaf
    assert normalize_body("از خريد سفارش BZ-222760 پشيمون شدم، لطفاً بررسي كنيد") == normalize_body(
        "از خرید سفارش BZ-۲۲۲۷۶۰ پشیمون شدم، لطفاً بررسی کنید"
    )
    # Mid-word and joined ZWNJ removed (not turned into space)
    assert normalize_body("محصو\u200cل س\u200cفارش می\u200cد\u200cه نمیتونم") == normalize_body(
        "محصول سفارش می‌ده نمی‌تونم"
    )
    # Trailing ZWNJ on English message
    assert normalize_body("Please look into it when possible. \u200c") == normalize_body(
        "Please look into it when possible."
    )
    # Arabic-Indic and Persian digits
    assert normalize_body("order BZ-٥٠٨٠١٧ after ٢ days") == normalize_body(
        "order BZ-508017 after 2 days"
    )


def test_resent_message_marked_as_duplicate(sample_csv: Path) -> None:
    df = load_messages(sample_csv)
    dups = mark_duplicates(df)
    assert dups.tolist() == [None, None, "M001", None]


def test_resend_before_canonical_in_file_order() -> None:
    df = pd.DataFrame(
        {
            "message_id": ["LATER", "EARLIER"],
            "customer_id": ["C1", "C1"],
            "body": ["لطفاً بررسي كنيد BZ-۱۲۳", "لطفاً بررسی کنید BZ-123"],
            "received_at": pd.to_datetime(
                ["2026-08-15T17:53:00Z", "2026-08-15T13:03:00Z"], utc=True
            ),
        }
    )
    assert mark_duplicates(df).tolist() == ["EARLIER", None]


def test_same_text_from_different_customers_is_not_duplicate() -> None:
    df = pd.DataFrame(
        {
            "message_id": ["A", "B"],
            "customer_id": ["C1", "C2"],
            "body": ["Where is my parcel?", "Where is my parcel?"],
            "received_at": pd.to_datetime(["2026-10-26T08:00:00Z", "2026-10-26T08:05:00Z"], utc=True),
        }
    )
    assert mark_duplicates(df).tolist() == [None, None]
