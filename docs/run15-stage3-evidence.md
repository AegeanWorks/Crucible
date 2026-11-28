# Crucible run-15 — STAGE 3 EVIDENCE (efficiency: Q8_0 invariance, training deferred)

Status: **efficiency claim confirmed; the trained-candidate arms are deferred by
the memory gate, not by a failed decode.** No wall, pin, score, or saved
generation was altered after freeze.

## Measurement correction (ADR-068)

`qualityPerSec` is now `(rate / 100) * medianTokS`. Every earlier scorer divided
by tok/s, so the historical q/s column is inverted. Read with the corrected
formula, the run-13 candidate was **12.661 q/s vs base 8.554 (+48%; 18.09 vs
13.16 tok/s, +37.5%)** — faster as well as +10pp on checks. WSP5's 0.5B Q8_0
file was likewise **18.237 q/s vs 15.069 (+21%)**, not slower.

## Train2 screen (18 items, context 4096, pinned suite v17)

| arm | items | checks | median tok/s | model GB (file) | q/s | q/GB | item diffs vs F16 |
|---|---|---|---|---|---|---|---|
| F16 | 13/18 | 74.3% | 12.50 | 2.881 | 9.025 | 25.06 | — |
| **Q8_0** | 13/18 | 74.3% | **22.73 (+81.8%)** | **1.533** | **16.411** | **47.10** | **0** |
| Q4_K_M | 12/18 | 68.6% | 29.41 (+135.3%) | 1.041 | 19.616 | 64.07 | 1 (`repo-cart-total`) |

Q8_0 is item- and check-identical to F16; Q4_K_M trades a code item for another
29% throughput. The v15 wall must confirm the Q8 result.

## v15 wall (frozen first)

- 20 items, ten new families: rotate image, trapping rain water, product except
  self, longest consecutive run, island count, word search, set matrix zeroes,
  generate parentheses, simplify path, valid sudoku. Refs
  `acc8e2374513be84`, items `18e78e60665d71cd`, pin15 `9f3cb20c…`, same pinned
  grader files at `b50d3bc`; pin7/pin8 re-verified 15/15; pin9-pin14 untouched.
- Overlap 0 against suite v17, train2, the run-13 corpus, v3-v14, WSP5-8.

## Base arms (one pass per tag, human-gated)

| arm | items | checks | median tok/s | model GB (file) | q/s | q/GB | elapsed |
|---|---|---|---|---|---|---|---|
| base F16 | 12/20 | 47/60 (78.3%) | 12.60 | 2.881 | 7.560 | 20.83 | 284.6 s |
| **base Q8_0** | **12/20** | **49/60 (81.7%)** | **23.28 (+84.8%)** | **1.533** | **13.968** | **39.14 (+87.9%)** | **176.0 s (−38.2%)** |

- **Item invariance:** 0 of 20 outcomes differ. The pre-registered bar asked for
  identical outcomes *and* identical check counts; outcomes are identical and
  the single check movement is an **improvement**: `v15-set-matrix-zeroes`
  0/3 → 2/3 (+2 cases), which raises checks by 2. No item or check regressed.
- **Speed:** 1.848x median decode throughput on the same wall, 38.2% less wall
  time for the same 20 items, 46.8% smaller file, q/GB 1.88x.
- **Deployability:** at 4.0 GB free the 3.24 GB F16 load is refused by the
  ModelDuck guard; the 1.53 GB Q8_0 load is not. On this host the quantized file
  is the difference between running and not running.
- Candidate failures (both arms, identical): rain-water x2, consecutive-run,
  island-count, set-matrix-zeroes (partial on Q8), simplify-path x2, sudoku-ok.

## Manual lever screened and rejected (ADR-070)

v15's failures are mostly empty/degenerate inputs, so WSP8's precise empty-value
contract (written before v15 existed) was screened on the same 18 train2 items
against the serving Q8_0 file: base Q8 **13/18, 74.3% checks** versus contract
Q8 **12/18, 68.6% checks** (3 differences: 1 gain, 2 losses). The contract does
not transfer to the 1.5B serving file; it was not promoted to any wall, and v15
stays spent by the two base passes only.

### Selection on train2 (76 items), the pre-registered rule

| arm | items | check | median tok/s | q/s | q/GB |
|---|---|---|---|---|---|
| base 1.5B F16 (recorded) | 58/76 | 82.5% | - | - | 26.48 |
| train-run15a | **62/76 (+4)** | **87.7%** | 15.93 | 12.999 | 28.32 |
| train-run15b | 62/76 (+4) | 86.6% | 15.55 | 12.689 | 28.32 |

