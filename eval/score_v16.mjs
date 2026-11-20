// Score the frozen v16 out-of-family code holdout with ModelDuck's engine and
// the pinned grader. One human-gated pass per tag; per-item outcomes and texts
// are preserved. No new decode is performed by the verifier.
// Usage: node eval/score_v16.mjs --file <name.gguf> --tag <tag> [--context 4096]
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { verifyPin, pinHash } from "./grader_pin.mjs";
import { V16_CODE_ITEMS } from "./v16-code-items.mjs";
import { medianSorted } from "./stats.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");
const shaFile = (file) => new Promise((resolve, reject) => {
  const hash = createHash("sha256");
  createReadStream(file)
    .on("data", (chunk) => hash.update(chunk))
    .on("end", () => resolve(hash.digest("hex")))
    .on("error", reject);
});

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  process.stdout.write("Usage: node eval/score_v16.mjs --file <name.gguf> --tag <tag> [--context 4096]\n");
  process.exit(0);
}
const file = args.file;
const tag = args.tag;
const contextSize = Number(args.context ?? 4096);
const forceLoad = Object.hasOwn(args, "force-load");
if (forceLoad) {
  process.stderr.write("[score] --force-load: bypassing the memory-fit refusal; the OS may start swapping\n");
}
if (!file || file === true || !tag || tag === true) {
  console.error("Why: --file and --tag are required. Fix: node eval/score_v16.mjs --file <name.gguf> --tag <tag>");
  process.exit(2);
}
if (process.env.HOLDOUT_APPROVER !== "human") {
  console.error("Why: v16 holdout scoring needs a human approver. Fix: HOLDOUT_APPROVER=human ...");
  process.exit(2);
}
for (const p of [`runs/v16-${tag}.json`, `runs/score-v16-${tag}.json`]) {
  try {
    await readFile(path.join(ROOT, p));
    console.error(`Why: v16 holdout already scored for ${tag} (${p}); repeats invalidate the run.`);
    process.exit(1);
  } catch {}
}
try {
  const audit = await readFile(path.join(ROOT, "runs", "v16_audit.jsonl"), "utf8");
  if (audit.split(/\r?\n/).some((line) => {
    try { return JSON.parse(line).tag === tag; } catch { return false; }
  })) {
    console.error(`Why: v16 audit already records ${tag}; repeats invalidate the run.`);
    process.exit(1);
  }
} catch {}

