# Run-8 / v7 evidence - retention mix and the significance limit

Date: 2026-11-08. Scope: Stage 3 evidence only; no new holdout decode.
Exam: v7, 20 fresh short-code items, frozen before run-8 training. Grader:
ModelDuck `b50d3bc`, canonical LF pins (`data/grader.pin7.json`,
`data/grader.pin8.json`).

## What was trained

`runs/corpus/run8.combined.json` has 396 rows: 76 verified real-code items,
200 synthetic skill rows (8 families x 25), and 120 retention rows (the four
v6 regressions: digital root, Caesar shift, nth prime, array mode). Both seeds
use one epoch, 198 steps, micro 2 x 512, lr 3e-5, LoRA r16/alpha32 on
q/k/v/o. The corpus sha is `966b2a84...`; both runs round-trip their adapter.

| run | seed | adapter sha | train2 | check | probe mean shift |
| --- | --- | --- | --- | --- | --- |
| run8a | 20261114 | `7735a119...` | 43/76 (56.6%) | 69.0% | 0.06551 |
| run8b | 20261115 | `15477b7c...` | 44/76 (57.9%) | 66.0% | 0.07102 |

Train2 Wilson 95%: run8a [45.4, 67.1], run8b [46.7, 68.4].
Saved score variance: `runs/variance-run8a-train2.json`,
`runs/variance-run8b-train2.json`.

## v7 result

| arm | items | check | q/sec | q/GB | median tok/s |
| --- | --- | --- | --- | --- | --- |
| base Qwen2.5-Coder-0.5B | 12/20 (60.0%) | 41/60 (68.3%) | 3.058 | 64.79 | 19.62 |
| run8b | **17/20 (85.0%)** | **51/60 (85.0%)** | **8.034** | **91.79** | 10.58 |

Bootstrap 95% intervals (2000 item resamples, seed 20261114):

- rate: base [38.7, 78.1] Wilson, [40.0, 80.0] bootstrap; run8b [64.0, 94.8]
  Wilson, [70.0, 100.0] bootstrap. The intervals overlap.
- quality/sec: base [2.039, 4.077]; run8b [6.144, 10.36]. They separate.
- quality/GB: base [43.2, 86.39]; run8b [75.59, 107.99]. They overlap.

Five flips, all gains, zero losses, decomposed by training exposure:

| subset | trained? | base | run8b | flips |
| --- | --- | --- | --- | --- |
| skill families (10) | yes | 4/10 | 7/10 | +3 |
| retention families (4) | yes | 2/4 | 4/4 | +2 |
| untrained controls (6) | no | 6/6 | 6/6 | 0 |

```text
v7-shared-tail  v7-pack-runs  v7-fix-clause  v7-reduce-digits  v7-shift-letters
```

Exact McNemar for the five discordant pairs (b=5, c=0) is p=0.0625 two-sided
(0.03125 one-sided), so the item gain is suggestive, not significant at 0.05.
The candidate is slower per token (10.58 vs 19.62 tok/s); the quality/sec gain
is higher correctness per second, not raw throughput.

## Reproducibility repair

The inherited pin mixed line endings (CRLF for `suite.mjs`, LF for
`test-hash.mjs`, and a mixed-EOL `src/engine.js` that exists in no git blob).
`scripts/materialize_grader.mjs` rebuilds the full tree from `git cat-file`
blobs at `b50d3bc` and re-hashes every pinned file after LF normalization.
Both pins now declare `lineEndings: "lf"` and `graderCommit`; `verifyPin`
normalizes CRLF only when a pin asks for it. `npm run pin:verify` re-hashes
every pinned file from the recorded commit and reports 15/15 files for each
pin at `b50d3bc`.

Saved-text regrade under the canonical pin:

| arm | regraded | recorded | agreement | checks |
| --- | --- | --- | --- | --- |
| base | 12/20 | 12/20 | 20/20 | 41/60 |
| run8b | 17/20 | 17/20 | 20/20 | 51/60 |

Files: `runs/regrade-v7-base-qwen05-v7.json`,
`runs/regrade-v7-run8b-v7.json`. Pin hashes: v7 `7c25643b...`,
v8 `a304c6b2...` (the old v7 score files retain `cb28e270...`).

## The significance limit

`docs/run8-distribution-audit.md` records the overlap audit:

```text
training rows: 396 (76 real + 320 synthetic)
v7 id overlap (train2/corpus/suite): []
v7 normalized-prompt overlap (train2/corpus): []
```

No row, ID, or exact prompt was trained on. But the 10 skill v7 items are
fresh instances of the same eight synthetic families, and 4 of the other 10
are retention families that the mix also trained. The +5 is therefore a
**held-out-instance curriculum effect**, not an out-of-distribution coding
gain. The retention mix did what it was designed to do: the four v6 general
losses are gone. All five flips are in trained families (3 skill + 2
retention); the six untrained controls are unchanged.

## Out-of-family diagnostic

v8 has 14 new algorithm items, references pass, and it was frozen after run8b
was trained, so scoring it would not require retraining. Its one-shot base
scoring pass was interrupted by a shell timeout while a 1.5B benchmark was
using the machine. No score, generation, or audit file was persisted, and zero
decoding cannot be proven. The strict rule therefore retires it unscored:
`data/v8-retired.json`; `eval/score_v8.mjs` refuses to run while that marker
exists. There is no v8 result and no broad-transfer claim.

## Ablation

Both zero-all adapters were merged, converted to f16 GGUF, and scored on the
same train2 corpus:

| arm | GGUF sha | train2 | check | median tok/s |
| --- | --- | --- | --- | --- |
| base | - | 37/76 (48.7%) | 169/268 (63.1%) | 20.50 |
| run8a zero-all | `c97c49cd...` | 37/76 (48.7%) | 169/268 (63.1%) | 18.26 |
| run8b zero-all | `e20491f0...` | 37/76 (48.7%) | 169/268 (63.1%) | 38.93 |

Both ablations return exactly base on items and checks. The train2 movement is
adapter-caused, not a data or scoring artifact. Files:
`runs/score-run8a-zeroall-train2.json`,
`runs/score-run8b-zeroall-train2.json`.

## Verdict

v7 is a reproducible, scoped win: +5 items, +10.0pp check rate, higher
quality/sec, higher quality/GB, and zero losses versus v6's four. The zero-all
ablation returns base exactly, so the movement is adapter-caused. It is not
evidence of broad coding capability: all five flips are in trained families,
the six untrained controls are unchanged, and the +5 item rate is not
statistically separated from base at n=20. The honest claim is curriculum
transfer with retention.
