"""WSP mode-4 holdout scoring (sealed IDs only; human-gated wrapper enforces single run).
Usage: python eval/wsp4_score_holdout.py --gens runs/wsp/wsp4-holdout-<tag>.json --out runs/wsp/wsp4-score-<tag>-holdout.json
Reads sealed mode-4 holdout manifest for answers (prompts are in gens already), applies
the frozen loop detector, checks exact-match on math answers. Asserts every gens
id is a sealed mode-4 holdout ID; any probe/train ID here is exit 2.
"""
import argparse, json, os, re, collections

def loop_flags(text, hit=False):
    toks = text.split()
    grams = collections.Counter(tuple(toks[i:i+8]) for i in range(max(0, len(toks)-7)))
    rep8 = max(grams.values()) if grams else 0
    bigrams = [tuple(toks[i:i+2]) for i in range(max(0, len(toks)-1))]
    d2 = len(set(bigrams))/max(1, len(bigrams))
    sents = [s.strip() for s in re.split(r'[.\n]+', text) if len(s.strip().split()) >= 6]
    sentrep = max(collections.Counter(sents).values()) if sents else 0
    return {"rep8": rep8, "d2": round(d2, 3), "sentrep": sentrep, "loop": bool((rep8 >= 3) or hit or (d2 < 0.15 and len(toks) > 40) or (sentrep >= 3))}

def norm_num(s):
    s = str(s).strip()
    if "/" in s and re.fullmatch(r"-?\d+(\.\d+)?/-?\d+(\.\d+)?", s.replace(" ", "")):
        a, b = s.replace(" ", "").split("/")
        try: return float(a)/float(b)
        except Exception: return None
    m = re.search(r"-?\d+(\.\d+)?", s)
    return float(m.group(0)) if m else None

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gens", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    def rp(p): return p if os.path.isabs(p) else os.path.join(root, p)
    with open(rp(a.gens), encoding="utf-8") as _f:
        gens = json.load(_f)
    with open(rp(".sealed/wsp4-holdout.ids.json"), encoding="utf-8") as _f:
        sealed = json.load(_f)
    ans = {r["id"]: r.get("answer") for r in sealed.get("ids", [])}
    allowed = set(ans.keys())
    bad = [g.get("id") for g in gens.get("gens", []) if g.get("id") not in allowed]
    if bad:
        print(f"Why: non-holdout IDs {bad[:5]} in holdout scoring.");
        raise SystemExit(2)
    items, loops, exacts = [], 0, 0
    for g in gens.get("gens", []):
        gid, text = g.get("id"), g.get("text", "")
        f = loop_flags(text, bool(g.get("hit_max", False)))
        exp = norm_num(ans.get(gid, ""))
        got = None
        nums = re.findall(r"-?\d+(?:\.\d+)?", text.replace(",", ""))
        if nums and exp is not None:
            try: got = float(nums[-1])
            except Exception: got = None
        em = (abs(got-exp) < max(1e-6, abs(exp)*1e-6)) if (got is not None and exp is not None) else False
        if em and not f["loop"]: exacts += 1
        loops += 1 if f["loop"] else 0
        items.append({"id": gid, "loop": f["loop"], "rep8": f["rep8"], "d2": f["d2"], "sentrep": f["sentrep"], "exact": bool(em)})
    n = len(items)
    out = {"gens": a.gens, "model": gens.get("model"), "n": n, "loops": loops,
           "loop_rate": round(loops/max(1, n)*100, 1), "exact": exacts,
           "exact_rate": round(exacts/max(1, n)*100, 1) if n else None, "items": items}
    os.makedirs(os.path.dirname(rp(a.out)), exist_ok=True)
    with open(rp(a.out), "w", encoding="utf-8") as _f:
        json.dump(out, _f, indent=2)
    print(json.dumps({k: out[k] for k in ("n", "loops", "loop_rate", "exact", "exact_rate")}))

if __name__ == "__main__":
    main()
