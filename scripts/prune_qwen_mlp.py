"""Manual structural MLP pruning for Qwen2.5-Coder-0.5B. Removes the
lowest-importance intermediate neurons per layer (gate/up rows + down column),
updates intermediate_size, and saves a loadable HF dir. No gradients.
Usage:
  python scripts/prune_qwen_mlp.py --fraction 0.05 --out checkpoints/wsp5-prune05
  python scripts/prune_qwen_mlp.py --fraction 0.05 --criterion activation \
    --prompts runs/wsp5-dev-prompts.json --out checkpoints/wsp5-act05
  python scripts/prune_qwen_mlp.py --fraction 0.05 --random --seed 5005 --out checkpoints/wsp5-rand05
"""
import argparse, hashlib, json, os

MODEL = "Qwen/Qwen2.5-Coder-0.5B-Instruct"
REVISION = "ea3f2471cf1b1f0db85067f1ef93848e38e88c25"


def safetensors_sha(directory):
    h = hashlib.sha256()
    for name in sorted(os.listdir(directory)):
        if not name.endswith(".safetensors"):
            continue
        with open(os.path.join(directory, name), "rb") as fh:
            for chunk in iter(lambda: fh.read(1 << 20), b""):
                h.update(chunk)
    return h.hexdigest()


def load_prompts(path):
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)
    if isinstance(data, dict):
        data = data.get("prompts", [])
    out = []
    for row in data:
        out.append(row.get("prompt", "") if isinstance(row, dict) else str(row))
    return [p for p in out if p.strip()]


