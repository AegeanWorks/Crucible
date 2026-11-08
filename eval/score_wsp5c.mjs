// Score the two frozen WSP5C tests (A target, B retention) on one GGUF. One
// deterministic pass per arm; saved texts let the score be regraded without a
// model. Usage: node eval/score_wsp5c.mjs --file <name.gguf> --tag <tag> [--context 4096] [--force]
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { verifyPin, pinHash } from "./grader_pin.mjs";
import { WSP5C_A_ITEMS, WSP5C_B_ITEMS } from "./wsp5c-items.mjs";
import { medianSorted } from "./stats.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = process.env.CRUCIBLE_MODELDUCK
  ? path.resolve(process.env.CRUCIBLE_MODELDUCK)
  : path.resolve(ROOT, "..", "modelduck");
const duck = (file) => pathToFileURL(path.join(DUCK, file)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  process.stdout.write("Usage: node eval/score_wsp5c.mjs --file <name.gguf> --tag <tag> [--context 4096] [--force]\n");
  process.exit(0);
}
const file = args.file;
const tag = args.tag;
const contextSize = Number(args.context ?? 4096);
if (!file || file === true || !tag || tag === true) {
  console.error("Why: --file and --tag are required. Fix: node eval/score_wsp5c.mjs --file <name.gguf> --tag <tag>");
  process.exit(2);
}
const scorePath = path.join(ROOT, "runs", `wsp5c-${tag}.json`);
if (!args.force) {
  try {
    await readFile(scorePath);
    console.error(`Why: WSP5C already scored for ${tag}. Fix: use a new tag; --force only for a recorded re-run.`);
    process.exit(1);
  } catch {}
}

const pin7 = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin7.json"), "utf8"));
await verifyPin(pin7, DUCK);
const pin = JSON.parse(await readFile(path.join(ROOT, "data", "wsp5c.pin.json"), "utf8"));
const aText = await readFile(path.join(ROOT, "data", "wsp5c-a.manifest.json"), "utf8");
const bText = await readFile(path.join(ROOT, "data", "wsp5c-b.manifest.json"), "utf8");
if (sha(aText) !== pin.aManifestSha256 || sha(bText) !== pin.bManifestSha256) {
  console.error("Why: WSP5C test manifest drifted from its pin. Fix: do not score; re-freeze only with a recorded reason.");
  process.exit(1);
}
const normalize = (items) => items.map(({ ref, ...rest }) => rest);
if (sha(JSON.stringify(normalize(WSP5C_A_ITEMS))) !== pin.aItemsHash
  || sha(JSON.stringify(normalize(WSP5C_B_ITEMS))) !== pin.bItemsHash) {
  console.error("Why: live WSP5C items drifted from the pin. Fix: do not score.");
  process.exit(1);
}

const { resolvePaths } = await import(duck("src/config.js"));
const { createModelRegistry } = await import(duck("src/model-registry.js"));
const { LlamaEngine } = await import(duck("src/engine.js"));
const suite = await import(duck("benchmarks/suite.mjs"));
const { SYSTEM_PROMPT, evaluateResponse } = suite;
const wanted = path.basename(file).toLowerCase();
const registry = createModelRegistry({ modelsDir: resolvePaths({}).models });
await registry.scan();
const hit = registry.listPublic().find((m) => String(m.fileName ?? m.file ?? "").toLowerCase() === wanted);
if (!hit) {
  console.error(`Why: GGUF file not found: ${file}. Fix: place it in ~/.modelduck/models.`);
  process.exit(2);
}
const entry = registry.findById(hit.id);
const modelPath = path.join(resolvePaths({}).models, entry.fileName ?? entry.file);
const modelSha = sha(await readFile(modelPath));
const memGB = entry.size ? Number((entry.size / 1024 ** 3).toFixed(3)) : null;

