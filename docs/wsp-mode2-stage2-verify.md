# crucible WSP mode 2 — Stage 2 VERIFY (re-read against box + evidence)

Stage 1: `docs/wsp-mode2-stage1-plan.md` (`e633ccc`). This is Stage 2:
verify before any implementation. No new code committed; one throwaway
GGUF probe (30 items, prompt IDs `tmp-copy-*`, never sealed, never
committed, deleted after scoring); no holdout touched (new or old).

## 1. Model and tooling — CONFIRMED (no new risk)

Same model/rev/precision as mode 1. GGUF Q4 cache present
(`SmolLM2-135M-Instruct-Q4_K_M.gguf`, 105 MB). `eval/wsp_gen_gguf.mjs`
reads a manifest and writes gens; ModelDuck `src/engine.js` present.
Harness wart found (not fixed here): the script has no `--help` path —
an unknown flag falls through to full generation. Do not invoke it with
`--help`; pass `--manifest/--out/--limit` only.

## 2. Failure real? REVISED — loops rare, non-compliance dominates

Throwaway GGUF probe (greedy, seed 42, maxTokens 256): **loops 1/30
(3.3%)** — far below the 50% kill floor for a loop-primary mode.
The loop predicate as the primary metric is KILLED.

But exact non-compliance dominates: only ~9/30 items reproduce content
faithfully (04, 05, 07, 11, 12, 13, 14, 28, 29); the rest refuse,
reformat, answer-instead-of-repeat, alter case/punctuation, or loop.
Fail (loop OR not-verbatim) ≈ 21/30 ≈ **70% ≥ 50%** — the phenomenon is
real, it is just not loop-shaped. Revision D2-1 (binding): primary metric
becomes exact non-compliance; loop detector stays as co-signal; promotion
requires exact strictly better (as Stage 1 already specified for (b)).

## 3. Wrong assumptions and confounds found

1. **"Copy tasks loop like math does."** Disproven on this path: 3.3%.
   f-rec1's loop came from the HF-direct frontier path (max_tokens 32, no
   harness system prompt), not the GGUF harness path.
2. **System-prompt confound.** The GGUF harness injects "Follow the requested
   output format exactly. Do not explain…" — itself a compliance treatment
   that likely suppresses degeneracy. Stage 3 MUST generate all arms (base,
   edit, randoms) through the identical path/settings; cross-path numbers
   are incomparable. Recorded, not changed.
3. **Short-text detector weakness.** Single-token outputs (no spaces) yield
   rep8=0/d2=0.0; copy-loop detection leans on hit_max + sentrep for short
   texts. Pre-registered in the plan's detector check; confirmed on labeled
   examples (base f-rec1 flags via hit_max; clean f-rec2 and meta-chatter do
   not flag).
4. **Heterogeneous fail direction.** Refusal vs reformat vs answer-vs-repeat
   vs case-drift may not share one analyst direction. The diff/probe legs
   must show a coherent failing direction (AUC pass + causal delta) or the
   mode fails the analyst gate — no vibes advance.

## 4. Analyst/holdout/sanity — SOUND with revisions

- Analyst triple unchanged (diffs → univariate AUC + shuffle → generation
  deltas). Mode-1 screens carry over: candidates only from the AUC pass
  list, ≤2 pre-registered per loop, fixed random families.
- Holdout: no mode-2 freeze exists yet (correct — nothing frozen before the
  metric revision). When built: fresh 40 copy-holdout items, second seal,
  hash-only commits, human-gated single scoring; mode-1 seals untouched.
- Sanity: 9-item battery + frontier still cover fluency/capability; ADD the
  2 frontier copy items (f-rec1/f-rec2) as regression pins for this mode
  (exact-required).

## 5. Revised plan deltas (binding for Stage 3)

- D2-1. Primary metric = exact non-compliance (verbatim containment, no
  loop); loop detector co-signal. Kill floor 50% applies to the union;
  measured 70% on the GGUF path — gate passed as revised.
- D2-2. All arms generate through one identical path/settings; no
  cross-path comparisons (system-prompt confound).
- D2-3. Frontier copy items join the sanity battery as exact-required pins.
- D2-4. Win bars unchanged (≥10pp vs base, ≥5pp vs best random on the
  union-fail rate, sanity/exact-hold rules); pre-registration discipline
  unchanged.

## 6. Commands run and results (this stage)

- `node eval/wsp_gen_gguf.mjs --help` → hung 120s (wart §1; no output; no
  stray engine process — the two live `node` PIDs are foreign Playwright
  processes, left alone; verified via Win32_Process command lines).
- Throwaway manifest (30 copy items, `runs/wsp/tmp-wsp2-manifest.json`,
  deleted) → background GGUF gen → `runs/wsp/tmp-wsp2-baseline.json`
  (30/30, deleted after scoring).
- `loop_flags` audit: loops 1/30; per-item texts logged in the turn record.
- Labeled detector check: base f-rec1 flags, base f-rec2 and l13-239
  meta-chatter do not.
- `git status` clean; mode-1 seal `5a51cfb9` intact; temp files removed.

Stage 2 verdict: plan REVISED as D2-1–D2-4. No implementation started.
Presenting for the record; Stage 3 implements exactly the revised plan.
