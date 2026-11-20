// Every freeze/corpus script that supports --check must reject unknown flags:
// a typo must not silently reach the write path and rewrite a frozen exam or a
// tracked manifest (ADR-075). Unit tests; each target exits at flag parse.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const TARGETS = [
  "scripts/freeze_split.mjs",
  "scripts/freeze_split_v2.mjs",
  "scripts/freeze_wsp_split.mjs",
  "scripts/freeze_wsp2_split.mjs",
  "scripts/freeze_wsp4_split.mjs",
  "scripts/freeze_v15_code.mjs",
  "scripts/materialize_grader.mjs",
  "train/gen_run10_broad.mjs",
  "train/gen_run13_dp.mjs",
  "train/gen_run14_dp2.mjs",
  "train/assemble_run8.mjs",
  "train/gen_skill_corpus.mjs",
  "train/gen_retention_corpus.mjs",
  "train/restore_refs.mjs",
];

const run = (file, args) => spawnSync(process.execPath, [file, ...args], {
  cwd: ROOT, encoding: "utf8", timeout: 60000, windowsHide: true,
});

test("every freeze/corpus check script rejects an unknown flag with exit 2", () => {
  const failures = [];
  for (const file of TARGETS) {
    const result = run(file, ["--definitely-unknown-flag"]);
    if (result.status !== 2) failures.push(`${file}: exit ${result.status}`);
    if (!/Why:/.test(result.stderr)) failures.push(`${file}: no Why:`);
  }
  assert.deepEqual(failures, []);
});

test("every --check script documents its contract in a usage line", () => {
  const failures = [];
  for (const file of TARGETS) {
    const source = readFileSync(path.join(ROOT, file), "utf8");
    if (!/Usage:/.test(source)) failures.push(file);
  }
  assert.deepEqual(failures, []);
});

test("every freeze script under scripts/ has a strict or checked flag path", () => {
  const failures = [];
  for (const name of readdirSync(path.join(ROOT, "scripts")).filter((f) => /^freeze.*\.mjs$/.test(f))) {
    const source = readFileSync(path.join(ROOT, "scripts", name), "utf8");
    if (!/--check/.test(source)) failures.push(`${name}: no --check`);
    if (!/unknown flag/i.test(source)) failures.push(`${name}: no unknown-flag rejection`);
  }
  assert.deepEqual(failures, []);
});
