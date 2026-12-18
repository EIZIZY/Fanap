from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi.testclient import TestClient

from app.api import app
from app.config import CATEGORIES

client = TestClient(app)


def test_health() -> None:
    response = client.get("/api/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_analyze_upload_details_and_no_draft_prefetch(
    sample_csv: Path,
    monkeypatch: Any,
) -> None:
    draft_calls = 0

    def fail_if_called(*_args: Any, **_kwargs: Any) -> dict[str, Any]:
        nonlocal draft_calls
        draft_calls += 1
        raise AssertionError("draft generation must never be prefetched during /api/analyze")

    monkeypatch.setattr("app.drafts.generate", fail_if_called)

    with sample_csv.open("rb") as fh:
        response = client.post(
            "/api/analyze",
            params={"now": "2026-10-26T12:00:00Z"},
            files={"file": ("export.csv", fh, "text/csv")},
        )
    assert response.status_code == 200
    assert draft_calls == 0

    body = response.json()
    assert body["total_unique_messages"] == 3
    assert set(body["category_counts"].keys()) == set(CATEGORIES)
    assert body["messages"][0]["received_at"] == "2026-10-26T08:00:00Z"
    assert body["messages"][1]["severity"] == "high"
    assert body["urgent_message_ids"] == ["M002"]
    assert response.headers.get("cache-control") == "no-store"
    assert response.headers.get("x-content-type-options") == "nosniff"


def test_analyze_rejects_oversized_upload(monkeypatch: Any) -> None:
    monkeypatch.setenv("MAX_UPLOAD_BYTES", "1024")
    oversized = b"a" * 2048
    response = client.post(
        "/api/analyze",
        files={"file": ("big.csv", oversized, "text/csv")},
    )
    assert response.status_code == 413
