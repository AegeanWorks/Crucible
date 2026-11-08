# WSP6 results - template edit meets the 60-item bar, scoped to one family

Status: **PASS on the pre-registered bar; not statistically significant.** The
behavioral template edit gains the pre-registered +6 Test A items with no Test B
regression, but the entire net gain is one edge-case family (`longest-run`), and
every other Test A family nets zero.

## Frozen tests

- Test A (target): 60 skill-family items, `data/wsp6-a.manifest.json`.
- Test B (retention): 60 control/retention items, `data/wsp6-b.manifest.json`.
- Pin: `data/wsp6.pin.json`, grader `crucible-grader-v7` at `b50d3bc`.
- All 120 references pass; ID and prompt overlap with the suite, train2, corpus,
  v7, v8, WSP5, WSP5b, and WSP5c is zero.

The candidate is a file-level behavioral edit, not a weight edit: append
"Always handle empty inputs and edge cases explicitly." to the system message in
the Qwen chat template. Weights are unchanged and the GGUF grows by 32 bytes
(994,157,120 vs 994,157,088).

The pair has six variants per family. Variants 0-2 reuse the WSP5c case sets
with new entry names; variants 3-5 are new case sets. This is the same
case-level reuse convention WSP5c used against WSP5b, so the result is partially
correlated with WSP5c; the family-level conclusion below is identical across the
reused and new subsets.

The pre-registered bar was **Test A +6 items (20pp) with no Test B regression**.

## Result

| Arm | A target | B retention | Combined | Checks | Size | q/sec | q/GB |
|---|---:|---:|---:|---:|---:|---:|---:|
| Base F16 | 13/60 | 43/60 | 56/120 (46.7%) | 229/360 (63.6%) | 994 MB | 0.983 | 50.43 |
| Template | **19/60** | **43/60** | **62/120 (51.7%)** | 230/360 (63.9%) | 994 MB | 2.701 | 55.83 |

- Test A: **+6 items (20pp)**, 13 gains and 7 losses. Exact McNemar p=0.263;
  Wilson 95% base [13.1, 33.6], template [21.3, 44.2] overlap.
- Test B: item count unchanged at 43/60, 2 gains and 2 losses, p=1.0; Wilson
  [59.2, 81.5] identical.
- Combined: +6 items; Wilson base [38.0, 55.6], template [42.8, 60.4] overlap.
- Checks: 229/360 -> 230/360 (+1). Item-level flips mostly swap check credit.
- quality/GB +10.7%. This tracks the rate difference; the base pass measured an
  unusually high 47.5 tok/s median and the template pass 19.1 tok/s, so treat
  q/sec and q/GB as environment-sensitive, not a claim.

## Family breakdown (Test A)

| Family | Base | Template |
|---|---:|---:|
| common-suffix | 0/6 | 0/6 |
| common-prefix | 2/6 | 4/6 |
| encode-counts | 0/6 | 2/6 |
| decode-counts | 0/6 | 0/6 |
| initials | 4/6 | 2/6 |
| sentence-case | 1/6 | 0/6 |
| factor-sum | 1/6 | 2/6 |
| factor-list | 2/6 | 1/6 |
| factor-count | 3/6 | 2/6 |
| **longest-run** | **0/6** | **6/6** |

The net +6 is exactly `longest-run`: all six variants flip from fail to pass.
Every other family nets zero (7 gains against 7 losses). The three reused and
three new `longest-run` variants all flip, so the family effect is not an
artifact of the reused subset. The saved generations show why: every base
variant returns 1 for an empty string, and every template variant adds
`if (str.length === 0) return 0;`. See `docs/wsp6-mechanism.md`.

Test B is flat overall: `prime-index` 5/6 -> 6/6 and `mode` 5/6 -> 6/6, against
`binary` 6/6 -> 5/6 and `sorted-unique` 1/6 -> 0/6.

## Verdict

**PASS on the pre-registered rule**: the edit clears the +6 bar with no Test B
regression. **Do not claim a broad behavioral or coding gain.** The result is
narrow and visible: the template's empty/edge-case instruction fixes one family
whose items all include an empty-string case, and it is offset by seven losses
elsewhere. The exact McNemar test does not separate the +6 from noise.

This is the first non-weight edit to clear a pre-registered bar in the project.
A broad claim would need a new pair at roughly 150 items per test and a gain that
is not concentrated in a single family.

## Evidence files

- Scores: `runs/wsp6-base.json`, `runs/wsp6-template.json`.
- Saved texts: `runs/gens/wsp6-base.json`, `runs/gens/wsp6-template.json`.
- Regrades: `runs/regrade-wsp6-base.json`, `runs/regrade-wsp6-template.json`
  (120/120 agreement both arms).
- Model manifest: `data/wsp6-template.manifest.json`.
- Tests: `data/wsp6-a.manifest.json`, `data/wsp6-b.manifest.json`,
  `data/wsp6.pin.json`.
