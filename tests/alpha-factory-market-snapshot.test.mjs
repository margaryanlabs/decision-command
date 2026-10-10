import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import test from "node:test";
import { syntheticCandles } from "../src/lib/alpha-factory.ts";
import { publicMarketSnapshot } from "../src/lib/alpha-factory-market.server.ts";
import { acceptBrowserMarketSnapshot, parseBrowserMarketSnapshot } from "../src/lib/alpha-factory-market-client.ts";

function fixture() {
  const candles = syntheticCandles().slice(0, 720);
  const raw = candles.map((b) => [
    b.time / 1000, b.open.toString(), b.high.toString(), b.low.toString(),
    b.close.toString(), "0", "2.5", "12"
  ]);
  const payload = { error: [], result: { XXBTZUSD: raw, last: 123456 } };
  const now = candles[719].time + 1800000; // Final bar is unfinished.
  return { candles, payload, now };
}
function asResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}
function goodFetch(payload) {
  return async (url, init) => {
    assert.equal(url, "https://api.kraken.com/0/public/OHLC?pair=XBTUSD&interval=60");
    assert.equal(init.method, "GET");
    assert.equal(init.redirect, "error");
    return asResponse(payload);
  };
}
function sha(data) {
  return Promise.resolve(createHash("sha256").update(data).digest("hex"));
}
test("read-only source yields bounded, self-consistent real-format research snapshot", async () => {
  const { payload, now, candles } = fixture();
  const result = await publicMarketSnapshot(goodFetch(payload), () => now);
  assert.equal(result.source, "KRAKEN_PUBLIC_SPOT_XBTUSD_1H");
  assert.equal(result.ok, true);
  assert.equal(result.authority, "RESEARCH_ONLY");
  assert.equal(result.closedBars, 719);
  assert.equal(result.lastCandleExcluded, true);
  assert.equal(result.candles.at(-1).time, candles[718].time);
  assert.equal(result.intervalMs, 3600000);
  assert.equal(result.datasetSha256,
    createHash("sha256").update(JSON.stringify(result.candles)).digest("hex"));
  assert.deepEqual(
    await acceptBrowserMarketSnapshot(result, sha, now + 100),
    result
  );
});
test("uncommitted final market OHLC does not change the dataset fingerprint", async () => {
  const first = fixture(), second = fixture();
  second.payload.result.XXBTZUSD.at(-1)[4] = "1e99";
  const a = await publicMarketSnapshot(goodFetch(first.payload), () => first.now);
  const b = await publicMarketSnapshot(goodFetch(second.payload), () => second.now);
  assert.deepEqual(a.candles, b.candles);
  assert.equal(a.datasetSha256, b.datasetSha256);
});
test("server fails closed on public exchange outage, wrong pair, gaps, and payload over budget", async () => {
  const { payload, now } = fixture();
  await assert.rejects(publicMarketSnapshot(async () => asResponse(payload, 502), () => now), /BAD_STATUS/);
  await assert.rejects(publicMarketSnapshot(async () => { throw Error("blocked"); }, () => now), /FETCH_FAILED/);
  await assert.rejects(publicMarketSnapshot(async () => new Response("x".repeat(800001)), () => now), /TOO_LARGE/);
  const wrong = structuredClone(payload);
  wrong.result = { ETHUSD: wrong.result.XXBTZUSD };
  await assert.rejects(publicMarketSnapshot(goodFetch(wrong), () => now), /INTEGRITY_FAILED/);
  const gap = structuredClone(payload);
  gap.result.XXBTZUSD[120][0] += 3600;
  await assert.rejects(publicMarketSnapshot(goodFetch(gap), () => now), /INTEGRITY_FAILED/);
});
test("client rejects stale, modified, mismatched and fraudulent authority envelopes", async () => {
  const { payload, now } = fixture();
  const good = await publicMarketSnapshot(goodFetch(payload), () => now);
  assert.throws(() => parseBrowserMarketSnapshot(good, now + 601000), /stale/);
  const forged = { ...good, authority: "LIVE_EXECUTION" };
  assert.throws(() => parseBrowserMarketSnapshot(forged, now + 100), /metadata/);
  const modified = structuredClone(good);
  modified.candles[1].close += 0.0001;
  await assert.rejects(acceptBrowserMarketSnapshot(modified, sha, now + 100), /fingerprint/);
  const duplicate = structuredClone(good);
  duplicate.candles[100].time = duplicate.candles[99].time;
  assert.throws(() => parseBrowserMarketSnapshot(duplicate, now + 100), /OHLC/);
});
