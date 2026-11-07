# crucible LoRA run-4 — Stage 1 PLAN

Status: Stage 1 only. Plan written out; **no code written, no weights touched,
no holdout access, no training launched.** Stage 2 must verify this plan
against both repositories before Stage 3 may implement anything.

Goal: a checkpoint that beats its own base on the locked held-out ModelDuck
tasks, with the gain traceable and explained by the diff/probe/ablate triple,
and with quality/sec and quality/GB reported. The project grades its own
homework, so the grader is versioned, pinned, and harder to change than the
model.

This is a new cycle on the LoRA track. The WSP track is closed
(`docs/wsp-mode4-verdict.md`, ADR-040). Existing LoRA verdicts
(`docs/wsp-stage4-check.md`, ADR-005, ADR-006) are the starting evidence:
run-1 and run-2 moved train items but did not transfer to holdout. Run-4
changes the learning signal, not the frozen exam.

## 1. Gates (set here, never lowered)

| Gate | Test | Pass condition |
|---|---|---|
| G1 own grader green on base | `node --test tests/`; `node eval/score_train.mjs` on base | 100% tests; base train scoring writes a valid score |
| G1 cross-check | ModelDuck `npm test`; `npm run tune:gate` | all tests pass (skips allowed); tune gate exits 0 |
| G2 split frozen | `node scripts/freeze_split.mjs --check`; ID and prompt-text overlap audit | drift 0, overlap 0, sealed roundtrip ok |
| G3 grader pinned | `data/grader.pin.json` + pin test | any grader file change fails the test until a recorded re-baseline |
| G4 reproducible | every checkpoint manifest | base revision, corpus sha, config sha, grader pin, seed, adapter sha, chat-template sha |
| G5 metric | suite `evaluateResponse` | item pass = all checks pass; no length reward; check-weighted rate reported second |
| G6 analysts | three jobs + API audit | diff/probe/ablate reports exist; no holdout ID accepted |
| G7 budget | wall/RAM/disk caps | any overrun stops the run; no drift |
| G8 holdout discipline | one sealed scoring per checkpoint | repeats invalidate the run; holdout never agent-callable |

The holdout is scored once for the base and once for the selected candidate.
The candidate is selected on the train split only. No holdout result may feed
back into a later checkpoint in this run.

## 2. Base model and why

`HuggingFaceTB/SmolLM2-135M-Instruct`, revision
`12fd25f77366fa6b3b4b768ec3050bf629380bac` (Apache-2.0), already cached and
pinned in `configs/base.yaml`. GGUF Q4 for the serving cross-check:
`SmolLM2-135M-Instruct-Q4_K_M.gguf`, sha256 `2e8040ce...`.

Why this base:

- The box is CPU-first (i5-14400F, 32 GB RAM, no CUDA; torch 2.15.0+cpu).
  A 135M fp32 model trains in tens of minutes, so two seeds fit one budget.
- Prior runs establish the exact failure: train movement without holdout
  transfer. Keeping the base fixed isolates the learning-signal change.
- Efficiency is part of the goal. At 135M the quality/GB denominator is small;
  a real gain here is the strongest per-GB result.
- The 1.5B coder model is the fallback only if Stage 2 proves the 135M
  signal cannot move at all. A new base would need a fresh pin, fresh corpus,
  fresh baseline, and a new Stage 1/2; it is not silently substituted.

## 3. Method and compute budget

- **Method:** LoRA, not full fine-tune. Full fp32 fine-tune of 135M fits RAM
  but has no reproducibility advantage and a larger checkpoint; LoRA keeps
  the base hash fixed and the artifact small.
- **Adapter:** r=16, alpha=32, dropout=0.1, targets `q_proj`, `k_proj`,
  `v_proj`, `o_proj` (same target set as run-1/2 for comparability).
- **Trainer:** the existing deterministic PyTorch loop in `train/sft.py`
  (not TRL). One trainer at a time, lock held.
- **Precision:** fp32 on CPU. No bf16/fp16 ladder in this run.
- **Schedule:** 3 epochs over the rebuilt verified code corpus, micro-batch 2,
  gradient accumulation 2 (effective 4), max sequence 1024, AdamW lr 1e-4,
  weight decay 0.01, 5% warmup then cosine to 10% of peak. Fixed seed pair
  `20261102`, `20261103`; no seed shopping.
- **Training text:** the tokenizer's ChatML template with the canonical
  `SYSTEM_PROMPT`, user prompt, assistant completion, EOS. Loss is on
  completion tokens only; prompt and padding tokens are masked with -100.
