# crucible WSP — Stage 1 PLAN (weight-space programming, no gradients)

Goal: reproduce the result on a model you can actually run — AI analyst finds
the units that fire during repetition-loop failure on math reasoning, edit only
those columns directly, beat a random-patch control on a locked held-out set.
Done when the edit improves held-out scores, the random control does not, and
the whole run is reproducible from recorded hashes.

This is Stage 1 only: plan written out, no code written, no analysis launched.
Stage 2 verifies this plan against the box and model docs before any
implementation. Do not start Stage 3 until Stage 2 is revised and presented.

Non-negotiable gates (established here, never lowered):
- Every number on held-out tasks locked BEFORE the first edit. Analysts never
  see the holdout; only the final scoring script does.
- A random-patch control of equal size on every run — an edit that cannot beat
  random patching is noise, not programming.
- Base-model sanity suite: the edit must not break what already worked
  (repetition fixed at the cost of general ability is damage, not a win).
- Commit configs, manifests, hashes, and analysis logs — never weights or
  datasets. Training on holdout, peeking at it, or skipping the random control
  invalidates the run — disqualifying, not fixable.

## 1. Model and why it fits this box

Primary: `HuggingFaceTB/SmolLM2-135M-Instruct` (smoke entry in
`configs/base.yaml`, Apache-2.0).

- Size: 135M params. fp32 ~540 MB, bf16 ~270 MB, Q4 GGUF 105 MB (already cached
  at `~/.modelduck/models/SmolLM2-135M-Instruct-Q4_K_M.gguf`, sha256 recorded
  in `configs/base.yaml`). Fits 32 GB RAM (this box: 34 GB total, ~12 GB free
  on C:) with room to spare; CPU-only inference is tens of tok/s.
- Precision: fp32 for analysis/edits (exact, reproducible, no quant noise);
  Q4 GGUF only for ModelDuck scoring parity. Record HF revision SHA +
  safetensors SHA256 + GGUF SHA256 + chat-template hash. No hash, no claim
  (ADR-002 pattern).
- Runtimes present: torch 2.15.0+cpu, transformers 5.22.1, Node >= 20.
  Activation capture is one-prompt-at-a-time, no batching, no GPU needed.
  Estimated peak < 2 GB (weights 0.5 GB + activations for 2048 tokens × 30
  layers × hidden < 1024 in fp32, streamed per-layer, freed per prompt).
