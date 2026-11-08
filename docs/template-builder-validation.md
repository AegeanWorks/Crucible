# Template builder validation - before and after

Status: **PASS.** `scripts/make_template_gguf.py` builds a working behavioral
edit. The rebuilt model is structurally identical to the scored candidate and
reproduces its WSP6 result item-for-item.

## Build

```sh
python scripts/make_template_gguf.py \
  --input ~/.modelduck/models/qwen2.5-coder-0.5b-F16.gguf \
  --output ~/.modelduck/models/wsp6-template-built.gguf \
  --instruction "Always handle empty inputs and edge cases explicitly."
```

Output: **994,157,152 bytes**, sha256
`2728d5c8548a3049ec6130bdceb6899470258b80916710047c75f086c0f2970f`.
The scored candidate remains `wsp6-template-F16.gguf`, **994,157,120 bytes**,
sha256 `a49eaf56...`; the 32-byte container difference is inert.

## Structural checks

| Check | Result |
|---|---|
| built chat template == scored candidate template | **true** |
| built chat template != base template | **true** |
| metadata keys | 41 vs 41, no additions or removals |
| metadata values other than the template | **none changed** |
| tensors | 290 vs 290, names/shapes/types identical |
| tensor data hashes | **290/290 identical to the base** |

The builder copies the model and changes only the system-branch chat-template
text. The weights are bit-identical to the base.

## Before and after (frozen WSP6 pair, spent)

The pair is spent; this is a tool validation, not a new performance claim.

| Arm | A target | B retention | Combined | Checks |
|---|---:|---:|---:|---:|
| Before: base F16 | 13/60 | 43/60 | 56/120 | 229/360 |
| After: built template | **19/60** | **43/60** | **62/120** | 230/360 |
| Original candidate | 19/60 | 43/60 | 62/120 | 230/360 |

- Built vs original candidate: **120/120 item outcomes identical** and
  **120/120 generation texts identical**.
- Built vs base: the same 24 item flips as the original candidate, including
  all six `longest-run` gains (0/6 -> 6/6). Test B is unchanged.
- Saved-text regrade of the built arm: 120/120 agreement, 230/360 checks.

## Verdict

The builder is validated end-to-end. It reproduces the intended behavioral edit
and the candidate's measured behavior, and the container difference does not
change a single token. The exact scored file remains the artifact of record
because its sha is pinned; the built file is reproducible from the command
above. ADR-059 records the result.

## Evidence files

- Scores: `runs/wsp6-base.json`, `runs/wsp6-template.json`,
  `runs/wsp6-built.json`.
- Saved texts: `runs/gens/wsp6-built.json`.
- Regrade: `runs/regrade-wsp6-built.json`.
- Structural check output is reproduced by reading both GGUFs with `gguf`.
