// Resumable rebuild of the already-verified teacher corpus. The committed
// teacher manifest records which train IDs passed the suite's own checks and
// with which seed/temperature; regenerate exactly those, then let
// train/ref_corpus.mjs add the reference-solution backfills. Train IDs only.
// The rebuild record goes to runs/corpus/ (gitignored); the tracked manifest is
// never rewritten here, so a cold-start rebuild leaves the tree clean.
// Usage: node train/rebuild_corpus.mjs [--teacher <catalogId>]
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { duckRoot } from "../scripts/duck-root.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const DUCK = duckRoot();
const duck = (f) => pathToFileURL(path.join(DUCK, f)).href;
const CORPUS = path.join(ROOT, "runs", "corpus", "teacher.completions.json");
const PARTIAL = path.join(ROOT, "runs", "corpus", "teacher.partial.json");
const TEACHER = path.join(ROOT, "data", "teacher.manifest.json");
const REBUILT = path.join(ROOT, "runs", "corpus", "teacher.rebuilt.manifest.json");
const TRAIN = path.join(ROOT, "data", "train.manifest.json");
const sha = (data) => createHash("sha256").update(data).digest("hex");

const args = Object.fromEntries(process.argv.slice(2).map((a, i, l) => (
  a.startsWith("--") ? [a.slice(2), l[i + 1]?.startsWith("--") ? true : l[i + 1]] : []
)).filter((x) => x.length));
if (process.argv.includes("--help") || process.argv.includes("-h")) {
  process.stdout.write("Usage: node train/rebuild_corpus.mjs [--teacher <catalogId>]\n");
  process.exit(2);
}
const unknown = process.argv.slice(2).find((a) => a.startsWith("--") && a !== "--teacher");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}; this script rewrites run output and a typo must not pass silently.\n`);
  process.stderr.write("Fix: node train/rebuild_corpus.mjs [--teacher <catalogId>]\n");
  process.exit(2);
}
if (args.teacher === true) {
  process.stderr.write("Why: --teacher needs a value.\n");
  process.stderr.write("Fix: node train/rebuild_corpus.mjs [--teacher <catalogId>]\n");
  process.exit(2);
}
const teacherId = args.teacher ?? "qwen2.5-coder-1.5b-instruct-q4";

const old = JSON.parse(await readFile(TEACHER, "utf8"));
const train = JSON.parse(await readFile(TRAIN, "utf8"));
const trainIds = new Set(Object.values(train.trainIds ?? {}).flat());
const wanted = old.kept.filter((row) => !String(row.source ?? "").startsWith("reference:"));
if (!wanted.length) {
  process.stderr.write("Why: teacher manifest has no teacher rows to rebuild.\n");
  process.exit(1);
}
for (const row of wanted) {
  if (!trainIds.has(row.id)) throw new Error(`refusing non-train ID: ${row.id}`);
}

const { resolvePaths } = await import(duck("src/config.js"));
const { createModelRegistry } = await import(duck("src/model-registry.js"));
const { LlamaEngine } = await import(duck("src/engine.js"));
const catalog = await import(duck("src/model-catalog.js"));
const suite = await import(duck("benchmarks/suite.mjs"));
const { SYSTEM_PROMPT, evaluateResponse } = suite;
const byId = new Map(suite.PROMPTS.map((p) => [p.id, p]));

const spec = catalog.getCatalogModel(teacherId);
const registry = createModelRegistry({ modelsDir: resolvePaths({}).models });
await registry.scan();
const file = spec?.file;
const hit = registry.listPublic().find((m) => String(m.fileName ?? m.file ?? "").toLowerCase() === String(file ?? "").toLowerCase());
if (!hit) throw new Error(`teacher not installed: ${teacherId}`);
const entry = registry.findById(hit.id);

let partial = { kept: [], excluded: [] };
try {
  partial = JSON.parse(await readFile(PARTIAL, "utf8"));
} catch {}
const done = new Set(partial.kept.map((row) => row.id));
const failed = new Set(partial.excluded);
const pending = wanted.filter((row) => !done.has(row.id) && !failed.has(row.id));
// A completed partial means there is nothing to sample: skip the engine so a
// cold-start rebuild does not need model memory at all.
let engine = null;
if (pending.length) {
  engine = new LlamaEngine({ registry });
  await engine.load({ modelId: entry.id, contextSize: 4096, threads: 8, batchSize: 512 });
} else {
  process.stdout.write("[rebuild] partial covers every recorded row; no sampling needed\n");
}

const save = async () => {
  await mkdir(path.dirname(PARTIAL), { recursive: true });
  await writeFile(PARTIAL, `${JSON.stringify(partial, null, 2)}\n`, "utf8");
};

for (const row of pending) {
  const prompt = byId.get(row.id);
  const attempts = [[row.temp ?? 0, row.seed ?? 42]];
  for (const [temp, seed] of [[0, 42], [0, 7], [0, 1234], [0.4, 1], [0.4, 2], [0.7, 3], [0.7, 4]]) {
    if (!attempts.some(([t, s]) => t === temp && s === seed)) attempts.push([temp, seed]);
  }
  let admitted = null;
  for (const [temp, seed] of attempts) {
    const r = await engine.chat({
      conversationId: `rebuild-${row.id}-${temp}-${seed}`,
      messages: [{ role: "user", content: prompt.prompt }],
      systemPrompt: SYSTEM_PROMPT,
      settings: { temperature: temp, topP: temp === 0 ? 1 : 0.95, topK: 40, minP: 0.05,
                  repeatPenalty: 1, maxTokens: prompt.maxTokens, seed, contextSize: 4096,
                  threads: 8, kvCache: "f16" },
      onToken: () => {},
    });
    engine.dropSession(`rebuild-${row.id}-${temp}-${seed}`);
    const ev = await evaluateResponse(prompt, r.text);
    if (ev.passed === ev.total) {
      admitted = { id: row.id, seed, temp, source: "teacher", text: r.text,
                   checks: `${ev.passed}/${ev.total}` };
      break;
    }
  }
  if (admitted) partial.kept.push(admitted);
  else partial.excluded.push(row.id);
  await save();
  process.stdout.write(`[${partial.kept.length} kept, ${partial.excluded.length} excluded] ${row.id} `
    + `${admitted ? `seed ${admitted.seed} temp ${admitted.temp}` : "NO PASSING SEED"}\n`);
}
if (engine) await engine.dispose().catch(() => {});

await mkdir(path.dirname(CORPUS), { recursive: true });
await writeFile(CORPUS, `${JSON.stringify(partial.kept, null, 2)}\n`, "utf8");
const corpusSha = sha(JSON.stringify(partial.kept.map((k) => [k.id, k.text])));
const manifest = {
  schema: 1,
  teacher: teacherId,
  teacherFile: entry.fileName,
  task: old.task ?? "code",
  suiteVersion: train.suiteVersion,
  taskHash: train.taskHash,
  kept: partial.kept.map(({ id, seed, temp, source, checks }) => ({ id, seed, temp, source, checks })),
  excluded: partial.excluded,
  sha256: corpusSha,
};
await writeFile(REBUILT, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
process.stdout.write(`[rebuild] kept ${partial.kept.length} excluded ${partial.excluded.length} sha ${corpusSha.slice(0, 16)}\n`);
