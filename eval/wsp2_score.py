"""WSP mode-2 scorer: loop detector + verbatim-exact (frozen thresholds).
Usage:
  python eval/wsp2_score.py --gens runs/wsp/wsp2-probe-base.json --probe data/wsp2-probe.manifest.json
Reads gens {gens:[{id,text}]}, applies the shared loop detector, checks verbatim
answers where available (copy probe has exact expected strings; sanity keeps
its own answers). Writes <gens>.score.json with loop_rate, fail_rate
(loop OR not-exact), per-item flags.
Mode-2 probe-side only: asserts every gens id is in the wsp2 probe manifest;
any other ID is rejected with exit 2 (never score holdout here).
"""
import argparse, json, os, re, sys, collections

def loop_flags(text, max_tokens_hit=False):
    toks = text.split()
    grams = collections.Counter(tuple(toks[i:i+8]) for i in range(max(0, len(toks)-7)))
    rep8 = max(grams.values()) if grams else 0
    bigrams = [tuple(toks[i:i+2]) for i in range(max(0, len(toks)-1))]
    d2 = len(set(bigrams))/max(1, len(bigrams))
    sents = [s.strip() for s in re.split(r'[.\n]+', text) if len(s.strip().split()) >= 6]
    sentrep = max(collections.Counter(sents).values()) if sents else 0
    is_loop = (rep8 >= 3) or max_tokens_hit or (d2 < 0.15 and len(toks) > 40) or (sentrep >= 3)
    return {"rep8": rep8, "d2": round(d2, 3), "sentrep": sentrep, "loop": bool(is_loop), "ntok": len(toks)}

def verbatim_match(expected, text):
    if expected is None: return None
    return expected in (text or "")

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--gens", required=True)
    ap.add_argument("--probe", required=True)
    a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    def rp(p): return p if os.path.isabs(p) else os.path.join(root, p)
    with open(rp(a.gens), encoding="utf-8") as _f:
        gens = json.load(_f)
    with open(rp(a.probe), encoding="utf-8") as _f:
        probe = json.load(_f)
    if probe.get("kind") != "verbatim-copy":
        print(f"Why: manifest kind is {probe.get('kind')!r}, expected 'verbatim-copy'. Fix: pass data/wsp2-probe.manifest.json.")
        raise SystemExit(2)
    allowed = set([m["id"] for m in probe.get("math", [])] + [s["id"] for s in probe.get("sanity", [])])
    ans = {m["id"]: m.get("answer") for m in probe.get("math", [])}
    ans.update({s["id"]: s.get("answer") for s in probe.get("sanity", [])})
    san_ids = set([s["id"] for s in probe.get("sanity", [])])
    bad = [g.get("id") for g in gens.get("gens", []) if g.get("id") not in allowed]
    if bad:
        print(f"Why: gens contain non-wsp2-probe IDs {bad[:5]}; mode-2 holdout scoring uses eval/wsp2_score_holdout.sh only.")
        raise SystemExit(2)
    items, loops, exacts, exact_n = [], 0, 0, 0
    san_loops, san_n = 0, 0
    for g in gens.get("gens", []):
        gid, text = g.get("id"), g.get("text", "")
        hit = bool(g.get("hit_max", False))
        f = loop_flags(text, hit)
        em = verbatim_match(ans.get(gid), text)
        if em is not None: exact_n += 1; exacts += 1 if em and not f["loop"] else 0
        loops += 1 if f["loop"] else 0
        if gid in san_ids:
            san_n += 1; san_loops += 1 if f["loop"] else 0
        items.append({"id": gid, "loop": f["loop"], "rep8": f["rep8"], "d2": f["d2"], "sentrep": f["sentrep"], "exact": em})
    n = len(items)
    fails = sum(1 for i in items if i["loop"] or not i["exact"])
    out = {"gens": a.gens, "n": n, "loops": loops,
           "loop_rate": round(loops/max(1, n)*100, 1),
           "sanity_n": san_n, "sanity_loops": san_loops,
           "sanity_loop_rate": round(san_loops/max(1, san_n)*100, 1) if san_n else None,
           "exact": exacts, "exact_n": exact_n,
           "exact_rate": round(exacts/max(1, exact_n)*100, 1) if exact_n else None,
           "fail": fails, "fail_rate": round(fails/max(1, n)*100, 1),
           "items": items}
    with open(rp(a.gens) + ".score.json", "w", encoding="utf-8") as f: json.dump(out, f, indent=2)
    print(json.dumps({k: out[k] for k in ("n", "loops", "loop_rate", "sanity_n", "sanity_loops", "sanity_loop_rate", "exact", "exact_n", "exact_rate", "fail", "fail_rate")}))

if __name__ == "__main__":
    main()
