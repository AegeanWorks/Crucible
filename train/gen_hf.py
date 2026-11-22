"""Generate answers with an HF model (base id or merged checkpoint dir) for scoring
with the suite's own checks (eval/eval_gens.mjs). ModelDuck's engine cannot
load LoRA adapters, so generation happens here; grading stays ModelDuck's.
Serving-shaped decode: the tokenizer's chat template with the canonical system
prompt, greedy, and the suite item's own maxTokens (capped at 1024).
Usage: python train/gen_hf.py --model <hf-id-or-dir> --split train --limit 6 --tag base-hf
Writes runs/gens/<tag>.json (gitignored). Train split only unless --split holdout
is passed explicitly by the human single-peek step (score_holdout path).
--limit applies to both splits: pass a large --limit for the full holdout set.
"""
import argparse, hashlib, json, os, subprocess, sys, time


def suite_prompts(root, ids):
    # The resolver lives beside this module, so locate it from __file__ rather
    # than from `root`: a caller-supplied bad root must still fail with Why/Fix.
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "scripts"))
    from duck_root import suite_path
    suite = suite_path(root)
    if not os.path.isfile(suite):
        print(f"Why: the pinned grader suite is missing at {suite}.")
        print("Fix: materialize the pinned tree (scripts/materialize_grader.mjs) or set CRUCIBLE_MODELDUCK.")
        raise SystemExit(2)
    url = "file:///" + suite.replace("\\", "/")
    js = ("const IDS=" + json.dumps(ids) + ";import('" + url + "').then(m=>console.log(JSON.stringify("
          "{system:m.SYSTEM_PROMPT,rows:m.PROMPTS.filter(p=>IDS.includes(p.id)).map(p=>[p.id,p.prompt,p.maxTokens])})))")
    try:
        out = subprocess.run(["node", "-e", js], capture_output=True,
                             text=True, check=True, timeout=120)
    except (subprocess.CalledProcessError, subprocess.TimeoutExpired, OSError) as e:
        print(f"Why: suite bridge failed ({e}). Fix: ensure node runs and the pinned grader tree exists (scripts/materialize_grader.mjs).")
        raise SystemExit(2)
    try:
        return json.loads(out.stdout)
    except ValueError as e:
        print(f"Why: suite bridge returned invalid JSON ({e}). Fix: ensure node runs and the pinned grader tree exists (scripts/materialize_grader.mjs).")
        raise SystemExit(2)


