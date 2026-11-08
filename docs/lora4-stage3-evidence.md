# crucible LoRA run-4 — Stage 3 evidence

> **INVALID — DO NOT CITE.** Run-4 was invalidated because the HF holdout
> scorer read the sealed IDs before official scoring (ADR-044,
> `docs/run4-invalid.md`). The v1 holdout is burned. Retained as a failure
> record only; the valid replacement is run-5 on the v2 split.

Status: invalid / withdrawn. Gate order: split + pin → API → baselines → smoke → full
run → one holdout. No holdout text or IDs are written here.

## Gate state

| Step | State | Evidence |
|---|---|---|
| 1. Split + pinned grader | green | freeze check; pin 5/5 |
| 2. Analyst API | green | 18/18 server tests |
| 2b. ModelDuck cross-check | green | 572 pass/1 skip; tune gate passed |
| 3. Baselines | green | base f16 train 13/76, holdout 5/67 |
| 4. Smoke | green | fixed-batch loss moved; roundtrip true |
| 5. Full run | green | four checkpoints; train selection |
| 6. Holdout | green | run4b 6/67 vs base 5/67, once each |

## 1. Split and grader lock

```text
[freeze:check] ok suite v17 overlap 0 sealed-roundtrip ok
grader pin: 5/5 tests
  - all pinned ModelDuck grader files match
  - split and sealed-holdout hashes match
  - a changed file fails with /drift in benchmarks/suite.mjs/
  - a missing file fails with /missing .../
```

Pin covers `benchmarks/suite.mjs`, `test-hash.mjs`, `tasks.mjs`, the item
modules, both reference-solution files, and `src/engine.js`. Holdout sha
`af95ec9d...`; train manifest sha `850c05d9...`.

## 2. Analyst API and ModelDuck cross-check

`node --test tests/server.test.mjs tests/server-http.test.mjs` = 18/18.
The fail-closed approval test proves `approverMatches("HUMAN", undefined)` is
false and a `train-launch` without `CRUCIBLE_APPROVER` returns 403. Holdout IDs
return 403; the eval cap returns 429; `/runs` excludes holdout files;
checkpoint metrics read train-only reports and reject traversal.

ModelDuck `npm test` = 574 pass, 1 skip, 0 fail (575 tests). `tune:gate` passed on the
trimmed one-model default baseline (the full three-model baseline is not
generated on this box):

```text
ok smollm2-135m-instruct-q4 code: 9% -> 9% (+0, tolerance 2.1)
ok smollm2-135m-instruct-q4 comprehension: 0% -> 0% (+0, tolerance 2.1)
ok smollm2-135m-instruct-q4 recall: 6.5% -> 6.5% (+0, tolerance 2.2)
Tune gate passed.
```

## 3. Corpus rebuild

The on-disk corpus was one item while the committed manifest recorded 78. A
fresh full teacher sweep exceeded the 90-minute cap, so the rebuild resumed
over the already-verified teacher IDs, then `ref_corpus.mjs` added reference
backfills. Every completion was re-checked with the suite's own
`evaluateResponse`; no holdout ID was read.

Result: **76 verified items**, sha
`c794136f4814ac07e2e7726c7351ca092de25501e32bb9c645f6484bb16a6ff1`,
25 excluded (23 original teacher misses + 2 current engine misses), 9 reference
backfills. `node train/freeze_corpus.mjs --check` green; current config hash
`38074c9f2c5b`. The historical run reports carry the pre-correction config
hash `e232ad69d4b7028a`; the trainer default `lr` was 2e-4, matching the run
reports, and `configs/lora.yaml` is corrected to 2e-4. Both hashes are recorded
in `data/run4-checkpoints.json`.

## 4. Smoke

Synthetic: `--smoke --steps 2` moved loss 0.7728 → 0.6461, roundtrip true.
Real corpus: `--train --steps 6` fixed-batch eval 0.2831 → 0.2503, roundtrip
true, adapter sha `28c91613...`. The six-step adapter scored 2/6 on the short
train slice (base 4/6), a warning that a few steps can degrade.

## 5. Baselines and the f16 path

HF generation measured 0.36–1.28 tok/s; a full holdout at suite maxTokens would
exceed the wall cap. The first HF holdout attempt hit a 2,048-token context
overflow on a recall item and wrote no score or audit line; it was abandoned,
not used. D10 scores both sides as f16 GGUF through ModelDuck's engine at
context 8192. Base f16 sha `29495de5...`; base Q4 remains the serving
cross-check (5/67).

| Arm | Items | Pass | Check | Median tok/s |
|---|---:|---:|---:|---:|
| Base f16, six-item slice | 6 | 4 (66.7%) | 65% | 31.25 |
| Base f16, full train corpus | 76 | 13 (17.1%) | 28.7% | 31.49 |
| Base f16, holdout | 67 | 5 (7.5%) | 23.8% | 12.83 |

The base holdout f16 result exactly matches the Q4 base 5/67, validating the
path. The six-item slice proved noisy: the full 76-item train corpus is the
selection surface.

## 6. Full run and selection

All runs use the frozen 76-item corpus, completion-only ChatML SFT, micro 4,
fixed-batch eval before/after, and the same f16 scoring path.

