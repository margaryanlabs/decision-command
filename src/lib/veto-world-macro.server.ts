import "@tanstack/react-start/server-only";
import {
  WORLD_MACRO_INDICATORS,parseWorldMacroCountries,parseWorldMacroSeries,
  type WorldMacroCountry,type WorldMacroIndicator,type WorldMacroSeries,
} from "../domain/veto-world-macro";

const BASE="https://api.worldbank.org/v2";
const directoryCache:{expires:number;value:WorldMacroCountry[]}={expires:0,value:[]};
const seriesCache=new Map<string,{expires:number;value:WorldMacroSeries}>();
const FETCH_TIMEOUT_MS=9_000,MAX_BYTES=1_000_000;
let directoryPending:Promise<WorldMacroCountry[]>|null=null;
const seriesPending=new Map<string,Promise<WorldMacroSeries>>();
type Fetcher=typeof fetch;
export type WorldMacroResult =
  {ok:true;view:"countries";countries:WorldMacroCountry[]}|
  {ok:true;view:"series";series:WorldMacroSeries}|
  {ok:false;code:string};
async function boundedJson(url:string,fetcher:Fetcher):Promise<unknown>{
  // Retry a fast transient transport/5xx failure once within the original deadline.
  const signal=AbortSignal.timeout(FETCH_TIMEOUT_MS),started=Date.now();
  const request=()=>fetcher(url,{headers:{Accept:"application/json"},redirect:"error",signal});
  let response:Response,retried=false;
  try{response=await request();}catch(error){if(signal.aborted||Date.now()-started>1500)throw error;retried=true;response=await request();}
  if(!retried&&[500,502,503,504].includes(response.status)&&!signal.aborted&&Date.now()-started<=1500){
    await response.body?.cancel().catch(()=>undefined);response=await request();
  }
  if(!response.ok)throw Error(response.status===429?"WDI_RATE_LIMIT":"WDI_SOURCE_UNAVAILABLE");
  if(!response.body||Number(response.headers.get("content-length"))>MAX_BYTES)
    throw Error("WDI_SOURCE_UNAVAILABLE");
  const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
  let text="",bytes=0;
  try{
    for(;;){
      const chunk=await reader.read();
      if(chunk.done)break;
      bytes+=chunk.value.byteLength;
      if(bytes>MAX_BYTES)throw Error("WDI_SOURCE_UNAVAILABLE");
      text+=decoder.decode(chunk.value,{stream:true});
    }
    text+=decoder.decode();
  }finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
  try{return JSON.parse(text) as unknown;}catch{throw Error("WDI_SOURCE_UNAVAILABLE");}
}
async function countries(fetcher:Fetcher):Promise<WorldMacroCountry[]>{
  const cache=directoryCache;
  if(cache.expires>Date.now()&&cache.value.length)return cache.value;
  if(directoryPending)return directoryPending;
  const task=(async()=>{
    const query=new URLSearchParams({format:"json",per_page:"400",page:"1"});
    const payload=await boundedJson(BASE+"/country?"+query,fetcher);
    const result=parseWorldMacroCountries(payload);
    if(!result.length)throw Error("WDI_NO_COUNTRIES");
    cache.value=result;cache.expires=Date.now()+12*60*60_000;
    return result;
  })().finally(()=>{directoryPending=null;});
  directoryPending=task;return task;
}
export async function worldMacroResearch(
  view:string,country:string="",indicator:string="",fetcher:Fetcher=fetch,
):Promise<WorldMacroResult>{
  if(view!=="countries"&&view!=="series")return {ok:false,code:"INVALID_WDI_REQUEST"};
  if(view==="countries"){
    try{return {ok:true,view,countries:await countries(fetcher)};}
    catch{return {ok:false,code:"WDI_SOURCE_UNAVAILABLE"};}
  }
  if(!/^[A-Z]{3}$/.test(country)||!Object.hasOwn(WORLD_MACRO_INDICATORS,indicator))
    return {ok:false,code:"INVALID_WDI_REQUEST"};
  try{
    const known=(await countries(fetcher)).find(item=>item.id===country);
    if(!known)return {ok:false,code:"WDI_COUNTRY_NOT_LISTED"};
    const key=country+":"+indicator;
    const cache=seriesCache.get(key);
    if(cache&&cache.expires>Date.now())return {ok:true,view,series:cache.value};
    const pending=seriesPending.get(key);
    if(pending)return {ok:true,view,series:await pending};
    if(seriesPending.size>=32)return {ok:false,code:"WDI_RATE_LIMIT"};
    const task=(async()=>{
      const url=BASE+"/country/"+country+"/indicator/"+encodeURIComponent(indicator)+"?"+
        new URLSearchParams({format:"json",date:"2000:"+new Date().getUTCFullYear(),per_page:"80",page:"1"});
      const parsed=parseWorldMacroSeries(await boundedJson(url,fetcher),known,indicator as WorldMacroIndicator);
      if(seriesCache.size>600)seriesCache.clear();
      seriesCache.set(key,{value:parsed,expires:Date.now()+3*60*60_000});
      return parsed;
    })().finally(()=>seriesPending.delete(key));
    seriesPending.set(key,task);
    return {ok:true,view,series:await task};
  }catch(error){
    const code=error instanceof Error?error.message:"WDI_SOURCE_UNAVAILABLE";
    return {ok:false,code:["WDI_NO_OBSERVATIONS","WDI_RATE_LIMIT","WDI_SOURCE_MISMATCH",
      "WDI_INCOMPLETE_RESPONSE"].includes(code)?code:"WDI_SOURCE_UNAVAILABLE"};
  }
}