const pin = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin16.json"), "utf8"));
await verifyPin(pin, DUCK);
const manifestText = await readFile(path.join(ROOT, "data", "v16-code.manifest.json"), "utf8");
if (sha(manifestText) !== pin.v16CodeManifestSha256) {
  console.error("Why: v16 manifest drifted from pin16. Fix: do not score; re-freeze only with a recorded reason.");
  process.exit(1);
}
const normalized = V16_CODE_ITEMS.map(({ ref, ...rest }) => rest);
if (sha(JSON.stringify(normalized)) !== pin.itemsHash) {
  console.error("Why: live v16 items drifted from pin16. Fix: do not score; do not edit the exam.");
  process.exit(1);
}
if (sha(JSON.stringify(normalized)) !== pin.v16TestHash) {
  console.error("Why: v16 test hash mismatch.");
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
const modelSha = await shaFile(modelPath);
const engine = new LlamaEngine({ registry });
const t0 = Date.now();
const outcomes = {};
const outcomeChecks = {};
const tokById = {};
const gens = [];
const allTok = [];
let passed = 0, checkPassed = 0, checkTotal = 0;
try {
  await engine.load({ modelId: entry.id, contextSize, threads: 8, batchSize: 512, force: forceLoad });
  for (const item of V16_CODE_ITEMS) {
    const conversationId = `crucible-v16-${entry.id}-${item.id}`;
    const r = await engine.chat({
      conversationId,
      messages: [{ role: "user", content: item.prompt }],
      systemPrompt: SYSTEM_PROMPT,
      settings: { temperature: 0, topP: 1, topK: 40, minP: 0.05, repeatPenalty: 1,
                  maxTokens: item.maxTokens, seed: 42, contextSize, threads: 8, kvCache: "f16" },
      onToken: () => {},
    });
    engine.dropSession(conversationId);
    const ev = await evaluateResponse(item, r.text);
    outcomes[item.id] = ev.passed === ev.total;
    outcomeChecks[item.id] = `${ev.passed}/${ev.total}`;
    tokById[item.id] = r.stats?.tokensPerSecond ?? 0;
    gens.push({ id: item.id, text: r.text, passed: ev.passed, total: ev.total });
    allTok.push(tokById[item.id]);
    if (outcomes[item.id]) passed += 1;
    checkPassed += ev.passed;
    checkTotal += ev.total;
  }
} finally {
  await engine.dispose().catch(() => {});
}
const elapsed = (Date.now() - t0) / 1000;
allTok.sort((a, b) => a - b);
const medianTokS = medianSorted(allTok);
const memGB = entry.size ? Number((entry.size / 1024 ** 3).toFixed(3)) : null;
const rate = Number(((passed / V16_CODE_ITEMS.length) * 100).toFixed(1));
const ids = V16_CODE_ITEMS.map((item) => item.id);
const pct = (arr, p) => {
  const sorted = [...arr].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor((p / 100) * sorted.length)))];
};
const wilson = (k, n) => {
  if (!n) return [0, 0];
  const z = 1.96, p = k / n, d = 1 + (z * z) / n;
  const c = (p + (z * z) / (2 * n)) / d;
  const h = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / d;
  return [Number(((c - h) * 100).toFixed(1)), Number(((c + h) * 100).toFixed(1))];
};
let bseed = 20261114;
const brnd = () => {
  bseed = (bseed * 1664525 + 1013904223) >>> 0;
  return bseed / 4294967296;
};
const bootRate = [], bootQS = [], bootQG = [];
for (let b = 0; b < 2000; b += 1) {
  const pickIds = Array.from({ length: ids.length }, () => ids[Math.floor(brnd() * ids.length)]);
  const correct = pickIds.filter((id) => outcomes[id]).length / pickIds.length;
  const toks = pickIds.map((id) => tokById[id] || medianTokS).sort((a, b) => a - b);
  const med = toks[Math.floor(toks.length / 2)] || medianTokS;
  bootRate.push(correct * 100);
  bootQS.push(med ? correct * med : 0);
  bootQG.push(memGB ? (correct * 100) / memGB : 0);
}
const ci = {
  rate: { wilson95: wilson(passed, ids.length), bootstrap95: [pct(bootRate, 2.5), pct(bootRate, 97.5)] },
  qualityPerSec: { bootstrap95: [Number(pct(bootQS, 2.5).toFixed(3)), Number(pct(bootQS, 97.5).toFixed(3))] },
  qualityPerGB: { bootstrap95: [Number(pct(bootQG, 2.5).toFixed(2)), Number(pct(bootQG, 97.5).toFixed(2))] },
  method: "2000 item-bootstrap resamples; throughput resampled per item; seed 20261114",
};
const out = {
  schema: 1, tag, version: "crucible-code-v16", splitVersion: pin.splitVersion,
  file: entry.fileName ?? entry.file, fileSha256: modelSha,
  passed, total: V16_CODE_ITEMS.length, rate,
  outcomes, outcomeChecks, tokById, ci,
  checkPassed, checkTotal, checkRate: Number(((checkPassed / checkTotal) * 100).toFixed(1)),
  memGB, medianTokS, contextSize, forcedLoad: forceLoad, elapsedS: Number(elapsed.toFixed(1)), ms: Date.now() - t0,
  qualityPerSec: medianTokS ? Number(((rate / 100) * medianTokS).toFixed(3)) : null,
  qualityPerGB: memGB ? Number((rate / memGB).toFixed(2)) : null,
  suiteVersion: pin.suiteVersion, taskHash: pin.taskHash, testHash: pin.testHash,
  graderPin: pin.pinName, pinHash: pinHash(pin), v16TestHash: pin.v16TestHash,
};
await mkdir(path.join(ROOT, "runs", "gens"), { recursive: true });
await writeFile(path.join(ROOT, "runs", `score-v16-${tag}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
await writeFile(path.join(ROOT, "runs", "gens", `v16-${tag}.json`),
  `${JSON.stringify({ model: out.file, version: out.version, seed: 42, gens }, null, 2)}\n`, "utf8");
const summary = { ...out, scoredAt: new Date().toISOString() };
await writeFile(path.join(ROOT, "runs", `v16-${tag}.json`), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
await appendFile(path.join(ROOT, "runs", "v16_audit.jsonl"),
  `${JSON.stringify({ tag, file: out.file, fileSha256: modelSha, items: out.total,
                      rate, scoredAt: summary.scoredAt })}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ tag, passed: `${passed}/${out.total}`, rate,
  checkRate: out.checkRate, qualityPerSec: out.qualityPerSec,
  qualityPerGB: out.qualityPerGB })}\n`);
