// Q009A: preserve raw captures; recovered ETH H1 funding has separate provenance.
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
export function normalize2024(pages,symbol,recovered){
 const start=Date.UTC(2024,0,1),end=Date.UTC(2025,0,1),h4=14400000;
 if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Array.isArray(pages)||pages.length!==2)throw Error("Invalid source");
 let bars=[],events=[];
 pages.forEach((p,i)=>{
 const s=Date.UTC(2024,i*6,1),e=Date.UTC(2024,(i+1)*6,1),kr=p.klines.request,fr=p.funding.request;
 if(p.symbol!==symbol||p.year!==2024||p.half!==i+1||p.market!=="USD_M_PERPETUAL"||p.venue!=="BINANCE"||kr.symbol!==symbol||kr.interval!=="4h"||kr.startTime!==s||kr.endTime!==e-1||fr.symbol!==symbol||fr.startTime!==s||fr.endTime!==e-1||p.klines.rows.length!==(e-s)/h4)throw Error("Invalid provenance");
 let rows=p.funding.rows;
 if(symbol==="ETHUSDT"&&i===0){if(!recovered||recovered.symbol!==symbol||recovered.year!==2024||recovered.half!==1||recovered.venue!=="BINANCE"||recovered.market!=="USD_M_PERPETUAL"||recovered.sha256!==p.funding.sha256||recovered.request.symbol!==symbol||recovered.request.startTime!==s||recovered.request.endTime!==e-1)throw Error("Invalid recovered source");rows=recovered.rows;}
 p.klines.rows.forEach((r,j)=>{if(!Array.isArray(r)||r.length!==12||r[0]!==s+j*h4||r[6]!==r[0]+h4-1||r.slice(1,6).some(x=>typeof x!=="string"||!x.trim()))throw Error("Invalid bar");const [open,high,low,close,volume]=r.slice(1,6).map(Number);if(![open,high,low,close,volume].every(Number.isFinite)||Math.min(open,high,low,close)<=0||volume<0||high<Math.max(open,close,low)||low>Math.min(open,close))throw Error("Invalid OHLCV");bars.push({t:r[0],open,high,low,close,volume});});
 if(!Array.isArray(rows)||rows.length!==((e-s)/28800000))throw Error("Funding count");
 rows.forEach((r,j)=>{if(r.symbol!==symbol||!Number.isSafeInteger(r.fundingTime)||r.fundingTime<s||r.fundingTime>=e||(j&&r.fundingTime<=rows[j-1].fundingTime)||Math.abs(r.fundingTime-(s+j*28800000))>60000||[r.fundingRate,r.markPrice].some(x=>typeof x!=="string"||!x.trim()))throw Error("Funding missing or irregular");const rate=Number(r.fundingRate),mark=Number(r.markPrice);if(!Number.isFinite(rate)||Math.abs(rate)>.05||!Number.isFinite(mark)||mark<=0)throw Error("Funding value");events.push({t:r.fundingTime,rate,mark});});
 });
 if(bars.length!==2196||events.length!==1098||bars.some((b,i)=>b.t!==start+i*h4)||events.some((x,i)=>i&&x.t<=events[i-1].t))throw Error("Incomplete year");
 return {symbol,bars,events,classification:"ADDITIONAL_PUBLIC_HISTORY"};
}
export function load2024(symbol,root="research/helix/q006b"){
 const read=p=>JSON.parse(readFileSync(p,"utf8")),hash=x=>createHash("sha256").update(JSON.stringify(x),"utf8").digest("hex");
 const pages=[1,2].map(h=>read(root+"/data/"+symbol+"-usdm-4h-2024-H"+h+".json"));
 const recovered=symbol==="ETHUSDT"?read(root+"/recovery/ETHUSDT-funding-2024-H1.json"):null;
 for(let i=0;i<pages.length;i++){const p=pages[i];if(hash(p.klines.rows)!==p.klines.sha256)throw Error("Kline hash");const r=i===0&&recovered?recovered.rows:p.funding.rows;if(hash(r)!==p.funding.sha256)throw Error("Funding hash");}
 return normalize2024(pages,symbol,recovered);
}
