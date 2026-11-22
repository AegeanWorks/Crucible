"""WSP mode-4 holdout generation via HF directly (all variants, same precision, no converter on box).
Reads sealed mode-4 holdout (prompts+answers) — call ONLY from the human-gated holdout pipeline,
never from analysts. Generates greedy per configs/wsp.yaml, writes gens with hit_max.
Usage: python eval/wsp4_gen_holdout_hf.py --model <hf-id-or-local-dir> --tag base --max-tokens 256
Writes runs/wsp/wsp4-holdout-<tag>.json (gitignored). Slow on CPU; run in background.
"""
import argparse, json, os

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", required=True)
    ap.add_argument("--tag", required=True)
    ap.add_argument("--max-tokens", type=int, default=256)
    a = ap.parse_args()
    if os.environ.get("WSP4_APPROVER") != "human":
        print("Why: mode-4 holdout generation needs a human approver; WSP4_APPROVER is not 'human'.")
        print("Fix: the owner sets $env:WSP4_APPROVER = 'human' for this one generation run.")
        raise SystemExit(2)
    import torch
    from transformers import AutoTokenizer, AutoModelForCausalLM
    torch.set_num_threads(8)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    with open(os.path.join(root, ".sealed", "wsp4-holdout.ids.json"), encoding="utf-8") as _f:
        sealed = json.load(_f)
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None: tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True, torch_dtype=torch.float32)
    model.eval()
    gens = []
    import torch as T
    with T.no_grad():
        for row in sealed.get("ids", []):
            msgs = [{"role": "user", "content": row["prompt"]}]
            txt = tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True)
            inp = tok(txt, return_tensors="pt")
            gen = model.generate(**inp, max_new_tokens=a.max_tokens, do_sample=False,
                                 pad_token_id=tok.eos_token_id, eos_token_id=tok.eos_token_id)
            new = gen[0][inp["input_ids"].shape[1]:]
            text = tok.decode(new, skip_special_tokens=True)
            gens.append({"id": row["id"], "text": text, "hit_max": bool(new.shape[0] >= a.max_tokens)})
            print(f"[gen:{a.tag}] {row['id']} len={new.shape[0]}", flush=True)
    os.makedirs(os.path.join(root, "runs", "wsp"), exist_ok=True)
    with open(os.path.join(root, "runs", "wsp", f"wsp4-holdout-{a.tag}.json"), "w", encoding="utf-8") as _f:
        json.dump({"model": a.model, "tag": a.tag, "gens": gens}, _f, indent=2)
    print(f"[gen:{a.tag}] wrote {len(gens)}")

if __name__ == "__main__":
    main()
