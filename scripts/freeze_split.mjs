// Freeze the train/holdout split from ModelDuck's harness. No reimplementation:
// imports tuneRungs/taskHoldout/taskSubsetHash/suiteSummary plus SUITE_VERSION,
// PROMPTS and benchmarkTestHash, then writes the train manifest (committed),
// the sealed holdout IDs (gitignored) and the holdout hash (committed).
// Why: train on train only; decoding holdout early or training on it invalidates the run.
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = path.resolve(ROOT, "..", "modelduck", "benchmarks");
const duckUrl = (f) => pathToFileURL(path.resolve(DUCK, f)).href;

const { tuneRungs, taskHoldout, taskSubsetHash, suiteSummary } = await import(
  duckUrl("tasks.mjs")
);
const { PROMPTS, SUITE_VERSION } = await import(duckUrl("suite.mjs"));
const { benchmarkTestHash } = await import(duckUrl("test-hash.mjs"));

const sha = (text) => createHash("sha256").update(text).digest("hex");
const trainSeedBase = 20261102;

const rungs = tuneRungs();
const summary = suiteSummary();
const taskHash = taskSubsetHash();
const testHash = benchmarkTestHash({
  suiteVersion: SUITE_VERSION,
  phase: "model",
  prompts: PROMPTS,
  matrix: [],
  systemPrompt: "freeze",
});

const trainIds = Object.fromEntries(
  Object.keys(rungs.pool ?? {}).map((task) => [task, rungs.pool[task]]),
);
const holdoutIds = Object.fromEntries(
  Object.keys(rungs.holdout ?? {}).map((task) => [task, rungs.holdout[task]]),
);

// Overlap audit: shared IDs between train pool and holdout invalidate the freeze.
const overlap = Object.keys(trainIds).flatMap((task) =>
  trainIds[task].filter((id) => (holdoutIds[task] ?? []).includes(id)),
);
if (overlap.length) {
  process.stderr.write(`[freeze] OVERLAP: ${overlap.join(", ")}\n`);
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
const holdoutText = `${JSON.stringify({ schema: 1, suiteVersion: SUITE_VERSION, taskHash, holdoutIds }, null, 2)}\n`;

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
    `[freeze] overlap 0 sealed-roundtrip ${sealedOk ? "ok" : "FAIL"}\n`,
);
if (!sealedOk) process.exit(1);
