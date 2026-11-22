# Codebase Map & Symbol Catalog 🗺️

> **AUTO-GENERATED & VERIFIED BY `scripts/update_knowledge_base.py`**
> This document catalogues Python modules, classes, and exported functions. See Map Coverage for any stack it does not index.

---

## 📊 Codebase Metrics
- **Total Python Modules**: `38`
- **Total Classes**: `1`
- **Total Top-Level Functions**: `111`
- **Total Class Methods**: `5`
- **Total Source Lines**: `3819`

## 🧭 Map Coverage
- **Indexed**: python (`38` module(s))
- **Not indexed by this map**: none (no non-Python source files were found)

---

## 📦 Modules & Exported Symbols

### [`analysts/ablate.py`](analysts/ablate.py)
> *Zero-out-and-rescore on the train split only. Attributes gain to layer groups.*

**Size**: `33` lines

**Functions:**
- `def attribute(deltas, scores)`

---

### [`analysts/build_probe.py`](analysts/build_probe.py)
> *Frozen probe embeddings for the probe job (train comprehension IDs only).*

**Size**: `67` lines

**Functions:**
- `def main()`

---

### [`analysts/diff.py`](analysts/diff.py)
> *Per-layer deltas vs base. Movement alone is not learning: pair with probe+ablate.*

**Size**: `36` lines

**Functions:**
- `def layer_deltas(base, cand)`

---

### [`analysts/gauge.py`](analysts/gauge.py)
> *Gauge-invariance rescale audit for analyst rankings (IDEA-1391 + IDEA-1364).*

**Size**: `69` lines

**Functions:**
- `def rank(values)`
- `def displacement(base_order, new_order)`
- `def rescale_audit(deltas, target, c)`
- `def main(argv)`

---

