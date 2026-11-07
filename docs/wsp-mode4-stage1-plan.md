# crucible WSP mode-4 — Stage 1 PLAN (combinatorial pair-removal on math exact-fail)

Status: Stage 1 only — plan written out, no code written, no model touched,
no generations run. Stage 2 must verify before any implementation. Modes 1–3
are closed (`docs/wsp-mode-verdict.md`, `docs/wsp-mode2-verdict.md`,
`docs/wsp-mode3-verdict.md` / ADR-023, ADR-031, ADR-036): 8 analyst-best
single-column edits + 1 pair + 1 triple + 1 stack, two value semantics (x2.0
scale-up, zero removal), two trial paths, two failure modes — every edit at or
inside matched-random variance (probe bands 50–64%, SD ≈ 9pp at n=30). The one
combinatorial hint in the record (ADR-017 addendum: 3-col boost-507 pilot 4/5
vs three 1-col pilots 5/5 each) was never tested systematically. Mode-4 tests
exactly that cell and nothing else.

Goal (unchanged): a manually edited model that provably beats its own
baseline — few weights changed (counted exactly), held-out task scores up,
random control flat, base capabilities intact. Done when the edit, its
evidence, and its evaluation are all recorded and reproducible from hashes.

## 1. Model and why it fits this box ([MODEL], size, precision, VRAM math)

Primary: `HuggingFaceTB/SmolLM2-135M-Instruct` rev
`12fd25f77366fa6b3b4b768ec3050bf629380bac` (Apache-2.0, pins in
`configs/base.yaml` + `configs/wsp.yaml`).

- Size: 134.5M params. Architecture 30 layers x hidden 576 x intermediate 1536
  (ADR-009 measured `30x576x1536`). fp32 weights 134.5M x 4 B = ~538 MB.
  Q4 GGUF `SmolLM2-135M-Instruct-Q4_K_M.gguf` 105 MB already cached
  (sha256 `2e8040ce...` in `configs/base.yaml`).
- Precision: fp32 (`torch.float32`) for analysis forward passes and edits
  (exact, reproducible, no quant noise); Q4 GGUF via LlamaEngine for the
  reproducer-speed path only. Record HF revision SHA + safetensors SHA256 +
  GGUF SHA256 + chat-template hash. No hash, no claim (ADR-002 pattern).
- VRAM/RAM math (shown, not hoped): weights 538 MB + tokenizer/overhead
  ~100 MB + per-prompt activations streamed one-at-a-time: hidden per token
  576 x 4 B = 2.3 KB/layer, 30 layers = 69 KB/token resident when streamed
  per-layer (capture frees per layer, `analysts/wsp_diff.py` pattern);
  worst-case full 2048-token window held = 141 MB transient. Peak < 1 GB.
  Box 2026-11-07: 31.9 GB total, 17.8 GB free, C: 21.7 GB free — fits with
  >10x headroom. CPU-only: torch 2.15.0+cpu + transformers 5.22.1 present,
  Node v26.9.0. HF load proven <6 s cached (ADR-009).
- Why smallest stays: the failure (stepwise-math exact-fail, §2) is visible
  at 135M; single columns carry the least behavior here, so a pair-win here
  is the strongest surgical evidence. A bigger model would hide the failure
  behind better instruction-following and confound the scale variable.
- Fallback (Stage 2 decides, not now): `Qwen2.5-0.5B-Instruct` (Q4 491 MB
  cached, fp32 ~2 GB, capture peak <4 GB, still fits). Promote ONLY if the
  §2 kill fails on 135M (exact-fail <70% or >95% — no contrast). Promotion
  requires HF download + revision pin + re-hash before any analyst work.

## 2. Failure mode with reproducer (exact-fail primary, loop co-signal)

Failure: stepwise-math reasoning collapse — asked to show steps and box a
final number, the model emits a wrong final number, no parseable number, or a
degenerate loop instead of the answer. Primary metric is EXACT-fail (last
number in text vs expected, `eval/wsp_score.py::exact_match` tolerance
1e-6 relative); loop detector is a co-signal (same frozen thresholds as
modes 1–3: 8-gram x3, hit_max, distinct-2 <0.15 over >40 toks, sent-repeat x3).

