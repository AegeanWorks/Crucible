# Crucible run-14 — STAGE 1 PLAN (residual-skill corpus extension)

Status: **plan.** Run-13 localized the remaining gap precisely.

## What the data says

- Run-13 added 80 targeted DP/string rows to the 396-row corpus and scored
  **14/20 vs base 13/20** on v13, checks **50/60 vs 44/60 (+10.0pp)**, q/GB
  **24.30 vs 22.56 (+7.7%)**, but q/s **3.870 vs 4.939**.
- It fixed three base failures (`count-palindromes`, `palindromic-substrings`,
  `interleaving-string`) and **regressed two base skills** (`target-sum`,
  `perfect-squares`). The candidate still fails `lps-length`,
  `palindromic-subsequence`, `ways-to-target`, `least-squares`.
- Train2 is stable at 62/76 and the zero-all returns base exactly, so the
  movement is adapter-caused. The corpus extension is the lever; the next
  corpus must cover the regressed and residual families, not just the ones
  already sampled.
- q/s is now the explicit barrier for the "quality/sec" half of the goal.

## Hypothesis

Extend the targeted corpus with the **regressed and residual families**
(target-sum, perfect-squares, lps, ways-to-target, least-squares,
count-palindromes, interleaving) plus three near-neighbour DP families
(coin-change-ways, maximal-square, min-cost-climb). The corpus grows from 476
to **556 rows**. On a new v14 wall over ten different DP/string families, the
taught skills should lift the item count toward +4 without losing the check
gain, and the concise reference completions should keep q/s from falling
further.

## What changes and what does not

| Axis | Run-13 | Run-14 |
|---|---|---|
| student | Qwen 1.5B `2e1fd397` | same |
| corpus | 476 rows | **556 rows (+80 residual-skill)** |
| **corpus** | DP/string skill | **+ residual/regressed families** |
| lr | 1e-5 | same |
| LoRA | r16/alpha32/qkvo | same |
| epochs/steps | 1 / 476 | 1 / **556** |
| micro/maxlen | 1 / 512 | same |
| seeds | 20261120/21 | **20261122/23** |
| wall | v13 (spent) | **v14, new** |

Only the corpus changes; the run-13 validated optimization is held fixed.

## v14 wall

20 items over ten new DP/string families (two variants each) not used by
v9-v13 or the corpus: longest-common-substring, delete-operation,
distinct-subsequences, frog-jump, count-squares, maximal-rectangle,
burst-balloons, matrix-chain, scramble-string, regular-expression-match.
Frozen first: `data/v14-code.manifest.json`, `data/grader.pin14.json`
(additive; pin7-pin13 untouched; same grader at `b50d3bc`).

Pre-registered bar: **+4/20 v14, no check-rate regression, q/GB not lower,
and q/s not lower** (the quality/sec half of the goal is finally a guard).
Two seeds. If the base v14 floor is 0/20 or 20/20, stop.

## Protocol (Stage 3 order)

1. Freeze v14 first; generate the 80 residual-skill rows and the 556-row
   corpus; verify every reference and audit against v14.
2. Base v14 official baseline (1.5B F16, sha `2bdac53a`); floor gate.
3. A 6-step lr-1e-5 smoke on the 556-row corpus; the full-run loss curve is
   the real check (run-13's smoke was noisy).
4. Two full seeds; select on train2 (76) against the 1.5B base 58/76.
5. Zero-all ablation and the 1.5B probe delta.
6. Re-merge/convert the selected adapter, then **one** human-gated v14 score.
7. No re-score, no retune, no fixes during checking.

## Budget

1.5B fp32 + LoRA, micro 1, 556 steps/seed: ~8 GB peak, ~4 s/step under load,
~50 min/seed; 2 seeds ~1.7 h; cap 4 h wall / 180 min train, 10 GB RAM,
4 GB disk, $0 external.

## Files (Stage 3)

`eval/v14-code-items.mjs`, `scripts/freeze_v14_code.mjs`,
`eval/score_v14.mjs`, `tests/v14_code.test.mjs`, `eval/regrade_saved.mjs`
(v14 branch), `train/gen_run14_dp2.mjs`, package scripts,
`data/v14-code.manifest.json`, `data/grader.pin14.json`,
`data/run14-corpus.manifest.json`, `docs/run14-stage3-evidence.md` /
`docs/run14-stage4-check.md`, ADR-067.

## Risks and mitigations

- **Skill trading:** the run-13 regressions show that more data can still cost
  a base skill; the extended corpus includes both sides and the check guard
  catches it.
- **q/s:** the DP code is long; the concise references and the code-only
  prompt are the mitigation; the q/s guard will honestly fail if it does not
  hold.
- **Floor:** the v14 families include hard DP; a 0/20 or 20/20 floor stops.
- **Contamination:** the generator audits v14 IDs/prompts; the v14 freeze
  happens first.
- **One-variable discipline:** no lr, rank, student, or decoding change.
