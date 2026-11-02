import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  sameMultimodelInstrument,
  currentMultimodelObservation,
  latestConsensusBySymbol,
} from "../src/domain/multimodel-observation-boundary.ts";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const now = Date.parse("2026-11-01T12:00:00Z");

test("selected BTC must never display ETH, SOL or another instrument's model rows", () => {
  assert.equal(sameMultimodelInstrument("BTC-USDT:perpetual", "BTC"), true);
  assert.equal(sameMultimodelInstrument("BTC-USDT:PERPETUAL", "btc-usdt:perpetual"), true);
  assert.equal(sameMultimodelInstrument("ETH-USDT:perpetual", "BTC"), false);
  assert.equal(sameMultimodelInstrument("SOL-USDT:perpetual", "ETH"), false);
  assert.equal(sameMultimodelInstrument("", "BTC"), false);
  assert.equal(sameMultimodelInstrument(null, "BTC"), false);
  assert.equal(sameMultimodelInstrument(42, "ETH"), false);
  assert.equal(sameMultimodelInstrument("BTC-USDT:perpetual", undefined), false);
  const previousAsset = [
    {instrument_id: "BTC-USDT:perpetual", provider: "KRONOS", direction_score: 0.95},
    {instrument_id: "ETH-USDT:perpetual", provider: "VETO_CORE", direction_score: -0.70},
  ];
  assert.deepEqual(
    previousAsset.filter((row) => sameMultimodelInstrument(row.instrument_id, "ETH")).map((row) => row.provider),
    ["VETO_CORE"],
  );
});

test("unreachable, missing, stale or future observations cannot be current", () => {
  assert.equal(currentMultimodelObservation(now - 3_000, now, 120_000, "LIVE"), true);
  assert.equal(currentMultimodelObservation(now - 120_001, now, 120_000, "LIVE"), false);
  assert.equal(currentMultimodelObservation(now - 3_000, now, 120_000, "DEGRADED"), false);
  assert.equal(currentMultimodelObservation(now - 3_000, now, 120_000, "CONNECTING"), false);
  assert.equal(currentMultimodelObservation(now - 3_000, now, 120_000, "EMPTY"), false);
  assert.equal(currentMultimodelObservation(now - 3_000, now, 120_000, "MISSING_ENV"), false);
  assert.equal(currentMultimodelObservation(now + 5_001, now, 120_000, "LIVE"), false);
  assert.equal(currentMultimodelObservation(now + 5_000, now, 120_000, "LIVE"), true);
  for (const value of [0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(currentMultimodelObservation(value, now, 120_000, "LIVE"), false);
  }
  assert.equal(currentMultimodelObservation(now, Number.NaN, 120_000, "LIVE"), false);
});

test("consensus selection keeps the newest observed row and rejects future poison", () => {
  const old = {symbol:"BTC",observed_at:new Date(now - 45_000).toISOString(),fresh:true,state:"READY"};
  const latest = {symbol:"BTC",observed_at:new Date(now - 1_000).toISOString(),fresh:true,state:"READY"};
  const future = {symbol:"BTC",observed_at:new Date(now + 20_000).toISOString(),fresh:false,state:"READY"};
  const eth = {symbol:"ETH",observed_at:new Date(now - 25_000).toISOString(),fresh:false,state:"INSUFFICIENT"};
  const selected = latestConsensusBySymbol([latest,old,future,eth],now);
  assert.equal(selected.BTC,latest, "an older row must not overwrite the latest one");
  assert.equal(selected.ETH,eth);
  assert.equal(latestConsensusBySymbol([future],now).BTC,undefined);
  assert.deepEqual(latestConsensusBySymbol([latest],Number.NaN),{});
});

test("polling stalls must not leave yesterday's provider evidence marked LIVE", () => {
  assert.equal(currentMultimodelObservation(now - 30_000,now,120_000,"LIVE"),true);
  assert.equal(currentMultimodelObservation(now - 30_000,now + 121_000,120_000,"LIVE"),false);
  assert.equal(currentMultimodelObservation(now - 30_000,now + 121_000,120_000,"DEGRADED"),false);
});

test("shared multimodel hook filters both provider rows and consensus by selected instrument", () => {
  const hook = read("src/data/intelligence/use-multimodel-live.ts");
  assert.match(hook, /rows\.filter\(\(row\) =>\s*typeof row\?\.provider === "string" && sameMultimodelInstrument\(row\.instrument_id, instrumentId\)/);
  assert.match(hook, /consensusRows\.find\(\(row\) =>\s*sameMultimodelInstrument\(row\.instrument_id, instrumentId\)/);
  assert.match(hook, /fresh: currentMultimodelObservation\(observedMs, now, maxAgeForProvider\(row\.provider\), selectedTransport\)/);
  assert.match(hook, /const consensusFresh = currentMultimodelObservation\(consensusObservedMs, now, maxAgeForProvider\("KRONOS"\), selectedTransport\)/);
  assert.match(hook, /if \(transport === "DEGRADED"\) return "DEGRADED";/);
  assert.match(hook, /const active = normalized\.filter\(\(row\) => row\.fresh\)/);
  assert.match(hook, /transportInstrumentId === instrumentId \? transport : "CONNECTING"/);
  assert.match(hook, /setTransportInstrumentId\(instrumentId\)/);
  assert.match(hook, /setTransport\("CONNECTING"\)/);
  assert.match(hook, /transport: selectedTransport/);
  assert.match(hook, /isLive: selectedTransport === "LIVE"/);
  assert.match(hook, /bySymbol: latestConsensusBySymbol\(normalized, now\)/);
  assert.equal((hook.match(/retryAfterMs = 60_000;/g) ?? []).length, 2,
    "both per-asset and universe polls must back off for one minute on outage");
  assert.match(hook, /retryAfterMs = resultState === "LIVE" \? 5_000 : 30_000/);
  assert.match(hook, /retryAfterMs = next\.length \? 5_000 : 30_000/);

  assert.match(hook, /const evidenceNow = useEvidenceClock\(\)/);
  assert.equal((hook.match(/const now = evidenceNow;/g) ?? []).length, 2,
    "selected model and universe model views must expire independently of responses");
  assert.match(hook, /\[rows, consensusRows, selectedTransport, instrumentId, evidenceNow\]/);
  assert.match(hook, /\[rows, transport, evidenceNow\]/);
  assert.match(hook, /fresh: currentMultimodelObservation\(observedMs, now, maxAgeForProvider\("KRONOS"\), transport\)/);

});

test("Command source desk does not expose a stale provider direction or fake current consensus", () => {
  const ui = read("src/components/command/decision-experience.tsx");
  for (const name of ["VETO_CORE", "KRONOS", "FINGPT"]) {
    assert.ok(ui.includes('models.providerStatuses.' + name + ' === "LIVE"'));
  }
  assert.match(ui, /const consensusState = models\.consensusStatus/);
  assert.match(ui, /NO CURRENT CONSENSUS/);
  assert.match(ui, /SOURCE STATUS/);
  assert.match(ui, /No currently verified sensor output/);
  assert.match(ui, /row\.dataset === dataset && sameMultimodelInstrument\(row\.instrument_id, symbol\)/);
  assert.match(ui, /const healthAvailable = health\.transport === "LIVE"/);
  assert.match(ui, /healthAvailable \? \(value \?\? "PENDING"\) : "UNAVAILABLE"/);
  assert.doesNotMatch(ui, /row\.instrument_id === symbol/);
});
