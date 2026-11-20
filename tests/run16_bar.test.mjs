// The frozen run-16 bar is only meaningful if it is applied mechanically: items,
// checks, Q8 invariance and two-repeat speed. These tests drive the bar tool
// with saved-score fixtures so no model runs and no wall tag is spent.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { V16_CODE_ITEMS } from "../eval/v16-code-items.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FROZEN_IDS = V16_CODE_ITEMS.map((item) => item.id);
const LAST_ID = FROZEN_IDS[FROZEN_IDS.length - 1];
const BASE_F16_SHA = "2bdac53ab9a341dca8832a45580128553a0bcb7f3def2563adb15c94efc2b0e6";
const BASE_Q8_SHA = "5ef260aa72c9692d664982923dd66ee8d91e7ba325099967ff8cfa496976d1ce";
const CAND_F16_SHA = "c".repeat(64);
const CAND_Q8_SHA = "d".repeat(64);

function score({ tag, passed, checks, tok, flip = [], fileSha256 = CAND_F16_SHA }) {
  const ids = FROZEN_IDS;
  const outcomes = {};
  const outcomeChecks = {};
  ids.forEach((id, i) => {
    const ok = i < passed;
    outcomes[id] = ok;
    outcomeChecks[id] = ok ? "3/3" : "0/3";
  });
  for (const id of flip) outcomes[id] = !outcomes[id];
  const passedCount = Object.values(outcomes).filter(Boolean).length;
  return {
    schema: 1, tag, version: "crucible-code-v16", splitVersion: "crucible-code-v16",
    graderPin: "crucible-grader-v16",
    total: 20, passed: passedCount, rate: (passedCount / 20) * 100,
    outcomes, outcomeChecks, checkPassed: checks, checkTotal: 61,
    checkRate: Number(((checks / 61) * 100).toFixed(1)), medianTokS: tok, fileSha256,
  };
}

function fixture(t, overrides = {}) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-bar-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "scripts"), { recursive: true });
  mkdirSync(path.join(dir, "runs"), { recursive: true });
  mkdirSync(path.join(dir, "data"), { recursive: true });
  writeFileSync(path.join(dir, "scripts", "run16_bar.mjs"),
    readFileSync(path.join(ROOT, "scripts", "run16_bar.mjs"), "utf8"), "utf8");
  writeFileSync(path.join(dir, "data", "v16-code.manifest.json"),
    readFileSync(path.join(ROOT, "data", "v16-code.manifest.json"), "utf8"), "utf8");
  const files = {
    "runs/v16-base-f16.json": { ...score({ tag: "base-f16", passed: 9, checks: 38, tok: 5.88, fileSha256: BASE_F16_SHA }), forcedLoad: true },
    "runs/v16-base-q8.json": score({ tag: "base-q8", passed: 9, checks: 37, tok: 25.01, fileSha256: BASE_Q8_SHA }),
    "runs/cand-f16-a.json": score({ tag: "cand-f16-a", passed: 13, checks: 38, tok: 10, fileSha256: CAND_F16_SHA }),
    "runs/cand-f16-b.json": score({ tag: "cand-f16-b", passed: 13, checks: 38, tok: 12, fileSha256: CAND_F16_SHA }),
    "runs/cand-q8-a.json": score({ tag: "cand-q8-a", passed: 13, checks: 38, tok: 26, fileSha256: CAND_Q8_SHA }),
    "runs/cand-q8-b.json": score({ tag: "cand-q8-b", passed: 13, checks: 38, tok: 28, fileSha256: CAND_Q8_SHA }),
    ...overrides,
  };
  for (const [rel, value] of Object.entries(files)) {
    writeFileSync(path.join(dir, rel), `${JSON.stringify(value, null, 2)}\n`, "utf8");
    const regrade = {
      schema: 1, tag: value.tag, items: value.total, regradedPassed: value.passed,
      recordedPassed: value.passed, agreement: value.total, agreementRate: 100,
      checkPassed: value.checkPassed, checkTotal: value.checkTotal, mismatches: [],
      graderPin: "crucible-grader-v16", splitVersion: "crucible-code-v16",
    };
    writeFileSync(path.join(dir, "runs", `regrade-${value.tag}.json`),
      `${JSON.stringify(regrade, null, 2)}\n`, "utf8");
  }
  return dir;
}

const REGRADE_ARGS = ["--regrade-f16", "runs/regrade-cand-f16-a.json,runs/regrade-cand-f16-b.json",
  "--regrade-q8", "runs/regrade-cand-q8-a.json,runs/regrade-cand-q8-b.json"];
const ADOPT_ARGS = ["--f16", "runs/cand-f16-a.json,runs/cand-f16-b.json",
  "--q8", "runs/cand-q8-a.json,runs/cand-q8-b.json", ...REGRADE_ARGS, "--json"];

function bar(args, cwd) {
  const r = spawnSync(process.execPath, ["scripts/run16_bar.mjs", ...args], {
    cwd, encoding: "utf8", timeout: 60000, windowsHide: true,
  });
  let json = null;
  try {
    json = JSON.parse(r.stdout);
  } catch {}
  return { status: r.status, json, stdout: r.stdout, stderr: r.stderr };
}

