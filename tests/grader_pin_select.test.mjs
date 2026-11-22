// Report provenance must name the pin that actually governs the run, never the
// legacy v1 pin by accident (its grader files and holdout predate the current
// suite). These tests pin the shared resolver's behavior and the three
// consumers that used to read data/grader.pin.json unconditionally.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PY = process.platform === "win32" ? "python" : "python3";

function project(t) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crucible-pin-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "data"), { recursive: true });
  return dir;
}

function writePin(dir, name, body) {
  writeFileSync(path.join(dir, "data", name), JSON.stringify(body, null, 2), "utf8");
}

function resolve(dir, extra = []) {
  const r = spawnSync(PY, ["eval/grader_pin_select.py", "--root", dir, ...extra], {
    cwd: ROOT, encoding: "utf8", timeout: 30000, windowsHide: true,
  });
  return r;
}

test("the newest numbered pin is selected, never the legacy v1 pin", (t) => {
  const dir = project(t);
  writePin(dir, "grader.pin.json", { pinName: "crucible-grader-v1", files: { "benchmarks/suite.mjs": "a".repeat(64) } });
  writePin(dir, "grader.pin7.json", { pinName: "crucible-grader-v7" });
  writePin(dir, "grader.pin15.json", { pinName: "crucible-grader-v15", holdoutSha256: null });
  const r = resolve(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout.trim()).name, "crucible-grader-v15");
});

test("a holdout report takes the newest pin that records its split hash", (t) => {
  const dir = project(t);
  writePin(dir, "grader.pin.json", { pinName: "crucible-grader-v1", holdoutSha256: "b".repeat(64) });
  writePin(dir, "grader.pin2.json", { pinName: "crucible-grader-v2", holdoutSha256: "c".repeat(64) });
  writePin(dir, "grader.pin15.json", { pinName: "crucible-grader-v15", holdoutSha256: null });
  const r = resolve(dir, ["--require-holdout"]);
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout.trim());
  assert.equal(out.name, "crucible-grader-v2");
  assert.equal(out.holdoutSha256, "c".repeat(64));
});

test("a holdout report without a qualifying pin fails closed", (t) => {
  const dir = project(t);
  writePin(dir, "grader.pin15.json", { pinName: "crucible-grader-v15", holdoutSha256: null });
  writePin(dir, "grader.pin.json", { pinName: "crucible-grader-v1", holdoutSha256: "b".repeat(64) });
  const r = resolve(dir, ["--require-holdout"]);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr, /Why: no pin records a holdoutSha256/);
  assert.match(r.stderr, /Fix:/);
});

test("an explicit pin wins, and a bad one is refused instead of ignored", (t) => {
  const dir = project(t);
  writePin(dir, "grader.pin15.json", { pinName: "crucible-grader-v15" });
  writePin(dir, "grader.pin14.json", { pinName: "crucible-grader-v14" });
  const chosen = resolve(dir, ["--pin", "data/grader.pin14.json"]);
  assert.equal(chosen.status, 0, chosen.stderr);
  assert.equal(JSON.parse(chosen.stdout.trim()).name, "crucible-grader-v14");
  const missing = resolve(dir, ["--pin", "data/grader.pin99.json"]);
  assert.equal(missing.status, 2, missing.stdout + missing.stderr);
  assert.match(missing.stderr, /Why: grader pin not found/);
});

test("the legacy pin is the fallback only when no numbered pin exists", (t) => {
  const dir = project(t);
  writePin(dir, "grader.pin.json", { pinName: "crucible-grader-v1" });
  const r = resolve(dir);
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout.trim()).name, "crucible-grader-v1");
});

test("every report consumer records which pin file it named", () => {
  const sft = readFileSync(path.join(ROOT, "train", "sft.py"), "utf8");
  assert.match(sft, /--grader-pin/);
  assert.match(sft, /"grader_pin_file"/);
  assert.ok(!/open\(os\.path\.join\(root, "data", "grader\.pin\.json"\)/.test(sft),
    "sft.py must not read the legacy pin directly");

  const summary = readFileSync(path.join(ROOT, "eval", "holdout_summary.py"), "utf8");
  assert.match(summary, /resolve_pin\(root, explicit_pin, require_holdout=True\)/);
  assert.match(summary, /"grader_pin_file"/);
  assert.ok(!/open\(pin_path, encoding="utf-8"\)/.test(summary),
    "holdout_summary must not load a hardcoded pin file");

  const freeze = readFileSync(path.join(ROOT, "train", "freeze_corpus.mjs"), "utf8");
  assert.match(freeze, /--grader-pin/);
  assert.match(freeze, /newestPin/);
  assert.match(freeze, /sameIdentity/);
});