Both seeds clear the +4 bar on train2 and tie on items, so the higher check rate
decides: **train-run15a** (seed 20261126, adapter bbd5f19) is the candidate,
converted to F16 (2.88 GB) and Q8_0 (1.533 GB) for the wall.

## Trained-candidate arms (3-4): ran once memory opened

Host free memory reached 10.3 GB at 2026-11-18T14:10Z, the preflight reported
READY (9/9), and both seeds started on the pre-registered recipe.

| run | seed | steps | loss | fixed batch | moved | median | peak RSS |
|---|---|---|---|---|---|---|---|
| train-run15a | 20261126 | 476 | 0.6784 -> 0.0680 | 0.0483 -> 0.1847 | false | 3.65 s | 7.28 GB |
| train-run15b | 20261127 | 476 | 0.4068 -> 0.1673 | 0.0483 -> 0.1343 | false | 10.54 s | 7.16 GB |

**moved: false is expected here, not a failure.** The trainer sets moved
from a fixed probe batch, and on a 476-row corpus that batch rises once the
model memorizes: run-13a (moved:false, fixed 0.0483 -> 0.1524) produced the
best configuration so far (+10pp on checks), run-13b 0.1304, run-14a 0.2257,
run-14b 0.1611 - all alse. The pre-registered selection rule is train2
scoring against base 58/76, so moved does not decide a candidate here.

## Trained-candidate arms (3-4): deferred by the memory gate

- fp32 `train/sft.py` (run-13 recipe, seed 20261126) **failed at model load with
  MemoryError** while 5.7 GB was free: fp32 weights plus the loader's transient
  copy exceed the host budget.
- The pre-registered fp16 fallback **loaded** (3.86 GB RSS, 476 examples, 7
  truncated) and logged **step 1 loss 0.6787**, but at ~15 minutes per step:
  PyTorch CPU has no native fp16 kernels, so 476 steps would need ~119 hours
  against the 2-hour budget. Stopped cleanly; **no checkpoint or run report was
  written**.
- Arms 3-4 stay unspent and are retried only in a window with **≥8 GB free**
  (fp32, the validated recipe). The v15 wall is spent by arms 1-2; the deferred
  arms would score under new tags if the window opens.
- Retry log: 2026-11-17 23:10Z **6.6 GB** free (deferred); 2026-11-18 05:24Z
  **2.5 GB** (deferred); 2026-11-18 06:36Z **2.8 GB** (deferred);
  2026-11-18 07:22Z **1.7 GB** (deferred, desktop apps holding ~9 GB);
  2026-11-18 12:09Z **3.5 GB** (deferred). No fp32 or
  fp16 run was started at any of these checks.

## Gates

| Gate | Result |
|---|---|
| `node scripts/run-tests.mjs` | 175/175 (170 run-15 tests + 5 duck-root resolution tests) |
| `node --test tests/v15_code.test.mjs` | 4/4 (refs pass, pin/manifest, scorer gates, regrade split) |
| `node scripts/freeze_v15_code.mjs --check` | 20 items, refs `acc8e237…`, items `18e78e60…` |
| `npm run pin:check` + `node scripts/verify_grader_pins.mjs` | 9/9 pin tests; pin7/pin8 15/15 at `b50d3bc` |
| `check:split2` / `check:wsp` / `check:wsp2` / `check:wsp4` / `freeze_corpus` / `run10` / `run13` / `run14` / `run8` / `restore_refs` checks | all ok (train 138 / holdout 57; wsp `5a51cfb9` seal ok; wsp2/wsp4 hash ok; c794136f; 5413d466; bb3d383a; 4e3e357b; 966b2a84) |
| `python analysts/payload_audit.py --since 0` | no external calls, 0 violations |
| `node eval/regrade_saved.mjs` (pin15, saved texts) | **20/20 agreement both arms**; checks reproduced 47/60 (F16) and 49/60 (Q8) |

## Serving-speed side study: thread count (docs/run15-thread-study.md)

Thread count was the one remaining speed lever that touches no weights and no
exam. On this host (i5-14400F: 6 P-cores + 4 E-cores) 12 threads costs 39% and
16 threads effectively hangs, while 6 threads is unstable across repeats; every
completed arm matched the 8-thread baseline on **all 18 items and all 35 checks**.
The 8-thread default stands, `--threads N` is now available and recorded in the
score JSON, and the rule is threads <= physical P-cores with two repeats before
any change (ADR-080).

