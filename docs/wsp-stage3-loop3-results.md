# crucible WSP — loop-3 results (against pre-registration `wsp-stage3-loop3-prereg.md`)

Probe-side only. Holdout untouched and unspent. Candidates, controls, and
promotion rule are exactly the pre-registered set — no additions.

## Results (math-only, base 18/30 = 60.0%, sanity 0/9 all arms, exact 0/30 = base)

| tag | loops | vs base | vs best L13 random (15/30) | fixed vs base | broke | verdict |
|---|---|---|---|---|---|---|
| l13-u59 (U59 ×2.0, sha `a5241a34`) | 16/30 (53.3%) | −6.7pp (bar missed) | — | 001,003,010,022 | 023,024 | NOISE |
| l13-u523 (U523 ×2.0, sha `a9667907`) | 18/30 (60.0%) | 0.0pp | — | 009 | 025 | NOISE |

Frontier not run (economy gate: probe bar missed). No holdout spend.

## Reading

Higher AUC did not translate to effect: U59 (AUC 0.972, d 2.47) fixes 4 but
breaks 2; U523 (AUC 0.954) nets zero. Breaks are unit-specific (023/024 vs
025 — 025 also broke under l13-239). Five analyst-picked single-col edits now
tested (239, 396, 59, 523 + combos/boost); every one lands inside the
random-edit band. Firing strength does not predict causal leverage.

## Commands run

- `python eval/wsp_edit.py --spec runs/wsp/edited/l13-u<59|523>.spec.json --tag l13-u<59|523> [--dry-run]` (+SHAs above)
- background: `wsp_probe_hf_shard.py --tag l13-u59 --threads 7` then `--tag l13-u523`
  (first launch died in a session disruption with zero output; relaunched
  cleanly, both wrote 39)
- `python eval/wsp_score.py --gens runs/wsp/hf-full-l13-u<59|523>.json --probe data/wsp-probe.manifest.json`
- per-item fix/break audit via `loop_flags` (probe IDs only)
