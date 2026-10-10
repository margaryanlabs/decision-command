/** Strict read-only public admissions for H017. No validation/trade authority. */
export type H017Sample={
  forecastTs:string;outcomeTs:string;status:"SCORED"|"GAP_CENSORED"|"MISSED_WORKER_CENSORED";
  actualAbsBps:number|null;baselineBps:number;challengerBps:number;
  deltaBps2:number|null;
};
export type H017Report={
  schemaVersion:1;experimentKey:string;sourceRunKey:string;
  protocol:"financial-frontier-h017-v1";
  hypothesis:"H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32";
  symbol:"BTC";
  sourceClass:"VETO_FEATURE_SNAPSHOTS_UNVERIFIED";
  preregisteredAt:string;
  primaryMetric:"PAIRED_MSE_OF_NEXT_ABS_LOG_RETURN_BPS";
  metricDirection:"HIGHER_DELTA_FAVORS_CHALLENGER";
  baselineWindow:32;challengerWindow:8;
  minScoredForecasts:1000;minObservationDays:7;
  sourceAuthenticity:"NOT_INDEPENDENTLY_ATTESTED";
  researchAuthority:"NOT_VALIDATED";liveTradingEnabled:false;
  forecastCount:number;scoredCount:number;censoredCount:number;missedWorkerCount:number;
  meanBaselineSquaredErrorBps2:number|null;
  meanChallengerSquaredErrorBps2:number|null;
  observedDeltaBps2:number|null;lastForecastTs:string|null;
  recentResults:H017Sample[];
  lastFrozenForecast:null|{
    forecastTs:string;referencePrice:number;baselineBps:number;challengerBps:number;
  };
};
const obj=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const finite=(x:unknown):x is number=>typeof x==="number"&&Number.isFinite(x);
const validTime=(x:unknown):x is string=>typeof x==="string"&&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(x)&&Number.isFinite(Date.parse(x));
const nat=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>=0;
const canNull=(x:unknown)=>x===null||finite(x);
export function parseH017Report(value:unknown):H017Report{
  if(!obj(value)||value["schemaVersion"]!==1||
    value["protocol"]!=="financial-frontier-h017-v1"||
    value["hypothesis"]!=="H017_BTC_VOLATILITY_ADAPTIVE_8_VS_32"||
    value["researchAuthority"]!=="NOT_VALIDATED"||
    value["liveTradingEnabled"]!==false||
    value["sourceAuthenticity"]!=="NOT_INDEPENDENTLY_ATTESTED"||
    value["sourceClass"]!=="VETO_FEATURE_SNAPSHOTS_UNVERIFIED"||
    value["symbol"]!=="BTC"||
    typeof value["experimentKey"]!=="string"||!value["experimentKey"]||
    typeof value["sourceRunKey"]!=="string"||!value["sourceRunKey"]||
    !validTime(value["preregisteredAt"])||
    value["primaryMetric"]!=="PAIRED_MSE_OF_NEXT_ABS_LOG_RETURN_BPS"||
    value["metricDirection"]!=="HIGHER_DELTA_FAVORS_CHALLENGER"||
    value["baselineWindow"]!==32||value["challengerWindow"]!==8||
    value["minScoredForecasts"]!==1000||value["minObservationDays"]!==7||
    !nat(value["forecastCount"])||!nat(value["scoredCount"])||!nat(value["censoredCount"])||!nat(value["missedWorkerCount"])||
    Number(value["missedWorkerCount"])>Number(value["censoredCount"])||
    Number(value["scoredCount"])+Number(value["censoredCount"])>Number(value["forecastCount"])||
    !canNull(value["meanBaselineSquaredErrorBps2"])||
    !canNull(value["meanChallengerSquaredErrorBps2"])||
    !canNull(value["observedDeltaBps2"])||
    (value["lastForecastTs"]!==null&&!validTime(value["lastForecastTs"]))||
    !Array.isArray(value["recentResults"])||value["recentResults"].length>120)
    throw new Error("H017_PROTOCOL_MISMATCH");
  if(value["scoredCount"]===0&&(
    value["meanBaselineSquaredErrorBps2"]!==null||
    value["meanChallengerSquaredErrorBps2"]!==null||
    value["observedDeltaBps2"]!==null))
    throw new Error("H017_UNSCORED_MUST_NOT_HAVE_METRICS");
  if(Number(value["scoredCount"])>0&&(!finite(value["meanBaselineSquaredErrorBps2"])||
     !finite(value["meanChallengerSquaredErrorBps2"])||
     !finite(value["observedDeltaBps2"])||
     value["meanBaselineSquaredErrorBps2"]<0||
     value["meanChallengerSquaredErrorBps2"]<0))
    throw new Error("H017_BAD_METRIC");
  if((value["forecastCount"]===0&&value["lastFrozenForecast"]!==null)||
    (Number(value["forecastCount"])>0&&!obj(value["lastFrozenForecast"])))
    throw new Error("H017_MISSING_LAST_FORECAST");
  if(obj(value["lastFrozenForecast"])){
    const z=value["lastFrozenForecast"];
    if(!validTime(z["forecastTs"])||!finite(z["referencePrice"])||
      z["referencePrice"]<=0||!finite(z["baselineBps"])||z["baselineBps"]<0||
      !finite(z["challengerBps"])||z["challengerBps"]<0||
      Date.parse(z["forecastTs"])<=Date.parse(value["preregisteredAt"] as string))
      throw new Error("H017_INVALID_FROZEN_FORECAST");
  }
  let previous=0,scoredWindow=0,censoredWindow=0;
  const recentResults:H017Sample[]=value["recentResults"].map((v:unknown)=>{
    if(!obj(v)||!validTime(v["forecastTs"])||!validTime(v["outcomeTs"])||
      (v["status"]!=="SCORED"&&v["status"]!=="GAP_CENSORED"&&v["status"]!=="MISSED_WORKER_CENSORED")||
      !finite(v["baselineBps"])||v["baselineBps"]<0||
      !finite(v["challengerBps"])||v["challengerBps"]<0)
      throw new Error("H017_INVALID_OUTCOME");
    const at=Date.parse(v["outcomeTs"]),pred=Date.parse(v["forecastTs"]);
    if(at<=pred||pred<=Date.parse(value["preregisteredAt"] as string)||
      at<previous||Number.isNaN(at))throw new Error("H017_OUTCOME_CHRONOLOGY");
    if(v["status"]==="SCORED"){
      if(!finite(v["actualAbsBps"])||v["actualAbsBps"]<0||
        !finite(v["deltaBps2"]))throw new Error("H017_UNSCORED_OUTCOME");
      scoredWindow++;
    }else{
      if(v["actualAbsBps"]!==null||v["deltaBps2"]!==null)
        throw new Error("H017_CENSORED_OUTCOME_MUST_HAVE_NO_METRIC");
      censoredWindow++;
    }
    previous=at;
    return {
      forecastTs:v["forecastTs"] as string,outcomeTs:v["outcomeTs"] as string,
      status:v["status"] as H017Sample["status"],
      actualAbsBps:v["actualAbsBps"] as number|null,
      baselineBps:v["baselineBps"] as number,
      challengerBps:v["challengerBps"] as number,
      deltaBps2:v["deltaBps2"] as number|null,
    };
  });
  if(scoredWindow>Number(value["scoredCount"])||censoredWindow>Number(value["censoredCount"]))
    throw new Error("H017_WINDOW_COUNT_MISMATCH");
  return {...value,recentResults} as H017Report;
}
export type H017Stage="AWAITING_REGISTRATION"|"WARMING_UP"|"COLLECTING"|"DESCRIPTIVE_ONLY"|"DATA_QUALITY_HOLD";
export function h017Review(s:H017Report|null,now=Date.now()){
  if(!s)return {stage:"AWAITING_REGISTRATION" as H017Stage,days:0,eligible:false,allowedToClaimEdge:false};
  const days=Math.max(0,(now-Date.parse(s.preregisteredAt))/86400000);
  const stage:H017Stage=s.forecastCount===0?"WARMING_UP":
    s.missedWorkerCount>0?"DATA_QUALITY_HOLD":
    s.scoredCount<s.minScoredForecasts||days<s.minObservationDays?
    "COLLECTING":"DESCRIPTIVE_ONLY";
  return {stage,days,eligible:stage==="DESCRIPTIVE_ONLY",allowedToClaimEdge:false};
}
