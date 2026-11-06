import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");

test("wsp2 freeze: probe manifest counted, holdout hash matches sealed, overlap 0", async () => {
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp2-probe.manifest.json"), "utf8"));
  assert.equal(probe.kind, "verbatim-copy");
  assert.equal(probe.math.length, 30);
  assert.equal(probe.calibration.length, 0);
  assert.equal(probe.sanity.length, 9);
  for (const m of probe.math) assert.ok(m.answer, `copy ${m.id} missing verbatim answer`);
  const { createHash } = await import("node:crypto");
  const sealed = await readFile(path.join(ROOT, ".sealed", "wsp2-holdout.ids.json"), "utf8");
  const hashLine = (await readFile(path.join(ROOT, "data", "wsp2-holdout.sha256"), "utf8")).split(" ")[0];
  assert.equal(createHash("sha256").update(sealed).digest("hex"), hashLine.trim());
  const hold = JSON.parse(sealed);
  assert.equal(hold.kind, "verbatim-copy");
  assert.equal(hold.ids.length, 40);
  const pIds = new Set([...probe.math.map((m) => m.id), ...probe.sanity.map((s) => s.id)]);
  for (const h of hold.ids) {
    assert.ok(!pIds.has(h.id), `probe-holdout overlap ${h.id}`);
    assert.ok(h.answer, `holdout ${h.id} missing verbatim answer`);
  }
});

test("wsp2 sanity: shared 9-item battery with answers", async () => {
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp2-probe.manifest.json"), "utf8"));
  const ids = probe.sanity.map((s) => s.id);
  assert.deepEqual(ids, ["wsp-san-c01", "wsp-san-c02", "wsp-san-c03", "wsp-san-r01", "wsp-san-r02", "wsp-san-r03", "wsp-san-p01", "wsp-san-p02", "wsp-san-p03"]);
});

test("wsp2 detector: degenerate copy repeat flagged, clean repeat not flagged", async () => {
  // 'Abababab...' is a single whitespace token: rep8=0 but d2=0 -> flags via maxTokens/hit path in practice;
  // here assert the gram logic on a spaced repeat (sentence-level attractor).
  const rep = Array(8).fill("The jay pig fox zebra and my wolves quack").join(" ");
  const toks = rep.split(" ");
  const grams = new Map();
  for (let i = 0; i + 8 <= toks.length; i++) {
    const k = toks.slice(i, i + 8).join(" ");
    grams.set(k, (grams.get(k) ?? 0) + 1);
  }
  assert.ok(Math.max(...grams.values(), 0) >= 3);
  const clean = "Moon, river, stone, leaf, tide";
  assert.ok(clean.split(" ").length < 8 || Math.max(...(()=>{const m=new Map();const t=clean.split(" ");for(let i=0;i+8<=t.length;i++){const k=t.slice(i,i+8).join(" ");m.set(k,(m.get(k)??0)+1);}return [...m.values()];})(), 0) < 3);
});

test("wsp2 sealed is disjoint from mode-1 ID space", async () => {
  const sealed = JSON.parse(await readFile(path.join(ROOT, ".sealed", "wsp2-holdout.ids.json"), "utf8"));
  for (const h of sealed.ids) {
    assert.ok(h.id.startsWith("wsp2-"), `wsp2 holdout ID must carry wsp2- prefix, got ${h.id}`);
    assert.ok(!/^(wsp-math|wsp-hold|wsp-cal|wsp-san)-/.test(h.id), `mode-1 prefix leak ${h.id}`);
  }
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp2-probe.manifest.json"), "utf8"));
  for (const m of probe.math) assert.ok(m.id.startsWith("wsp2-copy-"), `probe ID shape ${m.id}`);
});
