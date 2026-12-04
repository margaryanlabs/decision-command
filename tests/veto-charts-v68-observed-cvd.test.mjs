import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {deriveObservedSessionCvd} from "../src/domain/veto-observed-cvd.ts";
import {parseVetoLiveTrades} from "../src/domain/veto-live-market.ts";

const now=1_800_000_000_000;
const input=(changes={})=>({
  startedAt:now-45_000,latestTradeAt:now-1_000,now,
  buyQuote:30_000,sellQuote:12_000,tradeCount:3,
  feedCurrent:true,connected:true,...changes,
});
test("observed session CVD is exact signed quote volume and never trade authority",()=>{
  const a=deriveObservedSessionCvd(input());
  assert.equal(a.status,"OBSERVED");
  assert.equal(a.deltaQuote,18_000);
  assert.equal(a.direction,"BUY");
  assert.equal(a.coverageSeconds,45);
  assert.equal(a.tradeCount,3);
  assert.equal(a.exchangeWide,false);
  assert.equal(a.historicalReplay,false);
  assert.equal(a.tradingAuthorized,false);
  assert.equal(a.scope,"UNINTERRUPTED_BROWSER_SESSION");
  const b=deriveObservedSessionCvd(input({buyQuote:15_000,sellQuote:40_000}));
  assert.equal(b.deltaQuote,-25_000);
  assert.equal(b.direction,"SELL");
  assert.equal(deriveObservedSessionCvd(input({buyQuote:1500,sellQuote:1500})).direction,"FLAT");
});
test("stale, disconnected, invalid and missing inputs fail closed rather than fabricate a zero",()=>{
  const invalid=[
    {connected:false},{feedCurrent:false},{startedAt:null},
    {latestTradeAt:now-60_000},{startedAt:now+60_000},
    {latestTradeAt:now+10_000},{startedAt:NaN},
    {tradeCount:-1},{tradeCount:2.2},
    {buyQuote:-1},{sellQuote:Infinity},{buyQuote:1e308,sellQuote:1e308},
    {latestTradeAt:now-60_000,startedAt:now-2_000},
  ];
  for(const x of invalid){
    const row=deriveObservedSessionCvd(input(x));
    assert.equal(row.status,"WITHHELD",JSON.stringify(x));
    assert.equal(row.deltaQuote,null);
    assert.equal(row.tradingAuthorized,false);
  }
});
test("source parser independently eliminates snapshot, replayed packet and wrong symbol",()=>{
  const packet={channel:"trades",data:[
    {coin:"BTC",side:"B",px:"100",sz:"5",time:now-500,tid:1},
    {coin:"BTC",side:"B",px:"100",sz:"5",time:now-500,tid:1},
    {coin:"BTC",side:"A",px:"100",sz:"2",time:now-500,tid:2},
    {coin:"ETH",side:"A",px:"100",sz:"1000",time:now-500,tid:3},
  ]};
  const parsed=parseVetoLiveTrades(packet,"BTC",now);
  assert.equal(parsed.length,2);
  assert.equal(parsed.reduce((v,t)=>v+(t.side==="B"?1:-1)*t.quoteNotional,0),300);
  assert.equal(parseVetoLiveTrades({...packet,isSnapshot:true},"BTC",now).length,0);
  assert.equal(parseVetoLiveTrades(packet,"SOL",now).length,0);
});
test("stream resets session on disconnect and offline; CVD never reaches Decision Engine",()=>{
  const read=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const stream=read("src/data/market/veto-live-market-stream.ts");
  const surface=read("src/components/charts/veto-live-market-strip.tsx");
  const domain=read("src/domain/veto-observed-cvd.ts");
  assert.match(stream,/const resetSession=\(\)=>\{sessionStartedAt=null;sessionBuy=0;sessionSell=0;sessionCount=0;\}/,
    "a disconnect must invalidate the previous browser-session CVD baseline");
  assert.match(stream,/current\.onopen=\(\)=>\{[\s\S]*?lastFrameAt=Date\.now\(\);[\s\S]*?sessionStartedAt=lastFrameAt;/,
    "the receipt-time baseline must be set only for an actual opened socket");
  assert.match(stream,/const resetFlow=\(\)=>\{[\s\S]*?buckets=\[\];[\s\S]*?resetSession\(\);/,
    "resetting feed flow also discards the session CVD state");
  assert.match(stream,/const disconnect=\(\)=>\{[\s\S]*?clearConnection\(\);[\s\S]*?resetFlow\(\);[\s\S]*?publish\(\);/,
    "socket loss must clear market history and publish the disconnected state");
  assert.match(stream,/sessionCount\+\+/);
  assert.match(stream,/if\(seen\.has\(trade\.id\)\)continue/);
  assert.match(stream,/payload.*parseVetoLiveTrades/s);
  assert.match(surface,/data-v68-cvd-state=\{sessionCvd\.status\}/);
  assert.match(surface,/deriveObservedSessionCvd/);
  assert.match(domain,/historicalReplay: false/);
  assert.doesNotMatch(domain,/placeOrder|executeOrder|tradeAdmission/);
});

test("observed CVD is read-only context in V56 and not a new source vote",()=>{
  const chain=readFileSync(new URL("../src/components/charts/veto-decision-evidence-chain.tsx",import.meta.url),"utf8");
  const strip=readFileSync(new URL("../src/components/charts/veto-live-market-strip.tsx",import.meta.url),"utf8");
  assert.match(strip,/chart=\{chart\} pulse=\{pulse\} cvd=\{sessionCvd\}/);
  assert.match(chain,/data-v68-cvd-chain=\{cvd\.status\}/);
  assert.match(chain,/Observational, not an engine verdict/);
  assert.match(chain,/\{chain\.sourceCount\}\/3/);
});
