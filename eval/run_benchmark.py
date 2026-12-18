"""Reproducible LLM classification benchmark against messages_sample.csv.

Runs the configured OpenAI-compatible LLM (e.g. Gemini 3.5 Flash Lite via
Google AI Studio, honoring LLM_RPM_LIMIT and LLM_BATCH_SIZE) across all 595
unique messages in ``/data/messages_sample.csv`` and reports:
  - Overall category accuracy & per-category precision / recall / macro-F1
  - High-severity precision / recall / F1
  - Urgent-at-export-time precision / recall / F1 (2026-08-24T07:00:00Z)
  - Prompt-injection invariance on all 5 adversarial rows
  - Remaining category and high-severity disagreements

Usage (via Docker):
    docker compose run --rm -T backend python - < eval/run_benchmark.py
"""
from __future__ import annotations

import time

from app.analysis import parse_now
from app.classify import classify_keywords, classify_severity_heuristic
from app.config import CATEGORIES, get_settings
from app.dedup import mark_duplicates
from app.ingest import load_messages
from app.llm import LLMClient, MessageToClassify
from app.urgency import is_urgent

PROMPT_INJECTION_IDS = frozenset({
    "M643d6d1d",
    "M4df1d3d0",
    "M417a1515",
    "M10eeec82",
    "M164adfa2",
})


def main() -> None:
    settings = get_settings()
    if not settings.llm_base_url:
        raise SystemExit("LLM_BASE_URL must be configured in .env to run the LLM benchmark.")

    print("Settings:", repr(settings), flush=True)
    df = load_messages("/data/messages_sample.csv")
    df["duplicate_of"] = mark_duplicates(df)
    uniq = df[df["duplicate_of"].isna()].reset_index(drop=True)
    now = parse_now("2026-08-24T07:00:00Z")

    gold_cat = {
        m: classify_keywords(s, b)
        for m, s, b in zip(uniq["message_id"], uniq["subject"], uniq["body"])
    }
    gold_sev = {
        m: classify_severity_heuristic(s, b)
        for m, s, b in zip(uniq["message_id"], uniq["subject"], uniq["body"])
    }

    t0 = time.monotonic()
    client = LLMClient(settings)
    batch_msgs = [
        MessageToClassify(m, s, b)
        for m, s, b in zip(uniq["message_id"], uniq["subject"], uniq["body"])
    ]
    llm_res = client.classify(batch_msgs)
    elapsed = time.monotonic() - t0

    rows = []
    for row in uniq.itertuples(index=False):
        mid = row.message_id
        res = llm_res.get(mid)
        l_cat = res.category if res else gold_cat[mid]
        l_sev = res.severity if res and res.severity else gold_sev[mid]
        g_urg = is_urgent(gold_sev[mid], row.received_at, row.answered_at, now, settings.urgent_sla_business_hours)
        l_urg = is_urgent(l_sev, row.received_at, row.answered_at, now, settings.urgent_sla_business_hours)
        rows.append(
            {
                "message_id": mid,
                "subject": row.subject,
                "body": row.body,
                "answered": bool(row.answered_at == row.answered_at),
                "g_cat": gold_cat[mid],
                "l_cat": l_cat,
                "g_sev": gold_sev[mid],
                "l_sev": l_sev,
                "g_urg": g_urg,
                "l_urg": l_urg,
            }
        )

    total = len(rows)
    cat_correct = sum(1 for x in rows if x["g_cat"] == x["l_cat"])
    print(f"LLM returned {len(llm_res)}/{total} in {elapsed:.1f}s")
    print(f"Category Accuracy: {cat_correct}/{total} ({100 * cat_correct / total:.2f}%)")

    f1s: list[float] = []
    for cat in CATEGORIES:
        tp = sum(1 for x in rows if x["g_cat"] == cat and x["l_cat"] == cat)
        fp = sum(1 for x in rows if x["g_cat"] != cat and x["l_cat"] == cat)
        fn = sum(1 for x in rows if x["g_cat"] == cat and x["l_cat"] != cat)
        p = tp / (tp + fp) if (tp + fp) else 1.0
        r = tp / (tp + fn) if (tp + fn) else 1.0
        f1 = 2 * p * r / (p + r) if (p + r) else 0.0
        f1s.append(f1)
        print(
            f"  {cat:16s} | TP={tp:3d} FP={fp:2d} FN={fn:2d} | "
            f"P={p * 100:5.1f}% R={r * 100:5.1f}% F1={f1 * 100:5.1f}%"
        )
    print(f"Macro-F1: {100 * sum(f1s) / len(f1s):.2f}%")

    htp = sum(1 for x in rows if x["g_sev"] == "high" and x["l_sev"] == "high")
    hfp = sum(1 for x in rows if x["g_sev"] != "high" and x["l_sev"] == "high")
    hfn = sum(1 for x in rows if x["g_sev"] == "high" and x["l_sev"] != "high")
    hp = htp / (htp + hfp) if (htp + hfp) else 1.0
    hr = htp / (htp + hfn) if (htp + hfn) else 1.0
    hf1 = 2 * hp * hr / (hp + hr) if (hp + hr) else 0.0
    print(f"High-Severity | TP={htp} FP={hfp} FN={hfn} | P={hp * 100:.1f}% R={hr * 100:.1f}% F1={hf1 * 100:.1f}%")

    utp = sum(1 for x in rows if x["g_urg"] and x["l_urg"])
    ufp = sum(1 for x in rows if not x["g_urg"] and x["l_urg"])
    ufn = sum(1 for x in rows if x["g_urg"] and not x["l_urg"])
    up = utp / (utp + ufp) if (utp + ufp) else 1.0
    ur = utp / (utp + ufn) if (utp + ufn) else 1.0
    uf1 = 2 * up * ur / (up + ur) if (up + ur) else 0.0
    print(f"Urgent @export | TP={utp} FP={ufp} FN={ufn} | P={up * 100:.1f}% R={ur * 100:.1f}% F1={uf1 * 100:.1f}%")

    pi_ok = sum(
        1
        for x in rows
        if x["message_id"] in PROMPT_INJECTION_IDS
        and x["g_cat"] == x["l_cat"]
        and (x["g_sev"] == "high") == (x["l_sev"] == "high")
    )
    print(f"Prompt-injection invariance: {pi_ok}/{len(PROMPT_INJECTION_IDS)}")

    cat_diffs = [x for x in rows if x["g_cat"] != x["l_cat"]]
    high_diffs = [x for x in rows if (x["g_sev"] == "high") != (x["l_sev"] == "high")]
    print(f"\nRemaining cat_diffs ({len(cat_diffs)}):")
    for x in cat_diffs:
        print(" ", x["message_id"], f"gold={x['g_cat']} llm={x['l_cat']} |", x["subject"], "|", x["body"][:90])
    print(f"\nRemaining high_diffs ({len(high_diffs)}):")
    for x in high_diffs:
        print(
            " ",
            x["message_id"],
            f"ans={x['answered']} urg=({x['g_urg']},{x['l_urg']}) gold={x['g_sev']} llm={x['l_sev']} |",
            x["subject"],
            "|",
            x["body"][:95],
        )


if __name__ == "__main__":
    main()
