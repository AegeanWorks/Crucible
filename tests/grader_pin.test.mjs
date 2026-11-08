import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { pinHash, verifyPin } from "../eval/grader_pin.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const readJson = async (p) => JSON.parse(await readFile(p, "utf8"));

async function fixture(t, bytes) {
  const dir = await mkdtemp(path.join(os.tmpdir(), "crucible-pin-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(path.join(dir, "grader.mjs"), bytes);
  return dir;
}

test("canonical pins verify LF and CRLF checkouts by normalizing line endings", async (t) => {
  const bytes = Buffer.from("export const answer = 42;\n", "utf8");
  const dir = await fixture(t, Buffer.from(bytes.toString("utf8").replace(/\n/g, "\r\n"), "utf8"));
  const pin = { schema: 1, lineEndings: "lf", files: { "grader.mjs": sha256(bytes) } };
  await verifyPin(pin, dir);
});

test("a legacy pin without lineEndings still hashes exact bytes", async (t) => {
  const bytes = Buffer.from("export const answer = 42;\n", "utf8");
  const dir = await fixture(t, Buffer.from(bytes.toString("utf8").replace(/\n/g, "\r\n"), "utf8"));
  const pin = { schema: 1, files: { "grader.mjs": sha256(bytes) } };
  await assert.rejects(() => verifyPin(pin, dir), /drift in grader\.mjs/);
});

test("grader pin fails closed when a pinned file changes", async (t) => {
  const dir = await fixture(t, Buffer.from("export const answer = 42;\n", "utf8"));
  const pin = { schema: 1, lineEndings: "lf",
    files: { "grader.mjs": "0".repeat(64) } };
  await assert.rejects(() => verifyPin(pin, dir), /drift in grader\.mjs/);
});

test("grader pin fails closed when a pinned file is missing", async (t) => {
  const dir = await fixture(t, Buffer.from("export const answer = 42;\n", "utf8"));
  const pin = { schema: 1, lineEndings: "lf",
    files: { "no-such-grader.mjs": "0".repeat(64) } };
  await assert.rejects(() => verifyPin(pin, dir), /missing no-such-grader\.mjs/);
});

test("grader pin rejects an unknown line-ending convention", async (t) => {
  const dir = await fixture(t, Buffer.from("export const answer = 42;\n", "utf8"));
  const pin = { schema: 1, lineEndings: "crlf", files: { "grader.mjs": "0".repeat(64) } };
  await assert.rejects(() => verifyPin(pin, dir), /unsupported lineEndings crlf/);
});

test("pin hash is stable and not empty", async () => {
  const pin = await readJson(path.join(ROOT, "data", "grader.pin.json"));
  const a = pinHash(pin);
  const b = pinHash(JSON.parse(JSON.stringify(pin)));
  assert.equal(a, b);
  assert.match(a, /^[0-9a-f]{64}$/);
});

test("v2 pin carries the new split and records the burned v1 seal", async () => {
  const pin = await readJson(path.join(ROOT, "data", "grader.pin2.json"));
  assert.equal(pin.pinName, "crucible-grader-v2");
  assert.equal(pin.splitVersion, "crucible-split-v2");
  assert.equal(pin.holdoutSha256,
    sha256(await readFile(path.join(ROOT, ".sealed", "holdout2.ids.json"))));
  assert.equal(pin.trainManifestSha256,
    sha256(await readFile(path.join(ROOT, "data", "train2.manifest.json"))));
  assert.equal(pin.retiredHoldoutSha256,
    sha256(await readFile(path.join(ROOT, ".sealed", "holdout.ids.json"))));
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

test("v7 and v8 pins share the canonical LF grader identity at one commit", async () => {
  const pin2 = await readJson(path.join(ROOT, "data", "grader.pin2.json"));
  const pin7 = await readJson(path.join(ROOT, "data", "grader.pin7.json"));
  const pin8 = await readJson(path.join(ROOT, "data", "grader.pin8.json"));
  for (const [name, pin, split] of [["v7", pin7, "crucible-code-v7"], ["v8", pin8, "crucible-code-v8"]]) {
    assert.equal(pin.lineEndings, "lf", `${name} must declare canonical LF hashes`);
    assert.match(pin.graderCommit, /^[0-9a-f]{40}$/, `${name} must name its grader commit`);
    assert.equal(pin.splitVersion, split);
    assert.deepEqual(Object.keys(pin.files).sort(), Object.keys(pin2.files).sort());
    assert.ok(Object.values(pin.files).every((hash) => /^[0-9a-f]{64}$/.test(hash)));
    assert.notEqual(pinHash(pin), pinHash(pin2));
  }
  assert.notEqual(pinHash(pin7), pinHash(pin8));
});
