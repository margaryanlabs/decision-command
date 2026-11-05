import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

// Behavioral regression against the *actual* polling effect source. It needs
// no React mount or exchange network, so a transport that ignores abort can be
// simulated deterministically without waiting fifteen real seconds.
const source = fs.readFileSync(
  new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url),
  "utf8",
);
const start = source.indexOf("  useEffect(() => {\n    let cancelled = false,");
const endMarker = "  }, [key, symbol, interval, reload]);";
const end = source.indexOf(endMarker, start);
assert.ok(start >= 0 && end > start, "real market polling effect must be located");
const pollingEffect = source.slice(start, end + endMarker.length)
  // Only TypeScript type syntax is removed; the effect's behavior is unchanged.
  .replace("let controller: AbortController | null = null;", "let controller = null;")
  .replace("let timeout: number | undefined;", "let timeout;")
  .replace("new Promise<never>", "new Promise");

function mountPolling(fetchImpl) {
  const timers = new Map();
  let nextId = 0;
  let intervalTick;
  let cleanup;
  let requests = 0;
  let state = { key: "", rows: [], fetchedAt: 0, pending: true, failed: false };
  const fakeWindow = {
    setTimeout(fn, delay) {
      const id = ++nextId;
      timers.set(id, { fn, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    setInterval(fn) { intervalTick = fn; return 101; },
    clearInterval() { intervalTick = undefined; },
  };
  class FakeAbortController {
    signal = { aborted: false };
    abort() { this.signal.aborted = true; }
  }
  const setSource = (update) => {
    state = typeof update === "function" ? update(state) : update;
  };
  const fakeFetch = (...args) => {
    requests += 1;
    return fetchImpl(...args);
  };
  new Function(
    "useEffect", "AbortController", "window", "fetchCandles",
    "setSource", "setClock", "Date", "key", "symbol", "interval",
    "reload", "EMPTY", pollingEffect,
  )(
    (effect) => { cleanup = effect(); },
    FakeAbortController, fakeWindow, fakeFetch, setSource, () => {}, Date,
    "BTC:4h", "BTC", "4h", 0,
    { key: "", rows: [], fetchedAt: 0, pending: true, failed: false },
  );
  return {
    get state() { return state; },
    get requests() { return requests; },
    get activeTimers() { return timers.size; },
    deadline() {
      const entry = [...timers.values()].find((item) => item.delay === 15_000);
      assert.ok(entry, "an active 15-second deadline must exist");
      entry.fn();
    },
    refresh() { assert.ok(intervalTick); intervalTick(); },
    unmount() { cleanup(); },
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("a never-settling transport cannot keep the chart loading or poll busy forever", async () => {
  const poll = mountPolling(() => new Promise(() => {}));
  assert.equal(poll.requests, 1);
  poll.deadline();
  await flush();
  assert.equal(poll.state.failed, true);
  assert.equal(poll.state.pending, false);
  assert.equal(poll.activeTimers, 0);
  poll.refresh();
  assert.equal(poll.requests, 2, "the next 60-second refresh must be allowed");
  poll.unmount();
});

test("a late response after deadline never overwrites failed source provenance", async () => {
  let resolveLate;
  const poll = mountPolling(() => new Promise((resolve) => { resolveLate = resolve; }));
  poll.deadline();
  await flush();
  assert.equal(poll.state.failed, true);
  resolveLate([{ close: 100 }]);
  await flush();
  assert.equal(poll.state.failed, true);
  assert.deepEqual(poll.state.rows, []);
  assert.equal(poll.state.fetchedAt, 0);
  poll.unmount();
});

test("a healthy source finishes before deadline and releases its timer", async () => {
  const rows = [{ close: 42 }];
  const poll = mountPolling(() => Promise.resolve(rows));
  await flush();
  assert.equal(poll.state.failed, false);
  assert.deepEqual(poll.state.rows, rows);
  assert.ok(poll.state.fetchedAt > 0);
  assert.equal(poll.activeTimers, 0);
  poll.unmount();
});

test("unmount/market switch cannot publish an old request's late resolution", async () => {
  let resolveLate;
  const poll = mountPolling(() => new Promise((resolve) => { resolveLate = resolve; }));
  poll.unmount();
  resolveLate([{ close: 100 }]);
  await flush();
  assert.equal(poll.state.failed, false);
  assert.deepEqual(poll.state.rows, []);
  assert.equal(poll.state.fetchedAt, 0);
});
