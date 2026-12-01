/** On-demand parallel research workers, with evidence-based synthesis.
 * No trading authority, no model execution, no account or credential inputs. */
export type EyeWorkerId = "MACRO" | "RATES" | "FX" | "ISSUER";
export type EyeWorkerStatus = "OBSERVED" | "UNAVAILABLE" | "NOT_REQUESTED";
export type EyeWorkerReceipt = {id:EyeWorkerId;status:EyeWorkerStatus;source:string;sourceUrl:string|null;period:string|null;retrievedAt:string|null;value:number|null;unit:string|null;detail:string|null};
export type EyeResearchInput = {country:string;pair:string;ticker:string;year:number};
export type EyeResearchRun = {startedAt:number;finishedAt:number;receipts:EyeWorkerReceipt[];observed:number;requested:number;decision:"WAIT";limitations:string[]};
type Row=Record<string,unknown>;
const obj=(x:unknown):Row=>x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Row:{};
const finite=(x:unknown):number|null=>typeof x==="number"&&Number.isFinite(x)?x:null;
const str=(x:unknown):string|null=>typeof x==="string"&&x.length>0&&x.length<=240?x:null;
const sources={MACRO:"World Bank WDI",RATES:"US Treasury",FX:"ECB",ISSUER:"SEC EDGAR"} as const;
const blank=(id:EyeWorkerId,status:EyeWorkerStatus):EyeWorkerReceipt=>({id,status,source:sources[id],sourceUrl:null,period:null,retrievedAt:null,value:null,unit:null,detail:null});
function sourceLink(value:unknown,host:string):string|null{
  if(typeof value!=="string")return null;
  try{const u=new URL(value);return u.protocol==="https:"&&u.hostname===host&&!u.username&&!u.password&&!u.port?u.href:null;}catch{return null;}
}
function date(value:unknown,now:number):string|null{
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const at=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(at)&&at<=now&&new Date(at).toISOString().slice(0,10)===value?value:null;
}
function retrieved(value:unknown,now:number):string|null{
  const s=str(value);if(!s)return null;const t=Date.parse(s);
  return Number.isFinite(t)&&t>0&&t<=now+60000&&now-t<=4*3600000?new Date(t).toISOString():null;
}
export function validateEyeResearchInput(input:EyeResearchInput,now:number):boolean{
  return /^[A-Z]{3}$/.test(input.country)&&/^[A-Z]{6}$/.test(input.pair)&&
    (input.ticker===""||/^[A-Z0-9][A-Z0-9.-]{0,11}$/.test(input.ticker))&&
    Number.isInteger(input.year)&&input.year>=1990&&input.year<=new Date(now).getUTCFullYear();
}
export function readEyeWorkerReceipt(id:EyeWorkerId,raw:unknown,input:EyeResearchInput,now:number):EyeWorkerReceipt{
  const fail=blank(id,"UNAVAILABLE"),r=obj(raw);
  if(r["ok"]!==true)return fail;
  if(id==="MACRO"){
    const s=obj(r["series"]),l=obj(s["latest"]),value=finite(l["value"]),year=finite(l["year"]),url=sourceLink(s["sourceUrl"],"data.worldbank.org"),at=retrieved(s["retrievedAt"],now);
    if(r["view"]!=="series"||s["source"]!=="WORLD_BANK_WDI"||s["country"]!==input.country||s["indicator"]!=="NY.GDP.MKTP.KD.ZG"||year===null||!Number.isInteger(year)||year<1960||year>new Date(now).getUTCFullYear()||value===null||!url||!at)return fail;
    return {...fail,status:"OBSERVED",sourceUrl:url,period:String(year),retrievedAt:at,value,unit:"% GDP growth",detail:input.country};
  }
  if(id==="RATES"){
    const s=obj(r["rates"]),l=obj(s["latest"]),y=obj(l["yields"]),value=finite(y["10Y"]),period=date(l["date"],now),url=sourceLink(s["sourceUrl"],"home.treasury.gov"),at=retrieved(s["retrievedAt"],now);
    if(s["source"]!=="US_TREASURY_PAR"||s["year"]!==input.year||value===null||value< -5||value>30||!period||!period.startsWith(String(input.year))||(input.year===new Date(now).getUTCFullYear()&&now-Date.parse(period+"T00:00:00Z")>7*86400000)||!url||!at)return fail;
    return {...fail,status:"OBSERVED",sourceUrl:url,period,retrievedAt:at,value,unit:"% 10Y par yield",detail:"USD"};
  }
  if(id==="FX"){
    const s=obj(r["series"]),read=obj(r["readout"]),value=finite(read["lastClose"]),period=date(read["latestDate"],now),url=sourceLink(s["sourceUrl"],"data.ecb.europa.eu"),at=retrieved(s["retrievedAt"],now);
    if(s["source"]!=="ECB_REFERENCE"||s["kind"]!=="REFERENCE_CLOSE"||s["symbol"]!==input.pair||s["interval"]!=="1day"||value===null||value<=0||!period||now-Date.parse(period+"T00:00:00Z")>7*86400000||!url||!at)return fail;
    return {...fail,status:"OBSERVED",sourceUrl:url,period,retrievedAt:at,value,unit:input.pair.slice(3),detail:input.pair.slice(0,3)+"/"+input.pair.slice(3)};
  }
  if(!input.ticker)return blank(id,"NOT_REQUESTED");
  const list=Array.isArray(r["issuers"])?r["issuers"]:[],issuer=obj(list[0]),cik=finite(issuer["cik"]),name=str(issuer["name"]),url=sourceLink(r["sourceUrl"],"www.sec.gov");
  if(list.length!==1||issuer["symbol"]!==input.ticker||cik===null||!Number.isSafeInteger(cik)||cik<=0||cik>9999999999||!name||!url)return fail;
  return {...fail,status:"OBSERVED",sourceUrl:url,detail:input.ticker+" · "+name+" · CIK "+String(cik)};
}
export async function runEyeResearch(input:EyeResearchInput,signal:AbortSignal,fetcher:typeof fetch=fetch,clock:()=>number=Date.now):Promise<EyeResearchRun>{
  const startedAt=clock();
  if(!validateEyeResearchInput(input,startedAt))throw Error("INVALID_RESEARCH_INPUT");
  const tasks:ReadonlyArray<{id:EyeWorkerId;path:string|null}>=[
    {id:"MACRO",path:"/api/charts-world-macro?"+new URLSearchParams({view:"series",country:input.country,indicator:"NY.GDP.MKTP.KD.ZG"})},
    {id:"RATES",path:"/api/charts-us-treasury-rates?"+new URLSearchParams({year:String(input.year)})},
    {id:"FX",path:"/api/charts-multi-asset?"+new URLSearchParams({symbol:input.pair,interval:"1day"})},
    {id:"ISSUER",path:input.ticker?"/api/charts-sec-issuers?"+new URLSearchParams({symbol:input.ticker}):null}
  ];
  const controller=new AbortController(),abort=()=>controller.abort();
  if(signal.aborted)abort();else signal.addEventListener("abort",abort,{once:true});
  const timeout=setTimeout(abort,22000);
  try{
    const receipts=await Promise.all(tasks.map(async ({id,path}):Promise<EyeWorkerReceipt>=>{
      if(!path)return blank(id,"NOT_REQUESTED");
      if(controller.signal.aborted)return blank(id,"UNAVAILABLE");
      try{
        const response=await fetcher(path,{signal:controller.signal,redirect:"error",headers:{Accept:"application/json"}});
        if(!response.ok)return blank(id,"UNAVAILABLE");
        return readEyeWorkerReceipt(id,await response.json(),input,clock());
      }catch{return blank(id,"UNAVAILABLE");}
    }));
    if(signal.aborted)throw Error("RESEARCH_CANCELLED");
    const observed=receipts.filter(x=>x.status==="OBSERVED").length;
    const requested=receipts.filter(x=>x.status!=="NOT_REQUESTED").length;
    return {startedAt,finishedAt:clock(),receipts,observed,requested,decision:"WAIT",
      limitations:["MIXED_OBSERVATION_PERIODS","NO_CAUSAL_OR_EXECUTION_CLAIM",...(observed<requested?["INCOMPLETE_SOURCE_COVERAGE"]:[])]};
  }finally{clearTimeout(timeout);signal.removeEventListener("abort",abort);}
}
