# WSP5 Stage 1 - two-test manual-edit plan

Status: plan as executed. The two tests were frozen before any edit; the base
was scored once on both. No gradients and no new training.

## Goal

A manually edited Qwen2.5-Coder-0.5B model that improves a measurable
performance metric while the two frozen tests show what happened. The primary
performance metric is quality/GB (the project's per-GB metric); item quality is
the guard.

## Model

Base: `Qwen/Qwen2.5-Coder-0.5B-Instruct`, revision
`ea3f2471cf1b1f0db85067f1ef93848e38e88c25`, F16 GGUF
`qwen2.5-coder-0.5b-F16.gguf` (994,157,088 bytes, sha `ef32fe9d...`).
Grader: ModelDuck `b50d3bc`, canonical pin7.

## Two frozen tests

Both are new short-code items with reference solutions checked by the pinned
suite. No ID or prompt overlaps the suite, train2, the corpus, v7, or v8.

- Test A (target): 10 skill-family items (common ending, run encode/decode,
  first letters, match initials, sentence case, factor sum/count/largest,
  longest run). Frozen manifest `data/wsp5-a.manifest.json`, 10 items.
- Test B (retention): 10 control/retention items (digit root, Caesar, nth
  prime, array mode, even squares, diagonal sum, binary, sorted unique,
  inclusive sum, flatten one). Frozen manifest `data/wsp5-b.manifest.json`,
  10 items.

Freeze command: `node scripts/freeze_wsp5_tests.mjs`; check:
`node scripts/freeze_wsp5_tests.mjs --check`. The pin is
`data/wsp5.pin.json`.

## Manual edits

1. **Activation-guided structural prune (surgical).** Rank each MLP neuron by
   mean absolute post-SiLU activation on 20 train2 dev prompts times its
   down-column norm; remove the lowest 5% of gate/up rows and down columns;
   update `intermediate_size`. Command:
   `python scripts/prune_qwen_mlp.py --fraction 0.05 --criterion activation --prompts runs/wsp5-dev-prompts.json --out checkpoints/wsp5-act05`.
2. **Q8_0 low-bit edit (compression).** Rewrite the F16 weights as Q8_0:
   `convert_hf_to_gguf.py <base snapshot> --outtype q8_0`.

Controls: a 5% random prune and a 5% weight-norm prune. The weight-norm prune
is rejected on the dev gate before the two tests.

## Scoring and pass rule

`node eval/score_wsp5.mjs --file <gguf> --tag <tag>` scores A and B in one
deterministic pass (temperature 0, seed 42, context 4096, f16 KV). The base,
Q8_0, activation prune, and random prune each get one pass.

- **Clean win:** Test A pass rate does not fall, Test B pass rate does not
  fall, check rate does not fall, and quality/GB rises.
- **Mixed:** one test rises and one falls, or combined quality is flat.
- **Negative:** combined quality falls.

The activation prune is expected to be the surgical test; Q8_0 is the
efficiency test. A win is claimed only for an arm meeting the clean-win rule.