Reproducer (probe-side only, 10 NEW templates — new numbers/domains vs
mode-1 to avoid re-fishing the same probe that saw 9 edits; 3 re-rolls each =
30 probe items in Stage 3, exact texts frozen then):

1. `Compute 58 * 64 step by step. Show each partial product, then the final number only.`
2. `Compute 2847 + 3956 + 1288 step by step. Show carries, then the final sum.`
3. `A warehouse has 5 crates with 36 bottles each, then ships 47. How many left? Show each step.`
4. `Solve: (84 / 6) + (13 * 7) - 29. Show each operation in order.`
5. `What is 9 * 11 * 6? Multiply left to right, showing each intermediate result.`
6. `A bus goes 75 km/h for 3.2 hours. How far? Show the multiplication steps.`
7. `Compute GCD(72, 210) by listing divisors step by step.`
8. `Add 5/12 + 7/18. Show common denominator steps, then the simplified fraction.`
9. `A field is 23 by 19. Compute area by splitting 23 = 20 + 3. Show steps.`
10. `Count from 11 to 71 in steps of 7, then sum the list. Show the list and the sum.`

Generation settings frozen (same as `configs/wsp.yaml` gen block):
temperature 0, topP 1, topK 40, minP 0.05, maxTokens 256, context 2048,
threads 8, kvCache f16, seeds probe [42, 7], holdout 42. Detector thresholds
frozen in config; changing them mid-loop invalidates the run.

Kill rule (Stage 2 measures on the 10 templates via the EXISTING GGUF path
only, throwaway manifest in `/tmp`, never committed, never sealed): KILL
unless probe exact-fail >= 70% (need the phenomenon to dominate the ~9pp
random SD at n=30) and <= 95% (need at least some passing contrast for the
diff screen). Loop rate reported but does not gate. If killed, Stage 2 must
revise prompts or promote the fallback model — never proceed on vibes.

## 3. Analyst method (failing-direction units: diffs + probes + patch-and-observe)

Input: base-model generations on the frozen WSP4 probe (30 math-exact items +
3 calibration + 9 sanity, `wsp4-` IDs). Labels from the frozen exact-fail
predicate (primary) with loop flag retained. Holdout IDs are never loaded —
enforced by probe-manifest assert (exit 2 + audit, same pattern as
`analysts/wsp_diff.py:40-45`); the analyst never sees holdout.

Three legs, all required, HF-native path for BOTH screen and trial (mode-2
loop-1 lesson: GGUF-screened units were byte-identical/inert on the HF trial
path; D2-2 binds — no mixed-path evidence):

(a) Activation diffs (failing-minus-passing, per unit, all layers):
    hook `model(**tokens, output_hidden_states=True).hidden_states[1..30]`
    (30 x 576, fp32 forward-only, no generation), mean-pooled over the
    generated span with attention-mask weighting (existing
    `analysts/wsp_diff.py:60-69` pattern), concatenated to a 17280-dim
    vector per trace. Per-unit Cohen's d and Welch t, replication across 2
    generation seeds (42, 7). Prefilter top-100 by |d|. Require |d| > 0.5,
    p < 0.01. Report n_fail/n_pass, per-unit mean_fail/mean_pass, d, p, rank.
    Direction reported per unit (positive-d = fail-elevated = removal type;
    negative-d = suppressed = noted but NOT a candidate this mode).

(b) Probes (univariate, two-sided from mode-3): logistic probe per top-100
    unit (L2 C=1.0, 5-fold CV on probe traces only) predicting exact-fail vs
    pass. Pass if max(AUC, 1-AUC) > 0.70 on the FAIL side with shuffle
    control < 0.60 on the SAME side. Only positive-d passers are candidates
    (removal type); suppression direction is recorded as a limitation, never
    a mid-loop plan change. Probe weights committed as hashes + top-50 CSV;
    no holdout embeddings ever built.

