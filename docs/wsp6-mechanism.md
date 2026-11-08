# WSP6 mechanism - a clean empty-guard fix, with collateral regressions

Status: post-hoc mechanism analysis of the spent WSP6 pair. No new scoring; this
reads the saved generations only.

## The +6 is a deterministic bug-class fix

Every base `longest-run` variant has the same bug. It initializes the run
counter to 1 and returns the maximum at the end, so an empty string skips the
loop and returns 1 instead of 0:

```js
let maxLength = 0;
let currentRunLength = 1;
for (let i = 1; i < str.length; i++) { /* ... */ }
maxLength = Math.max(maxLength, currentRunLength);
return maxLength;            // "" -> 1, expected 0
```

Every template variant adds the guard and returns 0:

```js
if (str.length === 0) return 0;
let maxLength = 1;
let currentLength = 1;
for (let i = 1; i < str.length; i++) { /* ... */ }
return maxLength;
```

The generated code is near-identical across all six variants in both arms, and
the only failing check in the base arm is the empty-string case. The six
`longest-run` flips are one bug class, not six independent wins. This explains
why the net +6 is exactly that family.

## The losses are real collateral, not noise

The `initials` family shows the other side. The base implementation is simple
and passes:

```js
return input.split(' ').map((word) => word.charAt(0).toLowerCase()).join('');
```

The template version becomes edge-case-aware but introduces two bugs: it splits
on `/\s+/` without filtering the empty leading/trailing tokens, and it joins the
initials with a space instead of an empty string.

```js
const words = input.split(/\s+/);
const initials = words.map((word) => word.charAt(0).toLowerCase());
return initials.join(' ');   // "Alpha Beta" -> "a b", expected "ab"
```

Three of the six `initials` variants regress this way; one improves because the
same rewrite also handles repeated internal spaces. The other losses
(`sentence-case`, `factor-list`, `factor-count`) are similar style shifts, not
scorer noise: the checks are exact.

## Interpretation

The WSP6 +6 is an explainable, deterministic effect: the instruction makes the
model add empty-input guards, which fixes the one family whose reference fails
exactly on an empty input. The seven losses show the same instruction is not
uniformly beneficial; it changes code style and sometimes breaks a family that
already passed.

This strengthens the scoped verdict in ADR-056 and motivates the next test: a
fresh pair over **new** edge-case families to see whether the empty-guard effect
transfers beyond `longest-run`, rather than another copy of the same families.

## Evidence

- `runs/gens/wsp6-base.json`, `runs/gens/wsp6-template.json` (saved texts).
- `runs/wsp6-base.json`, `runs/wsp6-template.json` (outcomes and checks).
- `data/wsp6-template.manifest.json` (result and flips).
