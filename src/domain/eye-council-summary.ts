/** Read-only presentation of the Council report, not an alternative model or decision engine. */
const labels={analyst:["Рыночный аналитик","Market analyst"],challenger:["Независимая проверка","Independent challenge"],investment:["Финансовая отчётность","Financial statements"],digital_assets:["Цифровые активы","Digital assets"],portfolio_risk:["Портфельный риск","Portfolio risk"],commodities:["Сырьевые рынки","Commodities"],geopolitics:["Геополитика","Geopolitics"],equities:["Фондовый рынок","Equities"],synthesizer:["Итоговый вывод","Synthesis"]} as const;
export type EyeCouncilStage={role:string;status:string;text:string|null;response_id?:string|null};
export function eyeCouncilRole(role:string,ru:boolean):string{
  return Object.hasOwn(labels,role)?labels[role as keyof typeof labels][ru?0:1]:(ru?"Исследователь":"Researcher");
}
export function summarizeEyeCouncil(status:string,stages:readonly EyeCouncilStage[]){
  const unique=new Set(stages.map(s=>s.role));
  const known=stages.length>=3&&stages.length<=9&&unique.size===stages.length&&stages.every(s=>Object.hasOwn(labels,s.role));
  const core=["analyst","challenger","synthesizer"].every(r=>unique.has(r));
  const completed=stages.filter(s=>s.status==="COMPLETED"&&typeof s.text==="string"&&s.text.trim().length>0);
  const synthesis=completed.find(s=>s.role==="synthesizer");
  const complete=known&&core&&status==="COMPLETED"&&completed.length===stages.length&&!!synthesis;
  const providerReceipts=completed.filter(s=>typeof s.response_id==="string"&&s.response_id.trim().length>0).length;
  return {complete,completed:completed.length,total:stages.length,providerReceipts,synthesis:complete?synthesis!.text:null,specialists:stages.filter(s=>s.role!=="synthesizer")};
}

type Observation={id:string;status:string;source:string;period:string|null;value:number|null;unit:string|null;detail:string|null;sourceUrl:string|null};
type Headline={id:string;title:string;source:string;url:string;observedAt:string;clock:string};
export type EyeCouncilReport={archive_status?:"SAVED"|"NOT_CONFIGURED";geopolitics?:{status:string;headlines:Headline[]};status:string;run_id:string;evidence_hash:string;model:string;decision:"WAIT";observations:Observation[];stages:EyeCouncilStage[]};
const record=(x:unknown):Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:{};
const string=(x:unknown,max=512):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=max;
const nullable=(x:unknown,max=512):x is string|null=>x===null||string(x,max);
const https=(x:unknown):x is string=>{
  if(!string(x,2048))return false;
  try{const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/i.test(u.hostname)&&!/\.(?:local|internal|localhost|test|invalid)$/i.test(u.hostname);}catch{return false;}
};
const unique=(rows:Record<string,unknown>[],key:string)=>new Set(rows.map(r=>r[key])).size===rows.length;
export function readEyeCouncilReport(raw:unknown):EyeCouncilReport|null{
  const x=record(raw);
  if(x["schema"]!=="veto-research-council/v1"||x["decision"]!=="WAIT"||x["authorizes_trade"]!==false||!["COMPLETED","INCOMPLETE"].includes(String(x["status"]))||!string(x["run_id"],36)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x["run_id"])||!string(x["evidence_hash"],64)||!/^[0-9a-f]{64}$/i.test(x["evidence_hash"])||!string(x["model"],160)||!Array.isArray(x["observations"])||x["observations"].length<3||x["observations"].length>32||!Array.isArray(x["stages"])||x["stages"].length<3||x["stages"].length>9)return null;
  const observations=x["observations"].map(record),stages=x["stages"].map(record);
  if(!unique(observations,"id")||!unique(stages,"role"))return null;
  if(observations.some(o=>!string(o["id"],64)||!["OBSERVED","UNAVAILABLE","NOT_REQUESTED"].includes(String(o["status"]))||!string(o["source"],160)||!nullable(o["period"])||!nullable(o["unit"])||!nullable(o["detail"])||!(o["value"]===null||typeof o["value"]==="number"&&Number.isFinite(o["value"]))||!(o["sourceUrl"]===null||https(o["sourceUrl"]))||(o["status"]==="OBSERVED"&&(!https(o["sourceUrl"])||typeof o["value"]!=="number"||!string(o["period"])))))return null;
  if(stages.some(s=>!string(s["role"],40)||!Object.hasOwn(labels,s["role"])||!["COMPLETED","UNAVAILABLE","BLOCKED"].includes(String(s["status"]))||!(s["status"]==="COMPLETED"?string(s["text"],10000):s["text"]===null)))return null;
  const ids=stages.filter(s=>s["response_id"]!==undefined);
  if(ids.some(s=>s["status"]==="COMPLETED"?!string(s["response_id"],160):s["response_id"]!==null))return null;
  const providerIds=ids.filter(s=>s["status"]==="COMPLETED");
  if(!unique(providerIds,"response_id"))return null;
  const report=summarizeEyeCouncil(String(x["status"]),stages as unknown as EyeCouncilStage[]);
  if(!["analyst","challenger","synthesizer"].every(role=>stages.some(s=>s["role"]===role))||(x["status"]==="COMPLETED"&&!report.complete))return null;
  if(x["archive_status"]!==undefined&&x["archive_status"]!=="SAVED"&&x["archive_status"]!=="NOT_CONFIGURED")return null;
  const geo=record(x["geopolitics"]);
  if(x["geopolitics"]!==undefined){
    if(!["NOT_REQUESTED","UNAVAILABLE","EMPTY","OBSERVED"].includes(String(geo["status"]))||!Array.isArray(geo["headlines"])||geo["headlines"].length>20)return null;
    const headlines=geo["headlines"].map(record);
    if(!unique(headlines,"id")||(geo["status"]==="OBSERVED")!==(headlines.length>0)||headlines.some(h=>!string(h["id"],64)||!string(h["title"],512)||!string(h["source"],160)||!https(h["url"])||!string(h["observedAt"],64)||!Number.isFinite(Date.parse(h["observedAt"]))||!["PUBLISHER_PUBLISHED","INDEX_FIRST_SEEN"].includes(String(h["clock"]))))return null;
  }
  return x as unknown as EyeCouncilReport;
}

