import {H,SCOPE,earlyRegime,advanceRegime} from "./early-regime.mjs";
export function evaluate(rows,start,end){
 if(!Array.isArray(rows)||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start%H||end%H||end<start||end-start>10000*H)throw Error("INVALID_WINDOW");
 const prices=new Map();
 for(const r of rows){if(r.scope!==SCOPE||!Number.isSafeInteger(r.t)||r.t%H||prices.has(r.t+H)||!Number.isFinite(r.c)||r.c<=0)throw Error("INVALID_OUTCOME_SERIES");prices.set(r.t+H,r.c);}
 const counts={},metrics={stable:{tp:0,fp:0,tn:0,fn:0,unknown:0},baseline:{tp:0,fp:0,tn:0,fn:0,unknown:0}},details=[];
 let state=null,censored=0;
 for(let t=start-3*H;t<=end;t+=H){
  const raw=earlyRegime(rows,t);state=advanceRegime(state,raw,t);
  if(t<start)continue;
  const current=prices.get(t),future=prices.get(t+4*H);
  const complete=[0,1,2,3,4].every(i=>prices.has(t+i*H));
  const target=complete?future/current-1:null;
  const event=target===null?null:target<=-.02;
  counts[state.stable]=(counts[state.stable]??0)+1;
  if(event===null)censored++;else for(const [key,label] of [["stable",state.stable],["baseline",raw.baseline]]){
   const m=metrics[key];if(label==="UNKNOWN"){m.unknown++;continue;}
   m[label==="DOWN"?(event?"tp":"fp"):(event?"fn":"tn")]++;
  }
  details.push({cutoff:t,direction:raw.direction,stable:state.stable,structural:raw.structural,baseline:raw.baseline,features:raw.features??null,outcome4h:target,event});
 }
 return {start,end,counts,censored,metrics,details,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
}
