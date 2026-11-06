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

## M2 — reproducer (pending)

Committed probe through the GGUF path once:
`node eval/wsp_gen_gguf.mjs --manifest data/wsp2-probe.manifest.json --out runs/wsp/wsp2-probe-base.json`
then `python eval/wsp2_score.py --gens … --probe data/wsp2-probe.manifest.json`.
Gate: union fail ≥50% (throwaway measured ~70%; committed rerun must confirm).
Kill below 50% — no analyst work advances on a dead probe.
