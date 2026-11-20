// Score the frozen v5 fresh-code holdout with ModelDuck's engine and the
// pinned grader. One human-gated pass per tag; per-item outcomes and texts are
// preserved. No new decode is performed by the verifier.
// Usage: node eval/score_v5.mjs --file <name.gguf> --tag <tag> [--context 4096]
import { createHash } from "node:crypto";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";
import { verifyPin, pinHash } from "./grader_pin.mjs";
import { V5_CODE_ITEMS } from "./v5-code-items.mjs";
import { medianSorted } from "./stats.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const sha = (data) => createHash("sha256").update(data).digest("hex");

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  process.stdout.write("Usage: node eval/score_v5.mjs --file <name.gguf> --tag <tag> [--context 4096]\n");
  process.exit(0);
}
const file = args.file;
const tag = args.tag;
const contextSize = Number(args.context ?? 4096);
if (!file || file === true || !tag || tag === true) {
  console.error("Why: --file and --tag are required. Fix: node eval/score_v5.mjs --file <name.gguf> --tag <tag>");
  process.exit(2);
}
if (process.env.HOLDOUT_APPROVER !== "human") {
  console.error("Why: v5 holdout scoring needs a human approver. Fix: HOLDOUT_APPROVER=human ...");
  process.exit(2);
}
for (const p of [`runs/v5-${tag}.json`, `runs/score-v5-${tag}.json`]) {
  try {
    await readFile(path.join(ROOT, p));
    console.error(`Why: v5 holdout already scored for ${tag} (${p}); repeats invalidate the run.`);
    process.exit(1);
  } catch {}
}
try {
  const audit = await readFile(path.join(ROOT, "runs", "v5_audit.jsonl"), "utf8");
  if (audit.split(/\r?\n/).some((line) => {
    try { return JSON.parse(line).tag === tag; } catch { return false; }
  })) {
    console.error(`Why: v5 audit already records ${tag}; repeats invalidate the run.`);
    process.exit(1);
  }
} catch {}

const pin = JSON.parse(await readFile(path.join(ROOT, "data", "grader.pin5.json"), "utf8"));
await verifyPin(pin, DUCK);
const manifestText = await readFile(path.join(ROOT, "data", "v5-code.manifest.json"), "utf8");
if (sha(manifestText) !== pin.v5CodeManifestSha256) {
  console.error("Why: v5 manifest drifted from pin4. Fix: do not score; re-freeze only with a recorded reason.");
  process.exit(1);
}
const normalized = V5_CODE_ITEMS.map(({ ref, ...rest }) => rest);
if (sha(JSON.stringify(normalized)) !== pin.itemsHash) {
  console.error("Why: live v5 items drifted from pin4. Fix: do not score; do not edit the exam.");
  process.exit(1);
}
if (sha(JSON.stringify(normalized)) !== pin.v5TestHash) {
  console.error("Why: v5 test hash mismatch.");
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
const engine = new LlamaEngine({ registry });
const t0 = Date.now();
const outcomes = {};
const outcomeChecks = {};
const gens = [];
const allTok = [];
let passed = 0, checkPassed = 0, checkTotal = 0;
try {
  await engine.load({ modelId: entry.id, contextSize, threads: 8, batchSize: 512 });
  for (const item of V5_CODE_ITEMS) {
    const r = await engine.chat({
      conversationId: `crucible-v5-${entry.id}-${item.id}`,
      messages: [{ role: "user", content: item.prompt }],
      systemPrompt: SYSTEM_PROMPT,
      settings: { temperature: 0, topP: 1, topK: 40, minP: 0.05, repeatPenalty: 1,
                  maxTokens: item.maxTokens, seed: 42, contextSize, threads: 8, kvCache: "f16" },
      onToken: () => {},
    });
    engine.dropSession(`crucible-v5-${entry.id}-${item.id}`);
    const ev = await evaluateResponse(item, r.text);
    outcomes[item.id] = ev.passed === ev.total;
    outcomeChecks[item.id] = `${ev.passed}/${ev.total}`;
    gens.push({ id: item.id, text: r.text, passed: ev.passed, total: ev.total });
    allTok.push(r.stats?.tokensPerSecond ?? 0);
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
const rate = Number(((passed / V5_CODE_ITEMS.length) * 100).toFixed(1));
const out = {
  schema: 1, tag, version: "crucible-code-v5", splitVersion: pin.splitVersion,
  file: entry.fileName ?? entry.file, fileSha256: modelSha,
  passed, total: V5_CODE_ITEMS.length, rate,
  outcomes, outcomeChecks,
  checkPassed, checkTotal, checkRate: Number(((checkPassed / checkTotal) * 100).toFixed(1)),
  memGB, medianTokS, contextSize, elapsedS: Number(elapsed.toFixed(1)), ms: Date.now() - t0,
  qualityPerSec: medianTokS ? Number(((rate / 100) * medianTokS).toFixed(3)) : null,
  qualityPerGB: memGB ? Number((rate / memGB).toFixed(2)) : null,
  suiteVersion: pin.suiteVersion, taskHash: pin.taskHash, testHash: pin.testHash,
  graderPin: pin.pinName, pinHash: pinHash(pin), v5TestHash: pin.v5TestHash,
};
await mkdir(path.join(ROOT, "runs", "gens"), { recursive: true });
await writeFile(path.join(ROOT, "runs", `score-v5-${tag}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
await writeFile(path.join(ROOT, "runs", "gens", `v5-${tag}.json`),
  `${JSON.stringify({ model: out.file, version: out.version, seed: 42, gens }, null, 2)}\n`, "utf8");
const summary = { ...out, scoredAt: new Date().toISOString() };
await writeFile(path.join(ROOT, "runs", `v5-${tag}.json`), `${JSON.stringify(summary, null, 2)}\n`, "utf8");
await appendFile(path.join(ROOT, "runs", "v5_audit.jsonl"),
  `${JSON.stringify({ tag, file: out.file, fileSha256: modelSha, items: out.total,
                      rate, scoredAt: summary.scoredAt })}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ tag, passed: `${passed}/${out.total}`, rate,
  checkRate: out.checkRate, qualityPerSec: out.qualityPerSec,
  qualityPerGB: out.qualityPerGB })}\n`);
