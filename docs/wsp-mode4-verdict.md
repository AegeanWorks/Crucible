# crucible WSP mode-4 verdict: mode closed after one NO-GO

Status: mode verdict. Probe-side only; holdout seal `ae3f9740` untouched; no
holdout generations, no holdout scores; the single-shot holdout budget stays
unspent.

## Record

- Pre-registration: `docs/wsp-mode4-loop1-prereg.md` (one same-layer pair,
  matched pair-zero randoms 9001-9003, frozen win rule).
- Stage 2 verify: `docs/wsp-mode4-stage2-verify.md` (D4-1 to D4-4 binding).
- Loop-1 results: `docs/wsp-mode4-loop1-results.md` (HF-base gate NO-GO:
  exact 1/34 with n_pass=1, fail leg met, pass leg missed by two).
- The GGUF reproducer had contrast (31/34 exact-fail, 3 passes); the HF trial
  path did not (1/34, one pass). That is a harness-path mismatch, not an edit
  result.

## Decision

Mode 4 closes without an edit and without a holdout peek. The result is a
pre-registered NO-GO, not a failed candidate: the kill rule prevented a
degenerate screen from producing noise with confidence. No further draws on
the math exact-fail cell are authorized without a fresh Stage 1 backed by a
new HF-path contrast measurement.

The WSP program's honest output is now five modes of disconfirmation or
NO-GO with zero holdout peeks. Seals, gates, and the one-shot holdout budget
transfer intact to the next track.

## Next track

The next cycle returns to gradient-based tuning (LoRA) with the four-stage
discipline unchanged. Stage 1 is `docs/lora4-stage1-plan.md`; no code exists
until Stage 2 verifies it.
