// Generate the run-13 targeted DP/string skill corpus: 10 families x 8 rows.
// Every reference must pass the suite's own evaluateResponse. The rows are
// audited against the frozen v13 wall and the suite prompts; they are appended
// to the verified run-10 combined corpus (476 rows total). Deterministic,
// seed 20261120.
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { V13_CODE_ITEMS } from "../eval/v13-code-items.mjs";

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
  process.stdout.write("Usage: node train/gen_run13_dp.mjs [--check]\n");
  process.exit(0);
}
const unknown13 = ARGS.find((a) => a !== "--check");
if (unknown13) {
  process.stderr.write(`Why: unknown flag ${unknown13}; a silent fall-through would rewrite data/run13-corpus.manifest.json.\n`);
  process.stderr.write("Fix: node train/gen_run13_dp.mjs [--check]\n");
  process.exit(2);
}
const CHECK13 = ARGS.includes("--check");

const families = [
  {
    family: "edit-distance", cap: "EditDistance",
    spec: "returns the minimum number of single-character insertions, deletions, or replacements that turn a into b; empty strings are allowed.",
    fn: (a, b) => {
      const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
      for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
      for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
      for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
      }
      return dp[a.length][b.length];
    },
    ref: (e) => `function ${e}(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
  }
  return dp[a.length][b.length];
}`,
    samples: [["horse", "ros"], ["intention", "execution"], ["kitten", "sitting"], ["sunday", "saturday"], ["flaw", "lawn"], ["abc", "abc"], ["", "abc"], ["abc", ""], ["book", "back"], ["a", "b"]],
  },
  {
    family: "lcs", cap: "Lcs",
    spec: "returns the length of the longest common subsequence of a and b; empty strings give 0.",
    fn: (a, b) => {
      const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
      for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
        dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
      return dp[a.length][b.length];
    },
    ref: (e) => `function ${e}(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  }
  return dp[a.length][b.length];
}`,
    samples: [["abcde", "ace"], ["abcbdab", "bdcaba"], ["bsbininm", "jmjkbkjkv"], ["oxcpqrsvwf", "shmtulqrypy"], ["abc", "def"], ["", ""], ["a", "a"], ["bl", "yby"], ["abc", "abc"], ["abcd", "efgh"]],
  },
  {
    family: "lis", cap: "Lis",
    spec: "returns the length of the longest strictly increasing subsequence of nums; an empty array gives 0.",
    fn: (nums) => {
      const tails = [];
      for (const value of nums) {
        let lo = 0, hi = tails.length;
        while (lo < hi) { const mid = (lo + hi) >> 1; if (tails[mid] < value) lo = mid + 1; else hi = mid; }
        if (lo === tails.length) tails.push(value); else tails[lo] = value;
      }
      return tails.length;
    },
    ref: (e) => `function ${e}(nums) {
  const tails = [];
  for (const value of nums) {
    let lo = 0, hi = tails.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tails[mid] < value) lo = mid + 1; else hi = mid; }
    if (lo === tails.length) tails.push(value); else tails[lo] = value;
  }
  return tails.length;
}`,
    samples: [[[10, 9, 2, 5, 3, 7, 101, 18]], [[0, 1, 0, 3, 2, 3]], [[4, 10, 4, 3, 8, 9]], [[1, 3, 6, 7, 9, 4, 10, 5, 6]], [[3, 3, 3]], [[1, 2, 3]], [[3, 2, 1]], [[7, 7, 7, 7]], [[1]], [[]]],
  },
  {
    family: "word-break", cap: "WordBreak",
    spec: "returns true when s can be split into words from dict; an empty s returns true and an empty dict only matches an empty s.",
    fn: (s, dict) => {
      const words = new Set(dict);
      const dp = Array(s.length + 1).fill(false);
      dp[0] = true;
      for (let i = 1; i <= s.length; i += 1) for (let j = 0; j < i; j += 1) {
        if (dp[j] && words.has(s.slice(j, i))) { dp[i] = true; break; }
      }
      return dp[s.length];
    },
    ref: (e) => `function ${e}(s, dict) {
  const words = new Set(dict);
  const dp = Array(s.length + 1).fill(false);
  dp[0] = true;
  for (let i = 1; i <= s.length; i += 1) for (let j = 0; j < i; j += 1) {
    if (dp[j] && words.has(s.slice(j, i))) { dp[i] = true; break; }
  }
  return dp[s.length];
}`,
    samples: [["leetcode", ["leet", "code"]], ["applepenapple", ["apple", "pen"]], ["catsandog", ["cats", "dog", "sand", "and", "cat"]], ["aaaa", ["aa", "a"]], ["cars", ["car", "ca", "rs"]], ["bb", ["a", "b", "bbb", "bbbb"]], ["", []], ["a", []], ["a", ["a"]], ["ab", ["a", "b"]]],
  },
  {
    family: "decode-ways", cap: "DecodeWays",
    spec: "counts the ways to decode a digit string where 1-26 map to letters; an empty string has one way and a leading zero has none.",
    fn: (s) => {
      if (!s.length) return 1;
      if (s[0] === "0") return 0;
      const dp = Array(s.length + 1).fill(0);
      dp[0] = 1; dp[1] = 1;
      for (let i = 2; i <= s.length; i += 1) {
        const one = Number(s[i - 1]), two = Number(s.slice(i - 2, i));
        if (one >= 1) dp[i] += dp[i - 1];
        if (two >= 10 && two <= 26) dp[i] += dp[i - 2];
      }
      return dp[s.length];
    },
    ref: (e) => `function ${e}(s) {
  if (!s.length) return 1;
  if (s[0] === "0") return 0;
  const dp = Array(s.length + 1).fill(0);
  dp[0] = 1;
  dp[1] = 1;
  for (let i = 2; i <= s.length; i += 1) {
    const one = Number(s[i - 1]), two = Number(s.slice(i - 2, i));
    if (one >= 1) dp[i] += dp[i - 1];
    if (two >= 10 && two <= 26) dp[i] += dp[i - 2];
  }
  return dp[s.length];
}`,
    samples: [["12"], ["226"], ["0"], ["06"], ["1"], ["10"], ["27"], ["111"], ["100"], [""]],
  },
  {
    family: "knapsack", cap: "Knapsack",
    spec: "returns the largest total value of items with the given weights and values that fit in capacity; empty items give 0.",
    fn: (weights, values, capacity) => {
      const dp = Array(capacity + 1).fill(0);
      for (let i = 0; i < weights.length; i += 1) for (let cap = capacity; cap >= weights[i]; cap -= 1) {
        dp[cap] = Math.max(dp[cap], dp[cap - weights[i]] + values[i]);
      }
      return dp[capacity];
    },
    ref: (e) => `function ${e}(weights, values, capacity) {
  const dp = Array(capacity + 1).fill(0);
  for (let i = 0; i < weights.length; i += 1) for (let cap = capacity; cap >= weights[i]; cap -= 1) {
    dp[cap] = Math.max(dp[cap], dp[cap - weights[i]] + values[i]);
  }
  return dp[capacity];
}`,
    samples: [[[1, 3, 4, 5], [1, 4, 5, 7], 7], [[2, 3], [3, 4], 5], [[1, 2], [1, 2], 3], [[2, 2], [3, 3], 4], [[5], [10], 5], [[1], [2], 1], [[], [], 5], [[3], [30], 2], [[1, 1, 1], [1, 2, 3], 2], [[4, 5, 6], [5, 6, 7], 9]],
  },
  {
    family: "wildcard-match", cap: "WildcardMatch",
    spec: "returns true when s matches pattern p where ? matches one character and * matches any sequence; empty strings are allowed.",
    fn: (s, p) => {
      const dp = Array.from({ length: s.length + 1 }, () => Array(p.length + 1).fill(false));
      dp[0][0] = true;
      for (let j = 1; j <= p.length; j += 1) if (p[j - 1] === "*") dp[0][j] = dp[0][j - 1];
      for (let i = 1; i <= s.length; i += 1) for (let j = 1; j <= p.length; j += 1) {
        const pc = p[j - 1];
        if (pc === "*") dp[i][j] = dp[i - 1][j] || dp[i][j - 1];
        else if (pc === "?" || pc === s[i - 1]) dp[i][j] = dp[i - 1][j - 1];
      }
      return dp[s.length][p.length];
    },
    ref: (e) => `function ${e}(s, p) {
  const dp = Array.from({ length: s.length + 1 }, () => Array(p.length + 1).fill(false));
  dp[0][0] = true;
  for (let j = 1; j <= p.length; j += 1) if (p[j - 1] === "*") dp[0][j] = dp[0][j - 1];
  for (let i = 1; i <= s.length; i += 1) for (let j = 1; j <= p.length; j += 1) {
    const pc = p[j - 1];
    if (pc === "*") dp[i][j] = dp[i - 1][j] || dp[i][j - 1];
    else if (pc === "?" || pc === s[i - 1]) dp[i][j] = dp[i - 1][j - 1];
  }
  return dp[s.length][p.length];
}`,
    samples: [["aa", "a"], ["aa", "*"], ["cb", "?a"], ["adceb", "*a*b"], ["acdcb", "a*c?b"], ["", "*"], ["", "?"], ["abc", "a?c"], ["abc", "a*c"], ["a", "*a"]],
  },
  {
    family: "integer-break", cap: "IntegerBreak",
    spec: "returns the largest product of positive integers that sum to n; n below 2 returns 0.",
    fn: (n) => {
      if (n <= 1) return 0;
      if (n === 2) return 1;
      if (n === 3) return 2;
      let product = 1;
      while (n > 4) { product *= 3; n -= 3; }
      return product * n;
    },
    ref: (e) => `function ${e}(n) {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  if (n === 3) return 2;
  let product = 1;
  while (n > 4) { product *= 3; n -= 3; }
  return product * n;
}`,
    samples: [[2], [3], [4], [5], [6], [7], [8], [9], [10], [1]],
  },
  {
    family: "subarray-sum-k", cap: "SubarraySumK",
    spec: "counts the contiguous subarrays of nums whose sum equals k; an empty array gives 0.",
    fn: (nums, k) => {
      let count = 0, sum = 0;
      const seen = new Map([[0, 1]]);
      for (const value of nums) {
        sum += value;
        count += seen.get(sum - k) || 0;
        seen.set(sum, (seen.get(sum) || 0) + 1);
      }
      return count;
    },
    ref: (e) => `function ${e}(nums, k) {
  let count = 0, sum = 0;
  const seen = new Map([[0, 1]]);
  for (const value of nums) {
    sum += value;
    count += seen.get(sum - k) || 0;
    seen.set(sum, (seen.get(sum) || 0) + 1);
  }
  return count;
}`,
    samples: [[[1, 1, 1], 2], [[1, 2, 3], 3], [[0, 0, 0], 0], [[1], 0], [[1], 1], [[1, -1, 1], 0], [[-1, -1, 1], 0], [[1, 2, 1, 2, 1], 3], [[2, 2, -2, 2], 2], [[], 0]],
  },
  {
    family: "count-bits", cap: "CountBits",
    spec: "returns an array where index i is the number of 1 bits in i for every i from 0 to n inclusive.",
    fn: (n) => {
      const out = Array(n + 1).fill(0);
      for (let i = 1; i <= n; i += 1) out[i] = out[i >> 1] + (i & 1);
      return out;
    },
    ref: (e) => `function ${e}(n) {
  const out = Array(n + 1).fill(0);
  for (let i = 1; i <= n; i += 1) out[i] = out[i >> 1] + (i & 1);
  return out;
}`,
    samples: [[0], [1], [2], [3], [4], [5], [6], [7], [8], [10]],
  },
];

