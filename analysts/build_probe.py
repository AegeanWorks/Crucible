"""Frozen probe embeddings for the probe job (train comprehension IDs only).
Embeds each prompt with the base HF model (mean-pooled last hidden state),
saves float32 matrix to runs/probe/ (gitignored) and commits only the manifest
(IDs, model, sha256) to data/probe.manifest.json. The delta after training is
1 - cosine(base, candidate) averaged over items: probe change with movement =
real; probe change alone = steering.
Usage: python analysts/build_probe.py [--model HuggingFaceTB/SmolLM2-135M-Instruct]
"""
import argparse, hashlib, json, os, sys

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    ap.add_argument("--manifest-out", default=None,
                    help="manifest path (default data/probe.manifest.json)")
    ap.add_argument("--embeddings-out", default=None,
                    help="embeddings path (default runs/probe/base-embeddings.json)")
    a = ap.parse_args()
    try:
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer
    except Exception as e:
        print(f"Why: training stack missing ({e}).");
        print("Fix: pip install -r requirements.txt, re-run.")
        raise SystemExit(2)
    import urllib.request
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    manifest_out = a.manifest_out or os.path.join(root, "data", "probe.manifest.json")
    embeddings_out = a.embeddings_out or os.path.join(root, "runs", "probe", "base-embeddings.json")
    with open(os.path.join(root, "data", "train.manifest.json"), encoding="utf-8") as _f:
        train_ids = json.load(_f)["trainIds"]["comprehension"]
    sys.path.insert(0, os.path.join(root, "scripts"))
    from duck_root import suite_path as pinned_suite
    suite_url = "file:///" + pinned_suite(root).replace("\\", "/")
    import subprocess
    js = ("import('" + suite_url + "').then(m=>console.log(JSON.stringify("
          "m.PROMPTS.filter(p=>IDS.includes(p.id)).map(p=>[p.id,p.prompt]))))")
    js = "const IDS=" + json.dumps(train_ids) + ";" + js
    prompts = json.loads(subprocess.run(["node", "-e", js], capture_output=True, text=True,
                                        check=True, timeout=120).stdout)
    print(f"[probe] embedding {len(prompts)} train comprehension prompts with {a.model}", flush=True)
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None:
        tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True,
                                                torch_dtype=torch.float32)
    model.eval()
    vecs, ids = [], []
    with torch.no_grad():
        for pid, text in prompts:
            b = tok(text, return_tensors="pt", truncation=True, max_length=512)
            h = model(**b, output_hidden_states=True).hidden_states[-1][0]
            mask = b["attention_mask"][0].unsqueeze(-1)
            v = (h * mask).sum(0) / mask.sum()
            vecs.append(v.tolist())
            ids.append(pid)
    os.makedirs(os.path.dirname(embeddings_out), exist_ok=True)
    raw = json.dumps({"ids": ids, "vectors": vecs})
    with open(embeddings_out, "w", encoding="utf-8") as _f:
        _f.write(raw)
    sha = hashlib.sha256(raw.encode()).hexdigest()
    with open(manifest_out, "w", encoding="utf-8") as _f:
        json.dump({"schema": 1, "model": a.model, "items": len(ids), "ids": ids, "sha256": sha}, _f, indent=2)
    print(f"[probe] {len(ids)} embeddings sha {sha[:16]}")

if __name__ == "__main__":
    main()
