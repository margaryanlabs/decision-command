/**
 * Financial Frontier E2D | pure prospective methodology.
 * No API calls, model fitting, database writes, execution or trade authority.
 * Caller supplies a reviewed frozen manifest and strictly timestamped OKX bars.
 */
import { createHash } from "node:crypto";

export const HOUR = 3_600_000;
const average=x=>x.reduce((s,v)=>s+v,0)/x.length;
const stdev=x=>{const m=average(x);return Math.sqrt(average(x.map(v=>(v-m)**2)))};
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const sigmoid=x=>x>=0?1/(1+Math.exp(-x)):Math.exp(x)/(1+Math.exp(x));

export function hash(value){
  return createHash("sha256").update(typeof value==="string"?value:JSON.stringify(value)).digest("hex");
}
export function assertManifest(m){
  if(!m || m.protocol_id!=="FINANCIAL_FRONTIER_E2D_PROSPECTIVE_V1" ||
    m.research_only!==true || m.scientific_status!=="PREREGISTERED_PROTOCOL_AWAITING_FUTURE_DATA" ||
    m.predictors?.frozen_four_factor?.features?.join(",")!=="0,1,2,3" ||
    m.predictors?.range_only?.features?.join(",")!=="1" ||
    m.targets?.symbols?.join(",")!=="XRP-USDT-SWAP,DOGE-USDT-SWAP,ADA-USDT-SWAP" ||
    m.analysis?.no_trade_or_allocation_authority!==true){
    throw Error("Missing or mutated frozen E2D scientific contract");
  }
  for(const obj of [m.predictors.frozen_four_factor,m.predictors.range_only]){
    const length=obj.features.length;
    if(obj.means.length!==length||obj.scales.length!==length||
       obj.coefficients.length!==length+1 ||
       ![...obj.means,...obj.scales,...obj.coefficients].every(Number.isFinite)||
       obj.scales.some(x=>x<=0)) throw Error("Invalid frozen model coefficients");
  }
  if(!Number.isFinite(m.predictors.constant_training_event_rate) ||
      m.predictors.constant_training_event_rate<=0 ||
      m.predictors.constant_training_event_rate>=1 ||
      !Number.isFinite(m.predictors.fixed_high_risk_cutoff)){
    throw Error("Invalid frozen event rate/decision threshold");
  }
}
export function parseOkx(source,symbol,asOfMs){
  if(!Array.isArray(source)||!Number.isSafeInteger(asOfMs)||asOfMs<=0)
    throw Error("Missing approved source/asof");
  const points=new Map();
  for(const r of source){
    if(!Array.isArray(r)||r.length<9 || !/^\d{13}$/.test(String(r[0])))
      throw Error("Expected original OKX confirmed 1h kline format");
    const t=Number(r[0]),b={t,o:Number(r[1]),h:Number(r[2]),l:Number(r[3]),
      c:Number(r[4]),quote:Number(r[7]),confirmed:r[8]};
    if(t%HOUR!==0 || t<0 || t+HOUR>asOfMs)
      throw Error("Undisclosed future or non-hourly source bar "+symbol);
    if(r[8]!=="1"||![b.o,b.h,b.l,b.c,b.quote].every(Number.isFinite) ||
      b.o<=0||b.c<=0||b.quote<=0||b.h<Math.max(b.o,b.c,b.l)||
      b.l>Math.min(b.o,b.c,b.h)) throw Error("Malformed/unconfirmed source candle "+symbol);
    const old=points.get(t);
    if(old && JSON.stringify(old)!==JSON.stringify(b))
      throw Error("Conflicting duplicate source candle "+symbol);
    points.set(t,b);
  }
  const out=[...points.values()].sort((a,b)=>a.t-b.t);
  if(out.length<27)throw Error("Insufficient 25-hour warm-up and future validation");
  for(let i=1;i<out.length;i++)
    if(out[i].t-out[i-1].t!==HOUR)throw Error("Missing hourly candles "+symbol);
  return out;
}
export function featuresAt(bars,i){
  if(i<24||i>=bars.length)throw Error("Must use 24 hours of prior history");
  const returns=[];
  for(let k=i-23;k<=i;k++){
    if(k<=0)throw Error("Cannot construct past return");
    returns.push(Math.log(bars[k].c/bars[k-1].c));
  }
  const rms=Math.sqrt(average(returns.map(v=>v*v)));
  if(!(rms>0)||!Number.isFinite(rms))throw Error("Degenerate return history");
  const previous=bars.slice(i-24,i).map(r=>Math.log1p(r.quote));
  const shock=clamp(Math.abs(returns.at(-1))/rms,0,10);
  return [shock,clamp(Math.log(bars[i].h/bars[i].l)/rms,0,12),
    clamp(rms*1000,0,100),
    clamp((Math.log1p(bars[i].quote)-average(previous))/(stdev(previous)+.1),-6,6)];
}
export function predict(features,frozen){
  const z=frozen.coefficients.reduce((s,w,k)=>s+w*(k===0?1:
    clamp((features[frozen.features[k-1]]-frozen.means[k-1])/frozen.scales[k-1],-6,6)),0);
  const p=sigmoid(z);
  if(!Number.isFinite(p)||p<=0||p>=1)throw Error("Invalid frozen probability");
  return p;
}
export function forecastRecords(m,symbol,originalRows,asOfMs,nowMs=Date.now()){
  assertManifest(m);
  if(!m.targets.symbols.includes(symbol))throw Error("Forbidden symbol "+symbol);
  if(asOfMs>nowMs)throw Error("Future-asof not permitted");
  const start=Date.parse(m.targets.window_start_utc),
    finish=Date.parse(m.targets.window_end_exclusive_utc);
  const bars=parseOkx(originalRows,symbol,asOfMs);
  const records=[];
  for(let i=24;i<bars.length;i++){
    const b=bars[i];
    if(b.t<start||b.t>=finish)continue;
    const f=featuresAt(bars,i);
    records.push({protocol_id:m.protocol_id,
      manifest_sha256:hash(m),
      exchange:"OKX",symbol,
      decision_bar_open_ms:b.t,
      decision_bar_close_ms:b.t+HOUR,
      target_bar_open_ms:b.t+HOUR,
      target_bar_close_ms:b.t+2*HOUR,
      p_four:predict(f,m.predictors.frozen_four_factor),
      p_range:predict(f,m.predictors.range_only),
      p_constant:m.predictors.constant_training_event_rate,
      high_risk:predict(f,m.predictors.frozen_four_factor)>=m.predictors.fixed_high_risk_cutoff,
      input_bar_sha256:hash(b),
      feature_vector_sha256:hash(f),
      // ISO time is traceability metadata only. An independent timestamp
      // witness (e.g. reviewed commit before target close) is still required.
      produced_at_utc:new Date(nowMs).toISOString(),
      prospective_attested:false,
    });
  }
  return records;
}
export function evaluate(m,forecastLog,barsBySymbol,asOfMs){
  assertManifest(m);
  if(asOfMs<Date.parse(m.future_evidence_gate.no_results_before_utc))
    throw Error("E2D scoring embargo: final future test has not matured");
  if(!Array.isArray(forecastLog)||!forecastLog.length)
    throw Error("No frozen prediction rows");
  const rows=[];
  const uniques=new Set();
  for(const symbol of m.targets.symbols){
    const raw=barsBySymbol[symbol];
    if(!Array.isArray(raw))throw Error("Missing source "+symbol);
    const bars=parseOkx(raw,symbol,asOfMs);
    const lookup=new Map(bars.map((x,i)=>[x.t,i]));
    const actual=forecastLog.filter(r=>r.symbol===symbol);
    if(!actual.length)throw Error("No forecasts for "+symbol);
    for(const f of actual){
      const key=symbol+"|"+f.decision_bar_open_ms;
      if(uniques.has(key))throw Error("Duplicated prediction record "+key);
      uniques.add(key);
      if(f.protocol_id!==m.protocol_id || f.manifest_sha256!==hash(m) ||
        f.decision_bar_close_ms!==f.decision_bar_open_ms+HOUR ||
        f.target_bar_open_ms!==f.decision_bar_open_ms+HOUR ||
        f.target_bar_close_ms!==f.decision_bar_open_ms+2*HOUR ||
        f.target_bar_close_ms>asOfMs ||
        f.decision_bar_open_ms<Date.parse(m.targets.window_start_utc) ||
        f.decision_bar_open_ms>=Date.parse(m.targets.window_end_exclusive_utc))
        throw Error("Invalid or unavailable prediction horizon");
      const i=lookup.get(f.decision_bar_open_ms);
      if(i===undefined||i<24||i+1>=bars.length)
        throw Error("Missing target or point-in-time history for "+key);
      const x=featuresAt(bars,i);
      const exactFour=predict(x,m.predictors.frozen_four_factor),
        exactRange=predict(x,m.predictors.range_only);
      if(Math.abs(exactFour-f.p_four)>1e-12||
        Math.abs(exactRange-f.p_range)>1e-12||
        hash(bars[i])!==f.input_bar_sha256||
        hash(x)!==f.feature_vector_sha256)
        throw Error("Prediction differs from pre-frozen coefficients/features "+key);
      const sigma=Math.sqrt(average(Array.from({length:24},(_,j)=>{
        const k=i-23+j;return Math.log(bars[k].c/bars[k-1].c)**2;
      })));
      const nextLog=Math.log(bars[i+1].c/bars[i].c);
      const y=Number(Math.abs(nextLog)>1.5*sigma);
      rows.push({...f,y,large_move_log_abs:Math.abs(nextLog)});
    }
  }
  const expected=Number(m.targets.symbols.length)*
     Math.round((Date.parse(m.targets.window_end_exclusive_utc) -
                 Date.parse(m.targets.window_start_utc))/HOUR);
  if(rows.length!==expected)throw Error("Incomplete E2D forecast ledger: "+rows.length+"/"+expected);
  if(!rows.every(r=>r.target_bar_close_ms<=asOfMs))
    throw Error("Immature target outcomes");
  function metric(fn){
    return average(rows.map(r=>(fn(r)-r.y)**2));
  }
  const high=rows.filter(r=>r.high_risk),low=rows.filter(r=>!r.high_risk);
  // Empty high-risk buckets are a valid scientific failure of transport;
  // record zero coverage instead of silently dropping an inconvenient result.
  const deltas=rows.map(r=>(r.p_four-r.y)**2-(r.p_range-r.y)**2);
  const diff=average(deltas);
  // Circular contiguous-hour block bootstrap preserves shared shocks
  // across the three assets, not independent iid trade events.
  const times=[...new Set(rows.map(r=>r.decision_bar_open_ms))].sort((a,b)=>a-b);
  const groups=new Map(times.map(t=>[t,rows.filter(r=>r.decision_bar_open_ms===t)]));
  let state=m.analysis.bootstrap.seed>>>0;
  const random=()=>((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296);
  const boots=[];
  for(let q=0;q<m.analysis.bootstrap.n_replicates;q++){
    const sample=[];
    while(sample.length<rows.length){
      const start=Math.floor(random()*times.length);
      for(let j=0;j<m.analysis.bootstrap.block_utc_hours && sample.length<rows.length;j++)
        sample.push(...groups.get(times[(start+j)%times.length]));
    }
    sample.length=rows.length;
    boots.push(average(sample.map(r=>(r.p_four-r.y)**2-(r.p_range-r.y)**2)));
  }
  boots.sort((a,b)=>a-b);
  const interval=[boots[Math.floor((boots.length-1)*.025)],
    boots[Math.floor((boots.length-1)*.975)]];
  const positive=rows.filter(r=>r.y===1).length;
  const coverage=high.length/rows.length;
  return {
    protocol_id:m.protocol_id,
    evidence_class:rows.every(r=>r.prospective_attested===true)
      ?"ATTESTED_FLAG_UNVERIFIED_EXTERNALLY":"RETROSPECTIVE_REPLAY_OF_PRE_FROZEN_MODEL",
    scientific_status:"NOT_A_NEW_LAW_OR_TRADING_EDGE",
    observed_cases:rows.length,large_moves:positive,
    source_manifest_sha256:hash(m),
    scored_through_utc:new Date(asOfMs).toISOString(),
    four_brier:metric(r=>r.p_four),
    range_brier:metric(r=>r.p_range),
    training_rate_brier:metric(r=>r.p_constant),
    delta_four_minus_range:diff,
    delta_ci95_descriptive:interval,
    primary_gate_passes:positive>=m.analysis.minimum_valid_events&&
      rows.length>=m.analysis.minimum_valid_utc_hours*m.targets.symbols.length&&
      high.length>0&&low.length>0&&interval[1]<0,
    selected_n:high.length,selected_event_rate:high.length?average(high.map(r=>r.y)):null,
    selected_false_alarms:high.length-high.filter(r=>r.y===1).length,
    missed_events:low.filter(r=>r.y===1).length,unselected_n:low.length,
    high_risk_coverage:coverage,
    limitations:["No independent attestation of forecast submission timestamps was checked by this offline evaluator",
      "Descriptive resampling is not a correction for adaptive research or correlated regime shocks",
      "No price direction, allocation, realized transaction costs or crisis protective performance"],
  };
}
