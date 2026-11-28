// Preflight for the pre-registered run-15 candidate arms (docs/run15-stage1-plan.md
// sections "Arms" 3-4). Every precondition that a failed run would otherwise
// discover hours in - memory headroom, the pinned corpus, the HF snapshot, the
// training stack, the merge tool, the GGUF converter, disk room and a clean
// one-shot tag namespace - is checked here, and the exact ordered command
// sequence is printed. Read-only: starts nothing, writes nothing.
//
// Exit 0 = ready to run; 1 = blocked by a named precondition; 2 = misuse.
// Usage: node scripts/preflight_arms.mjs [--tag <candidate-tag>] [--json]
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const PY = process.platform === "win32" ? "python" : "python3";

const ARGS = process.argv.slice(2);
const value = (name) => {
  const i = ARGS.indexOf(name);
  return i >= 0 ? ARGS[i + 1] : null;
};
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node scripts/preflight_arms.mjs [--tag <candidate-tag>] [--json]\n");
  process.exit(0);
}
const unknown = ARGS.find((a, i) => a !== "--json" && a !== "--tag" && ARGS[i - 1] !== "--tag");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/preflight_arms.mjs [--tag <candidate-tag>] [--json]\n`);
  process.exit(2);
}
const asJson = ARGS.includes("--json");
const TAG = value("--tag") ?? "run15a";

const MIN_FREE_GB = 8;      // fp32 loads ~4.6 GB of weights plus transients; run-13 peaked at 8.02
const MIN_DISK_GB = 8;      // checkpoint + merged fp32 model + two GGUFs
const CORPUS = "runs/corpus/run16.combined.json";
const REVISION = "2e1fd397ee46e1388853d2af2c993145b0f1098a";

const checks = [];
const check = (name, ok, detail, fix) => checks.push({ name, ok, detail, ...(ok ? {} : { fix }) });

// 1. Memory headroom, measured the same way the earlier deferrals were.
const totalGB = os.totalmem() / 1024 ** 3;
const freeGB = os.freemem() / 1024 ** 3;
check("memory", freeGB >= MIN_FREE_GB,
  `${freeGB.toFixed(1)} GB free of ${totalGB.toFixed(1)} GB (need >= ${MIN_FREE_GB})`,
  "close desktop applications, then re-run this preflight");

// 2. The pinned corpus, by its recorded canonical identity.
let corpusOk = false;
let corpusDetail = `${CORPUS} missing`;
try {
  const rows = JSON.parse(readFileSync(path.join(ROOT, CORPUS), "utf8"));
  const manifest = JSON.parse(readFileSync(path.join(ROOT, "data", "run16-corpus.manifest.json"), "utf8"));
  const { createHash } = await import("node:crypto");
  const canonical = createHash("sha256").update(JSON.stringify(rows.map((r) => [r.id, r.text]))).digest("hex");
  // Older corpora record the identity as combinedCanonicalSha256 over a combined
  // file; the run-16 corpus records it as sha256 over its own rows.
  const expected = manifest.combinedCanonicalSha256 ?? manifest.sha256;
  const expectedRows = manifest.combinedRows ?? manifest.rows;
  corpusOk = canonical === expected && rows.length === expectedRows;
  corpusDetail = `${rows.length} rows canonical ${canonical.slice(0, 8)} (manifest ${String(expected).slice(0, 8)})`;
} catch (error) {
  corpusDetail = `${CORPUS} unreadable (${error.code ?? error.message})`;
}
check("corpus", corpusOk, corpusDetail, "node train/gen_run16_corpus.mjs");

// 3. The pinned HF snapshot (offline training reads it, so it must be local).
const hub = path.join(os.homedir(), ".cache", "huggingface", "hub", "models--Qwen--Qwen2.5-Coder-1.5B-Instruct", "snapshots", REVISION);
const snapshotOk = existsSync(path.join(hub, "config.json"));
check("hf-snapshot", snapshotOk, snapshotOk ? REVISION.slice(0, 8) : `${REVISION.slice(0, 8)} not in the HF cache`,
  "python -c \"from huggingface_hub import snapshot_download; snapshot_download('Qwen/Qwen2.5-Coder-1.5B-Instruct', revision='2e1fd397ee46e1388853d2af2c993145b0f1098a')\"");

// 4. The training stack, imported rather than assumed.
const deps = spawnSync(PY, ["-c", "import torch, transformers, peft; print(torch.__version__)"], {
  encoding: "utf8", timeout: 180000, windowsHide: true,
});
check("training-stack", deps.status === 0, deps.status === 0 ? `torch ${deps.stdout.trim()}` : String(deps.stderr).trim().slice(0, 160),
  "install torch, transformers and peft (see README prerequisites)");

// 5. Merge tool and GGUF converter.
check("merge-tool", existsSync(path.join(ROOT, "train", "merge_adapter.py")), "train/merge_adapter.py",
  "restore train/merge_adapter.py");
const converter = path.join(os.homedir(), ".llama-bench", "convert_hf_to_gguf.py");
check("gguf-converter", existsSync(converter), converter, "clone llama.cpp and place convert_hf_to_gguf.py under ~/.llama-bench");

// 6. Disk room for the checkpoint, the merged model and two GGUFs.
let diskGB = null;
if (process.platform === "win32") {
  const drive = spawnSync("powershell", ["-NoProfile", "-Command",
    "(Get-PSDrive C).Free"], { encoding: "utf8", timeout: 30000, windowsHide: true });
  if (drive.status === 0) diskGB = Number(drive.stdout.trim()) / 1024 ** 3;
} else {
  const df = spawnSync("df", ["-Pk", ROOT], { encoding: "utf8", timeout: 30000 });
  if (df.status === 0) {
    const line = df.stdout.trim().split("\n").pop().split(/\s+/);
    diskGB = Number(line[3]) / 1024 ** 2;
  }
}
check("disk", diskGB === null || diskGB >= MIN_DISK_GB,
  diskGB === null ? "unmeasured" : `${diskGB.toFixed(1)} GB free (need >= ${MIN_DISK_GB})`,
  "free disk space on the drive holding this project");

// 7. One-shot namespace: a spent tag would be refused later, after training.
const taken = [
  `runs/score-v16-${TAG}.json`,
  `runs/v15-${TAG}.json`,
  `checkpoints/train-${TAG}`,
  `runs/train-${TAG}.json`,
].filter((rel) => existsSync(path.join(ROOT, rel)));
check("tag-namespace", taken.length === 0, taken.length ? `already used: ${taken.join(", ")}` : `tag \`${TAG}\` is unused`,
  "choose another --tag; a v16 holdout tag can be spent only once");

