# crucible WSP mode-3 loop-1 pre-registration (written + committed before any edit)

Probe-side only. HF-native screen, HF-direct trial (D2-2). Fixed set, fixed
families, frozen promotion rule. Corrects the loop slate's restoration cell
(see §Correction) — transparently, before any result exists.

## Candidates (fixed, ≤2, both REMOVAL semantic)

| candidate | screen | firing stats (HF-native) | value |
|---|---|---|---|
| L4 down_proj U412 zero | AUC 0.9186 / shuf 0.4344, d +2.01 (rank 1) | fail −0.558 > pass −1.737 (fail-elevated) | zero |
| L3 down_proj U292 zero | AUC 0.9231 / shuf 0.5973 (rank 1 overall) | fail/pass gap per diffs | zero |

1 col = 576 weights ≈ 0.00043% each. U292 was silent under ×2.0 in mode-2
loop-2; zeroing it now disambiguates unit-inert vs intervention-wrong — the
most informative comparison available. Broadcast caveats (U412 ×9 layers)
recorded, best-first stands.

## Correction to ADR-033's slate (stated before results, with mechanism)

The planned "restoration" (L13/U101, fail −0.599 vs pass +1.946) is NOT
implementable as a same-layer single-column edit, and the prereg says so
rather than running a mislabeled test:
- `mean` in `eval/wsp_edit.py` (L191-192) is row-wise weight-centering, not
  pass-activation-mean imputation — it cannot restore +1.95 activations.
- `scaled_2.0` doubles the fail-trace contribution (−0.6×W → −1.2×W), pushing
  AWAY from pass levels, not toward them. Weight scaling cannot flip an
  activation gap whose source is upstream.
- True restoration needs the upstream driver mapping: out of scope for this
  loop (future harness work, needs its own Stage 1/2).
Hence loop-1 tests removal twice (the coherent, never-on-passers-tested cell).
Seed blocks 8001+/8101+ are re-designated per-op (8001s = L4-zero family,
8101s = L3-zero family); matching is by (layer, size, value-op), which the
config blocks satisfy.

## Controls (matched)

- L4 family: 3× 1-col zero L4 down_proj randoms, seeds 8001/8002/8003.
- L3 family: 3× 1-col zero L3 down_proj randoms, seeds 8101/8102/8103.
Uniform cols 0–1535, pinned seeds, cols drawn and recorded at apply time.

## Promotion rule (frozen win rule, unchanged)

Full 39-item HF run per arm, `eval/wsp2_score.py`: candidate union fail
≥10pp below HF base (22/39 = 56.4% → must reach ≤18) AND ≥5pp below best of
ITS family randoms AND copy exact not worse than base (13/30) AND sanity
0 loops AND frontier exact 7/10 with zero regressions. Frontier only on a
probe pass. Anything else is NOISE; no holdout spend.

## Budget

2 edits + 6 randoms + 8 full HF gens + ≤2 frontier batteries. Weight dirs
under `runs/wsp/edited/` with `wsp3-` prefixed tags; specs committed
alongside results; SHAs + old norms logged at apply time.

## Commands (planned)

- specs `runs/wsp/edited/wsp3-{l4-u412,l3-u292,l4-rand-80xx,l3-rand-81xx}.spec.json`
  (`{"edits":[{"layer","matrix":"mlp.down_proj","cols":[c],"value":"zero"}]}`).
- `python eval/wsp_edit.py --spec … --tag … [--dry-run]` ×8 (`--show` to verify).
- background: `python eval/wsp2_gen_hf.py --tag <tag> --threads 7` ×8.
- `python eval/wsp2_score.py --gens runs/wsp/wsp2-hf-full-<tag>.json --probe data/wsp2-probe.manifest.json`.
- per-item fix/break + content-fingerprint audit vs base.
- conditional: frontier gens + `eval/wsp_frontier_score.py`.
