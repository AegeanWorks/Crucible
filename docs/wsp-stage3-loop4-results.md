# crucible WSP — loop-4 results (against `wsp-stage3-loop4-prereg.md`)

Probe-side only. Holdout untouched and unspent. The pre-registered set ran
exactly as written — no additions, no substitutions.

## Results (math-only, base 18/30 = 60.0%, sanity 0/9 all arms, exact 0/30 = base)

| tag | loops | vs base | fixed vs base | broke | verdict |
|---|---|---|---|---|---|
| l11-u50 (U50 ×2.0, sha `7a5929a8`, norm 4.360077) | 19/30 (63.3%) | +3.3pp (worse) | — | 029 | NOISE |
| l11-rand-6001 (col 678, `70471cef`) | 15/30 (50.0%) | −10.0pp | — | — | control (best) |
| l11-rand-6002 (col 358, `084b0fd0`) | 17/30 (56.7%) | — | — | — | control |
| l11-rand-6003 (col 588, `82e42b9c`) | 16/30 (53.3%) | — | — | — | control |

The last AUC-1.0 unit fixes nothing, breaks one item, and finishes 13.3pp
behind a same-family random. Frontier not run (probe bar missed). No holdout
spend.

## Commands run

- specs `runs/wsp/edited/l11-{u50,rand-6001,rand-6002,rand-6003}.spec.json`
  (random cols from `random.Random(600x).randrange(1536)` → 678/358/588)
- `python eval/wsp_edit.py --spec … --tag … [--dry-run]` ×4
- background: `wsp_probe_hf_shard.py --tag <4 tags> --threads 7` (all wrote 39)
- `python eval/wsp_score.py --gens runs/wsp/hf-full-<tag>.json --probe data/wsp-probe.manifest.json` ×4
- per-item audit via `loop_flags`; norms/SHAs dumped from `edited/*/edit.json`
