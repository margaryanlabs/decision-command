#!/usr/bin/env node
/**
 * Reproducible one-dataset, offline VETO Levels research report.
 * Recorded Hyperliquid fixture only; never substitute current price data.
 * Prints provenance and method denominators. No prediction or P&L claims.
 */
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {benchmarkClosedCandleLevels} from "../src/domain/veto-charts-v69-level-benchmark.ts";

const source=new URL("../tests/fixtures/charts-hyperliquid-btc-4h.json",import.meta.url);
const raw=JSON.parse(readFileSync(source,"utf8"));
if(!Array.isArray(raw)||raw.some(row=>
  row?.s!=="BTC"||row.i!=="4h" ||
  typeof row.t!=="number"||typeof row.T!=="number")) {
  throw Error("RECORDED_SOURCE_IDENTITY_INVALID");
}
const candles=raw.map(row=>({
  openTime:row.t, closeTime:row.T, open:Number(row.o),high:Number(row.h),
  low:Number(row.l),close:Number(row.c),volume:Number(row.v),trades:row.n,
}));
const result=benchmarkClosedCandleLevels(candles,"4h");
const view=(s)=>Object.fromEntries(Object.entries(s).map(([method,stats])=>[
  method,{trials:stats.trials,touched:stats.touched,reacted:stats.reacted,
    broken:stats.broken,unresolved:stats.unresolved,
    notTouched:stats.notTouched,gappedPast:stats.gappedPast,
    conditionalResolvedReactionShare:stats.reactionRateGivenTouch,
    wilson95Conditional:stats.wilson95},
]));
const summary={
  dataset:"tests/fixtures/charts-hyperliquid-btc-4h.json",
  symbol:"BTC",venue:"Hyperliquid",interval:"4h",
  sourceType:"RECORDED_OHLCV",asOfFile:"FIXTURE_NOT_FORECAST",
  generatedAt:new Date().toISOString(),
  version:result.version,status:result.status,reason:result.reason,
  provenance:result.provenance,forwardPrediction:false,
  tradingAuthorized:false,bars:result.bars,holdoutFrom:result.holdoutFrom,
  pairedOriginSides:result.pairedOriginSides,
  train:view(result.train),holdout:view(result.holdout),
  caveats:result.caveats,
};
process.stdout.write(JSON.stringify(summary,null,2)+"\n");
if(result.status==="WITHHELD")process.exitCode=1;
