// Generate the run-10 broad-code corpus: 20 general families x 10 synthetic
// rows. Every row's reference must pass the suite's own evaluateResponse. The
// combined corpus is 76 real code rows + 120 retention rows + these 200 broad
// rows; the v10 holdout is audited out of it. Deterministic, seed 20261116.
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { V10_CODE_ITEMS } from "../eval/v10-code-items.mjs";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (text) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();
const c = (args, expect) => ({ args, expect });

// Strict flags before any generation: a typo must not fall through to the write
// path and rewrite the tracked manifest.
const ARGS = process.argv.slice(2);
if (ARGS.includes("--help") || ARGS.includes("-h")) {
  process.stdout.write("Usage: node train/gen_run10_broad.mjs [--check]\n");
  process.exit(0);
}
const unknown = ARGS.find((a) => a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}; a silent fall-through would rewrite data/broad-corpus.manifest.json.\n`);
  process.stderr.write("Fix: node train/gen_run10_broad.mjs [--check]\n");
  process.exit(2);
}
const CHECK = ARGS.includes("--check");

const families = [
  {
    family: "array-sum", name: "ArraySum", spec: "returns the sum of the numbers in arr; an empty array returns 0.",
    fn: (arr) => arr.reduce((sum, n) => sum + n, 0),
    ref: (e) => `function ${e}(arr) {\n  return arr.reduce((sum, n) => sum + n, 0);\n}`,
    samples: [[[1, 2, 3]], [[]], [[-1, 1]], [[5, 5]], [[0]], [[10, -2]], [[3]], [[-5]], [[100, 200]], [[2, 3, 4]]],
  },
  {
    family: "array-max", name: "ArrayMax", spec: "returns the largest number in arr; an empty array returns null.",
    fn: (arr) => { if (!arr.length) return null; let best = arr[0]; for (const n of arr) if (n > best) best = n; return best; },
    ref: (e) => `function ${e}(arr) {\n  if (!arr.length) return null;\n  let best = arr[0];\n  for (const n of arr) if (n > best) best = n;\n  return best;\n}`,
    samples: [[[3, 1, 2]], [[]], [[-1, -2]], [[5]], [[0, -3]], [[9, 9]], [[2, 8, 1]], [[100, 1]], [[-7, -7]], [[10, 20]]],
  },
  {
    family: "array-min", name: "ArrayMin", spec: "returns the smallest number in arr; an empty array returns null.",
    fn: (arr) => { if (!arr.length) return null; let best = arr[0]; for (const n of arr) if (n < best) best = n; return best; },
    ref: (e) => `function ${e}(arr) {\n  if (!arr.length) return null;\n  let best = arr[0];\n  for (const n of arr) if (n < best) best = n;\n  return best;\n}`,
    samples: [[[3, 1, 2]], [[]], [[-1, -2]], [[5]], [[0, -3]], [[9, 9]], [[2, 8, 1]], [[100, 1]], [[-7, -7]], [[10, 20]]],
  },
  {
    family: "array-average", name: "ArrayAverage", spec: "returns the arithmetic mean of arr; an empty array returns 0.",
    fn: (arr) => { if (!arr.length) return 0; let sum = 0; for (const n of arr) sum += n; return sum / arr.length; },
    ref: (e) => `function ${e}(arr) {\n  if (!arr.length) return 0;\n  let sum = 0;\n  for (const n of arr) sum += n;\n  return sum / arr.length;\n}`,
    samples: [[[1, 2, 3]], [[]], [[4, 4]], [[2, 4]], [[0, 10]], [[-2, 2]], [[10, 20, 30]], [[1, 1, 1, 1]], [[9, 3]], [[2, 6]]],
  },
  {
    family: "array-unique", name: "ArrayUnique", spec: "returns the distinct values of arr in first-seen order.",
    fn: (arr) => [...new Set(arr)],
    ref: (e) => `function ${e}(arr) {\n  return [...new Set(arr)];\n}`,
    samples: [[[1, 1, 2]], [[]], [[3, 1, 3, 2]], [[5]], [[0, 0]], [[-1, -1]], [[1, 2, 1]], [[7, 8, 7, 9]], [[4, 4]], [[9, 8, 9]]],
  },
  {
    family: "flatten-one", name: "FlattenOne", spec: "flattens one level of nested arrays, preserving order.",
    fn: (arr) => arr.reduce((out, value) => out.concat(value), []),
    ref: (e) => `function ${e}(arr) {\n  return arr.reduce((out, value) => out.concat(value), []);\n}`,
    samples: [[[[1, 2], [3]]], [[]], [[[4], [5, 6]]], [[[7]]], [[[8, 9]]], [[[1], [2], [3]]], [[[10, 11]]], [[[1, 2, 3]]], [[["a"], ["b"]]], [[[0, 0], [1]]]],
  },
  {
    family: "chunk-array", name: "ChunkArray", spec: "splits arr into consecutive chunks of size size; a size below one or an empty array returns an empty array.",
    fn: (arr, size) => { if (size <= 0 || !arr.length) return []; const out = []; for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size)); return out; },
    ref: (e) => `function ${e}(arr, size) {\n  if (size <= 0 || !arr.length) return [];\n  const out = [];\n  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));\n  return out;\n}`,
    samples: [[[1, 2, 3, 4, 5], 2], [[], 2], [[1, 2], 5], [[1, 2, 3, 4], 3], [[1], 1], [[1, 2, 3], 0], [[7, 8], 1], [[1, 2, 3, 4], 4], [[9], 2], [[5, 6, 7], 2]],
  },
  {
    family: "zip-pairs", name: "ZipPairs", spec: "pairs a[i] with b[i] up to the shorter length, preserving order.",
    fn: (a, b) => { const n = Math.min(a.length, b.length); const out = []; for (let i = 0; i < n; i += 1) out.push([a[i], b[i]]); return out; },
    ref: (e) => `function ${e}(a, b) {\n  const n = Math.min(a.length, b.length);\n  const out = [];\n  for (let i = 0; i < n; i += 1) out.push([a[i], b[i]]);\n  return out;\n}`,
    samples: [[[1, 2], [3, 4]], [[], [1]], [[1], [2, 3]], [["a", "b"], ["x", "y"]], [[1, 2, 3], [4]], [[0], [0]], [[1, 2], [3]], [[5], [6, 7, 8]], [["x"], ["y"]], [[1, 2, 3], [4, 5, 6]]],
  },
  {
    family: "intersection", name: "Intersection", spec: "returns the distinct values in both a and b, in a's order.",
    fn: (a, b) => { const set = new Set(b); return [...new Set(a.filter((x) => set.has(x)))]; },
    ref: (e) => `function ${e}(a, b) {\n  const set = new Set(b);\n  return [...new Set(a.filter((x) => set.has(x)))];\n}`,
    samples: [[[1, 2, 3], [2, 3, 4]], [[], [1]], [[1], [2]], [["a", "b"], ["b", "c"]], [[1, 2, 1], [1]], [[5], [5]], [[1, 2], [3, 4]], [[0, -1], [-1]], [[9, 9], [9]], [[1, 2, 3], [3, 1]]],
  },
  {
    family: "difference", name: "Difference", spec: "returns the distinct values in a that are not in b, in a's order.",
    fn: (a, b) => { const set = new Set(b); return [...new Set(a.filter((x) => !set.has(x)))]; },
    ref: (e) => `function ${e}(a, b) {\n  const set = new Set(b);\n  return [...new Set(a.filter((x) => !set.has(x)))];\n}`,
    samples: [[[1, 2, 3], [2, 3, 4]], [[], [1]], [[1], [2]], [["a", "b"], ["b", "c"]], [[1, 2, 1], [1]], [[5], [5]], [[1, 2], [3, 4]], [[0, -1], [-1]], [[9, 9], [9]], [[1, 2, 3], [3, 1]]],
  },
  {
    family: "reverse-string", name: "ReverseString", spec: "returns text with its characters in reverse order; an empty string returns an empty string.",
    fn: (text) => text.split("").reverse().join(""),
    ref: (e) => `function ${e}(text) {\n  return text.split("").reverse().join("");\n}`,
    samples: [["abc"], [""], ["hello"], ["a"], ["ab"], ["xyz"], ["123"], ["level"], ["A b"], [" "]],
  },
  {
    family: "count-vowels", name: "CountVowels", spec: "returns how many vowels (a, e, i, o, u, case-insensitive) text contains; an empty string returns 0.",
    fn: (text) => { let count = 0; for (const ch of text.toLowerCase()) if ("aeiou".includes(ch)) count += 1; return count; },
    ref: (e) => `function ${e}(text) {\n  let count = 0;\n  for (const ch of text.toLowerCase()) if ("aeiou".includes(ch)) count += 1;\n  return count;\n}`,
    samples: [["hello"], [""], ["AEIOU"], ["xyz"], ["apple"], ["why"], ["banana"], ["rhythm"], ["orange"], ["queue"]],
  },
  {
    family: "palindrome", name: "Palindrome", spec: "returns true when text reads the same forwards and backwards, comparing characters exactly (case-sensitive); an empty string returns true.",
    fn: (text) => text === text.split("").reverse().join(""),
    ref: (e) => `function ${e}(text) {\n  return text === text.split("").reverse().join("");\n}`,
    samples: [["level"], [""], ["abc"], ["abba"], ["a"], ["racecar"], ["Madam"], ["noon"], ["aa"], ["ab"]],
  },
  {
    family: "capitalize-words", name: "CapitalizeWords", spec: "capitalizes the first letter of each whitespace-separated word and lowercases the rest, joining words with a single space; an empty or all-whitespace string returns an empty string.",
    fn: (text) => { const words = text.trim().split(/\s+/).filter(Boolean); return words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" "); },
    ref: (e) => `function ${e}(text) {\n  const words = text.trim().split(/\\s+/).filter(Boolean);\n  return words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(" ");\n}`,
    samples: [["hello world"], [""], ["  one   two "], ["java script"], ["A"], ["the quick fox"], ["mIxEd"], ["a b c"], ["  x  "], ["one"]],
  },
  {
    family: "word-count", name: "WordCount", spec: "returns the number of whitespace-separated words in text; an empty or all-whitespace string returns 0.",
    fn: (text) => text.trim().split(/\s+/).filter(Boolean).length,
    ref: (e) => `function ${e}(text) {\n  const words = text.trim().split(/\\s+/).filter(Boolean);\n  return words.length;\n}`,
    samples: [["one two three"], [""], ["hello"], ["   "], ["a b"], ["alpha beta gamma"], ["one"], ["x y z"], ["  leading"], ["trailing  "]],
  },
  {
    family: "object-keys", name: "ObjectKeys", spec: "returns the keys of obj in insertion order.",
    fn: (obj) => Object.keys(obj),
    ref: (e) => `function ${e}(obj) {\n  return Object.keys(obj);\n}`,
    samples: [[{ a: 1, b: 2 }], [{}], [{ x: 1 }], [{ a: 1, b: 2, c: 3 }], [{ z: 0 }], [{ k: 1 }], [{ one: 1, two: 2 }], [{ p: 1 }], [{ a: 1 }], [{ m: 1, n: 2 }]],
  },
  {
    family: "object-values", name: "ObjectValues", spec: "returns the values of obj in insertion order.",
    fn: (obj) => Object.values(obj),
    ref: (e) => `function ${e}(obj) {\n  return Object.values(obj);\n}`,
    samples: [[{ a: 1, b: 2 }], [{}], [{ x: 1 }], [{ a: 1, b: 2, c: 3 }], [{ z: 0 }], [{ k: 1 }], [{ one: 1, two: 2 }], [{ p: 1 }], [{ a: 1 }], [{ m: 1, n: 2 }]],
  },
  {
    family: "merge-objects", name: "MergeObjects", spec: "merges a and b into a new object, with b's values winning on duplicate keys.",
    fn: (a, b) => ({ ...a, ...b }),
    ref: (e) => `function ${e}(a, b) {\n  return { ...a, ...b };\n}`,
    samples: [[{ a: 1 }, { b: 2 }], [{}, { a: 1 }], [{ a: 1 }, { a: 2 }], [{ x: 1 }, { y: 2 }], [{ one: 1 }, { two: 2 }], [{ p: 1 }, { q: 2 }], [{ a: 1, b: 2 }, { b: 3 }], [{}, {}], [{ k: 1 }, { k: 2 }], [{ m: 1 }, { n: 2 }]],
  },
  {
    family: "gcd", name: "Gcd", spec: "returns the greatest common divisor of non-negative integers a and b; gcd(0, 0) returns 0.",
    fn: (a, b) => { let x = a, y = b; while (y) { const t = y; y = x % y; x = t; } return x; },
    ref: (e) => `function ${e}(a, b) {\n  let x = a, y = b;\n  while (y) { const t = y; y = x % y; x = t; }\n  return x;\n}`,
    samples: [[12, 8], [0, 0], [7, 7], [18, 24], [5, 0], [0, 9], [100, 75], [1, 1], [8, 12], [17, 5]],
  },
  {
    family: "factorial", name: "Factorial", spec: "returns the factorial of a non-negative integer n; 0 and 1 return 1.",
    fn: (n) => { let r = 1; for (let i = 2; i <= n; i += 1) r *= i; return r; },
    ref: (e) => `function ${e}(n) {\n  let result = 1;\n  for (let i = 2; i <= n; i += 1) result *= i;\n  return result;\n}`,
    samples: [[0], [1], [5], [2], [3], [4], [6], [7], [8], [9]],
  },
];

const suite = await import(duck("benchmarks/suite.mjs"));
const suitePrompts = new Set(suite.PROMPTS.map((p) => norm(p.prompt)));
const v10Ids = new Set(V10_CODE_ITEMS.map((item) => item.id));
const v10Prompts = new Set(V10_CODE_ITEMS.map((item) => norm(item.prompt)));
const rows = [];
for (const family of families) {
  for (let i = 0; i < 10; i += 1) {
    const entry = `broad${family.name}${i}`;
    const first = family.samples[i];
    const second = family.samples[(i + 1) % family.samples.length];
    const third = family.samples[(i + 5) % family.samples.length];
    const cases = [
      c(first, family.fn(...first)),
      c(second, family.fn(...second)),
      c(third, family.fn(...third)),
    ];
    const row = {
      id: `syn-broad-${family.family}-${i}`,
      family: family.family,
      prompt: `Write a JavaScript function named ${entry} that ${family.spec} Reply with code only.`,
      text: family.ref(entry),
      checks: [{ type: "jsTests", entry, cases }],
    };
    if (suitePrompts.has(norm(row.prompt))) throw new Error(`${row.id} collides with a suite prompt`);
    if (v10Ids.has(row.id) || v10Prompts.has(norm(row.prompt))) throw new Error(`${row.id} collides with v10`);
    const ev = await suite.evaluateResponse({ checks: row.checks }, row.text);
    if (ev.passed !== ev.total) throw new Error(`${row.id} reference fails ${ev.passed}/${ev.total}`);
    rows.push(row);
  }
}
if (rows.length !== 200) throw new Error(`broad corpus has ${rows.length} rows, expected 200`);

const run8 = JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", "run8.combined.json"), "utf8"));
const code = run8.filter((row) => !String(row.id).startsWith("syn-"));
const retention = run8.filter((row) => String(row.id).startsWith("syn-ret-"));
const combined = [...code, ...retention, ...rows];
if (code.length !== 76 || retention.length !== 120) {
  throw new Error(`unexpected run-8 split: code=${code.length} retention=${retention.length}`);
}
const broadText = `${JSON.stringify(rows, null, 2)}\n`;
const combinedText = `${JSON.stringify(combined, null, 2)}\n`;
const combinedCanonical = sha(JSON.stringify(combined.map((row) => [row.id, row.text])));
const manifest = {
  schema: 1,
  version: "crucible-broad-v1",
  seed: 20261116,
  rows: rows.length,
  families: Object.fromEntries(families.map((family) => [family.family, 10])),
  sha256: sha(broadText),
  combinedRows: combined.length,
  combinedBreakdown: { code: code.length, retention: retention.length, broad: rows.length },
  combinedSha256: sha(combinedText),
  combinedCanonicalSha256: combinedCanonical,
  combinedFile: "run10.combined.json",
  source: "run-8 code + retention rows plus 200 new broad synthetic rows",
};
const manifestPath = path.join(ROOT, "data", "broad-corpus.manifest.json");
let previous = null;
try {
  previous = JSON.parse(await readFile(manifestPath, "utf8"));
} catch {}

if (CHECK) {
  if (!previous) {
    console.error("Why: data/broad-corpus.manifest.json is missing. Fix: node train/gen_run10_broad.mjs");
    process.exit(1);
  }
  // The container bytes of the original combined file were never committed;
  // the reproducible identity is the canonical id/text projection.
  const ok = previous.sha256 === manifest.sha256
    && previous.rows === manifest.rows
    && previous.combinedRows === manifest.combinedRows
    && JSON.stringify(previous.combinedBreakdown) === JSON.stringify(manifest.combinedBreakdown)
    && previous.combinedCanonicalSha256 === combinedCanonical;
  if (!ok) {
    console.error("Why: run-10 corpus drifted from the manifest (or the manifest lacks combinedCanonicalSha256).");
    process.exit(1);
  }
  process.stdout.write(`[run10:check] ok ${manifest.rows} rows / ${manifest.combinedRows} combined canonical ${combinedCanonical.slice(0, 8)}\n`);
  process.exit(0);
}

await mkdir(path.join(ROOT, "runs", "corpus"), { recursive: true });
await writeFile(path.join(ROOT, "runs", "corpus", "run10.broad.json"), broadText, "utf8");
await writeFile(path.join(ROOT, "runs", "corpus", "run10.combined.json"), combinedText, "utf8");
// The historical container sha stays on record; the live container bytes are
// recorded separately because the original file shape was never committed.
const recorded = {
  ...manifest,
  combinedSha256: previous?.combinedSha256 ?? manifest.combinedSha256,
  combinedFileSha256: manifest.combinedSha256,
};
await writeFile(manifestPath, `${JSON.stringify(recorded, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({
  rows: manifest.rows, combined: manifest.combinedRows,
  broadSha: manifest.sha256.slice(0, 16), combinedCanonical: combinedCanonical.slice(0, 16),
  breakdown: manifest.combinedBreakdown,
})}\n`);
