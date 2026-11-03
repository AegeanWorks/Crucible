# crucible WSP — Stage 2 VERIFY (re-read the plan against the box)

Stage 1 plan: `docs/wsp-stage1-plan.md` (commit `de6519f`). This is Stage 2:
verify before any implementation. No edits, no holdout access, no new
committed code in this stage — verification ran in `/tmp` (`wsp_speed.py`,
`wsp_stage2_probe.py`, `wsp_sample.py`, `wsp_looprate.py`) plus read-only
repo inspection. All WSP script implementation is Stage 3 work.

## 1. Model loads here — CONFIRMED (with pin)

- `HuggingFaceTB/SmolLM2-135M-Instruct` loads on this box with the available
  runtimes: torch 2.15.0+cpu, transformers 5.22.1, Python 3.14.7.
  Verified: `AutoTokenizer` vocab 49152 ok; `AutoModelForCausalLM` fp32 load
  ok (~6 s from local cache, 272 shards); 30 layers, hidden 576,
  intermediate 1536, 134,515,008 params. Command: inline `python -c` load
  smoke (see §6). Result: `load_ok layers=30 hidden=576 inter=1536`.
- HF cache hit, no download needed:
  `hub/models--HuggingFaceTB--SmolLM2-135M-Instruct/snapshots/12fd25f7…/`
  contains `config.json` (Llama, 30×576×1536, vocab 49152, bf16 source,
  269 MB safetensors), `tokenizer.json`, `model.safetensors`. `refs/main`
  = `12fd25f77366fa6b3b4b768ec3050bf629380bac` — exactly the run2 base rev
  cited in Stage 1. GGUF Q4 105 MB cached with sha256 already pinned in
  `configs/base.yaml`.
- Resources: 32 GB RAM, C: 219.97 used / 11.83 free GB. fp32 weights ~540 MB,
  streamed per-layer activation capture peak < 2 GB — fits with room.
  GGUF inference measured 78–148 tok/s (`runs/score-…-train.json` medianTokS).
- Required Stage 3 change (not done here): pin
  `configs/base.yaml smoke.hf_revision` from `PIN_BEFORE_RUN` to
  `12fd25f77366fa6b3b4b768ec3050bf629380bac`.

## 2. Failure mode real and reproducible — CONFIRMED, rate lower than assumed

- Loop detector from Stage 1 applied to committed `runs/gens/base-hf.json`
  (18 base-model traces, no new inference needed):
  **base-hf 3/18 = 16.7% loop** — `bug-sum-to` (rep8=3, sentrep=3),
  `repo-cart-total` (rep8=3), `repo-format-cents` (rep8=35, d2=0.027,
  textbook degenerate attractor: "The code is correct." × ~30 in 804 chars).
  `javascript` also shows prompt-echo template repetition just under threshold.
- Persistence: run1 2/18 (11.1%), run2 4/18 (22.2%) — loops survive LoRA,
  consistent with a structural attractor rather than sampling noise.
- Verdict: failure mode is REAL (not cherry-picked math prompts; evidence is
  already committed in-repo). BUT the rate is 16.7%, below the Stage 1 kill
  threshold (≥30%). The ≥30% assumption for stepwise math prompts is
  **unverified** — no new HF math generations completed in this stage (see §3).
  The plan's contrast requirement must be revised, not the phenomenon.

## 3. Generation cost — Stage 1 HF-gen plan is INFEASIBLE as written

- `wsp_speed.py` (1 prompt × 64 tokens, HF fp32, 8 threads) did not finish in
  300 s bash timeout and showed no flushed output under contention; the full
  `wsp_stage2_probe.py` (10 prompts × 256 tokens) did not finish in 600 s.
  Concurrent box state explains it: a persistent ModelDuck tune run
  (`tune-run.mjs --model smollm2-135m-instruct-q4 … maxTokens … 27 answers ·
  about 6 h 30 min left`, 73–129 s/answer) is saturating the 16-thread CPU.
  HF transformers `generate()` on CPU is ~10–50× slower than llama.cpp GGUF
  on this box; a 70-trace analyst loop (30 probe + 40 holdout + 3×40 random
  × 256 tokens) in HF fp32 would take many hours and invalidate any
  wall-clock budget.
- Wrong assumption #1 (Stage 1 §1/§9): "CPU-only inference is tens of tok/s"
  holds for GGUF (measured 78–148 tok/s) but NOT for HF transformers fp32
  `generate()` under load (observed < 0.5 tok/s effective, no completion in
  300–600 s windows).
