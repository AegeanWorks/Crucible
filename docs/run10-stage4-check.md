# Crucible run-10 — STAGE 4 CHECK

Status: **PASS for audit integrity; FAIL for the pre-registered transfer
goal.** The broad corpus reproduces exactly, the wall and grader held, and the
selected checkpoint loses on the locked out-of-family v10 holdout.

## Fresh-checkout setup

- Worktree `projects/crucible-run10-stage4` at `b5a0ec4`, clean before the
  check; removed after the audit.
- Local data copied: `.sealed/*.json` and `runs/` (v10 base/candidate scores,
  gens, regrades, run10a/10b training, zero-all, probe embeddings).
- Grader reused the exact LF-materialized `b50d3bc` tree at
  `projects/modelduck-pin-b50d3bc-lf`.

## Gates

| Check | Result |
|---|---|
| `node scripts/run-tests.mjs` | **149/149 pass** (worktree fail 0) |
| `freeze_v10_code.mjs --check` | ok 20 items, refs `206e70dd…`, items `ddfde355…` |
| `verify_grader_pins.mjs` | **15/15 files for pin7 and pin8 at b50d3bc** |
| `freeze_split_v2.mjs --check` | ok train 138 / holdout 57, overlap 0 |
| `train/freeze_corpus.mjs --check` | ok 76, sha `c794136f…` |
| `train/gen_run10_broad.mjs` re-run | **200 rows, combined 396, broad `9c7aed38`, combined `0b90c5e5`** — exact |
| v10 regrade base-v10 | **8/20, 33/60, 20/20 agreement** |
| v10 regrade run10a-v10 | **7/20, 31/60, 20/20 agreement** |
| ModelDuck `npm test` | **576 pass, 1 skip, 0 fail** |
| ModelDuck `tune:gate` | **exit 0** |
| v10 audit lines | **exactly 2**: base-v10 (8/20), run10a-v10 (7/20) |
| payload audit | none yet / **0 violations** |

## Result

| Arm | v10 items | Checks | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base F16 | 8/20 (40%) | 33/60 (55.0%) | 0.932 | 43.20 |
| run10a (selected) | **7/20 (35%)** | 31/60 (51.7%) | 0.677 | 37.80 |

- 0 gains, 1 loss (`v10-kth-smallest`). The +4 bar, check guard and q/GB guard
  all fail.
- Train2: run10a **47/76** (check 72.8%, q/GB 66.74), run10b 43/76 (diverged);
  zero-all **37/76** base exactly.
- Probe: Qwen-base mean shift **0.07207** (the fixed `probe_delta.py --base`;
  the old SmolLM2 0.07102 value is superseded).

## Seal and grader audit

- The only v10 accesses are the two official scorer entries; no exploratory
  v10 decode.
- The broad corpus's v10 overlap audit passed at generation; the combined
  396-row corpus re-generates byte-stable (`0b90c5e5`) in the fresh worktree.
- Both saved-text regrades reproduce 8/20 and 7/20 under pin10
  (`3e57cac4…`); pin7/pin8/pin9 are untouched.
- The base is unchanged (`ef32fe9d…`), base train2 37/76, base v10 8/20; the
  candidate's v10 loss is the curriculum result.

## Analysis triple

- **Diff:** the run10a per-layer deltas are in `runs/train-run10a.json`; the
  movement is real and adapter-caused (zero-all returns base).
- **Probe:** Qwen mean cosine shift 0.07207, max 0.08731.
- **Ablate:** zero-all 37/76, 169/268 checks, exactly base.

Interpretation: movement + a real probe change but a negative out-of-family
result. The broad corpus moves train2 (+10 over base) and the probe, yet v10
is flat-to-worse. This is steering/memorization inside trained families, not
transferable coding. Two different corpora now fail the same way; the 0.5B's
capacity is the limit.

## Variance

- Two seeds on train2: run10a 47/76 (check 72.8%), run10b 43/76 (check 68.7%);
  run10b diverged (loss 0.6355 -> 0.6909), was not selected, and is recorded.
- The v10 result is the selected checkpoint only (one human-gated pass, as
  pre-registered). q/sec is environment-sensitive; q/GB and item/check
  reproduction are stable.

## Verdict

Run-10 is auditable and reproducible, and the broad-corpus transfer claim
fails. The 0.5B's train2 gains are family-bound/steering. The next cycle must
change the student (the editable Qwen 1.5B is the natural candidate if the
CPU/RAM budget fits) or the method; another 0.5B corpus is unlikely to
transfer. v10 is spent and locked.

## Exact commands

```sh
git worktree add --detach ../crucible-run10-stage4 b5a0ec4
# copy .sealed/ and runs/ into the worktree
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/run-tests.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/freeze_v10_code.mjs --check
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node scripts/verify_grader_pins.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node train/gen_run10_broad.mjs
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node eval/regrade_saved.mjs \
  --tag base-v10 --gens runs/gens/v10-base-v10.json --score runs/score-v10-base-v10.json --pin data/grader.pin10.json
CRUCIBLE_MODELDUCK=../modelduck-pin-b50d3bc-lf node eval/regrade_saved.mjs \
  --tag run10a-v10 --gens runs/gens/v10-run10a-v10.json --score runs/score-v10-run10a-v10.json --pin data/grader.pin10.json
python analysts/payload_audit.py --since 0
```
