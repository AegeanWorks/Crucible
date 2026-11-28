// A bar larger than a wall's movable surface cannot be cleared by any candidate.
// v15 asked +4 of 20 while only 4 items ever moved, so a full sweep was required
// (ADR-095). This pins the analysis tool and the recorded v15 numbers.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (args, cwd = ROOT) => spawnSync(process.execPath, ["scripts/wall_structure.mjs", ...args], {
  cwd, encoding: "utf8", timeout: 120000, windowsHide: true,
});

test("the tool rejects misuse before reading anything", () => {
  const noScores = run([]);
  assert.equal(noScores.status, 2, noScores.stdout + noScores.stderr);
  assert.match(noScores.stderr, /--scores is required/);
  const oneArm = run(["--scores", "runs/score-v15-base-f16.json"]);
  assert.equal(oneArm.status, 2, oneArm.stdout + oneArm.stderr);
  assert.match(oneArm.stderr, /at least two arms/);
  const bogus = run(["--scores", "a,b", "--bogus"]);
  assert.equal(bogus.status, 2, bogus.stdout + bogus.stderr);
});

test("ceiling/floor/usable are computed per item on a synthetic wall", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-wall-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  const arm = (outcomes) => ({ outcomes, outcomeChecks: Object.fromEntries(
    Object.entries(outcomes).map(([id, ok]) => [id, ok ? "3/3" : "0/3"])) });
  writeFileSync(path.join(dir, "a.json"), JSON.stringify(arm({ always: true, never: false, flips: true })), "utf8");
  writeFileSync(path.join(dir, "b.json"), JSON.stringify(arm({ always: true, never: false, flips: false })), "utf8");
  writeFileSync(path.join(dir, "scripts", "wall_structure.mjs"),
    readFileSync(path.join(ROOT, "scripts", "wall_structure.mjs"), "utf8"), "utf8");

  const r = spawnSync(process.execPath, [
    "scripts/wall_structure.mjs", "--scores", "a.json,b.json", "--bar", "1", "--json",
  ], { cwd: dir, encoding: "utf8", timeout: 120000, windowsHide: true });
  const summary = JSON.parse(r.stdout);
  assert.deepEqual(summary.ceiling.ids, ["always"]);
  assert.deepEqual(summary.floor.ids, ["never"]);
  assert.deepEqual(summary.usable.ids, ["flips"]);
  assert.equal(summary.barReachable, true, "a +1 bar over 1 movable item is reachable");
  const strict = spawnSync(process.execPath, [
    "scripts/wall_structure.mjs", "--scores", "a.json,b.json", "--bar", "2", "--json",
  ], { cwd: dir, encoding: "utf8", timeout: 120000, windowsHide: true });
  assert.equal(strict.status, 1);
  assert.equal(JSON.parse(strict.stdout).barReachable, false);
});

test("the recorded v15 wall has 10 ceiling, 6 floor and 4 usable items", (t) => {
  const files = [
    "runs/score-v15-base-f16.json",
    "runs/score-v15-base-q8.json",
    "runs/score-v15-run15a-f16.json",
    "runs/score-v15-run15a-q8.json",
  ];
  if (!files.every((rel) => existsSync(path.join(ROOT, rel)))) {
    t.skip("v15 score artifacts are gitignored run output");
    return;
  }
  const r = run(["--scores", files.join(","), "--bar", "4", "--json"]);
  assert.equal(r.status, 1, "the run-15 +4 bar must be flagged unreachable");
  const summary = JSON.parse(r.stdout);
  assert.equal(summary.items, 20);
  assert.equal(summary.ceiling.count, 10);
  assert.equal(summary.floor.count, 6);
  assert.equal(summary.usable.count, 4);
  assert.equal(summary.barShareOfUsable, 1, "the bar required a full sweep of every movable item");
});
