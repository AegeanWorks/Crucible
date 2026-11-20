// The test suite is ESM (`"type": "module"`), so `require()` is undefined and a
// stray call fails at runtime inside a test rather than at import time. That
// mistake was made three times while writing tests in this project, each caught
// only by running the suite. This scans for it statically instead.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Strip strings and comments so prose mentioning require() is not flagged. */
function stripLiterals(source) {
  let out = "";
  let i = 0;
  while (i < source.length) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 2;
      continue;
    }
    if (ch === "`" || ch === "'" || ch === '"') {
      const quote = ch;
      i += 1;
      while (i < source.length) {
        if (source[i] === "\\") { i += 2; continue; }
        if (source[i] === quote) { i += 1; break; }
        i += 1;
      }
      out += '""';
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

test("no ESM module calls require()", () => {
  const offenders = [];
  for (const dir of ["tests", "eval", "scripts", "train", "analysts"]) {
    let names;
    try {
      names = readdirSync(path.join(ROOT, dir));
    } catch {
      continue;
    }
    for (const name of names.filter((entry) => entry.endsWith(".mjs"))) {
      const source = stripLiterals(readFileSync(path.join(ROOT, dir, name), "utf8"));
      if (/(^|[^.\w])require\s*\(/.test(source)) offenders.push(`${dir}/${name}`);
    }
  }
  assert.deepEqual(offenders, [],
    "these files are ESM; use `import` instead of require()");
});
