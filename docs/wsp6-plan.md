# WSP6 plan - cleanup, one model, behavioral template edit

Status: confirmation done. The template edit met the pre-registered +6 bar on
WSP6 (A 13/60 -> 19/60, B 43/60 unchanged), but the net gain is entirely the
`longest-run` family and is not statistically significant. No broad claim. See
`docs/wsp6-results.md` and ADR-056.

## Cleanup

Deleted all crucible experiment checkpoints and candidate GGUFs:

- `checkpoints/*` (LoRA adapters, merged dirs, zero-all dirs)
- `train-run*`, `wsp5*`, `wsp5b*` GGUFs
- old edited/pruned variants

Kept baselines and the user's ModelDuck library:

| kept | why |
|---|---|
| `qwen2.5-coder-0.5b-F16.gguf` | primary baseline and editable model |
| `qwen2.5-coder-0.5b-Q8_0.gguf` | compression baseline |
| `SmolLM2-135M-Instruct-F16/Q4` | historical baselines |
| Phi / Llama / Qwen 1.5B / Qwen instruct | user's ModelDuck models, untouched |

Free disk after cleanup: **24.7 GB** (was ~8.1 GB).

## Chosen model

**Qwen2.5-Coder-0.5B-Instruct F16**, revision
`ea3f2471cf1b1f0db85067f1ef93848e38e88c25`, sha `ef32fe9d...`.

Why this one:

- It is the only recent model with editable HF weights and a clean baseline.
- Q8 is a compression artifact, not a capability model.
- SmolLM2-135M is historical and weaker.
- The 1.5B coder is Q4 GGUF; it is not the editable baseline and would change
  the scale question.

## Abstract edit: behavioral template, not another blind prune

The 30-item failures are mostly missing edge-case guards, not missing
capacity. The model already knows the algorithms. The edit therefore changes
the **model's instruction template**, not its weights:

```text
Always handle empty inputs and edge cases explicitly.
```

It is appended to the system message in the Qwen chat template. Weights are
unchanged; the GGUF is 994,157,120 bytes vs 994,157,088 (+32 bytes of
template).

## Dev screen (WSP5c, spent pair)

| arm | A target | B retention | combined | checks | q/GB |
|---|---:|---:|---:|---:|---:|
| base F16 | 9/30 | 23/30 | 32/60 | 72.8% | 57.56 |
| template edit | **12/30** | **24/30** | **36/60** | **75.6%** | **64.79** |

Item flips:

```text
A gains: factor-sum-1, longest-run-0/1/2
A loss:  initials-0
B gain:  mode-1
```

The gains are exactly the empty/edge-case family. This is a promising
behavioral effect, but WSP5c is a **screen**, not a confirmation.

## Is 30 enough?

No. Exact McNemar power (5000 simulations per cell, alpha 0.05):

| true net effect | n=30 | n=60 | n=100 | n=150 |
|---|---:|---:|---:|---:|
| 5pp | 0.018 | 0.082 | 0.172 | 0.265 |
| 10pp | 0.090 | 0.294 | 0.544 | 0.754 |
| 20pp | 0.386 | 0.814 | 0.971 | 0.998 |

A 30-item pair only reliably detects a ~20pp effect (39% power), not the
observed +3/30 (10pp, 9% power). A 60-item pair is powered for 20pp (81%) but
not 10pp (29%). A 10pp claim needs roughly 150-180 items per test.

## Next step

Freeze a **WSP6 60+60** pair (60 target, 60 retention) and score the base and
the template edit once. Pre-register **+6 Test A items (20pp)** with no Test B
regression, because 60 is powered for 20pp. Treat a +3/60 result as
directional only, not a claim. If the effect is genuinely 10pp, the definitive
pair must be ~150 items per test.
