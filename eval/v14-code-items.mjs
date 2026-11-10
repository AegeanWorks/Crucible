// Fresh v14 wall for the run-14 residual-skill corpus. Ten DP/string families
// not used by v9-v13 or the corpus. Frozen before scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v14-${id}`,
  label,
  category: "code-v14",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

const LCS_SUB = `function NAME(a, b) {
  if (!a.length || !b.length) return 0;
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  let best = 0;
  for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
    if (a[i - 1] === b[j - 1]) { dp[i][j] = dp[i - 1][j - 1] + 1; best = Math.max(best, dp[i][j]); }
  }
  return best;
}`;
const DELETE_OPS = `function NAME(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i += 1) for (let j = 1; j <= b.length; j += 1) {
    dp[i][j] = a[i - 1] === b[j - 1] ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1]);
  }
  return a.length + b.length - 2 * dp[a.length][b.length];
}`;
const DISTINCT = `function NAME(s, t) {
  const dp = Array(t.length + 1).fill(0);
  dp[0] = 1;
  for (const ch of s) for (let j = t.length; j >= 1; j -= 1) {
    if (ch === t[j - 1]) dp[j] += dp[j - 1];
  }
  return dp[t.length];
}`;
const FROG = `function NAME(stones) {
  if (!stones.length || stones[0] !== 0) return false;
  const jumps = new Map();
  for (const s of stones) jumps.set(s, new Set());
  jumps.get(0).add(0);
  for (const s of stones) {
    for (const k of jumps.get(s)) {
      for (const step of [k - 1, k, k + 1]) {
        if (step > 0 && jumps.has(s + step)) jumps.get(s + step).add(step);
      }
    }
  }
  return jumps.get(stones[stones.length - 1]).size > 0;
}`;
const COUNT_SQ = `function NAME(matrix) {
  if (!matrix.length || !matrix[0].length) return 0;
  const dp = Array.from({ length: matrix.length }, () => Array(matrix[0].length).fill(0));
  let total = 0;
  for (let i = 0; i < matrix.length; i += 1) for (let j = 0; j < matrix[0].length; j += 1) {
    if (matrix[i][j] === 1) {
      dp[i][j] = Math.min(i > 0 ? dp[i - 1][j] : 0, j > 0 ? dp[i][j - 1] : 0, i > 0 && j > 0 ? dp[i - 1][j - 1] : 0) + 1;
      total += dp[i][j];
    }
  }
  return total;
}`;
const MAX_RECT = `function NAME(matrix) {
  if (!matrix.length || !matrix[0].length) return 0;
  const n = matrix[0].length;
  const heights = Array(n).fill(0);
  let best = 0;
  for (const row of matrix) {
    for (let j = 0; j < n; j += 1) heights[j] = row[j] === "1" ? heights[j] + 1 : 0;
    const stack = [];
    for (let j = 0; j <= n; j += 1) {
      const h = j < n ? heights[j] : 0;
      while (stack.length && heights[stack[stack.length - 1]] > h) {
        const top = stack.pop();
        const left = stack.length ? stack[stack.length - 1] + 1 : 0;
        best = Math.max(best, heights[top] * (j - left));
      }
      stack.push(j);
    }
  }
  return best;
}`;
const BURST = `function NAME(nums) {
  const arr = [1, ...nums, 1];
  const n = arr.length;
  const dp = Array.from({ length: n }, () => Array(n).fill(0));
  for (let len = 2; len < n; len += 1) for (let i = 0; i + len < n; i += 1) {
    const j = i + len;
    for (let k = i + 1; k < j; k += 1) dp[i][j] = Math.max(dp[i][j], dp[i][k] + dp[k][j] + arr[i] * arr[k] * arr[j]);
  }
  return dp[0][n - 1];
}`;
const CHAIN = `function NAME(dims) {
  const n = dims.length;
  if (n < 2) return 0;
  const dp = Array.from({ length: n }, () => Array(n).fill(0));
  for (let len = 2; len < n; len += 1) for (let i = 1; i + len - 1 < n; i += 1) {
    const j = i + len - 1;
    dp[i][j] = Infinity;
    for (let k = i; k < j; k += 1) dp[i][j] = Math.min(dp[i][j], dp[i][k] + dp[k + 1][j] + dims[i - 1] * dims[k] * dims[j]);
  }
  return dp[1][n - 1];
}`;
const SCRAMBLE = `function NAME(s1, s2) {
  if (s1.length !== s2.length) return false;
  if (s1 === s2) return true;
  if (s1.split("").sort().join("") !== s2.split("").sort().join("")) return false;
  const n = s1.length;
  for (let k = 1; k < n; k += 1) {
    if (NAME(s1.slice(0, k), s2.slice(0, k)) && NAME(s1.slice(k), s2.slice(k))) return true;
    if (NAME(s1.slice(0, k), s2.slice(n - k)) && NAME(s1.slice(k), s2.slice(0, n - k))) return true;
  }
  return false;
}`;
const REGEX = `function NAME(s, p) {
  const dp = Array.from({ length: s.length + 1 }, () => Array(p.length + 1).fill(false));
  dp[0][0] = true;
  for (let j = 1; j <= p.length; j += 1) if (p[j - 1] === "*") dp[0][j] = dp[0][j - 2];
  for (let i = 1; i <= s.length; i += 1) for (let j = 1; j <= p.length; j += 1) {
    if (p[j - 1] === "." || p[j - 1] === s[i - 1]) dp[i][j] = dp[i - 1][j - 1];
    else if (p[j - 1] === "*") {
      dp[i][j] = dp[i][j - 2] || ((p[j - 2] === "." || p[j - 2] === s[i - 1]) && dp[i - 1][j]);
    }
  }
  return dp[s.length][p.length];
}`;

