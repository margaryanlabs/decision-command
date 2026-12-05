// Q049B accounting-only controlled fork of Q046A blob 47eb64e0cae7d6b50f58c58eea66bab19d8ba4bf. Never import into server dispatch.
import {evaluateHelixResearch,HELIX_PROTOCOL} from "../../../src/domain/veto-helix-research.ts";
import {applyHelixPaperFunding,HELIX_PAPER_POLICY} from "../../../src/domain/veto-helix-paper-simulator.ts";
import {advanceMarkedPaper} from "./marked-transition.mjs";
import {replayPreflight} from "../q047a/preflight.mjs";
import {adaptiveObservation} from "../q044d/adaptive-selector.mjs";
import {causalAtr,ratchetStop} from "../q044e/dynamic-stop.mjs";
const M=60000,H=3600000,D=86400000,H4=4*H,S=Date.UTC(2026,11,3),E=Date.UTC(2026,11,5,11,30);
const pos=x=>Number.isFinite(x)&&x>0;
const valid=(a,p)=>Array.isArray(a)&&a.length>0&&a.every((b,i)=>Number.isSafeInteger(b.openTime)&&b.openTime%p===0&&(!i||b.openTime===a[i-1].openTime+p)&&[b.open,b.high,b.low,b.close].every(pos)&&Number.isFinite(b.volume)&&b.volume>=0&&b.high>=Math.max(b.open,b.close,b.low)&&b.low<=Math.min(b.open,b.close));
export function replayMarked(input,mode,spread){
 if(replayPreflight(input).status!=="RESEARCH_INPUT_ACCEPTED")throw Error("PREFLIGHT_VETO");
 const {daily,four,minutes,funding,rows,crisisInput}=input;
 if(!["original","adaptive"].includes(mode)||![null,2,8].includes(spread)||!valid(daily,D)||!valid(four,H4)||!valid(minutes,M)||minutes.length!==(E-S)/M||minutes[0].openTime!==S||!Array.isArray(funding)||!funding.length||!Array.isArray(rows))throw Error("INPUT_COVERAGE");
 if(funding.some((f,i)=>f.symbol!=="BTCUSDT"||!Number.isSafeInteger(f.fundingTime)||i&&f.fundingTime<=funding[i-1].fundingTime||!pos(+f.markPrice)||!Number.isFinite(+f.fundingRate)||Math.abs(+f.fundingRate)>.01))throw Error("FUNDING_RECORD");
 const F=8*H,slots=new Set();for(const f of funding){const slot=Math.round(f.fundingTime/F)*F;if(Math.abs(slot-f.fundingTime)>60000||slots.has(slot))throw Error("FUNDING_SLOT");slots.add(slot);}
 for(let t=S-F;t<=E;t+=F)if(!slots.has(t))throw Error("FUNDING_GAP");
 let run={runId:"research001",ownerId:"research001",symbol:"BTC",status:"RUNNING",initialUsd:10000,balanceUsd:10000,highWaterUsd:10000,dayStartEquityUsd:10000,dayUtc:Math.floor(S/D),sequence:0,lastTickAt:0,lastEntryEvidenceAt:0,open:null,lastFundingAt:0,source:"BINANCE_USDM_CAPTURED_BOOK"};
 let prev=null,peak=10000,dd=0,equity=10000,fees=0,fundingNet=0,ratchets=0,alternatives=0,ptr=0,counts={},adaptiveCounts={},fills=[],curve=[];
 const count=(o,k)=>o[k]=(o[k]??0)+1;
 for(const b of minutes){
  const t=b.openTime+M,p=b.close,atHour=t%H===M?t-M:null;
  const q=spread===null?null:{at:t,sourceAt:t,bid:p*(1-spread/20000),ask:p*(1+spread/20000),bidDepthUsd:100000,askDepthUsd:100000};
  while(ptr<funding.length&&funding[ptr].fundingTime<=t){
   const f=funding[ptr++];if(run.open&&f.fundingTime>run.open.openedAt){
    const r=applyHelixPaperFunding(run,{eventId:"fund"+f.fundingTime,settledAt:f.fundingTime,observedAt:t,markPrice:+f.markPrice,fundingRate:+f.fundingRate});
    if(r.state!=="RECORDED")throw Error("FUNDING_APPLICATION_"+r.reason);
    fundingNet+=r.next.balanceUsd-run.balanceUsd;run=r.next;
   }
  }
  const ds=daily.filter(x=>x.openTime+D<=t-1500).slice(-204),hs=four.filter(x=>x.openTime+H4<=t-1500).slice(-74),rate=ptr?+funding[ptr-1].fundingRate*10000:null;
  let verdict=evaluateHelixResearch({symbol:"BTC",instrument:"PERPETUAL",observedAt:t,asOf:t,daily:ds,fourHour:hs,book:q?{observedAt:t,bid:q.bid,ask:q.ask,depthUsd:q.bidDepthUsd+q.askDepthUsd}:null,costs:{feeBpsPerSide:7,adverseSlippageBpsPerSide:3,fundingStressProxyBps:rate},equityUsd:equity});
  count(counts,verdict.reason);
  if(mode==="adaptive"&&atHour!==null){
   const a=adaptiveObservation({rows,crisisInput,cutoff:atHour,previous:prev});prev=a.regimeState;count(adaptiveCounts,a.mode);
   if(q&&run.open){const old=run.open,ref=old.side==="LONG"?q.bid:q.ask;const z=ratchetStop({side:old.side,stop:old.stop,referenceOpen:ref,rows,cutoff:atHour});if(z.state==="RATCHET"){run={...run,open:{...old,stop:z.stop}};ratchets++;}}
   if(q&&!run.open&&verdict.state==="WAIT"&&["REGIME_UNCERTAIN","NO_CONFIRMED_ENTRY","ENTRY_REFERENCE_TOO_DISTANT"].includes(verdict.reason)&&["LONG_RESEARCH","SHORT_RESEARCH"].includes(a.mode)){
    const side=a.mode==="SHORT_RESEARCH"?"SHORT":"LONG",z=causalAtr(rows,atHour),last=hs.at(-1),tail=hs.slice(-14);
    const atr4=tail.reduce((sum,x,i)=>sum+Math.max(x.high-x.low,Math.abs(x.high-hs[hs.length-15+i].close),Math.abs(x.low-hs[hs.length-15+i].close)),0)/14;
    const v=atr4/last.close,cost=verdict.modeledRoundTripCostBps;
    if(z.state==="RESEARCH"&&v>=HELIX_PROTOCOL.minimumVolFraction&&v<=HELIX_PROTOCOL.maximumVolFraction&&Math.abs(p-z.close)<=.5*z.atr&&Number.isFinite(cost)&&cost<=HELIX_PROTOCOL.maxCostBps){
     const stop=p+(side==="LONG"?-1:1)*HELIX_PROTOCOL.stopAtr*z.atr,budget=equity*HELIX_PROTOCOL.maxRiskPct/100,notional=Math.min(equity*HELIX_PROTOCOL.maxGrossExposurePct/100,budget/(Math.abs(stop-p)/p+cost/10000));
     if(pos(stop)&&pos(notional)){verdict={...verdict,state:side==="LONG"?"CANDIDATE_LONG":"CANDIDATE_SHORT",side,reason:"Q046_RESEARCH_ADAPTIVE",entryReference:p,invalidation:stop,riskBudgetUsd:budget,maximumNotionalUsd:notional,evidenceTime:z.latestBarEnd};alternatives++;}
    }else count(adaptiveCounts,"ALTERNATIVE_POLICY_VETO");
   }
  }
  if(q){const r=advanceMarkedPaper(run,q,verdict,"decision"+t);run=r.next;count(counts,"SIM_"+r.reason);if(r.fill){fills.push(r.fill);fees+=r.fill.feeUsd;}if(r.estimatedEquityUsd!==null){equity=r.estimatedEquityUsd;peak=Math.max(peak,equity);dd=Math.max(dd,1-equity/peak);}}
  if(t%H===0||t===E)curve.push({at:t,equity});
 }
 return {mode,spread,classification:spread===null?"STRICT_NO_BOOK":"HYPOTHETICAL_MINUTE_BOOK",equity,balance:run.balanceUsd,markedReturnPct:(equity/10000-1)*100,drawdownPct:dd*100,fees,fundingNet,ratchets,alternatives,counts,adaptiveCounts,fills,open:run.open,runStatus:run.status,curve,actualFills:false,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
}
export function passive(minutes,spread){const first=minutes[0].close,last=minutes.at(-1).close,fee=HELIX_PAPER_POLICY.assumedTakerFeeBps/10000,slip=HELIX_PAPER_POLICY.assumedAdverseSlippageBps/10000;const entry=first*(1+spread/20000)*(1+slip),qty=10000/(entry*(1+fee)),mark=p=>qty*p*(1-spread/20000)*(1-slip)*(1-fee);let peak=10000,dd=0;for(const b of minutes){const e=mark(b.close);peak=Math.max(peak,e);dd=Math.max(dd,1-e/peak);}return {equity:mark(last),returnPct:(mark(last)/10000-1)*100,drawdownPct:dd*100,classification:"PASSIVE_FUTURES_PRICE_SPOT_PROXY_NO_FUNDING"};}
