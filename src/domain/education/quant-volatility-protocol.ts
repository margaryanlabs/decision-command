/**
 * VETO ACADEMY / QUANT 010 — a fixed-protocol description of next-bar absolute
 * returns grouped by a PAST-ONLY realised-volatility label.
 *
 * This is not a trading signal, regime predictor, significance test, or proof
 * of alpha. "High" merely means trailing dispersion exceeded a median fixed
 * on an earlier period. No position, direction, or order is inferred.
 */
import {DataValidationError,type CsvSeries} from "./research-lab.ts";

export const QUANT_PROTOCOL = Object.freeze({
  trainFraction:0.60,
  minimumRows:140,
  maximumRows:5000,
  blockSize:10,
  bootstrapReplicates:400,
  bootstrapSeed:42,
  confidencePercent:90,
} as const);
export type QuantLookback = 10|20|40;
export type QuantVerdict = "DESCRIPTIVE_ONLY"|"INSUFFICIENT_GROUPS";
export type QuantSample = {
  featureTime:number;
  labelTime:number;
  trailingVolPercent:number;
  nextAbsoluteReturnPercent:number;
  regime:"HIGH"|"LOW";
};
export type QuantGroup = {count:number;meanNextAbsPercent:number|null};
export type QuantResult = {
  verdict:QuantVerdict;
  provenance:CsvSeries["kind"];
  dataLabel:string;
  observations:number;
  candleIntervalMs:number;
  lookback:QuantLookback;
  trainBoundary:number;
  trainObservations:number;
  testObservations:number;
  trainingThresholdPercent:number;
  trainVolatilitySamples:number;
  oosStartIso:string;
  oosEndIso:string;
  high:QuantGroup;
  low:QuantGroup;
  meanDifferencePercentPoints:number|null;
  blockResampledExploratoryRange90: {lower:number;upper:number;validReplicates:number}|null;
  bootstrapAssumption:"CIRCULAR_BLOCK_BOOTSTRAP_10_OOS_PAIRS" ;
  samples:QuantSample[];
  methodology:"PAST_ONLY_FIXED_TRAIN_MEDIAN_NEXT_ABS_RETURN";
  validation:"NOT_STATISTICALLY_VALIDATED";
  dataAuthenticity:"NOT_VERIFIED";
};

function isFinitePositive(value:number){return Number.isFinite(value)&&value>0;}
function median(values:readonly number[]):number{
  if(values.length===0)throw new DataValidationError("No training volatility to fit");
  const sorted=[...values].sort((a,b)=>a-b);
  const i=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[i]!:(sorted[i-1]!+sorted[i]!)/2;
}
function quantile(sorted:readonly number[],q:number):number{
  const position=(sorted.length-1)*q,lower=Math.floor(position),upper=Math.ceil(position);
  return sorted[lower]!+(sorted[upper]!-sorted[lower]!)*(position-lower);
}
function classifySamples(samples:readonly QuantSample[]){
  const high=samples.filter(s=>s.regime==="HIGH"),low=samples.filter(s=>s.regime==="LOW");
  const mean=(list:typeof high)=>list.length
    ?list.reduce((sum,s)=>sum+s.nextAbsoluteReturnPercent,0)/list.length:null;
  const hi=mean(high),lo=mean(low);
  return {
    high:{count:high.length,meanNextAbsPercent:hi},
    low:{count:low.length,meanNextAbsPercent:lo},
    difference:hi===null||lo===null?null:hi-lo
  };
}
function blockBootstrapRange(samples:readonly QuantSample[]):QuantResult["blockResampledExploratoryRange90"]{
  if(samples.length<30)return null;
  const n=samples.length,replicates:number[]=[];
  // Small, fast deterministic PRNG; not cryptographic. Reproducibility only.
  let seed=QUANT_PROTOCOL.bootstrapSeed>>>0;
  const nextInt=(max:number)=>{
    seed=(Math.imul(1664525,seed)+1013904223)>>>0;
    return Math.floor((seed/4294967296)*max);
  };
  for(let b=0;b<QUANT_PROTOCOL.bootstrapReplicates;b++){
    const draw:QuantSample[]=[];
    while(draw.length<n){
      const start=nextInt(n);
      for(let j=0;j<QUANT_PROTOCOL.blockSize&&draw.length<n;j++)draw.push(samples[(start+j)%n]!);
    }
    const group=classifySamples(draw);
    if(group.high.count>=5&&group.low.count>=5&&group.difference!==null)replicates.push(group.difference);
  }
  if(replicates.length<100)return null;
  replicates.sort((a,b)=>a-b);
  return {lower:quantile(replicates,.05),upper:quantile(replicates,.95),validReplicates:replicates.length};
}

