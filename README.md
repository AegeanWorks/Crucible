# crucible

Weight-tuning with AI analysts in the loop. **ModelDuck is the exam, crucible is the fire.**
Training happens here; the coding tests come from ModelDuck. This project never
grades its own homework.

## Cold start (read this first)

1. Prereqs: Node >= 20, Python >= 3.10. Training needs torch + transformers + peft + trl
   (see `requirements.txt`); inference/scoring uses the ModelDuck GGUF cache at
   `~/.modelduck/models` (SmolLM2-135M and Qwen2.5-Coder-1.5B already cached on this box).
2. Freeze the split before anything else: `node scripts/freeze_split.mjs`
   (imports ModelDuck `tasks.mjs`/`suite.mjs`; overlap 0 or it exits 1).
3. Analyst API is train-only: every `/evals/train` ID outside
   `data/train.manifest.json` is 403 + audit. No holdout route exists for agents;
   holdout scoring is `eval/score_holdout.sh` (human CLI, once per checkpoint).
4. Verify: `node --test tests/` then `python analysts/payload_audit.py --since 0`.
5. Full pipeline order: freeze → analyst API → baseline → smoke → full → holdout once.

## Tree

- `configs/` base/lora/budget pins (hashes, not weights)
- `data/` train manifest + holdout hash (never raw holdout IDs)
- `.sealed/` holdout IDs, gitignored, outside commits
- `scripts/freeze_split.mjs` harness-owned split lock
- `analysts/server.mjs` auth + train-only + budget caps; `diff/probe/ablate.py`; `payload_audit.py`
- `train/smoke.py` pipeline smoke (numpy, no torch); `train/sft.py` real LoRA (torch-gated)
- `eval/score_train.mjs` base/train scoring; `eval/score_holdout.sh` human-only single scoring
- `tests/` pipeline gates; `runs/` local evidence (gitignored)

## Rules

Conventional commits, explicit staging, never force-push, push only on instruction.
Never commit weights, datasets, checkpoints, tokens, or holdout IDs — hashes and
manifests only. Training on holdout or repeated peeks invalidates the run.
