import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

test("wsp freeze: probe manifest counted, holdout hash matches sealed, overlap 0", async () => {
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp-probe.manifest.json"), "utf8"));
  assert.equal(probe.math.length, 30);
  assert.equal(probe.calibration.length, 3);
  assert.equal(probe.sanity.length, 9);
  const { createHash } = await import("node:crypto");
  const sealed = await readFile(path.join(ROOT, ".sealed", "wsp-holdout.ids.json"), "utf8");
  const hashLine = (await readFile(path.join(ROOT, "data", "wsp-holdout.sha256"), "utf8")).split(" ")[0];
  assert.equal(createHash("sha256").update(sealed).digest("hex"), hashLine.trim());
  const hold = JSON.parse(sealed);
  assert.equal(hold.ids.length, 40);
  const pIds = new Set([...probe.math.map((m) => m.id), ...probe.calibration.map((c) => c.id), ...probe.sanity.map((s) => s.id)]);
  for (const h of hold.ids) assert.ok(!pIds.has(h.id), `probe-holdout overlap ${h.id}`);
});

test("wsp sanity: 9 items (3 code trace, 3 recall, 3 comprehension) with answers", async () => {
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp-probe.manifest.json"), "utf8"));
  const ids = probe.sanity.map((s) => s.id);
  assert.deepEqual(ids, ["wsp-san-c01", "wsp-san-c02", "wsp-san-c03", "wsp-san-r01", "wsp-san-r02", "wsp-san-r03", "wsp-san-p01", "wsp-san-p02", "wsp-san-p03"]);
  for (const s of probe.sanity) assert.ok(s.answer, `sanity ${s.id} missing answer`);
});

test("wsp detector: textbook repeat flagged, clean math not flagged", async () => {
  const rep = Array(10).fill("The code is correct.").join(" ");
  const toks = rep.split(" ");
  const grams = new Map();
  for (let i = 0; i + 8 <= toks.length; i++) {
    const k = toks.slice(i, i + 8).join(" ");
    grams.set(k, (grams.get(k) ?? 0) + 1);
  }
  assert.ok(Math.max(...grams.values(), 0) >= 3);
  const clean = "Compute 37 * 48 step by step. Partial products 30*48=1440 and 7*48=336 sum 1776.";
  const ct = clean.split(" ");
  const cg = new Map();
  for (let i = 0; i + 8 <= ct.length; i++) {
    const k = ct.slice(i, i + 8).join(" ");
    cg.set(k, (cg.get(k) ?? 0) + 1);
  }
  assert.ok(Math.max(...cg.values(), 0) < 3);
});

test("wsp train-only: probe manifest has no sealed holdout IDs", async () => {
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp-probe.manifest.json"), "utf8"));
  const sealed = JSON.parse(await readFile(path.join(ROOT, ".sealed", "wsp-holdout.ids.json"), "utf8"));
  const pIds = new Set([...probe.math.map((m) => m.id), ...probe.calibration.map((c) => c.id), ...probe.sanity.map((s) => s.id)]);
  for (const h of sealed.ids) assert.ok(!pIds.has(h.id));
});
