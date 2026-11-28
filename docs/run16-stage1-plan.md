# Crucible run-16 — STAGE 1 PLAN (a wall that can discriminate)

Status: **pre-registered before any item is written or scored.** Nothing exists
yet: no v16 items, no v16 pin, no run-16 training. This document fixes the design
rules and the bar *before* either, which is the failure run-15 exposed (ADR-095,
ADR-099).

## Why this cycle exists

Run-15 was a clean negative that taught more about the instrument than the model
(ADR-088, ADR-095, ADR-096, ADR-097, ADR-098, ADR-099). Four defects made the
experiment unable to answer its own question:

| defect | measurement | ADR |
|---|---|---|
| bar unreachable | only **4 of 20** items ever moved; +4 needed a full sweep | 095 |
| selection on training data | **76/76** train2 `code` IDs are corpus rows | 088 |
| free checks | **18/60** checks (30%) pass for a constant; 4 items had none discriminating | 099 |
| unenforced constraint | prompts say "code only"; **0/20** items inspect format | 097 |

Run-16 must not repeat any of them. The wall is the experiment, so the wall is
what changes first; the corpus changes second; the bar is sized to the measured
surface rather than to the item count.

## Wall v16 — construction rules

These are acceptance criteria enforced by `npm run audit:wall`, not suggestions.

1. **No free checks.** No case's `expect` may equal `true`, `false`, `0`, `[]`,
   `""`, `null`, or `undefined`, because a constant implementation banks such a
   case. Practically: **no boolean-returning items** — every item returns a
   non-constant value (a non-empty string, a non-empty array, or a non-zero
   number). Boolean items were the source of every 30% free check in v15.
2. **Mixed directions within an item.** Each item carries at least one case where
   a naive implementation fails and one where it succeeds, so neither
   `return <first>` nor a half-solution clears it.
3. **Last-index discrimination.** Every grid or scan item has at least one case
   whose only discriminating element sits at the final index (ADR-081 closed the
   gap where an off-by-one on the last iteration passed).
4. **One item enforces the stated output constraint.** Every prompt says "Reply
   with code only", so at least one item must carry a `regex` check on the reply
   shape (ADR-097). This also means the discrimination audit must handle mixed
   check types; a `regex` check counts as discriminating by construction.
5. **No family reuse.** Ten new families, none used by v3-v15 (~234 families
   already taken) or by any corpus row. The freeze audit enforces zero ID and
   prompt overlap.

### The ten families (two variants each, 20 items)

Chosen because each returns a non-constant value and none collides with prior
walls or corpora:

| # | family | returns |
|---|---|---|
| 1 | zigzag conversion | string |
| 2 | string multiplication | string |
| 3 | Excel column title | string |
| 4 | summary ranges | array of strings |
| 5 | counts of smaller elements to the right | array of numbers |
| 6 | diagonal sort | matrix |
| 7 | minimum window substring | string |
| 8 | matrix transpose | matrix |
| 9 | count and say | string |
| 10 | first missing positive | number |

## Selection split — off-corpus, already measured

The pre-registered rule becomes: **select on `comprehension` + `recall`
(62 IDs, 0% corpus contamination)**, never on `train2` `code`. Baseline measured
on the serving file: **38/62 (61.3%)**, 24 items of headroom — a discriminating
selection signal, not a saturated one (ADR-089).

`node scripts/audit_selection_split.mjs` must report a clean task set before any
training starts; it is a preflight gate.

## Corpus target

Run-15 showed the training axis reliably transfers *format* and not *capability*
(ADR-096). The corpus for run-16 therefore changes composition toward the
capabilities that no model in this project has ever handled, at case granularity:

- path canonicalisation (`/a/./b/../../c/`, root, trailing slash)
- grid traversal with string cells (`"1"` vs numeric `1`)
- validity checking that must not treat `.` as a value
- unsorted-input assumptions (adjacent-only consecutive runs)
- in-place operations whose contract says "returns"

Rules: every new row must pass `--degenerate-only` with zero rows and the full
mutation run with zero survivors (ADR-082), and the canonical identity must be
recorded before freezing.

> **Correction (ADR-106, recorded before the bar was written):** step 4 as
> originally written is insufficient. F16 and Q8_0 are the same weights, so they
> agree on all 20 items and the measured surface is zero (9 ceiling, 11 floor,
> 0 usable). The movable surface is measured with a **distinct model**
> (`qwen2.5-coder-0.5b-Q8_0`) as a spread probe; base arms remain the
> candidate's comparison point.

## Pre-registered bars (to be finalised after the wall is measured)

The bar is set **after** base arms are scored and **before** any candidate is
scored, from the measured surface:

- report the **ceiling / usable / floor** split for v16 first (ADR-095);
- set the item bar to **at most half the usable surface**, so a candidate can win
  without a full sweep;
- require `audit:wall` to pass on v16 before the bar is written;
- then, and only then, freeze the bar in this document's Stage 3 companion.

No candidate is trained until those three steps are recorded.

## Protocol

1. Write the 20 items; every reference must pass `evaluateResponse` under the
   pinned tree.
2. `npm run audit:wall` must report: 0 surviving mutants, 0 unenforced
   constraints, 0 free checks.
3. Freeze v16 (`data/v16-code.manifest.json`, `data/grader.pin16.json`), with
   `--check` and a test pinning the audits' verdicts.
4. Score base F16 and base Q8_0 on v16 under new tags; compute the wall
   structure; write the bar.
5. Only then: corpus rows, training, candidate scoring, regrade.
6. No re-score, no retune, no fixes during checking.

## Risks

- **Writing items that are too hard.** If all 20 land at the floor, v16 iterates
  the v15 mistake in mirror image. Mitigation: the base-arm measurement in step 4
  happens *before* the bar, so a wall with too small an usable surface is
  discarded rather than pre-registered.
- **Booleans creeping back in.** Any item whose return is a boolean reintroduces
  free checks; the audit is the guard, not reviewer memory.
- **Cost.** Step 4 is two 20-item passes; steps 5 run to a few hours. Nothing is
  spent until the audits pass.
