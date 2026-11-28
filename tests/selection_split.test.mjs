// A selection split must not be the training data. Run-15 selected on train2's
// `code` task - 100% corpus rows - scored +4 there and zero on the wall, which
// cost two seeds, four conversions and two one-shot passes to learn (ADR-088).
// This audit makes the contamination measurable before training.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (args, cwd = ROOT) => spawnSync(process.execPath, ["scripts/audit_selection_split.mjs", ...args], {
  cwd, encoding: "utf8", timeout: 120000, windowsHide: true,
});

test("the audit rejects unknown flags and paths that escape the project", () => {
  const bogus = run(["--bogus"]);
  assert.equal(bogus.status, 2, bogus.stdout + bogus.stderr);
  assert.match(bogus.stderr, /Why:/);
  const escape = run(["--corpus", "../outside.json"]);
  assert.equal(escape.status, 2, escape.stdout + escape.stderr);
  assert.match(escape.stderr, /stay inside it/);
});

test("a task that is entirely corpus rows is reported as contaminated", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-sel-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  mkdirSync(path.join(dir, "runs", "corpus"), { recursive: true });
  mkdirSync(path.join(dir, "data"), { recursive: true });
  writeFileSync(path.join(dir, "scripts", "audit_selection_split.mjs"), "");
  writeFileSync(path.join(dir, "runs", "corpus", "c.json"),
    JSON.stringify([{ id: "a" }, { id: "b" }, { id: "syn-x" }]), "utf8");
  writeFileSync(path.join(dir, "data", "split.json"),
    JSON.stringify({ trainIds: { code: ["a", "b"], comprehension: ["c", "d"] } }), "utf8");

  // Copy the real audit so it resolves ROOT from its own location.
  const source = path.join(ROOT, "scripts", "audit_selection_split.mjs");
  writeFileSync(path.join(dir, "scripts", "audit_selection_split.mjs"),
    readFileSync(source, "utf8"), "utf8");

  const r = spawnSync(process.execPath, [
    "scripts/audit_selection_split.mjs",
    "--corpus", "runs/corpus/c.json",
    "--split", "data/split.json",
    "--json",
  ], { cwd: dir, encoding: "utf8", timeout: 120000, windowsHide: true });
  assert.equal(r.status, 1, r.stdout + r.stderr);
  const summary = JSON.parse(r.stdout);
  assert.deepEqual(summary.perTask.map((task) => [task.task, task.inCorpus, task.ids]), [
    ["code", 2, 2],
    ["comprehension", 0, 2],
  ]);
  assert.equal(summary.usable, true, "a mixed split still has a clean task set");
  assert.deepEqual(summary.recommendedSelection.tasks, ["comprehension"]);
  assert.equal(summary.recommendedSelection.ids, 2);
});

test("the real run-13 corpus contaminates train2 code completely and nothing else", (t) => {
  if (!existsSync(path.join(ROOT, "runs", "corpus", "run13.combined.json"))) {
    t.skip("run-13 corpus is gitignored run output");
    return;
  }
  const r = run(["--json"]);
  assert.equal(r.status, 1, "the default selection split is known-contaminated");
  const summary = JSON.parse(r.stdout);
  const code = summary.perTask.find((task) => task.task === "code");
  assert.deepEqual([code.inCorpus, code.ids], [76, 76], "every code selection ID is a training row");
  for (const task of summary.perTask.filter((entry) => entry.task !== "code")) {
    assert.equal(task.inCorpus, 0, `${task.task} must be corpus-free`);
  }
  assert.deepEqual(summary.recommendedSelection.tasks, ["comprehension", "recall"]);
  assert.equal(summary.recommendedSelection.ids, 62);
});
