#!/usr/bin/env bash
# WSP mode-2 fast gates: freeze check (no writes), tests, payload audit, scorer help.
# Never touches sealed holdout contents or mode-1 artifacts.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/freeze_wsp2_split.mjs --check
node --test tests/wsp2.test.mjs
python analysts/payload_audit.py --since 0
python eval/wsp2_score.py --help >/dev/null
echo "[verify:wsp2] pipeline green"
