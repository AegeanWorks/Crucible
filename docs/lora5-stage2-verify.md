# crucible LoRA run-5 — Stage 2 VERIFY (v2 split)

Status: Stage 2 verification of `docs/lora5-stage1-plan.md` and the v2 freeze.
No model training is authorized until this passes; the freeze exists and the
only holdout2 access so far is the official base baseline.

## Re-read against the repos

- `node scripts/freeze_split_v2.mjs --check`:
  `ok crucible-split-v2 train 138 holdout 57 overlap 0 burned-v1 excluded`.
- v2 counts: train 138 (code 76, comprehension 32, recall 30); holdout2 57
  (code 25, comprehension 16, recall 16).
- Burned v1 seal: `.sealed/holdout.ids.json`, sha `af95ec9d…`. It is excluded
  from train2 and holdout2 by construction; `data/grader.pin2.json` records
  `retiredHoldoutSha256`.
- Prompt-text audit in the freeze: no normalized prompt overlap between
  holdout2 and train2; no corpus ID in holdout2; no v1 holdout ID anywhere in
  v2.
- The 76 corpus IDs were trained by run4; they are in train2 but never in
  holdout2. The 62 non-corpus train2 IDs were never trained by any run; they
  stay train-only.
- Pin v2 verifies the same ModelDuck grader files plus
  `train2`/`holdout2`/`split2` hashes; pin v1 stays as history.
- API now reads `data/train2.manifest.json`; a holdout2 ID is outside that set
  and gets 403 + audit. Server tests pass (67 targeted tests across guards,
  pins, and HTTP).
- Metric: `evaluateResponse`, item pass = all checks; check-weighted rate
  secondary; no length reward; holdout2 scorer preserves per-item outcomes and
  texts in `runs/` (gitignored).
- Budget: same measured 1.9 GB RSS and 10–22 s/step; 57 steps/seed; two seeds
  fit the 90-minute training cap at the conservative estimate. The base
  holdout2 score is 3/57 (5.3%, check 9.0%, 0.252 GB, 50 tok/s).

## Wrong assumptions / cheaper alternatives

| Assumption | Reality | Correction |
|---|---|---|
| Old train items are clean holdout candidates | 76 were trained in run4; the rest were never trained | exclude the 76 corpus IDs; use only the 25/48/46 clean pool |
| The v1 result can be reused | v1 holdout was decoded before official scoring; disqualifying | v1 burned; new 57-item v2 holdout |
| Run4b can be reused as the v2 candidate | its provenance includes the invalid cycle; the reviewer asked for a fresh rerun | train run5 fresh on train2 |
| HF generation can score the holdout | 0.36–1.28 tok/s; budget break | f16 GGUF both sides (D10), context 8192 |
| A +1 item is a code win | code item pass was flat in run4 | require a code-item or check-weighted gain, report the narrow margin |

Cheaper alternatives rejected: reuse run4b (provenance), score v1 holdout
(burned), use only 25 code items without comprehension/recall (loses the
cross-task signal), or skip the second seed (variance gate).

## Revisions binding on Stage 3

D1–D10 remain binding. **D11:** holdout2 scoring must preserve per-item
outcomes and generated texts, use a separate `holdout2_audit.jsonl`, and never
touch the burned v1 files. The active split is train2/holdout2; no exploratory
holdout2 decode is allowed. Base baseline is 3/57; candidate selection is on
train2 only.

## Verdict

**VERIFIED.** The v2 freeze, pin, API, metric, budget, and clean-room exclusion
hold. Stage 3 may train run5 on train2, score train2, run the analyst triple,
and spend holdout2 once for the selected candidate.
