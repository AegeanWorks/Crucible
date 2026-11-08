// v8 out-of-family diagnostic holdout. These are fresh algorithm/data-structure
// items whose task families are not in the synthetic curriculum (suffix/RLE/
// initial/sentence/factors/digital/caesar/prime/mode). Frozen after run8b was
// trained, so it can be scored without retraining and tests actual transfer.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v8-${id}`,
  label,
  category: "code-v8",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 512,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V8_CODE_ITEMS = [
  code("edit-distance", "Edit distance", "returns the Levenshtein edit distance between two strings.", "editDistance",
    [c(["kitten", "sitting"], 3), c(["", "abc"], 3), c(["same", "same"], 0)],
    `function editDistance(a, b) {
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) dp[0][j] = j;
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
  }
  return dp[a.length][b.length];
}`),
  code("count-islands", "Count islands", "returns the number of 4-connected islands of 1s in a grid of 0s and 1s.", "countIslands",
    [c([[[1, 1, 0], [0, 0, 1], [1, 0, 1]]], 3), c([[[0, 0], [0, 0]]], 0), c([[[1]]], 1)],
    `function countIslands(grid) {
  const seen = grid.map((row) => row.slice());
  let count = 0;
  const walk = (r, c) => {
    if (r < 0 || c < 0 || r >= seen.length || c >= seen[0].length || seen[r][c] !== 1) return;
    seen[r][c] = 0;
    walk(r + 1, c); walk(r - 1, c); walk(r, c + 1); walk(r, c - 1);
  };
  for (let r = 0; r < seen.length; r += 1) for (let c = 0; c < seen[0].length; c += 1) {
    if (seen[r][c] === 1) { count += 1; walk(r, c); }
  }
  return count;
}`),
  code("rotate-matrix", "Rotate matrix", "returns a square matrix rotated 90 degrees clockwise.", "rotateMatrix",
    [c([[[1, 2], [3, 4]]], [[3, 1], [4, 2]]), c([[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], [[7, 4, 1], [8, 5, 2], [9, 6, 3]]), c([[]], [])],
    `function rotateMatrix(matrix) {
  return matrix[0] ? matrix[0].map((_, i) => matrix.map((row) => row[i]).reverse()) : [];
}`),
  code("spiral-order", "Spiral order", "returns the values of a matrix in clockwise spiral order.", "spiralOrder",
    [c([[[1, 2], [3, 4]]], [1, 2, 4, 3]), c([[[1, 2, 3]]], [1, 2, 3]), c([[]], [])],
    `function spiralOrder(matrix) {
  if (!matrix.length) return [];
  let top = 0, bottom = matrix.length - 1, left = 0, right = matrix[0].length - 1;
  const out = [];
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c += 1) out.push(matrix[top][c]);
    top += 1;
    for (let r = top; r <= bottom; r += 1) out.push(matrix[r][right]);
    right -= 1;
    if (top <= bottom) { for (let c = right; c >= left; c -= 1) out.push(matrix[bottom][c]); bottom -= 1; }
    if (left <= right) { for (let r = bottom; r >= top; r -= 1) out.push(matrix[r][left]); left += 1; }
  }
  return out;
}`),
  code("coin-change", "Coin change", "returns the minimum number of coins needed for amount, or -1 when it is impossible.", "coinChange",
    [c([[1, 2, 5], 11], 3), c([[2], 3], -1), c([[1], 0], 0)],
    `function coinChange(coins, amount) {
  const dp = Array(amount + 1).fill(Infinity);
  dp[0] = 0;
  for (let v = 1; v <= amount; v += 1) for (const coin of coins) {
    if (coin <= v) dp[v] = Math.min(dp[v], dp[v - coin] + 1);
  }
  return dp[amount] === Infinity ? -1 : dp[amount];
}`),
  code("lis-length", "Longest increasing subsequence", "returns the length of the longest strictly increasing subsequence.", "lisLength",
    [c([[10, 9, 2, 5, 3, 7, 101, 18]], 4), c([[1, 2, 3]], 3), c([[]], 0)],
    `function lisLength(arr) {
  const dp = Array(arr.length).fill(1);
  let best = 0;
  for (let i = 0; i < arr.length; i += 1) {
    for (let j = 0; j < i; j += 1) if (arr[j] < arr[i]) dp[i] = Math.max(dp[i], dp[j] + 1);
    best = Math.max(best, dp[i]);
  }
  return best;
}`),
  code("word-break", "Word break", "returns true when the string can be split into dictionary words.", "wordBreak",
    [c(["leetcode", ["leet", "code"]], true), c(["catsandog", ["cats", "dog", "sand", "and", "cat"]], false), c(["", []], true)],
    `function wordBreak(s, words) {
  const dp = Array(s.length + 1).fill(false);
  dp[0] = true;
  for (let i = 1; i <= s.length; i += 1) for (const word of words) {
    if (i >= word.length && dp[i - word.length] && s.slice(i - word.length, i) === word) dp[i] = true;
  }
  return dp[s.length];
}`),
  code("top-k", "Top k values", "returns the k largest values in descending order.", "topK",
    [c([[1, 3, 2, 5, 4], 2], [5, 4]), c([[1], 0], []), c([[], 3], [])],
    `function topK(arr, k) {
  return arr.slice().sort((a, b) => b - a).slice(0, k);
}`),
  code("parse-query", "Parse query string", "parses a URL query string into an object; repeated keys keep the last value; a leading question mark is ignored.", "parseQuery",
    [c(["a=1&b=2"], { a: "1", b: "2" }), c(["?x=1&x=2"], { x: "2" }), c([""], {})],
    `function parseQuery(text) {
  const out = {};
  for (const pair of text.replace(/^\\?/, "").split("&")) {
    if (!pair) continue;
    const at = pair.indexOf("=");
    const key = at < 0 ? pair : pair.slice(0, at);
    const value = at < 0 ? "" : pair.slice(at + 1);
    out[decodeURIComponent(key)] = decodeURIComponent(value);
  }
  return out;
}`),
  code("valid-ipv4", "Valid IPv4", "returns true when text is a dotted-decimal IPv4 address with four parts, each 0-255 and without leading zeros.", "isValidIpv4",
    [c(["192.168.1.1"], true), c(["256.1.1.1"], false), c(["1.2.3"], false), c(["01.2.3.4"], false)],
    `function isValidIpv4(text) {
  const parts = text.split(".");
  if (parts.length !== 4) return false;
  return parts.every((part) => /^(0|[1-9]\\d{0,2})$/.test(part) && Number(part) <= 255);
}`),
  code("simplify-path", "Simplify path", "normalizes a Unix path, resolving . and .. and collapsing slashes; the result starts with /.", "simplifyPath",
    [c(["/a/./b/../../c/"], "/c"), c(["/../"], "/"), c(["/home//foo/"], "/home/foo")],
    `function simplifyPath(path) {
  const stack = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return "/" + stack.join("/");
}`),
  code("two-sum", "Two sum", "returns the indices of the two numbers adding to target, or null when there is no pair.", "twoSum",
    [c([[2, 7, 11, 15], 9], [0, 1]), c([[3, 2, 4], 6], [1, 2]), c([[1, 2], 5], null)],
    `function twoSum(arr, target) {
  const seen = new Map();
  for (let i = 0; i < arr.length; i += 1) {
    if (seen.has(target - arr[i])) return [seen.get(target - arr[i]), i];
    seen.set(arr[i], i);
  }
  return null;
}`),
  code("group-anagrams", "Group anagrams", "groups words that are anagrams, in first-occurrence order, keeping each group's words in input order.", "groupAnagrams",
    [c([["eat", "tea", "tan", "ate", "nat", "bat"]], [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]]),
     c([["a"]], [["a"]]), c([[]], [])],
    `function groupAnagrams(words) {
  const groups = new Map();
  for (const word of words) {
    const key = word.split("").sort().join("");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(word);
  }
  return [...groups.values()];
}`),
  code("flatten-object", "Flatten object", "flattens nested objects into dotted keys.", "flattenObject",
    [c([{ a: 1, b: { c: 2, d: { e: 3 } } }], { a: 1, "b.c": 2, "b.d.e": 3 }),
     c([{}], {}), c([{ a: { b: 1 } }], { "a.b": 1 })],
    `function flattenObject(obj) {
  const out = {};
  const walk = (value, prefix) => {
    for (const [key, child] of Object.entries(value)) {
      const name = prefix ? prefix + "." + key : key;
      if (child && typeof child === "object" && !Array.isArray(child)) walk(child, name);
      else out[name] = child;
    }
  };
  walk(obj, "");
  return out;
}`),
];
