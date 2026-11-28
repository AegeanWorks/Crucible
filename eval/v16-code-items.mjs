// v16 wall — built to the rules pre-registered in docs/run16-stage1-plan.md:
//   * no case expects a constant, so no check is free to a constant implementation
//     (in practice: no boolean-returning items - they caused 100% of v15's free checks)
//   * every item mixes cases so a half-solution cannot clear it
//   * grid items include a last-index case
//   * one item enforces the "code only" constraint with a regex check
//   * ten families used by no earlier wall and by no corpus row
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref, extraChecks = []) => ({
  id: `v16-${id}`,
  label,
  category: "code-v16",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [...extraChecks, { type: "jsTests", entry, cases }],
  ref,
});

// A reply that satisfies the prompt's stated constraint: code, no prose, no fence.
const CODE_ONLY = {
  type: "regex",
  pattern: "^(?![\\s\\S]*```)[\\s\\S]*function\\s+[A-Za-z_$][\\w$]*\\s*\\(",
};

const ZIGZAG = `function NAME(s, numRows) {
  if (numRows === 1 || s.length <= numRows) return s;
  const rows = Array.from({ length: numRows }, () => "");
  let r = 0, dir = 1;
  for (const ch of s) {
    rows[r] += ch;
    if (r === 0) dir = 1;
    else if (r === numRows - 1) dir = -1;
    r += dir;
  }
  return rows.join("");
}`;
const MULTIPLY = `function NAME(a, b) {
  if (a === "0" || b === "0") return "0";
  const res = new Array(a.length + b.length).fill(0);
  for (let i = a.length - 1; i >= 0; i -= 1) {
    for (let j = b.length - 1; j >= 0; j -= 1) {
      const mul = Number(a[i]) * Number(b[j]);
      const p2 = i + j + 1;
      const sum = mul + res[p2];
      res[p2] = sum % 10;
      res[i + j] += Math.floor(sum / 10);
    }
  }
  return res.join("").replace(/^0+/, "") || "0";
}`;
const TITLE = `function NAME(n) {
  let s = "";
  let value = n;
  while (value > 0) {
    value -= 1;
    s = String.fromCharCode(65 + (value % 26)) + s;
    value = Math.floor(value / 26);
  }
  return s;
}`;
const SUMMARY = `function NAME(nums) {
  const out = [];
  let i = 0;
  while (i < nums.length) {
    let j = i;
    while (j + 1 < nums.length && nums[j + 1] === nums[j] + 1) j += 1;
    out.push(i === j ? String(nums[i]) : nums[i] + "->" + nums[j]);
    i = j + 1;
  }
  return out;
}`;
const SMALLER = `function NAME(nums) {
  const sorted = [];
  const out = new Array(nums.length);
  for (let i = nums.length - 1; i >= 0; i -= 1) {
    let lo = 0, hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid] < nums[i]) lo = mid + 1;
      else hi = mid;
    }
    out[i] = lo;
    sorted.splice(lo, 0, nums[i]);
  }
  return out;
}`;
const DIAGONAL = `function NAME(matrix) {
  const m = matrix.length, n = matrix[0].length;
  let d = 1 - n;
  while (d <= m - 1) {
    const vals = [];
    for (let i = 0; i < m; i += 1) {
      const j = i - d;
      if (j >= 0 && j < n) vals.push(matrix[i][j]);
    }
    vals.sort((a, b) => a - b);
    let k = 0;
    for (let i = 0; i < m; i += 1) {
      const j = i - d;
      if (j >= 0 && j < n) { matrix[i][j] = vals[k]; k += 1; }
    }
    d += 1;
  }
  return matrix;
}`;
const WINDOW = `function NAME(s, t) {
  const need = new Map();
  for (const ch of t) need.set(ch, (need.get(ch) || 0) + 1);
  let missing = t.length, left = 0, best = null;
  for (let right = 0; right < s.length; right += 1) {
    const ch = s[right];
    if (need.has(ch)) {
      need.set(ch, need.get(ch) - 1);
      if (need.get(ch) >= 0) missing -= 1;
    }
    while (missing === 0) {
      const cand = s.slice(left, right + 1);
      if (best === null || cand.length < best.length) best = cand;
      const lc = s[left];
      if (need.has(lc)) {
        need.set(lc, need.get(lc) + 1);
        if (need.get(lc) > 0) missing += 1;
      }
      left += 1;
    }
  }
  return best === null ? "" : best;
}`;
const TRANSPOSE = `function NAME(matrix) {
  const m = matrix.length, n = matrix[0].length;
  const out = Array.from({ length: n }, () => new Array(m));
  for (let i = 0; i < m; i += 1) {
    for (let j = 0; j < n; j += 1) out[j][i] = matrix[i][j];
  }
  return out;
}`;
const SAY = `function NAME(n) {
  let s = "1";
  for (let i = 1; i < n; i += 1) {
    let next = "";
    for (let j = 0; j < s.length;) {
      let k = j;
      while (k < s.length && s[k] === s[j]) k += 1;
      next += String(k - j) + s[j];
      j = k;
    }
    s = next;
  }
  return s;
}`;
const MISSING = `function NAME(nums) {
  const seen = new Set(nums);
  let n = 1;
  while (seen.has(n)) n += 1;
  return n;
}`;

