# Crucible run-10 — STAGE 3 EVIDENCE (broad-code corpus)

Status: **FAIL on the pre-registered transfer bar.** A broad-code corpus moves
train2 strongly (47/76) but the selected checkpoint scores **7/20 on the new
out-of-family v10 holdout vs base 8/20**. Two different curricula (run-8 narrow,
run-10 broad) now both fail out-of-family transfer; the 0.5B's train2 gains are
family-bound/steering, not a broad coding capability.

## Frozen wall, corpus and probe

- v10 holdout: `data/v10-code.manifest.json` (20 fresh DP/grid/stack/selection
  items), `freeze10:check` ok; `data/grader.pin10.json` additive at `b50d3bc`;
  pin7/pin8/pin9 untouched. Base v10: **8/20 (40%), checks 33/60 (55%),
  q/sec 0.932, q/GB 43.2**.
- Broad corpus: `train/gen_run10_broad.mjs` generated **200 rows (20 families x
  10)**, every completion passed `evaluateResponse`; combined
  `runs/corpus/run10.combined.json` is 396 rows (76 code + 120 retention + 200
  broad), combined sha `0b90c5e5`, trainer corpus hash `5413d466`; the v10 IDs
  and prompts are audited out (`9c7aed38` broad sha).
- Probe: the fixed `analysts/probe_delta.py` now takes `--base`; the Qwen 0.5B
  probe (`data/probe-qwen.manifest.json`, 48 items, sha `7a98f735`) gives the
  run10a adapter a mean cosine shift of **0.07207** (max 0.08731). The old
  run-8/9 0.07102 value was SmolLM2-base and is not a Qwen probe.

## Training

| Run | Seed | Corpus | Adapter sha | Train2 | Check | q/GB | Peak RSS | Median step |
|---|---|---:|---|---|---|---:|---:|---:|---:|
| run10a | 20261116 | `5413d466` | `0384a750…` | **47/76** | 72.8% | 66.74 | 3.12 GB | 2.57 s |
| run10b | 20261117 | `5413d466` | `5647d4d7…` | 43/76 | 68.7% | 61.12 | 3.42 GB | 2.24 s |
| run10a zero-all | — | — | — | **37/76** | 63.1% | 52.59 | — | — |

- run10a: loss 0.6588 -> 0.0497, fixed 0.0803 -> 0.0785 (`moved:true`),
  round-trip true.
- run10b: loss 0.6355 -> 0.6909 (diverged), fixed 0.0803 -> 0.1615
  (`moved:false`); the seed is recorded as a failed seed, not selected.
- Zero-all on train2 returns base 37/76, 169/268 checks, exactly; the train2
  movement is adapter-caused.

## v10 holdout result (official, one pass each)

| Arm | v10 items | Checks | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base F16 | 8/20 (40%) | 33/60 (55.0%) | 0.932 | 43.20 |
| run10a (selected) | **7/20 (35%)** | 31/60 (51.7%) | 0.677 | 37.80 |

Gains: none. Losses: `v10-kth-smallest`. Net **-1 item**, check **-3.3pp**,
q/sec **-27.4%**, q/GB **-12.5%**. The pre-registered +4/20 bar, no check
regression, and q/GB not lower all fail.

## Analysis triple

- Diff: the run10a adapter's per-layer deltas are in `runs/train-run10a.json`;
  the movement is real and adapter-caused (zero-all returns base).
- Probe: Qwen probe mean shift **0.07207** (the probe base is fixed; the old
  run-8/9 SmolLM2 value is superseded).
- Ablate: zero-all 37/76 exactly.

Interpretation: movement + a real Qwen probe change, but a **negative**
out-of-family result. The broad corpus moves train2 (+10 over base) and the
probe, yet the v10 items are flat-to-worse. This is steering/memorization
inside the trained families, not transferable coding. The 0.5B's capacity, not
the corpus breadth, is now the limiting factor.

## Reproduction

```sh
node scripts/freeze_v10_code.mjs --check
HOLDOUT_APPROVER=human node eval/score_v10.mjs --file qwen2.5-coder-0.5b-F16.gguf --tag base-v10 --context 4096
node train/gen_run10_broad.mjs
python train/sft.py --train --corpus-file runs/corpus/run10.combined.json --allow-synthetic \
  --epochs 1 --lr 3e-5 --micro 2 --maxlen 512 --model Qwen/Qwen2.5-Coder-0.5B-Instruct \
  --revision ea3f2471cf1b1f0db85067f1ef93848e38e88c25 --seed 20261116 --run train-run10a
HOLDOUT_APPROVER=human node eval/score_v10.mjs --file train-run10a-F16.gguf --tag run10a-v10 --context 4096
```

## Stage 3 verdict

The selected checkpoint beats base on train2 (47/76 vs 37/76) but loses on the
locked v10 holdout (7/20 vs 8/20). The broad-corpus strategy fails the transfer
bar. The next cycle must change the student (the editable Qwen 1.5B is the
natural candidate if the budget fits) or the method; another 0.5B corpus is
unlikely to transfer. Stage 4 verifies the run's integrity; the failure is the
result.
