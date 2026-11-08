# WSP5b results - 3% activation edit wins one fresh test pair

Status: **PASS, clean fresh-test win.** Test A improves, Test B is unchanged,
combined and check rate improve, and quality/GB rises. The edit is a 3%
activation-guided structural MLP prune.

## Pre-registered rule

The two WSP5b tests were frozen before the candidate was scored. A clean win
requires: Test A pass rate does not fall, Test B pass rate does not fall, check
rate does not fall, and quality/GB rises. Candidate selection used the spent
WSP5 pair and the train2 dev slice, not WSP5b.

## Frozen tests

- Test A (target): 10 new skill-family items, `data/wsp5b-a.manifest.json`.
- Test B (retention): 10 new control/retention items,
  `data/wsp5b-b.manifest.json`.
- Pin: `data/wsp5b.pin.json`.
- All references pass; overlap with the suite, train2, corpus, v7, v8, and
  WSP5 is zero.

## Candidate selection (dev only)

The spent WSP5 pair was used as dev after its own result was recorded:

| edit | A (dev) | B (dev) | combined | decision |
|---|---:|---:|---:|---|
| 2% activation | 3/10 | 9/10 | 12/20 | mixed |
| 3% activation | 4/10 | 8/10 | 12/20 | **chosen: best A** |
| 3% + 30% digit/prime protection | 4/10 | 8/10 | 12/20 | no change |
| 5% activation | 3/10 | 9/10 | 12/20 | mixed |

The 3% edit removed 3,504 neurons (146 per layer), leaving 4,718 of 4,864;
the model is 484.6M params and the F16 GGUF is 975,318,976 bytes vs
994,157,088 (-1.9%).

## Fresh WSP5b result

| arm | A target | B retention | combined | checks | q/sec | q/GB |
|---|---:|---:|---:|---:|---:|---:|
| base F16 | 3/10 | 7/10 | 10/20 (50%) | 40/60 (66.7%) | 2.472 | 54.00 |
| **3% activation** | **4/10** | **7/10** | **11/20 (55%)** | **43/60 (71.7%)** | 2.761 | **60.57** |

- Test A: **+1 item**, checks 17/30 -> 20/30.
- Test B: **unchanged**, 7/10 and 23/30 checks; no item or check changed.
- Combined: +1 item, +3 checks.
- Quality/GB: 54.00 -> 60.57 (**+12.2%**); the file is 1.9% smaller.
- Quality/sec: 2.472 -> 2.761; the bootstrap intervals overlap, so speed is
  not claimed.

## Item flips (Test A)

```text
gains:      w5b-a-encode-pairs (0/3 -> 3/3)
            w5b-a-decode-pairs (1/3 -> 3/3)
            w5b-a-factor-list  (2/3 -> 3/3)
losses:     w5b-a-common-prefix (3/3 -> 1/3)
            w5b-a-filter-prefix (3/3 -> 0/3)
check-only: w5b-a-capitalize-starts (1/3 -> 2/3)
            w5b-a-run-count (1/3 -> 2/3)
```

The win is a net improvement, not a uniform one: 3 gains and 2 losses on Test
A. Test B is exactly unchanged. The target gains transfer to fresh instances;
the retention loss seen on the spent WSP5 pair did not transfer.

## Evidence files

- Scores: `runs/wsp5b-base.json`, `runs/wsp5b-act03.json`.
- Saved texts: `runs/gens/wsp5b-base.json`, `runs/gens/wsp5b-act03.json`.
- Edit log: `runs/wsp5-edit-wsp5b-act03.json`.
- Model manifest: `data/wsp5b-act03.manifest.json`.
- Tests: `data/wsp5b-a.manifest.json`, `data/wsp5b-b.manifest.json`,
  `data/wsp5b.pin.json`.

## Verdict

This is the first manual **weight edit** in the WSP5 cycle that improves a
fresh target test without regressing retention: A +1, B unchanged, combined
+1, checks +3, quality/GB +12.2%. The model removes 3% of MLP neurons by
activation importance. The test pair is small (10 items each), and Test A has
item churn, so the claim is a narrow net gain, not a uniform capability
improvement.

## Limitations

1. Test A gains 3 and loses 2; the net is +1 item.
2. Test B is unchanged but small (10 items).
3. Quality/sec is not claimed; only per-GB and item/check counts.
4. The edit was chosen on the spent WSP5 pair; WSP5b was the fresh decision
   test and was scored once per arm.
