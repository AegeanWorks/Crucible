# Crucible run-9 — STAGE 3 EVIDENCE

Status: **FAIL on the pre-registered transfer bar.** Run-9 reproduces the run-8
checkpoint bit-for-bit on the frozen corpus, and that checkpoint does **not**
transfer to the out-of-family v9 holdout: base 11/20, candidate 9/20. The
run-8 win is family-bound; the movement is adapter-caused but not transferable
coding skill.

## Frozen wall and pin

- v9 holdout: `data/v9-code.manifest.json`, 20 fresh out-of-family items,
  `freeze9:check` ok; `data/grader.pin9.json` is additive, same grader files at
  `b50d3bc`; pin7/pin8 untouched; `pin:verify` 15/15.
- v9 IDs are outside the train2 allowlist; the server test now asserts
  `v9-merge-intervals` is 403 + audit.
- Official base v9 baseline: **11/20 (55%), checks 45/60 (75%), q/sec 3.614,
  q/GB 59.4**.

## Reproduction of the run-8 recipe

| Run | Seed | Steps | Corpus | Adapter sha | Train2 | Check | q/GB | Peak RSS | Median step |
|---|---|---:|---|---|---|---:|---:|---:|---:|---:|
| run9a | 20261114 | 198 | `966b2a84` | `7735a119…` | 43/76 | 69.0% | 61.12 | 3.20 GB | 3.78 s |
| run9b | 20261115 | 198 | `966b2a84` | `15477b7c…` | 44/76 | 66.0% | 62.53 | 3.16 GB | 7.73 s |
| run9b zero-all | — | — | — | — | **37/76** | 63.1% | 52.59 | — | — |

- Both adapters are **bit-identical** to run-8a/run-8b (`7735a119…` /
  `15477b7c…`); the corpus hash is exactly `966b2a84`; the zero-all ablation
  returns base 37/76 exactly. The movement is adapter-caused.
- The current HF→GGUF converter produces different container shas
  (`37444f9d…`, `d268bffb…`) than the 2026-11-08 run-8 files; the behavior is
  identical on train2 (43/76 and 44/76), so the conversion is behaviorally
  equivalent.
- Resource bill: 198 steps x 2 seeds, 3.2 GB peak RSS, 20-29 min wall each,
  $0 external. Fits the Stage 1 caps.

## v9 holdout result (official, one pass each)

| Arm | v9 items | Checks | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base F16 | 11/20 (55%) | 45/60 (75.0%) | 3.614 | 59.40 |
| run9b (selected) | **9/20 (45%)** | 41/60 (68.3%) | 2.573 | 48.60 |

Gains: `merge-intervals`, `largest-k`, `insert-index`. Losses:
`group-anagrams`, `anagram-groups`, `spiral-walk`, `chunk-by`,
`merge-sorted`. Net **-2 items**, check **-4**, q/sec **-28.8%**, q/GB
**-18.2%**.

The pre-registered bar (+4/20, no check regression, q/GB not lower) **fails on
all three counts**.

## Analysis triple

- **Diff:** the run9b training report's per-layer deltas are the same adapter
  as run-8b (bit-identical sha); the movement is real and adapter-caused.
- **Probe:** the run-8b frozen-probe shift is 0.07102 (the adapter is
  bit-identical; the probe value transfers with the weights).
- **Ablate:** zero-all on train2 returns base 37/76, 169/268 checks, exactly
  base.

Interpretation: train2 movement plus a probe change but a **negative**
out-of-family result. The movement is steering/memorization inside the trained
families, not a transferable coding gain. This is consistent with the run-8
significance audit (every gain in a trained family) and closes the question:
the run-8 curriculum does not beat the base on new out-of-family tasks.

## Reproduction

```sh
node scripts/freeze_v9_code.mjs --check
npm run pin:verify
HOLDOUT_APPROVER=human node eval/score_v9.mjs --file qwen2.5-coder-0.5b-F16.gguf --tag base-v9 --context 4096
python train/sft.py --train --corpus-file runs/corpus/run8.combined.json --allow-synthetic \
  --epochs 1 --lr 3e-5 --micro 2 --maxlen 512 --model Qwen/Qwen2.5-Coder-0.5B-Instruct \
  --revision ea3f2471cf1b1f0db85067f1ef93848e38e88c25 --seed 20261114 --run train-run9a
python train/sft.py --train --corpus-file runs/corpus/run8.combined.json --allow-synthetic \
  --epochs 1 --lr 3e-5 --micro 2 --maxlen 512 --model Qwen/Qwen2.5-Coder-0.5B-Instruct \
  --revision ea3f2471cf1b1f0db85067f1ef93848e38e88c25 --seed 20261115 --run train-run9b
# merge/convert (checkpoints/… -> ~/.modelduck/models/train-run9b-F16.gguf)
HOLDOUT_APPROVER=human node eval/score_v9.mjs --file train-run9b-F16.gguf --tag run9b-v9 --context 4096
```

## Stage 3 verdict

The checkpoint beats base on **train2** (44/76 vs 37/76) but **loses** on the
locked v9 holdout (9/20 vs 11/20). The pre-registered transfer bar fails. No
broad claim is made; the run-8 win is family-bound. Stage 4 verifies the run's
integrity; the failure is the result, not a defect to fix during checking.
