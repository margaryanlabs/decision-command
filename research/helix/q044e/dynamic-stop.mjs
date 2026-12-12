// Q044E: isolated stop research, never dispatch or amend an order.
import {researchStopExit} from "../q004c/risk-exit.mjs";
const H=3600000,SCOPE="BINANCE_USDM:BTCUSDT";
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const clock=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000&&x%H===0;
const validBar=b=>b?.scope===SCOPE&&clock(b.t)&&[b.o,b.h,b.l,b.c].every(pos)&&b.h>=Math.max(b.o,b.c,b.l)&&b.l<=Math.min(b.o,b.c);
const denied=reason=>({state:"UNKNOWN",reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
export function causalAtr(rows,cutoff){
 if(!clock(cutoff)||!Array.isArray(rows)||rows.length>10000)return denied("INVALID_INPUT");
 const end=cutoff-H,begin=end-15*H,by=new Map();
 for(const r of rows){
  if(!r||!Number.isSafeInteger(r.availableAt))return denied("INVALID_AVAILABILITY");
  if(r.availableAt>cutoff)continue;
  if(!clock(r.t)||r.availableAt<r.t+2*H)return denied("INVALID_CLOCK");
  if(r.t<begin||r.t>=end)continue;
  if(!validBar(r)||by.has(r.t))return denied("INVALID_OR_DUPLICATE_BAR");
  by.set(r.t,r);
 }
 const bars=[];for(let t=begin;t<end;t+=H){if(!by.has(t))return denied("HISTORY_GAP");bars.push(by.get(t));}
 const tr=bars.slice(1).map((b,i)=>Math.max(b.h-b.l,Math.abs(b.h-bars[i].c),Math.abs(b.l-bars[i].c)));
 const atr=tr.reduce((s,v)=>s+v,0)/14;
 if(!pos(atr)||!pos(2.5*atr))return denied("ATR_UNAVAILABLE");
 return {...denied("CAUSAL_RESEARCH_ATR"),state:"RESEARCH",atr,close:bars.at(-1).c,latestBarEnd:end};
}
export function ratchetStop({side,stop,referenceOpen,rows,cutoff}={}){
 const unchanged=reason=>({...denied(reason),state:"UNCHANGED",stop:pos(stop)?stop:null});
 if(!["LONG","SHORT"].includes(side)||!pos(stop)||!pos(referenceOpen))return unchanged("INVALID_POSITION");
 if(side==="LONG"?referenceOpen<=stop:referenceOpen>=stop)return unchanged("OLD_STOP_CROSSED");
 const a=causalAtr(rows,cutoff);if(a.state!=="RESEARCH")return unchanged(a.reason);
 const candidate=a.close+(side==="LONG"?-1:1)*2.5*a.atr;
 if(!pos(candidate)||(side==="LONG"?candidate>=referenceOpen:candidate<=referenceOpen))return unchanged("PROPOSAL_CROSSES_REFERENCE");
 const next=side==="LONG"?Math.max(stop,candidate):Math.min(stop,candidate);
 return {...unchanged(next===stop?"NO_TIGHTENING":"RESEARCH_RATCHET"),state:next===stop?"UNCHANGED":"RATCHET",stop:next};
}
export function compareStops(rows,cutoff,side){
 if(!Array.isArray(rows)||!clock(cutoff)||!["LONG","SHORT"].includes(side))return denied("INVALID_INPUT");
 const a=causalAtr(rows,cutoff);if(a.state!=="RESEARCH")return denied(a.reason);
 const by=new Map();for(const r of rows){if(!validBar(r)||by.has(r.t))return denied("INVALID_OUTCOME_SERIES");by.set(r.t,r);}
 const entry=by.get(cutoff)?.o;if(!pos(entry))return denied("ENTRY_REFERENCE_MISSING");
 const initialStop=entry+(side==="LONG"?-1:1)*2.5*a.atr;
 if(!pos(initialStop)||(side==="LONG"?initialStop>=entry:initialStop<=entry))return denied("INVALID_INITIAL_STOP");
 function arm(dynamic){
  let stop=initialStop,ratchets=0,trace=[];
  for(let i=0;i<12;i++){
   const at=cutoff+i*H,b=by.get(at);
   if(!b)return {state:i===0?"UNKNOWN":rows.some(r=>r.t>at)?"UNKNOWN":"CENSORED",reason:"OUTCOME_PATH_MISSING",stop,ratchets,trace};
   if(dynamic){const next=ratchetStop({side,stop,referenceOpen:b.o,rows,cutoff:at});if(next.state==="RATCHET"){stop=next.stop;ratchets++;}}
   const exit=researchStopExit(side,stop,{open:b.o,high:b.h,low:b.l,close:b.c},3);
   trace.push({at,stop,exit:exit.status,reason:exit.reason});
   if(exit.status==="EXIT_PROXY")return {state:"EXIT_PROXY",reason:exit.reason,stop,ratchets,at,modeledPrice:exit.modeledPrice,trace};
   if(exit.status!=="HOLD")return {state:"UNKNOWN",reason:exit.reason,stop,ratchets,trace};
  }
  return {state:"OPEN_AT_HORIZON",reason:"NO_STOP_TOUCH",stop,ratchets,trace};
 }
 return {...denied("HYPOTHETICAL_NOT_EXECUTION"),state:"RESEARCH",cutoff,side,entry,initialStop,fixed:arm(false),dynamic:arm(true),liquidity:"UNKNOWN",actualFill:false};
}
