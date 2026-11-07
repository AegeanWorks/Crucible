#!/usr/bin/env bash
# WSP mode-4 fast gates: freeze dry-run + check (no writes), tests, payload audit.
# Never touches sealed holdout contents or prior-mode artifacts.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/freeze_wsp4_split.mjs --dry-run
node scripts/freeze_wsp4_split.mjs --check
node --test tests/wsp4.test.mjs
python analysts/payload_audit.py --since 0
echo "[verify:wsp4] pipeline green"
