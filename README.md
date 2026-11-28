# crucible

<!-- aegean:media:start -->
<p align="center"><img src="assets/social-preview.svg" alt="Crucible social preview" width="100%"></p>
<p align="center"><a href="LICENSE"><img src="https://img.shields.io/badge/license-AL--1.1-2f9e44" alt="License"></a> <a href="https://github.com/AegeanWorks/AIKit"><img src="https://img.shields.io/badge/AIKit-integrated-6f42c1" alt="AIKit Integrated"></a></p>
<!-- aegean:media:end -->

Weight-tuning with AI analysts in the loop. **ModelDuck is the exam, crucible is the fire.**
Training happens here; the coding tests come from ModelDuck. This project never
grades its own homework.

> **Archived**: Retired after a completed host-reviewed Reforge run; its weight-editing ideas will seed a new fast Rust/C++ manual weight-editing project (archived 2026-11-22). This project is read-only; its GitHub repository is archived.

## Cold-Start Quick Reference (read this first)

- **Runtime Prerequisites**: Node >= 20, Python >= 3.10; training needs torch + transformers + peft (see `requirements.txt`); scoring uses the ModelDuck GGUF cache at `~/.modelduck/models`
- **Windows note**: run `bash scripts/verify*.sh` in Git Bash (no bash on stock PowerShell); PowerShell-native alternative: `powershell -ExecutionPolicy Bypass -File scripts/verify.ps1`. In PowerShell set approvers via `$env:HOLDOUT_APPROVER='human'` instead of the `VAR=val` prefix; the holdout CLI mirror is `powershell -File eval/score_holdout.ps1 -Tag <tag> -Model <model>`.
- **Canonical Regression Shield Gate**:
  ```sh
  node scripts/run-tests.mjs
  ```

1. Freeze the split before anything else: `node scripts/freeze_split.mjs`
   (imports ModelDuck `tasks.mjs`/`suite.mjs`; overlap 0 or it exits 1; testHash pinned to the canonical suite system prompt).
   Verify later runs with `node scripts/freeze_split.mjs --check` (no rewrites); plain re-freeze needs `CRUCIBLE_ALLOW_REFREEZE=human`.
2. Analyst API is train-only: every `/evals/train` ID outside
   `data/train.manifest.json` is 403 + audit. No holdout route exists for agents;
   holdout scoring is `eval/score_holdout.sh` (human CLI, once per checkpoint).
3. Verify: `node scripts/run-tests.mjs` then `python analysts/payload_audit.py --since 0`.
4. Full pipeline order: freeze → analyst API → baseline → smoke → full → holdout once.

**Speed metric:** `qualityPerSec = (pass rate) × (median tok/s)`, so a faster model
scores higher. Scorers before ADR-068 divided by tok/s, which inverted speed;
historical q/s values in `docs/` are read that way — the recorded `medianTokS`
is the authoritative speed figure.

**Thread count:** scorers default to `threads: 8` and accept `--threads N`
(`eval/score_gguf_file.mjs`), which the score JSON records. On this host
(i5-14400F: 6 P-cores + 4 E-cores) 12 threads costs ~39% and 16 threads
effectively hangs, while 6 threads is unstable across repeats; every completed
arm matched on all items and checks, so threads move speed only. Keep threads
at or below the physical P-core count and confirm a change with two repeats
(`docs/run15-thread-study.md`, ADR-080).

**Speculative decoding:** measured and rejected on this host. A same-tokenizer
0.5B draft is lossless (6/6 texts byte-identical) but 25-28% slower at 8 threads
on CPU, so the serving path stays Q8_0 without a draft. Re-test with
`node scripts/bench_speculation.mjs` on a host with a GPU or more cores; the
pinned engine has no draft support, so adopting it needs a new grader pin.
See `docs/run15-speculation-study.md` / ADR-083.

**Pinned grader tree (cold start, gitignored):** freeze, janitor, scorer,
reference-test and wall imports resolve `.grader/modelduck-<graderCommit8>`,
named by the newest `data/grader.pinN.json` (`graderCommit`, currently
`b50d3bc`). `.grader/modelduck-v17` still resolves as the legacy name, and
`CRUCIBLE_MODELDUCK` overrides both. Python tools (`train/sft.py`,
`train/gen_hf.py`, `analysts/build_probe.py`, `analysts/probe_delta.py`) resolve
the same tree through `scripts/duck_root.py`, so training prompts cannot drift
from the exam that scores them. Materialize once per clone:

