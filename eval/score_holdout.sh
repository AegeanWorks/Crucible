#!/usr/bin/env bash
# Human-only holdout scoring: once per checkpoint. Repeated peeks are training
# by another name and invalidate the run. Requires HOLDOUT_APPROVER=human.
set -euo pipefail
if [ "${HOLDOUT_APPROVER:-}" != "human" ]; then
  echo "Why: holdout scoring needs a human approver."; echo "Fix: HOLDOUT_APPROVER=human $0 <checkpoint>"
  exit 2
fi
echo "holdout scoring for ${1:-<checkpoint>}: not yet run (no winning checkpoint this stage)."
echo "When run: score sealed IDs once via ModelDuck engine, write runs/score-<ckpt>-holdout.json, append audit."
