# crucible WSP mode-2 loop-2 pre-registration (written + committed before any edit)

Probe-side only. HF-native pass list (`runs/wsp/wsp2-probe-auc-hf.json`).
Fixed set, fixed families, frozen promotion rule.

## Candidates (fixed, ≤2, best-AUC-first)

| candidate | AUC / shuffle | d | value |
|---|---|---|---|
| L3 down_proj U292 ×2.0 | 0.9231 / 0.5973 (best) | +1.32 | scaled_2.0 |
| L4 down_proj U412 ×2.0 | 0.9186 / 0.4344 (2nd) | +2.01 | scaled_2.0 |

1 col = 576 weights ≈ 0.00043% each. Caveats recorded, not used to override
best-first: U292's shuffle margin is 0.0027 under the bar (fragile pass);
U412 is a 9-layer broadcast (may be a generic channel). If either fails,
that outcome tests the screen, not just the unit.
Deferred: L6/U412, L3/U412, L5/U412, all other passers; negative-d units
(plan change required, not this loop).

## Controls (new families, matched)

- L3 family: 3× 1-col ×2.0 L3 down_proj randoms, seeds 7301/7302/7303.
- L4 family: 3× 1-col ×2.0 L4 down_proj randoms, seeds 7401/7402/7403.
Uniform cols 0–1535, pinned seeds. Same layer/size/value as candidate.

## Promotion rule (frozen win rule, unchanged)

Full 39-item HF run per arm, `eval/wsp2_score.py`: candidate union fail
≥10pp below HF base (22/39 = 56.4% → must reach ≤18/39) AND ≥5pp below best
of ITS family randoms AND copy exact not worse than base (13/30) AND sanity
0 loops AND frontier exact 7/10 with zero regressions (f-rec1/f-rec2
exact-required). Frontier only on a probe pass. Anything else is NOISE;
no holdout spend.

## Budget

HF base already scored (22/39, gate passed — no re-gate). 2 edits + 6 randoms
+ 8 full HF gens + ≤2 frontier batteries. Weight dirs under `runs/wsp/edited/`
with `wsp2-` prefixed tags; specs committed alongside results; SHAs + old
norms logged at apply time.

## Commands (planned)

- specs `runs/wsp/edited/wsp2-l{3-u292,l4-u412,l3-rand-73xx,l4-rand-74xx}.spec.json`
  (random cols from `random.Random(seed).randrange(1536)`, recorded).
- `python eval/wsp_edit.py --spec … --tag … [--dry-run]` ×8 (`--show` to verify).
- background: `python eval/wsp2_gen_hf.py --tag <tag> --threads 7` ×8.
- `python eval/wsp2_score.py --gens runs/wsp/wsp2-hf-full-<tag>.json --probe data/wsp2-probe.manifest.json` (note: double `wsp2-` prefix in output names, harmless).
- per-item fix/break audit + content-fingerprint check vs base (harness-soundness proof).
- conditional: frontier gens + `eval/wsp_frontier_score.py`.
