import assert from "node:assert/strict";
import {test} from "node:test";
import {evaluatePaperHypothesis} from "../supabase/functions/veto-chart-paper-worker/strategy.ts";

const BASE=Math.floor(1_800_000_000_000/60_000)*60_000;
const favorableBook=(at,mid)=>({observedAt:at-4500,bid:mid*.9999,ask:mid*1.0001,
 bidSize:40,askSize:10,bidDepthUsd:120000,askDepthUsd:80000});
function sequence(step=0.0005,count=34) {
 const start=BASE-count*60000;
 let price=100;
 const bars=Array.from({length:count},(_,i)=>{
  const t=start+i*60000;
  const o=price,c=o*(1+step),h=Math.max(o,c)*1.00005,l=Math.min(o,c)*.99995;
  price=c;
  return {t,T:t+59999,o,c,h,l};
 });
 const observedAt=BASE+12000;
 return {bars,price,observedAt};
}
test("VP-01 requires validated completed history and never emits a claim from future bars",()=>{
 const x=sequence();
 const missing=evaluatePaperHypothesis("VETO_GUARDED",x.price,x.bars.slice(-5),x.observedAt);
 assert.equal(missing.signal,"WAIT");
 assert.match(missing.reason,/EVIDENCE_GAP/);
 const future=x.bars.map((b,i)=>i===x.bars.length-1?{...b,T:x.observedAt+2000}:b);
 const rejected=evaluatePaperHypothesis("VETO_GUARDED",x.price,future,x.observedAt);
 assert.equal(rejected.signal,"WAIT");
 assert.match(rejected.reason,/DATA_VETO/);
});
test("VP-01 positive multi-factor paper setup uses only closed 1m evidence",()=>{
 const x=sequence(.0005);
 const d=evaluatePaperHypothesis("VETO_GUARDED",x.price*1.0002,x.bars,x.observedAt,favorableBook(x.observedAt,x.price*1.0002));
 assert.equal(d.signal,"BUY",d.reason);
 assert.equal(d.hypothesisId,"VP-01");
 assert.equal(d.engine,"VETO_PAPER_ADAPTER_V1");
 assert.ok(d.quality>=78);
 assert.ok(d.confidence>=57);
 assert.match(d.reason,/TREND_BREAKOUT_L2_CONFIRMED/);
 assert.ok(d.reason.length<=300);
});
test("Downward regime can veto/exit but cannot open short in long-only paper account",()=>{
 const x=sequence(-.0007);
 const d=evaluatePaperHypothesis("VETO_GUARDED",x.price,x.bars,x.observedAt,favorableBook(x.observedAt,x.price));
 assert.equal(d.signal,"SELL");
 assert.match(d.reason,/STRUCTURE_OR_FLOW_INVALIDATED/);
});
test("Missing 1m candle or stale quote fail closed",()=>{
 const x=sequence();
 const gap=[...x.bars];
 gap[gap.length-5]={...gap[gap.length-5],t:gap[gap.length-5].t+30000,T:gap[gap.length-5].T+30000};
 const a=evaluatePaperHypothesis("MOMENTUM",x.price,gap,x.observedAt);
 assert.equal(a.signal,"WAIT");
 assert.match(a.reason,/EVIDENCE_VETO|DATA_VETO/);
 const stale=evaluatePaperHypothesis("BREAKOUT",x.price,x.bars,x.observedAt+180000);
 assert.equal(stale.signal,"WAIT");
 assert.match(stale.reason,/EVIDENCE_VETO/);
});
test("High volatility and dislocation are vetoes for all timed strategies",()=>{
 const x=sequence();
 for(const strategy of ["VETO_GUARDED","MOMENTUM","MEAN_REVERSION","BREAKOUT"]){
  const d=evaluatePaperHypothesis(strategy,x.price*1.05,x.bars,x.observedAt);
  assert.equal(d.signal,"WAIT",d.reason);
  assert.match(d.reason,/SAFETY_VETO/);
 }
});
test("Distinct strategies issue properly separated hypothesis IDs",()=>{
 const x=sequence();
 const a=evaluatePaperHypothesis("MOMENTUM",x.price,x.bars,x.observedAt);
 const b=evaluatePaperHypothesis("MEAN_REVERSION",x.price,x.bars,x.observedAt);
 const c=evaluatePaperHypothesis("BREAKOUT",x.price,x.bars,x.observedAt);
 assert.deepEqual([a.hypothesisId,b.hypothesisId,c.hypothesisId],["VP-02","VP-03","VP-04"]);
});
test("Baseline paper is explicitly non-predictive and cannot bypass invalid prices",()=>{
 const x=sequence();
 const ok=evaluatePaperHypothesis("BASELINE_DCA",x.price,[],x.observedAt);
 assert.equal(ok.signal,"BUY");
 assert.match(ok.reason,/forward baseline/);
 const invalid=evaluatePaperHypothesis("BASELINE_DCA",NaN,[],x.observedAt);
 assert.equal(invalid.signal,"WAIT");
});

test("VP-01 fails closed when L2 order book is missing or crossed",()=>{
 const x=sequence();
 const unavailable=evaluatePaperHypothesis("VETO_GUARDED",x.price,x.bars,x.observedAt);
 assert.equal(unavailable.signal,"WAIT");
 assert.match(unavailable.reason,/L2_EVIDENCE_VETO/);
 const crossed={...favorableBook(x.observedAt,x.price),ask:x.price*.9998};
 const invalid=evaluatePaperHypothesis("VETO_GUARDED",x.price,x.bars,x.observedAt,crossed);
 assert.equal(invalid.signal,"WAIT");
 assert.match(invalid.reason,/L2_EVIDENCE_VETO/);
});
test("VP-01 rejects new long entries and marks a protective sell when L2 turns bearish",()=>{
 const x=sequence();
 const weak={...favorableBook(x.observedAt,x.price*1.0002),bidSize:10,askSize:40,
  bidDepthUsd:60000,askDepthUsd:140000};
 const d=evaluatePaperHypothesis("VETO_GUARDED",x.price*1.0002,x.bars,x.observedAt,weak);
 assert.equal(d.signal,"SELL",d.reason);
 assert.match(d.reason,/STRUCTURE_OR_FLOW_INVALIDATED/);
});
