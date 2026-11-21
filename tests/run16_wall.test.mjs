// One command for the human-gated v16 wall chain. These tests are static: they
// build the plan, check its order and arguments, and exercise the refusal paths
// with injected runners or spawns that never reach a scorer, so no model decodes
// and no wall tag is touched (PRINCIPLE-014, ADR-124).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildPlan, preflight, runPlan, verifyCandidates } from "../scripts/run16_wall.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function fixture(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-wall-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  mkdirSync(path.join(dir, "runs"), { recursive: true });
  copyFileSync(path.join(ROOT, "scripts", "run16_wall.mjs"),
    path.join(dir, "scripts", "run16_wall.mjs"));
  return dir;
}

const run = (dir, args, env) => spawnSync(process.execPath, ["scripts/run16_wall.mjs", ...args], {
  cwd: dir, encoding: "utf8", timeout: 60000, windowsHide: true, env,
});

const cleanEnv = () => {
  const env = { ...process.env };
  delete env.HOLDOUT_APPROVER;
  return env;
};

test("the plan runs a control first, then F16, Q8, their regrades, then the bar", () => {
  const steps = buildPlan({ date: "20261121", ids: "id-1 id-2" });
  assert.equal(steps.length, 11);
  assert.match(steps[0].label, /^control run16-control-20261121$/);
  assert.deepEqual(steps[0].args.slice(0, 6),
    ["--file", "qwen2.5-coder-1.5b-instruct-Q8_0.gguf", "--split", "train2", "--ids", "id-1 id-2"]);
  assert.ok(steps[0].args.includes("--context") && steps[0].args.includes("4096"));
  assert.equal(steps[1].file, "scripts/run16_speed_control.mjs");
  assert.deepEqual(steps[1].args, ["--control", "runs/score-run16-control-20261121.json"]);
  assert.deepEqual(steps.slice(2, 6).map((s) => s.label), [
    "score run16b-f16-a", "score run16b-f16-b", "score run16b-q8-a", "score run16b-q8-b",
  ]);
  assert.deepEqual(steps.slice(6, 10).map((s) => s.label), [
    "regrade run16b-f16-a", "regrade run16b-f16-b", "regrade run16b-q8-a", "regrade run16b-q8-b",
  ]);
  for (const step of steps.slice(6, 10)) {
    assert.ok(step.args.includes("data/grader.pin16.json"));
    assert.ok(step.args.includes(`runs/gens/v16-${step.args[1]}.json`));
  }
  const bar = steps[10];
  assert.equal(bar.file, "scripts/run16_bar.mjs");
  assert.ok(bar.args.includes("runs/score-v16-run16b-f16-a.json,runs/score-v16-run16b-f16-b.json"));
  assert.ok(bar.args.includes("runs/score-v16-run16b-q8-a.json,runs/score-v16-run16b-q8-b.json"));
  assert.ok(bar.args.includes("runs/regrade-run16b-f16-a.json,runs/regrade-run16b-f16-b.json"));
  assert.ok(bar.args.includes("runs/regrade-run16b-q8-a.json,runs/regrade-run16b-q8-b.json"));
});

test("every step carries a positive timeout", () => {
  const steps = buildPlan({ date: "20261121", ids: "x" });
  for (const step of steps) {
    assert.ok(Number.isFinite(step.timeoutMs) && step.timeoutMs > 0, step.label);
  }
});

test("a failing step stops the chain before any later step runs", () => {
  const steps = buildPlan({ date: "20261121", ids: "x" });
  const calls = [];
  const outcome = runPlan({
    steps,
    run: (step) => {
      calls.push(step.label);
      return step.label === "score run16b-q8-a" ? 1 : 0;
    },
  });
  assert.equal(outcome.ok, false);
  assert.equal(outcome.step, "score run16b-q8-a");
  assert.equal(outcome.index, 4);
  assert.deepEqual(calls, steps.slice(0, 5).map((s) => s.label));
});

