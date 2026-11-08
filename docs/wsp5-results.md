# WSP5 results - manual edits on two frozen tests

Status: **Q8_0 clean efficiency win; activation prune mixed; weight-norm prune
rejected.** Both tests were frozen before the edits. The base was scored once;
the Q8_0, activation, and random arms each got one pass.

## The two tests

| test | items | what it checks | frozen manifest |
|---|---:|---|---|
| A target | 10 | skill families (suffix, runs, initials, sentence case, factors, longest run) | `data/wsp5-a.manifest.json` |
| B retention | 10 | control/retention families (digit root, Caesar, nth prime, mode, arrays) | `data/wsp5-b.manifest.json` |

Both manifests were written by `scripts/freeze_wsp5_tests.mjs` after every
reference passed `evaluateResponse` and the ID/prompt overlap audit returned
zero. The pin is `data/wsp5.pin.json`.

## Results

| arm | A target | B retention | combined | check | mem GB | q/sec | q/GB |
|---|---:|---:|---:|---:|---:|---:|---:|
| base F16 | 2/10 | 10/10 | 12/20 (60%) | 45/60 (75%) | 0.926 | 2.389 | 64.79 |
| **Q8_0** | **2/10** | **10/10** | **12/20 (60%)** | **45/60 (75%)** | **0.495** | 1.974 | **121.21** |
| activation 5% prune F16 | 3/10 | 9/10 | 12/20 (60%) | 45/60 (75%) | 0.897 | 2.571 | 66.89 |
| random 5% prune F16 | 0/10 | 7/10 | 7/20 (35%) | 33/60 (55%) | 0.897 | 2.392 | 39.02 |

Q8_0 is **item-for-item and check-for-check identical to base**: the
`outcomes` and `outcomeChecks` diff is empty for both tests. The file is
531,068,448 bytes versus 994,157,088 bytes (**46.6% smaller**), so quality/GB
rises from 64.79 to 121.21 (**+87.1%**). Quality/sec falls from 2.389 to 1.974;
the two q/sec bootstrap intervals overlap, and the q/GB point estimate is the
deterministic result of identical quality on a smaller file.

Activation-guided pruning is a **mixed** surgical result: it fixes
`w5-a-factor-sum` (1/3 -> 3/3) but breaks `w5-b-digit-root` (3/3 -> 2/3).
Target +1, retention -1, combined flat, q/GB +3.2%. It does not meet the clean
win rule. The matched random prune is much worse (A 0/10, B 7/10), so the
activation criterion is carrying real signal, but the retention cost is real
too.

## Rejected arm: weight-norm prune

A 5% weight-norm prune looked plausible (478.4M params, 962.8 MB GGUF) but the
dev gate collapsed: **3/20 vs base 10/20** on the balanced train2 slice, with
broken code at the HF level (`sumTo` returned the buggy function; `gcd`
returned `a % b`). It was rejected before the two frozen tests. This is the
recorded negative that forced the activation criterion.

## Dev gate for the activation prune

The 20-id train2 dev slice (10 base passes, 10 base fails) moved
10/20 -> **12/20** under activation pruning (checks 46/72 -> 50/72), so it
advanced to the two frozen tests. The weight-norm prune moved the same slice
to 3/20 and was rejected.

## Evidence files

- Scores: `runs/wsp5-base.json`, `runs/wsp5-q8.json`,
  `runs/wsp5-act05.json`, `runs/wsp5-rand05.json`.
- Saved texts: `runs/gens/wsp5-<tag>.json`.
- Model manifest: `data/wsp5-q8.manifest.json`.
- Edit logs: `runs/wsp5-edit-wsp5-act05.json`,
  `runs/wsp5-edit-wsp5-prune05.json`, `runs/wsp5-edit-wsp5-rand05.json`.

## Verdict

The manual Q8_0 edit is a clean efficiency win on the two frozen tests:
**identical quality, 46.6% smaller, quality/GB +87.1%**. The surgical
activation prune is a mixed result and is not claimed as a win. The
weight-norm prune and random prune are rejected. The tests are small (10 items
each), so item-level CIs are wide; the Q8 quality match is exact, and the size
change is exact.

## Limitations

1. Q8_0 is compression, not a weight-space capability edit; it cannot improve
   task accuracy.
2. The activation prune's target +1 / retention -1 is within n=10 noise.
3. Quality/sec is lower for Q8_0 on this host; the claim is per-GB, not speed.
4. The two tests are fresh but small; no broad coding claim is made.
