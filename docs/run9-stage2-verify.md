# Crucible run-9 — STAGE 2 VERIFY

Status: **VERIFIED WITH REVISIONS.** The Stage 1 plan is sound in its wall,
grader, metric, API and reproducibility, but the cheapest decisive experiment
is not a new broad-code corpus: it is a **reproduction of the run-8 recipe on
the frozen run-8 corpus** judged by a **new out-of-family v9 holdout**. Stage 3
is not authorized until the operator accepts this revision.

## Re-read against both repos

Read-only checks, all green:

| Check | Result |
|---|---|
| `node scripts/run-tests.mjs` | **141/141 pass** |
| `node scripts/verify_grader_pins.mjs` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/freeze_split_v2.mjs --check` | ok train 138 / holdout 57, overlap 0, burned-v1 excluded |
| `node train/freeze_corpus.mjs --check` | ok count 76 sha c794136f... |
| `node scripts/freeze_v7_code.mjs --check` | ok 20 fresh code items refs 703b8303... |
| `node scripts/freeze_v8_code.mjs --check` | ok 14 items refs 2ea95e37... (retired unscored) |
| `python analysts/payload_audit.py --since 0` | audited payload log, **violations=0** |
| `runs/train-run8a.json` | 396 rows, corpus sha `966b2a84`, 1 epoch, 198 steps, median 5.08 s/step, peak RSS 3.13 GB, exact CLI recorded |
| `runs/corpus/run8.combined.json` | 396 rows = 76 code + 200 skill + 120 retention |
| `eval/score_holdout.sh` / `analysts/server.mjs` | human gate present; API train2-only; v9 IDs are outside train2 |
| `benchmarks/suite.mjs:evaluateResponse` | jsTests/all-checks item pass; no length reward |

## Checks the goal requires

1. **Truly held out.** v9 items are fresh in-house code items in the v7
   pattern; a new `freeze_v9_code.mjs` audits IDs and normalized prompts
   against suite v17, train2, the corpus, v3-v8 and WSP5-8. The v7 freeze
   (`703b8303`) proves the pattern. v9 families are chosen outside the run-8
   corpus families (skill: count-initial, factor-count, factor-sum,
   initial-words, rle-decode/encode, sentence-case, suffix; retention: digital,
   caesar, prime, mode).
2. **Pinned.** pin7/pin8 verify 15/15 at `b50d3bc`. `data/grader.pin9.json` is
   additive: same grader files/commit, new v9 item-manifest hash. pin7/pin8 are
   never rewritten. `freeze_v9_code.mjs --check` fails on any item/pin drift.
3. **Metric rewards better code, not longer.** `evaluateResponse` runs jsTests;
   item pass = all checks; check rate is secondary; quality/sec and quality/GB
   are reported from the scorer. No length term exists.
4. **Stranger can rerun from hashes.** Base sha `ef32fe9d...`, revision
   `ea3f2471...`, corpus sha `966b2a84`, exact CLI in `runs/train-run8a.json`,
   lora r16/alpha32/qkvo, fp32, grader pin hash `2bec7ecd...` (pin7), seeds
   20261114/15.
5. **Budget fits.** CPU-only, VRAM 0; run-8 measured 3.13 GB peak RSS and
   5.08 s median step; 198 steps x 2 seeds = 396 steps ~= 34 min median,
   ~145 min at the 22 s worst step; caps 180 min train / 4 h wall, 10 GB RAM,
   3 GB disk, $0 external. Fits.
6. **Endpoints sealed train-only.** `analysts/server.mjs` builds its allowlist
   from `data/train2.manifest.json`; a v9 ID is outside and gets 403 + audit.
   No holdout route exists; holdout scoring is `eval/score_holdout.sh`
   (human) and `eval/score_v9.mjs` (human) only.
7. **Local sees all, external sees derivatives.** The analyst triple reads
   derivative JSON; external reads are ModelDuck docs/tests; the payload log
   audits every external call and reports 0 violations.

## Wrong assumptions found

| # | Stage 1 assumption | Live reality | Correction |
|---|---|---|---|
| 1 | A new broad-code corpus is required for run-9 | The frozen 396-row run-8 corpus and its exact CLI/seeds are recorded; rebuilding the run-8 recipe is cheaper and isolates transfer | **Revise:** run-9 reproduces the run-8 recipe on the frozen corpus; a broad corpus is a later cycle if transfer fails |
| 2 | The run-8 checkpoint can be rescored directly | ADR-055 deleted all candidate checkpoints/GGUFs; only baselines remain | **Revise:** rebuild run8a/b from the recorded corpus/config/seeds |
| 3 | v9 items are ported from ModelDuck suite prompts | v7 proved the pattern is fresh in-house items over the pinned codebases, not suite prompts | **Revise wording:** v9 is 20 fresh in-house items using the pinned suite's checks |
| 4 | The analyst API needs a v9 manifest change | It reads `train2.manifest.json`; v9 is outside that allowlist | **No change:** v9 gets 403 + audit |
| 5 | The v9 base floor is known | It is not; the official base v9 baseline is the first v9 decode | **Gate:** if the base is 0/20 or 20/20, stop before training; the holdout is then spent |
| 6 | `npm test` + `tune:gate` are Stage 2 checks | `tune:gate` re-measures core models and is heavy; run-8 Stage 4 recorded ModelDuck `npm test` 576 pass/1 skip | **Move:** both are Stage 4 external cross-checks, not Stage 2 |

## Cheaper alternatives considered

- **Rescore the existing run-8 checkpoint** — impossible: the candidate
  checkpoints were deleted (ADR-055).
- **Reuse the run-8 corpus and recipe** — chosen; zero corpus build, exact
  recorded hashes and CLI.
- **One seed** — rejected by the variance gate; run-8 used two.
- **10-item v9** — underpowered; the v7 precedent is 20.
- **WSP9 manual weight edit** — cheaper but not a trained checkpoint; the
  charter's method is LoRA/full, and the WSP8 template was behavioral, not
  weights.

## Revisions binding Stage 3 (D-R1…D-R7)

- **D-R1:** Run-9 reproduces the run-8 recipe exactly: corpus
  `runs/corpus/run8.combined.json` (sha `966b2a84`), CLI
  `--train --corpus-file ... --allow-synthetic --epochs 1 --lr 3e-5 --micro 2
  --maxlen 512 --model Qwen/Qwen2.5-Coder-0.5B-Instruct --revision ea3f2471...
  --seed 20261114/20261115 --run train-run9a/9b`. No new corpus.
- **D-R2:** The v9 holdout is 20 fresh out-of-family code items (merge
  intervals, rotate matrix, top-k, balanced brackets, group anagrams, spiral
  order, two-sum, chunk array, merge sorted, binary-search insert), each with
  a reference and three checks; frozen before scoring.
- **D-R3:** Official base v9 baseline first; if it is 0/20 or 20/20, stop and
  record an uninformative floor; do not train on v9.
- **D-R4:** Pre-registered bar: **+4/20 v9 items (20pp), no check-rate
  regression, quality/GB not lower**; two seeds; report per-seed and pooled.
- **D-R5:** pin9 is additive; pin7/pin8 untouched; `freeze_v9_code --check`
  and `pin:verify` must pass before and after.
- **D-R6:** Analyst triple on file: diff vs base, 48-item probe, zero-all
  ablation on train2 (must return base 37/76 exactly).
- **D-R7:** ModelDuck `npm test` + `tune:gate` are Stage 4 gates; the run-8
  `npm test` evidence (576 pass, 1 skip) is the baseline.

## Verdict

The Stage 1 wall, grader, metric, API, budget and reproducibility checks pass.
The revised run-9 is cheaper and sharper: reproduce the run-8 recipe on the
frozen corpus, then test out-of-family transfer on a new v9 holdout. **Stop
here and present for approval; Stage 3 is not started.**
