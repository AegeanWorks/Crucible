// Materialize a ModelDuck commit as an exact LF-normalized grader tree, and
// optionally re-pin the Crucible grader files against it. Git blobs are the
// source of truth: a working-tree checkout may apply CRLF conversion, so the
// pinned bytes must be reconstructed from the object database, not copied.
// Usage: node scripts/materialize_grader.mjs --commit <sha> --out <dir>
//        [--pin data/grader.pin7.json ...] [--write]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const REPO = process.env.CRUCIBLE_MODELDUCK_REPO
  ? path.resolve(process.env.CRUCIBLE_MODELDUCK_REPO)
  : path.resolve(ROOT, "..", "modelduck");
const sha256 = (data) => createHash("sha256").update(data).digest("hex");
const lf = (bytes) => Buffer.from(bytes.toString("latin1").replace(/\r\n/g, "\n"), "latin1");

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node scripts/materialize_grader.mjs --commit <sha> --out <dir> [--pin <file> ...] [--write]\n");
  process.exit(0);
}
// Strict flags: a typo in --pin would otherwise skip the pin verification that
// the documented cold-start command relies on, while still printing a success.
const ALLOWED = new Set(["--commit", "--out", "--pin", "--write", "--force"]);
const TAKES_VALUE = new Set(["--commit", "--out", "--pin"]);
for (let i = 0; i < argv.length; i += 1) {
  const arg = argv[i];
  if (!arg.startsWith("--")) continue;
  if (!ALLOWED.has(arg)) {
    process.stderr.write(`Why: unknown flag ${arg}; a typo would silently skip verification and still materialize.\n`);
    process.stderr.write("Fix: node scripts/materialize_grader.mjs --commit <sha> --out <dir> [--pin <file> ...] [--write]\n");
    process.exit(2);
  }
  if (TAKES_VALUE.has(arg)) {
    const next = argv[i + 1];
    if (!next || next.startsWith("--")) {
      process.stderr.write(`Why: ${arg} needs a value. Fix: pass ${arg} <value>.\n`);
      process.exit(2);
    }
    i += 1;
  }
}
const value = (flag) => {
  const i = argv.indexOf(flag);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[i + 1] : null;
};
const commitArg = value("--commit");
const outArg = value("--out");
const pinPaths = argv.flatMap((a, i) => (a === "--pin" && argv[i + 1] ? [argv[i + 1]] : []));
const write = argv.includes("--write");
if (!commitArg || !outArg) {
  process.stderr.write("Why: --commit and --out are required. Fix: node scripts/materialize_grader.mjs --commit <sha> --out <dir>\n");
  process.exit(2);
}
const commit = execFileSync("git", ["-C", REPO, "rev-parse", "--verify", `${commitArg}^{commit}`], { encoding: "utf8" }).trim();
const out = path.resolve(ROOT, outArg);
if (existsSync(out) && readdirSync(out).length && !argv.includes("--force")) {
  process.stderr.write("Why: output directory is not empty. Fix: choose a fresh --out or pass --force.\n");
  process.exit(1);
}

const tree = execFileSync("git", ["-C", REPO, "ls-tree", "-r", "-z", "--full-tree", commit], { maxBuffer: 64 * 1024 * 1024 });
const entries = [];
for (const record of tree.toString("utf8").split("\0")) {
  if (!record) continue;
  const tab = record.indexOf("\t");
  const [mode, type, object] = record.slice(0, tab).split(" ");
  if (type !== "blob") continue;
  entries.push({ mode, object, file: record.slice(tab + 1) });
}
const batch = execFileSync("git", ["-C", REPO, "cat-file", "--batch"], {
  input: `${entries.map((e) => e.object).join("\n")}\n`,
  maxBuffer: 256 * 1024 * 1024,
});
const blobs = new Map();
let at = 0;
for (const entry of entries) {
  const nl = batch.indexOf(10, at);
  if (nl < 0) throw new Error(`materialize: truncated cat-file output at ${entry.file}`);
  const header = batch.toString("utf8", at, nl).split(" ");
  if (header[1] !== "blob") throw new Error(`materialize: ${entry.file} is not a blob`);
  const size = Number(header[2]);
  const start = nl + 1;
  blobs.set(entry.file, batch.subarray(start, start + size));
  at = start + size + 1;
}

for (const [file, bytes] of blobs) {
  const target = path.join(out, file);
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, bytes);
}
process.stdout.write(`[materialize] ${blobs.size} files from ${commit.slice(0, 9)} -> ${out}\n`);

if (!pinPaths.length) process.exit(0);
for (const pinPath of pinPaths) {
  const absolute = path.resolve(ROOT, pinPath);
  const pin = JSON.parse(readFileSync(absolute, "utf8"));
  const files = {};
  for (const file of Object.keys(pin.files ?? {})) {
    const bytes = blobs.get(file);
    if (!bytes) {
      process.stderr.write(`Why: ${pinPath} pins ${file}, which is not a blob at ${commit.slice(0, 9)}.\n`);
      process.exit(1);
    }
    files[file] = sha256(lf(bytes));
  }
  const next = {
    ...pin,
    files,
    lineEndings: "lf",
    graderCommit: commit,
    reason: pin.graderCommit === commit ? pin.reason : `${pin.reason}; canonical LF re-pin at ${commit.slice(0, 9)}`,
  };
  const changed = Object.entries(files).filter(([file, hash]) => pin.files?.[file] !== hash).length;
  process.stdout.write(`[pin] ${pinPath}: ${changed} hash(es) updated, commit ${commit.slice(0, 9)}\n`);
  if (write) {
    if (process.env.CRUCIBLE_ALLOW_REPIN !== "human") {
      process.stderr.write("Why: writing a pin rewrites the exam identity. Fix: CRUCIBLE_ALLOW_REPIN=human.\n");
      process.exit(1);
    }
    writeFileSync(absolute, `${JSON.stringify(next, null, 2)}\n`);
  }
}
if (!write) process.stdout.write("[pin] dry run; pass --write with CRUCIBLE_ALLOW_REPIN=human to record\n");
