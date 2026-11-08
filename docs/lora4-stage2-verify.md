# crucible LoRA run-4 — Stage 2 VERIFY

Status: Stage 2 verification of `docs/lora4-stage1-plan.md`. Read-only against
both repositories plus two throwaway, train-only probes (decode probe, timing
probe). No code was written to the product, no training was launched, no
holdout was read. Verdict: **REVISE** (D1–D8 binding), then Stage 3.

## 1. Re-read findings

### 1.1 Base and split

- Base loads: `HuggingFaceTB/SmolLM2-135M-Instruct` fp32 in 5.5 s from cache;
  revision pin `12fd25f77366fa6b3b4b768ec3050bf629380bac` matches
  `configs/base.yaml`; runtime 134.5M params.
- Split is live: `node scripts/freeze_split.mjs --check` ->
  `[freeze:check] ok suite v17 overlap 0 sealed-roundtrip ok`.
- Counts: 195 train IDs (code 101, comprehension 48, recall 46), 67 holdout
  IDs (code 35, comprehension 16, recall 16).
- ID overlap: `[]`. Exact prompt-text overlap: `[]`. Normalized prompt-text
  overlap (lowercase + whitespace collapse): `[]`. No train corpus ID is
  outside the train manifest; no corpus ID is a holdout ID.
- Seeds: train seed base `20261102` (run seeds `20261102`, `20261103`) is
  disjoint from eval seeds `[42, 7, 1234]`.

### 1.2 The corpus on disk is stale — must be rebuilt

Read-only check:

```text
diskItems: 1        # only "javascript"
manifestKept: 78
disk corpus sha256: 8e22de8e9211eebb4fac77fce51e4ed67a9d6603077bfb26b4a5249119b52aff
manifest sha256:   3605a906e5b75f75a0821c4ff80667b98e3c6e2ee2b9ff12bfb9b7e9066dea2a
```

The recorded `runs/train-run3.json` claims 78 corpus items but the file it
would read today has one. A stranger cannot reproduce run-3 from the current
tree. Stage 3 must rebuild the corpus from `data/train.manifest.json` train IDs,
verify every completion through the suite's own `evaluateResponse`, freeze the
new sha, and refuse training on mismatch. This is a data-integrity repair, not
a model change; prior run reports stay historical and are not reused.

### 1.3 Training text does not match the model's chat template

SmolLM2-Instruct ships ChatML (`<|im_start|>system ... <|im_end|>`), confirmed
from the committed checkpoint `chat_template.jinja`. The trainer concatenates
`### Instruction:\n...\n\n### Response:\n` (`train/sft.py:249`) and never calls
`apply_chat_template`. The evaluator uses the same non-native wrapper
(`train/gen_hf.py:11`). This is a distribution mismatch between train and the
model's pretraining/inference template.

### 1.4 Prompt tokens are trained as targets

`masked_labels` (`train/sft.py:35-39`) masks only `attention_mask == 0`.
Instruction and wrapper tokens keep their labels, so the loss rewards
reproducing the prompt. The plan's completion-only loss is not the current
behavior; it is a repair.

### 1.5 HF decode is not serving-shaped

`train/gen_hf.py:140-142`:

- uses `### Instruction` and no system prompt;
- caps `max_new_tokens` at 256 even when the suite item allows 1024
  (`code-long`), truncating long functions;
- therefore the HF holdout baseline is not comparable to the GGUF serving
  baseline. Recorded: HF base holdout 1/67 (1.5%) vs GGUF base holdout 5/67
  (7.5%). The gap is not proof the model is better; it is proof the paths
  differ.

Throwaway decode probe on six **train-only** code items (same model, greedy,
seed 42, only the wrapper changed):

| Wrapper | Item pass | Check pass |
|---|---|---|
| current `### Instruction`, cap 256 | 0/6 | 5/24 |
| ChatML + canonical system prompt, cap 1024 | 1/6 | 7/24 |

Small n, direction clear: the current path is both wrong and weaker. The probe
took 301.9 s (current, 1483 output tokens) vs 203.3 s (chat, 2730 tokens) under
concurrent load; it is a correctness probe, not a speed claim.

### 1.6 Grader pin is not yet implemented

What exists:

- `data/train.manifest.json` carries `suiteVersion`, `taskHash`,
  `testHash`; `server.test.mjs` asserts the canonical `testHash`;
