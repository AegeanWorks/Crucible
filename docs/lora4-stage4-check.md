# crucible LoRA run-4 — Stage 4 CHECK

> **INVALID — DO NOT CITE.** The HF holdout scorer read the sealed IDs and
> began decoding before the official scoring; the frozen-wall gate makes that
> disqualifying and not fixable. The v1 holdout is burned. This document is
> retained only as the failure record; the valid replacement is run-5
> (`docs/lora5-stage4-check.md`, ADR-045) on the v2 split. See
> `docs/run4-invalid.md` and ADR-044.

Status: **INVALID / withdrawn**. The selected checkpoint beats its base on the
locked holdout by one item; the gain is adapter-caused, but narrow and not
statistically robust. The exam was not re-run: the holdout was executed once
for the base and once for the candidate, exactly as the gate requires.

## Fresh-checkout setup

- Worktree: `projects/crucible-stage4`, detached at commit `67990c8`
  (`fix(crucible): make frozen manifests LF-stable in fresh checkouts`).
- Code is from the commit; local data copied in: all `.sealed/*.json`, the
  frozen corpus (`runs/corpus/teacher.completions.json`), and the recorded
  score artifacts (`score-base-f16.json`, `score-run4b-f16.json`, both full-train
  scores, `holdout_audit.jsonl`, `train-run4b.json`). These are data, not code.
- The first fresh-checkout attempt failed: Git checked JSON/hash files out as
  CRLF, so byte-exact `freeze_split --check` and `freeze_corpus --check`
  drifted, and the WSP seals were absent from the worktree. This was a
  reproducibility bug, not a model result. Fix: `.gitattributes` pins LF for
  JSON/SHA/JS/Python/Markdown/shell files, and both manifest checks normalize
  CRLF before comparing (commit `67990c8`). Re-check below is green.

## Gates

| Check | Result |
|---|---|
| `node scripts/freeze_split.mjs --check` | `ok suite v17 overlap 0 sealed-roundtrip ok` |
| `node train/freeze_corpus.mjs --check` | `ok count 76 sha c794136f4814ac07` |
| `npm run pin:check` | 5/5; pinned grader files + split/holdout hashes match |
| `node --test tests/` | 96/96 pass |
| ModelDuck `npm test` | 574 pass, 1 skip, 0 fail (575 tests) |
| ModelDuck `tune:gate` | passed (code 9→9, comprehension 0→0, recall 6.5→6.5) |
| Train repro from fresh checkout | run4b **20/76 (26.3%), check 41.4%** — exact match |
| Holdout artifact hashes | model SHA `7ef0cd25...` matches recorded score; testHash `6f91233c...` |
| Seal audit | ID overlap 0; exact prompt-text overlap 0; normalized prompt-text overlap 0; corpus non-train 0; corpus holdout 0 |
| Seed audit | train `20261102`, eval `[42, 7, 1234]` — disjoint |
| Holdout audit | exactly two lines: `base-f16`, `run4b-f16` |
| External calls | none; payload audit 0 violations |

The holdout was **not** re-decoded in the fresh checkout. A second decode is a
repeat holdout access and would invalidate the run. The fresh check verifies the
pinned grader, the seal, the model file hash, the recorded score hash, and the
test hash; it does not re-spend the holdout.

## Result

| Arm | Holdout items | Code | Comprehension | Recall | Check rate |
|---|---:|---:|---:|---:|---:|
| Base f16 | 5/67 (7.5%) | 4/35 | 0/16 | 1/16 | 23.8% |
| Selected run4b | **6/67 (9.0%)** | 4/35 | 0/16 | 2/16 | **25.8%** |

- Overall: +1 item (+1.5pp).
- Code: item pass flat (4/35); check rate 29.4% → 31.1% (+1.7pp).
- Recall: +1 item; comprehension flat.
- Wilson 95% CIs: base [3.2%, 16.3%], candidate [4.2%, 18.2%]. The +1 item is
  within noise; this is a narrow win, not a robust improvement.

