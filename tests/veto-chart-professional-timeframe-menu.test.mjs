import test from "node:test";
import assert from "node:assert/strict";
import { normalizeTimeframeFavorites, toggleTimeframeFavorite, quickTimeframes, timeframeLabel, isTerminalTimeframe } from "../src/domain/chart-timeframe-preferences.ts";

test("stored favorites are validated, unique and chronological", () => {
  assert.deepEqual(normalizeTimeframeFavorites(null), ["5m","15m","1h","4h","1d"]);
  assert.deepEqual(normalizeTimeframeFavorites(["1d","5m","5m","1s","__proto__",null]), ["5m","1d"]);
  assert.deepEqual(normalizeTimeframeFavorites([]), []);
});
test("favorite toggling cannot enable a transport-only interval", () => {
  assert.deepEqual(toggleTimeframeFavorite(["5m","1d"],"5m"), ["1d"]);
  assert.deepEqual(toggleTimeframeFavorite(["1d"],"1h"), ["1h","1d"]);
  assert.deepEqual(toggleTimeframeFavorite(["1d"],"1s"), ["1d"]);
  assert.equal(isTerminalTimeframe("3m"),false);
});
test("quick bar is bounded, ordered and always retains active interval", () => {
  assert.deepEqual(quickTimeframes(["5m","15m","1h","4h"],"1d"),["5m","15m","1d"]);
  assert.deepEqual(quickTimeframes([],"4h"),["4h"]);
  assert.deepEqual(quickTimeframes(["5m","15m"],"1d",1),["1d"]);
  assert.deepEqual(quickTimeframes(["5m"],"1s"),[]);
  assert.equal(timeframeLabel("1d"),"1D");
});
