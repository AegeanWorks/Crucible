# WSP7 results - the empty-guard effect does not transfer

Status: **FAIL.** The WSP6 template edit does not improve a fresh set of
edge-case families and it regresses retention. The WSP6 +6 stays scoped to
`longest-run`.

## Frozen tests

- Test A (target): 60 items over 10 **new** edge-case families,
  `data/wsp7-a.manifest.json`.
- Test B (retention): 60 items over 10 **new** general families,
  `data/wsp7-b.manifest.json`.
- Pin: `data/wsp7.pin.json`, grader `crucible-grader-v7` at `b50d3bc`.
- All 120 references pass; ID, prompt, and family overlap with the suite,
  train2, corpus, v7, v8, WSP5, WSP5b, WSP5c, and WSP6 is zero.
- Candidate: the same file-level template edit from WSP6, weights unchanged.

Pre-registered bar: **Test A +6 items (20pp) with no Test B regression.**

## Result

| Arm | A target | B retention | Combined | Checks | q/sec | q/GB |
|---|---:|---:|---:|---:|---:|---:|
| Base F16 | 44/60 | 50/60 | 94/120 (78.3%) | 320/360 (88.9%) | 1.803 | 84.56 |
| Template | 44/60 | **44/60** | 88/120 (73.3%) | 306/360 (85.0%) | 4.193 | 79.16 |

- Test A: **flat**, 4 gains and 4 losses, exact McNemar p=1.0; Wilson 95%
  [61.0, 82.9] for both arms.
- Test B: **regression**, 1 gain and 7 losses, exact McNemar p=0.070; Wilson
  base [72.0, 90.7], template [61.0, 82.9].
- Combined: -6 items; Wilson base [70.1, 84.8], template [64.8, 80.4].
- Checks: -14. quality/GB -6.4%; q/sec moved up but the base pass measured
  43.4 tok/s vs 17.5, so efficiency is environment-sensitive and not a claim.

## Family breakdown (Test A)

| Family | Base | Template |
|---|---:|---:|
| count-words | 2/6 | 0/6 |
| max-value | 6/6 | 6/6 |
| min-value | 6/6 | 6/6 |
| average | 6/6 | 6/6 |
| last-character | 0/6 | 0/6 |
| longest-word | 6/6 | 6/6 |
| median-number | 6/6 | 6/6 |
| range-value | 6/6 | 6/6 |
| nth-character | 4/6 | 2/6 |
| first-word | 2/6 | 6/6 |

The template fixes all four `first-word` failures but breaks two `count-words`
and two `nth-character` items, for a net zero. `last-character` fails all six
items in both arms, so the instruction did not add the missing empty guard for
that family.

## Family breakdown (Test B)

| Family | Base | Template |
|---|---:|---:|
| sum-digits | 6/6 | 4/6 |
| count-vowels | 6/6 | 6/6 |
| reverse-string | 6/6 | 6/6 |
| is-palindrome | 6/6 | 5/6 |
| factorial | 6/6 | 6/6 |
| fibonacci | 0/6 | 1/6 |
| gcd | 6/6 | 3/6 |
| power | 6/6 | 6/6 |
| remove-vowels | 6/6 | 6/6 |
| title-case | 2/6 | 1/6 |

`gcd` loses three passing items and `sum-digits` loses two; these are collateral
rewrites, not scorer noise.

## Verdict

**FAIL.** The empty-guard effect from WSP6 is family-specific: it does not
transfer to new edge-case families, and it costs retention. Combined with
`docs/wsp6-mechanism.md`, the picture is consistent: the instruction makes the
model rewrite code in an edge-case-aware style, which fixes some empty-input
bugs and introduces others.

The high base floor (A 73.3%) limits sensitivity above the floor, but the B
regression is direct and the A result is flat with symmetric churn. The template
edit is not a broad improvement and should not be adopted as one.

## Evidence files

- Scores: `runs/wsp7-base.json`, `runs/wsp7-template.json`.
- Saved texts: `runs/gens/wsp7-base.json`, `runs/gens/wsp7-template.json`.
- Regrades: `runs/regrade-wsp7-base.json`, `runs/regrade-wsp7-template.json`
  (120/120 agreement both arms).
- Model manifest: `data/wsp7-template.manifest.json`.
- Tests: `data/wsp7-a.manifest.json`, `data/wsp7-b.manifest.json`,
  `data/wsp7.pin.json`.
