import {normalizeEyeMacroCalendar,emptyEyeMacroCalendar,type EyeMacroCalendar} from "@/domain/eye-macro-calendar";
import type {EyeOfficialMacroDesk} from "@/domain/eye-official-macro";
import {normalizeEyeMacroStatistics,emptyEyeMacroStatistics,
  EYE_MACRO_SERIES_IDS,type EyeMacroStatistics} from "@/domain/eye-macro-statistics";

/** Read-only public BLS adapter. No API keys, order execution or stored market consensus.
 * BLS current data may include revisions and are NOT first-release vintages.
 */
const CALENDAR="https://www.bls.gov/schedule/news_release/bls.ics";
const SERIES="https://api.bls.gov/publicAPI/v1/timeseries/data/";
const DEADLINE=7000,MAX_CALENDAR=800000,MAX_DATA=500000;
const CACHE_MS=12*60000;
const unavailable=():EyeOfficialMacroDesk=>({
  source:"US_BLS",fetchedAt:0,calendar:emptyEyeMacroCalendar(),
  statistics:emptyEyeMacroStatistics(),consensusSource:null,
  consensusStatus:"NO_VERIFIED_PRERELEASE_CONSENSUS"
});
let cache:{until:number;data:EyeOfficialMacroDesk}|null=null;
let pending:Promise<EyeOfficialMacroDesk>|null=null;
async function loadCalendar():Promise<EyeMacroCalendar>{
  try {
    const response=await fetch(CALENDAR,{
      cache:"no-store",signal:AbortSignal.timeout(DEADLINE),
      headers:{"Accept":"*/*","User-Agent":"VETO-EYE-Source-QA/1.0"}
    });
    if(!response.ok){
      console.warn("[VETO_EYE_BLS_CALENDAR] upstream_http",response.status);
      return emptyEyeMacroCalendar();
    }
    const raw=await response.text();
    if(raw.length>MAX_CALENDAR){
      console.warn("[VETO_EYE_BLS_CALENDAR] oversized_response",raw.length);
      return emptyEyeMacroCalendar();
    }
    const normalized=normalizeEyeMacroCalendar(raw,Date.now());
    if(normalized.state==="UNAVAILABLE"){
      console.warn("[VETO_EYE_BLS_CALENDAR] invalid_format",raw.length);
    }else if(normalized.state==="EMPTY"){
      console.warn("[VETO_EYE_BLS_CALENDAR] no_release_in_current_window",raw.length);
    }
    return normalized;
  }catch(error){
    const kind=error instanceof Error?error.name:"unknown";
    console.warn("[VETO_EYE_BLS_CALENDAR] fetch_failed",kind);
    return emptyEyeMacroCalendar();
  }
}
async function loadStatistics():Promise<EyeMacroStatistics>{
  try{
    const response=await fetch(SERIES,{
      method:"POST",cache:"no-store",signal:AbortSignal.timeout(DEADLINE),
      headers:{"Content-Type":"application/json","Accept":"application/json",
        "User-Agent":"VETO-EYE/1.0 official macro research"},
      body:JSON.stringify({seriesid:EYE_MACRO_SERIES_IDS})
    });
    if(!response.ok)return emptyEyeMacroStatistics();
    const raw=await response.text();
    if(raw.length>MAX_DATA)return emptyEyeMacroStatistics();
    return normalizeEyeMacroStatistics(JSON.parse(raw) as unknown,Date.now());
  }catch{return emptyEyeMacroStatistics();}
}
async function load():Promise<EyeOfficialMacroDesk>{
  const [calendar,statistics]=await Promise.all([loadCalendar(),loadStatistics()]);
  return {source:"US_BLS",fetchedAt:Date.now(),calendar,statistics,
    consensusSource:null,consensusStatus:"NO_VERIFIED_PRERELEASE_CONSENSUS"};
}
export async function readEyeOfficialMacroDesk():Promise<EyeOfficialMacroDesk>{
  const now=Date.now();
  if(cache&&cache.until>now)return cache.data;
  if(pending)return pending;
  pending=load().catch(unavailable).then(data=>{
    const allSourcesAvailable=data.calendar.state!=="UNAVAILABLE"&&
      data.statistics.status!=="UNAVAILABLE";
    // Do not cache a partial source outage for the full normal TTL.
    cache={data,until:Date.now()+(allSourcesAvailable?CACHE_MS:45000)};
    return data;
  }).finally(()=>{pending=null;});
  return pending;
}