- Cheaper alternative (binding revision): **all loop-rate generations go
  through GGUF Q4 via the ModelDuck `LlamaEngine`** (same settings as
  `eval/score_train.mjs`: temp 0, topK 40, minP 0.05, maxTokens 256, seed 42,
  threads 8). HF fp32 is used ONLY for forward-pass activation capture on
  saved traces (no HF generation in the loop). Edits are HF column edits
  quantized to GGUF for scoring per ADR-002 — so patch-and-observe and final
  scoring stay in one precision (GGUF), and the HF↔GGUF hash pair is recorded.

## 4. Analyst method — capable WITH added guards

- Architecture confirms feasibility: `down_proj` is [576×1536] per layer;
  top-k=8 is 0.5% of one matrix; 16-col cap ≈ 9,216 params ≈ 0.007% of the
  model. Activation diffs (failing-minus-passing per neuron, Cohen d +
  Welch t, 2-seed replication) are computable from saved traces with
  streaming forward passes — no generation needed.
- Wrong assumption #2: Stage 1 probe spec (multivariate logistic on 576-dim
  hidden state, n≈30, 5-fold CV, AUC>0.70) will return noise with confidence.
  p≫n with CV on 30 traces overfits; a shuffled-label control is missing.
- Cheaper + safer revision: (a) prefilter to top-100 diff-ranked units before
  any probe; (b) primary signal is **univariate per-unit AUC** (loop vs
  non-loop from mean-pooled activation), not multivariate weights; (c) require
  BOTH real AUC>0.70 AND shuffled-label AUC<0.60; (d) multivariate probe, if
  run, is L2-ridge on the top-100 only with nested CV. Firing stats alone
  still never authorize an edit — §5 causal gate stands.
- Wrong assumption #3: "patch-and-observe by re-running probe generations per
  candidate in HF" — same cost blowup as §3. Revised causal gate:
  patch-and-observe runs on **edited-GGUF candidates** (quantize the HF column
  edit → score probe-loop delta in GGUF, fast). Only the final top-k
  validated this way advances. Forced-decode repetition scoring may
  supplement but cannot replace full-generation deltas.

## 5. Holdout lock — design SOUND, reuse required

- Existing machinery verified green: `node scripts/freeze_split.mjs` →
  `suite v17 taskHash 9e89fb9c… overlap 0 sealed-roundtrip ok`;
  `node --test tests/` → 2 pass; `payload_audit --since 0` → violations=0;
  `data/holdout.sha256` + `.sealed/holdout.ids.json` present; train-only
  `analysts/server.mjs` (403 + audit on non-train IDs, no holdout route);
  human-gated `eval/score_holdout.sh` (`HOLDOUT_APPROVER=human`, single run).
- Revision: `scripts/freeze_wsp_split.mjs` (Stage 3) MUST reuse this exact
  pattern (harness-owned split, overlap 0 or exit 1, hash-only commit, sealed
  raw IDs gitignored, train-only asserts, human-gated single scoring) — not a
  parallel design. Freeze only when the box is quiet (no concurrent tune run;
  record competing run IDs in the ledger) to avoid the MATRIX-drift race seen
  in prior sessions (concurrent filing between render and validate).
- No holdout was accessed in this stage. WSP probe (30) / holdout (40) counts
  from Stage 1 stand.

## 6. Wrong assumptions and cheaper alternatives (list)

1. **Loop rate ≥30% on math reproducers.** Observed 16.7% on code traces.
   Revise kill rule: proceed if 30-item WSP probe shows ≥15% loop (≥5 failing
   traces) with replication across seeds 42/7; add the 3 proven code loop
   prompts (`repo-format-cents`, `bug-sum-to`, `repo-cart-total`) as
   calibration items alongside the 10 math templates. If probe loop is
   <15% or >90%, revise prompts before any edit — no vibes advance.
2. **HF fp32 generate() is fast enough for 70+ traces.** Disproven under
   load. All generations via GGUF `LlamaEngine`; HF only for forward-pass
   capture on saved text. Quantize-then-score per ADR-002.
3. **Multivariate probe on 576 dims with n=30 is trustworthy at AUC>0.70.**
   Overfits. Prefilter top-100 by diffs, univariate AUC primary, shuffle
   control required (real>0.70 AND shuffled<0.60).
