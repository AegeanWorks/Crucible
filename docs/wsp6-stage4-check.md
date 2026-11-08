# WSP6 Stage 4 CHECK - template confirmation reproduces

Status: **PASS for audit integrity; PASS on the pre-registered +6 bar, with a
narrow one-family gain.** The 60+60 pair reproduces exactly from a clean
checkout at the milestone commit.

## Fresh-checkout setup

- Worktree `projects/crucible-wsp6-stage4` at `1d8fe30`, clean before the check;
  removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (WSP6 scores, gens, regrades).
- Grader reused the exact LF-materialized `b50d3bc` tree at
  `projects/modelduck-pin-b50d3bc-lf`; `pin:verify` re-hashed every pinned file.

## Gates

| Check | Result |
|---|---|
| `freeze_wsp6_tests.mjs --check` | ok A=60 B=60, hashes match |
| `freeze_wsp5c_tests.mjs --check` | ok A=30 B=30, hashes match |
| `npm run pin:verify` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/run-tests.mjs` | **131/131 pass** |
| WSP6 regrade base | **56/120, 120/120 agreement, 229/360 checks** |
| WSP6 regrade template | **62/120, 120/120 agreement, 230/360 checks** |
| base file size / sha256 | **994,157,088 / ef32fe9d... = manifest** |
| template file size / sha256 | **994,157,120 / a49eaf56... = manifest** |

## Result

| Arm | A target | B retention | Combined | Checks | q/GB |
|---|---:|---:|---:|---:|---:|
| Base F16 | 13/60 | 43/60 | 56/120 | 229/360 | 50.43 |
| Template | **19/60** | **43/60** | **62/120** | 230/360 | 55.83 |

Test A gains exactly +6 items (20pp) with no Test B item regression, so the
pre-registered bar is met. The gain is not statistically significant: 13 gains
and 7 losses, exact McNemar p=0.263, and the Wilson intervals overlap. The net
+6 is entirely `longest-run` (0/6 -> 6/6); the other nine Test A families net
zero (7 gains / 7 losses).

## Verdict

The WSP6 confirmation is reproducible and passes its pre-registered bar, but the
effect is scoped to one edge-case family and is statistically unresolved. Do not
claim a broad behavioral or coding gain. WSP6 is spent and locked. ADR-056
records the result and the WSP5c case-reuse caveat.

## Exact commands

```sh
git worktree add --detach ../crucible-wsp6-stage4 1d8fe30
# copy .sealed/ and runs/ into the worktree
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/run-tests.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/freeze_wsp6_tests.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf npm run pin:verify
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/regrade_wsp6.mjs --tag base
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/regrade_wsp6.mjs --tag template
```
