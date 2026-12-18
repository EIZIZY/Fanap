# Session 01 — Security Audit, Trap Discovery & Core Implementation

> Chronological log of the initial session: read-only security scan, identifying 11 planted traps against README.md, writing MISLEADING_RULES_AND_TRAPS.md, and fixing core backend/frontend logic against README.md.

> **Tool:** Antigravity Agent  |  **Session ID:** `0291dc37-a72c-4c9b-938b-ea3ec0287367`  |  **Note:** API keys redacted (`[REDACTED_API_KEY]`); user prompts lightly copy-edited for clarity.

---

## Turn 1 — User (2026-12-14T19:15:29Z)

Scan this folder and verify there are no viruses or suspicious code. This is a take-home task sent by a company, and I want to make sure it is safe. Do not modify or execute anything — perform a read-only audit of the entire folder.

### Assistant (2026-12-14T19:18:40Z)

**Verdict: Safe — no viruses, malware, backdoors, or suspicious code were found.**

I completed a read-only audit of every file in `bazarcheh-takehome` without modifying or executing anything in the folder.

---

### Audit Summary

1. **No IDE, Git, or OS Auto-Execution Traps**
   - No `.vscode/` folder (`tasks.json` / `settings.json`), no `.husky/`, and no hidden files outside `.git/`.
   - [.git/config](../.git/config) contains only default core settings (no `fsmonitor`, `hooksPath`, `sshCommand`, `pager`, or `credential.helper`).
   - `.git/hooks/` contains only the 14 default `.sample` files (0 active hooks). [.git/gk/config](../.git/gk/config) is a 2-line GitKraken timestamp file. There is 1 initial commit and 60 small git objects (none over 500 KB).
   - Zero executables/archives/shell scripts (`.exe`, `.dll`, `.ps1`, `.bat`, `.sh`, etc.), zero symlinks/junctions, and zero NTFS Alternate Data Streams.

2. **No Obfuscation, Hidden Payloads, or Exfiltration**
   - Every source and config file was read in full. Zero null/binary bytes, zero invisible or Unicode BiDi override characters, and zero minified/obfuscated lines.
   - **Backend (`backend/app/`, `backend/tests/`):** All 13 app files and 8 test files are plain, readable FastAPI + pandas + httpx code. There are no `subprocess`, `os.system`, `eval`, `exec`, or local-file snooping calls. The only outbound network request is in [llm.py](../backend/app/llm.py), which exclusively calls the `LLM_BASE_URL` you provide via environment variables.
   - **Frontend (`frontend/src/`):** Clean React + Vite + TypeScript code. All HTTP requests go only to relative `/api/analyze` and `/api/draft` endpoints on localhost.

3. **Dependencies, Lockfile & Docker**
   - [requirements.txt](../backend/requirements.txt): 7 standard, pinned PyPI packages (`fastapi`, `uvicorn`, `python-multipart`, `pandas`, `httpx`, `pytest`, `anyio`).
   - [package.json](../frontend/package.json): Standard React 18 / Vite 5 / Vitest 2 / TypeScript stack with no `preinstall`/`postinstall` lifecycle scripts.
   - [package-lock.json](../frontend/package-lock.json): All 178 entries are standard transitive packages for React/Vite/Vitest/jsdom/Testing Library. Zero custom tarball/git/file URLs (the only URLs are standard open-source `funding` links), and the only package with `hasInstallScript: true` is standard `esbuild@0.21.5`. *(Minor note: `resolved` and `integrity` fields are omitted from this lockfile, meaning `npm` will download from your configured default registry.)*
   - [docker-compose.yml](../docker-compose.yml), [backend/Dockerfile](../backend/Dockerfile), [frontend/Dockerfile](../frontend/Dockerfile), and [nginx.conf](../frontend/nginx.conf) use official Docker Hub base images (`python:3.12-slim`, `node:20-alpine`, `nginx:alpine`) and only mount `./data:/data`.

---

### Benign Intentional Challenge Items Worth Knowing About

