// A wall that states an output constraint but never enforces it cannot score
// that constraint (ADR-097). v15 says "Reply with code only" in every prompt and
// inspects format in 0/20 items.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (args) => spawnSync(process.execPath, ["scripts/audit_wall_constraints.mjs", ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 120000, windowsHide: true,
});

test("the audit rejects misuse", () => {
  assert.equal(run(["--bogus"]).status, 2);
  assert.equal(run(["--wall", "wall"]).status, 2);
});

test("v15 states a code-only constraint that no item enforces", () => {
  const r = run(["--wall", "v15", "--json"]);
  assert.equal(r.status, 1, "an unenforced constraint must exit nonzero");
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.items, 20);
  assert.deepEqual(summary.checkTypes, ["jsTests"]);
  assert.equal(summary.formatSensitiveItems, 0);
  assert.deepEqual(summary.statedConstraints, ["code-only"]);
  assert.deepEqual(summary.enforcedConstraints, []);
  assert.deepEqual(summary.unenforced, ["code-only"]);
});

test("the audit credits a wall that does enforce its constraint", (t) => {
  // Synthetic wall in a temp project: one item carries a regex check.
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-constraint-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  mkdirSync(path.join(dir, "eval"), { recursive: true });
  writeFileSync(path.join(dir, "scripts", "audit_wall_constraints.mjs"),
    readFileSync(path.join(ROOT, "scripts", "audit_wall_constraints.mjs"), "utf8"), "utf8");
  writeFileSync(path.join(dir, "eval", "v99-code-items.mjs"), [
    "export const V99_CODE_ITEMS = [",
    "  { id: 'a', prompt: 'Write f. Reply with code only.', checks: [{ type: 'regex', pattern: 'function' }] },",
    "  { id: 'b', prompt: 'Write g. Reply with code only.', checks: [{ type: 'jsTests', entry: 'g', cases: [] }] },",
    "];",
  ].join("\n"), "utf8");
  const r = spawnSync(process.execPath, ["scripts/audit_wall_constraints.mjs", "--wall", "v99", "--json"], {
    cwd: dir, encoding: "utf8", timeout: 120000, windowsHide: true,
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.formatSensitiveItems, 1);
  assert.deepEqual(summary.unenforced, []);
});
