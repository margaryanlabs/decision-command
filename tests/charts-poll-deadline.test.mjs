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

function mountPolling(fetchImpl, clock = Date) {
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
  // This stub tests the request-time cutoff. The real OHLCV/interval rules
  // are exercised separately in auto-chart analysis domain tests.
  const closedAt = (rows, _interval, asOf) =>
    rows.filter((row) => !Number.isFinite(row.closeTime) || row.closeTime <= asOf);
  new Function(
    "useEffect", "AbortController", "window", "fetchCandles",
    "setSource", "setClock", "Date", "key", "symbol", "interval",
    "reload", "EMPTY", "closedAutoChartCandles", pollingEffect,
  )(
    (effect) => { cleanup = effect(); },
    FakeAbortController, fakeWindow, fakeFetch, setSource, () => {}, clock,
    "BTC:4h", "BTC", "4h", 0,
    { key: "", rows: [], fetchedAt: 0, pending: true, failed: false }, closedAt,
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

test("a bar that closes while fetch is in flight is not promoted to verified history", async () => {
  // At t=999 the 0..999 candle is still forming. The HTTP response arrives
  // at t=1001, but its original snapshot must not be reinterpreted as final.
  let now = 999;
  let resolveFetch;
  const poll = mountPolling(
    () => new Promise((resolve) => { resolveFetch = resolve; }),
    { now: () => now },
  );
  now = 1001;
  resolveFetch([
    { openTime: -100, closeTime: 899, close: 40 },
    { openTime: 0, closeTime: 999, close: 42 },
  ]);
  await flush();
  assert.equal(poll.state.failed, false, "healthy transport may still succeed");
  assert.equal(poll.state.fetchedAt, 1001, "receipt is when response arrived");
  assert.deepEqual(poll.state.rows, [
    { openTime: -100, closeTime: 899, close: 40 },
  ], "only bars fully closed BEFORE request start are eligible");
  poll.unmount();
});