def activation_means(torch, model, tok, prompts, system):
    stats = None
    counts = None
    handles = []

    def make_hook(index):
        def hook(_module, inputs):
            nonlocal stats, counts
            x = inputs[0].detach()
            if stats is None:
                stats = [torch.zeros(x.shape[-1], dtype=torch.float64) for _ in model.model.layers]
                counts = [0 for _ in model.model.layers]
            stats[index] += x.abs().sum(dim=(0, 1)).double().cpu()
            counts[index] += int(x.shape[0] * x.shape[1])
        return hook

    for i, layer in enumerate(model.model.layers):
        handles.append(layer.mlp.down_proj.register_forward_pre_hook(make_hook(i)))
    try:
        with torch.no_grad():
            for prompt in prompts:
                messages = []
                if system:
                    messages.append({"role": "system", "content": system})
                messages.append({"role": "user", "content": prompt})
                text = tok.apply_chat_template(messages, tokenize=False, add_generation_prompt=True)
                batch = tok(text, return_tensors="pt", truncation=True, max_length=512)
                model(**batch)
    finally:
        for handle in handles:
            handle.remove()
    return [stats[i] / max(1, counts[i]) for i in range(len(model.model.layers))]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fraction", type=float, required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default=MODEL)
    ap.add_argument("--revision", default=REVISION)
    ap.add_argument("--criterion", choices=["weight", "activation"], default="weight")
    ap.add_argument("--prompts", default=None, help="JSON list of prompts for activation scoring")
    ap.add_argument("--protect-prompts", default=None, help="JSON prompts whose active neurons are protected from pruning")
    ap.add_argument("--protect-fraction", type=float, default=0.0,
                    help="Fraction of each layer's neurons protected by protect-prompt activation (0-0.5)")
    ap.add_argument("--system", default="", help="Optional system prompt for activation scoring")
    ap.add_argument("--random", action="store_true")
    ap.add_argument("--seed", type=int, default=5005)
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    if not 0 < a.fraction < 0.5:
        print("Why: --fraction must be in (0, 0.5). Fix: --fraction 0.05")
        raise SystemExit(2)
    if a.criterion == "activation" and not a.random and not a.prompts:
        print("Why: activation pruning needs --prompts. Fix: --prompts runs/wsp5-dev-prompts.json")
        raise SystemExit(2)
    if not 0 <= a.protect_fraction < 0.5:
        print("Why: --protect-fraction must be in [0, 0.5). Fix: --protect-fraction 0.20")
        raise SystemExit(2)
    if a.protect_fraction and not a.protect_prompts:
        print("Why: --protect-fraction needs --protect-prompts. Fix: add the retention dev prompts.")
        raise SystemExit(2)
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
    except Exception as exc:
        print(f"Why: training stack missing ({exc}). Fix: pip install -r requirements.txt.")
        raise SystemExit(2)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out = a.out if os.path.isabs(a.out) else os.path.join(root, a.out)
    if os.path.exists(out) and os.listdir(out):
        print(f"Why: output dir is not empty: {out}. Fix: choose a fresh --out.")
        raise SystemExit(2)
    criterion = "random" if a.random else a.criterion
    if a.dry_run:
        from transformers import AutoConfig
        cfg = AutoConfig.from_pretrained(a.model, revision=a.revision, trust_remote_code=True)
        k = max(1, round((1 - a.fraction) * cfg.intermediate_size))
        print(json.dumps({"model": a.model, "revision": a.revision, "fraction": a.fraction,
                          "criterion": criterion, "prompts": a.prompts, "seed": a.seed,
                          "protect_prompts": a.protect_prompts, "protect_fraction": a.protect_fraction,
                          "intermediate_before": cfg.intermediate_size,
                          "intermediate_after": k, "layers": cfg.num_hidden_layers}, indent=2))
        return
    print(f"[prune] loading {a.model}@{a.revision[:9]} fp32", flush=True)
    tok = AutoTokenizer.from_pretrained(a.model, revision=a.revision, trust_remote_code=True)
    model = AutoModelForCausalLM.from_pretrained(a.model, revision=a.revision,
                                                 trust_remote_code=True, torch_dtype=torch.float32)
    model.eval()
    prompts = load_prompts(os.path.join(root, a.prompts)) if (a.prompts and not a.random) else []
    acts = activation_means(torch, model, tok, prompts, a.system) if (criterion == "activation") else None
    protect_prompts = load_prompts(os.path.join(root, a.protect_prompts)) if (a.protect_prompts and criterion == "activation") else []
    protect_acts = activation_means(torch, model, tok, protect_prompts, a.system) if protect_prompts else None
    protected_total = 0
    generator = torch.Generator().manual_seed(a.seed)
    keep_counts = []
    removed = 0
    before = None
    with torch.no_grad():
        for index, layer in enumerate(model.model.layers):
            gate = layer.mlp.gate_proj.weight.data
            up = layer.mlp.up_proj.weight.data
            down = layer.mlp.down_proj.weight.data
            n = gate.shape[0]
            if before is None:
                before = n
            k = max(1, round((1 - a.fraction) * n))
            if criterion == "random":
                keep = torch.randperm(n, generator=generator)[:k].sort().values
            elif criterion == "activation":
                importance = (acts[index] * down.norm(dim=0).double().cpu()).float()
                if a.protect_fraction:
                    protect_importance = (protect_acts[index] * down.norm(dim=0).double().cpu()).float()
                    protected_count = max(1, round(a.protect_fraction * n))
                    protected = set(torch.topk(protect_importance, protected_count).indices.tolist())
                    allowed = torch.tensor([i for i in range(n) if i not in protected], dtype=torch.long)
                    remove_count = n - k
                    if allowed.numel() < remove_count:
                        print("Why: protected neurons leave fewer than the required prunable neurons. Fix: lower --protect-fraction or --fraction.")
                        raise SystemExit(2)
                    remove = allowed[torch.topk(importance[allowed], remove_count, largest=False).indices].tolist()
                    keep = torch.tensor([i for i in range(n) if i not in set(remove)], dtype=torch.long)
                    protected_total += len(protected)
                else:
                    keep = torch.topk(importance, k).indices.sort().values
            else:
                importance = gate.norm(dim=1) * up.norm(dim=1) * down.norm(dim=0)
                keep = torch.topk(importance, k).indices.sort().values
            layer.mlp.gate_proj.weight = torch.nn.Parameter(gate[keep].clone())
            layer.mlp.up_proj.weight = torch.nn.Parameter(up[keep].clone())
            layer.mlp.down_proj.weight = torch.nn.Parameter(down[:, keep].clone())
            keep_counts.append(int(k))
            removed += n - int(k)
        model.config.intermediate_size = keep_counts[0]
    os.makedirs(out, exist_ok=True)
    model.save_pretrained(out)
    tok.save_pretrained(out)
    param_count = sum(p.numel() for p in model.parameters())
    spec = {
        "schema": 1, "model": a.model, "revision": a.revision,
        "fraction": a.fraction, "criterion": criterion, "random": a.random, "seed": a.seed,
        "prompts": a.prompts, "prompt_count": len(prompts),
        "protect_prompts": a.protect_prompts, "protect_count": len(protect_prompts),
        "protect_fraction": a.protect_fraction, "protected_neurons_total": protected_total,
        "intermediate_before": before,
        "intermediate_after": keep_counts[0], "keep_counts": keep_counts,
        "removed_neurons_total": removed, "param_count": int(param_count),
        "safetensors_sha256": safetensors_sha(out), "out": os.path.relpath(out, root).replace("\\", "/"),
    }
    with open(os.path.join(root, "runs", f"wsp5-edit-{os.path.basename(out)}.json"), "w", encoding="utf-8") as fh:
        json.dump(spec, fh, indent=2)
    print(json.dumps(spec, indent=2))
    print(f"[prune] wrote {out}", flush=True)


if __name__ == "__main__":
    main()
