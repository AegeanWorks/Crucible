import test from "node:test";
import assert from "node:assert/strict";
import { checkTrainOnly } from "../analysts/server.mjs";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));

test("train-only gate rejects unknown ids", () => {
  const bad = checkTrainOnly(["no-such-item", "code-palindrome"]);
  assert.ok(bad.includes("no-such-item"));
  assert.ok(!bad.includes("code-palindrome"), "valid train ID must not be flagged");
  assert.equal(bad.length, 1);
});

test("train-only gate handles non-array input without throwing", () => {
  assert.deepEqual(checkTrainOnly("abc"), ["abc"]);
  assert.deepEqual(checkTrainOnly([]), []);
});

test("train manifest has zero overlap with sealed holdout and hashes match", async () => {
  const root = path.resolve(HERE, "..");
  const train = JSON.parse(await readFile(path.join(root, "data", "train.manifest.json"), "utf8"));
  const sealed = JSON.parse(await readFile(path.join(root, ".sealed", "holdout.ids.json"), "utf8"));
  for (const task of Object.keys(train.trainIds)) {
    const overlap = train.trainIds[task].filter((id) => (sealed.holdoutIds[task] ?? []).includes(id));
    assert.equal(overlap.length, 0, `overlap in ${task}`);
  }
  assert.equal(train.suiteVersion, 17);
  assert.equal(train.taskHash, "9e89fb9cc27ae435");
  assert.equal(sealed.testHash, train.testHash, "sealed holdout carries the freeze testHash");
  const hashLine = (await readFile(path.join(root, "data", "holdout.sha256"), "utf8")).split(" ")[0];
  assert.equal(createHash("sha256").update(await readFile(path.join(root, ".sealed", "holdout.ids.json"), "utf8")).digest("hex"), hashLine.trim());
});

test("freeze testHash is pinned to the canonical suite system prompt", async () => {
  const root = path.resolve(HERE, "..");
  const duck = (f) => pathToFileURL(path.join(duckRoot(), "benchmarks", f)).href;
  const { PROMPTS, SUITE_VERSION, SYSTEM_PROMPT } = await import(duck("suite.mjs"));
  const { benchmarkTestHash } = await import(duck("test-hash.mjs"));
  const canonical = benchmarkTestHash({ suiteVersion: SUITE_VERSION, phase: "model", prompts: PROMPTS, matrix: [], systemPrompt: SYSTEM_PROMPT });
  const train = JSON.parse(await readFile(path.join(root, "data", "train.manifest.json"), "utf8"));
  assert.equal(train.testHash, canonical, "manifest testHash must equal the canonical scorer prompt hash");
});
