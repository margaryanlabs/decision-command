/**
 * MARGARYAN LABS FINANCIAL FRONTIER · E2C · 2026-10-10
 * OUT-OF-EXCHANGE / OUT-OF-ASSET FALSIFICATION, research only.
 *
 * Training: fixed Binance USD-M 1h, BTC/ETH/SOL (historical, purged).
 * Testing: fixed OKX USDT swaps, BTC/ETH/SOL and unseen XRP/DOGE/ADA,
 *          same Sept-Oct 2026 dates. No fit/recalibration on OKX.
 *
 * Node >=22, built-ins only. Default: public read-only APIs.
 * --offline-dir: six OKX *_okx.json files plus BTC/ETH/SOL *_futures.json
 * each containing raw unmodified provider kline arrays.
 *
 * DISCLAIMER: same test dates / crypto system-wide shocks mean independent
 * exchange ≠ independent market event. No market law, trading or alpha claim.
 */
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const TRAINED=["BTCUSDT","ETHUSDT","SOLUSDT"];
const TESTED=["BTC","ETH","SOL","XRP","DOGE","ADA"];
const END=Date.parse("2026-10-10T00:00:00Z");
const H=3_600_000;
const idx=process.argv.indexOf("--offline-dir"),OFFLINE=idx<0?null:process.argv[idx+1];
if(idx>=0&&!OFFLINE)throw Error("--offline-dir requires a path");
if(process.argv.some(s=>s.startsWith("--")&&s!=="--offline-dir"))throw Error("Unknown option");
const mean=a=>a.reduce((x,y)=>x+y,0)/a.length;
const stdev=a=>{const m=mean(a);return Math.sqrt(mean(a.map(x=>(x-m)**2)))};
const clip=(v,a,b)=>Math.min(b,Math.max(a,v));
const sigmoid=v=>v>=0?1/(1+Math.exp(-v)):Math.exp(v)/(1+Math.exp(v));
const checksum=raw=>createHash("sha256").update(JSON.stringify(raw)).digest("hex");
async function fetchJson(url){
  const r=await fetch(url,{signal:AbortSignal.timeout(25_000)});
  if(!r.ok)throw Error("Market data HTTP "+r.status+" "+url.origin);
  return r.json();
}
async function getBinance(sym){
  if(OFFLINE)return JSON.parse(readFileSync(join(OFFLINE,sym+"_futures.json"),"utf8"));
  const parts=[];let to=END-1;
  for(let page=0;page<3;page++){
    const url=new URL("https://fapi.binance.com/fapi/v1/klines");
    url.searchParams.set("symbol",sym);
    url.searchParams.set("interval","1h");
    url.searchParams.set("limit","1500");
    url.searchParams.set("endTime",String(to));
    const rows=await fetchJson(url);
    if(!Array.isArray(rows)||rows.length<1300)throw Error("Short Binance historical page");
    parts.unshift(...rows);
    to=Number(rows[0][0])-1;
  }
  return parts;
}
async function getOkx(asset){
  const name=asset+"-USDT-SWAP";
  if(OFFLINE)return JSON.parse(readFileSync(join(OFFLINE,name+"_okx.json"),"utf8"));
  const out=[];
  // Deterministic nonoverlapping hourly windows (OKX 'after' means strictly older).
  for(let p=0;p<10;p++){
    const url=new URL("https://www.okx.com/api/v5/market/history-candles");
    url.searchParams.set("instId",name);
    url.searchParams.set("bar","1H");
    url.searchParams.set("after",String(END-p*100*H));
    url.searchParams.set("limit","100");
    const message=await fetchJson(url);
    if(message?.code!=="0"||!Array.isArray(message.data)||message.data.length!==100)
      throw Error("Invalid or short OKX history page, "+name+" index "+p);
    out.push(...message.data);
  }
  return out;
}
function parseBars(rows,venue,sym){
  if(!Array.isArray(rows))throw Error("Expected immutable array");
  const seen=new Set;
  const clean=rows.filter(r=>{
    if(!Array.isArray(r)||r.length<(venue==="okx"?9:11))
      throw Error("Missing source fields "+sym);
    const t=Number(r[0]);
    if(!Number.isSafeInteger(t))throw Error("Bad timestamp");
    if(venue==="binance"&&Number(r[6])>=END-1)return false;
    if(seen.has(t))return false;
    seen.add(t);return true;
  }).map(r=>({t:Number(r[0]),h:Number(r[2]),l:Number(r[3]),
      c:Number(r[4]),q:Number(r[7]),confirmed:venue==="okx"?r[8]==="1":true}))
    .sort((a,b)=>a.t-b.t);
  if(clean.length!==(venue==="binance"?4499:1000))
    throw Error("Unexpected exact historical candle window "+venue+":"+sym);
  for(let i=0;i<clean.length;i++){
    const v=clean[i];
    if(!Number.isFinite(v.h)||!Number.isFinite(v.l)||!Number.isFinite(v.c)||
       !Number.isFinite(v.q)||v.c<=0||v.q<=0||v.h<v.l||!v.confirmed)
      throw Error("Bad/OHLCV or unconfirmed candle "+venue+":"+sym);
    if(i&&v.t-clean[i-1].t!==H)throw Error("Gap or duplicate timestamps "+venue+":"+sym);
  }
  return clean;
}
function prepare(bars,venue,asset){
  const returns=bars.map((r,i)=>i?Math.log(r.c/bars[i-1].c):0);
  const rows=[];
  for(let i=24;i<bars.length-1;i++){
    const current=bars[i],rms=Math.sqrt(mean(returns.slice(i-23,i+1).map(x=>x*x))),
      prior=bars.slice(i-24,i).map(x=>Math.log1p(x.q));
    if(!Number.isFinite(rms)||rms===0)throw Error("Degenerate volatility "+asset);
    const a=clip(Math.abs(returns[i])/rms,0,10);
    rows.push({t:current.t,venue,asset,
      y:Number(Math.abs(returns[i+1])>1.5*rms),
      x:[a,clip(Math.log(current.h/current.l)/rms,0,12),
         clip(rms*1000,0,100),
         clip((Math.log1p(current.q)-mean(prior))/(stdev(prior)+.1),-6,6)]});
  }
  return rows;
}
function fit(data,features){
  const means=features.map(j=>mean(data.map(r=>r.x[j])));
  const std=features.map((j,k)=>Math.max(1e-4,stdev(data.map(r=>r.x[j]))));
  const X=data.map(r=>[1,...features.map((j,k)=>clip((r.x[j]-means[k])/std[k],-6,6))]);
  const w=Array(features.length+1).fill(0);
  const rate=clip(mean(data.map(r=>r.y)),1e-5,1-1e-5);
  w[0]=Math.log(rate/(1-rate));
  for(let pass=0;pass<550;pass++){
    const grad=w.map(()=>0);
    for(let i=0;i<data.length;i++){
      const err=sigmoid(w.reduce((s,a,k)=>s+a*X[i][k],0))-data[i].y;
      for(let k=0;k<grad.length;k++)grad[k]+=err*X[i][k];
    }
    for(let k=0;k<w.length;k++)w[k]-=.12*(grad[k]/data.length+(k>0?.02*w[k]:0));
  }
  return row=>sigmoid(w.reduce((s,a,k)=>s+a*
    (k===0?1:clip((row.x[features[k-1]]-means[k-1])/std[k-1],-6,6)),0));
}
function auc(rows,pred){
  const positives=rows.reduce((n,r)=>n+r.y,0),negatives=rows.length-positives;
  if(!positives||!negatives)return null;
  const a=rows.map((r,i)=>[r.y,pred[i]]).sort((x,y)=>x[1]-y[1]);
  let rank=0;
  for(let i=0;i<a.length;){
    let j=i+1;
    while(j<a.length&&a[i][1]===a[j][1])j++;
    for(let k=i;k<j;k++)if(a[k][0])rank+=(i+1+j)/2;
    i=j;
  }
  return (rank-positives*(positives+1)/2)/(positives*negatives);
}
function score(rows,fn){
  const p=rows.map(fn);
  return {n:rows.length,events:rows.reduce((n,r)=>n+r.y,0),
    event_rate:mean(rows.map(r=>r.y)),
    brier:mean(rows.map((r,i)=>(p[i]-r.y)**2)),
    logloss:mean(rows.map((r,i)=>-(r.y*Math.log(clip(p[i],1e-9,1-1e-9))
        +(1-r.y)*Math.log(clip(1-p[i],1e-9,1-1e-9))))),
    auc:auc(rows,p)};
}
const inputBinance=await Promise.all(TRAINED.map(getBinance));
const inputOkx=await Promise.all(TESTED.map(getOkx));
const B=TRAINED.map((sym,j)=>prepare(parseBars(inputBinance[j],"binance",sym),"binance",sym));
const O=TESTED.map((s,j)=>prepare(parseBars(inputOkx[j],"okx",s),"okx",s));
const aligned=B[0].map(r=>r.t);
if(aligned.length!==4474||B.some(x=>x.length!==4474))
  throw Error("Training futures cohort does not match E2A");
