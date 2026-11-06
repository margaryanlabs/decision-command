import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { summarizeRadarObservation, radarUnavailable, rankRadarObservations } from "../src/domain/veto-charts-radar.ts";

const base = {
  status:"READY", direction:"UP", latestPrice:100, lastChangePct:2.2, atr14:4,
  lastCloseTime:1_780_000_000_000,
  rows:Array.from({length:80},(_,i)=>({openTime:i,closeTime:i+1,open:100,high:103,low:98,close:100,volume:10,trades:2})),
  supports:[{kind:"support",price:98,touches:3,firstTime:1000,lastTime:2000,source:"confirmed_pivots"}],
  resistances:[{kind:"resistance",price:108,touches:2,firstTime:1000,lastTime:2000,source:"confirmed_pivots"}],
};

test("nearby level uses ATR distance and observed evidence only",()=>{
  const r=summarizeRadarObservation("BTC",base);
  assert.equal(r.status,"READY");
  assert.equal(r.proximity,"NEAR");
  assert.equal(r.nearestLevel?.kind,"support");
  assert.equal(r.distanceAtr,.5);
  assert.equal(r.distancePct,2);
  assert.equal(r.move20Pct,2.2);
});

test("stale or incomplete observations do not expose fake scores or levels",()=>{
  for(const analysis of [{...base,status:"STALE"}, {...base,rows:base.rows.slice(0,6)}, {...base,status:"INSUFFICIENT"}]){
    const r=summarizeRadarObservation("SOL",analysis);
    assert.notEqual(r.status,"READY");
    assert.equal(r.proximity,"UNKNOWN");
    assert.equal(r.nearestLevel,null);
    assert.equal(r.price,null);
  }
  const error=radarUnavailable("ETH","SOURCE_ERROR");
  assert.equal(error.price,null);
  assert.equal(error.status,"SOURCE_ERROR");
});

test("missing pivot levels never imply proximity or opportunity",()=>{
  const r=summarizeRadarObservation("ETH",{...base,supports:[],resistances:[]});
  assert.equal(r.proximity,"UNKNOWN");
  assert.equal(r.distancePct,null);
});

test("rank near verified observations first and errors last",()=>{
  const near=summarizeRadarObservation("SOL",base);
  const away=summarizeRadarObservation("BTC",{...base,supports:[{...base.supports[0],price:80}],resistances:[]});
  const missing=radarUnavailable("ETH","SOURCE_ERROR");
  assert.deepEqual(rankRadarObservations([missing,away,near]).map(x=>x.symbol),["SOL","BTC","ETH"]);
});

test("malformed or wrong-side pivot levels are ignored",()=>{
  const r=summarizeRadarObservation("BTC",{...base,supports:[{...base.supports[0],price:110}],resistances:[{...base.resistances[0],price:Number.NaN}]});
  assert.equal(r.nearestLevel,null);
  assert.equal(r.proximity,"UNKNOWN");
});

test("full-catalog chart can open the intentionally scoped BTC/ETH/SOL radar", () => {
  const panel = readFileSync(new URL("../src/components/charts/veto-charts-market-radar.tsx", import.meta.url), "utf8");
  const context = readFileSync(new URL("../src/components/charts/veto-charts-context-panel.tsx", import.meta.url), "utf8");
  const legacy = readFileSync(new URL("../src/components/charts/veto-charts-intelligence-panel.tsx", import.meta.url), "utf8");
  assert.match(panel, /activeSymbol: string;/);
  assert.match(panel, /onSelectSymbol: \(symbol: string\) => void;/);
  assert.match(context, /activeSymbol=\{context\.symbol\}/);
  assert.match(context, /onSelectSymbol=\{onNavigateSymbol\}/);
  assert.match(panel, /const SYMBOLS = \["BTC", "ETH", "SOL"\] as const/);
  assert.doesNotMatch(panel, /activeSymbol: SymbolName/);
  assert.doesNotMatch(panel, /market\.symbol as SymbolName/);
  assert.match(legacy, /symbol: string; interval: AutoChartInterval/);
  assert.match(legacy, /onNavigateSymbol: \(symbol: string\) => void;/);
  assert.doesNotMatch(legacy, /symbol: "BTC" \| "ETH" \| "SOL"/);
});
