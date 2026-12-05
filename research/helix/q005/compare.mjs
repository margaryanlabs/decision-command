// HELIX Q-005 research only: no runtime or execution authority.
import {sizeResearchPosition,researchStopExit} from "../q004c/risk-exit.mjs";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export function features(bars,i){
 const a=bars.slice(i-60,i+1);if(a.length!==61)return null;
 const c=a.map(b=>b.close),p=c.at(-1),mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
 const sma20=mean(c.slice(-20)),sma60=mean(c.slice(-60)),prior=c.slice(-21,-1),m=mean(prior),sd=Math.sqrt(mean(prior.map(x=>(x-m)**2)));
 const path=c.slice(-20).reduce((s,x,j)=>s+Math.abs(x-c[c.length-21+j]),0),eff=path?Math.abs(p-c.at(-21))/path:0;
 const rr=c.slice(-20).map((x,j)=>Math.log(x/c[c.length-21+j])),mu=mean(rr),rv=Math.sqrt(rr.reduce((s,x)=>s+(x-mu)**2,0)/19)*Math.sqrt(6*365);
 const atr=mean(a.slice(-14).map((b,j)=>Math.max(b.high-b.low,Math.abs(b.high-a[a.length-15+j].close),Math.abs(b.low-a[a.length-15+j].close))));
 const trend=p>sma20&&sma20>sma60?1:p<sma20&&sma20<sma60?-1:0;
 const raw=trend!==0&&eff>=.25?(trend===1?"UP":"DOWN"):eff<.2?"RANGE":"TRANSITION";
 const momentum=p/c.at(-21)-1,breakout=p>Math.max(...prior)?1:p<Math.min(...prior)?-1:0;
 const reversion=Math.abs(sma20/sma60-1)<=.10&&sd>0?(p<m-1.5*sd?1:p>m+1.5*sd?-1:0):0;
 if(![atr,rv,eff].every(Number.isFinite)||atr<=0)return null;
 return {raw,highVol:rv>1.2,atr,signals:{trend,momentum:Math.abs(momentum)>=.02?Math.sign(momentum):0,breakout,reversion}};
}
export function transition(s,label){if(!label)return {stable:"UNKNOWN",pending:null,count:0};if(s.stable===label)return {stable:label,pending:null,count:0};const count=s.pending===label?s.count+1:1;return count>=3?{stable:label,pending:null,count:0}:{stable:s.stable,pending:label,count};}
export function select(q,stable,method){
 const out=(signal,reason)=>({signal,reason,liveAuthorized:false,paperAuthorized:false});
 if(method==="cash")return out(0,"CASH_BASELINE");
 if(!q)return out(0,"WARMUP_OR_UNKNOWN");
 const s=q.signals;
 if(Object.hasOwn(s,method))return out(s[method],s[method]?"FIXED_SIGNAL":"NO_SIGNAL");
 if(method==="ensemble"){const v=Object.values(s),up=v.filter(x=>x===1).length,dn=v.filter(x=>x===-1).length;return out(up>=2&&dn===0?1:dn>=2&&up===0?-1:0,"ENSEMBLE_VOTE");}
 if(method!=="orchestrator")return out(0,"INVALID_METHOD");
 if(q.highVol)return out(0,"HIGH_VOL_VETO");
 if(q.raw!==stable||!["UP","DOWN","RANGE"].includes(stable))return out(0,"UNSTABLE_REGIME");
 if(stable==="RANGE")return out(s.reversion,s.reversion?"RANGE_REVERSION":"NO_RANGE_SIGNAL");
 const d=stable==="UP"?1:-1;
 return s.trend===d&&(s.momentum===d||s.breakout===d)?out(d,"TREND_CONFIRMED"):out(0,"NO_TREND_CONFIRMATION");
}
export function normalize(captures,symbol){
 const h4=14400000,start=Date.UTC(2025,0,1),end=Date.UTC(2026,0,1);
 if(!Array.isArray(captures)||captures.length!==4||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol))throw Error("Invalid capture");
 const kl=[],funding=[];
 captures.forEach((p,i)=>{let a=Date.UTC(2025,i*3,1),b=Date.UTC(2025,(i+1)*3,1);if(p.symbol!==symbol||p.quarter!==i+1||p.market!=="USD_M_PERPETUAL"||p.venue!=="BINANCE"||p.klines.request.symbol!==symbol||p.klines.request.interval!=="4h"||p.klines.request.startTime!==a||p.klines.request.endTime!==b-1||p.funding.request.symbol!==symbol||p.funding.request.startTime!==a||p.funding.request.endTime!==b-1||p.klines.rows.length!==(b-a)/h4||!p.funding.rows.length||p.funding.rows.length>=1000)throw Error("Capture identity");kl.push(...p.klines.rows);funding.push(...p.funding.rows);});
 const bars=kl.map((x,i)=>{if(x[0]!==start+i*h4||x[6]!==x[0]+h4-1||x.slice(1,6).some(v=>typeof v!=="string"||!v.trim()))throw Error("Invalid candle");const [open,high,low,close,volume]=x.slice(1,6).map(Number);if(![open,high,low,close,volume].every(Number.isFinite)||Math.min(open,high,low,close)<=0||volume<0||high<Math.max(open,close,low)||low>Math.min(open,close))throw Error("OHLC");return {t:x[0],open,high,low,close,volume};});
 if(bars.length!==2190)throw Error("Incomplete bars");
 const events=funding.map((x,i)=>{if(x.symbol!==symbol||!Number.isSafeInteger(x.fundingTime)||x.fundingTime<start||x.fundingTime>=end||(i&&x.fundingTime<=funding[i-1].fundingTime)||[x.fundingRate,x.markPrice].some(v=>typeof v!=="string"||!v.trim()))throw Error("Invalid funding chronology");const rate=Number(x.fundingRate),mark=Number(x.markPrice);if(!Number.isFinite(rate)||Math.abs(rate)>.05||!Number.isFinite(mark)||mark<=0)throw Error("Invalid funding");return {t:x.fundingTime,rate,mark};});
 if(!events.length)throw Error("Missing funding");
 // This specific historical capture is admitted for diagnosis only if the observed 8h cadence is complete within tolerance.
 if(events.length!==1095||events.some((e,i)=>Math.abs(e.t-(start+i*28800000))>60000))throw Error("Unresolved funding cadence");
 return {bars,events};
}
export function simulate(bars,events,method,bps){
 const h4=14400000;let cash=10000,pos=null,peak=10000,dd=0,friction=0,funding=0,regime={stable:"UNKNOWN",pending:null,count:0},trades=[],reasons={},exitReasons={},curve=[],fp=0,exposure=0;
 const add=(o,k)=>o[k]=(o[k]??0)+1;
 const fee=price=>price*pos.qty*bps/10000;
 function settle(e,uncertain){if(!pos||e.t<=pos.entryTime)return;let delta=-pos.side*pos.qty*e.mark*e.rate;if(uncertain&&delta>0)delta=0;cash+=delta;funding+=delta;pos.funding+=delta;}
 function close(price,reason,t){const cost=fee(price),gross=pos.side*pos.qty*(price-pos.entry);cash+=gross-cost;friction+=cost;trades.push({side:pos.side,entryTime:pos.entryTime,exitTime:t,entry:pos.entry,exit:price,qty:pos.qty,net:gross-pos.entryFee-cost+pos.funding,funding:pos.funding,reason});add(exitReasons,reason);pos=null;}
 const eq=price=>cash+(pos?pos.side*pos.qty*(price-pos.entry)-fee(price):0);
 for(let i=0;i<bars.length;i++){
 const b=bars[i],end=b.t+h4-1, q=i>=61?features(bars,i-1):null;regime=transition(regime,q?.raw);const d=select(q,regime.stable,method);add(reasons,d.reason);
 while(fp<events.length&&events[fp].t<=b.t){settle(events[fp],false);fp++;}
 let exited=false;
 if(pos){
 const gap=pos.side===1?b.open<=pos.stop:b.open>=pos.stop;
 if(gap){close(b.open,"GAP_STOP",b.t);exited=true;}
 else if(i-pos.entryIndex>=18||d.signal===-pos.side){close(b.open,i-pos.entryIndex>=18?"TIME_EXIT":"OPPOSITE_SIGNAL",b.t);exited=true;}
 }
 if(!pos&&!exited&&d.signal&&q&&cash>0){
 const side=d.signal===1?"LONG":"SHORT",stop=b.open-d.signal*2.5*q.atr;
 const plan=sizeResearchPosition({side,equity:cash,availableRisk:cash*.0025,availableGross:cash*.25,entry:b.open,stop,frictionBps:bps,fundingStressBps:10,riskFraction:.0025,grossFraction:.25,quantityStep:.001,minimumNotional:20});
 if(plan.status==="RESEARCH_CANDIDATE"){const entryFee=plan.quantity*b.open*bps/10000;cash-=entryFee;friction+=entryFee;pos={side:d.signal,qty:plan.quantity,entry:b.open,stop,entryTime:b.t,entryIndex:i,entryFee,funding:0};}else add(reasons,plan.reason);
 }
 if(pos)exposure++;
 const stopResult=pos?researchStopExit(pos.side===1?"LONG":"SHORT",pos.stop,b,0):null;
 const stopHit=stopResult?.status==="EXIT_PROXY";
 while(fp<events.length&&events[fp].t<=end){settle(events[fp],stopHit);fp++;}
 if(stopHit)close(stopResult.modeledPrice,"STOP_TOUCH",end);
 if(i===bars.length-1&&pos)close(b.close,"WINDOW_END",end);
 const equity=eq(b.close);if(!Number.isFinite(equity))throw Error("Nonfinite equity");peak=Math.max(peak,equity);dd=Math.max(dd,1-equity/peak);curve.push(equity);
 }
 const wins=trades.filter(t=>t.net>0),loss=trades.filter(t=>t.net<0),sum=a=>a.reduce((s,x)=>s+x.net,0),round=x=>Number(x.toFixed(6));const ret=curve.map((x,i)=>x/(i?curve[i-1]:10000)-1),mu=ret.reduce((s,x)=>s+x,0)/ret.length,sd=Math.sqrt(ret.reduce((s,x)=>s+(x-mu)**2,0)/Math.max(1,ret.length-1));
 return {netReturnPct:round((cash/10000-1)*100),maxCloseDrawdownPct:round(dd*100),sharpeH4Proxy:sd>0?round(mu/sd*Math.sqrt(6*365)):null,tradeCount:trades.length,winRatePct:trades.length?round(wins.length/trades.length*100):null,profitFactor:loss.length?round(sum(wins)/-sum(loss)):null,expectancyUsd:trades.length?round(sum(trades)/trades.length):null,frictionUsd:round(friction),fundingNetUsd:round(funding),exposureBars:exposure,reasons,exitReasons,trades,curve,liveAuthorized:false,paperAuthorized:false};
}
export function runComparison(captures,symbol){
 const {bars,events}=normalize(captures,symbol),bounds=[Date.UTC(2025,0,1),Date.UTC(2025,6,1),Date.UTC(2025,9,1),Date.UTC(2026,0,1)],methods=["cash","trend","momentum","breakout","reversion","ensemble","orchestrator"];
 return {symbol,classification:"HISTORICAL_DIAGNOSTIC_NOT_VALIDATED",windows:bounds.slice(0,-1).map((s,i)=>({name:["research","validation","finalDiagnostic"][i],start:s,endExclusive:bounds[i+1],costScenarios:[10,25].map(bps=>({bpsPerSide:bps,rules:Object.fromEntries(methods.map(m=>[m,simulate(bars.filter(b=>b.t>=s&&b.t<bounds[i+1]),events.filter(e=>e.t>=s&&e.t<bounds[i+1]),m,bps)]))}))}))};
}
export function verifyCapture(c){const hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");if(hash(c.klines.rows)!==c.klines.sha256||hash(c.funding.rows)!==c.funding.sha256)throw Error("Capture integrity");return c;}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){const root=process.argv[2]??"research/helix/q004b/data";console.log(JSON.stringify(["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>runComparison([1,2,3,4].map(q=>verifyCapture(JSON.parse(readFileSync(root+"/"+symbol+"-usdm-4h-2025-Q"+q+".json","utf8")))),symbol)),null,2));}
