# Crucible run-16 — STAGE 3 EVIDENCE (corpus audit, two seeds, off-corpus selection)

Status: **corpus and training complete; the candidate is selected off-corpus and
converted. The v16 wall pass is pending the human approver and no wall tag has
been spent.** No wall item, pin, base score, or earlier artifact was changed.

## Corpus pre-training gate (the step ADR-108 left open)

`runs/audit-run16-corpus.json` over `runs/corpus/run16.combined.json`:

| field | value |
|---|---|
| rows | 120 |
| runnable | 120 |
| mutants applied | 860 |
| survivors | **0** |
| weak / degenerate | none |

`node train/gen_run16_corpus.mjs --check` reports `ok 120 rows sha 0d830cabef78c199`,
and `node scripts/audit_selection_split.mjs --corpus runs/corpus/run16.combined.json
--tasks comprehension,recall` reports **0/32 comprehension, 0/30 recall** in the
corpus and recommends the same 62-ID split.

## Training (pre-registered recipe, two seeds)

| run | seed | steps | loss | fixed batch | corpus sha | adapter sha |
|---|---|---|---|---|---|---|
| train-run16a | 20261126 | 120 | 0.4001 -> 0.2804 | 0.5133 -> 0.2832 | 0d830cab | 94db7208 |
| train-run16b | 20261127 | 120 | 0.7760 -> 0.2796 | 0.5133 -> 0.2836 | 0d830cab | edb98605 |

Both runs used `Qwen/Qwen2.5-Coder-1.5B-Instruct` at revision `2e1fd397`,
one epoch, micro 1, maxlen 512, lr 1e-5, r16/alpha32 on q/k/v/o, and
`runs/corpus/run16.combined.json`; both report `moved: true`, which run-15's
fixed-batch probe did not. Two seeds were trained before any candidate was
scored, as the plan requires.

## Selection on the off-corpus split (62 IDs, pre-registered)

Scored with `eval/score_gguf_file.mjs --split train2 --ids <runs/clean-ids.txt>`
against the measured base Q8_0 baseline (38/62). These are selection scores, not
wall scores: no v16 tag was spent.

| arm | items | checks | median tok/s |
|---|---|---|---|
| base Q8_0 (recorded) | 38/62 (61.3%) | 38/62 | 30.30 |
| **train-run16b Q8_0** (serving) | **40/62 (64.5%)** | **40/62** | 17.09 |
| train-run16b F16 | 40/62 (64.5%) | 40/62 | 7.92 |
| train-run16a Q8_0 | 39/62 (62.9%) | 39/62 | 18.18 |

Per-item differences against base: **run16b Q8 +3/-1** (`read-posMod-1`,
`read-reverseDigits-2`, `read-power-2` gained; `recall-v10-pin-20-10` lost);
run16a +2/-1 (the same two gains except `read-reverseDigits-2`). The seeds
differ on exactly one item, so the pre-registered rule selects **train-run16b**
(seed 20261127) by items. Both arms remain above the 38/62 baseline, so the
selection split is not regressed by either merge.

**Pre-wall warning (ADR-114):** the selected seed's F16 and Q8_0 arms tie at
40/62 but **disagree on two items** - Q8 gains `read-reverseDigits-2` and loses
`recall-v10-pin-20-10` relative to F16. Quantization therefore preserves the
total here but not the per-item outcomes, unlike the base arms. The frozen wall
requires Q8 outcomes identical to F16; that must be measured on v16, not assumed
from this split, and `bar16` reports any disagreement rather than netting it.

## What the +4 bar requires (pre-wall arithmetic, ADR-117)

The v16 movable surface is 10 items. The corpus targets six families
(zigzag, summary-ranges, count-smaller-right, diagonal-sort, min-window,
first-missing), but only **four of the 10 usable items belong to those
families**:

| usable item | corpus family |
|---|---|
| v16-count-smaller-dup | count-smaller-right |
| v16-first-missing | first-missing |
| v16-first-missing-small | first-missing |
| v16-min-window-tight | min-window |

The other six usable items - `column-title`, `column-title-wide`,
`count-and-say`, `multiply`, `multiply-wide`, `transpose-square` - are in
families with **no corpus rows**. The +4 bar is therefore exactly **100% of the
corpus-addressable usable surface**: the candidate must move all four trained
usable items, or compensate with cross-family transfer to an untrained family.
There is zero headroom on the addressed surface.

This does not move the frozen bar (it was pre-registered) and does not forbid
the pass, but it fixes the expectation: a +4 is a full sweep of the addressed
items plus transfer, not a mid-surface result. The next cycle must size its bar
against the **corpus-addressable usable surface**, not the total movable surface;
this is the same full-sweep defect as ADR-095 in a subtler form.