const ref = (template, name) => template.replaceAll("NAME", name);

export const V14_CODE_ITEMS = [
  code("lcs-substring", "LCS substring", "returns the length of the longest common substring of a and b; empty strings give 0.", "lcsSubstring",
    [c(["abcde", "abfce"], 2), c(["", ""], 0), c(["abc", "def"], 0)],
    ref(LCS_SUB, "lcsSubstring")),
  code("longest-common-substring", "Longest common substring", "returns the longest common substring length of a and b; empty gives 0.", "longestCommonSubstring",
    [c(["abc", "abc"], 3), c(["aaaa", "aa"], 2), c(["ab", "ba"], 1)],
    ref(LCS_SUB, "longestCommonSubstring")),
  code("delete-operation", "Delete operation", "returns the minimum deletions from both strings needed to make a and b equal; empty strings give 0.", "minDeletions",
    [c(["sea", "eat"], 2), c(["", ""], 0), c(["abc", "abc"], 0)],
    ref(DELETE_OPS, "minDeletions")),
  code("delete-ops", "Delete ops", "returns the minimum total deletions to make a and b equal.", "deleteOps",
    [c(["a", "b"], 2), c(["abc", "def"], 6), c(["intention", "execution"], 8)],
    ref(DELETE_OPS, "deleteOps")),
  code("distinct-subsequences", "Distinct subsequences", "counts the distinct subsequences of s that equal t; an empty t has one match.", "numDistinct",
    [c(["rabbbit", "rabbit"], 3), c(["babgbag", "bag"], 5), c(["", ""], 1)],
    ref(DISTINCT, "numDistinct")),
  code("count-distinct", "Count distinct", "counts distinct subsequences of s equal to t; empty t has one.", "countDistinct",
    [c(["abc", ""], 1), c(["", "a"], 0), c(["aaa", "aa"], 3)],
    ref(DISTINCT, "countDistinct")),
  code("frog-jump", "Frog jump", "returns true when a frog starting at stone 0 can reach the last stone, where each jump is k-1, k, or k+1 from the previous jump k.", "canCross",
    [c([[0, 1, 3, 5, 6, 8, 12, 17]], true), c([[0, 1, 2, 3, 4, 8, 9, 11]], false), c([[0]], true)],
    ref(FROG, "canCross")),
  code("frog-jump-2", "Frog jump 2", "returns true when the frog can cross the stones; a single stone 0 returns true.", "frogJump",
    [c([[0, 2]], false), c([[0, 1, 3]], true), c([[0, 1, 4]], false)],
    ref(FROG, "frogJump")),
  code("count-squares", "Count squares", "counts the square submatrices of 1s in a matrix of 0s and 1s; an empty matrix gives 0.", "countSquares",
    [c([[[0, 1, 1, 1], [1, 1, 1, 1], [0, 1, 1, 1]]], 15), c([[]], 0), c([[[1, 1], [1, 1]]], 5)],
    ref(COUNT_SQ, "countSquares")),
  code("square-count", "Square count", "counts square submatrices of 1s; empty gives 0.", "squareCount",
    [c([[[1, 0], [0, 1]]], 2), c([[[1, 1, 1], [1, 1, 1], [1, 1, 1]]], 14), c([[[0]]], 0)],
    ref(COUNT_SQ, "squareCount")),
  code("maximal-rectangle", "Maximal rectangle", "returns the largest rectangle area of 1 strings in a binary matrix; an empty matrix gives 0.", "maximalRectangle",
    [c([[["1", "0", "1", "0", "0"], ["1", "0", "1", "1", "1"], ["1", "1", "1", "1", "1"], ["1", "0", "0", "1", "0"]]], 6), c([["0"]], 0), c([[["1"]]], 1)],
    ref(MAX_RECT, "maximalRectangle")),
  code("largest-rectangle", "Largest rectangle", "returns the largest all-1 rectangle area in a binary matrix; empty gives 0.", "largestRectangle",
    [c([[["1", "1"]]], 2), c([[["1"], ["1"]]], 2), c([[["1", "0"], ["1", "1"]]], 2)],
    ref(MAX_RECT, "largestRectangle")),
  code("burst-balloons", "Burst balloons", "returns the maximum coins from bursting all balloons, where bursting i earns left * value * right from the remaining neighbours; an empty array gives 0.", "maxCoins",
    [c([[3, 1, 5, 8]], 167), c([[]], 0), c([[1]], 1)],
    ref(BURST, "maxCoins")),
  code("burst-coins", "Burst coins", "returns the maximum burst coins; empty gives 0.", "burstCoins",
    [c([[2]], 2), c([[1, 5]], 10), c([[2, 3]], 9)],
    ref(BURST, "burstCoins")),
  code("matrix-chain", "Matrix chain", "returns the minimum scalar multiplications for the matrix chain described by dims, where matrix i is dims[i-1] by dims[i]; fewer than two dims gives 0.", "matrixChain",
    [c([[10, 20, 30]], 6000), c([[1, 2, 3, 4]], 18), c([[]], 0)],
    ref(CHAIN, "matrixChain")),
  code("chain-cost", "Chain cost", "returns the minimum multiplication cost of the chain dims; fewer than two dims gives 0.", "chainCost",
    [c([[1, 2]], 0), c([[2, 3, 4]], 24), c([[5, 4, 6, 2, 7]], 158)],
    ref(CHAIN, "chainCost")),
  code("scramble-string", "Scramble string", "returns true when s2 is a scrambled version of s1, where the string can be split and its two parts swapped recursively.", "isScramble",
    [c(["great", "rgeat"], true), c(["abcde", "caebd"], false), c(["a", "a"], true)],
    ref(SCRAMBLE, "isScramble")),
  code("scramble-match", "Scramble match", "returns true when s2 is a recursive scramble of s1.", "scrambleMatch",
    [c(["ab", "ba"], true), c(["abc", "def"], false), c(["ab", "ab"], true)],
    ref(SCRAMBLE, "scrambleMatch")),
  code("regex-match", "Regex match", "returns true when s matches pattern p, where . matches one character and * repeats the preceding element zero or more times.", "isMatch",
    [c(["aa", "a"], false), c(["aa", "a*"], true), c(["ab", ".*"], true)],
    ref(REGEX, "isMatch")),
  code("regex-match-2", "Regex match 2", "returns true when s matches compound pattern p with . and *.", "regexMatch",
    [c(["", ""], true), c(["", "a*"], true), c(["mississippi", "mis*is*p*."], false)],
    ref(REGEX, "regexMatch")),
];
