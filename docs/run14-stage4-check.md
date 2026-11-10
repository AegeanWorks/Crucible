# Crucible run-14 — STAGE 4 CHECK (report only, no fixes)

Status: **PASS** on integrity; the performance result is a **clean negative**
(net -4; all guards fail) and is recorded, not repaired.

| Gate | Result |
|---|---|
| `node scripts/run-tests.mjs` | **165/165 pass** (incl. 4 v14 wall tests) |
| `node scripts/verify_grader_pins.mjs` | pin7 15/15, pin8 15/15 at `b50d3bc` |
| `node scripts/freeze_split_v2.mjs --check` | train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | 76 rows, sha `c794136f…` |
| `node train/gen_run13_dp.mjs --check` | 80 rows / 476 combined, sha `1ddc1603…` |
| `node train/gen_run14_dp2.mjs --check` | 80 rows / 556 combined, sha `97a706de…` |
| `node scripts/freeze_v14_code.mjs --check` | 20 items, refs `3ffc5fba…`, items `05bb2d63…` |
| v14 regrade base | 7/20, agreement **20/20 (100%)** |
| v14 regrade run14b | 3/20, agreement **20/20 (100%)** |
| `runs/v14_audit.jsonl` | **2 lines** (base, run14b) |
| `python analysts/payload_audit.py --since 0` | 0 violations |
| ModelDuck pinned `npm test` | 576 pass, 1 skip, 0 fail |
| ModelDuck pinned `npm run tune:gate` | exit **0**, all three 1.5B Q4 tasks flat |

No failures were fixed during checking. The v14 wall, corpus, grader, and
saved texts were only read and regraded. Disk pressure was handled by pruning
spent run-13 candidate GGUFs, never by changing results.

## Artifacts of record

- Base F16 `qwen2.5-coder-1.5b-instruct-F16.gguf`, sha `2bdac53a…`.
- Candidate `train-run14b-F16.gguf`, adapter `6f418efd…`.
- `data/v14-code.manifest.json`, `data/grader.pin14.json`,
  `data/run14-corpus.manifest.json`.
- Local run files (gitignored): train reports, train2 scores,
  `runs/v14-base-v14.json`, `runs/v14-run14b-v14.json`, gens and audit.

v14 is spent and locked. The run-13 476-row corpus remains the best
configuration. The next cycle should target q/s on that corpus or change the
corpus composition, not widen it.
