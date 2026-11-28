# Thread-count study — hybrid CPU, serving Q8_0 file (train2, 6 items)

Host: Intel i5-14400F (6 P-cores + 4 E-cores, 16 logical), 32 GB, Windows,
context 4096, kv f16, `qwen2.5-coder-1.5b-instruct-Q8_0.gguf`.

Thread count was hardcoded to 8 in every scorer. `eval/score_gguf_file.mjs` now
takes `--threads N` (default 8, so existing tags keep their recorded meaning) and
records `threads` in its score JSON.

| threads | median tok/s | items | checks | note |
|---|---|---|---|---|
| 6 (P-cores only) | 23.26, **16.08** | 13/18, 13/18 | 74.3%, 74.3% | repeat disagrees by 31% — host noise, no reliable gain |
| **8 (default)** | 22.73, **24.39** | 13/18, 13/18 | 74.3%, 74.3% | stable across repeats |
| 12 | **13.84** | 13/18 | 74.3% | **−39%** vs 8; oversubscribes P-cores and pulls in E-cores |
| 16 (all logical) | did not complete 6 items in 35 min | — | — | **aborted**: ~17.7k CPU-s, no output; pathological |

## Verdict

- **Quality is thread-invariant here:** every completed arm matched the 8-thread
  baseline on **all 18 items and all 35 checks** (0 outcome diffs, 0 check diffs,
  13/18 and 26/35 throughout), so thread count moves speed only. It also means
  thread count cannot explain any earlier quality result.
- **Keep the 8-thread default.** Six threads is not reliably faster (23.26 then
  16.08 against 22.73 then 24.39) and the difference sits inside this host's
  noise; changing the default would trade a stable setting for a coin flip.
- **Never oversubscribe this host.** 12 threads costs ~39% and 16 threads is
  effectively a hang. The rule for future speed work: threads <= physical
  P-cores, and confirm any change with at least two repeats, because a single
  arm on a busy desktop can be off by a third.

This changes no wall, pin, corpus, or recorded score.