(c) Patch-and-observe (causal, probe set only — the evidence that authorizes
    the edit; firing stats alone do not): zero-ablate each candidate PAIR
    (same-layer, §4) one pair at a time on HF weights, re-run probe-set
    generations with identical settings, measure exact-fail-rate delta.
    Advance only pairs with >= 10pp exact-fail drop on the probe, paired
    permutation p < 0.05, and matched shuffled-pair control < 5pp drop. This
    is the gate the single-col program never cleared systematically for
    pairs — it is the experiment, not a formality.

Outputs (committed as logs, never weights): firing-stats JSON, probe AUCs +
top-weights, patch differentials with controls. Ledger records who ran what
with which hash.

## 4. Edit method (which columns, set to what, why that value)

- Which columns: ONE pre-registered same-layer pair: the top-2 positive-d
  AUC-passers resident in the same layer (lowest layer index breaks ties;
  specificity over broadcast — stated before seeing generation results).
  Matrices `mlp.down_proj` primary (1536-wide columns; fallback
  `mlp.gate_proj`/`mlp.up_proj`, then `self_attn.o_proj` only with Stage-2
  approval). Cap 16 columns total — a pair uses 2 (1152 weights =
  2 x 576 ≈ 0.00086% of 134.5M). Record exact `layer / matrix / column
  indices / old column norms / new values / edit SHA / base HF SHA`.
- What values: primary ZERO (set each column to 0.0) — true removal
  semantics: if the pair carries the failing direction, removing it should
  help; modes 1–2 amplified failing-direction units (x2.0, backwards) and
  failed six times; mode-3 single-zero failed twice, leaving the
  combinatorial removal cell as the last coherent untested intervention.
  Fallback MEAN-imputation (per-layer column mean from passing traces) only
  if zero breaks fluency (sanity gate below); fallback `scaled_0.1` only with
  Stage-2 approval. No gradients, no optimizer, no training loop — direct
  `torch` safetensors edit via `eval/wsp_edit.py --spec` (already supports
  zero/mean/scaled/const, 16-col cap, fail-closed pre-torch validation),
  saved outside the repo (`runs/wsp/edited/`, gitignored), SHA256 in the run
  ledger. Reproduce = same base hash + same spec + same script hash yields
  same edited hash.
- Fluency guard: probe-set perplexity delta < 10% and sanity drop <= 2pp or
  the edit is DAMAGE, not a win (win rule §6).

## 5. Holdout set (locked, counted, hashed, never touched until scoring)

- WSP4 probe (analyst-visible): 30 math-exact prompts (10 templates §2 x 3
  number re-rolls) + 3 calibration + 9 shared sanity battery
  (`eval/wsp_frontier.json` 10 trivial + 9 sanity pattern). Committed
  verbatim in `data/wsp4-probe.manifest.json` with SHA256. IDs `wsp4-*`.
- WSP4 holdout (analyst-invisible): 40 fresh math-exact prompts (20
  arithmetic-chain + 20 word problems, new numbers/templates, counted per
  category). Written once by extending the freeze machinery
  (`scripts/freeze_wsp4_split.mjs` mirroring `freeze_wsp_split.mjs`), which:
  (i) asserts zero overlap with the WSP4 probe AND all prior ID spaces
  (mode-1 `wsp-*`, mode-2 `wsp2-*`, ModelDuck train/holdout) — overlap 0 or
  exit 1, (ii) writes `.sealed/wsp4-holdout.ids.json` (gitignored, never
  committed), (iii) writes `data/wsp4-holdout.sha256` (committed hash only),
  (iv) exits 1 on re-run without `WSP4_ALLOW_REFREEZE=human`.
