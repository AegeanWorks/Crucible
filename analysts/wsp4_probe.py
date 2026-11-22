"""WSP mode-4 probe: univariate two-sided AUC per top-100 unit + shuffle control.
Input: wsp4-diffs.json (top100) + gens traces + wsp4 probe manifest. Labels are
EXACT-FAIL (same rule as wsp4_diff: wrong number, unparseable, or loop) on
exact-scored items only. For each top unit, recomputes the unit activation per
trace via HF forward passes (mean-pooled), then AUC(exact-fail vs activation).
Two-sided: strength = max(AUC, 1-AUC); pass requires strength > 0.70 with the
shuffle control < 0.60 on the SAME side. Direction reported per unit; only
positive-d (fail-elevated, removal-type) passers are edit candidates (D4-3).
Usage: python analysts/wsp4_probe.py --diffs runs/wsp/wsp4-diffs.json --gens runs/wsp/wsp4-probe-base.json --probe data/wsp4-probe.manifest.json --out runs/wsp/wsp4-probe-auc.json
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

def norm_num(s):
    s = str(s).strip()
    if "/" in s and re.fullmatch(r"-?\d+(\.\d+)?/-?\d+(\.\d+)?", s.replace(" ", "")):
        a, b = s.replace(" ", "").split("/")
        try: return float(a)/float(b)
        except Exception: return None
    m = re.search(r"-?\d+(\.\d+)?", s)
    return float(m.group(0)) if m else None

def exact_match(expected, text):
    if expected is None: return None
    exp = norm_num(expected)
    if exp is None: return None
    nums = re.findall(r"-?\d+(?:\.\d+)?", text.replace(",", ""))
    if not nums: return False
    try: got = float(nums[-1])
    except Exception: return False
    return abs(got - exp) < max(1e-6, abs(exp)*1e-6)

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
    if probe.get("kind") != "math-exact":
        print(f"Why: manifest kind is {probe.get('kind')!r}, expected 'math-exact'.");
        raise SystemExit(2)
    if diffs.get("kind") != "math-exact":
        print(f"Why: diffs kind is {diffs.get('kind')!r}, expected 'math-exact'.");
        raise SystemExit(2)
    allowed = set([m["id"] for m in probe.get("math", [])] + [s["id"] for s in probe.get("sanity", [])])
    bad = [g.get("id") for g in gens.get("gens", []) if g.get("id") not in allowed]
    if bad:
        print(f"Why: non-wsp4-probe IDs {bad[:5]}. Analysts never see holdout.");
        raise SystemExit(2)
    ans = {m["id"]: m.get("answer") for m in probe.get("math", [])}
    ans.update({s["id"]: s.get("answer") for s in probe.get("sanity", [])})
    labels, texts = [], []
    for g in gens.get("gens", []):
        em = exact_match(ans.get(g.get("id")), g.get("text", ""))
        if em is None:
            continue
        labels.append(not (em and not loop_of(g.get("text", ""), bool(g.get("hit_max", False)))))
        texts.append(g.get("text", ""))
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
        if ra >= 0.5:
            strength, s_shuf, side = ra, sa, "fail"
        else:
            strength, s_shuf, side = 1 - ra, 1 - sa, "pass"
        ok = bool(strength > 0.70 and s_shuf < 0.60)
        rows.append({"layer": t["layer"], "unit": t["unit"], "d": t["d"],
                     "direction": t.get("direction", "removal" if t["d"] > 0 else "suppressed"),
                     "auc": round(ra, 4), "auc_shuffle": round(sa, 4),
                     "strength": round(strength, 4), "side": side,
                     "candidate": bool(ok and t["d"] > 0),
                     "pass": ok})
    rows.sort(key=lambda r: r["strength"], reverse=True)
    n_pass = sum(1 for r in rows if r["pass"])
    n_cand = sum(1 for r in rows if r["candidate"])
    out = {"kind": "math-exact", "n": len(labels), "n_fail": sum(labels),
           "units_tested": len(rows), "pass": n_pass, "candidates": n_cand,
           "rows": rows}
    os.makedirs(os.path.dirname(rp(a.out)), exist_ok=True)
    with open(rp(a.out), "w", encoding="utf-8") as _f:
        json.dump(out, _f, indent=2)
    print(json.dumps({"units_tested": len(rows), "pass": n_pass,
                      "candidates": n_cand,
                      "top": rows[0] if rows else None}))

if __name__ == "__main__":
    main()
