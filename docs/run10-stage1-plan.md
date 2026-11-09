# Crucible run-10 — STAGE 1 PLAN (broad-code corpus)

Status: **plan only, no code written.** Run-9 reproduced the run-8 recipe
bit-for-bit but lost on the out-of-family v9 holdout (11/20 -> 9/20). The
learning signal was family-bound. Run-10 changes the signal: a **broad-code
corpus** over new general programming families, judged on a new out-of-family
v10 holdout.

## Goal and hypothesis

Base: **Qwen2.5-Coder-0.5B-Instruct F16** (revision `ea3f2471...`, sha
`ef32fe9d...`) — the only recent editable HF baseline.

Hypothesis: a corpus that includes many general code families (arrays,
strings, objects, math, intervals, matrices, parsing) teaches transferable
patterns, so the checkpoint beats the base on a **new** out-of-family v10
holdout (dynamic programming, grids, stacks, selection) that no corpus family
trained.

Pre-registered bar (set now, never lowered): **v10 +4/20 items, no check-rate
regression, quality/GB not lower**. Two seeds; report per-seed and pooled.
Quality/sec is environment-sensitive; quality/GB is the stable efficiency
claim.

## Method and compute budget

- LoRA r=16, alpha=32, dropout=0.1, targets q/k/v/o; fp32 CPU; `train/sft.py`;
  AdamW lr 3e-5, micro 2, maxlen 512; **1 epoch** over 396 rows; seeds
  **20261116/20261117** (new).
- Run-8 recipe measured 3.13-3.2 GB peak RSS and 3.78-7.73 s/median step on
  198 steps/seed; 2 seeds fit the 4 h wall / 180 min train cap with room.
  Disk cap 3 GB; external spend **$0**.
- Kill conditions from `configs/budget.yaml`: NaN twice; no train-item gain
  after 60 steps; RAM > 10 GB; wall > 4 h; disk < 3 GB; holdout access outside
  the official scorer; repeated v10 scoring.

## Split, corpus and grader

- **Train side:** `data/train2.manifest.json` (138 IDs). No new train IDs.
- **Broad corpus:** 76 verified train2 code completions + **200 new synthetic
  broad-code rows** (20 general families x 10, `syn-broad-*`) + the 120
  retention rows. Every completion must pass the suite's own checks; the
  combined corpus is frozen with a manifest and sha before training. The 76
  code rows and 120 retention rows are the existing verified sets; the new 200
  rows are generated deterministically.
- **v10 holdout:** 20 fresh out-of-family items in `eval/v10-code-items.mjs`,
  new families not in the run-8/9 curriculum, the broad corpus, suite v17,
  train2, corpus, v3-v9, or WSP5-8: climb-stairs, unique-paths, max-subarray,
  house-robber, coin-change, count-islands, flood-fill, evaluate-rpn,
  kth-smallest, rotate-array (two variants each). Frozen before scoring:
  `data/v10-code.manifest.json` + `data/grader.pin10.json` (same grader files
  at `b50d3bc`; additive; pin7/pin8/pin9 untouched).
- **Grader:** pinned ModelDuck suite at `b50d3bc`; `evaluateResponse`
  (tests-passing, all-checks item pass; no length reward). Base v10 baseline is
  the one official base access; the selected checkpoint gets one human-gated
  v10 scoring. If the base floor is 0/20 or 20/20, stop before training.

## Analyst roster and API

- Local: `analysts/diff.py` (per-layer deltas), `analysts/probe.py` (frozen
  48-item probe on the new adapter), `analysts/ablate.py` (zero-all on train2).
- External reads: ModelDuck docs/tests; the external gates are Stage 4.
- API: `analysts/server.mjs`, train2 allowlist, Bearer token, 200-eval cap,
  2 auto-approvals/day; a v10 ID is outside train2 -> 403 + audit.

## Files to touch (Stage 3)

- `eval/v10-code-items.mjs`, `scripts/freeze_v10_code.mjs`,
  `data/v10-code.manifest.json`, `data/grader.pin10.json`,
  `eval/score_v10.mjs`, `tests/v10_code.test.mjs`, package scripts.
- `train/gen_run10_broad.mjs`, `data/broad-corpus.manifest.json`,
  combined-corpus freeze/verification.
- `configs/run10.yaml`, README run-10 section.
- `docs/run10-stage1-plan.md`, `run10-stage2-verify.md`,
  `run10-stage3-evidence.md`, `run10-stage4-check.md`.
- `.aikit/decisions.md` (ADR-063).

## Verify commands

```sh
node scripts/run-tests.mjs
node scripts/verify_grader_pins.mjs
node scripts/freeze_split_v2.mjs --check
node train/freeze_corpus.mjs --check
node scripts/freeze_v10_code.mjs --check
python analysts/payload_audit.py --since 0
python train/sft.py --train --corpus-file runs/corpus/run10.combined.json --allow-synthetic \
  --epochs 1 --lr 3e-5 --micro 2 --maxlen 512 --model Qwen/Qwen2.5-Coder-0.5B-Instruct \
  --revision ea3f2471cf1b1f0db85067f1ef93848e38e88c25 --seed 20261116 --run train-run10a
HOLDOUT_APPROVER=human node eval/score_v10.mjs --file <run10-F16.gguf> --tag run10a-v10 --context 4096
```

## Risks and mitigations

- **Still family-bound:** the broad corpus may not transfer; that would be
  another honest negative and a stronger case for a new student/method.
- **0.5B ceiling:** the base v10 floor may be too high or too low; the floor
  gate stops an uninformative run before training.
- **Corpus verification:** every synthetic row's completion must pass the
  suite; the combined corpus is frozen and hashed; no v10 ID/prompt enters it.
- **Grader drift:** pin10 is additive; `pin:verify` and `freeze_v10_code`
  must pass before and after; pin7/pin8/pin9 are untouched.
- **Budget:** 396 steps, 2 seeds, 4 h wall; the 60-step no-gain kill stops
  drift.
- **Probe/diff/ablate:** every checkpoint pairs the triple; no advancement on
  movement alone.
