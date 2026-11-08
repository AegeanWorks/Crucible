# v7 significance audit - no row overlap, but trained-family items

The user's concern is correct in substance and needs a precise answer.

## What is not shared

`runs/corpus/run8.combined.json` has 396 rows: 76 verified real-code items and
320 synthetic rows (200 skill + 120 retention). Against the 20 v7 items:

```text
idOverlapTrain2:        []
idOverlapCorpus:        []
suiteIdOverlap:         []
promptOverlapCorpus:    []
promptOverlapTrain2:    []
```

No v7 item row, ID, exact prompt, or normalized prompt was trained on.

## What is shared

The 10 **skill** v7 items are fresh instances of the eight skill families used
by the synthetic curriculum (suffix, RLE encode/decode, initial-count/words,
sentence-case, factor-sum/count). The other 10 v7 items are 4 retention
families (digital root, Caesar, nth prime, array mode) plus 6 untrained
controls. The retention families were also trained, through the 120-row
retention mix. So v7 is:

- a valid **held-out-instance** test for every trained family;
- **not** an out-of-distribution coding test.

The +5 decomposes exactly by training exposure:

| subset | trained? | base | run8b | flips |
| --- | --- | --- | --- | --- |
| skill families (10) | yes | 4/10 | 7/10 | +3, 0 losses |
| retention families (4) | yes | 2/4 | 4/4 | +2, 0 losses |
| untrained controls (6) | no | 6/6 | 6/6 | 0 |
| total (20) | mixed | 12/20 | 17/20 | +5, 0 losses |

The five gains are `v7-shared-tail`, `v7-pack-runs`, `v7-fix-clause`,
`v7-reduce-digits`, and `v7-shift-letters`: all in trained families. The six
untrained controls did not move. That is a real curriculum effect, but it does
**not** establish broad coding improvement.

## Significance

- Exact McNemar for 5/0 discordant pairs: p=0.0625 two-sided (0.03125 one-sided).
- Wilson 95% rate intervals overlap: base [38.7, 78.1], run8b [64.0, 94.8].
- Quality/sec intervals separate: base [2.039, 4.077], run8b [6.144, 10.36].
- Quality/GB intervals overlap: base [43.2, 86.39], run8b [75.59, 107.99].

The item gain is suggestive, not significant at 0.05. The efficiency gain is
real but partly a slower-per-token, higher-correctness trade-off.

## Consequence

v7 remains a valid scoped result: the curriculum teaches new instances of the
trained families, and the retention mix removed the four v6 regressions while
leaving the six untrained controls intact. A broad claim requires an
out-of-family holdout that shares neither rows nor task families with the
training corpus. The v8 diagnostic was frozen for that test but is retired
unscored because its one-shot pass was interrupted with no persisted output;
see `docs/run8-stage3-evidence.md` and ADR-051.