const ref = (template, name) => template.replaceAll("NAME", name);

export const V16_CODE_ITEMS = [
  code("zigzag", "Zigzag conversion", "returns s written in a zigzag with numRows rows and then read row by row.", "convert",
    [c(["PAYPALISHIRING", 3], "PAHNAPLSIIGYIR"), c(["PAYPALISHIRING", 4], "PINALSIGYAHRPI"), c(["A", 1], "A")],
    ref(ZIGZAG, "convert")),
  code("zigzag-short", "Zigzag, two rows", "returns s written in a zigzag of numRows rows read row by row.", "zigzagConvert",
    [c(["ABCD", 2], "ACBD"), c(["ABCDE", 3], "AEBDC"), c(["XY", 2], "XY")],
    ref(ZIGZAG, "zigzagConvert")),
  code("multiply", "String multiplication", "returns the product of two non-negative integers given as decimal strings, without using BigInt.", "multiply",
    [c(["2", "3"], "6"), c(["123", "456"], "56088"), c(["0", "5"], "0")],
    ref(MULTIPLY, "multiply")),
  code("multiply-wide", "Wide string product", "returns the decimal product of two non-negative integer strings, without BigInt.", "multiplyStrings",
    [c(["9", "9"], "81"), c(["10", "10"], "100"), c(["1", "1"], "1")],
    ref(MULTIPLY, "multiplyStrings")),
  code("column-title", "Excel column title", "returns the spreadsheet column title for a positive column number.", "convertToTitle",
    [c([1], "A"), c([28], "AB"), c([701], "ZY")],
    ref(TITLE, "convertToTitle")),
  code("column-title-wide", "Column title, wider", "returns the spreadsheet column title for the given positive number.", "columnTitle",
    [c([26], "Z"), c([52], "AZ"), c([703], "AAA")],
    ref(TITLE, "columnTitle")),
  code("summary-ranges", "Summary ranges", "returns the shortest list of ranges covering a sorted array of unique integers, as strings.", "summaryRanges",
    [c([[0, 1, 2, 4, 5, 7]], ["0->2", "4->5", "7"]), c([[0, 2, 3, 4, 6, 8, 9]], ["0", "2->4", "6", "8->9"]), c([[1]], ["1"])],
    ref(SUMMARY, "summaryRanges")),
  code("summary-ranges-two", "Summary ranges, negatives", "returns the shortest range list for the sorted unique integers, allowing negative values.", "summarizeRanges",
    [c([[1, 2, 3]], ["1->3"]), c([[5]], ["5"]), c([[-3, -2, 0, 1, 2, 4]], ["-3->-2", "0->2", "4"])],
    ref(SUMMARY, "summarizeRanges")),
  code("count-smaller", "Count smaller to the right", "returns, for each index, how many later elements are strictly smaller.", "countSmaller",
    [c([[5, 2, 6, 1]], [2, 1, 1, 0]), c([[2, 1]], [1, 0]), c([[1, 1]], [0, 0])],
    ref(SMALLER, "countSmaller")),
  code("count-smaller-dup", "Count smaller, with duplicates", "returns for each index the number of strictly smaller values to its right.", "smallerCounts",
    [c([[3, 1, 2]], [2, 0, 0]), c([[10, 5, 5, 1]], [3, 1, 1, 0]), c([[7]], [0])],
    ref(SMALLER, "smallerCounts")),
  code("diagonal-sort", "Diagonal sort", "returns the matrix with every top-left to bottom-right diagonal sorted ascending.", "diagonalSort",
    [c([[[3, 3, 1, 1], [2, 2, 1, 2], [1, 1, 1, 2]]], [[1, 1, 1, 1], [1, 2, 2, 2], [1, 2, 3, 3]]), c([[[1]]], [[1]]), c([[[9, 3], [1, 7]]], [[7, 3], [1, 9]])],
    ref(DIAGONAL, "diagonalSort")),
  code("diagonal-sort-last", "Diagonal sort, last column", "returns the matrix with each diagonal from top-left to bottom-right sorted ascending.", "sortDiagonals",
    [c([[[4, 9], [1, 2]]], [[2, 9], [1, 4]]), c([[[8, 4], [2, 6]]], [[6, 4], [2, 8]]), c([[[5]]], [[5]])],
    ref(DIAGONAL, "sortDiagonals")),
  code("min-window", "Minimum window substring", "returns the shortest substring of s containing every character of t including repeats, or an empty string when none exists.", "minWindow",
    [c(["ADOBECODEBANC", "ABC"], "BANC"), c(["AA", "AA"], "AA"), c(["ab", "b"], "b")],
    ref(WINDOW, "minWindow")),
  code("min-window-tight", "Smallest window", "returns the smallest substring of s covering all characters of t with multiplicity.", "smallestWindow",
    [c(["aab", "ab"], "ab"), c(["abc", "c"], "c"), c(["bba", "ab"], "ba")],
    ref(WINDOW, "smallestWindow")),
  code("transpose", "Transpose matrix", "returns the transpose of a rectangular matrix.", "transpose",
    [c([[[1, 2, 3], [4, 5, 6]]], [[1, 4], [2, 5], [3, 6]]), c([[[1]]], [[1]]), c([[[1, 2]]], [[1], [2]])],
    ref(TRANSPOSE, "transpose")),
  code("transpose-square", "Transpose square matrix", "returns the transpose of the given matrix.", "transposeMatrix",
    [c([[[1, 2], [3, 4]]], [[1, 3], [2, 4]]), c([[[5]]], [[5]]), c([[[1, 2, 3]]], [[1], [2], [3]])],
    ref(TRANSPOSE, "transposeMatrix")),
  code("count-and-say", "Count and say", "returns the nth term of the count-and-say sequence, which starts at 1.", "countAndSay",
    [c([1], "1"), c([4], "1211"), c([5], "111221")],
    ref(SAY, "countAndSay"), [CODE_ONLY]),
  code("look-and-say", "Look and say", "returns the nth count-and-say term, starting from 1.", "lookAndSay",
    [c([2], "11"), c([3], "21"), c([6], "312211")],
    ref(SAY, "lookAndSay")),
  code("first-missing", "First missing positive", "returns the smallest positive integer absent from the array.", "firstMissingPositive",
    [c([[1, 2, 0]], 3), c([[3, 4, -1, 1]], 2), c([[7, 8, 9, 11, 12]], 1)],
    ref(MISSING, "firstMissingPositive")),
  code("first-missing-small", "Smallest missing positive", "returns the smallest positive integer not present in nums.", "smallestMissing",
    [c([[1]], 2), c([[2]], 1), c([[1, 2, 3]], 4)],
    ref(MISSING, "smallestMissing")),
];
