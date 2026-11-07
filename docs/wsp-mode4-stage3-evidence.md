# crucible WSP mode-4 — Stage 3 evidence (M2: analyst legs + pre-registration)

All probe-side; holdout (`ae3f9740`) untouched, no edits built, no holdout gens.

## M1 recap (committed `dfb6ab7`)

Freeze `ae3f9740`: probe 30 math (25 hard + 5 anchors) + 9 sanity; holdout
40 (34 + 6). GGUF reproducer: exact 3/34 (fail 91.2%), n_pass=3 (anc-005 +
san-c02 + san-r01), loops 5/39. Kill gate met exactly.

## M2 analyst legs (HF-native screen, GGUF-trial texts — forward-only)

- `analysts/wsp4_diff.py` → `runs/wsp/wsp4-diffs.json`: 34 scored (5
  non-numeric sanity skipped), fail=31/pass=3. Top L2/U546 d=+3.2426
  removal. Full 17280-dim (30×576) Cohen-d screen, top-100 prefilter,
  direction-reported.
- `analysts/wsp4_probe.py` → `runs/wsp/wsp4-probe-auc.json` (full 100 rows
  saved after a one-line output fix, re-ran): 24 two-sided passers
  (strength>0.70, same-side shuffle<0.60), 12 removal-type candidates.
  L2/U546 AUC 1.0 BUT shuffle 0.7634 → excluded (recorded small-n artifact).
  U260 broadcast direction recurs across L4–L9 (auc 0.935–0.946) —
  deprioritized per the mode-3 specificity tie-break.
- Only layer with ≥2 removal passers: **L3 (U574 0.968 / U120 0.946 /
  U260 0.946)**. D4-3 satisfied without the NO-GO fallback.

## Pre-registration (committed before any edit)

`docs/wsp-mode4-loop1-prereg.md`: pair L3 [574,120] zero
(`wsp4-pair-l3-574-120`, 1152 weights ≈0.00086%) vs 3 matched L3 pair-zero
randoms (seeds 9001–9003). HF-base gate → probe patch gate (≥10pp vs base,
≥5pp vs best random, frontier held, sanity 0 loops) → human-gated holdout
once. Weight budget loop-1 total: 4608 (0.0034%), each logged in edit.json.

## Open items (M3/M4, not started)

M3: `eval/wsp4_gen_hf.py --tag base` HF-base gate; build 4 specs; HF probe
gens; patch-gate verdict. M4 (probe pass only): `eval/wsp4_gen_holdout_hf.py`
× 5 tags + `WSP4_APPROVER=human eval/wsp4_score_holdout.sh` once each —
requires a human hand on the approver variable; the agent prepares but never
self-approves.
