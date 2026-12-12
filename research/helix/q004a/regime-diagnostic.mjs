// HELIX Q-004A research only. No execution authority; do not wire into runtime.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
export function regimeAt(rows,asOf){
 const day=86400000,unknown=(reason)=>({direction:"UNKNOWN",volatility:"UNKNOWN",volatilityChange:"UNKNOWN",liquidity:"UNKNOWN",baseline:"UNKNOWN",confidence:null,reason,action:"NO_TRADE",liveAuthorized:false});
 if(!Array.isArray(rows)||rows.length<61||!Number.isSafeInteger(asOf))return unknown("INSUFFICIENT_OR_INVALID_HISTORY");
 const a=rows.slice(-61);
 for(let i=0;i<a.length;i++){const x=a[i];if(!x||!Number.isSafeInteger(x.t)||x.t%day!==0||x.t+day>asOf||!Number.isFinite(x.c)||x.c<=0||(i&&x.t!==a[i-1].t+day))return unknown("INVALID_OR_FUTURE_BAR");}
 if(a.at(-1).t+day!==asOf)return unknown("STALE_OR_MISALIGNED_BAR");
 const c=a.map(x=>x.c),mean=x=>x.reduce((s,v)=>s+v,0)/x.length;
 const returns=c.slice(1).map((p,i)=>Math.log(p)-Math.log(c[i]));
 const rv=x=>{const m=mean(x);return Math.sqrt(x.reduce((s,v)=>s+(v-m)**2,0)/(x.length-1))*Math.sqrt(365)};
 const rv20=rv(returns.slice(-20)),rv60=rv(returns),sma20=mean(c.slice(-20)),sma60=mean(c.slice(-60)),p=c.at(-1),tail=c.slice(-21);
 const path=tail.slice(1).reduce((s,v,i)=>s+Math.abs(v-tail[i]),0),eff=path===0?0:Math.abs(p-tail[0])/path;
 if(![rv20,rv60,sma20,sma60,eff].every(Number.isFinite))return unknown("NONFINITE_FEATURE");
 const direction=p>sma20&&sma20>sma60&&eff>=0.25?"UP":p<sma20&&sma20<sma60&&eff>=0.25?"DOWN":eff<0.20?"RANGE":"TRANSITION";
 const volatility=rv20<0.40?"LOW":rv20>0.90?"HIGH":"NORMAL";
 const volatilityChange=rv20>1.5*rv60?"EXPANSION":rv20<0.67*rv60?"COMPRESSION":"STABLE";
 return {direction,volatility,volatilityChange,liquidity:"UNKNOWN",baseline:p>sma60?"UP":p<sma60?"DOWN":"FLAT",confidence:null,reason:"RESEARCH_FEATURES_ONLY",features:{rv20,rv60,sma20,sma60,efficiency:eff},action:"NO_TRADE",liveAuthorized:false};
}
export function regimeTransition(state,label){
 const valid=["UP","DOWN","RANGE","TRANSITION"];
 if(!valid.includes(label))return {stable:"UNKNOWN",pending:null,count:0};
 const old=state??{stable:"UNKNOWN",pending:null,count:0};
 if(old.stable===label)return {stable:label,pending:null,count:0};
 const count=old.pending===label?old.count+1:1;
 return count>=3?{stable:label,pending:null,count:0}:{stable:old.stable,pending:label,count};
}
export function describeCapture(capture){
 const day=86400000,start=Date.UTC(2022,0,1),end=Date.UTC(2026,0,1);
 if(capture?.venue!=="BINANCE"||capture.market!=="SPOT"||capture.interval!=="1d"||!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(capture.symbol)||!Array.isArray(capture.pages)||capture.pages.length!==4)throw Error("Invalid capture identity");
 const rows=capture.pages.flatMap((p,i)=>{const y=2022+i,s=Date.UTC(y,0,1),e=Date.UTC(y+1,0,1);if(p.year!==y||p.request?.symbol!==capture.symbol||p.request?.interval!=="1d"||p.request?.startTime!==s||p.request?.endTime!==e-1||p.request?.timeZone!=="0"||!Array.isArray(p.rows)||p.rows.length!==(e-s)/day||p.rowCount!==p.rows.length)throw Error("Invalid page provenance");return p.rows;});
 if(rows.length!==(end-start)/day||capture.rowCount!==rows.length)throw Error("Incomplete capture");
 const bars=rows.map((r,i)=>{if(!Array.isArray(r)||r.length!==12||r[0]!==start+i*day||r[6]!==r[0]+day-1||[1,2,3,4,5,7,9,10].some(k=>typeof r[k]!=="string"||!r[k].trim()||!Number.isFinite(Number(r[k]))))throw Error("Invalid row schema or chronology");const [o,h,l,c,v]=r.slice(1,6).map(Number);if(Math.min(o,h,l,c)<=0||v<0||l>Math.min(o,c)||h<Math.max(o,c,l)||[7,9,10].some(k=>Number(r[k])<0)||!Number.isSafeInteger(r[8])||r[8]<0)throw Error("Invalid OHLCV");return {t:r[0],c};});
 let state=null,priorRaw="UNKNOWN",priorStable="UNKNOWN",priorBase="UNKNOWN";const years={};
 const add=(o,k)=>{o[k]=(o[k]??0)+1};
 for(let i=0;i<bars.length;i++){
 const year=String(new Date(bars[i].t).getUTCFullYear()),y=years[year]??={rows:0,direction:{},stable:{},volatility:{},volatilityChange:{},liquidity:{},baseline:{},rawTransitions:0,stableTransitions:0,baselineTransitions:0};
 const q=regimeAt(bars.slice(Math.max(0,i-60),i+1),bars[i].t+day);state=regimeTransition(state,q.direction);
 y.rows++;add(y.direction,q.direction);add(y.stable,state.stable);add(y.volatility,q.volatility);add(y.volatilityChange,q.volatilityChange);add(y.liquidity,q.liquidity);add(y.baseline,q.baseline);
 if(priorRaw!=="UNKNOWN"&&q.direction!=="UNKNOWN"&&priorRaw!==q.direction)y.rawTransitions++;
 if(priorStable!=="UNKNOWN"&&state.stable!=="UNKNOWN"&&priorStable!==state.stable)y.stableTransitions++;
 if(priorBase!=="UNKNOWN"&&q.baseline!=="UNKNOWN"&&priorBase!==q.baseline)y.baselineTransitions++;
 priorRaw=q.direction;priorStable=state.stable;priorBase=q.baseline;
 }
 return {symbol:capture.symbol,rows:bars.length,classification:"DESCRIPTIVE_RESEARCH_ONLY",years,liveAuthorized:false};
}
export function verifyCaptureHashes(capture){const hash=rows=>createHash("sha256").update(JSON.stringify(rows),"utf8").digest("hex");if(!Array.isArray(capture?.pages)||capture.pages.some(p=>hash(p.rows)!==p.sha256)||hash(capture.pages.flatMap(p=>p.rows))!==capture.sha256)throw Error("Capture hash mismatch");return true;}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){const paths=process.argv.slice(2);if(!paths.length)throw Error("Pass capture JSON paths");console.log(JSON.stringify(paths.map(path=>{const capture=JSON.parse(readFileSync(path,"utf8"));verifyCaptureHashes(capture);return describeCapture(capture)}),null,2));}
