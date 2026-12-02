/**
 * US Bureau of Labor Statistics V1 public timeseries, *current-retrieval
 * vintage*. It is not an archive of the first-publication vintage and
 * DOES NOT include third-party pre-release survey consensus.
 */
export type EyeMacroMetricId="CPI_YOY_NSA"|"UNEMPLOYMENT_SA"|"NONFARM_PAYROLL_CHANGE_SA";
export type EyeMacroMetric={
  id:EyeMacroMetricId;source:"BLS_API_V1";seriesId:string;
  titleEn:string;titleRu:string;releaseKind:"CPI"|"EMPLOYMENT";
  period:string;periodAt:number;
  value:number;unit:"PERCENT"|"THOUSAND_PERSONS";
  underlyingSeriesValue:number;
  comparisonValue:number|null;
  comparisonLabel:"PRIOR_YEAR_INDEX"|"PREVIOUS_MONTH_RATE"|"PREVIOUS_MONTH_LEVEL";
  comparisonDelta:number|null;
  adjustment:"NOT_SEASONALLY_ADJUSTED"|"SEASONALLY_ADJUSTED";
  sourceUrl:string;retrievedAt:number;
  vintage:"CURRENT_RETRIEVAL_NOT_FIRST_RELEASE";
  /** These are deliberately unavailable: BLS is not a survey-consensus vendor. */
  consensus:null;surprise:null;consensusStatus:"NO_VERIFIED_PRERELEASE_CONSENSUS";
};
export type EyeMacroStatistics={
  source:"BLS_API_V1";status:"OBSERVED"|"PARTIAL"|"UNAVAILABLE";
  retrievedAt:number;metrics:EyeMacroMetric[];
  note:"CURRENT_RETRIEVAL_MAY_CONTAIN_REVISIONS";
};
const RELEASE_NOTE="CURRENT_RETRIEVAL_MAY_CONTAIN_REVISIONS" as const;
const SERIES={
  CPI_YOY_NSA:{seriesId:"CUUR0000SA0",releaseKind:"CPI",
    en:"US CPI inflation, year on year (NSA)",ru:"Инфляция CPI США, год к году (без сезонной корректировки)",
    adjustment:"NOT_SEASONALLY_ADJUSTED",unit:"PERCENT",comparisonLabel:"PRIOR_YEAR_INDEX"},
  UNEMPLOYMENT_SA:{seriesId:"LNS14000000",releaseKind:"EMPLOYMENT",
    en:"US unemployment rate (SA)",ru:"Безработица США (сезонно скорректировано)",
    adjustment:"SEASONALLY_ADJUSTED",unit:"PERCENT",comparisonLabel:"PREVIOUS_MONTH_RATE"},
  NONFARM_PAYROLL_CHANGE_SA:{seriesId:"CES0000000001",releaseKind:"EMPLOYMENT",
    en:"US nonfarm payroll change, thousands (SA)",ru:"Изменение занятости вне сельского хозяйства, тыс. (SA)",
    adjustment:"SEASONALLY_ADJUSTED",unit:"THOUSAND_PERSONS",comparisonLabel:"PREVIOUS_MONTH_LEVEL"}
} as const;
export const EYE_MACRO_SERIES_IDS=Object.values(SERIES).map(item=>item.seriesId);
const obj=(v:unknown):Record<string,unknown>=>v&&typeof v==="object"&&!Array.isArray(v)
  ?v as Record<string,unknown>:{};
