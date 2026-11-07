#!/usr/bin/env bash
# WSP mode-4 human-only holdout scoring: once per checkpoint tag. Repeated peeks are
# training by another name and invalidate the run. Requires WSP4_APPROVER=human.
# Usage: WSP4_APPROVER=human eval/wsp4_score_holdout.sh <tag>
# <tag>: base | edited | rand-9001 | rand-9002 | rand-9003 (gens at runs/wsp/wsp4-holdout-<tag>.json)
# Writes runs/wsp/wsp4-score-<tag>-holdout.json once; refuses to overwrite.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${WSP4_APPROVER:-}" != "human" ]; then
  echo "Why: mode-4 holdout scoring needs a human approver."; echo "Fix: WSP4_APPROVER=human $0 <tag>"
  exit 2
fi
tag="${1:-}"
if [ -z "$tag" ]; then echo "Why: missing tag (base|edited|rand-9001|rand-9002|rand-9003)."; exit 2; fi
if [ ! -f ".sealed/wsp4-holdout.ids.json" ]; then echo "Why: sealed mode-4 holdout missing; freeze mode-4 first."; exit 2; fi
if [ ! -f "runs/wsp/wsp4-holdout-${tag}.json" ]; then echo "Why: gens runs/wsp/wsp4-holdout-${tag}.json missing."; exit 2; fi
if [ -f "runs/wsp/wsp4-score-${tag}-holdout.json" ]; then echo "Why: score runs/wsp/wsp4-score-${tag}-holdout.json exists; single scoring only."; exit 2; fi
python eval/wsp4_score_holdout.py --gens "runs/wsp/wsp4-holdout-${tag}.json" --out "runs/wsp/wsp4-score-${tag}-holdout.json"
echo "[wsp4] scored holdout tag=${tag} once"
