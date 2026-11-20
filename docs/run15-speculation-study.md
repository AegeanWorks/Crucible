# Draft speculative decoding — measured, lossless, and slower on this host

Goal: raise generation speed without changing weights, the exam, or the text.
Speculative decoding with a draft model is the main lever of that shape, so it
was measured with the same node-llama-cpp build the pinned engine uses
(`scripts/bench_speculation.mjs`; the pinned engine itself has no draft
support, so this is a serving-path experiment rather than a change to the
frozen grader).

| arm | items | text identical to baseline | total ms | ms/item | vs baseline |
|---|---|---|---|---|---|
| no draft | 6 | — | 27,080 | 4,513 | 1.000x |
| draft max 8 | 6 | **6/6** | 37,344 | 6,224 | **0.725x** |
| draft max 16 | 6 | **6/6** | 36,240 | 6,040 | **0.747x** |

Target `qwen2.5-coder-1.5b-instruct-Q8_0.gguf` (1.53 GB), draft
`qwen2.5-coder-0.5b-Q8_0.gguf` (0.49 GB, same Qwen2.5-Coder tokenizer),
context 2048, 8 threads, greedy (temperature 0), 6 train2 items, prompts and
`maxTokens` from the pinned suite.

## What it establishes

1. **Lossless, as theory says.** Greedy sampling plus verification accepts only
   tokens the target itself would emit, and every arm reproduced the baseline
   text byte-for-byte on all 6 items. A future engine can adopt drafts without
   invalidating a score — this is now measured, not assumed.
2. **It is a loss on this host, so it is not adopted.** Drafting costs 25-28%
   more wall time. On CPU the draft model evaluates on the same 8 threads as the
   target, so each drafted token is a serial cost paid before the target can
   verify; unless acceptance is high enough to amortize it, speculation loses.
   That is the same shape as the earlier i8-KV-under-speculation result on
   another project's box: a technique that wins on GPU or idle many-core hosts
   can lose on a busy hybrid CPU.
3. **The alternative levers are already taken.** Prefill is not the bottleneck
   here: the shared system prompt is ~32 tokens and prompts average ~42, while
   replies run to 384 tokens, so decode dominates and prompt-prefix reuse would
   save a few percent at most. Quantization (ADR-069) remains the big win at
   1.85x with zero text change.

## Reproduce or re-test

```sh
node scripts/bench_speculation.mjs --items 6 --max-draft 8,16 --context 2048 --out runs/spec-bench.json
```

The script asserts text equality against its own no-draft arm and exits 0 only
when every arm is lossless; it decodes train-split items only and never touches
a wall. Re-run it before adopting a draft on any host with more cores or a GPU.
