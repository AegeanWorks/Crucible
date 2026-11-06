# crucible WSP mode-2 loop-2 results (against `wsp-mode2-loop2-prereg.md`)

Probe-side only. HF-direct trial path for all arms (D2-2). Fixed set, fixed
families, frozen promotion rule. Holdout untouched.

## Results (fail/39; HF base 22 = 56.4%; copy-only base 17/30)

| tag | fail | vs base | vs best family random | text-level effect | verdict |
|---|---|---|---|---|---|
| wsp2-l3-u292 (U292 ×2.0, sha `22642872`, norm 4.476415) | 22 (56.4%) | 0.0pp (copy 17/30 = base, 0 fixed / 0 broke) | 0.0pp vs 7301/7302 (22) | 38/39 texts identical | NOISE |
| wsp2-l4-u412 (U412 ×2.0, sha `82fed1e9`, norm 4.731776) | 23 (59.0%) | +2.6pp (copy 18/30, 0 fixed / 1 broke: 001) | worse than 7402 (22) | 36/39 identical | NOISE |
| L3 randoms 7301/7302/7303 (cols 689/1523/593) | 22 / 22 / 22 | — | band 56.4% (two byte-identical to base) | — | controls |
| L4 randoms 7401/7402/7403 (cols 616/257/5) | 22 / 22 / 22 | — | band 56.4% (7401≡7403 convergent) | — | controls |

All 8 weight files verified distinct. Fingerprint audit again confirms the
harness: edits move at most a few texts (or none) and never improve the fail
rate; randoms do the same, including cross-layer convergence (L4-7401 ≡ L4-7403;
cf. loop-1 L13-7001 ≡ L12-7102). Frontier not run (probe bar missed). No
holdout spend.

## Reading

Two loops, four analyst-best units (AUC 0.92–0.98), two trial paths: zero
improvements, one regression (u412 +1 fail), ten random controls spanning the
same band. The HF-native screen (50/100 passers) predicts firing, not leverage —
the same lesson as mode 1 and the GGUF-native screen. Single-column ×2.0 edits
do not steer verbatim compliance on this box at n=30 resolution.

## Commands run

- specs ×8 (`wsp2-l{3-u292,4-u412,3-rand-73xx,4-rand-74xx}`, cols
  292/412/689/1523/593/616/257/5) → `--dry-run` ×8 → apply (SHAs above).
- First launch shape (`foreach`+`break`) died silently with zero output;
  relaunched with the proven `; if ($?)` chain — all 8 wrote 39.
- `python eval/wsp2_score.py …` ×8; content-fingerprint + per-item fix/break
  audit vs base.
