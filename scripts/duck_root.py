"""Resolve the ModelDuck grader tree for Python consumers.

The JavaScript side resolves the pinned tree in `scripts/duck-root.mjs`; Python
tools that read the suite (training prompts, HF generation, analyst probes) need
the same answer, or they silently read the moving sibling checkout while scoring
uses the pin. Order: CRUCIBLE_MODELDUCK override, then the tree named by the
newest `data/grader.pinN.json` (`graderCommit`), then the legacy
`.grader/modelduck-v17`, then the sibling `../modelduck`.

Usage:
  from duck_root import duck_root, suite_path
  path = suite_path(project_root)
"""
import glob
import json
import os
import re

NUMBERED = re.compile(r"^grader\.pin(\d+)\.json$")
SUITE = os.path.join("benchmarks", "suite.mjs")


def _pin_commits(data_dir):
    """Grader commits from every numbered pin, newest pin number first."""
    commits = []
    try:
        names = os.listdir(data_dir)
    except OSError:
        return commits
    numbered = []
    for name in names:
        match = NUMBERED.match(name)
        if match:
            numbered.append((int(match.group(1)), name))
    for _, name in sorted(numbered, reverse=True):
        try:
            with open(os.path.join(data_dir, name), encoding="utf-8") as handle:
                commit = str(json.load(handle).get("graderCommit") or "")
        except (OSError, ValueError):
            continue
        if re.fullmatch(r"[0-9a-fA-F]{8,40}", commit) and commit not in commits:
            commits.append(commit)
    return commits


def duck_root(root):
    """Absolute path of the grader tree Python tools should read."""
    root = os.path.abspath(root)
    override = os.environ.get("CRUCIBLE_MODELDUCK")
    if override:
        return os.path.abspath(override)
    for commit in _pin_commits(os.path.join(root, "data")):
        candidate = os.path.join(root, ".grader", "modelduck-%s" % commit[:8].lower())
        if os.path.isfile(os.path.join(candidate, SUITE)):
            return candidate
    legacy = os.path.join(root, ".grader", "modelduck-v17")
    if os.path.isfile(os.path.join(legacy, SUITE)):
        return legacy
    return os.path.abspath(os.path.join(root, "..", "modelduck"))


def suite_path(root):
    """Absolute path of the suite module inside the resolved tree."""
    return os.path.join(duck_root(root), SUITE)