const suite = await import(duck("benchmarks/suite.mjs"));
const suitePrompts = new Set(suite.PROMPTS.map((p) => norm(p.prompt)));
const v13Ids = new Set(V13_CODE_ITEMS.map((item) => item.id));
const v13Prompts = new Set(V13_CODE_ITEMS.map((item) => norm(item.prompt)));
const rows = [];
for (const family of families) {
  for (let i = 0; i < 8; i += 1) {
    const entry = `dp${family.cap}${i}`;
    const first = family.samples[i];
    const second = family.samples[(i + 1) % family.samples.length];
    const third = family.samples[(i + 5) % family.samples.length];
    const cases = [
      c(first, family.fn(...first)),
      c(second, family.fn(...second)),
      c(third, family.fn(...third)),
    ];
    const row = {
      id: `syn-dp-${family.family}-${i}`,
      family: family.family,
      prompt: `Write a JavaScript function named ${entry} that ${family.spec} Reply with code only.`,
      text: family.ref(entry),
      checks: [{ type: "jsTests", entry, cases }],
    };
    if (suitePrompts.has(norm(row.prompt))) throw new Error(`${row.id} collides with a suite prompt`);
    if (v13Ids.has(row.id) || v13Prompts.has(norm(row.prompt))) throw new Error(`${row.id} collides with v13`);
    const ev = await suite.evaluateResponse({ checks: row.checks }, row.text);
    if (ev.passed !== ev.total) throw new Error(`${row.id} reference fails ${ev.passed}/${ev.total}`);
    rows.push(row);
  }
}
if (rows.length !== 80) throw new Error(`dp corpus has ${rows.length} rows, expected 80`);

