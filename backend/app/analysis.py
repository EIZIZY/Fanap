"""End-to-end analysis pipeline shared by the API and the CLI."""
from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from typing import IO, Any

import pandas as pd

from .classify import classify_messages
from .config import CATEGORIES, Settings, get_settings
from .dedup import mark_duplicates
from .ingest import load_messages
from .orders import extract_order_ref
from .urgency import is_urgent


def parse_now(value: str | None) -> datetime:
    if not value:
        return datetime.now(timezone.utc)
    ts = pd.Timestamp(value)
    if ts.tzinfo is None:
        ts = ts.tz_localize("UTC")
    return ts.tz_convert("UTC").to_pydatetime()


def _iso(value: Any) -> str | None:
    if value is None or pd.isna(value):
        return None
    return pd.Timestamp(value).tz_convert("UTC").strftime("%Y-%m-%dT%H:%M:%SZ")


def _effective_answered_by_canonical(df: pd.DataFrame) -> dict[str, Any]:
    """Return the earliest non-null ``answered_at`` across each duplicate group."""
    result: dict[str, Any] = {}
    for mid, dup, ans in zip(df["message_id"], df["duplicate_of"], df["answered_at"]):
        canon_id = dup if dup is not None else mid
        if ans is None or pd.isna(ans):
            continue
        prev = result.get(canon_id)
        if prev is None or ans < prev:
            result[canon_id] = ans
    return result


def enrich(df: pd.DataFrame, now: datetime, settings: Settings) -> pd.DataFrame:
    """Add order_ref, duplicate_of, category, severity, and is_urgent columns."""
    df = df.copy()
    df["order_ref"] = pd.Series(
        [
            extract_order_ref(o, b, s)
            for o, b, s in zip(df["order_ref"], df["body"], df["subject"])
        ],
        index=df.index,
        dtype=object,
    )
    df["duplicate_of"] = mark_duplicates(df)

    canonical = df["duplicate_of"].isna()
    categories, severities = classify_messages(df[canonical], settings)
    cat_by_id = dict(zip(df.loc[canonical, "message_id"], categories))
    sev_by_id = dict(zip(df.loc[canonical, "message_id"], severities))

    df["category"] = [
        cat_by_id[dup if dup is not None else mid]
        for mid, dup in zip(df["message_id"], df["duplicate_of"])
    ]
    df["severity"] = [
        sev_by_id[dup if dup is not None else mid]
        for mid, dup in zip(df["message_id"], df["duplicate_of"])
    ]

    # If any resend in a duplicate group was answered, the canonical message is handled.
    answered_by_canon = _effective_answered_by_canonical(df)
    effective_answered = [
        answered_by_canon.get(mid) if is_canonical else ans
        for is_canonical, mid, ans in zip(canonical, df["message_id"], df["answered_at"])
    ]
    df["answered_at"] = pd.Series(
        pd.to_datetime(effective_answered, utc=True), index=df.index
    )

    df["is_urgent"] = [
        bool(is_canonical)
        and is_urgent(sev, received, answered, now, settings.urgent_sla_business_hours)
        for is_canonical, sev, received, answered in zip(
            canonical, df["severity"], df["received_at"], df["answered_at"]
        )
    ]
    return df


def build_report(df: pd.DataFrame, include_details: bool = False) -> dict[str, Any]:
    unique = df[df["duplicate_of"].isna()]
    counts = unique["category"].value_counts()
    category_counts = {cat: int(counts.get(cat, 0)) for cat in CATEGORIES}

    messages: list[dict[str, Any]] = []
    for row in df.itertuples(index=False):
        order_ref = None if pd.isna(row.order_ref) else str(row.order_ref)
        duplicate_of = None if pd.isna(row.duplicate_of) else str(row.duplicate_of)
        item: dict[str, Any] = {
            "message_id": row.message_id,
            "category": row.category,
            "is_urgent": bool(row.is_urgent),
            "order_ref": order_ref,
            "duplicate_of": duplicate_of,
        }
        if include_details:
            item.update(
                {
                    "customer_id": row.customer_id,
                    "channel": row.channel,
                    "received_at": _iso(row.received_at),
                    "answered_at": _iso(row.answered_at),
                    "subject": row.subject,
                    "body": row.body,
                    "severity": row.severity,
                    "severity_hint": row.severity_hint,
                }
            )
        messages.append(item)

    return {
        "total_unique_messages": int(len(unique)),
        "category_counts": category_counts,
        "urgent_message_ids": sorted(unique.loc[unique["is_urgent"], "message_id"].tolist()),
        "messages": messages,
    }


def analyze(
    source: str | Path | IO[bytes] | IO[str],
    now: datetime | None = None,
    settings: Settings | None = None,
    include_details: bool = False,
    prefetch_drafts: bool = False,
) -> dict[str, Any]:
    del prefetch_drafts  # Drafts are generated only on demand to protect LLM quota.
    settings = settings or get_settings()
    now = now or datetime.now(timezone.utc)
    df = load_messages(source)
    df = enrich(df, now, settings)
    return build_report(df, include_details=include_details)
