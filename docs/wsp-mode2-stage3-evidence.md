# crucible WSP mode-2 — Stage 3 evidence log (probe-side until human-gated holdout)

Revised plan: `docs/wsp-mode2-stage2-verify.md` D2-1–D2-4. Regime: exact
non-compliance primary, loop co-signal; one identical generation path per
comparison; frontier copy items as exact-required sanity pins; frozen bars
(≥10pp vs base, ≥5pp vs best random); ≤2 pre-registered candidates per loop;
single human-gated holdout scoring. Milestone plan: crucible-wsp2 [1/6].

## M1 — freeze + harness (landed)

- `scripts/freeze_wsp2_split.mjs` (new): 30 copy probe with verbatim answers
  + shared 9 sanity + 40 fresh copy holdout; overlap audits cover duck suite,
  intra-split, and mode-1 ID prefixes; `--dry-run/--check/--help` never
  write; unknown flags exit 2; re-freeze needs `WSP2_ALLOW_REFREEZE=human`.
- Freeze: `probe=30+0cal+9san holdout=40 overlap=0 sealed-roundtrip=ok`;
  `--check` green. Seal `.sealed/wsp2-holdout.ids.json` (gitignored) + hash
  `data/wsp2-holdout.sha256` committed; manifest `data/wsp2-probe.manifest.json`
  committed. Mode-1 seal untouched (`5a51cfb9` re-verified via `--check`).
- `eval/wsp2_score.py` (verbatim exact + loop flags + fail rate, self-writes
  `.score.json`, wsp2-ID gate exit 2), `eval/wsp2_score_holdout.py` +
  `eval/wsp2_score_holdout.sh` (WSP2_APPROVER=human, single-shot refuse).
- `tests/wsp2.test.mjs` (4 tests: counts, seal/hash roundtrip, detector,
  mode-1 disjointness), `scripts/verify_wsp2.sh`,
  `configs/wsp.yaml` wsp2 block (kill floor 50/95, seeds 7001-7003),
  `package.json` freeze:wsp2 + verify:wsp2, guards sealed-list extended,
  README mode-2 section + npm line.
- Gates: `node --test tests/wsp2.test.mjs` 4/4; full `node --test tests/`
  green; payload audit 0; aikit 4/4.

## M2 — reproducer (landed, gate passed)

Committed probe through the GGUF path once:
`node eval/wsp_gen_gguf.mjs --manifest data/wsp2-probe.manifest.json --out runs/wsp/wsp2-probe-base.json`
then `python eval/wsp2_score.py --gens … --probe data/wsp2-probe.manifest.json`.
Result: fail 24/39 = 61.5% (copy-only 20/30 = 66.7%, loops 1; sanity 0 loops,
exact 5/9). Union-fail gate (≥50%) PASSED on the committed artifact
(throwaway measured ~70%; committed 66.7% — consistent).
Copy fails: 001, 002, 003, 006, 008, 010, 011, 012, 016, 017, 018, 019, 020,
021, 022, 023, 024, 025, 027, 030 (mostly meta-chatter/refusal/reformat, not loops).

## M3 — analyst legs (landed)

`python analysts/wsp2_diff.py --gens runs/wsp/wsp2-probe-base.json --probe data/wsp2-probe.manifest.json --out runs/wsp/wsp2-diffs.json --copy-only`
→ n=30, fail=20, pass=10. Top diffs are a NEGATIVE-d suppression direction
(L24/U437 d=−3.60, L25/U437, L23/U437, L24/U411, L25/U411) — the union-fail
analogue of mode-1's late-stack suppression.
`python analysts/wsp2_probe.py --diffs … --gens … --probe … --out runs/wsp/wsp2-probe-auc.json --copy-only`
→ 41/100 pass (real>0.70, shuffle<0.60). Best: L27/U377 (AUC 0.975/shuf 0.41),
L12/U233 (0.97/0.425), L14/U318 (0.965/0.335), L28/U377 (0.96).
Known screen limitation (recorded, not fixed mid-implementation): one-sided
AUC passes only positive-d units; the suppression direction (negative d)
cannot pass by construction. Candidates come from the pass list per D3;
a two-sided amendment, if ever needed, is a plan change for a later loop,
not a mid-loop edit.