const run10 = JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", "run10.combined.json"), "utf8"));
const combined = [...run10, ...rows];
if (run10.length !== 396) throw new Error(`unexpected run-10 corpus: ${run10.length}`);
const code = run10.filter((row) => !String(row.id).startsWith("syn-"));
const retention = run10.filter((row) => String(row.id).startsWith("syn-ret-"));
const broad = run10.filter((row) => String(row.id).startsWith("syn-broad-"));
const dpText = `${JSON.stringify(rows, null, 2)}\n`;
const combinedText = `${JSON.stringify(combined, null, 2)}\n`;
const combinedCanonical = sha(JSON.stringify(combined.map((row) => [row.id, row.text])));
const manifest = {
  schema: 1,
  version: "crucible-dp-v1",
  seed: 20261120,
  rows: rows.length,
  families: Object.fromEntries(families.map((family) => [family.family, 8])),
  sha256: sha(dpText),
  combinedRows: combined.length,
  combinedBreakdown: { code: code.length, retention: retention.length, broad: broad.length, dp: rows.length },
  combinedSha256: sha(combinedText),
  combinedCanonicalSha256: combinedCanonical,
  combinedFile: "run13.combined.json",
  source: "run-10 combined corpus plus 80 targeted DP/string synthetic rows",
};

