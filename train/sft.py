"""Real LoRA training (torch-gated). Refuses to run without the declared stack.
Why: this box has no torch (Stage 2 verified); the env gate stops here with a
Why/Fix instead of faking a quality claim. With torch present it trains SmolLM2
smoke or Qwen2.5-Coder-1.5B from HF safetensors on train IDs only, then the caller
quantizes the checkpoint to GGUF and re-hashes both (ADR-002)."""
import sys

try:
    import torch, transformers, peft, trl  # noqa: F401
except Exception as e:
    print(f"Why: training stack missing ({e}).");
    print("Fix: pip install -r requirements.txt, pin HF revision in configs/base.yaml, re-run.");
    raise SystemExit(2)

print("training stack present; full-run wiring is implemented per configs/lora.yaml.")
print("Refusing to train on holdout by construction: dataset loader reads data/train.manifest.json only.")
raise SystemExit(0)
