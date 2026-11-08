// Freeze the teacher corpus manifest: train IDs only, verified count, and the
// hashes a checkpoint report must carry. Writes data/corpus.manifest.json
// (committed); the corpus itself stays in runs/ (gitignored).
// Usage: node train/freeze_corpus.mjs [--check]
import { createHash } from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const CORPUS = path.join(ROOT, "runs", "corpus", "teacher.completions.json");
const TEACHER = path.join(ROOT, "data", "teacher.manifest.json");
const TRAIN = path.join(ROOT, "data", "train.manifest.json");
const SEALED = path.join(ROOT, ".sealed", "holdout.ids.json");
const OUT = path.join(ROOT, "data", "corpus.manifest.json");
const sha = (data) => createHash("sha256").update(data).digest("hex");
const json = async (p) => JSON.parse(await readFile(p, "utf8"));

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node train/freeze_corpus.mjs [--check]\n");
  process.exit(2);
}
const unknown = argv.find((a) => a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node train/freeze_corpus.mjs [--check]\n`);
  process.exit(2);
}
const check = argv.includes("--check");

const corpus = await json(CORPUS);
const teacher = await json(TEACHER);
const train = await json(TRAIN);
const sealed = await json(SEALED);
const trainIds = new Set(Object.values(train.trainIds ?? {}).flat());
const holdoutIds = new Set(Object.values(sealed.holdoutIds ?? {}).flat());

if (!Array.isArray(corpus) || corpus.length === 0) {
  process.stderr.write("Why: corpus is empty or not an array.\nFix: rebuild it with train/build_corpus.mjs.\n");
  process.exit(1);
}
const ids = corpus.map((row) => row.id);
const duplicates = ids.filter((id, i) => ids.indexOf(id) !== i);
const nonTrain = ids.filter((id) => !trainIds.has(id));
const holdout = ids.filter((id) => holdoutIds.has(id));
if (duplicates.length || nonTrain.length || holdout.length) {
  process.stderr.write(`Why: corpus IDs are not a clean train-only set (dups ${duplicates.length}, non-train ${nonTrain.length}, holdout ${holdout.length}).\n`);
  process.stderr.write("Fix: rebuild the corpus from data/train.manifest.json; never train on sealed IDs.\n");
  process.exit(1);
}
const corpusSha = sha(JSON.stringify(corpus.map((row) => [row.id, row.text])));
if (corpusSha !== teacher.sha256) {
  process.stderr.write(`Why: corpus sha ${corpusSha.slice(0, 16)} does not match teacher manifest ${String(teacher.sha256).slice(0, 16)}.\n`);
  process.stderr.write("Fix: re-run train/build_corpus.mjs / train/ref_corpus.mjs, then freeze again.\n");
  process.exit(1);
}

const fileSha = async (p) => sha(await readFile(p));
const manifest = {
  schema: 1,
  teacher: teacher.teacher,
  teacherFile: teacher.teacherFile,
  task: teacher.task,
  count: corpus.length,
  sha256: corpusSha,
  ids,
  excluded: teacher.excluded ?? [],
  suiteVersion: train.suiteVersion,
  taskHash: train.taskHash,
  testHash: train.testHash,
  splitSha256: await fileSha(TRAIN),
  configSha256: sha(Buffer.concat(await Promise.all(
    ["configs/base.yaml", "configs/lora.yaml", "configs/budget.yaml"]
      .map((rel) => readFile(path.join(ROOT, rel))),
  ))),
  graderPinSha256: await fileSha(path.join(ROOT, "data", "grader.pin.json")),
};
const text = `${JSON.stringify(manifest, null, 2)}\n`;

if (check) {
  let current = "";
  try {
    current = await readFile(OUT, "utf8");
  } catch {}
  const normalize = (value) => (value ?? "").replace(/\r\n/g, "\n");
  if (normalize(current) !== text) {
    process.stderr.write("[corpus:check] DRIFT: data/corpus.manifest.json does not match the live corpus.\n");
    process.exit(1);
  }
  process.stdout.write(`[corpus:check] ok count ${manifest.count} sha ${manifest.sha256.slice(0, 16)}\n`);
  process.exit(0);
}

const tmp = `${OUT}.tmp_${process.pid}`;
await writeFile(tmp, text, "utf8");
await rename(tmp, OUT);
process.stdout.write(`[corpus] count ${manifest.count} sha ${manifest.sha256.slice(0, 16)} `
  + `excluded ${manifest.excluded.length} config ${manifest.configSha256.slice(0, 12)}\n`);
