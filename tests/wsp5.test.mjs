import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { evaluateReference } from "./support/reference.mjs";

import { WSP5_A_ITEMS, WSP5_B_ITEMS } from "../eval/wsp5-items.mjs";
import { V7_CODE_ITEMS } from "../eval/v7-code-items.mjs";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DUCK = duckRoot();
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (text) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));

test("WSP5 has two 10-item tests, unique against suite/v7/v8, and all references pass", async () => {
  const suite = await import(pathToFileURL(path.join(DUCK, "benchmarks", "suite.mjs")).href);
  const forbiddenIds = new Set([
    ...suite.PROMPTS.map((p) => p.id),
    ...V7_CODE_ITEMS.map((i) => i.id),
    ...V8_CODE_ITEMS.map((i) => i.id),
  ]);
  const forbiddenPrompts = new Set([
    ...suite.PROMPTS.map((p) => norm(p.prompt)),
    ...V7_CODE_ITEMS.map((i) => norm(i.prompt)),
    ...V8_CODE_ITEMS.map((i) => norm(i.prompt)),
  ]);
  for (const [label, items] of [["A", WSP5_A_ITEMS], ["B", WSP5_B_ITEMS]]) {
    assert.equal(items.length, 10, label);
    assert.equal(new Set(items.map((i) => i.id)).size, 10, label);
    assert.equal(new Set(items.map((i) => norm(i.prompt))).size, 10, label);
    for (const item of items) {
      assert.ok(item.id.startsWith(`w5-${label.toLowerCase()}-`));
      assert.ok(!forbiddenIds.has(item.id), item.id);
      assert.ok(!forbiddenPrompts.has(norm(item.prompt)), item.id);
      const ev = await evaluateReference(suite, item, item.ref);
      assert.equal(ev.passed, ev.total, `${item.id}: ${ev.passed}/${ev.total}`);
    }
  }
});

test("WSP5 manifests and pin match the live items", async () => {
  const pin = await readJson("data/wsp5.pin.json");
  const a = await readJson("data/wsp5-a.manifest.json");
  const b = await readJson("data/wsp5-b.manifest.json");
  assert.equal(a.count, 10);
  assert.equal(b.count, 10);
  assert.equal(a.itemsHash, sha(JSON.stringify(WSP5_A_ITEMS.map(({ ref, ...rest }) => rest))));
  assert.equal(b.itemsHash, sha(JSON.stringify(WSP5_B_ITEMS.map(({ ref, ...rest }) => rest))));
  assert.equal(pin.aManifestSha256, sha(await readFile(path.join(ROOT, "data", "wsp5-a.manifest.json"))));
  assert.equal(pin.bManifestSha256, sha(await readFile(path.join(ROOT, "data", "wsp5-b.manifest.json"))));
  assert.equal(pin.aItemsHash, a.itemsHash);
  assert.equal(pin.bItemsHash, b.itemsHash);
});

test("Q8 manifest records the exact quality and size result", async () => {
  const m = await readJson("data/wsp5-q8.manifest.json");
  assert.equal(m.itemLevelIdentical, true);
  assert.equal(m.sourceF16.sha256, "ef32fe9ddaa94e83190051040fb5088cb1121762fbe3eebb39006e1762999985");
  assert.equal(m.q8.sha256, "223236345baec6d51dc9f9d7b37d9c588979697a78307bcb773642c536bdb113");
  assert.equal(m.q8.bytes, 531068448);
  assert.equal(m.sourceF16.bytes, 994157088);
  assert.ok(Math.abs(m.sizeReductionPct - (1 - m.q8.bytes / m.sourceF16.bytes) * 100) < 0.1);
  assert.ok(Math.abs(m.qualityPerGBGainPct - (m.scores.q8.qualityPerGB / m.scores.base.qualityPerGB - 1) * 100) < 0.1);
  assert.equal(m.scores.base.a, m.scores.q8.a);
  assert.equal(m.scores.base.b, m.scores.q8.b);
  assert.equal(m.scores.base.check, m.scores.q8.check);
});

test("WSP5 saved-text regrader never loads a model or decodes", async () => {
  const source = await readFile(path.join(ROOT, "scripts", "regrade_wsp5.mjs"), "utf8");
  assert.match(source, /evaluateResponse/);
  assert.match(source, /verifyPin/);
  assert.ok(!source.includes("LlamaEngine"));
  assert.ok(!source.includes("engine.chat"));
  assert.ok(!source.includes("model.generate"));
});
