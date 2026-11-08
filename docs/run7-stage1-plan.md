# crucible run-7 — Stage 1 PLAN (skill curriculum, Qwen2.5-Coder-0.5B, v6)

Status: Stage 1 plan for the different-learning-signal cycle. v6 is frozen
before any training; the synthetic corpus is generated only after the v6 freeze
and never contains v6 items.

## Gates (unchanged)

Grader green; train on train2/synthetic only; v6 locked before step one; pin6;
per-checkpoint hashes; item + check-weighted metric; API train2-only; budget;
v6 spent once for base + once for selected candidate.

## Base and why

`Qwen/Qwen2.5-Coder-0.5B-Instruct` rev `ea3f2471...` (same strong student as
run-6). Run-6 showed the student has a real code prior (v5 base 15/20) but a
plain SFT adapter did not add a code item. Run-7 changes the learning signal:
a targeted synthetic curriculum for the skill families the base fails, while
keeping the same student and size so per-GB is comparable.

## Method and budget

- LoRA r16 alpha32 dropout0.1 qkvo; fp32; completion-only ChatML; micro 2,
  maxlen 512; 1 epoch over 276 rows (76 verified code + 200 synthetic);
  138 steps; lr 5e-5; seed `20261112` (second seed if the first passes train2).
- Measured 0.5B: 30.4 s/step, 3.33 GB RSS; 138 steps ≈ 70 min; 2 seeds ≈
  140 min; cap 3 h. Disk <3 GB.
- Synthetic corpus: 8 families × 25 rows, all references verified by
  `evaluateResponse`; IDs `syn-*`; not v6, not holdout. Combined sha
  `71e00dee...`. Manifest `data/skill-corpus.manifest.json`.

## Split and grader

- train2: 76 verified code items + 200 synthetic training rows.
- v6: 20 fresh short code items, no setup, all references pass; pin6
  `crucible-grader-v6`; no v6 ID/prompt overlap with train2/corpus/suite.
- v6 scorer `eval/score_v6.mjs`: f16 GGUF, context 4096, human-gated, one-shot,
  per-item outcomes/texts, `runs/v6_audit.jsonl`.

## Analysts and API

API reads train2; v6 IDs are outside and get 403. Triple: weight diff, Qwen
frozen 48-prompt probe, zero-all/top-decile train2 ablation. No external calls.

## Files

`eval/v6-code-items.mjs`, `scripts/freeze_v6_code.mjs`,
`data/v6-code.manifest.json`, `data/grader.pin6.json`, `eval/score_v6.mjs`,
`train/gen_skill_corpus.mjs`, `data/skill-corpus.manifest.json`,
`train/sft.py` (`--allow-synthetic`), configs, tests, README, docs/ADRs.

## Verify commands

```sh
node scripts/freeze_v6_code.mjs --check
node train/gen_skill_corpus.mjs        # regenerates/verifies 200 rows
node --test tests/
```

## Risks

- Synthetic rows may teach surface patterns rather than transferable skill.
- v6 base is 10/20; a candidate must add a code item, not just checks.
- 0.5B after 1 epoch may overfit the small corpus; train2 and probe must decide.
- Per-GB is relative to the same 0.5B base.
