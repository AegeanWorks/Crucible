"""Prefix-compilability gate for frozen-LoRA need (IDEA-1579).

Cheap CPU probe: a response whose every line-prefix is delimiter-balanced and
whose final line is not a truncated token is prefix-compilable. If frozen-base
prefixes already compile, the LoRA need is unproven and the gate reports
frozen-sufficient; otherwise lora-needed. Heuristic, stdlib-only, no model.
"""
import argparse, json, sys

OPEN = "([{"
CLOSE = ")]}"
MATCH = {")": "(", "]": "[", "}": "{"}


def prefix_compilable(text, window=5):
    lines = [ln for ln in str(text).splitlines() if ln.strip()]
    if not lines:
        return {"compilable": False, "reason": "empty"}
    stack = []
    for ch in "\n".join(lines):
        if ch in OPEN:
            stack.append(ch)
        elif ch in CLOSE:
            if not stack or stack.pop() != MATCH[ch]:
                return {"compilable": False, "reason": "unbalanced"}
    if stack:
        return {"compilable": False, "reason": "unclosed"}
    last = lines[-1].rstrip()
    if last and (last[-1] in ("\\",) or last.endswith(("...", "___"))):
        return {"compilable": False, "reason": "truncated-tail"}
    return {"compilable": True, "reason": "balanced-closed", "lines": len(lines), "window": window}


def gate(items):
    ok = sum(1 for it in items if prefix_compilable(it).get("compilable"))
    ratio = round(ok / len(items), 3) if items else 1.0
    return {"items": len(items), "compilable": ok, "ratio": ratio,
            "verdict": "frozen-sufficient" if ratio >= 0.8 else "lora-needed"}


def main(argv=None):
    ap = argparse.ArgumentParser(prog="prefix_gate.py", add_help=False)
    ap.add_argument("items", nargs="?")
    ap.add_argument("--help", "-h", action="store_true")
    a = ap.parse_args(argv)
    if a.help or not a.items:
        print("Usage: python analysts/prefix_gate.py <items.json>  # JSON list of response strings")
        raise SystemExit(2)
    try:
        with open(a.items, encoding="utf-8") as _f:
            items = json.load(_f)
    except FileNotFoundError as e:
        print(f"Why: input file not found ({e.filename}). Fix: pass a JSON list file.")
        raise SystemExit(2)
    except json.JSONDecodeError as e:
        print(f"Why: invalid JSON ({e}). Fix: pass a JSON list file.")
        raise SystemExit(2)
    if not isinstance(items, list):
        print("Why: items must be a JSON list. Fix: pass a JSON list file.")
        raise SystemExit(2)
    print(json.dumps(gate([str(x) for x in items]), indent=2))


if __name__ == "__main__":
    main()
