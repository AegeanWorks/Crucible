# crucible run-6 — Stage 2 VERIFY (Qwen2.5-Coder-0.5B, v5)

Status: Stage 2 verification of `docs/run6-stage1-plan.md`. Verdict: **VERIFY
with D12** (gentler schedule), then Stage 3.

## Re-read findings

- v5 freeze: `[freeze5:check] ok 20 fresh code items refs c2b8bcf6... items
  0cf5c987...`; all 20 references pass `evaluateResponse`; none are suite v17,
  v3, v4, or train2 IDs; pin5 `crucible-grader-v5`.
- Base Qwen2.5-Coder-0.5B-Instruct rev `ea3f2471...` loads; f16 GGUF
  `qwen2.5-coder-0.5b-F16.gguf` is 988 MB.
- v5 base baseline: **15/20 (75%), check 83.3%, q/sec 2.959, q/GB 80.99**.
  There is a 5-item ceiling but a real floor; contrast exists.
- train2 base: **37/76 (48.7%), check 63.1%**. Selection surface for the
  checkpoint.
- Budget: the first 0.5B smoke at micro 4 × 1024 OOM'd on a 2.06 GB logits
  allocation. Revised micro 2 × 512: measured 30.4 s/step, 3.33 GB RSS.
  38 steps/epoch ≈ 19 min/seed; two seeds ≈ 38 min; within the 3 h training
  cap. Disk 1 GB f16 + 1 GB merged + adapters, within 3 GB.
- The Qwen base already fits the 76-item corpus at fixed-batch loss 0.0803
  (3-step smoke did not move it). A 2-epoch/2e-4 schedule would overfit the
  already-fit corpus. D12 uses **1 epoch, lr 5e-5, 38 steps/seed**.
- API reads train2; v5 IDs are outside train2 and get 403 + audit. No holdout
  route.
- Metric is `evaluateResponse` item pass (all checks), check-weighted secondary,
  no length reward; v5 scorer saves per-item outcomes and texts.

## Wrong assumptions / cheaper alternatives

| Assumption | Reality | Correction |
|---|---|---|
| 0.5B fits micro 4 × 1024 | logits alone needed 2.06 GB; OOM | micro 2 × 512 |
| 2 epochs/2e-4 is needed | base fixed loss already 0.0803 | 1 epoch, lr 5e-5 (D12) |
| 0.5B is too slow for CPU | 30.4 s/step measured | 1 seed ≈19 min; two fit |
| v5 base has no ceiling room | 15/20, 5 items open | require a genuine code item gain, not a tie |
| Per-GB vs 135M | 0.926 GB vs 0.252 GB | claim only vs its own 0.5B base, same size |

Cheaper alternatives rejected: 135M retrain (fresh v3/v4 failures), full
fine-tune (memory/optimizer states), skip the second seed (variance gate).

## D12 binding

Train run6 on train2 with Qwen2.5-Coder-0.5B, LoRA r16 qkvo, fp32, completion-
only ChatML, micro 2, maxlen 512, **1 epoch (38 steps)**, lr 5e-5, seeds
`20261110` and `20261111`. Select on train2 only (item pass, then check rate).
Score the selected candidate once on v5. Require code item gain **and**
quality/sec + per-GB improvement over the Qwen base; otherwise no claim.

## Verdict

VERIFY with D12. Stage 3 may train, score train2, run the triple, and spend
v5 once for the selected candidate.
