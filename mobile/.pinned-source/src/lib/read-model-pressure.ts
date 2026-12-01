/**
 * Browser-wide read-only REST pressure governor. Public endpoints only.
 * Limits simultaneous calls and trips a bounded circuit after rate limits/5xx.
 * Does NOT cache or manufacture evidence, change user auth, or affect trading orders.
 */
const MAX_CONCURRENT_PUBLIC_READS = 3;
let active = 0;
let consecutiveOverloads = 0;
let blockedUntil = 0;
type Waiting = {
  signal: AbortSignal;
  resolve: (release: () => void) => void;
  reject: (error: Error) => void;
  abort: () => void;
};
const waiting: Waiting[] = [];
function stoppedError(): Error { return new Error("READ_MODEL_ABORTED"); }
function circuitError(): Error { return new Error("READ_MODEL_BACKPRESSURE"); }
export function publicReadCircuitBlocked(now = Date.now()): boolean { return now < blockedUntil; }
export function notePublicReadOverload(now = Date.now()): void {
  consecutiveOverloads = Math.min(5, consecutiveOverloads + 1);
  blockedUntil = Math.max(blockedUntil, now + Math.min(60_000, 4_000 * 2 ** consecutiveOverloads));
}
export function notePublicReadSuccess(now = Date.now()): void {
  if (now >= blockedUntil) { consecutiveOverloads = 0; blockedUntil = 0; }
}
function reserve(): () => void {
  active++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    active--;
    drain();
  };
}
function drain() {
  while (active < MAX_CONCURRENT_PUBLIC_READS && waiting.length) {
    const next = waiting.shift()!;
    next.signal.removeEventListener("abort", next.abort);
    if (next.signal.aborted) next.reject(stoppedError());
    else if (publicReadCircuitBlocked()) next.reject(circuitError());
    else next.resolve(reserve());
  }
}
export function acquirePublicReadPermit(signal: AbortSignal): Promise<() => void> {
  if (signal.aborted) return Promise.reject(stoppedError());
  if (publicReadCircuitBlocked()) return Promise.reject(circuitError());
  if (active < MAX_CONCURRENT_PUBLIC_READS && waiting.length === 0) return Promise.resolve(reserve());
  return new Promise((resolve, reject) => {
    const entry: Waiting = {
      signal,
      resolve,
      reject,
      abort: () => {
        const index = waiting.indexOf(entry);
        if (index >= 0) waiting.splice(index, 1);
        reject(stoppedError());
      },
    };
    waiting.push(entry);
    signal.addEventListener("abort", entry.abort, { once: true });
  });
}
