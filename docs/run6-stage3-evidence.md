# crucible run-6 — Stage 3 evidence (Qwen2.5-Coder-0.5B, v5)

Status: complete negative. v5 was frozen before model work; base and one
selected candidate were scored once each. The stronger student improves train2
but does not beat the base on v5 code items.

## Base

- `Qwen/Qwen2.5-Coder-0.5B-Instruct` rev `ea3f2471...`; f16 GGUF 0.926 GB.
- v5 base: **15/20 (75%), check 83.3%, q/sec 2.959, q/GB 80.99**.
- train2 base: **37/76 (48.7%), check 63.1%**.
- Per-item outcomes/texts saved; v5 audit `runs/v5_audit.jsonl`.

## Full run

D12: 1 epoch, lr 5e-5, micro 2 × 512, 38 steps/seed, seeds 20261110/20261111.

| Run | Fixed loss | Train2 | Check | Resource |
|---|---|---:|---:|---|
| train-run6a | 0.0803 → 0.0515 | 44/76 (57.9%) | **70.9%** | median step 30.4 s, peak 3.33 GB |
| train-run6b | 0.0803 → 0.0483 | 44/76 (57.9%) | 68.7% | same recipe |

Selection: run6a (tie on 44/76, higher check rate).

## v5 holdout

| Arm | v5 items | Check | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base Qwen 0.5B | **15/20 (75%)** | 83.3% | 2.959 | 80.99 |
| run6a | **14/20 (70%)** | 85.0% | **3.659** | 75.59 |

- **No code item gain:** candidate loses one item (14 vs 15).
- Check rate +1.7pp; q/sec +24%; **q/GB -6.7%**.
- The required “code item gain plus quality/sec and per-GB improvement” is not
  met. v5 is spent and locked; no re-decode, no reuse.
- Saved-text regrade with pin5: base 20/20 agreement, 15/20; run6a 20/20
  agreement, 14/20; checks 50/60 vs 51/60.

## Analysis triple (run6a)

- **Probe:** Qwen-specific 48-prompt frozen comprehension probe, mean cosine
  shift **0.00083**, max 0.00102 — tiny representation movement.
- **Ablate:** zero-all adapter returns **37/76**, exactly the Qwen base; the
  train2 gain is adapter-caused.
- **Diff:** small distributed `lora_B` movement; no localized layer story.
- **Verdict:** train2 movement + tiny probe + full-adapter collapse. The
  adapter changes train2 behavior, but it does not add a v5 code item; the
  check-rate/speed gains are not the required code item + per-GB win.

## Failure record

The stronger student raised the base floor (15/20) and the adapter raised check
credit and speed, but lost one item and per-GB. This is an honest negative, not
a goal claim. A new cycle needs a different learning signal (or a still stronger
student) and a new v6 holdout frozen before model work.