## Candidate conversion (selected seed only)

- `python train/merge_adapter.py --checkpoint train-run16b
  --out train-run16b-merged --base Qwen/Qwen2.5-Coder-1.5B-Instruct
  --revision 2e1fd397...` wrote the merged fp32 tree.
- Converted with the pinned llama.cpp tool to
  `~/.modelduck/models/train-run16b-F16.gguf` (3.09 GB, sha256
  `3e02bd7f0f3021608d7409b70733099adf1d762ac1e20bc447de40f54172580d`) and
  `train-run16b-Q8_0.gguf` (1.64 GB, sha256
  `fda199beb1834e1a8f31943b43755ea2a8a98ba07058c1a7a457df0d93749f08`; this is
  the file the selection pass scored).
- Both embeddings carry the training chat template verbatim: the pinned HF
  template is 2,507 chars and both GGUFs match it byte-for-byte
  (`tests/chat_template_parity.test.mjs` now includes the run16b files and
  passes).
- No F16 file was created for the losing seed, so no extra wall arm is staged.

## Gates run in this stage

| gate | result |
|---|---|
| `node train/gen_run16_corpus.mjs --check` | ok 120 rows, sha `0d830cabef78c199` |
| `node scripts/audit_selection_split.mjs --corpus runs/corpus/run16.combined.json --tasks comprehension,recall` | clean 0/32, 0/30; 62 IDs |
| `node scripts/wall_gate.mjs --wall v16` (`npm run audit:wall16`) | 0/144 mutants, code-only enforced 1/20, 0/61 free checks |
| `npm run check16` | ok 20 items, refs `8dfd21a3c2f92b7b`, items `4f03936c93620eee` |
| `node scripts/freeze_v16_code.mjs --check` | unchanged |
| `node --test tests/run16_bar.test.mjs` | **18/18** fixture tests (ADOPT, TRADEOFF, REJECT, UNSTABLE, PENDING, INVALID, misuse, file identity, regrade, baseline identity) |
| `node scripts/run16_bar.mjs --f16 runs/v16-base-f16.json --q8 runs/v16-base-q8.json` | reads the real base arms; REJECT (9/20), with speed and regrade unverified, as expected for a non-candidate |
| `node eval/regrade_saved.mjs` on the saved base v16 passes | **20/20 agreement** each; recorded 38/61 (F16) and 37/61 (Q8) reproduce exactly |
| `node eval/score_gguf_file.mjs --file train-run16b-F16.gguf --split train2 --ids read-sumTo-1 --tag run16b-f16-smoke` | **1/1**, 2.881 GB load, clean answer - the F16 candidate is not corrupt before a wall tag is spent |
| `node eval/score_gguf_file.mjs --file train-run16b-F16.gguf --split train2 --ids <62 IDs> --tag run16b-f16-select` | **40/62**, 40/62 checks, 7.92 tok/s; differs from Q8 on 2 items (ADR-114) |
| `node eval/regrade_saved.mjs --pin data/grader.pin16.json` on the three selection scores | **62/62 agreement** each (run16a 39/62, run16b 40/62, run16b-F16 40/62), 0 mismatches |
| `node --test tests/run16_speed_control.test.mjs` | **5/5** (READY, LOADED, noise floor, wrong file, short pass, misuse) |
| `node scripts/run16_speed_control.mjs --control runs/score-run16-base-select.json` | **LOADED**: 5.48 vs recorded 30.30 tok/s (0.181x); the current window must not spend a wall tag (ADR-119) |
| `node scripts/run16_speed_control.mjs --control runs/score-clean-split-probe.json` | **READY**: 30.30 vs 30.30 (1.000x), proving the threshold admits the recorded window |
| `npm test` | **275/275** |

Pre-wall re-verification on the committed tree (2026-11-21T09:2xZ, read-only,
no decode): every claim above reproduces from saved artifacts - corpus audit
**860/0** survivors, wall audit **144/0**, selection split 0/32 and 0/30 with
62 IDs, `check16` `8dfd21a3/4f03936c`, corpus `0d830cab`, and the three
selection passes regrade at **62/62 each** (run16a 39, run16b 40, run16b-F16
40). `wall_structure` still reports **2 ceiling / 10 usable / 8 floor**, so the
movable surface is 10 and the frozen +4 bar needs 4/10. Nothing changed; this
confirms the committed tree is the tree that was audited. The suite has grown
with the new gates to **287 tests (286 pass, 1 skipped, 0 fail)**; the 275/275
row above is the stage-3 record, not today's count.

Note: the bare `npm run audit:wall` still defaults to **v15**, the spent wall
(and fails it, as expected); `npm run audit:wall16` is the frozen v16 gate. Both
point at the same tool, and the default is left alone so the v15 verdict stays
reproducible by its original command.

