// A one-shot wall must not be spent in a loaded speed window. The control tool
// compares a same-session base Q8_0 selection pass to the recorded 30.30 tok/s
// and refuses a window more than 15% slower. These tests use score fixtures, so
// no model runs and no wall tag is touched.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE_Q8_SHA = "5ef260aa72c9692d664982923dd66ee8d91e7ba325099967ff8cfa496976d1ce";
const CONTROL_IDS = Array.from({ length: 62 }, (_, i) => `control-id-${i + 1}`);

function controlScore({ tok = 30.3, split = "train2", total = 62, fileSha256 = BASE_Q8_SHA, ids = CONTROL_IDS } = {}) {
  return {
    schema: 1, tag: "control", split, splitVersion: "crucible-split-v2",
    file: "qwen2.5-coder-1.5b-instruct-Q8_0.gguf", fileSha256,
    passed: 38, total, checkPassed: 38, checkTotal: total, medianTokS: tok,
    outcomes: Object.fromEntries(ids.map((id) => [id, true])), outcomeChecks: {},
  };
}

function fixture(t, files = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-control-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  mkdirSync(path.join(dir, "runs"), { recursive: true });
  writeFileSync(path.join(dir, "scripts", "run16_speed_control.mjs"),
    readFileSync(path.join(ROOT, "scripts", "run16_speed_control.mjs"), "utf8"), "utf8");
  const entries = {
    "runs/clean-ids.txt": CONTROL_IDS.join(","),
    "runs/control.json": controlScore(),
    "runs/loaded.json": controlScore({ tok: 5.48 }),
    ...files,
  };
  for (const [rel, value] of Object.entries(entries)) {
    writeFileSync(path.join(dir, rel), typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`, "utf8");
  }
  return dir;
}

const run = (args, cwd) => {
  const r = spawnSync(process.execPath, ["scripts/run16_speed_control.mjs", ...args], {
    cwd, encoding: "utf8", timeout: 60000, windowsHide: true,
  });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {}
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
};

test("the control tool rejects misuse and missing inputs", (t) => {
  const dir = fixture(t);
  assert.equal(run([], dir).status, 2);
  assert.equal(run(["--bogus"], dir).status, 2);
  assert.equal(run(["--control", "../escape.json"], dir).status, 2);
  assert.equal(run(["--control", "runs/absent.json"], dir).status, 1);
});

test("a quiet window is READY and writes nothing", (t) => {
  const dir = fixture(t);
  const before = readdirSync(dir, { recursive: true }).sort();
  const r = run(["--control", "runs/control.json", "--json"], dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "READY");
  assert.equal(r.json.ratio, 1);
  assert.deepEqual(readdirSync(dir, { recursive: true }).sort(), before);
});

test("a loaded window is LOADED and refuses the spend", (t) => {
  const dir = fixture(t);
  const r = run(["--control", "runs/loaded.json", "--json"], dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "LOADED");
  assert.equal(r.json.ratio, 0.181);
  assert.match(r.json.note, /do not spend a one-shot wall tag/);
});

test("the 18% noise floor is allowed, 20% is not", (t) => {
  const dir = fixture(t, {
    "runs/noise.json": controlScore({ tok: 30.3 / 1.18 }),
    "runs/slower.json": controlScore({ tok: 30.3 * 0.8 }),
  });
  assert.equal(run(["--control", "runs/noise.json"], dir).status, 0);
  assert.equal(run(["--control", "runs/slower.json"], dir).status, 1);
});

test("a candidate or a short pass cannot be the control", (t) => {
  const dir = fixture(t, {
    "runs/candidate.json": controlScore({ fileSha256: "c".repeat(64) }),
    "runs/short.json": controlScore({ total: 18 }),
  });
  const candidate = run(["--control", "runs/candidate.json"], dir);
  assert.equal(candidate.status, 1);
  assert.match(candidate.stderr, /did not measure the serving base/);
  const short = run(["--control", "runs/short.json"], dir);
  assert.equal(short.status, 1);
  assert.match(short.stderr, /not a complete 62-item selection pass/);
});

test("a 62-item pass over a drifted ID set is refused", (t) => {
  const drifted = CONTROL_IDS.map((id) => id.replace("control-", "other-"));
  const dir = fixture(t, { "runs/drifted.json": controlScore({ ids: drifted }) });
  const r = run(["--control", "runs/drifted.json"], dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /did not measure the frozen control item set/);
  assert.match(r.stderr, /62 missing/);
  assert.match(r.stderr, /62 unexpected/);
});

test("a missing clean-ids.txt is a hard error, not a silent pass", (t) => {
  const dir = fixture(t);
  rmSync(path.join(dir, "runs", "clean-ids.txt"));
  const r = run(["--control", "runs/control.json"], dir);
  assert.equal(r.status, 1);
  assert.match(r.stderr, /clean-ids\.txt is missing/);
});
