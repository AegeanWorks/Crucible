# Run-4 retired — invalid under the frozen-wall gate

Status: **INVALID, not reusable.** The run-4 claim (`train-run4b` 6/67 vs base
5/67) is withdrawn. The Stage 4 doc records that the HF scorer read the sealed
IDs and began decoding the holdout before the official scoring, then crashed on
a context overflow without writing generations, score, or audit. The objective
is explicit: decoding or peeking at the holdout is disqualifying and not
fixable. Even setting the breach aside, the claim was weak: +1 item, code item
pass flat (4/35), and the gain inside the Wilson interval.

## What is retired

- `data/holdout.sha256` and `.sealed/holdout.ids.json` (v1) are **burned**.
  They must never be used for training, scoring, analysis, or a new claim.
- Run-4 checkpoints and reports remain on disk as historical artifacts only.
  They are not evidence for any held-out claim.
- The run-4 ADRs (040–043) stay in the append-only register; ADR-044 marks the
  invalidation.

## Replacement split (v2)

The suite is unchanged (v17, same pinned grader). A new split is derived only
from items **no model trained on**:

- Start from the v1 train pool (195 IDs).
- Remove the 76 items used in the run-4 corpus (trained-on, not clean).
- Remove the 67 v1 holdout IDs (burned, never reused).
- Remaining clean pool: 25 code, 48 comprehension, 46 recall.
- New holdout: **25 code + 16 comprehension + 16 recall = 57 items**, selected
  deterministically by SHA-256 of `"crucible-split-v2:" + id` (lowest first).
- New train: the rest of the v1 train pool (138 IDs: 76 corpus + 62 unused), so
  the new holdout is disjoint from every trained item and from the burned seal.

Freeze before any model work: `node scripts/freeze_split_v2.mjs`.
Verify with `--check`; dry-run with `--dry-run`. Re-freeze needs
`CRUCIBLE_ALLOW_REFREEZE2=human`.

The new pin is `data/grader.pin2.json` (`crucible-grader-v2`), carrying the same
grader file hashes plus the v2 split/holdout hashes. The old pin v1 stays as
history. The analyst API and scorer must use `train2`/`holdout2`; no endpoint
may read the burned v1 seal.

## Rerun rules

1. Freeze v2 first; prove overlap 0 and hash round-trip.
2. Score the **base once** on holdout2 (f16 GGUF, context 8192), with per-item
   outcomes and texts preserved under `runs/`.
3. Train on train2 (the 76 verified code items), smoke, then full run.
4. Select on train2 only.
5. Score the selected candidate **once** on holdout2. Repeats are training by
   another name.
6. Stage 4 checks the recorded artifact in a fresh checkout; it does not
   re-decode holdout2.
