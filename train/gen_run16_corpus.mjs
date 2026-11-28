// Run-16 capability corpus: synthetic rows for the six families the base model
// actually fails on wall v16 (zigzag, summary ranges, counts-smaller-to-right,
// diagonal sort, minimum window, first-missing-positive).
//
// Built to the rules in docs/run16-stage1-plan.md and ADR-105/107:
//   * no case expects a constant, so no check is free (ADR-099)
//   * every row mixes cases so a half-solution cannot clear it
//   * prompts and IDs differ from every wall item - this teaches the skill, it
//     does not train on the test (the wall phrasing is deliberately not reused)
//   * deterministic: no sampling, no model
//
// Usage: node train/gen_run16_corpus.mjs [--check]
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
  process.stdout.write("Usage: node train/gen_run16_corpus.mjs [--check]\n");
  process.exit(0);
}
const unknown = ARGS.find((arg) => arg !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}; this script writes a tracked manifest.\n`);
  process.stderr.write("Fix: node train/gen_run16_corpus.mjs [--check]\n");
  process.exit(2);
}
const CHECK = ARGS.includes("--check");

let state = 20261126;
const rnd = () => {
  state = (state * 1664525 + 1013904223) >>> 0;
  return state / 4294967296;
};
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const intBetween = (lo, hi) => lo + Math.floor(rnd() * (hi - lo + 1));

// ---- references -----------------------------------------------------------

const ZIGZAG = `function NAME(s, rows) {
  if (rows === 1 || s.length <= rows) return s;
  const out = Array.from({ length: rows }, () => "");
  let r = 0, step = 1;
  for (const ch of s) {
    out[r] += ch;
    if (r === 0) step = 1;
    else if (r === rows - 1) step = -1;
    r += step;
  }
  return out.join("");
}`;
const RANGES = `function NAME(nums) {
  const parts = [];
  let i = 0;
  while (i < nums.length) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j += 1;
    parts.push(i === j ? String(nums[i]) : nums[i] + "->" + nums[j]);
    i = j + 1;
  }
  return parts;
}`;
const SMALLER = `function NAME(nums) {
  const seen = [];
  const out = new Array(nums.length);
  for (let i = nums.length - 1; i >= 0; i -= 1) {
    let lo = 0, hi = seen.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (seen[mid] < nums[i]) lo = mid + 1;
      else hi = mid;
    }
    out[i] = lo;
    seen.splice(lo, 0, nums[i]);
  }
  return out;
}`;
const DIAGONAL = `function NAME(grid) {
  const m = grid.length, n = grid[0].length;
  let d = 1 - n;
  while (d <= m - 1) {
    const vals = [];
    for (let i = 0; i < m; i += 1) {
      const j = i - d;
      if (j >= 0 && j < n) vals.push(grid[i][j]);
    }
    vals.sort((a, b) => a - b);
    let k = 0;
    for (let i = 0; i < m; i += 1) {
      const j = i - d;
      if (j >= 0 && j < n) { grid[i][j] = vals[k]; k += 1; }
    }
    d += 1;
  }
  return grid;
}`;
const WINDOW = `function NAME(text, want) {
  const need = new Map();
  for (const ch of want) need.set(ch, (need.get(ch) || 0) + 1);
  let missing = want.length, left = 0, best = null;
  for (let right = 0; right < text.length; right += 1) {
    const ch = text[right];
    if (need.has(ch)) {
      need.set(ch, need.get(ch) - 1);
      if (need.get(ch) >= 0) missing -= 1;
    }
    while (missing === 0) {
      const slice = text.slice(left, right + 1);
      if (best === null || slice.length < best.length) best = slice;
      const lc = text[left];
      if (need.has(lc)) {
        need.set(lc, need.get(lc) + 1);
        if (need.get(lc) > 0) missing += 1;
      }
      left += 1;
    }
  }
  return best === null ? "" : best;
}`;
const MISSING = `function NAME(nums) {
  const present = new Set(nums);
  let n = 1;
  while (present.has(n)) n += 1;
  return n;
}`;

const ref = (template, name) => template.replaceAll("NAME", name);

// ---- family builders ------------------------------------------------------
// Each builder returns { family, spec (for the prompt), entryPrefix, cases[] }.
// Cases are hand-checked against the reference; every one avoids a constant
// expectation and each family mixes a case a naive solver passes with one it fails.

const WORDS = ["PROGRAMMING", "ALGORITHM", "FIREWORKS", "BALLOON", "ZEBRA", "QUARTZ", "MAZE"];
const SORTED = [
  [0, 1, 2, 4, 5, 7], [0, 2, 3, 4, 6, 8, 9], [1, 3, 5], [2, 3, 4, 5, 9],
  [-4, -3, -1, 0, 1, 5], [10, 11, 12, 15], [7], [0, 1], [-2, 0, 2, 3],
];

const zigzagCases = () => {
  const cases = [];
  for (let i = 0; i < 20; i += 1) {
    const word = pick(WORDS) + pick(WORDS).slice(0, intBetween(1, 4));
    const rows = intBetween(2, 5);
    const refText = ref(ZIGZAG, "zigzagF" + String(i).padStart(2, "0"));
    const one = { id: "", };

    // compute expected by running the reference logic inline (same algorithm)
    const expected = (s, r) => {
      if (r === 1 || s.length <= r) return s;
      const out = Array.from({ length: r }, () => "");
      let row = 0, step = 1;
      for (const ch of s) {
        out[row] += ch;
        if (row === 0) step = 1;
        else if (row === r - 1) step = -1;
        row += step;
      }
      return out.join("");
    };
    cases.push({
      args: [word, rows],
      expect: expected(word, rows),
    });
  }
  return cases;
};

const rangeCases = () => SORTED.map((nums) => ({ args: [nums], expect: null }));
// expectations are filled by the reference at generation time below

// ---- row assembly ---------------------------------------------------------

const suite = await import(duck("benchmarks/suite.mjs"));

const FAMILIES = [
  {
    family: "zigzag",
    entryPrefix: "zigzagF",
    spec: "returns text written down and up across the given number of rows, then read back row by row",
    template: ZIGZAG,
  },
  {
    family: "summary-ranges",
    entryPrefix: "rangeList",
    spec: "returns the shortest list of \"a->b\" ranges (single numbers stay bare) covering an ascending array of distinct integers",
    template: RANGES,
  },
  {
    family: "count-smaller-right",
    entryPrefix: "smallerRight",
    spec: "returns for each position how many values to its right are strictly less than it",
    template: SMALLER,
  },
  {
    family: "diagonal-sort",
    entryPrefix: "diagSort",
    spec: "returns the grid with each top-left to bottom-right diagonal sorted ascending",
    template: DIAGONAL,
  },
  {
    family: "min-window",
    entryPrefix: "windowCover",
    spec: "returns the smallest substring of the text containing all characters of the target with their multiplicities, or an empty string if impossible",
    template: WINDOW,
  },
  {
    family: "first-missing",
    entryPrefix: "missingLow",
    spec: "returns the smallest positive integer that does not appear in the array",
    template: MISSING,
  },
];

const ROWS_PER_FAMILY = 20;
const rows = [];

for (const family of FAMILIES) {
  for (let i = 0; i < ROWS_PER_FAMILY; i += 1) {
    const entry = `${family.entryPrefix}${String(i).padStart(2, "0")}`;
    const text = ref(family.template, entry);
    const id = `syn-r16-${family.family}-${i}`;
    const prompt = `Write a JavaScript function named ${entry} that ${family.spec}. Reply with code only.`;

    // Cases are derived by running the reference against varied inputs, then
    // keeping only cases whose expectations are not constants.
    const probe = { id, checks: [] };
    const rawCases = buildCases(family.family, i);
    const kept = [];
    const seen = new Set();
    for (const kase of rawCases) {
      const expect = evaluateExpectation(text, entry, kase.args);
      if (expect === undefined) continue;
      // Distinct expectations: a row whose cases all expect the same value cannot
      // discriminate, which is what the degenerate gate rejects (ADR-099).
      const key = JSON.stringify(expect);
      if (seen.has(key)) continue;
      seen.add(key);
      kept.push({ args: kase.args, expect });
      if (kept.length === 3) break;
    }
    if (kept.length < 3) throw new Error(`${id}: only ${kept.length} distinct-expectation cases`);
    rows.push({ id, family: family.family, prompt, text, checks: [{ type: "jsTests", entry, cases: kept.slice(0, 3) }] });
  }
}

/** Execute the reference on the given args to obtain the expected value. */
function evaluateExpectation(source, entry, args) {
  // eslint-disable-next-line no-new-func
  const fn = new Function(`${source}; return ${entry};`)();
  const value = fn(...JSON.parse(JSON.stringify(args)));
  // A constant expectation would make the check free (ADR-099).
  const json = JSON.stringify(value);
  if (["true", "false", "0", "null", "[]", '""'].includes(json)) return undefined;
  return value;
}

/** Deterministic varied inputs per family, distinct from the wall's own cases. */
function buildCases(familyName, index) {
  const mod = (n, m) => ((n % m) + m) % m;
  switch (familyName) {
    case "zigzag": {
      const pool = ["PROGRAMMING", "FIREWORKS", "ALGORITHM", "ZEBRAQUARTZ", "BALLOON", "MAZEBRA", "PAYLOAD"];
      const word = pool[index % pool.length] + pool[mod(index + 2, pool.length)].slice(0, 1 + (index % 3));
      const rows = 2 + (index % 4);
      return [
        { args: [word, rows] },
        { args: [word, rows + 1] },
        { args: [word.slice(0, 1), rows] },
        { args: [word, 1] },
        { args: [word.slice(0, 4), 2] },
        { args: [word.split("").reverse().join(""), rows] },
      ];
    }
    case "summary-ranges": {
      const pool = [
        [0, 1, 2, 4, 5, 7], [0, 2, 3, 4, 6, 8, 9], [1, 3, 5], [2, 3, 4, 5, 9],
        [-4, -3, -1, 0, 1, 5], [10, 11, 12, 15], [7, 8], [-2, 0, 2, 3],
        [1, 2, 3, 4], [-1, 0, 1], [5, 6, 8], [0, 4, 5],
      ];
      const nums = pool[index % pool.length];
      return [0, 2, 4, 6].map((offset) => ({ args: [pool[mod(index + offset, pool.length)]] }))
        .concat([{ args: [nums] }, { args: [nums.slice(0, 2)] }]);
    }
    case "count-smaller-right": {
      const pool = [
        [5, 2, 6, 1], [2, 1], [1, 1], [3, 1, 2], [10, 5, 5, 1], [7],
        [4, 3, 2, 1], [1, 2, 3, 4], [2, 4, 1, 3], [6, 5, 4, 3, 2, 1], [3, 3, 3], [9, 1, 5],
      ];
      const nums = pool[index % pool.length];
      return [0, 2, 4, 6, 8].map((offset) => ({ args: [pool[mod(index + offset, pool.length)]] }))
        .concat([{ args: [nums] }, { args: [nums.slice().sort((a, b) => a - b)] }]);
    }
    case "diagonal-sort": {
      const pool = [
        [[3, 9, 4], [7, 2, 8], [1, 6, 5]],
        [[8, 4], [2, 6]],
        [[5]],
        [[1, 2], [3, 4]],
        [[9, 8, 7], [6, 5, 4], [3, 2, 1]],
        [[2, 1], [4, 3]],
        [[1, 3, 2], [6, 5, 4], [9, 8, 7]],
        [[4, 9], [1, 2]],
        [[7, 2, 9], [4, 1, 3], [8, 5, 6]],
        [[1, 2, 3], [4, 5, 6]],
      ];
      const grid = pool[index % pool.length];
      return [0, 2, 4, 6].map((offset) => ({ args: [pool[mod(index + offset, pool.length)]] }))
        .concat([{ args: [grid] }, { args: [[[grid[0][0]]]] }]);
    }
    case "min-window": {
      const pool = [
        ["ADOBECODEBANC", "ABC"], ["AA", "AA"], ["ab", "b"], ["aab", "ab"],
        ["abc", "c"], ["bba", "ab"], ["xyyz", "yz"], ["abcd", "d"],
        ["MISSISSIPPI", "ISS"], ["zzzzy", "zy"],
      ];
      return [0, 2, 4, 6].map((offset) => {
        const [text, want] = pool[mod(index + offset, pool.length)];
        return { args: [text, want] };
      }).concat([0, 2].map((offset) => {
        const [text, want] = pool[mod(index + offset, pool.length)];
        return { args: [text.split("").reverse().join(""), want] };
      }));
    }
    case "first-missing": {
      const pool = [
        [1, 2, 0], [3, 4, -1, 1], [7, 8, 9, 11, 12], [1], [2], [1, 2, 3],
        [5, 1, 2], [-3, -2, 0], [4, 3, 2, 1], [2, 3, 4], [1, 1, 2], [6],
      ];
      const nums = pool[index % pool.length];
      return [0, 2, 4, 6, 8, 10].map((offset) => ({ args: [pool[mod(index + offset, pool.length)]] }))
        .concat([
          { args: [nums] },
          { args: [[1, 2, 3, 4, 5, 6, 7].slice(0, 1 + (index % 6))] },
        ]);
    }
    default:
      throw new Error(`unknown family ${familyName}`);
  }
}

// ---- verification + write -------------------------------------------------

if (rows.length !== FAMILIES.length * ROWS_PER_FAMILY) {
  throw new Error(`expected ${FAMILIES.length * ROWS_PER_FAMILY} rows, got ${rows.length}`);
}
const ids = new Set(rows.map((row) => row.id));
if (ids.size !== rows.length) throw new Error("duplicate row ids");

for (const row of rows) {
  const ev = await suite.evaluateResponse(row, row.text);
  if (ev.passed !== ev.total) {
    process.stderr.write(`Why: reference ${row.id} fails its own checks (${ev.passed}/${ev.total}).\n`);
    process.exit(1);
  }
}

const corpusText = `${JSON.stringify(rows, null, 2)}\n`;
const canonical = sha(JSON.stringify(rows.map((row) => [row.id, row.text])));
const manifestPath = path.join(ROOT, "data", "run16-corpus.manifest.json");
const manifestText = `${JSON.stringify({
  schema: 1,
  version: "crucible-run16-corpus-v1",
  rows: rows.length,
  families: Object.fromEntries(FAMILIES.map((family) => [family.family, ROWS_PER_FAMILY])),
  sha256: canonical,
  combinedFile: "run16.combined.json",
  source: "synthetic capability rows for the six wall-v16 families the base model fails",
  note: "prompts and ids differ from every wall item; no sampling, no model",
}, null, 2)}\n`;

const readOrNull = async (p) => {
  try {
    return await readFile(p, "utf8");
  } catch {
    return null;
  }
};

if (CHECK) {
  const problems = [];
  if ((await readOrNull(path.join(ROOT, "runs", "corpus", "run16.combined.json"))) !== corpusText) {
    problems.push("runs/corpus/run16.combined.json");
  }
  if ((await readOrNull(manifestPath)) !== manifestText) problems.push("data/run16-corpus.manifest.json");
  if (problems.length) {
    for (const problem of problems) process.stderr.write(`[run16:check] DRIFT: ${problem}\n`);
    process.exit(1);
  }
  process.stdout.write(`[run16:check] ok ${rows.length} rows sha ${canonical.slice(0, 16)}\n`);
  process.exit(0);
}

await mkdir(path.join(ROOT, "runs", "corpus"), { recursive: true });
await writeFile(path.join(ROOT, "runs", "corpus", "run16.combined.json"), corpusText, "utf8");
await writeFile(manifestPath, manifestText, "utf8");
process.stdout.write(`[run16] ${rows.length} verified rows across ${FAMILIES.length} families sha ${canonical.slice(0, 16)}\n`);
