# Crucible decisions (append-only). Design goes here as ADRs; never rewrite history.

## ADR-001: Smoke on SmolLM2-135M, promote to Qwen2.5-Coder-1.5B only on green smoke
- Status: accepted
- Context: This box is CPU-bound (i5-14400F, 16 GB RAM, AMD RX 9060 XT via Vulkan inference only, no torch installed, ~20 GB free). Stage 2 verification showed the 8-GPU-hour plan does not fit.
- Decision: SmolLM2-135M LoRA smoke first (<=30 min / 50 steps / 1 seed). Promote to Qwen2.5-Coder-1.5B-Instruct (HF safetensors, GGUF only for ModelDuck scoring) after smoke proves loss moves, checkpoint round-trips, and analyst jobs report.
- Consequences: Full 1.5B run capped at 4 CPU-hours / 500 steps / 3 train seeds with kill conditions; device choice recorded per checkpoint.

## ADR-002: Train from HF safetensors, score via GGUF, hash both
- Status: accepted
- Context: ModelDuck GGUF files are inference-only; they cannot be trained. Training must start from HF revisions.
- Decision: Pin HF repo revision SHA before each run; after training quantize the checkpoint to GGUF for ModelDuck scoring; record HF SHA plus GGUF SHA256 plus chat-template hash. No hash, no claim.
- Consequences: Conversion step is mandatory in the reproduce path; a scorer seeing different weights is a different run.

## ADR-003: Full LoRA run pending on the training stack; smoke + baselines carry Stage 3
- Status: accepted
- Context: `train/sft.py` env gate exits 2 (no torch on this box). Smoke (numpy, loss 8.39→4.37, roundtrip ok), SmolLM2 train-subset baseline (3/18, 16.7%), and single full-holdout base reference (5/67, 7.5%) are recorded. The first holdout attempt failed at load (402 MB needed, 348 MB free) with zero answers — no peek occurred; retry with load-once succeeded.
- Decision: No full 1.5B run until `pip install -r requirements.txt` + HF revision pin land. Holdout stays sealed: no further holdout access until a winning checkpoint exists. Train-subset baseline used limit 6/task for speed; full-train (195 IDs) rescoring is Stage 4 work.
- Consequences: Stage 3 proves the pipeline, not the gain. Quality claim waits for the full run.

## ADR-004: Smoke corpus is synthetic; train corpus needs teacher completions verified by jsTests
- Status: accepted
- Context: SFT needs prompt→completion pairs. The suite ships checks, not reference answers. Real LoRA smoke (20 steps, CPU, loss 2.6653→1.0983, seed-pinned deterministic) trained on 3 built-in synthetic JS functions that are not ModelDuck items — leakage impossible by construction.
- Decision: `--train` stays refused until teacher completions for train-manifest IDs exist and each passes the suite's own jsTests checks when run through `runJavaScriptTests`. Probe frozen embeddings and merge-to-GGUF + ablate-rescore are pending the same conversion path (ADR-002).
- Consequences: No quality claim from smoke. The evidence triple runs green on tooling (diff: 240 real matrices ranked; probe/ablate: base-sanity ok, adapter attribution pending conversion).

## ADR-005: Verdict on train-run1 — adapter-caused memorization, no transfer
- Status: accepted
- Context: train-run1 (SmolLM2-135M LoRA R16, 100 steps, seed 20261102, base rev 12fd25f7, corpus sha bb069a72, 60 teacher-verified code items). Same-harness scores: train subset base 0/18 → run1 4/18; holdout base 1/67 (1.5%) → run1 1/67 (1.5%), identical item. Genuine ablations (fixed isdir/is_trainable targeting bugs): zero-all 4→0/18, zero top-decile 4→2/18 with code passes gone. Probe shift +0.0056 mean cosine (uniform, small).
- Decision: Per the verdict rule (movement + probe change = real; movement alone = memorization), run1 is memorization: gain fully adapter-caused and concentrated, but zero holdout transfer; 3 of 4 train passes were in-corpus items. No promotion, no further holdout peeks for run1. Next loop (run2): longer schedule and/or broader teacher corpus; corpus exclusion bias (41/101 hard items dropped) is the prime suspect for non-transfer.
- Consequences: The goal's winning checkpoint does not exist yet. All Stage 4 seal and examiner gates held.

