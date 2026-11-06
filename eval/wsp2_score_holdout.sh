#!/usr/bin/env bash
# WSP mode-2 human-only holdout scoring: once per checkpoint tag. Repeated peeks are
# training by another name and invalidate the run. Requires WSP2_APPROVER=human.
# Usage: WSP2_APPROVER=human eval/wsp2_score_holdout.sh <tag>
# <tag>: base | edited | rand-7001 | rand-7002 | rand-7003 (gens at runs/wsp/wsp2-holdout-<tag>.json)
# Writes runs/wsp/wsp2-score-<tag>-holdout.json once; refuses to overwrite.
set -euo pipefail
cd "$(dirname "$0")/.."
if [ "${WSP2_APPROVER:-}" != "human" ]; then
  echo "Why: mode-2 holdout scoring needs a human approver."; echo "Fix: WSP2_APPROVER=human $0 <tag>"
  exit 2
fi
tag="${1:-}"
if [ -z "$tag" ]; then echo "Why: missing tag (base|edited|rand-7001|rand-7002|rand-7003)."; exit 2; fi
if [ ! -f ".sealed/wsp2-holdout.ids.json" ]; then echo "Why: sealed mode-2 holdout missing; freeze mode-2 first."; exit 2; fi
if [ ! -f "runs/wsp/wsp2-holdout-${tag}.json" ]; then echo "Why: gens runs/wsp/wsp2-holdout-${tag}.json missing."; exit 2; fi
if [ -f "runs/wsp/wsp2-score-${tag}-holdout.json" ]; then echo "Why: score runs/wsp/wsp2-score-${tag}-holdout.json exists; single scoring only."; exit 2; fi
python eval/wsp2_score_holdout.py --gens "runs/wsp/wsp2-holdout-${tag}.json" --out "runs/wsp/wsp2-score-${tag}-holdout.json"
echo "[wsp2] scored holdout tag=${tag} once"
