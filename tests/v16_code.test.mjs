// v16 exists to fix what made v15 unable to answer its own question. These tests
// pin the properties that decision relies on, so they cannot erode silently.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = (script, args) => spawnSync(process.execPath, [path.join("scripts", script), ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 600000, windowsHide: true,
});

const load = async () => (await import(pathToFileURL(path.join(ROOT, "eval", "v16-code-items.mjs")).href)).V16_CODE_ITEMS;

test("v16 has 20 items over new families and no boolean expectations", async () => {
  const items = await load();
  assert.equal(items.length, 20);
  assert.equal(new Set(items.map((item) => item.id)).size, 20);
  const constants = new Set(["true", "false", "0", "null", "undefined", '""', "[]"]);
  const offenders = [];
  for (const item of items) {
    for (const check of item.checks.filter((c) => c.type === "jsTests")) {
      for (const kase of check.cases) {
        if (constants.has(JSON.stringify(kase.expect))) offenders.push(`${item.id}:${JSON.stringify(kase.expect)}`);
      }
    }
  }
  assert.deepEqual(offenders, [], "a constant expectation is a free check");
});

test("v16 clears the static pre-freeze criteria", () => {
  // The mutation audit is the expensive one (144 mutants, ~180 s) and was run
  // explicitly before freezing; its verdict is recorded in the run-16 evidence.
  // These two are static and cheap enough to run on every pass.
  for (const [script, args] of [
    ["audit_wall_constraints.mjs", ["--wall", "v16"]],
    ["audit_check_discrimination.mjs", ["--wall", "v16"]],
  ]) {
    const r = run(script, args);
    assert.equal(r.status, 0, `${script} failed:\n${r.stdout}\n${r.stderr}`);
  }
});

test("v16 freezes with zero overlap against every earlier wall and the corpus", () => {
  const r = run("freeze_v16_code.mjs", ["--dry-run"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /no writes/);
});

test("the v16 pin names its own split and the same grader commit as v15", async () => {
  const pin16 = JSON.parse(readFileSync(path.join(ROOT, "data", "grader.pin16.json"), "utf8"));
  const pin15 = JSON.parse(readFileSync(path.join(ROOT, "data", "grader.pin15.json"), "utf8"));
  assert.equal(pin16.splitVersion, "crucible-code-v16");
  assert.equal(pin16.pinName, "crucible-grader-v16");
  assert.equal(pin16.graderCommit, pin15.graderCommit, "the exam files are unchanged");
  assert.deepEqual(pin16.files, pin15.files, "v16 must not alter the pinned grader files");
});

test("the v16 manifest records 20 items and the audited hashes", () => {
  const manifest = JSON.parse(readFileSync(path.join(ROOT, "data", "v16-code.manifest.json"), "utf8"));
  assert.equal(manifest.count, 20);
  assert.equal(manifest.version, "crucible-code-v16");
  assert.match(manifest.refsHash, /^[0-9a-f]{64}$/);
  assert.match(manifest.itemsHash, /^[0-9a-f]{64}$/);
});

test("regrade_saved knows the v16 split", () => {
  const source = readFileSync(path.join(ROOT, "eval", "regrade_saved.mjs"), "utf8");
  assert.match(source, /crucible-code-v16/);
  assert.match(source, /v16-code-items\.mjs/);
});
