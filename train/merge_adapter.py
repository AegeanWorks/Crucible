"""Merge a LoRA checkpoint into a standalone HF directory for GGUF conversion.
Optionally zero all adapter matrices or the top-decile matrices first (the
train-split ablation arm). Writes checkpoints/<out>/; conversion is separate.
Usage: python train/merge_adapter.py --checkpoint train-run4a --out train-run4a-merged [--zero all|topdec:N]
"""
import argparse, json, os, re, sys

BASE = "HuggingFaceTB/SmolLM2-135M-Instruct"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--checkpoint", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--base", default=BASE, help="Base HF model id for the adapter")
    ap.add_argument("--revision", default=None, help="Pinned HF revision for --base")
    ap.add_argument("--zero", default=None)
    ap.add_argument("--scale", type=float, default=1.0,
                    help="Multiply lora_B matrices by this factor before merging")
    a = ap.parse_args()
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
        from peft import PeftModel
    except Exception as e:
        print(f"Why: training stack missing ({e}). Fix: pip install -r requirements.txt.")
        raise SystemExit(2)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    ckpt = os.path.join(root, "checkpoints", a.checkpoint)
    if not os.path.isdir(ckpt):
        print(f"Why: checkpoint missing {ckpt}. Fix: train it first.")
        raise SystemExit(2)
    tok = AutoTokenizer.from_pretrained(ckpt, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(a.base, revision=a.revision,
                                                 trust_remote_code=True,
                                                 torch_dtype=torch.float32)
    model = PeftModel.from_pretrained(model, ckpt)
    if a.scale != 1.0:
        if a.scale <= 0:
            print("Why: --scale must be > 0. Fix: --scale 0.25")
            raise SystemExit(2)
        with torch.no_grad():
            for n, p in model.named_parameters():
                if "lora_B" in n:
                    p.mul_(a.scale)
        print(f"[merge] scaled lora_B by {a.scale}")
    if a.zero:
        with open(os.path.join(root, "runs", f"{a.checkpoint}.json"), encoding="utf-8") as f:
            rep = json.load(f)
        named = [(n, p) for n, p in model.named_parameters() if "lora_" in n]

        def key(n):
            m = re.search(r"layers\.(\d+)\..*?([qkvo]_proj)\.(lora_[AB])", n)
            return f"layers.{m.group(1)}.{m.group(2)}.{m.group(3)}" if m else n

        if a.zero == "all":
            targets = {n for n, _ in named}
        elif a.zero.startswith("topdec:"):
            k = int(a.zero.split(":")[1])
            ranked = sorted(rep["deltas"], key=lambda x: rep["deltas"][x], reverse=True)
            a_keys = [x for x in ranked if x.endswith(".lora_A")]
            b_keys = [x for x in ranked if x.endswith(".lora_B")]
            top = set(a_keys[:(k + 1) // 2] + b_keys[:k // 2])
            targets = {n for n, _ in named if key(n) in top}
        else:
            print("Why: --zero must be all or topdec:N. Fix: --zero all")
            raise SystemExit(2)
        with torch.no_grad():
            for n, p in named:
                if n in targets:
                    p.zero_()
        print(f"[merge] zeroed {len(targets)} adapter matrices ({a.zero})")
    model = model.merge_and_unload()
    out = os.path.join(root, "checkpoints", a.out)
    model.save_pretrained(out)
    tok.save_pretrained(out)
    print(f"[merge] wrote {out}")


if __name__ == "__main__":
    main()
