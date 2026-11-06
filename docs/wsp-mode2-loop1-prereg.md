# crucible WSP mode-2 loop-1 pre-registration (written + committed before any edit)

Probe-side only. Committed before any loop-1 edit or generation beyond the
already-scored base runs. Fixed set, fixed families, frozen promotion rule.

## Path note (binding)

Edits exist only as HF weights (no GGUF converter on the box). The trial
therefore runs HF-direct for ALL arms (base/edit/randoms) via
`eval/wsp2_gen_hf.py`. The GGUF reproducer proved the phenomenon, not the
trial path. HF-base gate first: `wsp2-hf-full-base.json` must clear 50%
union-fail, else HALT (path-dependence finding — do not burn edit gens).

## Candidates (fixed, ≤2)

| candidate | AUC / shuffle | d | value |
|---|---|---|---|
| L27 down_proj U377 ×2.0 | 0.975 / 0.41 (best passer) | +2.64 | scaled_2.0 |
| L12 down_proj U233 ×2.0 | 0.97 / 0.425 (2nd) | +2.65 | scaled_2.0 |

1 col = 576 weights ≈ 0.00043% each. Deferred (not this loop): L14/U318,
L28/U377 and the other 37 passers; all negative-d suppression units (fail the
one-sided screen by construction — plan change, not mid-loop fix).

## Controls (new families, matched)

- L27 family: 3× 1-col ×2.0 L27 down_proj randoms, seeds 7001/7002/7003.
- L12 family: 3× 1-col ×2.0 L12 down_proj randoms, seeds 7101/7102/7103.
Uniform cols 0–1535, pinned seeds. Cols drawn and recorded at apply time.
Same layer/size/value as their candidate. (Mode-1 L13 band does not transfer:
different layer.)

## Promotion rule (frozen win rule, unchanged)

Full 39-item HF probe run per arm, `eval/wsp2_score.py`: candidate union-fail
≥10pp below HF base AND ≥5pp below best of ITS family randoms AND copy exact
not worse than base AND sanity 0 loops AND frontier exact 7/10 with zero
regressions (`eval/wsp_frontier_score.py` on existing battery + f-rec1/f-rec2
exact-required pins). Frontier only on a probe pass. Anything else is NOISE;
no holdout spend.

## Budget

HF base full (gate) + 2 edits + 6 randoms = 9 full HF gens + ≤2 frontier
batteries. Weight dirs under `runs/wsp/wsp2-edited/` (gitignored), specs
committed alongside results; SHAs + old norms logged at apply time.

## Commands (planned)

- Edits reuse `eval/wsp_edit.py --spec … --tag …` (matrix-agnostic; layer/col/value args already cover L27/L12). WSP2 arms write to the shared `runs/wsp/edited/` root with `wsp2-` prefixed tags (e.g. `--tag wsp2-l27-u377`); `eval/wsp2_gen_hf.py` reads the same root (committed). Validate each with `--dry-run` + `--show` at apply time.
- background: `python eval/wsp2_gen_hf.py --tag base --threads 7` (gate), then per-arm full gens.
- `python eval/wsp2_score.py --gens runs/wsp/wsp2-hf-full-<tag>.json --probe data/wsp2-probe.manifest.json`.
- conditional: frontier gens + `eval/wsp_frontier_score.py`.
