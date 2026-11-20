# Crucible run-15 — STAGE 1 PLAN (efficiency cycle: quantized base, then the run-13 recipe)

Status: **pre-registered before any v15 scoring.** The wall is frozen; the arms
and bars below are fixed. ADR-069 records the decision.

## Why this cycle

Runs 9-14 changed the weight-update axis (corpus breadth, student size, learning
rate, targeted data) and produced two directional positives (run-12/13) but no
+4 win on any wall. Two facts now redirect the cycle:

1. **The speed metric was inverted** (ADR-068). `qualityPerSec` divided by
   tok/s, so every faster arm looked slower. With the fixed metric,
   `qualityPerSec = (rate / 100) * medianTokS`, the same recorded numbers show
   the run-13 candidate was 37.5% faster than base, and the WSP5 Q8_0 file was
   21% faster at identical quality.
2. **On this host the 1.5B F16 base no longer fits the memory guard** while
   other applications run (4.0 GB free, 3.24 GB needed at 4096 tokens). Q8_0
   (1.53 GB) and Q4_K_M (1.04 GB) load normally. Generation speed is therefore
   also a *deployability* property: the serving file decides whether the model
   runs at all.

A 3-arm train2 screen (18 items, context 4096, pinned suite v17) measured:

| arm | items | check | median tok/s | mem GB | q/s | item diffs vs F16 |
|---|---|---|---|---|---|---|
| F16 | 13/18 | 74.3% | 12.50 | 2.881 | 9.025 | — |
| **Q8_0** | **13/18** | **74.3%** | **22.73 (+81.8%)** | **1.533** | **16.411** | **0** |
| Q4_K_M | 12/18 | 68.6% | 29.41 (+135%) | 1.041 | 19.616 | 1 (`repo-cart-total`) |

Q8_0 is item-for-item and check-for-check identical to F16 and 81.8% faster on
this host. Q4_K_M buys another 29% throughput but loses a code item. This is a
train-split screen, not a claim; v15 must confirm it.

> **Post-hoc note (added after completion, plan content unchanged):** all four
> arms ran. Arms 1-2 are recorded in the evidence's base table; arms 3-4 ran once
> memory opened and **failed** the item bar (12/20 F16, 13/20 Q8 against a
> required 16/20) with zero net item change. The selection rule's split turned
> out to be 100% training IDs, so its +4 measured memorization. See
> `docs/run15-stage3-evidence.md` and ADR-088. The pre-registered text below is
> left exactly as frozen.

## Wall (frozen first)

- 20 items over ten new families: rotate matrix, trapping rain water, product
  except self, longest consecutive run, island count, word search, set matrix
  zeroes, generate parentheses, simplify path, valid sudoku (two variants each).
- `data/v15-code.manifest.json` + `data/grader.pin15.json`; refs
  `acc8e2374513be84`, items `18e78e60665d71cd`; same pinned grader files at
  `b50d3bc`; pin7-pin14 untouched.
- Overlap 0 against suite v17, train2, the run-13 corpus, v3-v14, and WSP5-8
  (IDs and prompts). Every reference passes `evaluateResponse` under the pinned
  tree.

## Arms (one human-gated pass each, in this order)

1. **base F16** `qwen2.5-coder-1.5b-instruct-F16.gguf` (sha `2bdac53a…`) —
   floor gate: stop if 0/20 or 20/20.
2. **base Q8_0** `qwen2.5-coder-1.5b-instruct-Q8_0.gguf`
   (sha `5ef260aa…`, 1,646,572,800 B) — quantization invariance and speed.
3. **candidate F16** — the run-13 recipe rebuilt on the restored 476-row corpus
   (canonical `bb3d383a`, historical container `1ddc1603`), student 1.5B
   `2e1fd397`, lr 1e-5, r16/alpha32/qkvo, micro 1, maxlen 512, seeds
   20261126/27, select on train2 against base 58/76. Only if training fits the
   memory budget (needs ~8 GB free; the host currently has ~4 GB).
4. **candidate Q8_0** — quantization of the selected merged adapter.

## Pre-registered bars

- **Invariance (arm 2 vs arm 1):** every item outcome and every check count is
  identical; `medianTokS` is higher; `qualityPerGB` is higher. One flipped item
  fails the invariance claim and Q8 is then reported as a speed/quality
  tradeoff, not a free win.
- **Candidate (arm 3 vs arm 1):** +4/20 items; no check-rate regression;
  corrected `qualityPerSec` not lower; `qualityPerGB` not lower; `medianTokS`
  not lower. The item bar decides the win; the four guards decide whether the
  win is worth deploying.
- **Candidate quantization (arm 4 vs arm 3):** the arm-2 invariance rule.
- **Memory-gate deviation (registered here, before training):** fp32 training
  peaked at 8.02 GB in run-13 and the host currently has ~4 GB free. If fp32
  cannot load, the pre-registered fallback is `--dtype fp16` with every other
  hyperparameter, corpus, seed, and bar unchanged; the dtype is reported as a
  deviation. If fp16 also cannot log its first step, arms 3-4 are deferred and
  the deferral is recorded; they are not replaced by a different experiment.
- **Base-pass load note:** arm 1 was launched with `--force-load` (the
  `score_gguf_file` flag); the v15 scorer has no force switch and did not need
  one — by the time it ran, free memory had recovered to 6.3 GB, so the F16
  file loaded through the normal guard. The score JSON records the pass as a
  normal load.

## Protocol

1. Freeze v15, verify pins and overlap (done: `freeze15`, `--check`).
2. Base F16 pass (forced load if the memory guard refuses, recorded as
   `--force-load`), floor gate.
3. Base Q8_0 pass; invariance diff computed from saved `outcomes` and
   `outcomeChecks`.
4. Corpus + training: only when the memory gate passes; otherwise record the
   deferral and keep arms 3-4 unspent-by-decision, not by a failed decode.
5. Zero-all ablation and adapter diff for any trained candidate.
6. No re-score, no retune, no fixes during checking.

## Budget

Arms 1-2: ~25 min each at ~13-23 tok/s, 4 GB peak. Training (if it fits):
2 seeds x ~40 min, 8 GB peak, 2 seeds + merge + convert ~2 h. $0 external.

## Risks and mitigations

- **Quantization flips an item:** the invariance rule fails honestly; Q8 is
  still the deployable file but the claim becomes a tradeoff.
- **Forced load swaps:** `--force-load` is explicit and printed; if the machine
  thrashes, the arm is re-run without force when memory frees.
- **Memory blocks training:** arms 3-4 are pre-registered as conditional on the
  memory gate; a deferral is recorded, never silently skipped.
- **One-shot walls:** v15 is spent by arms 1-2 whatever the outcome; no
  exploratory decode is allowed.
