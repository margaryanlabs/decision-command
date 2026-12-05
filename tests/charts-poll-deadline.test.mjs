import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { closedNativeFixedCandles } from "../src/domain/auto-chart-analysis.ts";
import { reconcileClosedCandles } from "../src/data/market/chart-open-candle.ts";
import { reuseWorkspaceCandles } from "../src/domain/chart-workspace.ts";

// Behavioral regression against the *actual* polling effect source. It needs
// no React mount or exchange network, so a transport that ignores abort can be
// simulated deterministically without waiting fifteen real seconds.
const source = fs.readFileSync(
  new URL("../src/components/charts/veto-charts-experience.tsx", import.meta.url),
  "utf8",
);
const start = source.lastIndexOf("  useEffect(() => {", source.indexOf("    let cancelled = false,"));
const endMatch=source.slice(start).match(/^  \}, \[key, symbol, interval, reload, binanceSelected,[^\n]+\]\);$/m);
const endMarker=endMatch?.[0]??"UNMATCHED_POLLING_EFFECT";
const end = source.indexOf(endMarker, start);
assert.ok(start >= 0 && end > start, "real market polling effect must be located");
const pollingEffect = stripTypeScriptTypes(source.slice(start, end + endMarker.length));

function mountPolling(fetchImpl, clock = Date, initialState = { key: "", rows: [], fetchedAt: 0, pending: true, failed: false }, requestedMarket = null, professional = false, extendedResearch = null) {
  const timers = new Map();
  let nextId = 0;
  let cleanup;
  let requests = 0;
  let state = { ...initialState };
  const fakeWindow = {
    setTimeout(fn, delay) {
      const id = ++nextId;
      timers.set(id, { fn, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
    addEventListener() {},
    removeEventListener() {},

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
  const recovery = { current: null };
  const previous = initialState.key === "BTC:4h"
    ? { key: initialState.key, rows: initialState.rows } : null;
  // This stub tests the request-time cutoff. The real OHLCV/interval rules
  // are exercised separately in auto-chart analysis domain tests.
  const closedAt = (rows, _interval, asOf) =>
    rows.filter((row) => !Number.isFinite(row.closeTime) || row.closeTime < asOf);
  new Function(
    "useEffect", "AbortController", "window", "fetchCandles",
    "setSource", "setClock", "Date", "key", "symbol", "interval",
    "reload", "EMPTY", "closedAutoChartCandles", "document", "navigator",
    "nextChartCandlePollDelay", "binanceSelected", "selectedIdentityReady",
    "selectedBinanceCatalogStatus", "requestedSavedMarket",
    "candleReconciliation", "requestRestRecovery", "reconcileClosedCandles", "professionalPreview", "candleVenue", "closedNativeFixedCandles", "extendedResearch", pollingEffect,
  )(
    (effect) => { cleanup = effect(); },
    FakeAbortController, fakeWindow, fakeFetch, setSource, () => {}, clock,
    "BTC:4h", "BTC", "4h", 0,
    { key: "", rows: [], fetchedAt: 0, pending: true, failed: false }, closedAt,
    { visibilityState: "visible", addEventListener() {}, removeEventListener() {} },
    { onLine: true }, () => 60_000,
    false, true, "ready", requestedMarket, { current: previous }, recovery, reconcileClosedCandles, professional, "hyperliquid", closedNativeFixedCandles, extendedResearch,
  );
  return {
    get state() { return state; },
    get requests() { return requests; },
    get activeTimers() { return timers.size; },
    get delays() { return [...timers.values()].map(timer => timer.delay); },
    recover() { recovery.current?.(); },
    deadline() {
      const match = [...timers].find(([,item]) => item.delay === 15_000);
      assert.ok(match, "an active 15-second deadline must exist");
      timers.delete(match[0]); // Native setTimeout expires before invoking fn.
      match[1].fn();
    },
    refresh() {
      const match = [...timers].find(([,item]) => item.delay === 60_000);
      assert.ok(match, "a deadline/receipt must schedule the next closed-bar poll");
      timers.delete(match[0]);
      match[1].fn();
    },
    unmount() { cleanup(); },
  };
}
const flush = () => new Promise((resolve) => setImmediate(resolve));

test("the restored chart stays idle while a linked market is being verified", () => {
  const poll = mountPolling(() => Promise.resolve([]), Date, undefined, "ETH");
  assert.equal(poll.requests, 0);
  assert.equal(poll.activeTimers, 0);
});

test("a never-settling transport cannot keep the chart loading or poll busy forever", async () => {
  const poll = mountPolling(() => new Promise(() => {}));
  assert.equal(poll.requests, 1);
  poll.deadline();
  await flush();
  assert.equal(poll.state.failed, true);
  assert.equal(poll.state.pending, false);
  assert.equal(poll.activeTimers, 1, "next poll is scheduled after fail-closed timeout");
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
  const rows = [{ openTime: 0, closeTime: 100, close: 42 }];
  const poll = mountPolling(() => Promise.resolve(rows));
  await flush();
  assert.equal(poll.state.failed, false);
  assert.deepEqual(poll.state.rows, rows);
  assert.ok(poll.state.fetchedAt > 0);
  assert.equal(poll.activeTimers, 1, "healthy response schedules the next poll");
  poll.unmount();
  assert.equal(poll.activeTimers, 0, "cleanup removes the refresh timer");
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

test("a same-market retry enters pending and cannot reverify cached bars before success", async () => {
  const previous = {
    key: "BTC:4h", rows: [{ openTime: 0, close: 42, closeTime: 800 }],
    fetchedAt: 1_700_000_000_000, pending: false, failed: true,
  };
  let resolveRetry;
  const poll = mountPolling(
    () => new Promise((resolve) => { resolveRetry = resolve; }),
    Date,
    previous,
  );
  assert.equal(poll.requests, 1);
  assert.equal(poll.state.key, "BTC:4h");
  assert.equal(poll.state.pending, true, "retry must show loading rather than stale failure");
  assert.equal(poll.state.failed, false, "retry clears the prior error while loading");
  assert.deepEqual(poll.state.rows, previous.rows, "cached bars may remain visible as context");
  assert.match(source, /current\.failed \|\| current\.pending \|\| !isChartSourceFetchRecent/,
    "cached bars must NOT become READY while retry is pending");
  resolveRetry([{ openTime: 100, close: 43, closeTime: 900 }]);
  await flush();
  assert.equal(poll.state.pending, false);
  assert.equal(poll.state.failed, false);
  assert.equal(poll.state.rows.at(-1).close, 43);
  poll.unmount();
});

test("a failed retry retains old observations as untrusted and a market switch clears them", async () => {
  const previous = {
    key: "BTC:4h", rows: [{ openTime: 0, close: 42, closeTime: 800 }],
    fetchedAt: 1_700_000_000_000, pending: false, failed: true,
  };
  const poll = mountPolling(() => Promise.reject(new Error("provider offline")), Date, previous);
  assert.equal(poll.state.pending, true);
  await flush();
  assert.equal(poll.state.pending, false);
  assert.equal(poll.state.failed, true);
  assert.deepEqual(poll.state.rows, previous.rows, "retain old context, not trusted evidence");
  poll.unmount();

  let resolveLate;
  const switched = mountPolling(
    () => new Promise((resolve) => { resolveLate = resolve; }),
    Date,
    { ...previous, key: "ETH:4h", failed: false },
  );
  assert.equal(switched.state.key, "BTC:4h");
  assert.equal(switched.state.pending, true);
  assert.deepEqual(switched.state.rows, [], "ETH bars must never appear in BTC view");
  switched.unmount();
  resolveLate([{ close: 999, closeTime: 900 }]);
  await flush();
  assert.deepEqual(switched.state.rows, [], "old market's late fetch must not publish after cleanup");
});


test("a socket recovery immediately schedules a REST snapshot and respects throttling", async () => {
  let fail = false;
  const poll = mountPolling(() => fail
    ? Promise.reject(new Error("BINANCE_SOURCE_HTTP_429"))
    : Promise.resolve([{ openTime: 0, closeTime: 100, close: 42 }]));
  await flush();
  assert.equal(poll.requests, 1);
  fail = true;
  poll.recover();
  assert.equal(poll.requests, 2);
  await flush();
  assert.equal(poll.state.failed, true);
  assert.ok(poll.delays[0] >= 119_000);
  poll.recover();
  assert.equal(poll.requests, 2);
  poll.unmount();
});

test("professional polling applies strict native history at the request boundary",async()=>{
  const span=14400000;
  const boundary=Math.floor(1800000000000/span)*span;
  let now=boundary-1,resolveFetch;
  const bar=openTime=>({openTime,closeTime:openTime+span-1,open:100,high:102,low:99,close:101,volume:5,trades:2});
  const poll=mountPolling(()=>new Promise(resolve=>{resolveFetch=resolve}),{now:()=>now},undefined,null,true);
  now=boundary+1;
  resolveFetch([bar(boundary-2*span),bar(boundary-span),bar(boundary)]);
  await flush();
  assert.equal(poll.state.failed,false);
  assert.deepEqual(poll.state.rows,[bar(boundary-2*span)]);
  assert.equal(poll.state.fetchedAt,now);
  poll.unmount();
});

test("primary REST polling stays idle in extended research",()=>{
  const poll=mountPolling(()=>Promise.resolve([]),Date,undefined,null,true,"30m");
  assert.equal(poll.requests,0);
  assert.equal(poll.activeTimers,0);
});


// The same hard-deadline behavior is required by Multi-Chart and the new
// extended-timeframe research view. Exercise the real hook without a React
// or network dependency; fake timers deliberately ignore transport abort.
const comparisonSource=fs.readFileSync(new URL("../src/components/charts/veto-chart-workspace.tsx",import.meta.url),"utf8");
const comparisonStart=comparisonSource.indexOf("export function useComparisonCandles(");
// End at the hook boundary, before the next UI helper (which may contain JSX).
const comparisonEnd=comparisonSource.indexOf("\nconst noop=()=>{};",comparisonStart);
assert.ok(comparisonStart>=0&&comparisonEnd>comparisonStart);
const comparisonHook=stripTypeScriptTypes(comparisonSource.slice(comparisonStart,comparisonEnd).replace("export function","function"));
function mountComparison(fetchImpl){
  const loading={rows:[],status:"loading"};
  let snapshot=loading,cleanup,requests=0,seq=0,now=1_800_000_000_000;
  const timers=new Map();
  const setTimer=(fn,delay)=>{const id=++seq;timers.set(id,{fn,delay});return id;};
  const clearTimer=id=>timers.delete(id);
  const listeners=new Map();
  const events={addEventListener(name,fn){listeners.set(name,fn);},removeEventListener(name){listeners.delete(name);}};
  const network={onLine:true};
  const hook=new Function("useState","useEffect","loading","fetchCandles","canReadWorkspaceCandle","isChartCloseCurrent","nextChartCandlePollDelay","setTimeout","clearTimeout","AbortController","document","navigator","window","Date","reuseWorkspaceCandles",comparisonHook+"\nreturn useComparisonCandles;")(
    initial=>[initial,update=>{snapshot=typeof update==="function"?update(snapshot):update;}],
    effect=>{cleanup=effect();},loading,(...args)=>{requests++;return fetchImpl(...args);},
    ()=>true,()=>true,()=>60_000,setTimer,clearTimer,AbortController,
    {...events,hidden:false},network,events,{now:()=>now},reuseWorkspaceCandles);
  hook("BTC","30m",true,240);
  return {get snapshot(){return snapshot;},get requests(){return requests;},get timers(){return timers.size;},
    fire(delay){const entry=[...timers].find(([,timer])=>timer.delay===delay);assert.ok(entry,"expected active timer "+delay);timers.delete(entry[0]);now+=delay;entry[1].fn();},
    connection(online){network.onLine=online;listeners.get(online?"online":"offline")?.();},
    get delays(){return [...timers.values()].map(timer=>timer.delay);},
    unmount(){cleanup();}};
}
test("extended research recovers from an abort-ignoring transport and ignores its late response",async()=>{
  let late;
  const row={openTime:0,closeTime:1799999,close:42};
  let attempt=0;
  const poll=mountComparison(()=>++attempt===1?new Promise(resolve=>{late=resolve;}):Promise.resolve([row]));
  assert.equal(poll.requests,1);
  poll.fire(12_000);
  await flush();
  assert.equal(poll.snapshot.status,"unavailable");
  assert.equal(poll.timers,1);
  late([{...row,close:999}]);
  await flush();
  assert.deepEqual(poll.snapshot.rows,[]);
  poll.fire(60_000);
  await flush();
  assert.equal(poll.requests,2);
  assert.equal(poll.snapshot.status,"current");
  assert.deepEqual(poll.snapshot.rows,[row]);
  poll.unmount();
  assert.equal(poll.timers,0);
});
test("extended research cannot publish an expired snapshot after unmount",async()=>{
  let late;
  const poll=mountComparison(()=>new Promise(resolve=>{late=resolve;}));
  poll.unmount();
  late([{openTime:0,closeTime:1799999,close:999}]);
  await flush();
  assert.equal(poll.snapshot.status,"loading");
  assert.deepEqual(poll.snapshot.rows,[]);
  assert.equal(poll.timers,0);
});

test("comparison reconnect cannot bypass venue cooldown for HTTP 429 or 451",async()=>{
  for(const [code,delay] of [[429,120_000],[451,300_000]]){
    let attempt=0;
    const poll=mountComparison(()=>++attempt===1?Promise.reject(new Error("BINANCE_SOURCE_HTTP_"+code)):Promise.resolve([{openTime:0,closeTime:1799999,close:42}]));
    await flush();
    assert.equal(poll.snapshot.status,"unavailable");
    assert.deepEqual(poll.delays,[delay]);
    poll.connection(false);
    poll.connection(true);
    assert.equal(poll.requests,1);
    assert.deepEqual(poll.delays,[delay]);
    poll.fire(delay);
    await flush();
    assert.equal(poll.requests,2);
    assert.equal(poll.snapshot.status,"current");
    poll.unmount();
  }
});
test("comparison exit cancels the deadline even if transport never settles",async()=>{
  const poll=mountComparison(()=>new Promise(()=>{}));
  assert.equal(poll.timers,1);
  poll.unmount();
  assert.equal(poll.timers,0);
  await flush();
  assert.equal(poll.snapshot.status,"loading");
  assert.equal(poll.timers,0);
});
