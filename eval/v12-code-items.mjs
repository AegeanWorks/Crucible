// Fresh v12 out-of-family code holdout for run-12 (the method-change cycle).
// Ten new DP/string/bits families not used by v9, v10, v11, the run-8/9/10
// curriculum, the run-10 corpus, suite v17, train2, or the corpus. Frozen
// before scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v12-${id}`,
  label,
  category: "code-v12",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V12_CODE_ITEMS = [
  code("edit-distance", "Edit distance", "returns the minimum number of single-character insertions, deletions, or replacements that turn a into b; empty strings are allowed.", "editDistance",
    [c(["kitten", "sitting"], 3), c(["", ""], 0), c(["", "abc"], 3)],
    `function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
}`),
  code("min-edits", "Min edits", "returns the minimum single-character edits that turn a into b.", "minEdits",
    [c(["abc", ""], 3), c(["abc", "abc"], 0), c(["book", "back"], 2)],
    `function minEdits(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 0; i <= a.length; i += 1) dp[i][0] = i;
  for (let j = 0; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1]
        : 1 + Math.min(dp[i - 1][j - 1], dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
}`),
  code("lcs-length", "LCS length", "returns the length of the longest common subsequence of a and b; empty strings give 0.", "lcsLength",
    [c(["abcde", "ace"], 3), c(["", ""], 0), c(["abc", "def"], 0)],
    `function lcsLength(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
}`),
  code("common-subsequence", "Common subsequence", "returns the longest common subsequence length of a and b.", "commonSubsequence",
    [c(["abc", "abc"], 3), c(["bsbininm", "jmjkbkjkv"], 1), c(["abcbdab", "bdcaba"], 4)],
    `function commonSubsequence(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = a[i - 1] === b[j - 1]
        ? dp[i - 1][j - 1] + 1
        : Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
}`),
  code("lis-length", "LIS length", "returns the length of the longest strictly increasing subsequence of nums; an empty array gives 0.", "lisLength",
    [c([[10, 9, 2, 5, 3, 7, 101, 18]], 4), c([[]], 0), c([[3, 3, 3]], 1)],
    `function lisLength(nums) {
  const tails = [];
  for (const value of nums) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < value) lo = mid + 1; else hi = mid;
    }
    if (lo === tails.length) tails.push(value); else tails[lo] = value;
  }
  return tails.length;
}`),
  code("longest-increasing", "Longest increasing", "returns the strictly increasing subsequence length of nums.", "longestIncreasing",
    [c([[1, 2, 3]], 3), c([[3, 2, 1]], 1), c([[0, 1, 0, 3, 2, 3]], 4)],
    `function longestIncreasing(nums) {
  const tails = [];
  for (const value of nums) {
    let lo = 0, hi = tails.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (tails[mid] < value) lo = mid + 1; else hi = mid;
    }
    if (lo === tails.length) tails.push(value); else tails[lo] = value;
  }
  return tails.length;
}`),
  code("word-break", "Word break", "returns true when s can be split into words from dict; an empty s returns true and an empty dict only matches an empty s.", "wordBreak",
    [c(["leetcode", ["leet", "code"]], true), c(["catsandog", ["cats", "dog", "sand", "and", "cat"]], false), c(["", []], true)],
    `function wordBreak(s, dict) {
  const words = new Set(dict);
  const dp = Array(s.length + 1).fill(false);
  dp[0] = true;
  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      if (dp[j] && words.has(s.slice(j, i))) { dp[i] = true; break; }
    }
  }
  return dp[s.length];
}`),
  code("can-segment", "Can segment", "returns true when s splits into dict words; empty s returns true.", "canSegment",
    [c(["a", []], false), c(["ab", ["a", "b"]], true), c(["aaaa", ["aa", "a"]], true)],
    `function canSegment(s, dict) {
  const words = new Set(dict);
  const dp = Array(s.length + 1).fill(false);
  dp[0] = true;
  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 0; j < i; j += 1) {
      if (dp[j] && words.has(s.slice(j, i))) { dp[i] = true; break; }
    }
  }
  return dp[s.length];
}`),
  code("decode-ways", "Decode ways", "counts the ways to decode a digit string where 1-26 map to letters; an empty string has one way and a leading zero has none.", "decodeWays",
    [c(["12"], 2), c(["226"], 3), c(["0"], 0)],
    `function decodeWays(s) {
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
}`),
  code("decodings", "Decodings", "counts the 1-26 decodings of a digit string; empty gives one and a leading zero gives none.", "decodings",
    [c(["06"], 0), c([""], 1), c(["10"], 1)],
    `function decodings(s) {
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
}`),
  code("knapsack", "Knapsack", "returns the largest total value of items with the given weights and values that fit in capacity; empty items give 0.", "knapsack",
    [c([[1, 3, 4, 5], [1, 4, 5, 7], 7], 9), c([[], [], 5], 0), c([[2], [3], 1], 0)],
    `function knapsack(weights, values, capacity) {
  const dp = Array(capacity + 1).fill(0);
  for (let i = 0; i < weights.length; i += 1) {
    for (let cap = capacity; cap >= weights[i]; cap -= 1) {
      dp[cap] = Math.max(dp[cap], dp[cap - weights[i]] + values[i]);
    }
  }
  return dp[capacity];
}`),
  code("max-knapsack", "Max knapsack", "returns the best value that fits in capacity; empty items give 0.", "maxKnapsack",
    [c([[1], [2], 1], 2), c([[5], [10], 5], 10), c([[1, 2], [1, 2], 3], 3)],
    `function maxKnapsack(weights, values, capacity) {
  const dp = Array(capacity + 1).fill(0);
  for (let i = 0; i < weights.length; i += 1) {
    for (let cap = capacity; cap >= weights[i]; cap -= 1) {
      dp[cap] = Math.max(dp[cap], dp[cap - weights[i]] + values[i]);
    }
  }
  return dp[capacity];
}`),
  code("wildcard-match", "Wildcard match", "returns true when s matches pattern p where ? matches one character and * matches any sequence; empty strings are allowed.", "wildcardMatch",
    [c(["aa", "a"], false), c(["aa", "*"], true), c(["cb", "?a"], false)],
    `function wildcardMatch(s, p) {
  const dp = Array.from({ length: s.length + 1 }, () => Array(p.length + 1).fill(false));
  dp[0][0] = true;
  for (let j = 1; j <= p.length; j += 1) if (p[j - 1] === "*") dp[0][j] = dp[0][j - 1];
  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 1; j <= p.length; j += 1) {
      const pc = p[j - 1];
      if (pc === "*") dp[i][j] = dp[i - 1][j] || dp[i][j - 1];
      else if (pc === "?" || pc === s[i - 1]) dp[i][j] = dp[i - 1][j - 1];
    }
  }
  return dp[s.length][p.length];
}`),
  code("glob-match", "Glob match", "returns true when s matches p with ? for one character and * for any sequence.", "globMatch",
    [c(["adceb", "*a*b"], true), c(["acdcb", "a*c?b"], false), c(["", "*"], true)],
    `function globMatch(s, p) {
  const dp = Array.from({ length: s.length + 1 }, () => Array(p.length + 1).fill(false));
  dp[0][0] = true;
  for (let j = 1; j <= p.length; j += 1) if (p[j - 1] === "*") dp[0][j] = dp[0][j - 1];
  for (let i = 1; i <= s.length; i += 1) {
    for (let j = 1; j <= p.length; j += 1) {
      const pc = p[j - 1];
      if (pc === "*") dp[i][j] = dp[i - 1][j] || dp[i][j - 1];
      else if (pc === "?" || pc === s[i - 1]) dp[i][j] = dp[i - 1][j - 1];
    }
  }
  return dp[s.length][p.length];
}`),
  code("integer-break", "Integer break", "returns the largest product of positive integers that sum to n; n below 2 returns 0.", "integerBreak",
    [c([2], 1), c([3], 2), c([4], 4)],
    `function integerBreak(n) {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  if (n === 3) return 2;
  let product = 1;
  while (n > 4) { product *= 3; n -= 3; }
  return product * n;
}`),
  code("break-product", "Break product", "returns the largest product of positive integers summing to n; n below 2 returns 0.", "breakProduct",
    [c([5], 6), c([8], 18), c([1], 0)],
    `function breakProduct(n) {
  if (n <= 1) return 0;
  if (n === 2) return 1;
  if (n === 3) return 2;
  let product = 1;
  while (n > 4) { product *= 3; n -= 3; }
  return product * n;
}`),
  code("subarray-sum-k", "Subarray sum k", "counts the contiguous subarrays of nums whose sum equals k; an empty array gives 0.", "subarraySumK",
    [c([[1, 1, 1], 2], 2), c([[1, 2, 3], 3], 2), c([[], 0], 0)],
    `function subarraySumK(nums, k) {
  let count = 0, sum = 0;
  const seen = new Map([[0, 1]]);
  for (const value of nums) {
    sum += value;
    count += seen.get(sum - k) || 0;
    seen.set(sum, (seen.get(sum) || 0) + 1);
  }
  return count;
}`),
  code("count-subarrays", "Count subarrays", "counts contiguous subarrays whose sum equals k.", "countSubarrays",
    [c([[0, 0, 0], 0], 6), c([[1], 0], 0), c([[2, 2, -2, 2], 2], 5)],
    `function countSubarrays(nums, k) {
  let count = 0, sum = 0;
  const seen = new Map([[0, 1]]);
  for (const value of nums) {
    sum += value;
    count += seen.get(sum - k) || 0;
    seen.set(sum, (seen.get(sum) || 0) + 1);
  }
  return count;
}`),
  code("count-bits", "Count bits", "returns an array where index i is the number of 1 bits in i for every i from 0 to n inclusive.", "countBits",
    [c([0], [0]), c([2], [0, 1, 1]), c([5], [0, 1, 1, 2, 1, 2])],
    `function countBits(n) {
  const out = Array(n + 1).fill(0);
  for (let i = 1; i <= n; i += 1) out[i] = out[i >> 1] + (i & 1);
  return out;
}`),
  code("bit-counts", "Bit counts", "returns the 1-bit count for every number from 0 to n inclusive.", "bitCounts",
    [c([3], [0, 1, 1, 2]), c([7], [0, 1, 1, 2, 1, 2, 2, 3]), c([10], [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2])],
    `function bitCounts(n) {
  const out = Array(n + 1).fill(0);
  for (let i = 1; i <= n; i += 1) out[i] = out[i >> 1] + (i & 1);
  return out;
}`),
];
