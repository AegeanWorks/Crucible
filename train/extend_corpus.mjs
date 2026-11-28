// Extend the teacher corpus over excluded train IDs with a temperature ladder.
// Greedy retries are deterministic (identical output), so excluded IDs need
// sampling: temps [0.4, 0.7] x seeds, first all-checks pass wins (suite's own
// evaluateResponse). Appends to runs/corpus/teacher.completions.json and rewrites
// data/teacher.manifest.json (new sha). Train IDs only; holdout never listed.
// Usage: node train/extend_corpus.mjs --teacher <id> [--limit N]
import { readFile, writeFile } from "node:fs/promises";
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
for (const k of ["teacher", "limit"]) {
  if (process.argv.includes(`--${k}`) && (args[k] === undefined || args[k] === true)) {
    console.error(`Why: --${k} needs a value. Fix: node train/extend_corpus.mjs --teacher <id> --limit 5`);
    process.exit(2);
  }
}
if (args.limit === true || (args.limit !== undefined && (!Number.isFinite(Number(args.limit)) || Number(args.limit) < 1))) {
  console.error("Why: --limit must be an integer >= 1. Fix: node train/extend_corpus.mjs --teacher <id> --limit 5");
  process.exit(2);
}
const limit = args.limit ? Number(args.limit) : Infinity;
const LADDER = [[0.4, 1], [0.4, 2], [0.7, 3], [0.7, 4]];

const tman = JSON.parse(await readFile(path.join(ROOT, "data", "teacher.manifest.json"), "utf8"));
const kept = JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", "teacher.completions.json"), "utf8"));
const trainSet = new Set(Object.values(JSON.parse(await readFile(path.join(ROOT, "data", "train.manifest.json"), "utf8")).trainIds).flat());
const nonTrainExcluded = tman.excluded.filter((id) => !trainSet.has(id));
if (nonTrainExcluded.length) throw new Error(`refusing non-train excluded IDs: ${nonTrainExcluded.slice(0, 5).join(",")}`);
const ids = tman.excluded.filter((id) => trainSet.has(id)).slice(0, limit);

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

const engine = new LlamaEngine({ registry });
await engine.load({ modelId: registry.findById(hit.id).id, contextSize: 4096, threads: 8, batchSize: 512 });

let added = 0;
for (const id of ids) {
  const prompt = byId.get(id);
  let done = null;
  for (const [temp, seed] of LADDER) {
    const r = await engine.chat({
      conversationId: `extend-${id}-${temp}-${seed}`,
      messages: [{ role: "user", content: prompt.prompt }],
      systemPrompt: SYSTEM_PROMPT,
      settings: { temperature: temp, topP: 0.95, topK: 40, minP: 0.05, repeatPenalty: 1, maxTokens: prompt.maxTokens, seed, contextSize: 4096, threads: 8, kvCache: "f16" },
      onToken: () => {},
    });
    engine.dropSession(`extend-${id}-${temp}-${seed}`);
    const ev = await evaluateResponse(prompt, r.text);
    if (ev.passed === ev.total) {
      done = { id, seed, temp, text: r.text, checks: `${ev.passed}/${ev.total}` };
      break;
    }
  }
  if (done) {
    kept.push(done);
    added += 1;
  }
  process.stdout.write(`[${added} added] ${id} ${done ? `temp ${done.temp} seed ${done.seed}` : "still excluded"}\n`);
}
await engine.dispose().catch(() => {});
const out = kept;
await writeFile(path.join(ROOT, "runs", "corpus", "teacher.completions.json"), `${JSON.stringify(out, null, 2)}\n`, "utf8");
const sha = createHash("sha256").update(JSON.stringify(kept.map((k) => [k.id, k.text]))).digest("hex");
const stillExcluded = tman.excluded.filter((id) => !kept.some((k) => k.id === id));
await writeFile(path.join(ROOT, "data", "teacher.manifest.json"), `${JSON.stringify({
  ...tman, kept: kept.map(({ id, seed, temp, source, checks }) => ({ id, seed, temp: temp ?? 0, source: source ?? "teacher", checks })),
  excluded: stillExcluded, sha256: sha,
}, null, 2)}\n`, "utf8");
process.stdout.write(`[extend] added ${added} kept ${kept.length} excluded ${stillExcluded.length} sha ${sha.slice(0, 16)}\n`);
