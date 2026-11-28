// Restore the reference-solution rows that the committed teacher manifest
// records but the teacher rebuild cannot regenerate (they came from
// tests/reference-solutions-*.js, not from sampling). The committed manifest is
// the source of record: read its reference rows in order, extract the named
// function from the pinned grader tree, admit it only when the item's own checks
// pass via evaluateResponse, then append in recorded order so the corpus sha can
// be compared with the committed value. Train IDs only; holdout never listed.
// Usage: node train/restore_refs.mjs
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const CORPUS = path.join(ROOT, "runs", "corpus", "teacher.completions.json");
const TEACHER = path.join(ROOT, "data", "teacher.manifest.json");
const TRAIN = path.join(ROOT, "data", "train.manifest.json");
const sha = (data) => createHash("sha256").update(data).digest("hex");

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node train/restore_refs.mjs [--check]\n");
  process.exit(2);
}
const unknown = argv.find((a) => a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node train/restore_refs.mjs\n`);
  process.exit(2);
}
const check = argv.includes("--check");

const committedText = execFileSync("git", ["-C", ROOT, "show", "HEAD:data/teacher.manifest.json"], { encoding: "utf8" });
const committed = JSON.parse(committedText);
const refs = committed.kept.filter((row) => String(row.source ?? "").startsWith("reference:"));
if (!refs.length) {
  process.stderr.write("Why: committed manifest records no reference rows.\n");
  process.exit(1);
}
const train = JSON.parse(await readFile(TRAIN, "utf8"));
const trainIds = new Set(Object.values(train.trainIds ?? {}).flat());
for (const row of refs) {
  if (!trainIds.has(row.id)) throw new Error(`refusing non-train ID: ${row.id}`);
}

const suite = await import(duck("benchmarks/suite.mjs"));
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));
const refFiles = new Set(refs.map((row) => String(row.source).slice("reference:".length).split("#")[0]));
const sources = {};
for (const file of refFiles) sources[file] = await readFile(path.join(DUCK, file), "utf8");

function extractFunction(src, name) {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = new RegExp(`function\\s+${esc}\\s*\\(`).exec(src);
  if (!m) return null;
  let depth = 0;
  const i = src.indexOf("{", m.index);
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

const kept = JSON.parse(await readFile(CORPUS, "utf8"));
const present = new Set(kept.map((row) => row.id));
let added = 0;
for (const row of refs) {
  if (present.has(row.id)) continue;
  const prompt = byId.get(row.id);
  if (!prompt) throw new Error(`${row.id}: no suite prompt`);
  const [file, fn] = String(row.source).slice("reference:".length).split("#");
  const code = extractFunction(sources[file] ?? "", fn);
  if (!code) throw new Error(`${row.id}: function ${fn} not found in ${file}`);
  const ev = await suite.evaluateResponse(prompt, code);
  if (ev.passed !== ev.total) throw new Error(`${row.id}: reference fails ${ev.passed}/${ev.total}`);
  kept.push({ id: row.id, seed: 0, temp: 0, source: row.source, text: code, checks: `${ev.passed}/${ev.total}` });
  added += 1;
}
const corpusSha = sha(JSON.stringify(kept.map((row) => [row.id, row.text])));
const target = committed.sha256;
const matches = kept.length === committed.kept.length && corpusSha === target;
if (check) {
  process.stdout.write(`[restore:check] rows ${kept.length}/${committed.kept.length} sha ${corpusSha.slice(0, 16)} `
    + `${matches ? "matches committed" : `DIFFERS from ${String(target).slice(0, 16)}`}\n`);
  process.exit(matches ? 0 : 1);
}

await writeFile(CORPUS, `${JSON.stringify(kept, null, 2)}\n`, "utf8");
if (!matches) {
  process.stderr.write(`Why: rebuilt corpus (${kept.length} rows, sha ${corpusSha.slice(0, 16)}) does not match the committed identity `
    + `(${committed.kept.length} rows, sha ${String(target).slice(0, 16)}).\n`);
  process.stderr.write("Fix: do not overwrite the recorded manifest; restore it (git restore data/teacher.manifest.json) and rebuild on a quiet host.\n");
  process.exit(1);
}
// The committed manifest is the source of record for the corpus identity
// (including its historical excluded list); rewriting it from samplers would
// silently drop that record, so a matching rebuild restores its exact bytes.
await writeFile(TEACHER, committedText, "utf8");
process.stdout.write(`[restore] added ${added} kept ${kept.length} sha ${corpusSha.slice(0, 16)} `
  + `(committed ${String(target).slice(0, 16)} MATCH; tracked manifest restored verbatim)\n`);
