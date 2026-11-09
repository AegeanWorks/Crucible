# Crucible run-12 — STAGE 3 EVIDENCE (method change: lr 1e-5)

## Base and wall

- Base: Qwen2.5-Coder-1.5B-Instruct, HF `2e1fd397`, F16 GGUF sha `2bdac53a`.
- v12: 20 new out-of-family DP/string/bits items over ten new families
  (edit-distance, lcs, lis, word-break, decode-ways, knapsack, wildcard-match,
  integer-break, subarray-sum-k, count-bits); refs `9bae5f5d47fb4415`, items
  `61964c73140e46a3`; pin12 `1ddd8a97` (same grader at `b50d3bc`; pin7-pin11
  untouched).
- Base v12: **13/20 (65%)**, checks 46/60 (76.7%), q/s 5.637, q/GB 22.56,
  median 11.53 tok/s, mem 2.881 GB. Failures: edit-distance, decodings,
  knapsack, max-knapsack, glob-match, break-product, count-bits. Floor gate
  passes (7 failures of headroom).

## Training (only change: lr 3e-5 -> 1e-5)

| run | seed | steps | loss | fixed | moved | adapter | peak RSS | median |
|---|---|---|---|---|---|---|---|---|
| train-run12a | 20261118 | 396 | 0.7339 -> 0.3307 | 0.0483 -> 0.1240 | false | `e72f3d53…` | 7.97 GB | 4.02 s |
| train-run12b | 20261119 | 396 | 0.7015 -> 0.2945 | 0.0483 -> 0.1437 | false | `ec390fdd…` | 7.91 GB | 4.39 s |

The 6-step smoke at lr 1e-5 moved (0.7339 -> 0.4498), so the rate is live but
gentler: run-11's last loss was 0.0009-0.0229; this is ~0.29-0.33.

## Selection (train2, 76 items)

| arm | items | check | q/GB |
|---|---|---|---|
| base 1.5B | 58/76 | 82.5% | 26.48 |
| run12a | 62/76 | 85.4% | 28.32 |
| **run12b (selected)** | **62/76** | **86.2%** | **28.32** |

The gentler rate keeps the full train2 gain (+4 items, +3.7pp checks, +6.9%
q/GB). **Zero-all** on run12b: **58/76, 82.5%, 26.48** = base exactly. The
1.5B probe shift is **0.00848 mean / 0.01299 max** (run-11: 0.0217/0.04205;
run-10: 0.07207).

## v12 decision (one human-gated score)

| arm | items | check | q/s | q/GB |
|---|---|---|---|---|
| base 1.5B | **13/20 (65%)** | 46/60 (76.7%) | 5.637 | 22.56 |
| run12b | **14/20 (70%)** | 47/60 (78.3%) | 4.094 | 24.30 |

Flips vs base: **2 gains** (`edit-distance`, `count-bits`) and **1 loss**
(`bit-counts`); net **+1**.

- **+4/20 item bar: FAIL** (+1).
- **No check-rate regression: PASS** (78.3% vs 76.7%, +1.6pp).
- **q/GB not lower: PASS** (24.30 vs 22.56, +7.7%).
- q/s is lower (4.094 vs 5.637), so no quality/sec claim.

Regrades: 20/20 at 100% agreement for both arms; two v12 audit lines.

## Interpretation

This is the **first non-negative held-out movement** across run-9/10/11/12:
the gentler update keeps the train2 gain, shrinks the probe shift 2.5x, and
turns the v11-style regression (net -2) into net +1 with the check and q/GB
guards both passing. The pre-registered +4 bar is still missed, and quality/s
is down, so this is a **directional positive, not a win**. The method axis is
validated: drift, not capacity or corpus breadth, is what blocks transfer.
The next cycle can push the same axis (lr 5e-6 or 0.5 epoch) on a new v13
wall.
