// Teacher-completion corpus for train IDs only (ADR-004).
// For each train-split ID: ask the teacher (default Qwen2.5-Coder-1.5B, greedy,
// seeds 42/7/1234 in order) and keep the first completion passing ALL of the
// suite's own checks via evaluateResponse. IDs with no passing seed are
// recorded as excluded — never hand-written, never holdout (IDs come from
// data/train.manifest.json; any non-train ID is refused before the engine loads).
// Completions are training data: written to runs/corpus/ (gitignored); only the
// manifest (IDs, sha256, teacher, seeds) is committed to data/teacher.manifest.json.
// Usage: node train/build_corpus.mjs --teacher <catalogId> --task code [--limit N]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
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
const teacherId = args.teacher ?? "qwen2.5-coder-1.5b-instruct-q4";
const onlyTask = args.task ?? "code";
for (const k of ["teacher", "task", "limit"]) {
  if (process.argv.includes(`--${k}`) && (args[k] === undefined || args[k] === true)) {
    console.error(`Why: --${k} needs a value. Fix: node train/build_corpus.mjs --teacher <id> --task code --limit 5`);
    process.exit(2);
  }
}
if (args.limit === true || (args.limit !== undefined && (!Number.isFinite(Number(args.limit)) || Number(args.limit) < 1))) {
  console.error("Why: --limit must be an integer >= 1. Fix: node train/build_corpus.mjs --teacher <id> --task code --limit 5");
  process.exit(2);
}
const limit = args.limit ? Number(args.limit) : Infinity;
const seeds = [42, 7, 1234];

const manifest = JSON.parse(await readFile(path.join(ROOT, "data", "train.manifest.json"), "utf8"));
const trainSet = new Set(Object.values(manifest.trainIds).flat());
if (!(onlyTask in manifest.trainIds)) {
  throw new Error(`unknown task ${onlyTask} (train tasks: ${Object.keys(manifest.trainIds).join(",")})`);
}
const ids = (manifest.trainIds[onlyTask] ?? []).slice(0, limit);

const { resolvePaths } = await import(duck("src/config.js"));
const { createModelRegistry } = await import(duck("src/model-registry.js"));
const { LlamaEngine } = await import(duck("src/engine.js"));
const catalog = await import(duck("src/model-catalog.js"));
const suite = await import(duck("benchmarks/suite.mjs"));
const { SYSTEM_PROMPT, evaluateResponse } = suite;
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));

const spec = catalog.getCatalogModel(teacherId);
const wanted = new Set([spec?.file, teacherId].filter(Boolean).map((n) => String(n).toLowerCase()));
const registry = createModelRegistry({ modelsDir: resolvePaths({}).models });
await registry.scan();
const hit = registry.listPublic().find((m) => wanted.has(String(m.fileName ?? m.file ?? "").toLowerCase()));
if (!hit) throw new Error(`teacher not installed: ${teacherId}`);
const entry = registry.findById(hit.id);

const engine = new LlamaEngine({ registry });
await engine.load({ modelId: entry.id, contextSize: 4096, threads: 8, batchSize: 512 });

const kept = [];
const excluded = [];
for (const id of ids) {
  if (!trainSet.has(id)) throw new Error(`refusing non-train ID: ${id}`);
  const prompt = byId.get(id);
  let done = null;
  for (const seed of seeds) {
    const r = await engine.chat({
      conversationId: `corpus-${id}-${seed}`,
      messages: [{ role: "user", content: prompt.prompt }],
      systemPrompt: SYSTEM_PROMPT,
      settings: { temperature: 0, topP: 1, topK: 40, minP: 0.05, repeatPenalty: 1, maxTokens: prompt.maxTokens, seed, contextSize: 4096, threads: 8, kvCache: "f16" },
      onToken: () => {},
    });
    engine.dropSession(`corpus-${id}-${seed}`);
    const ev = await evaluateResponse(prompt, r.text);
    if (ev.passed === ev.total) {
      done = { id, seed, text: r.text, checks: `${ev.passed}/${ev.total}` };
      break;
    }
  }
  if (done) kept.push(done);
  else excluded.push(id);
  process.stdout.write(`[${kept.length} kept, ${excluded.length} excluded] ${id} ${done ? `seed ${done.seed}` : "NO PASSING SEED"}\n`);
}
await engine.dispose().catch(() => {});
const outDir = path.join(ROOT, "runs", "corpus");
await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "teacher.completions.json"), `${JSON.stringify(kept, null, 2)}\n`, "utf8");
const sha = createHash("sha256").update(JSON.stringify(kept.map((k) => [k.id, k.text]))).digest("hex");
const teacherManifest = {
  schema: 1, teacher: teacherId, teacherFile: entry.fileName, task: onlyTask,
  suiteVersion: manifest.suiteVersion, taskHash: manifest.taskHash,
  kept: kept.map((k) => ({ id: k.id, seed: k.seed, checks: k.checks })),
  excluded, sha256: sha,
};
await writeFile(path.join(ROOT, "data", "teacher.manifest.json"), `${JSON.stringify(teacherManifest, null, 2)}\n`, "utf8");
process.stdout.write(`[corpus] kept ${kept.length}/${ids.length} excluded ${excluded.length} sha ${sha.slice(0, 16)}\n`);