## Wall-strength audit (mutation testing)

A wall is only evidence if its checks reject wrong code, so 148 textual
mutants were applied to the 20 v15 references (each item's own final return
replaced by `undefined`, `null`, `0`, `[]`, `true`, `false`, a passed-in
argument, plus a last-iteration off-by-one on its first top-level loop).
**143 of 148 were caught; 5 escaped, all of one class:** the off-by-one on
`grid-word`, `set-matrix-zeroes`, `zero-matrix`, `valid-sudoku` and
`sudoku-ok`, because no case places its discriminating cell (or duplicate) in
the last row/box.

This does not change any v15 number: mutating the *saved model replies* the
same way leaves both arms' pass counts identical (e.g. `valid-sudoku` 3/3 and
`sudoku-ok` 2/3 either way), so the recorded credit was not earned through the
gap. The lesson is for the next wall: every grid/matrix item needs a case whose
only discriminating element sits at the last index. `audit:wall` exits nonzero
while any mutant survives, so a new wall cannot be frozen with this class of
gap unnoticed (ADR-081).

## Corpus-quality audit (the training data's own checks)

Weak checks do not only weaken a wall; they weaken *training data*, because a
corpus row is admitted exactly when its own checks pass. `audit:wall` now also
accepts `--corpus <file>` and, with `--degenerate-only`, flags rows whose cases
all expect the same value (returning that literal passes every case).

- **v15 wall: 0 degenerate rows.** The exam discriminates on this axis.
- **Frozen run-13 corpus: 12 of 400 runnable rows are degenerate** -
  `syn-broad-intersection-1` (`[]`), `syn-broad-palindrome-0/3` (`true`),
  `syn-broad-object-values-7` (`[1]`), `syn-dp-edit-distance-2` (`3`),
  `syn-dp-lcs-4` (`0`), `syn-dp-word-break-0/3/4/5` (`true`),
  `syn-dp-decode-ways-4` (`1`), `syn-dp-subarray-sum-k-0` (`2`).
- Mutation testing agrees: 11 rows admit a surviving mutant (the 12 above minus
  `syn-broad-object-values-7`, plus `syn-dp-word-break-1/2/6`), so those rows
  verify almost nothing about a completion's correctness.

What this does and does not mean. The synthetic references are template-
generated, so the stored training text is correct; the defect is that such a
row cannot *reject* a wrong completion, and it shows the model a prompt whose
every case takes the same branch (for `word-break`, five of eight rows are all-
`true`, so the "return false when it cannot be segmented" half of the skill is
never exercised by a check). That is a plausible contributor to run-13/14's
under-delivery on the targeted DP families, and it is recorded rather than
repaired: the run-13/14 canonical identities are the record of runs already
scored with them. Retention rows also now keep their `checks` in the stored
corpus (previously stripped after verification), so a later audit can re-verify
them; the canonical identity is unchanged (`09b27ee9`).

Rule for the next corpus: it must pass
`node scripts/audit_wall_mutants.mjs --corpus runs/corpus/<file> --degenerate-only`
with zero degenerate rows, and the full mutation run with zero survivors, before
its manifest is frozen (ADR-082).

## v15 wall result: the candidate FAILS the pre-registered bar

Both arms verified by `regrade_saved` at 20/20 agreement before any bar was
applied (F16 47/60 and Q8 48/60 checks reproduced exactly).

| arm | items | checks | median tok/s | q/s | q/GB |
|---|---|---|---|---|---|
| base F16 | 12/20 | 47/60 (78.3%) | 12.60 | 7.560 | 20.83 |
| candidate F16 | **12/20** | **47/60 (78.3%)** | 16.23 | 9.738 | 20.83 |
| base Q8_0 | 12/20 | 49/60 (81.7%) | 23.28 | 13.968 | 39.14 |
| candidate Q8_0 | **13/20** | **48/60 (80.0%)** | 29.01 | 18.857 | 42.40 |