## Base sanity / forgetting

The full train corpus improves 13/76 → 20/76 (+7 items, +9.2pp; check 28.7% →
41.4%). The six-item short slice, however, regresses 4/6 → 2/6. This is a real
trade-off: broad train improvement with a local regression on the short tasks.
It does not satisfy an unqualified “no catastrophic forgetting” claim; report
it as a trade-off. The short slice was not used for selection.

## Analysis triple (selected run4b)

- **Diff:** learned `lora_B` mass is late-stack `o_proj` (layers 27, 29, 29,
  28, 26; 0.27–0.29 norms); early layers quiet.
- **Probe:** frozen 48-item train-comprehension embeddings: mean cosine shift
  0.00457, max 0.00922 — movement plus a small probe change.
- **Ablate:** zero-all adapters → 13/76, exactly base; top-decile zero → 21/76
  (check 38.8%). The gain collapses with the whole adapter, so it is
  adapter-caused; it is not localized to the top ten matrices.
- **Verdict:** move + probe = real signal; movement alone would be
  memorization; probe alone would be steering. Here the gain is real but
  distributed and narrow. The top-decile result is an attribution caution, not
  a clean layer story.

## Efficiency and variance

| Arm | Quality/GB | Quality/sec (rate / median tok/s) | Notes |
|---|---:|---:|---|
| Base f16 | 29.76 | 0.585 | 0.252 GB |
| run4b f16 | **35.71** | 0.474 | 0.252 GB + ~8.6 MB adapter |

Candidate wins per GB (+20%). The quality/sec formula is lower because the rate
gain is small relative to the median throughput; wall-clock items/s is
contaminated by machine load (base ran under heavier load), so no speed win is
claimed. Variance: one deterministic holdout per arm; the item gain is within
the Wilson interval. No paired McNemar because per-item holdout outcomes were
not persisted; per-task deltas are the available evidence.

## Failures and repro steps

1. **HF holdout path too slow.** 0.36–1.28 tok/s; a full 67-item holdout would
   exceed the 4-hour cap. Repro: `scratch/gen_bench.py` (32 tokens, 89.9 s).
   Fix: f16 GGUF path (D10), 12.8–31 tok/s.
2. **First HF holdout context overflow.** The HF scorer read the sealed IDs
   and began decoding, then a recall item needed ~2201 tokens against a 2048
   context. It wrote no generations, score, or audit line and no output was
   inspected or used; it is recorded as a failed harness attempt, not a result.
   Fix: context 8192. The official f16 base/candidate passes are the only
   scored holdout runs.
3. **Fresh checkout CRLF drift.** `freeze_split --check` and
   `freeze_corpus --check` failed on CRLF; WSP seals were absent. Fix:
   `.gitattributes` + normalized checks (commit `67990c8`). Repro: create a
   worktree without the fix and run both checks.
4. **Short-slice regression.** Base 4/6 → candidate 2/6 on the six short
   tasks, despite full train 13→20. This is a trade-off, not hidden.
5. **Top-decile non-localization.** Zeroing the top ten matrices did not reduce
   item pass (20→21), so the gain is not attributable to those layers alone.
6. **No per-item holdout outcomes.** The scorer recorded per-task rates, not
   per-item flips; paired significance cannot be computed post hoc without a
   repeat decode, which is forbidden.

## Exact check commands

```sh
# fresh worktree
git -C projects/crucible worktree add --detach ../crucible-stage4 67990c8
# copy local seals/corpus/score artifacts (data, not code), then:
node scripts/freeze_split.mjs --check
node train/freeze_corpus.mjs --check
npm run pin:check
node --test tests/
node eval/score_gguf_file.mjs --file train-run4b-F16.gguf --split train \
  --tag stage4-repro-train --corpus        # 20/76 reproduced
# holdout: recorded artifacts only; do not rerun
```