- `data/holdout.sha256` pins the sealed manifest;
- `node --test tests/` = 79/79 pass; ModelDuck `npm test` = 572 pass, 1 skip.

What is missing: no committed hash of the grader code (`benchmarks/suite.mjs`,
`benchmarks/test-hash.mjs`, item modules, reference solutions). A change to a
check could pass the current tests because only `testHash` (prompt-level) is
asserted. Stage 3 adds `data/grader.pin.json` and a pin test. The plan's G3 is
therefore a new build item, not an existing property.

Current grader file hashes measured for the pin (SHA-256):

```text
36c97eea... benchmarks/suite.mjs
13f354fe... benchmarks/test-hash.mjs
9f133360... benchmarks/tasks.mjs
7d0e3fab... benchmarks/own-items-v9.mjs
f8809b28... benchmarks/own-items-v10.mjs
a68fe2b5... benchmarks/own-items-v12.mjs
52098b93... benchmarks/own-items-v13.mjs
73d524d5... benchmarks/repo-items-v10.mjs
3a617ebc... benchmarks/repo-items-v11.mjs
6791aaee... benchmarks/repo-items-v13.mjs
2fac03cd... benchmarks/public-items.mjs
58821dad... benchmarks/comprehension-items.mjs
f18109f6... tests/reference-solutions-v9.js
efe64ba5... tests/reference-solutions-v13.js
cfd51d43... src/engine.js
```

### 1.7 Metric rewards correct code, not longer output

`evaluateResponse` (`benchmarks/suite.mjs:874-893`) runs each item's own checks
and returns `passed`/`total`; `eval/eval_gens.mjs` uses item pass = all checks
pass, and also records check-level pass rates. No check rewards length.
`maxTokens` comes from the suite item, but the current HF wrapper ignores it
above 256 (`gen_hf.py:141`), which is a truncation bug, not a metric bug. After
D3 the metric is normalized and tests-weighted exactly as planned.

### 1.8 Baseline and budget

Measured timing probe (fp32 CPU, LoRA r=16 qkvo, micro-batch 2, seq 1024,
3 steps): 1,843,200 trainable params; peak RSS **1.9 GB**; steps 2–3 took
**10.3 s and 22.5 s** under concurrent ModelDuck tune load. Conservative
projection at 22 s/step: 59 steps/seed = ~22 min/seed; two seeds = ~44 min.
Corpus rebuild (101 code items, teacher GGUF) + HF train/holdout generations +
analysis fits the 4 h wall cap with margin. The plan's 4 GB RAM budget is
confirmed; kill threshold remains 10 GB.

### 1.9 Analyst API

Existing server is local-only, Bearer-token gated, and train-only by
construction. `tests/server-http.test.mjs` proves 403 on a non-train ID, 400 on
malformed input, 429 after the eval cap, and proposal gating. `payload_audit
--since 0` = 0 violations.

Gaps found:

1. `CRUCIBLE_APPROVER` defaults to `"HUMAN"` (`analysts/server.mjs`), so a
   process started without the env var accepts `X-Approver: HUMAN`. Approval
   must fail closed when the env var is unset.
2. The auto-approval cap is per-process and never resets daily, while the plan
   says “per day.”
3. `GET /runs` returns an empty placeholder, not read-only run history;
   `GET /checkpoints/<id>/metrics` returns `metrics: null` instead of reading
   the committed train report.

None of these is a holdout leak; they are approval/history quality gaps. D6
fixes them before any analyst-gated launch.

### 1.10 Reproducibility fields

Current `runs/train-run2.json` keys: `run, steps, seed, model, base_revision,
lora, first_loss, last_loss, moved, simulator, deltas, sha256, corpus,
corpus_items, corpus_excluded`. Missing: config-file hash, grader pin hash,
adapter-file hash, chat-template hash, suite/task/test hashes, decode config.
D5 adds them. `base_revision` and corpus sha are already present.

### 1.11 `--steps` is not a mini-batch step — prior runs were full-batch epochs

