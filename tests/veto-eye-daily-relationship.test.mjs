import test from "node:test";
import assert from "node:assert/strict";
import {compareEyeDaily,readEyeDailySeries,fetchEyeDailySeries} from "../src/domain/eye-daily-relationship.ts";
const now=Date.parse("2026-11-24T18:00:00Z");
const at=new Date(now).toISOString();
function rows(sign=1){let price=100;return Array.from({length:45},(_,i)=>{price*=Math.exp(sign*((i%5)-2)/100);return {date:new Date(Date.parse("2026-10-10T00:00:00Z")+i*86400000).toISOString().slice(0,10),close:price};});}
const series=(symbol,points)=>({symbol,points,source:"test",sourceUrl:"https://example.com"});
test("identical intervals, positive and inverse correlations, normalized prices",()=>{
  const a=series("WTI",rows()),b=series("BRENT",rows());
  const x=compareEyeDaily(a,b,40,now);assert.equal(x.status,"MEASURED");assert.equal(x.samples,40);assert.ok(Math.abs(x.correlation-1)<1e-10);assert.equal(x.chart[0].left,100);assert.equal(x.chart[0].right,100);
  const y=compareEyeDaily(a,series("BRENT",rows(-1)),20,now);assert.ok(Math.abs(y.correlation+1)<1e-10);
});
test("no imputation; only matching dates and common interval endpoints",()=>{
  const p=rows(),q=p.filter((_,i)=>i%3!==0);
  const x=compareEyeDaily(series("EURUSD",p),series("USDJPY",q),20,now);
  assert.equal(x.status,"MEASURED");assert.equal(x.chart.length,21);assert.ok(x.chart.every(r=>q.some(p=>p.date===r.date)));
  assert.equal(compareEyeDaily(series("EURUSD",p),series("USDJPY",q),40,now).status,"INSUFFICIENT");
});
test("constant, duplicate, stale and negative price guards",()=>{
  const p=rows(),q=p.map(r=>({...r,close:100}));
  assert.equal(compareEyeDaily(series("WTI",p),series("BRENT",q),20,now).status,"ZERO_VARIANCE");
  assert.equal(compareEyeDaily(series("WTI",p),series("BRENT",[...p,p.at(-1)]),20,now).status,"INSUFFICIENT");
  assert.equal(compareEyeDaily(series("WTI",p),series("BRENT",p.slice(0,25)),20,now).status,"INSUFFICIENT");
  assert.equal(compareEyeDaily(series("WTI",p),series("BRENT",p.map((r,i)=>i===1?{...r,close:-1}:r)),20,now).status,"INSUFFICIENT");
});
test("energy history must match actual source receipt",()=>{
  const p=rows(),last=p.at(-1);
  const base={id:"ENERGY_SPOT",status:"OBSERVED",source:"EIA via FRED",sourceUrl:"https://fred.stlouisfed.org/series/DCOILWTICO",period:last.date,retrievedAt:at,value:last.close,unit:"USD/barrel",detail:"WTI"};
  const raw={ok:true,symbol:"WTI",receipts:[base,{id:"ENERGY_RETURN20"},{id:"ENERGY_RANGE20"}],history:p};
  assert.equal(readEyeDailySeries("WTI",raw,now).points.length,45);
  assert.equal(readEyeDailySeries("WTI",{...raw,history:p.slice(0,-1)},now),null);
  assert.equal(readEyeDailySeries("BRENT",raw,now),null);
});
test("fixed source URLs and unavailable response",async()=>{
  let path;
  const x=await fetchEyeDailySeries("EURUSD",new AbortController().signal,async p=>{path=p;return new Response("",{status:503});},()=>now);
  assert.equal(x,null);assert.equal(path,"/api/charts-multi-asset?symbol=EURUSD&interval=1day");
});

test("Rolling fixed windows have distinct endpoints and previous returns do not overlap",()=>{
  const a=series("WTI",rows()),b=series("BRENT",rows());
  const d=compareEyeDaily(a,b,20,now).diagnostics;
  assert.equal(d.current.samples,20);
  assert.equal(d.previous.samples,20);
  assert.equal(d.previous.to,d.current.from);
  assert.equal(d.rolling.length,25);
  assert.equal(d.rolling.at(-1).to,d.current.to);
  assert.ok(d.rolling.every(w=>w.samples===20&&w.correlation>0.99999));
  assert.ok(Math.abs(d.correlationChange)<1e-10);
  assert.equal(d.leadLag,"NOT_MEASURED_ASYNCHRONOUS_FIXINGS");
  assert.equal(d.current.multiDayIntervals,0);
});
test("Insufficient disjoint history and zero variance do not invent changes",()=>{
  const p=rows().slice(-25);
  const flat=p.map(r=>({...r,close:100}));
  const d=compareEyeDaily(series("WTI",p),series("BRENT",flat),20,now).diagnostics;
  assert.equal(d.previous,null);
  assert.equal(d.correlationChange,null);
  assert.equal(d.current.correlation,null);
  assert.equal(d.current.rightVolatilityPct,0);
  assert.equal(d.changeState,"NOT_MEASURED");
});
test("Mixed calendar durations are disclosed and opposite period returns remain descriptive",()=>{
  const a=rows().filter((_,i)=>i%3!==0),b=rows(-1).filter((_,i)=>i%3!==0);
  const d=compareEyeDaily(series("WTI",a),series("BRENT",b),20,now).diagnostics;
  assert.ok(d.current.multiDayIntervals>0);
  assert.ok(d.current.correlation<-.999);
  assert.equal(d.method,"MATCHED_DATE_INTERVALS_NOT_SYNCHRONOUS");
});