type EyeHeadlineSampleDelta={state:"UNAVAILABLE"|"SAMPLE_COMPARISON";before_count:number|null;after_count:number|null;added:number|null;absent:number|null;retained:number|null;changed:number|null};
export type EyeMemoryComparison={schema:"veto-eye/memory-comparison/v1";before_run_id:string;after_run_id:string;before_finished_at:string;after_finished_at:string;same_evidence_hash:boolean;headline_sample?:EyeHeadlineSampleDelta;rows:{id:string;state:"UNAVAILABLE"|"INCOMPARABLE"|"OLDER_PERIOD_RETURNED"|"UNCHANGED"|"SAME_PERIOD_VALUE_CHANGED"|"NEW_PERIOD";delta:number|null;unit:string|null;before_period:string|null;after_period:string|null}[];decision:"WAIT";authorizes_trade:false};
export function readEyeMemoryComparison(raw:unknown,before:string,after:string):EyeMemoryComparison|null{
  const x=record(raw);
  if(before===after||x["schema"]!=="veto-eye/memory-comparison/v1"||x["before_run_id"]!==before||x["after_run_id"]!==after||x["decision"]!=="WAIT"||x["authorizes_trade"]!==false||typeof x["same_evidence_hash"]!=="boolean"||!string(x["before_finished_at"],64)||!string(x["after_finished_at"],64)||!Number.isFinite(Date.parse(x["before_finished_at"]))||!Number.isFinite(Date.parse(x["after_finished_at"]))||Date.parse(x["before_finished_at"])>Date.parse(x["after_finished_at"])||!Array.isArray(x["rows"])||x["rows"].length<1||x["rows"].length>38)return null;
  const rows=x["rows"].map(record);
  if(!unique(rows,"id"))return null;
  for(const row of rows){
    const state=row["state"],delta=row["delta"],a=row["before_period"],b=row["after_period"];
    if(!string(row["id"],64)||!nullable(a,64)||!nullable(b,64)||!nullable(row["unit"],64))return null;
    if(state==="UNCHANGED"||state==="SAME_PERIOD_VALUE_CHANGED"||state==="NEW_PERIOD"){
      if(typeof delta!=="number"||!Number.isFinite(delta)||!string(a,64)||!string(b,64)||!string(row["unit"],64))return null;
      if(state==="UNCHANGED"&&(delta!==0||a!==b)||state==="SAME_PERIOD_VALUE_CHANGED"&&(delta===0||a!==b)||state==="NEW_PERIOD"&&a>=b)return null;
    }else if(!["UNAVAILABLE","INCOMPARABLE","OLDER_PERIOD_RETURNED"].includes(String(state))||delta!==null||row["unit"]!==null)return null;
  }
  if(x["headline_sample"]!==undefined){
    const sample=record(x["headline_sample"]),keys=["before_count","after_count","added","absent","retained","changed"] as const;
    if(sample["state"]==="UNAVAILABLE"){
      if(keys.some(k=>sample[k]!==null))return null;
    }else if(sample["state"]==="SAMPLE_COMPARISON"){
      if(keys.some(k=>typeof sample[k]!=="number"||!Number.isSafeInteger(sample[k])||Number(sample[k])<0||Number(sample[k])>20))return null;
      if(Number(sample["before_count"])!==Number(sample["absent"])+Number(sample["retained"])||
         Number(sample["after_count"])!==Number(sample["added"])+Number(sample["retained"])||
         Number(sample["changed"])>Number(sample["retained"]))return null;
    }else return null;
  }
  return x as unknown as EyeMemoryComparison;
}
