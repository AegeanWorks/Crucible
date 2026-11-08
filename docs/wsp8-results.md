# WSP8 results - the precise contract moves A, but misses the +15 bar

Status: **FAIL on the pre-registered bar; directional positive.** The precise
empty-value contract raises Test A by 9 items (12.5pp) with no Test B
regression. It is statistically significant by exact McNemar (p=0.0225) but
below the pre-registered +15 (20.8pp) effect size. The WSP6 vague instruction
was flat on new families and cost retention; this contract is better, but the
+15 claim is not met.

## Frozen tests

- Test A (target): 72 items over 12 new empty-edge families,
  `data/wsp8-a.manifest.json`.
- Test B (retention): 72 items over 12 new general families,
  `data/wsp8-b.manifest.json`.
- Pin: `data/wsp8.pin.json`, grader `crucible-grader-v7` at `b50d3bc`.
- All 144 references pass; ID, prompt, and family overlap with the suite,
  train2, corpus, v7, v8, and WSP5/5b/5c/6/7 is zero.

The candidate is a **precise empty-value contract**, not the WSP6 sentence:

> If the input is empty, return 0 for numeric results, an empty string for text
> results, null for a missing value, and an empty array for list results;
> otherwise implement the requested behavior exactly and keep the specified
> output format.

Weights are unchanged; the GGUF grows by 256 bytes (994,157,344 vs
994,157,088). Pre-registered bar: **Test A +15 (20.8pp) with no Test B
regression.**

## Result

| Arm | A target | B retention | Combined | Checks | q/sec | q/GB |
|---|---:|---:|---:|---:|---:|---:|
| Base F16 | 36/72 | 64/72 | 100/144 (69.4%) | 357/432 (82.6%) | 3.431 | 74.95 |
| Contract | **45/72** | **65/72** | **110/144 (76.4%)** | 371/432 (85.9%) | 6.791 | 82.51 |

- Test A: **+9 items (12.5pp)**, 11 gains and 2 losses. Exact McNemar
  p=0.0225; Wilson 95% base [38.7, 61.3], contract [51.0, 72.8] overlap.
- Test B: **+1 item**, 4 gains and 3 losses, p=1.0; Wilson base [79.6, 94.3],
  contract [81.3, 95.2] overlap.
- Combined: +10 items; Wilson base [61.5, 76.4], contract [68.8, 82.6].
- Checks: 357/432 -> 371/432 (+14).
- quality/GB +10.1%. The contract pass measured 11.25 tok/s vs 20.23 for the
  base, so q/sec and q/GB are environment-sensitive; not a claim.

## Family breakdown (Test A)

| Family | Base | Contract |
|---|---:|---:|
| first-character | 6/6 | 6/6 |
| last-word | 5/6 | 6/6 |
| second-word | 5/6 | 4/6 |
| **count-lines** | **0/6** | **6/6** |
| line-at | 0/6 | 0/6 |
| max-index | 5/6 | 6/6 |
| min-index | 6/6 | 6/6 |
| find-index | 5/6 | 5/6 |
| parse-int | 2/6 | 4/6 |
| first-line | 0/6 | 0/6 |
| last-line | 0/6 | 0/6 |
| nth-word | 2/6 | 2/6 |

The contract fixes `count-lines` completely (empty -> 0), improves
`parse-int` (empty/non-numeric -> 0) and `last-word`/`max-index`, and loses one
`second-word` and one `parse-int` item. It does **not** move `line-at`,
`first-line`, `last-line` or `nth-word`; those families fail in both arms for
reasons the contract does not address.

## Family breakdown (Test B)

| Family | Base | Contract |
|---|---:|---:|
| sum-multiples | 2/6 | 6/6 |
| count-uppercase | 6/6 | 6/6 |
| reverse-words | 3/6 | 3/6 |
| remove-spaces | 5/6 | 5/6 |
| capitalize-first | 6/6 | 6/6 |
| count-char | 6/6 | 6/6 |
| max-of-two | 6/6 | 6/6 |
| min-of-two | 6/6 | 3/6 |
| abs-value | 6/6 | 6/6 |
| sign-of | 6/6 | 6/6 |
| square-number | 6/6 | 6/6 |
| count-even | 6/6 | 6/6 |

`sum-multiples` gains 4 (the contract's zero/empty rule helps); `min-of-two`
loses 3, so the net is +1.

## Verdict

**FAIL the pre-registered +15 bar.** The observed A gain is +9 with a
statistically significant McNemar p=0.0225, so this is a real directional
improvement over the vague WSP6 instruction (which was flat on WSP7 and cost
6 retention items). It is not the pre-registered 20.8pp effect, and the
Wilson intervals overlap. Record a directional positive, not a win.

The larger pair did its job: it gave a lower base floor (A 50%) and enough
headroom to see the contract move 13 discordant items. The next lever should
target the four stubborn families (`line-at`, `first-line`, `last-line`,
`nth-word`) and avoid the `min-of-two` regression.

## Evidence files

- Scores: `runs/wsp8-base.json`, `runs/wsp8-contract.json`.
- Saved texts: `runs/gens/wsp8-base.json`, `runs/gens/wsp8-contract.json`.
- Regrades: `runs/regrade-wsp8-base.json`, `runs/regrade-wsp8-contract.json`
  (144/144 agreement both arms).
- Model manifest: `data/wsp8-contract.manifest.json`.
- Tests: `data/wsp8-a.manifest.json`, `data/wsp8-b.manifest.json`,
  `data/wsp8.pin.json`.
