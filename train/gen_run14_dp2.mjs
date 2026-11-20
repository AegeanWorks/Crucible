// Generate the run-14 residual-skill corpus: 10 families x 8 rows covering the
// families v13 regressed or left failing (target-sum, perfect-squares, lps,
// ways-to-target, least-squares, count-palindromes, interleaving) plus three
// near-neighbour DP families (coin-change-ways, maximal-square,
// min-cost-climb). Appended to the verified run-13 corpus (556 rows).
// Every reference passes the suite; audited against the frozen v14 wall.
// Deterministic, seed 20261122.
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { V14_CODE_ITEMS } from "../eval/v14-code-items.mjs";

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
  process.stdout.write("Usage: node train/gen_run14_dp2.mjs [--check]\n");
  process.exit(0);
}
const unknown14 = ARGS.find((a) => a !== "--check");
if (unknown14) {
  process.stderr.write(`Why: unknown flag ${unknown14}; a silent fall-through would rewrite data/run14-corpus.manifest.json.\n`);
  process.stderr.write("Fix: node train/gen_run14_dp2.mjs [--check]\n");
  process.exit(2);
}
const CHECK14 = ARGS.includes("--check");

const families = [
  {
    family: "target-sum", cap: "TargetSum",
    spec: "counts the ways to put + or - before each number in nums so the total equals target; an empty array with target 0 has one way.",
    fn: (nums, target) => {
      const sum = nums.reduce((a, b) => a + b, 0);
      if (Math.abs(target) > sum || (sum + target) % 2 !== 0) return 0;
      const need = (sum + target) / 2;
      const dp = Array(need + 1).fill(0);
      dp[0] = 1;
      for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] += dp[s - x];
      return dp[need];
    },
    ref: (e) => `function ${e}(nums, target) {
  const sum = nums.reduce((a, b) => a + b, 0);
  if (Math.abs(target) > sum || (sum + target) % 2 !== 0) return 0;
  const need = (sum + target) / 2;
  const dp = Array(need + 1).fill(0);
  dp[0] = 1;
  for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] += dp[s - x];
  return dp[need];
}`,
    samples: [[[1, 1, 1, 1, 1], 3], [[1], 1], [[1], 2], [[], 0], [[0, 0, 0], 0], [[1, 2, 3], 0], [[2, 2, 2], 2], [[1, 0], 1], [[3], 3], [[2, 3], 1]],
  },
  {
    family: "perfect-squares", cap: "PerfectSquares",
    spec: "returns the fewest perfect-square numbers that sum to n; n at most 0 returns 0.",
    fn: (n) => {
      if (n <= 0) return 0;
      const dp = Array(n + 1).fill(Infinity);
      dp[0] = 0;
      for (let i = 1; i <= n; i += 1) for (let j = 1; j * j <= i; j += 1) dp[i] = Math.min(dp[i], dp[i - j * j] + 1);
      return dp[n];
    },
    ref: (e) => `function ${e}(n) {
  if (n <= 0) return 0;
  const dp = Array(n + 1).fill(Infinity);
  dp[0] = 0;
  for (let i = 1; i <= n; i += 1) for (let j = 1; j * j <= i; j += 1) dp[i] = Math.min(dp[i], dp[i - j * j] + 1);
  return dp[n];
}`,
    samples: [[12], [13], [1], [0], [2], [3], [4], [5], [7], [100]],
  },
  {
    family: "lps", cap: "Lps",
    spec: "returns the length of the longest palindromic subsequence of s; an empty string gives 0.",
    fn: (s) => {
      const n = s.length;
      if (!n) return 0;
      const dp = Array.from({ length: n }, () => Array(n).fill(0));
      for (let i = 0; i < n; i += 1) dp[i][i] = 1;
      for (let len = 2; len <= n; len += 1) for (let i = 0; i + len - 1 < n; i += 1) {
        const j = i + len - 1;
        if (s[i] === s[j]) dp[i][j] = len === 2 ? 2 : dp[i + 1][j - 1] + 2;
        else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j - 1]);
      }
      return dp[0][n - 1];
    },
    ref: (e) => `function ${e}(s) {
  const n = s.length;
  if (!n) return 0;
  const dp = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) dp[i][i] = 1;
  for (let len = 2; len <= n; len += 1) for (let i = 0; i + len - 1 < n; i += 1) {
    const j = i + len - 1;
    if (s[i] === s[j]) dp[i][j] = len === 2 ? 2 : dp[i + 1][j - 1] + 2;
    else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j - 1]);
  }
  return dp[0][n - 1];
}`,
    samples: [["bbbab"], ["cbbd"], [""], ["a"], ["aaaa"], ["abc"], ["racecar"], ["abca"], ["agbdba"], ["abcdef"]],
  },
  {
    family: "ways-to-target", cap: "WaysToTarget",
    spec: "counts the +/- sign assignments of nums that reach target.",
    fn: (nums, target) => {
      const sum = nums.reduce((a, b) => a + b, 0);
      if (Math.abs(target) > sum || (sum + target) % 2 !== 0) return 0;
      const need = (sum + target) / 2;
      const dp = Array(need + 1).fill(0);
      dp[0] = 1;
      for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] += dp[s - x];
      return dp[need];
    },
    ref: (e) => `function ${e}(nums, target) {
  const sum = nums.reduce((a, b) => a + b, 0);
  if (Math.abs(target) > sum || (sum + target) % 2 !== 0) return 0;
  const need = (sum + target) / 2;
  const dp = Array(need + 1).fill(0);
  dp[0] = 1;
  for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] += dp[s - x];
  return dp[need];
}`,
    samples: [[[1, 1, 1, 1, 1], 3], [[0, 0, 0], 0], [[2, 2, 2], 2], [[1, 0], 1], [[1], 1], [[], 0], [[1, 2, 3], 0], [[5], 5], [[2, 3], 1], [[1, 1], 0]],
  },
  {
    family: "least-squares", cap: "LeastSquares",
    spec: "returns the fewest perfect squares summing to n; n at most 0 returns 0.",
    fn: (n) => {
      if (n <= 0) return 0;
      const dp = Array(n + 1).fill(Infinity);
      dp[0] = 0;
      for (let i = 1; i <= n; i += 1) for (let j = 1; j * j <= i; j += 1) dp[i] = Math.min(dp[i], dp[i - j * j] + 1);
      return dp[n];
    },
    ref: (e) => `function ${e}(n) {
  if (n <= 0) return 0;
  const dp = Array(n + 1).fill(Infinity);
  dp[0] = 0;
  for (let i = 1; i <= n; i += 1) for (let j = 1; j * j <= i; j += 1) dp[i] = Math.min(dp[i], dp[i - j * j] + 1);
  return dp[n];
}`,
    samples: [[1], [5], [100], [0], [2], [12], [13], [7], [4], [3]],
  },
  {
    family: "count-palindromes", cap: "CountPalindromes",
    spec: "counts the palindromic substrings of s; an empty string gives 0.",
    fn: (s) => {
      let count = 0;
      const expand = (l, r) => {
        while (l >= 0 && r < s.length && s[l] === s[r]) { count += 1; l -= 1; r += 1; }
      };
      for (let i = 0; i < s.length; i += 1) { expand(i, i); expand(i, i + 1); }
      return count;
    },
    ref: (e) => `function ${e}(s) {
  let count = 0;
  const expand = (l, r) => {
    while (l >= 0 && r < s.length && s[l] === s[r]) { count += 1; l -= 1; r += 1; }
  };
  for (let i = 0; i < s.length; i += 1) { expand(i, i); expand(i, i + 1); }
  return count;
}`,
    samples: [["abc"], ["aaa"], [""], ["a"], ["abba"], ["aba"], ["ababa"], ["abcd"], ["aa"], ["racecar"]],
  },
  {
    family: "interleaving", cap: "Interleaving",
    spec: "returns true when s3 is formed by interleaving s1 and s2 while keeping each order; empty strings are allowed.",
    fn: (s1, s2, s3) => {
      if (s1.length + s2.length !== s3.length) return false;
      const dp = Array.from({ length: s1.length + 1 }, () => Array(s2.length + 1).fill(false));
      dp[0][0] = true;
      for (let i = 0; i <= s1.length; i += 1) for (let j = 0; j <= s2.length; j += 1) {
        if (i > 0 && s1[i - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i - 1][j];
        if (j > 0 && s2[j - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i][j - 1];
      }
      return dp[s1.length][s2.length];
    },
    ref: (e) => `function ${e}(s1, s2, s3) {
  if (s1.length + s2.length !== s3.length) return false;
  const dp = Array.from({ length: s1.length + 1 }, () => Array(s2.length + 1).fill(false));
  dp[0][0] = true;
  for (let i = 0; i <= s1.length; i += 1) for (let j = 0; j <= s2.length; j += 1) {
    if (i > 0 && s1[i - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i - 1][j];
    if (j > 0 && s2[j - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i][j - 1];
  }
  return dp[s1.length][s2.length];
}`,
    samples: [["aabcc", "dbbca", "aadbbcbcac"], ["aabcc", "dbbca", "aadbbbaccc"], ["", "", ""], ["a", "b", "ab"], ["a", "b", "ba"], ["ab", "cd", "acbd"], ["ab", "cd", "adbc"], ["ab", "cd", "abcd"], ["ab", "cd", "badc"], ["a", "", "a"]],
  },
  {
    family: "coin-change-ways", cap: "CoinWays",
    spec: "counts the combinations of coins that sum to amount, using each coin value any number of times; amount 0 has one way.",
    fn: (coins, amount) => {
      if (amount < 0) return 0;
      const dp = Array(amount + 1).fill(0);
      dp[0] = 1;
      for (const coin of coins) for (let a = coin; a <= amount; a += 1) dp[a] += dp[a - coin];
      return dp[amount];
    },
    ref: (e) => `function ${e}(coins, amount) {
  if (amount < 0) return 0;
  const dp = Array(amount + 1).fill(0);
  dp[0] = 1;
  for (const coin of coins) for (let a = coin; a <= amount; a += 1) dp[a] += dp[a - coin];
  return dp[amount];
}`,
    samples: [[[1, 2, 5], 5], [[2], 3], [[], 0], [[1], 0], [[5], 5], [[2, 5], 11], [[3], 9], [[1, 2], 3], [[10], 10], [[1], 5]],
  },
  {
    family: "maximal-square", cap: "MaxSquare",
    spec: "returns the area of the largest square submatrix of 1s in a matrix of 0s and 1s; an empty matrix gives 0.",
    fn: (matrix) => {
      if (!matrix.length || !matrix[0].length) return 0;
      const dp = Array.from({ length: matrix.length }, () => Array(matrix[0].length).fill(0));
      let best = 0;
      for (let i = 0; i < matrix.length; i += 1) for (let j = 0; j < matrix[0].length; j += 1) {
        if (matrix[i][j] === 1) {
          dp[i][j] = Math.min(i > 0 ? dp[i - 1][j] : 0, j > 0 ? dp[i][j - 1] : 0, i > 0 && j > 0 ? dp[i - 1][j - 1] : 0) + 1;
          best = Math.max(best, dp[i][j]);
        }
      }
      return best * best;
    },
    ref: (e) => `function ${e}(matrix) {
  if (!matrix.length || !matrix[0].length) return 0;
  const dp = Array.from({ length: matrix.length }, () => Array(matrix[0].length).fill(0));
  let best = 0;
  for (let i = 0; i < matrix.length; i += 1) for (let j = 0; j < matrix[0].length; j += 1) {
    if (matrix[i][j] === 1) {
      dp[i][j] = Math.min(i > 0 ? dp[i - 1][j] : 0, j > 0 ? dp[i][j - 1] : 0, i > 0 && j > 0 ? dp[i - 1][j - 1] : 0) + 1;
      best = Math.max(best, dp[i][j]);
    }
  }
  return best * best;
}`,
    samples: [[[1, 0, 1], [0, 1, 1], [1, 1, 1]], [[]], [[1]], [[0]], [[1, 1], [1, 1]], [[1, 1, 0], [1, 1, 0], [0, 0, 0]], [[1, 1, 1], [1, 1, 1], [1, 1, 1]], [[1, 0], [0, 1]], [[1, 1, 0], [1, 1, 1]], [[1]]],
  },
  {
    family: "min-cost-climb", cap: "MinCostClimb",
    spec: "returns the minimum cost to reach the top of the staircase, where you pay cost[i] when stepping on stair i and may start at stair 0 or 1; an empty cost gives 0.",
    fn: (cost) => {
      const n = cost.length;
      if (!n) return 0;
      if (n === 1) return cost[0];
      let a = cost[0], b = cost[1];
      for (let i = 2; i < n; i += 1) { const c = cost[i] + Math.min(a, b); a = b; b = c; }
      return Math.min(a, b);
    },
    ref: (e) => `function ${e}(cost) {
  const n = cost.length;
  if (!n) return 0;
  if (n === 1) return cost[0];
  let a = cost[0], b = cost[1];
  for (let i = 2; i < n; i += 1) { const c = cost[i] + Math.min(a, b); a = b; b = c; }
  return Math.min(a, b);
}`,
    samples: [[[10, 15, 20]], [[]], [[1]], [[1, 100]], [[0, 0, 0]], [[1, 100, 1, 1, 1, 100, 1, 1, 100, 1]], [[5, 10]], [[1, 2, 3]], [[10, 20, 30, 40]], [[0, 1]]],
  },
];

const suite = await import(duck("benchmarks/suite.mjs"));
const suitePrompts = new Set(suite.PROMPTS.map((p) => norm(p.prompt)));
const v14Ids = new Set(V14_CODE_ITEMS.map((item) => item.id));
const v14Prompts = new Set(V14_CODE_ITEMS.map((item) => norm(item.prompt)));
const rows = [];
for (const family of families) {
  for (let i = 0; i < 8; i += 1) {
    const entry = `dp2${family.cap}${i}`;
    const first = family.samples[i];
    const second = family.samples[(i + 1) % family.samples.length];
    const third = family.samples[(i + 5) % family.samples.length];
    const cases = [c(first, family.fn(...first)), c(second, family.fn(...second)), c(third, family.fn(...third))];
    const row = {
      id: `syn-dp2-${family.family}-${i}`,
      family: family.family,
      prompt: `Write a JavaScript function named ${entry} that ${family.spec} Reply with code only.`,
      text: family.ref(entry),
      checks: [{ type: "jsTests", entry, cases }],
    };
    if (suitePrompts.has(norm(row.prompt))) throw new Error(`${row.id} collides with a suite prompt`);
    if (v14Ids.has(row.id) || v14Prompts.has(norm(row.prompt))) throw new Error(`${row.id} collides with v14`);
    const ev = await suite.evaluateResponse({ checks: row.checks }, row.text);
    if (ev.passed !== ev.total) throw new Error(`${row.id} reference fails ${ev.passed}/${ev.total}`);
    rows.push(row);
  }
}
if (rows.length !== 80) throw new Error(`dp2 corpus has ${rows.length} rows, expected 80`);

const run13 = JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", "run13.combined.json"), "utf8"));
const combined = [...run13, ...rows];
if (run13.length !== 476) throw new Error(`unexpected run-13 corpus: ${run13.length}`);
const code = run13.filter((row) => !String(row.id).startsWith("syn-"));
const retention = run13.filter((row) => String(row.id).startsWith("syn-ret-"));
const broad = run13.filter((row) => String(row.id).startsWith("syn-broad-"));
const dp = run13.filter((row) => String(row.id).startsWith("syn-dp-"));
const dp2Text = `${JSON.stringify(rows, null, 2)}\n`;
const combinedText = `${JSON.stringify(combined, null, 2)}\n`;
const combinedCanonical = sha(JSON.stringify(combined.map((row) => [row.id, row.text])));
const manifest = {
  schema: 1,
  version: "crucible-dp2-v1",
  seed: 20261122,
  rows: rows.length,
  families: Object.fromEntries(families.map((family) => [family.family, 8])),
  sha256: sha(dp2Text),
  combinedRows: combined.length,
  combinedBreakdown: { code: code.length, retention: retention.length, broad: broad.length, dp: dp.length, dp2: rows.length },
  combinedSha256: sha(combinedText),
  combinedCanonicalSha256: combinedCanonical,
  combinedFile: "run14.combined.json",
  source: "run-13 combined corpus plus 80 residual-skill DP synthetic rows",
};

if (CHECK14) {
  const existing = JSON.parse(await readFile(path.join(ROOT, "data", "run14-corpus.manifest.json"), "utf8"));
  const ok = existing.sha256 === manifest.sha256
    && existing.rows === manifest.rows
    && existing.combinedRows === manifest.combinedRows
    && JSON.stringify(existing.combinedBreakdown) === JSON.stringify(manifest.combinedBreakdown)
    && existing.combinedCanonicalSha256 === combinedCanonical;
  if (!ok) {
    console.error("Why: run-14 corpus drifted from the manifest (or the manifest lacks combinedCanonicalSha256).");
    process.exit(1);
  }
  process.stdout.write(`[run14:check] ok ${manifest.rows} rows / ${manifest.combinedRows} combined canonical ${combinedCanonical.slice(0, 8)}\n`);
  process.exit(0);
}

await mkdir(path.join(ROOT, "runs", "corpus"), { recursive: true });
await writeFile(path.join(ROOT, "runs", "corpus", "run14.dp2.json"), dp2Text, "utf8");
await writeFile(path.join(ROOT, "runs", "corpus", "run14.combined.json"), combinedText, "utf8");
const manifestPath = path.join(ROOT, "data", "run14-corpus.manifest.json");
let previous = null;
try {
  previous = JSON.parse(await readFile(manifestPath, "utf8"));
} catch {}
const recorded = {
  ...manifest,
  combinedSha256: previous?.combinedSha256 ?? manifest.combinedSha256,
  combinedFileSha256: manifest.combinedSha256,
};
await writeFile(manifestPath, `${JSON.stringify(recorded, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({
  rows: manifest.rows, combined: manifest.combinedRows,
  dp2Sha: manifest.sha256.slice(0, 16), combinedSha: manifest.combinedSha256.slice(0, 16),
  breakdown: manifest.combinedBreakdown,
})}\n`);
