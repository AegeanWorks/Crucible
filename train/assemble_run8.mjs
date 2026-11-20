// Assemble the run-8 combined corpus (76 verified code rows + 200 synthetic
// skill rows + 120 synthetic retention rows) from its three deterministic
// sources. The committed record names the canonical id/text sha (966b2a84...),
// so the assembler fails closed unless that projection matches: the row order
// and content are the recorded ones even though the intermediate file shape was
// never committed. Writes runs/corpus/run8.combined.json (gitignored).
// Usage: node train/assemble_run8.mjs [--check]
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const OUT = path.join(ROOT, "runs", "corpus", "run8.combined.json");
const EXPECTED_CANONICAL = "966b2a840d0eaa2a";
const sha = (data) => createHash("sha256").update(data).digest("hex");
const read = async (rel) => JSON.parse(await readFile(path.join(ROOT, "runs", "corpus", rel), "utf8"));

const argv = process.argv.slice(2);
if (argv.includes("--help") || argv.includes("-h")) {
  process.stdout.write("Usage: node train/assemble_run8.mjs [--check]\n");
  process.exit(2);
}
const unknown = argv.find((a) => a !== "--check");
if (unknown) {
  process.stderr.write(`Why: unknown flag ${unknown}. Fix: node train/assemble_run8.mjs [--check]\n`);
  process.exit(2);
}
const check = argv.includes("--check");

const teacher = await read("teacher.completions.json");
const skill = await read("skill-corpus.json");
const retention = await read("retention-corpus.json");
if (teacher.length !== 76) throw new Error(`teacher rows ${teacher.length}, expected 76`);
if (skill.length !== 200) throw new Error(`skill rows ${skill.length}, expected 200`);
if (retention.length !== 120) throw new Error(`retention rows ${retention.length}, expected 120`);

const code = teacher.map(({ id, text }) => ({ id, text }));
const rows = [...code, ...skill, ...retention];
const canonical = sha(JSON.stringify(rows.map((row) => [row.id, row.text])));
if (!canonical.startsWith(EXPECTED_CANONICAL)) {
  process.stderr.write(`Why: assembled corpus canonical sha ${canonical.slice(0, 16)} does not match the recorded ${EXPECTED_CANONICAL}.\n`);
  process.stderr.write("Fix: re-verify the three source corpora; do not train on a corpus that is not the recorded one.\n");
  process.exit(1);
}
const text = `${JSON.stringify(rows, null, 2)}\n`;
if (check) {
  // The reproducible identity is the canonical id/text projection, the same one
  // the trainer hashes; container bytes legitimately change when a source gains
  // a non-identity field (e.g. retention rows now carry their own checks).
  let current = null;
  try {
    current = JSON.parse(await readFile(OUT, "utf8"));
  } catch {}
  const currentCanonical = Array.isArray(current)
    ? sha(JSON.stringify(current.map((row) => [row.id, row.text])))
    : null;
  if (currentCanonical !== canonical) {
    process.stderr.write(`[run8:check] DRIFT: on-disk canonical ${String(currentCanonical).slice(0, 16)} != assembled ${canonical.slice(0, 16)}.\n`);
    process.exit(1);
  }
  process.stdout.write(`[run8:check] ok ${rows.length} rows canonical ${canonical.slice(0, 16)}\n`);
  process.exit(0);
}
await writeFile(OUT, text, "utf8");
process.stdout.write(`[run8] ${rows.length} rows = 76 code + 200 skill + 120 retention, canonical ${canonical.slice(0, 16)}\n`);
