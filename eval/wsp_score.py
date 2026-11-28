"""WSP loop detector + math exact-match (frozen thresholds from configs/wsp.yaml).
Usage:
  python eval/wsp_score.py --gens runs/wsp/probe-base.json --probe data/wsp-probe.manifest.json
Reads gens {gens:[{id,text}]}, applies loop detector, checks math answers where
available (probe math has answers; calibration scored via suite separately).
Writes <gens>.score.json with loop_rate, exact_rate, per-item flags.
Train/probe-side only: asserts every gens id is in the probe manifest (or the
3 calibration duck IDs); any other ID is rejected with exit 2 (never score holdout here).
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
    # last number in text is the boxed answer proxy
    nums = re.findall(r"-?\d+(?:\.\d+)?", text.replace(",", ""))
    if not nums: return False
    try: got = float(nums[-1])
    except Exception: return False
    # fraction expected: compare float with tolerance
    return abs(got - exp) < max(1e-6, abs(exp)*1e-6)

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
    allowed = set([m["id"] for m in probe.get("math", [])] + [c["id"] for c in probe.get("calibration", [])] + [s["id"] for s in probe.get("sanity", [])])
    # calibration gens use duck IDs; allow those too when probe maps them
    duck_allowed = set([c.get("duckId") for c in probe.get("calibration", []) if c.get("duckId")])
    ans = {m["id"]: m.get("answer") for m in probe.get("math", [])}
    ans.update({s["id"]: s.get("answer") for s in probe.get("sanity", [])})
    san_ids = set([s["id"] for s in probe.get("sanity", [])])
    bad = [g.get("id") for g in gens.get("gens", []) if g.get("id") not in allowed and g.get("id") not in duck_allowed]
    if bad:
        print(f"Why: gens contain non-probe IDs {bad[:5]}; holdout scoring uses eval/wsp_score_holdout.sh only.")
        raise SystemExit(2)
    items, loops, exacts, exact_n = [], 0, 0, 0
    san_loops, san_n = 0, 0
    for g in gens.get("gens", []):
        gid, text = g.get("id"), g.get("text", "")
        hit = bool(g.get("hit_max", False))
        f = loop_flags(text, hit)
        em = exact_match(ans.get(gid), text)
        if em is not None: exact_n += 1; exacts += 1 if em and not f["loop"] else 0
        loops += 1 if f["loop"] else 0
        if gid in san_ids:
            san_n += 1; san_loops += 1 if f["loop"] else 0
        items.append({"id": gid, "loop": f["loop"], "rep8": f["rep8"], "d2": f["d2"], "sentrep": f["sentrep"], "exact": em})
    n = len(items)
    out = {"gens": a.gens, "n": n, "loops": loops,
           "loop_rate": round(loops/max(1, n)*100, 1),
           "sanity_n": san_n, "sanity_loops": san_loops,
           "sanity_loop_rate": round(san_loops/max(1, san_n)*100, 1) if san_n else None,
           "exact": exacts, "exact_n": exact_n,
           "exact_rate": round(exacts/max(1, exact_n)*100, 1) if exact_n else None,
           "items": items}
    with open(rp(a.gens) + ".score.json", "w", encoding="utf-8") as f: json.dump(out, f, indent=2)
    print(json.dumps({k: out[k] for k in ("n", "loops", "loop_rate", "sanity_n", "sanity_loops", "sanity_loop_rate", "exact", "exact_n", "exact_rate")}))

if __name__ == "__main__":
    main()
