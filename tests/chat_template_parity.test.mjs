// Training and inference must use the same chat template, or the student learns
// a format it never sees when scored. `train/sft.py` builds prompts with the HF
// tokenizer's template; the engine renders with the GGUF's metadata template.
// They were byte-identical for every run-15 file (ADR-094) - keep it that way.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PY = process.platform === "win32" ? "python" : "python3";
const MODELS = path.join(os.homedir(), ".modelduck", "models");
const SNAPSHOT = path.join(os.homedir(), ".cache", "huggingface", "hub",
  "models--Qwen--Qwen2.5-Coder-1.5B-Instruct", "snapshots",
  "2e1fd397ee46e1388853d2af2c993145b0f1098a");

test("converted GGUFs carry the exact HF chat template used in training", (t) => {
  const candidates = ["qwen2.5-coder-1.5b-instruct-F16.gguf", "train-run15a-F16.gguf",
    "train-run16b-F16.gguf", "train-run16b-Q8_0.gguf"]
    .map((name) => path.join(MODELS, name))
    .filter((file) => existsSync(file));
  const tokenizerConfig = path.join(SNAPSHOT, "tokenizer_config.json");
  if (!candidates.length || !existsSync(tokenizerConfig)) {
    t.skip("GGUF models or the pinned HF snapshot are absent");
    return;
  }
  const script = [
    "import json, os, sys",
    "from gguf import GGUFReader",
    "out = []",
    "for f in sys.argv[1:]:",
    "    r = GGUFReader(f)",
    "    field = r.fields.get('tokenizer.chat_template')",
    "    out.append(field.contents() if field is not None else None)",
    "print(json.dumps(out))",
  ].join("\n");
  const r = spawnSync(PY, ["-c", script, ...candidates], { encoding: "utf8", timeout: 300000, windowsHide: true });
  if (r.status !== 0) {
    t.skip(`gguf reader unavailable: ${String(r.stderr).trim().split("\n").pop()}`);
    return;
  }
  const templates = JSON.parse(r.stdout);
  const hf = JSON.parse(readFileSync(tokenizerConfig, "utf8")).chat_template;
  assert.ok(hf && hf.length > 500, "the HF template must be a real template");
  for (let i = 0; i < templates.length; i += 1) {
    assert.equal(templates[i], hf,
      `${path.basename(candidates[i])} must embed the training chat template verbatim`);
  }
});
