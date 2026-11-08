// Freeze the two WSP8 evaluation tests before any model scoring. Every reference
// must pass the pinned grader, and no item may share an ID or prompt with the
// suite, v7/v8, train2, the corpus, or WSP5/5b/5c/6/7. Usage:
//   node scripts/freeze_wsp8_tests.mjs [--dry-run|--check]
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { WSP8_A_ITEMS, WSP8_B_ITEMS } from "../eval/wsp8-items.mjs";
import { WSP5_A_ITEMS, WSP5_B_ITEMS } from "../eval/wsp5-items.mjs";
import { WSP5B_A_ITEMS, WSP5B_B_ITEMS } from "../eval/wsp5b-items.mjs";
import { WSP5C_A_ITEMS, WSP5C_B_ITEMS } from "../eval/wsp5c-items.mjs";
import { WSP6_A_ITEMS, WSP6_B_ITEMS } from "../eval/wsp6-items.mjs";
import { WSP7_A_ITEMS, WSP7_B_ITEMS } from "../eval/wsp7-items.mjs";
import { V7_CODE_ITEMS } from "../eval/v7-code-items.mjs";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = process.env.CRUCIBLE_MODELDUCK
  ? path.resolve(process.env.CRUCIBLE_MODELDUCK)
  : path.resolve(ROOT, "..", "modelduck");
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (text) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node scripts/freeze_wsp8_tests.mjs [--dry-run|--check]\n");
  process.exit(0);
}
const unknown = argv.find((a) => a !== "--dry-run" && a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/freeze_wsp8_tests.mjs [--dry-run|--check]\n`);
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
const corpusRows = JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", "run8.combined.json"), "utf8"));
const corpusPrompts = new Set(corpusRows.map((row) => norm(row.prompt)));
const v7Ids = new Set(V7_CODE_ITEMS.map((item) => item.id));
const v7Prompts = new Set(V7_CODE_ITEMS.map((item) => norm(item.prompt)));
const v8Ids = new Set(V8_CODE_ITEMS.map((item) => item.id));
const v8Prompts = new Set(V8_CODE_ITEMS.map((item) => norm(item.prompt)));
const prior = [
  ["wsp5", [...WSP5_A_ITEMS, ...WSP5_B_ITEMS]],
  ["wsp5b", [...WSP5B_A_ITEMS, ...WSP5B_B_ITEMS]],
  ["wsp5c", [...WSP5C_A_ITEMS, ...WSP5C_B_ITEMS]],
  ["wsp6", [...WSP6_A_ITEMS, ...WSP6_B_ITEMS]],
  ["wsp7", [...WSP7_A_ITEMS, ...WSP7_B_ITEMS]],
];
const priorIds = prior.map(([name, items]) => [name, new Set(items.map((item) => item.id))]);
const priorPrompts = prior.map(([name, items]) => [name, new Set(items.map((item) => norm(item.prompt)))]);
const priorFamilies = new Set(prior.flatMap(([, items]) => items.map(
  (item) => item.id.replace(/^w[^ ]*?-[ab]-/, "").replace(/-\d+$/, ""))));

if (WSP8_A_ITEMS.length !== 72 || WSP8_B_ITEMS.length !== 72) {
  throw new Error(`WSP8 needs 72 target and 72 retention items, got ${WSP8_A_ITEMS.length}/${WSP8_B_ITEMS.length}`);
}
const all = [...WSP8_A_ITEMS, ...WSP8_B_ITEMS];
const seenIds = new Set();
const seenPrompts = new Set();
for (const item of all) {
  if (seenIds.has(item.id)) throw new Error(`duplicate WSP8 ID ${item.id}`);
  seenIds.add(item.id);
  const prompt = norm(item.prompt);
  if (seenPrompts.has(prompt)) throw new Error(`duplicate WSP8 prompt ${item.id}`);
  seenPrompts.add(prompt);
  const family = item.id.replace(/^wsp8-[ab]-/, "").replace(/-\d+$/, "");
  if (priorFamilies.has(family)) throw new Error(`${item.id} reuses prior family '${family}'`);
  for (const [name, set] of [["suite", suiteIds], ["train2", trainIds], ["corpus", corpusIds], ["v7", v7Ids], ["v8", v8Ids], ...priorIds]) {
    if (set.has(item.id)) throw new Error(`${item.id} collides with ${name} ID`);
  }
  for (const [name, set] of [["suite", suitePrompts], ["train2", trainPrompts], ["corpus", corpusPrompts], ["v7", v7Prompts], ["v8", v8Prompts], ...priorPrompts]) {
    if (set.has(prompt)) throw new Error(`${item.id} collides with a ${name} prompt`);
  }
  if (!item.ref || !item.checks?.length) throw new Error(`${item.id} lacks a reference or checks`);
  const ev = await suite.evaluateResponse(item, item.ref);
  if (ev.passed !== ev.total) throw new Error(`${item.id} reference fails ${ev.passed}/${ev.total}`);
}

const pin7 = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin7.json"), "utf8"));
const build = (version, items) => {
  const normalized = items.map(({ ref, ...rest }) => rest);
  const manifest = {
    schema: 1,
    version,
    count: items.length,
    items: items.map(({ id, label, category }) => ({ id, label, category })),
    itemsHash: sha(JSON.stringify(normalized)),
    refsHash: sha(JSON.stringify(items.map(({ id, ref }) => [id, ref]))),
    suiteVersion: pin7.suiteVersion,
    taskHash: pin7.taskHash,
    testHash: pin7.testHash,
    graderPin: pin7.pinName,
    graderCommit: pin7.graderCommit,
    model: "Qwen/Qwen2.5-Coder-0.5B-Instruct",
    revision: "ea3f2471cf1b1f0db85067f1ef93848e38e88c25",
    created: "2026-11-08",
    reason: "WSP8 72+72 precise-contract transfer pair; frozen before any model scoring",
  };
  return { manifest, text: `${JSON.stringify(manifest, null, 2)}\n` };
};
const a = build("wsp8-a-target", WSP8_A_ITEMS);
const b = build("wsp8-b-retention", WSP8_B_ITEMS);
const pin = {
  schema: 1,
  version: "wsp8-tests",
  created: "2026-11-08",
  graderPin: pin7.pinName,
  graderCommit: pin7.graderCommit,
  aManifestSha256: sha(a.text),
  bManifestSha256: sha(b.text),
  aItemsHash: a.manifest.itemsHash,
  bItemsHash: b.manifest.itemsHash,
};
const pinText = `${JSON.stringify(pin, null, 2)}\n`;

if (mode === "dry-run") {
  process.stdout.write(`[wsp8] dry-run A=${a.manifest.count} B=${b.manifest.count}; refs pass; no writes\n`);
  process.exit(0);
}
const read = async (p) => {
  try { return await readFile(p, "utf8"); } catch { return null; }
};
const files = [
  ["data/wsp8-a.manifest.json", a.text],
  ["data/wsp8-b.manifest.json", b.text],
  ["data/wsp8.pin.json", pinText],
];
if (mode === "check") {
  const problems = [];
  for (const [file, text] of files) if ((await read(path.join(ROOT, file))) !== text) problems.push(file);
  if (problems.length) {
    for (const file of problems) process.stderr.write(`[wsp8:check] DRIFT: ${file}\n`);
    process.exit(1);
  }
  process.stdout.write(`[wsp8:check] ok A=${a.manifest.count} B=${b.manifest.count} items ${a.manifest.itemsHash.slice(0, 16)}/${b.manifest.itemsHash.slice(0, 16)}\n`);
  process.exit(0);
}
for (const [file] of files) {
  if ((await read(path.join(ROOT, file))) !== null && process.env.WSP8_ALLOW_REFREEZE !== "human") {
    process.stderr.write(`Why: ${file} exists; re-freezing would rewrite the frozen tests. Fix: --check, or WSP8_ALLOW_REFREEZE=human.\n`);
    process.exit(1);
  }
}
for (const [file, text] of files) await writeFile(path.join(ROOT, file), text, "utf8");
process.stdout.write(`[wsp8] A=${a.manifest.count} B=${b.manifest.count} refs pass; tests frozen\n`);
