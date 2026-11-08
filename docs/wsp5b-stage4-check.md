# WSP5b Stage 4 CHECK - 3% activation edit

Status: **PASS.** The fresh WSP5b pair confirms a net weight-edit win: Test A
up, Test B unchanged, checks up, quality/GB up.

## Fresh-checkout setup

- Worktree `projects/crucible-wsp5b-stage4` at `de3d107`, clean before the
  check; removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (WSP5b scores, gens,
  regrades, edit logs).
- Grader rebuilt from git blobs at `b50d3bc` into
  `projects/modelduck-wsp5b-stage4-pin`; `node_modules` junction to the
  installed ModelDuck dependencies.

## Gates

| Check | Result |
|---|---|
| `freeze_wsp5b_tests.mjs --check` | ok A=10 B=10, hashes match |
| `freeze_v7_code.mjs --check` | ok 20 items refs 703b8303... |
| `freeze_v8_code.mjs --check` | ok 14 items refs 2ea95e37... |
| `npm run pin:verify` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/run-tests.mjs` | **123/123 pass** |
| WSP5b regrade base | **10/20, 20/20 agreement, 40/60 checks** |
| WSP5b regrade act03 | **11/20, 20/20 agreement, 43/60 checks** |
| act03 file size | **975,318,976 bytes = manifest** |
| act03 file sha256 | **36d4170507e2... = manifest** |

The tests were not re-decoded; saved texts were re-graded with the pinned
suite.

## Result

| Arm | A target | B retention | Combined | Check | Size | q/GB |
|---|---:|---:|---:|---:|---:|---:|
| Base F16 | 3/10 | 7/10 | 10/20 | 40/60 | 994 MB | 54.00 |
| **3% activation** | **4/10** | **7/10** | **11/20** | **43/60** | **975 MB** | **60.57** |

- Test A: 3 gains (`encode-pairs`, `decode-pairs`, `factor-list`) and 2 losses
  (`common-prefix`, `filter-prefix`), net +1 item; two check-only gains.
- Test B: unchanged item-for-item and check-for-check (7/10, 23/30).
- Combined +1 item, +3 checks, quality/GB **+12.2%**, file **1.9% smaller**.

## Verdict

The 3% activation-guided structural prune meets the pre-registered fresh-test
rule: A up, B not down, checks up, q/GB up. It is a narrow net win (10-item
tests, item churn), not a uniform capability improvement. Quality/sec
(2.761 vs 2.472) is not claimed because the intervals overlap.

## Exact commands

```sh
git worktree add --detach ../crucible-wsp5b-stage4 de3d107
node scripts/materialize_grader.mjs --commit b50d3bc --out ../modelduck-wsp5b-stage4-pin
# junction ../modelduck-wsp5b-stage4-pin/node_modules -> ../modelduck/node_modules
node scripts/run-tests.mjs
node scripts/freeze_wsp5b_tests.mjs --check
node scripts/freeze_v7_code.mjs --check
node scripts/freeze_v8_code.mjs --check
npm run pin:verify
node scripts/regrade_wsp5b.mjs --tag base
node scripts/regrade_wsp5b.mjs --tag act03
```
