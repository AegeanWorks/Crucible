# crucible WSP mode-3 — Stage 2 VERIFY (re-read against box + artifacts)

Stage 1: `docs/wsp-mode3-stage1-plan.md` (`224061d`). This is Stage 2:
verify before any implementation. No code written, no weights written
(zero/mean validated via `--dry-run` only), no generations run, no holdout
touched (either seal).

## 1. Two-sided backtest on committed artifacts (the core check)

Re-scored `runs/wsp/wsp2-probe-auc.json` (GGUF-path, n=30) and
`runs/wsp/wsp2-probe-auc-hf.json` (HF-native, n=30) with the two-sided rule
(max(AUC,1−AUC)>0.70, shuffle<0.60 same side / >0.40 flipped side):
**100/100 and 85/100 pass.** The screen as a gatekeeper is non-selective —
the top-100 prefilter already selected for separation, and the shuffle guard
excludes almost nothing (shuffles cluster 0.4–0.6 by construction).

## 2. Wrong assumption found (cheaply, as Stage 2 should)

"One-sided AUC>0.70 + shuffle<0.60 controls false discovery." It does not:
with n≈30 and a diff-prefiltered 100, 41–50% pass one-sided and ~85–100%
two-sided. The pass lists are descriptive (they point at directions), not
selective. The selectivity in this program has always come from the
pre-registration cap (≤2/loop) + best-of-family randoms + the frozen win
rule — Stage 3 now says so explicitly instead of implying the screen does it.

## 3. Revised rule (binding for Stage 3)

D3-amendment: screen is DIRECTIONAL. Candidates = top effect size per
direction family on the NATIVE path, shuffle-within-[0.4,0.6] sanity,
pre-registered ≤2 per loop (one removal, one restoration). Trial is the test.

Loop-1 slate under the revised rule (HF-native, best-first, ties noted):
- Removal: L4/U412 zero (AUC 0.9186, shuf 0.4344 ✓; broadcast caveat recorded).
- Restoration: L13/U101 pass-mean (1−AUC 0.8824, shuf 0.4615 ✓; U101 broadcasts
  13/10/9 — recorded). Alternatives on deck, not this loop: L6/U412,
  L2/U102, L20/U552, GGUF-suppression U437/U411 (wrong path for HF trial).

## 4. Tooling checks (all green, no writes)

- `eval/wsp_edit.py --cols 412 --layer 4 --value zero --dry-run` → valid plan.
- `eval/wsp_edit.py --cols 101 --layer 13 --value mean --dry-run` → valid plan.
- `node scripts/freeze_wsp_split.mjs --dry-run` → overlap 0 (mode-1 seal intact).
- `node scripts/freeze_wsp2_split.mjs --check` → hash ok (mode-2 seal intact).
- `node --test tests/` green; payload audit 0 (run with the commit gates).

## 5. Cheaper alternative adopted

The two-sided screen needs NO new forward passes: it re-scores committed
diffs/AUC rows (seconds, done above). Future loops screen by backtest first
and spend forward passes only to confirm a direction change — the analyst
budget drops from ~30 min to ~0 for re-screens.

Stage-2 verdict: plan REVISED as above. No implementation started.
Presenting for the record; Stage 3 implements exactly the revised plan.
