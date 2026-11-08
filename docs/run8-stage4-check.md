# Crucible run-8 / v7 - Stage 4 CHECK

Status: **PASS, scoped.** The v7 result reproduces from saved texts under the
canonical pin, the train2 movement is adapter-caused, and the significance
limit is recorded. No broad coding claim is made.

## Fresh-checkout setup

- Worktree `projects/crucible-stage8` at `69a4ac8`, clean before the check;
  removed after the audit, with its repro score copied to
  `runs/score-stage4-repro-run8.json`.
- Code from the commit. Local data copied: `.sealed/*.json`, the frozen
  corpus, v7 base/candidate scores and gens, v7 regrades/variance, run8a/run8b
  train and train2 scores, both zero-all train2 scores, and `v7_audit.jsonl`.
- Grader rebuilt from git blobs at `b50d3bc` with
  `scripts/materialize_grader.mjs` into `projects/modelduck-stage8-pin`;
  `node_modules` is a junction to the installed ModelDuck dependencies.

## Gates

| Check | Result |
|---|---|
| `freeze_split.mjs --check` | ok suite v17 overlap 0 sealed-roundtrip ok |
| `freeze_split_v2.mjs --check` | ok train 138 holdout 57 overlap 0 burned-v1 excluded |
| `freeze_corpus.mjs --check` | ok count 76 sha c794136f... |
| `freeze_v6_code.mjs --check` | ok 20 items refs 32f954a0... |
| `freeze_v7_code.mjs --check` | ok 20 items refs 703b8303... |
| `freeze_v8_code.mjs --check` | ok 14 items refs 2ea95e37... |
| `npm run pin:verify` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/run-tests.mjs` | **115/115 pass** |
| ModelDuck `npm test` at b50d3bc | **576 pass, 1 skip, 0 fail** |
| train2 repro, run8b | **44/76 (57.9%), check 66.0%** - exact |
| v7 saved-text regrade, base | **12/20, 20/20 agreement, 41/60 checks** |
| v7 saved-text regrade, run8b | **17/20, 20/20 agreement, 51/60 checks** |
| v7 overlap audit | ID/train2/corpus/suite **0**; normalized-prompt **0** |
| v7 audit | exactly two lines: base + run8b |
| v8 retired guard | scorer exits before any load: "crucible-code-v8 is retired" |

The fresh train2 re-score used the same GGUF (`1c3215b2...`) and returned the
same items and checks. Throughput was higher on the idle box (40.21 vs 27.12
median tok/s), so the item/check reproduction is the gate; the q/sec value is
environment-dependent.

## Result

| Arm | v7 items | Check | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base Qwen 0.5B | 12/20 (60.0%) | 68.3% | 3.058 | 64.79 |
| run8b | **17/20 (85.0%)** | **85.0%** | **8.034** | **91.79** |

- +5 items, 0 losses; exact McNemar p=0.0625 two-sided.
- Wilson rate intervals overlap; q/sec intervals separate; q/GB intervals overlap.
- Flips decompose by exposure: skill 4/10 -> 7/10, retention 2/4 -> 4/4,
  untrained controls 6/6 -> 6/6. Every gain is in a trained family.
- Zero-all ablations: run8a and run8b both **37/76**, **169/268 checks**,
  exactly base. The train2 movement is adapter-caused.
- Probe shifts: run8a 0.06551, run8b 0.07102.

## Verdict

v7 is a reproducible scoped win: the curriculum teaches new instances of the
trained skill and retention families, the retention mix removed the four v6
regressions, and the six untrained controls are unchanged. It is not evidence
of broad coding capability. v8 remains retired unscored after its interrupted
one-shot pass, so there is no out-of-family result in this cycle.

## Exact commands

```sh
git worktree add --detach ../crucible-stage8 69a4ac8
node scripts/materialize_grader.mjs --commit b50d3bc --out ../modelduck-stage8-pin
# junction ../modelduck-stage8-pin/node_modules -> ../modelduck/node_modules
node scripts/run-tests.mjs
npm run pin:verify
node scripts/freeze_split.mjs --check
node scripts/freeze_split_v2.mjs --check
node train/freeze_corpus.mjs --check
node scripts/freeze_v6_code.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-stage8-pin node scripts/freeze_v7_code.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-stage8-pin node scripts/freeze_v8_code.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-stage8-pin node eval/regrade_saved.mjs \
  --tag v7-base-qwen05-v7 --gens runs/gens/v7-base-qwen05-v7.json \
  --score runs/score-v7-base-qwen05-v7.json --pin data/grader.pin7.json
CRUCIBLE_MODELDUCK=../modelduck-stage8-pin node eval/regrade_saved.mjs \
  --tag v7-run8b-v7 --gens runs/gens/v7-run8b-v7.json \
  --score runs/score-v7-run8b-v7.json --pin data/grader.pin7.json
CRUCIBLE_MODELDUCK=../modelduck-stage8-pin node eval/score_gguf_file.mjs \
  --file train-run8b-F16.gguf --split train2 --corpus --tag stage4-repro-run8 --context 4096
```

## Limitations

1. The +5 item gain is not statistically separated from base at n=20.
2. Every flip is in a trained family; the six untrained controls did not move.
3. v7 is spent; no re-decode or reuse.
4. v8 is retired unscored; broad-transfer evidence is still missing.
5. q/sec is environment-sensitive; q/GB and item/check reproduction are stable.
