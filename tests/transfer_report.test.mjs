// A future cycle must be able to tell a style-only adapter from a capability
// gain. Run-15 rewrote 100% of replies while item scores netted a wash (ADR-096);
// without a format axis that reads as "nothing happened".
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (args, cwd = ROOT) => spawnSync(process.execPath, ["scripts/transfer_report.mjs", ...args], {
  cwd, encoding: "utf8", timeout: 120000, windowsHide: true,
});

test("the report rejects misuse", () => {
  assert.equal(run([]).status, 2);
  assert.equal(run(["--base-gens", "a.json"]).status, 2);
  assert.equal(run(["--base-gens", "a.json", "--cand-gens", "b.json", "--bogus"]).status, 2);
});

test("it separates a style-only adapter from a capability gain", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-transfer-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  writeFileSync(path.join(dir, "scripts", "transfer_report.mjs"),
    readFileSync(path.join(ROOT, "scripts", "transfer_report.mjs"), "utf8"), "utf8");

  const gens = (rows) => ({ gens: rows.map(([id, fenced, passed]) => ({
    id, text: `${fenced ? "```js\n" : ""}function f(){}\n${fenced ? "```" : ""}`,
    passed, total: 3,
  })) });

  // Style-only: every reply changes shape, no item moves.
  writeFileSync(path.join(dir, "style-base.json"), JSON.stringify(gens([
    ["a", true, 3], ["b", true, 1],
  ])), "utf8");
  writeFileSync(path.join(dir, "style-cand.json"), JSON.stringify(gens([
    ["a", false, 3], ["b", false, 1],
  ])), "utf8");
  const style = JSON.parse(run(["--base-gens", "style-base.json", "--cand-gens", "style-cand.json", "--json"], dir).stdout);
  assert.equal(style.format.flips, 2);
  assert.equal(style.format.candFenced, 0);
  assert.equal(style.capability.itemDelta, 0);
  assert.match(style.verdict, /format transfer only/);

  // Capability: an item flips with no format change.
  writeFileSync(path.join(dir, "cap-cand.json"), JSON.stringify(gens([
    ["a", true, 3], ["b", true, 3],
  ])), "utf8");
  const cap = JSON.parse(run(["--base-gens", "style-base.json", "--cand-gens", "cap-cand.json", "--json"], dir).stdout);
  assert.equal(cap.format.flips, 0);
  assert.equal(cap.capability.itemDelta, 1);
  assert.deepEqual(cap.capability.changedItems.map((entry) => entry.id), ["b"]);
  assert.match(cap.verdict, /capability moved with no format change/);
});

test("the recorded run-15 comparison shows 20 format flips and 4 changed items", (t) => {
  const base = "runs/gens/v15-base-q8.json";
  const cand = "runs/gens/v15-run15a-q8.json";
  if (!existsSync(path.join(ROOT, base)) || !existsSync(path.join(ROOT, cand))) {
    t.skip("run-15 generation artifacts are gitignored run output");
    return;
  }
  const r = run(["--base-gens", base, "--cand-gens", cand, "--json"]);
  assert.equal(r.status, 0, r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.items, 20);
  assert.equal(summary.format.baseFenced, 20);
  assert.equal(summary.format.candFenced, 0);
  assert.equal(summary.format.flips, 20);
  assert.equal(summary.capability.itemDelta, 1);
  assert.equal(summary.capability.checkDelta, -1);
  assert.equal(summary.capability.changedItems.length, 4);
});
