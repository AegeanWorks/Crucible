// Reference-solution backfill for excluded train IDs (ADR-006a).
// ModelDuck's tests/reference-solutions-*.js hold correct functions but are not
// keyed by item ID. For each still-excluded train ID whose checks name a
// function, extract that function (balanced braces) from the reference files
// and admit it only if it passes the item's own checks via evaluateResponse
// (same gate as the teacher). Appends to runs/corpus + teacher manifest.
// Usage: node train/ref_corpus.mjs
import { readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;

const REF_FILES = ["tests/reference-solutions-v9.js", "tests/reference-solutions-v13.js"];

const tman = JSON.parse(await readFile(path.join(ROOT, "data", "teacher.manifest.json"), "utf8"));
const kept = JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", "teacher.completions.json"), "utf8"));
const trainManifest = JSON.parse(await readFile(path.join(ROOT, "data", "train.manifest.json"), "utf8"));
const trainSet = new Set(Object.values(trainManifest.trainIds).flat());

const suite = await import(duck("benchmarks/suite.mjs"));
const { evaluateResponse } = suite;
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));

const refs = {};
for (const f of REF_FILES) {
  refs[f] = await readFile(path.join(DUCK, f), "utf8");
}

function extractFunction(src, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`function\\s+${esc}\\s*\\(`).exec(src);
  if (!m) return null;
  let depth = 0, i = src.indexOf("{", m.index);
  if (i < 0) return null;
  const start = src.lastIndexOf("function", m.index);
  for (let j = i; j < src.length; j++) {
    if (src[j] === "{") depth++;
    else if (src[j] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, j + 1);
    }
  }
  return null;
}

function wantedFunctions(prompt) {
  const names = new Set();
  for (const c of prompt.checks ?? []) {
    if (c.entry) names.add(c.entry);
    if (c.function) names.add(c.function);
    for (const t of c.cases ?? []) {
      const fn = t.call?.match?.(/^([A-Za-z_$][\w$]*)\(/)?.[1];
      if (fn) names.add(fn);
    }
  }
  return [...names];
}

let added = 0;
for (const id of tman.excluded.filter((x) => trainSet.has(x))) {
  const prompt = byId.get(id);
  if (!prompt) {
    process.stdout.write(`[skip] ${id} no suite prompt\n`);
    continue;
  }
  let admitted = null;
  for (const fn of wantedFunctions(prompt)) {
    for (const f of REF_FILES) {
      const code = extractFunction(refs[f], fn);
      if (!code) continue;
      const ev = await evaluateResponse(prompt, code);
      if (ev.passed === ev.total) {
        admitted = { id, seed: 0, temp: 0, source: `reference:${f}#${fn}`, text: code, checks: `${ev.passed}/${ev.total}` };
        break;
      }
    }
    if (admitted) break;
  }
  if (admitted) {
    kept.push(admitted);
    added++;
  }
  process.stdout.write(`[${added} added] ${id} ${admitted ? admitted.source : "no verified reference"}\n`);
}

await writeFile(path.join(ROOT, "runs", "corpus", "teacher.completions.json"), `${JSON.stringify(kept, null, 2)}\n`, "utf8");
const sha = createHash("sha256").update(JSON.stringify(kept.map((k) => [k.id, k.text]))).digest("hex");
const stillExcluded = tman.excluded.filter((id) => !kept.some((k) => k.id === id));
await writeFile(path.join(ROOT, "data", "teacher.manifest.json"), `${JSON.stringify({
  ...tman, kept: kept.map(({ id, seed, temp, source, checks }) => ({ id, seed, temp: temp ?? 0, source: source ?? "teacher", checks })),
  excluded: stillExcluded, sha256: sha,
}, null, 2)}\n`, "utf8");
process.stdout.write(`[ref] added ${added} kept ${kept.length} excluded ${stillExcluded.length} sha ${sha.slice(0, 16)}\n`);
