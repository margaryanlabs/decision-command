import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizePublicVenueCandles,EDUCATION_HOUR_MS,EDUCATION_VENUE_COINS,MarketHistoryError,
} from "../src/domain/education/market-history-normalization.ts";
import {runWalkForwardResearch} from "../src/domain/education/research-lab.ts";

const H=EDUCATION_HOUR_MS;
const BASE=Date.UTC(2026,9,1,0);
const sample=(count=250,now=BASE+count*H+10_000)=>
  ({raw:Array.from({length:count},(_,i)=>{
    const o=100+i*.25,c=o+(.2*Math.sin(i));
    return {openTime:BASE+i*H,closeTime:BASE+(i+1)*H-1,
      open:o,high:Math.max(o,c)+1,low:Math.min(o,c)-1,close:c,
      volume:250+i,trades:50};
  }),now});

test("public venue dataset distinguishes live history from uploaded/synthetic examples",()=>{
  const {raw,now}=sample();
  const s=normalizePublicVenueCandles(raw,"BTC",now);
  assert.equal(s.kind,"venue");
  assert.equal(s.venue,"Hyperliquid");
  assert.equal(s.contract,"perpetual");
  assert.equal(s.interval,"1h");
  assert.equal(s.instrument,"BTC");
  assert.equal(s.rows.length,250);
  assert.equal(s.firstClosedAt,BASE+H);
  assert.equal(s.lastClosedAt,BASE+250*H);
  assert.match(s.label,/PUBLIC READ ONLY/);
});
test("incomplete active/future candles are excluded, never treated as real completed history",()=>{
  const {raw,now}=sample(249,BASE+249*H+10_000);
  raw.push({openTime:BASE+249*H,closeTime:BASE+250*H-1,
    open:170,high:172,low:169,close:171,volume:10,trades:1});
  const s=normalizePublicVenueCandles(raw,"ETH",now);
  assert.equal(s.rows.length,249);
  assert.equal(s.lastClosedAt,BASE+249*H);
});
test("exact sequential candle data can flow to research walk-forward without becoming validated alpha",()=>{
  const {raw,now}=sample(410);
  const series=normalizePublicVenueCandles(raw,"SOL",now);
  const result=runWalkForwardResearch(series,10);
  assert.equal(result.kind,"venue");
  assert.equal(result.verdict,"NOT_STATISTICALLY_VALIDATED");
  assert.ok(result.folds.length>=2);
  assert.ok(result.folds.every(f=>Number.isFinite(f.testGainPct)));
});
test("gaps, duplicate timestamps and reordered bars are fail-closed",()=>{
  const {raw,now}=sample();
  const gap=raw.filter((_,i)=>i!==80);
  assert.throws(()=>normalizePublicVenueCandles(gap,"BTC",now),MarketHistoryError);
  const duplicate=[...raw];duplicate[100]={...raw[99]};
  assert.throws(()=>normalizePublicVenueCandles(duplicate,"BTC",now),MarketHistoryError);
  const reordered=[...raw];[reordered[80],reordered[81]]=[reordered[81],reordered[80]];
  assert.throws(()=>normalizePublicVenueCandles(reordered,"BTC",now),MarketHistoryError);
});
test("malformed OHLCV, wrong interval, unsupported symbols and stale history fail-closed",()=>{
  const {raw,now}=sample();
  assert.throws(()=>normalizePublicVenueCandles(raw.map((c,i)=>i===3?{...c,high:c.low-1}:c),"BTC",now),MarketHistoryError);
  assert.throws(()=>normalizePublicVenueCandles(raw.map((c,i)=>i===3?{...c,closeTime:c.closeTime-50_000}:c),"BTC",now),MarketHistoryError);
  assert.throws(()=>normalizePublicVenueCandles(raw,"BTC",now+5*H),MarketHistoryError);
  assert.throws(()=>normalizePublicVenueCandles(raw,"DOGE",now),MarketHistoryError);
  assert.deepEqual(EDUCATION_VENUE_COINS,["BTC","ETH","SOL"]);
});
test("historical responses must contain at least 140 COMPLETE bars",()=>{
  const {raw,now}=sample(140);
  assert.equal(normalizePublicVenueCandles(raw,"BTC",now).rows.length,140);
  assert.throws(()=>normalizePublicVenueCandles(raw.slice(0,139),"BTC",now),MarketHistoryError);
  const incomplete={...raw.at(-1),closeTime:now+H};
  assert.throws(()=>normalizePublicVenueCandles([...raw.slice(0,139),incomplete],"BTC",now),MarketHistoryError);
});
