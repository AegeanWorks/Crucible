# crucible WSP mode-2 — verdict: verbatim-compliance edits do not beat randoms

All probe work stayed probe-side; both holdout seals (`5a51cfb9` math,
wsp2 copy) were never touched and all single-shot scoring budgets are fully
unspent. Those seals transfer intact to whatever comes next.

## Record (HF trial path; GGUF reproducer 66.7% → HF base 56.7%)

| loop | screen | edit (576 weights ≈ 0.00043% each) | result | verdict |
|---|---|---|---|---|
| 1 | GGUF-native AUC best (0.975, 0.97) | L27/U377 ×2.0 | 22/39 = base, byte-identical outputs | NOISE |
| 1 | same | L12/U233 ×2.0 | 22/39 = base, 2 texts moved, net 0 | NOISE |
| 1 | matched randoms (6) | 1-col ×2.0 | band 56.4–59.0% | controls |
| 2 | HF-native AUC best (0.923, 0.919) | L3/U292 ×2.0 | 22/39 = base, 0 fixed / 0 broke | NOISE |
| 2 | same | L4/U412 ×2.0 | 23/39, 0 fixed / 1 broke | NOISE |
| 2 | matched randoms (6) | 1-col ×2.0 | band 56.4% (two byte-identical to base) | controls |

## Conclusion

Six analyst-best single-col ×2.0 edits across two modes, two failure modes,
and two trial paths: zero improvements over base, zero wins over matched
randoms. The failure is not the screen (two independent screens, both with
AUC ≥ 0.92 and clean shuffles) and not the path (native screens fail on
native trials). At n=30–39 with SD ≈ 9pp, single-column scaling moves
individual texts but cannot steer the fail rate past random-edit variance.
Continuing to draw units from these pass lists would be fishing, not
programming — so mode 2 closes after two loops, one loop earlier than mode 1
relative to evidence strength, because the loop-2 test was the clean one.

## What remains untried (mode-3 candidates, NOT started)

1. **Suppression direction via a two-sided screen.** Both modes found
   strong negative-d directions (mode-1 late-stack; mode-2 U437/U411,
   d≈−3.6) that the one-sided AUC screen excludes by construction.
   Testing them needs a plan change (two-sided AUC or low-activation
   probe + Stage-2 re-verification), not a loop extension.
2. **Different edit values.** All edits so far are ×2.0 scaling. Zero/mean
   ablation of the same units is a different intervention with different
   semantics (removal vs amplification) and was never tried on probe-passing
   units (mode-1 zero tests were on non-passers).
3. **Different failure mode.** Instruction drift / reasoning collapse with
   judge-graded outcomes — heavier machinery, new Stage 1/2.

None of these is authorized by the current plan. A mode-3 proposal must pick
at most one, write a fresh Stage 1, and survive Stage 2 — the same discipline
that produced these honest negatives.

## Housekeeping

All evaluated weight dirs pruned after scoring is recorded per-loop; current
`runs/wsp/edited/` holds only mode-2 loop-2 dirs + specs (reproducible from
spec + base rev `12fd25f7`). Probe gens and scores retained under gitignored
`runs/wsp/`. Provenance ledger for loop-2: u292 `22642872` (norm 4.476415),
u412 `82fed1e9` (4.731776), L3 randoms `a4a3634e`/`67a060c3`/`49ea5b51`
(cols 689/1523/593), L4 randoms `9d95897e`/`593db036`/`fc8012ae`
(cols 616/257/5).
