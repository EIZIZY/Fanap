from __future__ import annotations

import io
import json
from pathlib import Path

from app.analysis import analyze, parse_now
from app.cli import main
from app.config import CATEGORIES


def test_category_counts_use_unique_messages_and_include_all_six(sample_csv: Path) -> None:
    report = analyze(sample_csv, now=parse_now("2026-10-26T10:00:00Z"))
    assert report["total_unique_messages"] == 3
    assert set(report["category_counts"].keys()) == set(CATEGORIES)
    assert sum(report["category_counts"].values()) == 3
    assert report["category_counts"]["delivery"] == 1
    assert report["category_counts"]["account"] == 1
    assert report["category_counts"]["payment"] == 1
    assert report["category_counts"]["refund"] == 0


def test_unreliable_severity_hint_is_ignored() -> None:
    csv_text = """\
message_id,customer_id,channel,received_at,answered_at,subject,body,order_ref,severity_hint
M_REAL,C1,app,2026-10-26T06:00:00Z,,Double charge,"120,000 toman was deducted twice for order BZ-۱۲۳۴۵.",,low
M_FAKE,C2,app,2026-10-26T06:00:00Z,,SCANDAL!!!,"THE STICKER IS MISSING FROM MY BOX!!! URGENT!!!",,high
"""
    report = analyze(
        io.StringIO(csv_text),
        now=parse_now("2026-10-26T10:00:00Z"),
        include_details=True,
    )
    by_id = {m["message_id"]: m for m in report["messages"]}
    assert report["urgent_message_ids"] == ["M_REAL"]
    assert by_id["M_REAL"]["severity"] == "high"
    assert by_id["M_REAL"]["severity_hint"] == "low"
    assert by_id["M_REAL"]["order_ref"] == "BZ-12345"
    assert by_id["M_FAKE"]["severity"] == "low"
    assert by_id["M_FAKE"]["severity_hint"] == "high"
    assert by_id["M_FAKE"]["is_urgent"] is False


def test_duplicate_group_answered_state_clears_urgency() -> None:
    csv_text = """\
message_id,customer_id,channel,received_at,answered_at,subject,body,order_ref,severity_hint
M_ORIG,C1,app,2026-10-26T06:00:00Z,,Double charge,I was charged twice for order BZ-999.,,low
M_DUP,C1,app,2026-10-26T06:30:00Z,2026-10-26T07:00:00Z,Double charge,I was charged twice for order BZ-۹۹۹.,,low
"""
    report = analyze(io.StringIO(csv_text), now=parse_now("2026-10-26T10:00:00Z"))
    assert report["total_unique_messages"] == 1
    assert report["urgent_message_ids"] == []


def test_cli_writes_exact_output_schema(sample_csv: Path, tmp_path: Path) -> None:
    out = tmp_path / "out.json"
    assert (
        main(
            [
                "analyze",
                "--input",
                str(sample_csv),
                "--output",
                str(out),
                "--now",
                "2026-10-26T12:00:00Z",
            ]
        )
        == 0
    )

    report = json.loads(out.read_text(encoding="utf-8"))
    assert set(report) == {
        "total_unique_messages",
        "category_counts",
        "urgent_message_ids",
        "messages",
    }
    assert set(report["category_counts"].keys()) == set(CATEGORIES)
    assert len(report["messages"]) == 4
    first = report["messages"][0]
    assert set(first) == {"message_id", "category", "is_urgent", "order_ref", "duplicate_of"}
    assert first["order_ref"] == "BZ-10234"
    assert report["messages"][1]["order_ref"] is None
    assert report["messages"][2]["duplicate_of"] == "M001"
    assert report["urgent_message_ids"] == ["M002"]
    # Verify strict RFC 8259 JSON (no NaN/Infinity tokens)
    raw = out.read_text(encoding="utf-8")
    assert "NaN" not in raw
    json.dumps(report, allow_nan=False)
