# crucible WSP — mode verdict: repetition loops at 135M/×2.0 are not surgically editable

All probe work stayed probe-side; the holdout (`5a51cfb9`) was never touched
and the single-shot scoring budget is fully unspent. That seal is the most
valuable artifact of this mode — it transfers intact to the next failure mode.

## Record (math probe, base 18/30 = 60.0%)

| loop | edit (weights, fraction of 134.5M) | result | verdict |
|---|---|---|---|
| 1 | L27 [100,396,507] ×2.0 (1728, 0.0013%) | 15/30, frontier 6/10 (f-add3 regressed) | NOISE + REJECT |
| 1b | pair-507-100 (1152) | 16/30 | NOISE |
| 2 | L13/U239 ×2.0 (576, 0.00043%) | 15/30, ties best L13 random | NOISE |
| 2 | L27/U396 ×2.0 (576) | 16/30 | NOISE |
| 2 | L13 randoms ×2.0 (3×) | 16/30, 15/30, 19/30 | band |
| 3 | L13/U59 ×2.0 (576) | 16/30 | NOISE |
| 3 | L13/U523 ×2.0 (576) | 18/30 | NOISE |
| 4 | L11/U50 ×2.0 (576) | 19/30, 0 fixes | NOISE |
| 4 | L11 randoms ×2.0 (3×) | 15/30, 17/30, 16/30 | band |

Tested: both AUC-1.0 units (239, U50), AUC 0.97/0.95 units (U59, U523),
AUC-0.91 U396, late-stack combos, dose ×1.5–×3.0 pilots. Every edit fixes
0–4 probe items while breaking 0–2, netting −10pp to +3pp — the same range
as same-size randoms, which fix the same "owned" items.

## Conclusion

Firing correlates (d up to 3.22, AUC up to 1.0 with shuffle ≈ 0.5) do not
imply causal leverage at single-column ×2.0 scale on this probe. Either the
loop attractor is distributed beyond single-col reach, or n=30 cannot resolve
a surgical effect from random-edit variance (SD ≈ 2.7 items ≈ 9pp). Both
readings forbid spending the holdout here.

## Pivot (proposal, not started)

Next failure mode must show a bigger, cleaner handle before any Stage 1 is
written: candidate observable deltas already in-repo are the ModelDuck code
prompt-echo/template repetition (near-threshold in base-hf traces) and the
frontier copy-loop items (f-rec1 loops under base). A new Stage 1/2 will be
proposed separately; no holdout IDs from any mode are reused without a fresh
freeze audit.

## Provenance ledger (all weight dirs pruned; reproducible from spec + base rev)

| tag | layer/matrix/cols | value | old col norms | edit sha |
|---|---|---|---|---|
| boost-507 | L27 down [100,396,507] | ×2.0 | 5.412689, 5.093789, 4.834547 | 04975722 |
| boost-rand-2003 | L27 down [230,1143,1460] | ×2.0 | 4.832252, 4.824306, 4.808390 | eda5a606 |
| boost-rand-2004 | L27 down [10,1074,1233] | ×2.0 | 5.124942, 4.816660, 5.219053 | cde000af |
| safe-stack | L13 [239] + L27 [396] | ×2.0 | 3.869089; 5.093789 | 27b10887 |
| abl-396 | L27 down [396] | ×2.0 | 5.093789 | 04294771 |
| l13-239 | L13 down [239] | ×2.0 | 3.869089 | b47b5408 |
| l13-rand-2005 | L13 down [922] | ×2.0 | 6.326708 | 508ec120 |
| l13-rand-2006 | L13 down [1136] | ×2.0 | 4.305862 | 31b944e8 |
| l13-rand-2007 | L13 down [415] | ×2.0 | 3.365996 | bf676c3f |
| l13-u59 | L13 down [59] | ×2.0 | 5.740314 | a5241a34 |
| l13-u523 | L13 down [523] | ×2.0 | 4.516387 | a9667907 |
| l11-u50 | L11 down [50] | ×2.0 | 4.360077 | 7a5929a8 |
| l11-rand-6001 | L11 down [678] | ×2.0 | 4.771048 | 70471cef |
| l11-rand-6002 | L11 down [358] | ×2.0 | 4.966588 | 084b0fd0 |
| l11-rand-6003 | L11 down [588] | ×2.0 | 5.286661 | 82e42b9c |

## Housekeeping

All evaluated weight dirs under `runs/wsp/edited/` pruned after scoring
(specs + SHAs + old norms retained above and in `edit.json` copies recorded
in loop docs; any edit reproducible from spec + base rev `12fd25f7`). Probe
gens and scores retained under gitignored `runs/wsp/`.
