// Freeze the v16 out-of-family code holdout for the run-16 capability cycle.
// Every reference must pass the suite's own evaluateResponse before the
// manifest/pin is written. No item may share an ID or prompt with suite v17,
// train2, the run-13 corpus, v3-v14, or WSP5-8.
// Usage: node scripts/freeze_v16_code.mjs [--dry-run|--check]
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { V15_CODE_ITEMS } from "../eval/v15-code-items.mjs";
import { V16_CODE_ITEMS } from "../eval/v16-code-items.mjs";
import { V3_CODE_ITEMS } from "../eval/v3-code-items.mjs";
import { V4_CODE_ITEMS } from "../eval/v4-code-items.mjs";
import { V5_CODE_ITEMS } from "../eval/v5-code-items.mjs";
import { V6_CODE_ITEMS } from "../eval/v6-code-items.mjs";
import { V7_CODE_ITEMS } from "../eval/v7-code-items.mjs";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";
import { V9_CODE_ITEMS } from "../eval/v9-code-items.mjs";
import { V10_CODE_ITEMS } from "../eval/v10-code-items.mjs";
import { V11_CODE_ITEMS } from "../eval/v11-code-items.mjs";
import { V12_CODE_ITEMS } from "../eval/v12-code-items.mjs";
import { V13_CODE_ITEMS } from "../eval/v13-code-items.mjs";
import { V14_CODE_ITEMS } from "../eval/v14-code-items.mjs";
import { WSP5_A_ITEMS, WSP5_B_ITEMS } from "../eval/wsp5-items.mjs";
import { WSP5B_A_ITEMS, WSP5B_B_ITEMS } from "../eval/wsp5b-items.mjs";
import { WSP5C_A_ITEMS, WSP5C_B_ITEMS } from "../eval/wsp5c-items.mjs";
import { WSP6_A_ITEMS, WSP6_B_ITEMS } from "../eval/wsp6-items.mjs";
import { WSP7_A_ITEMS, WSP7_B_ITEMS } from "../eval/wsp7-items.mjs";
import { WSP8_A_ITEMS, WSP8_B_ITEMS } from "../eval/wsp8-items.mjs";

