"""WSP patch: likelihood-proxy causal gate via true HF column cuts (no generation).
Ablating the failing direction should raise teacher-forced NLL on failing
(repetitive) traces more than on passing traces. For each candidate set:
zero the columns in the modal down_proj layer, re-run forward passes on probe
traces, report mean NLL deltas. Pass when (dFail - dPass) >= 0.15 nats and the
shuffled-column control gap < 0.05 nats. Full-generation loop-rate deltas
(>=15pp) are Stage 4 work; this proxy backs the exact columns edited.
Usage: python analysts/wsp_patch.py --diffs runs/wsp/diffs.json --gens runs/wsp/probe-base.json --probe data/wsp-probe.manifest.json --out runs/wsp/patch.json --k 8
Guards: probe IDs only; exit 2 on holdout IDs.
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

def nll_of(model, tok, text):
    import torch
    b = tok(text, return_tensors="pt", truncation=True, max_length=256)
    inp = b["input_ids"]
    if inp.shape[1] < 4: return None
    with torch.no_grad():
        out = model(input_ids=inp, attention_mask=b["attention_mask"], labels=inp)
        return out.loss.item()

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--diffs", required=True)
    ap.add_argument("--gens", required=True)
    ap.add_argument("--probe", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--k", type=int, default=8)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    a = ap.parse_args()
    if a.k < 1:
        print("Why: --k must be >= 1. Fix: python analysts/wsp_patch.py --diffs <d> --gens <g> --probe <p> --out <o> --k 8")
        raise SystemExit(2)
    import torch
    from transformers import AutoTokenizer, AutoModelForCausalLM
    from collections import Counter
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
    top = diffs["top100"][:a.k]
    if not top:
        print("Why: no candidate units (empty top100 or --k 0). Revise diffs before patching.");
        raise SystemExit(3)
    modal = Counter([t["layer"] for t in top]).most_common(1)[0][0]
    # wsp_diff units are residual-stream coordinates in the 576-wide hidden dim,
    # i.e. ROWS of mlp.down_proj.weight[hidden, intermediate] - not columns.
    rows = sorted(set(int(t["unit"]) for t in top))
    if any(r < 0 or r >= 576 for r in rows):
        print("Why: a probe unit is outside the 576-wide residual stream. Fix: re-run wsp_diff against the pinned model.")
        raise SystemExit(2)
    random.seed(1001)
    ctrl = sorted(random.sample(range(576), len(rows)))
    tok = AutoTokenizer.from_pretrained(a.model, trust_remote_code=True)
    if tok.pad_token is None: tok.pad_token = tok.eos_token
    model = AutoModelForCausalLM.from_pretrained(a.model, trust_remote_code=True, torch_dtype=torch.float32)
    model.eval()
    texts = [(g.get("id"), g.get("text", ""), loop_of(g.get("text", ""), bool(g.get("hit_max", False)))) for g in gens.get("gens", [])]
    base_W = model.model.layers[modal].mlp.down_proj.weight.data.clone()
    def means(zc):
        if zc:
            W = base_W.clone()
            W[zc, :] = 0.0
            model.model.layers[modal].mlp.down_proj.weight.data.copy_(W)
        ff, fp, nf, np = 0.0, 0.0, 0, 0
        for _, t, lab in texts:
            v = nll_of(model, tok, t)
            if v is None: continue
            if lab: ff += v; nf += 1
            else: fp += v; np += 1
        if zc:
            model.model.layers[modal].mlp.down_proj.weight.data.copy_(base_W)
        return (ff/max(1, nf), fp/max(1, np), nf, np)
    bf, bp, nf, np = means([])
    cf, cp, _, _ = means(rows)
    xf, xp, _, _ = means(ctrl)
    gap = (cf-bf)-(cp-bp)
    gap_c = (xf-bf)-(xp-bp)
    out = {"modal_layer": modal, "rows": rows, "ctrl_rows": ctrl, "axis": "row",
           "n_fail": nf, "n_pass": np,
           "base_fail_nll": round(bf, 4), "base_pass_nll": round(bp, 4),
           "abl_fail_nll": round(cf, 4), "abl_pass_nll": round(cp, 4),
           "ctrl_fail_nll": round(xf, 4), "ctrl_pass_nll": round(xp, 4),
           "gap_nats": round(gap, 4), "ctrl_gap_nats": round(gap_c, 4),
           "pass": bool(gap >= 0.15 and gap_c < 0.05),
           "limitation": "likelihood proxy; full-generation loop deltas (>=15pp) are Stage 4 work."}
    os.makedirs(os.path.dirname(rp(a.out)), exist_ok=True)
    with open(rp(a.out), "w", encoding="utf-8") as _f:
        json.dump(out, _f, indent=2)
    print(json.dumps({k: out[k] for k in ("modal_layer", "rows", "gap_nats", "ctrl_gap_nats", "pass")}))

if __name__ == "__main__":
    main()
