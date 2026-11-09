# Crucible run-11 — STAGE 1 PLAN (stronger student)

Status: **plan only, no code written.** Run-9 and run-10 both showed that the
Qwen 0.5B's train2 gains do not transfer out of family. Run-11 changes the
**student**: Qwen2.5-Coder-1.5B-Instruct, the larger editable HF baseline,
with the same frozen wall and a new v11 holdout.

## Base and hypothesis

Base: **Qwen2.5-Coder-1.5B-Instruct**, HF revision
`2e1fd397ee46e1388853d2af2c993145b0f1098a` (resolved live). The Q4 GGUF in the
ModelDuck cache is inference-only; the HF weights are the training base. Why:
3x capacity over the 0.5B, and the two-corpus negative says capacity is the
limit, not corpus breadth.

Hypothesis: the 1.5B student can use the verified run-10 broad corpus to beat
its own base on a **new out-of-family v11 holdout** (greedy/array/string/
matrix tasks not in v10, the corpus, or prior splits).

Pre-registered bar: **v11 +4/20, no check-rate regression, quality/GB not
lower**, two seeds. If the base v11 floor is 0/20 or 20/20, stop.

## Method and budget

- LoRA r=16, alpha=32, dropout=0.1, targets q/k/v/o; fp32 CPU; `train/sft.py`;
  AdamW lr 3e-5, micro **1** (1.5B fp32 is ~6.2 GB weights; micro 1 keeps the
  activations inside the 10 GB RAM cap), maxlen 512; 1 epoch over the 396-row
  run-10 corpus; seeds 20261118/20261119; 2 seeds.
- Budget: 198 steps/seed; the 0.5B median was 2.57 s/step, the 1.5B is
  expected 3x slower (~8 s), so ~26 min/seed, ~1 h total; cap 4 h wall /
  180 min train; RAM 10 GB; disk 4 GB (model + adapters); external $0.
- **Stage 2 gate:** a 1.5B smoke load must show peak RSS <= 10 GB and a moving
  loss; if it does not fit, the 1.5B is rejected and the next decision is a
  method change, not another student.

## Split and grader

- **Train side:** the verified run-10 broad corpus (396 rows, raw sha
  `0b90c5e5`, trainer hash `5413d466`; 76 code + 120 retention + 200 broad).
  No new train IDs; the corpus is reused because the student is the variable.
- **v11 holdout:** 20 fresh items over ten new families not in v10/run-8/9/10
  or prior splits: best-time-to-buy-sell-stock, gas-station, jump-game,
  set-matrix-zeroes, word-search, number-of-provinces, course-schedule,
  product-except-self, move-zeroes, majority-element (two variants each).
  Frozen before scoring; `data/v11-code.manifest.json` +
  `data/grader.pin11.json` (same grader files at `b50d3bc`; additive;
  pin7/pin8/pin9/pin10 untouched).
- **Grader:** pinned ModelDuck suite at `b50d3bc`; `evaluateResponse`; base
  v11 official baseline, selected checkpoint one human-gated v11 scoring.

## Analysts and API

- The **1.5B probe** is built once with `build_probe.py --model
  Qwen/...1.5B` (the fixed `--base` path); diff, probe, zero-all ablation.
- API: `analysts/server.mjs`, train2 allowlist, Bearer token, caps; a v11 ID
  is outside -> 403 + audit.

## Files to touch (Stage 3)

- `eval/v11-code-items.mjs`, `scripts/freeze_v11_code.mjs`,
  `data/v11-code.manifest.json`, `data/grader.pin11.json`,
  `eval/score_v11.mjs`, `tests/v11_code.test.mjs`, package scripts.
- `configs/base.yaml` primary revision (record `2e1fd397...`),
  `configs/lora.yaml` run11, `configs/budget.yaml` run11.
- `data/probe-qwen15.manifest.json`, the run11 probe embeddings (gitignored).
- README, `docs/run11-stage1-plan.md` / `stage2-verify.md` /
  `stage3-evidence.md` / `stage4-check.md`, ADR-064.

## Verify commands

```sh
node scripts/run-tests.mjs
node scripts/verify_grader_pins.mjs
node scripts/freeze_split_v2.mjs --check
node train/freeze_corpus.mjs --check
node scripts/freeze_v11_code.mjs --check
python analysts/payload_audit.py --since 0
python train/sft.py --train --corpus-file runs/corpus/run10.combined.json --allow-synthetic \
  --epochs 1 --lr 3e-5 --micro 1 --maxlen 512 --model Qwen/Qwen2.5-Coder-1.5B-Instruct \
  --revision 2e1fd397ee46e1388853d2af2c993145b0f1098a --seed 20261118 --run train-run11a
HOLDOUT_APPROVER=human node eval/score_v11.mjs --file <run11-F16.gguf> --tag run11a-v11 --context 4096
```

## Risks and mitigations

- **RAM:** 1.5B fp32 + activations may approach 10 GB; micro 1 and the smoke
  gate decide before the full run; if over, stop and choose a method change.
- **v11 base floor:** a stronger base may be near the ceiling; the floor gate
  (0/20 or 20/20) stops an uninformative run.
- **Corpus reuse:** the run-10 corpus is train2/synthetic and does not contain
  v11 IDs/prompts; the freeze audits it.
- **Grader:** pin11 additive; pin7-pin10 untouched; `pin:verify` 15/15.
- **Budget:** 4 h wall, 180 min train, 10 GB RAM, 4 GB disk, $0 external; the
  60-step no-gain kill stops drift.