test("the bar tool rejects misuse and missing inputs", (t) => {
  const dir = fixture(t);
  assert.equal(bar(["--bogus"], dir).status, 2);
  assert.equal(bar([], dir).status, 2, "--f16 and --q8 are required");
  assert.equal(bar(["--f16", "../escape.json", "--q8", "runs/cand-q8-a.json"], dir).status, 2);
  assert.equal(bar(["--f16", "runs/absent.json", "--q8", "runs/cand-q8-a.json"], dir).status, 1);
  assert.equal(bar(["--f16", "runs/cand-f16-a.json", "--q8", "runs/cand-q8-a.json",
    "--regrade-f16", "runs/absent-regrade.json"], dir).status, 1);
  assert.equal(bar(["--f16", "runs/cand-f16-a.json", "--q8", "runs/cand-q8-a.json",
    "--regrade-f16", "runs/regrade-cand-q8-a.json"], dir).status, 2, "a Q8 report is not F16 evidence");
  assert.equal(bar(["--f16", "runs/cand-f16-a.json", "--q8", "runs/cand-q8-a.json",
    "--regrade-f16", "runs/regrade-cand-f16-a.json,runs/regrade-cand-f16-a.json"], dir).status, 2,
  "one pass cannot have two regrade reports");
});

test("a candidate that clears every criterion is adopted, and nothing is written", (t) => {
  const dir = fixture(t);
  const before = readdirSync(dir, { recursive: true }).sort();
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "ADOPT");
  assert.deepEqual(r.json.failed, []);
  assert.deepEqual(r.json.unverified, []);
  assert.deepEqual(r.json.criteria.map((entry) => entry.name),
    ["stability", "items", "checks", "invariance", "regrade", "speed"]);
  assert.deepEqual(readdirSync(dir, { recursive: true }).sort(), before);
});

