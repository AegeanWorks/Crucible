import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { resolveDuckRoot } from "../scripts/duck-root.mjs";

const SHA = "b50d3bcefb0ba6f915149018ccbc7fd3537e8a29";

function fixture(t) {
  const root = mkdtempSync(path.join(os.tmpdir(), "crucible-duck-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(path.join(root, "data"), { recursive: true });
  return root;
}

function addPin(root, number, commit) {
  writeFileSync(path.join(root, "data", `grader.pin${number}.json`),
    JSON.stringify({ pinName: `pin${number}`, graderCommit: commit }), "utf8");
}

function addTree(root, dirName) {
  const dir = path.join(root, ".grader", dirName);
  mkdirSync(path.join(dir, "benchmarks"), { recursive: true });
  writeFileSync(path.join(dir, "benchmarks", "suite.mjs"), "export const PROMPTS = [];\n", "utf8");
  return dir;
}

test("a pin-named tree wins over the legacy name and the sibling checkout", (t) => {
  const root = fixture(t);
  addPin(root, 14, SHA);
  const pinned = addTree(root, `modelduck-${SHA.slice(0, 8)}`);
  addTree(root, "modelduck-v17");
  assert.equal(resolveDuckRoot({ root, env: {} }), pinned);
});

test("the legacy tree still resolves when the pin-named tree is absent", (t) => {
  const root = fixture(t);
  addPin(root, 14, SHA);
  const legacy = addTree(root, "modelduck-v17");
  assert.equal(resolveDuckRoot({ root, env: {} }), legacy);
});

test("without any materialized tree the sibling checkout is the fallback", (t) => {
  const root = fixture(t);
  addPin(root, 14, SHA);
  assert.equal(resolveDuckRoot({ root, env: {} }), path.resolve(root, "..", "modelduck"));
});

test("the newest pin's commit decides when two commits are materialized", (t) => {
  const root = fixture(t);
  const other = "1111111111111111111111111111111111111111";
  addPin(root, 7, other);
  addPin(root, 15, SHA);
  addTree(root, `modelduck-${other.slice(0, 8)}`);
  const newest = addTree(root, `modelduck-${SHA.slice(0, 8)}`);
  assert.equal(resolveDuckRoot({ root, env: {} }), newest);
});

test("a malformed pin does not hide a valid one, and the override wins", (t) => {
  const root = fixture(t);
  writeFileSync(path.join(root, "data", "grader.pin15.json"), "{not json", "utf8");
  addPin(root, 14, SHA);
  const pinned = addTree(root, `modelduck-${SHA.slice(0, 8)}`);
  assert.equal(resolveDuckRoot({ root, env: {} }), pinned);
  assert.equal(resolveDuckRoot({ root, env: { CRUCIBLE_MODELDUCK: path.join(root, "custom") } }),
    path.join(root, "custom"));
});
