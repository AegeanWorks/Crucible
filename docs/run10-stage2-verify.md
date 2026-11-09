# Crucible run-10 — STAGE 2 VERIFY

Status: **VERIFIED WITH REVISIONS.** The broad-code plan is sound, but the
probe tool is hardcoded to SmolLM2-135M; the run-8/9 probe shift values are not
valid for the Qwen adapters. Stage 3 must fix the probe base before the run-10
triple can be claimed.

## Read-only checks

| Check | Result |
|---|---|
| `node scripts/run-tests.mjs` | **145/145 pass** |
| `node scripts/verify_grader_pins.mjs` | **15/15 files for pin7/pin8 at b50d3bc** |
| `node scripts/freeze_split_v2.mjs --check` | ok train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | ok 76, sha `c794136f…` |
| `node scripts/freeze_v9_code.mjs --check` | ok 20 items, refs `40dfd574…` |
| `python analysts/payload_audit.py --since 0` | 0 violations |
| run-9 result | base 11/20 vs run9b 9/20; transfer fails |
| run-8/9 adapters | bit-identical (`7735a119…`, `15477b7c…`); train2 43/76, 44/76 |
| `analysts/probe_delta.py` | **hardcoded base `HuggingFaceTB/SmolLM2-135M-Instruct`** |
| `data/probe.manifest.json` | 48 items, model **SmolLM2-135M-Instruct** |

## Checks the goal requires

1. **Held out.** The v10 families (climb-stairs, unique-paths, max-subarray,
   house-robber, coin-change, count-islands, flood-fill, evaluate-rpn,
   kth-smallest, rotate-array) are outside the run-8 skill/retention families,
   the v9 families, suite v17, train2 and the corpus. The freeze audit will
   prove IDs and prompts.
2. **Pinned.** pin7/pin8 verify 15/15. pin10 will be additive (same grader
   files at b50d3bc, new v10 manifest); pin7/pin8/pin9 untouched.
3. **Metric.** `evaluateResponse` jsTests/all-checks; no length reward.
4. **Stranger rerun.** Base sha `ef32fe9d…`; corpus hash; exact CLI; grader
   pin10; seeds 20261116/17.
5. **Budget.** CPU-only, VRAM 0; run-8 measured 3.13-3.2 GB peak and
   3.78-7.73 s/median step on 198 steps/seed; 2 seeds fit the 4 h wall and
   180 min train cap; disk 3 GB; $0 external.
6. **Endpoints sealed.** `analysts/server.mjs` train2 allowlist; v10 IDs are
   outside -> 403 + audit.
7. **Local/external.** Local watchers see derivatives; external reads are
   ModelDuck docs/tests; the payload log is the audit.

## Wrong assumptions found

| # | Assumption | Reality | Correction |
|---|---|---|---|
| 1 | The probe is base-agnostic | `probe_delta.py` hardcodes SmolLM2; `data/probe.manifest.json` is SmolLM2; the run-8/9 adapters are Qwen | **D-R10-1:** add `--base` and build/freeze Qwen probe embeddings; use them for run-10 |
| 2 | The run-8/9 probe shift (0.07102) applies to the Qwen adapter | It cannot with the current tool; it is a SmolLM2-base value | **D-R10-2:** mark the run-8/9 probe claim invalid for Qwen in the run-10 evidence/ADR; the run-9 negative stands on the v9 score |
| 3 | A broad corpus is automatically verified | The new generator must run every completion through the suite | **D-R10-3:** verify every row, freeze the combined manifest/sha before training |
| 4 | The v10 families are distinct | They are proposed, not yet audited | **D-R10-4:** freeze v10 before scoring with the suite/prior/corpus overlap audit |
| 5 | The 0.5B will transfer with a broad corpus | v9 showed no transfer; the ceiling is unknown | The v10 base floor gate (0/20 or 20/20 stops) and the pre-registered bar decide |

## Cheaper alternatives considered

- **Reuse the run-8 corpus** — tested in run-9; it does not transfer. Rejected.
- **More epochs on the same corpus** — more memorization, not a new signal.
- **A stronger student** — Qwen 1.5B is Q4 GGUF only in the cache; not editable
  with the current stack. SmolLM2 is weaker. Deferred.
- **Skip the probe** — the goal requires the triple; the probe base must be
  fixed, not skipped.
- **A new v10 holdout only** — without a new corpus it is another run-9. The
  broad corpus is the change under test.

## Revisions binding Stage 3 (D-R10-1…D-R10-8)

- **D-R10-1:** `analysts/probe_delta.py` takes `--base` (default SmolLM2 for
  history) and uses the embeddings for that base; `analysts/build_probe.py`
  writes a named manifest/embeddings pair. Build the **Qwen 0.5B** probe once
  and freeze its manifest before training.
- **D-R10-2:** The run-8/9 probe shift values are recorded as SmolLM2-base
  values, not Qwen; the run-9 transfer negative does not rely on them.
- **D-R10-3:** The broad corpus (`syn-broad-*`, 20 families x 10) is generated
  deterministically, every completion passes `evaluateResponse`, and the
  combined 396-row corpus is frozen with a sha before training.
- **D-R10-4:** v10 is 20 fresh out-of-family items in ten new families, frozen
  before scoring; pin10 additive; pin7/pin8/pin9 untouched.
- **D-R10-5:** Base v10 official baseline first; 0/20 or 20/20 stops the run.
- **D-R10-6:** Bar +4/20, no check regression, q/GB not lower; two seeds
  20261116/17; one human-gated candidate v10 scoring.
- **D-R10-7:** The run-10 triple uses the Qwen probe, diff and zero-all ablate.
- **D-R10-8:** ModelDuck `npm test` + `tune:gate` are Stage 4 gates.

## Verdict

**VERIFIED WITH REVISIONS.** The broad-code corpus and v10 holdout are the
right next signal test. The probe base fix is mandatory before the run-10
triple; the run-9 negative stands on its v9 score. Stage 3 may implement the
probe fix, the broad corpus, the v10 freeze, the two-seed run and the one v10
scoring.
