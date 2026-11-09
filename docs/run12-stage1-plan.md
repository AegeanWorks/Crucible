# Crucible run-12 — STAGE 1 PLAN (method change: gentler LoRA)

Status: **plan only for the training step; the v12 wall is being frozen before
any model sees it.** Run-11 proved capacity is not the limit: the 1.5B student
won train2 by +4 but lost 2/20 out-of-family at lr 3e-5. Run-12 changes the
**optimization only** and holds the student, the corpus, and the wall protocol
fixed.

## Hypothesis

The run-11 v11 regression is drift caused by the aggressive update: LoRA r16,
lr 3e-5, 396 steps, one epoch over 396 rows. A **10x-lower learning rate**
(1e-5) applies roughly a third of the total update, which should preserve the
1.5B's out-of-family reasoning while still moving train2. The measurable
prediction: the v12 losses on families the base already solves should shrink,
and train2 must not regress.

## What changes and what does not

| Axis | Run-11 | Run-12 |
|---|---|---|
| student | Qwen 1.5B `2e1fd397` | same, unchanged |
| corpus | run-10 broad 396 rows `0b90c5e5` | same, unchanged |
| LoRA | r16/alpha32/qkvo, dropout 0.1 | same, unchanged |
| **lr** | **3e-5** | **1e-5** |
| epochs/steps | 1 / 396 | 1 / 396 |
| micro/maxlen | 1 / 512 | same |
| seeds | 20261118/19 | 20261118/19 |
| wall | v11 (spent) | **v12, new** |

Only the learning rate and the wall change. This isolates the optimization.

## v12 wall

20 new items over ten DP/string/bits families not used by v9, v10, v11, the
run-8/9/10 curriculum, the run-10 corpus, suite v17, or train2: edit-distance,
lcs, lis, word-break, decode-ways, knapsack, wildcard-match, integer-break,
subarray-sum-k, count-bits (two variants each). Frozen:
`data/v12-code.manifest.json` refs `9bae5f5d47fb4415`, items
`61964c73140e46a3`; `data/grader.pin12.json` additive (same grader files at
`b50d3bc`; pin7-pin11 untouched).

Pre-registered bar: **+4/20 v12, no check-rate regression, q/GB not lower**,
two seeds. If the official base v12 floor is 0/20 or 20/20, stop.

## Protocol (Stage 3 order)

1. Freeze v12 first (done before scoring).
2. Base v12 official baseline (1.5B F16, sha `2bdac53a`); floor gate.
3. A 6-step lr-1e-5 smoke; it must lower the training loss.
4. Two full seeds at lr 1e-5; select on train2 (76 items) against the 1.5B
   base 58/76; a seed that regresses is not a candidate.
5. Zero-all ablation on the selected adapter and the 1.5B probe delta.
6. Re-merge/convert the selected adapter, then **one** human-gated v12 score.
7. No re-score, no retune, no fixes during checking.

## Budget

1.5B fp32 + LoRA, micro 1: 8.14-8.17 GB peak (run-11), 396 steps, ~23 min/seed
at lr 3e-5; 2 seeds ~1 h; cap 4 h wall / 180 min train, 10 GB RAM, 4 GB disk,
$0 external.

## Files (Stage 3)

`eval/v12-code-items.mjs`, `scripts/freeze_v12_code.mjs`, `eval/score_v12.mjs`,
`tests/v12_code.test.mjs`, `eval/regrade_saved.mjs` (v12 branch), package
scripts, `data/v12-code.manifest.json`, `data/grader.pin12.json`,
`configs/*` run12, `docs/run12-stage3-evidence.md` /
`docs/run12-stage4-check.md`, ADR-065.

## Risks and mitigations

- **lr too low:** the run may not move enough to win train2 or the wall; the
  smoke and train2 guard catch a dead run before the holdout.
- **v12 floor near 20/20:** the +4 bar becomes perfect; the floor gate stops an
  uninformative base.
- **Corpus reuse:** the v12 freeze audits IDs/prompts against the corpus.
- **One-variable discipline:** no corpus, rank, student, or decoding change;
  a failure is attributable to the method.
