import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PYTHON = process.env.PYTHON ?? "python";
const SCRIPT = path.join(ROOT, "scripts", "make_template_gguf.py");
const MARKER = "messages[0]['content'] + '<|im_end|>\\n'";
const FIXTURE = [
  "{%- if messages[0]['role'] == 'system' %}",
  `    {{- '<|im_start|>system\\n' + ${MARKER} }}`,
  "{%- endif %}",
  "",
].join("\n");

const run = (args) => spawnSync(PYTHON, [SCRIPT, ...args], { cwd: ROOT, encoding: "utf8" });

test("template builder inserts the instruction exactly once", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "crucible-template-"));
  try {
    const input = path.join(dir, "chat.jinja");
    const output = path.join(dir, "out.jinja");
    await writeFile(input, FIXTURE, "utf8");
    const result = run(["--template-in", input, "--template-out", output,
      "--instruction", "Always handle empty inputs."]);
    assert.equal(result.status, 0, result.stderr);
    const text = await readFile(output, "utf8");
    assert.match(text, /Always handle empty inputs\./);
    assert.equal((text.match(/Always handle empty inputs\./g) ?? []).length, 1);
    assert.ok(text.includes("+ '\\n\\nAlways handle empty inputs.' + '<|im_end|>\\n'"));
    assert.equal(text.split(MARKER).length - 1, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("template builder fails closed on drift, overwrite, and usage", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "crucible-template-"));
  try {
    const input = path.join(dir, "chat.jinja");
    const output = path.join(dir, "out.jinja");
    await writeFile(input, FIXTURE, "utf8");
    assert.equal(run(["--template-in", input, "--template-out", output,
      "--instruction", "x"]).status, 0);
    const overwrite = run(["--template-in", input, "--template-out", output,
      "--instruction", "x"]);
    assert.equal(overwrite.status, 1);
    assert.match(overwrite.stderr, /Why: output exists/);

    const bad = path.join(dir, "bad.jinja");
    await writeFile(bad, "no marker here\n", "utf8");
    const drift = run(["--template-in", bad, "--template-out", path.join(dir, "bad-out.jinja"),
      "--instruction", "x"]);
    assert.equal(drift.status, 1);
    assert.match(drift.stderr, /occurs 0 times/);

    assert.equal(run(["--help"]).status, 0);
    assert.equal(run(["--unknown-flag"]).status, 2);
    assert.equal(run([]).status, 2);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