import { duckRoot } from "./duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (text) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node scripts/freeze_v16_code.mjs [--dry-run|--check]\n");
  process.exit(0);
}
const unknown = argv.find((a) => a !== "--dry-run" && a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/freeze_v16_code.mjs [--dry-run|--check]\n`);
  process.exit(2);
}
const mode = argv.includes("--check") ? "check" : argv.includes("--dry-run") ? "dry-run" : "plain";

const suite = await import(duck("benchmarks/suite.mjs"));
const suiteIds = new Set(suite.PROMPTS.map((p) => p.id));
const suiteById = new Map(suite.PROMPTS.map((p) => [p.id, p]));
const suitePrompts = new Set(suite.PROMPTS.map((p) => norm(p.prompt)));
const train = JSON.parse(await readFile(path.join(ROOT, "data", "train2.manifest.json"), "utf8"));
const trainIds = new Set(Object.values(train.trainIds).flat());
const trainPrompts = new Set([...trainIds].map((id) => norm(suiteById.get(id)?.prompt)).filter(Boolean));
const corpus = JSON.parse(await readFile(path.join(ROOT, "data", "corpus.manifest.json"), "utf8"));
const corpusIds = new Set(corpus.ids);
const corpusRows = JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", "run13.combined.json"), "utf8"));
const corpusPrompts = new Set(corpusRows
  .map((row) => norm(row.prompt ?? suiteById.get(row.id)?.prompt))
  .filter(Boolean));
const prior = [
  ["v3", V3_CODE_ITEMS], ["v4", V4_CODE_ITEMS], ["v5", V5_CODE_ITEMS],
  ["v6", V6_CODE_ITEMS], ["v7", V7_CODE_ITEMS], ["v8", V8_CODE_ITEMS],
  ["v9", V9_CODE_ITEMS],
  ["v10", V10_CODE_ITEMS],
  ["v11", V11_CODE_ITEMS],
  ["v12", V12_CODE_ITEMS],
  ["v13", V13_CODE_ITEMS],
  ["v14", V14_CODE_ITEMS],
  ["v15", V15_CODE_ITEMS],
  ["wsp5", [...WSP5_A_ITEMS, ...WSP5_B_ITEMS]],
  ["wsp5b", [...WSP5B_A_ITEMS, ...WSP5B_B_ITEMS]],
  ["wsp5c", [...WSP5C_A_ITEMS, ...WSP5C_B_ITEMS]],
  ["wsp6", [...WSP6_A_ITEMS, ...WSP6_B_ITEMS]],
  ["wsp7", [...WSP7_A_ITEMS, ...WSP7_B_ITEMS]],
  ["wsp8", [...WSP8_A_ITEMS, ...WSP8_B_ITEMS]],
];
const priorIds = prior.map(([name, items]) => [name, new Set(items.map((item) => item.id))]);
const priorPrompts = prior.map(([name, items]) => [name, new Set(items.map((item) => norm(item.prompt)))]);

const ids = V16_CODE_ITEMS.map((item) => item.id);
if (new Set(ids).size !== ids.length) {
  process.stderr.write("Why: duplicate v16 item IDs.\n");
  process.exit(1);
}
const seenPrompts = new Set();
for (const item of V16_CODE_ITEMS) {
  const prompt = norm(item.prompt);
  if (seenPrompts.has(prompt)) {
    process.stderr.write(`Why: duplicate v16 prompt ${item.id}.\n`);
    process.exit(1);
  }
  seenPrompts.add(prompt);
  if (suiteIds.has(item.id)) {
    process.stderr.write(`Why: v16 item ${item.id} collides with a suite v17 ID.\n`);
    process.exit(1);
  }
  for (const [name, set] of [["train2", trainIds], ["corpus", corpusIds], ...priorIds]) {
    if (set.has(item.id)) {
      process.stderr.write(`Why: v16 item ${item.id} collides with ${name} ID.\n`);
      process.exit(1);
    }
  }
  for (const [name, set] of [["suite", suitePrompts], ["train2", trainPrompts], ["corpus", corpusPrompts], ...priorPrompts]) {
    if (set.has(prompt)) {
      process.stderr.write(`Why: v16 item ${item.id} collides with a ${name} prompt.\n`);
      process.exit(1);
    }
  }
  if (!item.ref || !item.checks?.length) {
    process.stderr.write(`Why: v16 item ${item.id} lacks a reference or checks.\n`);
    process.exit(1);
  }
  const ev = await suite.evaluateResponse(item, item.ref);
  if (ev.passed !== ev.total) {
    process.stderr.write(`Why: v16 reference ${item.id} fails its own checks (${ev.passed}/${ev.total}).\n`);
    process.exit(1);
  }
}

const normalized = V16_CODE_ITEMS.map(({ ref, ...rest }) => rest);
const itemsHash = sha(JSON.stringify(normalized));
const refsHash = sha(JSON.stringify(V16_CODE_ITEMS.map(({ id, ref }) => [id, ref])));
const v16TestHash = itemsHash;
const manifest = {
  schema: 1,
  version: "crucible-code-v16",
  suiteVersion: train.suiteVersion,
  taskHash: train.taskHash,
  testHash: train.testHash,
  items: V16_CODE_ITEMS.map(({ id, label, category }) => ({ id, label, category })),
  count: V16_CODE_ITEMS.length,
  category: "code-v16",
  itemsHash,
  refsHash,
  v16TestHash,
  reason: "Run-16 efficiency cycle holdout; fresh grid/backtracking/string items, no suite/train2/run13-corpus/v3-v14/WSP ID or prompt overlap",
};
const pin7 = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin7.json"), "utf8"));
const { v7CodeManifestSha256, v7TestHash, itemsHash: _oldItems, refsHash: _oldRefs, ...identity } = pin7;
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
const pin = {
  ...identity,
  pinName: "crucible-grader-v16",
  created: "2026-11-17",
  reason: "v16 out-of-family holdout for run-16; same pinned grader files at b50d3bc, new item manifest",
  splitVersion: "crucible-code-v16",
  v16CodeManifestSha256: sha(manifestText),
  itemsHash,
  refsHash,
  v16TestHash,
  holdoutSha256: null,
};
const pinText = `${JSON.stringify(pin, null, 2)}\n`;

if (mode === "dry-run") {
  process.stdout.write(`[freeze16] dry-run ${V16_CODE_ITEMS.length} out-of-family code items; all references pass; no writes\n`);
  process.exit(0);
}
const read = async (p) => {
  try { return await readFile(p, "utf8"); } catch { return null; }
};
const files = [
  ["data/v16-code.manifest.json", manifestText],
  ["data/grader.pin16.json", pinText],
];
if (mode === "check") {
  const problems = [];
  for (const [file, text] of files) if ((await read(path.join(ROOT, file))) !== text) problems.push(file);
  if (problems.length) {
    for (const file of problems) process.stderr.write(`[freeze16:check] DRIFT: ${file}\n`);
    process.exit(1);
  }
  process.stdout.write(`[freeze16:check] ok ${V16_CODE_ITEMS.length} items refs ${refsHash.slice(0, 16)} items ${itemsHash.slice(0, 16)}\n`);
  process.exit(0);
}
for (const [file] of files) {
  if ((await read(path.join(ROOT, file))) !== null && process.env.CRUCIBLE_ALLOW_REFREEZE16 !== "human") {
    process.stderr.write(`Why: ${file} exists; re-freezing would rewrite the frozen exam. Fix: --check, or CRUCIBLE_ALLOW_REFREEZE16=human.\n`);
    process.exit(1);
  }
}
for (const [file, text] of files) await writeFile(path.join(ROOT, file), text, "utf8");
process.stdout.write(`[freeze16] ${V16_CODE_ITEMS.length} items refs ${refsHash.slice(0, 16)} items ${itemsHash.slice(0, 16)}\n`);
