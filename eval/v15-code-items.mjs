// Fresh v15 wall for the run-15 efficiency cycle. Ten array/grid/backtracking/
// string families not used by v9-v14 or any corpus. Frozen before scoring.
const c = (args, expect) => ({ args, expect });
const code = (id, label, spec, entry, cases, ref) => ({
  id: `v15-${id}`,
  label,
  category: "code-v15",
  prompt: `Write a JavaScript function named ${entry} that ${spec} Reply with code only.`,
  maxTokens: 384,
  checks: [{ type: "jsTests", entry, cases }],
  ref,
});

const ROTATE = `function NAME(matrix) {
  const n = matrix.length;
  const out = Array.from({ length: n }, () => Array(n).fill(0));
  for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) out[j][n - 1 - i] = matrix[i][j];
  return out;
}`;
const RAIN = `function NAME(heights) {
  let left = 0, right = heights.length - 1, leftMax = 0, rightMax = 0, total = 0;
  while (left < right) {
    if (heights[left] < heights[right]) {
      leftMax = Math.max(leftMax, heights[left]);
      total += leftMax - heights[left];
      left += 1;
    } else {
      rightMax = Math.max(rightMax, heights[right]);
      total += rightMax - heights[right];
      right -= 1;
    }
  }
  return total;
}`;
const EXCEPT = `function NAME(nums) {
  const n = nums.length;
  const out = Array(n).fill(1);
  let left = 1;
  for (let i = 0; i < n; i += 1) { out[i] = left; left *= nums[i]; }
  let right = 1;
  for (let i = n - 1; i >= 0; i -= 1) { out[i] *= right; right *= nums[i]; }
  return out;
}`;
const CONSEC = `function NAME(nums) {
  const set = new Set(nums);
  let best = 0;
  for (const value of set) {
    if (set.has(value - 1)) continue;
    let cur = value, len = 1;
    while (set.has(cur + 1)) { cur += 1; len += 1; }
    best = Math.max(best, len);
  }
  return best;
}`;
const ISLANDS = `function NAME(grid) {
  const rows = grid.length;
  if (!rows) return 0;
  const cols = grid[0].length;
  let count = 0;
  for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) {
    if (grid[i][j] !== "1") continue;
    count += 1;
    const stack = [[i, j]];
    grid[i][j] = "0";
    while (stack.length) {
      const [r, c] = stack.pop();
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nr = r + dr, nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && grid[nr][nc] === "1") {
          grid[nr][nc] = "0";
          stack.push([nr, nc]);
        }
      }
    }
  }
  return count;
}`;
const WORD = `function NAME(board, word) {
  const rows = board.length, cols = rows ? board[0].length : 0;
  const walk = (r, c, k) => {
    if (k === word.length) return true;
    if (r < 0 || r >= rows || c < 0 || c >= cols || board[r][c] !== word[k]) return false;
    const ch = board[r][c];
    board[r][c] = "#";
    const found = walk(r + 1, c, k + 1) || walk(r - 1, c, k + 1) || walk(r, c + 1, k + 1) || walk(r, c - 1, k + 1);
    board[r][c] = ch;
    return found;
  };
  for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) if (walk(i, j, 0)) return true;
  return false;
}`;
const ZEROES = `function NAME(matrix) {
  const rows = matrix.length, cols = rows ? matrix[0].length : 0;
  const zeroRows = new Set(), zeroCols = new Set();
  for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) {
    if (matrix[i][j] === 0) { zeroRows.add(i); zeroCols.add(j); }
  }
  for (let i = 0; i < rows; i += 1) for (let j = 0; j < cols; j += 1) {
    if (zeroRows.has(i) || zeroCols.has(j)) matrix[i][j] = 0;
  }
  return matrix;
}`;
const PARENS = `function NAME(n) {
  const out = [];
  const build = (s, open, close) => {
    if (s.length === 2 * n) { out.push(s); return; }
    if (open < n) build(s + "(", open + 1, close);
    if (close < open) build(s + ")", open, close + 1);
  };
  build("", 0, 0);
  return out.sort();
}`;
const SIMPLIFY = `function NAME(pathText) {
  const stack = [];
  for (const part of pathText.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return "/" + stack.join("/");
}`;
const SUDOKU = `function NAME(board) {
  const seen = (values) => {
    const set = new Set();
    for (const value of values) {
      if (value === ".") continue;
      if (set.has(value)) return false;
      set.add(value);
    }
    return true;
  };
  for (let i = 0; i < 9; i += 1) {
    if (!seen(board[i])) return false;
    if (!seen(board.map((row) => row[i]))) return false;
    const box = [];
    for (let r = 0; r < 3; r += 1) for (let col = 0; col < 3; col += 1) {
      box.push(board[Math.floor(i / 3) * 3 + r][(i % 3) * 3 + col]);
    }
    if (!seen(box)) return false;
  }
  return true;
}`;

