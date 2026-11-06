"""WSP mode-2 holdout scoring (sealed IDs only; human-gated wrapper enforces single run).
Usage: python eval/wsp2_score_holdout.py --gens runs/wsp/wsp2-holdout-<tag>.json --out runs/wsp/wsp2-score-<tag>-holdout.json
Reads the sealed mode-2 holdout for verbatim answers (prompts are in gens already),
applies the frozen loop detector, checks verbatim containment. Asserts every gens
id is a sealed mode-2 holdout ID; any probe/train/mode-1 ID here is exit 2.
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

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gens", required=True)
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    def rp(p): return p if os.path.isabs(p) else os.path.join(root, p)
    with open(rp(a.gens), encoding="utf-8") as _f:
        gens = json.load(_f)
    with open(rp(".sealed/wsp2-holdout.ids.json"), encoding="utf-8") as _f:
        sealed = json.load(_f)
    if sealed.get("kind") != "verbatim-copy":
        print(f"Why: sealed kind is {sealed.get('kind')!r}, expected 'verbatim-copy'. Fix: freeze mode-2 first.");
        raise SystemExit(2)
    ans = {r["id"]: r.get("answer") for r in sealed.get("ids", [])}
    allowed = set(ans.keys())
    bad = [g.get("id") for g in gens.get("gens", []) if g.get("id") not in allowed]
    if bad:
        print(f"Why: non-wsp2-holdout IDs {bad[:5]} in holdout scoring.");
        raise SystemExit(2)
    items, loops, exacts = [], 0, 0
    for g in gens.get("gens", []):
        gid, text = g.get("id"), g.get("text", "")
        f = loop_flags(text, bool(g.get("hit_max", False)))
        em = (ans.get(gid) in (text or ""))
        if em and not f["loop"]: exacts += 1
        loops += 1 if f["loop"] else 0
        items.append({"id": gid, "loop": f["loop"], "rep8": f["rep8"], "d2": f["d2"], "sentrep": f["sentrep"], "exact": bool(em)})
    n = len(items)
    fails = sum(1 for i in items if i["loop"] or not i["exact"])
    out = {"gens": a.gens, "model": gens.get("model"), "n": n, "loops": loops,
           "loop_rate": round(loops/max(1, n)*100, 1), "exact": exacts,
           "exact_rate": round(exacts/max(1, n)*100, 1) if n else None,
           "fail": fails, "fail_rate": round(fails/max(1, n)*100, 1), "items": items}
    os.makedirs(os.path.dirname(rp(a.out)), exist_ok=True)
    with open(rp(a.out), "w", encoding="utf-8") as _f:
        json.dump(out, _f, indent=2)
    print(json.dumps({k: out[k] for k in ("n", "loops", "loop_rate", "exact", "exact_rate", "fail", "fail_rate")}))

if __name__ == "__main__":
    main()
