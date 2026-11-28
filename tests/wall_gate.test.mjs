// A wall must clear three static criteria before it is frozen: no surviving
// mutant, every stated constraint enforced, and no check a constant can bank.
// They lived as three separate commands, which is how one gets skipped.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SCRIPTS = [
  "wall_gate.mjs",
  "audit_wall_mutants.mjs",
  "audit_wall_constraints.mjs",
  "audit_check_discrimination.mjs",
  "duck-root.mjs", // imported by the mutation and constraint audits
];

// The audits import the pinned grader suite, so a fixture project must be given
// one through the documented override.
const DUCK = existsSync(path.join(ROOT, ".grader", "modelduck-v17", "benchmarks", "suite.mjs"))
  ? path.join(ROOT, ".grader", "modelduck-v17")
  : path.resolve(ROOT, "..", "modelduck");

const gate = (args, cwd = ROOT) => spawnSync(process.execPath, ["scripts/wall_gate.mjs", ...args], {
  cwd, encoding: "utf8", timeout: 600000, windowsHide: true,
  env: { ...process.env, CRUCIBLE_MODELDUCK: DUCK },
});

/** A throwaway project carrying the gate and one synthetic wall. */
function fixture(t, itemsSource) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-gate-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  mkdirSync(path.join(dir, "eval"), { recursive: true });
  for (const name of SCRIPTS) {
    writeFileSync(path.join(dir, "scripts", name),
      readFileSync(path.join(ROOT, "scripts", name), "utf8"), "utf8");
  }
  writeFileSync(path.join(dir, "eval", "v99-code-items.mjs"), itemsSource, "utf8");
  return dir;
}

test("the gate rejects misuse before running any audit", () => {
  assert.equal(gate(["--bogus"]).status, 2);
  assert.equal(gate(["--wall", "wall"]).status, 2);
  assert.equal(gate(["--bar", "x"]).status, 2);
  assert.equal(gate(["--wall", "v99", "--scores", "a.json"]).status, 2, "--scores needs --bar");
});

test("a wall that clears every criterion passes", (t) => {
  // One item, one case whose expectation the reference actually produces (2+3=5)
  // and that no constant in the audit list equals, and a prompt that
  // states no output constraint - so all three audits are satisfied.
  const dir = fixture(t, [
    "export const V99_CODE_ITEMS = [",
    "  { id: 'v99-sum', label: 'Sum', category: 'code-v99',",
    "    prompt: 'Write a JavaScript function named sum that adds two numbers.',",
    "    maxTokens: 64,",
    "    checks: [{ type: 'jsTests', entry: 'sum', cases: [{ args: [2, 3], expect: 5 }] }],",
    "    ref: 'function sum(a, b) { return a + b; }' },",
    "];",
  ].join("\n"));
  const r = gate(["--wall", "v99", "--json"], dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.ready, true);
  assert.deepEqual(summary.checks.map((entry) => entry.name), ["mutants", "constraints", "free-checks"]);
  assert.deepEqual(summary.failed, []);
});

test("a wall with a free check and an unenforced constraint fails both", (t) => {
  const dir = fixture(t, [
    "export const V99_CODE_ITEMS = [",
    "  { id: 'v99-true', label: 'Always', category: 'code-v99',",
    "    prompt: 'Write a function named ok. Reply with code only.',",
    "    maxTokens: 64,",
    "    checks: [{ type: 'jsTests', entry: 'ok', cases: [{ args: [], expect: true }] }],",
    "    ref: 'function ok() { return true; }' },",
    "];",
  ].join("\n"));
  const r = gate(["--wall", "v99", "--json"], dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const summary = JSON.parse(r.stdout);
  // The two audits are complementary rather than redundant: a reference that
  // already returns `true` makes the `return true` mutation a no-op, which the
  // mutant audit correctly filters out - so only the free-check audit can see
  // that a constant satisfies this case.
  assert.deepEqual(summary.failed.sort(), ["constraints", "free-checks"]);
  const free = summary.checks.find((entry) => entry.name === "free-checks");
  assert.match(free.detail, /1\/1 checks/);
  const constraints = summary.checks.find((entry) => entry.name === "constraints");
  assert.match(constraints.detail, /format-sensitive items 0\/1/);
});
