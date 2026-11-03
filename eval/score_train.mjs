// Base/train scoring via the real ModelDuck engine on the frozen train split.
// Usage: node eval/score_train.mjs --model <catalogId> --rung <0|1|2> [--limit N]
// Scores the first --limit train IDs of each task's rung (default 6/task for speed),
// greedy settings, seed 42. Writes runs/score-<model>-train.json with item rate,
// median tok/s, GB, and quality/sec + quality/GB. Train IDs only by construction:
// IDs come from data/train.manifest.json, which never contains holdout.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = path.resolve(ROOT, "..", "modelduck");
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
const catalogId = args.model ?? "smollm2-135m-instruct-q4";
const limit = Number(args.limit ?? 6);
const split = args.split ?? "train";
if (split === "holdout" && process.env.HOLDOUT_APPROVER !== "human") {
  console.error("Why: holdout scoring needs a human approver. Fix: HOLDOUT_APPROVER=human node eval/score_train.mjs --split holdout ...");
  process.exit(2);
}

const manifest = JSON.parse(await readFile(path.join(ROOT, "data", "train.manifest.json"), "utf8"));
const idSource = split === "holdout"
  ? JSON.parse(await readFile(path.join(ROOT, ".sealed", "holdout.ids.json"), "utf8")).holdoutIds
  : manifest.trainIds;
const { resolvePaths } = await import(duck("src/config.js"));
const { createModelRegistry } = await import(duck("src/model-registry.js"));
const { LlamaEngine } = await import(duck("src/engine.js"));
const { SYSTEM_PROMPT, evaluateResponse, checkCount } = await import(duck("benchmarks/suite.mjs"));
const { default: PROMPTS } = await import(duck("benchmarks/suite.mjs")).catch(() => ({ default: null }));
const suite = await import(duck("benchmarks/suite.mjs"));
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));

const paths = resolvePaths({});
const registry = createModelRegistry({ modelsDir: paths.models });
await registry.scan();
const catalog = await import(duck("src/model-catalog.js"));
const spec = catalog.getCatalogModel(catalogId);
const wanted = new Set(
  [spec?.file, catalogId, `${catalogId}.gguf`].filter(Boolean).map((n) => String(n).toLowerCase()),
);
const hit = registry.listPublic().find((m) => wanted.has(String(m.fileName ?? m.file ?? "").toLowerCase()));
const entry = hit ? registry.findById(hit.id) : null;
if (!entry) {
  console.error(`Why: model not in registry: ${catalogId} (wanted ${[...wanted].join("/")}). Fix: use a catalogId from the model catalog, e.g. --model smollm2-135m-instruct-q4.`);
  process.exit(2);
}

const engine = new LlamaEngine({ registry });
const loadOnce = { modelId: entry.id, contextSize: 2048, threads: 8, batchSize: 512 };
let loadedSettings = null;
const ensure = async () => {
  try {
    loadedSettings = await engine.load(loadOnce);
  } catch (e) {
    await engine.unload().catch(() => {});
    loadedSettings = await engine.load(loadOnce);
  }
};
const t0 = Date.now();
const perTask = {};
for (const [task, ids] of Object.entries(idSource)) {
  const slice = split === "holdout" ? ids : ids.slice(0, limit);
  let passed = 0, total = 0, tok = [];
  await ensure();
  for (const id of slice) {
    const prompt = byId.get(id);
    if (!prompt) continue;
    const r = await engine.chat({
      conversationId: `crucible-${catalogId}-${id}`,
      messages: [{ role: "user", content: prompt.prompt }],
      systemPrompt: SYSTEM_PROMPT,
      settings: { temperature: 0, topP: 1, topK: 40, minP: 0.05, repeatPenalty: 1, maxTokens: prompt.maxTokens, seed: 42, contextSize: 2048, threads: 8, kvCache: "f16" },
      onToken: () => {},
    });
    engine.dropSession(`crucible-${catalogId}-${id}`);
    const ev = await evaluateResponse(prompt, r.text);
    passed += ev.passed === ev.total ? 1 : 0;
    total += 1;
    tok.push(r.stats?.tokensPerSecond ?? 0);
  }
  tok.sort((a, b) => a - b);
  perTask[task] = { passed, total, rate: total ? Number(((passed / total) * 100).toFixed(1)) : 0, medianTokS: tok.length ? tok[Math.floor(tok.length / 2)] : 0 };
}
await engine.dispose().catch(() => {});
const memGB = entry.size ? Number((entry.size / 1073741824).toFixed(2)) : null;
const overall = { passed: Object.values(perTask).reduce((s, t) => s + t.passed, 0), total: Object.values(perTask).reduce((s, t) => s + t.total, 0) };
overall.rate = overall.total ? Number(((overall.passed / overall.total) * 100).toFixed(1)) : 0;
const medTok = Object.values(perTask).map((t) => t.medianTokS).sort((a, b) => a - b)[Math.floor(Object.keys(perTask).length / 2)] ?? 0;
const out = { schema: 1, model: catalogId, split, size: entry.size ?? null, memGB, perTask, overall, medianTokS: medTok, qualityPerSec: medTok ? Number((overall.rate / medTok).toFixed(3)) : null, qualityPerGB: memGB ? Number((overall.rate / memGB).toFixed(2)) : null, ms: Date.now() - t0, trainOnly: split === "train", suiteVersion: manifest.suiteVersion, taskHash: manifest.taskHash };
await mkdir(path.join(ROOT, "runs"), { recursive: true });
await writeFile(path.join(ROOT, "runs", `score-${catalogId}-${split}.json`), `${JSON.stringify(out, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ overall: overall.rate, passed: `${overall.passed}/${overall.total}`, medianTokS: medTok, memGB, qualityPerSec: out.qualityPerSec, qualityPerGB: out.qualityPerGB })}\n`);
