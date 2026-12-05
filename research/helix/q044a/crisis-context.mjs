// Q044A: post-event research diagnostic, NOT a calibrated SENTINEL signal.
 // Inputs are normalized observations from a trusted adapter; this function
 // does not authenticate provider bytes or infer publication times.
 const H=3600000;
 const safe=x=>Number.isSafeInteger(x)&&x>0;
 const finite=x=>typeof x==="number"&&Number.isFinite(x);
 const pos=x=>finite(x)&&x>0;
 const freeze=x=>Object.freeze(x);
 export const POLICY=freeze({version:"HELIX_CRISIS_CONTEXT_Q044A",lookbackMs:4*H,decisionLagMs:H,maxFundingAgeMs:12*H,scope:"BINANCE_USDM:BTCUSDT"});
 const denied=reason=>freeze({state:"INSUFFICIENT_DATA",reason,reviewRequired:true,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
 export function crisisContext(input,cutoff){
   if(!safe(cutoff)||cutoff%H!==0||!input||input.scope!==POLICY.scope||!Array.isArray(input.samples)||!Array.isArray(input.funding)||input.samples.length>10000||input.funding.length>10000)return denied("INVALID_INPUT");
   const target=cutoff-POLICY.decisionLagMs,prior=target-POLICY.lookbackMs;
   const samples=new Map(),funding=new Map();
   for(const r of input.samples){
     if(!r||!safe(r.availableAt))return denied("INVALID_CLOCK");
     if(r.availableAt>cutoff)continue;
     if(r.scope!==input.scope||!safe(r.at)||r.at%H!==0||r.availableAt<r.at||!pos(r.close)||!pos(r.oiBase)||samples.has(r.at))return denied("INVALID_OR_DUPLICATE_SAMPLE");
     samples.set(r.at,r);
   }
   for(const r of input.funding){
     if(!r||!safe(r.availableAt))return denied("INVALID_FUNDING_CLOCK");
     if(r.availableAt>cutoff)continue;
     if(r.scope!==input.scope||!safe(r.at)||r.availableAt<r.at||!finite(r.rate)||Math.abs(r.rate)>0.02||funding.has(r.at))return denied("INVALID_OR_DUPLICATE_FUNDING");
     funding.set(r.at,r);
   }
   for(let t=prior;t<=target;t+=H)if(!samples.has(t))return denied("SAMPLE_GAP");
   const f=[...funding.values()].filter(x=>x.at<=target).sort((a,b)=>b.at-a.at)[0];
   if(!f||target-f.at>POLICY.maxFundingAgeMs)return denied("FUNDING_UNAVAILABLE");
   const a=samples.get(prior),b=samples.get(target);
   const priceReturn=b.close/a.close-1,oiChange=b.oiBase/a.oiBase-1;
   if(!finite(priceReturn)||!finite(oiChange))return denied("NONFINITE_RETURN");
   const divergence=priceReturn<0&&oiChange>0;
   const state=divergence&&f.rate>0?"DOWNSIDE_CROWDING_REVIEW":divergence?"DIVERGENCE_REVIEW":"NO_PATTERN_OBSERVED";
   return freeze({state,reason:"DESCRIPTIVE_SIGNS_NOT_LIQUIDATION_FORECAST",cutoff,target,prior,priceReturn,oiChange,fundingRate:f.rate,fundingAt:f.at,reviewRequired:divergence,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
 }
