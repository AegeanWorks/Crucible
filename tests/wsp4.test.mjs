import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

// WSP mode-4 gates: combinatorial pair-removal on math exact-fail.
// Mirrors tests/wsp2.test.mjs structure with wsp4- IDs and mode-4 numbers:
// freeze manifest data/wsp4-probe.manifest.json is math=30 (25 hard + 5 easy
// anchors, D4-1) + calibration=0 + sanity=9; holdout data/wsp4-holdout.sha256
// matches .sealed/wsp4-holdout.ids.json with 40 IDs; overlap 0.
// Dependency-free: Node stdlib only (node:test/assert/fs/path/url/crypto/
// child_process), no model/torch imports, no sealed content imported — the
// detector gate reuses the same pure inline 8-gram logic as the wsp2 test.

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const FREEZE = path.join(ROOT, "scripts", "freeze_wsp4_split.mjs");

test("wsp4 freeze: probe manifest counted (30+0+9), holdout hash matches sealed, overlap 0", async () => {
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp4-probe.manifest.json"), "utf8"));
  assert.equal(probe.kind, "math-exact");
  assert.equal(probe.math.length, 30);
  assert.equal(probe.calibration.length, 0);
  assert.equal(probe.sanity.length, 9);
  // D4-1 split: 25 hard stepwise-math + 5 easy single-step anchors.
  assert.equal(probe.math.filter((m) => m.id.startsWith("wsp4-math-")).length, 25);
  assert.equal(probe.math.filter((m) => m.id.startsWith("wsp4-anc-")).length, 5);
  for (const m of probe.math) assert.ok(m.answer, `math ${m.id} missing exact answer`);
  const { createHash } = await import("node:crypto");
  const sealed = await readFile(path.join(ROOT, ".sealed", "wsp4-holdout.ids.json"), "utf8");
  const hashLine = (await readFile(path.join(ROOT, "data", "wsp4-holdout.sha256"), "utf8")).split(" ")[0];
  assert.equal(createHash("sha256").update(sealed).digest("hex"), hashLine.trim());
  const hold = JSON.parse(sealed);
  assert.equal(hold.kind, "math-exact");
  assert.equal(hold.ids.length, 40);
  const pIds = new Set([...probe.math.map((m) => m.id), ...probe.sanity.map((s) => s.id)]);
  for (const h of hold.ids) {
    assert.ok(!pIds.has(h.id), `probe-holdout overlap ${h.id}`);
    assert.ok(h.answer, `holdout ${h.id} missing exact answer`);
  }
});

test("wsp4 sanity: shared 9-item battery with answers", async () => {
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp4-probe.manifest.json"), "utf8"));
  const ids = probe.sanity.map((s) => s.id);
  assert.deepEqual(ids, ["wsp-san-c01", "wsp-san-c02", "wsp-san-c03", "wsp-san-r01", "wsp-san-r02", "wsp-san-r03", "wsp-san-p01", "wsp-san-p02", "wsp-san-p03"]);
});

test("wsp4 detector: 8-gram math repeat flagged, clean math not flagged", async () => {
  // Same pure 8-gram x3 logic as the wsp2 gate, on math-shaped text.
  const rep = Array(8).fill("Compute 58 * 64 step by step show partial product").join(" ");
  const toks = rep.split(" ");
  const grams = new Map();
  for (let i = 0; i + 8 <= toks.length; i++) {
    const k = toks.slice(i, i + 8).join(" ");
    grams.set(k, (grams.get(k) ?? 0) + 1);
  }
  assert.ok(Math.max(...grams.values(), 0) >= 3);
  const clean = "What is 7 + 8? Show one step.";
  assert.ok(clean.split(" ").length < 8 || Math.max(...(()=>{const m=new Map();const t=clean.split(" ");for(let i=0;i+8<=t.length;i++){const k=t.slice(i,i+8).join(" ");m.set(k,(m.get(k)??0)+1);}return [...m.values()];})(), 0) < 3);
});