### [`analysts/payload_audit.py`](analysts/payload_audit.py)
> *Payload audit: external calls carry derivatives only (diffs, train transcripts,*

**Size**: `42` lines

**Functions:**
- `def main(since)`

---

### [`analysts/prefix_gate.py`](analysts/prefix_gate.py)
> *Prefix-compilability gate for frozen-LoRA need (IDEA-1579).*

**Size**: `65` lines

**Functions:**
- `def prefix_compilable(text, window)`
- `def gate(items)`
- `def main(argv)`

---

### [`analysts/probe.py`](analysts/probe.py)
> *Frozen linear-probe deltas on code-comprehension embeddings (precomputed once).*

**Size**: `86` lines

**Functions:**
- `def probe_delta(base_acc, cand_acc)`
- `def swap_audit(base_acc, swapped_acc, threshold)`
- `def cloze_audit(open_acc, cloze_acc, random_acc, margin)`
- `def condition_audit(uncond_acc, cond_acc, tolerance)`
- `def _num(x, name)`

---

### [`analysts/probe_delta.py`](analysts/probe_delta.py)
> *Probe delta: 1 - cosine(base, candidate) over the frozen probe embeddings.*

**Size**: `62` lines

**Functions:**
- `def main()`

---

### [`analysts/reviewer_framing.py`](analysts/reviewer_framing.py)
> *Reviewer-blindness framing-stability probe (IDEA-1348).*

**Size**: `51` lines

**Functions:**
- `def framing_stability(a, b)`
- `def main(argv)`

---

### [`analysts/tuning_gap.py`](analysts/tuning_gap.py)
> *Joint LR-WD tuning-gap guard (IDEA-1417).*

**Size**: `60` lines

**Functions:**
- `def tuning_gap(baseline, candidates, margin)`
- `def main(argv)`

---

### [`analysts/wsp2_diff.py`](analysts/wsp2_diff.py)
> *WSP mode-2 diffs: fail-vs-pass per-unit means from HF forward passes (no generation).*

**Size**: `111` lines

**Functions:**
- `def loop_of(text, max_tokens_hit)`
- `def main()`

---

### [`analysts/wsp2_probe.py`](analysts/wsp2_probe.py)
> *WSP mode-2 probe: univariate AUC per top-100 unit + shuffle control.*

**Size**: `107` lines

**Functions:**
- `def loop_of(text, max_tokens_hit)`
- `def auc(labels, scores)`
- `def main()`

---

### [`analysts/wsp4_diff.py`](analysts/wsp4_diff.py)
> *WSP mode-4 diffs: exact-fail-vs-pass per-unit means from HF forward passes (no generation).*

**Size**: `133` lines

**Functions:**
- `def loop_of(text, max_tokens_hit)`
- `def norm_num(s)`
- `def exact_match(expected, text)`
- `def main()`

---

### [`analysts/wsp4_probe.py`](analysts/wsp4_probe.py)
> *WSP mode-4 probe: univariate two-sided AUC per top-100 unit + shuffle control.*

**Size**: `141` lines

**Functions:**
- `def loop_of(text, max_tokens_hit)`
- `def norm_num(s)`
- `def exact_match(expected, text)`
- `def auc(labels, scores)`
- `def main()`

---

### [`analysts/wsp_diff.py`](analysts/wsp_diff.py)
> *WSP diffs: failing-minus-passing per-unit means from HF forward passes (no generation).*

**Size**: `97` lines

**Functions:**
- `def loop_of(text, max_tokens_hit)`
- `def main()`

---

### [`analysts/wsp_patch.py`](analysts/wsp_patch.py)
> *WSP patch: likelihood-proxy causal gate via true HF column cuts (no generation).*

**Size**: `108` lines

**Functions:**
- `def loop_of(text, max_tokens_hit)`
- `def nll_of(model, tok, text)`
- `def main()`

---

### [`analysts/wsp_probe.py`](analysts/wsp_probe.py)
> *WSP probe: univariate AUC per top-100 unit + shuffle control (no multivariate overfit).*

**Size**: `95` lines

**Functions:**
- `def loop_of(text, max_tokens_hit)`
- `def auc(labels, scores)`
- `def main()`

---

### [`eval/grader_pin_select.py`](eval/grader_pin_select.py)
> *Select the grader pin a report should record.*

**Size**: `110` lines

**Functions:**
- `def candidates(root)` - *Every pin file, newest numbered pin first, then the legacy v1 pin.*
- `def read(path)`
- `def file_sha256(path)`
- `def resolve(root, explicit, require_holdout)` - *Return the pin path to record, or exit with Why/Fix when none qualifies.*
- `def describe(root, path)`
- `def main(argv)`

---

### [`eval/holdout_summary.py`](eval/holdout_summary.py)
> *Write the human-gated holdout summary and audit line. Called only after*

**Size**: `91` lines

**Functions:**
- `def sha(path)`

---

### [`eval/wsp2_gen_hf.py`](eval/wsp2_gen_hf.py)
> *WSP mode-2 HF-direct generation: one variant per run, wsp2 probe IDs only, never sealed.*

**Size**: `67` lines

**Functions:**
- `def main()`

---

### [`eval/wsp2_score.py`](eval/wsp2_score.py)
> *WSP mode-2 scorer: loop detector + verbatim-exact (frozen thresholds).*

**Size**: `76` lines

**Functions:**
- `def loop_flags(text, max_tokens_hit)`
- `def verbatim_match(expected, text)`
- `def main()`

---

### [`eval/wsp2_score_holdout.py`](eval/wsp2_score_holdout.py)
> *WSP mode-2 holdout scoring (sealed IDs only; human-gated wrapper enforces single run).*

**Size**: `59` lines

**Functions:**
- `def loop_flags(text, hit)`
- `def main()`

---

### [`eval/wsp4_gen_hf.py`](eval/wsp4_gen_hf.py)
> *WSP mode-4 HF-direct generation: one variant per run, wsp4 probe IDs only, never sealed.*

**Size**: `67` lines

**Functions:**
- `def main()`

---

### [`eval/wsp4_gen_holdout_hf.py`](eval/wsp4_gen_holdout_hf.py)
> *WSP mode-4 holdout generation via HF directly (all variants, same precision, no converter on box).*

**Size**: `43` lines

**Functions:**
- `def main()`

---

### [`eval/wsp4_score_holdout.py`](eval/wsp4_score_holdout.py)
> *WSP mode-4 holdout scoring (sealed IDs only; human-gated wrapper enforces single run).*

**Size**: `69` lines

**Functions:**
- `def loop_flags(text, hit)`
- `def norm_num(s)`
- `def main()`

---

### [`eval/wsp_edit.py`](eval/wsp_edit.py)
> *WSP direct edit: manual or analyst-backed column edits, no gradients, no training loop.*

**Size**: `216` lines

**Functions:**
- `def _num(s)`
- `def parse_value(v)`
- `def check_edits(edits)`
- `def main()`

---

### [`eval/wsp_frontier_score.py`](eval/wsp_frontier_score.py)
> *WSP frontier scorer: exact-match capability battery (probe-only, never holdout).*

**Size**: `63` lines

**Functions:**
- `def last_number(text)`
- `def exact_ok(expected, text, looped)`
- `def main()`

---

### [`eval/wsp_gen_holdout_hf.py`](eval/wsp_gen_holdout_hf.py)
> *WSP holdout generation via HF directly (all variants, same precision, no converter on box).*

**Size**: `43` lines

**Functions:**
- `def main()`

---

### [`eval/wsp_score.py`](eval/wsp_score.py)
> *WSP loop detector + math exact-match (frozen thresholds from configs/wsp.yaml).*

**Size**: `89` lines

**Functions:**
- `def loop_flags(text, max_tokens_hit)`
- `def norm_num(s)`
- `def exact_match(expected, text)`
- `def main()`

---

### [`eval/wsp_score_holdout.py`](eval/wsp_score_holdout.py)
> *WSP holdout scoring (sealed IDs only; human-gated wrapper enforces single run).*

**Size**: `69` lines

**Functions:**
- `def loop_flags(text, hit)`
- `def norm_num(s)`
- `def main()`

---

### [`scripts/duck_root.py`](scripts/duck_root.py)
> *Resolve the ModelDuck grader tree for Python consumers.*

**Size**: `64` lines

**Functions:**
- `def _pin_commits(data_dir)` - *Grader commits from every numbered pin, newest pin number first.*
- `def duck_root(root)` - *Absolute path of the grader tree Python tools should read.*
- `def suite_path(root)` - *Absolute path of the suite module inside the resolved tree.*

---

### [`scripts/make_template_gguf.py`](scripts/make_template_gguf.py)
> *Build a behavioral model-file edit by inserting an instruction into the chat*

**Size**: `160` lines

**Functions:**
- `def fail(message, fix, code)`
- `def jinja_escape(text)`
- `def build_template(base, instruction)`
- `def read_template_from_gguf(path)`
- `def sha256(path)`
- `def main(argv)`

---

### [`scripts/prune_qwen_mlp.py`](scripts/prune_qwen_mlp.py)
> *Manual structural MLP pruning for Qwen2.5-Coder-0.5B. Removes the*

**Size**: `194` lines

**Functions:**
- `def safetensors_sha(directory)`
- `def load_prompts(path)`
- `def activation_means(torch, model, tok, prompts, system)`
- `def main()`

---

### [`tests/test_reforge_regressions.py`](tests/test_reforge_regressions.py)
> *Regression tests generated by Aegean Reforge; each one pins a repaired defect.*

**Size**: `35` lines

**Classes:**
- `class ReforgeRegressionTests`
  - Method `.test_bare_except_9f9febe5()`
  - Method `.test_bare_except_9f2e8324()`
  - Method `.test_bare_except_daabe124()`
  - Method `.test_bare_except_3b928710()`
  - Method `.test_bare_except_bc3c2711()`

---

### [`train/gen_hf.py`](train/gen_hf.py)
> *Generate answers with an HF model (base id or merged checkpoint dir) for scoring*

**Size**: `261` lines

**Functions:**
- `def suite_prompts(root, ids)`
- `def template_hash(tok)`
- `def topdec_targets(deltas, k)`
- `def resolve_split(root, requested)` - *Pick the split this generation belongs to.*
- `def main()`

---

### [`train/merge_adapter.py`](train/merge_adapter.py)
> *Merge a LoRA checkpoint into a standalone HF directory for GGUF conversion.*

**Size**: `83` lines

**Functions:**
- `def main()`

---

### [`train/sft.py`](train/sft.py)
> *Real LoRA smoke/train runs (torch-gated).*

**Size**: `559` lines

**Functions:**
- `def need()`
- `def masked_labels(chunks)`
- `def parse_lr_mults(spec)` - *Parse 'q_proj:1.0,k_proj:0.5' into {module: multiplier} (IDEA-1593).*
- `def build_param_groups(model, base_lr, weight_decay, mults)` - *One AdamW group per target module with its multiplier; a single group*
- `def apply_nora_init(model)` - *NoRA-style init (IDEA-1633): column-normalize LoRA A matrices and freeze*
- `def suite_prompts(root)`
- `def build_example(tok, system, prompt, completion, maxlen)` - *Chat-template example with completion-only labels (-100 before it).*
- `def pad_batch(examples, pad_id)`
- `def epoch_order(n, seed, epoch)`
- `def peak_rss_gb()`
- `def file_sha256(path)`
- `def base_revision(model_id, revision)`
- `def build_parser()`
- `def main()`
- `def _run()`

---

### [`train/smoke.py`](train/smoke.py)
> *Pipeline smoke without torch: proves loss moves and checkpoint save/load round-trips.*

**Size**: `38` lines

**Functions:**
- `def main(steps, seed)`

---
