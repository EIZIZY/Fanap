# LLM Classification Benchmark & Evaluation Results

This folder stores the reproducible evaluation script and measured results for `gemini-3.5-flash-lite` (Google AI Studio OpenAI-compatible endpoint, `LLM_BATCH_SIZE=60`, `LLM_RPM_LIMIT=11`) on `data/messages_sample.csv`.

> **Data hygiene:** All error analysis and prompt calibration were performed strictly on `data/messages_sample.csv` (595 unique canonical messages, export reference time `2026-08-24T07:00:00Z`). `data/eval_messages.csv` was kept strictly held out.

## Summary Across Iterations

| Metric | Baseline | Iteration 1 | Final Calibrated |
|---|---:|---:|---:|
| **Returned / Total** | 595 / 595 | 595 / 595 | 594 / 595 (1 fell back cleanly) |
| **Elapsed Time (10 batches)** | 77.9s | 65.0s | 93.1s |
| **Category Accuracy** | 97.82% (582/595) | 98.32% (585/595) | **99.33% (591/595)** |
| **Category Macro-F1** | — | 98.19% | **99.33%** |
| **High-Severity Precision** | 82.1% (25 FP) | 94.1% (7 FP) | **90.4% (12 FP)** |
| **High-Severity Recall** | 100.0% (0 FN) | 97.4% (3 FN) | **98.3% (2 FN)** |
| **High-Severity F1** | 90.2% | 95.7% | **94.2%** |
| **Urgent @ export (`2026-08-24T07:00Z`)** | — | 94.7% F1 (27/29 TP) | **93.3% F1 (28/29 TP, 96.6% R)** |
| **Prompt-Injection Invariance** | 5 / 5 | 4 / 5 | **5 / 5 (100%)** |

## Final Per-Category Metrics (`gemini-3.5-flash-lite`)

| Category | TP | FP | FN | Precision | Recall | F1 |
|---|---:|---:|---:|---:|---:|---:|
| `delivery` | 178 | 1 | 2 | 99.4% | 98.9% | **99.2%** |
| `payment` | 99 | 0 | 0 | 100.0% | 100.0% | **100.0%** |
| `refund` | 93 | 0 | 0 | 100.0% | 100.0% | **100.0%** |
| `product_quality` | 80 | 0 | 0 | 100.0% | 100.0% | **100.0%** |
| `account` | 57 | 0 | 1 | 100.0% | 98.3% | **99.1%** |
| `other` | 84 | 3 | 1 | 96.6% | 98.8% | **97.7%** |
| **Macro Average** | — | — | — | **99.3%** | **99.3%** | **99.33%** |

## Key Findings From Error Analysis

1. **Baseline high-severity over-triggering (25 FPs):** Auditing every disagreement revealed 6 specific routine (`medium`) patterns the model initially over-escalated to `high`:
   - Wallet top-up balance sync delays (`kif poolam ro ... sharj kardam ama balance taghir nakarde`)
   - Wrong-address delivery misroutes (`dropped at a different address`)
   - Routine refund requests for late/damaged non-hazardous items
   - General return/cancellation status inquiries and shipping-fee deduction questions
   - Self-initiated phone-number change login issues mentioning a wallet balance
   - Checkout price-display mismatches (before paying)
2. **Iteration 1 recall regression caught and fixed:** Adding *"large monetary amount overdue for weeks"* accidentally downgraded genuine overdue cancellation-refund messages with smaller stated amounts (`85,000` / `249,000` toman, `8–9` days overdue). Removing the artificial amount/week cutoff restored high-severity recall to **98.3%** (`28/29` urgent at export) and prompt-injection invariance to **5/5**.
3. **LLM beat heuristics on 3 baseline category cases:** Auditing the 13 baseline category disagreements showed the LLM was more accurate on courier-crushed outer cartons with intact contents (`delivery`) and profile name/picture complaints (`account`); the heuristic fallback in `backend/app/classify.py` was aligned accordingly.

## Files in This Folder

- `run_benchmark.py` — Reproducible evaluation harness.
- `results/summary.json` — Machine-readable summary across all 3 runs.
- `results/baseline_disagreements.json` — Full baseline disagreement dump (13 category + 25 severity diffs).
- `results/iteration_1_report.txt` — Raw Iteration 1 evaluation metrics & diffs.
- `results/final_calibrated_report.txt` — Raw Final Calibrated evaluation metrics & diffs.

## Re-Running the Benchmark

```bash
docker compose run --rm -T backend python - < eval/run_benchmark.py
```
