import assert from "node:assert/strict";
import test from "node:test";
import {analyzeAutoChart} from "../src/domain/auto-chart-analysis.ts";
import {
  evaluateVetoOpportunity, scanVetoOpportunities, isScannerMarketIdentity,
} from "../src/domain/veto-opportunity-scanner.ts";
import {explainVetoOpportunity} from "../src/domain/veto-opportunity-explanation.ts";

const SPAN=900_000;
const BASE=1_790_000_000_000;
const AS_OF=BASE+90*SPAN+2000;
function candles(count=90){
  return Array.from({length:count},(_,i)=>{
    const open=100+i*.02;
    return {openTime:BASE+i*SPAN,closeTime:BASE+(i+1)*SPAN-1,
      open,high:open+.6,low:open-.5,close:open+.15,
      volume:100,trades:30};
  }).map((bar,i)=>
    i===count-1?{...bar,open:102.1,high:105,low:101.9,close:104.5,volume:600}:bar);
}
function observe(overrides={},barList=candles()){
  return {
    instrumentId:"BTC",venue:"Hyperliquid",timeframe:"15m",
    sourceVerified:true,asOf:AS_OF,fetchedAt:AS_OF-1000,
    replaying:false,analysis:analyzeAutoChart(barList,"15m",AS_OF),
    ...overrides,
  };
}
test("scanner recognizes verified closed-candle breakout only as a research candidate",()=>{
  const match=evaluateVetoOpportunity(observe());
  assert.equal(match.state,"CANDIDATE");
  assert.equal(match.direction,"LONG_RESEARCH");
  assert.deepEqual(match.reasons,[]);
  assert.equal(match.evidence.bars,90);
  assert.ok(match.evidence.breakoutPct>0);
  assert.ok(match.evidence.relativeVolume>=6);
  assert.ok(match.evidence.atrPct>0);
  assert.ok(match.evidence.lastCloseTime<match.evidence.asOf);
  assert.equal(Object.hasOwn(match,"winProbability"),false);
  assert.equal(Object.hasOwn(match,"order"),false);
});

test("scanner waits for volume, structure and aligned trend instead of fabricating BUY",()=>{
  const lowVolume=candles();
  lowVolume[89]={...lowVolume[89],volume:50};
  const wait=evaluateVetoOpportunity(observe({},lowVolume));
  assert.equal(wait.state,"WAIT");
  assert.ok(wait.reasons.includes("VOLUME_NOT_CONFIRMED"));
  assert.equal(wait.direction,null);
  const noBreak=candles();
  noBreak[89]={...noBreak[89],open:101.75,high:102.1,low:101.6,close:101.9};
  const no=evaluateVetoOpportunity(observe({},noBreak));
  assert.equal(no.state,"WAIT");
  assert.ok(no.reasons.includes("BREAKOUT_NOT_CONFIRMED"));
});

test("scanner fails closed on replay, missing venue confirmation and stale receipts",()=>{
  const base=observe();
  for(const [patch,reason] of [
    [{replaying:true},"REPLAY_NOT_LIVE"],
    [{sourceVerified:false},"UNVERIFIED_SOURCE"],
    [{fetchedAt:AS_OF-121000},"SOURCE_STALE"],
    [{instrumentId:"BINANCE:SPOT:BTCUSDT"},"INVALID_MARKET_ID"],
    [{asOf:base.analysis.lastCloseTime},"SOURCE_STALE"],
  ]){
    const result=evaluateVetoOpportunity({...base,...patch});
    assert.equal(result.state,"UNAVAILABLE",reason);
    assert.ok(result.reasons.includes(reason)||reason==="SOURCE_STALE");
    assert.equal(result.direction,null);
  }
});

test("scanner rejects missing history, bar gaps and stale candle state",()=>{
  const shortage=evaluateVetoOpportunity(observe({},candles(65)));
  assert.equal(shortage.state,"UNAVAILABLE");
  assert.ok(shortage.reasons.includes("MISSING_HISTORY")||shortage.reasons.includes("CANDLE_STALE"));
  const base=observe();
  const forgedRows=base.analysis.rows.map(x=>({...x}));
  forgedRows[80].openTime+=SPAN;
  forgedRows[80].closeTime+=SPAN;
  const gaps=evaluateVetoOpportunity({...base,analysis:{...base.analysis,rows:forgedRows}});
  assert.equal(gaps.state,"UNAVAILABLE");
  assert.ok(gaps.reasons.includes("BAR_GAPS"));
  const stale=evaluateVetoOpportunity({...base,analysis:{...base.analysis,status:"STALE"}});
  assert.equal(stale.state,"UNAVAILABLE");
  assert.ok(stale.reasons.includes("CANDLE_STALE"));
});


