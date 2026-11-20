"""Probe delta: 1 - cosine(base, candidate) over the frozen probe embeddings.
Probe change + movement = real; movement alone = memorization; probe alone = steering.
Usage: python analysts/probe_delta.py --candidate <merged-dir-or-hf-id>
"""
import argparse, json, os, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--candidate", required=True)
    ap.add_argument("--base", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    ap.add_argument("--embeddings", default=None)
    a = ap.parse_args()
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
        from peft import PeftModel
    except Exception as e:
        print(f"Why: training stack missing ({e}).")
        raise SystemExit(2)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    embeddings = a.embeddings or os.path.join(root, "runs", "probe", "base-embeddings.json")
    with open(embeddings, encoding="utf-8") as _f:
        frozen = json.load(_f)
    prompts = frozen["ids"]
    by_vec = {pid: vec for pid, vec in zip(frozen["ids"], frozen["vectors"])}
    import subprocess
    sys.path.insert(0, os.path.join(root, "scripts"))
    from duck_root import suite_path as pinned_suite
    url = "file:///" + pinned_suite(root).replace("\\", "/")
    js = ("const IDS=" + json.dumps(prompts) + ";import('" + url + "').then(m=>console.log(JSON.stringify("
          "m.PROMPTS.filter(p=>IDS.includes(p.id)).map(p=>[p.id,p.prompt]))))")
    rows = dict(json.loads(subprocess.run(["node", "-e", js], capture_output=True,
                                          text=True, check=True, timeout=120).stdout))
    base_id = a.base
    tok = AutoTokenizer.from_pretrained(base_id, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(base_id, trust_remote_code=True,
                                                 torch_dtype=torch.float32)
    if os.path.isfile(os.path.join(a.candidate, "adapter_model.safetensors")):
        model = PeftModel.from_pretrained(model, a.candidate)
        model = model.merge_and_unload()
    elif a.candidate != base_id:
        model = AutoModelForCausalLM.from_pretrained(a.candidate, trust_remote_code=True,
                                                     torch_dtype=torch.float32)
    model.eval()
    import math
    shifts = []
    with torch.no_grad():
        for pid in frozen["ids"]:
            b = tok(rows[pid], return_tensors="pt", truncation=True, max_length=512)
            h = model(**b, output_hidden_states=True).hidden_states[-1][0]
            mask = b["attention_mask"][0].unsqueeze(-1)
            v = (h * mask).sum(0) / mask.sum()
            u = torch.tensor(by_vec[pid])
            shifts.append(1 - torch.nn.functional.cosine_similarity(v, u, dim=0).item())
    mean_shift = sum(shifts) / len(shifts)
    print(json.dumps({"items": len(shifts), "mean_cosine_shift": round(mean_shift, 5),
                      "max_shift": round(max(shifts), 5)}, indent=2))

if __name__ == "__main__":
    main()
