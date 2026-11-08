import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  buildVetoResearchPassport, captureVetoResearchObservation,
  resolveVetoResearchOutcome, VETO_OBSERVATION_HORIZON_BARS,
  VETO_OBSERVATION_LIMIT,
} from "../src/domain/veto-charts-v72-decision-passport.ts";

const span=300_000;
const origin=1_800_000_000_000;
const bar=(i,close=100+i*.1)=>({
  openTime:origin+i*span,closeTime:origin+(i+1)*span-1,
  open:close-.02,high:close+.1,low:close-.2,close,volume:100+i,trades:50+i,
});
const candles=Array.from({length:70},(_,i)=>bar(i));
const anchor=candles.at(-1);
const now=anchor.closeTime+1000;
const liveMarket={kind:"perp",coin:"BTC",quote:"USD"};
const chart={
  state:"LIVE",reason:"READY",lastCloseTime:anchor.closeTime,
  latestClose:anchor.close,observedBars:70,direction:"UP",
  nearest:{direction:"ABOVE",trigger:anchor.close+2,watchable:true},
};
const pulse={kind:"BUY_ALIGNED",reason:"OBSERVED_FLOW_AND_RESTING_DEPTH",tradeShare:.7,bookShare:.75};
const liquidity={
  state:"OBSERVED",venue:"HYPERLIQUID_L2",observedTo:now-100,
  bidShareWithinBand:.72,
};
const input=()=>({
  symbol:"BTC",quote:"USD",interval:"5m",market:liveMarket,chart,
  pulse,liquidity,enabled:true,feedLive:true,now,
});
const live=()=>buildVetoResearchPassport(input());

