# crucible run-6 — Stage 1 PLAN (Qwen2.5-Coder-0.5B, v5 holdout)

Status: Stage 1 plan for the stronger-student cycle. v5 is frozen before model
work; this document records the plan it implements. Run-4 is invalid; v3/v4
are spent negatives (ADR-046/047). No v1/v3/v4 holdout is reused.

## Gates (unchanged)

1. Grader green on base; ModelDuck `npm test` + `tune:gate` green.
2. Frozen split: train on train2 only; v5 holdout locked before step one.
3. Grader pinned: suite v17 + v5 item manifest (`crucible-grader-v5`).
4. Every checkpoint: base revision, corpus hash, split hash, config hash,
   grader pin, seed, adapter sha, GGUF sha.
5. Metric: suite `evaluateResponse`; item pass = all checks; check-weighted
   secondary; no length reward; per-item outcomes/texts preserved.
6. API train2-only; no route reaches v5.
7. Budget: 3 h training, 4 h wall, 10 GB RAM, 3 GB disk; kill on overrun.
8. v5 spent once for base, once for selected candidate.

## Base and why

`Qwen/Qwen2.5-Coder-0.5B-Instruct`, revision
`ea3f2471cf1b1f0db85067f1ef93848e38e88c25` (HF safetensors cached; f16 GGUF
`qwen2.5-coder-0.5b-F16.gguf`, 988 MB). Why: the 135M line failed fresh-code
transfer (v3/v4), while this code-specialized 0.5B has a materially higher
code prior and still fits CPU training. Per-GB is relative to its own 0.5B base,
not the 135M model.

## Method and budget

- LoRA r=16, alpha=32, dropout 0.1, targets q/k/v/o; completion-only ChatML
  SFT; true mini-batch loop; 2 epochs over the 76 verified code items
  (19 steps/epoch = 38 steps/seed), micro 4, maxlen 1024, fp32, AdamW lr 2e-4,
  seed pair `20261110`, `20261111`.
- Compute: weights 0.5B × 4 B = 2.0 GB; LoRA ~9 MB + moments; activations
  ~2–3 GB at 4x1024; peak budget 8 GB (box free 8.4 GB at plan time; kill at
  10 GB). Disk: f16 GGUF 1 GB + merged 1 GB + adapters; 3 GB cap.
- Step time is unmeasured for 0.5B; Stage 2 measures a 2-step smoke before the
  full run. If projection exceeds 3 h, stop and re-plan; do not lower gates.

## Split and grader

- train2: 138 IDs (76 verified code corpus + 62 unused); the corpus is the
  training data.
- v5: 20 fresh short standalone code items, no setup; all reference solutions
  pass `evaluateResponse`; none are suite v17, v3, v4, or train2 IDs.
- Pin5: `data/grader.pin5.json` (`crucible-grader-v5`) with the same grader
  file hashes plus the v5 manifest/item/test hashes.
- v5 scorer: `eval/score_v5.mjs`, f16 GGUF, context 4096, human-gated, one-shot,
  per-item outcomes + texts; audit `runs/v5_audit.jsonl`.

## Analysts and API

`analysts/server.mjs` reads train2; v5 IDs are outside it and get 403 + audit.
Local triple: weight diff (`lora_B` norms), frozen 48-item comprehension probe,
train2 ablation (zero-all/top-decile). No external calls.

## Files to touch

`configs/base.yaml` (pin new base), `configs/lora.yaml`/`budget.yaml` for the
0.5B run, `train/sft.py` (revision pin + base revision in report),
`train/merge_adapter.py` (base/revision args), `eval/score_v5.mjs`,
`eval/v5-code-items.mjs`, `scripts/freeze_v5_code.mjs`,
`data/v5-code.manifest.json`, `data/grader.pin5.json`, tests/pins, README,
docs/run6-*.md, ADRs.

## Verify commands

```sh
node scripts/freeze_v5_code.mjs --check
node scripts/freeze_split_v2.mjs --check
node train/freeze_corpus.mjs --check
npm run pin:check
node --test tests/
```

## Risks

- 0.5B base may already pass most v5 items (ceiling) or too few (no contrast);
  baseline decides before training.
- 0.5B training is ~4x the 135M step time; the 3 h cap may be tight.
- Per-GB is worse than the 135M model in absolute terms; the claim is vs its
  own base, same size.
- Any v5 access outside the scorer invalidates the cycle.