def template_hash(tok):
    raw = tok.chat_template
    if not isinstance(raw, str):
        raw = json.dumps(raw, sort_keys=True)
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def topdec_targets(deltas, k):
    ranked = sorted(deltas, key=lambda x: deltas[x], reverse=True)
    a_keys = [x for x in ranked if x.endswith(".lora_A")]
    b_keys = [x for x in ranked if x.endswith(".lora_B")]
    top = a_keys[:(k + 1) // 2] + b_keys[:k // 2]
    if len(top) < k:
        seen = set(top)
        for x in ranked:
            if x not in seen:
                top.append(x)
                seen.add(x)
            if len(top) >= k:
                break
    return set(top[:k])


SPLITS = {
    # splitVersion: (train manifest, sealed holdout file)
    "crucible-split-v2": ("train2.manifest.json", "holdout2.ids.json"),
    # v1 is burned (ADR-044): reachable only when named explicitly, never by default.
    "crucible-split-v1": ("train.manifest.json", "holdout.ids.json"),
}


def resolve_split(root, requested=None):
    """Pick the split this generation belongs to.

    The active split is v2 (train2/holdout2); v1's holdout was burned when run-4
    was invalidated, so a default that reached it would spend a one-shot on an
    invalid split. v1 stays reachable only by naming it explicitly.
    """
    if requested:
        if requested not in SPLITS:
            print(f"Why: unknown --split-version {requested} (have: {', '.join(sorted(SPLITS))}).")
            raise SystemExit(2)
        train_name, seal_name = SPLITS[requested]
        if requested == "crucible-split-v1":
            print("[gen] WARNING: crucible-split-v1 is burned (ADR-044); its holdout must not score a candidate")
        return requested, os.path.join(root, "data", train_name), os.path.join(root, ".sealed", seal_name)
    train_name, seal_name = SPLITS["crucible-split-v2"]
    train_path = os.path.join(root, "data", train_name)
    seal_path = os.path.join(root, ".sealed", seal_name)
    if os.path.isfile(train_path) and os.path.isfile(seal_path):
        return "crucible-split-v2", train_path, seal_path
    train_name, seal_name = SPLITS["crucible-split-v1"]
    return "crucible-split-v1", os.path.join(root, "data", train_name), os.path.join(root, ".sealed", seal_name)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--split", default="train", choices=["train", "holdout"])
    ap.add_argument("--split-version", default=None,
                    help="Split identity to generate from (default: crucible-split-v2, the active split)")
    ap.add_argument("--task", default=None)
    ap.add_argument("--limit", type=int, default=6)
    ap.add_argument("--ids", default=None,
                    help="Comma-separated split IDs; overrides --limit for a fixed short slice")
    ap.add_argument("--tag", required=True)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--zero", default=None,
                    help="'all' zeroes every LoRA weight; 'topdec:N' zeroes the N largest-delta matrices")
    a = ap.parse_args()
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
        from peft import PeftModel
    except Exception as e:
        print(f"Why: training stack missing ({e}).")
        raise SystemExit(2)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    split_version, train_path, seal_path = resolve_split(root, a.split_version)
    with open(train_path, encoding="utf-8") as _f:
        man = json.load(_f)
    if a.split == "holdout":
        if os.environ.get("HOLDOUT_APPROVER") != "human":
            print("Why: holdout generation needs a human approver.")
            print("Fix: HOLDOUT_APPROVER=human eval/score_holdout.sh <tag> <model>")
            raise SystemExit(2)
        if not os.path.isfile(seal_path):
            print(f"Why: sealed holdout for {split_version} is missing ({os.path.relpath(seal_path, root)}).")
            print("Fix: restore the seal from node scripts/freeze_split_v2.mjs (or freeze_split.mjs for v1).")
            raise SystemExit(2)
        with open(seal_path, encoding="utf-8") as _f:
            idmap = json.load(_f)["holdoutIds"]
    else:
        idmap = man["trainIds"]
    if a.task is not None and a.task not in idmap:
        print(f"Why: unknown task {a.task} (train tasks: {', '.join(sorted(idmap))}).")
        raise SystemExit(2)
    if a.limit is not None and a.limit < 1:
        print("Why: --limit must be >= 1. Fix: python train/gen_hf.py --model <id> --limit 6 --tag <t>.")
        raise SystemExit(2)
    tasks = [a.task] if a.task else sorted(idmap)
    if a.ids:
        ids = [x.strip() for x in a.ids.split(",") if x.strip()]
        allowed = set(i for t in tasks for i in idmap[t])
        bad = [x for x in ids if x not in allowed]
        if bad:
            print(f"Why: --ids contains IDs outside the {a.split} split: {', '.join(bad)}.")
            print("Fix: use only IDs from the {0} {1} split (train: data/{2}; holdout: {3}).".format(split_version, a.split, os.path.basename(train_path), os.path.basename(seal_path)))
            raise SystemExit(2)
        if len(set(ids)) != len(ids):
            print("Why: --ids contains a duplicate. Fix: list each ID once.")
            raise SystemExit(2)
    else:
        ids = [i for t in tasks for i in idmap[t][:a.limit]]
    bridge = suite_prompts(root, ids)
    rows = bridge["rows"]
    system_prompt = bridge["system"]
    by_id = {r[0]: (r[1], r[2]) for r in rows}
    print(f"[gen] {a.model} split={a.split} ({split_version}) items={len(ids)}", flush=True)
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    base_id = "HuggingFaceTB/SmolLM2-135M-Instruct"
    cand_dir = a.model if (os.path.isdir(a.model) and os.path.isfile(os.path.join(a.model, "adapter_config.json"))) else os.path.join(root, a.model)
    if os.path.isfile(os.path.join(cand_dir, "adapter_model.safetensors")) or os.path.isfile(os.path.join(cand_dir, "adapter_model.bin")):
        mdir = cand_dir
        model = AutoModelForCausalLM.from_pretrained(base_id, trust_remote_code=True,
                                                     torch_dtype=torch.float32)
        model = PeftModel.from_pretrained(model, mdir)
        if a.zero:
            import re
            rep_name = os.path.basename(os.path.normpath(mdir)) + ".json"
            rep_path = os.path.join(root, "runs", rep_name)
            if not os.path.isfile(rep_path):
                print(f"Why: ablation report missing {rep_path}. Fix: train a checkpoint first (python train/sft.py --train --run <name>) so runs/<name>.json exists.")
                raise SystemExit(2)
            with open(rep_path, encoding="utf-8") as _f:
                rep = json.load(_f)
            named = [(n, p) for n, p in model.named_parameters() if "lora_" in n]
            # NOTE: recent PEFT loads adapters frozen (is_trainable=False), so do
            # not filter on requires_grad here; zeroing is a scoring op, not training.
            def _key(n):
                m = re.search(r"layers\.(\d+)\..*?([qkvo]_proj)\.(lora_[AB])", n)
                return f"layers.{m.group(1)}.{m.group(2)}.{m.group(3)}" if m else n
            if a.zero == "all":
                targets = {n for n, _ in named}
            elif a.zero.startswith("topdec:"):
                try:
                    k = int(a.zero.split(":")[1])
                except ValueError:
                    k = 0
                if k < 1:
                    print("Why: --zero topdec:N needs N >= 1. Fix: --zero topdec:2.")
                    raise SystemExit(2)
                top = topdec_targets(rep["deltas"], k)
                targets = {n for n, _ in named if _key(n) in top}
            else:
                print("Why: unknown --zero mode. Fix: --zero all or --zero topdec:N with N >= 1.")
                raise SystemExit(2)
            with torch.no_grad():
                for n, p in named:
                    if n in targets:
                        p.zero_()
            print(f"[gen] zeroed {len(targets)} LoRA matrices ({a.zero})", flush=True)
        model = model.merge_and_unload()
    else:
        model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True,
                                                      torch_dtype=torch.float32)
    model.eval()
    torch.manual_seed(a.seed)
    model_bytes = sum(p.numel() * p.element_size() for p in model.parameters())
    started = time.time()
    output_tokens = 0
    gens = []
    with torch.no_grad():
        for i, pid in enumerate(ids):
            inst, maxt = by_id[pid]
            prompt_text = tok.apply_chat_template(
                [{"role": "system", "content": system_prompt},
                 {"role": "user", "content": inst}],
                tokenize=False, add_generation_prompt=True)
            b = tok(prompt_text, return_tensors="pt", truncation=True, add_special_tokens=False, max_length=1024)
            max_new = max(1, min(int(maxt), 1024))
            out = model.generate(**b, max_new_tokens=max_new, do_sample=False,
                                 pad_token_id=tok.eos_token_id)
            new_ids = out[0][b["input_ids"].shape[1]:]
            output_tokens += int(new_ids.shape[0])
            text = tok.decode(new_ids, skip_special_tokens=True)
            gens.append({"id": pid, "text": text})
            if (i + 1) % 6 == 0:
                print(f"[gen] {i + 1}/{len(ids)}", flush=True)
    elapsed = time.time() - started
    try:
        import psutil
        peak_rss_gb = round(psutil.Process().memory_info().rss / 1024**3, 2)
    except Exception:
        peak_rss_gb = None
    stats = {
        "items": len(gens),
        "elapsed_s": round(elapsed, 2),
        "output_tokens": output_tokens,
        "tok_s": round(output_tokens / elapsed, 2) if elapsed else None,
        "model_gb": round(model_bytes / 1024**3, 3),
        "peak_rss_gb": peak_rss_gb,
        "seed": a.seed,
        "greedy": True,
        "max_new_tokens_cap": 1024,
        "chat_template_sha": template_hash(tok),
        "system_prompt_sha": hashlib.sha256(system_prompt.encode("utf-8")).hexdigest(),
    }
    os.makedirs(os.path.join(root, "runs", "gens"), exist_ok=True)
    with open(os.path.join(root, "runs", "gens", f"{a.tag}.json"), "w", encoding="utf-8") as _f:
        json.dump({"model": a.model, "split": a.split, "splitVersion": split_version,
                   "trainManifest": os.path.basename(train_path), "seal": os.path.basename(seal_path),
                   "seed": a.seed,
                   "stats": stats, "gens": gens}, _f)
    print(f"[gen] wrote {len(gens)} generations in {elapsed:.1f}s "
          f"({stats['tok_s']} tok/s, {stats['model_gb']} GB)")


if __name__ == "__main__":
    main()
