"""Order reference extraction."""
from __future__ import annotations

import re

from .text_utils import normalize_digits

ORDER_REF_PATTERN = re.compile(r"BZ-([0-9]+)", re.IGNORECASE)


def find_order_ref(text: str | None) -> str | None:
    """Return the first ``BZ-<ASCII digits>`` reference in ``text``."""
    if not text:
        return None
    normalized = normalize_digits(text)
    match = ORDER_REF_PATTERN.search(normalized)
    if match is None:
        return None
    return f"BZ-{match.group(1)}"


def extract_order_ref(
    order_ref: str | None,
    body: str | None,
    subject: str | None = None,
) -> str | None:
    """Prefer explicit ``order_ref``; fall back to scanning ``body``, then ``subject``."""
    return find_order_ref(order_ref) or find_order_ref(body) or find_order_ref(subject)
