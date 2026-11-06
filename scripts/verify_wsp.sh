#!/usr/bin/env bash
# WSP fast gates: freeze dry-run, tests, payload audit, detector unit check.
# Never touches sealed holdout contents or ModelDuck baselines.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/freeze_wsp_split.mjs --dry-run
node --test tests/wsp.test.mjs tests/wsp_verdict.test.mjs
python analysts/payload_audit.py --since 0
python eval/wsp_score.py --help >/dev/null
echo "[verify:wsp] pipeline green"
