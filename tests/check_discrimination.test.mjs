// 30% of the v15 check total is free: a constant return passes those cases
// individually. That is the measured floor of the check rate and the
// quantification of ADR-098. Note the precise claim: a single constant does NOT
// clear an item whose expectations are mixed (the item requires all cases), but
// it banks each free check - `return false` on sudoku-ok earns 2/3 while the
// item fails, which is exactly what every arm did.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (args) => spawnSync(process.execPath, ["scripts/audit_check_discrimination.mjs", ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 600000, windowsHide: true,
});

test("the audit rejects misuse", () => {
  assert.equal(run(["--bogus"]).status, 2);
  assert.equal(run(["--wall", "notawall"]).status, 2);
});

test("v15 carries 18 free checks out of 60 and four fully-free items", () => {
  const r = run(["--wall", "v15", "--json"]);
  assert.equal(r.status, 1, "free checks must exit nonzero");
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.items, 20);
  assert.equal(summary.checks, 60);
  assert.equal(summary.freeChecks, 18);
  assert.equal(summary.discriminatingChecks, 42);
  assert.equal(summary.freeShare, 0.3);
  assert.deepEqual(
    summary.weakest.filter((entry) => entry.free.startsWith("3/3")).map((entry) => entry.id).sort(),
    ["v15-grid-word", "v15-sudoku-ok", "v15-valid-sudoku", "v15-word-search"],
  );
});

test("the free checks explain the observed sudoku-ok floor", () => {
  const r = run(["--wall", "v15", "--json"]);
  const summary = JSON.parse(r.stdout);
  const sudoku = summary.perItem.find((entry) => entry.id === "v15-sudoku-ok");
  // Each case is individually bankable: the valid board by `true`, the two
  // invalid boards by `false`. Every arm scored 2/3 (the two false cases).
  assert.equal(sudoku.freeChecks, 3, "all three cases are individually free");
  assert.deepEqual(sudoku.free.map((f) => f.wonBy).flat(), ["true", "false", "false"]);
});