const trainEnd=aligned[Math.floor(.6*aligned.length)],testStart=aligned[Math.floor(.8*aligned.length)];
const train=B.flatMap(rows=>rows.filter(r=>r.t+H<trainEnd));
const valid=B.flatMap(rows=>rows.filter(r=>r.t>=trainEnd&&r.t+H<testStart));
if(train.length!==8049||valid.length!==2682)throw Error("Boundary purge failed");
const primary=fit(train,[0,1,2,3]);
const range=fit(train,[1]);
const constant=mean(train.map(r=>r.y));
const threshold=valid.map(primary).sort((a,b)=>a-b)[Math.floor(.8*(valid.length-1))];
const maxTime=aligned.at(-1);
const seen=O.slice(0,3).flatMap(rows=>rows.filter(r=>r.t>=testStart&&r.t<=maxTime));
const unseen=O.slice(3).flatMap(rows=>rows.filter(r=>r.t>=testStart&&r.t<=maxTime));
if(seen.length!==2685||unseen.length!==2685)
  throw Error("Invalid aligned out-of-exchange/out-of-asset test cohorts");
function evaluate(rows){
  const high=rows.filter(r=>primary(r)>=threshold),low=rows.filter(r=>primary(r)<threshold);
  return {climatology:score(rows,()=>constant),range_only:score(rows,range),
    four_factor:score(rows,primary),
    risk_threshold_from_binance_validation:threshold,
    high_n:high.length,high_events:high.reduce((n,r)=>n+r.y,0),
    high_rate:mean(high.map(r=>r.y)),low_n:low.length,
    low_events:low.reduce((n,r)=>n+r.y,0),
    low_rate:mean(low.map(r=>r.y))};
}
function bootstrap(rows){
  const groups=new Map();
  for(const row of rows){
    const g=groups.get(row.t)||[];
    g.push({...row,p4:primary(row),pr:range(row)});
    groups.set(row.t,g);
  }
  const hours=Array.from(groups.keys()).sort((a,b)=>a-b);
  let seed=20261010;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32);
  const diffsToConstant=[],diffsToRange=[],diffsHighLow=[];
  for(let b=0;b<650;b++){
    const sample=[];
    while(sample.length<rows.length){
      const pos=Math.floor(random()*hours.length);
      for(let k=0;k<24&&sample.length<rows.length;k++)
        sample.push(...groups.get(hours[(pos+k)%hours.length]));
    }
    sample.length=rows.length;
    diffsToConstant.push(mean(sample.map(r=>(r.p4-r.y)**2-(constant-r.y)**2)));
    diffsToRange.push(mean(sample.map(r=>(r.p4-r.y)**2-(r.pr-r.y)**2)));
    const h=sample.filter(r=>r.p4>=threshold),l=sample.filter(r=>r.p4<threshold);
    if(h.length&&l.length)diffsHighLow.push(mean(h.map(r=>r.y))-mean(l.map(r=>r.y)));
  }
  function interval(a){
    a.sort((a,b)=>a-b);
    return [a[Math.floor((a.length-1)*.025)],a[Math.floor((a.length-1)*.975)]];
  }
  return {iterations:650,block_hours:24,cluster_axis:"same UTC hours jointly across three correlated assets",
    four_minus_training_constant_brier:interval(diffsToConstant),
    four_minus_range_only_brier:interval(diffsToRange),
    high_risk_minus_other_event_rate:interval(diffsHighLow),
    classification:"DESCRIPTIVE_ONLY_MULTIPLE_TESTS_UNCORRECTED"};
}
const labelOverlap=Object.fromEntries(TRAINED.map((s,j)=>{
  const okx=O[j].filter(r=>r.t>=testStart&&r.t<=maxTime),
    byTime=new Map(B[j].filter(r=>r.t>=testStart&&r.t<=maxTime).map(r=>[r.t,r.y]));
  return [s,{matched_hours:okx.length,matching_large_move_labels:okx.filter(r=>r.y===byTime.get(r.t)).length}];
}));
const report={
  id:"FINANCIAL_FRONTIER_E2C_V1",publication:"RESEARCH_ONLY",
  scientific_claim:"NO_GENERALIZABLE_LAW_ESTABLISHED",trade_authority:"NONE",
  datetime_boundary_utc:"2026-10-09T23:59:59.999Z",
  source:"Binance USD-M public futures 1H trained; OKX USDT-SWAP 1H heldout",
  source_hashes_sha256:{
    binance:Object.fromEntries(TRAINED.map((s,j)=>[s,checksum(inputBinance[j])])),
    okx:Object.fromEntries(TESTED.map((s,j)=>[s+"-USDT-SWAP",checksum(inputOkx[j])])),
  },
  true_new_exchange:true, true_new_instruments:["XRP","DOGE","ADA"],
  same_underlying_and_test_dates_as_binance_for_btc_eth_sol:true,
  same_test_calendar_as_original_e2a:true,
  dataset:{
    binance_training_bar_counts:TRAINED.map((s,j)=>({symbol:s,raw:parseBars(inputBinance[j],"binance",s).length})),
    okx_bar_counts:TESTED.map((s,j)=>({symbol:s,raw:parseBars(inputOkx[j],"okx",s).length})),
    train_rows:train.length,validation_rows:valid.length,
    test_open_utc:new Date(testStart).toISOString(),
    test_last_decision_utc:new Date(maxTime).toISOString(),
    label:"abs(next-hour log return)>1.5 x trailing 24h return RMS",
  },
  seen_underlyings_on_okx:evaluate(seen),
  new_underlyings_on_okx:evaluate(unseen),
  new_underlyings_uncertainty:bootstrap(unseen),
  per_new_instrument:Object.fromEntries(O.slice(3).map((rows,i)=>[
    TESTED[i+3],evaluate(rows.filter(r=>r.t>=testStart&&r.t<=maxTime))
  ])),
  same_asset_cross_exchange_label_overlap:labelOverlap,
  limitations:[
    "No out-of-time regime confirmation: same future-test dates as E2A/E2B.",
    "All six contracts share global crypto risk: joint events are dependent.",
    "No L2 order-book archive, no liquidity resilience conclusion.",
    "No fee, trading execution, directional price forecast or profit claim.",
    "In-sample discovery/selection history and multiple testing remain.",
    "The second-exchange new-assets challenge was exploratory, not pre-registered.",
    "Confidence intervals describe a chosen 24h cluster resampling scheme only."
  ]
};
// Frozen empirical golden checkpoints from the 2026-10-10 connected-data pilot.
// These are NOT new market evidence: they only detect changes in source/API,
// feature logic, pagination or cohort boundaries on a future rerun.
const GOLDEN={
  seen:{n:2685,events:340,brier:0.10359215625105812,auc:0.7097428822275179},
  unseen:{n:2685,events:331,climate:0.10810702488018625,
    range:0.10527719836319183,four:0.10423451649465477,auc:0.6914578771878939,
    high:296,high_events:77},
  overlap:{BTCUSDT:894,ETHUSDT:893,SOLUSDT:892},
};
const expectedChecks=[
  ["seen n",report.seen_underlyings_on_okx.four_factor.n,GOLDEN.seen.n,0],
  ["seen events",report.seen_underlyings_on_okx.four_factor.events,GOLDEN.seen.events,0],
  ["seen Brier",report.seen_underlyings_on_okx.four_factor.brier,GOLDEN.seen.brier,5e-6],
  ["seen AUC",report.seen_underlyings_on_okx.four_factor.auc,GOLDEN.seen.auc,5e-6],
  ["unseen n",report.new_underlyings_on_okx.four_factor.n,GOLDEN.unseen.n,0],
  ["unseen events",report.new_underlyings_on_okx.four_factor.events,GOLDEN.unseen.events,0],
  ["unseen climatology Brier",report.new_underlyings_on_okx.climatology.brier,GOLDEN.unseen.climate,5e-6],
  ["unseen range Brier",report.new_underlyings_on_okx.range_only.brier,GOLDEN.unseen.range,5e-6],
  ["unseen four-factor Brier",report.new_underlyings_on_okx.four_factor.brier,GOLDEN.unseen.four,5e-6],
  ["unseen four-factor AUC",report.new_underlyings_on_okx.four_factor.auc,GOLDEN.unseen.auc,5e-6],
  ["unseen risk flags",report.new_underlyings_on_okx.high_n,GOLDEN.unseen.high,0],
  ["unseen flagged true events",report.new_underlyings_on_okx.high_events,GOLDEN.unseen.high_events,0],
  ...TRAINED.map(s=>[s+" cross-exchange label overlap",
    report.same_asset_cross_exchange_label_overlap[s].matching_large_move_labels,
    GOLDEN.overlap[s],0]),
];
const mismatches=expectedChecks.filter(([_,actual,expected,tolerance])=>
  !Number.isFinite(actual)||Math.abs(actual-expected)>tolerance
).map(([item,actual,expected,tolerance])=>({item,actual,expected,tolerance}));
report.reproduction_integrity={
  golden_version:"2026-10-10-e2c-exploratory-first-pilot",
  checks:expectedChecks.length,passed:mismatches.length===0,
  mismatches,source_hashes_present:true,
};
if(mismatches.length)
  throw Error("E2C reproducibility drift: "+JSON.stringify(mismatches));

console.log(JSON.stringify(report,null,2));
