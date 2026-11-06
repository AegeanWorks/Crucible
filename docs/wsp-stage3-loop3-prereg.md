# crucible WSP — loop-3 pre-registration (written BEFORE generating)

Probe-side only. Holdout untouched and unspent. This file is committed before
any loop-3 generation runs, so the candidate set and promotion rule cannot be
fit to results.

## Why loop-3 exists

Loops 1-2 showed single-col ×2.0 edits moving loop-rate ±10pp — inside
random-edit variance (l13-239 ties rand-2006 at 15/30; rand-2005/2006 fix the
same "owned" items). The HF analyst leg (`runs/wsp/probe-hf.json`, n=30,
18 fail / 12 pass) passes exactly 11/100 units (real AUC>0.70 AND
shuffle<0.60). Only ONE of them (L13/U239) has a full generation test. Loop-3
tests the next-best untested passers instead of fishing the full top-100.

## Candidates (fixed set, no additions this loop)

| candidate | AUC / shuffle | d | why |
|---|---|---|---|
| L13 down_proj U59 ×2.0 | 0.9722 / 0.5926 | +2.47 | 3rd-best passer; L13 shares the loop-2 random band → 1 run, zero new control cost |
| L13 down_proj U523 ×2.0 | 0.9537 / 0.5093 | +2.21 | 6th passer, lowest shuffle in list; same band |

Explicitly deferred (loop-4 material, NOT this loop): L11/U50 (AUC 1.0, needs
own random family), L24/U95, L16/U8, L17/U8, L16/U450, L16/U59, L1/U524,
L19/U475. Suppression-direction diff leaders (L22/U515, L19/U507) are NOT
candidates: they failed the AUC screen, and D3 forbids editing without it.

## Controls (already exist, genuinely matched)

l13-rand-2005/2006/2007: same layer (L13 down_proj), same size (1 col),
same value (×2.0), band 16/30, 15/30, 19/30. No new random runs.

## Promotion rule (frozen win rule, unchanged)

Full 39-item probe run per candidate, scored by `eval/wsp_score.py`:
≥10pp loop cut vs base (18/30) AND ≥5pp vs best random (15/30 → must reach
≤13/30) AND math exact not worse than 0/30 AND sanity 0/9 AND frontier 7/10
with zero regressions (`eval/wsp_frontier.json` battery). Frontier runs only
for a probe-passing candidate (economy gate). Anything else is NOISE and
spends no holdout.

## Budget

2 full probe gens (~6 min each) + 0 random gens + ≤2 frontier batteries.
Weight dirs reproducible from specs + base SHA; SHAs recorded at apply time.

## Commands (planned)

- `python eval/wsp_edit.py --spec runs/wsp/edited/l13-u59.spec.json --tag l13-u59 [--dry-run]`
- `python eval/wsp_edit.py --spec runs/wsp/edited/l13-u523.spec.json --tag l13-u523 [--dry-run]`
- background: `wsp_probe_hf_shard.py --tag l13-u59 --threads 7` then `--tag l13-u523`
  (VARIANTS extended with the two tags; scratch only, probe IDs only)
- `python eval/wsp_score.py --gens runs/wsp/hf-full-<tag>.json --probe data/wsp-probe.manifest.json`
- conditional: frontier gens + `python eval/wsp_frontier_score.py`
