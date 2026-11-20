// A published figure that no longer matches its artifact is a claim error. The
// release card quotes the run-15 scores, so those quotations are checked here.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("every claim in the release card matches a saved artifact", (t) => {
  const needed = [
    "runs/score-v15-base-f16.json",
    "runs/score-v15-base-q8.json",
    "publish/qwen2.5-coder-1.5b-instruct-Q8_0/README.md",
    "publish/qwen2.5-coder-1.5b-instruct-Q8_0/MANIFEST.txt",
  ];
  if (!needed.every((rel) => existsSync(path.join(ROOT, rel)))) {
    t.skip("release bundle or run-15 scores are absent (gitignored run output)");
    return;
  }
  const r = spawnSync(process.execPath, ["scripts/verify_release.mjs"], {
    cwd: ROOT, encoding: "utf8", timeout: 120000, windowsHide: true,
  });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /every published claim matches a saved artifact/);
});
