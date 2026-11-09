# Crucible run-12 — STAGE 4 CHECK (report only, no fixes)

Status: **PASS** on integrity; the performance result is a **directional
positive** (net +1; +4 bar failed) and is recorded, not repaired.

| Gate | Result |
|---|---|
| `node scripts/run-tests.mjs` | **157/157 pass** (incl. 4 v12 wall tests) |
| `node scripts/verify_grader_pins.mjs` | pin7 15/15, pin8 15/15 at `b50d3bc` |
| `node scripts/freeze_split_v2.mjs --check` | train 138 / holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | 76 rows, sha `c794136f…` |
| `node scripts/freeze_v12_code.mjs --check` | 20 items, refs `9bae5f5d…`, items `61964c73…` |
| v12 regrade base | 13/20, agreement **20/20 (100%)** |
| v12 regrade run12b | 14/20, agreement **20/20 (100%)** |
| `runs/v12_audit.jsonl` | **2 lines** (base, run12b) |
| `python analysts/payload_audit.py --since 0` | 0 violations |
| ModelDuck pinned `npm test` | 576 pass, 1 skip, 0 fail |
| ModelDuck pinned `npm run tune:gate` | exit **0**, all three 1.5B Q4 tasks flat |

No failures were fixed during checking. The v12 wall, grader, and saved texts
were only read and regraded.

## Artifacts of record

- Base F16 `qwen2.5-coder-1.5b-instruct-F16.gguf`, 3,093,669,120 bytes,
  sha `2bdac53a…`.
- Candidate `train-run12b-F16.gguf`, adapter `ec390fdd…`.
- `data/v12-code.manifest.json`, `data/grader.pin12.json`.
- Local run files (gitignored): `runs/train-run12a/b.json`, the train2 scores,
  `runs/v12-base-v12.json`, `runs/v12-run12b-v12.json`, gens and audit.

v12 is spent and locked. The next cycle should push the same method axis on a
new v13 wall.
