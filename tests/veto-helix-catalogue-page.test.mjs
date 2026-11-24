import test from "node:test";
import assert from "node:assert/strict";
import {validHelixCataloguePage,canAppendHelixCataloguePage} from "../src/domain/veto-helix-catalogue-page.ts";
const now=Date.parse("2026-11-24T12:00:00Z");
const scope={venue:"binance",segment:"spot",q:"BTC",offset:0,limit:2};
const item=symbol=>({symbol,venue:"binance",segment:"spot",liveExecutionGrant:false});
const page={...scope,ok:true,total:3,complete:true,hasMore:true,observedAt:new Date(now).toISOString(),items:[item("BTCUSDT"),item("BTCUSDC")],liveExecutionAuthorized:false};
test("accepts exact page and empty search result",()=>{
  assert.ok(validHelixCataloguePage(page,scope,now));
  assert.ok(validHelixCataloguePage({...page,total:0,hasMore:false,items:[]},scope,now));
});
test("rejects foreign venue, segment and trading grants",()=>{
  for(const patch of [{venue:"okx"},{segment:"usd_m"},{liveExecutionGrant:true}]){
    assert.equal(validHelixCataloguePage({...page,items:[{...page.items[0],...patch},page.items[1]]},scope,now),false);
  }
  assert.equal(validHelixCataloguePage({...page,liveExecutionAuthorized:true},scope,now),false);
});
test("rejects mismatched search, duplicate symbols, counts and future timestamps",()=>{
  for(const patch of [{q:"ETH"},{offset:1},{limit:3},{items:[page.items[0],page.items[0]]},{total:1},{hasMore:false},{observedAt:new Date(now+120000).toISOString()}])assert.equal(validHelixCataloguePage({...page,...patch},scope,now),false);
});
test("only append contiguous pages from the identical snapshot",()=>{
  const next={...page,offset:2,items:[item("BTCEUR")],hasMore:false};
  assert.ok(validHelixCataloguePage(next,{...scope,offset:2},now));
  assert.ok(canAppendHelixCataloguePage(page,next));
  for(const patch of [{offset:3},{total:4},{q:"ETH"},{observedAt:new Date(now+1000).toISOString()},{complete:false},{venue:"bybit"}])assert.equal(canAppendHelixCataloguePage(page,{...next,...patch}),false);
});
