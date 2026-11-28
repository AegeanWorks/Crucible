import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { evaluateReference } from "./support/reference.mjs";

import { WSP5C_A_ITEMS, WSP5C_B_ITEMS } from "../eval/wsp5c-items.mjs";
import { WSP5_A_ITEMS, WSP5_B_ITEMS } from "../eval/wsp5-items.mjs";
import { WSP5B_A_ITEMS, WSP5B_B_ITEMS } from "../eval/wsp5b-items.mjs";
import { V7_CODE_ITEMS } from "../eval/v7-code-items.mjs";
import { V8_CODE_ITEMS } from "../eval/v8-code-items.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DUCK = duckRoot();
const sha = (data) => createHash("sha256").update(data).digest("hex");
const norm = (text) => (text || "").toLowerCase().replace(/\s+/g, " ").trim();
const readJson = async (p) => JSON.parse(await readFile(path.join(ROOT, p), "utf8"));
const num = (fraction) => Number(String(fraction).split("/")[0]);

test("WSP5c has two 30-item tests, unique against prior tests, and all references pass", async () => {
  const suite = await import(pathToFileURL(path.join(DUCK, "benchmarks", "suite.mjs")).href);
  const old = [...WSP5_A_ITEMS, ...WSP5_B_ITEMS, ...WSP5B_A_ITEMS, ...WSP5B_B_ITEMS];
  const forbiddenIds = new Set([
    ...suite.PROMPTS.map((p) => p.id),
    ...V7_CODE_ITEMS.map((i) => i.id),
    ...V8_CODE_ITEMS.map((i) => i.id),
    ...old.map((i) => i.id),
  ]);
  const forbiddenPrompts = new Set([
    ...suite.PROMPTS.map((p) => norm(p.prompt)),
    ...V7_CODE_ITEMS.map((i) => norm(i.prompt)),
    ...V8_CODE_ITEMS.map((i) => norm(i.prompt)),
    ...old.map((i) => norm(i.prompt)),
  ]);
  for (const [label, items] of [["A", WSP5C_A_ITEMS], ["B", WSP5C_B_ITEMS]]) {
    assert.equal(items.length, 30, label);
    assert.equal(new Set(items.map((i) => i.id)).size, 30, label);
    assert.equal(new Set(items.map((i) => norm(i.prompt))).size, 30, label);
    for (const item of items) {
      assert.ok(item.id.startsWith(`w5c-${label.toLowerCase()}-`));
      assert.ok(!forbiddenIds.has(item.id), item.id);
      assert.ok(!forbiddenPrompts.has(norm(item.prompt)), item.id);
      const ev = await evaluateReference(suite, item, item.ref);
      assert.equal(ev.passed, ev.total, `${item.id}: ${ev.passed}/${ev.total}`);
    }
  }
});

test("WSP5c manifests and pin match the live items", async () => {
  const pin = await readJson("data/wsp5c.pin.json");
  const a = await readJson("data/wsp5c-a.manifest.json");
  const b = await readJson("data/wsp5c-b.manifest.json");
  assert.equal(a.count, 30);
  assert.equal(b.count, 30);
  assert.equal(a.itemsHash, sha(JSON.stringify(WSP5C_A_ITEMS.map(({ ref, ...rest }) => rest))));
  assert.equal(b.itemsHash, sha(JSON.stringify(WSP5C_B_ITEMS.map(({ ref, ...rest }) => rest))));
  assert.equal(pin.aManifestSha256, sha(await readFile(path.join(ROOT, "data", "wsp5c-a.manifest.json"))));
  assert.equal(pin.bManifestSha256, sha(await readFile(path.join(ROOT, "data", "wsp5c-b.manifest.json"))));
  assert.equal(pin.aItemsHash, a.itemsHash);
  assert.equal(pin.bItemsHash, b.itemsHash);
});

test("WSP5c confirmation records the target failure", async () => {
  const m = await readJson("data/wsp5c-act03.manifest.json");
  assert.match(m.verdict, /FAIL/);
  assert.equal(m.scores.base.a, m.scores.act03.a);
  assert.equal(m.scores.base.a, "9/30");
  assert.equal(m.scores.act03.b, "24/30");
  assert.ok(num(m.scores.act03.combined) > num(m.scores.base.combined));
  assert.equal(m.flips.aGains.length, 1);
  assert.equal(m.flips.aLosses.length, 1);
  assert.equal(m.tests.aManifestSha256, (await readJson("data/wsp5c.pin.json")).aManifestSha256);
  assert.equal(m.tests.bManifestSha256, (await readJson("data/wsp5c.pin.json")).bManifestSha256);
});

test("WSP5c saved-text regrader never loads a model or decodes", async () => {
  const source = await readFile(path.join(ROOT, "scripts", "regrade_wsp5c.mjs"), "utf8");
  assert.match(source, /evaluateResponse/);
  assert.match(source, /verifyPin/);
  assert.ok(!source.includes("LlamaEngine"));
  assert.ok(!source.includes("engine.chat"));
  assert.ok(!source.includes("model.generate"));
});
