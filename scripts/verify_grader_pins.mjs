// Verify canonical grader pins against the exact git commit they name. This is
// the release gate for pin reconstructibility: it hashes blobs from the object
// database after LF normalization, so a CRLF checkout cannot mask drift.
// Usage: node scripts/verify_grader_pins.mjs [--pin data/grader.pin7.json ...]
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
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
  process.stdout.write("Usage: node scripts/verify_grader_pins.mjs [--pin data/grader.pin7.json ...]\n");
  process.exit(0);
}
const pinPaths = [];
for (let i = 0; i < argv.length; i += 1) {
  if (argv[i] === "--pin") {
    const value = argv[i + 1];
    if (!value || value.startsWith("--")) {
      process.stderr.write("Why: --pin needs a path. Fix: node scripts/verify_grader_pins.mjs --pin data/grader.pin7.json\n");
      process.exit(2);
    }
    pinPaths.push(value);
    i += 1;
  } else {
    process.stderr.write(`Why: unknown flag ${argv[i]}. Fix: node scripts/verify_grader_pins.mjs --help\n`);
    process.exit(2);
  }
}
const selected = pinPaths.length ? pinPaths : ["data/grader.pin7.json", "data/grader.pin8.json"];
let sharedCommit = null;
let sharedFiles = null;
for (const pinPath of selected) {
  const pin = JSON.parse(await readFile(path.resolve(ROOT, pinPath), "utf8"));
  if (pin.schema !== 1) throw new Error(`${pinPath}: unsupported schema`);
  if (pin.lineEndings !== "lf") throw new Error(`${pinPath}: must declare lineEndings "lf"`);
  if (!/^[0-9a-f]{40}$/.test(pin.graderCommit ?? "")) throw new Error(`${pinPath}: missing graderCommit`);
  if (sharedCommit && sharedCommit !== pin.graderCommit) {
    throw new Error(`${pinPath}: graderCommit differs from the other pins`);
  }
  sharedCommit = pin.graderCommit;
  const files = {};
  for (const [file, expected] of Object.entries(pin.files ?? {})) {
    const bytes = execFileSync("git", ["-C", REPO, "cat-file", "blob", `${pin.graderCommit}:${file}`],
      { maxBuffer: 64 * 1024 * 1024 });
    const actual = sha256(lf(bytes));
    if (actual !== expected) throw new Error(`${pinPath}: drift in ${file}`);
    files[file] = expected;
  }
  if (!Object.keys(files).length) throw new Error(`${pinPath}: no files listed`);
  const canonical = Object.keys(files).sort().map((file) => [file, files[file]]);
  if (sharedFiles && JSON.stringify(canonical) !== JSON.stringify(sharedFiles)) {
    throw new Error(`${pinPath}: file map differs from the other pins`);
  }
  sharedFiles = canonical;
  process.stdout.write(`[pins] ${pinPath}: ${Object.keys(files).length} files ok at ${pin.graderCommit.slice(0, 9)}\n`);
}
