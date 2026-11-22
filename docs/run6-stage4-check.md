# crucible run-6 — Stage 4 CHECK (Qwen2.5-Coder-0.5B, v5)

Status: **negative, no goal claim.** The stronger student improves train2 but
loses one v5 code item. v5 is spent and locked.

## Fresh-checkout setup

- Worktree `projects/crucible-stage6` at `6f2dda4` (run-6 code at `733b8ae`,
  config/pin metadata refresh, and the explicit test runner).
- Code from the commit; local data copied: all `.sealed/*.json`, the frozen
  corpus, v5/base/run6a scores, v5 gens, `train-run6a.json`, `v5_audit.jsonl`.

## Gates

| Check | Result |
|---|---|
| `freeze_split.mjs --check` | ok suite v17 overlap 0 sealed-roundtrip ok |
| `freeze_split_v2.mjs --check` | ok train 138 holdout 57 overlap 0 burned-v1 excluded |
| `freeze_v3_code.mjs --check` | ok 20 items refs d785803d… |
| `freeze_v4_code.mjs --check` | ok 20 items refs 03f30d93… |
| `freeze_v5_code.mjs --check` | ok 20 items refs c2b8bcf6… |
| `freeze_corpus.mjs --check` | ok count 76 sha c794136f… |
| `npm run pin:check` | 7/7 |
| `node scripts/run-tests.mjs` | **108/108 pass** |
| ModelDuck `npm test` | 575 pass, 1 skip, 0 fail |
| train2 repro | run6a **44/76 (57.9%), check 70.9%** — exact |
| v5 saved-text regrade | base **15/20**, run6a **14/20**, **20/20 agreement** each |
| v5 checks | base 50/60, run6a 51/60 |
| v5 seal audit | IDs/train/suite/corpus overlap **0**; prompt overlap **0** |
| v5 audit | exactly base-qwen05-v5 + run6a-v5 |

v5 was not re-decoded; the saved texts were re-graded with pin5.

## Result

| Arm | v5 items | Check | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base Qwen 0.5B | **15/20 (75%)** | 83.3% | 2.959 | 80.99 |
| run6a | **14/20 (70%)** | 85.0% | 3.659 | 75.59 |

- No code item gain; the candidate loses `v5-rotate-right` and gains none.
- Check rate +1.7pp; q/sec +24%; **q/GB −6.7%**.
- The required code item gain plus quality/sec and per-GB improvement is not
  present. No goal claim.

## Base sanity / triple

- Train2: base 37/76 → run6a 44/76 (+7 items, check 63.1% → 70.9%).
- v5 is a regression on item pass; the short standalone items do not transfer.
- Probe: Qwen-specific 48-prompt frozen set, mean cosine shift **0.00083**.
- Ablation: zero-all → **37/76**, exactly base; the train2 gain is adapter-caused.
- Diff: small distributed `lora_B` movement, no localized layer story.
- Verdict: train movement + tiny probe + full-adapter collapse; the adapter
  changes train2 but does not add a v5 code item. The check/speed gains are not
  the required code + per-GB win.

## Failures / limitations

1. **No code item gain** on v5; candidate 14 vs base 15.
2. **Per-GB lower** (−6.7%) despite q/sec higher.
3. v5 is spent; no retry/re-decode.
4. The 0.5B base has a high floor (15/20); the gentle adapter improved check
   credit but not item pass.
5. The first 0.5B training attempt OOM'd at micro 4 × 1024; D12 micro 2 × 512
   fits (30.4 s/step, 3.33 GB RSS).

## Exact commands

```sh
# v5 freeze and one-shot scores
node scripts/freeze_v5_code.mjs --check
HOLDOUT_APPROVER=human node eval/score_v5.mjs --file qwen2.5-coder-0.5b-F16.gguf --tag base-qwen05-v5 --context 4096
HOLDOUT_APPROVER=human node eval/score_v5.mjs --file train-run6a-F16.gguf --tag run6a-v5 --context 4096

# fresh checkout
git -C projects/crucible worktree add --detach ../crucible-stage6 6f2dda4
# copy local seals/corpus/scores/gens, then:
node scripts/freeze_v5_code.mjs --check
node train/freeze_corpus.mjs --check
npm run pin:check
node scripts/run-tests.mjs
node eval/score_gguf_file.mjs --file train-run6a-F16.gguf --split train2 --corpus --tag stage4-repro-run6 --context 4096
node eval/regrade_saved.mjs --tag run6a-v5 --gens runs/gens/v5-run6a-v5.json --score runs/score-v5-run6a-v5.json --pin data/grader.pin5.json
```