Selection regrade note (ADR-116): `data/grader.pin2.json` cannot verify against
the materialized suite - its recorded `benchmarks/suite.mjs` hash `36c97eea`
predates the current `a923c8a` tree - so the three candidate selection scores
were regraded under **pin16**, which names the suite they actually used
(`testHash 6f91233c`). All three reproduce at **62/62 agreement**. The recorded
base `clean-split-probe` (38/62) still has no gens, so the base was re-scored
under the new tag `run16-base-select`: **38/62, 0 per-item differences** against
the recorded baseline, and **62/62 regrade agreement**. The baseline is now
text-verifiable too (ADR-118); its tok/s in that pass was 5.48, which is the
host-load finding recorded in ADR-119.

## Pending: the human-gated v16 wall pass

The candidate wall pass is one shot per tag and refused without
`HOLDOUT_APPROVER=human`, exactly like the base passes in Stage 2. It is also
**host-gated**: run the speed control first and stop if it is `LOADED`, because a
wall speed verdict taken in a slow window describes the host, not the candidate
(ADR-119). Each arm needs **two tags**, because the frozen bar judges speed only
across two repeats (ADR-091); the second tag is a speed repeat of the same exam,
not a second exam - greedy decode is byte-reproducible, so the items must agree
and a disagreement is reported as UNSTABLE. The four one-shot wall passes
below have **not** been run; only non-wall controls have been, most recently
tag `run16-control-20261121e`, which reported **READY at 0.869x** (ADR-123;
the earlier `run16-base-select`, `-c` and `-d` controls recorded `LOADED`).

Fastest legal path (ADR-124): set `$env:HOLDOUT_APPROVER = "human"`, run
`npm run wall16 -- --date <YYYYMMDD>`, then remove the variable. That command
runs the control and then the four passes, four regrades and `bar16` in the
order shown below, stops at the first failure, and exits with the bar's verdict.
Before any decode it also hashes the two candidate GGUFs and refuses unless they
are the exact bytes the selection passes measured - F16 `3e02bd7f...` and Q8
`fda199be...` (ADR-125) - so a wall tag cannot be spent on a different file.
`npm run wall16 -- --dry-run` prints the chain without executing anything and
needs no approval, so it is safe to inspect first. The explicit block is kept so
every command remains reviewable on its own.

This host is Windows/PowerShell 5.1, where `VAR=value command` is not valid.
Use the PowerShell form below (the POSIX form is kept for the record in earlier
docs only):

```powershell
# 1. Host window control (non-wall, repeatable). Stop if this exits 1.
node eval/score_gguf_file.mjs --file qwen2.5-coder-1.5b-instruct-Q8_0.gguf --split train2 --ids (Get-Content runs/clean-ids.txt -Raw) --tag run16-control-<date> --context 4096
npm run control16 -- --control runs/score-run16-control-<date>.json

# 2. Four one-shot candidate passes, only after the control is READY.
$env:HOLDOUT_APPROVER = "human"
node eval/score_v16.mjs --file train-run16b-F16.gguf --tag run16b-f16-a --context 4096
node eval/score_v16.mjs --file train-run16b-F16.gguf --tag run16b-f16-b --context 4096
node eval/score_v16.mjs --file train-run16b-Q8_0.gguf --tag run16b-q8-a --context 4096
node eval/score_v16.mjs --file train-run16b-Q8_0.gguf --tag run16b-q8-b --context 4096
Remove-Item Env:HOLDOUT_APPROVER
node eval/regrade_saved.mjs --tag run16b-f16-a --gens runs/gens/v16-run16b-f16-a.json --score runs/score-v16-run16b-f16-a.json --pin data/grader.pin16.json
node eval/regrade_saved.mjs --tag run16b-f16-b --gens runs/gens/v16-run16b-f16-b.json --score runs/score-v16-run16b-f16-b.json --pin data/grader.pin16.json
node eval/regrade_saved.mjs --tag run16b-q8-a --gens runs/gens/v16-run16b-q8-a.json --score runs/score-v16-run16b-q8-a.json --pin data/grader.pin16.json
node eval/regrade_saved.mjs --tag run16b-q8-b --gens runs/gens/v16-run16b-q8-b.json --score runs/score-v16-run16b-q8-b.json --pin data/grader.pin16.json
npm run bar16 -- --f16 runs/score-v16-run16b-f16-a.json,runs/score-v16-run16b-f16-b.json --q8 runs/score-v16-run16b-q8-a.json,runs/score-v16-run16b-q8-b.json --regrade-f16 runs/regrade-run16b-f16-a.json,runs/regrade-run16b-f16-b.json --regrade-q8 runs/regrade-run16b-q8-a.json,runs/regrade-run16b-q8-b.json
```

