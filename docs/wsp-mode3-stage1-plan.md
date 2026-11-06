# crucible WSP mode-3 — Stage 1 PLAN (removal semantics + suppression restoration)

Status: proposed (Stage 1 only: plan written out, no code written, no model
touched, no generations run). Stage 2 must verify before any implementation.
Modes 1–2 closed with six analyst-best ×2.0 amplifications scoring at/above
base (`docs/wsp-mode-verdict.md`, `docs/wsp-mode2-verdict.md`). This mode keeps
the verbatim-copy split, screen machinery, and win bars, and changes the two
things the record indicts: the one-sided screen and the amplify-everything
edit semantic.

## 1. Model (unchanged)

`HuggingFaceTB/SmolLM2-135M-Instruct` rev `12fd25f7`, HF fp32 for
analysis/edits, GGUF Q4 for the reproducer path only. Same VRAM math as
modes 1–2. No new model risk. License Apache-2.0.

## 2. Failure mode with reproducer (unchanged, re-verified numbers)

Verbatim non-compliance on the frozen 30-copy probe: GGUF base fail 20/30
(66.7%), HF base fail 17/30 (56.7%, loops 2, sanity 0 loops). The phenomenon
is viable on both paths; the trial path stays HF-direct (D2-2).

## 3. Causal reframe (the load-bearing change)

Modes 1–2 amplified units that fire MORE during failure (positive-d, high
AUC) with ×2.0. That semantic is backwards: if a unit carries the failing
direction, amplifying it should hurt, not help — and the record (six
failures, one byte-identical) agrees. Mode-3 tests the two coherent cells:

- (a) **Removal of failing-direction units.** Positive-d, high-AUC passers
  edited to ZERO (or passing-mean): remove the failing signal. True ablation
  semantics, matching the program's founding caveat. Never tried on
  AUC-passers (mode-1 zero tests were on non-passers).
- (b) **Restoration of suppressed units.** Negative-d directions (fail traces
  fire LESS: mode-2 GGUF U437/U411 d≈−3.6; HF L14/U300 d=−1.54) edited toward
  their PASSING mean (mean-imputation, not ×2.0): restore the missing signal.
  Never tried at all — the one-sided screen excluded them by construction.

Analyst change (the only screen change): two-sided univariate screen — pass
if max(AUC, 1−AUC) > 0.70 with shuffle < 0.60 on the SAME side, direction
reported per unit ((a)-type vs (b)-type). Everything else (diffs top-100
prefilter, shuffle control, ≤2 pre-registered per loop, fixed random
families, frozen promotion) is unchanged.

## 4. Edit method (values already supported, new pairing)

`eval/wsp_edit.py` already supports `zero`, `mean`, `scaled_<f>` — no harness
change needed. Pairing is fixed by direction: (a)-type → `zero` (fallback
`mean`); (b)-type → `mean` (pass-mean restoration; per-unit pass means are
already logged as `mean_pass` in `wsp2-diffs*.json`). Single columns,
mlp.down_proj primary, ≤2 pre-registered candidates per loop from their
native-path pass list. Budget counted in weights exactly as before.

## 5. Holdout (NO new freeze — same split, same seals)

Same task, same distribution, same frozen probe/holdout: mode-2 seal
(`wsp2-holdout.ids.json` + hash) stays the lock; mode-1 seal untouched.
No new freeze script, no new manifest. Rationale: the failure mode did not
change — only the screen direction rule and the edit semantic did. Any future
mode with a new task re-freezes; this one must not (re-freezing the same
distribution would be seal theater).

## 6. Random-patch control (unchanged design, new seed blocks)

Same count/size/layer/value per candidate (zero-family and mean-family
randoms are matched by VALUE op too — a ×2.0 random is not a control for a
zero edit). Uniform cols, pinned seeds: 8001+ (zero family), 8101+ (mean
family). Minimum N=3 per family. Best-of-family is the bar.

## 7. Files to touch (plan only, no changes this stage)

- `analysts/wsp2_diff.py`, `analysts/wsp2_probe.py`: two-sided flag
  (additive `--two-sided`, default off — one-sided behavior byte-identical).
- `configs/wsp.yaml`: mode-3 block (screen rule, value pairing, seed blocks).
- `eval/wsp_edit.py`: NO change (zero/mean already supported, verified with
  `--dry-run` at apply time).
- `docs/wsp-mode3-stage1-plan.md` (this file), `.aikit/decisions.md` (ADR),
  README mode-3 note, evidence doc `docs/wsp-mode3-stage3-evidence.md` (Stage 3).
- Explicitly NOT touched: freeze scripts, manifests, seals, scorers, verdict
  harness (metric and bars unchanged).

## 8. Exact verify commands (Stage 2 runs these)

- `node --test tests/` green; `python analysts/payload_audit.py --since 0` 0.
- Two-sided screen backtest on EXISTING artifacts: re-score
  `runs/wsp/wsp2-diffs*.json` rows both sides (no new forward passes) and
  confirm (i) the suppression ranking is stable and (ii) shuffle stays <0.60
  on the passing side. If either fails, revise — no new code advances noise.
- `eval/wsp_edit.py --dry-run` zero + mean on a dummy spec (validates value
  paths without writing weights).
- Re-verify both seals byte-identical (`--check` on both freeze scripts).

## 9. Risks — plus the strengthened caveat

- The two-sided screen may pass nothing, or pass only broadcast patterns
  (U412/U377-style). Mitigation: direction-specific candidate cap (≤1 per
  direction per loop); broadcast units deprioritized in favor of specific
  ones at equal AUC (recorded tie-break, not cherry-picking: specificity is
  stated before seeing generation results).
- Zeroing may break fluency where scaling did not. Mitigation: sanity 0-loops
  + frontier exact 7/10 gates already bind; mean fallback pre-registered.
- Mean-restoration needs pass means from the SAME path as the trial (D2-2):
  use HF-native `mean_pass` for HF trials. Mixing GGUF means into HF edits
  repeats the loop-1 path error — forbidden explicitly.
- Published caveat (binding, now evidence-backed twice): targeted ablation
  removes a failure direction; it does not add capability. If removal and
  restoration both fail at matched randoms, the program's honest output is
  the disconfirmation, not another loop.
