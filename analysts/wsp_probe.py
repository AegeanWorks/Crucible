"""WSP probe: univariate AUC per top-100 unit + shuffle control (no multivariate overfit).
Input: diffs.json (top100) + gens traces + probe manifest. For each top unit,
recomputes the unit activation per trace via HF forward passes (mean-pooled),
then AUC(loop vs activation). Shuffle-label AUC must be <0.60 while real >0.70.
Usage: python analysts/wsp_probe.py --diffs runs/wsp/diffs.json --gens runs/wsp/probe-base.json --probe data/wsp-probe.manifest.json --out runs/wsp/probe.json
"""
import argparse, json, os, re, collections, random

def loop_of(text, max_tokens_hit=False):
    toks = text.split()
    grams = collections.Counter(tuple(toks[i:i+8]) for i in range(max(0, len(toks)-7)))
    rep8 = max(grams.values()) if grams else 0
    bigrams = [tuple(toks[i:i+2]) for i in range(max(0, len(toks)-1))]
    d2 = len(set(bigrams))/max(1, len(bigrams))
    sents = [s.strip() for s in re.split(r'[.\n]+', text) if len(s.strip().split()) >= 6]
    sentrep = max(collections.Counter(sents).values()) if sents else 0
    return (rep8 >= 3) or max_tokens_hit or (d2 < 0.15 and len(toks) > 40) or (sentrep >= 3)

def auc(labels, scores):
    # Mann-Whitney pairwise: P(score_fail > score_pass) + 0.5 P(tie)
    f = [s for l, s in zip(labels, scores) if l]; p = [s for l, s in zip(labels, scores) if not l]
    if not f or not p: return 0.5
    win = tie = 0
    for a in f:
        for b in p:
            if a > b: win += 1
            elif a == b: tie += 1
    return (win + 0.5*tie)/(len(f)*len(p))

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--diffs", required=True)
    ap.add_argument("--gens", required=True)
    ap.add_argument("--probe", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    a = ap.parse_args()
    import torch
    from transformers import AutoTokenizer, AutoModelForCausalLM
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    def rp(p): return p if os.path.isabs(p) else os.path.join(root, p)
    with open(rp(a.diffs), encoding="utf-8") as _f:
        diffs = json.load(_f)
    with open(rp(a.gens), encoding="utf-8") as _f:
        gens = json.load(_f)
    with open(rp(a.probe), encoding="utf-8") as _f:
        probe = json.load(_f)
    allowed = set([m["id"] for m in probe.get("math", [])] + [c["id"] for c in probe.get("calibration", [])] + [s["id"] for s in probe.get("sanity", [])])
    duck_allowed = set([c.get("duckId") for c in probe.get("calibration", []) if c.get("duckId")])
    bad = [g.get("id") for g in gens.get("gens", []) if g.get("id") not in allowed and g.get("id") not in duck_allowed]
    if bad:
        print(f"Why: non-probe IDs {bad[:5]}. Analysts never see holdout.");
        raise SystemExit(2)
    labels = [loop_of(g.get("text", ""), bool(g.get("hit_max", False))) for g in gens.get("gens", [])]
    texts = [g.get("text", "") for g in gens.get("gens", [])]
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None: tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True, torch_dtype=torch.float32)
    model.eval()
    top = diffs["top100"]
    L, H = diffs["layers"], diffs["hidden"]
    # collect per-trace vectors for top units only
    acts = []  # n x 100
    with torch.no_grad():
        for text in texts:
            b = tok(text, return_tensors="pt", truncation=True, max_length=512)
            h = model(**b, output_hidden_states=True).hidden_states
            row = []
            for t in top:
                v = h[t["layer"]+1][0]
                mask = b["attention_mask"][0].unsqueeze(-1)
                m = (v * mask).sum(0) / mask.sum()
                row.append(m[t["unit"]].item())
            acts.append(row)
    random.seed(999)
    shuf = labels[:]; random.shuffle(shuf)
    rows = []
    for j, t in enumerate(top):
        scores = [r[j] for r in acts]
        ra, sa = auc(labels, scores), auc(shuf, scores)
        rows.append({"layer": t["layer"], "unit": t["unit"], "d": t["d"],
                     "auc": round(ra, 4), "auc_shuffle": round(sa, 4),
                     "pass": bool(ra > 0.70 and sa < 0.60)})
    rows.sort(key=lambda r: r["auc"], reverse=True)
    n_pass = sum(1 for r in rows if r["pass"])
    out = {"n": len(labels), "n_fail": sum(labels), "units_tested": len(rows),
           "pass": n_pass, "rows": rows[:50]}
    os.makedirs(os.path.dirname(rp(a.out)), exist_ok=True)
    with open(rp(a.out), "w", encoding="utf-8") as _f:
        json.dump(out, _f, indent=2)
    print(json.dumps({"units_tested": len(rows), "pass": n_pass,
                      "top": rows[0] if rows else None}))

if __name__ == "__main__":
    main()
