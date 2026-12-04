import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {captureHelixSettledFunding,HelixFundingFeedError}
  from "../src/domain/veto-helix-funding-feed.ts";

const NOW=1_800_000_000_000;
const DAY=86_400_000;
const since=NOW-2*DAY;
const row=(time=NOW-8*3_600_000+2)=>({
  symbol:"BTCUSDT",
  fundingRate:"0.00002303",
  fundingTime:time,
  markPrice:"63988.60882309",
  rateType:"Regular",
});
const mock=(data,options={})=>async url=>{
  const parsed=new URL(url);
  assert.equal(parsed.origin,"https://fapi.binance.com");
  assert.equal(parsed.pathname,"/fapi/v1/fundingRate");
  assert.equal(parsed.searchParams.get("symbol"),"BTCUSDT");
  assert.equal(Number(parsed.searchParams.get("startTime")),since+1);
  assert.equal(Number(parsed.searchParams.get("endTime")),NOW-60_000);
  return new Response(JSON.stringify(data),{status:200,headers:options.headers??{}});
};
test("HELIX reads historical confirmed Binance funding, not a future proxy",async()=>{
  const result=await captureHelixSettledFunding("BTC",since,()=>NOW,
    mock([row()]));
  assert.equal(result.settled.length,1);
  assert.equal(result.settled[0].fundingRate,0.00002303);
  assert.equal(result.settled[0].markPrice,63988.60882309);
  assert.equal(result.settled[0].fundingTime%1000,2);
  assert.equal(result.source,"BINANCE_USDM_PUBLIC_FUNDING_HISTORY");
  assert.equal(result.pageExhaustedWithoutTruncation,true);
  assert.equal(result.settlementScheduleVerified,false);
  assert.equal(result.actualAccountCashflow,false);
  assert.equal(result.settled[0].actualAccountCashflow,false);
  assert.equal(result.settled[0].sourceIndependentlyAttested,false);
});
test("HELIX refuses unknown rate types and non-chronological/duplicate funding",async()=>{
  for(const data of [
    [{...row(),rateType:"Special"}],
    [row(),row()],
    [row(NOW-7_000_000),row(NOW-8_000_000)],
    [{...row(),symbol:"ETHUSDT"}],
    [{...row(),fundingTime:NOW+1}],
    [{...row(),fundingRate:"Infinity"}],
    [{...row(),fundingRate:"0.02"}],
    [{...row(),markPrice:"-50"}],
  ]){
    await assert.rejects(captureHelixSettledFunding("BTC",since,()=>NOW,mock(data)),
      e=>e instanceof HelixFundingFeedError&&e.code==="PUBLIC_FUNDING_ROW_INVALID");
  }
});
test("HELIX refuses ambiguous full pages rather than silently dropping payouts",async()=>{
  const many=Array.from({length:100},(_,i)=>row(since+1000+i*1000));
  await assert.rejects(captureHelixSettledFunding("BTC",since,()=>NOW,mock(many)),
    e=>e.code==="PUBLIC_FUNDING_HISTORY_PAGINATION_REQUIRED");
});
test("HELIX refuses >7d backlog rather than inventing complete funding",async()=>{
  await assert.rejects(captureHelixSettledFunding("BTC",NOW-8*DAY,()=>NOW,mock([])),
    e=>e.code==="INVALID_FUNDING_WINDOW");
});
test("HELIX requires one-minute settlement finality lag and no premature requests",async()=>{
  const recent=NOW-10_000;
  const result=await captureHelixSettledFunding("BTC",recent,()=>NOW,async()=>{
    throw new Error("No request allowed before settlement maturity");
  });
  assert.equal(result.settled.length,0);
});
test("HELIX rejects recent funding not yet one minute old",async()=>{
  await assert.rejects(captureHelixSettledFunding("BTC",since,()=>NOW,
    mock([row(NOW-10_000)])),e=>e.code==="PUBLIC_FUNDING_ROW_INVALID");
});
test("HELIX funding feed is public GET with no exchange secrets or user balances",()=>{
  const src=readFileSync("src/domain/veto-helix-funding-feed.ts","utf8");
  assert.match(src,/method:"GET"/);
  assert.match(src,/PUBLIC_FUNDING_HISTORY_PAGINATION_REQUIRED/);
  assert.match(src,/pageExhaustedWithoutTruncation:true/);
  assert.match(src,/settlementScheduleVerified:false/);
  assert.doesNotMatch(src,/placeOrder|privateKey|secretKey|API_SECRET|fapi\/v1\/order/);
});
