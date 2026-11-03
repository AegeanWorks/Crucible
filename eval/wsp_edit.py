"""WSP direct edit: zero (primary) k columns in the modal MLP down_proj layer.
No gradients, no training loop. Saves edited safetensors OUTSIDE the repo
(runs/wsp/edited/, gitignored) and prints the edit spec + SHA256 for the ledger.
Usage: python eval/wsp_edit.py --cols 201,77 --layer 14 --value zero --tag edited
  --cols: comma-separated down_proj column indices (intermediate dim, max 1536)
  --layer: 0-29 (modal layer from wsp_patch.py)
  --value: zero | mean | scaled_0.1 (mean/scaled use row-average fallback; zero needs nothing)
Writes runs/wsp/edited/<tag>/model.safetensors + edit.json (spec, old norms, hashes).
"""
import argparse, json, os, hashlib

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cols", required=True)
    ap.add_argument("--layer", type=int, required=True)
    ap.add_argument("--value", default="zero", choices=["zero", "mean", "scaled_0.1"])
    ap.add_argument("--tag", required=True)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    a = ap.parse_args()
    try:
        cols = sorted(set(int(x) for x in a.cols.split(",") if x.strip() != ""))
    except ValueError:
        print("Why: --cols must be comma-separated integers. Fix: --cols 201,77 --layer 14 --tag edited")
        raise SystemExit(2)
    if not (0 <= a.layer <= 29 and cols and all(0 <= c < 1536 for c in cols) and len(cols) <= 16):
        print("Why: invalid edit spec (need 0<=layer<=29, 1-16 cols, each 0<=col<1536). Fix: --cols 201,77 --layer 14 --tag edited")
        raise SystemExit(2)
    import torch
    from transformers import AutoTokenizer, AutoModelForCausalLM
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    outdir = os.path.join(root, "runs", "wsp", "edited", a.tag)
    os.makedirs(outdir, exist_ok=True)
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True, torch_dtype=torch.float32)
    W = model.model.layers[a.layer].mlp.down_proj.weight.data
    old_norms = {str(c): round(W[:, c].norm().item(), 6) for c in cols}
    if a.value == "zero":
        W[:, cols] = 0.0
    elif a.value == "scaled_0.1":
        W[:, cols] *= 0.1
    else:
        col_mean = W.mean(dim=1, keepdim=True)
        for c in cols: W[:, c] = col_mean[:, 0]
    model.save_pretrained(outdir)
    tok.save_pretrained(outdir)
    # hash
    import glob
    h = hashlib.sha256()
    for f in sorted(glob.glob(os.path.join(outdir, "*.safetensors"))):
        with open(f, "rb") as fh:
            for ch in iter(lambda: fh.read(1 << 20), b""): h.update(ch)
    spec = {"model": a.model, "layer": a.layer, "matrix": "mlp.down_proj", "cols": cols,
            "value": a.value, "old_col_norms": old_norms, "sha256": h.hexdigest()}
    with open(os.path.join(outdir, "edit.json"), "w", encoding="utf-8") as _f:
        json.dump(spec, _f, indent=2)
    print(json.dumps(spec, indent=2))

if __name__ == "__main__":
    main()
