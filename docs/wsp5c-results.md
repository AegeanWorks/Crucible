# WSP5c results - larger confirmation FAILS for the 3% activation edit

Status: **target confirmation failed.** The 3% edit does not improve the
30-item target test. The WSP5b 10-item A gain did not replicate. The edit is an
efficiency/retention-neutral result, not a manual target-performance win.

## Frozen tests

- Test A (target): 30 fresh skill-family items, `data/wsp5c-a.manifest.json`.
- Test B (retention): 30 fresh control/retention items,
  `data/wsp5c-b.manifest.json`.
- Pin: `data/wsp5c.pin.json`.
- All references pass; overlap with the suite, train2, corpus, v7, v8, WSP5,
  and WSP5b is zero.

The candidate was the same 3% activation-guided MLP prune used in WSP5b, not a
new edit. The pre-registered bar was **Test A +3 items with no Test B
regression**.

## Result

| Arm | A target | B retention | Combined | Checks | Size | q/GB |
|---|---:|---:|---:|---:|---:|---:|
| Base F16 | 9/30 | 23/30 | 32/60 (53.3%) | 131/180 (72.8%) | 994 MB | 57.56 |
| 3% activation | 9/30 | 24/30 | 33/60 (55.0%) | 132/180 (73.3%) | 975 MB | 60.57 |

- Test A: **flat**, one gain (`w5c-a-factor-sum-1`) and one loss
  (`w5c-a-common-prefix-2`); exact McNemar p=1.0.
- Test B: +1 item (`w5c-b-mode-1`), no losses; p=1.0.
- Combined: +1 item, +1 check, quality/GB **+5.2%**, file **1.9% smaller**.

## Verdict

**FAIL** against the pre-registered target rule: A did not gain +3; it gained
zero net items. The WSP5b 10-item result (A 3/10 -> 4/10) was underpowered and
its +1 target item did not replicate on 30 items. The 3% edit is not a manual
target-performance win.

What survives: the edit is a small efficiency/retention-neutral update (B +1,
checks +1, q/GB +5.2%, size -1.9%). It does not justify a target-improvement
claim. The earlier Q8_0 compression result remains the only clean manual
efficiency win (item-identical, quality/GB +87.1%).

## Item flips

```text
A gain:  w5c-a-factor-sum-1
A loss:  w5c-a-common-prefix-2
B gain:  w5c-b-mode-1
B loss:  none
```

## Test-size lesson

The 10-item pair gave a directional +1 A result; the 30-item pair showed it
was noise. This is exactly why the larger pair was frozen before scoring. The
minimum for the next manual target claim should be 30 items per test, with a
pre-registered effect (>= +3 A) and exact McNemar.

## Evidence files

- Scores: `runs/wsp5c-base.json`, `runs/wsp5c-act03.json`.
- Saved texts: `runs/gens/wsp5c-base.json`, `runs/gens/wsp5c-act03.json`.
- Model manifest: `data/wsp5c-act03.manifest.json`.
- Tests: `data/wsp5c-a.manifest.json`, `data/wsp5c-b.manifest.json`,
  `data/wsp5c.pin.json`.
