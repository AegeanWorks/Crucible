// Fresh v10 out-of-family code holdout for run-10. Twenty short standalone
// items over ten task families not used by the run-8/9 curriculum, the broad
// corpus, suite v17, train2, the corpus, v3-v9, or WSP5-8. Frozen before
// scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v10-${id}`,
  label,
  category: "code-v10",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V10_CODE_ITEMS = [
  code("climb-stairs", "Climb stairs", "returns how many ways there are to climb n stairs when each step is 1 or 2 stairs; 0 stairs has one empty way.", "climbStairs",
    [c([3], 3), c([0], 1), c([5], 8)],
    `function climbStairs(n) {
  if (n <= 2) return n === 0 ? 1 : n;
  let a = 1, b = 2;
  for (let i = 3; i <= n; i += 1) { const next = a + b; a = b; b = next; }
  return b;
}`),
  code("stairs-ways", "Stairs ways", "returns the number of 1-or-2-step ways to climb n stairs; 0 has one way.", "stairsWays",
    [c([1], 1), c([2], 2), c([10], 89)],
    `function stairsWays(n) {
  if (n <= 2) return n === 0 ? 1 : n;
  let a = 1, b = 2;
  for (let i = 3; i <= n; i += 1) { const next = a + b; a = b; b = next; }
  return b;
}`),
  code("unique-paths", "Unique paths", "counts the paths from the top-left to the bottom-right of an m by n grid moving only right or down; a zero dimension returns 0.", "uniquePaths",
    [c([3, 7], 28), c([3, 2], 3), c([1, 1], 1)],
    `function uniquePaths(m, n) {
  if (m < 1 || n < 1) return 0;
  const row = Array(n).fill(1);
  for (let i = 1; i < m; i += 1) for (let j = 1; j < n; j += 1) row[j] += row[j - 1];
  return row[n - 1];
}`),
  code("grid-paths", "Grid paths", "counts right/down paths across an m by n grid; a zero dimension returns 0.", "gridPaths",
    [c([2, 2], 2), c([0, 5], 0), c([3, 3], 6)],
    `function gridPaths(m, n) {
  if (m < 1 || n < 1) return 0;
  const row = Array(n).fill(1);
  for (let i = 1; i < m; i += 1) for (let j = 1; j < n; j += 1) row[j] += row[j - 1];
  return row[n - 1];
}`),
  code("max-subarray", "Max subarray", "returns the largest sum of any non-empty contiguous subarray; an empty array returns 0.", "maxSubarray",
    [c([[-2, 1, -3, 4, -1, 2, 1, -5, 4]], 6), c([[]], 0), c([[-1]], -1)],
    `function maxSubarray(arr) {
  if (!arr.length) return 0;
  let best = arr[0], current = arr[0];
  for (let i = 1; i < arr.length; i += 1) {
    current = Math.max(arr[i], current + arr[i]);
    best = Math.max(best, current);
  }
  return best;
}`),
  code("largest-subarray-sum", "Largest subarray sum", "returns the maximum sum of a non-empty contiguous subarray; empty returns 0.", "largestSubarraySum",
    [c([[1, 2, 3]], 6), c([[-2, -1]], -1), c([[5, -3, 5]], 7)],
    `function largestSubarraySum(arr) {
  if (!arr.length) return 0;
  let best = arr[0], current = arr[0];
  for (let i = 1; i < arr.length; i += 1) {
    current = Math.max(arr[i], current + arr[i]);
    best = Math.max(best, current);
  }
  return best;
}`),
  code("house-robber", "House robber", "returns the largest sum that can be taken from non-adjacent houses; an empty array returns 0.", "robHouse",
    [c([[1, 2, 3, 1]], 4), c([[]], 0), c([[2, 7, 9, 3, 1]], 12)],
    `function robHouse(nums) {
  let prev = 0, current = 0;
  for (const value of nums) {
    const next = Math.max(current, prev + value);
    prev = current;
    current = next;
  }
  return current;
}`),
  code("rob-houses", "Rob houses", "returns the best non-adjacent sum from the houses.", "robHouses",
    [c([[5]], 5), c([[2, 1, 1, 2]], 4), c([[]], 0)],
    `function robHouses(nums) {
  let prev = 0, current = 0;
  for (const value of nums) {
    const next = Math.max(current, prev + value);
    prev = current;
    current = next;
  }
  return current;
}`),
  code("coin-change", "Coin change", "returns the fewest coins whose values in coins sum to amount, or -1 when it is impossible; amount 0 returns 0.", "coinChange",
    [c([[1, 2, 5], 11], 3), c([[2], 3], -1), c([[], 0], 0)],
    `function coinChange(coins, amount) {
  const dp = Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let i = 1; i <= amount; i += 1) {
    for (const coin of coins) if (coin <= i && dp[i - coin] + 1 < dp[i]) dp[i] = dp[i - coin] + 1;
  }
  return dp[amount] === Infinity ? -1 : dp[amount];
}`),
  code("min-coins", "Min coins", "returns the minimum number of coins for amount, or -1 when impossible; 0 returns 0.", "minCoins",
    [c([[1], 0], 0), c([[5], 5], 1), c([[1, 3, 4], 6], 2)],
    `function minCoins(coins, amount) {
  const dp = Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let i = 1; i <= amount; i += 1) {
    for (const coin of coins) if (coin <= i && dp[i - coin] + 1 < dp[i]) dp[i] = dp[i - coin] + 1;
  }
  return dp[amount] === Infinity ? -1 : dp[amount];
}`),
  code("count-islands", "Count islands", "counts groups of 4-connected cells containing the string 1 in a grid of 0 and 1 strings; an empty grid returns 0.", "countIslands",
    [c([[["1", "1", "0"], ["1", "0", "0"], ["0", "0", "1"]]], 2), c([[]], 0), c([[["1"]]], 1)],
    `function countIslands(grid) {
  if (!grid.length || !grid[0].length) return 0;
  const seen = new Set();
  let count = 0;
  const rows = grid.length, cols = grid[0].length;
  const walk = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return;
    const key = r + ":" + c;
    if (seen.has(key) || grid[r][c] !== "1") return;
    seen.add(key);
    walk(r + 1, c); walk(r - 1, c); walk(r, c + 1); walk(r, c - 1);
  };
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    if (grid[r][c] === "1" && !seen.has(r + ":" + c)) { count += 1; walk(r, c); }
  }
  return count;
}`),
  code("island-count", "Island count", "counts 4-connected groups of 1 cells in a grid; empty returns 0.", "islandCount",
    [c([[["0"]]], 0), c([[["1", "1"], ["1", "1"]]], 1), c([[["1", "0"], ["0", "1"]]], 2)],
    `function islandCount(grid) {
  if (!grid.length || !grid[0].length) return 0;
  const seen = new Set();
  let count = 0;
  const rows = grid.length, cols = grid[0].length;
  const walk = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols) return;
    const key = r + ":" + c;
    if (seen.has(key) || grid[r][c] !== "1") return;
    seen.add(key);
    walk(r + 1, c); walk(r - 1, c); walk(r, c + 1); walk(r, c - 1);
  };
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    if (grid[r][c] === "1" && !seen.has(r + ":" + c)) { count += 1; walk(r, c); }
  }
  return count;
}`),
  code("flood-fill", "Flood fill", "replaces the 4-connected region of the starting cell that shares its color with color; an empty image returns an empty array.", "floodFill",
    [c([[[1, 1, 1], [1, 1, 0], [1, 0, 1]], 1, 1, 2], [[2, 2, 2], [2, 2, 0], [2, 0, 1]]), c([[], 0, 0, 2], []), c([[[1]], 0, 0, 2], [[2]])],
    `function floodFill(image, sr, sc, color) {
  if (!image.length || !image[0].length) return [];
  const start = image[sr][sc];
  if (start === color) return image;
  const rows = image.length, cols = image[0].length;
  const walk = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols || image[r][c] !== start) return;
    image[r][c] = color;
    walk(r + 1, c); walk(r - 1, c); walk(r, c + 1); walk(r, c - 1);
  };
  walk(sr, sc);
  return image;
}`),
  code("fill-region", "Fill region", "replaces the connected region of the starting cell with color; an empty image returns an empty array.", "fillRegion",
    [c([[[1, 1], [1, 1]], 0, 0, 2], [[2, 2], [2, 2]]), c([[[0, 0], [0, 1]], 0, 0, 1], [[1, 1], [1, 1]]), c([[[1, 2], [2, 1]], 0, 0, 3], [[3, 2], [2, 1]])],
    `function fillRegion(image, sr, sc, color) {
  if (!image.length || !image[0].length) return [];
  const start = image[sr][sc];
  if (start === color) return image;
  const rows = image.length, cols = image[0].length;
  const walk = (r, c) => {
    if (r < 0 || c < 0 || r >= rows || c >= cols || image[r][c] !== start) return;
    image[r][c] = color;
    walk(r + 1, c); walk(r - 1, c); walk(r, c + 1); walk(r, c - 1);
  };
  walk(sr, sc);
  return image;
}`),
  code("evaluate-rpn", "Evaluate RPN", "evaluates reverse Polish notation tokens with +, -, * and / and returns the result; an empty token list returns 0.", "evalRPN",
    [c([["2", "1", "+", "3", "*"]], 9), c([[]], 0), c([["4", "13", "5", "/", "+"]], 6)],
    `function evalRPN(tokens) {
  const stack = [];
  for (const token of tokens) {
    if ("+-*/".includes(token)) {
      const b = stack.pop(), a = stack.pop();
      if (token === "+") stack.push(a + b);
      else if (token === "-") stack.push(a - b);
      else if (token === "*") stack.push(a * b);
      else stack.push(Math.trunc(a / b));
    } else stack.push(Number(token));
  }
  return stack.length ? stack[stack.length - 1] : 0;
}`),
  code("rpn-value", "RPN value", "evaluates reverse Polish notation tokens; empty returns 0.", "rpnValue",
    [c([["3", "4", "+"]], 7), c([["5"]], 5), c([["10", "2", "-"]], 8)],
    `function rpnValue(tokens) {
  const stack = [];
  for (const token of tokens) {
    if ("+-*/".includes(token)) {
      const b = stack.pop(), a = stack.pop();
      if (token === "+") stack.push(a + b);
      else if (token === "-") stack.push(a - b);
      else if (token === "*") stack.push(a * b);
      else stack.push(Math.trunc(a / b));
    } else stack.push(Number(token));
  }
  return stack.length ? stack[stack.length - 1] : 0;
}`),
  code("kth-smallest", "Kth smallest", "returns the kth smallest value in arr using one-based k, or null when the array is empty or k is out of range.", "kthSmallest",
    [c([[3, 1, 2], 2], 2), c([[], 1], null), c([[4, 5, 6], 3], 6)],
    `function kthSmallest(arr, k) {
  if (k < 1 || k > arr.length) return null;
  return [...arr].sort((a, b) => a - b)[k - 1];
}`),
  code("smallest-k", "Smallest k", "returns the kth smallest value using one-based k, or null when out of range.", "smallestK",
    [c([[5, 4, 3, 2, 1], 1], 1), c([[5, 4, 3, 2, 1], 5], 5), c([[7], 2], null)],
    `function smallestK(arr, k) {
  if (k < 1 || k > arr.length) return null;
  return [...arr].sort((a, b) => a - b)[k - 1];
}`),
  code("rotate-array", "Rotate array", "rotates arr to the right by k positions, where a non-negative k may exceed the length; an empty array returns an empty array.", "rotateArray",
    [c([[1, 2, 3, 4, 5], 2], [4, 5, 1, 2, 3]), c([[], 3], []), c([[1, 2], 0], [1, 2])],
    `function rotateArray(arr, k) {
  if (!arr.length) return [];
  const shift = k % arr.length;
  return arr.slice(arr.length - shift).concat(arr.slice(0, arr.length - shift));
}`),
  code("rotate-list", "Rotate list", "rotates arr right by k positions; an empty array returns an empty array.", "rotateList",
    [c([[1, 2, 3], 3], [1, 2, 3]), c([[1, 2, 3], 4], [3, 1, 2]), c([[1, 2, 3, 4], 6], [3, 4, 1, 2])],
    `function rotateList(arr, k) {
  if (!arr.length) return [];
  const shift = k % arr.length;
  return arr.slice(arr.length - shift).concat(arr.slice(0, arr.length - shift));
}`),
];
