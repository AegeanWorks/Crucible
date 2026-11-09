# Crucible run-13 — STAGE 1 PLAN (data-driven DP/string skill corpus)

Status: **plan.** The run-9→12 data now localizes the remaining gap.

## What the data says

- Run-12 (lr 1e-5, same 1.5B and corpus) is the first non-negative held-out
  movement: v12 14/20 vs base 13/20, 2 gains / 1 loss, check and q/GB guards
  pass. The probe shift fell 2.5x (0.0085 vs 0.0217), so drift is controlled.
- The v12 gains were `edit-distance` and `count-bits`; the failures were
  `decodings`, `knapsack`, `max-knapsack`, `glob-match`, `break-product`,
  `bit-counts` — all DP/string skills.
- The 396-row corpus is 76 real code + 120 retention + 200 broad rows whose
  families are array-sum/max/min/average/unique, flatten, chunk, zip,
  intersection, difference, reverse-string, count-vowels, palindrome,
  capitalize, word-count, object-keys/values/merge, gcd, factorial. **It has
  no DP/string algorithm family at all.**
- Train2 stays +4 (62/76 vs 58/76) across both lr settings, so the in-house
  gain is not the bottleneck. The bottleneck is that the held-out skill was
  never taught.

## Hypothesis

Add a **targeted DP/string skill corpus** (10 families x 8 variants = 80 rows)
to the verified 396-row corpus, keep lr at the validated 1e-5, and test on
**ten new DP/string families**. The prediction: the taught skill transfers to
new families, raising v13 above +4/20, where the broad-only corpus moved +1.

## Claim discipline

This is **skill transfer, not exact-family transfer**. The corpus families
(edit-distance, lcs, lis, word-break, decode-ways, knapsack, wildcard-match,
integer-break, subarray-sum-k, count-bits) are disjoint from the v13 wall
families (longest-palindromic-subsequence, minimum-path-sum, target-sum,
partition-equal-subset, maximum-product-subarray,
longest-palindromic-substring, count-palindromic-substrings,
interleaving-string, perfect-squares, hamming-distance). The v13 wall is frozen
before scoring; the corpus is checked against the v13 IDs and prompts. The
docs will say "same-skill, new-family transfer"; no out-of-family claim.

## What changes and what does not

| Axis | Run-12 | Run-13 |
|---|---|---|
| student | Qwen 1.5B `2e1fd397` | same |
| corpus | 396 rows / 76+120+200 | **476 rows / +80 DP-string** |
| **corpus** | broad simple skills | **+ targeted DP/string** |
| lr | 1e-5 | same (validated) |
| LoRA | r16/alpha32/qkvo | same |
| epochs/steps | 1 / 396 | 1 / **476** |
| micro/maxlen | 1 / 512 | same |
| seeds | 20261118/19 | **20261120/21** |
| wall | v12 (spent) | **v13, new** |

Only the corpus changes; the lr stays at the run-12 winning value.

## v13 wall

20 fresh items over ten new DP/string/bits families, frozen before scoring:
`data/v13-code.manifest.json`, `data/grader.pin13.json` (additive; pin7-pin12
untouched; same grader at `b50d3bc`).

Pre-registered bar: **+4/20 v13, no check-rate regression, q/GB not lower**,
two seeds. If the base v13 floor is 0/20 or 20/20, stop.

## Protocol (Stage 3 order)

1. Freeze v13 first; then generate the 80-row DP corpus and the combined 476,
   verifying every reference with the suite and auditing against v13.
2. Base v13 official baseline (1.5B F16, sha `2bdac53a`); floor gate.
3. A 6-step lr-1e-5 smoke on the 476-row corpus; the loss must move.
4. Two full seeds; select on train2 (76 items) against the 1.5B base 58/76.
5. Zero-all ablation and the 1.5B probe delta.
6. Re-merge/convert the selected adapter, then **one** human-gated v13 score.
7. No re-score, no retune, no fixes during checking.

## Budget

1.5B fp32 + LoRA, micro 1, 476 steps/seed: ~8 GB peak (run-12), ~4 s/step under
load, ~45 min/seed; 2 seeds ~1.5 h; cap 4 h wall / 180 min train, 10 GB RAM,
4 GB disk, $0 external.

## Files (Stage 3)

`eval/v13-code-items.mjs`, `scripts/freeze_v13_code.mjs`,
`eval/score_v13.mjs`, `tests/v13_code.test.mjs`, `eval/regrade_saved.mjs`
(v13 branch), `train/gen_run13_dp.mjs`, package scripts,
`data/v13-code.manifest.json`, `data/grader.pin13.json`,
`data/run13-corpus.manifest.json`, `docs/run13-stage3-evidence.md` /
`docs/run13-stage4-check.md`, ADR-066.

## Risks and mitigations

- **Synthetic skill data does not transfer:** the most likely failure; the
  base floor and the two seeds bound it, and the result is still informative.
- **Contamination:** the corpus generator audits IDs/prompts against v13, the
  suite, train2, and prior walls; the v13 freeze happens first.
- **Floor near 20/20:** the floor gate stops an uninformative base.
- **Train2 regression:** a seed below the 58/76 base is not a candidate.
- **One-variable discipline:** no lr, rank, student, or decoding change.
