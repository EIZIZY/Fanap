"""HTTP API used by the dashboard frontend."""
from __future__ import annotations

import io
from typing import Any

from fastapi import FastAPI, File, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .analysis import analyze, parse_now
from .config import get_settings
from .drafts import generate

_initial_settings = get_settings()

app = FastAPI(title="Bazarcheh Support Triage", version="0.5.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(_initial_settings.cors_origins),
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["Content-Type"],
)


@app.middleware("http")
async def _security_headers(request: Request, call_next: Any) -> Any:
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.url.path.startswith("/api/"):
        response.headers.setdefault("Cache-Control", "no-store")
    return response


@app.get("/api/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/api/analyze")
async def analyze_upload(
    file: UploadFile = File(...),
    now: str | None = Query(default=None, description="ISO-8601 UTC timestamp"),
) -> dict[str, Any]:
    settings = get_settings()
    # Read up to max_upload_bytes + 1 to reject oversized payloads before full buffering
    content = await file.read(settings.max_upload_bytes + 1)
    if not content:
        raise HTTPException(status_code=400, detail="uploaded file is empty")
    if len(content) > settings.max_upload_bytes:
        raise HTTPException(status_code=413, detail="uploaded file exceeds size limit")
    try:
        reference_time = parse_now(now)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"invalid 'now': {exc}") from exc
    try:
        return analyze(
            io.BytesIO(content),
            now=reference_time,
            settings=settings,
            include_details=True,
            prefetch_drafts=False,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class DraftRequest(BaseModel):
    message_id: str = Field(..., min_length=1, max_length=128)
    customer_id: str | None = Field(default=None, max_length=128)
    subject: str = Field(default="", max_length=1000)
    body: str = Field(default="", max_length=10000)


@app.post("/api/draft")
def draft_reply(req: DraftRequest) -> dict[str, Any]:
    return generate(req.message_id, req.subject, req.body)