| Run | Schedule | Fixed loss | Short 6 | Full train 76 | Check 76 |
|---|---|---|---:|---:|---:|
| train-run4a | 3 ep, lr 2e-4, seed 20261102 | 0.2831 → 0.1652 | 2/6 | **20 (26.3%)** | 41.0% |
| train-run4b | 3 ep, lr 2e-4, seed 20261103 | 0.2831 → 0.1624 | 2/6 | **20 (26.3%)** | **41.4%** |
| train-run4c | 1 ep, lr 2e-5, seed 20261104 | 0.2831 → 0.2705 | 3/6 | 12 (15.8%) | 30.2% |
| train-run4d | 2 ep, lr 2e-5, seed 20261105 | 0.2831 → 0.2567 | 2/6 | not scored | — |

Selection rule (recorded before the candidate holdout): highest full-train item
pass; tie-break highest check-weighted rate; then lower fixed loss.
**train-run4b** is selected (20/76, 41.4% checks vs run4a 20/76, 41.0%). The
short six-item slice was not used to select; it is reported as a trade-off.

## 7. Holdout (one pass per checkpoint)

| Arm | Overall | Code | Comprehension | Recall | Check |
|---|---:|---:|---:|---:|---:|
| Base f16 (`base-f16`) | 5/67 (7.5%) | 4/35 | 0/16 | 1/16 | 23.8% |
| run4b (`run4b-f16`) | **6/67 (9.0%)** | 4/35 | 0/16 | 2/16 | 25.8% |

The overall gain is +1 item (+1.5pp); the code item pass is flat, code check
rate rises 29.4% → 31.1% (+1.7pp), and recall gains one item. The +1 item is
within binomial noise: Wilson 95% CIs base [3.2%, 16.3%], candidate
[4.2%, 18.2%]. This is a narrow, honest win, not a robust one.

Audit (`runs/holdout_audit.jsonl`) has exactly two lines: `base-f16` and
`run4b-f16`. Candidate GGUF sha `7ef0cd25...`. No repeat candidate scoring.

## 8. Analysis triple (both pre-registered seeds)

- **Diff:** top learned `lora_B` norms are late-stack `o_proj` (layers 27, 29,
  29, 28, 26; 0.27–0.29). Early layers are quiet. The adapter is not a single
  column edit; movement is distributed.
- **Probe:** frozen train-comprehension embeddings, 48 items: run4a mean cosine
  shift **0.00465** (max 0.01047); run4b **0.00457** (max 0.00922). Movement +
  probe change = real signal, not pure memorization; both shifts are small.
- **Ablate on train:** zero-all adapters → **13/76 (28.7% checks)** for both
  seeds, exactly the base; run4b top-decile zero → 21/76 (38.8% checks), so the
  gain is not localized to the top ten matrices. The full-adapter collapse
  establishes causality; the top-decile result is a distribution/attribution
  caution, not a clean single-layer story.

Verdict: move + probe = real; movement alone would be memorization; probe alone
would be steering. The gain is real but adapter-wide, distributed, and narrow.
Both pre-registered seeds show the same pattern; run4b is selected on the
pre-registered full-train tie-break.

## 9. Efficiency and variance

| Arm | Quality/GB | Quality/sec (rate / median tok/s) | Wall items/s |
|---|---:|---:|---:|
| Base f16 | 29.76 | 0.585 | 0.040 |
| run4b f16 | **35.71** | 0.474 | 0.137 |

Both models are 0.252 GB f16 (adapter adds ~8.6 MB, not counted in the serving
denominator). Candidate wins per GB (+20%) and is faster on this run, but the
existing quality/sec formula is lower because its rate gain is small relative
to throughput. Wall items/s is contaminated by machine load (base ran under
heavier load); do not claim a speed win from it. Variance: one deterministic
holdout per arm; the +1 item is not statistically distinguishable from zero.

## 10. Failures, regressions, limitations

- The six-item short slice regressed 4/6 → 2/6 for the selected checkpoint even
  though the full train corpus improved 13→20. This is a real trade-off and a
  failed no-forgetting check on those six tasks; do not hide it.
- The top-decile ablation did not reduce train item pass (20→21), so the gain
  cannot be attributed to a small set of late layers.
- The HF holdout path was too slow and the first attempt hit a context overflow
  with no score/audit; D10 replaced it. No HF holdout result is claimed.
- The tune cross-check used a one-model trimmed default baseline; the full
  three-model baseline was not generated on this box.
- Holdout is one deterministic run per arm; no paired McNemar because per-item
  outcomes were not persisted. Per-task deltas are the available evidence.

## 11. Repro commands

```sh
# gates
node scripts/freeze_split.mjs --check
node train/freeze_corpus.mjs --check
npm run pin:check
node --test tests/

# selected checkpoint (already trained; adapter + report in runs/checkpoints)
python train/merge_adapter.py --checkpoint train-run4b --out train-run4b-merged
python ../modelduck/node_modules/node-llama-cpp/llama/llama.cpp/convert_hf_to_gguf.py \
  checkpoints/train-run4b-merged --outfile "$USERPROFILE/.modelduck/models/train-run4b-F16.gguf" --outtype f16
node eval/score_gguf_file.mjs --file train-run4b-F16.gguf --split train --tag run4b-f16-train-full --corpus
# holdout was already spent once; do not rerun
```
