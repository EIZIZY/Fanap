# Bazarcheh Support Dashboard — Writeup

## 1. The Real Problem
Sara's core problem is **untrustworthy triage under a 2-business-hour SLA**. Exports mix Persian/English/Finglish, ISO/Jalali dates, Unicode variants, resends, noisy `severity_hint` labels, and XSS/prompt-injection payloads. She needs accurate deduplicated counts, a live RTL Persian Tehran-business-hour attention queue, and quota-safe AI drafts that never promise money or dates.

## 2. Assumptions
- `README.md` (and `data/EXPORT_INFO.txt`) overrides starter code, comments, and tests.
- `Asia/Tehran` is fixed `UTC+03:30` (no DST); Jalali timestamps are Tehran local time.
- Earliest `received_at` (file-order tie-break) is canonical per duplicate group; any answered resend clears urgency.
- Finglish gets Persian (`"fa"`) replies; `data/eval_messages.csv` stayed strictly held out.

## 3. What Was Wrong & How We Found It
Full inventory in `MISLEADING_RULES_AND_TRAPS.md`:
- **24h SLA override (`docker-compose.yml`):** `URGENT_SLA_BUSINESS_HOURS: "24"` overrode `.env` (`2`), hidden by `conftest.py` *(Compose env-precedence audit)*.
- **Wrong calendar (`sla.py`, `test_sla.py`):** Mon–Fri UTC, 0 holidays, green Western-weekend test *(checked `README.md`; holidays `1405/06/01` & `1405/01/25` precede exports by 1 day)*.
- **Noisy `severity_hint` (`urgency.py`, `classify.py`):** Trusted `severity_hint`, ignored LLM severity despite mislabeled double-charges/hacks/rants *(sampled CSVs by `severity_hint`)*.
- **ISO-only dates (`ingest.py`):** Dropped 35/18 Jalali rows, nullified 28/14 `answered_at` *(profiled timestamp formats)*.
- **Dedup & orders (`dedup.py`, `orders.py`):** Missed Arabic Yeh/Kaf, ZWNJ, Persian/Arabic digits—37/17 duplicates & 85/45 order refs lost *(normalized/diffed CSVs)*.
- **Quota & drafts (`llm.py`, `drafts.py`, `api.py`):** 1 call/msg, `prefetch_drafts=True`, hardcoded `"en"`, HTTP 500 on failure, no fence stripping/validator *(code audit + adversarial rows)*.
- **Frontend XSS, LTR/SLA & builds (`MessagesTable.tsx`, `AttentionList.tsx`, `CategoryBreakdown.tsx`, `package-lock.json`, `requirements.txt`):** `dangerouslySetInnerHTML` XSS, LTR, wall-clock SLA, overdue-only list, no live tick, non-editable `<div>`, 0-count crash, missing `tzdata`, ARM64-only lockfile *(static audit, CSV scan, x86_64 builds)*.

## 4. What We Cut & Why
- **Outbound sending:** Out of scope; approve copies edited text.
- **Database/auth:** Stateless upload + in-memory validated draft cache keeps `docker compose up --build` (`http://localhost:5173`) zero-config: `env_file` is optional (`required: false`), so reviewers can run with no LLM key (deterministic fallback + graceful `blocked: true` drafts) or supply their own `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL` via `.env` or shell env.
- **Second LLM verifier:** Avoided 2× RPM burn via deterministic validation.
- **Virtualized table:** 200-row load-more keeps UI/QA simple.

## 5. Where the AI Misled Us
- **UI defaults:** Early drafts added noisy gradients and `text-align: right` (breaking `dir="auto"` on English text); visual QA fixed restraint and bidi alignment.
- **Severity drift:** Live `gemini-3.5-flash-lite` over-escalated 25 routine `medium` rows; Iteration 1's *"large amount overdue for weeks"* caused 3 recall misses until benchmarks caught it.
- **Edge cases:** Two Finglish rows missed `_FINGLISH_RE`, `MessagesTable` ignored frozen clocks (`isAnsweredAt`), and `USER appuser` risked Linux `/data` CLI write errors until final audit.

## 6. How We Know LLM Classification Is Good Enough
Benchmarked live `gemini-3.5-flash-lite` (`LLM_BATCH_SIZE=60`, `11 RPM`) on all **595 unique messages** in `data/messages_sample.csv` (`eval/README.md`, `eval/results/summary.json`):
- **Category Accuracy / Macro-F1:** `97.82%` → **`99.33%`** (`100%` F1: `payment`, `refund`, `product_quality`; `99.2%` `delivery`; `99.1%` `account`; `97.7%` `other`).
- **High-Severity & Urgency:** precision `82.1%` → **`90.4%`**, recall **`98.3%`** (`94.2%` F1); urgent-at-export recall **`96.6%` (`28/29`, `93.3%` F1)**; **5/5** prompt-injection invariance + per-message heuristic fallback.

## 7. How We Made AI-Written Replies Safe for Sara
- **Isolation:** Untrusted `subject`/`body` stay in `user` role inside escaped `<customer_message>` tags; `system` prompt forbids URLs, money/refunds/compensation, and dates/timeframes.
- **Fail-closed validator (`drafts.py:validate_draft`):** Normalizes Persian/Arabic digits, Yeh/Kaf, ZWNJ; deterministically blocks URLs/domains, injection echoes, currencies/amounts/discounts, EN/FA refund/compensation promises, dates/timeframes, and wrong language (`fa`/`en`).
- **API, UI & browser defense:** Errors/timeouts/unavailable LLM return HTTP `200` with `blocked: true, draft: ""` (uncached, no canned template fallback); UI hides `draft-text`/`draft-approve`, shows `draft-warning`. Strictly on-demand, 11 RPM cap, never auto-sent, React text nodes + strict nginx CSP (`script-src 'self'`).
- **Safety vs. specificity tradeoff (next step):** Because `drafts.py` uses `temperature=0.2`, passes only `subject`/`body`, enforces strict negative rules, and instructs a single empathetic-acknowledgment structure, live `gemini-3.5-flash-lite` replies stay deliberately conservative and similar across tickets. Next, we would raise `temperature` slightly (`~0.4–0.5`), pass `order_ref`/`category`/`channel`, and prompt for safe, issue-specific next steps (e.g. immediate safety advice for swollen batteries, asking for a payment ref or packaging photo) while keeping `validate_draft()` strictly fail-closed.
