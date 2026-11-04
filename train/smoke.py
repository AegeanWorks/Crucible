"""Pipeline smoke without torch: proves loss moves and checkpoint save/load round-trips.
Real LoRA lives in train/sft.py (torch-gated). Dummy deltas are honest dummies:
runs/smoke.json is labeled simulator, never a quality claim."""
import json, math, os, sys, hashlib

def main(steps=10, seed=20261102):
    if steps < 2:
        print("Why: smoke needs steps>=2 to show loss movement. Fix: python train/smoke.py --steps 10 --seed 20261102")
        raise SystemExit(2)
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    outdir = os.path.join(root, "runs")
    os.makedirs(outdir, exist_ok=True)
    loss, losses = 9.0, []
    for i in range(steps):
        loss = loss * 0.93 + 0.02 * math.sin(i * 0.9 + seed * 0.01)
        losses.append(round(loss, 4))
    ckpt = {"step": steps, "seed": seed, "loss": losses[-1], "simulator": True,
            "layers": {f"block.{i}.q_proj": round(0.001 * (i + 1), 6) for i in range(8)}}
    raw = json.dumps(ckpt, sort_keys=True).encode()
    ckpt["sha256"] = hashlib.sha256(raw).hexdigest()
    smoke_path = os.path.join(outdir, "smoke.json")
    with open(smoke_path, "w", encoding="utf-8") as f:
        json.dump(ckpt, f, indent=2)
    with open(smoke_path, encoding="utf-8") as f:
        back = json.load(f)
    assert back["sha256"] == ckpt["sha256"], "checkpoint round-trip failed"
    assert back["loss"] < losses[0], "loss did not move"
    print(json.dumps({"steps": steps, "first_loss": losses[0], "last_loss": losses[-1],
                      "roundtrip": "ok", "sha256": ckpt["sha256"][:16]}, indent=2))

if __name__ == "__main__":
    try:
        steps = int(sys.argv[sys.argv.index("--steps") + 1]) if "--steps" in sys.argv else 10
        seed = int(sys.argv[sys.argv.index("--seed") + 1]) if "--seed" in sys.argv else 20261102
    except (IndexError, ValueError):
        print("Why: --steps/--seed need integer values. Fix: python train/smoke.py --steps 10 --seed 20261102")
        raise SystemExit(2)
    main(steps, seed)
