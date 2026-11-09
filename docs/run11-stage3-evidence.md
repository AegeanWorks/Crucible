# Crucible run-11 — STAGE 3 EVIDENCE (stronger student)

## Base and wall

- Base: **Qwen2.5-Coder-1.5B-Instruct**, HF revision
  `2e1fd397ee46e1388853d2af2c993145b0f1098a`; F16 GGUF 3,093,669,120 bytes,
  sha `2bdac53ab9a341dca8832a45580128553a0bcb7f3def2563adb15c94efc2b0e6`.
- v11: 20 new out-of-family items in ten families (max-profit, gas-station,
  jump-game, set-matrix-zeroes, word-search, number-of-provinces,
  course-schedule, product-except-self, move-zeroes, majority-element);
  refs `1618fbd2d8ba3c8a`, items `4f21fff72d26feb7`; pin11 `b451c7a3`
  (`crucible-grader-v11`, same grader files at `b50d3bc`; pin7-pin10 untouched).
- Corpus: the verified run-10 combined corpus, 396 rows, raw `0b90c5e5`,
  trainer `5413d466`; micro 1 gives 396 steps/seed.
- Base v11: **16/20 (80%)**, checks 50/60 (83.3%), q/s 5.831, q/GB 27.77,
  median 13.72 tok/s, mem 2.881 GB. Failures: gas-station, station-start,
  finish-courses, majority-value. Floor gate passes (not 0/20 or 20/20).

## Training (LoRA r16/alpha32/qkvo, fp32, micro 1, maxlen 512, lr 3e-5, 1 epoch)

| run | seed | steps | loss | fixed | moved | adapter | peak RSS | median |
|---|---|---|---|---|---|---|---|---|
| train-run11a | 20261118 | 396 | 0.7339 -> 0.0229 | 0.0483 -> 0.0207 | true | `4df41687…` | 8.14 GB | 3.22 s |
| train-run11b | 20261119 | 396 | 0.7015 -> 0.0009 | 0.0483 -> 0.0571 | false | `ad96ccb6…` | 8.17 GB | 2.95 s |

Both stay under the 10 GB RAM cap and round-trip true.

## Selection (train2, 76 items)

| arm | items | check | q/GB |
|---|---|---|---|
| base 1.5B | 58/76 | 82.5% | 26.48 |
| run11a | 59/76 | 86.9% | 26.94 |
| **run11b (selected)** | **62/76** | **88.1%** | **28.32** |

Selected run11b: +4 items, +5.6pp checks, +6.9% q/GB over its base.

**Zero-all ablation** on run11b: **58/76, 82.5%, 26.48** — exactly the base.
The train2 gain is adapter-caused, not merge/dtype.

**Analyst probe (1.5B):** 48 embeddings sha `7e2e85e77ad49539`; mean cosine
shift **0.0217**, max **0.04205** (smaller than the 0.5B's 0.07207, nonzero).

## v11 decision (one human-gated score)

| arm | items | check | q/s | q/GB |
|---|---|---|---|---|
| base 1.5B | **16/20 (80%)** | 50/60 (83.3%) | 5.831 | 27.77 |
| run11b | **14/20 (70%)** | 47/60 (78.3%) | 4.149 | 24.30 |

Flips vs base: **1 gain** (`majority-value`) and **3 losses** (`jump-reach`,
`set-zeroes`, `course-schedule`). net **-2**.

The pre-registered +4/20 bar (needed 20/20), the no-check-regression guard,
and the q/GB guard **all fail**. Regrade: 20/20 at 100% agreement for both
arms; two v11 audit lines.

## Interpretation

The 1.5B's train2 movement (+4 items, +6.9% q/GB) again does not transfer.
The losses are families the base already solved, and the single gain is one
coin-flip family. Capacity is not the limit: two students and two corpora now
fail the same way. The remaining variable is the method (LoRA on this corpus
at lr 3e-5 for one epoch), not the student or corpus breadth. v11 is spent;
pin11 is additive; no re-score.
