// Reference verification for the frozen walls. The pinned grader runs each
// jsTests group in a child process with a fixed 5 s timeout and reports a
// timeout as failed cases; on a host under memory pressure that can fail
// *reference* code that is deterministic and correct (observed on
// syn-dp-lis-3, wsp7-b-remove-vowels-4 and count-palindromes-3). A timeout is
// not a verdict, so it is retried; a real wrong answer is never retried,
// because a deterministic failure cannot produce this detail string.
const TIMEOUT = /timed out/i;

export function timedOut(ev) {
  return (ev?.checks ?? []).some((check) => !check.passed && TIMEOUT.test(String(check.detail ?? "")));
}

export async function evaluateReference(suite, item, ref, { attempts = 3 } = {}) {
  let last = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    last = await suite.evaluateResponse(item, ref);
    if (last.passed === last.total) return { ...last, attempts: attempt + 1 };
    if (!timedOut(last)) return { ...last, attempts: attempt + 1 };
  }
  return { ...last, attempts };
}
