# WSP8 Stage 4 CHECK - precise-contract result reproduces

Status: **PASS for audit integrity; FAIL for the pre-registered +15 bar.**
The 72+72 pair reproduces exactly from a clean checkout at the milestone
commit.

## Fresh-checkout setup

- Worktree `projects/crucible-wsp8-stage4` at `69af371`, clean before the
  check; removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (WSP8 scores, gens, regrades).
- Grader reused the exact LF-materialized `b50d3bc` tree at
  `projects/modelduck-pin-b50d3bc-lf`; `verify_grader_pins.mjs` re-hashed every
  pinned file.

## Gates

| Check | Result |
|---|---|
| `freeze_wsp8_tests.mjs --check` | ok A=72 B=72, hashes match |
| `freeze_wsp7_tests.mjs --check` | ok A=60 B=60, hashes match |
| `verify_grader_pins.mjs` | **15/15 files ok for pin7 and pin8 at b50d3bc** |
| `node scripts/run-tests.mjs` | **141/141 pass** |
| WSP8 regrade base | **100/144, 144/144 agreement, 357/432 checks** |
| WSP8 regrade contract | **110/144, 144/144 agreement, 371/432 checks** |
| base file size / sha256 | **994,157,088 / ef32fe9d... = manifest** |
| contract file size / sha256 | **994,157,344 / 7ee594f6... = manifest** |

## Result

| Arm | A target | B retention | Combined | Checks |
|---|---:|---:|---:|---:|
| Base F16 | 36/72 | 64/72 | 100/144 | 357/432 |
| Contract | **45/72** | **65/72** | **110/144** | 371/432 |

Test A gains +9 (11 gains / 2 losses, exact McNemar p=0.0225); Test B gains +1
(4 gains / 3 losses, p=1.0). The pre-registered +15 Test A bar fails.

## Verdict

The precise contract is a directional positive (A +9, B +1) and statistically
significant on A, but below the pre-registered 20.8pp effect. ADR-060 records
the result; WSP8 is spent and locked.

## Exact commands

```sh
git worktree add --detach ../crucible-wsp8-stage4 69af371
# copy .sealed/ and runs/ into the worktree
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/run-tests.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/freeze_wsp8_tests.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/verify_grader_pins.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/regrade_wsp8.mjs --tag base
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/regrade_wsp8.mjs --tag contract
```
