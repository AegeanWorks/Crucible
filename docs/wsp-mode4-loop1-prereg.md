# crucible WSP mode-4 — loop-1 PRE-REGISTRATION (combinatorial pair-removal)

Status: pre-registered, committed BEFORE any loop-1 edit or HF trial generation.
Anything else is NOISE with no holdout spend. Second loops (if any) need their
own pre-registration; no ad-hoc pairs.

## Screen outcome (committed artifacts, probe-side only)

- `runs/wsp/wsp4-diffs.json`: 34 exact-scored traces (5 non-numeric sanity
  skipped, never imputed), fail=31 / pass=3. Top unit L2/U546 d=+3.2426
  (removal) — strong firing signal.
- `runs/wsp/wsp4-probe-auc.json`: 100 units tested, 24 two-sided passers, 12
  removal-type (positive-d) candidates. Top-firing L2/U546 has AUC 1.0 but
  shuffle 0.7634 — EXCLUDED by the shuffle control (small-n artifact at
  n_pass=3, recorded not hidden).
- Candidates by layer: L1/U30; L2/U472; L3/U574 + U120 + U260; L4/U260;
  L5/U260; L6/U260; L7/U260; L9/U260; L11/U525; L14/U520. The U260 broadcast
  across L4–L9 is deprioritized per the mode-3 specificity tie-break (stated
  before seeing generation results).

## Pre-registered loop-1 pair (exactly one)

- Candidate: **L3 `mlp.down_proj` cols [574, 120], value `zero`**, tag
  `wsp4-pair-l3-574-120` (1152 weights ≈ 0.00086% of 134.5M). Rationale:
  only layer hosting ≥2 removal passers; top-2 by strength (U574 0.968,
  U120 0.946; U120 over U260 by d 2.4863 > 2.3923). NO-GO fallback applies
  (D4-3): if the spec fails validation, the loop is NO-GO — no substitute
  pair without a new pre-registration.
- Matched random control: 3 pair-zero draws, same layer L3 + same matrix +
  same value op, uniform cols, pinned seeds **9001, 9002, 9003**, tags
  `wsp4-rand-9001/9002/9003`. Best-of-3 is the bar. Drawn once, recorded,
  never re-rolled.

## Trial path and gates (all HF-direct per D2-2; GGUF only for the reproducer)

1. HF-base gate: `eval/wsp4_gen_hf.py --tag base` (39 probe items) then
   `eval/wsp_score.py` scoring. Require exact-fail ≥70% AND n_pass ≥3 on the
   HF path too (mode-2 lesson: GGUF≠HF). If the gate fails, loop-1 is NO-GO
   (report, no edits, no holdout).
2. Patch-and-observe (probe only): apply pair spec + 3 random specs via
   `eval/wsp_edit.py`, HF-generate all four, score with `eval/wsp_score.py`.
   Advance ONLY if pair cuts probe exact-fail by ≥10pp vs HF base AND ≥5pp
   vs the best random pair, with frontier `eval/wsp_frontier.json` held
   (base exact must already be 7/10 or the battery is uninformative — report)
   and sanity loops 0.
3. Holdout (human-gated, once): ONLY on a probe pass. `WSP4_APPROVER=human`
   `eval/wsp4_score_holdout.sh` for tags base/edited/rand-9001/9002/9003
   (HF gens via `eval/wsp4_gen_holdout_hf.py`). Frozen win rule: edited cuts
   holdout exact-fail by ≥10pp vs base AND ≥5pp vs best random, loop-rate not
   worse, frontier 7/10 zero-regression, sanity ≤2pp. Anything else is NOISE;
   a second loop needs a new pre-registration.

## Weight budget (counted, not vibed)

Pair: 2 cols × 576 rows = 1152 weights ≈ 0.00086%. Each random: same.
Total new weights touched in loop-1: 4 × 1152 = 4608 (0.0034%), each logged
layer/row/col/old/new in its `edit.json` with SHA.