if (CHECK13) {
  const existing = JSON.parse(await readFile(path.join(ROOT, "data", "run13-corpus.manifest.json"), "utf8"));
  // The container bytes of the original combined file were never committed; the
  // reproducible identity is the canonical id/text projection the trainer hashes.
  const ok = existing.sha256 === manifest.sha256
    && existing.rows === manifest.rows
    && existing.combinedRows === manifest.combinedRows
    && JSON.stringify(existing.combinedBreakdown) === JSON.stringify(manifest.combinedBreakdown)
    && existing.combinedCanonicalSha256 === combinedCanonical;
  if (!ok) {
    console.error("Why: run-13 corpus drifted from the manifest (or the manifest lacks combinedCanonicalSha256).");
    process.exit(1);
  }
  process.stdout.write(`[run13:check] ok ${manifest.rows} rows / ${manifest.combinedRows} combined canonical ${combinedCanonical.slice(0, 8)}\n`);
  process.exit(0);
}

await mkdir(path.join(ROOT, "runs", "corpus"), { recursive: true });
await writeFile(path.join(ROOT, "runs", "corpus", "run13.dp.json"), dpText, "utf8");
await writeFile(path.join(ROOT, "runs", "corpus", "run13.combined.json"), combinedText, "utf8");
const manifestPath = path.join(ROOT, "data", "run13-corpus.manifest.json");
let previous = null;
try {
  previous = JSON.parse(await readFile(manifestPath, "utf8"));
} catch {}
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
  dpSha: manifest.sha256.slice(0, 16), combinedSha: manifest.combinedSha256.slice(0, 16),
  breakdown: manifest.combinedBreakdown,
})}\n`);
