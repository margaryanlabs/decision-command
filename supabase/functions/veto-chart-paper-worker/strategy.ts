/**
 * VETO PAPER RESEARCH ADAPTER v1
 *
 * Native TypeScript analogue of the VETO research workflow:
 * evidence integrity -> regime context -> hypothesis -> risk/admission gate.
 *
 * IMPORTANT: the primary Python VETO engine is richer and uses multi-venue L2,
 * order flow, decision evidence, and execution models. This adapter does NOT
 * claim to produce an authorized decision from that research engine.
 * It emits forward-only, spot-long *paper* signals from public 1m closed bars.
 */
export type PaperHypothesis="VETO_GUARDED"|"MOMENTUM"|"MEAN_REVERSION"|"BREAKOUT"|"BASELINE_DCA";
export type PaperSignal="BUY"|"SELL"|"WAIT";
export type PaperBar={t:number;T:number;o:number;h:number;l:number;c:number};
export type PaperRegime="TREND_UP"|"TREND_DOWN"|"RANGE"|"HIGH_VOL"|"UNKNOWN";
export type HypothesisDecision={
 signal:PaperSignal;
 reason:string;
 regime:PaperRegime;
 quality:number;
 confidence:number;
 hypothesisId:string;
 engine:"VETO_PAPER_ADAPTER_V1";
};
const mean=(v:readonly number[])=>v.reduce((s,x)=>s+x,0)/Math.max(1,v.length);
const clip=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
const fixed=(v:number)=>v.toFixed(3);
const ids:Record<PaperHypothesis,string>={
 VETO_GUARDED:"VP-01",MOMENTUM:"VP-02",MEAN_REVERSION:"VP-03",
 BREAKOUT:"VP-04",BASELINE_DCA:"VP-00"
};
function result(id:PaperHypothesis,signal:PaperSignal,regime:PaperRegime,
 quality:number,confidence:number,detail:string):HypothesisDecision{
 return {
  signal,regime,quality,confidence,hypothesisId:ids[id],
  engine:"VETO_PAPER_ADAPTER_V1",
  reason:`${ids[id]} | ${signal} | regime=${regime} | quality=${Math.round(quality)}/100 | confidence=${Math.round(confidence)}/100 | ${detail}`.slice(0,290),
 };
}
/** Clock and bar integrity gate. Closed bars only, no future candle or synthetic prices. */
export function evaluatePaperHypothesis(
 strategy:PaperHypothesis,
 price:number,
 history:readonly PaperBar[],
 observedAt:number,
):HypothesisDecision{
 if(!Number.isFinite(price)||price<=0||!Number.isFinite(observedAt)||observedAt<=0){
  return result(strategy,"WAIT","UNKNOWN",0,0,"INVALID_MARKET_OBSERVATION");
 }
 if(strategy==="BASELINE_DCA")return result(strategy,"BUY","UNKNOWN",70,50,
  "forward baseline entry at observed public mid; paper stop and TP server-governed");
 if(history.length<23)return result(strategy,"WAIT","UNKNOWN",0,0,
  "EVIDENCE_GAP | need >=23 genuinely closed consecutive 1m bars");
 const bars=history.slice(-23);
 const invalid=bars.some((b,i)=>
  !Number.isSafeInteger(b.t)||!Number.isSafeInteger(b.T)||
  b.t%60000!==0||b.T!==b.t+59999||
  b.T>observedAt-1500||
  ![b.o,b.h,b.l,b.c].every(v=>Number.isFinite(v)&&v>0)||
  b.h<Math.max(b.o,b.c)||b.l>Math.min(b.o,b.c)||
  (i>0&&bars[i-1]!.t>=b.t));
 if(invalid)return result(strategy,"WAIT","UNKNOWN",0,0,"DATA_VETO | invalid closed-candle evidence");
 const maxGap=bars.slice(1).reduce((m,b,i)=>Math.max(m,b.t-bars[i]!.t),0);
 const gaps=bars.slice(1).filter((b,i)=>b.t-bars[i]!.t!==60000).length;
 const last=bars.at(-1)!;
 const latency=Math.max(0,observedAt-last.T);
 const closes=bars.map(b=>b.c);
 const returns=closes.slice(1).map((c,i)=>Math.log(c/closes[i]!));
 const vol=Math.sqrt(mean(returns.map(v=>v*v)))*100;
 const ma5=mean(closes.slice(-5)),ma20=mean(closes.slice(-20));
 const trendPct=(ma5/ma20-1)*100;
 const displacementPct=(price/last.c-1)*100;
 // Single venue remains evidence-limited; never call this full VETO authorization.
 const continuity=clip(100-gaps*24,0,100);
 const quality=clip(0.60*continuity+0.4*(latency<90000?100:latency<155000?65:0),0,100);
 const trendStrength=Math.abs(trendPct)*1000;
 const confidence=clip(38+Math.min(26,trendStrength*1.5)+Math.min(20,continuity*.2)
   -(vol>.60?22:0),0,80);
 const regime:PaperRegime=vol>.55?"HIGH_VOL":trendPct>.035?"TREND_UP":trendPct<-.035?"TREND_DOWN":"RANGE";
 const stats=`SMA5=${fixed(ma5)} SMA20=${fixed(ma20)} trend=${fixed(trendPct)}% vol=${fixed(vol)}%`;
 if(gaps>0||maxGap!==60000||latency>155000||quality<78){
  return result(strategy,"WAIT",regime,quality,confidence,"EVIDENCE_VETO | stale or gapped data; "+stats);
 }
 if(vol>.55||Math.abs(displacementPct)>1.0||Math.abs(returns.at(-1)??0)*100>1.2){
  return result(strategy,"WAIT",regime,quality,confidence,"SAFETY_VETO | volatility or quote dislocation; "+stats);
 }
 if(strategy==="VETO_GUARDED"){
  // Research hypothesis: trend+breakout+volatility, not the Python champion model.
  const high=Math.max(...bars.slice(-12,-1).map(b=>b.h));
  const trend=ma5>ma20*1.00022&&price>ma5*1.00015;
  const breakout=price>high*1.00008;
  const buy=trend&&breakout&&vol<.35&&confidence>=57;
  const sell=ma5<ma20*.99985||price<ma5*.99915;
  return result(strategy,buy?"BUY":sell?"SELL":"WAIT",regime,quality,confidence,
   (buy?"TREND_AND_BREAKOUT_CONFIRMED":sell?"STRUCTURE_INVALIDATED":"WAIT_FOR_MULTI_FACTOR_CONSENSUS")
   +` high12=${fixed(high)} `+stats);
 }
 if(strategy==="MOMENTUM"){
  const buy=ma5>ma20*1.00015&&price>ma5*1.0001;
  const sell=ma5<ma20*.9999||price<ma5*.998;
  return result(strategy,buy?"BUY":sell?"SELL":"WAIT",regime,quality,confidence,stats);
 }
 if(strategy==="MEAN_REVERSION"){
  const deviation=(price/ma20-1)*100;
  return result(strategy,deviation<-.18?"BUY":deviation>.12?"SELL":"WAIT",regime,quality,confidence,
   `distance=${fixed(deviation)}% `+stats);
 }
 const recent=bars.slice(-13,-1);
 const high=Math.max(...recent.map(c=>c.h)),low=Math.min(...recent.map(c=>c.l));
 return result(strategy,price>high*1.0002?"BUY":price<low*.9998?"SELL":"WAIT",regime,quality,confidence,
  `priorHigh=${fixed(high)} priorLow=${fixed(low)} `+stats);
}