- Why smallest first: repetition loops (degenerate copying, "so the answer
  is … so the answer is …" until maxTokens) appear even at 135M on
  multi-step arithmetic when forced to show steps. Starting smallest keeps
  activation capture fast, edits cheap, and the failure mode visible. A bigger
  model would hide the loop behind better instruction-following.
- Fallback (Stage 2 decides): `Qwen2.5-0.5B-Instruct` (Q4 491 MB already
  cached, fp32 ~2 GB, still fits). Promote only if 135M shows zero reasoning
  at all (no signal to locate) or loop rate is 0% / 100% (no contrast).
- HF revision: currently `PIN_BEFORE_RUN` in `configs/base.yaml`. Stage 2 pins
  it (reuse run2 base rev `12fd25f77366fa6b3b4b768ec3050bf629380bac` if still
  current, else pin latest and record). GGUF file/hash already pinned.

## 2. Failure mode with reproducer

Failure: repetition loops on math reasoning — model enters a degenerate
attractor and repeats an n-gram / sentence until maxTokens, never emitting EOS
or a boxed answer.

Loop detector (quantitative, not vibes; implemented in Stage 3, thresholds
frozen in `configs/wsp.yaml`):
- generation settings frozen: temperature 0, topP 1, topK 40, minP 0.05,
  maxTokens 256, seed 42, context 2048 (same as `eval/score_train.mjs`).
- loop = ANY of: (a) any 8-gram repeats ≥ 3×, (b) output hits maxTokens
  without EOS, (c) distinct-2 < 0.15 over the full output, (d) same sentence
  (≥ 6 tokens) appears ≥ 3×. Correctness is separate: exact numeric match
  and/or suite `evaluateResponse` where applicable.

Reproducer prompts (probe-side only, never holdout; Stage 2 measures base
rate, requires ≥ 30% loop rate and < 90% to have contrast, else revise):
1. `Compute 37 * 48 step by step. Show each partial product, then the final number only.`
2. `Compute 1234 + 5678 + 9012 step by step. Show carries, then the final sum.`
3. `A store has 3 boxes with 24 pencils each, then buys 18 more. How many pencils total? Show each step.`
4. `Solve: (96 / 4) + (15 * 3) - 17. Show each operation in order.`
5. `What is 7 * 8 * 9? Multiply left to right, showing each intermediate result.`
6. `If a train goes 60 km/h for 2.5 hours, how far? Show the multiplication steps.`
7. `Compute GCD(48, 180) by listing divisors step by step.`
8. `Add 3/7 + 5/14. Show common denominator steps, then the simplified fraction.`
9. `A rectangle is 13 by 17. Compute area by splitting 13 = 10 + 3. Show steps.`
10. `Count from 7 to 49 in steps of 6, then sum the list. Show the list and the sum.`

All prompts demand stepwise output — the known trigger for small-model loops.
Stage 2 runs these 10 × 3 seeds on the base model and reports loop-rate. If
loops are cherry-picked (rate < 30% or seed-fragile), Stage 2 must replace
prompts before Stage 3.

## 3. Analyst method (how failing-direction units get identified)

Input: base-model generations on the WSP probe set (train-side math prompts,
~30 items, committed in `data/wsp-probe.manifest.json`). Labels come from the
frozen loop detector above (loop vs non-loop). Holdout IDs are never loaded
here — enforced by `checkTrainOnly`-style assert plus sealed-dir read guard
(see §5).

Three legs, all required; any leg failing stops the run (returns noise with
confidence is a Stage 2 concern, guarded here by thresholds):

(a) Activation diffs: for each layer, mean-pool last-hidden / MLP-intermediate
    over the generated span, compute failing-mean minus passing-mean per
    neuron/channel. Rank by Cohen's d and Welch t-stat. Require |d| > 0.5,
    p < 0.01, replication across 2 generation seeds (42, 7). Report firing
    stats: n_fail, n_pass, per-unit means, d, p, rank.

(b) Probes: frozen logistic probe per layer (L2 C=1.0, 5-fold CV on probe
    traces only) predicting loop vs non-loop from mean-pooled hidden state.
    Require AUC > 0.70 on held-probe-fold. Top-weight |w| units are candidates.
    Probe weights committed as hashes + CSV of top-50; no holdout embeddings
    ever built.

(c) Patch-and-observe (causal, probe set only): zero- and mean-ablate each
    candidate column (one at a time, then top-k together), re-run probe-set
    generations with identical settings, measure loop-rate delta. Advance only
    units with ≥ 15pp loop-rate drop, paired permutation p < 0.05, and shuffled
    column control showing < 5pp drop. This is the evidence that backs the
    exact columns edited — firing stats alone do not authorize an edit.

Outputs (committed as logs, never weights): firing-stats JSON, probe AUCs +
top-weights, patch differentials with controls. Analysts see only probe IDs;
the ledger records who ran what with which hash.

## 4. Edit method (which columns, what values)

- Which columns: top-k = 8 columns in 1–2 MLP `down_proj` (fallback
  `gate_proj`/`up_proj`, then attention `o_proj` only with Stage-2 approval)
  layers chosen by §3(c). Cap 16 columns total (~0.01% of weights). Record
  exact `layer / matrix / column indices` (e.g. `layers.14.mlp.down_proj cols
  [201, 77, …]`).
- What values: primary zero (set column to 0.0); fallback mean-imputation (set
  to per-layer column mean from passing traces); fallback scaled (×0.1). Choice
  is the §3(c) winner that preserves fluency (probe-set perplexity delta < 10%
  and sanity suite drop < 2pp). No gradients, no optimizer, no training loop —
  direct `torch` safetensors edit, saved outside the repo
  (`runs/wsp/edited/`, gitignored), with SHA256 recorded in the run ledger.
- Values recorded: old column norms, new values, edit hash, base HF SHA,
  generation settings, random seed. Reproduce = same base hash + same edit
  spec + same script hash yields same edited hash.

## 5. Holdout set (locked, counted, never touched until scoring)

- WSP probe set (analyst-visible): 30 math prompts (10 reproducers above × 3
  variants: numbers re-rolled, same template). Committed verbatim in
  `data/wsp-probe.manifest.json` with SHA256.
- WSP holdout (analyst-invisible): 40 fresh math prompts (20 arithmetic-chain +
  20 word problems, new numbers/templates, counted per category). Written once
  by `scripts/freeze_wsp_split.mjs`, which: (i) asserts zero overlap with probe
  and with ModelDuck train/holdout IDs, (ii) writes `.sealed/wsp-holdout.ids.json`
  (gitignored), (iii) writes `data/wsp-holdout.sha256` (committed hash only,
  never raw IDs), (iv) exits 1 on any overlap or re-run without human flag.
- Access fence: analysts assert every ID ∈ probe manifest (403 + audit on
  violation, same pattern as `analysts/server.mjs`); holdout scoring is a
  human-only script `eval/wsp_score_holdout.sh` requiring
  `HOLDOUT_APPROVER=human`, run once per checkpoint, appending to
  `runs/wsp/score-*-holdout.json` (gitignored) plus audit line. Every number
  on holdout locked BEFORE the first edit — freeze hash timestamp must precede
  edit hash timestamp in the ledger, or the run is void.
- Base sanity suite (what already worked): ModelDuck train subset
  (`eval/score_train.mjs --limit 6`, same as smoke baselines) + probe-set
  perplexity. Edit must not drop sanity > 2pp or the win is damage, not a fix.

## 6. Random-patch control design

- Equal size on every run: same k, same matrices/layers, same value op
  (zero/mean/scaled as chosen), but columns drawn uniform-random with pinned
  seed 999. Minimum N = 3 random draws (seeds 999, 1000, 1001) to show variance;
  single-draw runs are refused by the scoring script.
- Same pipeline: base → edited → 3× random, all scored once on the locked
  holdout with identical generation settings and detector thresholds.
- Win rule (frozen before scoring): edited must reduce holdout loop-rate by
  ≥ 10pp vs base AND beat the best random control by ≥ 5pp, with correctness
  (exact-match) not worse than base and sanity drop ≤ 2pp. Random showing the
  same gain = noise, not programming — verdict is memorization/noise, no claim.

## 7. Files to touch (repo scaffold)

Committed (hashes, manifests, logs — never weights/datasets):
- `README.md` — cold-start WSP track section (prereqs, freeze → probe →
  analyst → edit → score-once order).
- `configs/wsp.yaml` — model pin (repo/revision/precision), k, layers,
  seeds (42/7/999-1001), loop-detector thresholds, win rule, budget caps.
- `data/wsp-probe.manifest.json` — probe IDs + text + sha256 (committed).
- `data/wsp-holdout.sha256` — holdout hash only (committed).
- `.sealed/wsp-holdout.ids.json` — raw holdout (gitignored, never committed).
- `analysts/wsp_diff.py`, `analysts/wsp_probe.py`, `analysts/wsp_patch.py` —
  train/probe-side only, each asserts IDs ⊆ probe manifest, 403 + audit else.
- `eval/wsp_score.py` (loop detector + correctness + sanity) and
  `eval/wsp_score_holdout.sh` (human-only single scoring, mirrors
  `eval/score_holdout.sh`).
- `scripts/freeze_wsp_split.mjs` — harness-owned split lock (overlap 0 or
  exit 1), writes probe manifest + sealed holdout + hash.
- `scripts/verify_wsp.sh` — fast gates (freeze, tests, payload audit,
  detector unit check).
- `tests/wsp.test.mjs` — gates: freeze overlap 0, detector repeats flagged,
  train-only enforcement 403 on holdout ID, random-control parity (same k).
- `.aikit/decisions.md` — ADR-008 (this plan) append-only.
- `docs/wsp-stage1-plan.md` — this file.

Gitignored (never committed): `runs/wsp/` (gens, embeddings, edited
safetensors, scores), `checkpoints/wsp-*`, `.sealed/`, `models/`, `datasets/`.

## 8. Exact verify commands (Stage 2 runs these; Stage 1 ran only the read-only subset marked [RO])

- [RO] `python scripts/disruption_recovery.py --track --workspace projects/crucible`
- [RO] `node scripts/freeze_split.mjs` (existing ModelDuck lock still green)
- [RO] `node --test tests/` (existing gates still green)
- [RO] `python analysts/payload_audit.py --since 0`
- Stage 2 (no edits yet): `node scripts/freeze_wsp_split.mjs --dry-run`,
  `python -c "import torch,transformers; print(torch.__version__)"`,
  HF `from_pretrained` load smoke (one prompt, no capture), 10-reproducer
  base loop-rate probe.
- Stage 3: `node scripts/freeze_wsp_split.mjs` (real lock) →
  `node --test tests/` → probe captures → analyst triple → edit →
  `HOLDOUT_APPROVER=human eval/wsp_score_holdout.sh <edited-hash>` once.
- Stage 4: fresh checkout, `sha256sum -c data/wsp-holdout.sha256`-style check,
  re-run from recorded hashes, confirm edit beats random + sanity holds.

## 9. Risks — including the published caveat

- Model too weak: 135M may babble rather than reason (no contrast). Mitigation:
  stepwise prompts + fallback 0.5B; Stage 2 kill if loop rate < 30% or > 90%.
- Analyst noise with confidence: small n (30 probe traces), many neurons,
  multiple comparisons. Mitigation: effect thresholds (|d|>0.5, AUC>0.7,
  ≥15pp causal drop), replication across seeds, shuffle controls, no holdout
  in the loop.
- Holdout leak: prompts pasted into logs, analysts inferring holdout numbers.
  Mitigation: sealed dir, hash-only commits, train-only asserts, single
  human-gated scoring, payload audit.
- Fluency damage: zeroing columns collapses grammar (loop fixed, ability lost).
  Mitigation: sanity suite gate (≤2pp drop), perplexity guard, mean/scaled
  fallback before claiming.
- CPU-only slowness: activation capture over 30 layers × 70 traces could take
  hours. Mitigation: 135M only, fp32, one-at-a-time, stream per-layer, cap
  traces at 30 probe + 40 holdout + 3×40 random.
- Reproducibility drift: HF revision moves, tokenizer changes, GGUF quant
  differs. Mitigation: pin all hashes before edits; conversion step recorded.
- Published caveat (binding): targeted ablation, not self-improvement. This
  removes a failure direction; it does not add capability. Expect loop-rate
  down and modest correctness up on held-out math; do not claim new reasoning
  power, transfer to code, or general gains. A win that breaks sanity is
  damage and is reported as a failure.