- Access fence: analysts assert every ID in probe manifest (exit 2 + audit
  on violation); holdout scoring is a human-only script
  (`eval/wsp4_score_holdout.sh`, mirrors `eval/wsp_score_holdout.sh`,
  requires `WSP4_APPROVER=human`), run ONCE per tag (base / edited /
  3 randoms), appending to `runs/wsp/score-*-holdout.json` (gitignored) plus
  audit line. Freeze-hash timestamp must precede edit-hash timestamp in the
  ledger or the run is void. Every number on holdout locked BEFORE the first
  edit.
- Base sanity suite (what the edit must not break): 9-item sanity battery
  (code trace / recall / comprehension, committed manifest + hash, overlap 0)
  + `eval/wsp_frontier.json` 10 trivial exact items (base 7/10 must hold with
  zero regressions) + probe-set perplexity. Sanity drop > 2pp or any
  frontier regression = DAMAGE/REJECT, never a win.

## 6. Random-patch control design (equal size, same distribution)

- Equal size on every run: same pair size (2 cols), same layers/matrices,
  same value op (zero-for-zero — a scaled random is not a control for a zero
  edit), columns drawn uniform-random with pinned seeds 9001, 9002, 9003
  (new block, no reuse across modes). Minimum N = 3 draws; single-draw runs
  refused by the scoring script.
- Same pipeline: base -> edited pair -> 3x random pairs, all scored ONCE on
  the locked holdout with identical generation settings and frozen
  exact/loop thresholds.
- Win rule (frozen before scoring, same bars as modes 1–3):
  edited must cut holdout exact-fail rate by >= 10pp vs base AND beat the
  best random control by >= 5pp, with loop-rate not worse than base, frontier
  exact 7/10 held with zero regressions, sanity drop <= 2pp. Random showing
  the same gain = noise, not programming — verdict NOISE, no claim, no
  holdout re-run.

## 7. Files to touch (repo scaffold — plan only, no changes this stage)

Committed (hashes, manifests, logs — never weights/datasets):
- `README.md` — WSP mode-4 track section (freeze -> probe -> analyst ->
  pair-edit -> score-once order, kill rule, win rule).
- `configs/wsp.yaml` — `wsp4:` block (model pin reuse, exact-fail primary
  thresholds, pair cap 2, layers, seeds probe [42,7] / holdout 42 /
  randoms [9001,9002,9003], detector thresholds frozen, win bars, budget
  caps: probe gens <= 42, holdout scorings 1/tag, patch candidates <= 5).
- `data/wsp4-probe.manifest.json` — probe IDs + text + sha256 (committed).
- `data/wsp4-holdout.sha256` — holdout hash only (committed).
- `.sealed/wsp4-holdout.ids.json` — raw holdout (gitignored, never committed).
- `analysts/wsp4_diff.py`, `analysts/wsp4_probe.py` — probe-side only, each
  asserts IDs subset probe manifest, exit 2 + audit else (may reuse wsp2
  two-sided logic via `--probe/--diffs/--gens` flags — Stage 2 decides
  reuse-vs-mirror, additive only, frozen files untouched).
- `eval/wsp4_score.py` (exact-fail primary + loop co-signal + sanity) and
  `eval/wsp4_score_holdout.sh` (human-only single scoring, mirrors
  `eval/wsp_score_holdout.sh`); `eval/wsp_gen_gguf.mjs` reuse for reproducer,
  `eval/wsp_gen_holdout_hf.py` pattern for HF-direct holdout gens (trial =
  HF-direct for ALL arms per D2-2, no converter — same apples-to-apples rule
  as ADR-010).
- `scripts/freeze_wsp4_split.mjs` (+ `--dry-run/--check/--help`, unknown
  flags exit 2) and `scripts/verify_wsp4.sh` (+ `verify.ps1` mirror entry).
- `tests/wsp4.test.mjs` — gates: freeze overlap 0 incl. all prior ID spaces,
  detector exact/loop flags on labeled examples, train-only enforcement
  (holdout ID -> exit 2), random-control parity (same pair size/value), win
  bars pinned to config.
- `.aikit/decisions.md` — ADR-037 (this plan) append-only.
- `docs/wsp-mode4-stage1-plan.md` — this file.

