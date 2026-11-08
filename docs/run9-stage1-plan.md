# Crucible run-9 — STAGE 1 PLAN

Status: **plan only, no code written.** This is the next weight-changing cycle
for the existing project, not a rebuild: the frozen wall, pinned grader, LoRA
stack, analyst API and v2/v7 history stay as they are. Run-9 changes the
learning signal and uses a new, out-of-family v9 holdout so the claim can be
about transfer rather than another trained family.

**Stage 2 revision (binding):** the frozen run-8 corpus and its exact CLI are
recorded, so run-9 reuses that corpus instead of building a new broad-code
corpus. See `docs/run9-stage2-verify.md` D-R1..D-R7.

## Goal and hypothesis

Base: **Qwen2.5-Coder-0.5B-Instruct F16** (revision
`ea3f2471cf1b1f0db85067f1ef93848e38e88c25`, sha `ef32fe9d...`). It is the only
recent editable HF baseline in the ModelDuck cache with a clean F16 GGUF; the
1.5B coder is Q4-only there, and SmolLM2 is historical/weaker.

Hypothesis: a **broader code curriculum** (general arrays/strings/objects/math
plus the existing retention mix) teaches transferable code patterns, so a
LoRA checkpoint will beat the base on a **new out-of-family v9 holdout** of
general tasks (graphs, intervals, matrices, parsing) that no corpus family
trained, with no retention regression and no quality-per-GB loss.

Pre-registered bar (set now, never lowered): **v9 code items +4/20 (20pp) over
base, no check-rate regression, and quality/GB not lower**. Report quality/sec
and its two-seed variance; q/sec is environment-sensitive, q/GB is the stable
efficiency claim. If the bar fails, the result is directional evidence only.

## Method and compute budget

- **Method:** LoRA, not full fine-tune (full 0.5B does not fit the box's
  activations/reproducibility budget). `train/sft.py` custom PyTorch trainer.
- **Adapter:** r=16, alpha=32, dropout=0.1, targets q/k/v/o; fp32 on CPU;
  AdamW lr 2e-4, weight decay 0.01, cosine, warmup 0.05; micro 4; max_seq 1024;
  3 epochs; seeds **20261117/20261118** (new, unused by runs 5-8).
- **Budget:** CPU-only, no GPU. Measured baseline from run-8: ~1.9 GB RSS,
  10-22 s/step. Run-9 corpus ~376 rows -> ~20 steps/epoch; 3 epochs x 2 seeds
  ~= 120 steps; conservative 60 min, cap 4 h wall / 180 min train. RAM cap
  10 GB, disk cap 3 GB, external spend **$0**.
- **Kill conditions (from `configs/budget.yaml`):** loss NaN twice; no
  train-item gain after 60 optimizer steps; RAM > 10 GB; wall > 4 h; free disk
  < 3 GB; any holdout access outside the official scorer; a repeated holdout
  scoring for a tag.

## Split and grader design

- **Train side:** `data/train2.manifest.json` — 138 IDs (code 76, comprehension
  32, recall 30). No new train IDs are introduced; the analyst API already
  allowlists train2.