## ADR-006: Verdict on train-run2 — memorization again, corpus breadth was not the blocker
- Status: accepted
- Context: train-run2 (SmolLM2-135M LoRA R16, 100 steps, seed 20261103, base rev 12fd25f7, corpus sha 1d90e2ca, 69 items: run1's 60 + 9 repo/bugfix items rescued by the temperature ladder; all code-long still excluded). Same-harness scores: train subset base 0/18 → run2 3/18 (16.7%); holdout base 1/67 → run2 1/67 (identical item). Genuine ablations: zero-all 3→0/18; zero top-24 3→2/18 with code passes gone. Probe shift +0.00525 (run1: +0.00561), uniform.
- Decision: Same verdict as run1 — adapter-caused memorization, zero transfer. Adding 9 repo/short items did not move holdout; the code-long-shaped hole persists on both sides (untrainable by the teacher, untransferred to by the student). Next loop must change the learning signal, not the item count: (a) reference solutions for code-long/repo from ModelDuck's own test files, (b) multi-epoch or higher-rank runs, or (c) a stronger student. No further holdout peeks for run2.
- Consequences: Two full implementation→check loops closed with honest negative results. The pipeline (freeze → sealed API → baselines → smoke → full run → single peek → triple verdict) is proven twice; the gain is not.

## ADR-008: WSP Stage 1 plan — direct weight-edit for repetition loops on SmolLM2-135M
- Status: accepted (Stage 1 plan, no code, no analysis yet)
- Context: New goal replicating weight-space programming (no gradients, no training loop) distinct from LoRA run1/run2 memorization verdicts. Box is CPU-only (32 GB RAM, torch CPU, transformers 5.22.1); ModelDuck GGUF cache holds SmolLM2-135M and Qwen2.5-0.5B/1.5B. Stage 1 checkpoint crucible-wsp [1/4] recorded.
- Decision: SmolLM2-135M-Instruct fp32 for analysis/edits (Q4 GGUF only for parity), repetition-loop failure with 10 stepwise math reproducers and frozen 8-gram/maxTokens/distinct-2 detector, analyst triple (activation diffs d>0.5 + logistic probe AUC>0.7 + patch-and-observe 15pp causal drop with shuffle control), edit top-k=8 columns in 1-2 MLP down_proj layers (zero primary, mean/scaled fallback, 16 cols max), locked 30-probe / 40-holdout math split via freeze script with hash-only commits and human-gated single scoring, matched random-patch control (same k/matrices/op, seeds 999-1001, N=3), win rule 10pp loop-rate cut vs base and 5pp vs best random with sanity drop 2pp max. Files listed in docs/wsp-stage1-plan.md; full text is the Stage 1 output.
- Consequences: Stage 2 must verify base loop-rate contrast, model load, and lock design before any implementation; any holdout peek, skipped random control, or committed weights invalidates the run. Published caveat binds: targeted ablation removes a failure direction, does not add capability.

## ADR-009: WSP Stage 2 verify — loops real at 16.7pct, HF-gen infeasible, GGUF path binding
- Status: accepted (Stage 2 verify, no edits, no holdout access, no committed code)
- Context: Stage 1 assumed 30pct math loop rate and affordable HF fp32 generate() on CPU. Verification: SmolLM2-135M rev 12fd25f7 loads (30x576x1536, 134.5M, ~6s cached); committed base-hf traces show real loops at 3/18 (16.7pct) with textbook 35x 8-gram repeat; HF 1x64-token probe unfinished in 300s and 10x256 unfinished in 600s under concurrent ModelDuck tune load (~6.5h left, 73-129s/answer), while GGUF measures 78-148 tok/s; 576-dim multivariate probe on n=30 overfits without guards.
- Decision: Revisions D1-D7 binding for Stage 3 (see docs/wsp-stage2-verify.md): D1 probe kill 15pct with 3 code calibration prompts; D2 all loop numbers via GGUF Q4 LlamaEngine, HF fp32 forward-pass capture only, quantize-then-score per ADR-002; D3 diffs, top-100, univariate AUC primary with shuffle control (real>0.70 and shuffled<0.60); D4 causal gate on edited-GGUF candidates; D5 freeze clones freeze_split guarantees on quiet box; D6 win rule unchanged; D7 order reproducer, lock, analyst, edit, score-once. Pin smoke.hf_revision to 12fd25f7 in Stage 3.
- Consequences: Stage 3 implements exactly D1-D7, nothing more; any HF-generation loop count, skipped shuffle control, or holdout peek invalidates the run. Full evidence and command log in docs/wsp-stage2-verify.md.

## ADR-010: WSP Stage 3 scope — HF-direct holdout generations (converter absent)
- Status: accepted (Stage 3 implementation note, gates preserved)
- Context: D2 requires quantize-then-score (HF edit to GGUF) per ADR-002, but no llama quantize binary exists on this box (checked modelduck/src, .modelduck, PATH) and prior run1/run2 scored HF gens directly via eval_gens.mjs while GGUF scored base baselines. Probe generations stay GGUF Q4 per D2 (base GGUF exists); holdout generations run HF-direct for ALL variants (base HF id + edited/random HF dirs) so the comparison is apples-to-apples without a converter. Freeze hash 5a51cfb9 precedes any edit hash; analysts probe-only; random control equal size; sanity via existing GGUF base scores + HF perplexity guard.
- Decision: eval/wsp_gen_holdout_hf.py generates holdout-base/edited/rand-999/1000/1001 in HF fp32 with identical settings; eval/wsp_score_holdout.py + human-gated eval/wsp_score_holdout.sh score once. Patch proxy is teacher-forced NLL gap (analysts/wsp_patch.py) with full-generation loop deltas deferred to Stage 4 as documented limitation. No sealed content committed; no weights committed.
- Consequences: D2 amended only on precision for holdout (HF-direct, consistent within comparison); D1/D3-D7 unchanged. Any holdout peek outside the human-gated script, skipped random, or committed weights/sealed IDs invalidates the run.

## ADR-011: Analysis-swarm hardening — fail-closed guards, detector parity, no seal change
- Status: accepted (Stage 3 implementation, gates green)
- Context: 7-module swarm returned completed documents; main session sampled all batches clean and implemented verified-true one-liners in batches 1-7. No holdout access, no weights committed, seals intact.
- Decision: Fail-closed CLI/API guards (Why/Fix exit 2/400/403: bad JSON, non-array/empty IDs, missing values, limit>=1, unknown task, SHA drift, HOLDOUT_APPROVER on score_train holdout, queued-proposal audit); detector hit_max parity across wsp_diff/probe/patch and scorers; variance sq_p fix; isfile adapter detection (+.bin); makedirs + patch k/empty guards; CWD-anchored checkpoints; single weights_only resume load. Untracked pilot duplicate removed. Docs: README tree + npm scripts refreshed.
- Consequences: Seals and win rules unchanged; drifted-corpus trains now refuse until re-freeze; empty/typo invocations fail fast without burning budget or single-run slots. Deferred: evidence re-freeze/re-runs, quantize path, aikit registration.

## ADR-012: Analysis-swarm batch 2 — fail-closed CLI guards, smoke fix, scaffold drift
- Status: accepted (Stage 3 swarm verification, gates green 17/17 + aikit check 4/4)
- Context: 6-module swarm (M1-M6) returned completed documents; main session reproduced a sample per batch (freeze import, audit --since=, probe/diff crashes, eval_gens/score_train exit codes, sft SYNTHETIC, pkg/gitignore) and implemented only verified-true fail-closed one-liners. No holdout access, no weights committed, seals intact (freeze overlap 0 both tracks).
- Decision: Remove dead taskHoldout import (freeze_split); strict --since parsing with --since=N support and negative rejection (payload_audit); numeric + [0,1] validation (probe); --help/missing/invalid-JSON exit-2 guards (diff/ablate); explicit edit-spec validation before torch import + --stats docstring correction (wsp_edit); missing-gens and unknown-model Why/Fix exit 2 (eval_gens/score_train); unknown --zero exit 2 (gen_hf); smoke branch pair_texts from SYNTHETIC (sft); pkg description trim + gitignore dedupe + Windows Git-Bash/PowerShell note (scaffold). New tests/guards.test.mjs (11 tests) covers each fix. Codebase map refreshed via update_knowledge_base.
- Consequences: Happy paths unchanged; typo/empty invocations now fail fast with Why/Fix instead of tracebacks or silent wrong-teacher runs. Deferred (filed, not fixed): testHash sentinel vs canonical prompt, sealed testHash, verify re-freeze vs hash-check, server budget/auth redesign, WSP unit-mapping/modal-collapse science, training-signal/median/quantize/holdout-generation gates, LICENSE/pins/scaffold schema.

## ADR-013: Freeze safety batch — canonical testHash, verify-by-hash, re-freeze guard
- Status: accepted (deferred batch [1/4] implementation, gates green 19/19 + aikit check 4/4)
- Context: ADR-012 deferred testHash sentinel, sealed testHash, and verify re-freeze. The sentinel `1e592e8d` never matched the canonical scorer prompt hash `6f91233c`; `verify.sh` rewrote the seal it guarded; plain re-freeze silently reminted the frozen wall.
- Decision: Pin `testHash` to the canonical suite `SYSTEM_PROMPT` (matches `configs/base.yaml` suite.system_prompt); carry `testHash` in the sealed holdout object; add `--dry-run`/`--check`/unknown-flag handling plus a re-freeze guard (`CRUCIBLE_ALLOW_REFREEZE=human`, mirroring WSP); `verify.sh` now runs `--check` instead of re-freezing. One migration re-freeze performed with the human override: same split counts (101/48/46 train, 35/16/16 holdout), overlap 0, sealed roundtrip ok. `server.test.mjs` asserts canonical testHash + sealed testHash + holdout.sha256; `guards.test.mjs` asserts the CLI contract with no-write guarantees.
- Consequences: Scoring-prompt drift is now a red test and a `--check` DRIFT line instead of a silent manifest rewrite. Any future ModelDuck harness bump fails `--check` until a deliberate human-gated re-freeze. Still deferred: server budget/auth redesign, WSP science, training-signal/median/quantize/holdout-generation gates, LICENSE/pins/scaffold schema.

## ADR-014: Server audit-completeness batch — every decision audited, fail-closed inputs
- Status: accepted (deferred batch [2/4] implementation, gates green 31/31 + aikit check 4/4)
- Context: ADR-012 deferred the server budget/auth surface. The 429 path, empty-400 path, 404 fallback, and GET /proposals returned without audit; missing checkpointId and non-string taskIds slipped through; malformed checkpoint paths returned 200 with empty IDs; duplicate IDs double-billed the budget; GET /proposals returned a live unbounded array; the audit substring scan false-alarmed on benign IDs like lightweights-v2.
- Decision: Audit every decision (invalid JSON, missing/empty/non-string IDs, 429, malformed paths, unknown routes, proposal reads); require non-empty string checkpointId and string taskIds with dedupe; strict checkpoint-path regex (malformed → 404); GET /proposals returns a sliced copy with validated ?limit; proposal type must be a non-empty string when present; audit FORBID scan uses word boundaries. New tests/server-http.test.mjs (11 live-server tests, log truncate-restored, isolated port use) plus a word-boundary guard test. Semantic proposal-type allowlist and auth/budget-source redesign stay deferred pending a producer contract.
- Consequences: Budget exhaustion and malformed input are now visible in the audit trail; typo/empty calls fail fast with 400/404 instead of silent 200s. Unchanged: cap values, approver scheme, in-memory persistence.