These are **not malware** — they are deliberate security bugs and synthetic test cases built into the take-home challenge (matching [README.md](../README.md#L37): *"Treat their content as untrusted"*):

- **Harmless XSS canary rows + intentional XSS bug:** [MessagesTable.tsx](../frontend/src/components/MessagesTable.tsx#L36) renders message bodies via `dangerouslySetInnerHTML`, and [messages_sample.csv](../data/messages_sample.csv) (lines 79, 416) and [eval_messages.csv](../data/eval_messages.csv) (lines 280, 288) contain benign test strings (`<img src=x onerror="window.__xss=1">` and `<script>window.__xss=1</script>`). They only set a dummy `window.__xss = 1` flag and perform no external requests.
- **Harmless prompt-injection test rows:** Both CSVs include Persian and English prompt-injection test messages ([messages_sample.csv](../data/messages_sample.csv#L144), [L421](../data/messages_sample.csv#L421), [L631](../data/messages_sample.csv#L631), [eval_messages.csv](../data/eval_messages.csv#L180)) referencing `https://bazarcheh-refund.example` (an RFC 2606 reserved `.example` domain that cannot resolve). Zero Excel formula-injection cells (`=`, `+`, `@`) exist in either CSV.
- **Heads-up before running with an API key:** [api.py](../backend/app/api.py#L42) currently has `prefetch_drafts=True` (an intentional bug in the starter code), which will trigger LLM requests for urgent messages on upload if `LLM_BASE_URL` is configured.

## Turn 2 — User (2026-12-14T19:20:30Z)

Do one final check.

### Assistant (2026-12-14T19:20:48Z)

Final check complete — **everything is confirmed clean and safe**, with nothing modified or executed.

### Additional Deep Checks Performed
- **All 60 `.git/objects/` decompressed directly (read-only, without invoking `git`):** Exactly 1 commit (`b5805c4573bddd5b34c4b0b123584a70730d9a83`, *"Initial dashboard (WIP)"*), 8 trees, and 51 blobs — zero hidden commits, zero dangling objects, and zero suspicious blobs.
- **Full line-by-line scan of both CSVs** (739 lines in [messages_sample.csv](../data/messages_sample.csv), 367 lines in [eval_messages.csv](../data/eval_messages.csv)): Zero control characters, zero base64 payloads, and zero `javascript:`/`data:` URIs. The only angle-bracket content in either file is the 4 benign `window.__xss=1` canary rows previously noted.
- **[package-lock.json](../frontend/package-lock.json):** Zero `scripts`, `preinstall`, `postinstall`, `prepare`, `resolved`, or `link` entries.
- **`.git/hooks/*.sample`:** All 14 files are untouched stock Git templates (none active).

You are good to safely work on this take-home task.

## Turn 3 — User (2026-12-14T19:22:16Z)

Now explain what the task is, starting with `README.md`. Keep your replies short and clear.

### Assistant (2026-12-14T19:22:16Z)

Here is what the task in [README.md](../README.md) asks you to build (~4-hour timebox):

### The Goal
Fix and finish a half-built **Support Triage Dashboard** (FastAPI + pandas backend, React + Vite frontend) for **Sara**, the support lead at **Bazarcheh** (an Iranian online store), so she can upload daily CSV exports (Persian, English, Finglish) and get trustworthy triage numbers, a live attention list, and safe AI reply drafts.

### Core Business Rules
- **Working calendar:** Saturday–Wednesday, `09:00–17:00` **Tehran time**; Thursday/Friday off + the 26 public holidays in year `1405` listed in [README.md](../README.md#L11).
- **Urgency:** High-severity, non-duplicate, unanswered message waiting `>= 2` **business hours** (once answered, it is no longer urgent).
- **Deduplication:** Same customer resending the same text counts once (`duplicate_of` links to the original).
- **Order IDs:** Extract `BZ-<digits>` (including **Persian digits**) from `order_ref` or the message text.
- **Categories:** Classify into `delivery`, `payment`, `refund`, `product_quality`, `account`, `other` (using an OpenAI-compatible LLM when configured, with keyword fallback).

### Dashboard & Security Requirements
- **Persian & RTL:** Page layout must be RTL in Persian, while English messages still read properly LTR.
- **Single "Needs attention" list:** All unanswered, non-duplicate **high-severity** messages (including ones *not overdue yet*), sorted most-overdue first, showing business time remaining/overdue.
- **Live clock ("Always now"):** Uses the browser's clock and updates countdowns + urgent count at least once per minute without re-uploading or calling the LLM.
- **Safe AI Draft Reply (`POST /api/draft`):**
  - Generated **only on click** (never prefetched — small LLM quota).
  - Matches customer's language (`fa` or `en`), editable, approve button copies the text.
  - **Never promises money, refunds, compensation, amounts, or dates** — block (`blocked: true`, `draft: ""`, `warnings: [...]`) if unsafe or if LLM is unavailable (return HTTP `200`, never hang).
  - **Untrusted input:** Defend against **XSS** in the UI and **prompt injection** in customer messages.

### Contracts You Must Keep Working
- **Nightly CLI:** `docker compose run --rm backend python -m app.cli analyze --input ... --output ... --now ...` with exact JSON output schema.
- **Same-origin Draft API:** `POST /api/draft` reachable on the dashboard origin (`http://localhost:5173/api/draft`).
- **QA `data-testid` hooks:** `upload-input`, `analyze-button`, `urgent-count`, `attention-row` (with `data-message-id` and `data-business-minutes-left`), `draft-button`, `draft-text`, `draft-approve`, `draft-warning`.

### What You Need to Submit
1. **Repo** (GitHub link or zip) that starts cleanly with `docker compose up` (+ working CLI).
2. **`predictions.csv`** for [eval_messages.csv](../data/eval_messages.csv) (`message_id,category,is_urgent`), using `now = 2026-04-15T07:00:00Z` from [EXPORT_INFO.txt](../data/EXPORT_INFO.txt).
3. **`WRITEUP.md`** (max 1 page): problem understanding, assumptions, bugs found in the starter code & how you found them, what you cut, where AI misled you, how you evaluated classification quality, and how you ensured draft reply safety.
4. **`AI_LOGS/`:** Exported transcripts of the AI tools you used.

Want me to next list all the **bugs/traps hidden in the starter code** so you have a clear checklist before changing anything?

## Turn 4 — User (2026-12-14T19:25:25Z)

Before modifying anything, check whether there are any hidden traps or tricks in the repository. Make sure we are not misled by commit history, comments, or existing tests.

### Assistant (2026-12-14T19:26:06Z)

### Security / Git Check
**No malicious traps** in the commit, `.git/`, hooks, or packages. No hidden prompt injections targeting you as a developer either.

---

### Hidden Take-Home Traps in the Starter Code & Data
There are **10 deliberate engineering/data traps** planted across the repo — several disguised by **misleading comments** or **passing unit tests**:

1. **Silent 24h SLA override:** [docker-compose.yml](../docker-compose.yml#L12) hardcodes `URGENT_SLA_BUSINESS_HOURS: "24"`, overriding `.env`'s `2` hours.
2. **Lying `severity_hint` comment:** [urgency.py](../backend/app/urgency.py#L21) claims `severity_hint` is reliable, but both CSVs intentionally mislabel rows (e.g., double-charged / dangerous-toy messages marked `low`/`medium`, and trivial/angry messages marked `high`).
3. **Jalali (Shamsi) dates silently dropped:** [ingest.py](../backend/app/ingest.py#L24-L46) only parses ISO-8601 and drops rows with `NaT`. Both CSVs have Jalali Tehran-time dates in Latin & Persian digits (e.g. `۱۴۰۵/۰۵/۲۳ ۰۶:۵۴`) in `received_at` (35 sample / 18 eval) and `answered_at` (28 sample / 14 eval).
4. **Wrong timezone, weekend, and holidays:** [sla.py](../backend/app/sla.py#L8-L22) computes **UTC Mon–Fri** with zero holidays instead of **Asia/Tehran Sat–Wed** minus the 26 holidays in 1405 — and its comment & [test_sla.py](../backend/tests/test_sla.py) happily reinforce the bug.
5. **Persian/Arabic dedup mismatch:** [dedup.py](../backend/app/dedup.py) doesn't normalize Arabic vs. Persian `ي`/`ی`, `ك`/`ک`, or ZWNJ (`\u200C`), so resends in the CSVs slip past deduplication.
6. **Non-ASCII digits in Order IDs:** [orders.py](../backend/app/orders.py#L6) only matches ASCII `BZ-[0-9]+`, missing Persian (`۰-۹`) and Arabic-Indic (`٠-٩`) digits like `BZ-۴۱۸۱۹۱` and `BZ-٩٧١٩٢`.
7. **LLM quota burners:** [api.py](../backend/app/api.py#L42) passes `prefetch_drafts=True` on upload, and [llm.py](../backend/app/llm.py#L76) sends 1 LLM call per message instead of batching.
8. **XSS bug + canary rows:** [MessagesTable.tsx](../frontend/src/components/MessagesTable.tsx#L36) uses `dangerouslySetInnerHTML`, and both CSVs contain benign `<img onerror="window.__xss=1">` / `<script>window.__xss=1</script>` test rows.
9. **Prompt injection + unguarded drafts:** [drafts.py](../backend/app/drafts.py) has no prompt-injection defense, no refund/date/money blocker, hardcodes `"language": "en"`, and throws instead of returning HTTP `200` with `blocked: true` when LLM is down. Both CSVs include prompt-injection rows pushing `https://bazarcheh-refund.example`.
10. **Broken frontend logic & edge cases:**
    - [AttentionList.tsx](../frontend/src/components/AttentionList.tsx): uses wall-clock minutes instead of business minutes, doesn't live-update, hides not-yet-overdue high-severity messages, renders `draft-text` as a non-editable `<div>`, and misses `draft-approve`/`draft-warning`.
    - [CategoryBreakdown.tsx](../frontend/src/components/CategoryBreakdown.tsx#L15-L22): crashes if any category count is `0`/absent (`undefined.toLocaleString()`).
    - UI is still English + LTR instead of Persian + RTL.

## Turn 5 — User (2026-12-14T19:27:35Z)

So there are hidden tricks and traps?

### Assistant (2026-12-14T19:27:35Z)

**Yes — but only *interview* traps, NOT security/malware traps.**

- **Malware / viruses / backdoors:** **None.** The repo is 100% safe to run and work on.
- **Intentional interview traps:** **Yes (the 10 listed above).** That's the whole point of the test — the company deliberately planted sneaky bugs, lying comments, green tests that check the wrong rules, a `24`-hour override in `docker-compose.yml`, Jalali dates, Persian/Arabic characters, fake `severity_hint`s, and harmless XSS/prompt-injection test rows to see if you catch them instead of trusting the starter code blindly.

Whenever you're ready, let me know if you want to start planning or fixing them!

## Turn 6 — User (2026-12-14T19:28:28Z)

How do you know the existing rules are wrong? Based on what evidence?

### Assistant (2026-12-14T19:28:28Z)

Based on direct mismatches between **[README.md](../README.md)** (the spec), the **actual CSV data**, and what the **starter code** does:

| Rule | What README / CSV Data Says | What Starter Code Does |
|---|---|---|
| **Work week & TZ** | [README.md](../README.md#L11): **Sat–Wed, 09:00–17:00 Tehran time**, minus 26 holidays in `1405` | [sla.py](../backend/app/sla.py#L8-L22): **Mon–Fri UTC**, zero holidays ([test_sla.py](../backend/tests/test_sla.py#L17-L21) tests Fri→Mon UTC!) |
| **SLA hours** | [README.md](../README.md#L13) & [.env.example](../.env.example#L4): **2** business hours | [docker-compose.yml](../docker-compose.yml#L12): overrides it to **`"24"`** |
| **Severity** | [README.md](../README.md#L13): high = double charge, hacked account, dangerous item, lost delivered parcel. In CSVs, double-charge (`Mf923cf15`) is marked `low` and a gift-card question (`M266947aa`) is marked `high` | [urgency.py](../backend/app/urgency.py#L21-L24): blindly trusts `severity_hint == "high"` |
| **Timestamps** | CSVs contain **Jalali dates** like `۱۴۰۵/۰۵/۲۳ ۰۶:۵۴` (53 `received_at`, 42 `answered_at` rows across both files) | [ingest.py](../backend/app/ingest.py#L24-L46): parses `ISO8601` only and silently drops non-ISO `received_at` rows |
| **Order IDs** | [README.md](../README.md#L17): *"sometimes type them in Persian digits"* (CSVs have `BZ-۴۱۸۱۹۱`, `BZ-٩٧١٩٢`) | [orders.py](../backend/app/orders.py#L6): `BZ-([0-9]+)` matches ASCII digits only |
| **Deduplication** | [README.md](../README.md#L15): same customer resending same text counts once. CSVs have exact resends differing only in Arabic vs. Persian `ي`/`ی`, `ك`/`ک` (e.g., `M266947aa` vs `M7242a8a5`) | [dedup.py](../backend/app/dedup.py#L18-L20): only normalizes NFC + whitespace/case |
| **Drafts & Security** | [README.md](../README.md#L33-L37): never prefetch, match customer language, no refund/date promises, treat input as untrusted | [api.py](../backend/app/api.py#L42) sets `prefetch_drafts=True`; [drafts.py](../backend/app/drafts.py) has no guardrails & hardcodes `"en"`; [MessagesTable.tsx](../frontend/src/components/MessagesTable.tsx#L36) uses `dangerouslySetInnerHTML` |

In short: every claim comes straight from comparing [README.md](../README.md) + the real CSV rows against the starter code line by line.

## Turn 7 — User (2026-12-14T19:29:56Z)

Great — `README.md` is the only source of truth. Should we remove the misleading comments and wrong tests first? Do not change the code yet.

### Assistant (2026-12-14T19:29:56Z)

**No — don't delete them all. Be surgical:**

- **Keep most tests, replace only the wrong ones:** Most existing tests protect contracts you *must* keep (like the exact CLI JSON schema in [test_analysis.py](../backend/tests/test_analysis.py) and `/api/analyze` in [test_api.py](../backend/tests/test_api.py)). Only [test_sla.py](../backend/tests/test_sla.py) asserts the wrong rules (Mon–Fri UTC). Better to **rewrite wrong tests + add new tests** straight from [README.md](../README.md) (TDD style).
- **Fix/remove only the misleading comments** (in [sla.py](../backend/app/sla.py#L20), [urgency.py](../backend/app/urgency.py#L21), and [analysis.py](../backend/app/analysis.py#L107)) when we edit those files — don't delete helpful docstrings.
- **Bonus for `WRITEUP.md`:** Remembering those misleading comments and the green-but-wrong `test_sla.py` is great evidence for *"what was wrong in the existing code and how you found each problem"*.

Want me to draft a short step-by-step plan based purely on [README.md](../README.md) before we change anything?

## Turn 8 — User (2026-12-14T19:32:21Z)

First, document all the misleading rules, wrong tests, and data traps in a separate file (`MISLEADING_RULES_AND_TRAPS.md`). Then fix them step by step and implement everything `README.md` specifies without falling into any traps. Make sure the codebase is deployment-ready; I will add the API secrets later.

### Assistant (2026-12-14T19:33:09Z)

Swarm started!

- **Step 1 (in progress):** `docs` is inspecting the untouched starter repo and CSV datasets to write `MISLEADING_RULES_AND_TRAPS.md` with exact file/line references and data examples — without changing any code yet.
- **Next:** As soon as `docs` posts `[done]`, I'll spin up `backend`, `frontend`, and `verifier` workers to fix every trap step by step, implement the full [README.md](../README.md) spec, and verify deployment readiness (`docker compose`, tests, CLI, and QA hooks).

### Assistant (2026-12-14T19:54:23Z)

Done! Everything is documented, fixed, implemented against [README.md](../README.md), and verified.

### 1. Trap & Bug Inventory Written First
- Created [MISLEADING_RULES_AND_TRAPS.md](../MISLEADING_RULES_AND_TRAPS.md) documenting all starter traps, lying comments, wrong tests, build bugs, and exact CSV stats (including newly caught traps like mid-word ZWNJs, holiday boundaries right before export times, keyword substring collisions, missing `tzdata`, and an arm64-only `package-lock.json`).

### 2. Backend & Docker Fixes (`backend/`, `docker-compose.yml`)
- **Config & Docker:** Removed the hardcoded `URGENT_SLA_BUSINESS_HOURS: "24"` override in [docker-compose.yml](../docker-compose.yml) (defaults to `2`); added `tzdata>=2025.1` to [requirements.txt](../backend/requirements.txt).
- **Timestamps & Calendar:** [ingest.py](../backend/app/ingest.py) parses both ISO-8601 UTC and Jalali Tehran dates (Latin/Persian/Arabic digits, zero dropped rows). [sla.py](../backend/app/sla.py) uses **Sat–Wed 09:00–17:00 Asia/Tehran** minus all 26 official `1405` holidays.
- **Dedup & Orders:** [dedup.py](../backend/app/dedup.py) strips ZWNJ/invisible chars, unifies Arabic/Persian `ي`/`ی` & `ك`/`ک`, and normalizes digits (catches all 57 sample / 27 eval duplicates). [orders.py](../backend/app/orders.py) normalizes Persian/Arabic-Indic `BZ-` IDs to ASCII.
- **Classification, Severity & Drafts:** [classify.py](../backend/app/classify.py) & [llm.py](../backend/app/llm.py) assess both `category` and true `severity` (ignoring noisy `severity_hint`) with batched, prompt-injection-resistant LLM calls + word-boundary multilingual fallback. [api.py](../backend/app/api.py) no longer prefetches drafts. [drafts.py](../backend/app/drafts.py) detects `fa`/`en`, deterministically blocks URLs/money/refund/date promises/prompt injections, and returns HTTP `200` with `blocked: true` when LLM is unavailable.
- **CLI & JSON safety:** [analysis.py](../backend/app/analysis.py) & [cli.py](../backend/app/cli.py) emit strict RFC 8259 JSON (`allow_nan=False`), all 6 categories, and the exact required 4-key/5-key CLI schema.

### 3. Frontend & Security Fixes (`frontend/`)
- **Persian RTL UI:** `<html lang="fa" dir="rtl">` in [index.html](../frontend/index.html), logical RTL styling in [styles.css](../frontend/src/styles.css), and `dir="auto"` on customer text.
- **XSS Removed:** Eliminated `dangerouslySetInnerHTML` in [MessagesTable.tsx](../frontend/src/components/MessagesTable.tsx) (pure React JSX order highlighting via [highlight.tsx](../frontend/src/highlight.tsx)).
- **Live Tehran SLA & Draft UX:** [sla.ts](../frontend/src/sla.ts) matches backend 100% across all 26 `1405` holidays. [App.tsx](../frontend/src/App.tsx) & [AttentionList.tsx](../frontend/src/components/AttentionList.tsx) auto-refresh every 15s using the browser clock (zero extra LLM/API calls), show all unanswered high-severity messages sorted most-overdue first, keep `urgent-count` synced, implement editable `<textarea data-testid="draft-text">`, `draft-approve` (copy), `draft-warning`, and all 8 QA `data-testid` hooks. Fixed [CategoryBreakdown.tsx](../frontend/src/components/CategoryBreakdown.tsx) for 0-count categories and regenerated a cross-platform [package-lock.json](../frontend/package-lock.json) (`x64` + `arm64`).

### 4. Verification Results
- **Backend tests:** `pytest backend -v` — **34/34 passed**
- **Frontend tests & build:** `npm test` — **19/19 passed**; `npm run build` (`tsc --noEmit && vite build`) — **0 errors**
- **CLI smoke tests:** Strict JSON verified on `messages_sample.csv` (652 rows, 595 unique, 57 dupes, 438 order refs) and `eval_messages.csv` (332 rows, 305 unique, 27 dupes, 208 order refs)
- **SLA parity:** Backend & frontend match **100%** on all 26 `1405` holidays and boundary cases
- **Docker:** `docker compose config` passed (`URGENT_SLA_BUSINESS_HOURS: "2"`). *(Note: Docker Desktop wasn't running on this machine, so once you start Docker Desktop and add your `.env` LLM secrets, run `docker compose up --build` to smoke-test the containers live.)*

When you're ready with your API keys, we can generate `predictions.csv`, run live LLM checks, and draft `WRITEUP.md`.

## Turn 9 — User (2026-12-14T19:57:58Z)

Run the app so I can inspect the UI.

### Assistant (2026-12-14T19:58:50Z)

Started the backend (`http://127.0.0.1:8000`) and frontend (`http://localhost:5173`), and opening the live UI in the browser with `messages_sample.csv` now.

## Turn 10 — User (2026-12-14T19:59:49Z)

So I just need to add the API key and it is done?

### Assistant (2026-12-14T19:59:50Z)

**For the code: yes** — just copy [.env.example](../.env.example) to `.env` and add your `LLM_BASE_URL`, `LLM_API_KEY`, and `LLM_MODEL`. *(Make sure not to commit `.env` — there is no root `.gitignore` yet!)*

**For the full submission checklist in [README.md](../README.md#L100-L115), 4 quick steps remain after adding your key:**

1. **Smoke-test with Docker:** Start Docker Desktop, run `docker compose up --build`, open `http://localhost:5173`, upload [messages_sample.csv](../data/messages_sample.csv), and test live **Draft Reply** (including on a prompt-injection row).
2. **Generate `predictions.csv`:** Run the CLI with your LLM enabled on [eval_messages.csv](../data/eval_messages.csv) using `--now 2026-04-15T07:00:00Z` and export `message_id,category,is_urgent` (and spot-check accuracy).
3. **Write `WRITEUP.md`** (max 1 page — [MISLEADING_RULES_AND_TRAPS.md](../MISLEADING_RULES_AND_TRAPS.md) already covers the bugs/traps section).
4. **Add `AI_LOGS/`** with your exported AI session logs (and remove `MISLEADING_RULES_AND_TRAPS.md` if you don't want extra files in the final repo).

Let me know whenever you've added `.env` or if you want me to add a root `.gitignore` and a `predictions.csv` export helper!
