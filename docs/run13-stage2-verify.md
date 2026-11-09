# Crucible run-13 — STAGE 2 VERIFY

Status: **VERIFIED.** The v13 wall is frozen before any model sees it, the
targeted corpus is built and audited, and the training path is the run-12
validated lr. The base v13 floor is measured first; a 0/20 or 20/20 floor
stops the run.

## Read-only / feasibility checks

| Check | Result |
|---|---|
| `node --test tests/v13_code.test.mjs` | **4/4 pass** |
| `node scripts/freeze_v13_code.mjs --check` | 20 items, refs `0c0fa1d6…`, items `942a2f1d…` |
| `node train/gen_run13_dp.mjs --check` | 80 rows / 476 combined, sha `36a432d1…` / `1ddc1603…` |
| `node scripts/verify_grader_pins.mjs` | pin7/pin8 15/15 at `b50d3bc` |
| `node scripts/freeze_split_v2.mjs --check` | train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | 76 rows, sha `c794136f…` |
| Corpus audit | all 80 references pass the suite; 0 collisions with v13 or suite prompts |
| Student | Qwen 1.5B `2e1fd397…`; F16 GGUF sha `2bdac53a…` |
| Budget | run-12 measured 7.9 GB peak, 4 s/step under load; 476 steps ~45 min/seed |

## Checks the goal requires

1. **Held out.** v13 families (LPS, min-path-sum, target-sum,
   partition-equal-subset, max-product, longest-palindrome,
   count-palindromes, interleaving, perfect-squares, hamming) are outside
   v9-v12, the run-8/9/10 curriculum, the corpus, suite v17, train2, and
   WSP5-8. The freeze audits IDs and prompts.
2. **Pinned.** v13 refs/items frozen before scoring; pin13 additive; pin7-pin12
   untouched; grader at `b50d3bc`.
3. **Metric.** `evaluateResponse` jsTests/all-checks; no length reward.
4. **Stranger rerun.** Base revision/sha, corpus `1ddc1603` (breakdown
   76/120/200/80), trainer config, pin13, seeds 20261120/21.
5. **Budget fits.** Run-12's 1.5B at micro 1 measured 7.9 GB; 476 steps is
   ~20% more than run-12's 396, still under the 4 h / 10 GB caps.
6. **Endpoints sealed.** The analyst API stays train2-only; a v13 ID is
   outside -> 403 + audit.
7. **Local/external.** Local watchers see derivatives; the external gates are
   Stage 4.

## Skill-transfer claim (explicit)

The corpus teaches the DP/string skill on ten families (edit-distance, lcs,
lis, word-break, decode-ways, knapsack, wildcard-match, integer-break,
subarray-sum-k, count-bits). The v13 wall is **ten different families** in the
same skill space. This is same-skill, new-family transfer; it is **not** an
out-of-family claim. The corpus and v13 are disjoint at the ID/prompt level,
and the docs must not overstate the result.

## Wrong assumptions / cheaper alternatives

- **The skill data will transfer** — the hypothesis, not a fact; the floor and
  two seeds bound the outcome.
- **The corpus families overlap v13** — no; the generator audits v13 IDs and
  prompts, and the v13 freeze happened first.
- **The 476-step run is too slow** — ~45 min/seed under load; the run-12
  budget already covers it.
- **lr should change too** — no; lr 1e-5 is the run-12 validated value and the
  corpus is the single variable.
- **The v13 floor will leave headroom** — unknown until the base score; 0/20
  or 20/20 stops.

## Revisions binding Stage 3 (D-R13-1…D-R13-7)

- **D-R13-1:** Student is the same 1.5B `2e1fd397`; base F16 sha `2bdac53a`.
- **D-R13-2:** Only the **corpus** changes: +80 DP/string rows, 476 total;
  lr 1e-5, r16/alpha32/qkvo, micro 1, maxlen 512, 1 epoch, seeds 20261120/21.
- **D-R13-3:** v13 is 20 fresh new-family DP/string/bits items, frozen before
  scoring; pin13 additive.
- **D-R13-4:** Base v13 official baseline first; 0/20 or 20/20 stops.
- **D-R13-5:** Bar +4/20, no check regression, q/GB not lower; two seeds; one
  human-gated candidate v13 score.
- **D-R13-6:** The triple uses the 1.5B probe, diff and zero-all ablation.
- **D-R13-7:** ModelDuck `npm test` and `tune:gate` are Stage 4 gates.

## Verdict

**VERIFIED.** Stage 3 may score the base v13, smoke at lr 1e-5 on the 476-row
corpus, train two seeds, run the triple, and spend one v13 scoring.
