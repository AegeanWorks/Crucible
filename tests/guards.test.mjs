import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const py = (args, opts = {}) => spawnSync("python", args, { cwd: ROOT, encoding: "utf8", ...opts });
const node = (args, opts = {}) => spawnSync("node", args, { cwd: ROOT, encoding: "utf8", ...opts });

test("freeze_split has no dead taskHoldout import", async () => {
  const src = await readFile(path.join(ROOT, "scripts", "freeze_split.mjs"), "utf8");
  assert.ok(!src.includes("taskHoldout"), "taskHoldout must not be imported");
});

test("freeze_split overlap audit is global across source groups (IDEA-1563)", async () => {
  const src = await readFile(path.join(ROOT, "scripts", "freeze_split.mjs"), "utf8");
  assert.ok(src.includes("trainOwners") && src.includes("holdOwners"), "global owner maps present");
  assert.ok(src.includes("DUP-TRAIN"), "within-train duplicate check present");
  assert.ok(!src.includes("trainIds[task].filter((id) => (holdoutIds[task]"), "per-task-only audit removed");
});

test("freeze_split CLI contract: help/unknown/dry-run/check fail closed without writes", async () => {
  const { createHash } = await import("node:crypto");
  const shaFile = async (p) => createHash("sha256").update(await readFile(path.join(ROOT, p), "utf8")).digest("hex");
  const before = [await shaFile("data/train.manifest.json"), await shaFile(".sealed/holdout.ids.json")];
  const help = node(["scripts/freeze_split.mjs", "--help"]);
  assert.equal(help.status, 2, help.stdout + help.stderr);
  assert.match(help.stdout + help.stderr, /Usage:/);
  const bogus = node(["scripts/freeze_split.mjs", "--bogus-flag"]);
  assert.equal(bogus.status, 2, bogus.stdout + bogus.stderr);
  assert.match(bogus.stderr + bogus.stdout, /Why:/);
  const dry = node(["scripts/freeze_split.mjs", "--dry-run"]);
  assert.equal(dry.status, 0, dry.stdout + dry.stderr);
  assert.match(dry.stdout, /dry-run/);
  const check = node(["scripts/freeze_split.mjs", "--check"]);
  assert.equal(check.status, 0, check.stdout + check.stderr);
  const after = [await shaFile("data/train.manifest.json"), await shaFile(".sealed/holdout.ids.json")];
  assert.deepEqual(after, before, "help/unknown/dry-run/check must not rewrite the seal");
});

test("freeze_split_v2 CLI contract: help/unknown/dry-run/check fail closed without writes", async () => {
  const { createHash } = await import("node:crypto");
  const shaFile = async (p) => createHash("sha256").update(await readFile(path.join(ROOT, p), "utf8")).digest("hex");
  const before = [await shaFile("data/train2.manifest.json"), await shaFile(".sealed/holdout2.ids.json")];
  const help = node(["scripts/freeze_split_v2.mjs", "--help"]);
  assert.equal(help.status, 2, help.stdout + help.stderr);
  const bogus = node(["scripts/freeze_split_v2.mjs", "--bogus-flag"]);
  assert.equal(bogus.status, 2, bogus.stdout + bogus.stderr);
  const dry = node(["scripts/freeze_split_v2.mjs", "--dry-run"]);
  assert.equal(dry.status, 0, dry.stdout + dry.stderr);
  assert.match(dry.stdout, /dry-run/);
  const check = node(["scripts/freeze_split_v2.mjs", "--check"]);
  assert.equal(check.status, 0, check.stdout + check.stderr);
  const after = [await shaFile("data/train2.manifest.json"), await shaFile(".sealed/holdout2.ids.json")];
  assert.deepEqual(after, before, "help/unknown/dry-run/check must not rewrite the v2 seal");
});

test("payload_audit accepts --since=N and rejects negative/missing", () => {
  const eq = py(["analysts/payload_audit.py", "--since=0"]);
  assert.equal(eq.status, 0, eq.stderr + eq.stdout);
  const neg = py(["analysts/payload_audit.py", "--since", "-5"]);
  assert.equal(neg.status, 2, neg.stdout + neg.stderr);
  assert.match(neg.stdout + neg.stderr, /Why:/);
  const miss = py(["analysts/payload_audit.py", "--since"]);
  assert.equal(miss.status, 2);
});

