// The legacy HF generation path must default to the active v2 split. Its v1
// holdout was burned with run-4 (ADR-044), so a default that reached the v1
// seal would spend a one-shot on an invalid split and mislabel a candidate.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PY = process.platform === "win32" ? "python" : "python3";

const py = (value) => (value === null ? "None" : JSON.stringify(value));

const resolveSplit = (project, splitVersion = null) => {
  const script = [
    "import json, os, sys",
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "train"))})`,
    "import gen_hf",
    `version, train, seal = gen_hf.resolve_split(${py(project)}, ${py(splitVersion)})`,
    "print(json.dumps({'version': version, 'train': os.path.basename(train), 'seal': os.path.basename(seal)}))",
  ].join("\n");
  return spawnSync(PY, ["-c", script], { cwd: ROOT, encoding: "utf8", timeout: 60000, windowsHide: true });
};

function project(t, { v1, v2 }) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-genhf-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "data"), { recursive: true });
  mkdirSync(path.join(dir, ".sealed"), { recursive: true });
  if (v1) {
    writeFileSync(path.join(dir, "data", "train.manifest.json"), "{}", "utf8");
    writeFileSync(path.join(dir, ".sealed", "holdout.ids.json"), "{}", "utf8");
  }
  if (v2) {
    writeFileSync(path.join(dir, "data", "train2.manifest.json"), "{}", "utf8");
    writeFileSync(path.join(dir, ".sealed", "holdout2.ids.json"), "{}", "utf8");
  }
  return dir;
}

test("with both splits present the active v2 split is selected", (t) => {
  const dir = project(t, { v1: true, v2: true });
  const r = resolveSplit(dir);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  assert.deepEqual(out, { version: "crucible-split-v2", train: "train2.manifest.json", seal: "holdout2.ids.json" });
});

test("v1 is reachable only when named, and it warns", (t) => {
  const dir = project(t, { v1: true, v2: true });
  const r = resolveSplit(dir, "crucible-split-v1");
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim().split(/\r?\n/).pop());
  assert.deepEqual(out, { version: "crucible-split-v1", train: "train.manifest.json", seal: "holdout.ids.json" });
  assert.match(r.stdout, /WARNING: crucible-split-v1 is burned/);
});

test("an unknown split version is refused, and v1 is the fallback when v2 is absent", (t) => {
  const both = project(t, { v1: true, v2: true });
  const bad = resolveSplit(both, "crucible-split-v99");
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
  assert.match(bad.stdout + bad.stderr, /Why: unknown --split-version/);
  const onlyV1 = project(t, { v1: true, v2: false });
  const fallback = resolveSplit(onlyV1);
  assert.equal(fallback.status, 0, fallback.stderr);
  assert.equal(JSON.parse(fallback.stdout.trim().split(/\r?\n/).pop()).version, "crucible-split-v1");
});

test("gen_hf records the split it generated from", (t) => {
  const dir = project(t, { v1: false, v2: false });
  const script = [
    "import json, os, sys",
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "train"))})`,
    "import gen_hf",
    `version, train, seal = gen_hf.resolve_split(${JSON.stringify(dir)})`,
    "print(version)",
  ].join("\n");
  const r = spawnSync(PY, ["-c", script], { cwd: ROOT, encoding: "utf8", timeout: 60000, windowsHide: true });
  assert.equal(r.status, 0, r.stderr);
  // With neither split present the resolver still names a split so the caller
  // can report a precise missing-file error instead of a bare exception.
  assert.equal(r.stdout.trim(), "crucible-split-v1");
});
