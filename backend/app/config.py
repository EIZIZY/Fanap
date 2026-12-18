"""Runtime configuration, read from environment variables."""
from __future__ import annotations

import os
from dataclasses import dataclass

CATEGORIES: tuple[str, ...] = (
    "delivery",
    "payment",
    "refund",
    "product_quality",
    "account",
    "other",
)

SEVERITIES: tuple[str, ...] = ("low", "medium", "high")

DEFAULT_LLM_MODEL = "gemini-3.5-flash-lite"
DEFAULT_LLM_RPM_LIMIT = 11
DEFAULT_LLM_BATCH_SIZE = 60
DEFAULT_LLM_TIMEOUT_SECONDS = 45.0
DEFAULT_MAX_UPLOAD_BYTES = 20 * 1024 * 1024  # 20 MB
DEFAULT_CORS_ORIGINS: tuple[str, ...] = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
)


@dataclass(frozen=True)
class Settings:
    urgent_sla_business_hours: float
    llm_base_url: str | None
    llm_api_key: str | None
    llm_model: str
    llm_timeout_seconds: float
    llm_batch_size: int = DEFAULT_LLM_BATCH_SIZE
    llm_rpm_limit: int = DEFAULT_LLM_RPM_LIMIT
    max_upload_bytes: int = DEFAULT_MAX_UPLOAD_BYTES
    cors_origins: tuple[str, ...] = DEFAULT_CORS_ORIGINS

    def __repr__(self) -> str:
        # Never expose llm_api_key in logs, tracebacks, or repr output
        redacted_key = "***" if self.llm_api_key else None
        return (
            f"Settings(urgent_sla_business_hours={self.urgent_sla_business_hours!r}, "
            f"llm_base_url={self.llm_base_url!r}, llm_api_key={redacted_key!r}, "
            f"llm_model={self.llm_model!r}, llm_timeout_seconds={self.llm_timeout_seconds!r}, "
            f"llm_batch_size={self.llm_batch_size!r}, llm_rpm_limit={self.llm_rpm_limit!r})"
        )


def _optional(name: str) -> str | None:
    value = os.environ.get(name, "").strip()
    return value or None


def _parse_cors_origins(raw: str | None) -> tuple[str, ...]:
    if not raw:
        return DEFAULT_CORS_ORIGINS
    origins = tuple(item.strip() for item in raw.split(",") if item.strip())
    return origins or DEFAULT_CORS_ORIGINS


def get_settings() -> Settings:
    return Settings(
        urgent_sla_business_hours=float(os.environ.get("URGENT_SLA_BUSINESS_HOURS", "2")),
        llm_base_url=_optional("LLM_BASE_URL"),
        llm_api_key=_optional("LLM_API_KEY"),
        llm_model=os.environ.get("LLM_MODEL", "").strip() or DEFAULT_LLM_MODEL,
        llm_timeout_seconds=float(
            os.environ.get("LLM_TIMEOUT_SECONDS", str(DEFAULT_LLM_TIMEOUT_SECONDS))
        ),
        llm_batch_size=max(
            1, int(os.environ.get("LLM_BATCH_SIZE", str(DEFAULT_LLM_BATCH_SIZE)))
        ),
        llm_rpm_limit=max(
            1, int(os.environ.get("LLM_RPM_LIMIT", str(DEFAULT_LLM_RPM_LIMIT)))
        ),
        max_upload_bytes=max(
            1024, int(os.environ.get("MAX_UPLOAD_BYTES", str(DEFAULT_MAX_UPLOAD_BYTES)))
        ),
        cors_origins=_parse_cors_origins(_optional("CORS_ORIGINS")),
    )
