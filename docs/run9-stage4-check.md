# Crucible run-9 — STAGE 4 CHECK

Status: **PASS for audit integrity; FAIL for the pre-registered transfer
goal.** The run reproduces, the wall and grader held, and the selected
checkpoint loses on the locked out-of-family v9 holdout.

## Fresh-checkout setup

- Worktree `projects/crucible-run9-stage4` at `6b1b028`, clean before the
  check; removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (v9 base/candidate scores,
  gens, regrades, training reports, zero-all score, payload log).
- Grader reused the exact LF-materialized `b50d3bc` tree at
  `projects/modelduck-pin-b50d3bc-lf`.

## Gates

| Check | Result |
|---|---|
| `node scripts/run-tests.mjs` | **145/145 pass** (worktree fail 0) |
| `freeze_v9_code.mjs --check` | ok 20 items, refs `40dfd574…`, items `a88210ef…` |
| `freeze_split_v2.mjs --check` | ok train 138 / holdout 57, overlap 0 |
| `train/freeze_corpus.mjs --check` | ok 76, sha `c794136f…` |
| `verify_grader_pins.mjs` | **15/15 files for pin7 and pin8 at b50d3bc** |
| v9 regrade base-v9 | **11/20, 45/60 checks, 20/20 agreement** |
| v9 regrade run9b-v9 | **9/20, 41/60 checks, 20/20 agreement** |
| ModelDuck `npm test` at b50d3bc | **576 pass, 1 skip, 0 fail** |
| ModelDuck `npm run tune:gate` | **exit 0** |
| v9 audit lines | **exactly 2**: base-v9 (11/20) and run9b-v9 (9/20) |
| payload audit | none yet / **0 violations** |

## Result

| Arm | v9 items | Checks | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base F16 | 11/20 (55%) | 45/60 (75.0%) | 3.614 | 59.40 |
| run9b (selected) | **9/20 (45%)** | 41/60 (68.3%) | 2.573 | 48.60 |

- 3 gains (`merge-intervals`, `largest-k`, `insert-index`) and 5 losses
  (`group-anagrams`, `anagram-groups`, `spiral-walk`, `chunk-by`,
  `merge-sorted`). Net **-2 items**, check **-4**, q/sec **-28.8%**, q/GB
  **-18.2%**.
- The pre-registered bar (+4/20, no check regression, q/GB not lower) fails on
  all three.

## Seal and grader audit

- The only v9 accesses are the two official scorer entries in
  `runs/v9_audit.jsonl`; no exploratory v9 decode exists.
- The training corpus is the frozen run-8 corpus (`966b2a84`, 76 code + 200
  skill + 120 retention); no v9 ID or prompt is in it, in train2, the corpus,
  v3-v8, or WSP5-8 (`freeze_v9_code` overlap audit).
- Both saved-text regrades reproduce the recorded 11/20 and 9/20 exactly under
  pin9 (`93e6e224…`), which reuses the pin7 grader files at `b50d3bc`.
- The base model is unchanged (sha `ef32fe9d…`); its own train2 sanity is
  37/76 and its v9 baseline is 11/20. No catastrophic forgetting applies to the
  base; the candidate's v9 loss is the curriculum result.

## Analysis triple

- **Diff:** the run9b per-layer deltas are the run-8b adapter (bit-identical
  sha `15477b7c…`); the train2 movement is real and adapter-caused.
- **Probe:** run-8b's frozen-probe shift is 0.07102 (the adapter is
  bit-identical; the value travels with the weights).
- **Ablate:** zero-all on train2 is **37/76, 169/268 checks, exactly base**.

Interpretation: train2 movement plus a probe change but a **negative**
out-of-family result. The movement is steering/memorization inside the trained
families, not transferable coding skill. This confirms the run-8 significance
audit and closes the transfer question for this curriculum.

## Variance

- Two seeds on train2: run9a 43/76 (check 69.0%, q/GB 61.12), run9b 44/76
  (check 66.0%, q/GB 62.53). Both adapters are bit-identical to run-8a/b.
- The v9 result is the selected checkpoint only (one human-gated pass, as
  pre-registered); run9a-v9 was not scored. q/sec is environment-sensitive;
  q/GB and item/check reproduction are stable.

## Verdict

The run is auditable and reproducible, and the transfer claim fails. The run-8
win is family-bound; no broad coding claim is made. The next cycle must change
the learning signal (the deferred broad-code corpus) or the student, not just
the evaluation. WSP-9/run-9 v9 is spent and locked.

## Exact commands

```sh
git worktree add --detach ../crucible-run9-stage4 6b1b028
# copy .sealed/ and runs/ into the worktree
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/run-tests.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/freeze_v9_code.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/verify_grader_pins.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node eval/regrade_saved.mjs \
  --tag base-v9 --gens runs/gens/v9-base-v9.json --score runs/score-v9-base-v9.json --pin data/grader.pin9.json
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node eval/regrade_saved.mjs \
  --tag run9b-v9 --gens runs/gens/v9-run9b-v9.json --score runs/score-v9-run9b-v9.json --pin data/grader.pin9.json
python analysts/payload_audit.py --since 0
```