const engine = new LlamaEngine({ registry });
const perTest = {};
const all = [];
const started = Date.now();
try {
  await engine.load({ modelId: entry.id, contextSize, threads: 8, batchSize: 512 });
  for (const [name, items] of [["a", WSP5C_A_ITEMS], ["b", WSP5C_B_ITEMS]]) {
    const outcomes = {};
    const outcomeChecks = {};
    const tokById = {};
    const gens = [];
    const toks = [];
    let passed = 0, checkPassed = 0, checkTotal = 0;
    for (const item of items) {
      const conversationId = `crucible-wsp5c-${entry.id}-${name}-${item.id}`;
      const result = await engine.chat({
        conversationId,
        messages: [{ role: "user", content: item.prompt }],
        systemPrompt: SYSTEM_PROMPT,
        settings: { temperature: 0, topP: 1, topK: 40, minP: 0.05, repeatPenalty: 1,
          maxTokens: item.maxTokens, seed: 42, contextSize, threads: 8, kvCache: "f16" },
        onToken: () => {},
      });
      engine.dropSession(conversationId);
      const ev = await evaluateResponse(item, result.text);
      outcomes[item.id] = ev.passed === ev.total;
      outcomeChecks[item.id] = `${ev.passed}/${ev.total}`;
      tokById[item.id] = result.stats?.tokensPerSecond ?? 0;
      gens.push({ id: item.id, text: result.text, passed: ev.passed, total: ev.total });
      toks.push(tokById[item.id]);
      if (outcomes[item.id]) passed += 1;
      checkPassed += ev.passed;
      checkTotal += ev.total;
    }
    toks.sort((x, y) => x - y);
    perTest[name] = {
      items: items.length, passed, rate: Number(((passed / items.length) * 100).toFixed(1)),
      checkPassed, checkTotal, checkRate: Number(((checkPassed / checkTotal) * 100).toFixed(1)),
      outcomes, outcomeChecks, tokById, gens,
      medianTokS: medianSorted(toks),
    };
    all.push({ name, outcomes, tokById });
  }
} finally {
  await engine.dispose().catch(() => {});
}
const elapsed = (Date.now() - started) / 1000;
const ids = all.flatMap((test) => Object.keys(test.outcomes));
const outcomes = Object.assign({}, ...all.map((test) => test.outcomes));
const tokById = Object.assign({}, ...all.map((test) => test.tokById));
const passed = ids.filter((id) => outcomes[id]).length;
const rate = Number(((passed / ids.length) * 100).toFixed(1));
const checkPassed = perTest.a.checkPassed + perTest.b.checkPassed;
const checkTotal = perTest.a.checkTotal + perTest.b.checkTotal;
const medianTokS = medianSorted(ids.map((id) => tokById[id] || 0));
const pct = (arr, p) => {
  const sorted = [...arr].sort((x, y) => x - y);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)))];
};
const wilson = (k, n) => {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Number(((c - h) * 100).toFixed(1)), Number(((c + h) * 100).toFixed(1))];
};
let seed = 20261114;
const rnd = () => {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
};
const bootRate = [], bootQS = [], bootQG = [];
for (let b = 0; b < 2000; b += 1) {
  const pick = Array.from({ length: ids.length }, () => ids[Math.floor(rnd() * ids.length)]);
  const correct = pick.filter((id) => outcomes[id]).length / pick.length;
  const toks = pick.map((id) => tokById[id] || medianTokS).sort((x, y) => x - y);
  const med = toks[Math.floor(toks.length / 2)] || medianTokS;
  bootRate.push(correct * 100);
  bootQS.push(med ? (correct * 100) / med : 0);
  bootQG.push(memGB ? (correct * 100) / memGB : 0);
}
const out = {
  schema: 1, tag, version: "wsp5c-tests",
  file: entry.fileName ?? entry.file, fileSha256: modelSha, memGB,
  a: { ...perTest.a, ci: { rate: { wilson95: wilson(perTest.a.passed, perTest.a.items) } } },
  b: { ...perTest.b, ci: { rate: { wilson95: wilson(perTest.b.passed, perTest.b.items) } } },
  combined: {
    items: ids.length, passed, rate,
    checkPassed, checkTotal, checkRate: Number(((checkPassed / checkTotal) * 100).toFixed(1)),
    medianTokS, qualityPerSec: medianTokS ? Number((rate / medianTokS).toFixed(3)) : null,
    qualityPerGB: memGB ? Number((rate / memGB).toFixed(2)) : null,
    ci: {
      rate: { wilson95: wilson(passed, ids.length), bootstrap95: [Number(pct(bootRate, 2.5).toFixed(1)), Number(pct(bootRate, 97.5).toFixed(1))] },
      qualityPerSec: [Number(pct(bootQS, 2.5).toFixed(3)), Number(pct(bootQS, 97.5).toFixed(3))],
      qualityPerGB: [Number(pct(bootQG, 2.5).toFixed(2)), Number(pct(bootQG, 97.5).toFixed(2))],
    },
  },
  contextSize, elapsedS: Number(elapsed.toFixed(1)),
  graderPin: pin7.pinName, pinHash: pinHash(pin7), testPin: pin.version,
  suiteVersion: pin7.suiteVersion, taskHash: pin7.taskHash, testHash: pin7.testHash,
};
await mkdir(path.join(ROOT, "runs", "gens"), { recursive: true });
await writeFile(scorePath, `${JSON.stringify(out, null, 2)}\n`, "utf8");
await writeFile(path.join(ROOT, "runs", "gens", `wsp5c-${tag}.json`), `${JSON.stringify({
  model: out.file, version: out.version, seed: 42,
  a: perTest.a.gens, b: perTest.b.gens,
}, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({
  tag, file: out.file, a: `${perTest.a.passed}/${perTest.a.items}`,
  b: `${perTest.b.passed}/${perTest.b.items}`, combined: `${passed}/${ids.length}`,
  checkRate: out.combined.checkRate, memGB, qualityPerSec: out.combined.qualityPerSec,
  qualityPerGB: out.combined.qualityPerGB,
})}\n`);
