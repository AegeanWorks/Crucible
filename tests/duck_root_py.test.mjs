// Python suite consumers must read the PINNED grader tree, exactly like the
// JavaScript side (scripts/duck-root.mjs). Reading the moving sibling checkout
// means training prompts and analyst probes can drift from the exam that scores
// them - the live checkout is suite v18 (277 prompts) while the pin is v17 (265).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PY = process.platform === "win32" ? "python" : "python3";

function project(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-duckpy-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "data"), { recursive: true });
  return dir;
}

const writePin = (dir, name, commit, pinName) => writeFileSync(
  path.join(dir, "data", name),
  JSON.stringify({ pinName, graderCommit: commit }),
  "utf8",
);

const addTree = (dir, name) => {
  const tree = path.join(dir, ".grader", name);
  mkdirSync(path.join(tree, "benchmarks"), { recursive: true });
  writeFileSync(path.join(tree, "benchmarks", "suite.mjs"), "export const PROMPTS=[];\n", "utf8");
  return tree;
};

const resolve = (dir, extra = "") => {
  const script = [
    "import json, os, sys",
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "scripts"))})`,
    "from duck_root import duck_root, suite_path",
    `root = ${JSON.stringify(dir)}`,
    "print(json.dumps({'root': os.path.basename(duck_root(root)), 'suite': os.path.isfile(suite_path(root))}))",
  ].join("\n");
  return spawnSync(PY, ["-c", script], { cwd: ROOT, encoding: "utf8", timeout: 60000, windowsHide: true, env: { ...process.env, ...(extra ? { CRUCIBLE_MODELDUCK: extra } : {}) } });
};

test("the newest pin's tree wins and the legacy name is the fallback", (t) => {
  const dir = project(t);
  const sha = "b50d3bcefb0ba6f915149018ccbc7fd3537e8a29";
  writePin(dir, "grader.pin7.json", sha, "crucible-grader-v7");
  writePin(dir, "grader.pin15.json", sha, "crucible-grader-v15");
  addTree(dir, "modelduck-v17");
  const pinned = addTree(dir, `modelduck-${sha.slice(0, 8)}`);
  const r = resolve(dir);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim());
  assert.equal(out.root, path.basename(pinned));
  assert.equal(out.suite, true);

  const legacyOnly = project(t);
  writePin(legacyOnly, "grader.pin15.json", sha, "crucible-grader-v15");
  addTree(legacyOnly, "modelduck-v17");
  assert.equal(JSON.parse(resolve(legacyOnly).stdout.trim()).root, "modelduck-v17");
});

test("without a materialized tree the sibling checkout is the fallback, and the override wins", (t) => {
  const dir = project(t);
  writePin(dir, "grader.pin15.json", "b50d3bcefb0ba6f915149018ccbc7fd3537e8a29", "crucible-grader-v15");
  assert.equal(JSON.parse(resolve(dir).stdout.trim()).root, "modelduck");
  const override = project(t);
  assert.equal(JSON.parse(resolve(dir, override).stdout.trim()).root, path.basename(override));
});

test("no Python tool reads the sibling suite path directly any more", () => {
  const files = [
    "train/sft.py",
    "train/gen_hf.py",
    "analysts/build_probe.py",
    "analysts/probe_delta.py",
  ];
  const offenders = [];
  for (const rel of files) {
    const src = readFileSync(path.join(ROOT, rel), "utf8");
    if (!src.includes("duck_root")) offenders.push(`${rel}: not using the pinned resolver`);
    if (/os\.path\.dirname\(root\), "modelduck"/.test(src)) offenders.push(`${rel}: hardcoded sibling path`);
  }
  assert.deepEqual(offenders, []);
});

test("shared prompts match across live and pinned; the live tree only adds new ones", async (t) => {
  const pinnedPath = path.join(ROOT, ".grader", "modelduck-v17", "benchmarks", "suite.mjs");
  const livePath = path.join(ROOT, "..", "modelduck", "benchmarks", "suite.mjs");
  const load = async (file) => {
    try {
      return await import(pathToFileURL(file).href);
    } catch {
      return null;
    }
  };
  const pinned = await load(pinnedPath);
  const live = await load(livePath);
  if (!pinned || !live) {
    t.skip("pinned materialized tree or sibling checkout is absent");
    return;
  }
  const pinnedById = new Map(pinned.PROMPTS.map((p) => [p.id, p]));
  const liveById = new Map(live.PROMPTS.map((p) => [p.id, p]));
  // Every pinned prompt must exist live with identical text, or training and
  // scoring would disagree about what an item asks.
  const altered = [...pinnedById.keys()].filter((id) => !liveById.has(id)
    || liveById.get(id).prompt !== pinnedById.get(id).prompt
    || liveById.get(id).maxTokens !== pinnedById.get(id).maxTokens);
  assert.deepEqual(altered, []);
  assert.equal(pinned.SYSTEM_PROMPT, live.SYSTEM_PROMPT);
  // Document the drift that makes the pin necessary: the live tree has grown.
  assert.ok(live.PROMPTS.length >= pinned.PROMPTS.length);
});
