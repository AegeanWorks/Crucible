import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { pinHash, verifyPin } from "../eval/grader_pin.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = path.resolve(ROOT, "..", "modelduck");
const PIN_PATH = path.join(ROOT, "data", "grader.pin.json");

const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));

test("grader pin verifies every pinned file against the live ModelDuck tree", async () => {
  const pin = await readJson(PIN_PATH);
  await verifyPin(pin, DUCK);
  assert.equal(pin.schema, 1);
  assert.equal(pin.pinName, "crucible-grader-v1");
  assert.equal(pin.suiteVersion, 17);
  assert.equal(pin.taskHash, "9e89fb9cc27ae435");
  assert.equal(pin.testHash, "6f91233c4f2e0426");
});

test("grader pin carries the frozen split and sealed-holdout hashes", async () => {
  const pin = await readJson(PIN_PATH);
  const train = await readJson(path.join(ROOT, "data", "train.manifest.json"));
  assert.equal(pin.trainManifestSha256,
    createHash("sha256").update(await readFile(path.join(ROOT, "data", "train.manifest.json"))).digest("hex"));
  assert.equal(pin.taskHash, train.taskHash);
  assert.equal(pin.testHash, train.testHash);
  const sealed = await readFile(path.join(ROOT, ".sealed", "holdout.ids.json"));
  assert.equal(pin.holdoutSha256, createHash("sha256").update(sealed).digest("hex"));
});

test("v2 pin carries the new split and records the burned v1 seal", async () => {
  const pin = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin2.json"), "utf8"));
  await verifyPin(pin, DUCK);
  assert.equal(pin.pinName, "crucible-grader-v2");
  assert.equal(pin.splitVersion, "crucible-split-v2");
  assert.equal(pin.holdoutSha256,
    createHash("sha256").update(await readFile(path.join(ROOT, ".sealed", "holdout2.ids.json"))).digest("hex"));
  assert.equal(pin.trainManifestSha256,
    createHash("sha256").update(await readFile(path.join(ROOT, "data", "train2.manifest.json"))).digest("hex"));
  assert.equal(pin.retiredHoldoutSha256,
    createHash("sha256").update(await readFile(path.join(ROOT, ".sealed", "holdout.ids.json"))).digest("hex"));
  assert.notEqual(pin.holdoutSha256, pin.retiredHoldoutSha256);
});

test("v2 holdout is disjoint from v2 train, the corpus, and the burned v1 seal", async () => {
  const train = await readJson(path.join(ROOT, "data", "train2.manifest.json"));
  const hold = await readJson(path.join(ROOT, ".sealed", "holdout2.ids.json"));
  const corpus = await readJson(path.join(ROOT, "data", "corpus.manifest.json"));
  const old = await readJson(path.join(ROOT, ".sealed", "holdout.ids.json"));
  const t = new Set(Object.values(train.trainIds).flat());
  const h = new Set(Object.values(hold.holdoutIds).flat());
  const c = new Set(corpus.ids);
  const o = new Set(Object.values(old.holdoutIds).flat());
  assert.equal([...h].filter((id) => t.has(id)).length, 0);
  assert.equal([...h].filter((id) => c.has(id)).length, 0);
  assert.equal([...h].filter((id) => o.has(id)).length, 0);
  assert.equal([...t].filter((id) => o.has(id)).length, 0);
});

test("grader pin fails closed when a pinned file changes", async () => {
  const pin = await readJson(PIN_PATH);
  const changed = { ...pin, files: { ...pin.files, "benchmarks/suite.mjs": "0".repeat(64) } };
  await assert.rejects(() => verifyPin(changed, DUCK), /drift in benchmarks\/suite\.mjs/);
});

test("grader pin fails closed when a pinned file is missing", async () => {
  const pin = await readJson(PIN_PATH);
  const missing = { ...pin, files: { ...pin.files, "benchmarks/no-such-grader.mjs": "0".repeat(64) } };
  await assert.rejects(() => verifyPin(missing, DUCK), /missing benchmarks\/no-such-grader\.mjs/);
});

test("pin hash is stable and not empty", async () => {
  const pin = await readJson(PIN_PATH);
  const a = pinHash(pin);
  const b = pinHash(JSON.parse(JSON.stringify(pin)));
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});