`train/sft.py:269-283`: one outer `step` zeroes gradients, loops over **every**
chunk of the corpus, divides each loss by `len(chunks)`, accumulates, and then
calls `opt.step()` once. The outer step is therefore one full pass over the
training set, not one mini-batch. With 60 items and micro-batch 4 (15 chunks),
`--steps 100` was ~100 epochs, not 100 optimizer steps. That is the most likely
cause of the run-1/run-2 memorization pattern and is a Stage 3 correctness bug,
not a tuning choice.

The fix is a true mini-batch loop: deterministic shuffle per epoch, one
optimizer step per `micro` batch (micro 4), `ceil(n/micro)` batches per epoch.
For 76 examples: 19 steps/epoch; 3 epochs = 57 optimizer steps. The report must
record `epochs`, `batches_per_epoch`, `steps`, and the loss curve so `--steps`
can never silently mean epochs again.

### 1.12 HF generation is too slow for the holdout budget — D10

Measured on this box with the 135M model: base train generation was
**1.28 tok/s** for six items; a 32-token benchmark was **0.36 tok/s**. A
full 67-item holdout at the suite's maxTokens would exceed the 4-hour wall cap
before reaching the first long item. This is a machine-throughput fact, not a
model result.

A fast same-format alternative was verified: `convert_hf_to_gguf.py` produces
an f16 GGUF in ~5 s, and ModelDuck's serving engine scores it at **31.25 tok/s**
on the six-item train slice (4/6, 0.252 GB). The base f16 GGUF holdout scores
**5/67 (7.5%)**, matching the Q4 base 5/67 and validating the path.

Revision D10: train in HF fp32, merge the adapter, convert both base and
candidate to f16 GGUF, and score both with ModelDuck's engine at context 8192.
The f16 pair is the comparison; the Q4 base remains the serving cross-check.
Record the GGUF SHA-256, converter path, context, and engine version in every
checkpoint summary. The HF generator stays available for smoke/analysis but is
not the holdout scorer.

## 2. Wrong assumptions in Stage 1 (and corrections)

| Stage 1 assumption | Reality | Correction |
|---|---|---|
| The teacher corpus is intact and reproducible | 1 item on disk vs 78 in manifest | D1 rebuild + new sha |
| The HF wrapper is a fair stand-in for serving | wrong template, no system prompt, 256-token cap | D3 serving-shaped decode |
| Prompt masking is completion-only | only padding is masked | D2 completion-only loss |
| The `testHash` assertion pins the grader | prompt hash only; check code can change | D4 file-hash pin |
| The API's approval default is safe | `CRUCIBLE_APPROVER` defaults to `HUMAN` | D6 fail-closed approval |
| One holdout peek per checkpoint is enough | base must be re-baselined after D3 | D7 base once + candidate once, recorded |
| 135M can be judged on the old HF numbers | old numbers came from the broken path | D7 re-baseline; old holdout scores are history, not comparison |

Cheaper alternatives considered:

- **Skip the second seed:** rejected; variance is a gate, and the budget fits.
- **Use the 1.5B coder model:** rejected for this run; 3–4× the step time and
  a much worse quality/GB denominator, plus a new pin/corpus/baseline. It stays
  the fallback only after a fresh Stage 1.
- **Score only the train split and skip holdout:** rejected; the goal requires
  a held-out claim, and one peek per checkpoint is affordable.
- **Keep the old HF baseline and compare on the broken path:** rejected; that
  would make the claim an artifact of the wrapper.
- **Use the GGUF base 5/67 as the comparison:** rejected for the candidate
  path; the candidate is an HF adapter, so both sides must use the same fixed
  HF decode. The GGUF score remains the serving cross-check, not the training
  comparison.

## 3. Revisions binding on Stage 3 (D1–D8)

- **D1 Corpus rebuild:** rebuild from train IDs only; every completion must
  pass all suite checks; write `data/corpus.manifest.json` with count, sha256,
  teacher id, seeds, and config hash. Refuse `--train` if the corpus sha does
  not match. Kill if < 60 verified items.
- **D2 Completion-only SFT:** build the training text with
  `tok.apply_chat_template([system, user, assistant], ...)` and mask every
  token before the assistant content and every pad token with -100. Record the
  chat-template sha.
- **D3 Serving-shaped HF decode:** use the same chat template + canonical
  `SYSTEM_PROMPT`, greedy, `max_new_tokens = min(prompt.maxTokens, 1024)`,
  no sampling. Baseline and candidate use this identical path.
