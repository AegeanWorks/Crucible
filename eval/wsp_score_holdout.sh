#!/usr/bin/env bash
# WSP human-only holdout scoring: once per checkpoint tag. Repeated peeks are
# training by another name and invalidate the run. Requires HOLDOUT_APPROVER=human.
# Usage: HOLDOUT_APPROVER=human eval/wsp_score_holdout.sh <tag>
# <tag>: base | edited | rand-999 | rand-1000 | rand-1001 (gens at runs/wsp/holdout-<tag>.json)
# Writes runs/wsp/score-<tag>-holdout.json once; refuses to overwrite.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${HOLDOUT_APPROVER:-}" != "human" ]; then
  echo "Why: holdout scoring needs a human approver."; echo "Fix: HOLDOUT_APPROVER=human $0 <tag>"
  exit 2
fi
tag="${1:-}"
if [ -z "$tag" ]; then echo "Why: missing tag (base|edited|rand-999|rand-1000|rand-1001)."; exit 2; fi
if [ ! -f ".sealed/wsp-holdout.ids.json" ]; then echo "Why: sealed holdout missing; freeze first."; exit 2; fi
if [ ! -f "runs/wsp/holdout-${tag}.json" ]; then echo "Why: gens runs/wsp/holdout-${tag}.json missing."; exit 2; fi
if [ -f "runs/wsp/score-${tag}-holdout.json" ]; then echo "Why: score-runs/wsp/score-${tag}-holdout.json exists; single scoring only."; exit 2; fi
python eval/wsp_score_holdout.py --gens "runs/wsp/holdout-${tag}.json" --out "runs/wsp/score-${tag}-holdout.json"
echo "[wsp] scored holdout tag=${tag} once"