test("a check regression is a tradeoff, not a win", (t) => {
  const dir = fixture(t, {
    "runs/cand-f16-a.json": score({ tag: "cand-f16-a", passed: 13, checks: 37, tok: 10 }),
    "runs/cand-f16-b.json": score({ tag: "cand-f16-b", passed: 13, checks: 37, tok: 12 }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "TRADEOFF");
  assert.deepEqual(r.json.failed, ["checks"]);
});

test("an item shortfall is rejected", (t) => {
  const dir = fixture(t, {
    "runs/cand-f16-a.json": score({ tag: "cand-f16-a", passed: 12, checks: 40, tok: 10 }),
    "runs/cand-f16-b.json": score({ tag: "cand-f16-b", passed: 12, checks: 40, tok: 12 }),
    "runs/cand-q8-a.json": score({ tag: "cand-q8-a", passed: 12, checks: 40, tok: 26, fileSha256: CAND_Q8_SHA }),
    "runs/cand-q8-b.json": score({ tag: "cand-q8-b", passed: 12, checks: 40, tok: 28, fileSha256: CAND_Q8_SHA }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "REJECT");
  assert.deepEqual(r.json.failed, ["items"]);
});

test("a Q8 outcome disagreement fails invariance even when the item bar is cleared", (t) => {
  const dir = fixture(t, {
    "runs/cand-q8-a.json": score({ tag: "cand-q8-a", passed: 13, checks: 38, tok: 26, flip: [LAST_ID], fileSha256: CAND_Q8_SHA }),
    "runs/cand-q8-b.json": score({ tag: "cand-q8-b", passed: 13, checks: 38, tok: 28, flip: [LAST_ID], fileSha256: CAND_Q8_SHA }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "TRADEOFF");
  assert.deepEqual(r.json.failed, ["invariance"]);
  assert.match(r.json.criteria.find((entry) => entry.name === "invariance").detail, /v16-first-missing-small/);
});

test("a repeated F16 pass that disagrees makes the result unstable", (t) => {
  const dir = fixture(t, {
    "runs/cand-f16-b.json": score({ tag: "cand-f16-b", passed: 13, checks: 38, tok: 12, flip: [LAST_ID] }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "UNSTABLE");
  assert.deepEqual(r.json.failed, ["stability"]);
});

test("speed without two repeats is pending, never a silent adoption", (t) => {
  const dir = fixture(t);
  const r = bar(["--f16", "runs/cand-f16-a.json", "--q8", "runs/cand-q8-a.json",
    "--regrade-f16", "runs/regrade-cand-f16-a.json",
    "--regrade-q8", "runs/regrade-cand-q8-a.json", "--json"], dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "PENDING");
  assert.deepEqual(r.json.unverified, ["speed"]);
});

test("adoption without regrade evidence is pending", (t) => {
  const dir = fixture(t);
  const r = bar(["--f16", "runs/cand-f16-a.json,runs/cand-f16-b.json",
    "--q8", "runs/cand-q8-a.json,runs/cand-q8-b.json", "--json"], dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "PENDING");
  assert.deepEqual(r.json.unverified, ["regrade"]);
  assert.match(r.json.criteria.find((entry) => entry.name === "regrade").detail, /no regrade supplied for cand-f16-a/);
});

test("a regrade disagreement invalidates the pass", (t) => {
  const dir = fixture(t);
  const regradePath = path.join(dir, "runs", "regrade-cand-f16-a.json");
  const regrade = JSON.parse(readFileSync(regradePath, "utf8"));
  regrade.agreement = 19;
  writeFileSync(regradePath, `${JSON.stringify(regrade, null, 2)}\n`, "utf8");
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "INVALID");
  assert.deepEqual(r.json.failed, ["regrade"]);
  assert.match(r.json.criteria.find((entry) => entry.name === "regrade").detail, /cand-f16-a: agreement 19 != 20/);
});

test("a slower candidate is a tradeoff even when quality clears", (t) => {
  const dir = fixture(t, {
    "runs/cand-q8-a.json": score({ tag: "cand-q8-a", passed: 13, checks: 38, tok: 20, fileSha256: CAND_Q8_SHA }),
    "runs/cand-q8-b.json": score({ tag: "cand-q8-b", passed: 13, checks: 38, tok: 21, fileSha256: CAND_Q8_SHA }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "TRADEOFF");
  assert.deepEqual(r.json.failed, ["speed"]);
});

test("a slow F16 arm is informational because its base was force-loaded", (t) => {
  const dir = fixture(t, {
    "runs/cand-f16-a.json": score({ tag: "cand-f16-a", passed: 13, checks: 38, tok: 1, fileSha256: CAND_F16_SHA }),
    "runs/cand-f16-b.json": score({ tag: "cand-f16-b", passed: 13, checks: 38, tok: 2, fileSha256: CAND_F16_SHA }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(r.json.verdict, "ADOPT");
  assert.deepEqual(r.json.failed, []);
  const speed = r.json.criteria.find((entry) => entry.name === "speed");
  assert.match(speed.detail, /F16 1.5 vs base 5.88 tok\/s \(2 passes; informational; base F16 was --force-load\)/);
});

test("repeats that name different files are refused, not averaged", (t) => {
  const dir = fixture(t, {
    "runs/cand-f16-b.json": score({ tag: "cand-f16-b", passed: 13, checks: 38, tok: 12, fileSha256: "e".repeat(64) }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /different model files/);
});

test("the same file cannot stand in for both containers", (t) => {
  const dir = fixture(t, {
    "runs/cand-q8-a.json": score({ tag: "cand-q8-a", passed: 13, checks: 38, tok: 26, fileSha256: CAND_F16_SHA }),
    "runs/cand-q8-b.json": score({ tag: "cand-q8-b", passed: 13, checks: 38, tok: 28, fileSha256: CAND_F16_SHA }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /same file/);
});

test("a non-v16 score is refused instead of measured against the wrong bar", (t) => {
  const dir = fixture(t, {
    "runs/cand-f16-a.json": { ...score({ tag: "cand-f16-a", passed: 13, checks: 38, tok: 10 }), version: "crucible-code-v15", total: 20 },
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /not a complete crucible-code-v16 wall pass/);
});

test("a score whose outcomes are not the frozen v16 ids is refused", (t) => {
  const wrong = score({ tag: "cand-f16-a", passed: 13, checks: 38, tok: 10 });
  const firstId = Object.keys(wrong.outcomes)[0];
  wrong.outcomes["v16-wrong-item"] = wrong.outcomes[firstId];
  delete wrong.outcomes[firstId];
  const dir = fixture(t, { "runs/cand-f16-a.json": wrong });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /do not name the frozen v16 items/);
  assert.match(r.stderr, /v16-wrong-item/);
});

test("a base score from another pin is refused", (t) => {
  const dir = fixture(t, {
    "runs/v16-base-f16.json": { ...score({ tag: "base-f16", passed: 9, checks: 38, tok: 5.88, fileSha256: BASE_F16_SHA }), graderPin: "crucible-grader-v15" },
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /not crucible-grader-v16 \/ crucible-code-v16/);
});

test("a candidate cannot stand in for the baseline", (t) => {
  const dir = fixture(t, {
    "runs/v16-base-f16.json": score({ tag: "base-f16", passed: 13, checks: 38, tok: 10, fileSha256: CAND_F16_SHA }),
  });
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /is not the recorded base F16 score file/);
});

test("a regrade from another pin is refused", (t) => {
  const dir = fixture(t);
  const regradePath = path.join(dir, "runs", "regrade-cand-q8-a.json");
  const regrade = JSON.parse(readFileSync(regradePath, "utf8"));
  regrade.graderPin = "crucible-grader-v15";
  writeFileSync(regradePath, `${JSON.stringify(regrade, null, 2)}\n`, "utf8");
  const r = bar(ADOPT_ARGS, dir);
  assert.equal(r.status, 1, r.stdout + r.stderr);
  assert.match(r.stderr, /regrade-cand-q8-a.json names grader crucible-grader-v15/);
});