The control now also verifies its 62 outcome IDs are exactly `runs/clean-ids.txt`, so a same-length pass over different items cannot produce a window verdict (ADR-126).

The control measured **5.48 tok/s (0.181x)** against the recorded 30.30 at
2026-11-20T17:55Z, so the window is currently `LOADED` and no wall tag may be
spent. A future control pass must be >= 0.84x before step 2 is legal.

Control re-measurement after the external load was stopped (2026-11-20T23:3xZ):
with the ModelDuck tune-run trees terminated at the owner's instruction, the
same base Q8_0 scored **38/62** with **15.50 tok/s** at the scorer's default
context and **15.46 tok/s** with `--context 4096` (tags
`run16-control-20261121c` and `-d`), i.e. **0.512x / 0.510x, both `LOADED`**.
Two contexts agreeing within 0.3% show the context default was not the cause of
the slow window; the staged control command now names `--context 4096`
explicitly so it matches the recorded 30.30 pass (ADR-122). A third control
after the other sessions' suites finished measured **26.32 tok/s (0.869x)** and
`control16` printed **READY** (tag `run16-control-20261121e`, ADR-123), so the
host can reach the recorded window when it is idle: the two LOADED readings
describe contention, not a machine limit. The window is not reserved, so step 1
stays mandatory before any wall pass.

Command-path preflight (verified in `eval/score_v16.mjs`, no pass run): every
tag is refused if `runs/v16-<tag>.json`, `runs/score-v16-<tag>.json` or an
audit entry already exists; the score is written to `runs/score-v16-<tag>.json`
and its text to `runs/gens/v16-<tag>.json`, which matches the regrade paths
above; the model is resolved by GGUF basename from `~/.modelduck/models`; and
all three recorded v16 arms (base F16, base Q8, probe) used `--context 4096`,
the same value staged for the candidate.

The exam is self-contained: scoring loads the local pinned tree through
`scripts/duck-root.mjs` (here `.grader/modelduck-v17`, because
`.grader/modelduck-b50d3bc` is not materialized) and never needs the ModelDuck
application to run. Re-verified 2026-11-20T23:1xZ on the committed tree: all 15
files listed in `data/grader.pin16.json` hash-match that tree (`verifyPin`
passes, and `benchmarks/suite.mjs` is `a923c8a3` exactly as pinned), and
`node-llama-cpp` resolves through the tree's `node_modules` junction into the
sibling checkout. A broken ModelDuck dev app therefore cannot change the exam;
only a missing model file, the junction, or a busy host window can stop a pass.

The load source is not a crucible process: PID 20748 was ModelDuck's
`node benchmarks/tune-gate.mjs --update-baseline --reuse-from ...`, started
2026-11-20T16:18Z under the `tune-system-prompt-optional` task, and it has since
exited. At 2026-11-20T23:03Z a new ModelDuck `node benchmarks/tune-run.mjs
--model Llama-3.2-3B-Instruct-Q4_K_M.gguf --force` (PID 30060) held the host at
93% CPU. The rule is the same for any load source: it must not be killed from
this task, and the correct action is to wait for it to finish and then re-run
the control, not to spend a wall tag in the loaded window.

`npm run bar16` applies the frozen criteria mechanically and exits 0 only on
ADOPT; a check regression, a Q8 outcome disagreement or a slower Q8 arm is a
TRADEOFF, a repeated-pass disagreement is UNSTABLE, and fewer than two Q8
passes is PENDING rather than an adoption. Speed is gated on the Q8 arm only
because adoption switches the serving file and the recorded base F16 pass was
`--force-load` (its tok/s is reported as informational, not used to reject).
Repeats must name the same `fileSha256`, and the F16 and Q8 arms must be
different files; a mixed or duplicate set is refused before any criterion is
computed. Adoption also requires regrade evidence for every pass: the report
must reproduce the saved score exactly (20/20 agreement, same item count, same
recorded checks). Missing regrade evidence is PENDING, a disagreement is
INVALID, and a regrade tag that names no supplied pass, names the wrong arm or
appears twice is refused. The regrade path was dry-run on the saved base passes
first (20/20 agreement each, 38/61 and 37/61 reproduced), so the commands above
do not hide an unknown-prompt failure. The tool also pins the two base file
hashes and the pin16 grader identity: a candidate cannot be passed as a
baseline, and a score or regrade naming another pin is refused instead of
compared.

`--force-load` is only for a refused F16 load and must be recorded in the pass,
as it was for the base F16 arm; it is not part of the pre-registered candidate
pass.

The pre-registered bar is unchanged: **>= 13/20 items**, **>= 38/61 checks**,
Q8 outcomes identical to F16, and speed not lower across two repeats. A pass
that clears items but regresses checks is a tradeoff, not a win.