test("a fully green chain reports every step", () => {
  const steps = buildPlan({ date: "20261121", ids: "x" });
  const calls = [];
  const outcome = runPlan({ steps, run: (step) => { calls.push(step.label); return 0; } });
  assert.equal(outcome.ok, true);
  assert.equal(outcome.index, steps.length);
  assert.equal(calls.length, steps.length);
});

test("preflight names a spent or partial candidate tag", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-preflight-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "runs"), { recursive: true });
  assert.deepEqual(preflight({ root: dir }), []);
  writeFileSync(path.join(dir, "runs", "score-v16-run16b-q8-a.json"), "{}", "utf8");
  assert.deepEqual(preflight({ root: dir }), ["runs/score-v16-run16b-q8-a.json"]);
});

test("a real run without human approval is refused before anything decodes", (t) => {
  const dir = fixture(t);
  const result = spawnSync(process.execPath, ["scripts/run16_wall.mjs"], {
    cwd: dir, encoding: "utf8", timeout: 60000, windowsHide: true, env: cleanEnv(),
  });
  assert.equal(result.status, 2);
  assert.match(result.stderr, /Why:/);
  assert.match(result.stderr, /HOLDOUT_APPROVER/);
});

test("a dry run needs no approval, prints the chain and spends nothing", (t) => {
  const dir = fixture(t);
  writeFileSync(path.join(dir, "runs", "clean-ids.txt"), "id-1 id-2 id-3", "utf8");
  const result = spawnSync(process.execPath, ["scripts/run16_wall.mjs", "--dry-run", "--date", "20261121"], {
    cwd: dir, encoding: "utf8", timeout: 60000, windowsHide: true, env: cleanEnv(),
  });
  assert.equal(result.status, 0);
  assert.match(result.stdout, /1\. control run16-control-20261121/);
  assert.match(result.stdout, /11\. bar16 verdict/);
  assert.match(result.stdout, /nothing executed/);
});

test("misuse is refused with a Why and a Fix", (t) => {
  const dir = fixture(t);
  const unknown = run(dir, ["--definitely-unknown"], cleanEnv());
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /Why:/);
  const badDate = run(dir, ["--date", "21-11-2026"], cleanEnv());
  assert.equal(badDate.status, 2);
  assert.match(badDate.stderr, /YYYYMMDD/);
});

test("candidate identity accepts the selected bytes and names a mismatch", async (t) => {
  const models = mkdtempSync(path.join(os.tmpdir(), "crucible-models-"));
  t.after(() => rmSync(models, { recursive: true, force: true }));
  const { createHash } = await import("node:crypto");
  const fakeSha = async (file) => createHash("sha256")
    .update(readFileSync(file)).digest("hex");
  writeFileSync(path.join(models, "a.gguf"), "selected-a", "utf8");
  writeFileSync(path.join(models, "b.gguf"), "selected-b", "utf8");
  const expected = {
    "a.gguf": createHash("sha256").update("selected-a").digest("hex"),
    "b.gguf": createHash("sha256").update("selected-b").digest("hex"),
  };
  assert.deepEqual(await verifyCandidates({ modelsDir: models, shaFile: fakeSha, expected }), []);
  writeFileSync(path.join(models, "b.gguf"), "other bytes", "utf8");
  const problems = await verifyCandidates({ modelsDir: models, shaFile: fakeSha, expected });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^b\.gguf: [0-9a-f]{12} != selected [0-9a-f]{12}$/);
});

test("candidate identity names a missing file instead of hashing it", async (t) => {
  const models = mkdtempSync(path.join(os.tmpdir(), "crucible-models-"));
  t.after(() => rmSync(models, { recursive: true, force: true }));
  const never = async () => {
    throw new Error("shaFile must not be called for a missing file");
  };
  const problems = await verifyCandidates({
    modelsDir: models,
    shaFile: never,
    expected: { "absent.gguf": "0".repeat(64) },
  });
  assert.equal(problems.length, 1);
  assert.match(problems[0], /absent\.gguf: not found/);
});
