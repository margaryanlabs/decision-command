/**
 * FINANCIAL FRONTIER E2B — Cross-market transport without refitting.
 * TRAIN: Binance USD-M perpetual hourly candles, Apr-Jul 2026.
 * TARGET: Binance SPOT hourly candles, Sept-Oct 2026, same 3 assets and dates.
 *
 * Same exchange / overlapping market forces: this is NOT independent
 * cross-venue replication and NOT a market discovery.
 *
 * Node 22+, no deps or credentials. Supports --offline-dir with filenames
 * BTCUSDT_futures.json / BTCUSDT_spot.json etc containing native API klines.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const SYMS=["BTCUSDT","ETHUSDT","SOLUSDT"];
const HOUR=3600000,END=Date.parse("2026-10-10T00:00:00Z")-1;
const i=process.argv.indexOf("--offline-dir"),OFFLINE=i>=0?process.argv[i+1]:null;
if(i>=0&&!OFFLINE)throw Error("Missing offline path");
if(process.argv.some(x=>x.startsWith("--")&&x!=="--offline-dir"))throw Error("Unknown argument");
const avg=x=>x.reduce((a,b)=>a+b,0)/x.length;
const stdev=x=>{const m=avg(x);return Math.sqrt(avg(x.map(v=>(v-m)**2)))};
const clip=(v,a,b)=>Math.min(b,Math.max(a,v));
const logistic=z=>z>=0?1/(1+Math.exp(-z)):Math.exp(z)/(1+Math.exp(z));

async function getRaw(sym,spot){
  const name=sym+(spot?"_spot":"_futures")+".json";
  if(OFFLINE)return JSON.parse(readFileSync(join(OFFLINE,name),"utf8"));
  const result=[];let to=END;
  for(let page=0;page<(spot?2:3);page++){
    const url=new URL(spot?"https://api.binance.com/api/v3/klines":"https://fapi.binance.com/fapi/v1/klines");
    url.searchParams.set("symbol",sym);url.searchParams.set("interval","1h");
    url.searchParams.set("limit",spot?"1000":"1500");url.searchParams.set("endTime",String(to));
    const res=await fetch(url,{signal:AbortSignal.timeout(25000)});
    if(!res.ok)throw Error(sym+" market endpoint HTTP "+res.status);
    const part=await res.json();
    if(!Array.isArray(part)||part.length<(spot?900:1300))throw Error("Short market page");
    result.unshift(...part);to=Number(part[0][0])-1;
  }
  return result;
}
function prepare(sym,spot,raw){
  if(!Array.isArray(raw))throw Error("Raw bars must be array");
  const seen=new Set;
  const data=raw.filter(r=>{
    if(!Array.isArray(r)||r.length<11)throw Error("Malformed exchange kline");
    const t=Number(r[0]);
    if(!Number.isSafeInteger(t))throw Error("Bad UTC timestamp");
    if(seen.has(t)||Number(r[6])>=END)return false;
    seen.add(t);return true;
  }).sort((a,b)=>Number(a[0])-Number(b[0])).map(r=>({
    t:+r[0],o:+r[1],h:+r[2],l:+r[3],c:+r[4],v:+r[7],buy:+r[10]
  }));
  if(data.length!==(spot?1999:4499))throw Error("Unexpected source window "+sym+" spot="+spot);
  for(let j=0;j<data.length;j++){
    const x=data[j];
    if(![x.o,x.h,x.l,x.c,x.v,x.buy].every(Number.isFinite)||x.o<=0||x.c<=0||
       x.h<x.l||x.v<=0||x.buy<0||x.buy>x.v)throw Error("Invalid market row");
    if(j&&x.t-data[j-1].t!==HOUR)throw Error("Unreconstructed temporal gap");
  }
  const returns=data.map((r,j)=>j?Math.log(r.c/data[j-1].c):0),rows=[];
  for(let j=24;j<data.length-1;j++){
    const x=data[j],rms=Math.sqrt(avg(returns.slice(j-23,j+1).map(v=>v*v)));
    const volume=data.slice(j-24,j).map(v=>Math.log1p(v.v));
    if(!rms)throw Error("Zero sample volatility");
    const flow=clip(2*x.buy/x.v-1,-1,1),shock=clip(Math.abs(returns[j])/rms,0,10);
    rows.push({sym,t:x.t,kind:spot?"spot":"futures",
      y:+(Math.abs(returns[j+1])>1.5*rms),
      x:[shock,clip(Math.log(x.h/x.l)/rms,0,12),clip(rms*1000,0,100),
         clip((Math.log1p(x.v)-avg(volume))/(stdev(volume)+.1),-6,6),
         flow,Math.abs(flow),clip(shock*Math.abs(flow),0,12)]});
  }
  return {rows,range:{first:new Date(data[0].t).toISOString(),last:new Date(data.at(-1).t).toISOString(),bars:data.length}};
}
function fit(data,cols){
  const mu=cols.map(j=>avg(data.map(r=>r.x[j]))),
    sigma=cols.map((j,k)=>Math.max(.0001,stdev(data.map(r=>r.x[j]))));
  const X=data.map(r=>[1,...cols.map((j,k)=>clip((r.x[j]-mu[k])/sigma[k],-6,6))]);
  const weights=Array(cols.length+1).fill(0);
  const frequency=clip(avg(data.map(r=>r.y)),1e-5,1-1e-5);
  weights[0]=Math.log(frequency/(1-frequency));
  for(let step=0;step<550;step++){
    const gradient=weights.map(()=>0);
    for(let a=0;a<data.length;a++){
      const err=logistic(weights.reduce((s,v,k)=>s+v*X[a][k],0))-data[a].y;
      for(let k=0;k<gradient.length;k++)gradient[k]+=err*X[a][k];
    }
    for(let k=0;k<weights.length;k++){
      weights[k]-=.12*(gradient[k]/data.length+(k>0?.02*weights[k]:0));
    }
  }
  return r=>logistic(weights.reduce((s,v,k)=>s+v*(k===0?1:clip((r.x[cols[k-1]]-mu[k-1])/sigma[k-1],-6,6)),0));
}
function auc(rows,p){
  const n1=rows.reduce((a,r)=>a+r.y,0),n0=rows.length-n1;
  if(n1===0||n0===0)return null;
  const sorted=rows.map((r,j)=>[r.y,p[j]]).sort((a,b)=>a[1]-b[1]);
  let rank=0;
  for(let i=0;i<sorted.length;){
    let j=i+1;while(j<sorted.length&&sorted[i][1]===sorted[j][1])j++;
    for(let k=i;k<j;k++)if(sorted[k][0])rank+=(i+1+j)/2;
    i=j;
  }
  return (rank-n1*(n1+1)/2)/(n1*n0);
}
function metric(rows,model){
  const p=rows.map(model);
  return {n:rows.length,events:rows.reduce((s,r)=>s+r.y,0),
    event_rate:avg(rows.map(r=>r.y)),
    brier:avg(rows.map((r,j)=>(p[j]-r.y)**2)),
    log_loss:avg(rows.map((r,j)=>-(r.y*Math.log(clip(p[j],1e-9,1-1e-9))
                    +(1-r.y)*Math.log(clip(1-p[j],1e-9,1-1e-9))))),
    roc_auc:auc(rows,p),mean_forecast:avg(p)};
}
const raw=await Promise.all(SYMS.flatMap(sym=>[getRaw(sym,false),getRaw(sym,true)]));
const packs=SYMS.map((sym,j)=>({sym,perp:prepare(sym,false,raw[j*2]),spot:prepare(sym,true,raw[j*2+1])}));
const timestamps=packs[0].perp.rows.map(r=>r.t);
if(timestamps.length!==4474||packs.some(p=>p.perp.rows.length!==4474))
  throw Error("Futures alignment differs from E2A");
const splitTrain=timestamps[Math.floor(.6*timestamps.length)],splitTest=timestamps[Math.floor(.8*timestamps.length)];
const train=packs.flatMap(p=>p.perp.rows.filter(r=>r.t+HOUR<splitTrain));
const valid=packs.flatMap(p=>p.perp.rows.filter(r=>r.t>=splitTrain&&r.t+HOUR<splitTest));
const spotTest=packs.flatMap(p=>p.spot.rows.filter(r=>r.t>=splitTest&&r.t<=timestamps.at(-1)));
const perpTest=packs.flatMap(p=>p.perp.rows.filter(r=>r.t>=splitTest));
if(train.length!==8049||valid.length!==2682||spotTest.length!==2685||perpTest.length!==2685)
  throw Error("Unexpected E2B cohort sizes");
const frozenBaseline=fit(train,[0,1,2,3]),frozenFlow=fit(train,[0,1,2,3,4,5,6]);
const threshold=valid.map(frozenBaseline).sort((a,b)=>a-b)[Math.floor(.8*(valid.length-1))];
const constant=avg(train.map(r=>r.y));
function evalGroup(rows){
  const high=rows.filter(r=>frozenBaseline(r)>=threshold),low=rows.filter(r=>frozenBaseline(r)<threshold);
  return {climatology:metric(rows,()=>constant),base_futures_train:metric(rows,frozenBaseline),
    taker_augmented_futures_train:metric(rows,frozenFlow),
    threshold_from_futures_validation:threshold,
    high_risk_n:high.length,high_risk_events:high.reduce((s,r)=>s+r.y,0),
    high_risk_event_rate:avg(high.map(r=>r.y)),
    other_n:low.length,other_event_rate:avg(low.map(r=>r.y))};
}
const report={
  experiment:"E2B-v1-futures-to-spot-transport",
  authority:"RESEARCH_ONLY",production_admission:"NONE",
  scientific_status:"EXPLORATORY_DOMAIN_TRANSFER_NOT_INDEPENDENT_VENUE",
  date_utc:"2026-10-10",
  source:"Binance public USDT-M futures + Binance spot 1h; same centralized exchange",
  input_sha256:Object.fromEntries(SYMS.flatMap((s,j)=>[
    [s+"_futures",createHash("sha256").update(JSON.stringify(raw[j*2])).digest("hex")],
    [s+"_spot",createHash("sha256").update(JSON.stringify(raw[j*2+1])).digest("hex")],
  ])),
  timeline:{train_until_newer_split:new Date(splitTrain).toISOString(),
    test_from:new Date(splitTest).toISOString(),test_last:new Date(timestamps.at(-1)).toISOString()},
  details:packs.map(p=>({symbol:p.sym,futures:p.perp.range,spot:p.spot.range})),
  train_n:train.length,validation_n:valid.length,
  holdout:{futures:evalGroup(perpTest),spot:evalGroup(spotTest)},
  by_symbol:Object.fromEntries(packs.map(p=>[p.sym,{
    futures:evalGroup(p.perp.rows.filter(r=>r.t>=splitTest)),
    spot:evalGroup(p.spot.rows.filter(r=>r.t>=splitTest&&r.t<=timestamps.at(-1))),
  }])),
  caveats:["Spot and perpetual instruments share exchange, underlying assets, and test calendar; observations are highly correlated.",
    "This is test-domain transport with original futures training; it is not a truly independent forward test.",
    "Price moves here are unsigned and do not imply directional alpha, crisis warnings or trading profits.",
    "Taker-volume ratios differ by spot/perpetual exchange microstructure; feature transport is not guaranteed.",
    "No heldout venue outside Binance, no multi-cycle crisis validation, no robust calibration/cost analysis.",
    "No historical orderbook L2; this does not validate E1B liquidity-replenishment research."],
};

/**
 * Descriptive, joint cross-asset 24-hour circular block bootstrap.
 * Resamples market hours as correlated BTC/ETH/SOL clusters, not assets as iid.
 * These uncertainty intervals are NOT a formally controlled discovery test.
 */
