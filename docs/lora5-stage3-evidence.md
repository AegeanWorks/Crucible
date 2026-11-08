# crucible LoRA run-5 — Stage 3 evidence (v2 split)

Status: complete. Freeze → base → smoke → two seeds → train2 selection → one
holdout2 pass. The burned v1 holdout was never used. Per-item outcomes and
generated texts are preserved under `runs/` (gitignored).

## Gate state

| Step | State | Evidence |
|---|---|---|
| v2 split + pin | green | freeze2 check; pin2 7/7 |
| API train2-only | green | 67 targeted tests |
| Base baseline | green | base f16 3/57 holdout2 |
| Smoke | green | fixed-batch loss moved; roundtrip true |
| Full run | green | run5a 20/76; run5b 21/76 |
| Holdout2 | green | one base + one selected candidate |

## 1. v2 freeze

```text
[freeze2:check] ok crucible-split-v2 train 138 holdout 57 overlap 0 burned-v1 excluded
[corpus:check] ok count 76 sha c794136f4814ac07
```

- Holdout2: 25 code + 16 comprehension + 16 recall.
- Train2: 138 (76 verified corpus + 62 never-trained IDs).
- Burned v1 seal sha `af95ec9d...` is excluded from both sides; pin2 records it.
- Pin2 `crucible-grader-v2` verifies the same grader files plus the v2
  split/holdout hashes.

## 2. Base baseline (one pass)

`base-f16-v2`, f16 GGUF, context 8192:

| Split | Pass | Code | Comprehension | Recall | Check |
|---|---:|---:|---:|---:|---:|
| holdout2 | **3/57 (5.3%)** | 0/25 | 0/16 | 3/16 | 9.0% |
| train2 corpus | 13/76 (17.1%) | — | — | — | 28.7% |

Per-item outcomes and texts saved in `runs/score-base-f16-v2.json` and
`runs/gens/base-f16-v2.json`; one audit line in `runs/holdout2_audit.jsonl`.

## 3. Smoke and full run

Smoke: `--train --steps 6` fixed-batch loss 0.2831 → 0.2503; roundtrip true.

| Run | Seed | Fixed loss | Train2 76 | Check | Short 6 |
|---|---|---:|---:|---:|---:|
| train-run5a | 20261108 | 0.2831 → 0.1721 | 20/76 (26.3%) | 42.5% | — |
| train-run5b | 20261109 | 0.2831 → 0.1722 | **21/76 (27.6%)** | 41.0% | 3/6 |

Selection rule: highest train2 item pass; tie-break check rate. **run5b**
selected. Base train2 13/76; both seeds improve by +7/+8 items; the short-six
slice still regresses 4/6 → 3/6 (trade-off, reported).

## 4. Holdout2 (one candidate pass)

`run5b-f16-v2`, f16 GGUF sha `609b8c30...`, context 8192:

| Arm | Overall | Code | Comprehension | Recall | Check |
|---|---:|---:|---:|---:|---:|
| Base f16 | 3/57 (5.3%) | 0/25 | 0/16 | 3/16 | 9.0% |
| run5b | **4/57 (7.0%)** | **1/25** | 0/16 | 3/16 | **16.2%** |

- Code item pass: **0/25 → 1/25** (`pub-mbpp-11` gained).
- Code check rate: 8.9% → 19.0% (+10.1pp).
- Per-item flips: base-only `recall-v10-pin-50-0` (lost); candidate-only
  `pub-mbpp-11` and `context-v12-order-1` (gained). Net +1; McNemar exact with
  b=1, c=2 gives p≈1.0 — not significant.
- Overall check 10/111 → 18/111 (+7.2pp).
- Audit: exactly two lines (`base-f16-v2`, `run5b-f16-v2`); no v1 holdout use.

## 5. Analysis triple (selected run5b)

- **Diff:** late-stack `lora_B` mass dominates; adapter changes are distributed.
- **Probe:** frozen 48-item train-comprehension embeddings, mean cosine shift
  **0.00535**, max 0.01185. Movement + probe = real signal.
- **Ablate:** zero-all → **13/76**, exactly base; top-decile → 21/76 (same item
  pass, check 37.7%). The gain collapses with the whole adapter; it is not
  localized to the top ten matrices.
- **Verdict:** move + probe + full-adapter collapse = real but distributed.
  The code item gain is one item; the check-weighted code gain is larger.

## 6. Efficiency

| Arm | Quality/GB | Quality/sec | Wall items/s | Median tok/s |
|---|---:|---:|---:|---:|
| Base f16 | 21.03 | 0.106 | 0.145 | 50.08 |
| run5b f16 | **27.78 (+32%)** | 0.071 | 0.191 | 98.77 |

Candidate wins per GB and on this run's wall clock; the existing quality/sec
formula is lower because its throughput sample was much higher. Speed is
machine-load contaminated; do not claim a speed win. Variance: one deterministic
holdout pass per arm; the +1 item is within binomial noise.

## 7. Failures / limitations

- Code item gain is one item (0/25 → 1/25); overall +1 within noise.
- Short-six train slice regresses 4/6 → 3/6.
- Top-decile ablation does not localize the gain.
- Holdout2 is only 57 items; per-item flips are reported, but paired
  significance is p≈1.0.
- The base run and candidate run were on the same f16 engine but different
  machine load; quality/sec comparisons are weak.
- The old run-4 v1 holdout is burned and not used anywhere in run-5.

## 8. Repro commands

```sh
node scripts/freeze_split_v2.mjs --check
node train/freeze_corpus.mjs --check
npm run pin:check
python train/sft.py --train --epochs 3 --seed 20261109 --run train-run5b
python train/merge_adapter.py --checkpoint train-run5b --out train-run5b-merged
python ../modelduck/node_modules/node-llama-cpp/llama/llama.cpp/convert_hf_to_gguf.py \
  checkpoints/train-run5b-merged --outfile "$USERPROFILE/.modelduck/models/train-run5b-F16.gguf" --outtype f16
node eval/score_gguf_file.mjs --file train-run5b-F16.gguf --split train2 --corpus --tag run5b-f16-train
# holdout2 was spent once; do not rerun
```
