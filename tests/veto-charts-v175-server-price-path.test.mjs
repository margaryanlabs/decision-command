import test from "node:test";
import assert from "node:assert/strict";
import {
 evaluateV175ServerPricePath,V175_ANCHOR_KIND,V175_ANCHOR_VERSION,
 V175_ANCHOR_LIFETIME_MS,V175_FOUR_HOURS,V175_FOLLOWUP_KIND,
} from "../src/domain/veto-charts-v175-server-price-path.ts";

const H=V175_FOUR_HOURS;
const T=Date.UTC(2026,10,14,12);
const anchor=()=>({
  kind:V175_ANCHOR_KIND,version:V175_ANCHOR_VERSION,keyId:"V175_QA_1",
  anchorId:"v175-"+"a".repeat(64),
  issuedAtMs:T+120000,expiresAtMs:T+120000+V175_ANCHOR_LIFETIME_MS,
  ownerTag:"b".repeat(64),instrumentId:"HYPERLIQUID:PERP:BTC",
  decisionAsOfMs:T+100000,referenceClosedAtMs:T,referenceClose:100,
  dailyFetchedAtMs:T+80000,fourHourFetchedAtMs:T+90000,
  sourceSha256:"c".repeat(64),protocolsSha256:"d".repeat(64),
  provenance:"CHARTS_SERVER_HMAC_NOT_EXCHANGE_SIGNED",
  storedInOwnerLedger:false,hasPaperLink:false,paperRunId:null,
  realizedPnlUsd:null,authorizesPaperOrder:false,
  authorizesLiveOrder:false,signature:"e".repeat(64),
});
const rows=(n=24,close=101)=>Array.from({length:n},(_,i)=>{
 const openTime=T+i*H,p=close+i;
 return {openTime,closeTime:openTime+H-1,open:p-0.5,high:p+1,
  low:p-1,close:p,volume:10+i};
});
const calculate=(input=rows(24),now=T+24*H+1000,claim=anchor())=>
 evaluateV175ServerPricePath(claim,input,now);

test("full 24 follow-up bars report exactly 1,6,24 subsequent close marks",()=>{
 const output=calculate();
 assert.equal(output.kind,V175_FOLLOWUP_KIND);
 assert.equal(output.status,"COMPLETE");
 assert.equal(output.barsObserved,24);
 assert.deepEqual(output.marks.map(x=>x.subsequentClosedBars),[1,6,24]);
 assert.deepEqual(output.marks.map(x=>x.closedAtMs),[T+H,T+6*H,T+24*H]);
 assert.deepEqual(output.marks.map(x=>x.priceMovePct),[1,6,24]);
 assert.equal(output.anchorId,anchor().anchorId);
});
test("only 1 future closed candle is PARTIAL with unavailable horizons withheld",()=>{
 const output=calculate(rows(1),T+H+1000);
 assert.equal(output.status,"PARTIAL");
 assert.deepEqual(output.marks.map(x=>x.subsequentClosedBars),[1]);
 assert.equal(output.barsObserved,1);
});
test("6 future candles show both 4h and six-candle marks, not 24",()=>{
 const output=calculate(rows(6),T+6*H+1000);
 assert.equal(output.status,"PARTIAL");
 assert.deepEqual(output.marks.map(x=>x.subsequentClosedBars),[1,6]);
});
test("still-forming first candle produces AWAITING without a forecast",()=>{
 const output=calculate(rows(1),T+H-1);
 assert.equal(output.status,"AWAITING");
 assert.equal(output.reason,"AWAITING_CLOSED_BAR");
 assert.equal(output.marks.length,0);
});
test("current unclosed last candle is excluded, previous valid bars preserved",()=>{
 const output=calculate(rows(7),T+6*H+20);
 assert.equal(output.status,"PARTIAL");
 assert.equal(output.barsObserved,6);
 assert.deepEqual(output.marks.map(x=>x.subsequentClosedBars),[1,6]);
});
test("gap, duplicate or out-of-order data fail the whole report",()=>{
 for(const brokenIndex of [0,8]){
  const input=rows(24);
  input[brokenIndex].openTime+=H;
  assert.equal(calculate(input).status,"WITHHELD");
 }
 const reversed=rows(6).reverse();
 assert.equal(calculate(reversed).reason,"INVALID_CANDLE_SEQUENCE");
});
test("retention gap cannot be treated as a valid prospective sample",()=>{
 const input=rows(6).map(x=>({...x,openTime:x.openTime+30*H,
  closeTime:x.closeTime+30*H}));
 const output=calculate(input,T+40*H);
 assert.equal(output.status,"WITHHELD");
 assert.equal(output.reason,"OUTSIDE_AVAILABLE_HISTORY");
});
test("missing, sparse, malformed or contradictory OHLCV is rejected",()=>{
 const sparse=rows(8);delete sparse[2];
 assert.equal(calculate(sparse).reason,"INVALID_CANDLE_SEQUENCE");
 const bad=rows(8);bad[3].high=bad[3].low-1;
 assert.equal(calculate(bad).reason,"INVALID_CANDLE_SEQUENCE");
 const fractional=rows(8);fractional[4].openTime+=1;
 assert.equal(calculate(fractional).reason,"INVALID_CANDLE_SEQUENCE");
});
test("future timestamps never create lookahead evidence",()=>{
 const bad=anchor();bad.issuedAtMs=T+7*H;
 const result=calculate(rows(10),T+10*H,bad);
 assert.equal(result.status,"WITHHELD");
 assert.equal(result.reason,"INVALID_CAPTURE_CLOCK");
});
test("invalid anchor market, reference or review clock fails closed",()=>{
 const bad=anchor();bad.instrumentId="BINANCE:SPOT:BTCUSDT";
 assert.equal(calculate(rows(8),T+8*H+1000,bad).status,"WITHHELD");
 assert.equal(calculate(rows(8),T,anchor()).reason,"INVALID_CAPTURE_CLOCK");
 assert.equal(calculate(rows(8),T+8*H+1000,{...anchor(),referenceClose:0}).status,"WITHHELD");
});
test("extreme but finite prices that produce infinity cannot be displayed",()=>{
 const input=rows(1,1e300);
 input[0].high=1e300;input[0].low=1e300;input[0].open=1e300;
 assert.equal(calculate(input,T+H+1000,{...anchor(),referenceClose:1e-300}).status,
  "WITHHELD");
});
test("no paper, live, source attestation, or proven return is implied",()=>{
 const out=calculate();
 assert.equal(out.sourceTrust,"CHARTS_SERVER_FETCH_STRUCTURAL_NOT_EXCHANGE_SIGNED");
 assert.equal(out.collectionMode,"USER_REQUESTED_NOT_CONTINUOUS");
 assert.equal(out.storedInOwnerLedger,false);
 assert.equal(out.hasPaperLink,false);
 assert.equal(out.realizedPnlUsd,null);
 assert.equal(out.netTradingReturnPct,null);
 assert.equal(out.authorizesPaperOrder,false);
 assert.equal(out.authorizesLiveOrder,false);
});
