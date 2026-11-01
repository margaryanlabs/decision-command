import test from "node:test";
import assert from "node:assert/strict";
import {
  sameMultimodelInstrument,
  currentMultimodelObservation,
  latestConsensusBySymbol,
} from "../src/domain/multimodel-observation-boundary.ts";

const now = Date.parse("2026-11-01T12:00:00Z");

test("all ten canonical production symbols resolve to the selected instrument", () => {
  for (const symbol of ["BTC", "ETH", "SOL", "BNB", "XRP", "DOGE", "AVAX", "LINK", "SUI", "AAVE"]) {
    assert.equal(sameMultimodelInstrument(symbol + "-USDT:perpetual", symbol), true);
  }
});

test("foreign, absent and malformed instrument identifiers never match", () => {
  assert.equal(sameMultimodelInstrument("BTC-USDT:perpetual", "ETH"), false);
  for (const invalid of [undefined, null, {}, ""]) {
    assert.equal(sameMultimodelInstrument(invalid, "BTC"), false);
  }
});

test("unrefreshed model data loses current status solely as time advances", () => {
  assert.equal(currentMultimodelObservation(now - 110_000, now, 120_000, "LIVE"), true);
  assert.equal(currentMultimodelObservation(now - 110_000, now + 20_000, 120_000, "LIVE"), false);
});

test("loss of transport cannot preserve a previously current observation", () => {
  for (const status of ["DEGRADED", "EMPTY", "CONNECTING", "MISSING_ENV"]) {
    assert.equal(currentMultimodelObservation(now - 1_000, now, 120_000, status), false);
  }
});

test("invalid/future timestamps and unsupported time windows fail closed", () => {
  for (const value of [0, -1, NaN, Infinity, now + 5_001]) {
    assert.equal(currentMultimodelObservation(value, now, 120_000, "LIVE"), false);
  }
  assert.equal(currentMultimodelObservation(now - 100, now, 0, "LIVE"), false);
});

test("newest valid consensus wins regardless of response array ordering", () => {
  const older = {symbol:"BTC",observed_at:new Date(now - 60_000).toISOString(),fresh:true};
  const newer = {symbol:"BTC",observed_at:new Date(now - 1_000).toISOString(),fresh:true};
  assert.equal(latestConsensusBySymbol([newer,older],now).BTC,newer);
  assert.equal(latestConsensusBySymbol([older,newer],now).BTC,newer);
});

test("future and invalid consensus rows cannot overwrite actual evidence", () => {
  const good = {symbol:"BTC",observed_at:new Date(now - 1_000).toISOString(),fresh:true};
  const future = {symbol:"BTC",observed_at:new Date(now + 40_000).toISOString(),fresh:false};
  const bad = {symbol:"BTC",observed_at:"bad",fresh:false};
  assert.equal(latestConsensusBySymbol([good,future,bad],now).BTC,good);
  assert.deepEqual(latestConsensusBySymbol([future,bad],now),{});
});

test("current consensus is preferred to a newer but invalidated record", () => {
  const current = {symbol:"BTC",observed_at:new Date(now - 30_000).toISOString(),fresh:true};
  const stale = {symbol:"BTC",observed_at:new Date(now - 10_000).toISOString(),fresh:false};
  assert.equal(latestConsensusBySymbol([stale,current],now).BTC,current);
});