- **Evaluation text:** the same chat template and system prompt, greedy
  decoding, `max_new_tokens = prompt.maxTokens` (cap 1024), no sampling.
  This is the serving-shaped path; the current harness mismatch is a Stage 2
  item to verify, not an assumption.

Compute math (shown):

- Weights: 134.5M x 4 B = 538 MB.
- LoRA: ~2.2M trainable params x 4 B = 9 MB; AdamW moments ~18 MB.
- Activations: 2 x 1024 tokens x 576 hidden x 30 layers x ~8 saved tensors
  x 4 B ≈ 1.1 GB worst case; allocator peak budget 3 GB.
- Peak RAM budget: 4 GB (box has 12 GB free at plan time; kill at 10 GB).
- Disk: base cache unchanged; corpus < 2 MB; two adapters < 20 MB; HF gens
  < 20 MB. Budget 3 GB, kill at 5 GB.
- Time: corpus rebuild <= 90 min, training <= 90 min for two seeds,
  evaluation <= 60 min, analysis <= 30 min. Wall cap 4 h. A 3-step timed
  smoke in Stage 2 replaces this estimate with measured sec/step; if the
  measured projection exceeds the cap, the run is re-planned, not lowered.

Kill conditions: corpus < 60 verified items; loss NaN twice; no train-item
gain after the fixed schedule; RAM > 10 GB; wall > 4 h; disk < 3 GB free;
any holdout access outside the human-gated scorer.

## 4. Split and grader design

- **Split:** the committed ModelDuck-derived freeze, suite v17:
  taskHash `9e89fb9cc27ae435`, testHash `6f91233c4f2e0426`.
  Train 195 IDs (code 101, comprehension 48, recall 46); holdout 67 IDs
  (code 35, comprehension 16, recall 16). `scripts/freeze_split.mjs --check`
  must pass before and after the run.
- **Held-out proof:** holdout IDs are only in `.sealed/holdout.ids.json`
  (gitignored) and `data/holdout.sha256`; the train manifest and corpus never
  contain them. Stage 2 additionally checks exact and normalized prompt-text
  overlap, not only ID overlap.
- **Ported tasks:** crucible imports ModelDuck's `benchmarks/suite.mjs`
  (`PROMPTS`, `SYSTEM_PROMPT`, `evaluateResponse`) and
  `benchmarks/tasks.mjs` (`tuneRungs`, `taskSubsetHash`, `suiteSummary`).
  No task text is copied into crucible.
- **Scoring:** item pass = every check passes (the suite's own `jsTests`,
  `exact`, and format checks). Primary rate is passed items / total items.
  Secondary rate is passed checks / total checks; it rewards partial test
  correctness without rewarding longer output. `maxTokens` comes from the
  suite item, not from response length.
- **Versioning:** `data/grader.pin.json` records SHA-256 for the grader files
  (`benchmarks/suite.mjs`, `benchmarks/test-hash.mjs`, `benchmarks/tasks.mjs`,
  the item modules, and both reference-solution files) plus suite version,
  taskHash, testHash, and the sealed-holdout hash. A pin test fails on any
  drift. A deliberate re-baseline needs a recorded reason and a new history
  line; it is not a code edit the model can make.
- **Location:** `data/grader.pin.json`, `tests/grader_pin.test.mjs`,
  `data/holdout.sha256`, `.sealed/holdout.ids.json` (local only).

## 5. Analyst roster and API

Local watchers (no external calls):

- `analysts/diff.py` + checkpoint report: per-layer/module weight movement
  versus base; top-20 ranking.
- `analysts/probe_delta.py` on the frozen train-comprehension probe
  (`data/probe.manifest.json`): mean cosine shift. Probe shift alone is
  steering; movement plus shift is the real-learning signal.
- `analysts/ablate.py` + `train/gen_hf.py --zero`: zero all adapter matrices
  and the top-decile matrices, rescore the train subset. If the gain survives
  zeroing, the adapter is not the cause.

External reads (read-only) and triggers:

- ModelDuck `benchmarks/README.md`, `CHANGELOG.md`, and the suite modules for
  task semantics; no external API/LLM call in this run.
- Trigger for an external read: a grader/pin mismatch or an ambiguous check
  that local code cannot explain. The read is recorded as a derivative; no
  sealed content is sent.

Analyst API (`analysts/server.mjs`, local only):

- Bearer `CRUCIBLE_TOKEN`; no token means 401.
- `GET /runs`, `GET /checkpoints/<id>/metrics`: read-only history.
- `POST /evals/train`: IDs outside `data/train.manifest.json` -> 403 + audit;
  malformed/empty/duplicate input -> 400; eval cap 200.
