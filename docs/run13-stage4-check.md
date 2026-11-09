# Crucible run-13 — STAGE 4 CHECK (report only, no fixes)

Status: **PASS** on integrity; the performance result is a **second directional
positive** (net +1, +10pp checks; +4 bar failed) and is recorded, not repaired.

| Gate | Result |
|---|---|
| `node scripts/run-tests.mjs` | **161/161 pass** (incl. 4 v13 wall tests) |
| `node scripts/verify_grader_pins.mjs` | pin7 15/15, pin8 15/15 at `b50d3bc` |
| `node scripts/freeze_split_v2.mjs --check` | train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | 76 rows, sha `c794136f…` |
| `node train/gen_run13_dp.mjs --check` | 80 rows / 476 combined, sha `1ddc1603…` |
| `node scripts/freeze_v13_code.mjs --check` | 20 items, refs `0c0fa1d6…`, items `942a2f1d…` |
| v13 regrade base | 13/20, agreement **20/20 (100%)** |
| v13 regrade run13b | 14/20, agreement **20/20 (100%)** |
| `runs/v13_audit.jsonl` | **2 lines** (base, run13b) |
| `python analysts/payload_audit.py --since 0` | 0 violations |
| ModelDuck pinned `npm test` | 576 pass, 1 skip, 0 fail |
| ModelDuck pinned `npm run tune:gate` | exit **0**, all three 1.5B Q4 tasks flat |

No failures were fixed during checking. The v13 wall, corpus, grader, and
saved texts were only read and regraded. Disk pressure during conversion was
handled by pruning recreatable/spent artifacts, not by changing results.

## Artifacts of record

- Base F16 `qwen2.5-coder-1.5b-instruct-F16.gguf`, sha `2bdac53a…`.
- Candidate `train-run13b-F16.gguf`, 3,093,669,024 bytes, adapter `b92f74cd…`.
- `data/v13-code.manifest.json`, `data/grader.pin13.json`,
  `data/run13-corpus.manifest.json`.
- Local run files (gitignored): the train reports, train2 scores,
  `runs/v13-base-v13.json`, `runs/v13-run13b-v13.json`, gens and audit.

v13 is spent and locked. The next cycle should extend the targeted corpus to
the regressed families and address q/s.