test("scanner rejects a forged gap in historical EMA evidence, even outside breakout lookback",()=>{
  const base=observe();
  const forged=base.analysis.rows.map(c=>({...c}));
  // Bar 10 is far outside the 20-bar breakout window but still affects EMA50.
  forged[10].openTime+=SPAN;
  forged[10].closeTime+=SPAN;
  const result=evaluateVetoOpportunity({...base,analysis:{...base.analysis,rows:forged}});
  assert.equal(result.state,"UNAVAILABLE");
  assert.ok(result.reasons.includes("BAR_GAPS"));
  assert.equal(result.direction,null);
});

test("scanner rejects oversized or historically corrupt sources without research candidates",()=>{
  const base=observe();
  const more=Array.from({length:241},(_,i)=>({
    ...base.analysis.rows[0],
    openTime:BASE+(i-151)*SPAN,
    closeTime:BASE+(i-150)*SPAN-1,
  }));
  const tooMany=evaluateVetoOpportunity({...base,analysis:{...base.analysis,rows:more}});
  assert.equal(tooMany.state,"UNAVAILABLE");
  assert.ok(tooMany.reasons.includes("BAR_GAPS")||tooMany.reasons.includes("CANDLE_STALE"));
  const malformed=base.analysis.rows.map(c=>({...c}));
  malformed[7].high=malformed[7].low-1;
  const bad=evaluateVetoOpportunity({...base,analysis:{...base.analysis,rows:malformed}});
  assert.equal(bad.state,"UNAVAILABLE");
  assert.ok(bad.reasons.includes("BAR_GAPS"));
});

test("scanner rejects forged last bars newer than the accepted provider receipt",()=>{
  const original=observe();
  const latest=original.analysis.lastCloseTime;
  const tooEarly=evaluateVetoOpportunity({...original,fetchedAt:latest-1});
  assert.equal(tooEarly.state,"UNAVAILABLE");
  assert.ok(tooEarly.reasons.includes("CANDLE_STALE"));
  const dishonestClose=evaluateVetoOpportunity({...original,
    analysis:{...original.analysis,latestPrice:original.analysis.latestPrice+1}});
  assert.equal(dishonestClose.state,"UNAVAILABLE");
  assert.ok(dishonestClose.reasons.includes("CANDLE_STALE"));
});

test("scanner preserves venue identity, deterministic ordering, and bounded batch",()=>{
  const hl=observe({instrumentId:"BTC"});
  const bn=observe({instrumentId:"BINANCE:SPOT:BTCUSDT",venue:"Binance"});
  const out=scanVetoOpportunities([hl,bn]);
  assert.equal(out.length,2);
  assert.deepEqual(new Set(out.map(o=>o.venue)),new Set(["Hyperliquid","Binance"]));
  assert.deepEqual(out,scanVetoOpportunities([bn,hl]));
  assert.throws(()=>scanVetoOpportunities(Array(251).fill(hl)),RangeError);
});

test("invalid user rules and missing volume produce explicit UNAVAILABLE states",()=>{
  const base=observe();
  const bad=evaluateVetoOpportunity(base,{lookbackBars:1});
  assert.equal(bad.state,"UNAVAILABLE");
  assert.ok(bad.reasons.includes("INVALID_METRIC"));
  const emptyVolume=candles().map(x=>({...x,volume:0}));
  const noVolume=evaluateVetoOpportunity(observe({},emptyVolume));
  assert.equal(noVolume.state,"UNAVAILABLE");
  assert.ok(noVolume.reasons.includes("INVALID_METRIC"));
});

test("bearish source-confirmed breakdown produces a SHORT research candidate, not an order",()=>{
 const bears=Array.from({length:90},(_,i)=>{
   const open=150-i*.2;
   return {openTime:BASE+i*SPAN,closeTime:BASE+(i+1)*SPAN-1,
     open,high:open+.3,low:open-.45,close:open-.15,volume:100,trades:30};
 });
 bears[89]={...bears[89],open:131,high:131.5,low:126.8,close:127.2,volume:650};
 const verified=observe({},bears);
 const short=evaluateVetoOpportunity(verified);
 assert.equal(short.state,"CANDIDATE");
 assert.equal(short.direction,"SHORT_RESEARCH");
 assert.deepEqual(short.reasons,[]);
 assert.ok(short.evidence.breakdownPct>0);
 assert.ok(short.evidence.recentLow>short.evidence.lastClose);
 assert.equal(Object.hasOwn(short,"order"),false);
 const shortOnly=evaluateVetoOpportunity(verified,{side:"SHORT"});
 assert.equal(shortOnly.state,"CANDIDATE");
 assert.equal(shortOnly.direction,"SHORT_RESEARCH");
 const longOnly=evaluateVetoOpportunity(verified,{side:"LONG"});
 assert.equal(longOnly.state,"WAIT");
 assert.equal(longOnly.direction,null);
 assert.ok(longOnly.reasons.includes("BREAKOUT_NOT_CONFIRMED"));
 const blocked=evaluateVetoOpportunity({...verified,sourceVerified:false},{side:"SHORT"});
 assert.equal(blocked.state,"UNAVAILABLE");
 assert.equal(blocked.direction,null);
});

