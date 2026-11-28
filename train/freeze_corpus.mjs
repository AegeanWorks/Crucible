// Freeze the teacher corpus manifest: train IDs only, verified count, and the
// hashes a checkpoint report must carry. Writes data/corpus.manifest.json
// (committed); the corpus itself stays in runs/ (gitignored).
// `graderPinSha256` records the pin under which this corpus identity was first
// frozen: it is preserved when the identity is unchanged, and otherwise taken
// from the newest data/grader.pinN.json (never the legacy v1 pin by default).
// Usage: node train/freeze_corpus.mjs [--check] [--grader-pin <file>]
import { createHash } from "node:crypto";
import { readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const CORPUS = path.join(ROOT, "runs", "corpus", "teacher.completions.json");
const TEACHER = path.join(ROOT, "data", "teacher.manifest.json");
const TRAIN = path.join(ROOT, "data", "train.manifest.json");
const SEALED = path.join(ROOT, ".sealed", "holdout.ids.json");
const OUT = path.join(ROOT, "data", "corpus.manifest.json");
const LEGACY_PIN = path.join(ROOT, "data", "grader.pin.json");
const sha = (data) => createHash("sha256").update(data).digest("hex");
const json = async (p) => JSON.parse(await readFile(p, "utf8"));

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node train/freeze_corpus.mjs [--check] [--grader-pin <file>]\n");
  process.exit(2);
}
let explicitPin = null;
const rest = [];
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === "--grader-pin") {
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) {
      process.stderr.write("Why: --grader-pin needs a value.\nFix: node train/freeze_corpus.mjs [--check] [--grader-pin <file>]\n");
      process.exit(2);
    }
    explicitPin = value;
    i += 1;
    continue;
  }
  rest.push(argv[i]);
}
const unknown = rest.find((a) => a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node train/freeze_corpus.mjs [--check] [--grader-pin <file>]\n`);
  process.exit(2);
}
const check = rest.includes("--check");

async function newestPin() {
  const names = await readdir(path.join(ROOT, "data"));
  const numbered = names
    .map((name) => ({ name, n: Number((name.match(/^grader\.pin(\d+)\.json$/) ?? [])[1]) }))
    .filter((entry) => Number.isFinite(entry.n))
    .sort((left, right) => right.n - left.n);
  if (numbered.length) return path.join(ROOT, "data", numbered[0].name);
  return LEGACY_PIN;
}

// An explicit pin is validated eagerly: silently ignoring a bad one would
// record a label the operator did not choose.
let explicitPinPath = null;
if (explicitPin) {
  explicitPinPath = path.resolve(ROOT, explicitPin);
  try {
    await readFile(explicitPinPath);
  } catch {
    process.stderr.write(`Why: grader pin not found: ${explicitPin}.\nFix: pass an existing data/grader.pinN.json.\n`);
    process.exit(2);
  }
}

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
// Keep the pin that governed this corpus identity when it is unchanged; a new
// identity takes the newest pin so a later freeze cannot inherit v1's label.
let recordedPin = null;
try {
  recordedPin = await json(OUT);
} catch {}
const sameIdentity = Boolean(recordedPin)
  && recordedPin.sha256 === corpusSha
  && recordedPin.count === corpus.length
  && JSON.stringify(recordedPin.ids) === JSON.stringify(ids);
// Precedence: an explicit pin, then the pin that governed an unchanged
// identity, then the newest pin for a new identity.
const graderPinSha256 = explicitPinPath
  ? await fileSha(explicitPinPath)
  : sameIdentity && recordedPin.graderPinSha256
    ? recordedPin.graderPinSha256
    : await fileSha(await newestPin());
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
  graderPinSha256,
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