// 8. The wall itself must still verify, or a trained candidate could not be scored.
const wall = spawnSync(process.execPath, ["scripts/freeze_v16_code.mjs", "--check"], {
  cwd: ROOT, encoding: "utf8", timeout: 300000, windowsHide: true,
});
// 9. The selection split must not be the training data. Run-15 selected on
// train2 `code`, which is 100% corpus rows: +4 there, zero on the wall (ADR-088).
const selection = spawnSync(process.execPath, ["scripts/audit_selection_split.mjs", "--json"], {
  cwd: ROOT, encoding: "utf8", timeout: 120000, windowsHide: true,
});
let selectionDetail = "audit failed to run";
let selectionOk = false;
try {
  const summary = JSON.parse(selection.stdout);
  selectionOk = Boolean(summary.usable);
  const clean = summary.recommendedSelection;
  selectionDetail = selectionOk
    ? `select on ${clean.tasks.join("+")} (${clean.ids} IDs, 0% corpus)`
    : `every selection task is corpus-contaminated (${summary.totals.inCorpus}/${summary.totals.ids})`;
} catch {
  selectionDetail = String(selection.stderr ?? "").trim().slice(0, 120) || selectionDetail;
}
check("selection-split", selectionOk, selectionDetail,
  "choose a split whose IDs are not in the corpus; run node scripts/audit_selection_split.mjs to see per-task contamination");

