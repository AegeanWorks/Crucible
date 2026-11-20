// The wall-strength audit must keep telling the truth about v15: every item's
// reference passes, and the only mutant class that escapes is the known
// last-iteration off-by-one on grid-shaped items. That gap is recorded (ADR-081)
// because v15 is spent; a future wall must not inherit it silently.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const audit = (args) => spawnSync(process.execPath, ["scripts/audit_wall_mutants.mjs", ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 600000, windowsHide: true,
});

test("the wall audit rejects an unknown flag before doing any work", () => {
  const r = audit(["--bogus"]);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /Why:/);
  assert.match(r.stderr, /Fix:/);
});

test("v15 admits exactly the recorded mutant class", () => {
  const r = audit(["--wall", "v15", "--json"]);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.items, 20);
  assert.ok(summary.mutantsApplied >= 100, `expected a broad mutant set, got ${summary.mutantsApplied}`);
  assert.deepEqual(
    summary.weak.map((entry) => entry.id).sort(),
    ["v15-grid-word", "v15-set-matrix-zeroes", "v15-sudoku-ok", "v15-valid-sudoku", "v15-zero-matrix"],
  );
  for (const entry of summary.weak) {
    assert.deepEqual(entry.survivors.map((s) => s.mutant), ["first-loop-off-by-one"], entry.id);
  }
  assert.equal(r.status, 1, "a known-gap wall must exit nonzero so no new wall can be frozen with survivors");
});

test("every v15 reference passes under the pinned grader", () => {
  const r = audit(["--wall", "v15", "--json"]);
  const summary = JSON.parse(r.stdout);
  const failing = summary.weak.filter((entry) => !entry.referencePasses).map((entry) => entry.id);
  assert.deepEqual(failing, []);
});
