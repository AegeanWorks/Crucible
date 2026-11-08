# WSP7 mechanism - the instruction changes style, not just edge handling

Status: post-hoc analysis of the spent WSP7 pair. No new scoring; this reads the
saved generations only.

## The target families

The four `first-word` gains are genuine empty/whitespace fixes. The base
implementation splits first and only then checks the array length:

```js
const words = text.split(/\s+/);      // "" -> [""]
if (words.length === 0) return "";    // never true
return words[0];                      // "" -> ""
```

The template version trims first and checks the trimmed string, which fixes the
all-whitespace cases:

```js
const trimmedText = text.trim();
if (trimmedText === '') return '';
return trimmedText.split(' ')[0];
```

## The target regressions

`count-words`: the base is correct; it trims, checks the empty string, and splits
on a single space. The template version removes the explicit empty guard and
switches to `split(/\s+/)`:

```js
text = text.trim();
const words = text.split(/\s+/);
return words.length;                  // "" -> 1, expected 0
```

`nth-character`: the base has the required bounds check. The template version
replaces it with type checks, so an out-of-range index returns `undefined`:

```js
if (typeof str !== 'string' || typeof n !== 'number') return '';
return str[n];                        // index 3 on "abc" -> undefined
```

## The retention regressions

`gcd`: the base Euclidean loop is correct. The template version adds a spurious
zero guard that changes the answer for a valid input:

```js
if (a === 0 || b === 0) return 0;     // gcd(5, 0) -> 0, expected 5
while (b !== 0) { /* ... */ }
```

`sum-digits`: the base uses a numeric loop. The template version rewrites to
string iteration and then emits a very long example, including enormous integer
literals. The completion hits `maxTokens` and is cut off mid-literal, so the
function is not valid JavaScript and fails all three checks.

## Interpretation

The WSP6 instruction is not a targeted empty-input rule. It shifts the model into
an "edge-case-aware" style: it sometimes adds the right guard, sometimes removes
a correct guard, sometimes adds a wrong one, and sometimes spends the token
budget on examples. That is why the WSP6 +6 sits in one family and why WSP7 is
flat on target and negative on retention.

This strengthens ADR-057: a future behavioral lever needs a *precise* contract
(for example, explicit empty return values and an instruction to keep the output
format), not a generic request to "handle edge cases".

## Evidence

- `runs/gens/wsp7-base.json`, `runs/gens/wsp7-template.json`.
- `runs/wsp7-base.json`, `runs/wsp7-template.json`.
- `data/wsp7-template.manifest.json`.