test("V72 constructs a source-bound observation, never a trading verdict",()=>{
  const out=live();
  assert.equal(out.state,"OBSERVED",out.reason);
  assert.equal(out.reason,"OBSERVED_CONTEXT_ONLY");
  assert.equal(out.decisionEngine,"NOT_CONNECTED");
  assert.equal(out.tradeAuthorized,false);
  assert.equal(out.backtested,false);
  assert.equal(out.projectedReturn,null);
  assert.equal(out.candleCloseTime,anchor.closeTime);
  assert.equal(out.boundary.price,anchor.close+2);
  assert.equal(out.liquidityBidShare,.72);
});
test("Replay, wrong instrument and stale close block passport; no cached figures leak",()=>{
  const cases=[
    {...input(),enabled:false},
    {...input(),feedLive:false},
    {...input(),market:{...liveMarket,coin:"ETH"}},
    {...input(),market:{...liveMarket,kind:"spot"}},
    {...input(),chart:{...chart,state:"HISTORICAL"}},
    {...input(),chart:{...chart,observedBars:10}},
    {...input(),now:now+3*span},
  ];
  for(const values of cases){
    const out=buildVetoResearchPassport(values);
    assert.equal(out.state,"WITHHELD");
    assert.equal(out.candleCloseTime,null);
    assert.equal(out.boundary,null);
  }
});
test("a missing or stale L2 source, invalid share and flow disagreement cannot authorize review",()=>{
  const bad=[
    {...input(),pulse:{kind:"UNAVAILABLE"}},
    {...input(),pulse:{kind:"DIVERGENT",tradeShare:.7,bookShare:.3}},
    {...input(),liquidity:{...liquidity,state:"WITHHELD"}},
    {...input(),liquidity:{...liquidity,observedTo:now-20_000}},
    {...input(),liquidity:{...liquidity,bidShareWithinBand:NaN}},
  ];
  for(const values of bad){
    const out=buildVetoResearchPassport(values);
    assert.equal(out.state,"WITHHELD");
    assert.equal(out.tradeAuthorized,false);
    assert.equal(out.projectedReturn,null);
  }
});
test("prospective receipt is created only from matching final closed candle",()=>{
  const good=captureVetoResearchObservation({passport:live(),candles,now});
  assert.ok(good);
  assert.equal(good.source,"USER_CAPTURED_LIVE_CHART");
  assert.equal(good.anchorCloseTime,anchor.closeTime);
  assert.equal(good.anchorClosePrice,anchor.close);
  assert.equal(good.tradeAuthorized,false);
  assert.equal(VETO_OBSERVATION_HORIZON_BARS,4);
  assert.equal(VETO_OBSERVATION_LIMIT,12);
  assert.equal(captureVetoResearchObservation({
    passport:buildVetoResearchPassport({...input(),feedLive:false}),candles,now,
  }),null);
  assert.equal(captureVetoResearchObservation({
    passport:live(),candles:[...candles,bar(69,1000)],now,
  }),null,"contradictory same-time bar must fail closed");
  assert.equal(captureVetoResearchObservation({
    passport:live(),candles:candles.slice(0,-1),now,
  }),null,"no matching source anchor");
});
test("ledger refuses future candles before they actually close",()=>{
  const observation=captureVetoResearchObservation({passport:live(),candles,now});
  assert.ok(observation);
  const extended=[...candles,...Array.from({length:4},(_,j)=>bar(70+j))];
  const early=resolveVetoResearchOutcome(observation,extended,now,"BTC","5m");
  assert.equal(early.state,"PENDING");
  assert.equal(early.movePct,null);
  const atThird=extended.at(-2).closeTime+1;
  assert.equal(resolveVetoResearchOutcome(observation,extended,atThird,"BTC","5m").state,"PENDING");
  const end=extended.at(-1).closeTime+1;
  const measured=resolveVetoResearchOutcome(observation,extended,end,"BTC","5m");
  assert.equal(measured.state,"MEASURED");
  assert.ok(Math.abs(measured.movePct - (extended.at(-1).close/anchor.close-1)*100)<1e-9);
  assert.equal(measured.settledAt,extended.at(-1).closeTime);
  assert.equal("win" in measured,false);
  assert.equal("pnl" in measured,false);
});
test("corrected anchor, missing bar, wrong market or bad clock invalidate history",()=>{
  const observation=captureVetoResearchObservation({passport:live(),candles,now});
  assert.ok(observation);
  const future=Array.from({length:4},(_,j)=>bar(70+j));
  const all=[...candles,...future],end=all.at(-1).closeTime+1;
  const corrected=[...candles.slice(0,-1),{...anchor,close:anchor.close+.01},...future];
  const missing=[...candles,future[0],future[2],future[3]];
  for(const actual of [
    resolveVetoResearchOutcome(observation,corrected,end,"BTC","5m"),
    resolveVetoResearchOutcome(observation,missing,end,"BTC","5m"),
    resolveVetoResearchOutcome(observation,all,end,"ETH","5m"),
    resolveVetoResearchOutcome(observation,all,now-10_000,"BTC","5m"),
  ]){
    assert.equal(actual.state,"INVALIDATED");
    assert.equal(actual.movePct,null);
  }
});
test("V72 appears only in existing Context surface; source and authority remain separated",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const ui=read("src/components/charts/veto-live-market-strip.tsx");
  const panel=read("src/components/charts/veto-charts-v72-decision-passport.tsx");
  const domain=read("src/domain/veto-charts-v72-decision-passport.ts");
  const css=read("src/components/charts/veto-charts-v72-decision-passport.css");
  assert.match(ui,/\{view==="decision" && <div className="v72-decision-stack">/);
  assert.match(ui,/<VetoDecisionEvidenceChain/);
  assert.match(ui,/<VetoDecisionResearchPanel/);
  assert.match(panel,/data-v72-passport-state=\{passport.state\}/);
  assert.match(panel,/resolveVetoResearchOutcome/);
  assert.match(panel,/type="button" className="v72-record" disabled=\{!canCapture\}/);
  assert.match(panel,/setObservations\(\[\]\)/);
  assert.doesNotMatch(domain,/(?:supabase|placeOrder|executeTrade|sendTransaction|fetch\()/i);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
  assert.match(domain,/tradeAuthorized: false/);
});
