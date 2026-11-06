# crucible WSP — Stage 3 evidence log (probe-side, holdout untouched)

All runs: SmolLM2-135M-Instruct rev `12fd25f7`, HF fp32 forward / HF greedy-256
generation (ADR-010: no converter on box), frozen detector from `configs/wsp.yaml`.
Scores via `eval/wsp_score.py`; verdicts via `eval/wsp_verdict.mjs`
(≥10pp vs base AND ≥5pp vs best random, exact not worse, sanity drop ≤2pp).
Run files live under `runs/wsp/` (gitignored); edit SHAs below reproduce them
from the base revision plus the recorded spec.

## Probe base (GGUF Q4, 33 items) — 14/33 loops (42.4%), kill gate passed

## Analyst legs (HF evidence, 30 math)
- diffs: top L13 U239 d=3.22 (GGUF pass had L16 U252 d=2.93)
- probe: 11/100 pass, top L13 U239 AUC 1.0 / shuffle 0.51
- patch proxy: gap ≈ 0 (NLL-blind to suppression; full-generation deltas used instead)
- live per-layer: gaps peak L24–L28 (150–196), suppression direction
  (clean means > fail means), L27/U507 single gap 98

## Generation verdicts (HF greedy-256, 30 math + 9 sanity)

| tag | math loops | vs base 60.0% | vs best random | sanity | exact | verdict |
|---|---|---|---|---|---|---|
| base | 18/30 (60.0%) | — | — | 0/9 | 0/30 | ref |
| pilot-looptest (L16 7col zero, `4010471e…` era) | 17/30 (56.7%) | −3.3 | — | 0/9 | 0/30 | NOISE |
| rand-999/1000/1001 (zero) | 66.7 / 63.3 / 63.3% | — | — | — | 0/30 | control band |
| manual-demo (L16 zero + L18 gate const) | 17/30 (56.7%) | −3.3 | — | 0/9 | 0/30 | NOISE |
| late-mean-u100 (L25/26/27 U100 mean) | 16/30 (53.3%) | −6.7 | −3.3 vs 56.7 | 0/9 | 0/30 | NOISE |
| late-rand-2002 (mean) | 17/30 (56.7%) | — | — | 0/9 | 0/30 | control |
| boost-507 (L27 [100,396,507] ×2.0, `04975722`) | 15/30 (50.0%) | −10.0 | −13.3 vs 63.3 | 0/9 | 0/30 | WIN vs 1 random |
| boost-rand-2003 (×2.0) | 19/30 (63.3%) | — | — | 0/9 | 0/30 | control |
| boost-rand-2004 (×2.0) | 16/30 (53.3%) | — | — | 0/9 | 1/34 | control (exact: wsp-san-r01) |
| abl-507 / abl-396 / abl-100 (single ×2.0, 5-item pilot) | 5/5 each | — | — | — | — | no single driver |
| pair-507-396 / pair-396-100 (5-item pilot) | 5/5 each | — | — | — | — | no effect |
| pair-507-100 (5-item pilot) | 4/5 (80%) | — | beats rand 5/5 | — | — | full launched |
| pair-507-100 (full 39) | 16/30 (53.3%) | −6.7 | 0.0 vs 53.3 | 0/9 | 0/34 | NOISE (replicates 2/3 fixes: 003, 022; not 009) |

Revised reading with two randoms: boost-507 vs best random (53.3%) is −3.3pp,
so the WIN holds only against the first random — verdict fixture updated to
NOISE under the two-random rule. The −10.0pp vs-base cut holds exactly.
pair-507-100 full is the replication test.

## Batteries and harness added this cycle
- 9-item sanity battery (code/recall/comprehension) frozen in
  `data/wsp-probe.manifest.json`, hash-locked holdout unchanged (`5a51cfb9`).
- Manual multi-layer editing (`eval/wsp_edit.py --spec`, values
  zero/mean/scaled_<f>/const, 16-col cap, fail-closed pre-load).
- `eval/wsp_verdict.mjs` + `tests/wsp_verdict.test.mjs` (8 tests, config-parity).
- Sharded parallel HF generation (`--tag/--threads/--limit`), pilot-gated fulls.
- aikit gates: 4/4 green. Disk lesson: edited copies are reproducible from
  spec + base — superseded variants removed, ~5GB recovered.

## Ownership map (single-item probes + full batteries)
- `wsp-math-001` ← L13/U239 ×2.0 alone (l13-239 pilot; lost in combo — masking)
- `wsp-math-003`, `wsp-math-022` ← L27 [U100,U507] ×2.0 jointly (neither alone works; combo keeps 003 only)
- `wsp-math-009` ← L27/U396 ×2.0 alone (abl-396 single-item probe: 152 tokens, clean)
- Dose: pair ×1.5 triage loops 5/5 (003 not fixed; texts still diverge from base) → floor between ×1.5 and ×2.0; ×3.0 adds nothing over ×2.0.
- Chained editing proven: pair-507-100 re-applied from spec (4th identical SHA `1f9b3884`), then 396 chained via `--base` → SHA `04975722`, byte-identical to single-step boost-507. Composition order-independent for disjoint cols; `--diff` now reports `identical_weights`.
- boost-507 fixed 003+009+022 because it bundles all three owners — no synergy, just coverage.
- Implication: loop instances are independently owned per unit; masking (combo losing 001) means edits interact. Next edits should target one owner at a time and check the others for interference.

## Frontier probe (capability, not loops)
- 10 trivial items, direct-answer prompts, greedy-32. Base: 6-7/10 exact
  (1-2 digit arithmetic right; fails 37×48, copy-loops `ababab`, echoes
  number strings, wrong on Paris/France yes-no).
- boost-507 vs base vs matched random: identical everywhere EXCEPT f-add3
  (37+48): base 85 RIGHT, random 85 RIGHT, boost-507 95 WRONG.
- Verdict: NO IMPROVEMENT — and the first exact-regression observed:
  the loop-fix edit broke a previously-correct easy addition.
  Per the win rule (exact not worse) this is REJECT territory, and it
  downgrades the probe loop-rate story: fewer loops, worse answers.
- Regressor hunt: 396 alone preserves f-add3 (85 right); pair-507-100 alone
  preserves f-add3 (85 right). Only the triple regresses (95). Like the
  loop fixes, the damage is combinatorial — no component is guilty alone.
  Rule: stack loop-fixes only behind the frontier exact gate.

## Open (needs human)
- Locked holdout look (`HOLDOUT_APPROVER=human eval/wsp_score_holdout.sh`)
  for base + boost-507 + randoms. Spend only on a probe-passing edit;
  current best (boost-507) sits exactly on the vs-base line.
