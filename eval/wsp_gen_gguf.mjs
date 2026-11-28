// WSP GGUF generation for probe math + calibration (D2: all loop numbers via GGUF Q4).
// Usage: node eval/wsp_gen_gguf.mjs --manifest data/wsp-probe.manifest.json --out runs/wsp/probe-base.json [--limit N]
// Generates for math prompts (manifest text) and calibration duck prompts (suite text),
// greedy settings from configs/wsp.yaml, seed 42 (probe) — writes {gens:[{id,text,hit_max}]}.
// Probe IDs only by construction; this script never reads .sealed/.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;

const args = Object.fromEntries(
  process.argv.slice(2).map((a, i, l) => (a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : [])).filter((x) => x.length),
);
const manifestPath = args.manifest ?? "data/wsp-probe.manifest.json";
const outPath = args.out ?? "runs/wsp/probe-base.json";
if (process.argv.includes("--limit") && (args.limit === undefined || args.limit === true)) {
  console.error("Why: --limit needs a value. Fix: node eval/wsp_gen_gguf.mjs --limit 5");
  process.exit(2);
}
const limit = args.limit !== undefined ? Number(args.limit) : null;
if (limit !== null && (!Number.isFinite(limit) || limit < 0)) {
  console.error("Why: --limit must be a non-negative integer. Fix: node eval/wsp_gen_gguf.mjs --manifest <m> --out <o> --limit 5");
  process.exit(2);
}
const catalogId = "smollm2-135m-instruct-q4";

const manifest = JSON.parse(await readFile(path.join(ROOT, manifestPath), "utf8"));
const { resolvePaths } = await import(duck("src/config.js"));
const { createModelRegistry } = await import(duck("src/model-registry.js"));
const { LlamaEngine } = await import(duck("src/engine.js"));
const suite = await import(duck("benchmarks/suite.mjs"));
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));

const paths = resolvePaths({});
const registry = createModelRegistry({ modelsDir: paths.models });
await registry.scan();
const catalog = await import(duck("src/model-catalog.js"));
const spec = catalog.getCatalogModel(catalogId);
const wanted = new Set([spec?.file, catalogId, `${catalogId}.gguf`].filter(Boolean).map((n) => String(n).toLowerCase()));
const hit = registry.listPublic().find((m) => wanted.has(String(m.fileName ?? m.file ?? "").toLowerCase()));
const entry = hit ? registry.findById(hit.id) : null;
if (!entry) throw new Error(`model not in registry: ${catalogId}`);

const engine = new LlamaEngine({ registry });
await engine.load({ modelId: entry.id, contextSize: 2048, threads: 8, batchSize: 512 });

const jobs = [];
for (const m of manifest.math ?? []) jobs.push({ id: m.id, prompt: m.prompt });
for (const c of manifest.calibration ?? []) {
  const p = byId.get(c.duckId);
  if (p) jobs.push({ id: c.id, prompt: p.prompt, duckId: c.duckId });
}
for (const s of manifest.sanity ?? []) jobs.push({ id: s.id, prompt: s.prompt });
const slice = limit !== null ? jobs.slice(0, limit) : jobs;
const gens = [];
for (const j of slice) {
  const r = await engine.chat({
    conversationId: `wsp-probe-${j.id}`,
    messages: [{ role: "user", content: j.prompt }],
    systemPrompt: "You are a precise assistant. Follow the requested output format exactly. Do not explain unless the user asks for an explanation.",
    settings: { temperature: 0, topP: 1, topK: 40, minP: 0.05, repeatPenalty: 1, maxTokens: 256, seed: 42, contextSize: 2048, threads: 8, kvCache: "f16" },
    onToken: () => {},
  });
  engine.dropSession(`wsp-probe-${j.id}`);
  gens.push({ id: j.id, text: r.text ?? "", hit_max: (r.stats?.tokensGenerated ?? 0) >= 256 });
}
await engine.dispose().catch(() => {});
await mkdir(path.join(ROOT, "runs", "wsp"), { recursive: true });
await writeFile(path.join(ROOT, outPath), `${JSON.stringify({ model: catalogId, seed: 42, gens }, null, 2)}\n`, "utf8");
process.stdout.write(`${JSON.stringify({ n: gens.length, out: outPath })}\n`);
