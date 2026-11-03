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

## WSP track (weight-space programming, no gradients)

Goal: AI analyst finds repetition-loop units, direct column edit, locked holdout
judges against random-patch control. See `docs/wsp-stage1-plan.md` (plan),
`docs/wsp-stage2-verify.md` (verify + D1–D7 revisions).

1. Prereqs: same as above; HF `HuggingFaceTB/SmolLM2-135M-Instruct` rev
   `12fd25f7` cached, GGUF Q4 cached. Config: `configs/wsp.yaml`.
2. Freeze WSP split first: `node scripts/freeze_wsp_split.mjs` (probe manifest
   committed, sealed holdout + hash; overlap 0 or exit 1; re-freeze needs
   `WSP_ALLOW_REFREEZE=human`). Dry-run: `--dry-run`.
3. Reproducer: `node eval/wsp_gen_gguf.mjs --manifest data/wsp-probe.manifest.json --out runs/wsp/probe-base.json`
   then `python eval/wsp_score.py --gens runs/wsp/probe-base.json --probe data/wsp-probe.manifest.json`.
   Kill if probe loop <15% or >90%.
4. Analyst (probe only, never holdout): `python analysts/wsp_diff.py`,
   `python analysts/wsp_probe.py`, `python analysts/wsp_patch.py`. All three
   assert probe IDs and exit 2 on holdout IDs.
5. Edit (columns only, no gradients): `python eval/wsp_edit.py --cols … --layer … --value zero --tag edited`
   writes `runs/wsp/edited/<tag>/` (gitignored) + edit.json hash.
6. Scoring last, once: `HOLDOUT_APPROVER=human eval/wsp_score_holdout.sh <tag>`
   for tags base/edited/rand-999/rand-1000/rand-1001. Single scoring only.
7. Verify: `bash scripts/verify_wsp.sh`, `node --test tests/wsp.test.mjs`.

Rules: holdout locked before first edit; analysts never see holdout; equal-size
random control on every run; sanity drop ≤2pp or the win is damage.

## Tree

- `configs/` base/lora/budget/wsp pins (hashes, not weights)
- `data/` train/probe/teacher/wsp-probe manifests + holdout hashes (never raw holdout IDs)
- `.sealed/` holdout IDs, gitignored, outside commits
- `scripts/` freeze_split + freeze_wsp_split locks; verify.sh + verify_wsp.sh gates
- `analysts/` server.mjs train-only API (400 on bad JSON/IDs, 403 + audit on holdout); diff/probe/ablate/build_probe/probe_delta + wsp_diff/wsp_probe/wsp_patch; payload_audit.py
- `train/` build/extend/ref corpus + smoke (stdlib) + sft.py (torch-gated) + gen_hf.py
- `eval/` score_train (train-only by default; holdout needs HOLDOUT_APPROVER=human) + eval_gens; wsp_gen_gguf/wsp_edit/wsp_score + human-gated wsp_score_holdout.sh
- `tests/` server + wsp gates (`npm test`, `npm run verify:wsp`); `runs/` + `checkpoints/` local evidence (gitignored)
- npm: `freeze`/`freeze:wsp`, `test`, `verify`/`verify:wsp`, `smoke`, `audit:payload`, `baseline:train`

## Rules

Conventional commits, explicit staging, never force-push, push only on instruction.
Never commit weights, datasets, checkpoints, tokens, or holdout IDs — hashes and
manifests only. Training on holdout or repeated peeks invalidates the run.
