# Crucible run-16 — STAGE 2: the bar, frozen before any candidate

Status: **pre-registered after the wall was measured and before any candidate is
trained.** This is the Stage 3 companion the plan points to (ADR-107).

## Base arms on the frozen v16 wall (both human-gated, one pass per tag)

| arm | items | checks | median tok/s | notes |
|---|---|---|---|---|
| base F16 | **9/20** | **38/61 (62.3%)** | 5.88 | `--force-load` (host memory guard); recorded as `forcedLoad: true` |
| base Q8_0 | 9/20 | 37/61 (60.7%) | 25.01 | normal load |
| probe 0.5B (spread only) | 5/20 | 20/61 (32.8%) | 29.48 | distinct model, used only to measure the surface |

The two base arms differ on exactly one check (`summary-ranges` 1/3 → 0/3), which
is the quantization-invariance property already established in ADR-069: same
weights, same container family, same item outcomes.

## Measured surface (base F16 vs the distinct 0.5B probe)

`wall_structure` reports **10 of 20 items movable** — 2 ceiling, 8 floor,
**10 usable (50%)**. Compare v15: 10 ceiling, 6 floor, 4 usable (20%).

Usable: `column-title`, `column-title-wide`, `count-and-say`, `count-smaller-dup`,
`first-missing`, `first-missing-small`, `min-window-tight`, `multiply`,
`multiply-wide`, `transpose-square`.

## Pre-registered bar for a candidate

A candidate is **adopted** only if all of the following hold on v16, scored once
per tag and regrade-verified:

| criterion | threshold | why this number |
|---|---|---|
| **items vs base F16** | **>= 13/20 (+4)** | +4 is 40% of the 10-item movable surface — under the plan's "at most half" rule, and reachable without a full sweep |
| checks | >= **38/61** | no check regression against base F16 |
| Q8 arm vs F16 arm | **outcome-identical** | the ADR-069 invariance property must survive training |
| speed | not lower, **two repeats** | tok/s has ~18% run-to-run spread (ADR-091), so a single pass is not evidence |

Adoption means the candidate replaces base Q8_0 as the serving file. A candidate
that clears the item bar but regresses checks is reported as a **tradeoff**, not a
win.

## What is explicitly excluded

- The 0.5B probe is **not** a comparison arm for a candidate; it exists only to
  make the surface non-zero (ADR-106).
- The 8 floor items are genuine gaps shared by both models; they belong in the
  wall but cannot contribute to the bar.
- No re-scoring, no retuning, and no item edits: `check16` must pass unchanged
  before and after every candidate pass.

## Next stage

Corpus rows targeting the floor and usable families, built to the v16 rules
(no degenerate rows, zero surviving mutants), then two seeds, then off-corpus
selection on comprehension+recall against the measured 38/62 baseline, then the
candidate passes under the bar above.