const val=(v:unknown)=>typeof v==="string"||typeof v==="number"?Number(v):NaN;
type Monthly={period:string;year:number;month:number;value:number;periodAt:number};
function monthOffset(year:number,month:number,delta:number):string{
  const d=new Date(Date.UTC(year,month-1+delta,1));
  return d.getUTCFullYear()+"-"+String(d.getUTCMonth()+1).padStart(2,"0");
}
function parseMonthly(raw:unknown,now:number):Monthly[]|null{
  if(!Array.isArray(raw)||raw.length>45)return null;
  const output:Monthly[]=[],seen=new Set<string>();
  for(const item of raw){
    const row=obj(item),year=val(row["year"]),period=row["period"];
    if(!Number.isSafeInteger(year)||year<1990||year>2100||
      typeof period!=="string"||!/^(?:M0[1-9]|M1[0-2])$/.test(period))continue;
    const month=Number(period.slice(1)),rawValue=row["value"];
    const at=Date.UTC(year,month-1,1);
    if(at>Date.UTC(new Date(now).getUTCFullYear(),new Date(now).getUTCMonth(),1))
      return null;
    const key=monthOffset(year,month,0);
    if(seen.has(key))return null;
    seen.add(key);
    // An official BLS "-" is an unavailable observation (e.g. 2025 lapse in
    // appropriations); it must never become zero or poison other valid months.
    if(rawValue==="-")continue;
    if(typeof rawValue!=="string"&&typeof rawValue!=="number")return null;
    if(rawValue==="")return null;
    const value=val(rawValue);
    if(!Number.isFinite(value)||Math.abs(value)>1e9)return null;
    output.push({period:key,year,month,value,periodAt:at});
  }
  return output.sort((a,b)=>b.periodAt-a.periodAt);
}
export const emptyEyeMacroStatistics=():EyeMacroStatistics=>({
  source:"BLS_API_V1",status:"UNAVAILABLE",retrievedAt:0,metrics:[],note:RELEASE_NOTE
});
function metricOf(
  id:EyeMacroMetricId,
  rows:Monthly[],now:number
):EyeMacroMetric|null{
  const spec=SERIES[id],lag=id==="CPI_YOY_NSA"?-12:-1;
  // Missing official reference-month data may prevent calculating latest CPI
  // YoY. Fall back to the latest period with an actually observed comparison.
  // Do not impute the unavailable month or present an invented October YoY.
  const first=rows.find(candidate=>{
    if(candidate.periodAt<now-6*31*86400000)return false;
    const previous=rows.find(row=>row.period===monthOffset(
      candidate.year,candidate.month,lag));
    return previous!==undefined&&(id!=="CPI_YOY_NSA"||previous.value>0);
  });
  if(!first)return null;
  const old=rows.find(row=>row.period===monthOffset(first.year,first.month,lag));
  if(!old)return null;
  let value:number,comparisonDelta:number;
  if(id==="CPI_YOY_NSA"){
    value=100*(first.value/old.value-1);
    comparisonDelta=value;
  }else if(id==="UNEMPLOYMENT_SA"){
    value=first.value;
    comparisonDelta=first.value-old.value;
  }else{
    value=first.value-old.value;
    comparisonDelta=value;
  }
  if(!Number.isFinite(value)||!Number.isFinite(comparisonDelta))return null;
  return {
    id,source:"BLS_API_V1",seriesId:spec.seriesId,
    titleEn:spec.en,titleRu:spec.ru,releaseKind:spec.releaseKind,
    period:first.period,periodAt:first.periodAt,value,unit:spec.unit,
    underlyingSeriesValue:first.value,comparisonValue:old.value,
    comparisonLabel:spec.comparisonLabel,comparisonDelta,
    adjustment:spec.adjustment,
    sourceUrl:"https://data.bls.gov/timeseries/"+spec.seriesId,
    retrievedAt:now,vintage:"CURRENT_RETRIEVAL_NOT_FIRST_RELEASE",
    consensus:null,surprise:null,consensusStatus:"NO_VERIFIED_PRERELEASE_CONSENSUS"
  };
}
export function normalizeEyeMacroStatistics(raw:unknown,now:number):EyeMacroStatistics{
  const unavailable=emptyEyeMacroStatistics();
  const x=obj(raw),results=x["Results"];
  // Official BLS v1 examples wrap Results in a one-item array; some
  // gateway variants expose the same series object directly.
  const series=Array.isArray(results)&&results.length===1
    ?obj(results[0])["series"]:obj(results)["series"];
  if(!Number.isSafeInteger(now)||x["status"]!=="REQUEST_SUCCEEDED"||
    !Array.isArray(series)||series.length>8)return unavailable;
  const output:EyeMacroMetric[]=[];
  const visited=new Set<string>();
  for(const item of series){
    const row=obj(item),seriesId=row["seriesID"];
    if(typeof seriesId!=="string"||visited.has(seriesId))return unavailable;
    visited.add(seriesId);
    const id=(Object.keys(SERIES) as EyeMacroMetricId[]).find(k=>SERIES[k].seriesId===seriesId);
    if(!id)continue;
    const observations=parseMonthly(row["data"],now);
    if(!observations)return unavailable;
    const metric=metricOf(id,observations,now);
    if(metric)output.push(metric);
  }
  output.sort((a,b)=>a.id.localeCompare(b.id));
  return {source:"BLS_API_V1",status:output.length===3?"OBSERVED":
    output.length?"PARTIAL":"UNAVAILABLE",
    retrievedAt:output.length?now:0,metrics:output,note:RELEASE_NOTE};
}
/** Never deserialize a fabricated consensus or versioned release history. */
export function verifyEyeMacroStatistics(raw:unknown,now:number):EyeMacroStatistics|null{
  const x=obj(raw);
  if(x["source"]!=="BLS_API_V1"||x["note"]!==RELEASE_NOTE||
    !["OBSERVED","PARTIAL","UNAVAILABLE"].includes(String(x["status"]))||
    !Array.isArray(x["metrics"])||x["metrics"].length>3)return null;
  if(x["status"]==="UNAVAILABLE")return x["retrievedAt"]===0&&x["metrics"].length===0?
    raw as EyeMacroStatistics:null;
  const received=x["retrievedAt"];
  if(typeof received!=="number"||!Number.isSafeInteger(received)||
    received>now+60000||now-received>20*60000)return null;
  const seen=new Set<string>();
  for(const item of x["metrics"]){
    const m=obj(item),id=m["id"];
    if(typeof id!=="string"||!(id in SERIES)||seen.has(id))return null;
    seen.add(id);
    const spec=SERIES[id as EyeMacroMetricId];
    const period=m["period"],periodAt=m["periodAt"];
    if(m["source"]!=="BLS_API_V1"||m["seriesId"]!==spec.seriesId||
      m["releaseKind"]!==spec.releaseKind||m["titleEn"]!==spec.en||m["titleRu"]!==spec.ru||
      m["adjustment"]!==spec.adjustment||m["unit"]!==spec.unit||
      m["comparisonLabel"]!==spec.comparisonLabel||
      m["sourceUrl"]!=="https://data.bls.gov/timeseries/"+spec.seriesId||
      m["vintage"]!=="CURRENT_RETRIEVAL_NOT_FIRST_RELEASE"||
      m["consensus"]!==null||m["surprise"]!==null||
      m["consensusStatus"]!=="NO_VERIFIED_PRERELEASE_CONSENSUS"||
      m["retrievedAt"]!==received||typeof period!=="string"||
      !/^\d{4}-(0[1-9]|1[0-2])$/.test(period)||
      typeof periodAt!=="number"||!Number.isSafeInteger(periodAt)||
      Date.parse(period+"-01T00:00:00Z")!==periodAt)return null;
    for(const field of ["value","underlyingSeriesValue","comparisonDelta","comparisonValue"]){
      const value=m[field];
      if(typeof value!=="number"||!Number.isFinite(value)||Math.abs(value)>1e9)return null;
    }
    const valNumber=m["value"] as number,underlying=m["underlyingSeriesValue"] as number;
    const comparison=m["comparisonValue"] as number,delta=m["comparisonDelta"] as number;
    const expected=id==="CPI_YOY_NSA"?100*(underlying/comparison-1):
      id==="UNEMPLOYMENT_SA"?underlying:underlying-comparison;
    const expectedDelta=id==="UNEMPLOYMENT_SA"?underlying-comparison:expected;
    if(comparison===0&&id==="CPI_YOY_NSA"||
      !Number.isFinite(expected)||Math.abs(expected-valNumber)>1e-8||
      Math.abs(delta-expectedDelta)>1e-8)return null;
  }
  if(x["status"]==="OBSERVED"&&x["metrics"].length!==3||
    x["status"]==="PARTIAL"&&(x["metrics"].length===0||x["metrics"].length===3))
    return null;
  return raw as EyeMacroStatistics;
}
