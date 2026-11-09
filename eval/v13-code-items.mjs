// Fresh v13 out-of-family wall for run-13 (skill transfer). Ten DP/string/bits
// families not used by v9-v12, the run-8/9/10 curriculum, the run-10 corpus,
// suite v17, train2, or the corpus. Frozen before scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v13-${id}`,
  label,
  category: "code-v13",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V13_CODE_ITEMS = [
  code("lps-length", "LPS length", "returns the length of the longest palindromic subsequence of s; an empty string gives 0.", "lpsLength",
    [c(["bbbab"], 4), c(["cbbd"], 2), c([""], 0)],
    `function lpsLength(s) {
  const n = s.length;
  if (!n) return 0;
  const dp = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) dp[i][i] = 1;
  for (let len = 2; len <= n; len += 1) {
    for (let i = 0; i + len - 1 < n; i += 1) {
      const j = i + len - 1;
      if (s[i] === s[j]) dp[i][j] = len === 2 ? 2 : dp[i + 1][j - 1] + 2;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j - 1]);
    }
  }
  return dp[0][n - 1];
}`),
  code("palindromic-subsequence", "Palindromic subsequence", "returns the longest palindromic subsequence length of s; empty gives 0.", "palindromicSubsequence",
    [c(["aaaa"], 4), c(["abc"], 1), c(["racecar"], 7)],
    `function palindromicSubsequence(s) {
  const n = s.length;
  if (!n) return 0;
  const dp = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) dp[i][i] = 1;
  for (let len = 2; len <= n; len += 1) {
    for (let i = 0; i + len - 1 < n; i += 1) {
      const j = i + len - 1;
      if (s[i] === s[j]) dp[i][j] = len === 2 ? 2 : dp[i + 1][j - 1] + 2;
      else dp[i][j] = Math.max(dp[i + 1][j], dp[i][j - 1]);
    }
  }
  return dp[0][n - 1];
}`),
  code("min-path-sum", "Min path sum", "returns the minimum sum along a top-left to bottom-right path moving only right or down in grid; an empty grid returns 0.", "minPathSum",
    [c([[[1, 3, 1], [1, 5, 1], [4, 2, 1]]], 7), c([[]], 0), c([[[1, 2], [3, 4]]], 7)],
    `function minPathSum(grid) {
  if (!grid.length || !grid[0].length) return 0;
  const m = grid.length, n = grid[0].length;
  const dp = Array.from({ length: m }, () => Array(n).fill(0));
  dp[0][0] = grid[0][0];
  for (let i = 1; i < m; i += 1) dp[i][0] = dp[i - 1][0] + grid[i][0];
  for (let j = 1; j < n; j += 1) dp[0][j] = dp[0][j - 1] + grid[0][j];
  for (let i = 1; i < m; i += 1) {
    for (let j = 1; j < n; j += 1) dp[i][j] = grid[i][j] + Math.min(dp[i - 1][j], dp[i][j - 1]);
  }
  return dp[m - 1][n - 1];
}`),
  code("grid-min-sum", "Grid min sum", "returns the minimum right/down path sum in grid; empty returns 0.", "gridMinSum",
    [c([[[5, 1], [4, 2]]], 8), c([[[1, 2], [1, 1]]], 3), c([[[2, 2], [2, 2]]], 6)],
    `function gridMinSum(grid) {
  if (!grid.length || !grid[0].length) return 0;
  const m = grid.length, n = grid[0].length;
  const dp = Array.from({ length: m }, () => Array(n).fill(0));
  dp[0][0] = grid[0][0];
  for (let i = 1; i < m; i += 1) dp[i][0] = dp[i - 1][0] + grid[i][0];
  for (let j = 1; j < n; j += 1) dp[0][j] = dp[0][j - 1] + grid[0][j];
  for (let i = 1; i < m; i += 1) {
    for (let j = 1; j < n; j += 1) dp[i][j] = grid[i][j] + Math.min(dp[i - 1][j], dp[i][j - 1]);
  }
  return dp[m - 1][n - 1];
}`),
  code("target-sum", "Target sum", "counts the ways to put + or - before each number in nums so the total equals target; an empty array with target 0 has one way.", "targetSum",
    [c([[1, 1, 1, 1, 1], 3], 5), c([[1], 2], 0), c([[], 0], 1)],
    `function targetSum(nums, target) {
  const sum = nums.reduce((a, b) => a + b, 0);
  if (Math.abs(target) > sum || (sum + target) % 2 !== 0) return 0;
  const need = (sum + target) / 2;
  const dp = Array(need + 1).fill(0);
  dp[0] = 1;
  for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] += dp[s - x];
  return dp[need];
}`),
  code("ways-to-target", "Ways to target", "counts the +/- sign assignments of nums that reach target.", "waysToTarget",
    [c([[0, 0, 0], 0], 8), c([[2, 2, 2], 2], 3), c([[1, 0], 1], 2)],
    `function waysToTarget(nums, target) {
  const sum = nums.reduce((a, b) => a + b, 0);
  if (Math.abs(target) > sum || (sum + target) % 2 !== 0) return 0;
  const need = (sum + target) / 2;
  const dp = Array(need + 1).fill(0);
  dp[0] = 1;
  for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] += dp[s - x];
  return dp[need];
}`),
  code("partition-equal-subset", "Partition equal subset", "returns true when nums can be split into two subsets with equal sums; an empty array returns true.", "canPartition",
    [c([[1, 5, 11, 5]], true), c([[1, 2, 3, 5]], false), c([[]], true)],
    `function canPartition(nums) {
  const sum = nums.reduce((a, b) => a + b, 0);
  if (sum % 2) return false;
  const need = sum / 2;
  const dp = Array(need + 1).fill(false);
  dp[0] = true;
  for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] = dp[s] || dp[s - x];
  return dp[need];
}`),
  code("equal-partition", "Equal partition", "returns true when nums splits into two equal-sum subsets; empty returns true.", "equalPartition",
    [c([[1, 1]], true), c([[1, 2, 5]], false), c([[3, 3, 3, 4, 5]], true)],
    `function equalPartition(nums) {
  const sum = nums.reduce((a, b) => a + b, 0);
  if (sum % 2) return false;
  const need = sum / 2;
  const dp = Array(need + 1).fill(false);
  dp[0] = true;
  for (const x of nums) for (let s = need; s >= x; s -= 1) dp[s] = dp[s] || dp[s - x];
  return dp[need];
}`),
  code("max-product", "Max product", "returns the largest product of a non-empty contiguous subarray of nums; an empty array returns 0.", "maxProduct",
    [c([[2, 3, -2, 4]], 6), c([[-2, 0, -1]], 0), c([[]], 0)],
    `function maxProduct(nums) {
  if (!nums.length) return 0;
  let best = nums[0], hi = nums[0], lo = nums[0];
  for (let i = 1; i < nums.length; i += 1) {
    const x = nums[i];
    const a = hi * x, b = lo * x;
    hi = Math.max(x, a, b);
    lo = Math.min(x, a, b);
    best = Math.max(best, hi);
  }
  return best;
}`),
  code("largest-product", "Largest product", "returns the largest contiguous subarray product of nums; empty returns 0.", "largestProduct",
    [c([[-2]], -2), c([[0, 2]], 2), c([[-2, 3, -4]], 24)],
    `function largestProduct(nums) {
  if (!nums.length) return 0;
  let best = nums[0], hi = nums[0], lo = nums[0];
  for (let i = 1; i < nums.length; i += 1) {
    const x = nums[i];
    const a = hi * x, b = lo * x;
    hi = Math.max(x, a, b);
    lo = Math.min(x, a, b);
    best = Math.max(best, hi);
  }
  return best;
}`),
  code("longest-palindrome", "Longest palindrome", "returns the longest palindromic substring of s, choosing the earliest one on ties; an empty string returns an empty string.", "longestPalindrome",
    [c(["babad"], "bab"), c(["cbbd"], "bb"), c([""], "")],
    `function longestPalindrome(s) {
  if (!s) return "";
  let start = 0, end = 0;
  const expand = (l, r) => {
    while (l >= 0 && r < s.length && s[l] === s[r]) { l -= 1; r += 1; }
    return [l + 1, r - 1];
  };
  for (let i = 0; i < s.length; i += 1) {
    const [l1, r1] = expand(i, i);
    if (r1 - l1 > end - start) { start = l1; end = r1; }
    const [l2, r2] = expand(i, i + 1);
    if (r2 - l2 > end - start) { start = l2; end = r2; }
  }
  return s.slice(start, end + 1);
}`),
  code("palindromic-substring", "Palindromic substring", "returns the longest palindromic substring of s, earliest on ties; empty gives empty.", "palindromicSubstring",
    [c(["racecar"], "racecar"), c(["ab"], "a"), c(["bb"], "bb")],
    `function palindromicSubstring(s) {
  if (!s) return "";
  let start = 0, end = 0;
  const expand = (l, r) => {
    while (l >= 0 && r < s.length && s[l] === s[r]) { l -= 1; r += 1; }
    return [l + 1, r - 1];
  };
  for (let i = 0; i < s.length; i += 1) {
    const [l1, r1] = expand(i, i);
    if (r1 - l1 > end - start) { start = l1; end = r1; }
    const [l2, r2] = expand(i, i + 1);
    if (r2 - l2 > end - start) { start = l2; end = r2; }
  }
  return s.slice(start, end + 1);
}`),
  code("count-palindromes", "Count palindromes", "counts the palindromic substrings of s; an empty string gives 0.", "countPalindromes",
    [c(["abc"], 3), c(["aaa"], 6), c([""], 0)],
    `function countPalindromes(s) {
  let count = 0;
  const expand = (l, r) => {
    while (l >= 0 && r < s.length && s[l] === s[r]) { count += 1; l -= 1; r += 1; }
  };
  for (let i = 0; i < s.length; i += 1) { expand(i, i); expand(i, i + 1); }
  return count;
}`),
  code("palindromic-substrings", "Palindromic substrings", "counts palindromic substrings of s; empty gives 0.", "palindromicSubstrings",
    [c(["ababa"], 9), c(["abcd"], 4), c(["aa"], 3)],
    `function palindromicSubstrings(s) {
  let count = 0;
  const expand = (l, r) => {
    while (l >= 0 && r < s.length && s[l] === s[r]) { count += 1; l -= 1; r += 1; }
  };
  for (let i = 0; i < s.length; i += 1) { expand(i, i); expand(i, i + 1); }
  return count;
}`),
  code("interleaving-string", "Interleaving string", "returns true when s3 is formed by interleaving s1 and s2 while keeping each order; empty strings are allowed.", "isInterleave",
    [c(["aabcc", "dbbca", "aadbbcbcac"], true), c(["aabcc", "dbbca", "aadbbbaccc"], false), c(["", "", ""], true)],
    `function isInterleave(s1, s2, s3) {
  if (s1.length + s2.length !== s3.length) return false;
  const dp = Array.from({ length: s1.length + 1 }, () => Array(s2.length + 1).fill(false));
  dp[0][0] = true;
  for (let i = 0; i <= s1.length; i += 1) {
    for (let j = 0; j <= s2.length; j += 1) {
      if (i > 0 && s1[i - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i - 1][j];
      if (j > 0 && s2[j - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i][j - 1];
    }
  }
  return dp[s1.length][s2.length];
}`),
  code("interleaves", "Interleaves", "returns true when s3 interleaves s1 and s2 preserving both orders.", "interleaves",
    [c(["a", "b", "ab"], true), c(["a", "b", "ba"], true), c(["ab", "cd", "badc"], false)],
    `function interleaves(s1, s2, s3) {
  if (s1.length + s2.length !== s3.length) return false;
  const dp = Array.from({ length: s1.length + 1 }, () => Array(s2.length + 1).fill(false));
  dp[0][0] = true;
  for (let i = 0; i <= s1.length; i += 1) {
    for (let j = 0; j <= s2.length; j += 1) {
      if (i > 0 && s1[i - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i - 1][j];
      if (j > 0 && s2[j - 1] === s3[i + j - 1]) dp[i][j] = dp[i][j] || dp[i][j - 1];
    }
  }
  return dp[s1.length][s2.length];
}`),
  code("perfect-squares", "Perfect squares", "returns the fewest perfect-square numbers that sum to n; n at most 0 returns 0.", "numSquares",
    [c([12], 3), c([13], 2), c([0], 0)],
    `function numSquares(n) {
  if (n <= 0) return 0;
  const dp = Array(n + 1).fill(Infinity);
  dp[0] = 0;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j * j <= i; j += 1) dp[i] = Math.min(dp[i], dp[i - j * j] + 1);
  }
  return dp[n];
}`),
  code("least-squares", "Least squares", "returns the fewest perfect squares summing to n; n at most 0 returns 0.", "leastSquares",
    [c([1], 1), c([5], 2), c([100], 1)],
    `function leastSquares(n) {
  if (n <= 0) return 0;
  const dp = Array(n + 1).fill(Infinity);
  dp[0] = 0;
  for (let i = 1; i <= n; i += 1) {
    for (let j = 1; j * j <= i; j += 1) dp[i] = Math.min(dp[i], dp[i - j * j] + 1);
  }
  return dp[n];
}`),
  code("hamming-distance", "Hamming distance", "returns how many bit positions differ between non-negative integers x and y.", "hammingDistance",
    [c([1, 4], 2), c([3, 1], 1), c([255, 0], 8)],
    `function hammingDistance(x, y) {
  let z = x ^ y, count = 0;
  while (z) { count += z & 1; z >>>= 1; }
  return count;
}`),
  code("bit-difference", "Bit difference", "returns the number of differing bits between non-negative integers x and y.", "bitDifference",
    [c([0, 0], 0), c([0, 1], 1), c([4, 7], 2)],
    `function bitDifference(x, y) {
  let z = x ^ y, count = 0;
  while (z) { count += z & 1; z >>>= 1; }
  return count;
}`),
];
