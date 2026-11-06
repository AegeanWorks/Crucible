# crucible WSP — loop-4 pre-registration (written BEFORE generating)

Probe-side only. Committed before any loop-4 generation. This is the FINAL
single-unit loop on the repetition-loop mode: after it, either a probe WIN
goes toward the human-gated holdout, or the mode closes with a verdict ADR
and work pivots to a new failure mode (new Stage 1/2).

## Candidate (fixed, one only)

L11 down_proj U50 ×2.0 — the last AUC-1.0 passer (`probe-hf.json`: AUC 1.0 /
shuffle 0.5972, d +2.41) without a generation test. 1 col = 576 weights.

## Controls (new family, matched)

Three 1-col ×2.0 L11 down_proj randoms, uniform cols, seeds 6001/6002/6003
(L11 width 1536, same as all layers). Same layer/size/value as the candidate.

## Promotion rule (frozen win rule, unchanged)

Full 39-item probe run: ≥10pp vs base (18/30) AND ≥5pp vs best of the L11
random band AND math exact not worse than 0/30 AND sanity 0/9 AND frontier
7/10 with zero regressions. Frontier only on a probe pass. Anything else is
NOISE: close the mode, no holdout spend, pivot.

## Budget

1 edit + 3 random edits + 4 full probe gens + ≤1 frontier battery.
Specs + SHAs recorded at apply time; weight dirs pruned after scoring per the
disk lesson (specs reproduce them).
