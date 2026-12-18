"""Duplicate detection: the same customer resending the same text."""
from __future__ import annotations

import re

import pandas as pd

from .text_utils import normalize_digits, normalize_persian_text

_WHITESPACE = re.compile(r"\s+")


def normalize_body(text: str) -> str:
    """Canonical form of a message body used for duplicate comparison.

    Applies Unicode NFC composition, removes ZWNJ and other invisible format
    characters (replacing with empty string so mid-word/trailing ZWNJs match),
    unifies Arabic/Persian letter variants (ي/ى -> ی, ك -> ک, ة -> ه), converts
    Persian/Arabic-Indic digits to ASCII, collapses whitespace, trims, and
    lower-cases.
    """
    normalized = normalize_persian_text(text or "", remove_invisible=True)
    normalized = _WHITESPACE.sub(" ", normalized)
    return normalized.strip().lower()


def dedup_key(customer_id: str, body: str) -> str:
    return f"{normalize_digits((customer_id or '').strip())}|{normalize_body(body)}"


def mark_duplicates(df: pd.DataFrame) -> pd.Series:
    """Return a Series (aligned to ``df``) with the canonical message_id for
    duplicates and ``None`` for canonical messages.

    The earliest received message in each group is canonical; ties keep file
    order.
    """
    keys = [dedup_key(c, b) for c, b in zip(df["customer_id"], df["body"])]
    order = df.assign(_key=keys, _pos=range(len(df))).sort_values(
        ["received_at", "_pos"], kind="stable"
    )

    canonical_for_key: dict[str, str] = {}
    duplicate_of: dict[int, str | None] = {}
    for idx, key, message_id in zip(order.index, order["_key"], order["message_id"]):
        if key in canonical_for_key:
            duplicate_of[idx] = canonical_for_key[key]
        else:
            canonical_for_key[key] = message_id
            duplicate_of[idx] = None

    return pd.Series([duplicate_of[i] for i in df.index], index=df.index, dtype=object)
