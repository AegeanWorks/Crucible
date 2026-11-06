# crucible WSP — Stage 4 CHECK (re-run from recorded hashes, no fixes)

Scope: check only. No new edits, no holdout scoring, no holdout reads.
Holdout stays sealed; single-shot scoring unspent. Failure sent back to
implementation per the stage rule (report, do not fix during checking).

## 1. Fresh-state reproduction

- `git log --oneline -3` → `e1bc00a` Stage 3 head, tree clean after commit.
- Sealed hash: `.sealed/wsp-holdout.ids.json` SHA256
  `5A51CFB901F447BF7509A45CAF501E2E51EBF5F48EE60EEB04B3F0FFC5896EEB`
  matches committed `data/wsp-holdout.sha256` (`5a51cfb9…`). Seal intact.
- No holdout gens exist (`runs/wsp/holdout-*.json`: none).
  No holdout scores exist (`runs/wsp/score-*-holdout.json`: none).
  Nothing was spent in this check.

## 2. Gates re-run (commands + results)

- `node scripts/freeze_wsp_split.mjs --dry-run` →
  `probe=30+3cal+9san holdout=40 overlap=0` (green).
- `node --test tests/wsp.test.mjs tests/wsp_verdict.test.mjs` →
  13 pass / 0 fail (verdict fixtures pin the win rule to `configs/wsp.yaml`).
- `python analysts/payload_audit.py --since 0` → `violations=0`.
- `python aikit.py check crucible` → 4/4 (test, hygiene, guidelines, secrets).
- Deterministic re-scores (probe-side only, no generation):
  - `python eval/wsp_score.py --gens runs/wsp/hf-full-base.json
    --probe data/wsp-probe.manifest.json` → 18/30 loops = 60.0% (reproduces).
  - `python eval/wsp_frontier_score.py --gens runs/wsp/frontier-base.json` →
    7/10 exact (70.0%), loops 2.
  - `python eval/wsp_frontier_score.py --gens runs/wsp/frontier-boost-507.json` →
    6/10 exact (60.0%), loops 2 — f-add3 (37+48) regressed 85 RIGHT → 95 WRONG.

## 3. Numbers against the frozen win rule (≥10pp vs base AND ≥5pp vs best
of 3 randoms, exact not worse, sanity drop ≤2pp)

| tag | math loops | vs base 60.0% | vs best random | exact | verdict |
|---|---|---|---|---|---|
| base | 18/30 (60.0%) | — | — | 0/30 probe; frontier 7/10 | ref |
| boost-507 (L27 down [100,396,507] ×2.0) | 15/30 (50.0%) | −10.0pp (bar met exactly) | −3.3pp vs 53.3% best-of-2 | probe 0/30 held; frontier 6/10 REGRESSED | NOISE + REJECT |
| boost-rand-2003/2004 (×2.0) | 63.3% / 53.3% | — | band shows edit inside random variance | frontier random 7/10 held | control |
| pair-507-100 (full 39) | 16/30 (53.3%) | −6.7pp | 0.0 vs 53.3% | 0/34 | NOISE |

The committed verdict fixture already pins this:
`boost-507 vs two randoms is NOISE` and `correctness regression is REJECT`.

## 4. Verdict: FAIL — sent back to implementation

- The edit beats base on loops by exactly the bar but does NOT beat the
  best random (−3.3pp < 5pp) once the second random (53.3%) is counted.
- The edit breaks a previously-correct trivial addition on the frontier
  battery (f-add3), which the win rule ("exact not worse") turns into
  REJECT regardless of the loop delta.
- Evidence backs the exact edited units (spec `runs/wsp/edited/boost-507.spec.json`,
  3 cols = 3×576 = 1728 weights ≈ 0.0013% of 134.5M — budget counted), but the
  effect is combinatorial (no single col carries it) and the damage is too.
- No holdout was spent because no probe-passing edit exists; spending the
  single-shot scoring on a probe-NOISE / frontier-REJECT candidate would
  invalidate the run for nothing.

## 5. Reproduction steps (for the implementation loop)

1. `git -C projects/crucible log --oneline -1` → `e1bc00a`, `git status --short` clean.
2. `node scripts/freeze_wsp_split.mjs --dry-run` (expect overlap 0).
3. `node --test tests/wsp.test.mjs tests/wsp_verdict.test.mjs` (expect 13/13).
4. `python eval/wsp_score.py --gens runs/wsp/hf-full-base.json --probe data/wsp-probe.manifest.json` (expect 60.0%).
5. `python eval/wsp_frontier_score.py --gens runs/wsp/frontier-boost-507.json` (expect 6/10 with f-add3 wrong).
6. Confirm `runs/wsp/score-*-holdout.json` absent before any new work.

Next implementation must produce an edit that (a) clears BOTH loop bars on
probe against best-of-3 randoms, AND (b) holds frontier exact 7/10 with zero
regressions, before any human-gated holdout look. Per the ownership map, target
one loop owner at a time (001 vs 003/022 vs 009) and gate each stack on the
frontier before combining — the damage, like the fix, is combinatorial.
