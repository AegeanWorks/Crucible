// Explicit test-file runner: Node's directory discovery is unreliable on this
// host, and npm/cmd does not expand globs. Enumerate the tests and pass files.
import { readdir, stat } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(ROOT, "tests");
const names = (await readdir(dir)).filter((name) => name.endsWith(".test.mjs")).sort();
const files = [];
for (const name of names) {
  const info = await stat(path.join(dir, name));
  if (info.isFile()) files.push(path.join("tests", name));
}
if (!files.length) {
  console.error("Why: no tests/*.test.mjs files found.");
  process.exit(1);
}
const result = spawnSync(process.execPath, ["--test", ...files], { cwd: ROOT, stdio: "inherit" });
process.exit(result.status ?? 1);