test("scanner rejects invalid direction rule rather than approving any candle",()=>{
 const bad=evaluateVetoOpportunity(observe(),{side:"BULLISH"});
 assert.equal(bad.state,"UNAVAILABLE");
 assert.ok(bad.reasons.includes("INVALID_METRIC"));
 assert.equal(bad.direction,null);
});


test("scanner trader copy explains up/down candidates without trading instructions",()=>{
  const long=evaluateVetoOpportunity(observe());
  const ru=explainVetoOpportunity(long,"ru");
  const en=explainVetoOpportunity(long,"en");
  assert.equal(ru.state,"CANDIDATE");
  assert.match(ru.headline,/восходящего/);
  assert.match(ru.caveat,/не сигнал к сделке/);
  assert.match(en.headline,/Upward scenario/);
  assert.equal(ru.reasons.length,0);
  const bears=Array.from({length:90},(_,i)=>{
    const open=150-i*.2;
    return {openTime:BASE+i*SPAN,closeTime:BASE+(i+1)*SPAN-1,
      open,high:open+.3,low:open-.45,close:open-.15,volume:100,trades:30};
  });
  bears[89]={...bears[89],open:131,high:131.5,low:126.8,close:127.2,volume:650};
  const short=explainVetoOpportunity(evaluateVetoOpportunity(observe({},bears)),"ru");
  assert.match(short.headline,/нисходящего/);
  assert.match(short.caveat,/не прогноз прибыли/);
});

test("scanner trader copy explains every refusal in RU and EN, without raw codes",()=>{
  const initial=evaluateVetoOpportunity(observe({sourceVerified:false}));
  const reasonCodes=[
    "UNVERIFIED_SOURCE","INVALID_MARKET_ID","REPLAY_NOT_LIVE",
    "SOURCE_STALE","CANDLE_STALE","MISSING_HISTORY","BAR_GAPS",
    "INVALID_METRIC","BREAKOUT_NOT_CONFIRMED","BREAKDOWN_NOT_CONFIRMED",
    "TREND_NOT_ALIGNED","VOLUME_NOT_CONFIRMED","VOLATILITY_OUT_OF_RANGE",
  ];
  for(const language of ["ru","en"]){
    const result=explainVetoOpportunity({...initial,reasons:reasonCodes},language);
    assert.equal(result.state,"UNAVAILABLE");
    assert.equal(result.reasons.length,reasonCodes.length);
    assert.ok(result.reasons.every(text=>text.length>18&&!text.includes("_")));
    assert.ok(result.nextStep.length>30);
  }
  const lowVolume=candles();
  lowVolume[89]={...lowVolume[89],volume:50};
  const wait=explainVetoOpportunity(evaluateVetoOpportunity(observe({},lowVolume)),"ru");
  assert.equal(wait.state,"WAIT");
  assert.ok(wait.reasons.some(text=>text.includes("Объём")));
  assert.equal(wait.nextStep.includes("сигнал"),false);
});

test("scanner rejects fabricated Binance kind and prevents cross-venue identity reuse",()=>{
  const valid=[
    ["BINANCE:SPOT:BTCUSDT","Binance"],
    ["BINANCE:USDM:BTCUSDT","Binance"],
    ["BTC","Hyperliquid"],
    ["@107","Hyperliquid"],
    ["PURR/USDC","Hyperliquid"],
    ["xyz:NVDA","Hyperliquid"],
  ];
  for(const [instrumentId,venue] of valid)
    assert.equal(isScannerMarketIdentity(instrumentId,venue),true,
      instrumentId+" is a source-scoped catalog identity");
  const invalid=[
    ["BTCUSDT","Binance"],
    ["BINANCE:FAKE:BTCUSDT","Binance"],
    ["BINANCE:SPOT:btcusdt","Binance"],
    ["BINANCE:USDM:BTCUSDT","Hyperliquid"],
    ["xyz::NVDA","Hyperliquid"],
    ["BTC..USD","Hyperliquid"],
    ["@9999999","Hyperliquid"],
    ["PURR/USDC","Binance"],
  ];
  for(const [instrumentId,venue] of invalid){
    assert.equal(isScannerMarketIdentity(instrumentId,venue),false,instrumentId);
    const response=evaluateVetoOpportunity(observe({instrumentId,venue}));
    assert.equal(response.state,"UNAVAILABLE",instrumentId);
    assert.ok(response.reasons.includes("INVALID_MARKET_ID"),instrumentId);
    assert.equal(response.direction,null);
  }
});