const ref = (template, name) => template.replaceAll("NAME", name);

const SUDOKU_VALID = [
  ["5", "3", ".", ".", "7", ".", ".", ".", "."],
  ["6", ".", ".", "1", "9", "5", ".", ".", "."],
  [".", "9", "8", ".", ".", ".", ".", "6", "."],
  ["8", ".", ".", ".", "6", ".", ".", ".", "3"],
  ["4", ".", ".", "8", ".", "3", ".", ".", "1"],
  ["7", ".", ".", ".", "2", ".", ".", ".", "6"],
  [".", "6", ".", ".", ".", ".", "2", "8", "."],
  [".", ".", ".", "4", "1", "9", ".", ".", "5"],
  [".", ".", ".", ".", "8", ".", ".", "7", "9"],
];
const SUDOKU_ROW = SUDOKU_VALID.map((row) => [...row]);
SUDOKU_ROW[0][2] = "5";
const SUDOKU_BOX = SUDOKU_VALID.map((row) => [...row]);
SUDOKU_BOX[1][1] = "3";

export const V15_CODE_ITEMS = [
  code("rotate-image", "Rotate image", "returns the n by n matrix rotated 90 degrees clockwise; an empty matrix returns an empty matrix.", "rotateImage",
    [c([[[1, 2], [3, 4]]], [[3, 1], [4, 2]]), c([[[1]]], [[1]]), c([[]], [])],
    ref(ROTATE, "rotateImage")),
  code("rotate-matrix", "Rotate matrix", "returns the square matrix turned 90 degrees clockwise.", "rotateMatrix",
    [c([[[1, 2, 3], [4, 5, 6], [7, 8, 9]]], [[7, 4, 1], [8, 5, 2], [9, 6, 3]]), c([[[2, 4], [6, 8]]], [[6, 2], [8, 4]]), c([[[7]]], [[7]])],
    ref(ROTATE, "rotateMatrix")),
  code("trapping-rain-water", "Trapping rain water", "returns the units of rain water trapped between bars of the given heights; an empty array traps 0.", "trapWater",
    [c([[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1]], 6), c([[]], 0), c([[4, 2, 0, 3, 2, 5]], 9)],
    ref(RAIN, "trapWater")),
  code("rain-water", "Rain water", "returns the trapped water for the bar heights; empty gives 0.", "rainWater",
    [c([[3, 0, 2, 0, 4]], 7), c([[1, 2, 3]], 0), c([[2, 0, 2]], 2)],
    ref(RAIN, "rainWater")),
  code("product-except-self", "Product except self", "returns an array where position i is the product of every other number, computed without division; an empty array returns an empty array.", "productExceptSelf",
    [c([[1, 2, 3, 4]], [24, 12, 8, 6]), c([[-1, 1, 0, -3, 3]], [0, 0, 9, 0, 0]), c([[2, 3]], [3, 2])],
    ref(EXCEPT, "productExceptSelf")),
  code("except-product", "Except product", "returns the array of all-element products with each index excluded, without division.", "exceptProduct",
    [c([[5, 6]], [6, 5]), c([[1, 0, 2]], [0, 2, 0]), c([[1, 1, 1]], [1, 1, 1])],
    ref(EXCEPT, "exceptProduct")),
  code("longest-consecutive", "Longest consecutive", "returns the length of the longest run of consecutive integers in nums, regardless of order; an empty array gives 0.", "longestConsecutive",
    [c([[100, 4, 200, 1, 3, 2]], 4), c([[]], 0), c([[1, 2, 0, 1]], 3)],
    ref(CONSEC, "longestConsecutive")),
  code("consecutive-run", "Consecutive run", "returns the longest consecutive-integer run length in nums.", "consecutiveRun",
    [c([[5, 6, 7]], 3), c([[9, 1, 4, 7, 3, 2, 8]], 4), c([[10]], 1)],
    ref(CONSEC, "consecutiveRun")),
  code("count-islands", "Count islands", "counts the 4-connected groups of 1 cells in a grid of string 0 and 1 cells; an empty grid gives 0.", "countIslands",
    [c([[["1", "1", "0"], ["0", "1", "0"], ["0", "0", "1"]]], 2), c([[["0"]]], 0), c([[["1", "0", "1", "0"], ["0", "0", "0", "0"], ["1", "1", "0", "1"]]], 4)],
    ref(ISLANDS, "countIslands")),
  code("island-count", "Island count", "counts 4-connected 1 regions in the grid; empty gives 0.", "islandCount",
    [c([[["1", "1"], ["1", "1"]]], 1), c([[["1", "0"], ["0", "1"]]], 2), c([[[]]], 0)],
    ref(ISLANDS, "islandCount")),
  code("word-search", "Word search", "returns true when word can be traced through edge-adjacent cells of the board without reusing a cell; an empty board matches only an empty word.", "wordSearch",
    [c([[["A", "B", "C", "E"], ["S", "F", "C", "S"], ["A", "D", "E", "E"]], "ABCCED"], true), c([[["A", "B", "C", "E"], ["S", "F", "C", "S"], ["A", "D", "E", "E"]], "ABCB"], false), c([[["a"]], "a"], true)],
    ref(WORD, "wordSearch")),
  code("grid-word", "Grid word", "returns true when word exists as an edge-adjacent path in the board without reuse.", "gridWord",
    [c([[["a", "b"], ["c", "d"]], "abdc"], true), c([[["a", "b"], ["c", "d"]], "bca"], false), c([[["a"]], "b"], false)],
    ref(WORD, "gridWord")),
  code("set-matrix-zeroes", "Set matrix zeroes", "returns the matrix after setting every cell in a row or column that contains a zero to zero.", "setZeroes",
    [c([[[1, 1, 1], [1, 0, 1], [1, 1, 1]]], [[1, 0, 1], [0, 0, 0], [1, 0, 1]]), c([[[0, 1], [2, 3]]], [[0, 0], [0, 3]]), c([[[1]]], [[1]])],
    ref(ZEROES, "setZeroes")),
  code("zero-matrix", "Zero matrix", "returns the matrix with zero rows and columns zeroed.", "zeroMatrix",
    [c([[[2, 0], [1, 2]]], [[0, 0], [1, 0]]), c([[[1, 2], [3, 4]]], [[1, 2], [3, 4]]), c([[[0]]], [[0]])],
    ref(ZEROES, "zeroMatrix")),
  code("generate-parentheses", "Generate parentheses", "returns all well-formed strings with n pairs of parentheses in ascending order; n of 0 returns an array with the empty string.", "generateParens",
    [c([1], ["()"]), c([2], ["(())", "()()"]), c([0], [""])],
    ref(PARENS, "generateParens")),
  code("paren-combos", "Paren combos", "returns every balanced n-pair parenthesis string, sorted ascending; n of 0 gives the empty string only.", "parenCombos",
    [c([3], ["((()))", "(()())", "(())()", "()(())", "()()()"]), c([1], ["()"]), c([0], [""])],
    ref(PARENS, "parenCombos")),
  code("simplify-path", "Simplify path", "returns the canonical absolute Unix path for pathText, resolving dot, dot-dot, and repeated slashes; the root is a single slash.", "simplifyPath",
    [c(["/home/"], "/home"), c(["/../"], "/"), c(["/a/./b/../../c/"], "/c")],
    ref(SIMPLIFY, "simplifyPath")),
  code("canonical-path", "Canonical path", "returns the simplified absolute Unix path for pathText.", "canonicalPath",
    [c(["/a//b////c/d//././/.."], "/a/b/c"), c(["/"], "/"), c(["/..."], "/...")],
    ref(SIMPLIFY, "canonicalPath")),
  code("valid-sudoku", "Valid sudoku", "returns true when no digit repeats in any row, column, or 3 by 3 box of the 9 by 9 board of digit and dot strings.", "isValidSudoku",
    [c([SUDOKU_VALID], true), c([SUDOKU_ROW], false), c([SUDOKU_BOX], false)],
    ref(SUDOKU, "isValidSudoku")),
  code("sudoku-ok", "Sudoku ok", "returns true when the 9 by 9 digit board has no row, column, or box duplicate.", "sudokuOk",
    [c([SUDOKU_VALID], true), c([SUDOKU_ROW], false), c([SUDOKU_BOX], false)],
    ref(SUDOKU, "sudokuOk")),
];
