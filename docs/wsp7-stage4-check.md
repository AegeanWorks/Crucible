# WSP7 Stage 4 CHECK - transfer negative reproduces

Status: **PASS for audit integrity; FAIL for the template transfer.** The 60+60
new-family pair reproduces exactly from a clean checkout at the milestone
commit.

## Fresh-checkout setup

- Worktree `projects/crucible-wsp7-stage4` at `0d56666`, clean before the check;
  removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (WSP7 scores, gens, regrades).
- Grader reused the exact LF-materialized `b50d3bc` tree at
  `projects/modelduck-pin-b50d3bc-lf`; `pin:verify` re-hashed every pinned file.

## Gates

| Check | Result |
|---|---|
| `freeze_wsp7_tests.mjs --check` | ok A=60 B=60, hashes match |
| `freeze_wsp6_tests.mjs --check` | ok A=60 B=60, hashes match |
| `npm run pin:verify` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/run-tests.mjs` | **135/135 pass** |
| WSP7 regrade base | **94/120, 120/120 agreement, 320/360 checks** |
| WSP7 regrade template | **88/120, 120/120 agreement, 306/360 checks** |
| base file size / sha256 | **994,157,088 / ef32fe9d... = manifest** |
| template file size / sha256 | **994,157,120 / a49eaf56... = manifest** |

## Result

| Arm | A target | B retention | Combined | Checks | q/GB |
|---|---:|---:|---:|---:|---:|
| Base F16 | 44/60 | 50/60 | 94/120 | 320/360 | 84.56 |
| Template | 44/60 | **44/60** | 88/120 | 306/360 | 79.16 |

Test A is flat (4 gains / 4 losses, exact McNemar p=1.0) and Test B regresses
(1 gain / 7 losses, p=0.070). The pre-registered +6 Test A bar fails.

## Verdict

The WSP6 empty-guard effect does not transfer to new families and the template
costs retention. ADR-057 records the rejection. WSP7 is spent and locked.

## Exact commands

```sh
git worktree add --detach ../crucible-wsp7-stage4 0d56666
# copy .sealed/ and runs/ into the worktree
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/run-tests.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/freeze_wsp7_tests.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf npm run pin:verify
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/regrade_wsp7.mjs --tag base
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/regrade_wsp7.mjs --tag template
```
