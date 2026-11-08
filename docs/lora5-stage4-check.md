# crucible LoRA run-5 — Stage 4 CHECK (v2 split)

Status: **PASS, clean-room qualified.** The v2 holdout was frozen before any
model work. The only holdout2 accesses are the official base baseline and the
single selected-candidate pass. Per-item outcomes are preserved. The burned v1
holdout is not used anywhere.

## Fresh-checkout setup

- Worktree: `projects/crucible-stage5`, detached at `ef805e5`.
- Code from the commit; local data copied in: all `.sealed/*.json`, the frozen
  corpus, `score-base-f16-v2.json`, `score-run5b-f16-v2.json`,
  `score-run5b-f16-train.json`, `train-run5b.json`, `holdout2_audit.jsonl`, and
  the generated texts for both holdout2 arms. These are data, not code.

## Gates

| Check | Result |
|---|---|
| `freeze_split.mjs --check` (v1 history) | ok suite v17 overlap 0 sealed-roundtrip ok |
| `freeze_split_v2.mjs --check` | ok train 138 holdout 57 overlap 0 burned-v1 excluded |
| `freeze_corpus.mjs --check` | ok count 76 sha c794136f4814ac07 |
| `npm run pin:check` | 7/7; grader v2 + split/holdout hashes match |
| `node --test tests/` | **99/99 pass** |
| ModelDuck `npm test` | **575 pass, 1 skip, 0 fail (576 tests)** |
| ModelDuck `tune:gate` | passed (code 9→9, comprehension 0→0, recall 6.5→6.5) |
| Train2 repro from fresh checkout | run5b **21/76 (27.6%), check 41.0%** — exact |
| Holdout2 artifact | model sha `609b8c30...` matches; pin v2; testHash `6f91233c...` |
| Per-item outcomes | 57/57 preserved in the score JSON |
| Seal audit | holdout2 ∩ train2 = 0; ∩ corpus = 0; ∩ burned v1 = 0; prompt overlap 0 |
| Audit | exactly two lines: `base-f16-v2`, `run5b-f16-v2`; no v1 tag |
| External calls | none; payload audit 0 |

Holdout2 was not re-decoded in the fresh checkout; that would be a repeat and
would invalidate the cycle. The fresh check verifies the pin, seal, model hash,
recorded score, per-item outcomes, and audit.

### Saved-text regrade (no decode)

A separate fresh worktree at `e5d9327` copied only the saved holdout2 texts and
scores, then ran `eval/regrade_saved.mjs` with pin2:

```text
base-f16-v2:    57/57 agreement, regraded 3/57,  checks 10/111, pinHash c3415bf6...
run5b-f16-v2:   57/57 agreement, regraded 4/57,  checks 18/111, pinHash c3415bf6...
```

No model was loaded and no decode occurred. This is the pinned-grader replay of
the saved texts the reviewer requested; the recorded per-item outcomes matched
exactly.

## Result

| Arm | Overall | Code | Comprehension | Recall | Check |
|---|---:|---:|---:|---:|---:|
| Base f16 | 3/57 (5.3%) | 0/25 | 0/16 | 3/16 | 9.0% |
| run5b f16 | **4/57 (7.0%)** | **1/25** | 0/16 | 3/16 | **16.2%** |

- **Code item pass: 0/25 → 1/25** (`pub-mbpp-11` gained).
- **Code check rate: 8.9% → 19.0% (+10.1pp).**
- Overall check: 10/111 → 18/111 (+7.2pp).
- Per-item flips: gained `pub-mbpp-11`, `context-v12-order-1`; lost
  `recall-v10-pin-50-0`. Net +1. Exact McNemar b=1, c=2 → p≈1.0; the +1 item
  is not statistically significant.
- This is a clean code-item win at the item level (1 vs 0) and a larger
  check-weighted code gain, but it is one item on a 25-item code holdout.

## Base sanity / forgetting

Train2 full: base 13/76 → run5a 20/76 → run5b 21/76 (+8 items). The six-item
short slice regresses 4/6 → 3/6. This is a trade-off; no unqualified “no
forgetting” claim. The v2 holdout2 code gain is real but narrow.

## Analysis triple (selected run5b)

- **Diff:** distributed late-stack `lora_B` mass; no single-column story.
- **Probe:** frozen 48-item train-comprehension embeddings, mean cosine shift
  **0.00535**, max 0.01185.
- **Ablate:** zero-all → **13/76**, exactly base; top-decile → 21/76 (same item
  pass, check 37.7%). The gain collapses with the whole adapter; it is not
  localized to the top ten matrices.
- **Verdict:** move + probe + full-adapter collapse = real, adapter-caused, but
  distributed and narrow. The code item gain is one item; the check-weighted
  code gain is the stronger signal.

## Efficiency

| Arm | Quality/GB | Quality/sec | Wall items/s | Median tok/s |
|---|---:|---:|---:|---:|
| Base f16 | 21.03 | 0.106 | 0.145 | 50.08 |
| run5b f16 | **27.78 (+32%)** | 0.071 | 0.191 | 98.77 |

Candidate wins per GB and on this run's wall clock; the existing quality/sec
formula is lower because its throughput sample was higher. Speed is
machine-load contaminated; no speed win is claimed. Variance: one deterministic
holdout2 pass per arm; the +1 item is within binomial noise.

## Failures / limitations

1. **Gain is one item.** Code 0/25 → 1/25; overall 3/57 → 4/57. McNemar p≈1.0.
2. **Short-six regression.** 4/6 → 3/6 despite full-train improvement.
3. **Top-decile non-localization.** Zeroing the top ten matrices leaves item
   pass unchanged (21/76), so the gain is not attributable to those layers.
4. **quality/sec lower.** Per-GB is higher; speed comparison is load-confounded.
5. **No re-decode.** The recorded artifact is audited; a fresh decode would be a
   repeat holdout and is forbidden.
6. **v1 burned.** The invalid run-4 holdout is excluded everywhere; any future
   use would be a new violation.

## Exact commands

```sh
git -C projects/crucible worktree add --detach ../crucible-stage5 ef805e5
# copy local seals/corpus/score artifacts, then:
node scripts/freeze_split.mjs --check
node scripts/freeze_split_v2.mjs --check
node train/freeze_corpus.mjs --check
npm run pin:check
node --test tests/
node eval/score_gguf_file.mjs --file train-run5b-F16.gguf --split train2 \
  --tag stage4-repro-train5 --corpus        # 21/76 reproduced
# holdout2 artifact: audit only; do not rerun
```