4. **Per-candidate HF re-generation for patch-and-observe is affordable.**
   Not affordable. Causal gate runs on edited-GGUF candidates (fast
   generation deltas); HF forward hooks only as supplement.
5. **A new freeze design is needed for WSP.** Not needed — clone the proven
   `freeze_split.mjs` + sealed + train-only + human-gate pattern; freeze when
   quiet and log competing runs.

## 7. Revised plan deltas (binding for Stage 3)

- D1. Probe = 30 items (10 math × 3 number re-rolls) + 3 code calibration
  prompts scored separately; kill if probe loop <15% or >90%.
- D2. Generation precision = GGUF Q4 for every loop-rate number (probe,
  patch deltas, holdout once, 3× random). HF fp32 for activation capture
  only. Both hashes recorded per checkpoint.
- D3. Analyst order = diffs → top-100 → univariate AUC (+shuffle) →
  edited-GGUF patch deltas (≥15pp drop, permutation p<0.05, shuffled-column
  control <5pp). No edit without passing all three.
- D4. Edit = top-k=8 cols in 1–2 MLP `down_proj` (≤16 total), zero primary,
  mean/scaled fallback on fluency guard (sanity drop ≤2pp, perplexity
  delta <10%). Quantize to GGUF before any loop claim.
- D5. Freeze = clone of `freeze_split.mjs` guarantees; quiet-box freeze;
  freeze-hash timestamp must precede edit-hash timestamp or run void.
- D6. Win rule unchanged (≥10pp vs base, ≥5pp vs best of 3 randoms seeds
  999/1000/1001, correctness not worse, sanity ≤2pp). Random control is
  disqualifying if skipped — same as training on holdout.
- D7. Stage 3 order unchanged: reproducer → lock → analyst → edit →
  score-once (base, edited, 3× random). Nothing advances on vibes.
- Published caveat restated: targeted ablation removes a failure direction;
  it does not add capability. A sanity-breaking "win" is reported as damage.

## 8. Commands run and results (this stage)

- `disruption_recovery --audit --workspace projects/crucible` → interrupted
  `crucible-wsp` in_progress, last `[1/4]` plan checkpoint with impact
  assessment present.
- `git -C projects/crucible log --oneline -5` → `de6519f` Stage 1 plan head,
  clean `status` except new Stage 2 work.
- Box: torch 2.15.0+cpu, transformers 5.22.1, py 3.14.7, 34 GB RAM,
  C: 11.83 GB free; GGUF cache has SmolLM2-135M Q4 105 MB +
  Qwen 0.5B/1.5B; HF cache has SmolLM2-135M rev `12fd25f7…` (snapshots:
  config 861 B, safetensors 269,060,552 B).
- `config.json` / `generation_config.json` read: Llama 30×576×1536, 9 heads /
  3 kv, vocab 49152, eos 2 — analyst dims confirmed.
- HF load smoke (`python -c …from_pretrained…float32`) → `tok_ok 49152`,
  `load_ok layers=30 hidden=576 inter=1536 params=134515008` (~6 s cached).
- `runs/gens/base-hf.json` sampled: `repo-format-cents` textbook loop
  ("The code is correct." ×~30, 804 chars), prompt-echo and function-repeat
  variants present — failure mode confirmed in committed evidence.
- Loop detector on committed traces (`wsp_looprate.py` in `/tmp`, not repo):
  base-hf 3/18 (16.7%), run1 2/18 (11.1%), run2 4/18 (22.2%).
- `runs/probe/base-embeddings.json` present; `data/probe.manifest.json`
  48 items (comprehension IDs); `data/holdout.sha256` +
  `.sealed/holdout.ids.json` present (existing lock intact).
- `node scripts/freeze_split.mjs` (in `projects/crucible`) → overlap 0
  sealed-roundtrip ok. `node --test tests/` → 2 pass. `payload_audit` → 0.
- HF generation probes (`wsp_speed.py` 1×64, `wsp_stage2_probe.py` 10×256)
  did not complete in 300 s / 600 s under concurrent tune load (persistent
  `tune-run.mjs` maxTokens run, ~6.5 h left, 73–129 s/answer) — the cost
  finding that forces D2. Background probe `bgp_1a2e…` stopped after the
  finding was recorded.
- `background_process list` audited to identify the contending tune run
  before stopping only our own probe (no other session's work touched).

Stage 2 verdict: plan REVISED as D1–D7 above. No implementation started.
Presenting for the record; Stage 3 implements exactly the revised plan.
