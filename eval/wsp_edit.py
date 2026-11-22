"""WSP direct edit: manual or analyst-backed column edits, no gradients, no training loop.
Compatible with the probe pipeline: every edit writes a gitignored run dir with
edit.json (spec, old norms, hashes) that scores through eval/wsp_score.py like
any other variant, so manual edits compete against random controls identically.

Usage (single layer):
  python eval/wsp_edit.py --cols 201,77 --layer 16 --matrix mlp.down_proj --value zero --tag myedit
Usage (multi-layer spec file):
  python eval/wsp_edit.py --spec myedit.spec.json --tag myedit
  spec file: {"edits": [{"layer": 16, "matrix": "mlp.down_proj", "cols": [27, 252], "value": "zero"}]}
Usage (chained manual edit):
  python eval/wsp_edit.py --base runs/wsp/edited/pair-x15 --cols 100 --layer 27 --tag pair-x15-plus
Other commands:
  python eval/wsp_edit.py --dry-run --spec edits.json --tag myedit   (validate only)
  python eval/wsp_edit.py --show pair-x15                             (inspect a previous edit)

Matrices: mlp.down_proj (default), mlp.gate_proj, mlp.up_proj, self_attn.o_proj.
Axis: --axis row maps residual-stream probe units to down_proj output rows; default col keeps historical specs.
Values: zero | mean | scaled_<f> (e.g. scaled_0.1, scaled_2.0) | const=<float>.
scaled_<f> multiplies the column direction-preserving; const=<f> overwrites it.
Caps (plan binding): <=16 columns total across all entries, 1-2 layers preferred.
Writes runs/wsp/edited/<tag>/model.safetensors + edit.json (never committed).
"""
import argparse, json, os, hashlib, re

_NUM = r"[+-]?(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?"


def _num(s):
    return float(s) if isinstance(s, str) and re.fullmatch(_NUM, s.strip()) else None


def parse_value(v):
    if v in VALUES:
        return v
    if isinstance(v, str):
        if v.startswith("const="):
            f = _num(v.split("=", 1)[1])
            if f is not None:
                return ("const", f)
        if v.startswith("scaled_"):
            f = _num(v.split("_", 1)[1])
            if f is not None and f > 0:
                return ("scaled", f)
    return None


MATRICES = ("mlp.down_proj", "mlp.gate_proj", "mlp.up_proj", "self_attn.o_proj")
VALUES = ("zero", "mean")
N_LAYERS, INTERMEDIATE = 30, 1536
ATTN_DIM, HIDDEN = 576, 576
MAX_COLS = 16


