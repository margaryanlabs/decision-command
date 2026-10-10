import assert from "node:assert/strict";
import test from "node:test";
import { HyperliquidMarketProvider } from "../src/data/market/hyperliquid.ts";
import { marketEvidenceFresh } from "../src/domain/evidence-freshness.ts";
const quote=(now)=>({
  symbol:"BTC",price:50000,change24h:1,volume24h:2000,openInterest:12000,
  fundingRate:0.001,volatilityScore:31,liquidityScore:70,momentumScore:56,
  smartMoneyScore:50,opportunityScore:61,
  provenance:{source:"HYPERLIQUID",observed:[],derived:[],observedAt:now,priceObservedAt:now},
});

test("fresh sourced REST context can be read-only evidence without a WebSocket",async()=>{
  const win=globalThis.window,ws=globalThis.WebSocket;
  Object.defineProperty(globalThis,"window",{value:{},configurable:true,writable:true});
  Object.defineProperty(globalThis,"WebSocket",{value:undefined,configurable:true,writable:true});
  const provider=new HyperliquidMarketProvider();
  provider.getSnapshot=async()=>[quote(Date.now())];
  const emitted=[];
  let disconnect=()=>{};
  try{
    disconnect=provider.connect(["BTC"],next=>emitted.push(next));
    await new Promise(resolve=>setTimeout(resolve,8));
    const state=emitted.at(-1);
    assert.ok(state);
    assert.equal(state.connection,"POLLING");
    assert.equal(state.markets.BTC?.price,50000);
    assert.equal(marketEvidenceFresh(state.markets.BTC,state.connection,Date.now()),true);
  }finally{
    disconnect();
    if(win===undefined) delete globalThis.window;else globalThis.window=win;
    if(ws===undefined) delete globalThis.WebSocket;else globalThis.WebSocket=ws;
  }
});

test("REST polling never resurrects missing, stale or fake observations",()=>{
  const now=Date.parse("2026-10-10T12:00:00Z");
  assert.equal(marketEvidenceFresh(quote(now),"POLLING",now+10_000),true);
  assert.equal(marketEvidenceFresh(quote(now),"POLLING",now+16_000),false);
  assert.equal(marketEvidenceFresh(quote(now),"DEGRADED",now),false);
  assert.equal(marketEvidenceFresh({...quote(now),provenance:{...quote(now).provenance,source:"UNKNOWN"}},"POLLING",now),false);
  assert.equal(marketEvidenceFresh({...quote(now),provenance:{...quote(now).provenance,observedAt:now-46_000}},"POLLING",now),false);
});

test("a throwing WebSocket constructor degrades only the streaming path, not verified REST",async()=>{
  const originalWindow=globalThis.window,originalWs=globalThis.WebSocket;
  Object.defineProperty(globalThis,"window",{value:{},configurable:true,writable:true});
  Object.defineProperty(globalThis,"WebSocket",{value:class ForbiddenSocket { constructor(){throw new Error("blocked");}},configurable:true,writable:true});
  const provider=new HyperliquidMarketProvider();
  provider.getSnapshot=async()=>[quote(Date.now())];
  const states=[];
  let disconnect=()=>{};
  try{
    disconnect=provider.connect(["BTC"],state=>states.push(state));
    await new Promise(resolve=>setTimeout(resolve,8));
    assert.equal(states.at(-1)?.connection,"POLLING");
    assert.equal(states.at(-1)?.markets.BTC?.price,50000);
  }finally{
    disconnect();
    if(originalWindow===undefined) delete globalThis.window; else globalThis.window=originalWindow;
    if(originalWs===undefined) delete globalThis.WebSocket; else globalThis.WebSocket=originalWs;
  }
});