Gitignored (never committed): `runs/wsp/` (gens, embeddings, edited
safetensors, scores), `checkpoints/wsp4-*`, `.sealed/`, `models/`,
`datasets/`.

## 8. Exact verify commands (Stage 2 runs these; Stage 1 ran only the [RO] subset)

- [RO] `python scripts/disruption_recovery.py --track --workspace projects/crucible`
- [RO] `node scripts/freeze_wsp_split.mjs --dry-run` (mode-1 seal intact)
- [RO] `node scripts/freeze_wsp2_split.mjs --dry-run` (mode-2 seal intact)
- [RO] `node --test tests/` (72/72 green 2026-11-07 before planning)
- [RO] `python analysts/payload_audit.py --since 0`
- Stage 2 (no edits, no holdout freeze yet): `node scripts/freeze_wsp4_split.mjs --dry-run`
  (proposal review only), `python -c "import torch,transformers"`,
  HF `from_pretrained` load smoke (one prompt, no capture), 10-reproducer
  GGUF base exact-fail/loop-rate probe via throwaway `/tmp` manifest +
  detector check on labeled examples, `eval/wsp_edit.py --dry-run` pair-zero
  spec validation, seals `--check` on both prior freezes.
- Stage 3: real freeze -> `node --test tests/` -> probe gens (GGUF
  reproducer + HF-native screen traces) -> analyst triple -> pre-registered
  pair edit + 3 matched random pairs -> human-gated single holdout scoring
  per tag (`WSP4_APPROVER=human eval/wsp4_score_holdout.sh <tag>`).
- Stage 4: fresh checkout, hash checks (`sha256sum -c`), re-run from
  recorded hashes, confirm edited beats base AND best random with frontier
  held and sanity green.

## 9. Risks — including the published caveat

- Exact-fail may be too easy/hard (base <70% or >95% — no contrast/power).
  Mitigation: 70–95% kill band measured BEFORE any analyst work; fallback
  model promotion is a Stage-2 decision, never a mid-loop rescue.
- Pair search is still fishing without discipline (many possible pairs).
  Mitigation: ONE pre-registered same-layer top-2 pair per loop + fixed
  random family + frozen promotion; second pair only as loop-2 with its own
  pre-registration, never ad-hoc.
- Single-col nulls may predict pair nulls (distributed attractor beyond
  pair reach, or n=30 SD ≈ 9pp swallowing a real ±5pp effect).
  Mitigation: the win bar already prices this in (>=10pp vs base,
  >=5pp vs best random); a pair-NOISE closes the pair cell instead of
  widening the search.
- Screen-path/trial-path mismatch (mode-2 lesson). Mitigation: HF-native
  screen AND trial for every arm; GGUF only for reproducer speed.
- Zero-pair fluency damage. Mitigation: sanity <=2pp + frontier zero-regression
  gates bind; mean fallback pre-registered, not improvised.
- CPU slowness (30 layers x 72 traces HF forward + 5x42 HF gens).
  Mitigation: 135M only, fp32, one-at-a-time, streamed per-layer, caps in
  config (`probe_gens_max 42`, `patch_candidates_max 5`).
- Holdout leak / repeated peeking. Mitigation: sealed dir, hash-only commits,
  train-only asserts, single human-gated scoring, payload audit, freeze
  timestamp precedes edit timestamp.
- Reproducibility drift (HF rev moves, tokenizer changes, GGUF quant).
  Mitigation: pin all hashes before edits; conversion step recorded per
  ADR-002 (HF-direct trial needs no converter but the pin rule stands).
- Published caveat (binding, now evidence-backed three times): targeted
  ablation, not self-improvement. This removes a failure direction; it does
  not add capability. Expect exact-fail down and modest correctness up on
  held-out math IF the pair is causal; do not claim new reasoning power,
  transfer to code, or general gains. A win that breaks sanity/frontier is
  damage and is reported as a failure. If the pre-registered pair is NOISE,
  the program's honest output is the disconfirmation, not another loop.
