import test from "node:test";
import assert from "node:assert/strict";
import {makeV169ResearchInput,researchV169Identity} from "../src/domain/veto-charts-v169-research-source.ts";
import {evaluateV168Strategy} from "../src/domain/veto-charts-v168-strategy-research.ts";

const DAY=86_400_000,H4=14_400_000;
const NOW=Date.UTC(2026,10,14,12);
const align=(at,span)=>Math.floor(at/span)*span;
const makeBars=(span,n,first,offset=200)=>Array.from({length:n},(_,i)=>{
  const t=first+i*span,close=offset+i*.55;
  return {openTime:t,closeTime:t+span-1,
    open:close-.2,high:close+1.8,low:close-1.8,
    close,volume:200+i,trades:10};
});
const hl={coin:"BTC",base:"BTC",quote:"USD",kind:"perp",venue:"Hyperliquid",
  label:"Bitcoin",assetClass:"crypto"};
const spot={coin:"BINANCE:SPOT:BTCUSDT",base:"BTC",quote:"USDT",kind:"spot",
  venue:"Binance",binanceMarket:"spot",binanceSymbol:"BTCUSDT",label:"Bitcoin"};
const usdm={coin:"BINANCE:USDM:BTCUSDT",base:"BTC",quote:"USDT",kind:"perp",
  venue:"Binance",binanceMarket:"usdm",binanceSymbol:"BTCUSDT",label:"Bitcoin"};
