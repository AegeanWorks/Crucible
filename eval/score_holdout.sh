#!/usr/bin/env bash
# Human-only holdout scoring: once per checkpoint. Repeats are training by
# another name and invalidate the run. The API has no route that reaches here.
set -euo pipefail
if [ "${HOLDOUT_APPROVER:-}" != "human" ]; then
  echo "Why: holdout scoring needs a human approver."
  echo "Fix: HOLDOUT_APPROVER=human eval/score_holdout.sh <tag> <model>"
  exit 2
fi
TAG="${1:-}"
MODEL="${2:-}"
if [ -z "$TAG" ] || [ -z "$MODEL" ]; then
  echo "Usage: HOLDOUT_APPROVER=human eval/score_holdout.sh <tag> <model>"
  exit 2
fi
case "$TAG" in
  *[!A-Za-z0-9._-]*) echo "Why: tag must be a plain name. Fix: letters, digits, dot, dash, underscore."; exit 2 ;;
esac
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
GENS="runs/gens/${TAG}-holdout.json"
SCORE="runs/gens/${TAG}-holdout.score.json"
AUDIT="runs/holdout_audit.jsonl"
SUMMARY="runs/holdout-${TAG}.json"
if [ -e "$SUMMARY" ] || [ -e "$GENS" ] || [ -e "$SCORE" ]; then
  echo "Why: holdout already scored for tag ${TAG}; repeats invalidate the run."
  echo "Fix: use a new tag only for a genuinely new checkpoint."
  exit 1
fi
if [ -f "$AUDIT" ] && grep -E "\"tag\":[[:space:]]*\"${TAG}\"" "$AUDIT" >/dev/null 2>&1; then
  echo "Why: audit already records a holdout scoring for ${TAG}."
  echo "Fix: repeated holdout access invalidates the run; stop and report."
  exit 1
fi
echo "[holdout] ${TAG}: generating the sealed split once"
HOLDOUT_APPROVER=human python train/gen_hf.py --model "$MODEL" --split holdout --limit 999 --tag "${TAG}-holdout"
echo "[holdout] ${TAG}: scoring with the pinned suite"
node eval/eval_gens.mjs --tag "${TAG}-holdout"
python eval/holdout_summary.py "$TAG" "$MODEL"