- **D4 Grader pin:** `data/grader.pin.json` with the measured file hashes plus
  suiteVersion/taskHash/testHash/holdout sha; `tests/grader_pin.test.mjs` fails
  on any drift; reports carry the pin hash.
- **D5 Reproducibility manifest:** every checkpoint report carries
  `base_revision`, `corpus_sha`, `config_sha`, `grader_pin_sha`,
  `chat_template_sha`, `adapter_sha`, `seed`, `suite/task/test` hashes, and
  decode settings. The adapter file hash is computed after save.
- **D6 API hardening:** approval env var has no default; auto-approval resets
  per UTC day; `/runs` and `/checkpoints/<id>/metrics` read train-only run
  reports; no new route may touch the sealed directory.
- **D7 Baseline protocol:** after D3, score the base once on the full holdout
  with the fixed path and record it; train; select the checkpoint on the train
  split; score the selected checkpoint once on holdout. Two holdout runs total
  (base + candidate), both human-gated, both audited. No holdout result feeds
  back into training.
- **D8 Budget and schedule:** keep 3 epochs (20 mini-batches/epoch = 60
  optimizer steps for 78 examples) per seed, two seeds, fp32, r=16 qkvo.
  Measured 1.9 GB RSS and <=22 s/step at micro 2; micro 4 is the planned batch
  and will be re-measured in the Stage 3 smoke. Cap 90 min training, 4 h wall
  total. If measured projection exceeds the cap, re-plan; do not lower a gate.
- **D9 True mini-batch loop:** `train/sft.py` must perform one optimizer step
  per `micro` batch, not one per corpus pass. Keep deterministic per-epoch
  shuffling (`seed + epoch`), pad per batch, record `epochs`,
  `batches_per_epoch`, `steps`, and a loss curve, and make resume reconstruct
  the epoch/batch position from the saved global step. `--steps` remains an
  explicit optimizer-step override for tests; run-4 uses `--epochs 3`.
- **D10 f16 GGUF scoring path:** convert the base and each merged candidate to
  f16 GGUF, score both with ModelDuck's engine at context 8192, and compare
  same-format. Record GGUF SHA-256, converter path, context, and engine
  version. HF generation remains for smoke/analysis only. A failed HF holdout
  attempt (context overflow, no score/audit) is recorded in Stage 3; it did
  not produce a result used for training.

## 4. Revised file list (supersedes Stage 1 §7)

Adds `data/corpus.manifest.json`, `train/freeze_corpus.mjs`,
`train/rebuild_corpus.mjs`, `eval/grader_pin.mjs`,
`tests/grader_pin.test.mjs`, `tests/hf_stats.test.mjs`, `eval/hf_stats.mjs`,
`eval/holdout_summary.py`, and `eval/score_holdout.ps1`; confirms
`train/sft.py`, `train/gen_hf.py`, `eval/eval_gens.mjs`,
`eval/score_holdout.sh`, `analysts/server.mjs`, `configs/lora.yaml`,
`configs/budget.yaml`, `scripts/verify.*`, and the docs/ADR files. No change to
the frozen suite, the sealed holdout, or ModelDuck.

## 5. Verify commands used

```sh
node scripts/freeze_split.mjs --check
node --test tests/                     # 79/79
python analysts/payload_audit.py --since 0   # violations=0
node eval/eval_gens.mjs --tag probe-old      # 0/6, 5/24 checks
node eval/eval_gens.mjs --tag probe-new      # 1/6, 7/24 checks
# timing: scratch/timing_probe.py -> 1.9 GB RSS, 10.3/22.5 s per step
# ModelDuck: npm test -> 572 pass, 1 skip
# ModelDuck: npm run tune:gate -- --update-baseline ... (baseline generation)
```

The decode/timing probes are throwaway files under `scratch/`; they are not
committed and do not touch the sealed split.

## 6. Verdict

**REVISE, then Stage 3.** The plan's base, split, method, analyst triple, and
holdout discipline survive. The learning-signal repair, corpus rebuild, grader
pin, reproducibility fields, API hardening, and serving-shaped decode are now
binding (D1–D8). The holdout is still unopened for run-4; the old 1/67 HF score
is not reused as the comparison.

Stage 3 starts with the split + pinned grader, then the API, then the
baselines, then the smoke, then the full run, then the single holdout
evaluation. No code before this document is committed.
