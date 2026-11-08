// Freeze the v8 fresh-code holdout. Every reference solution must pass the
// suite's own evaluateResponse before the manifest/pin is written. These items
// are new tasks over the pinned ModelDuck codebases; none are suite v17 IDs.
// Usage: node scripts/freeze_v8_code.mjs [--dry-run|--check]
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = process.env.CRUCIBLE_MODELDUCK
  ? path.resolve(process.env.CRUCIBLE_MODELDUCK)
  : path.resolve(ROOT, "..", "modelduck");
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node scripts/freeze_v8_code.mjs [--dry-run|--check]\n");
  process.exit(2);
}
const unknown = argv.find((a) => a !== "--dry-run" && a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node scripts/freeze_v8_code.mjs [--dry-run|--check]\n`);
  process.exit(2);
}
const mode = argv.includes("--check") ? "check" : argv.includes("--dry-run") ? "dry-run" : "plain";

const suite = await import(duck("benchmarks/suite.mjs"));
const suiteIds = new Set(suite.PROMPTS.map((p) => p.id));
const ids = V8_CODE_ITEMS.map((item) => item.id);
if (new Set(ids).size !== ids.length) {
  process.stderr.write("Why: duplicate v8 item IDs.\n");
  process.exit(1);
}
for (const item of V8_CODE_ITEMS) {
  if (suiteIds.has(item.id)) {
    process.stderr.write(`Why: v8 item ${item.id} collides with a suite v17 ID.\n`);
    process.exit(1);
  }
  if (!item.ref || !item.checks?.length) {
    process.stderr.write(`Why: v8 item ${item.id} lacks a reference or checks.\n`);
    process.exit(1);
  }
  const ev = await suite.evaluateResponse(item, item.ref);
  if (ev.passed !== ev.total) {
    process.stderr.write(`Why: v8 reference ${item.id} fails its own checks (${ev.passed}/${ev.total}).\n`);
    process.exit(1);
  }
}

const normalized = V8_CODE_ITEMS.map(({ ref, ...rest }) => rest);
const itemsHash = sha(JSON.stringify(normalized));
const refsHash = sha(JSON.stringify(V8_CODE_ITEMS.map(({ id, ref }) => [id, ref])));
const v8TestHash = itemsHash;
const train = JSON.parse(await readFile(path.join(ROOT, "data", "train2.manifest.json"), "utf8"));
const manifest = {
  schema: 1,
  version: "crucible-code-v8",
  suiteVersion: train.suiteVersion,
  taskHash: train.taskHash,
  testHash: train.testHash,
  items: V8_CODE_ITEMS.map(({ id, label, category }) => ({ id, label, category })),
  count: V8_CODE_ITEMS.length,
  category: "code-v8",
  itemsHash,
  refsHash,
  v8TestHash,
  reason: "Fresh code items over pinned ModelDuck codebases; no suite v17 or trained/spent item IDs",
};
const pin2 = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin2.json"), "utf8"));
let existing = null;
try {
  existing = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin8.json"), "utf8"));
} catch {}
const identity = existing?.lineEndings
  ? { files: existing.files, reason: existing.reason }
  : {};
const provenance = existing?.lineEndings
  ? { lineEndings: existing.lineEndings, graderCommit: existing.graderCommit }
  : {};
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
const pin = {
  ...pin2,
  ...identity,
  pinName: "crucible-grader-v8",
  created: "2026-11-08",
  reason: identity.reason ?? "Fresh v8 code holdout; same pinned grader files, new item manifest",
  splitVersion: "crucible-code-v8",
  v8CodeManifestSha256: sha(manifestText),
  itemsHash,
  refsHash,
  v8TestHash,
  holdoutSha256: null,
  retiredHoldoutSha256: pin2.retiredHoldoutSha256,
  ...provenance,
};
const pinText = `${JSON.stringify(pin, null, 2)}\n`;

if (mode === "dry-run") {
  process.stdout.write(`[freeze8] dry-run ${V8_CODE_ITEMS.length} fresh code items; all references pass; no writes\n`);
  process.exit(0);
}
if (mode === "check") {
  const read = async (p) => {
    try { return await readFile(p, "utf8"); } catch { return null; }
  };
  const problems = [];
  if ((await read(path.join(ROOT, "data", "v8-code.manifest.json"))) !== manifestText) problems.push("data/v8-code.manifest.json differs");
  if ((await read(path.join(ROOT, "data", "grader.pin8.json"))) !== pinText) problems.push("data/grader.pin8.json differs");
  if (problems.length) {
    for (const p of problems) process.stderr.write(`[freeze8:check] DRIFT: ${p}\n`);
    process.exit(1);
  }
  process.stdout.write(`[freeze8:check] ok ${V8_CODE_ITEMS.length} fresh code items refs ${refsHash.slice(0, 16)} items ${itemsHash.slice(0, 16)}\n`);
  process.exit(0);
}

try {
  await readFile(path.join(ROOT, "data", "grader.pin8.json"));
  if (process.env.CRUCIBLE_ALLOW_REFREEZE8 !== "human") {
    process.stderr.write("Why: v8 pin exists; re-freeze would rewrite the fresh exam.\nFix: node scripts/freeze_v8_code.mjs --check, or CRUCIBLE_ALLOW_REFREEZE8=human.\n");
    process.exit(1);
  }
} catch {}
await writeFile(path.join(ROOT, "data", "v8-code.manifest.json"), manifestText, "utf8");
await writeFile(path.join(ROOT, "data", "grader.pin8.json"), pinText, "utf8");
process.stdout.write(`[freeze8] ${V8_CODE_ITEMS.length} fresh code items refs ${refsHash.slice(0, 16)} items ${itemsHash.slice(0, 16)}\n`);
