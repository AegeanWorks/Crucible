"""WSP mode-4 HF-direct generation: one variant per run, wsp4 probe IDs only, never sealed.
Usage: python eval/wsp4_gen_hf.py --tag base --manifest data/wsp4-probe.manifest.json [--threads 7] [--limit 5]
Variants: base = HF repo id; anything else = runs/wsp/edited/<tag>/ dir (tags carry the wsp4- prefix).
Writes runs/wsp/wsp4-hf-full-<tag>.json (gitignored). Skips if exists. Greedy max 256.
"""
import argparse, json, os, torch
from transformers import AutoTokenizer, AutoModelForCausalLM

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--tag", required=True)
    ap.add_argument("--manifest", default="data/wsp4-probe.manifest.json")
    ap.add_argument("--threads", type=int, default=7)
    ap.add_argument("--limit", type=int, default=None)
    a = ap.parse_args()
    torch.set_num_threads(a.threads)
    torch.set_num_interop_threads(1)
    with open(os.path.join(ROOT, a.manifest), encoding="utf-8") as _f:
        probe = json.load(_f)
    if probe.get("kind") != "math-exact":
        print(f"Why: manifest kind is {probe.get('kind')!r}, expected 'math-exact'.");
        raise SystemExit(2)
    items = [{"id": m["id"], "prompt": m["prompt"]} for m in probe["math"]]
    items += [{"id": s["id"], "prompt": s["prompt"]} for s in probe.get("sanity", [])]
    if a.limit is not None:
        items = items[:a.limit]
        tag = f"{a.tag}-pilot{a.limit}"
    else:
        tag = a.tag
    outp = os.path.join(ROOT, "runs", "wsp", f"wsp4-hf-full-{tag}.json")
    if os.path.exists(outp):
        print(f"[{tag}] exists, skip", flush=True)
        return
    if a.tag == "base":
        mdir = "HuggingFaceTB/SmolLM2-135M-Instruct"
    else:
        # Shared edited-weights root with modes 1-3 (tags carry the wsp4- prefix).
        mdir = os.path.join(ROOT, "runs", "wsp", "edited", a.tag)
        if not os.path.isdir(mdir):
            print(f"Why: edited dir {mdir} missing; apply the spec first.");
            raise SystemExit(2)
    tok = AutoTokenizer.from_pretrained(mdir, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(mdir, trust_remote_code=True, torch_dtype=torch.float32)
    model.eval()
    gens = []
    import torch as T
    with T.no_grad():
        for row in items:
            msgs = [{"role": "user", "content": row["prompt"]}]
            txt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
            inp = tok(txt, return_tensors="pt")
            gen = model.generate(**inp, max_new_tokens=256, do_sample=False,
                                 pad_token_id=tok.eos_token_id, eos_token_id=tok.eos_token_id)
            new = gen[0][inp["input_ids"].shape[1]:]
            gens.append({"id": row["id"], "text": tok.decode(new, skip_special_tokens=True),
                         "hit_max": bool(new.shape[0] >= 256)})
            print(f"[{tag}] {row['id']} len={int(new.shape[0])}", flush=True)
    with open(outp, "w", encoding="utf-8") as _f:
        json.dump({"model": mdir, "tag": tag, "max_tokens": 256, "threads": a.threads, "gens": gens}, _f, indent=2)
    print(f"[{tag}] wrote {len(gens)}", flush=True)

if __name__ == "__main__":
    main()