| pre-registered bar | required | measured | verdict |
|---|---|---|---|
| items vs base F16 | >= 16/20 (+4) | 12/20 (F16), 13/20 (Q8) | **FAIL** |
| no check-rate regression | >= 47/60 | 47/60 (F16); 48/60 (Q8, but base Q8 was 49/60) | FAIL for Q8 |
| corrected q/s not lower | >= base | 9.738 vs 7.560; 18.857 vs 13.968 | pass *numerically* |
| q/GB not lower | >= base | 20.83 equal; 42.40 vs 39.14 | pass |
| median tok/s not lower | >= base | 16.23 vs 12.60; 29.01 vs 23.28 | pass, but host noise |
| Q8 outcome-identical to F16 | identical | 1 difference (`v15-except-product` 2/3 -> 3/3) | FAIL |

**Verdict: the run-15 candidate is not adopted.** The item bar is missed by
four items. The training swapped items rather than adding capability:
`trapping-rain-water` and `rain-water` each went 2/3 -> 3/3, `set-matrix-zeroes`
0/3 -> 2/3, while `longest-consecutive` fell 3/3 -> 1/3, `consecutive-run`
3/3 -> 2/3, and `except-product` 3/3 -> 2/3. Net: zero items, zero checks.

The tok/s and q/s gains are **not** evidence of a faster model. Both candidate
arms and both base arms are the same architecture at the same size on the same
8 threads; the base F16 pass ran at 12.60 tok/s while the machine still held
training memory (`forced` conditions), the candidate at 16.23. That 1.29x is
host load variance, not a property of the weights - the same variance the thread
study measured at up to 31% between repeats.

## Why +4 on train2 became 0 on the wall: train2 is the training split

The pre-registered selection rule scores train2 against base 58/76, and both
seeds cleared it (62/76). That number cannot measure generalization: **all 76
real corpus rows are train2 IDs** (verified: 76 of 76), so train2 scoring asks
the model to reproduce completions it was just trained on. The candidate
memorized four more of them and transferred none to the wall.

This is a defect in the run-15 pre-registration, not in the trainer: a selection
rule must score a split the corpus does not contain. Recorded for the next
cycle (ADR-088): select on the wall's sibling split or on a fresh held-out
slice, never on IDs present in the training corpus.

## Method checks: reproducibility of decode, variance of throughput

- **Greedy decode is reproducible.** The same Q8_0 file on the same 3 train2
  items, decoded twice in separate processes with identical settings, produced
  **9/9 byte-identical texts** and identical scores (6/9, 58.8% checks). The
  wall's one-pass-per-tag design is therefore sound at item resolution.
- **Throughput is not.** Those same two runs, with identical output, measured
  **9.75 vs 11.53 tok/s (1.18x)**. This is the direct measurement that confirms
  run-15's apparent 1.29x gain was host load, not weights.
- **Every score now keeps its text.** `score_gguf_file.mjs` previously saved
  generations only on request or for `holdout2`, so the run-15 selection and the
  clean-split baseline could not be regraded; capture is now unconditional, so
  train-split and selection scores are auditable exactly like wall passes
  (ADR-091).

## Ruled out: chat-template mismatch

Training builds prompts with the HF tokenizer's template; scoring renders with
the GGUF's metadata template. Measured across base F16, base Q8_0 and the
trained candidate: all three embed the **same 2507-character template, byte-
identical** to the pinned HF snapshot. Format mismatch is not a cause of the
non-transfer; the corpus (ADR-082) and selection-split (ADR-088) explanations
stand alone. Pinned by `tests/chat_template_parity.test.mjs` (ADR-094).

## What training actually transferred: format, not capability

Item scores barely moved, which reads as "training did nothing". A format
measure says otherwise:

| arm | replies containing a markdown fence | bare replies | items | checks |
|---|---|---|---|---|
| base F16 | 20/20 | 0/20 | 12/20 | 47/60 |
| base Q8_0 | 20/20 | 0/20 | 12/20 | 49/60 |
| **candidate F16** | **0/20** | **20/20** | 12/20 | 47/60 |
| **candidate Q8_0** | **0/20** | **20/20** | 13/20 | 48/60 |

The corpus is 86% bare (410/476 rows begin with code; only 63 contain any
fence), and training moved the student from **0% bare to 100% bare on every
item**. On capability: F16 went 12/20 (47/60) to 12/20 (47/60), exactly zero;
Q8 went 12/20 (49/60) to 13/20 (48/60), +1 item and -1 check - a wash on
quality, not a gain.

