# v3 fresh-code holdout — contrast failure, no claim

Status: **FAILED / spent.** The v3 holdout is frozen and pinned
(`data/grader.pin3.json`, `crucible-grader-v3`), all 20 reference solutions
pass the suite's own checks, and both arms were scored once. It cannot support
the goal claim.

## Result

| Arm | v3 items | Check rate |
|---|---:|---:|
| Base f16 | 0/20 (0%) | 3.3% |
| run5b f16 | 0/20 (0%) | 5.0% |

- No code item gain (0 vs 0).
- quality/sec and quality/GB are 0 for both because the item rate is 0.
- The candidate improves check rate by 1.7pp, but the required **code item
  gain plus quality/sec and per-GB improvement** is not present.
- Samples show genuine wrong code (e.g. `mostExpensiveSku` finds a same-sku
  line instead of the largest total; `totalItems` shadows `lines` and returns
  0). This is a capability/contrast failure, not a scorer crash.

## Consequence

The v3 exam is spent and locked: no re-decode, no training on it, no reuse.
The 135M student cannot exercise this codebase-level holdout. The next version
must use fresh **short standalone** code items with a nonzero base floor so a
code item gain can be measured, or a stronger student. No goal claim is made
from v3.