def check_edits(edits):
    if not edits:
        return "Why: empty edit list. Fix: give --cols/--layer or a --spec with at least one edit."
    total = 0
    for e in edits:
        try:
            layer, matrix, cols = e["layer"], e["matrix"], sorted(set(int(c) for c in e["cols"]))
        except (KeyError, TypeError, ValueError):
            return "Why: each edit needs integer layer, matrix name and integer cols. Fix: see --help spec format."
        axis = e.get("axis", "col")
        if axis not in ("col", "row"):
            return f"Why: unknown axis {axis!r}. Fix: use 'col' or 'row'."
        if axis == "row" and matrix != "mlp.down_proj":
            return "Why: row edits are only supported for mlp.down_proj. Fix: use --axis col for other matrices."
        if matrix not in MATRICES:
            return f"Why: unknown matrix {matrix}. Fix: one of {', '.join(MATRICES)}."
        width = HIDDEN if axis == "row" else (ATTN_DIM if matrix == "self_attn.o_proj" else INTERMEDIATE)
        if not (isinstance(layer, int) and 0 <= layer < N_LAYERS and cols and all(0 <= c < width for c in cols)):
            return f"Why: invalid entry layer={layer} matrix={matrix} (need 0<=layer<={N_LAYERS - 1}, cols in [0,{width})). Fix: correct the spec."
        if parse_value(e.get("value", "zero")) is None:
            return f"Why: bad value {e.get('value')!r}. Fix: zero | mean | scaled_<f> | const=<float>."
        total += len(cols)
    if total > MAX_COLS:
        return f"Why: {total} columns exceed the {MAX_COLS}-col cap. Fix: trim to <={MAX_COLS} total."
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cols", default=None)
    ap.add_argument("--layer", type=int, default=None)
    ap.add_argument("--matrix", default="mlp.down_proj", choices=list(MATRICES))
    ap.add_argument("--axis", default="col", choices=["col", "row"],
                    help="'row' targets down_proj output rows (residual-stream units), default 'col' keeps historical specs")
    ap.add_argument("--value", default="zero")
    ap.add_argument("--spec", default=None)
    ap.add_argument("--tag", default=None)
    ap.add_argument("--model", default="HuggingFaceTB/SmolLM2-135M-Instruct")
    ap.add_argument("--base", default=None,
                    help="chain onto an existing edited dir instead of the base model (iterative manual editing)")
    ap.add_argument("--dry-run", action="store_true",
                    help="validate and print the edit plan without loading or writing anything")
    ap.add_argument("--show", default=None, metavar="TAG",
                    help="print edit.json for a previous tag and exit")
    ap.add_argument("--diff", default=None, metavar="TAGA,TAGB",
                    help="compare two previous edits (col overlap, value differences) and exit")
    a = ap.parse_args()
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    if a.show:
        p = os.path.join(root, "runs", "wsp", "edited", a.show, "edit.json")
        try:
            with open(p, encoding="utf-8") as _f:
                print(_f.read())
        except FileNotFoundError:
            print(f"Why: no edit recorded under tag {a.show!r}. Fix: check runs/wsp/edited/ for existing tags.")
            raise SystemExit(2)
        return
    if a.diff:
        try:
            ta, tb = [t.strip() for t in a.diff.split(",")]
            with open(os.path.join(root, "runs", "wsp", "edited", ta, "edit.json"), encoding="utf-8") as _fa:
                ea = json.load(_fa)
            with open(os.path.join(root, "runs", "wsp", "edited", tb, "edit.json"), encoding="utf-8") as _fb:
                eb = json.load(_fb)
        except (ValueError, FileNotFoundError):
            print(f"Why: need two existing tags as TAGA,TAGB. Fix: --diff boost-507,pair-x15.")
            raise SystemExit(2)
        ka = {(e["layer"], e["matrix"], c) for e in ea.get("edits", []) for c in e["cols"]}
        kb = {(e["layer"], e["matrix"], c) for e in eb.get("edits", []) for c in e["cols"]}
        va = {(e["layer"], e["matrix"], c): e["value"] for e in ea.get("edits", []) for c in e["cols"]}
        vb = {(e["layer"], e["matrix"], c): e["value"] for e in eb.get("edits", []) for c in e["cols"]}
        both = sorted(ka & kb)
        print(json.dumps({"a": ta, "b": tb,
                          "a_only": sorted(ka - kb), "b_only": sorted(kb - ka),
                          "shared": [{"col": k, "a": va[k], "b": vb[k]} for k in both],
                          "identical_weights": ea.get("sha256") == eb.get("sha256"),
                          "a_sha": ea.get("sha256", "")[:12], "b_sha": eb.get("sha256", "")[:12]}, indent=2))
        return
    if not a.tag:
        print("Why: --tag is required (except with --show). Fix: add --tag <name>.")
        raise SystemExit(2)
    if a.spec:
        with open(a.spec, encoding="utf-8") as _f:
            edits = json.load(_f).get("edits", [])
    elif a.cols is not None and a.layer is not None:
        try:
            cols = sorted(set(int(x) for x in a.cols.split(",") if x.strip() != ""))
        except ValueError:
            print("Why: --cols must be comma-separated integers. Fix: --cols 201,77 --layer 16 --tag <t>")
            raise SystemExit(2)
        edits = [{"layer": a.layer, "matrix": a.matrix, "cols": cols,
                  "axis": a.axis, "value": a.value}]
    else:
        print("Why: need --cols + --layer or --spec <file>. Fix: --cols 201,77 --layer 16 --matrix mlp.down_proj --tag <t>")
        raise SystemExit(2)
    err = check_edits(edits)
    if err:
        print(err)
        raise SystemExit(2)
    base_total = 0
    if a.base:
        if not os.path.isdir(a.base) or not any(
                f.endswith(".safetensors") for f in os.listdir(a.base)):
            print(f"Why: --base {a.base!r} is not a model dir (no .safetensors). Fix: point at runs/wsp/edited/<tag> or a HF dir.")
            raise SystemExit(2)
        try:
            with open(os.path.join(a.base, "edit.json"), encoding="utf-8") as _f:
                base_total = int(json.load(_f).get("total_cols", 0))
        except (FileNotFoundError, ValueError, AttributeError):
            base_total = 0
        chained = base_total + sum(len(e["cols"]) for e in edits)
        if chained > MAX_COLS:
            print(f"Why: chained total {chained} cols (base {base_total} + new) exceeds the {MAX_COLS}-col cap. Fix: trim the new edit.")
            raise SystemExit(2)
    if a.dry_run:
        print(json.dumps({"tag": a.tag,
                          "base": a.base or a.model,
                          "base_cols": base_total,
                          "total_cols": sum(len(e["cols"]) for e in edits),
                          "edits": edits}, indent=2))
        return
    import torch
    from transformers import AutoTokenizer, AutoModelForCausalLM
    outdir = os.path.join(root, "runs", "wsp", "edited", a.tag)
    if os.path.exists(os.path.join(outdir, "edit.json")):
        print(f"Why: tag {a.tag!r} already exists. Fix: use a new --tag or remove the old dir first.")
        raise SystemExit(2)
    os.makedirs(outdir, exist_ok=True)
    src = a.base or a.model
    tok = AutoTokenizer.from_pretrained(src, trust_remote_code=True)
    model = AutoModelForCausalLM.from_pretrained(src, trust_remote_code=True, torch_dtype=torch.float32)
    applied = []
    for e in edits:
        layer, matrix, cols = e["layer"], e["matrix"], sorted(set(int(c) for c in e["cols"]))
        val = parse_value(e.get("value", "zero"))
        mod = model.model.layers[layer]
        W = {"mlp.down_proj": mod.mlp.down_proj.weight,
             "mlp.gate_proj": mod.mlp.gate_proj.weight,
             "mlp.up_proj": mod.mlp.up_proj.weight,
             "self_attn.o_proj": mod.self_attn.o_proj.weight}[matrix].data
        axis = e.get("axis", "col")
        row = axis == "row"
        sel = (slice(cols), slice(None)) if row else (slice(None), cols)
        old = {str(c): round(W[c, :].norm().item() if row else W[:, c].norm().item(), 6) for c in cols}
        if val == "zero":
            W[sel] = 0.0
        elif isinstance(val, tuple) and val[0] == "scaled":
            W[sel] *= val[1]
        elif val == "mean":
            m = W.mean(dim=0 if row else 1, keepdim=True)
            for c in cols:
                W[c, :] = m[0, :] if row else m[:, 0]
        else:
            W[sel] = val[1]
        record = {"layer": layer, "matrix": matrix, "cols": cols, "axis": axis,
                  "value": e.get("value", "zero")}
        record["old_row_norms" if row else "old_col_norms"] = old
        applied.append(record)
    model.save_pretrained(outdir)
    tok.save_pretrained(outdir)
    import glob
    h = hashlib.sha256()
    for f in sorted(glob.glob(os.path.join(outdir, "*.safetensors"))):
        with open(f, "rb") as fh:
            for ch in iter(lambda: fh.read(1 << 20), b""):
                h.update(ch)
    spec = {"model": a.model, "base": src, "tag": a.tag, "edits": applied,
            "total_cols": sum(len(e["cols"]) for e in applied), "sha256": h.hexdigest()}
    with open(os.path.join(outdir, "edit.json"), "w", encoding="utf-8") as _f:
        json.dump(spec, _f, indent=2)
    with open(os.path.join(root, "runs", "wsp", "edited", a.tag + ".spec.json"), "w", encoding="utf-8") as _f:
        json.dump({"edits": [{"layer": e["layer"], "matrix": e["matrix"], "cols": e["cols"], "value": e["value"]} for e in applied]}, _f, indent=2)
    print(json.dumps(spec, indent=2))


if __name__ == "__main__":
    main()
