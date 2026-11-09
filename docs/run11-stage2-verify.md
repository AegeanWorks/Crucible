# Crucible run-11 — STAGE 2 VERIFY

Status: **VERIFIED.** The 1.5B student loads and trains within the budget, the
run-10 corpus is reusable, and a new v11 wall is feasible. The 0.5B
corpus-breadth strategies are closed; this cycle changes the student.

## Read-only / feasibility checks

| Check | Result |
|---|---|
| `node scripts/run-tests.mjs` | **149/149 pass** (run-10 close) |
| `node scripts/verify_grader_pins.mjs` | **15/15 files for pin7/pin8 at b50d3bc** |
| `node scripts/freeze_split_v2.mjs --check` | ok train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | ok 76, sha `c794136f…` |
| run-10 corpus | `runs/corpus/run10.combined.json`, 396 rows, raw `0b90c5e5`, trainer `5413d466` |
| Qwen 1.5B HF revision | `2e1fd397ee46e1388853d2af2c993145b0f1098a` (live `model_info`) |
| 1.5B HF weights | downloaded by the smoke; Q4 GGUF is inference-only |
| 1.5B smoke (`--steps 2 --micro 1`) | **loaded, loss 0.8372 -> 0.6187, fixed 1.0851 -> 0.2767, `moved:true`, round-trip true** |
| Budget | 1.5B fp32 ~6.2 GB weights + LoRA; micro 1 + maxlen 512; 10 GB RAM cap; 4 h wall; $0 external |
| API | train2 allowlist; a v11 ID is outside -> 403 + audit |

## Checks the goal requires

1. **Held out.** v11 families (max-profit, gas-station, jump-game,
   set-matrix-zeroes, word-search, number-of-provinces, course-schedule,
   product-except-self, move-zeroes, majority-element) are outside v10, the
   run-8/9/10 curriculum, suite v17, train2 and the corpus. The freeze audit
   will prove IDs and prompts.
2. **Pinned.** The 1.5B revision is recorded; pin7/pin8 verify; pin11 will be
   additive (same grader files at b50d3bc).
3. **Metric.** `evaluateResponse` jsTests/all-checks; no length reward.
4. **Stranger rerun.** Base 1.5B revision and F16 GGUF hash; corpus hash;
   trainer config; grader pin11; seeds 20261118/19.
5. **Budget fits.** The smoke loaded and trained at micro 1 without OOM; the
   full run reports peak RSS and the 10 GB kill applies. The 0.5B median was
   2.57 s/step; the 1.5B expected ~3x, ~26 min/seed, ~1 h for two seeds.
6. **Endpoints sealed.** Server train2 allowlist; v11 outside.
7. **Local/external.** Local watchers see derivatives; the external gates are
   Stage 4.

## Wrong assumptions / cheaper alternatives

- **The Q4 GGUF can be the trainable base** — false; it is inference-only. The
  HF weights are the training base and are now downloaded.
- **The 1.5B will not fit 10 GB** — the smoke fits at micro 1; the full peak is
  the gate.
- **The run-10 corpus is spent** — it is a training resource, not a test; it is
  train2/synthetic and contains no v11 IDs or prompts.
- **The 0.5B needs another corpus** — two corpora already fail; the student is
  the variable now.
- **A 20/20 base floor would still be informative** — no; the floor gate
  stops 0/20 or 20/20.

## Revisions binding Stage 3 (D-R11-1…D-R11-7)

- **D-R11-1:** Base is Qwen2.5-Coder-1.5B-Instruct at
  `2e1fd397...`; convert the HF snapshot to an F16 GGUF for the base v11
  scoring; record both hashes.
- **D-R11-2:** LoRA r16/alpha32/qkvo, fp32, micro 1, maxlen 512, lr 3e-5,
  1 epoch over the run-10 corpus, seeds 20261118/19; peak RSS must stay
  <= 10 GB or the run stops.
- **D-R11-3:** v11 is 20 fresh out-of-family items in ten new families, frozen
  before scoring; pin11 additive; pin7-pin10 untouched.
- **D-R11-4:** Base v11 official baseline first; 0/20 or 20/20 stops.
- **D-R11-5:** Bar +4/20, no check regression, q/GB not lower; two seeds; one
  human-gated candidate v11 scoring.
- **D-R11-6:** The triple uses the 1.5B probe, diff and zero-all ablate.
- **D-R11-7:** ModelDuck `npm test` + `tune:gate` are Stage 4 gates.

## Verdict

**VERIFIED.** Stage 3 may build the v11 wall, convert the 1.5B base, score the
base v11, train two seeds on the verified corpus, run the triple, and spend one
v11 scoring.
