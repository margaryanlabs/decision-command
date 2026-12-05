// Q044F: paired, reference-notional cost sensitivity only; no execution.
import {costResilience} from "../q043b/cost-resilience.mjs";
const H=3600000,F=8*H,SCOPE="BINANCE_USDM:BTCUSDT";
const positive=x=>Number.isFinite(x)&&x>0;
const clock=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const deny=reason=>({state:"UNPRICED",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
const validBar=b=>b?.scope===SCOPE&&clock(b.t)&&b.t%H===0&&[b.o,b.h,b.l,b.c].every(positive)&&b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c);
export const SCENARIOS=Object.freeze([
 Object.freeze({name:"BASE",feeBps:7,slippageBps:4,fundingStress:0}),
 Object.freeze({name:"WIDE",feeBps:7,slippageBps:14,fundingStress:.5}),
 Object.freeze({name:"STRESS",feeBps:7,slippageBps:31,fundingStress:1})
]);
export function fundingWindow(events,entryAt,exitMin,exitMax,side,entry){
 if(!Array.isArray(events)||!events.length||events.length>10000||![entryAt,exitMin,exitMax].every(clock)||entryAt>exitMin||exitMin>exitMax||!["LONG","SHORT"].includes(side)||!positive(entry))return deny("INVALID_FUNDING_INPUT");
 const slots=new Map();let last=0;
 for(const e of events){
  if(e?.symbol!=="BTCUSDT"||!clock(e.fundingTime)||e.fundingTime<=last||typeof e.fundingRate!=="string"||!e.fundingRate.trim()||typeof e.markPrice!=="string"||!e.markPrice.trim())return deny("INVALID_FUNDING_RECORD");
  const t=e.fundingTime,rate=Number(e.fundingRate),mark=Number(e.markPrice),slot=Math.round(t/F)*F;
  if(!Number.isFinite(rate)||Math.abs(rate)>.01||!positive(mark)||Math.abs(slot-t)>60000||slots.has(slot))return deny("INVALID_FUNDING_SLOT");
  slots.set(slot,{t,rate,mark});last=t;
 }
 let signed=0,n=0;
 for(let slot=Math.ceil((entryAt-60000)/F)*F;slot<=Math.floor((exitMax+60000)/F)*F;slot+=F){
  const e=slots.get(slot);if(!e)return deny("FUNDING_COVERAGE_MISSING");
  if(e.t===entryAt||(e.t>=exitMin&&e.t<=exitMax))return deny("FUNDING_TIMING_AMBIGUOUS");
  if(e.t>entryAt&&e.t<exitMin){signed+=(side==="LONG"?-1:1)*e.mark/entry*e.rate*10000;n++;}
 }
 return Number.isFinite(signed)?{...deny("SETTLEMENT_PROXY_ONLY"),state:"RESEARCH",fundingBps:signed,settlements:n}:deny("NONFINITE_FUNDING");
}
export function priceArm(comparison,armName,rows,events){
 if(comparison?.state!=="RESEARCH"||!["fixed","dynamic"].includes(armName)||!["LONG","SHORT"].includes(comparison.side)||!clock(comparison.cutoff)||comparison.cutoff%H!==0||!positive(comparison.entry)||!Array.isArray(rows)||rows.length>10000)return deny("INVALID_COMPARISON");
 const arm=comparison[armName];
 if(!["EXIT_PROXY","OPEN_AT_HORIZON"].includes(arm?.state))return deny(arm?.state==="CENSORED"?"CENSORED":"UNKNOWN_EXIT");
 if(!Array.isArray(arm.trace)||!arm.trace.length||arm.trace.length>12)return deny("INVALID_PATH");
 const by=new Map();for(const b of rows){if(!validBar(b)||by.has(b.t))return deny("INVALID_BARS");by.set(b.t,b);}
 if(by.get(comparison.cutoff)?.o!==comparison.entry)return deny("ENTRY_REFERENCE_MISMATCH");
 if(arm.trace.some((x,i)=>x.at!==comparison.cutoff+i*H||!by.has(x.at)||!positive(x.stop)||(i<arm.trace.length-1&&x.exit!=="HOLD")))return deny("PATH_MISMATCH");
 const tail=arm.trace.at(-1),b=by.get(tail.at),side=comparison.side,sign=side==="LONG"?1:-1;
 let reference,exitMin,exitMax;
 if(arm.state==="OPEN_AT_HORIZON"){
  if(arm.trace.length!==12||tail.exit!=="HOLD")return deny("INCOMPLETE_HORIZON");
  reference=b.c;exitMin=exitMax=b.t+H;
 }else{
  if(tail.exit!=="EXIT_PROXY"||tail.at!==arm.at||tail.reason!==arm.reason||tail.stop!==arm.stop)return deny("EXIT_LINEAGE_MISMATCH");
  const gap=side==="LONG"?b.o<=arm.stop:b.o>=arm.stop,touch=side==="LONG"?b.l<=arm.stop:b.h>=arm.stop;
  if(gap&&arm.reason==="AT_OR_BEYOND_STOP_OPEN"){reference=b.o;exitMin=exitMax=b.t;}
  else if(!gap&&touch&&arm.reason==="INTRABAR_STOP_TOUCH"){reference=arm.stop;exitMin=b.t;exitMax=b.t+H;}
  else return deny("EXIT_REFERENCE_MISMATCH");
  if(!positive(arm.modeledPrice)||Math.abs(arm.modeledPrice-reference*(1-sign*3/10000))>1e-8*Math.max(1,reference))return deny("ORIGINAL_SLIPPAGE_MISMATCH");
 }
 const fund=fundingWindow(events,comparison.cutoff,exitMin,exitMax,side,comparison.entry);if(fund.state!=="RESEARCH")return fund;
 const turnover=1+reference/comparison.entry,gross=sign*(reference/comparison.entry-1)*10000;
 const cost=costResilience([{id:String(comparison.cutoff)+":"+armName,active:true,gross,funding:fund.fundingBps,fee10:10*turnover,fee25:25*turnover}],SCENARIOS);
 if(!cost.results||cost.results.length!==3)return deny("COST_MODEL_REJECTED");
 return {...deny("REFERENCE_NOTIONAL_SENSITIVITY_ONLY"),state:"RESEARCH",arm:armName,side,entry:comparison.entry,exitReference:reference,exitMin,exitMax,grossBps:gross,turnover,fundingBps:fund.fundingBps,settlements:fund.settlements,breakEvenTotalCostPerSideBps:cost.breakEvenTotalCostPerSideBps,scenarios:cost.results,actualFill:false};
}
export function pairedSummary(comparisons,rows,events){
 if(!Array.isArray(comparisons)||comparisons.length>1000)return deny("INVALID_COMPARISONS");
 const seen=new Set(),cases=[];
 for(const c of comparisons){
  if(!clock(c?.cutoff)||seen.has(c.cutoff))return deny("DUPLICATE_OR_INVALID_CUTOFF");seen.add(c.cutoff);
  cases.push({cutoff:c.cutoff,fixed:priceArm(c,"fixed",rows,events),dynamic:priceArm(c,"dynamic",rows,events)});
 }
 const paired=cases.filter(x=>x.fixed.state==="RESEARCH"&&x.dynamic.state==="RESEARCH");
 const averages=paired.length?SCENARIOS.map((s,i)=>{const fixed=paired.reduce((a,x)=>a+x.fixed.scenarios[i].netBps,0)/paired.length,dynamic=paired.reduce((a,x)=>a+x.dynamic.scenarios[i].netBps,0)/paired.length;return {name:s.name,fixed,dynamic,delta:dynamic-fixed};}):[];
 return {...deny("PAIRED_DIAGNOSTIC_NOT_PORTFOLIO"),state:"RESEARCH",total:cases.length,paired:paired.length,excluded:cases.length-paired.length,cases,averages};
}