test("probe rejects non-numeric and out-of-range accuracies", () => {
  const bad = py(["analysts/probe.py", "abc", "def"]);
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
  assert.match(bad.stdout + bad.stderr, /Why:/);
  const oor = py(["analysts/probe.py", "2.5", "-1"]);
  assert.equal(oor.status, 2);
  const ok = py(["analysts/probe.py", "0.8", "0.85"]);
  assert.equal(ok.status, 0);
  assert.match(ok.stdout, /"delta": 0.05/);
});

test("janitor check passes on the pinned baseline (IDEA-1575)", () => {
  const r = node(["scripts/janitor.mjs", "--check"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /\[janitor\] ok/);
});

test("janitor fails closed on unknown flags and missing baseline", () => {
  const bogus = node(["scripts/janitor.mjs", "--bogus-flag"]);
  assert.equal(bogus.status, 2, bogus.stdout + bogus.stderr);
  const miss = node(["scripts/janitor.mjs", "--check", "--baseline", "data/no-such-baseline.json"]);
  assert.equal(miss.status, 1, miss.stdout + miss.stderr);
  assert.match(miss.stdout + miss.stderr, /Why:/);
});

test("janitor detects gram regression on fixtures", async () => {
  const fs = await import("node:fs/promises");
  const os = await import("node:os");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "crucible-janitor-"));
  try {
    const words = Array.from({ length: 20 }, (_, i) => `w${i}`).join(" ");
    const prompts = { t1: `alpha train row ${words}`, h1: `alpha other row ${words}` };
    await fs.writeFile(path.join(dir, "prompts.json"), JSON.stringify(prompts), "utf8");
    await fs.writeFile(path.join(dir, "train.json"), JSON.stringify({ trainIds: { g: ["t1"] } }), "utf8");
    await fs.writeFile(path.join(dir, "hold.json"), JSON.stringify({ holdoutIds: { g: ["h1"] } }), "utf8");
    const base = path.join(dir, "baseline.json");
    await fs.writeFile(base, JSON.stringify({ schema: 1, n: 13, shared: { t1: 0 } }), "utf8");
    const args = ["scripts/janitor.mjs", "--check", "--baseline", base, "--prompts-json", path.join(dir, "prompts.json"), "--train-ids-json", path.join(dir, "train.json"), "--holdout-ids-json", path.join(dir, "hold.json")];
    const bad = node(args);
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stderr + bad.stdout, /REGRESS/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("janitor refuses a pinned embedding baseline without embeddings input", async () => {
  const fs = await import("node:fs/promises");
  const os = await import("node:os");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "crucible-embed-ratchet-"));
  try {
    await fs.writeFile(path.join(dir, "prompts.json"), JSON.stringify({ t1: "alpha train row", h1: "beta holdout row" }), "utf8");
    await fs.writeFile(path.join(dir, "train.json"), JSON.stringify({ trainIds: { g: ["t1"] } }), "utf8");
    await fs.writeFile(path.join(dir, "hold.json"), JSON.stringify({ holdoutIds: { g: ["h1"] } }), "utf8");
    const base = path.join(dir, "baseline.json");
    await fs.writeFile(base, JSON.stringify({ schema: 1, n: 13, shared: {}, embedHits: { t1: 0.5 } }), "utf8");
    const r = node(["scripts/janitor.mjs", "--check", "--baseline", base,
      "--prompts-json", path.join(dir, "prompts.json"),
      "--train-ids-json", path.join(dir, "train.json"),
      "--holdout-ids-json", path.join(dir, "hold.json")]);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr + r.stdout, /--embeddings-json/);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("wsp4 holdout generator refuses without WSP4_APPROVER", () => {
  const env = { ...process.env };
  delete env.WSP4_APPROVER;
  const r = py(["eval/wsp4_gen_holdout_hf.py", "--model", "none", "--tag", "t"], { env, timeout: 120000 });
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr + r.stdout, /WSP4_APPROVER/);
});

test("wsp units gate down_proj rows and the editor can apply rows", async () => {
  const patch = await readFile(path.join(ROOT, "analysts", "wsp_patch.py"), "utf8");
  assert.ok(patch.includes("W[zc, :] = 0.0"), "causal gate must ablate down_proj rows (residual units)");
  assert.ok(!patch.includes('t["unit"] % 1536'), "residual unit must not be reused as a down_proj column");
  assert.ok(patch.includes('"axis": "row"'), "patch report must name the row axis");
  const edit = await readFile(path.join(ROOT, "eval", "wsp_edit.py"), "utf8");
  assert.ok(edit.includes('"--axis"'), "editor must expose an explicit axis");
  assert.ok(edit.includes("slice(cols), slice(None)"), "editor must support row edits");
});

test("gauge rescale audit detects rank flips and validates inputs (IDEA-1391/1364)", () => {
  const flip = py(["-c", "import sys; sys.path.insert(0, 'analysts'); from gauge import rescale_audit; import json; print(json.dumps(rescale_audit({'a': 1.0, 'b': 0.9}, 'b', 2.0)))"]);
  assert.equal(flip.status, 0, flip.stdout + flip.stderr);
  assert.match(flip.stdout, /"max_move": 1/);
  const stable = py(["-c", "import sys; sys.path.insert(0, 'analysts'); from gauge import rescale_audit; import json; print(json.dumps(rescale_audit({'a': 1.0, 'b': 0.1}, 'b', 2.0)))"]);
  assert.equal(stable.status, 0, stable.stdout + stable.stderr);
  assert.match(stable.stdout, /"max_move": 0/);
  const help = py(["analysts/gauge.py", "--help"]);
  assert.equal(help.status, 2, help.stdout + help.stderr);
  const badTarget = py(["analysts/gauge.py", "analysts/../tests/guards.test.mjs", "--target", "nope"]);
  assert.equal(badTarget.status, 2, badTarget.stdout + badTarget.stderr);
});

test("probe cloze and conditioning audits separate skill from memory (IDEA-1489/1465)", () => {
  const usable = py(["analysts/probe.py", "0.9", "0.5", "0.3", "--cloze"]);
  assert.equal(usable.status, 0, usable.stdout + usable.stderr);
  assert.match(usable.stdout, /"verdict": "usable"/);
  const dep = py(["analysts/probe.py", "0.9", "0.32", "0.3", "--cloze"]);
  assert.equal(dep.status, 0, dep.stdout + dep.stderr);
  assert.match(dep.stdout, /"verdict": "retrieval-dependent"/);
  const sens = py(["analysts/probe.py", "0.8", "0.6", "--condition"]);
  assert.equal(sens.status, 0, sens.stdout + sens.stderr);
  assert.match(sens.stdout, /"verdict": "use-sensitive"/);
  const stable = py(["analysts/probe.py", "0.8", "0.78", "--condition"]);
  assert.equal(stable.status, 0, stable.stdout + stable.stderr);
  assert.match(stable.stdout, /"verdict": "encoding-stable"/);
  const bad = py(["analysts/probe.py", "0.9", "0.5", "--cloze"]);
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
  assert.match(bad.stdout + bad.stderr, /Why:/);
});

test("probe swap audit separates memorized from learned attributes (IDEA-1413)", () => {
  const mem = py(["analysts/probe.py", "0.8", "0.6", "--swap"]);
  assert.equal(mem.status, 0, mem.stdout + mem.stderr);
  assert.match(mem.stdout, /"verdict": "memorized"/);
  const learned = py(["analysts/probe.py", "0.8", "0.78", "--swap"]);
  assert.equal(learned.status, 0, learned.stdout + learned.stderr);
  assert.match(learned.stdout, /"verdict": "learned"/);
  const bad = py(["analysts/probe.py", "0.8", "--swap"]);
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
  assert.match(bad.stdout + bad.stderr, /Why:/);
});

test("reviewer framing probe gates reviewer admission (IDEA-1348)", () => {
  const stable = py(["-c", "import sys; sys.path.insert(0, 'analysts'); from reviewer_framing import framing_stability; import json; print(json.dumps(framing_stability({'a': True}, {'a': True})))"]);
  assert.equal(stable.status, 0, stable.stdout + stable.stderr);
  assert.match(stable.stdout, /"verdict": "stable"/);
  const sens = py(["-c", "import sys; sys.path.insert(0, 'analysts'); from reviewer_framing import framing_stability; import json; print(json.dumps(framing_stability({'a': True}, {'a': False})))"]);
  assert.equal(sens.status, 0, sens.stdout + sens.stderr);
  assert.match(sens.stdout, /"framing-sensitive"/);
  const help = py(["analysts/reviewer_framing.py", "--help"]);
  assert.equal(help.status, 2, help.stdout + help.stderr);
});

test("eval_gens rubric and blind audit stay text-free (IDEA-1481)", async () => {
  const fs = await import("node:fs/promises");
  const tag = `zz-tmp-${process.pid}`;
  const dir = path.join(ROOT, "runs", "gens");
  await fs.mkdir(dir, { recursive: true });
  const text = "function add(x) { return x + 1; }";
  await fs.writeFile(path.join(dir, `${tag}.json`), JSON.stringify({ model: "zz", split: "train", seed: 1, gens: [{ id: "javascript", text }] }), "utf8");
  try {
    const r = node(["eval/eval_gens.mjs", "--tag", tag, "--blind-audit"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const score = JSON.parse(await readFile(path.join(dir, `${tag}.score.json`), "utf8"));
    assert.ok(score.rubric && score.rubric.regex, "rubric carries per-check-type rates");
    const blindRaw = await readFile(path.join(dir, `${tag}.blind.json`), "utf8");
    assert.ok(!blindRaw.includes("takes two numbers"), "blind file carries no prompt text");
    const blind = JSON.parse(blindRaw);
    assert.equal(blind.items[0].verdict, score.passed === 1 ? "pass" : "fail");
  } finally {
    await fs.rm(path.join(dir, `${tag}.json`), { force: true });
    await fs.rm(path.join(dir, `${tag}.score.json`), { force: true });
    await fs.rm(path.join(dir, `${tag}.blind.json`), { force: true });
  }
});

test("sft exposes tuning-chain flags with stable defaults (IDEA-1417/1593/1633/1634)", () => {
  const r = py(["train/sft.py", "--help"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  for (const f of ["--lr", "--wd", "--lr-mult", "--init", "--dtype"]) assert.match(r.stdout, new RegExp(f));
  const groups = py(["-c", "import sys; sys.path.insert(0, 'train'); import torch; from sft import build_param_groups, parse_lr_mults; m = torch.nn.Sequential(torch.nn.Linear(4, 4)); g = build_param_groups(m, 2e-4, 0.01, parse_lr_mults('0:0.5')); assert len(g) == 2 and abs(g[0]['lr'] - 1e-4) < 1e-12, g; g1 = build_param_groups(m, 2e-4, 0.01, {}); assert len(g1) == 1 and g1[0]['lr'] == 2e-4, g1; print('ok')"]);
  assert.equal(groups.status, 0, groups.stdout + groups.stderr);
  const nora = py(["-c", "import sys; sys.path.insert(0, 'train'); import torch; from sft import apply_nora_init; mod = torch.nn.Module(); mod.add_module('lora_A', torch.nn.Linear(4, 4)); mod.add_module('lora_B', torch.nn.Linear(4, 4)); r = apply_nora_init(mod); n = mod.lora_A.weight.data.norm(p=2, dim=0); assert all(abs(float(x) - 1.0) < 1e-5 for x in n), n; assert not mod.lora_B.weight.requires_grad; print('ok')"]);
  assert.equal(nora.status, 0, nora.stdout + nora.stderr);
});

test("tuning gap guard and prefix gate report verdicts on fixtures (IDEA-1417/1579)", async () => {
  const fs = await import("node:fs/promises");
  const os = await import("node:os");
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "crucible-m5-"));
  try {
    await fs.writeFile(path.join(dir, "base.json"), JSON.stringify({ last_loss: 2.0, optim: { lr: 2e-4, wd: 0.01 } }), "utf8");
    await fs.writeFile(path.join(dir, "cand.json"), JSON.stringify({ last_loss: 1.5, optim: { lr: 1e-4, wd: 0.01 } }), "utf8");
    const gap = py(["analysts/tuning_gap.py", "--baseline", path.join(dir, "base.json"), "--candidate", path.join(dir, "cand.json"), "--margin", "0.1"]);
    assert.equal(gap.status, 0, gap.stdout + gap.stderr);
    assert.match(gap.stdout, /"verdict": "gap-survives"/);
    await fs.writeFile(path.join(dir, "items.json"), JSON.stringify(["function f() { return 1; }", "function broken( { ..."]), "utf8");
    const gate = py(["analysts/prefix_gate.py", path.join(dir, "items.json")]);
    assert.equal(gate.status, 0, gate.stdout + gate.stderr);
    assert.match(gate.stdout, /"verdict": "lora-needed"/);
    const help = py(["analysts/prefix_gate.py", "--help"]);
    assert.equal(help.status, 2, help.stdout + help.stderr);
  } finally {
    await fs.rm(dir, { recursive: true, force: true });
  }
});

test("lora yaml declares the depth-fraction precision ladder (IDEA-1634)", async () => {
  const src = await readFile(path.join(ROOT, "configs", "lora.yaml"), "utf8");
  assert.ok(src.includes("ladder:"), "ladder schedule declared");
  assert.ok(src.includes("depth_fraction"), "depth-fraction policy present");
});

test("diff and ablate fail closed on --help and missing files", () => {
  const h = py(["analysts/diff.py", "--help"]);
  assert.equal(h.status, 2, h.stdout + h.stderr);
  const m = py(["analysts/diff.py", "no-such-a.json", "no-such-b.json"]);
  assert.equal(m.status, 2, m.stdout + m.stderr);
  assert.match(m.stdout + m.stderr, /Why:/);
  const ah = py(["analysts/ablate.py", "--help"]);
  assert.equal(ah.status, 2);
});

test("eval_gens missing tag exits 2 with Why", () => {
  const r = node(["eval/eval_gens.mjs", "--tag", "no-such-tag-xyz"]);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr + r.stdout, /Why:/);
});

test("grade_gates dual-rule audit, placeholder scan and collapse verdict (IDEA-1411/1409/1557)", async () => {
  const g = await import(pathToFileURL(path.join(ROOT, "eval", "grade_gates.mjs")).href);
  assert.equal(g.strictPass({ passed: 3, total: 3 }), true);
  assert.equal(g.strictPass({ passed: 2, total: 3 }), false);
  assert.equal(g.strictPass({ passed: 0, total: 0 }), false);
  assert.equal(g.fallbackPass({ passed: 2, total: 3 }), true);
  assert.equal(g.fallbackPass({ passed: 1, total: 3 }), false);
  assert.equal(g.fallbackPass({ passed: 3, total: 3, unreadable: true }), false);
  assert.deepEqual(g.scanPlaceholders("function add(x) { return x * 2; }"), []);
  assert.ok(g.scanPlaceholders("function add(x) {\n  // TODO: implement\n}").length > 0, "TODO flagged");
  assert.ok(g.scanPlaceholders("...").length > 0, "ellipsis flagged");
  assert.deepEqual(g.collapseVerdict({ rate: 80, fallbackRate: 82, agreementRate: 98, placeholderPassed: [] }), { gate: "pass", reasons: [] });
  const v = g.collapseVerdict({ rate: 60, fallbackRate: 95, agreementRate: 70, placeholderPassed: ["code:x"] });
  assert.equal(v.gate, "review");
  assert.ok(v.reasons.length === 3, JSON.stringify(v));
});

test("score_train unknown model exits 2 with Why", () => {
  const r = node(["eval/score_train.mjs", "--model", "bad-id-xyz"]);
  assert.equal(r.status, 2, r.stdout + r.stderr);
  assert.match(r.stderr + r.stdout, /Why:/);
});

test("gen_hf unknown --zero is fail-closed exit 2", async () => {
  const src = await readFile(path.join(ROOT, "train", "gen_hf.py"), "utf8");
  assert.ok(src.includes("unknown --zero mode"), "guard message present");
  assert.ok(src.includes('raise SystemExit(2)'), "exit 2 enforced");
  assert.ok(!src.match(/raise SystemExit\("unknown --zero mode"\)/), "string-exit removed");
});

test("sft smoke defines pair_texts from SYNTHETIC", async () => {
  const src = await readFile(path.join(ROOT, "train", "sft.py"), "utf8");
  assert.ok(src.includes("pair_texts = list(SYNTHETIC)"), "smoke branch sets pair_texts");
});

test("wsp_edit validation rejects bad specs before torch", () => {
  const bad = py(["eval/wsp_edit.py", "--cols", "-1", "--layer", "14", "--value", "zero", "--tag", "t"]);
  assert.equal(bad.status, 2, bad.stdout + bad.stderr);
  assert.match(bad.stdout + bad.stderr, /Why:/);
  const layer = py(["eval/wsp_edit.py", "--cols", "1", "--layer", "30", "--value", "zero", "--tag", "t"]);
  assert.equal(layer.status, 2);
  const empty = py(["eval/wsp_edit.py", "--cols", "", "--layer", "14", "--value", "zero", "--tag", "t"]);
  assert.equal(empty.status, 2);
});

test("package description has no leading space", async () => {
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
  assert.ok(!pkg.description.startsWith(" "), "leading space removed");
});

test("sft masked_labels masks pads with -100", () => {
  const r = py(["-c", "import sys; sys.path.insert(0, 'train'); import torch; from sft import masked_labels; enc = {'input_ids': torch.tensor([[5, 6, 0, 0]]), 'attention_mask': torch.tensor([[1, 1, 0, 0]])}; labs = masked_labels([enc]); assert labs[0].tolist() == [[5, 6, -100, -100]], labs; print('ok')"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("sft build_example masks the chat prompt and trains completion tokens only", () => {
  const code = [
    "import sys; sys.path.insert(0, 'train')",
    "from sft import build_example, pad_batch",
    "class T:",
    "    eos_token = '<eos>'",
    "    def apply_chat_template(self, messages, tokenize=False, add_generation_prompt=True):",
    "        return 'S|' + messages[0]['content'] + '|U|' + messages[1]['content'] + '|A|'",
    "    def __call__(self, text, add_special_tokens=False):",
    "        return {'input_ids': [ord(c) % 50 + 1 for c in text]}",
    "t = T(); ids, labs, cut = build_example(t, 'sys', 'prompt', 'done', 512)",
    "assert cut is False",
    "prompt_len = len(t.apply_chat_template([{'role':'system','content':'sys'},{'role':'user','content':'prompt'}], tokenize=False, add_generation_prompt=True))",
    "assert all(v == -100 for v in labs[:prompt_len]), labs",
    "assert all(v != -100 for v in labs[prompt_len:]), labs",
    "batch = pad_batch([(ids, labs), (ids[:2], labs[:2])], 0)",
    "assert batch['attention_mask'][1].tolist()[-1] == 0",
    "assert batch['labels'][1].tolist()[-1] == -100",
    "print('ok')",
  ].join("\n");
  const r = py(["-c", code]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ok/);
});

test("gen_hf topdec_targets balances lora_A and lora_B", () => {
  const r = py(["-c", "import sys; sys.path.insert(0, 'train'); from gen_hf import topdec_targets; d = {f'layers.0.q_proj.lora_A': 2.3, f'layers.1.q_proj.lora_A': 2.1} | {f'layers.{i}.q_proj.lora_B': 1.4 - i * 0.1 for i in range(8)}; t = topdec_targets(d, 4); assert any(x.endswith('.lora_A') for x in t) and any(x.endswith('.lora_B') for x in t), t; assert len(t) == 4, t; print('ok')"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("sft --help works under a held lock", async () => {
  const fs = await import("node:fs/promises");
  const os = await import("node:os");
  const lock = path.join(os.tmpdir(), "crucible-sft.lock");
  let existed = true;
  try {
    await fs.access(lock);
  } catch {
    existed = false;
  }
  if (existed) return; // another trainer holds it; do not disturb
  try {
    await fs.writeFile(lock, String(process.pid), "utf8");
    const r = py(["train/sft.py", "--help"]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /--smoke/);
  } finally {
    await fs.unlink(lock).catch(() => {});
  }
});

test("gen_hf missing ablation report is fail-closed exit 2", async () => {
  const src = await readFile(path.join(ROOT, "train", "gen_hf.py"), "utf8");
  assert.ok(src.includes("ablation report missing"), "guard message present");
  assert.ok(src.includes("raise SystemExit(2)"), "exit 2 enforced");
});

test("suite bridges fail closed with Why on bad root", () => {
  const r1 = py(["-c", "import sys; sys.path.insert(0, 'train'); from sft import suite_prompts; suite_prompts('/nonexistent/root')"]);
  assert.equal(r1.status, 2, r1.stdout + r1.stderr);
  assert.match(r1.stdout + r1.stderr, /Why:/);
  const r2 = py(["-c", "import sys; sys.path.insert(0, 'train'); from gen_hf import suite_prompts; suite_prompts('/nonexistent/root', ['x'])"]);
  assert.equal(r2.status, 2, r2.stdout + r2.stderr);
});

test("stats medianSorted is the true median, not median-of-medians", async () => {
  const { medianSorted } = await import(pathToFileURL(path.join(ROOT, "eval", "stats.mjs")).href);
  assert.equal(medianSorted([1, 2, 3, 100]), 2.5);
  assert.equal(medianSorted([2]), 2);
  assert.equal(medianSorted([]), 0);
});
test("payload_audit word-boundary: lightweights is not weights", () => {
  const r = py(["-c", "import sys; sys.path.insert(0, 'analysts'); from payload_audit import FORBID_RE; assert FORBID_RE.search('{\"checkpointId\": \"lightweights-v2\"}') is None, 'false positive'; assert FORBID_RE.search('{\"x\": \"exfiltrate weights\"}'), 'miss weights'; assert FORBID_RE.search('holdout ids here'), 'miss holdout'; print('ok')"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("gitignore dedupes .aikit bak rule but still ignores", async () => {
  const gi = await readFile(path.join(ROOT, ".gitignore"), "utf8");
  assert.ok(!gi.split(/\r?\n/).includes(".aikit/*.bak"), ".aikit/*.bak removed as redundant");
  const r = spawnSync("git", ["check-ignore", "-q", ".aikit/project.json.bak"], { cwd: ROOT });
  assert.equal(r.status, 0, ".bak still ignored via *.bak");
});

test("runtime floors: node>=20, python>=3.10", () => {
  assert.ok(Number(process.version.slice(1).split(".")[0]) >= 20, process.version);
  const r = py(["-c", "import sys; assert sys.version_info >= (3, 10), sys.version"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("aikit scaffold json is well-formed with schema keys", async () => {
  for (const [f, key] of [[".aikit/project.json", "schema"], [".aikit/media.json", "schema"], [".aikit/task_ledger.json", "version"]]) {
    const d = JSON.parse(await readFile(path.join(ROOT, f), "utf8"));
    assert.ok(d[key] !== undefined, `${f} carries ${key}`);
  }
  const proj = JSON.parse(await readFile(path.join(ROOT, ".aikit/project.json"), "utf8"));
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
  assert.equal(proj.test_command, pkg.scripts.test);
});

test("sealed and transient paths stay git-ignored", () => {
  for (const p of [".sealed/holdout.ids.json", ".sealed/wsp-holdout.ids.json", ".sealed/wsp2-holdout.ids.json", "payload_log.jsonl", ".aikit/x.bak"]) {
    const r = spawnSync("git", ["check-ignore", "-q", p], { cwd: ROOT });
    assert.equal(r.status, 0, `${p} must be ignored`);
  }
});

test("README names every npm script", async () => {
  const readme = await readFile(path.join(ROOT, "README.md"), "utf8");
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
  assert.deepEqual(Object.keys(pkg.scripts).filter((s) => !readme.includes(s)), []);
});

test("brand SVGs are well-formed XML", () => {
  const r = py(["-c", "import xml.dom.minidom, glob; [xml.dom.minidom.parse(f) for f in sorted(glob.glob('assets/*.svg'))]; print('ok')"]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
});

test("npm script file targets exist", async () => {
  const pkg = JSON.parse(await readFile(path.join(ROOT, "package.json"), "utf8"));
  const fs = await import("node:fs/promises");
  for (const [name, cmd] of Object.entries(pkg.scripts)) {
    for (const m of cmd.matchAll(/(?:node|python) ([^\s;|&\-][^\s;|&]*)/g)) {
      const st = await fs.stat(path.join(ROOT, m[1])).catch(() => null);
      assert.ok(st && st.isFile(), `${name}: target ${m[1]} exists`);
    }
  }
});

test("base.yaml carries the machine-readable HF revision pin", async () => {
  const base = await readFile(path.join(ROOT, "configs", "base.yaml"), "utf8");
  assert.match(base, /hf_revision: "12fd25f77366fa6b3b4b768ec3050bf629380bac"/);
});

test("LICENSE resolves the package.json pointer", async () => {
  const fs = await import("node:fs/promises");
  const st = await fs.stat(path.join(ROOT, "LICENSE")).catch(() => null);
  assert.ok(st && st.isFile(), "LICENSE must exist (package.json: SEE LICENSE IN LICENSE)");
});