```sh
node scripts/materialize_grader.mjs --commit b50d3bc --out .grader/modelduck-b50d3bc --pin data/grader.pin7.json
```

`--pin` prints `0 hash(es) updated` when the tree matches the pin identity.

**Report pin provenance:** training reports (`train/sft.py`), holdout summaries
(`eval/holdout_summary.py`) and the frozen corpus manifest record which grader
pin governed the run, resolved by `eval/grader_pin_select.py`: an explicit
`--grader-pin`/`--pin` wins, otherwise the newest `data/grader.pinN.json` is
used, and a holdout summary requires a pin that carries `holdoutSha256` (never
the legacy `data/grader.pin.json`, whose grader files and holdout predate the
current suite). `data/corpus.manifest.json` keeps the pin it was first frozen
under while its corpus identity is unchanged.

Then link the sibling dependencies the pinned tree imports (`engine.js` resolves
`node-llama-cpp` through this link; models still live in `~/.modelduck`):

```sh
# POSIX
ln -s ../../../modelduck/node_modules .grader/modelduck-b50d3bc/node_modules
# Windows (PowerShell; junctions need no admin rights)
New-Item -ItemType Junction -Path .grader\modelduck-b50d3bc\node_modules -Target "$PWD\..\modelduck\node_modules"
```

**Corpus chain (gitignored `runs/corpus/`):** the `--check` modes need the
intermediate corpora, which rebuild deterministically in this order from the
committed manifests:

```sh
node train/rebuild_corpus.mjs        # teacher completions (66 sampled rows)
node train/restore_refs.mjs          # + 10 reference rows -> c794136f
node train/gen_skill_corpus.mjs      # 200 synthetic skill rows -> 890e77f6
node train/gen_retention_corpus.mjs  # 120 synthetic retention rows -> 09b27ee9
node train/assemble_run8.mjs         # run-8 combined -> 966b2a84
node train/gen_run10_broad.mjs       # + 200 broad rows -> canonical 5413d466
node train/gen_run13_dp.mjs          # + 80 DP rows -> bb3d383a
node train/gen_run14_dp2.mjs         # + 80 residual rows -> 4e3e357b
```

Each step accepts `--check` (read-only: it regenerates in memory and
compares, never rewriting a tracked manifest).

## LoRA run-5 (v2 split, current track)

The exam is the frozen ModelDuck suite v17 grader; the **v2 split** and the
grader are pinned before any baseline. Run-4's v1 holdout is burned
(`docs/run4-invalid.md`). See `docs/lora4-stage1-plan.md` and
`docs/lora4-stage2-verify.md` for the still-binding D1-D10 method rules.

1. Lock the wall and the grader (v2 is the active split):
   ```sh
   node scripts/freeze_split_v2.mjs --check
   npm run pin:check
   ```
2. Rebuild the teacher corpus from train IDs only, verify every completion with
   the suite's checks, then freeze its manifest:
   ```sh
   node train/build_corpus.mjs --teacher qwen2.5-coder-1.5b-instruct-q4 --task code
   node train/ref_corpus.mjs
   npm run corpus:freeze
   ```
3. Baseline both sides on the same f16 GGUF path (HF generation measured
   0.36-1.28 tok/s on this box and cannot fit the holdout budget):
   ```sh
   # convert the pinned HF base once with llama.cpp convert_hf_to_gguf.py --outtype f16
   npm run score:gguf -- --file SmolLM2-135M-Instruct-F16.gguf --split train2 --corpus --tag base-f16-v2-train
   $env:HOLDOUT_APPROVER='human'; npm run score:gguf -- --file SmolLM2-135M-Instruct-F16.gguf --split holdout2 --tag base-f16-v2 --context 8192
   ```
4. Smoke (fixed-batch loss moves, checkpoint round-trips) before the full run:
   ```sh
   python train/sft.py --train --steps 6 --seed 20261108 --run sft-real-smoke
   ```
5. Before a memory-gated training window, verify every precondition and print
   the exact command order (read-only; exit 1 names what is missing):
   ```sh
   node scripts/preflight_arms.mjs --tag run15a
   node scripts/audit_selection_split.mjs   # selection split must be off-corpus
   ```
