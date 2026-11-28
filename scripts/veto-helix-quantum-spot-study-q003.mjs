// HELIX-Q-003: offline spot diagnostic; no runtime or execution authority.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
export function runSpotStudy(symbol,raw){
  const day=86400000,start=Date.parse("2024-01-01T00:00:00Z"),end=Date.parse("2026-01-01T00:00:00Z");
  if(!["BTCUSDT","ETHUSDT","SOLUSDT"].includes(symbol)||!Array.isArray(raw)||raw.length!==(end-start)/day)throw Error("Unexpected instrument or missing candles");
  const bars=raw.map((r,i)=>{
    if(!Array.isArray(r)||r.length<7||r[0]!==start+i*day||r[6]!==r[0]+day-1||r.slice(1,6).some(x=>typeof x!=="string"||!x.trim()))throw Error("Invalid candle chronology or schema");
    const [o,h,l,c,v]=r.slice(1,6).map(Number);
    if(![o,h,l,c,v].every(Number.isFinite)||Math.min(o,h,l,c)<=0||v<0||h<Math.max(o,c,l)||l>Math.min(o,c))throw Error("Invalid OHLCV");
    return {t:r[0],o,h,l,c,v};
  });
  const avg=a=>a.reduce((s,x)=>s+x,0)/a.length;
  const round=x=>Math.round(x*1e6)/1e6;
  const rules=["cash","buyHold","trend50","momentum20","breakout20_10","rangeReversion"];
  const bounds=[start,Date.parse("2025-01-01"),Date.parse("2025-07-01"),end];
  function simulate(lo,hi,id,cost){
    let cash=10000,qty=0,peak=10000,dd=0,paid=0,turnover=0,days=0,entryValue=0;
    const trades=[],curve=[],returns=[];let prev=10000;
    const trade=(price,buy,at)=>{
      if(buy){const budget=cash*0.25;const notional=budget/(1+cost);qty=notional/price;const fee=notional*cost;cash-=budget;paid+=fee;turnover+=notional;entryValue=budget;trades.push({kind:"BUY",at,price});}
      else{const notional=qty*price,fee=notional*cost;cash+=notional-fee;paid+=fee;turnover+=notional;trades.push({kind:"SELL",at,price,netPnlUsd:round(notional-fee-entryValue)});qty=0;}
    };
    for(let i=lo;i<hi;i++){
      // Signals use only completed bars within this window; execution is next open.
      let target=qty>0;
      if(id==="cash")target=false;
      else if(id==="buyHold")target=true;
      else if(i-lo>=50){
        const p=bars[i-1].c,a=bars.slice(i-50,i).map(b=>b.c),prior20=bars.slice(i-21,i-1).map(b=>b.c),prior10=prior20.slice(-10),m=avg(a),m20=avg(prior20),sd=Math.sqrt(avg(prior20.map(x=>(x-m20)**2)));
        const range=Math.abs(p/m-1)<=0.10;
        if(id==="trend50")target=p>m;
        if(id==="momentum20")target=p>bars[i-21].c;
        if(id==="breakout20_10")target=qty>0?p>=Math.min(...prior10):p>Math.max(...prior20);
        if(id==="rangeReversion")target=range&&(qty>0?p<m20:sd>0&&p<m20-1.5*sd);
      }else target=false;
      const b=bars[i];
      if(target&&qty===0)trade(b.o,true,b.t);
      if(!target&&qty>0)trade(b.o,false,b.t);
      if(qty>0)days++;
      // Fixed, known window boundary: liquidate at final close (price proxy).
      if(i===hi-1&&qty>0)trade(b.c,false,b.t+day-1);
      const eq=cash+qty*b.c;peak=Math.max(peak,eq);dd=Math.max(dd,1-eq/peak);returns.push(eq/prev-1);prev=eq;curve.push({t:b.t+day-1,equity:round(eq)});
    }
    const closes=trades.filter(t=>t.kind==="SELL"),wins=closes.filter(t=>t.netPnlUsd>0),losses=closes.filter(t=>t.netPnlUsd<0);
    const sum=a=>a.reduce((s,t)=>s+t.netPnlUsd,0),mu=avg(returns),sd=Math.sqrt(returns.reduce((s,x)=>s+(x-mu)**2,0)/Math.max(1,returns.length-1));
    return {netReturnPct:round((prev/10000-1)*100),maxCloseDrawdownPct:round(dd*100),dailySharpeProxy:sd>0?round(mu/sd*Math.sqrt(365)):null,roundTrips:closes.length,winRatePct:closes.length?round(wins.length/closes.length*100):null,expectancyUsd:closes.length?round(sum(closes)/closes.length):null,profitFactor:losses.length?round(sum(wins)/-sum(losses)):null,costUsd:round(paid),turnoverUsd:round(turnover),exposureDaysPct:round(days/(hi-lo)*100),trades,curve};
  }
  return {symbol,venue:"BINANCE",market:"SPOT",interval:"1d",rows:bars.length,first:bars[0].t,lastClose:bars.at(-1).t+day-1,liveAuthorized:false,classification:"HISTORICAL_DIAGNOSTIC_NOT_VALIDATED",windows:bounds.slice(0,-1).map((b,i)=>({name:["research","validation","finalDiagnostic"][i],start:new Date(b).toISOString(),endExclusive:new Date(bounds[i+1]).toISOString(),costScenarios:[10,25].map(bps=>({bpsPerSide:bps,rules:Object.fromEntries(rules.map(id=>[id,simulate((b-start)/day,(bounds[i+1]-start)/day,id,bps/10000)]))}))}))};
}
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const data=JSON.parse(readFileSync(process.argv[2], "utf8"));
  const results=["BTCUSDT","ETHUSDT","SOLUSDT"].map(symbol=>({...runSpotStudy(symbol,data[symbol]),datasetSha256:createHash("sha256").update(JSON.stringify(data[symbol])).digest("hex")}));
  console.log(JSON.stringify(results,null,2));
}
