# crucible WSP mode-2 loop-1 results (against `wsp-mode2-loop1-prereg.md`)

Probe-side only. HF-direct trial path for all arms (D2-2). Committed probe,
pre-registered candidates and families — no additions. Holdout untouched.

## HF-base gate (passed)

`wsp2-hf-full-base.json`: fail 22/39 = 56.4% (copy-only 17/30 = 56.7%, loops 2;
sanity 0 loops). Gate (≥50%) PASSED — the trial path carries the phenomenon,
weaker than GGUF (66.7%) but viable. No edit gens were spent before this gate.

## Results (fail/39; base 22)

| tag | fail | vs base | vs best family random | text-level effect | verdict |
|---|---|---|---|---|---|
| wsp2-l27-u377 (U377 ×2.0, sha `1cbf95fc`, norm 4.838956) | 22 (56.4%) | 0.0pp | 0.0pp vs 7001/7002 (22) | byte-identical to base on all 39 items | NOISE |
| wsp2-l12-u233 (U233 ×2.0, sha `cd15f2e8`, norm 4.551098) | 22 (56.4%) | 0.0pp | 0.0pp vs 7102 (22) | 2 items differ (005, 018), net zero | NOISE |
| wsp2-l27-rand-7001/7002/7003 | 22 / 22 / 23 | — | band 56.4–59.0% | 7001≡7102 on all 39 (single-boundary flip on 005) | controls |
| wsp2-l12-rand-7101/7102/7103 | 23 / 22 / 23 | — | band 56.4–59.0% | — | controls |

All 8 weight files verified distinct (safetensors SHA = apply-time SHA).
Byte-identity was verified by content fingerprinting, not assumed from scores —
the harness is sound; the edits are causally inert on this path. Frontier not
run (probe bar missed). No holdout spend.

## Load-bearing finding: screen–trial path mismatch

The AUC screen ran on GGUF-path texts (activations recomputed in HF, but over
a different text distribution). The trial runs HF-path texts. The two best
GGUF-path units are silent or neutral on HF-path behavior. The analysts must
be re-run on HF-path traces (`wsp2-hf-full-base.json`: copy fail 17 / pass 13
— good contrast) before any loop-2 candidacy. This is not a plan change (D2-2
already requires path identity); it is the plan applied to the analyst legs.

## Commands run

- HF base gate: `python eval/wsp2_gen_hf.py --tag base --threads 7` (first
  attempt died silently with no output; relaunched cleanly, wrote 39).
- Specs (8, `wsp2-*`, L27/L12 1-col ×2.0, seeds 7001-7003 / 7101-7103) →
  `--dry-run` ×8 → apply (SHAs above) → old norms recorded.
- 8 full HF gens (one background chain) → `python eval/wsp2_score.py …` ×8.
- Content-fingerprint audit (`sha256` over concatenated texts per arm) +
  per-item diff audit vs base.
