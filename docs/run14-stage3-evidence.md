# Crucible run-14 — STAGE 3 EVIDENCE (residual-skill corpus extension)

## Base and wall

- Base: Qwen2.5-Coder-1.5B-Instruct `2e1fd397`, F16 sha `2bdac53a`.
- v14: 20 new items over ten DP/string families (lcs-substring, delete-op,
  distinct-subseq, frog-jump, count-squares, maximal-rectangle,
  burst-balloons, matrix-chain, scramble-string, regex-match); refs
  `3ffc5fba60b0c290`, items `05bb2d632e94588b`; pin14 `69e306ea` (same
  grader at `b50d3bc`; pin7-pin13 untouched).
- Base v14: **7/20 (35%)**, checks 34/60 (56.7%), q/s 2.153, q/GB 12.15,
  median 16.26 tok/s, mem 2.881 GB. Only seven items pass; the hard DP
  families are open.
- Corpus: the run-13 combined corpus plus **80 residual-skill rows**
  (target-sum, perfect-squares, lps, ways-to-target, least-squares,
  count-palindromes, interleaving, coin-change-ways, maximal-square,
  min-cost-climb), audited against v14; combined 556 rows, sha `97a706de`
  (76/120/200/80/80).

## Training (only the corpus changed; lr 1e-5 held)

| run | seed | steps | loss | fixed | moved | adapter | peak RSS | median |
|---|---|---|---|---|---|---|---|---|
| train-run14a | 20261122 | 556 | 0.4477 -> 0.1657 | 0.0483 -> 0.2257 | false | `2a249bf2…` | 8.15 GB | 3.46 s |
| train-run14b | 20261123 | 556 | 0.0705 -> 0.1618 | 0.0483 -> 0.1611 | false | `6f418efd…` | 7.83 GB | 3.40 s |

## Selection (train2, 76 items)

| arm | items | check | q/GB |
|---|---|---|---|
| base 1.5B | 58/76 | 82.5% | 26.48 |
| run14a | 60/76 | 85.8% | 27.39 |
| **run14b (selected)** | **61/76** | **85.4%** | **27.87** |

**Zero-all** on run14b: **58/76, 82.5%, 26.48** = base exactly. The 1.5B
probe shift is **0.01897 mean / 0.03041 max** (run-13: 0.0133).

## v14 decision (one human-gated score)

| arm | items | check | q/s | q/GB |
|---|---|---|---|---|
| base 1.5B | **7/20 (35%)** | 34/60 (56.7%) | 2.153 | 12.15 |
| run14b | **3/20 (15%)** | 28/60 (46.7%) | 0.828 | 5.21 |

Flips vs base: **1 gain** (`lcs-substring`) and **5 losses**
(`longest-common-substring`, `delete-operation`, `distinct-subsequences`,
`count-distinct`, `maximal-rectangle`). The candidate keeps `scramble-string`
and `regex-match` but loses nearly everything else. Net **-4**.

- **+4/20 item bar: FAIL** (-4).
- **No check-rate regression: FAIL** (-10.0pp).
- **q/GB not lower: FAIL** (5.21 vs 12.15).
- **q/s not lower: FAIL** (0.828 vs 2.153).

Regrades: 20/20 at 100% agreement for both arms; two v14 audit lines.

## Interpretation

This is a **clean negative**. The extended residual corpus **overfit the
near-neighbour skills** and regressed them: the losses include
`longest-common-substring`, `delete-operation`, `distinct-subsequences`
(the corpus lcs/interleaving neighbours) and `maximal-rectangle` (the corpus
maximal-square neighbour), while the hard new families (frog-jump,
burst-balloons, matrix-chain) never moved. The run-13 476-row corpus remains
the best configuration; adding more residual data was harmful. The
"more residual data" hypothesis is closed. The next cycle should return to
the run-13 corpus and target q/s, or change the corpus composition (avoid
near-neighbour overfit), not widen it.
