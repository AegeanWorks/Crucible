# Crucible run-11 — STAGE 4 CHECK (report only, no fixes)

Status: **PASS** on integrity; the performance result is a **clean negative**
and is recorded, not repaired.

| Gate | Result |
|---|---|
| `node scripts/run-tests.mjs` | **153/153 pass** (including 4 v11 wall tests) |
| `node scripts/verify_grader_pins.mjs` | pin7 15 files, pin8 15 files, all at `b50d3bc` |
| `node scripts/freeze_split_v2.mjs --check` | train 138, holdout 57, overlap 0 |
| `node train/freeze_corpus.mjs --check` | 76 rows, sha `c794136f…` |
| `node scripts/freeze_v11_code.mjs --check` | 20 items, refs `1618fbd2…`, items `4f21fff7…` |
| v11 regrade base | 16/20, agreement **20/20 (100%)** |
| v11 regrade run11b | 14/20, agreement **20/20 (100%)** |
| `runs/v11_audit.jsonl` | **2 lines** (base, run11b) |
| `python analysts/payload_audit.py --since 0` | 0 violations |
| ModelDuck pinned `npm test` | **576 pass, 1 skip, 0 fail** |
| ModelDuck pinned `npm run tune:gate` | exit **0**, all three 1.5B Q4 tasks flat |

No failures were fixed during checking. The v11 wall, the grader, and the
base/candidate texts were only read and regraded.

## Artifacts of record

- Base F16 `qwen2.5-coder-1.5b-instruct-F16.gguf`, 3,093,669,120 bytes,
  sha `2bdac53a…`.
- Candidate `train-run11b-F16.gguf` (selected), adapter `ad96ccb6…`.
- `data/v11-code.manifest.json`, `data/grader.pin11.json`,
  `data/probe-qwen15.manifest.json`.
- `runs/train-run11a.json`, `runs/train-run11b.json`, the three train2 scores,
  `runs/v11-base-v11.json`, `runs/v11-run11b-v11.json`.

v11 is spent and locked. The next cycle must change the method, not the
student or another 0.5B corpus.
