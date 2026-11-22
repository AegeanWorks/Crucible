# Human-only holdout scoring (Windows mirror of eval/score_holdout.sh).
param(
  [Parameter(Mandatory = $true)][string]$Tag,
  [Parameter(Mandatory = $true)][string]$Model
)
if ($env:HOLDOUT_APPROVER -ne "human") {
  Write-Output "Why: holdout scoring needs a human approver."
  Write-Output "Fix: `$env:HOLDOUT_APPROVER='human'; .\eval\score_holdout.ps1 -Tag <tag> -Model <model>"
  exit 2
}
if ($Tag -notmatch '^[A-Za-z0-9._-]+$') {
  Write-Output "Why: tag must be a plain name. Fix: letters, digits, dot, dash, underscore."
  exit 2
}
Set-Location (Join-Path $PSScriptRoot "..")
$gens = "runs/gens/$Tag-holdout.json"
$score = "runs/gens/$Tag-holdout.score.json"
$audit = "runs/holdout_audit.jsonl"
$summary = "runs/holdout-$Tag.json"
if ((Test-Path $summary) -or (Test-Path $gens) -or (Test-Path $score)) {
  Write-Output "Why: holdout already scored for tag $Tag; repeats invalidate the run."
  exit 1
}
if ((Test-Path $audit) -and (Select-String -Path $audit -Pattern ('"tag"\s*:\s*"' + $Tag + '"') -Quiet)) {
  Write-Output "Why: audit already records a holdout scoring for $Tag."
  exit 1
}
Write-Output "[holdout] ${Tag}: generating the sealed split once"
$env:HOLDOUT_APPROVER = "human"
python train/gen_hf.py --model $Model --split holdout --limit 999 --tag "$Tag-holdout"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Output "[holdout] ${Tag}: scoring with the pinned suite"
node eval/eval_gens.mjs --tag "$Tag-holdout"
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
python eval/holdout_summary.py $Tag $Model
exit $LASTEXITCODE
