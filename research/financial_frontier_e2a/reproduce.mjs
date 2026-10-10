/**
 * Margaryan Labs | Financial Frontier | E2A
 * Frozen read-only reproducibility protocol for 2026-10-10 Binance USD-M pilot.
 *
 * Node 22+; no deps, no credentials, no execution/trade endpoints.
 * --offline-dir expects BTCUSDT.json / ETHUSDT.json / SOLUSDT.json.
 * Default obtains the same 3x1500 pages / asset from the public Binance API,
 * with conservative exclusion of the final boundary-close candle.
 * This is exploratory financial research, NOT a trading strategy.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const SYMS = ["BTCUSDT","ETHUSDT","SOLUSDT"];
const HOUR = 3600000;
const END = Date.parse("2026-10-10T00:00:00Z") - 1;
const ROOT = "https://fapi.binance.com";
const mean = a => a.reduce((s,v)=>s+v,0)/a.length;
const sd = a => {const m=mean(a);return Math.sqrt(mean(a.map(v=>(v-m)**2)));};
const clip = (v,a,b) => Math.min(b,Math.max(a,v));
const sigmoid = x => x>=0?1/(1+Math.exp(-x)):Math.exp(x)/(1+Math.exp(x));

const dirIndex=process.argv.indexOf("--offline-dir");
const offlineDir=dirIndex>=0?process.argv[dirIndex+1]:null;
if(dirIndex>=0&&!offlineDir)throw new Error("Missing offline directory");
if(process.argv.some(a=>a.startsWith("--")&&a!=="--offline-dir"))
  throw new Error("Unknown argument");

async function fetchOne(symbol) {
  if(offlineDir) {
    const b=JSON.parse(readFileSync(join(offlineDir,symbol+".json"),"utf8"));
    if(!Array.isArray(b))throw new Error("Bad offline archive");
    return b;
  }
  const pages=[];
  let endTime=END;
  for(let i=0;i<3;i++){
    const u=new URL("/fapi/v1/klines",ROOT);
    u.searchParams.set("symbol",symbol);
    u.searchParams.set("interval","1h");
    u.searchParams.set("limit","1500");
    u.searchParams.set("endTime",String(endTime));
    const reply=await fetch(u,{signal:AbortSignal.timeout(20000)});
    if(!reply.ok)throw new Error("Data HTTP status "+reply.status);
    const batch=await reply.json();
    if(!Array.isArray(batch)||batch.length<1300)throw new Error("Source window incomplete");
    pages.unshift(...batch);
    endTime=Number(batch[0][0])-1;
  }
  return pages;
}
function prepare(sym,bars){
  const uniq=new Set();
  const data=bars.filter(r=>{
    if(!Array.isArray(r)||r.length<11)throw new Error("Missing kline columns");
    const t=Number(r[0]);
    if(!Number.isSafeInteger(t))throw new Error("Invalid UTC timestamp");
    if(Number(r[6])>=END||uniq.has(t))return false;
    uniq.add(t);return true;
  }).sort((a,b)=>Number(a[0])-Number(b[0])).map(r=>({
    t:Number(r[0]),o:Number(r[1]),h:Number(r[2]),l:Number(r[3]),
    c:Number(r[4]),v:Number(r[7]),buy:Number(r[10]),
  }));
  if(data.length!==4499)throw new Error(sym+": expected exactly 4499 cutoff-screened bars");
  for(let i=0;i<data.length;i++){
    const a=data[i];
    if(![a.o,a.h,a.l,a.c,a.v,a.buy].every(Number.isFinite)||a.c<=0||a.o<=0
       ||a.h<a.l||a.v<=0||a.buy<0||a.buy>a.v)
      throw new Error(sym+": malformed OHLCV");
    if(i&&a.t-data[i-1].t!==HOUR)throw new Error(sym+": noncontiguous klines");
  }
  const returns=data.map((c,i)=>i?Math.log(c.c/data[i-1].c):0),rows=[];
  for(let i=24;i<data.length-1;i++){
    const recent=returns.slice(i-23,i+1);
    const sigma=Math.sqrt(mean(recent.map(r=>r*r)));
    const volume=data.slice(i-24,i).map(v=>Math.log1p(v.v));
    const flow=clip(2*data[i].buy/data[i].v-1,-1,1);
    const absShock=clip(Math.abs(returns[i])/sigma,0,10);
    const x=[absShock,clip(Math.log(data[i].h/data[i].l)/sigma,0,12),
      clip(sigma*1000,0,100),
      clip((Math.log1p(data[i].v)-mean(volume))/(sd(volume)+.1),-6,6),
      flow,Math.abs(flow),clip(absShock*Math.abs(flow),0,12)];
    rows.push({t:data[i].t,sym,x,y:Math.abs(returns[i+1])>1.5*sigma?1:0});
  }
  return {rows,info:{bars:data.length,first:new Date(data[0].t).toISOString(),
    last:new Date(data.at(-1).t).toISOString(),usable_rows:rows.length}};
}
function fit(dataset,features){
  const av=features.map(j=>mean(dataset.map(r=>r.x[j])));
  const deviation=features.map((j,k)=>Math.max(1e-4,sd(dataset.map(r=>r.x[j]))));
  const X=dataset.map(r=>[1,...features.map((j,k)=>clip((r.x[j]-av[k])/deviation[k],-6,6))]);
  const w=Array(features.length+1).fill(0);
  const rate=clip(mean(dataset.map(r=>r.y)),.00001,.99999);
  w[0]=Math.log(rate/(1-rate));
  for(let e=0;e<550;e++){
    const grad=w.map(()=>0);
    for(let i=0;i<dataset.length;i++){
      const err=sigmoid(w.reduce((acc,v,j)=>acc+v*X[i][j],0))-dataset[i].y;
      for(let j=0;j<w.length;j++)grad[j]+=err*X[i][j];
    }
    for(let j=0;j<w.length;j++)w[j]-=.12*(grad[j]/dataset.length+(j>0?.02*w[j]:0));
  }
  return r=>sigmoid(w.reduce((acc,v,j)=>acc+v*(j===0?1:clip((r.x[features[j-1]]-av[j-1])/deviation[j-1],-6,6)),0));
}
function auc(rows,pred){
  const arr=rows.map((r,i)=>({y:r.y,p:pred[i]})).sort((a,b)=>a.p-b.p);
  const n1=rows.reduce((a,r)=>a+r.y,0),n0=rows.length-n1;
  let sum=0;
  for(let i=0;i<arr.length;){
    let j=i+1;while(j<arr.length&&arr[j].p===arr[i].p)j++;
    for(let k=i;k<j;k++)if(arr[k].y)sum+=(i+1+j)/2;
    i=j;
  }
  return (sum-n1*(n1+1)/2)/(n1*n0);
}
function metric(rows,pred){
  return {n:rows.length,events:rows.reduce((s,r)=>s+r.y,0),
    brier:mean(rows.map((r,i)=>(pred[i]-r.y)**2)),
    logloss:mean(rows.map((r,i)=>-(r.y*Math.log(clip(pred[i],1e-9,1-1e-9))
                    +(1-r.y)*Math.log(clip(1-pred[i],1e-9,1-1e-9))))),
    auc:auc(rows,pred)};
}
const raw=await Promise.all(SYMS.map(fetchOne));
const packs=raw.map((rows,i)=>prepare(SYMS[i],rows));
const input_hashes=Object.fromEntries(SYMS.map((symbol,i)=>[
  symbol, createHash("sha256").update(JSON.stringify(raw[i])).digest("hex")
]));
const aligned=packs[0].rows.map(r=>r.t).filter(t=>packs.every(p=>p.rows.some(r=>r.t===t))).sort((a,b)=>a-b);
if(aligned.length!==4474)throw new Error("Align failure");
const times=new Set(aligned);
const all=packs.flatMap(p=>p.rows.filter(r=>times.has(r.t))).sort((a,b)=>a.t-b.t);
const a=aligned[Math.floor(aligned.length*.6)],b=aligned[Math.floor(aligned.length*.8)];
const train=all.filter(r=>r.t+HOUR<a),valid=all.filter(r=>r.t>=a&&r.t+HOUR<b),test=all.filter(r=>r.t>=b);
const primary=fit(train,[0,1,2,3]),addflow=fit(train,[0,1,2,3,4,5,6]),trainrate=mean(train.map(r=>r.y));
const baseline=test.map(primary),augmented=test.map(addflow),validation=valid.map(primary).sort((a,b)=>a-b);
// Additional post-hoc falsification controls; do NOT reinterpret as pre-registered proof.
const comparatorScores={
  absolute_return_only:metric(test,test.map(fit(train,[0]))),
  candle_range_only:metric(test,test.map(fit(train,[1]))),
  trailing_sigma_only:metric(test,test.map(fit(train,[2]))),
  absolute_return_plus_range:metric(test,test.map(fit(train,[0,1]))),
};
const threshold=validation[Math.floor(.8*(validation.length-1))];
const top=test.filter((r,i)=>baseline[i]>=threshold),rest=test.filter((r,i)=>baseline[i]<threshold);
const ttest=aligned.filter(t=>t>=b);
const groups=Object.fromEntries(ttest.map(t=>[t,test.flatMap((r,i)=>r.t===t?[{...r,p0:baseline[i],p1:augmented[i]}]:[])]));
let seed=20261010;
const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
const interval=(values,p)=>values.sort((a,b)=>a-b)[Math.floor((values.length-1)*p)];
const delta=[],strata=[];
for(let trial=0;trial<650;trial++){
  const sample=[];
  while(sample.length<ttest.length*3){
    const at=Math.floor(rand()*ttest.length);
    for(let j=0;j<24&&sample.length<ttest.length*3;j++){
      sample.push(...groups[ttest[(at+j)%ttest.length]]);
    }
  }
  sample.length=ttest.length*3;
  delta.push(mean(sample.map(r=>(r.p1-r.y)**2-(r.p0-r.y)**2)));
  const group1=sample.filter(r=>r.p0>=threshold),group0=sample.filter(r=>r.p0<threshold);
  if(group1.length&&group0.length)
    strata.push(mean(group1.map(r=>r.y))-mean(group0.map(r=>r.y)));
}
const report={
  protocol:"E2A-frozen-20261010",
  research_only:true,
  production_admission:"NOT_AUTHORIZED",
  scientific_claim:"NO_NEW_MARKET_LAW_OR_ALPHA_ESTABLISHED",
  end_time_utc:"2026-10-09T23:59:59.999Z",
  source:"Binance USD-M futures 1h /fapi/v1/klines (3 pages x1500 per asset)",
  input_sha256:input_hashes,
  dataset:Object.fromEntries(SYMS.map((s,i)=>[s,packs[i].info])),
  splits:{training:train.length,validation:valid.length,test:test.length,
    test_from:new Date(test[0].t).toISOString(),test_through:new Date(test.at(-1).t).toISOString()},
  event_definition:"abs next 1h log return >1.5 RMS of trailing 24 bar returns",
  train_event_rate:trainrate,
  models:{
    baseline:"fixed pooled ridge-regularized logistic 4 OHLCV features (not orderbook L2)",
    extended:"baseline + signed taker imbalance, absolute taker imbalance, interaction",
    training_lr:.12, training_iters:550,penalty:.02,
    selective_threshold:"80th percentile of BASELINE probability on validation only",
  },
  oos:{
    climate:metric(test,test.map(()=>trainrate)),
    baseline:metric(test,baseline),
    extended:metric(test,augmented),
  },
  ablation_posthoc_comparators:comparatorScores,
  paired_brier_extended_minus_baseline:mean(test.map((r,i)=>(augmented[i]-r.y)**2-(baseline[i]-r.y)**2)),
  paired_brier_95pct_ci:[interval(delta,.025),interval(delta,.975)],
  selective:{
    threshold,coverage:top.length/test.length,
    selected_cases:top.length,selected_events:top.reduce((s,r)=>s+r.y,0),
    selected_event_rate:mean(top.map(r=>r.y)),
    nonselected_cases:rest.length,nonselected_event_rate:mean(rest.map(r=>r.y)),
    selected_minus_rest_95pct_ci:[interval(strata,.025),interval(strata,.975)],
  },
  caveats:[
    "No directional price forecast; no trading costs, fees or net performance.",
    "Only three cross-correlated cryptocurrencies; one ~6-month period.",
    "Prior candle-based volatility clustering is known. Risk stratification is not a novel scientific principle.",
    "Only an exploratory block-bootstrap; independent venues/time periods and nested baselines missing.",
    "Binance OHLCV + taker quote-volume is NOT historical L2.",
    "Archive endpoint cutoff equality is conservatively excluded.",
  ],
};
console.log(JSON.stringify(report,null,2));