6. Full run, two seeds, then train-split evaluation (no holdout):
   ```sh
   python train/sft.py --train --epochs 3 --seed 20261108 --run train-run5a
   python train/sft.py --train --epochs 3 --seed 20261109 --run train-run5b
   python train/merge_adapter.py --checkpoint train-run5a --out train-run5a-merged
   # merge writes checkpoints/<out>/, which is what the converter needs:
   #   python ~/.llama-bench/convert_hf_to_gguf.py checkpoints/train-run5a-merged --outfile <name>-F16.gguf --outtype f16
   npm run score:gguf -- --file train-run5a-F16.gguf --split train2 --corpus --tag run5a-f16-train
   ```
6. Analysts: weight diff, frozen probe, train ablation. Only the selected
   checkpoint gets one human-gated holdout2 scoring:
   ```sh
   $env:HOLDOUT_APPROVER='human'; npm run score:gguf -- --file train-run5b-F16.gguf --split holdout2 --tag run5b-f16-v2 --context 8192
   ```
7. Verify: `bash scripts/verify.sh` (or `scripts/verify.ps1`).

**Run-4 is INVALID and withdrawn.** The HF scorer read the sealed IDs and
began decoding before the official scoring (even though it wrote no output),
which the frozen-wall gate makes disqualifying and not fixable. The v1 holdout
is burned and must never be reused. The v2 split is frozen before any new model
work from old-train items no model trained on: 25 code + 16 comprehension +
16 recall = 57 holdout, 138 train. New pin: `data/grader.pin2.json`. See
`docs/run4-invalid.md` and ADR-044. The old run-4 result is history only.

**Run-5 v2 (clean-room):** base f16 holdout2 3/57 (code 0/25, check 9.0%);
selected `train-run5b` 4/57 (code **1/25**, check 16.2%, code check 19.0%);
quality/GB 27.78 vs 21.03 (+32%); quality/sec lower. Per-item flips: +2 / -1;
McNemar p≈1.0. The v2 holdout is spent (base + candidate) and locked. See
`docs/lora5-stage4-check.md` / ADR-045.

**Run-6 stronger student (Qwen2.5-Coder-0.5B, v5):** base 15/20 (75%, check
83.3%, q/sec 2.959, q/GB 80.99); `train-run6a` 14/20 (70%, check 85.0%,
q/sec 3.659, q/GB 75.59). No code item gain; q/GB lower. v5 is spent; no goal
claim. See `docs/run6-stage4-check.md` / ADR-048.

**Run-7 skill curriculum (Qwen2.5-Coder-0.5B, v6):** base 10/20 (50%, check
65.0%, q/sec 1.891, q/GB 54.00); `train-run7b` **15/20 (75%, check 81.7%,
q/sec 4.019, q/GB 80.99)**. Code +5, q/sec +112.5%, q/GB +50.0%; targeted
skill families gained, 4 general items regressed. This is the first scoped
pass of the stated requirement, not a broad code uplift. See
`docs/run7-stage4-check.md` / ADR-049.

**Run-8 retention mix (Qwen2.5-Coder-0.5B, v7):** base 12/20 (60.0%, check
68.3%, q/sec 3.058, q/GB 64.79); `train-run8b` **17/20 (85.0%, check 85.0%,
q/sec 8.034, q/GB 91.79)**, five gains (3 skill + 2 retention) and **zero
losses** versus v6's four regressions; the six untrained controls are
unchanged. The significance audit is the point: no training row, ID, or exact
prompt is in v7, but every gain is in a trained family, so the +5 is curriculum
transfer, not broad coding. Wilson rate intervals overlap and q/GB intervals
overlap. Both zero-all adapters return base 37/76 exactly. The v8
out-of-family set is retired unscored after an interrupted pass. See
`docs/run8-stage3-evidence.md`, `docs/run8-stage4-check.md`,
`docs/run8-distribution-audit.md`, ADR-050/051.

**WSP5 manual edits (Qwen 0.5B, two frozen tests):** the Q8_0 rewrite is
**item-for-item identical** on Test A (2/10) and Test B (10/10), check 75%,
with size **531 MB vs 994 MB** and quality/GB **121.21 vs 64.79 (+87.1%)**.
Activation-guided 5% pruning is mixed (A 3/10, B 9/10, q/GB +3.2%, random
control A 0/10, B 7/10); the weight-norm 5% prune was rejected on dev
(3/20). See `docs/wsp5-results.md`, `docs/wsp5-stage4-check.md` / ADR-052.

