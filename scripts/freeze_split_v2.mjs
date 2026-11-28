// Freeze the v2 split. The v1 holdout is burned (ADR-044) and is never reused.
// The v2 holdout is drawn only from v1-train IDs that are neither in the 76-item
// training corpus nor in the v1 holdout. Deterministic selection by SHA-256.
// Usage: node scripts/freeze_split_v2.mjs [--dry-run|--check]
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "./duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = path.join(duckRoot(), "benchmarks");
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (s) => (s ?? "").toLowerCase().replace(/\s+/g, " ").trim();

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node scripts/freeze_split_v2.mjs [--dry-run|--check]\n");
  process.exit(2);
}
const unknown = argv.find((a) => a !== "--dry-run" && a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/freeze_split_v2.mjs [--dry-run|--check]\n`);
  process.exit(2);
}
const mode = argv.includes("--check") ? "check" : argv.includes("--dry-run") ? "dry-run" : "plain";

const trainPath = path.join(ROOT, "data", "train.manifest.json");
const oldSealPath = path.join(ROOT, ".sealed", "holdout.ids.json");
const corpusPath = path.join(ROOT, "data", "corpus.manifest.json");
const train2Path = path.join(ROOT, "data", "train2.manifest.json");
const hold2Path = path.join(ROOT, ".sealed", "holdout2.ids.json");
const hash2Path = path.join(ROOT, "data", "holdout2.sha256");
const split2Path = path.join(ROOT, "data", "split2.manifest.json");

const train = JSON.parse(await readFile(trainPath, "utf8"));
const oldSeal = JSON.parse(await readFile(oldSealPath, "utf8"));
const corpus = JSON.parse(await readFile(corpusPath, "utf8"));
const suite = await import(duck("suite.mjs"));
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));
const corpusIds = new Set(corpus.ids);
const oldHoldIds = new Set(Object.values(oldSeal.holdoutIds ?? {}).flat());

const TARGETS = { code: 25, comprehension: 16, recall: 16 };
const candidates = {};
for (const [task, ids] of Object.entries(train.trainIds ?? {})) {
  candidates[task] = ids.filter((id) => !corpusIds.has(id) && !oldHoldIds.has(id));
}
const holdoutIds = {};
for (const [task, target] of Object.entries(TARGETS)) {
  const pool = [...candidates[task]].sort((a, b) =>
    sha(`crucible-split-v2:${a}`) < sha(`crucible-split-v2:${b}`) ? -1 : 1);
  if (pool.length < target) {
    process.stderr.write(`Why: not enough clean ${task} IDs (${pool.length} < ${target}).\n`);
    process.exit(1);
  }
  holdoutIds[task] = pool.slice(0, target);
}
const allHold = new Set(Object.values(holdoutIds).flat());
const trainIds = Object.fromEntries(Object.entries(train.trainIds ?? {}).map(([task, ids]) => [
  task, ids.filter((id) => !allHold.has(id)),
]));
if (Object.values(holdoutIds).flat().some((id) => oldHoldIds.has(id))) {
  process.stderr.write("Why: v2 holdout intersects the burned v1 holdout.\n");
  process.exit(1);
}
const trainAll = new Set(Object.values(trainIds).flat());
const holdAll = Object.values(holdoutIds).flat();
if (holdAll.some((id) => trainAll.has(id))) {
  process.stderr.write("Why: v2 holdout intersects v2 train.\n");
  process.exit(1);
}
const oldTrainAll = new Set(Object.values(train.trainIds ?? {}).flat());
if (holdAll.some((id) => !oldTrainAll.has(id))) {
  process.stderr.write("Why: v2 holdout contains an ID outside the v1 train pool.\n");
  process.exit(1);
}
if ([...corpusIds].some((id) => holdAll.some((h) => h === id))) {
  process.stderr.write("Why: v2 holdout contains a trained corpus ID.\n");
  process.exit(1);
}
const trainPrompts = new Set([...trainAll].map((id) => norm(byId.get(id)?.prompt)));
for (const id of holdAll) {
  const prompt = norm(byId.get(id)?.prompt);
  if (!prompt) {
    process.stderr.write(`Why: v2 holdout ID ${id} has no suite prompt.\n`);
    process.exit(1);
  }
  if (trainPrompts.has(prompt)) {
    process.stderr.write(`Why: prompt-text overlap between v2 holdout ${id} and v2 train.\n`);
    process.exit(1);
  }
}

const oldSealText = await readFile(oldSealPath, "utf8");
const corpusText = await readFile(corpusPath, "utf8");
const trainText = await readFile(trainPath, "utf8");
const splitVersion = "crucible-split-v2";
const trainSeedBase = 20261108;
const manifest = {
  schema: 2,
  splitVersion,
  suiteVersion: train.suiteVersion,
  taskHash: train.taskHash,
  testHash: train.testHash,
  trainSeedBase,
  evalSeeds: [42, 7, 1234],
  tasks: train.tasks,
  trainIds,
  trainCounts: Object.fromEntries(Object.entries(trainIds).map(([k, v]) => [k, v.length])),
  holdoutCounts: Object.fromEntries(Object.entries(holdoutIds).map(([k, v]) => [k, v.length])),
  corpusCount: corpusIds.size,
  corpusSha256: corpus.sha256,
  retiredHoldoutSha256: sha(oldSealText),
  selection: "v1 train minus corpus minus v1 holdout; SHA-256(prefix:id) ascending; targets 25/16/16",
  derivedFrom: { trainManifestSha256: sha(trainText), corpusManifestSha256: sha(corpusText) },
};
const holdoutDoc = {
  schema: 2,
  splitVersion,
  suiteVersion: train.suiteVersion,
  taskHash: train.taskHash,
  testHash: train.testHash,
  holdoutIds,
  corpusSha256: corpus.sha256,
  retiredHoldoutSha256: sha(oldSealText),
};
const train2Text = `${JSON.stringify(manifest, null, 2)}\n`;
const hold2Text = `${JSON.stringify(holdoutDoc, null, 2)}\n`;
const split2 = {
  schema: 1,
  splitVersion,
  trainManifestSha256: sha(train2Text),
  holdoutSha256: sha(hold2Text),
  corpusSha256: corpus.sha256,
  retiredHoldoutSha256: sha(oldSealText),
  counts: { train: trainAll.size, holdout: holdAll.length, ...Object.fromEntries(Object.entries(holdoutIds).map(([k, v]) => [`holdout_${k}`, v.length])) },
  selection: manifest.selection,
  trainSeedBase,
};
const split2Text = `${JSON.stringify(split2, null, 2)}\n`;

if (mode === "dry-run") {
  process.stdout.write(`[freeze2] dry-run train ${JSON.stringify(manifest.trainCounts)} holdout ${JSON.stringify(manifest.holdoutCounts)}\n`);
  process.stdout.write("[freeze2] overlap 0, burned-v1 excluded, no writes\n");
  process.exit(0);
}
if (mode === "check") {
  const read = async (p) => {
    try { return await readFile(p, "utf8"); } catch { return null; }
  };
  const problems = [];
  if ((await read(train2Path)) !== train2Text) problems.push("data/train2.manifest.json differs from live derivation");
  if ((await read(hold2Path)) !== hold2Text) problems.push(".sealed/holdout2.ids.json differs from live derivation");
  if ((await read(hash2Path)) !== `${sha(hold2Text)}  holdout2.ids.json\n`) problems.push("data/holdout2.sha256 differs from sealed hash");
  if ((await read(split2Path)) !== split2Text) problems.push("data/split2.manifest.json differs from live derivation");
  if (problems.length) {
    for (const p of problems) process.stderr.write(`[freeze2:check] DRIFT: ${p}\n`);
    process.exit(1);
  }
  process.stdout.write(`[freeze2:check] ok ${splitVersion} train ${trainAll.size} holdout ${holdAll.length} overlap 0 burned-v1 excluded\n`);
  process.exit(0);
}

try {
  await readFile(hold2Path);
  if (process.env.CRUCIBLE_ALLOW_REFREEZE2 !== "human") {
    process.stderr.write("Why: v2 seal exists; re-freeze would rewrite the frozen wall.\nFix: node scripts/freeze_split_v2.mjs --check, or CRUCIBLE_ALLOW_REFREEZE2=human to re-freeze.\n");
    process.exit(1);
  }
} catch {}
await mkdir(path.dirname(hold2Path), { recursive: true });
await writeFile(train2Path, train2Text, "utf8");
await writeFile(hold2Path, hold2Text, "utf8");
await writeFile(hash2Path, `${sha(hold2Text)}  holdout2.ids.json\n`, "utf8");
await writeFile(split2Path, split2Text, "utf8");
process.stdout.write(`[freeze2] ${splitVersion} train ${trainAll.size} holdout ${holdAll.length} `
  + `(${Object.entries(holdoutIds).map(([k, v]) => `${k}:${v.length}`).join(" ")}) `
  + `burned-v1 excluded sha ${sha(hold2Text).slice(0, 16)}\n`);
