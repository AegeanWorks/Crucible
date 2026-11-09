# Crucible run-13 — STAGE 3 EVIDENCE (targeted DP/string skill corpus)

## Base and wall

- Base: Qwen2.5-Coder-1.5B-Instruct `2e1fd397`, F16 sha `2bdac53a`.
- v13: 20 new-family DP/string/bits items (LPS, min-path-sum, target-sum,
  partition-equal-subset, max-product, longest-palindrome,
  count-palindromes, interleaving, perfect-squares, hamming); refs
  `0c0fa1d64a7f363a`, items `942a2f1dc907cc45`; pin13 `ac421c3d` (same
  grader at `b50d3bc`; pin7-pin12 untouched).
- Base v13: **13/20 (65%)**, checks 44/60 (73.3%), q/s 4.939, q/GB 22.56,
  median 13.16 tok/s, mem 2.881 GB. Failures: lps-length,
  palindromic-subsequence, ways-to-target, count-palindromes,
  palindromic-substrings, interleaving-string, least-squares.
- Corpus: the 396-row run-10 combined corpus plus **80 targeted DP/string
  rows** (10 families x 8 variants), audited against v13 and the suite;
  combined 476 rows, sha `1ddc1603` (breakdown 76 code / 120 retention / 200
  broad / 80 DP).

## Training (only the corpus changed; lr 1e-5 held)

| run | seed | steps | loss | fixed | moved | adapter | peak RSS | median |
|---|---|---|---|---|---|---|---|---|
| train-run13a | 20261120 | 476 | 0.4425 -> 0.0932 | 0.0483 -> 0.1524 | false | `c753b250…` | 8.02 GB | 4.39 s |
| train-run13b | 20261121 | 476 | 0.4068 -> 0.0705 | 0.0483 -> 0.1304 | false | `b92f74cd…` | 7.96 GB | 3.05 s |

The 6-step smoke's batch loss was noisy (0.4425 -> 1.0071) because the first
rows are real code; the full 476-step runs fall to 0.07-0.09.

## Selection (train2, 76 items)

| arm | items | check | q/GB |
|---|---|---|---|
| base 1.5B | 58/76 | 82.5% | 26.48 |
| run13a | 61/76 | 85.4% | 27.87 |
| **run13b (selected)** | **62/76** | **86.9%** | **28.32** |

The targeted corpus keeps the full train2 gain (+4 items). **Zero-all** on
run13b: **58/76, 82.5%, 26.48** = base exactly. The 1.5B probe shift is
**0.01331 mean / 0.02022 max** (run-12: 0.0085; run-11: 0.0217).

## v13 decision (one human-gated score)

| arm | items | check | q/s | q/GB |
|---|---|---|---|---|
| base 1.5B | **13/20 (65%)** | 44/60 (73.3%) | 4.939 | 22.56 |
| run13b | **14/20 (70%)** | 50/60 (83.3%) | 3.870 | 24.30 |

Flips vs base: **3 gains** (`count-palindromes`, `palindromic-substrings`,
`interleaving-string`) and **2 losses** (`target-sum`, `perfect-squares`);
net **+1**.

- **+4/20 item bar: FAIL** (+1).
- **No check-rate regression: PASS** (83.3% vs 73.3%, **+10.0pp**).
- **q/GB not lower: PASS** (24.30 vs 22.56, +7.7%).
- q/s is lower (3.870 vs 4.939), so no quality/sec claim.

Regrades: 20/20 at 100% agreement for both arms; two v13 audit lines.

## Interpretation

The targeted skill corpus is the right lever but not yet sufficient. It fixed
three of the seven base failures — both palindromic families and the
two-string interleaving DP — the largest check-rate gain in the project
(+10pp), and it held the full train2 gain. It also cost two base skills
(`target-sum`, `perfect-squares`), so the net item movement is +1, not +4, and
quality/s is still down. The next cycle should add the regressed families to
the targeted corpus, widen the DP/string rows, and address the q/s gap
(shorten completions or add a stop-shaped training signal).