function fixture(market=hl){
 const selectedCoin=market.coin;
 // Include current unclosed daily bar (cannot be used).
 const dailyRows=makeBars(DAY,230,align(NOW,DAY)-229*DAY);
 const fourHourRows=makeBars(H4,90,align(NOW,H4)-89*H4);
 return {selectedCoin,verifiedMarket:market,dailyRows,fourHourRows,
   dailyFetchedAt:NOW+500,fourHourFetchedAt:NOW+1000,asOf:NOW+2000};
}
test("read-only source adapter accepts exact native BTC market identity and closed bars",()=>{
 const r=makeV169ResearchInput(fixture());
 assert.equal(r.status,"READY");
 assert.equal(r.reason,"READY_STRUCTURAL_ONLY");
 assert.equal(r.instrumentId,"HYPERLIQUID:PERP:BTC");
 assert.equal(r.dailyCount,229);
 assert.equal(r.input.source.dailyFetchedAt,NOW+500);
 assert.equal(r.input.source.fourHourFetchedAt,NOW+1000);
 assert.equal(r.fourHourCount,89);
 assert.equal(r.input.daily.at(-1).openTime+DAY<=r.input.source.observedAt,true);
 assert.equal(r.input.authorizesPaperOrder,undefined);
 const evalResult=evaluateV168Strategy(r.input,"CONFIRMED_BREAKOUT");
 assert.notEqual(evalResult.status,"WITHHELD");
 assert.equal(evalResult.authorizesLiveOrder,false);
 assert.equal(evalResult.modeledPnlUsd,null);
});
test("Binance spot/perpetual are different exact-source research instruments",()=>{
 const a=makeV169ResearchInput(fixture(spot));
 const b=makeV169ResearchInput(fixture(usdm));
 assert.equal(a.status,"READY");
 assert.equal(b.status,"READY");
 assert.equal(a.instrumentId,"BINANCE:SPOT:BTCUSDT");
 assert.equal(b.instrumentId,"BINANCE:USDM:BTCUSDT");
});
test("a display-only or stale catalog item never grants source authority",()=>{
 const x=fixture();
 x.verifiedMarket=null;
 assert.equal(makeV169ResearchInput(x).reason,"MARKET_NOT_VERIFIED");
 const y=fixture();
 y.selectedCoin="BINANCE:SPOT:BTCUSDT";
 assert.equal(makeV169ResearchInput(y).reason,"UNSUPPORTED_MARKET");
});
test("native HIP3 or non-crypto synthetic listings cannot become BTC research",()=>{
 const x=fixture({...hl,coin:"xyz:BTC",dex:"xyz"});
 assert.equal(makeV169ResearchInput(x).reason,"UNSUPPORTED_MARKET");
 const y=fixture({...hl,assetClass:"index"});
 assert.equal(makeV169ResearchInput(y).reason,"UNSUPPORTED_MARKET");
});
test("market metadata conflicts fail closed even when BTC price arrays are valid",()=>{
 const x=fixture({...spot,quote:"USD"});
 assert.equal(makeV169ResearchInput(x).reason,"UNSUPPORTED_MARKET");
 const y=fixture({...usdm,binanceMarket:"spot"});
 assert.equal(makeV169ResearchInput(y).reason,"UNSUPPORTED_MARKET");
});
test("a forming 1D candle is excluded; no premature 200-day indicator",()=>{
 const x=fixture();
 // Just 201 rows total, but 1 bar still open => only 200 closed.
 x.dailyRows=x.dailyRows.slice(-201);
 assert.equal(makeV169ResearchInput(x).reason,"INSUFFICIENT_CLOSED_DAILY");
});
test("missing closed 4h bar with otherwise plausible OHLCV is rejected",()=>{
 const x=fixture();
 x.fourHourRows.splice(70,1);
 assert.equal(makeV169ResearchInput(x).reason,"GAPPED_FOUR_HOUR");
});
test("missing daily candle rejects research even with valid latest close",()=>{
 const x=fixture();
 x.dailyRows.splice(20,1);
 assert.equal(makeV169ResearchInput(x).reason,"GAPPED_DAILY");
});
test("malformed or contradictory exchange candle invalidates the entire snapshot",()=>{
 const x=fixture();
 x.fourHourRows[72].closeTime+=1000;
 assert.equal(makeV169ResearchInput(x).reason,"MALFORMED_FOUR_HOUR");
 const y=fixture();
 y.dailyRows[35].volume=-1;
 assert.equal(makeV169ResearchInput(y).reason,"MALFORMED_DAILY");
});
test("stale fetch and cross-timeframe fetch skew fail closed",()=>{
 const x=fixture();
 x.dailyFetchedAt-=130_000;
 assert.equal(makeV169ResearchInput(x).reason,"SOURCE_FETCH_STALE");
 const y=fixture();
 y.dailyFetchedAt-=50_000;
 assert.equal(makeV169ResearchInput(y).reason,"SOURCE_SNAPSHOT_MISMATCH");
});
test("older last 4h interval cannot be explained as current research",()=>{
 const x=fixture();
 x.fourHourRows=x.fourHourRows.slice(0,-3);
 assert.equal(makeV169ResearchInput(x).reason,"TIMEFRAME_MISMATCH");
});
test("source clock is bounded and missing provider success is not treated as proof",()=>{
 const x=fixture();
 x.asOf=Number.NaN;
 assert.equal(makeV169ResearchInput(x).reason,"INVALID_CLOCK");
 const y=fixture();
 y.dailyFetchedAt=null;
 assert.equal(makeV169ResearchInput(y).reason,"SOURCE_FETCH_INCOMPLETE");
});
test("source adapter does not infer credentials or turn other tokens into BTC",()=>{
 assert.equal(researchV169Identity("BTC",null),null);
 assert.equal(researchV169Identity("SOL",{...hl,base:"SOL",coin:"SOL"}),null);
});

test("crossing the bar close during fetch never upgrades an unclosed source row",()=>{
 const x=fixture();
 // The 4h response arrived just BEFORE 12:00, even though evaluation is after.
 x.fourHourFetchedAt=NOW-50;
 // The source fetched before 12:00 cannot contain the 12:00 opening row.
 x.fourHourRows=x.fourHourRows.slice(0,-1);
 const r=makeV169ResearchInput(x);
 assert.equal(r.status,"READY");
 assert.equal(r.fourHourCount,88);
 assert.ok(r.input.fourHour.at(-1).openTime+H4<=x.fourHourFetchedAt);
});

test("future-opening exchange row is rejected, not silently pruned",()=>{
 const x=fixture();
 x.fourHourRows[89]={...x.fourHourRows[89],openTime:NOW+H4,closeTime:NOW+2*H4-1};
 assert.equal(makeV169ResearchInput(x).reason,"MALFORMED_FOUR_HOUR");
});
