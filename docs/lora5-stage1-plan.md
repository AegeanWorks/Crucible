# crucible LoRA run-5 — Stage 1 PLAN (v2 split)

Status: Stage 1 plan for the replacement cycle after run-4 was invalidated
(`docs/run4-invalid.md`, ADR-044). No model work is authorized until the v2
split is frozen and Stage 2 verifies it. The v2 freeze already exists; this
document records the plan it implements.

## Gates (unchanged, never lowered)

1. Own grader green on base before it may judge; ModelDuck `npm test` +
   `tune:gate` green as cross-check.
2. Frozen split: train on train2 only; holdout2 locked before step one.
   The burned v1 holdout is excluded from both sides and never reused.
3. Grader frozen and pinned (`data/grader.pin2.json`, `crucible-grader-v2`).
4. Every checkpoint reproducible: base hash, corpus hash, split hash, config
   hash, grader pin, seed, adapter sha, GGUF sha.
5. Metric: suite `evaluateResponse`; item pass = all checks; check-weighted
   rate secondary; no length reward; per-item outcomes preserved on holdout2.
6. Analyst API reads train2 only; no route reaches holdout2.
7. Budget: 4 h wall, 90 min training, 10 GB RAM, 3 GB disk; overrun stops.
8. Holdout2 spent once for the base and once for the selected candidate.

## Base and method

- Base: `HuggingFaceTB/SmolLM2-135M-Instruct` rev
  `12fd25f77366fa6b3b4b768ec3050bf629380bac`, fp32 HF for training; f16 GGUF
  for scoring (same path as base and candidate).
- Why: the 135M model fits the CPU budget; the run-4 failure was an invalid
  holdout and a weak signal, not a reason to change base mid-cycle. A larger
  base would be a separate Stage 1/2.
- Method: LoRA r=16, alpha=32, dropout 0.1, targets q/k/v/o; completion-only
  ChatML SFT with a true mini-batch loop; 3 epochs over the 76 verified code
  items = 57 optimizer steps per seed; two seeds `20261108`, `20261109`;
  AdamW lr 2e-4, wd 0.01, maxlen 1024, micro 4; fp32.
- Budget: measured 1.9 GB RSS, 10–22 s/step; 57 steps ≈ 20–45 min/seed; two
  seeds ≈ 40–90 min; corpus already frozen; scoring 57 holdout items at
  ~12–50 tok/s. Wall cap 4 h.

## Split v2

- Source: v1 train pool (195), minus the 76 trained corpus IDs, minus all 67
  burned v1 holdout IDs. Clean pool: 25 code, 48 comprehension, 46 recall.
- Holdout2: 25 code + 16 comprehension + 16 recall = **57**, selected
  deterministically by `SHA-256("crucible-split-v2:"+id)` ascending.
- Train2: **138** IDs (76 verified corpus + 62 unused), disjoint from
  holdout2; v1 holdout excluded from both.
- Frozen files: `data/train2.manifest.json`,
  `.sealed/holdout2.ids.json`, `data/holdout2.sha256`,
  `data/split2.manifest.json`.
- Pin: `data/grader.pin2.json` — same grader file hashes; new split/holdout
  hashes; `retiredHoldoutSha256` records the burned v1 seal.

## Grader and scoring

ModelDuck suite v17 is unchanged and pinned. Holdout2 scoring uses
`eval/score_gguf_file.mjs --split holdout2`, f16 GGUF, context 8192. It requires
`HOLDOUT_APPROVER=human`, refuses a second tag, appends
`runs/holdout2_audit.jsonl`, and saves **per-item outcomes plus generated texts**
under `runs/` (gitignored). A fresh checkout verifies the recorded artifact; it
does not re-decode holdout2.

## Analyst roster and API

Local watchers: weight-diff (`lora_B` norms), frozen 48-item comprehension probe
(mean cosine shift), train ablation (zero-all and top-decile). No external calls;
payload audit must stay 0.

API (`analysts/server.mjs`) now reads `data/train2.manifest.json` as its
allowlist; every ID outside train2 (including all of holdout2) is 403 + audit.
Bearer token, eval cap 200, proposal auto-cap 2/day, train-launch requires an
explicit `CRUCIBLE_APPROVER`; no holdout route exists.

## Files to touch

`scripts/freeze_split_v2.mjs`, `data/train2.manifest.json`,
`.sealed/holdout2.ids.json`, `data/holdout2.sha256`,
`data/split2.manifest.json`, `data/grader.pin2.json`,
`tests/grader_pin.test.mjs`, `tests/guards.test.mjs`, `analysts/server.mjs`,
`eval/score_gguf_file.mjs`, `train/sft.py`, `package.json`,
`scripts/verify.*`, `README.md`, `docs/run4-invalid.md`,
`docs/lora5-stage1-plan.md`, `docs/lora5-stage2-verify.md`,
`docs/lora5-stage3-evidence.md`, `docs/lora5-stage4-check.md`,
`.aikit/decisions.md`.

## Verify commands

```sh
node scripts/freeze_split_v2.mjs --check
node train/freeze_corpus.mjs --check
npm run pin:check
node --test tests/
node eval/score_gguf_file.mjs --file SmolLM2-135M-Instruct-F16.gguf \
  --split holdout2 --tag base-f16-v2 --context 8192   # base once
```

## Risks

- v2 holdout is only 57 items; a +1 item is noise. The claim must stay narrow.
- Clean pool has only 25 code items; code item pass needs a real gain, not just
  check credit.
- The 76-item corpus is small; overfit is the prior failure mode. The probe,
  ablation, and short-slice checks must decide.
- Any holdout2 access outside the human-gated scorer invalidates the cycle.
