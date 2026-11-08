#Requires -Version 5.1
# Crucible verify (Windows PowerShell): mirrors scripts/verify.sh without Bash.
# The /dev/null diff line from verify.sh is intentionally absent here: it is a
# no-op (`|| true`) and /dev/null does not exist on Windows.
$ErrorActionPreference = "Stop"
Set-Location (Join-Path $PSScriptRoot "..")
node scripts/freeze_split.mjs --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/freeze_split_v2.mjs --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/freeze_v3_code.mjs --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/freeze_v4_code.mjs --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/freeze_v5_code.mjs --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/freeze_v6_code.mjs --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node train/freeze_corpus.mjs --check
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
node scripts/run-tests.mjs
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
python analysts/payload_audit.py --since 0
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
python train/smoke.py --steps 10 --seed 20261102
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
Write-Output "[verify] crucible pipeline green"
