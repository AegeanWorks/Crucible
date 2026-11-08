#!/usr/bin/env bash
# Crucible verify: fast pipeline gates. The examiner (ModelDuck npm test /
# tune:gate) runs in Stage 4; this script never touches ModelDuck baselines.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/freeze_split.mjs --check
node scripts/freeze_split_v2.mjs --check
node scripts/freeze_v3_code.mjs --check
node scripts/freeze_v4_code.mjs --check
node scripts/freeze_v5_code.mjs --check
node scripts/freeze_v6_code.mjs --check
node train/freeze_corpus.mjs --check
node scripts/run-tests.mjs
python analysts/payload_audit.py --since 0
python train/smoke.py --steps 10 --seed 20261102
python analysts/diff.py /dev/null /dev/null >/dev/null || true
echo "[verify] crucible pipeline green"
