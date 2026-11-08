# WSP5 Stage 4 CHECK - manual edits, two frozen tests

Status: **PASS for the Q8_0 arm; mixed for the activation prune.** The Q8 edit
is item-for-item identical on both frozen tests and 46.6% smaller.

## Fresh-checkout setup

- Worktree `projects/crucible-wsp5-stage4` at `8f398e1`, clean before the
  check; removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (WSP5 scores, gens,
  regrades, edit logs, corpus).
- Grader rebuilt from git blobs at `b50d3bc` into
  `projects/modelduck-wsp5-stage4-pin`; `node_modules` junction to the
  installed ModelDuck dependencies.

## Gates

| Check | Result |
|---|---|
| `freeze_wsp5_tests.mjs --check` | ok A=10 B=10, hashes match |
| `freeze_v7_code.mjs --check` | ok 20 items refs 703b8303... |
| `freeze_v8_code.mjs --check` | ok 14 items refs 2ea95e37... |
| `npm run pin:verify` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/run-tests.mjs` | **119/119 pass** |
| WSP5 regrade base | **12/20, 20/20 agreement, 45/60 checks** |
| WSP5 regrade Q8_0 | **12/20, 20/20 agreement, 45/60 checks** |
| Q8 file size | **531,068,448 bytes = manifest** |
| Q8 file sha256 | **223236345bae... = manifest** |

The two tests were not re-decoded; saved texts were re-graded with the pinned
suite.

## Result

| Arm | A target | B retention | Combined | Check | mem GB | q/sec | q/GB |
|---|---:|---:|---:|---:|---:|---:|---:|
| Base F16 | 2/10 | 10/10 | 12/20 | 45/60 | 0.926 | 2.389 | 64.79 |
| **Q8_0** | **2/10** | **10/10** | **12/20** | **45/60** | **0.495** | 1.974 | **121.21** |

Q8_0 is item-for-item and check-for-check identical to base. The file is
**46.6% smaller** and quality/GB is **+87.1%**. The Q8 q/sec is lower
(1.974 vs 2.389); the claim is per-GB, not speed.

## Surgical arm

Activation-guided 5% pruning: A 3/10, B 9/10, combined 12/20, check 45/60,
q/GB 66.89 (+3.2%). It fixed `w5-a-factor-sum` but broke
`w5-b-digit-root`. The matched random prune scored A 0/10, B 7/10. The
weight-norm 5% prune was rejected on the dev gate (3/20 vs base 10/20). No
clean surgical win is claimed.

## Verdict

The manual Q8_0 edit meets the two-test bar: quality is unchanged on both
tests, the file is materially smaller, and per-GB improves 87.1%. The
surgical activation prune is a mixed trade-off, and the weight-norm/random
prunes are rejected.

## Limitations

1. Q8_0 is compression, not a capability edit.
2. The two tests are 10 items each; item-level CIs are wide.
3. The activation prune's +1/-1 is within n=10 noise.
4. Q8 q/sec is lower on this host; only per-GB is claimed.

## Exact commands

```sh
git worktree add --detach ../crucible-wsp5-stage4 8f398e1
node scripts/materialize_grader.mjs --commit b50d3bc --out ../modelduck-wsp5-stage4-pin
# junction ../modelduck-wsp5-stage4-pin/node_modules -> ../modelduck/node_modules
node scripts/run-tests.mjs
node scripts/freeze_wsp5_tests.mjs --check
node scripts/freeze_v7_code.mjs --check
node scripts/freeze_v8_code.mjs --check
npm run pin:verify
node scripts/regrade_wsp5.mjs --tag base
node scripts/regrade_wsp5.mjs --tag q8
```
