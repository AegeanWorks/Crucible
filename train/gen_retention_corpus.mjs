// Retention mix for run-8: 120 verified synthetic rows covering the four
// general v6 regressions (digital root, Caesar, nth prime, array mode). New
// instances, not v7 items.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const ARGS = process.argv.slice(2);
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node train/gen_retention_corpus.mjs\n");
  process.exit(0);
}
const unknown = ARGS.find((arg) => arg !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}; a silent fall-through would rewrite a tracked corpus manifest.\n`);
  process.stderr.write("Fix: node train/gen_retention_corpus.mjs\n");
  process.exit(2);
}

let seed = 20261114;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const c = (args, expect) => ({ args, expect });
const rows = [];
const add = (family, i, spec, entry, cases, ref) => rows.push({
  id: `syn-ret-${family}-${i}`, family,
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  text: ref, checks: [{ type: "jsTests", entry, cases }],
});

const digitalRoot = (n) => {
  while (n >= 10) n = String(n).split("").reduce((s, d) => s + Number(d), 0);
  return n;
};
const caesar = (text, shift) => text.replace(/[a-z]/gi, (ch) => {
  const base = ch <= "Z" ? 65 : 97;
  return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
});
const nthPrime = (n) => {
  if (n < 1) return null;
  let count = 0, value = 1;
  while (count < n) {
    value += 1;
    let prime = true;
    for (let d = 2; d * d <= value; d += 1) if (value % d === 0) { prime = false; break; }
    if (prime) count += 1;
  }
  return value;
};
const mode = (arr) => {
  if (!arr.length) return null;
  const counts = new Map();
  let best = arr[0], bestCount = 0;
  for (const value of arr) {
    const count = (counts.get(value) || 0) + 1;
    counts.set(value, count);
    if (count > bestCount) { best = value; bestCount = count; }
  }
  return best;
};

for (let i = 0; i < 30; i += 1) {
  const n = int(0, 9999);
  add("digital", i, "repeatedly adds the decimal digits of n until one digit remains, and returns it; 0 returns 0.", `retDigital${i}`,
    [c([n], digitalRoot(n)), c([0], 0), c([99], 9)],
    `function retDigital${i}(n) {
  while (n >= 10) { n = String(n).split("").reduce((s, d) => s + Number(d), 0); }
  return n;
}`);
}
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
for (let i = 0; i < 30; i += 1) {
  const text = Array.from({ length: int(3, 8) }, () => pick(LETTERS.split(""))).join("");
  const shift = int(1, 25);
  add("caesar", i, "shifts each ASCII letter in text by shift positions, wrapping within its case, and leaves other characters unchanged.", `retCaesar${i}`,
    [c([text, shift], caesar(text, shift)), c(["abc", 1], "bcd"), c(["a-b", 3], "d-e")],
    `function retCaesar${i}(text, shift) {
  return text.replace(/[a-z]/gi, (ch) => {
    const base = ch <= "Z" ? 65 : 97;
    return String.fromCharCode(((ch.charCodeAt(0) - base + shift) % 26 + 26) % 26 + base);
  });
}`);
}
for (let i = 0; i < 30; i += 1) {
  const n = int(1, 30);
  add("prime", i, "returns the nth prime, where the first prime is 2; returns null when n is less than one.", `retPrime${i}`,
    [c([n], nthPrime(n)), c([1], 2), c([0], null)],
    `function retPrime${i}(n) {
  if (n < 1) return null;
  let count = 0, value = 1;
  while (count < n) {
    value += 1;
    let prime = true;
    for (let d = 2; d * d <= value; d += 1) if (value % d === 0) { prime = false; break; }
    if (prime) count += 1;
  }
  return value;
}`);
}
for (let i = 0; i < 30; i += 1) {
  const arr = Array.from({ length: int(3, 10) }, () => int(1, 5));
  add("mode", i, "returns the most frequent value in an array, choosing the first value on a tie, or null for an empty array.", `retMode${i}`,
    [c([arr], mode(arr)), c([[1, 1, 2, 2]], 1), c([[]], null)],
    `function retMode${i}(arr) {
  if (!arr.length) return null;
  const counts = new Map();
  let best = arr[0], bestCount = 0;
  for (const value of arr) {
    const count = (counts.get(value) || 0) + 1;
    counts.set(value, count);
    if (count > bestCount) { best = value; bestCount = count; }
  }
  return best;
}`);
}

const suite = await import(duck("benchmarks/suite.mjs"));
for (const row of rows) {
  const ev = await suite.evaluateResponse(row, row.text);
  if (ev.passed !== ev.total) {
    process.stderr.write(`Why: retention reference ${row.id} fails (${ev.passed}/${ev.total}).\n`);
    process.exit(1);
  }
}
// Keep each row's checks in the stored corpus so the verification is re-runnable
// later; the canonical identity (id, text) and its sha are unchanged by this.
const out = rows.map(({ id, family, prompt, text, checks }) => ({ id, family, prompt, text, checks }));
const corpusSha = sha(JSON.stringify(out.map((r) => [r.id, r.text])));
const corpusText = `${JSON.stringify(out, null, 2)}\n`;
const manifestPath = path.join(ROOT, "data", "retention-corpus.manifest.json");
const manifestText = `${JSON.stringify({
  schema: 1, version: "crucible-retention-v1", rows: out.length, families: { digital: 30, caesar: 30, prime: 30, mode: 30 },
  sha256: corpusSha, seed: 20261114, note: "Retention mix for four general skill families; not v7 items",
}, null, 2)}\n`;
if (ARGS.includes("--check")) {
  // Read-only, for the same reason as the skill generator (ADR-075).
  const problems = [];
  const readOrNull = (p) => { try { return readFileSync(p, "utf8"); } catch { return null; } };
  if (readOrNull(path.join(ROOT, "runs", "corpus", "retention-corpus.json")) !== corpusText) problems.push("runs/corpus/retention-corpus.json");
  if (readOrNull(manifestPath) !== manifestText) problems.push("data/retention-corpus.manifest.json");
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`[retention:check] DRIFT: ${problem}\n`);
    process.exit(1);
  }
  process.stdout.write(`[retention:check] ok ${out.length} rows sha ${corpusSha.slice(0, 16)}\n`);
  process.exit(0);
}
await mkdir(path.join(ROOT, "runs", "corpus"), { recursive: true });
await writeFile(path.join(ROOT, "runs", "corpus", "retention-corpus.json"), corpusText, "utf8");
await writeFile(manifestPath, manifestText, "utf8");
process.stdout.write(`[retention] ${out.length} verified rows sha ${corpusSha.slice(0, 16)}\n`);