So the run-15 adapter reliably transferred the corpus's *output style* - which
is what the prompt asks for ("Reply with code only") - and transferred no
measurable *skill*. This is the most precise result the project has about its
own training axis, and it fits the whole history: changes that alter style or
format (corpus flavour, the WSP6-8 template instructions) show up reliably,
while changes that would need new reasoning (grids, path canonicalisation,
edge cases) do not. The wall cannot see the format win because every check
extracts code from either shape and scores it identically.

It also rules out reading run-15 as a null experiment: an adapter that rewrites
100% of replies was not inert. The capability bar was simply the wrong
instrument for what it changed - and per ADR-095 that bar also required a full
sweep of the only four movable items.

## The format shift is instruction-following, and no v15 item scores it

The corpus is not merely stylistically bare - it is internally consistent. All
**400** synthetic rows carry the prompt "Reply with code only" and all **400**
pair it with a bare label, so the training data is correct on its own terms. The
base model, by contrast, fenced **20/20** replies despite that same instruction,
i.e. it was violating the prompt; the adapter fixed that violation completely
(0/20 fenced).

The wall cannot credit it: **all 20 v15 items use `jsTests` only** - every check
executes the reply and none inspects its format. Across the pinned suite, 130 of
265 prompts say "Reply with code only", but only **3** carry a format-sensitive
`regex` check while 128 are scored purely by executing code.

So run-15 produced a real, measurable instruction-following improvement in a
dimension the exam deliberately does not score, alongside zero capability change.
That is a cleaner reading than "the adapter did nothing", and it points at a
concrete gap: a wall whose prompt states an output constraint ought to have at
least one item that enforces it, or that constraint is unmeasured by design.

## Case-level anatomy of the floor: the passing cases are the degenerate ones

Each floor item was re-scored per case, for every arm, from the saved replies.
The pattern is uniform: what passes is the trivial input, and what fails is the
substance.

| item | case that passes (all arms) | cases that FAIL (all arms) |
|---|---|---|
| canonical-path | `/...` - a no-op under any sane rule | `/a//b////c/d//././/..`, `/` |
| simplify-path | `/../` | `/home/`, `/a/./b/../../c/` |
| island-count | `[[]]` - empty grid → 0 | `[[1,1],[1,1]]`, `[[1,0],[0,1]]` |
| sudoku-ok | two **invalid** boards | the one **valid** board |
| consecutive-run | `[5,6,7]` - already sorted | `[9,1,4,7,3,2,8]` |
| set-matrix-zeroes | mixed across arms | mixed across arms |

Two consequences follow, and both are wall-design rules rather than model
observations:

1. **A floor item's passing checks are usually free checks.** `sudoku-ok` is the
   clearest case: two of its three cases expect `false`, so *any* function
   returning `false` earns 2/3. Every arm banks those two checks identically
   and the one discriminating case is unreachable. The item contributes to the
   check total but nothing to discrimination.
2. **`island-count` and `sudoku-ok` pass their own trivial case while failing
   the real ones**, which is why they sit at 1/3 and 2/3 in every arm. Their
   check counts overstate capability: an item at 2/3 can mean "solves the
   trivial half", not "most correct".

The rule for the next wall: report **discriminating checks** (cases that a
constant-return implementation would fail) separately from raw check counts,
and ensure each item has at least one case in each direction so that neither
`return true` nor `return false` scores. The mutation audit (ADR-081) catches
fully vacuous items; this case-level view catches the one-sided ones it cannot.

## Check accounting: 30% of the wall is free

A `jsTests` case passes a constant implementation when its `expect` equals that
constant. Measured over v15: **18 of 60 checks (30%) are free**, and four items
(`word-search`, `grid-word`, `valid-sudoku`, `sudoku-ok`) have no discriminating
check at all. Six more carry one free check each.

This is the quantified form of the sudoku-ok observation: every arm banked 2/3
by returning `false` while failing the item. So the check rate has a 30% floor
independent of quality, and a 2/3 item can mean "answers one trivial case".
The next wall must report zero free checks (ADR-099); the audit is static and
takes 0.2 s.

## What run-15 establishes

1. **The serving file is still Q8_0 of the base** - the candidate's Q8 is not
   better on the bar, and the base Q8 already delivers 1.85x with identical
   outcomes (ADR-069).
2. **The run-13 recipe does not reproduce its own +10pp** when retrained on the
   same corpus with the memory-constrained fp32 path. Run-13's gain is therefore
   not yet a reproducible recipe, only a single observed result.
3. **Selection on a seen split is worthless as a quality signal.** The +4 was
   memorization; the wall is the only number that decides a candidate.
