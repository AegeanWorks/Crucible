# Crucible run-12 — STAGE 2 VERIFY

Status: **VERIFIED.** The v12 wall is frozen and disjoint, the suite and pins
are green, and the trainer exposes the one variable (lr). The base v12 floor
is measured first in Stage 3; a 0/20 or 20/20 floor stops the run.

## Read-only / feasibility checks

| Check | Result |
|---|---|
| `node scripts/run-tests.mjs` | **157/157 pass** (incl. 4 v12 wall tests) |
| `node scripts/verify_grader_pins.mjs` | pin7 15/15, pin8 15/15 at `b50d3bc` |
| `node scripts/freeze_split_v2.mjs --check` | train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | 76 rows, sha `c794136f…` |
| `node scripts/freeze_v12_code.mjs --check` | 20 items, refs `9bae5f5d…`, items `61964c73…` |
| v12 freeze dry run | all 20 references pass (caught and fixed `subarray-sum-k` empty-case arity) |
| Student | Qwen2.5-Coder-1.5B-Instruct `2e1fd397…`; F16 GGUF 3,093,669,120, sha `2bdac53a…` |
| Trainer flags | `--lr` float; `--epochs` int; lr 1e-5 is expressible without code change |
| Budget | run-11 measured 8.14/8.17 GB peak, 396 steps, ~23 min/seed; 10 GB / 4 h caps |

## Checks the goal requires

1. **Held out.** v12 families (edit-distance, lcs, lis, word-break,
   decode-ways, knapsack, wildcard-match, integer-break, subarray-sum-k,
   count-bits) are outside v9/v10/v11, the run-8/9/10 curriculum, the corpus,
   suite v17, train2, and WSP5-8. The freeze audits IDs and prompts.
2. **Pinned.** v12 refs/items are frozen; pin12 is additive; pin7-pin11
   untouched; the grader stays at `b50d3bc`.
3. **Metric.** `evaluateResponse` jsTests/all-checks; no length reward.
4. **Stranger rerun.** Base revision/sha, corpus `0b90c5e5`/`5413d466`,
   trainer config, pin12, seeds 20261118/19.
5. **Budget fits.** Run-11 measured the 1.5B at 8.14-8.17 GB and 396 steps; the
   lr change does not change memory or step count.
6. **Endpoints sealed.** The analyst API stays train2-only; a v12 ID is outside
   -> 403 + audit.
7. **Local/external.** Local watchers see derivatives; the external gates are
   Stage 4.

## Wrong assumptions / cheaper alternatives

- **lr 1e-5 will move the model** — assumed, not proven; the 6-step smoke must
  lower the training loss, and a seed with no train2 gain is not a candidate.
- **The v12 floor will leave headroom** — unknown until the base score; 0/20
  or 20/20 stops the run.
- **The corpus is spent** — it is a training resource; it contains no v12 IDs
  or prompts, and the freeze audits it.
- **The student needs changing** — run-11 closed capacity; the student, corpus,
  rank, and decoding are held fixed, and only lr changes.
- **A 1.5B rerun is too expensive** — 8.2 GB and ~23 min/seed fit the cap; the
  cost is bounded and comparable to run-11.

## Revisions binding Stage 3 (D-R12-1…D-R12-7)

- **D-R12-1:** Student is the same 1.5B at `2e1fd397`; the base F16 sha is
  `2bdac53a`.
- **D-R12-2:** The only training variable is **lr 1e-5**; r16/alpha32/qkvo,
  dropout 0.1, micro 1, maxlen 512, 1 epoch (396 steps), seeds 20261118/19.
- **D-R12-3:** v12 is 20 fresh out-of-family DP/string/bits items, frozen
  before scoring; pin12 additive.
- **D-R12-4:** Base v12 official baseline first; 0/20 or 20/20 stops.
- **D-R12-5:** Bar +4/20, no check regression, q/GB not lower; two seeds; one
  human-gated candidate v12 score.
- **D-R12-6:** The triple uses the 1.5B probe, diff and zero-all ablation.
- **D-R12-7:** ModelDuck `npm test` and `tune:gate` are Stage 4 gates.

## Verdict

**VERIFIED.** Stage 3 may score the base v12, smoke at lr 1e-5, train two
seeds, run the triple, and spend one v12 scoring.
