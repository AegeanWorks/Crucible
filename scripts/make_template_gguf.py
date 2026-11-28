#!/usr/bin/env python
"""Build a behavioral model-file edit by inserting an instruction into the chat
template's system branch.

Two modes:
  GGUF:     --input model.gguf --output out.gguf --instruction "..."
  Template: --template-in chat.jinja --template-out out.jinja --instruction "..."

The GGUF mode copies the model with gguf_new_metadata (the gguf package). The
template mode is pure text and needs no model; it is the unit-testable core.

Fail-closed contract: the system-branch marker must occur exactly once, the
input must exist, the output must not equal the input, and an existing output
needs --force. Exit 0 success, 1 refused/verification failure, 2 usage error.
"""
import argparse
import hashlib
import json
import subprocess
import sys
import tempfile
from pathlib import Path

MARKER = "messages[0]['content'] + '<|im_end|>\\n'"


def fail(message, fix, code=1):
    sys.stderr.write(f"Why: {message}\nFix: {fix}\n")
    sys.exit(code)


def jinja_escape(text):
    return (text.replace("\\", "\\\\").replace("'", "\\'")
                .replace("\n", "\\n").replace("\r", "\\r"))


def build_template(base, instruction):
    count = base.count(MARKER)
    if count != 1:
        fail(
            f"the system-branch marker occurs {count} times, expected 1",
            "use a template whose system branch is "
            "messages[0]['content'] + '<|im_end|>\\n'",
        )
    insertion = ("messages[0]['content'] + '\\n\\n"
                 + jinja_escape(instruction)
                 + "' + '<|im_end|>\\n'")
    return base.replace(MARKER, insertion, 1)


def read_template_from_gguf(path):
    from gguf import GGUFReader  # deferred so template-only mode needs no gguf
    reader = GGUFReader(str(path))
    field = reader.fields.get("tokenizer.chat_template")
    if field is None:
        fail(f"{path} has no tokenizer.chat_template", "use a chat model GGUF")
    return bytes(field.parts[field.data[0]]).decode("utf-8")


def sha256(path):
    digest = hashlib.sha256()
    with open(path, "rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def main(argv=None):
    parser = argparse.ArgumentParser(
        description="Insert an instruction into a GGUF chat template's system branch.")
    parser.add_argument("--input", help="source GGUF model")
    parser.add_argument("--output", help="destination GGUF model")
    parser.add_argument("--template-in", help="source chat template (.jinja)")
    parser.add_argument("--template-out", help="destination chat template (.jinja)")
    parser.add_argument("--instruction", help="sentence to append to the system message")
    parser.add_argument("--instruction-file", help="file containing the sentence")
    parser.add_argument("--dry-run", action="store_true", help="validate and print, write nothing")
    parser.add_argument("--force", action="store_true", help="overwrite an existing output")
    args = parser.parse_args(argv)

    if args.instruction_file:
        if args.instruction:
            fail("use --instruction or --instruction-file, not both", "pick one", 2)
        instruction = Path(args.instruction_file).read_text(encoding="utf-8").strip()
    else:
        instruction = (args.instruction or "").strip()
    if not instruction:
        parser.error("--instruction or --instruction-file is required")

    template_mode = bool(args.template_in or args.template_out)
    gguf_mode = bool(args.input or args.output)
    if template_mode and gguf_mode:
        parser.error("choose GGUF mode or template mode, not both")
    if template_mode and not (args.template_in and args.template_out):
        parser.error("--template-in and --template-out are required together")
    if gguf_mode and not (args.input and args.output):
        parser.error("--input and --output are required together")
    if not template_mode and not gguf_mode:
        parser.error("provide --input/--output or --template-in/--template-out")

    source = Path(args.template_in if template_mode else args.input)
    target = Path(args.template_out if template_mode else args.output)
    if not source.is_file():
        fail(f"source not found: {source}", "check the path")
    if target.resolve() == source.resolve():
        fail("output equals input", "choose a different output path")
    if not args.dry_run and target.exists() and not args.force:
        fail(f"output exists: {target}", "choose a new path or pass --force")

    if template_mode:
        base = source.read_text(encoding="utf-8")
    else:
        base = read_template_from_gguf(source)
    new_template = build_template(base, instruction)

    summary = {
        "mode": "template" if template_mode else "gguf",
        "instruction": instruction,
        "baseChars": len(base),
        "templateChars": len(new_template),
        "deltaChars": len(new_template) - len(base),
    }
    if args.dry_run:
        print(json.dumps({**summary, "wrote": False}, indent=2))
        return 0

    if template_mode:
        target.write_text(new_template, encoding="utf-8")
    else:
        with tempfile.NamedTemporaryFile("w", suffix=".jinja", delete=False,
                                         encoding="utf-8") as handle:
            handle.write(new_template)
            template_path = Path(handle.name)
        try:
            result = subprocess.run(
                [sys.executable, "-m", "gguf.scripts.gguf_new_metadata",
                 str(source), str(target), "--chat-template-file", str(template_path),
                 "--force"],
                capture_output=True, text=True, timeout=900,
            )
        except subprocess.TimeoutExpired:
            fail("gguf_new_metadata timed out after 900s", "check disk/CPU and retry")
        finally:
            template_path.unlink(missing_ok=True)
        if result.returncode != 0:
            sys.stderr.write(result.stderr)
            fail("gguf_new_metadata failed", "install gguf>=0.19 and retry")
        written = read_template_from_gguf(target)
        if written != new_template:
            fail("rebuilt template does not match the expected text",
                 "keep the output for inspection and report the gguf version")

    print(json.dumps({**summary, "wrote": True, "output": str(target),
                      "bytes": target.stat().st_size,
                      "sha256": sha256(target)}, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
