# v4 fresh short-code holdout — regression, no claim

Status: **FAILED / spent.** v4 is 20 new short standalone code items, all
reference solutions pass the suite's own checks, pinned as
`crucible-grader-v4` (`data/grader.pin4.json`). Both arms were scored once.

## Result

| Arm | v4 items | Check rate | Quality/sec | Quality/GB |
|---|---:|---:|---:|---:|
| Base f16 | **1/20 (5.0%)** | 35.5% | 0.185 | 19.84 |
| run5b f16 | **0/20 (0%)** | 21.0% | 0 | 0 |

- The candidate **lost** the base's one item; there is no code item gain.
- Check rate also fell (35.5% → 21.0%), so this is not a partial-credit win.
- The required code item gain plus quality/sec and per-GB improvement is absent.
- v4 is spent and locked: no re-decode, no training on it, no reuse.

## Interpretation

The run5b adapter was trained on 76 code items and improved the v2 holdout by
one item, but it does not transfer to fresh short code; it is worse than base.
This is evidence of overfitting/task-specific adaptation, not a code skill gain.
Together with v3 (0/20 vs 0/20), the fresh-code holdouts do not support a goal
claim for the 135M recipe.

## Next requirement

A materially stronger student or a different training signal is needed before
another claim: a new v5 holdout (fresh items) must be frozen before model work,
and a new checkpoint must show a code item gain **and** quality/sec + per-GB
improvement. The v2 4/57 result remains a narrow clean-room result, not a full
goal claim.