export function runQuantVolatilityProtocol(series:CsvSeries,lookback:QuantLookback):QuantResult{
  if(![10,20,40].includes(lookback))throw new DataValidationError("Lookback must be 10, 20 or 40 bars");
  if(!series||!Array.isArray(series.rows))throw new DataValidationError("Missing price observations");
  const rows=series.rows,n=rows.length;
  if(n<QUANT_PROTOCOL.minimumRows||n>QUANT_PROTOCOL.maximumRows)throw new DataValidationError("Expected 140–5000 observations");
  if(!["uploaded","synthetic","venue"].includes(series.kind))throw new DataValidationError("Unrecognised data source");
  if(!rows.every(r=>Number.isFinite(r.time)&&isFinitePositive(r.close)))throw new DataValidationError("Non-finite or non-positive close");
  const interval=rows[1]!.time-rows[0]!.time;
  if(!Number.isSafeInteger(interval)||interval<60_000||interval>31*86400000)
    throw new DataValidationError("Invalid or unsupported regular candle interval");
  for(let i=1;i<n;i++)if(rows[i]!.time-rows[i-1]!.time!==interval)
    throw new DataValidationError("Irregular or missing bars; research fails closed");
  const returns=new Array<number>(n).fill(0);
  for(let i=1;i<n;i++){
    returns[i]=Math.log(rows[i]!.close/rows[i-1]!.close);
    if(!Number.isFinite(returns[i]))throw new DataValidationError("Invalid log-return");
  }
  // Feature at t uses returns [t-lookback+1..t] only; future outcome is |r[t+1]|.
  const vols=new Array<number>(n).fill(0);
  for(let t=lookback;t<n;t++){
    let sum=0,squares=0;
    for(let j=t-lookback+1;j<=t;j++){sum+=returns[j]!;squares+=returns[j]!*returns[j]!;}
    const mean=sum/lookback;
    vols[t]=100*Math.sqrt(Math.max(0,squares/lookback-mean*mean));
  }
  const boundary=Math.floor(n*QUANT_PROTOCOL.trainFraction);
  // Threshold exclusively from training-era FEATURES. No future return labels
  // enter the threshold; no test-era returns enter its calibration.
  if(boundary<lookback+30||n-boundary<40)throw new DataValidationError("Insufficient distinct training/test periods");
  const threshold=median(vols.slice(lookback,boundary));
  const samples:QuantSample[]=[];
  for(let t=boundary;t<n-1;t++){
    samples.push({
      featureTime:rows[t]!.time,
      labelTime:rows[t+1]!.time,
      trailingVolPercent:vols[t]!,
      nextAbsoluteReturnPercent:Math.abs(returns[t+1]!)*100,
      regime:vols[t]!>threshold?"HIGH":"LOW",
    });
  }
  const groups=classifySamples(samples);
  const verdict=groups.high.count>=10&&groups.low.count>=10?"DESCRIPTIVE_ONLY":"INSUFFICIENT_GROUPS";
  return {
    verdict,provenance:series.kind,dataLabel:series.label.slice(0,110),
    observations:n,candleIntervalMs:interval,
    lookback,trainBoundary:boundary,trainObservations:boundary,testObservations:samples.length,
    trainingThresholdPercent:threshold,trainVolatilitySamples:boundary-lookback,
    oosStartIso:new Date(rows[boundary]!.time).toISOString(),
    oosEndIso:new Date(rows[n-1]!.time).toISOString(),
    high:groups.high,low:groups.low,
    meanDifferencePercentPoints:verdict==="DESCRIPTIVE_ONLY"?groups.difference:null,
    blockResampledExploratoryRange90:verdict==="DESCRIPTIVE_ONLY"?blockBootstrapRange(samples):null,
    bootstrapAssumption:"CIRCULAR_BLOCK_BOOTSTRAP_10_OOS_PAIRS",
    samples,methodology:"PAST_ONLY_FIXED_TRAIN_MEDIAN_NEXT_ABS_RETURN",
    validation:"NOT_STATISTICALLY_VALIDATED",dataAuthenticity:"NOT_VERIFIED",
  };
}

export function formatQuantResearchMemo(result:QuantResult,holdoutReused:boolean,notes:string):string {
  const lines=[
    "# VETO ACADEMY — QUANTITATIVE LAB 010 / NON-VALIDATED RESEARCH",
    "",
    "Source category: "+result.provenance,
    "Label: "+result.dataLabel.replace(/[\r\n]/g," ").slice(0,110),
    "Exchange provenance authenticated: NO",
    "Protocol: "+result.methodology,
    "Lookback bars: "+result.lookback,
    "Train observations: "+result.trainObservations,
    "OOS evaluated pairs: "+result.testObservations,
    "Train-only median threshold (% per bar): "+result.trainingThresholdPercent,
    "OOS first signal time (UTC): "+result.oosStartIso,
    "OOS last outcome time (UTC): "+result.oosEndIso,
    "HIGH count / mean next abs return (%): "+result.high.count+" / "+String(result.high.meanNextAbsPercent),
    "LOW count / mean next abs return (%): "+result.low.count+" / "+String(result.low.meanNextAbsPercent),
    "Descriptive HIGH minus LOW (% points): "+String(result.meanDifferencePercentPoints),
    "Illustrative circular-block resample 90% interval: "+JSON.stringify(result.blockResampledExploratoryRange90),
    "Holdout reuse or repeated examination: "+(holdoutReused?"YES — exploratory only":"NOT OBSERVED IN THIS PAGE SESSION; NEVER INDEPENDENTLY VERIFIED"),
    "Validation: "+result.validation,
    "Verdict: "+result.verdict,
    "",
    "## Notes (unreviewed local text)",
    (typeof notes==="string"?notes:"").slice(0,2000).replace(/[\u0000-\u001f]/g," ").trim()||"(none)",
    "",
    "## Limitations",
    "Observational grouping; next absolute price change, not directional forecasting or trading performance.",
    "Median threshold fitted on earlier prices; the OOS labels are descriptive. Market regimes can shift.",
    "Circular 10-pair block resampling presumes approximate stationarity; an interval is not a hypothesis test.",
    "No selection-adjusted inference, exchange authentication, real execution costs, or causal identification.",
    "No live trading authority. File stays local unless you explicitly share it.",
    ""
  ];
  return lines.join("\n");
}