- `GET/POST /proposals`: proposal queue; at most 2 auto-approved analyses per
  day; `train-launch` requires `X-Approver: HUMAN` and is recorded; caps in
  `configs/budget.yaml`.
- No holdout route exists. Holdout scoring is the human CLI
  `eval/score_holdout.sh` (approver env var), never an analyst endpoint.

## 6. Three analysis jobs

1. **Diff vs base:** report weight deltas by layer/module and the activation
   shift on a fixed train-only prompt slice. Output top-20 movement.
2. **Probe on frozen set:** compare base and candidate mean-pooled last-hidden
   embeddings on the 48 frozen train-comprehension prompts; report mean
   cosine shift and per-item spread. The probe set is train-only by
   construction; no holdout ID is embedded.
3. **Ablate on train:** zero all adapter weights and the top-decile adapter
   matrices, rescore the same train subset. Report pass delta per ablation.
   The triple verdict: movement + probe = real; movement alone = memorization;
   probe alone = steering; neither = noise.

## 7. Files to touch (Stage 3 only, exactly this list unless Stage 2 revises)

- `README.md` — run-4 quick reference and gates.
- `configs/base.yaml` — no revision change expected; verify pin only.
- `configs/lora.yaml` — r/dropout/targets/schedule/seed pair/step count.
- `configs/budget.yaml` — run-4 caps and kill conditions.
- `data/grader.pin.json` — new, grader hashes.
- `data/teacher.manifest.json` — regenerated corpus manifest (train IDs only).
- `data/corpus.manifest.json` — new, corpus hash + counts + config hash.
- `train/build_corpus.mjs` — only if the rebuild needs fail-closed guards.
- `train/sft.py` — chat template, completion-only masking, manifest fields,
  adapter hash, optional warmup/cosine.
- `train/gen_hf.py` — chat template, suite maxTokens, stats output.
- `eval/eval_gens.mjs` — check-weighted rate and stats.
- `eval/hf_stats.mjs` — new, throughput/GB math (small module).
- `eval/score_holdout.sh` — implement the human-gated one-shot scorer.
- `analysts/build_probe.py` — template consistency if needed.
- `analysts/probe_delta.py` — template consistency if needed.
- `analysts/server.mjs` — only if Stage 2 finds an auth/cap gap.
- `tests/grader_pin.test.mjs` — new pin test.
- `tests/checkpoint_manifest.test.mjs` — new reproducibility fields.
- `scripts/verify.sh` / `scripts/verify.ps1` — add the new gates.
- `package.json` — scripts for the new checks, if needed.
- `docs/lora4-stage2-verify.md`, `docs/lora4-stage4-check.md`,
  `.aikit/decisions.md` — verify/check/ADR records.

No weights, corpora, adapters, sealed IDs, or generated texts are committed.

## 8. Verify commands

```sh
# In projects/crucible
node scripts/freeze_split.mjs --check
node --test tests/
python analysts/payload_audit.py --since 0
python train/smoke.py --steps 10 --seed 20261102
python scripts/check_secrets.py --all   # from the AIKit root if available

# In projects/modelduck (cross-check; baseline created deliberately once)
npm test
npm run tune:gate
```

The exact Stage 3 commands will be recorded after Stage 2 revisions; no
command below is allowed to touch `.sealed/holdout.ids.json`.

## 9. Risks and mitigations

| Risk | Signal | Mitigation / kill |
|---|---|---|
| 135M too small | train rate does not move after fixed schedule | re-plan with a new Stage 1; do not lower the exam |
| Overfit / memorization | train up, probe flat, ablation kills gain | verdict memorization; no holdout claim |
| HF decode ≠ serving path | base HF rate far below base GGUF rate | Stage 2 measures both; fix only before baselines |
| Corpus corruption | corpus sha ≠ manifest sha | rebuild from train IDs; refuse train on drift |
| Holdout leak | ID or prompt-text overlap | freeze --check + overlap audit; zero tolerance |
| Grader drift | pin test fails | stop; recorded re-baseline only |
| Budget overrun | wall/RAM/disk threshold | kill, record, no drift |
| Analyst overreach | 403 on non-train ID | audit + tests; no holdout route |

## 10. Stage 1 done when

This document exists, is committed, and the Stage 1 ledger checkpoint carries
`--why --benefits --risks --mitigation`. No code has been written for the
run. Stage 2 re-reads both repositories and either verifies or revises the
plan before Stage 3 starts.
