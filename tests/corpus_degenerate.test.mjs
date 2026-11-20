// The cheap pre-freeze gate: a row whose cases all expect the same value cannot
// discriminate, so returning that literal passes. v15 is clean; the frozen
// run-13 corpus carries 12 such rows, recorded (ADR-082) rather than rewritten,
// because its canonical identity is the record of the runs that used it.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const audit = (args) => spawnSync(process.execPath, ["scripts/audit_wall_mutants.mjs", ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 300000, windowsHide: true,
});

test("the v15 wall has no row with a single expectation value", () => {
  const r = audit(["--wall", "v15", "--degenerate-only", "--json"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.items, 20);
  assert.deepEqual(summary.degenerate, []);
});

test("the frozen run-13 corpus reports exactly its recorded degenerate rows", (t) => {
  const corpus = path.join(ROOT, "runs", "corpus", "run13.combined.json");
  if (!existsSync(corpus)) {
    t.skip("run-13 corpus is gitignored run output");
    return;
  }
  const r = audit(["--corpus", "runs/corpus/run13.combined.json", "--degenerate-only", "--json"]);
  assert.equal(r.status, 1, "a corpus with degenerate rows must exit nonzero");
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.items, 400, "76 suite rows + 120 retention + 200 broad + 80 dp become runnable");
  assert.deepEqual(summary.degenerate.map((entry) => entry.id), [
    "syn-broad-intersection-1",
    "syn-broad-palindrome-0",
    "syn-broad-palindrome-3",
    "syn-broad-object-values-7",
    "syn-dp-edit-distance-2",
    "syn-dp-lcs-4",
    "syn-dp-word-break-0",
    "syn-dp-word-break-3",
    "syn-dp-word-break-4",
    "syn-dp-word-break-5",
    "syn-dp-decode-ways-4",
    "syn-dp-subarray-sum-k-0",
  ]);
});

test("the corpus audit refuses a path outside runs/corpus", () => {
  const r = audit(["--corpus", "../data/train.manifest.json", "--degenerate-only"]);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /must name a file under runs\/corpus\//);
});
