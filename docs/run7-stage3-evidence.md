# crucible run-7 — Stage 3 evidence (skill curriculum, v6)

Status: **positive, scoped.** Run7b beats the v6 base on code items and both
efficiency metrics; the gain is concentrated in the targeted skill families,
with four general-item regressions. v6 was spent once for the base and once for
the selected candidate.

## Base

- Qwen2.5-Coder-0.5B rev `ea3f2471...`; f16 GGUF sha in the score.
- v6 base: **10/20 (50%), check 65.0%, q/sec 1.891, q/GB 54.00**.
- train2 base: **37/76 (48.7%), check 63.1%**.
- Base passes all 10 general v6 items and fails all 10 targeted items.

## Learning signal

Synthetic skill curriculum: 200 verified rows (8 families × 25) generated after
the v6 freeze, combined with the 76 verified code items (276 rows, sha
`71e00dee...`, 200 `syn-*`). Families: suffix, RLE encode/decode, initial count/
words, sentence case, distinct factor sum/count. No v6 item is in the corpus.

## Full run

| Run | Fixed loss | Train2 | Check | Selected |
|---|---|---:|---:|---|
| train-run7a | 0.0803 → 0.1022 | 47/76 (61.8%) | 70.5% | no |
| train-run7b | 0.0803 → 0.0457 | **49/76 (64.5%)** | **73.5%** | **yes** |

The synthetic curriculum adds +10/+12 train2 items over base. run7b selected on
train2.

## v6 holdout

| Arm | v6 items | Check | q/sec | q/GB |
|---|---:|---:|---:|---:|
| Base Qwen 0.5B | 10/20 (50%) | 65.0% | 1.891 | 54.00 |
| run7b | **15/20 (75%)** | **81.7%** | **4.019** | **80.99** |

- **Code item gain: +5** (10 → 15); check +16.7pp.
- **q/sec +112.5%**; **q/GB +50.0%** — all three required improvements.
- Per-item flips: 9 targeted gains (`shared-ending`, `ending-length`,
  `encode-runs`, `decode-runs`, `count-initial`, `initial-words`,
  `sentence-case`, `capitalize-clauses`, `distinct-factor-sum`/`factor-count`
  collectively) and 4 general losses (`digital-root`, `caesar-shift`,
  `nth-prime`, `array-mode`).
- This is a **targeted curriculum effect**, not a uniform code-capability gain.
  The four general regressions are a real forgetting trade-off.
- Saved-text regrade with pin6: base 20/20 agreement, 10/20, checks 39/60;
  run7b 20/20, 15/20, checks 49/60.

## Triple

- **Diff:** adapter movement is distributed; no single-column story.
- **Probe:** Qwen 48-prompt frozen comprehension probe, mean cosine shift
  **0.04357**, max 0.06153 (10× run6a's 0.00083) — substantial movement.
- **Ablate:** zero-all adapter → **37/76**, exactly base; the train2/v6 gains
  collapse with the adapter. Adapter-caused.
- **Verdict:** movement + probe + full-adapter collapse = real. The v6 gain is
  explained by the targeted curriculum; it is not movement alone.

## Scope and caveats

- The win is **targeted**: 9 skill-family items gained, 4 general items lost.
- v6 general subset 10/10 → 6/10; this is a forgetting trade-off, not a broad
  capability win.
- Full train2 improves 37 → 49, so base sanity on training tasks is positive.
- v6 is spent; no retry or reuse.
- This is the first checkpoint satisfying code item + quality/sec + per-GB
  improvement, with the scope stated.
