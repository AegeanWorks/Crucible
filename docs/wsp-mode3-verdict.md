# crucible WSP mode-3 — verdict: removal is inert; single-column edits exhausted

All probe work stayed probe-side; both holdout seals (`5a51cfb9`,
wsp2 second seal) were never touched and all single-shot scoring budgets are
fully unspent. Those seals transfer intact to any future work.

## Record (mode-3 loop-1; HF trial path, HF base 22/39 = 56.4%)

| edit (576 weights ≈ 0.00043% each) | result | verdict |
|---|---|---|
| L4/U412 zero (sha `839e03b2`) | 22/39 = base, 0 fixed / 0 broke, 2 texts moved | NOISE |
| L3/U292 zero (sha `ad4c3f0a`) | 22/39 = base, 0 fixed / 0 broke, 1 text moved | NOISE |
| L4 zero randoms (8001-8003) | 22 / 22 / 22 | controls |
| L3 zero randoms (8101-8103) | 22 / 22 / 22 | controls |

## Conclusion

Removal — the last coherent untested intervention class — moves at most 2
texts and flips zero outcomes. Combined record, three modes:
8 analyst-best single-col edits + 1 pair + 1 triple + 1 stack, two value
semantics (×2.0 scale-up, zero removal), two trial paths, two failure modes:
the fail rate never moved beyond ±1 item of base except inside matched
random bands, which span 50–64%. Firing strength (AUC up to 1.0, |d| up to
3.6) never predicted causal leverage; screen path never transferred to
trial path without loss; value semantics never mattered. The remaining
untried cells (upstream-mapping restoration, mean-centering, lower passers,
more combos) are all weaker variants of tested nulls or need new harness —
running them would be fishing, not programming. Mode 3 closes after one loop.

## What would reopen this program (none authorized)

1. Upstream-mapping restoration harness (edit the drivers, not the driven) —
   needs its own Stage 1/2; the current tooling cannot express it.
2. A failure mode with a bigger handle (near-100% base rate) where a ±9pp
   noise floor does not swallow every edit.
3. A different model scale where single columns carry more behavior
   (untested assumption, stated as such — not a recommendation).

## Housekeeping

All loop-1 weight dirs pruned after scoring (specs retained; every edit
reproducible from spec + base rev `12fd25f7`). Provenance ledger: u412-zero
`839e03b2`, u292-zero `ad4c3f0a`, L4 randoms `b5280995`/`3752a4d6`/`a5a812fa`
(cols 1197/1121/484), L3 randoms `e7ab3cf8`/`bf197944`/`2df6a673`
(cols 694/1054/1386). Probe gens and scores retained under gitignored
`runs/wsp/`.
