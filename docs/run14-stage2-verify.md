# Crucible run-14 — STAGE 2 VERIFY

Status: **VERIFIED.** The v14 wall is frozen before any model sees it, the
556-row residual-skill corpus is built and audited, and only the corpus
changed. The base v14 floor is measured first; a 0/20 or 20/20 floor stops.

## Read-only / feasibility checks

| Check | Result |
|---|---|
| `node --test tests/v14_code.test.mjs` | **4/4 pass** |
| `node scripts/freeze_v14_code.mjs --check` | 20 items, refs `3ffc5fba…`, items `05bb2d63…` |
| `node train/gen_run14_dp2.mjs --check` | 80 rows / 556 combined, sha `04a2b764…` / `97a706de…` |
| `node scripts/verify_grader_pins.mjs` | pin7/pin8 15/15 at `b50d3bc` |
| `node scripts/freeze_split_v2.mjs --check` | train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | 76 rows, sha `c794136f…` |
| `node train/gen_run13_dp.mjs --check` | 80 rows / 476 combined (base of run-14) |
| Corpus audit | all 80 references pass the suite; 0 collisions with v14 or suite prompts |
| Student | Qwen 1.5B `2e1fd397…`; F16 sha `2bdac53a…` |
| Budget | run-13 measured ~8 GB peak, 4 s/step; 556 steps ~50 min/seed |

## Checks the goal requires

1. **Held out.** v14 families (lcs-substring, delete-op, distinct-subseq,
   frog-jump, count-squares, maximal-rectangle, burst-balloons, matrix-chain,
   scramble-string, regex-match) are new at the ID/prompt level and frozen
   before scoring.
2. **Pinned.** v14 refs/items frozen; pin14 additive; pin7-pin13 untouched;
   grader at `b50d3bc`.
3. **Metric.** `evaluateResponse` jsTests/all-checks; no length reward.
4. **Stranger rerun.** Base revision/sha, corpus `97a706de` (76/120/200/80/80),
   trainer config, pin14, seeds 20261122/23.
5. **Budget fits.** Run-13 measured ~8 GB and 4 s/step; 556 steps is +17% over
   run-13's 476, still inside the 4 h / 10 GB caps.
6. **Endpoints sealed.** Analyst API stays train2-only; a v14 ID is outside
   -> 403 + audit.
7. **Local/external.** Local watchers see derivatives; external gates are
   Stage 4.

## Claim and near-neighbour caveat

The corpus teaches the run-13 regressed/residual families (target-sum,
perfect-squares, lps, ways-to-target, least-squares, count-palindromes,
interleaving) plus three near-neighbours (coin-change-ways, maximal-square,
min-cost-climb). The v14 wall is a **same-skill, new-family** test, **not**
out-of-family. It also contains near-neighbour pairs by design (lcs-substring
and delete-op near the corpus lcs; count-squares and maximal-rectangle near
the corpus maximal-square); the docs must state that. The remaining families
(frog-jump, burst-balloons, matrix-chain, scramble-string, regex-match) are
new skills. No v14 ID or prompt is in the corpus.

## Wrong assumptions / cheaper alternatives

- **More data always helps** — run-13 traded two skills; the extended corpus
  includes both sides, and the check guard plus the q/s guard catch it.
- **q/s will recover automatically** — it is a guard, not an assumption; the
  concise references are the mitigation, not a promise.
- **The v14 floor leaves headroom** — unknown until the base score.
- **The corpus is contaminated** — the generator audits v14 IDs/prompts; the
  v14 freeze happened first.
- **lr should change** — no; lr 1e-5 is the run-12 validated value.

## Revisions binding Stage 3 (D-R14-1…D-R14-7)

- **D-R14-1:** Student is the same 1.5B `2e1fd397`; base F16 sha `2bdac53a`.
- **D-R14-2:** Only the **corpus** changes: +80 residual-skill rows, 556 total;
  lr 1e-5, r16/alpha32/qkvo, micro 1, maxlen 512, 1 epoch, seeds 20261122/23.
- **D-R14-3:** v14 is 20 fresh new-family DP/string items, frozen before
  scoring; pin14 additive.
- **D-R14-4:** Base v14 official baseline first; 0/20 or 20/20 stops.
- **D-R14-5:** Bar +4/20, no check regression, q/GB not lower, **q/s not
  lower**; two seeds; one human-gated candidate v14 score.
- **D-R14-6:** The triple uses the 1.5B probe, diff and zero-all ablation.
- **D-R14-7:** ModelDuck `npm test` and `tune:gate` are Stage 4 gates.

## Verdict

**VERIFIED.** Stage 3 may score the base v14, smoke at lr 1e-5 on the 556-row
corpus, train two seeds, run the triple, and spend one v14 scoring.