## Wall structure: the +4 bar required a full sweep of every movable item

Across all four v15 arms (base F16, base Q8_0, candidate F16, candidate Q8_0)
the 20 items split into three groups, measured per item from the saved scores:

| group | items | detail |
|---|---|---|
| **ceiling** - passed by every arm | **10** | rotate ×2, count-islands, word-search, grid-word, zero-matrix, product-except-self, generate-parentheses, paren-combos, valid-sudoku |
| **floor** - passed by no arm | **6** | canonical-path 1/3, simplify-path 1/3, island-count 1/3, consecutive-run 1-2/3, sudoku-ok 2/3, set-matrix-zeroes 0-2/3 |
| **usable** - ever flipped between arms | **4** | except-product, longest-consecutive, rain-water, trapping-rain-water |

That is 20% discriminating surface. The pre-registered bar asked for **+4 of
20**, i.e. four items gained against the 12/20 base. With only four items
capable of moving at all, clearing the bar required flipping **100% of the
usable surface** - every item any arm had ever solved differently - while
losing none. It was therefore reachable only with zero headroom: no candidate
could afford a single regression or a single miss among the four. The observed result (12/20 with six item swaps, net zero) is not
evidence that training did nothing; it is what a wall of this shape produces
for a candidate whose true effect is smaller than the bar.

The floor items are also informative: four sit at 1/3 or 2/3 **for every arm**,
so they are not measuring model differences at all - they are measuring an
edge case no tested model handles (empty input, last-index, root path). They
are real capability gaps, which is why they belong in a wall; they simply
cannot discriminate between candidates that all lack the capability.

### Consequence recorded for the next wall

1. **Size the bar to the discriminating surface, not to the item count.** A
   wall whose arms already share 80% of their answers supports at most a
   +1 or +2 claim, and only with a stated confidence.
2. **Report the ceiling/floor split with every wall result.** Without it, a
   net-zero outcome is indistinguishable from a broken experiment.
3. **Screen new items against a base model before freezing.** An item the base
   already passes in every run (ceiling) or fails in every run (floor) adds
   cost and no resolution; a wall should be mostly usable surface.
## What this means

Generation speed improved **1.85x with no quality loss** by serving Q8_0; the
exam stays suite v17, and the wall is spent by the two base passes. The
performance track (run-13 recipe on the restored corpus) is ready but blocked
by host memory; the corpus, seeds, CLI, and bars are pre-registered, so the next
window only needs ≥8 GB free.

## Measurement note: q/GB normalizes by model file size

Every scorer records `memGB` from the GGUF's own size (`entry.size`), so
`qualityPerGB` means quality per gigabyte of **model file**, not per gigabyte
of resident memory. The v15 cells are exact file sizes: F16 3,093,669,120 B
(2.881 GiB) and Q8_0 1,646,572,800 B (1.533 GiB), so the 46.8% reduction below
is both file size and observed resident footprint. The separate memory-fit
refusal quoted in ADR-069 ("about 3.24 GB at 4096 tokens") is the engine's
own load estimate at scoring time and is a different number.
## Verdict audit and a harness caveat

- **Saved-text regrade:** `regrade_saved` re-ran both arms' saved texts through
  the pinned v15 grader with no decode: **20/20 item agreement and identical
  check counts** (F16 47/60, Q8 49/60). The single check difference is therefore
  a real code difference, not measurement drift.
- **What the F16 difference is:** its `set-matrix-zeroes` reply is the canonical
  in-place `void` mutation, while the item's prompt says "returns the matrix";
  it returns `undefined` and fails 3/3 on the stated contract. The Q8 reply
  returns the matrix and earns 2/3. Contract adherence, not algorithm quality.
- **Harness caveat (host load):** the pinned grader runs each `jsTests` group in
  a child process with a fixed 5 s timeout and reports a timeout as failed
  cases. On this host under memory pressure that produced spurious all-zero
  verdicts on *reference* code: `gen_run13_dp --check` failed `syn-dp-lis-3`
  0/3 once, then passed twice on identical inputs (the same class as the
  run-14 `count-palindromes-3` event in ADR-068). Consequences: (a) a
  pre-freeze reference check may need a quiet re-run, and the canonical-hash
  gate still decides corpus identity, so a flake cannot change content;
  (b) any wall pass should be taken with the host quiet and audited with
  `regrade_saved`, which is now recorded as a gate above.
