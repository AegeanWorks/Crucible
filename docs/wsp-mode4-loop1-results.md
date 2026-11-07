# crucible WSP mode-4 — loop-1 results: NO-GO (HF trial path has no contrast)

All probe-side; holdout (`ae3f9740`) untouched, no edits built, no holdout gens.
Vs pre-registration (`docs/wsp-mode4-loop1-prereg.md`): HF-base gate FAILED on
the n_pass leg → loop-1 is NO-GO. No patch gate, no frontier, no holdout spend.

## HF-base gate (trial path, `runs/wsp/wsp4-hf-full-base.json`, gitignored)

`python eval/wsp4_gen_hf.py --tag base` wrote 39/39 (HF fp32, greedy,
threads 7, completed in one monitor window). `eval/wsp_score.py` scoring:

- exact 1/34 (2.9%) → exact-fail 33/34 = **97.1% ≥ 70%** ✓ (fail leg met)
- n_pass = **1 < 3** ✗ (pass leg missed by 2) — sole pass `wsp4-anc-005`
  (`12 * 12 = 144.`, len 13)
- loops 13/39 (33.3%), sanity loops 0/9

GGUF-vs-HF comparison (same frozen probe): GGUF 3/34 passes (anc-005 +
san-c02 + san-r01); HF keeps only anc-005. The two GGUF passes fail on HF.

## Harness check (not a harness bug)

Sampled texts are genuine model failures, not template artifacts:

- `wsp-san-c02` (print(len(x)+x[0]) → 4): answers `1 + 1 = 2` — drift.
- `wsp-san-r01` (red-box marbles → 7): adds both boxes → 12 — comprehension fail.
- `wsp4-anc-001` (2+3, "show one step"): invents a 3-step ritual ending wrong.
- `wsp4-math-007` (5×36−47 → 133): `180 − 160 = 20`, then adds crates to bottles.

The HF trial path fails even single-step and trivial-recall items. The
failure is total, not directional: with 1 pass in 34, Welch/AUC/shuffle
controls are degenerate (single-sample pass side), and any "direction"
would be noise with confidence — the exact outcome the D4-1 kill rule
exists to prevent.

## Verdict

**NO-GO** per the frozen pre-registration. No pair spec written, no random
draws, no edited weights, no holdout access. The single pre-registered loop
closes unspent. Whether mode-4 continues (a new failure slice with
demonstrated HF-path contrast, requiring fresh Stage-1 backing) or closes is
a mode-verdict decision, not made here. The seals, gates, and one-shot
holdout budget transfer intact.
