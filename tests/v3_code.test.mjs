import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { evaluateReference } from "./support/reference.mjs";
import { V3_CODE_ITEMS } from "../eval/v3-code-items.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();

test("v3 code holdout has 20 unique, non-suite items", async () => {
  const suite = await import(pathToFileURL(path.join(DUCK, "benchmarks", "suite.mjs")).href);
  const suiteIds = new Set(suite.PROMPTS.map((p) => p.id));
  assert.equal(V3_CODE_ITEMS.length, 20);
  assert.equal(new Set(V3_CODE_ITEMS.map((i) => i.id)).size, 20);
  for (const item of V3_CODE_ITEMS) {
    assert.ok(!suiteIds.has(item.id), `${item.id} collides with suite v17`);
    assert.ok(item.ref && item.checks?.length);
  }
});

test("every v3 reference passes the suite's own evaluateResponse", async () => {
  const suite = await import(pathToFileURL(path.join(DUCK, "benchmarks", "suite.mjs")).href);
  for (const item of V3_CODE_ITEMS) {
    const ev = await evaluateReference(suite, item, item.ref);
    assert.equal(ev.passed, ev.total, `${item.id}: ${ev.passed}/${ev.total}`);
  }
});

test("v3 pin3 pins the live item manifest and test hash", async () => {
  const pin = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin3.json"), "utf8"));
  const manifestText = await readFile(path.join(ROOT, "data", "v3-code.manifest.json"), "utf8");
  const sha = (x) => createHash("sha256").update(x).digest("hex");
  assert.equal(pin.pinName, "crucible-grader-v3");
  assert.equal(pin.v3CodeManifestSha256, sha(manifestText));
  const normalized = V3_CODE_ITEMS.map(({ ref, ...rest }) => rest);
  assert.equal(pin.itemsHash, sha(JSON.stringify(normalized)));
  assert.equal(pin.v3TestHash, pin.itemsHash);
});