**WSP5b/WSP5c manual confirmation (Qwen 0.5B):** the 3% activation prune gave
a 10-item WSP5b result (A **3/10 -> 4/10**, B 7/10, q/GB +12.2%), but the
larger **30+30 WSP5c** pair **did not confirm it**: Test A **9/30 -> 9/30**
(one gain, one loss, McNemar p=1.0), Test B 23/30 -> 24/30, combined
**32/60 -> 33/60**, q/GB **+5.2%**. The manual target-performance claim is
withdrawn; Q8_0 remains the clean efficiency win. See
`docs/wsp5c-results.md`, `docs/wsp5c-stage4-check.md` / ADR-054.

**Current model (after cleanup):** all crucible candidate checkpoints and
GGUFs were removed; the baselines are Qwen2.5-Coder-0.5B F16/Q8_0 and the
SmolLM2 F16/Q4 models. The chosen model is **Qwen2.5-Coder-0.5B F16**. A
behavioral template edit ("Always handle empty inputs and edge cases
explicitly.") screened at A 12/30 vs 9/30, B 24/30 vs 23/30, combined 36/60 vs
32/60, q/GB 64.79 vs 57.56. This is a dev screen, not a claim; 30 items is
underpowered. See `docs/wsp6-plan.md` / ADR-055.

**WSP6 60+60 confirmation (Qwen 0.5B F16, template edit):** base 56/120
(A 13/60, B 43/60, check 63.6%, q/GB 50.43); template **62/120 (A 19/60, B
43/60, check 63.9%, q/GB 55.83)**. The pre-registered +6 Test A bar is met with
no Test B regression, but the net +6 is entirely `longest-run` (0/6 -> 6/6);
the other nine Test A families net zero (7 gains / 7 losses), and exact McNemar
is p=0.263 with overlapping Wilson intervals. Scoped edge-case-family effect,
not a broad claim; q/sec is environment-sensitive. See
`docs/wsp6-results.md` / ADR-056.

**WSP7 transfer test (Qwen 0.5B F16, same template, new families):** base 94/120
(A 44/60, B 50/60, check 88.9%, q/GB 84.56); template **88/120 (A 44/60, B
44/60, check 85.0%, q/GB 79.16)**. The pre-registered +6 Test A bar fails:
A is flat (4 gains / 4 losses, p=1.0) and B regresses (1 gain / 7 losses,
p=0.070). The WSP6 empty-guard effect is family-specific and costs retention; do
not adopt the template as a broad improvement. See `docs/wsp7-results.md` /
ADR-057.

**Template edits are reproducible:** `python scripts/make_template_gguf.py
--input <base.gguf> --output <out.gguf> --instruction "<sentence>"` inserts the
sentence into the chat template's system branch and prints the output sha.
The existing `wsp6-template-F16.gguf` matches the generated template text
exactly; a rebuild with `gguf` 0.19 writes a 32-byte-different container, so the
scored file's exact sha remains the recorded artifact (ADR-058). The builder was
validated before/after: a rebuilt model (`sha 2728d5c8...`) has identical
template, metadata and 290/290 tensor hashes, and reproduces WSP6 at 62/120 with
120/120 identical item outcomes and generation texts (ADR-059,
`docs/template-builder-validation.md`).

**WSP8 72+72 precise-contract test (Qwen 0.5B F16, new families):** base
100/144 (A 36/72, B 64/72, check 82.6%, q/GB 74.95); contract **110/144 (A 45/72,
B 65/72, check 85.9%, q/GB 82.51)**. The pre-registered +15 Test A bar fails:
A gains +9 (11 gains / 2 losses, exact McNemar p=0.0225), B +1 (4 gains / 3
losses, p=1.0), and the Wilson intervals overlap. The gain is concentrated in
`count-lines` (0/6 -> 6/6), `parse-int`, `last-word` and `max-index`; `line-at`,
`first-line`, `last-line` and `nth-word` do not move. Directional positive, not
the pre-registered effect. See `docs/wsp8-results.md` / ADR-060.

**Run-9 transfer test (Qwen 0.5B, v9):** the run-8 recipe reproduces
**bit-for-bit** (adapter shas `7735a119…`/`15477b7c…`, corpus `966b2a84`,
train2 43/76 and 44/76, zero-all 37/76). On the new 20-item out-of-family v9
holdout, base **11/20** (check 75.0%, q/GB 59.4) vs selected run9b **9/20**
(check 68.3%, q/GB 48.6): 3 gains / 5 losses, net **-2**; the pre-registered
+4 bar and the check/q-GB guards all fail. The run-8 win is family-bound; no
transfer claim. See `docs/run9-stage3-evidence.md` / ADR-062.

**Run-10 broad-corpus test (Qwen 0.5B, v10):** 200 new broad-code rows (20
families x 10) plus 76 code + 120 retention, all verified; combined sha
`0b90c5e5`. Base v10 **8/20** (check 55.0%, q/GB 43.2); selected run10a
**7/20** (check 51.7%, q/GB 37.8), with train2 **47/76** and a real Qwen probe
shift 0.07207; zero-all returns base 37/76. Zero gains, one loss
(`kth-smallest`); the +4 bar fails. Two different corpora now fail the same
way, so the 0.5B's capacity, not corpus breadth, is the limit. See
`docs/run10-stage3-evidence.md` / ADR-063.

**Run-11 stronger-student test (Qwen 1.5B, v11):** the editable 1.5B student
(HF `2e1fd397`) trained on the same 396-row broad corpus at micro 1 (396
steps, 8.2 GB peak, ~23 min/seed); 11b is the better seed at train2 **62/76**
(check 88.1%, q/GB 28.32) versus its base **58/76** (82.5%, 26.48), and the
zero-all returns base exactly. On the new out-of-family v11 wall the base is
**16/20** (checks 50/60, q/GB 27.77) and run11b is **14/20** (checks 47/60,
q/GB 24.30): 1 gain / 3 losses, net **-2**; the +4 bar, check guard and q/GB
guard all fail. Capacity is not the limit; the method is now the only
variable. See `docs/run11-stage3-evidence.md` / ADR-064.

**Run-12 method change (lr 1e-5, v12):** the same 1.5B and 396-row corpus,
with only the learning rate lowered from 3e-5 to 1e-5. Train2 stays at
**62/76** (check 86.2%, q/GB 28.32) vs base **58/76**, zero-all returns base,
and the 1.5B probe shift falls to **0.0085** (from 0.0217). On the new v12
DP/string/bits wall the base is **13/20** (checks 46/60, q/GB 22.56) and run12b
is **14/20** (checks 47/60, q/GB 24.30): 2 gains / 1 loss, net **+1**; the +4
bar fails, but the check and q/GB guards both pass. First non-negative
held-out movement; directional positive, not a win. See
`docs/run12-stage3-evidence.md` / ADR-065.

**Run-13 targeted DP/string skill corpus (v13):** the data showed the 396-row
corpus had no DP/string family while the v12 failures were exactly those
skills. Run-13 holds the 1.5B and lr 1e-5 fixed and adds **80 DP/string rows**
(10 families x 8 variants), 476 total (sha `1ddc1603`). Train2 stays at
**62/76** (check 86.9%, q/GB 28.32) vs base **58/76**; zero-all returns base;
the 1.5B probe shift is 0.0133. On the new v13 wall the base is **13/20**
(checks 44/60, q/GB 22.56) and run13b is **14/20** (checks 50/60, q/GB 24.30):
3 gains / 2 losses, net **+1**; the +4 bar fails, but the check guard passes
by **+10pp** and q/GB by +7.7%; q/s is lower. Same-skill, new-family transfer;
second directional positive, not a win. See
`docs/run13-stage3-evidence.md` / ADR-066.

**Run-14 residual-skill corpus extension (v14):** adding 80 rows for the
run-13 regressed/residual families (556 total, sha `97a706de`) keeps train2 at
**61/76** vs base 58/76, but on the new hard-DP v14 wall the base is **7/20**
(checks 34/60, q/s 2.153, q/GB 12.15) and run14b is **3/20** (checks 28/60,
q/s 0.828, q/GB 5.21): 1 gain / 5 losses, net **-4**; all four guards fail.
The extended corpus overfit near-neighbour skills and regressed them; the
run-13 476-row corpus remains the best configuration. Clean negative. See
`docs/run14-stage3-evidence.md` / ADR-067.

**Run-15 efficiency cycle (v15):** with the corrected speed metric (ADR-068),
the run-13 candidate reads **12.661 q/s vs base 8.554** (18.09 vs 13.16 tok/s,
+37.5%) and WSP5's 0.5B Q8_0 file **18.237 vs 15.069** (+21%). A fresh v15 wall
(20 items, ten new families, pin15) confirms the quantized serving file: base
F16 **12/20, 47/60 checks, 12.60 tok/s, 2.881 GB**; base Q8_0 **12/20, 49/60
checks, 23.28 tok/s, 1.533 GB**. Zero of 20 outcomes differ, the single check
movement is an improvement (set-matrix-zeroes 0/3 -> 2/3), decode is **1.85x**
faster, wall time for the same items is **38.2%** shorter and q/GB is **1.88x**.
Q8_0 is the serving file; Q4_K_M was rejected (one code item lost).
The trained-candidate arms ran once memory opened and **failed the bar**: both
seeds scored 62/76 on train2 selection (+4) but 12/20 (F16) and 13/20 (Q8) on
the wall against a required 16/20, trading wins for losses (rain-water gained,
longest-consecutive and consecutive-run lost; net zero). The adapter did change behaviour completely, just not capability: it moved
from 20/20 fenced replies to 0/20 while item scores netted a wash, i.e. it
learned the corpus output style and no new skill (ADR-096; measure with
node scripts/transfer_report.mjs; the constraint itself is unmeasured by
node scripts/audit_wall_constraints.mjs, which reports v15 as 0/20 format-sensitive). The +4 was
memorization: all 76 real corpus rows are train2 IDs, so selection must move to
a held-out slice next cycle. Base Q8_0 remains the recommendation, and run-13's
+10pp is a single result that has not reproduced. See ADR-088 and `docs/run15-stage3-evidence.md` (serving file: ADR-069).

**Run-16 discrimination cycle (v16):** v16 was pre-registered around the four
defects that made run-15 uninformative (ADR-104): 20 non-boolean items over ten
new families, mixed-direction cases, a last-index case per grid, an enforced
code-only constraint and no free checks (0/61; 0/144 mutants survive). Base F16
scores **9/20, 38/61 checks** and base Q8_0 **9/20, 37/61**; a distinct 0.5B
probe measures the movable surface at **10 of 20 items (50%)** versus v15's 20%,
so the bar is frozen at **>= 13/20 and >= 38/61** with Q8 outcome-identity and
Q8 speed across two repeats (ADR-107, `docs/run16-stage2-bar.md`; the force-loaded
base F16 tok/s is informational only, ADR-112). The corpus is
120 deterministic rows targeting the six failed families and shares no id,
entry, prompt or code with the wall; the full audit applied 860 mutants with
**0 survivors**. Two seeds were trained; off-corpus selection on the
comprehension+recall split (62 IDs, base **38/62**) gives **run16a 39/62** and
**run16b 40/62**, so run16b is merged and converted to F16/Q8_0. The one-shot
v16 wall pass is human-gated and unspent; `npm run bar16` applies the frozen bar
to saved passes (and requires their regrade reports) without decoding,
`npm run control16` refuses a loaded host window before a one-shot tag is spent,
and `npm run wall16` runs the whole gated chain in order (control, four passes,
regrades, bar), refusing without `HOLDOUT_APPROVER=human`, when a candidate tag
is already spent, or when either candidate GGUF is not the bytes the selection
passes measured (ADR-124, ADR-125; `--dry-run` prints it and spends nothing).
The control is also identity-checked: its 62 outcome IDs must equal
`runs/clean-ids.txt` (ADR-126).
See `docs/run16-stage3-selection.md` / ADR-109.

## WSP track (weight-space programming, no gradients)

Goal: AI analyst finds repetition-loop units, direct column edit, locked holdout
judges against random-patch control. See `docs/wsp-stage1-plan.md` (plan),
`docs/wsp-stage2-verify.md` (verify + D1–D7 revisions).

1. Prereqs: same as above; HF `HuggingFaceTB/SmolLM2-135M-Instruct` rev
   `12fd25f7` cached, GGUF Q4 cached. Config: `configs/wsp.yaml`.
2. Freeze WSP split first: `node scripts/freeze_wsp_split.mjs` (probe manifest
   committed: 30 math + 3 calibration + 9 sanity, sealed holdout + hash;
   overlap 0 or exit 1; re-freeze needs
   `WSP_ALLOW_REFREEZE=human`). Dry-run: `--dry-run`.
3. Reproducer: `node eval/wsp_gen_gguf.mjs --manifest data/wsp-probe.manifest.json --out runs/wsp/probe-base.json`
   then `python eval/wsp_score.py --gens runs/wsp/probe-base.json --probe data/wsp-probe.manifest.json`.
   Kill if probe loop <15% or >90%.
4. Analyst (probe only, never holdout): `python analysts/wsp_diff.py`,
   `python analysts/wsp_probe.py`, `python analysts/wsp_patch.py`. All three
   assert probe IDs and exit 2 on holdout IDs.
5. Edit (columns only, no gradients): `python eval/wsp_edit.py --cols … --layer … --value zero --tag edited`
   or multi-layer `--spec edits.json` (values zero/mean/scaled_<f>/const=<f>, 16-col cap, chain with `--base <dir>`);
   writes `runs/wsp/edited/<tag>/` (gitignored) + edit.json hash.
   Inspect with `--show <tag>` / `--diff <a>,<b>`, validate with `--dry-run`.
   Verdict logic lives in `eval/wsp_verdict.mjs` (tested in `tests/wsp_verdict.test.mjs`):
   WIN needs ≥10pp loop cut vs base AND ≥5pp vs best of 3 randoms, no exact-regression, sanity ≤2pp.
6. Scoring last, once: `HOLDOUT_APPROVER=human eval/wsp_score_holdout.sh <tag>`
   for tags base/edited/rand-999/rand-1000/rand-1001. Single scoring only.
7. Verify: `bash scripts/verify_wsp.sh`, `node scripts/run-tests.mjs`.

Rules: holdout locked before first edit; analysts never see holdout; equal-size
random control on every run; sanity drop ≤2pp or the win is damage.
Capability floor: `eval/wsp_frontier.json` + `eval/wsp_frontier_score.py`
(10 trivial items, exact + loops) — any edit must hold base exact 7/10
before loop counting matters.

## WSP mode 2 (verbatim repetition, second seal)

Mode 1 closed with all edits inside random variance (`docs/wsp-mode-verdict.md`).
Same machinery, new failure: verbatim non-compliance (loop OR not-exact).
See `docs/wsp-mode2-stage1-plan.md` (plan) and `docs/wsp-mode2-stage2-verify.md`
(revised: exact-fail primary, loop co-signal).

1. Freeze mode-2 split: `node scripts/freeze_wsp2_split.mjs` (30 copy probe
   with verbatim answers + shared 9 sanity, sealed 40-copy holdout + hash;
   overlap 0 incl. mode-1 ID space or exit 1; re-freeze needs
   `WSP2_ALLOW_REFREEZE=human`). Flags: `--dry-run` / `--check` / `--help`
   never write; unknown flags exit 2.
2. Reproducer: `node eval/wsp_gen_gguf.mjs --manifest data/wsp2-probe.manifest.json --out runs/wsp/wsp2-probe-base.json`
   then `python eval/wsp2_score.py --gens runs/wsp/wsp2-probe-base.json --probe data/wsp2-probe.manifest.json`.
   Kill unless union fail ≥50%.
3. Analyst/scorer/edit/holdout mirror mode 1 with `wsp2_*` files and `wsp2-`
   IDs; holdout scoring is `WSP2_APPROVER=human eval/wsp2_score_holdout.sh <tag>`.
4. Verify: `bash scripts/verify_wsp2.sh`, `node scripts/run-tests.mjs`.

## WSP mode 4 (math exact-fail, pair-removal, third seal)

Modes 1–3 closed with all single-col edits inside random variance
(`docs/wsp-mode3-verdict.md`). Same machinery, new cell: combinatorial
pair-removal on stepwise-math exact-fail. See `docs/wsp-mode4-stage1-plan.md`
(plan) and `docs/wsp-mode4-stage2-verify.md` (revised: 25 hard + 5 anchors,
D4-1–D4-4 binding).

1. Freeze mode-4 split: `npm run freeze:wsp4` (`node scripts/freeze_wsp4_split.mjs`, 30 math probe =
   25 hard + 5 easy anchors + shared 9 sanity, sealed 40-item holdout
   34 hard + 6 anchors + hash; overlap 0 incl. mode-1/mode-2 ID spaces and
   probe-vs-holdout prompt text or exit 1; re-freeze needs
   `WSP4_ALLOW_REFREEZE=human`). Flags: `--dry-run` / `--check` / `--help`
   never write; unknown flags exit 2.
2. Reproducer: `node eval/wsp_gen_gguf.mjs --manifest data/wsp4-probe.manifest.json --out runs/wsp/wsp4-probe-base.json`
   then `python eval/wsp_score.py --gens runs/wsp/wsp4-probe-base.json --probe data/wsp4-probe.manifest.json`.
   Kill unless exact-fail ≥70% AND n_pass ≥3. Base: 31/34 fail (91.2%), 3 passes.
3. Analyst/scorer/edit/holdout mirror modes 1–2 with `wsp4_*` files and
   `wsp4-` IDs (exact-fail labels, HF-native screen+trial); holdout scoring
   is `WSP4_APPROVER=human eval/wsp4_score_holdout.sh <tag>`. One
   pre-registered same-layer top-2 pair (zero, 1152 weights) vs 3 matched
   pair-zero randoms (seeds 9001–9003). Win: ≥10pp vs base AND ≥5pp vs best
   random, frontier 7/10 held, sanity ≤2pp.
4. Verify: `npm run verify:wsp4` (`bash scripts/verify_wsp4.sh`), `node scripts/run-tests.mjs`.

## What's Inside

```text
crucible/
├── .aikit/
├── .gitattributes
├── .gitignore
├── .npmrc
├── .python-version
├── LICENSE
├── README.md
├── analysts/
├── assets/
├── configs/
├── data/
├── docs/
├── eval/
├── package.json
├── publish/
├── requirements.txt
├── runs/
├── scripts/
├── tests/
└── train/
```

npm: `freeze`/`freeze2`/`freeze3`/`freeze4`/`freeze5`/`freeze6`/`freeze7`/`freeze8`/`freeze9`/`freeze10`/`freeze11`/`freeze12`/`freeze13`/`freeze14`/`freeze15`/`freeze16`/`freeze:wsp`/`freeze:wsp2`/`freeze:wsp5`/`freeze:wsp5b`/`freeze:wsp5c`/`freeze:wsp6`/`freeze:wsp7`/`freeze:wsp8`, `check:split2`/`check3`/`check4`/`check5`/`check6`/`check7`/`check8`/`check9`/`check10`/`check11`/`check12`/`check13`/`check14`/`check15`/`check16`/`check:wsp`/`check:wsp5`/`check:wsp5b`/`check:wsp5c`/`check:wsp6`/`check:wsp7`/`check:wsp8`, `corpus:freeze`/`corpus:check`, `pin:check`/`pin:verify`, `materialize:grader`, `janitor`, `test`, `verify`/`verify:wsp`/`verify:wsp2`, `smoke`, `audit:payload`, `baseline:train`, `score:gguf`/`score:v3`/`score:v4`/`score:v5`/`score:v6`/`score:v7`/`score:v8`/`score:v9`/`score:v10`/`score:v11`/`score:v12`/`score:v13`/`score:v14`/`score:v15`/`score:v16`/`score:wsp5`/`score:wsp5b`/`score:wsp5c`/`score:wsp6`/`score:wsp7`/`score:wsp8`, `regrade:wsp5`/`regrade:wsp5b`/`regrade:wsp5c`/`regrade:wsp6`/`regrade:wsp7`/`regrade:wsp8`, `prune:wsp5`, `score:holdout`, `audit:wall`/`audit:wall16`/`audit:mutants`/`audit:constraints`/`audit:discrimination` (one pre-freeze gate: mutants, constraints, free checks, bar size), `bar16` (apply the frozen run-16 bar to saved passes), `control16` (refuse a loaded host speed window before a one-shot wall), `wall16` (run the human-gated wall chain: control, four passes, regrades, bar, refusing unless both candidate hashes match the selection passes)

## Rules

Conventional commits, explicit staging, never force-push, push only on instruction.
Never commit weights, datasets, checkpoints, tokens, or holdout IDs — hashes and
manifests only. Training on holdout or repeated peeks invalidates the run.

<!-- aegean:brand-assets:start -->
## 🎨 Brand Assets

> **AI-Generated Brand Artwork.** The banner and logo are **AI-generated brand assets**. They are illustrative and may not literally depict every feature or the full project scope.
<!-- aegean:brand-assets:end -->
