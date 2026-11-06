# crucible WSP — Stage 3 loop-2 evidence (single-owner fulls + matched randoms)

Probe-side only, holdout untouched and unspent. Follows ADR-018 (one owner at
a time, frontier gate before combining).

## Design

- Candidates: `l13-239` (L13 down_proj U239 ×2.0, 1 col = 576 weights ≈
  0.00043%, sha `b47b5408`) and `abl-396` (L27 down_proj U396 ×2.0, sha
  `04294771`). Both held frontier 7/10 with zero regressions (base 7/10).
- Matched controls: three 1-col ×2.0 L13 down_proj randoms, uniform cols,
  seeds 2005/2006/2007 → cols 922/1136/415, shas `508ec120`/`31b944e8`/`bf676c3f`.
- Weight dirs regenerated from specs via `eval/wsp_edit.py --spec … --tag …`
  (old norms match prior records: 239→3.869089, 396→5.093789).
- Generation: Temp `wsp_probe_hf_shard.py` (VARIANTS extended with the three
  random tags; scratch only, probe IDs only), `--threads 7`, greedy-256,
  39 items each (30 math + 9 sanity). Scorer self-writes `.score.json`.

## Results (math-only, base 18/30 = 60.0%, sanity 0/9 everywhere, exact 0/30 = base)

| tag | loops | vs base | vs best random | fixed vs base | broke | verdict |
|---|---|---|---|---|---|---|
| l13-239 | 15/30 (50.0%) | −10.0pp (bar met exactly) | 0.0pp vs rand-2006 (50.0%) | 001,007,009,022 | 025 | NOISE |
| abl-396 | 16/30 (53.3%) | −6.7pp | — (bar missed) | 009,022 | — | NOISE |
| l13-rand-2005 | 16/30 (53.3%) | — | — | 001,009,021 | 029 | control |
| l13-rand-2006 | 15/30 (50.0%) | — | — | 001,003,020,022 | 019 | control (ties edit) |
| l13-rand-2007 | 19/30 (63.3%) | — | — | — | 029 | control |

Frontier: edit 7/10 held (f-add3 RIGHT). Sanity loops 0/9 all arms.

## Specificity finding (the load-bearing result)

Random single-col ×2.0 edits fix the analyst's "owned" items: rand-2005 fixes
001+009, rand-2006 fixes 001+022 (+003, +020). At this scale (≈10pp
movement), loop-rate changes are within random-edit variance — firing
correlates (d, AUC) do not imply causal specificity for these units.
l13-239's 4 fixes / 1 break is matched by rand-2006's 4 fixes / 1 break.

## Verdict: NOISE — sent back. No holdout spend.

Next loop needs a sharper screen, not more draws at this bar: (a) require
fix replication across generation seeds before promotion; (b) demand
multi-item consistency no random ties (e.g. fix ≥4 with 0 breaks AND beat
best-of-5 randoms); or (c) admit repetition loops at 135M/×2.0 are not
surgically editable and pivot failure mode. Do not re-run holdout until a
probe candidate clears (a) or (b).

## Commands run

- `python eval/wsp_edit.py --spec runs/wsp/edited/<tag>.spec.json --tag <tag> [--dry-run]` ×5
- background gens: `wsp_probe_hf_shard.py --tag <l13-239|abl-396|l13-rand-2005|2006|2007> --threads 7`
- `python eval/wsp_score.py --gens runs/wsp/hf-full-<tag>.json --probe data/wsp-probe.manifest.json` ×5
- `python eval/wsp_frontier_score.py --gens runs/wsp/frontier-<abl-396|l13-239>.json`
- per-item fix/break audit via `loop_flags` (scripted, probe IDs only)