check("v16-wall", wall.status === 0, wall.status === 0 ? "manifest and refs verify" : "freeze check failed",
  "restore data/v16-code.manifest.json and data/grader.pin16.json");

const ready = checks.every((entry) => entry.ok);
const blocked = checks.filter((entry) => !entry.ok);
const plan = [
  `cmd /c "set HF_HUB_OFFLINE=1&& python train/sft.py --train --corpus-file ${CORPUS} --allow-synthetic --epochs 1 --lr 1e-5 --micro 1 --maxlen 512 --model Qwen/Qwen2.5-Coder-1.5B-Instruct --revision ${REVISION} --seed 20261126 --run train-${TAG}a > runs/train-${TAG}a.log 2>&1"`,
  `cmd /c "set HF_HUB_OFFLINE=1&& python train/sft.py --train --corpus-file ${CORPUS} --allow-synthetic --epochs 1 --lr 1e-5 --micro 1 --maxlen 512 --model Qwen/Qwen2.5-Coder-1.5B-Instruct --revision ${REVISION} --seed 20261127 --run train-${TAG}b > runs/train-${TAG}b.log 2>&1"`,
  `python train/merge_adapter.py --checkpoint train-${TAG}<best> --out train-${TAG}<best>-merged --base Qwen/Qwen2.5-Coder-1.5B-Instruct --revision ${REVISION}   # writes checkpoints/<out>/`,
  `python "${converter}" checkpoints/train-${TAG}<best>-merged --outfile ~/.modelduck/models/${TAG}-F16.gguf --outtype f16`,
  `python "${converter}" checkpoints/train-${TAG}<best>-merged --outfile ~/.modelduck/models/${TAG}-Q8_0.gguf --outtype q8_0`,
  `node scripts/audit_selection_split.mjs   # must print a clean task set before any training`,
  `node eval/score_gguf_file.mjs --file ${TAG}-F16.gguf --split train2 --ids <clean comprehension+recall IDs> --context 4096 --tag ${TAG}-sel   # selection on NON-corpus IDs`,
  `cmd /c "set HOLDOUT_APPROVER=human&& node eval/score_v16.mjs --file ${TAG}-F16.gguf --tag ${TAG}-f16 --context 4096"`,
  `cmd /c "set HOLDOUT_APPROVER=human&& node eval/score_v16.mjs --file ${TAG}-Q8_0.gguf --tag ${TAG}-q8 --context 4096"`,
  `node eval/regrade_saved.mjs --tag ${TAG}-f16 --gens runs/gens/v16-${TAG}-f16.json --score runs/score-v16-${TAG}-f16.json --pin data/grader.pin16.json`,
  `node eval/regrade_saved.mjs --tag ${TAG}-q8 --gens runs/gens/v16-${TAG}-q8.json --score runs/score-v16-${TAG}-q8.json --pin data/grader.pin16.json`,
];

const summary = { tag: TAG, ready, minFreeGB: MIN_FREE_GB, freeGB: Number(freeGB.toFixed(1)), checks, blocked: blocked.map((entry) => entry.name), plan };

if (asJson) {
  process.stdout.write(`${JSON.stringify(summary, null, 2)}\n`);
} else {
  for (const entry of checks) {
    process.stdout.write(`${(entry.ok ? "ok  " : "BLOCK").padEnd(6)} ${entry.name.padEnd(16)} ${entry.detail}\n`);
    if (!entry.ok) process.stdout.write(`       fix: ${entry.fix}\n`);
  }
  process.stdout.write(`\n${ready ? "READY" : `BLOCKED by ${blocked.length} precondition(s)`} for tag ${TAG}\n`);
  if (ready) {
    process.stdout.write("\nRun in this order:\n");
    plan.forEach((line, i) => process.stdout.write(`${i + 1}. ${line}\n`));
  }
}
process.exit(ready ? 0 : 1);
