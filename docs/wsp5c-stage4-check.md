# WSP5c Stage 4 CHECK - larger confirmation FAILS the target claim

Status: **PASS for audit integrity; FAIL for the 3% target edit.** The larger
30+30 pair reproduces exactly and confirms that the WSP5b target gain did not
generalize.

## Fresh-checkout setup

- Worktree `projects/crucible-wsp5c-stage4` at `755ba26`, clean before the
  check; removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (WSP5c scores, gens,
  regrades, edit logs).
- Grader rebuilt from git blobs at `b50d3bc` into
  `projects/modelduck-wsp5c-stage4-pin`; `node_modules` junction to the
  installed ModelDuck dependencies.

## Gates

| Check | Result |
|---|---|
| `freeze_wsp5c_tests.mjs --check` | ok A=30 B=30, hashes match |
| `freeze_v7_code.mjs --check` | ok 20 items refs 703b8303... |
| `freeze_v8_code.mjs --check` | ok 14 items refs 2ea95e37... |
| `npm run pin:verify` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/run-tests.mjs` | **127/127 pass** |
| WSP5c regrade base | **32/60, 60/60 agreement, 131/180 checks** |
| WSP5c regrade act03 | **33/60, 60/60 agreement, 132/180 checks** |
| act03 file size | **975,318,976 bytes = manifest** |
| act03 file sha256 | **36d4170507e2... = manifest** |

## Result

| Arm | A target | B retention | Combined | Checks | q/GB |
|---|---:|---:|---:|---:|---:|
| Base F16 | 9/30 | 23/30 | 32/60 | 131/180 | 57.56 |
| 3% activation | 9/30 | 24/30 | 33/60 | 132/180 | 60.57 |

Test A is **flat**: one gain (`w5c-a-factor-sum-1`) and one loss
(`w5c-a-common-prefix-2`), exact McNemar p=1.0. Test B gains one item
(`w5c-b-mode-1`), no losses. The pre-registered bar was Test A +3; it failed.

## Verdict

The 10-item WSP5b A +1 did not replicate on 30 items. The 3% edit is an
efficiency/retention-neutral update, not a manual target-performance win. The
WSP5b target claim is withdrawn in ADR-054. The Q8_0 compression result remains
the clean manual efficiency win.

## Exact commands

```sh
git worktree add --detach ../crucible-wsp5c-stage4 755ba26
node scripts/materialize_grader.mjs --commit b50d3bc --out ../modelduck-wsp5c-stage4-pin
# junction ../modelduck-wsp5c-stage4-pin/node_modules -> ../modelduck/node_modules
node scripts/run-tests.mjs
node scripts/freeze_wsp5c_tests.mjs --check
node scripts/freeze_v7_code.mjs --check
node scripts/freeze_v8_code.mjs --check
npm run pin:verify
node scripts/regrade_wsp5c.mjs --tag base
node scripts/regrade_wsp5c.mjs --tag act03
```