- **Run-9 corpus:** 76 verified train2 code completions (teacher
  qwen2.5-coder-1.5b-instruct-q4, verified by the suite's checks) + ~200 new
  **broad-code** synthetic rows (general array/string/object/math families) +
  ~100 retention rows. Every row's ID must be in train2 (or synthetic
  non-ModelDuck; the project's corpus rule allows synthetic-only rows), every
  completion must pass the suite's own checks, and the frozen manifest must
  leave the v9 IDs out. The corpus is rebuilt and frozen before training.
- **v9 holdout:** 20 fresh standalone code items in
  `eval/v9-code-items.mjs`, hand-written in Stage 3, each with a reference and
  three jsTests checks; new out-of-family tasks over pinned ModelDuck
  codebases. No suite v17 ID, train2 ID, corpus ID, v3-v8 ID, or WSP5-8 ID or
  prompt. Frozen before any model scoring: `data/v9-code.manifest.json` +
  `data/grader.pin9.json` (same grader files/commit `b50d3bc` as pin7/pin8,
  new item manifest). Pin7/pin8 are untouched; pin9 is additive.
- **Grader:** the pinned ModelDuck suite at `b50d3bc`; `evaluateResponse`
  (tests-passing, all-checks item pass; no length reward). Own grader green on
  base before it may judge. ModelDuck `npm test` + `tune:gate` are the external
  cross-check.
- **Scoring:** base v9 is the one official baseline; the selected checkpoint
  gets one human-gated v9 scoring
  (`HOLDOUT_APPROVER=human node eval/score_v9.mjs ...`). No exploratory v9
  decode, no training on v9, no re-score. Train-side scoring is
  `npm run score:gguf -- --split train2 --corpus --tag <...>`.

## Analyst roster and API

- **Local watchers:** `analysts/diff.py` (per-layer deltas vs base),
  `analysts/probe.py` (frozen 48-item probe), `analysts/ablate.py` (zero-all
  adapter on train2). All local, read from derivative JSON only.
- **External reads:** ModelDuck `npm test` and `tune:gate`, docs and pinned
  task definitions. No holdout text, no generated holdout IDs, no weights.
- **Analyst API:** `analysts/server.mjs`, Bearer `CRUCIBLE_TOKEN`, train2
  allowlist, 200 eval cap, 2 auto-approvals/day, audit to
  `payload_log.jsonl`; no holdout route. A v9 ID is outside train2 and gets
  403 + audit.
- **Triggers:** after smoke, after each full seed, after candidate selection.
  Every advancement needs the diff/probe/ablate triple on file.

## Three analysis jobs

1. **Diff vs base:** per-layer adapter deltas (movement magnitude, not a claim).
2. **Probe on the frozen 48-item set:** accuracy delta and the swap/cloze/
   condition audits; tells steering from encoding.
3. **Ablate on train:** zero-all adapter rescored on train2; must return the
   base exactly, or the movement is not adapter-caused.

## Files to touch (Stage 3)

- `README.md` (run-9 section and new npm scripts)
- `configs/base.yaml` (run9 pin), `configs/lora.yaml` (run9 section),
  `configs/budget.yaml` (run9 caps)
- `eval/v9-code-items.mjs`, `scripts/freeze_v9_code.mjs`,
  `data/v9-code.manifest.json`, `data/grader.pin9.json`, `eval/score_v9.mjs`,
  `tests/v9_code.test.mjs`
- `train/gen_run9_corpus.mjs` (or new family lists in the existing
  `gen_skill_corpus.mjs`/`gen_retention_corpus.mjs`), `data/run9-corpus.manifest.json`
- `analysts/` only if a derivative schema changes (prefer no change)
- `docs/run9-stage1-plan.md`, `docs/run9-stage2-verify.md`,
  `docs/run9-stage3-evidence.md`, `docs/run9-stage4-check.md`
- `.aikit/decisions.md` (ADR-061)

## Verify commands

```sh
node scripts/run-tests.mjs
npm run pin:check            # grader pin hashes
npm run pin:verify           # 15/15 files at b50d3bc
node scripts/freeze_split_v2.mjs --check
node scripts/freeze_v9_code.mjs --check
node train/freeze_corpus.mjs --check
python analysts/payload_audit.py --since 0
python train/sft.py --train --epochs 3 --seed 20261117 --run train-run9a
python train/sft.py --train --epochs 3 --seed 20261118 --run train-run9b
node eval/score_gguf_file.mjs --file <run9-F16.gguf> --split train2 --corpus --tag run9a-train
HOLDOUT_APPROVER=human node eval/score_v9.mjs --file <run9-F16.gguf> --tag run9a-v9 --context 4096
node scripts/run-tests.mjs
```

## Stage 3 order (no skipping)

1. Freeze v9 and pin9 first; prove the lock (overlap 0, refs pass, pin check
   fails if the item file changes) and prove the grader is green on base.
2. Analyst API uses train2 only; verify a v9 ID is 403 + audit.
3. Baseline: base on train2 and the official base v9 baseline, both recorded.
4. Smoke: loss moves, checkpoint save/load round-trips, analyst triple reports.
5. Full: two seeds; select on train2 only; zero-all ablation exactly base.
6. Holdout: one human-gated v9 scoring for the selected checkpoint. No repeats.

## Risks and mitigations

- **v9 contamination:** freeze overlap audit covers suite/train2/corpus/v3-v8/
  WSP IDs and normalized prompts; the v9 families are out-of-family by design.
- **Grader drift:** pin9 reuses the pin7 file set/commit; `pin:verify` and
  `freeze_v9_code --check` must pass before and after.
- **Model ceiling / base floor:** v9 should be near the v7 difficulty (base
  12/20). If the official base v9 is 0/20 or 20/20, the run is uninformative;
  stop and record the floor before training (the holdout is then spent).
- **Seed variance:** two seeds, report per-seed and pooled; no single-seed
  claim.
- **CPU budget:** the 60-step no-gain kill and 4 h wall stop drift.
- **API leak:** train2 allowlist; v9 outside; payload log audit.
- **Pin collision:** pin9 is a new file; pin7/pin8 are never rewritten.
