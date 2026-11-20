// Freeze the train/holdout split from ModelDuck's harness. No reimplementation:
// imports tuneRungs/taskSubsetHash/suiteSummary plus SUITE_VERSION,
// SYSTEM_PROMPT, PROMPTS and benchmarkTestHash, then writes the train manifest
// (committed), the sealed holdout IDs (gitignored) and the holdout hash (committed).
// Why: train on train only; decoding holdout early or training on it invalidates the run.
// Modes: --dry-run previews without writes; --check verifies committed files match
// the live harness without writes (exit 1 on drift); plain freeze refuses when a seal
// exists unless CRUCIBLE_ALLOW_REFREEZE=human.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "./duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = path.join(duckRoot(), "benchmarks");
const duckUrl = (f) => pathToFileURL(path.resolve(DUCK, f)).href;

const { tuneRungs, taskSubsetHash, suiteSummary } = await import(
  duckUrl("tasks.mjs")
);
const { PROMPTS, SUITE_VERSION, SYSTEM_PROMPT } = await import(duckUrl("suite.mjs"));
const { benchmarkTestHash } = await import(duckUrl("test-hash.mjs"));

const sha = (text) => createHash("sha256").update(text).digest("hex");
const trainSeedBase = 20261102;

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node scripts/freeze_split.mjs [--dry-run|--check]\n");
  process.exit(2);
}
const unknown = argv.find((a) => a.startsWith("--") && a !== "--dry-run" && a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/freeze_split.mjs [--dry-run|--check]\n`);
  process.exit(2);
}
const mode = argv.includes("--check") ? "check" : argv.includes("--dry-run") ? "dry-run" : "plain";

const rungs = tuneRungs();
const summary = suiteSummary();
const taskHash = taskSubsetHash();
const testHash = benchmarkTestHash({
  suiteVersion: SUITE_VERSION,
  phase: "model",
  prompts: PROMPTS,
  matrix: [],
  systemPrompt: SYSTEM_PROMPT,
});

const trainIds = Object.fromEntries(
  Object.keys(rungs.pool ?? {}).map((task) => [task, rungs.pool[task]]),
);
const holdoutIds = Object.fromEntries(
  Object.keys(rungs.holdout ?? {}).map((task) => [task, rungs.holdout[task]]),
);

// Overlap audit (IDEA-1563 source-grouped split): shared IDs between the train
// pool and holdout invalidate the freeze, checked GLOBALLY across source groups
// (a train ID from one task colliding with a holdout ID from another is just as
// fatal as a same-task collision), plus duplicate IDs inside the train pool.
const trainOwners = new Map();
for (const [task, ids] of Object.entries(trainIds)) {
  for (const id of ids ?? []) {
    if (!trainOwners.has(id)) trainOwners.set(id, []);
    trainOwners.get(id).push(task);
  }
}
const holdOwners = new Map();
for (const [task, ids] of Object.entries(holdoutIds)) {
  for (const id of ids ?? []) {
    if (!holdOwners.has(id)) holdOwners.set(id, []);
    holdOwners.get(id).push(task);
  }
}
const overlap = [...trainOwners.keys()].filter((id) => holdOwners.has(id));
if (overlap.length) {
  for (const id of overlap.slice(0, 20)) {
    process.stderr.write(`[freeze] OVERLAP: ${id} train[${trainOwners.get(id).join(",")}] holdout[${holdOwners.get(id).join(",")}]\n`);
  }
  if (overlap.length > 20) process.stderr.write(`[freeze] OVERLAP: ... and ${overlap.length - 20} more\n`);
  process.exit(1);
}
const dupTrain = [...trainOwners.entries()].filter(([, tasks]) => tasks.length > 1);
if (dupTrain.length) {
  for (const [id, tasks] of dupTrain.slice(0, 20)) {
    process.stderr.write(`[freeze] DUP-TRAIN: ${id} in groups [${tasks.join(",")}]\n`);
  }
  process.exit(1);
}

const trainManifest = {
  schema: 1,
  suiteVersion: SUITE_VERSION,
  taskHash,
  testHash,
  trainSeedBase,
  evalSeeds: [42, 7, 1234],
  tasks: summary.tasks.map((t) => ({ id: t.id, items: t.items, held: t.held, rungs: t.rungs })),
  trainIds,
  trainCounts: Object.fromEntries(Object.entries(trainIds).map(([k, v]) => [k, v.length])),
  holdoutCounts: Object.fromEntries(Object.entries(holdoutIds).map(([k, v]) => [k, v.length])),
};
const trainText = `${JSON.stringify(trainManifest, null, 2)}\n`;
const holdoutText = `${JSON.stringify({ schema: 1, suiteVersion: SUITE_VERSION, taskHash, testHash, holdoutIds }, null, 2)}\n`;

if (mode === "dry-run") {
  process.stdout.write(
    `[freeze] dry-run suite v${SUITE_VERSION} taskHash ${taskHash} testHash ${testHash}\n` +
      `[freeze] train ${Object.entries(trainManifest.trainCounts).map(([k, v]) => `${k}:${v}`).join(" ")} holdout ${Object.entries(trainManifest.holdoutCounts).map(([k, v]) => `${k}:${v}`).join(" ")}\n` +
      `[freeze] overlap 0 global (no writes)\n`,
  );
  process.exit(0);
}

if (mode === "check") {
  const problems = [];
  const normalize = (text) => (text ?? "").replace(/\r\n/g, "\n");
  const readOpt = async (p) => {
    try {
      return await readFile(p, "utf8");
    } catch {
      return null;
    }
  };
  const trainFile = await readOpt(path.join(ROOT, "data", "train.manifest.json"));
  const holdFile = await readOpt(path.join(ROOT, ".sealed", "holdout.ids.json"));
  const hashFile = await readOpt(path.join(ROOT, "data", "holdout.sha256"));
  if (normalize(trainFile) !== trainText) problems.push("data/train.manifest.json differs from live freeze");
  if (normalize(holdFile) !== holdoutText) problems.push(".sealed/holdout.ids.json differs from live freeze");
  if (normalize(hashFile) !== `${sha(holdoutText)}  holdout.ids.json\n`) problems.push("data/holdout.sha256 differs from sealed hash");
  if (problems.length) {
    for (const p of problems) process.stderr.write(`[freeze:check] DRIFT: ${p}\n`);
    process.stderr.write("Why: committed freeze does not match the live ModelDuck harness.\nFix: re-freeze once with CRUCIBLE_ALLOW_REFREEZE=human, or pin the harness.\n");
    process.exit(1);
  }
  process.stdout.write(`[freeze:check] ok suite v${SUITE_VERSION} overlap 0 sealed-roundtrip ok\n`);
  process.exit(0);
}

let sealedExists = false;
try {
  await readFile(path.join(ROOT, ".sealed", "holdout.ids.json"), "utf8");
  sealedExists = true;
} catch {
  sealedExists = false;
}
if (sealedExists && process.env.CRUCIBLE_ALLOW_REFREEZE !== "human") {
  process.stderr.write("Why: seal exists; plain re-freeze would rewrite the frozen wall.\nFix: `node scripts/freeze_split.mjs --check` to verify, or CRUCIBLE_ALLOW_REFREEZE=human to re-freeze.\n");
  process.exit(1);
}

await mkdir(path.join(ROOT, "data"), { recursive: true });
await mkdir(path.join(ROOT, ".sealed"), { recursive: true });
await writeFile(path.join(ROOT, "data", "train.manifest.json"), trainText, "utf8");
await writeFile(path.join(ROOT, ".sealed", "holdout.ids.json"), holdoutText, "utf8");
await writeFile(path.join(ROOT, "data", "holdout.sha256"), `${sha(holdoutText)}  holdout.ids.json\n`, "utf8");

let sealedOk = false;
try {
  const back = await readFile(path.join(ROOT, ".sealed", "holdout.ids.json"), "utf8");
  sealedOk = sha(back) === sha(holdoutText);
} catch {
  sealedOk = false;
}
process.stdout.write(
  `[freeze] suite v${SUITE_VERSION} taskHash ${taskHash} testHash ${testHash}\n` +
    `[freeze] train ${Object.entries(trainManifest.trainCounts).map(([k, v]) => `${k}:${v}`).join(" ")} holdout ${Object.entries(trainManifest.holdoutCounts).map(([k, v]) => `${k}:${v}`).join(" ")}\n` +
    `[freeze] overlap 0 global sealed-roundtrip ${sealedOk ? "ok" : "FAIL"}\n`,
);
if (!sealedOk) process.exit(1);
