// Q044C hourly research adaptation of Q004A and HELIX breakout concept.
export const H=3600000;
export const SCOPE="BINANCE_USDM:BTCUSDT";
const stamp=x=>Number.isSafeInteger(x)&&x>=1e12&&x<=4102444800000;
const pos=x=>typeof x==="number"&&Number.isFinite(x)&&x>0;
const mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
const denied=reason=>({direction:"UNKNOWN",structural:"UNKNOWN",baseline:"UNKNOWN",liquidity:"UNKNOWN",probability:null,reason,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false});
export function earlyRegime(rows,cutoff){
 if(!stamp(cutoff)||cutoff%H!==0||!Array.isArray(rows)||rows.length>10000)return denied("INVALID_INPUT");
 const end=cutoff-H,begin=end-61*H,by=new Map();
 for(const r of rows){
  if(!r||!stamp(r.availableAt))return denied("INVALID_AVAILABILITY");
  if(r.availableAt>cutoff)continue;
  if(!stamp(r.t)||r.t%H!==0||r.availableAt<r.t+H)return denied("INVALID_CLOCK");
  if(r.t<begin||r.t>=end)continue;
  if(r.scope!==SCOPE||by.has(r.t)||![r.o,r.h,r.l,r.c].every(pos)||r.h<Math.max(r.o,r.c,r.l)||r.l>Math.min(r.o,r.c))return denied("INVALID_BAR");
  by.set(r.t,r);
 }
 const bars=[];
 for(let t=begin;t<end;t+=H){if(!by.has(t))return denied("GAP_OR_UNAVAILABLE");bars.push(by.get(t));}
 const c=bars.map(r=>r.c),p=c.at(-1),s20=mean(c.slice(-20)),s60=mean(c.slice(-60)),tail=c.slice(-21);
 const path=tail.slice(1).reduce((s,v,i)=>s+Math.abs(v-tail[i]),0);
 const eff=path===0?0:Math.abs(p-tail[0])/path;
 if(![s20,s60,path,eff].every(Number.isFinite))return denied("NONFINITE_FEATURE");
 const direction=p<s20&&s20<s60&&eff>=.25?"DOWN":p>s20&&s20>s60&&eff>=.25?"UP":eff<.20?"RANGE":"TRANSITION";
 const prior=bars.slice(-21,-1);
 const structural=p<Math.min(...prior.map(r=>r.l))?"BREAK_DOWN":p>Math.max(...prior.map(r=>r.h))?"BREAK_UP":"NO_BREAK";
 return {...denied("RESEARCH_FEATURES_ONLY"),direction,structural,baseline:p<s60?"DOWN":p>s60?"UP":"FLAT",cutoff,latestBarEnd:end,features:{close:p,sma20:s20,sma60:s60,efficiency:eff}};
}
export function advanceRegime(previous,raw,cutoff){
 const labels=["UP","DOWN","RANGE","TRANSITION"];
 const reset={cutoff,stable:"UNKNOWN",pending:null,count:0,alphaAuthorized:false,paperAuthorized:false,liveAuthorized:false};
 if(!stamp(cutoff)||cutoff%H!==0||raw?.cutoff!==cutoff||!labels.includes(raw.direction))return reset;
 const old=previous&&previous.cutoff===cutoff-H&&["UNKNOWN",...labels].includes(previous.stable)&&Number.isInteger(previous.count)&&previous.count>=0&&previous.count<=2&&((previous.count===0&&previous.pending===null)||(previous.count>0&&labels.includes(previous.pending)&&previous.pending!==previous.stable))?previous:reset;
 const label=raw.direction;
 if(old.stable===label)return {...reset,stable:label};
 const count=old.pending===label?old.count+1:1;
 return count>=3?{...reset,stable:label}:{...reset,stable:old.stable,pending:label,count};
}
