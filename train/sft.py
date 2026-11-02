"""Real LoRA smoke/full training (torch-gated).
Corpus rule: --smoke trains on a tiny built-in synthetic set (NOT ModelDuck
items, so leakage is impossible) to prove the loop; --train uses only
data/train.manifest.json IDs with teacher completions verified against the
suite's jsTests checks (see ADR-004). Train IDs never include holdout.
Usage: python train/sft.py --smoke --steps 20 --seed 20261102
"""
import argparse, hashlib, json, os, sys

def need():
    try:
        import torch, transformers, peft  # noqa: F401
        return True
    except Exception as e:
        print(f"Why: training stack missing ({e}).")
        print("Fix: pip install -r requirements.txt, pin HF revision in configs/base.yaml, re-run.")
        return False

SYNTHETIC = [
    ("Write a JavaScript function named double that takes a number and returns twice its value. Reply with code only.",
     "function double(x) { return x * 2; }"),
    ("Write a JavaScript function named isEven that takes an integer and returns true when it is even. Reply with code only.",
     "function isEven(n) { return n % 2 === 0; }"),
    ("Write a JavaScript function named greet that takes a name and returns 'hello ' plus the name. Reply with code only.",
     "function greet(name) { return 'hello ' + name; }"),
]

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--steps", type=int, default=20)
    ap.add_argument("--seed", type=int, default=20261102)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    a = ap.parse_args()
    if not a.smoke:
        print("Only --smoke is wired this stage; --train needs teacher completions (ADR-004).")
        raise SystemExit(2)
    if not need():
        raise SystemExit(2)
    import torch
    from transformers import AutoModelForCausalLM, AutoTokenizer
    from peft import LoraConfig, get_peft_model

    torch.manual_seed(a.seed)
    print(f"[sft] loading {a.model} (CPU)...", flush=True)
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True,
                                                torch_dtype=torch.float32)
    cfg = LoraConfig(r=16, lora_alpha=32, lora_dropout=0.05,
                     target_modules=["q_proj", "k_proj", "v_proj", "o_proj"],
                     task_type="CAUSAL_LM")
    model = get_peft_model(model, cfg)
    model.train()
    opt = torch.optim.AdamW(model.parameters(), lr=2e-4)
    texts = [f"### Instruction:\n{i}\n\n### Response:\n{o}{tok.eos_token}" for i, o in SYNTHETIC]
    batch = tok(texts, return_tensors="pt", padding=True, truncation=True, max_length=128)
    labels = batch["input_ids"].clone()
    first = None
    for step in range(a.steps):
        opt.zero_grad()
        out = model(input_ids=batch["input_ids"], attention_mask=batch["attention_mask"], labels=labels)
        loss = out.loss
        if step == 0:
            first = loss.item()
        loss.backward()
        opt.step()
        if (step + 1) % 5 == 0 or step == 0:
            print(f"[sft] step {step + 1}/{a.steps} loss {loss.item():.4f}", flush=True)
    last = loss.item()
    os.makedirs("checkpoints/sft-smoke", exist_ok=True)
    model.save_pretrained("checkpoints/sft-smoke")
    tok.save_pretrained("checkpoints/sft-smoke")
    # Per-layer adapter delta norms (base has no LoRA: delta == adapter weight norm).
    # Key keeps layer granularity: layers.N.<module>.lora_A/B.
    import re
    deltas = {}
    for n, p in model.named_parameters():
        if "lora_" in n and p.requires_grad:
            m = re.search(r"layers\.(\d+)\..*?([qkvo]_proj)\.(lora_[AB])", n)
            key = f"layers.{m.group(1)}.{m.group(2)}.{m.group(3)}" if m else n
            deltas[key] = round(float(p.detach().norm().item()), 6)
    os.makedirs("runs", exist_ok=True)
    report = {"steps": a.steps, "seed": a.seed, "model": a.model,
              "first_loss": round(first, 4), "last_loss": round(last, 4),
              "moved": last < first, "simulator": False,
              "deltas": deltas,
              "sha256": hashlib.sha256(json.dumps(deltas, sort_keys=True).encode()).hexdigest()}
    json.dump(report, open("runs/sft-smoke.json", "w"), indent=2)
    back = json.load(open("runs/sft-smoke.json"))
    assert back["sha256"] == report["sha256"], "report round-trip failed"
    assert back["moved"], "loss did not move"
    print(json.dumps({k: back[k] for k in ("steps", "first_loss", "last_loss", "moved")}, indent=2))

if __name__ == "__main__":
    main()