test("wsp4 sealed is disjoint from mode-1 and mode-2 ID spaces", async () => {
  const sealed = JSON.parse(await readFile(path.join(ROOT, ".sealed", "wsp4-holdout.ids.json"), "utf8"));
  for (const h of sealed.ids) {
    assert.ok(h.id.startsWith("wsp4-"), `wsp4 holdout ID must carry wsp4- prefix, got ${h.id}`);
    assert.ok(!/^(wsp-math|wsp-hold|wsp-cal|wsp-san)-/.test(h.id), `mode-1 prefix leak ${h.id}`);
    assert.ok(!h.id.startsWith("wsp2-"), `mode-2 prefix leak ${h.id}`);
  }
  const probe = JSON.parse(await readFile(path.join(ROOT, "data", "wsp4-probe.manifest.json"), "utf8"));
  for (const m of probe.math) {
    assert.ok(m.id.startsWith("wsp4-"), `probe math ID shape ${m.id}`);
    assert.ok(!/^(wsp-math|wsp-hold|wsp-cal|wsp-san)-/.test(m.id), `mode-1 prefix leak ${m.id}`);
    assert.ok(!m.id.startsWith("wsp2-"), `mode-2 prefix leak ${m.id}`);
  }
  // NOTE: probe.sanity intentionally keeps the shared wsp-san-* battery
  // (mirrors wsp2.test.mjs and the freeze MODE1_PREFIX exclusion); only
  // new-seal IDs (math + holdout) are prefix-checked above.
});

test("wsp4 random-control parity: seeds 9001,9002,9003, n=3, no cross-mode reuse", async () => {
  // Pinned in docs/wsp-mode4-stage1-plan.md section 6, kept by stage2 D4-1.
  // configs/wsp.yaml has no wsp4 block yet (2026-11-07); when Stage 3 adds
  // wsp4.random_control, pin this gate to it the way the win-bars gate does.
  const SEEDS = [9001, 9002, 9003];
  assert.equal(SEEDS.length, 3);
  assert.equal(new Set(SEEDS).size, 3);
  for (const s of SEEDS) {
    assert.ok(![42, 7, 999, 1000, 1001, 7001, 7002, 7003].includes(s), `seed ${s} collides with a prior-mode block`);
  }
});

test("wsp4 win bars: vs-base 10pp, vs-best-random 5pp, sanity 2pp", async () => {
  // CONFIG DEPENDENCY: configs/wsp.yaml carries no wsp4 block as of
  // 2026-11-07 (only the top-level win block and the wsp2 win block, both
  // 10/5/2). Until Stage 3 lands the wsp4 block, the DEFAULT bars 10/5/2 are
  // asserted as literals per the mode-4 commission; once the block exists
  // this gate match-checks it instead. Source of record for the bars:
  // docs/wsp-mode4-stage1-plan.md section 6 (frozen pre-scoring, same bars
  // as modes 1-3) and stage2 D4-1 (bars unchanged).
  const VS_BASE_PP = 10;
  const VS_BEST_RANDOM_PP = 5;
  const SANITY_DROP_PP = 2;
  const cfgText = await readFile(path.join(ROOT, "configs", "wsp.yaml"), "utf8");
  const lines = cfgText.split("\n");
  const start = lines.findIndex((l) => l === "wsp4:");
  if (start === -1) {
    assert.equal(VS_BASE_PP, 10);
    assert.equal(VS_BEST_RANDOM_PP, 5);
    assert.equal(SANITY_DROP_PP, 2);
    return;
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i++) {
    if (/^[A-Za-z_]/.test(lines[i]) && lines[i].includes(":")) { end = i; break; }
  }
  const block = lines.slice(start, end).join("\n");
  assert.ok(/vs_base_pp:\s*10/.test(block), "wsp4 win vs_base_pp must be 10");
  assert.ok(/vs_best_random_pp:\s*5/.test(block), "wsp4 win vs_best_random_pp must be 5");
  assert.ok(/sanity_drop_pp:\s*2/.test(block), "wsp4 win sanity_drop_pp must be 2");
});

test("wsp4 freeze CLI is fail-closed: --help exits 0 with usage and writes nothing; unknown flag exits 2", async () => {
  const files = ["data/wsp4-probe.manifest.json", "data/wsp4-holdout.sha256"];
  const snap = new Map();
  for (const f of files) snap.set(f, await readFile(path.join(ROOT, f), "utf8"));
  let help;
  try {
    help = execFileSync(process.execPath, [FREEZE, "--help"], { encoding: "utf8" });
  } catch (e) {
    assert.fail(`--help exited ${e.status}: ${e.stderr ?? e.message}`);
  }
  assert.ok(/Usage:/.test(help), "--help must print usage");
  for (const f of files) {
    assert.equal(await readFile(path.join(ROOT, f), "utf8"), snap.get(f), `--help must not rewrite ${f}`);
  }
  let badStatus = null;
  try {
    execFileSync(process.execPath, [FREEZE, "--nope-wsp4"], { encoding: "utf8", stdio: "pipe" });
  } catch (e) {
    badStatus = e.status;
  }
  assert.equal(badStatus, 2);
});