const byHour=new Map();
for(const row of spotTest){
  const group=byHour.get(row.t)??[];
  group.push({...row,baseline_p:frozenBaseline(row),flow_p:frozenFlow(row)});
  byHour.set(row.t,group);
}
const stamps=Array.from(byHour.keys()).sort((a,b)=>a-b);
let seed=20261010;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const diffsToClimatology=[],diffsToFlow=[],enrichments=[];
for(let iter=0;iter<700;iter++){
  const rows=[];
  while(rows.length<spotTest.length){
    const start=Math.floor(rand()*stamps.length);
    for(let k=0;k<24&&rows.length<spotTest.length;k++)
      rows.push(...byHour.get(stamps[(start+k)%stamps.length]));
  }
  rows.length=spotTest.length;
  diffsToClimatology.push(avg(rows.map(r=>(r.baseline_p-r.y)**2-(constant-r.y)**2)));
  diffsToFlow.push(avg(rows.map(r=>(r.flow_p-r.y)**2-(r.baseline_p-r.y)**2)));
  const high=rows.filter(r=>r.baseline_p>=threshold);
  const low=rows.filter(r=>r.baseline_p<threshold);
  if(high.length&&low.length)
    enrichments.push(avg(high.map(r=>r.y))-avg(low.map(r=>r.y)));
}
function descriptiveCi(values){
  values.sort((a,b)=>a-b);
  return [values[Math.floor((values.length-1)*.025)],
          values[Math.floor((values.length-1)*.975)]];
}
report.bootstrap_24hour_joint_spot={
  iterations:700,
  spot_baseline_minus_constant_brier_ci95:descriptiveCi(diffsToClimatology),
  spot_flow_minus_baseline_brier_ci95:descriptiveCi(diffsToFlow),
  selected_minus_nonselected_event_rate_ci95:descriptiveCi(enrichments),
  uncertainty_class:"DESCRIPTIVE_EXPLORATORY_NOT_INDEPENDENT_CONFIRMATION",
};
report.spot_vs_perpetual_label_agreement=packs.map(p=>{
  const matchingSpot=new Map(
    p.spot.rows.filter(r=>r.t>=splitTest&&r.t<=timestamps.at(-1))
      .map(r=>[r.t,r.y])
  );
  const futures=p.perp.rows.filter(r=>r.t>=splitTest&&r.t<=timestamps.at(-1));
  return {symbol:p.sym,same_label_count:futures.filter(r=>r.y===matchingSpot.get(r.t)).length,
    matched_cases:futures.length};
});

console.log(JSON.stringify(report,null,2));
