// Generate a deterministic, verified synthetic skill corpus for run-7.
// Families: shared suffix, RLE encode/decode, initial counts/words, sentence
// case, distinct prime factors. The examples are new instances (syn-*), not
// v6 items. Every reference must pass the suite's own evaluateResponse.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { writeFile, mkdir } from "node:fs/promises";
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
  process.stdout.write("Usage: node train/gen_skill_corpus.mjs\n");
  process.exit(0);
}
const unknown = ARGS.find((arg) => arg !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}; a silent fall-through would rewrite a tracked corpus manifest.\n`);
  process.stderr.write("Fix: node train/gen_skill_corpus.mjs\n");
  process.exit(2);
}

let seed = 20261112;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const int = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

const suffix = (words) => {
  if (!words.length) return "";
  let s = words[0];
  for (const w of words) while (!w.endsWith(s)) s = s.slice(1);
  return s;
};
const rleEncode = (text) => {
  let out = "", i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += text[i] + (j - i);
    i = j;
  }
  return out;
};
const rleDecode = (text) => {
  let out = "";
  for (let i = 0; i < text.length; i += 2) out += text[i].repeat(Number(text[i + 1]));
  return out;
};
const countInitial = (text, letter) => {
  const t = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((w) => w && w[0] === t).length;
};
const initialWords = (text, letter) => {
  const t = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((w) => w && w[0] === t);
};
const sentenceCase = (text) => text.replace(/(^|[.!?]\s*)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
const factorSum = (n) => {
  let sum = 0, v = n;
  for (let d = 2; d * d <= v; d += 1) {
    if (v % d !== 0) continue;
    sum += d;
    while (v % d === 0) v = Math.floor(v / d);
  }
  if (v > 1) sum += v;
  return sum;
};
const factorCount = (n) => {
  let count = 0, v = n;
  for (let d = 2; d * d <= v; d += 1) {
    if (v % d !== 0) continue;
    count += 1;
    while (v % d === 0) v = Math.floor(v / d);
  }
  if (v > 1) count += 1;
  return count;
};

const c = (args, expect) => ({ args, expect });
const rows = [];
const add = (family, idx, spec, entry, cases, ref) => {
  rows.push({
    id: `syn-${family}-${idx}`,
    family,
    prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
    text: ref,
    checks: [{ type: "jsTests", entry, cases }],
  });
};

const WORDS = ["walking", "talking", "balking", "testing", "resting", "running", "jumping", "swimming", "reading", "writing"];
const SUFFIXES = ["ing", "tion", "ment", "able", "ness"];
for (let i = 0; i < 25; i += 1) {
  const tail = pick(SUFFIXES);
  const stems = [pick(["walk", "talk", "balk"]), pick(["test", "rest", "nest"]), pick(["run", "fun", "sun"])];
  const words = stems.map((s) => s + tail);
  add("suffix", i, "returns the longest suffix shared by every word in the array.", `sharedTail${i}`,
    [c([words], suffix(words)), c([["cat", "dog"]], ""), c([[]], "")],
    `function sharedTail${i}(words) {
  if (!words.length) return "";
  let s = words[0];
  for (const w of words) while (!w.endsWith(s)) s = s.slice(1);
  return s;
}`);
}
for (let i = 0; i < 25; i += 1) {
  const text = Array.from({ length: int(3, 8) }, () => pick(["a", "b", "c", "d"])).join("");
  add("rle-encode", i, "encodes each run of a repeated character as the character followed by its count.", `runEncode${i}`,
    [c([text], rleEncode(text)), c([""], ""), c(["xyz"], "x1y1z1")],
    `function runEncode${i}(text) {
  let out = "", i = 0;
  while (i < text.length) {
    let j = i;
    while (j < text.length && text[j] === text[i]) j += 1;
    out += text[i] + (j - i);
    i = j;
  }
  return out;
}`);
}
for (let i = 0; i < 25; i += 1) {
  const encoded = Array.from({ length: int(3, 7) }, () => pick(["a", "b", "c"]) + int(1, 4)).join("");
  add("rle-decode", i, "decodes text where each character is followed by its repeat count.", `runDecode${i}`,
    [c([encoded], rleDecode(encoded)), c([""], ""), c(["x1y1z1"], "xyz")],
    `function runDecode${i}(text) {
  let out = "";
  for (let i = 0; i < text.length; i += 2) out += text[i].repeat(Number(text[i + 1]));
  return out;
}`);
}
const SENTENCES = ["dogs dig deep", "apple apricot", "the duck dives", "birds build nests", "cats climb trees"];
for (let i = 0; i < 25; i += 1) {
  const text = pick(SENTENCES), letter = pick(["a", "b", "c", "d", "t"]);
  add("count-initial", i, "counts words made of letters that start with the given letter, ignoring case.", `countStart${i}`,
    [c([text, letter], countInitial(text, letter)), c(["", "a"], 0), c(["Apple apricot", "a"], 2)],
    `function countStart${i}(text, letter) {
  const t = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((w) => w && w[0] === t).length;
}`);
}
for (let i = 0; i < 25; i += 1) {
  const text = pick(SENTENCES), letter = pick(["a", "b", "c", "d", "t"]);
  add("initial-words", i, "returns the words made of letters that start with the given letter, in order and lower-cased.", `startWords${i}`,
    [c([text, letter], initialWords(text, letter)), c(["", "a"], []), c(["Apple apricot", "a"], ["apple", "apricot"])],
    `function startWords${i}(text, letter) {
  const t = letter.toLowerCase();
  return text.toLowerCase().split(/[^a-z]+/).filter((w) => w && w[0] === t);
}`);
}
const CASE_TEXTS = ["hello. world!", "a? b! c.", "one two. three four?", "stop! look. listen?"];
for (let i = 0; i < 25; i += 1) {
  const text = pick(CASE_TEXTS);
  add("sentence-case", i, "capitalizes the first letter of each sentence, where sentences end with a period, exclamation mark or question mark followed by optional spaces.", `sentenceFix${i}`,
    [c([text], sentenceCase(text)), c([""], "")],
    `function sentenceFix${i}(text) {
  return text.replace(/(^|[.!?]\\s*)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase());
}`);
}
for (let i = 0; i < 25; i += 1) {
  const n = int(2, 500);
  add("factor-sum", i, "returns the sum of the distinct prime factors of n; 1 has none.", `factorSum${i}`,
    [c([n], factorSum(n)), c([97], 97), c([1], 0)],
    `function factorSum${i}(n) {
  let sum = 0, value = n;
  for (let d = 2; d * d <= value; d += 1) {
    if (value % d !== 0) continue;
    sum += d;
    while (value % d === 0) value = Math.floor(value / d);
  }
  if (value > 1) sum += value;
  return sum;
}`);
}
for (let i = 0; i < 25; i += 1) {
  const n = int(2, 500);
  add("factor-count", i, "returns how many distinct prime factors n has; 1 has none.", `factorCount${i}`,
    [c([n], factorCount(n)), c([97], 1), c([1], 0)],
    `function factorCount${i}(n) {
  let count = 0, value = n;
  for (let d = 2; d * d <= value; d += 1) {
    if (value % d !== 0) continue;
    count += 1;
    while (value % d === 0) value = Math.floor(value / d);
  }
  if (value > 1) count += 1;
  return count;
}`);
}

const suite = await import(duck("benchmarks/suite.mjs"));
for (const row of rows) {
  const ev = await suite.evaluateResponse(row, row.text);
  if (ev.passed !== ev.total) {
    process.stderr.write(`Why: synthetic reference ${row.id} fails (${ev.passed}/${ev.total}).\n`);
    process.exit(1);
  }
}
const out = rows.map(({ id, family, prompt, text }) => ({ id, family, prompt, text }));
const corpusSha = sha(JSON.stringify(out.map((r) => [r.id, r.text])));
const counts = Object.fromEntries(Object.entries(out.reduce((a, r) => ({ ...a, [r.family]: (a[r.family] || 0) + 1 }), {})).sort());
const corpusText = `${JSON.stringify(out, null, 2)}\n`;
const manifestPath = path.join(ROOT, "data", "skill-corpus.manifest.json");
const manifestText = `${JSON.stringify({
  schema: 1, version: "crucible-skill-v1", rows: out.length, families: counts,
  sha256: corpusSha, seed: 20261112,
  note: "Synthetic targeted skill corpus; not v6 items, not holdout",
}, null, 2)}\n`;
if (ARGS.includes("--check")) {
  // Read-only: regenerate in memory and compare, so a verification command
  // can never rewrite the tracked manifest (the WSP1 lesson, ADR-075).
  const problems = [];
  const readOrNull = (p) => { try { return readFileSync(p, "utf8"); } catch { return null; } };
  if (readOrNull(path.join(ROOT, "runs", "corpus", "skill-corpus.json")) !== corpusText) problems.push("runs/corpus/skill-corpus.json");
  if (readOrNull(manifestPath) !== manifestText) problems.push("data/skill-corpus.manifest.json");
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`[skill:check] DRIFT: ${problem}\n`);
    process.exit(1);
  }
  process.stdout.write(`[skill:check] ok ${out.length} rows sha ${corpusSha.slice(0, 16)}\n`);
  process.exit(0);
}
await mkdir(path.join(ROOT, "runs", "corpus"), { recursive: true });
await writeFile(path.join(ROOT, "runs", "corpus", "skill-corpus.json"), corpusText, "utf8");
await writeFile(manifestPath, manifestText, "utf8");
process.stdout.write(`[skill] ${out.length} verified rows ${JSON.stringify(counts)} sha ${corpusSha.slice(0, 16)}\n`);
