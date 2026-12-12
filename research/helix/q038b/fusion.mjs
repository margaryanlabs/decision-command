import {validate as validateProbe} from '../q036h/validate.mjs';
import {validate as validateRatio} from '../q038a/validate.mjs';
// Offline descriptive snapshots; never signals or execution.
function fuse(probe,archive,ratio,validateProbe,validateRatio){
 const H=3600000,D=24*H,T=Date.UTC(2026,10,20),E=T+3*D,A=T-7*D,S=["BTCUSDT","ETHUSDT","SOLUSDT"],ok=(x,m)=>{if(!x)throw Error(m)},num=x=>(typeof x==="number"||typeof x==="string"&&x.trim()!=="")&&Number.isFinite(Number(x)),pos=x=>num(x)&&Number(x)>0;
 validateProbe(probe);validateRatio(ratio);
 ok(archive.startTime===A&&archive.endTime===E-1&&Array.isArray(archive.inputs)&&archive.inputs.length===3&&new Set(archive.inputs.map(x=>x.symbol)).size===3,"ARCHIVE");
 const rows=[];
 for(const symbol of S){
 const a=archive.inputs.find(x=>x.symbol===symbol),o=probe.records.find(x=>x.symbol===symbol&&x.type==="oi").result,b=probe.records.find(x=>x.symbol===symbol&&x.type==="basis").result,l=ratio.records.find(x=>x.symbol===symbol).result.structuredContent.result;
 ok(a&&Array.isArray(a.errors)&&a.errors.length===0&&a.oi.length===240&&a.klines.length===240&&a.funding.length===30,"COVERAGE");
 a.oi.forEach((x,i)=>{ok(x.symbol===symbol&&x.timestamp===A+i*H&&pos(x.sumOpenInterest)&&pos(x.sumOpenInterestValue),"OI");if(i>=168){const y=o[i-168];ok(Number(x.sumOpenInterest)===Number(y.sumOpenInterest)&&Number(x.sumOpenInterestValue)===Number(y.sumOpenInterestValue),"OI_OVERLAP");}});
 a.klines.forEach((x,i)=>ok(Array.isArray(x)&&x.length===12&&x[0]===A+i*H&&x[6]===A+(i+1)*H-1&&[1,2,3,4].every(k=>pos(x[k]))&&Number(x[2])>=Math.max(Number(x[1]),Number(x[3]),Number(x[4]))&&Number(x[3])<=Math.min(Number(x[1]),Number(x[2]),Number(x[4])),"BAR"));
 a.funding.forEach((x,i)=>ok(x.symbol===symbol&&x.rateType==="Regular"&&Number.isSafeInteger(x.fundingTime)&&Math.abs(x.fundingTime-(A+i*8*H))<=60000&&(!i||x.fundingTime>a.funding[i-1].fundingTime)&&num(x.fundingRate)&&pos(x.markPrice),"FUNDING"));
 for(let t=T+6*H;t<E;t+=H){
 const cutoff=t-2*H,i=(cutoff-T)/H,j=(t-A)/H;
 const x=o[i],prev=o[i-4],basis=b[i],accounts=l[i],funding=a.funding.filter(f=>f.fundingTime<cutoff).at(-1);
 ok(x.timestamp===cutoff&&basis.timestamp===cutoff&&accounts.timestamp===cutoff&&prev.timestamp===t-6*H&&a.klines[j-3][6]===cutoff-1&&funding&&funding.fundingTime<cutoff&&cutoff-funding.fundingTime<=8*H+60000,"CAUSAL_GRID");
 const priceBps=(Math.log(Number(a.klines[j-3][4]))-Math.log(Number(a.klines[j-6][1])))*10000,oiBps=(Math.log(Number(x.sumOpenInterest))-Math.log(Number(prev.sumOpenInterest)))*10000,accountImbalance=Number(accounts.longAccount)-Number(accounts.shortAccount),basisBps=Number(basis.basisRate)*10000,fundingBps=Number(funding.fundingRate)*10000;
 ok([priceBps,oiBps,accountImbalance,basisBps,fundingBps].every(Number.isFinite),"FEATURE");
 const priceState=priceBps>0?"UP":priceBps<0?"DOWN":"FLAT",oiState=oiBps>0?"EXPANDING":oiBps<0?"CONTRACTING":"FLAT";
 rows.push({symbol,t,cutoff,priceBps,oiBps,longAccount:Number(accounts.longAccount),accountImbalance,basisBps,fundingBps,lastFundingTime:funding.fundingTime,state:priceState+"/"+oiState,status:"WAIT",executionAuthorized:false});}}
 rows.sort((a,b)=>a.t-b.t||a.symbol.localeCompare(b.symbol));ok(rows.length===198&&new Set(rows.map(x=>x.symbol+"/"+x.t)).size===198,"ROW_COUNT");
 const summaries=S.map(symbol=>{const a=rows.filter(x=>x.symbol===symbol),counts={};for(const x of a)counts[x.state]=(counts[x.state]||0)+1;const ranges=Object.fromEntries(["priceBps","oiBps","longAccount","accountImbalance","basisBps","fundingBps"].map(k=>{const v=a.map(x=>x[k]);return [k,{min:Math.min(...v),max:Math.max(...v),mean:v.reduce((s,x)=>s+x,0)/v.length}]}));return {symbol,n:a.length,counts,ranges};});
 return {classification:"DESCRIPTIVE_STRUCTURAL_FUSION_ONLY",rows,summaries,publicationTimingVerified:false,independentSourceVerified:false,actualLiquidationFlowAvailable:false,notionalPositionConcentrationAvailable:false,holdoutActivated:false,executionAuthorized:false};
}
export function snapshot(probe,archive,ratio){return fuse(probe,archive,ratio,validateProbe,validateRatio);}
