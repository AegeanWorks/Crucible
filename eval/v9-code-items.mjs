// Fresh v9 out-of-family code holdout for run-9. Twenty short standalone
// items over ten task families not used by the run-8 skill/retention corpus
// (merge intervals, matrix rotation, top-k, brackets, anagrams, spiral order,
// two-sum, chunking, sorted merge, insertion index). None are suite v17,
// train2, corpus, v3-v8, or WSP5-8 IDs or prompts. Frozen before scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v9-${id}`,
  label,
  category: "code-v9",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

export const V9_CODE_ITEMS = [
  code("merge-intervals", "Merge intervals", "merges all overlapping intervals in an array of [start, end] pairs and returns the merged intervals sorted by start.", "mergeIntervals",
    [c([[[1, 3], [2, 6], [8, 10], [15, 18]]], [[1, 6], [8, 10], [15, 18]]), c([[]], []), c([[[1, 4], [4, 5]]], [[1, 5]])],
    `function mergeIntervals(intervals) {
  if (!intervals.length) return [];
  const sorted = intervals.map((x) => [x[0], x[1]]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const last = out[out.length - 1];
    if (sorted[i][0] <= last[1]) last[1] = Math.max(last[1], sorted[i][1]);
    else out.push(sorted[i]);
  }
  return out;
}`),
  code("merge-ranges", "Merge ranges", "merges overlapping [start, end] ranges and returns them sorted by start.", "mergeRanges",
    [c([[[1, 2], [3, 4]]], [[1, 2], [3, 4]]), c([[[1, 10], [2, 3]]], [[1, 10]]), c([[]], [])],
    `function mergeRanges(ranges) {
  if (!ranges.length) return [];
  const sorted = ranges.map((x) => [x[0], x[1]]).sort((a, b) => a[0] - b[0]);
  const out = [sorted[0]];
  for (let i = 1; i < sorted.length; i += 1) {
    const last = out[out.length - 1];
    if (sorted[i][0] <= last[1]) last[1] = Math.max(last[1], sorted[i][1]);
    else out.push(sorted[i]);
  }
  return out;
}`),
  code("rotate-matrix", "Rotate matrix", "rotates a square matrix 90 degrees clockwise and returns the new matrix; an empty matrix returns an empty array.", "rotateMatrix",
    [c([[[1, 2], [3, 4]]], [[3, 1], [4, 2]]), c([[[1]]], [[1]]), c([[]], [])],
    `function rotateMatrix(matrix) {
  if (!matrix.length) return [];
  return matrix[0].map((_, i) => matrix.map((row) => row[i]).reverse());
}`),
  code("rotate-grid", "Rotate grid", "rotates a square grid 90 degrees clockwise; an empty grid returns an empty array.", "rotateGrid",
    [c([[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], [[7, 4, 1], [8, 5, 2], [9, 6, 3]]), c([[[1, 2], [3, 4]]], [[3, 1], [4, 2]]), c([[]], [])],
    `function rotateGrid(grid) {
  if (!grid.length) return [];
  return grid[0].map((_, i) => grid.map((row) => row[i]).reverse());
}`),
  code("top-k", "Top k", "returns the k largest numbers in descending order; an empty array or k less than one returns an empty array.", "topKValues",
    [c([[3, 1, 4, 1, 5], 2], [5, 4]), c([[], 2], []), c([[5], 0], [])],
    `function topKValues(nums, k) {
  if (!nums.length || k <= 0) return [];
  return [...nums].sort((a, b) => b - a).slice(0, k);
}`),
  code("largest-k", "Largest k", "returns the k largest values in descending order; k less than one returns an empty array.", "largestK",
    [c([[1, 2, 3, 4], 2], [4, 3]), c([[9, 8, 7], 1], [9]), c([[1, 2], 5], [2, 1])],
    `function largestK(nums, k) {
  if (!nums.length || k <= 0) return [];
  return [...nums].sort((a, b) => b - a).slice(0, k);
}`),
  code("balanced-brackets", "Balanced brackets", "returns true when every opening bracket of (), [] and {} is closed by the matching bracket in order; an empty string is balanced.", "isBalanced",
    [c(["()[]{}"], true), c(["(]"], false), c([""], true)],
    `function isBalanced(text) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const ch of text) {
    if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);
    else if (ch in pairs) {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}`),
  code("balanced-text", "Balanced text", "returns true when the brackets in text are balanced and correctly nested; an empty string returns true.", "balancedText",
    [c(["(())"], true), c(["([)]"], false), c(["["], false)],
    `function balancedText(text) {
  const pairs = { ")": "(", "]": "[", "}": "{" };
  const stack = [];
  for (const ch of text) {
    if (ch === "(" || ch === "[" || ch === "{") stack.push(ch);
    else if (ch in pairs) {
      if (stack.pop() !== pairs[ch]) return false;
    }
  }
  return stack.length === 0;
}`),
  code("group-anagrams", "Group anagrams", "groups words that are anagrams of each other, preserving the first-seen group order and input order within a group; an empty array returns an empty array.", "groupAnagrams",
    [c([["eat", "tea", "tan", "ate", "nat", "bat"]], [["eat", "tea", "ate"], ["tan", "nat"], ["bat"]]), c([["a"]], [["a"]]), c([[]], [])],
    `function groupAnagrams(words) {
  const groups = new Map();
  for (const word of words) {
    const key = word.split("").sort().join("");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(word);
  }
  return [...groups.values()];
}`),
  code("anagram-groups", "Anagram groups", "groups anagrams together, preserving first-seen group order and input order within a group.", "anagramGroups",
    [c([["listen", "silent", "enlist"]], [["listen", "silent", "enlist"]]), c([["x", "y"]], [["x"], ["y"]]), c([[]], [])],
    `function anagramGroups(words) {
  const groups = new Map();
  for (const word of words) {
    const key = word.split("").sort().join("");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(word);
  }
  return [...groups.values()];
}`),
  code("spiral-order", "Spiral order", "returns the elements of a matrix in clockwise spiral order starting at the top-left; an empty matrix returns an empty array.", "spiralOrder",
    [c([[[1, 2], [3, 4]]], [1, 2, 4, 3]), c([[]], []), c([[[1]]], [1])],
    `function spiralOrder(matrix) {
  if (!matrix.length || !matrix[0].length) return [];
  const out = [];
  let top = 0, bottom = matrix.length - 1, left = 0, right = matrix[0].length - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c += 1) out.push(matrix[top][c]);
    top += 1;
    for (let r = top; r <= bottom; r += 1) out.push(matrix[r][right]);
    right -= 1;
    if (top <= bottom) {
      for (let c = right; c >= left; c -= 1) out.push(matrix[bottom][c]);
      bottom -= 1;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r -= 1) out.push(matrix[r][left]);
      left += 1;
    }
  }
  return out;
}`),
  code("spiral-walk", "Spiral walk", "returns a matrix's elements in clockwise spiral order; an empty matrix returns an empty array.", "spiralWalk",
    [c([[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], [1, 2, 3, 6, 9, 8, 7, 4, 5]), c([[]], []), c([[[1, 2]]], [1, 2])],
    `function spiralWalk(matrix) {
  if (!matrix.length || !matrix[0].length) return [];
  const out = [];
  let top = 0, bottom = matrix.length - 1, left = 0, right = matrix[0].length - 1;
  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c += 1) out.push(matrix[top][c]);
    top += 1;
    for (let r = top; r <= bottom; r += 1) out.push(matrix[r][right]);
    right -= 1;
    if (top <= bottom) {
      for (let c = right; c >= left; c -= 1) out.push(matrix[bottom][c]);
      bottom -= 1;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r -= 1) out.push(matrix[r][left]);
      left += 1;
    }
  }
  return out;
}`),
  code("two-sum", "Two sum", "returns the indices of two numbers in nums that add up to target, or an empty array when no pair exists; an empty array returns an empty array.", "twoSum",
    [c([[2, 7, 11, 15], 9], [0, 1]), c([[3, 2, 4], 6], [1, 2]), c([[], 5], [])],
    `function twoSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i += 1) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}`),
  code("pair-sum", "Pair sum", "returns the indices of the first two numbers that sum to target, or an empty array when none exist.", "pairSum",
    [c([[1, 5, 3, 7], 8], [1, 2]), c([[1, 2], 10], []), c([[3, 3], 6], [0, 1])],
    `function pairSum(nums, target) {
  const seen = new Map();
  for (let i = 0; i < nums.length; i += 1) {
    const need = target - nums[i];
    if (seen.has(need)) return [seen.get(need), i];
    seen.set(nums[i], i);
  }
  return [];
}`),
  code("chunk-array", "Chunk array", "splits arr into consecutive chunks of size size, with a shorter final chunk when needed; a size below one or an empty array returns an empty array.", "chunkArray",
    [c([[1, 2, 3, 4, 5], 2], [[1, 2], [3, 4], [5]]), c([[], 2], []), c([[1, 2], 5], [[1, 2]])],
    `function chunkArray(arr, size) {
  if (size <= 0 || !arr.length) return [];
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}`),
  code("chunk-by", "Chunk by", "splits arr into chunks of size size; a size below one returns an empty array.", "chunkBy",
    [c([[1, 2, 3, 4], 3], [[1, 2, 3], [4]]), c([[1], 0], []), c([[], 1], [])],
    `function chunkBy(arr, size) {
  if (size <= 0 || !arr.length) return [];
  const out = [];
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size));
  return out;
}`),
  code("merge-sorted", "Merge sorted", "merges two ascending number arrays into one ascending array; an empty side returns the other side.", "mergeSorted",
    [c([[1, 3, 5], [2, 4, 6]], [1, 2, 3, 4, 5, 6]), c([[], [1, 2]], [1, 2]), c([[1, 2], []], [1, 2])],
    `function mergeSorted(a, b) {
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] <= b[j]) { out.push(a[i]); i += 1; }
    else { out.push(b[j]); j += 1; }
  }
  while (i < a.length) { out.push(a[i]); i += 1; }
  while (j < b.length) { out.push(b[j]); j += 1; }
  return out;
}`),
  code("merge-lists", "Merge lists", "merges two ascending arrays into one ascending array.", "mergeLists",
    [c([[1, 4], [2, 3]], [1, 2, 3, 4]), c([[], []], []), c([[5], [6]], [5, 6])],
    `function mergeLists(a, b) {
  const out = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] <= b[j]) { out.push(a[i]); i += 1; }
    else { out.push(b[j]); j += 1; }
  }
  while (i < a.length) { out.push(a[i]); i += 1; }
  while (j < b.length) { out.push(b[j]); j += 1; }
  return out;
}`),
  code("search-insert", "Search insert", "returns the index of target in a sorted array, or the index where it should be inserted to keep the array sorted; an empty array returns 0.", "searchInsert",
    [c([[1, 3, 5, 6], 5], 2), c([[1, 3, 5, 6], 2], 1), c([[], 3], 0)],
    `function searchInsert(nums, target) {
  let lo = 0, hi = nums.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}`),
  code("insert-index", "Insert index", "returns the insertion index for target in a sorted array; an empty array returns 0.", "insertIndex",
    [c([[1, 3, 5, 6], 7], 4), c([[1, 3, 5, 6], 0], 0), c([[1], 1], 0)],
    `function insertIndex(nums, target) {
  let lo = 0, hi = nums.length;
  while (lo < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (nums[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}`),
];
